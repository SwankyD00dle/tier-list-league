import {
  type GetTierListResponse,
  getTierListRequestSchema,
  getTierListResponseSchema,
  isGetTierListRequest,
} from "@tier-list-league/api-schema";
import { and, arrayContains, eq, inArray, or } from "drizzle-orm";
import type { db } from "../../../database/client";
import game from "../../../database/schema/game";
import round from "../../../database/schema/round";
import tierList, { tier, tieredEntry } from "../../../database/schema/tier-list";
import { forbiddenResponse } from "../../auth/game-access";
import { requireAuth } from "../../auth/require-auth";
import type { BaseHandlerConfig } from "../../handler";
import {
  type ApiRequest,
  type ApiResponse,
  defineRoute,
  requestSchemaFailure,
} from "../../route-helper";

import { serializeTieredEntry } from "../tiered-entry/serialize";

export const getTierList = (config: BaseHandlerConfig) =>
  defineRoute(config.log, {
    summary: "Get tier list",
    description: "Get a single tier list by id.",
    tags: ["TierList"],
    request: getTierListRequestSchema,
    response: getTierListResponseSchema,
    handler: async (req: ApiRequest, res: ApiResponse<GetTierListResponse>) => {
      const auth = await requireAuth(req, res);
      if (!auth) {
        return;
      }
      if (!isGetTierListRequest(req)) {
        return requestSchemaFailure(res);
      }

      const [found] = await getTierListFromDb(config.db, req.params.id);
      if (!found) {
        return res.status(404).json({
          ok: false,
          code: "NOT_FOUND",
          message: "Tier list not found",
        });
      }

      const [membership] = await config.db
        .select({ id: game.id })
        .from(round)
        .innerJoin(game, eq(round.game, game.id))
        .where(
          and(
            or(eq(round.tierList, found.id), arrayContains(round.participantTierLists, [found.id])),
            arrayContains(game.participants, [auth.sub]),
          ),
        )
        .limit(1);
      if (!membership) {
        return forbiddenResponse(res);
      }

      // Resolve the IDs from this list snapshot, including entries retired by a
      // concurrent replacement, so the read cannot lose tiers mid-request.
      const entries = found.entries.length
        ? await config.db
            .select({
              id: tier.id,
              label: tier.label,
              colorHex: tier.colorHex,
              entries: tier.entries,
              createdAt: tier.createdAt,
              updatedAt: tier.updatedAt,
              deletedAt: tier.deletedAt,
            })
            .from(tier)
            .where(inArray(tier.id, found.entries))
        : [];
      const itemIds = entries.flatMap((entry) => entry.entries);
      const items = itemIds.length
        ? await config.db.select().from(tieredEntry).where(inArray(tieredEntry.id, itemIds))
        : [];
      const itemsById = new Map(items.map((item) => [item.id, item]));
      const byId = new Map(entries.map((entry) => [entry.id, entry]));
      const orderedEntries = found.entries.map((id) => {
        const entry = byId.get(id);
        if (!entry) throw new Error("Tier list references a missing tier entry");
        const { colorHex, ...fields } = entry;
        return {
          ...fields,
          entries: entry.entries.map((itemId) => {
            const item = itemsById.get(itemId);
            if (!item) throw new Error("Tier references a missing tiered entry");
            return serializeTieredEntry(item);
          }),
          ...(colorHex != null ? { colorHex } : {}),
          createdAt: entry.createdAt.toISOString(),
          updatedAt: entry.updatedAt.toISOString(),
          deletedAt: entry.deletedAt?.toISOString() ?? null,
        };
      });

      return res.status(200).json({
        ok: true,
        tierList: {
          id: found.id,
          createdBy: found.createdBy,
          entries: orderedEntries,
          createdAt: found.createdAt.toISOString(),
          updatedAt: found.updatedAt.toISOString(),
        },
      });
    },
  });

function getTierListFromDb(database: typeof db, id: string) {
  return database
    .select({
      id: tierList.id,
      createdBy: tierList.createdBy,
      entries: tierList.entries,
      createdAt: tierList.createdAt,
      updatedAt: tierList.updatedAt,
    })
    .from(tierList)
    .where(eq(tierList.id, id))
    .limit(1);
}
