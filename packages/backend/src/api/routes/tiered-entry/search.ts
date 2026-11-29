import {
  isSearchTieredEntriesRequest,
  type SearchTieredEntriesResponse,
  searchTieredEntriesRequestSchema,
  searchTieredEntriesResponseSchema,
} from "@tier-list-league/api-schema";
import { and, arrayContains, asc, eq, exists, ilike, isNull, or, sql } from "drizzle-orm";
import game from "../../../database/schema/game";
import round from "../../../database/schema/round";
import tierList, { tier, tieredEntry } from "../../../database/schema/tier-list";
import { forbiddenResponse, hasGameRole } from "../../auth/game-access";
import { requireAuth } from "../../auth/require-auth";
import type { BaseHandlerConfig } from "../../handler";
import {
  type ApiRequest,
  type ApiResponse,
  defineRoute,
  requestSchemaFailure,
} from "../../route-helper";
import { serializeTieredEntry } from "./serialize";

export const searchTieredEntries = (config: BaseHandlerConfig) =>
  defineRoute(config.log, {
    summary: "Search tiered entries",
    description:
      "Search labels among the user's own entries and entries used in the specified game. Requires current game membership; excludes deleted entries.",
    tags: ["TieredEntry"],
    request: searchTieredEntriesRequestSchema,
    response: searchTieredEntriesResponseSchema,
    handler: async (req: ApiRequest, res: ApiResponse<SearchTieredEntriesResponse>) => {
      const auth = await requireAuth(req, res);
      if (!auth) return;
      res.setHeader("Cache-Control", "private, no-store");
      if (!isSearchTieredEntriesRequest(req)) return requestSchemaFailure(res);
      const { gameId, q, limit, offset } = req.query;
      try {
        if (!(await hasGameRole(config.db, gameId, auth.sub, "participant")))
          return forbiddenResponse(res);
        const usedInGame = config.db
          .select({ id: round.id })
          .from(round)
          .innerJoin(game, eq(round.game, game.id))
          .innerJoin(
            tierList,
            or(
              eq(round.tierList, tierList.id),
              sql`${tierList.id} = ANY(${round.participantTierLists})`,
            ),
          )
          .innerJoin(tier, sql`${tier.id} = ANY(${tierList.entries})`)
          .where(
            and(
              eq(game.id, gameId),
              arrayContains(game.participants, [auth.sub]),
              isNull(tier.deletedAt),
              sql`${tieredEntry.id} = ANY(${tier.entries})`,
            ),
          );
        // Treat %, _ and backslash literally rather than as LIKE pattern syntax.
        const pattern = `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`;
        const entries = await config.db
          .select()
          .from(tieredEntry)
          .where(
            and(
              isNull(tieredEntry.deletedAt),
              ilike(tieredEntry.label, pattern),
              or(eq(tieredEntry.createdBy, auth.sub), exists(usedInGame)),
            ),
          )
          .orderBy(asc(tieredEntry.label), asc(tieredEntry.id))
          .limit(limit === undefined ? 50 : Number(limit))
          .offset(offset === undefined ? 0 : Number(offset));
        return res.status(200).json({ ok: true, entries: entries.map(serializeTieredEntry) });
      } catch (error) {
        config.log.error({ error: String(error), gameId }, "Search tiered entries error");
        return res
          .status(500)
          .json({ ok: false, code: "INTERNAL_ERROR", message: "Failed to search tiered entries" });
      }
    },
  });
