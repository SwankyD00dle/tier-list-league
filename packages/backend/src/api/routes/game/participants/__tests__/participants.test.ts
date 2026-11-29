import { describe, expect, it } from "vitest";
import {
  authenticatedRequest,
  createMockConfig,
  createMockDb,
  createMockResponse,
} from "../../../../test-helpers";
import { addParticipant } from "../create";
import { removeParticipant } from "../delete";

const gameId = "550e8400-e29b-41d4-a716-446655440000";
const existingId = "550e8400-e29b-41d4-a716-446655440001";
const newUserId = "550e8400-e29b-41d4-a716-446655440002";

describe("participants", () => {
  it("adds a participant", async () => {
    const database = createMockDb({
      selectResults: [
        [{ createdBy: "550e8400-e29b-41d4-a716-446655440000", participants: [existingId] }],
        [{ id: newUserId }],
      ],
    });
    const { res, state } = createMockResponse();

    await addParticipant(createMockConfig(database)).handler(
      await authenticatedRequest({ params: { gameId }, body: { userId: newUserId } }),
      res,
    );

    expect(state.statusCode).toBe(200);
    expect(state.body).toEqual({
      ok: true,
      gameId,
      participants: [existingId, newUserId],
    });
  });

  it("rejects an existing participant with 409", async () => {
    const database = createMockDb({
      selectResult: [
        { createdBy: "550e8400-e29b-41d4-a716-446655440000", participants: [newUserId] },
      ],
    });
    const { res, state } = createMockResponse();

    await addParticipant(createMockConfig(database)).handler(
      await authenticatedRequest({ params: { gameId }, body: { userId: newUserId } }),
      res,
    );

    expect(state.statusCode).toBe(409);
    expect(state.body).toEqual({
      ok: false,
      code: "ALREADY_PARTICIPANT",
      message: "User already participates in this game",
    });
  });

  it("removes a participant", async () => {
    const database = createMockDb({
      selectResult: [
        {
          createdBy: "550e8400-e29b-41d4-a716-446655440000",
          participants: [existingId, newUserId],
        },
      ],
    });
    const { res, state } = createMockResponse();

    await removeParticipant(createMockConfig(database)).handler(
      await authenticatedRequest({ params: { gameId, userId: newUserId } }),
      res,
    );

    expect(state.statusCode).toBe(200);
    expect(state.body).toEqual({ ok: true, gameId, participants: [existingId] });
  });

  it("rejects removing an active host without changing membership", async () => {
    const database = createMockDb({
      selectResults: [
        [{ createdBy: gameId, participants: [existingId, newUserId] }],
        [{ id: "active-round" }],
      ],
    });
    const { res, state } = createMockResponse();
    await removeParticipant(createMockConfig(database)).handler(
      await authenticatedRequest({ params: { gameId, userId: newUserId } }),
      res,
    );
    expect(state.statusCode).toBe(409);
    expect(state.body).toMatchObject({ code: "ACTIVE_HOST" });
    expect(database.update).not.toHaveBeenCalled();
  });

  it("returns 404 when removing a non-participant", async () => {
    const database = createMockDb({
      selectResult: [
        { createdBy: "550e8400-e29b-41d4-a716-446655440000", participants: [existingId] },
      ],
    });
    const { res, state } = createMockResponse();

    await removeParticipant(createMockConfig(database)).handler(
      await authenticatedRequest({ params: { gameId, userId: newUserId } }),
      res,
    );

    expect(state.statusCode).toBe(404);
    expect(state.body).toEqual({
      ok: false,
      code: "NOT_FOUND",
      message: "User does not participate in this game",
    });
  });
});

it.each([
  { pending: [newUserId], guesses: ["guess"], expected: "judging", remaining: [] },
  {
    pending: [newUserId, existingId],
    guesses: ["guess"],
    expected: "guessing",
    remaining: [existingId],
  },
  { pending: [newUserId], guesses: [], expected: "guessing", remaining: [] },
])(
  "updates a removed player's pending round ($expected)",
  async ({ pending, guesses, expected, remaining }) => {
    const updates: unknown[] = [];
    const database = createMockDb({
      selectResults: [
        [{ createdBy: gameId, participants: [existingId, newUserId] }],
        [],
        [{ id: gameId, pendingGuessers: pending, guesses }],
      ],
      onUpdateSet: (values) => updates.push(values),
    });
    const { res, state } = createMockResponse();
    await removeParticipant(createMockConfig(database)).handler(
      await authenticatedRequest({ params: { gameId, userId: newUserId } }),
      res,
    );
    expect(state.statusCode).toBe(200);
    expect(updates).toContainEqual(
      expect.objectContaining({ pendingGuessers: remaining, phase: expected }),
    );
  },
);

it("rejects removal during an active game without changing membership", async () => {
  const database = createMockDb({
    selectResult: [
      { createdBy: gameId, status: "active", participants: [gameId, existingId, newUserId] },
    ],
  });
  const { res, state } = createMockResponse();
  await removeParticipant(createMockConfig(database)).handler(
    await authenticatedRequest({ params: { gameId, userId: newUserId } }),
    res,
  );
  expect(state.statusCode).toBe(409);
  expect(state.body).toMatchObject({ code: "GAME_IN_PROGRESS" });
  expect(database.update).not.toHaveBeenCalled();
});
