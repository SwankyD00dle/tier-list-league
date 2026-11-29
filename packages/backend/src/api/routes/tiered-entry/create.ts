import {
  type CreateTieredEntryResponse,
  createTieredEntryRequestSchema,
  createTieredEntryResponseSchema,
  isCreateTieredEntryRequest,
} from "@tier-list-league/api-schema";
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

export const createTieredEntry = (config: BaseHandlerConfig) =>
  defineRoute(config.log, {
    summary: "Create tiered entry",
    description: "Create an entry owned by the signed-in user.",
    tags: ["TieredEntry"],
    request: createTieredEntryRequestSchema,
    response: createTieredEntryResponseSchema,
    handler: async (req: ApiRequest, res: ApiResponse<CreateTieredEntryResponse>) => {
      const auth = await requireAuth(req, res);
      if (!auth) return;
      res.setHeader("Cache-Control", "private, no-store");
      if (!isCreateTieredEntryRequest(req)) return requestSchemaFailure(res);
      try {
        const [created] = await config.db
          .insert(tieredEntry)
          .values({
            label: req.body.label,
            photoUrl: req.body.photoUrl ?? null,
            createdBy: auth.sub,
          })
          .returning();
        if (!created) throw new Error("Entry insert returned no row");
        return res.status(201).json({ ok: true, tieredEntry: serializeTieredEntry(created) });
      } catch (error) {
        config.log.error({ error: String(error) }, "Create tiered entry error");
        return res
          .status(500)
          .json({ ok: false, code: "INTERNAL_ERROR", message: "Failed to create tiered entry" });
      }
    },
  });
