import {
  isUpdateTieredEntryRequest,
  type UpdateTieredEntryResponse,
  updateTieredEntryRequestSchema,
  updateTieredEntryResponseSchema,
} from "@tier-list-league/api-schema";
import { and, eq, isNull } from "drizzle-orm";
import { tieredEntry } from "../../../database/schema/tier-list";
import { requireAuth } from "../../auth/require-auth";
import type { BaseHandlerConfig } from "../../handler";
import {
  type ApiRequest,
  type ApiResponse,
  defineRoute,
  requestSchemaFailure,
} from "../../route-helper";
import { serializeTieredEntry } from "./serialize";

export const updateTieredEntry = (config: BaseHandlerConfig) =>
  defineRoute(config.log, {
    summary: "Update tiered entry",
    description:
      "Update the label or photo URL of an undeleted entry created by the signed-in user.",
    tags: ["TieredEntry"],
    request: updateTieredEntryRequestSchema,
    response: updateTieredEntryResponseSchema,
    handler: async (req: ApiRequest, res: ApiResponse<UpdateTieredEntryResponse>) => {
      const auth = await requireAuth(req, res);
      if (!auth) return;
      res.setHeader("Cache-Control", "private, no-store");
      if (!isUpdateTieredEntryRequest(req)) return requestSchemaFailure(res);
      const { label, photoUrl } = req.body;
      if (label === undefined && photoUrl === undefined) {
        return res
          .status(400)
          .json({
            ok: false,
            code: "EMPTY_UPDATE",
            message: "Provide at least one field to update",
          });
      }
      try {
        const [updated] = await config.db
          .update(tieredEntry)
          .set({
            ...(label === undefined ? {} : { label }),
            ...(photoUrl === undefined ? {} : { photoUrl }),
          })
          .where(
            and(
              eq(tieredEntry.id, req.params.id),
              eq(tieredEntry.createdBy, auth.sub),
              isNull(tieredEntry.deletedAt),
            ),
          )
          .returning();
        if (!updated)
          return res
            .status(404)
            .json({ ok: false, code: "NOT_FOUND", message: "Tiered entry not found" });
        return res.status(200).json({ ok: true, tieredEntry: serializeTieredEntry(updated) });
      } catch (error) {
        config.log.error({ error: String(error), id: req.params.id }, "Update tiered entry error");
        return res
          .status(500)
          .json({ ok: false, code: "INTERNAL_ERROR", message: "Failed to update tiered entry" });
      }
    },
  });
