import { randomUUID } from "node:crypto";
import {
  isSubmitTierListRequest,
  type SubmitTierListResponse,
  submitTierListRequestSchema,
  submitTierListResponseSchema,
} from "@tier-list-league/api-schema";
import { and, eq, inArray } from "drizzle-orm";
import guess from "../../../../database/schema/guess";
import round from "../../../../database/schema/round";
import roundEvent from "../../../../database/schema/round-event";
import tierList, { tier, tieredEntry } from "../../../../database/schema/tier-list";
import { forbiddenResponse } from "../../../auth/game-access";
import { requireAuth } from "../../../auth/require-auth";
import type { BaseHandlerConfig } from "../../../handler";
import {
  type ApiRequest,
  type ApiResponse,
  defineRoute,
  requestSchemaFailure,
} from "../../../route-helper";

import { serializeTieredEntry } from "../../tiered-entry/serialize";

import { getSubmissionContext } from "../round-context";

export const submitTierList = (config: BaseHandlerConfig) =>
  defineRoute(config.log, {
    summary: "Submit tier list",
    description:
      "Submit or update a tier list for an unfinalized round. The host's submission becomes the round's canonical tier list; participants' submissions join participantTierLists.",
    tags: ["Round", "TierList"],
    request: submitTierListRequestSchema,
    response: submitTierListResponseSchema,
    handler: async (req: ApiRequest, res: ApiResponse<SubmitTierListResponse>) => {
      const auth = await requireAuth(req, res);
      if (!auth) {
        return;
      }
      if (!isSubmitTierListRequest(req)) {
        return requestSchemaFailure(res);
      }

      const { roundId } = req.params;
      const { userId, entries: submittedEntries } = req.body;
      if (userId !== auth.sub) {
        return forbiddenResponse(res);
      }

      try {
        const result = await config.db.transaction(async (tx) => {
          const context = await getSubmissionContext(tx, roundId, userId);
          if (context.error !== undefined) {
            return { error: context.error };
          }
          const { roundRow, gameRow } = context;

          const isHost = roundRow.hostedBy === userId;
          if (
            (isHost && roundRow.phase !== "awaiting_host") ||
            (!isHost && !["guessing", "judging"].includes(roundRow.phase))
          ) {
            return { error: "INVALID_PHASE" as const };
          }
          const now = new Date();
          if (isHost && roundRow.endsAt && roundRow.endsAt <= now) {
            return { error: "INVALID_PHASE" as const };
          }
          const endsAt =
            roundRow.endsAt ??
            (roundRow.guessingDurationMs
              ? new Date(now.getTime() + roundRow.guessingDurationMs)
              : null);
          const guessingDurationMs = endsAt ? endsAt.getTime() - now.getTime() : null;
          const existingGuessers = isHost
            ? await tx
                .select({ userId: guess.createdBy })
                .from(guess)
                .where(eq(guess.round, roundId))
            : [];
          const pendingGuessers = gameRow.participants.filter(
            (id) => id !== userId && !existingGuessers.some((entry) => entry.userId === id),
          );
          if (isHost && gameRow.participants.every((id) => id === userId)) {
            return { error: "INVALID_PHASE" as const };
          }
          const existingId = isHost
            ? roundRow.tierList
            : await findParticipantTierListId(tx, roundRow.participantTierLists, userId);

          const entries = submittedEntries.map(({ label, entries: items }) => ({
            id: randomUUID(),
            label,
            entries: items.map((item) => ({
              id: randomUUID(),
              createdBy: auth.sub,
              createdAt: now,
              lastUsedAt: now,
              deletedAt: null,
              label: item.label,
              photoUrl: item.photoUrl ?? null,
            })),
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          }));
          const itemRows = entries.flatMap((entry) => entry.entries);
          if (itemRows.length) await tx.insert(tieredEntry).values(itemRows);
          if (entries.length)
            await tx.insert(tier).values(
              entries.map(({ entries: items, ...fields }) => ({
                ...fields,
                entries: items.map((item) => item.id),
              })),
            );
          const entryIds = entries.map((entry) => entry.id);

          if (existingId) {
            const [previous] = await tx
              .select({ entries: tierList.entries })
              .from(tierList)
              .where(eq(tierList.id, existingId));
            if (!previous) throw new Error("Existing tier list not found");
            if (previous.entries.length) {
              const retired = await tx
                .update(tier)
                .set({ deletedAt: now, updatedAt: now })
                .where(inArray(tier.id, previous.entries))
                .returning({ entries: tier.entries });
              const retiredIds = retired.flatMap((entry) => entry.entries);
              if (retiredIds.length)
                await tx
                  .update(tieredEntry)
                  .set({ deletedAt: now })
                  .where(inArray(tieredEntry.id, retiredIds));
            }
            const [updated] = await tx
              .update(tierList)
              .set({ entries: entryIds, updatedAt: now })
              .where(eq(tierList.id, existingId))
              .returning();
            if (!updated) {
              throw new Error("Submission write returned no row");
            }
            await tx.insert(roundEvent).values({
              round: roundId,
              actor: auth.sub,
              kind: "tier_list_submitted",
              payload: {
                kind: "tier_list_submitted",
                submissionId: updated.id,
                operation: "updated",
                role: isHost ? "host" : "participant",
                data: submittedEntries,
              },
            });

            return { saved: updated, entries, created: false, isHost };
          }

          const [inserted] = await tx
            .insert(tierList)
            .values({ id: randomUUID(), createdBy: userId, entries: entryIds })
            .returning();
          if (!inserted) {
            throw new Error("Submission write returned no row");
          }

          await tx
            .update(round)
            .set({
              ...(isHost
                ? {
                    tierList: inserted.id,
                    endsAt,
                    guessingDurationMs,
                    phase:
                      pendingGuessers.length === 0 ? ("judging" as const) : ("guessing" as const),
                    pendingGuessers,
                  }
                : {
                    participantTierLists: [...(roundRow.participantTierLists ?? []), inserted.id],
                  }),
              updatedAt: new Date(),
            })
            .where(eq(round.id, roundId));

          await tx.insert(roundEvent).values({
            round: roundId,
            actor: auth.sub,
            kind: "tier_list_submitted",
            payload: {
              kind: "tier_list_submitted",
              submissionId: inserted.id,
              operation: "created",
              role: isHost ? "host" : "participant",
              data: submittedEntries,
            },
          });

          return { saved: inserted, entries, created: true, isHost };
        });

        if ("error" in result && result.error !== undefined) {
          return tierListErrorResponse(res, result.error);
        }
        if (!result.saved) {
          return res.status(500).json({
            ok: false,
            code: "INTERNAL_ERROR",
            message: "Failed to submit tier list",
          });
        }

        return res.status(result.created ? 201 : 200).json({
          ok: true,
          tierList: {
            id: result.saved.id,
            createdBy: result.saved.createdBy,
            entries: result.entries.map((entry) => ({
              ...entry,
              entries: entry.entries.map(serializeTieredEntry),
              createdAt: entry.createdAt.toISOString(),
              updatedAt: entry.updatedAt.toISOString(),
            })),
            createdAt: result.saved.createdAt.toISOString(),
            updatedAt: result.saved.updatedAt.toISOString(),
          },
          role: result.isHost ? "host" : "participant",
        });
      } catch (error) {
        config.log.error({ error: String(error), roundId, userId }, "Submit tier list error");
        return res.status(500).json({
          ok: false,
          code: "INTERNAL_ERROR",
          message: "Failed to submit tier list",
        });
      }
    },
  });

async function findParticipantTierListId(
  tx: Parameters<Parameters<BaseHandlerConfig["db"]["transaction"]>[0]>[0],
  participantTierLists: string[] | null,
  userId: string,
) {
  if (!participantTierLists || participantTierLists.length === 0) {
    return null;
  }
  const [existing] = await tx
    .select({ id: tierList.id })
    .from(tierList)
    .where(and(inArray(tierList.id, participantTierLists), eq(tierList.createdBy, userId)))
    .limit(1);
  return existing?.id ?? null;
}

function tierListErrorResponse(
  res: ApiResponse<SubmitTierListResponse>,
  error:
    | "GAME_FINISHED"
    | "INVALID_PHASE"
    | "ROUND_NOT_FOUND"
    | "ROUND_FINALIZED"
    | "PLAYER_NOT_IN_GAME",
) {
  switch (error) {
    case "GAME_FINISHED":
      return res
        .status(409)
        .json({ ok: false, code: "GAME_FINISHED", message: "The game has finished" });
    case "INVALID_PHASE":
      return res.status(409).json({
        ok: false,
        code: "INVALID_PHASE",
        message: "This action is unavailable in the current round phase",
      });
    case "ROUND_NOT_FOUND":
      return res.status(404).json({ ok: false, code: "NOT_FOUND", message: "Round not found" });
    case "ROUND_FINALIZED":
      return res.status(409).json({
        ok: false,
        code: "ROUND_FINALIZED",
        message: "Tier lists cannot change after a round is finalized",
      });
    case "PLAYER_NOT_IN_GAME":
      return res.status(403).json({
        ok: false,
        code: "FORBIDDEN",
        message: "Only game participants can submit tier lists",
      });
  }
}
