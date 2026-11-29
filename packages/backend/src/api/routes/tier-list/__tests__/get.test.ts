import { isGetTierListResponse } from "@tier-list-league/api-schema";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { REQUEST_SCHEMA_FAILURE_CODE } from "../../../route-helper";
import {
  authenticatedRequest,
  createMockConfig,
  createMockDb,
  createMockResponse,
  emptyRequest,
} from "../../../test-helpers";
import { getTierList } from "../get";

const tierListId = "550e8400-e29b-41d4-a716-446655440000";
const callerId = "550e8400-e29b-41d4-a716-446655440001";
const createdAt = new Date("2026-01-01T00:00:00.000Z");
const updatedAt = new Date("2026-01-02T00:00:00.000Z");
const items = ["Pizza", "日本語"].map((label, index) => ({
  id: `550e8400-e29b-41d4-a716-44665544000${index + 4}`,
  createdBy: callerId,
  lastUsedAt: null,
  createdAt,
  deletedAt: null,
  label,
  photoUrl: null,
}));
const entries = [
  {
    id: "550e8400-e29b-41d4-a716-446655440002",
    label: "Favorites",
    entries: items.map((item) => item.id),
    createdAt,
    updatedAt,
    deletedAt: null,
  },
  {
    id: "550e8400-e29b-41d4-a716-446655440003",
    label: "Empty tier",
    entries: [],
    createdAt,
    updatedAt,
    deletedAt: null,
  },
];

describe("getTierList", () => {
  it("returns a tier list by id", async () => {
    const database = createMockDb({
      selectResults: [
        [
          {
            id: tierListId,
            createdBy: null,
            entries: entries.map((entry) => entry.id),
            createdAt,
            updatedAt,
          },
        ],
        [{ id: tierListId }],
        [...entries].reverse(),
        [...items].reverse(),
      ],
    });
    const { res, state } = createMockResponse();
    const route = getTierList(createMockConfig(database));

    await route.handler(await authenticatedRequest({ params: { id: tierListId } }), res);

    expect(state.statusCode).toBe(200);
    expect(isGetTierListResponse(state.body)).toBe(true);
    expect(state.body).toEqual({
      ok: true,
      tierList: {
        id: tierListId,
        createdBy: null,
        entries: entries.map((entry) => ({
          ...entry,
          entries: entry.entries.map((id) => ({
            ...items.find((item) => item.id === id),
            createdAt: createdAt.toISOString(),
          })),
          createdAt: createdAt.toISOString(),
          updatedAt: updatedAt.toISOString(),
        })),
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
      },
    });
  });

  it("returns 404 when the tier list is missing", async () => {
    const { res, state } = createMockResponse();
    const route = getTierList(createMockConfig(createMockDb({ selectResult: [] })));

    await route.handler(await authenticatedRequest({ params: { id: tierListId } }), res);

    expect(state.statusCode).toBe(404);
    expect(state.body).toEqual({
      ok: false,
      code: "NOT_FOUND",
      message: "Tier list not found",
    });
  });

  it("returns 400 for an invalid id", async () => {
    const { res, state } = createMockResponse();
    const route = getTierList(createMockConfig());

    await route.handler(await authenticatedRequest({ params: { id: "bad" } }), res);

    expect(state.statusCode).toBe(400);
    expect(state.body).toMatchObject({
      ok: false,
      code: REQUEST_SCHEMA_FAILURE_CODE,
    });
  });

  it("returns 400 when id is missing", async () => {
    const { res, state } = createMockResponse();
    const route = getTierList(createMockConfig());

    await route.handler(await authenticatedRequest(emptyRequest()), res);

    expect(state.statusCode).toBe(400);
    expect(state.body).toMatchObject({
      ok: false,
      code: REQUEST_SCHEMA_FAILURE_CODE,
    });
  });
});

it("authorizes canonical and participant tier lists via enrolled round membership in SQL", async () => {
  const conditions: { sql: string; params: unknown[] }[] = [];
  const database = createMockDb({
    selectResults: [[{ id: tierListId }], []],
    onSelectWhere(condition) {
      if (condition) {
        const { sql, params } = new PgDialect().sqlToQuery(condition);
        conditions.push({ sql, params });
      }
    },
  });
  const { res, state } = createMockResponse();
  await getTierList(createMockConfig(database)).handler(
    await authenticatedRequest({ params: { id: tierListId } }, callerId),
    res,
  );
  expect(state.statusCode).toBe(403);
  expect(conditions[1]).toEqual({
    sql: '(((("round"."tier_list_id" = $1) or ("round"."participant_tier_lists_ids" @> $2))) and ("game"."participant_ids" @> $3))',
    params: [tierListId, [tierListId], [callerId]],
  });
});
