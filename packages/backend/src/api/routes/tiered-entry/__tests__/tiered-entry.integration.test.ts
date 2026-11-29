import { randomUUID } from "node:crypto";
import {
  type CreateTieredEntryResponse,
  isCreateTieredEntryResponse,
  isSearchTieredEntriesResponse,
  type SearchTieredEntriesResponse,
} from "@tier-list-league/api-schema";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import game from "../../../../database/schema/game";
import round from "../../../../database/schema/round";
import tierList, { tier, tieredEntry } from "../../../../database/schema/tier-list";
import user from "../../../../database/schema/user";
import { createTestApp } from "../../../../test/http-app";
import { signAccessToken } from "../../../auth/tokens";
import { resetAuthConfigCache } from "../../auth/config";

describe("tiered entry endpoints over HTTP and PostgreSQL", () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;
  const owner = randomUUID();
  const other = randomUUID();
  const outsider = randomUUID();
  const admin = randomUUID();
  const gameId = randomUUID();
  const otherGameId = randomUUID();
  const cookies = new Map<string, string>();
  const makeEntry = (createdBy: string, label: string, deletedAt: Date | null = null) => ({
    id: randomUUID(),
    createdBy,
    label,
    deletedAt,
  });
  const own = makeEntry(owner, "Pizza owned");
  const ownElsewhere = makeEntry(owner, "Pizza elsewhere owned");
  const sharedHost = makeEntry(other, "Pizza shared");
  const sharedParticipant = makeEntry(other, "Pizza shared");
  const hidden = makeEntry(other, "Pizza private");
  const elsewhere = makeEntry(other, "Pizza elsewhere");
  const retired = makeEntry(other, "Pizza retired");
  const deleted = makeEntry(other, "Pizza deleted", new Date());
  const ownDeleted = makeEntry(owner, "Pizza own deleted", new Date());
  const orphan = makeEntry(other, "Pizza orphan");
  const literals = ["100% exact", "under_score", "back\\slash"].map((label) =>
    makeEntry(owner, label),
  );

  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", randomUUID() + randomUUID());
    vi.stubEnv("DISCORD_CLIENT_ID", "local-test");
    vi.stubEnv("DISCORD_CLIENT_SECRET", "local-test");
    vi.stubEnv("DISCORD_REDIRECT_URI", "http://localhost/callback");
    resetAuthConfigCache();
    app = await createTestApp(inject("testDatabaseUrl"));
    for (const id of [owner, other, outsider, admin]) {
      await app.db.insert(user).values({ id, name: id, discordUserId: id });
      cookies.set(id, `access_token=${await signAccessToken({ sub: id, discordUserId: id })}`);
    }
    await app.db.insert(game).values(
      [gameId, otherGameId].map((id) => ({
        id,
        name: "Search game",
        description: "",
        createdBy: admin,
        participants: [owner, other],
      })),
    );
    await app.db
      .insert(tieredEntry)
      .values([
        own,
        ownElsewhere,
        sharedHost,
        sharedParticipant,
        hidden,
        elsewhere,
        retired,
        deleted,
        ownDeleted,
        orphan,
        ...literals,
      ]);
    async function list(entryIds: string[], deletedAt: Date | null = null) {
      const tierId = randomUUID();
      const listId = randomUUID();
      await app.db.insert(tier).values({ id: tierId, label: "S", entries: entryIds, deletedAt });
      await app.db.insert(tierList).values({ id: listId, createdBy: other, entries: [tierId] });
      return listId;
    }
    const canonical = await list([sharedHost.id, deleted.id]);
    const participant = await list([sharedParticipant.id]);
    const retiredList = await list([retired.id], new Date());
    await list([orphan.id]);
    await app.db.insert(round).values([
      {
        id: randomUUID(),
        game: gameId,
        topic: "Food",
        tierList: canonical,
        participantTierLists: [participant, retiredList],
      },
      {
        id: randomUUID(),
        game: gameId,
        topic: "Repeated reference",
        tierList: canonical,
        participantTierLists: null,
      },
      {
        id: randomUUID(),
        game: otherGameId,
        topic: "Other game",
        tierList: await list([elsewhere.id, ownElsewhere.id]),
      },
    ]);
  });
  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      vi.unstubAllEnvs();
      resetAuthConfigCache();
    }
  });

  async function call<T>(
    actor: string,
    method: string,
    path: string,
    body?: unknown,
    status = 200,
  ) {
    const response = await fetch(app.origin + path, {
      method,
      headers: { cookie: cookies.get(actor) ?? "", "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const result = await response.json();
    expect(response.status, JSON.stringify(result)).toBe(status);
    return { response, data: result as T };
  }
  const searchPath = (q: string, extra: Record<string, string> = {}) =>
    `/tiered-entries/search?${new URLSearchParams({ gameId, q, ...extra })}`;

  it("creates an owned standalone entry and patches only mutable fields", async () => {
    const created = await call<CreateTieredEntryResponse>(
      owner,
      "POST",
      "/tiered-entries",
      { label: "Original", photoUrl: "https://example.com/photo.jpg" },
      201,
    );
    expect(isCreateTieredEntryResponse(created.data)).toBe(true);
    const entry = created.data.tieredEntry;
    expect(entry).toMatchObject({
      createdBy: owner,
      lastUsedAt: null,
      deletedAt: null,
      label: "Original",
      photoUrl: "https://example.com/photo.jpg",
    });
    const renamed = await call<CreateTieredEntryResponse>(
      owner,
      "PATCH",
      `/tiered-entries/${entry.id}`,
      { label: "Renamed" },
    );
    expect(renamed.data.tieredEntry).toEqual({ ...entry, label: "Renamed" });
    const cleared = await call<CreateTieredEntryResponse>(
      owner,
      "PATCH",
      `/tiered-entries/${entry.id}`,
      { photoUrl: null },
    );
    expect(cleared.data.tieredEntry).toEqual({ ...entry, label: "Renamed", photoUrl: null });
    const withoutPhoto = await call<CreateTieredEntryResponse>(
      owner,
      "POST",
      "/tiered-entries",
      { label: "No photo" },
      201,
    );
    expect(withoutPhoto.data.tieredEntry.photoUrl).toBeNull();
  });

  it("prevents edits by non-creators even when an entry is visible in their game", async () => {
    for (const actor of [owner, outsider, admin]) {
      await call(actor, "PATCH", `/tiered-entries/${sharedHost.id}`, { label: "Stolen" }, 404);
    }
    await call(owner, "PATCH", `/tiered-entries/${ownDeleted.id}`, { label: "Revived" }, 404);
    await call(owner, "PATCH", `/tiered-entries/${randomUUID()}`, { label: "Missing" }, 404);
    const [row] = await app.db.select().from(tieredEntry).where(eq(tieredEntry.id, sharedHost.id));
    expect(row?.label).toBe(sharedHost.label);
  });

  it("limits label matches to owned entries or current-game usage and excludes deleted rows", async () => {
    const result = await call<SearchTieredEntriesResponse>(owner, "GET", searchPath("pIzZa"));
    expect(isSearchTieredEntriesResponse(result.data)).toBe(true);
    expect(new Set(result.data.entries.map((entry) => entry.id))).toEqual(
      new Set([own.id, ownElsewhere.id, sharedHost.id, sharedParticipant.id]),
    );
    expect(result.data.entries).toHaveLength(4);
    expect(result.response.headers.get("cache-control")).toBe("private, no-store");
    const noMatch = await call<SearchTieredEntriesResponse>(
      owner,
      "GET",
      searchPath("not present"),
    );
    expect(noMatch.data.entries).toEqual([]);
    const otherGame = await call<SearchTieredEntriesResponse>(
      owner,
      "GET",
      searchPath("Pizza", { gameId: otherGameId }),
    );
    expect(new Set(otherGame.data.entries.map((entry) => entry.id))).toEqual(
      new Set([own.id, ownElsewhere.id, elsewhere.id]),
    );
  });

  it("requires current membership, including for game admins and unknown games", async () => {
    for (const actor of [outsider, admin])
      await call(actor, "GET", searchPath("Pizza"), undefined, 403);
    await call(owner, "GET", searchPath("Pizza", { gameId: randomUUID() }), undefined, 403);
    await app.db
      .update(game)
      .set({ participants: [other] })
      .where(eq(game.id, gameId));
    try {
      await call(owner, "GET", searchPath("Pizza"), undefined, 403);
    } finally {
      await app.db
        .update(game)
        .set({ participants: [owner, other] })
        .where(eq(game.id, gameId));
    }
  });

  it.each(["%", "_", "\\"])("treats %s as literal search text", async (q) => {
    const result = await call<SearchTieredEntriesResponse>(owner, "GET", searchPath(q));
    expect(result.data.entries.map((entry) => entry.label)).toEqual(
      literals.filter((entry) => entry.label.includes(q)).map((entry) => entry.label),
    );
  });

  it("paginates deterministically without duplicating entries used in multiple rounds", async () => {
    const all = await call<SearchTieredEntriesResponse>(owner, "GET", searchPath("Pizza"));
    const first = await call<SearchTieredEntriesResponse>(
      owner,
      "GET",
      searchPath("Pizza", { limit: "2" }),
    );
    const second = await call<SearchTieredEntriesResponse>(
      owner,
      "GET",
      searchPath("Pizza", { limit: "2", offset: "2" }),
    );
    expect([...first.data.entries, ...second.data.entries]).toEqual(all.data.entries);
  });

  it("keeps lastUsedAt unchanged during searches and metadata updates", async () => {
    const lastUsedAt = new Date("2026-01-01T00:00:00Z");
    await app.db.update(tieredEntry).set({ lastUsedAt }).where(eq(tieredEntry.id, own.id));
    const updated = await call<CreateTieredEntryResponse>(
      owner,
      "PATCH",
      `/tiered-entries/${own.id}`,
      { photoUrl: "https://example.com/new.jpg" },
    );
    expect(updated.data.tieredEntry.lastUsedAt).toBe(lastUsedAt.toISOString());
    const found = await call<SearchTieredEntriesResponse>(owner, "GET", searchPath("Pizza owned"));
    expect(found.data.entries.find((entry) => entry.id === own.id)?.lastUsedAt).toBe(
      lastUsedAt.toISOString(),
    );
    const [stored] = await app.db.select().from(tieredEntry).where(eq(tieredEntry.id, own.id));
    expect(stored?.lastUsedAt).toEqual(lastUsedAt);
  });

  it("rejects malformed inputs and attempts to set ownership or deletion metadata", async () => {
    for (const body of [{}, { label: " " }, { label: 3 }, { label: "Test", createdBy: other }]) {
      await call(owner, "POST", "/tiered-entries", body, 400);
    }
    for (const body of [
      {},
      { label: null },
      { photoUrl: 1 },
      { createdBy: other },
      { deletedAt: new Date().toISOString() },
      { lastUsedAt: new Date().toISOString() },
    ]) {
      await call(owner, "PATCH", `/tiered-entries/${own.id}`, body, 400);
    }
    await call(owner, "PATCH", "/tiered-entries/not-a-uuid", { label: "Test" }, 400);
    const invalidQueries: Record<string, string>[] = [
      { limit: "0" },
      { limit: "101" },
      { offset: "-1" },
      { gameId: "bad" },
      { q: " " },
    ];
    for (const extra of invalidQueries) {
      await call(owner, "GET", searchPath("Pizza", extra), undefined, 400);
    }
    await call(owner, "GET", "/tiered-entries/search?q=Pizza", undefined, 400);
    await call(owner, "GET", `/tiered-entries/search?gameId=${gameId}`, undefined, 400);
  });
});
