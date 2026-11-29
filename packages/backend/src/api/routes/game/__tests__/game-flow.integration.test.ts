import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type {
  CreateGameResponse,
  GetGameResponse,
  GetRoundGuessesResponse,
  GetRoundResponse,
  GetTierListResponse,
  RecordGameScoreResponse,
  SubmitGuessResponse,
  SubmitTierListResponse,
} from "@tier-list-league/api-schema";
import {
  isGetGameResponse,
  isGetRoundResponse,
  isRecordGameScoreResponse,
} from "@tier-list-league/api-schema";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, inject, it, vi } from "vitest";
import roundEvent from "../../../../database/schema/round-event";
import scoreEntry from "../../../../database/schema/score-entry";
import tierList, { tier, tieredEntry } from "../../../../database/schema/tier-list";
import user from "../../../../database/schema/user";
import { createTestApp } from "../../../../test/http-app";
import { signAccessToken } from "../../../auth/tokens";
import { resetAuthConfigCache } from "../../auth/config";

describe("complete games over HTTP and PostgreSQL", () => {
  const url = inject("testDatabaseUrl");
  let app: Awaited<ReturnType<typeof createTestApp>>;
  let db: Awaited<ReturnType<typeof createTestApp>>["db"];
  let connection: Awaited<ReturnType<typeof createTestApp>>["connection"];
  const players = Array.from({ length: 10 }, (_, index) => ({
    id: String(randomUUID()),
    name: `Game test ${index}`,
    discordUserId: randomUUID(),
  }));
  function player(index: number) {
    const value = players[index];
    assert(value);
    return value;
  }
  let cookies: string[] = [];
  let origin: string;
  beforeAll(async () => {
    app = await createTestApp(url);
    ({ db, connection, origin } = app);
    for (const [key, value] of Object.entries({
      JWT_SECRET: randomUUID() + randomUUID(),
      DISCORD_CLIENT_ID: "local-test",
      DISCORD_CLIENT_SECRET: "local-test",
      DISCORD_REDIRECT_URI: "http://localhost/callback",
      ACCESS_TOKEN_TTL_SECONDS: "3600",
    }))
      vi.stubEnv(key, value);
    resetAuthConfigCache();
    await db.insert(user).values(players);
    cookies = await Promise.all(
      players.map(
        async (player) =>
          `access_token=${await signAccessToken({ sub: player.id, discordUserId: player.discordUserId })}`,
      ),
    );
  });
  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      vi.unstubAllEnvs();
      resetAuthConfigCache();
    }
  });
  async function call<T = unknown>(
    actor: number,
    method: string,
    path: string,
    body?: unknown,
    expected: number | number[] = 200,
  ) {
    const response = await fetch(origin + path, {
      method,
      headers: { cookie: cookies[actor], "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const result = await response.json();
    assert(
      (Array.isArray(expected) ? expected : [expected]).includes(response.status),
      `${method} ${path}: ${JSON.stringify(result)}`,
    );
    return result as T;
  }
  const tiers = Object.entries({
    SS: ["Pizza"],
    S: ["Tacos"],
    A: [],
    B: [],
    C: [],
    D: [],
    E: [],
    F: [],
  }).map(([label, data]) => ({ label, entries: data.map((label) => ({ label, photoUrl: null })) }));
  async function createGame(count: number, pointsTarget: number | null = null) {
    const result = await call<CreateGameResponse>(
      0,
      "POST",
      "/games",
      {
        name: "Local full-game verification",
        description: "Disposable PostgreSQL integration fixture",
        roundCount: 1,
        pointsTarget,
        timeoutDays: 2,
      },
      201,
    );
    assert(isGetGameResponse(result));
    for (let index = 1; index < count; index++)
      await call(0, "POST", `/games/${result.game.id}/participants`, { userId: player(index).id });
    const started = await call<GetRoundResponse>(
      0,
      "POST",
      `/games/${result.game.id}/rounds`,
      { topic: "Food", hostedBy: player(0).id, expectedRoundCount: 0 },
      201,
    );
    return { gameId: result.game.id, round: started.round };
  }
  function indexOf(id: string) {
    const index = players.findIndex((player) => player.id === id);
    assert(index >= 0);
    return index;
  }
  it("stores ordered tier entries, reads their metadata, and retires replaced entries", async () => {
    const { round } = await createGame(2);
    const entries = [
      {
        label: "Favorites",
        entries: [
          { label: "Pizza", photoUrl: "https://example.com/pizza.jpg" },
          { label: "Pizza", photoUrl: null },
          { label: "日本語", photoUrl: null },
        ],
      },
      { label: "Empty", entries: [] },
      { label: "10", entries: [] },
      { label: "2", entries: [] },
    ];
    const hostList = await call<SubmitTierListResponse>(
      0,
      "POST",
      `/rounds/${round.id}/tier-lists`,
      { userId: player(0).id, entries },
      201,
    );
    const created = await call<SubmitTierListResponse>(
      1,
      "POST",
      `/rounds/${round.id}/tier-lists`,
      { userId: player(1).id, entries },
      201,
    );
    const [stored] = await db.select().from(tierList).where(eq(tierList.id, created.tierList.id));
    assert.deepEqual(
      stored?.entries,
      created.tierList.entries.map((entry) => entry.id),
    );
    assert.deepEqual(
      created.tierList.entries.map(({ label, entries }) => ({
        label,
        entries: entries.map(({ label, photoUrl }) => ({ label, photoUrl })),
      })),
      entries,
    );
    assert(
      created.tierList.entries.every(
        (entry) => entry.deletedAt === null && !Number.isNaN(Date.parse(entry.createdAt)),
      ),
    );
    const createdItems = created.tierList.entries.flatMap((entry) => entry.entries);
    assert.equal(new Set(createdItems.map((item) => item.id)).size, 3);
    assert(
      createdItems.every(
        (item) =>
          item.createdBy === player(1).id &&
          item.deletedAt === null &&
          item.lastUsedAt === item.createdAt &&
          !Number.isNaN(Date.parse(item.createdAt)),
      ),
    );
    for (const entry of created.tierList.entries) {
      const [storedTier] = await db.select().from(tier).where(eq(tier.id, entry.id));
      assert.deepEqual(
        storedTier?.entries,
        entry.entries.map((item) => item.id),
      );
    }
    const read = await call<GetTierListResponse>(0, "GET", `/tier-lists/${created.tierList.id}`);
    assert.deepEqual(read.tierList, created.tierList);
    const replacement = [{ label: "Renamed", entries: [{ label: "Tacos", photoUrl: null }] }];
    const updated = await call<SubmitTierListResponse>(
      1,
      "POST",
      `/rounds/${round.id}/tier-lists`,
      { userId: player(1).id, entries: replacement },
    );
    assert.equal(updated.tierList.id, created.tierList.id);
    assert.deepEqual(
      updated.tierList.entries.map(({ label, entries }) => ({
        label,
        entries: entries.map(({ label, photoUrl }) => ({ label, photoUrl })),
      })),
      replacement,
    );
    for (const entry of updated.tierList.entries) {
      assert(entry.entries.every((item) => item.lastUsedAt === updated.tierList.updatedAt));
    }
    const rows = await db.select().from(tier);
    const itemRows = await db.select().from(tieredEntry);
    for (const item of createdItems) {
      const storedItem = itemRows.find((row) => row.id === item.id);
      assert(storedItem?.deletedAt instanceof Date);
      assert.equal(storedItem.lastUsedAt?.toISOString(), item.lastUsedAt);
    }
    for (const item of hostList.tierList.entries.flatMap((entry) => entry.entries))
      assert.equal(itemRows.find((row) => row.id === item.id)?.deletedAt, null);
    assert(rows.every((entry) => entry.colorHex === null));
    assert(read.tierList.entries.every((entry) => !("colorHex" in entry)));
    for (const entry of created.tierList.entries)
      assert(rows.find((row) => row.id === entry.id)?.deletedAt instanceof Date);
    for (const entry of hostList.tierList.entries)
      assert.equal(rows.find((row) => row.id === entry.id)?.deletedAt, null);
    const latest = await call<GetTierListResponse>(0, "GET", `/tier-lists/${created.tierList.id}`);
    assert.deepEqual(latest.tierList, updated.tierList);
    // Fail after new entries and retirements have been written to verify rollback.
    await connection.unsafe(
      `CREATE FUNCTION fail_tier_list_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test write failure'; END $$`,
    );
    await connection.unsafe(
      `CREATE TRIGGER fail_tier_list_write BEFORE UPDATE ON tier_list FOR EACH ROW EXECUTE FUNCTION fail_tier_list_write()`,
    );
    try {
      await call(
        1,
        "POST",
        `/rounds/${round.id}/tier-lists`,
        { userId: player(1).id, entries },
        500,
      );
      const afterFailure = await call<GetTierListResponse>(
        0,
        "GET",
        `/tier-lists/${created.tierList.id}`,
      );
      assert.deepEqual(afterFailure.tierList, updated.tierList);
      assert.deepEqual(
        await db.select().from(tier).orderBy(tier.id),
        [...rows].sort((a, b) => a.id.localeCompare(b.id)),
      );
      assert.deepEqual(
        await db.select().from(tieredEntry).orderBy(tieredEntry.id),
        [...itemRows].sort((a, b) => a.id.localeCompare(b.id)),
      );
    } finally {
      await connection.unsafe("DROP TRIGGER fail_tier_list_write ON tier_list");
      await connection.unsafe("DROP FUNCTION fail_tier_list_write()");
    }
    const empty = await call<SubmitTierListResponse>(1, "POST", `/rounds/${round.id}/tier-lists`, {
      userId: player(1).id,
      entries: [],
    });
    assert.deepEqual(empty.tierList.entries, []);
    const retiredItems = await db.select().from(tieredEntry);
    for (const item of updated.tierList.entries.flatMap((entry) => entry.entries))
      assert(retiredItems.find((row) => row.id === item.id)?.deletedAt instanceof Date);
    assert.deepEqual(
      (await call<GetTierListResponse>(0, "GET", `/tier-lists/${created.tierList.id}`)).tierList
        .entries,
      [],
    );
    const coloredEntry = hostList.tierList.entries[0];
    assert(coloredEntry);
    await db.update(tier).set({ colorHex: "#FF8040" }).where(eq(tier.id, coloredEntry.id));
    const colored = await call<GetTierListResponse>(
      0,
      "GET",
      `/tier-lists/${hostList.tierList.id}`,
    );
    assert.equal(colored.tierList.entries[0]?.colorHex, "#FF8040");
    assert(colored.tierList.entries.slice(1).every((entry) => !("colorHex" in entry)));
  });

  async function submitAll(current: GetRoundResponse["round"], roster: number[]) {
    const host = indexOf(current.hostedBy ?? "");
    await call(host, "PATCH", `/rounds/${current.id}`, { topic: "Host's chosen topic" });
    await call(
      host,
      "POST",
      `/rounds/${current.id}/tier-lists`,
      { userId: player(host).id, entries: tiers },
      201,
    );
    const opened = await call<GetRoundResponse>(host, "GET", `/rounds/${current.id}`);
    assert(opened.round.endsAt && new Date(opened.round.endsAt).getTime() > Date.now());
    const guesses = await Promise.all(
      roster
        .filter((actor) => actor !== host)
        .map(async (actor) => ({
          actor,
          ...(
            await call<SubmitGuessResponse>(
              actor,
              "POST",
              `/rounds/${current.id}/guesses`,
              { userId: player(actor).id, data: `Answer ${actor}` },
              201,
            )
          ).guess,
        })),
    );
    const judging = await call<GetRoundResponse>(host, "GET", `/rounds/${current.id}`);
    assert(isGetRoundResponse(judging));
    assert.equal(judging.round.phase, "judging");
    assert.equal(judging.round.guesses.length, guesses.length);
    return { host, guesses };
  }
  async function award(
    gameId: string,
    current: GetRoundResponse["round"],
    winner: number,
    roster: number[],
    concurrent = false,
  ) {
    const { host, guesses } = await submitAll(current, roster);
    const winnerGuess = guesses.find((guess) => guess.actor === winner);
    assert(winnerGuess);
    const body = {
      round: {
        id: current.id,
        hostedBy: player(host).id,
        winningGuess: winnerGuess.id,
        honorableMentions: [],
      },
    };
    const firstResults = await Promise.all(
      Array.from({ length: concurrent ? 3 : 1 }, () =>
        call<RecordGameScoreResponse>(host, "POST", `/games/${gameId}/score`, body),
      ),
    );
    const result = firstResults[0];
    assert(result);
    for (const response of firstResults) assert.equal(response.nextRound?.id, result.nextRound?.id);
    assert(isRecordGameScoreResponse(result));
    const retries = await Promise.all(
      Array.from({ length: concurrent ? 3 : 1 }, () =>
        call<RecordGameScoreResponse>(host, "POST", `/games/${gameId}/score`, body),
      ),
    );
    for (const retry of retries) assert.equal(retry.nextRound?.id, result.nextRound?.id);
    await call(
      host,
      "POST",
      `/games/${gameId}/score`,
      {
        round: {
          ...body.round,
          honorableMentions: [
            {
              guessId: guesses.find((guess) => guess.id !== winnerGuess.id)?.id ?? randomUUID(),
              title: "Changed",
            },
          ],
        },
      },
      409,
    );
    return result;
  }
  it("finishes hosting quotas with joint winners and idempotent concurrent scoring", async () => {
    const regular = await createGame(3);
    await call(0, "PATCH", `/games/${regular.gameId}`, { timeoutDays: 4 }, 409);
    let current = regular.round;
    for (const winner of [1, 2, 0]) {
      const result = await award(regular.gameId, current, winner, [0, 1, 2], true);
      if (result.nextRound) {
        assert.equal(result.nextRound.hostedBy, player(winner).id);
        current = result.nextRound;
      } else {
        assert.equal(result.game.status, "finished");
        assert.deepEqual(
          [...result.game.winnerIds].sort(),
          players
            .slice(0, 3)
            .map((player) => player.id)
            .sort(),
        );
      }
    }
    const finished = await call<GetGameResponse>(0, "GET", `/games/${regular.gameId}`);
    assert.equal(finished.game.rounds.length, 3);
    assert(finished.game.finishedAt);
    await call(
      0,
      "POST",
      `/games/${regular.gameId}/rounds`,
      { topic: "Extra", hostedBy: player(0).id },
      409,
    );
    await call(0, "POST", `/games/${regular.gameId}/participants`, { userId: player(3).id }, 409);
    await call(
      0,
      "POST",
      `/rounds/${current.id}/guesses`,
      { userId: player(0).id, data: "Late" },
      409,
    );
    assert.equal(
      (await call<GetRoundGuessesResponse>(0, "GET", `/rounds/${current.id}/guesses`)).guesses
        .length,
      2,
    );
    const [profile] = await db
      .select()
      .from(user)
      .where(eq(user.id, player(0).id));
    assert(profile);
    assert(!profile.activeGames.includes(regular.gameId));
  });
  it("finishes at the points target and selects an unhosted player after repeat wins", async () => {
    const points = await createGame(4, 9);
    let current = points.round;
    for (const [turn, winner] of [1, 0, 1, 1].entries()) {
      const result = await award(points.gameId, current, winner, [0, 1, 2, 3]);
      if (turn === 3) {
        assert.equal(result.game.status, "finished");
        assert.equal(result.nextRound, null);
      }
      if (turn === 2)
        assert([player(2).id, player(3).id].includes(result.nextRound?.hostedBy ?? ""));
      if (result.nextRound) current = result.nextRound;
      else {
        assert.equal(result.game.status, "finished");
        assert.deepEqual(result.game.winnerIds, [player(1).id]);
      }
    }
  });
  it("enforces honorable-mention limits and preserves retries", async () => {
    const mentions = await createGame(10, 3);
    const prepared = await submitAll(
      mentions.round,
      Array.from({ length: 10 }, (_, index) => index),
    );
    assert(prepared.guesses[0]);
    assert(prepared.guesses[1]);
    const input = {
      id: mentions.round.id,
      hostedBy: player(0).id,
      winningGuess: prepared.guesses[0].id,
      honorableMentions: prepared.guesses
        .slice(1, 3)
        .map((guess) => ({ guessId: guess.id, title: "Honorable" })),
    };
    await call(0, "POST", `/games/${mentions.gameId}/score`, { round: input }, 400);
    input.honorableMentions.pop();
    const mentioned = await call<RecordGameScoreResponse>(
      0,
      "POST",
      `/games/${mentions.gameId}/score`,
      { round: input },
    );
    assert(prepared.guesses[1].createdBy);
    assert.equal(mentioned.scores[prepared.guesses[1].createdBy]?.total, 1);
    const reordered = await call<RecordGameScoreResponse>(
      0,
      "POST",
      `/games/${mentions.gameId}/score`,
      {
        round: {
          ...input,
          honorableMentions: input.honorableMentions.map(({ guessId, title }) => ({
            title,
            guessId,
          })),
        },
      },
    );
    assert.deepEqual(reordered.scores, mentioned.scores);
  });
  it("rolls back scoring and progression if the finalization event fails", async () => {
    const game = await createGame(3);
    const { guesses } = await submitAll(game.round, [0, 1, 2]);
    assert(guesses[0]);
    const body = {
      round: {
        id: game.round.id,
        hostedBy: player(0).id,
        winningGuess: guesses[0].id,
        honorableMentions: [],
      },
    };
    await connection.unsafe(`CREATE FUNCTION reject_finalization() RETURNS trigger AS $$
      BEGIN IF NEW.kind = 'round_finalized' THEN RAISE EXCEPTION 'simulated event failure'; END IF;
      RETURN NEW; END;
      $$ LANGUAGE plpgsql;
      CREATE TRIGGER reject_finalization BEFORE INSERT ON round_event
      FOR EACH ROW EXECUTE FUNCTION reject_finalization()`);
    try {
      await call(0, "POST", `/games/${game.gameId}/score`, body, 500);
      const unchanged = await call<GetGameResponse>(0, "GET", `/games/${game.gameId}`);
      assert.deepEqual(unchanged.game.rounds, [game.round.id]);
      assert.equal(unchanged.game.status, "active");
      const pending = await call<GetRoundResponse>(0, "GET", `/rounds/${game.round.id}`);
      assert.equal(pending.round.phase, "judging");
      assert.equal(pending.round.winningGuess, null);
      const entries = await db.select().from(scoreEntry).where(eq(scoreEntry.game, game.gameId));
      assert.equal(entries.length, 0);
    } finally {
      await connection.unsafe(
        "DROP TRIGGER reject_finalization ON round_event; DROP FUNCTION reject_finalization()",
      );
    }
    const retry = await call<RecordGameScoreResponse>(
      0,
      "POST",
      `/games/${game.gameId}/score`,
      body,
    );
    assert(retry.nextRound);
    assert.equal(retry.game.rounds.length, 2);
  });
  it("hands off empty expired rounds and finishes the game", async () => {
    const timed = await createGame(3, 3);
    await call(0, "PATCH", `/rounds/${timed.round.id}`, {
      endsAt: new Date(Date.now() + 1500).toISOString(),
    });
    await call(
      0,
      "POST",
      `/rounds/${timed.round.id}/tier-lists`,
      { userId: player(0).id, entries: tiers },
      201,
    );
    await delay(1600);
    await call(
      2,
      "POST",
      `/rounds/${timed.round.id}/guesses`,
      { userId: player(2).id, data: "Late" },
      409,
    );
    const handedOff = (await call<GetRoundResponse>(0, "GET", `/rounds/${timed.round.id}`)).round;
    assert.equal(handedOff.hostedBy, player(1).id);
    assert.equal(handedOff.phase, "awaiting_host");
    const timedResult = await award(timed.gameId, handedOff, 2, [0, 1, 2]);
    assert.equal(timedResult.game.status, "finished");
    const events = await db.select().from(roundEvent).where(eq(roundEvent.round, timed.round.id));
    assert.equal(events.filter((event) => event.kind === "deadline_expired").length, 1);
  });
  it("serializes duplicate guesses and prevents active member removal", async () => {
    const membership = await createGame(4, 3);
    await call(
      0,
      "POST",
      `/rounds/${membership.round.id}/tier-lists`,
      { userId: player(0).id, entries: tiers },
      201,
    );
    await call(
      0,
      "DELETE",
      `/games/${membership.gameId}/participants/${player(0).id}`,
      undefined,
      409,
    );
    await call(0, "POST", `/games/${membership.gameId}/participants`, { userId: player(4).id });
    await call(
      4,
      "POST",
      `/rounds/${membership.round.id}/guesses`,
      { userId: player(4).id, data: "New" },
      409,
    );
    const duplicates = await Promise.all(
      [1, 2].map(() =>
        call<SubmitGuessResponse>(
          1,
          "POST",
          `/rounds/${membership.round.id}/guesses`,
          { userId: player(1).id, data: "Retry" },
          [200, 201],
        ),
      ),
    );
    assert(duplicates[0] && duplicates[1]);
    assert.equal(duplicates[0].guess.id, duplicates[1].guess.id);
    await call(
      2,
      "POST",
      `/rounds/${membership.round.id}/guesses`,
      { userId: player(2).id, data: "Answer" },
      201,
    );
    await call(
      0,
      "DELETE",
      `/games/${membership.gameId}/participants/${player(3).id}`,
      undefined,
      409,
    );
    const pending = (await call<GetRoundResponse>(0, "GET", `/rounds/${membership.round.id}`))
      .round;
    assert.equal(pending.phase, "guessing");
    assert(pending.pendingGuessers.includes(player(3).id));
    await call(
      3,
      "POST",
      `/rounds/${membership.round.id}/guesses`,
      { userId: player(3).id, data: "Final answer" },
      201,
    );
    assert.equal(
      (await call<GetRoundResponse>(0, "GET", `/rounds/${membership.round.id}`)).round.phase,
      "judging",
    );
    const visible = await call<GetRoundGuessesResponse>(
      0,
      "GET",
      `/rounds/${membership.round.id}/guesses`,
    );
    assert(visible.guesses[0]);
    const scored = await call<RecordGameScoreResponse>(
      0,
      "POST",
      `/games/${membership.gameId}/score`,
      {
        round: {
          id: membership.round.id,
          hostedBy: player(0).id,
          winningGuess: visible.guesses[0].id,
          honorableMentions: [],
        },
      },
    );
    assert.equal(scored.game.status, "finished");
  });
});
