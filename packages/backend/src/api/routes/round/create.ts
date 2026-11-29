import { randomUUID } from "node:crypto";
import {
  type CreateRoundResponse,
  createRoundRequestSchema,
  createRoundResponseSchema,
  isCreateRoundRequest,
} from "@tier-list-league/api-schema";
import { eq } from "drizzle-orm";
import game from "../../../database/schema/game";
import round from "../../../database/schema/round";
import { forbiddenResponse } from "../../auth/game-access";
import { requireAuth } from "../../auth/require-auth";
import type { BaseHandlerConfig } from "../../handler";
import {
  type ApiRequest,
  type ApiResponse,
  defineRoute,
  requestSchemaFailure,
} from "../../route-helper";
import { serializeRound } from "./serialize";

export const createRound = (config: BaseHandlerConfig) =>
  defineRoute(config.log, {
    summary: "Create round",
    description: "Create the next round in a game, hosted by a game participant.",
    tags: ["Round"],
    request: createRoundRequestSchema,
    response: createRoundResponseSchema,
    handler: async (req: ApiRequest, res: ApiResponse<CreateRoundResponse>) => {
      const auth = await requireAuth(req, res);
      if (!auth) {
        return;
      }
      if (!isCreateRoundRequest(req)) {
        return requestSchemaFailure(res);
      }

      const { gameId } = req.params;
      const { topic, hostedBy, endsAt, expectedRoundCount } = req.body;

      if (endsAt && new Date(endsAt) <= new Date()) {
        return res.status(400).json({
          ok: false,
          code: "INVALID_DEADLINE",
          message: "The deadline must be in the future",
        });
      }

      try {
        const result = await config.db.transaction(async (tx) => {
          const [gameRow] = await tx
            .select()
            .from(game)
            .where(eq(game.id, gameId))
            .limit(1)
            .for("update");
          if (!gameRow) {
            return { error: "GAME_NOT_FOUND" as const };
          }
          if (gameRow.createdBy !== auth.sub) {
            return { forbidden: true };
          }
          if (gameRow.status === "finished") return { error: "GAME_FINISHED" as const };
          if (gameRow.participants.length < 2) return { error: "TOO_FEW_PLAYERS" as const };
          if (expectedRoundCount !== undefined && gameRow.rounds.length !== expectedRoundCount) {
            return { error: "ROUND_COUNT_CHANGED" as const };
          }
          if (!gameRow.participants.includes(hostedBy)) {
            return { error: "HOST_NOT_IN_GAME" as const };
          }

          const previousId = gameRow.rounds.at(-1);
          if (previousId) {
            const [previous] = await tx
              .select({ phase: round.phase })
              .from(round)
              .where(eq(round.id, previousId))
              .limit(1)
              .for("update");
            if (previous?.phase !== "finalized") {
              return { error: "ROUND_IN_PROGRESS" as const };
            }
          }
          const [created] = await tx
            .insert(round)
            .values({
              id: randomUUID(),
              game: gameId,
              roundNumber: gameRow.rounds.length + 1,
              hostedBy,
              topic: topic ?? "",
              endsAt: endsAt === undefined ? null : new Date(endsAt),
              guessingDurationMs: gameRow.timeoutDays * 86_400_000,
            })
            .returning();
          if (!created) {
            return { error: "INSERT_FAILED" as const };
          }

          await tx
            .update(game)
            .set({
              status: "active",
              rounds: [...gameRow.rounds, created.id],
              updatedAt: new Date(),
            })
            .where(eq(game.id, gameId));

          return { created };
        });

        if ("forbidden" in result) {
          return forbiddenResponse(res);
        }
        if ("error" in result && result.error !== undefined) {
          if (result.error === "GAME_FINISHED" || result.error === "TOO_FEW_PLAYERS") {
            return res.status(409).json({
              ok: false,
              code: result.error,
              message: "Starting a round requires an unfinished game with at least two players",
            });
          }
          if (result.error === "GAME_NOT_FOUND") {
            return res
              .status(404)
              .json({ ok: false, code: "NOT_FOUND", message: "Game not found" });
          }
          if (result.error === "ROUND_IN_PROGRESS") {
            return res.status(409).json({
              ok: false,
              code: "ROUND_IN_PROGRESS",
              message: "Finalize the current round before creating another",
            });
          }
          if (result.error === "ROUND_COUNT_CHANGED") {
            return res.status(409).json({
              ok: false,
              code: "ROUND_COUNT_CHANGED",
              message: "The game has already advanced. Reload the lobby to see its rounds.",
            });
          }
          if (result.error === "HOST_NOT_IN_GAME") {
            return res.status(400).json({
              ok: false,
              code: "INVALID_PLAYER",
              message: "The round host must participate in the game",
            });
          }
          return res.status(500).json({
            ok: false,
            code: "INTERNAL_ERROR",
            message: "Failed to create round",
          });
        }
        if (!result.created) {
          return res.status(500).json({
            ok: false,
            code: "INTERNAL_ERROR",
            message: "Failed to create round",
          });
        }

        config.log.info({ id: result.created.id, gameId, hostedBy }, "Created round");
        return res.status(201).json({ ok: true, round: serializeRound(result.created) });
      } catch (error) {
        config.log.error({ error: String(error), gameId }, "Create round error");
        return res.status(500).json({
          ok: false,
          code: "INTERNAL_ERROR",
          message: "Failed to create round",
        });
      }
    },
  });
