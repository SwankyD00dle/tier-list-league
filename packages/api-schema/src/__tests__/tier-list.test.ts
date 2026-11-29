import { describe, expect, it } from "vitest";
import {
  submitTierListRequestSchema,
  submitTierListResponseSchema,
} from "../schema/round-tier-list-schema";
import { getTierListResponseSchema } from "../schema/tier-list-schema";

const id = "550e8400-e29b-41d4-a716-446655440000";
const timestamp = "2026-11-28T00:00:00.000Z";
const entries = [
  { label: "Favorites", data: ["Pizza", "日本語"] },
  { label: "No thanks", data: [] },
];
const tierList = {
  id,
  createdBy: null,
  entries: entries.map((entry) => ({
    ...entry,
    id,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  })),
  createdAt: timestamp,
  updatedAt: timestamp,
};
describe("tier list read/write contract", () => {
  it("accepts ordered tiers with arbitrary names and empty item lists", () => {
    expect(
      submitTierListRequestSchema.parse({ params: { roundId: id }, body: { userId: id, entries } })
        .body.entries,
    ).toEqual(entries);
    const submitted = submitTierListResponseSchema.parse({ ok: true, role: "host", tierList });
    expect(
      getTierListResponseSchema.parse({ ok: true, tierList: submitted.tierList }).tierList,
    ).toEqual(tierList);
  });
  it("preserves populated colors in read and submission responses", () => {
    const colored = {
      ...tierList,
      entries: tierList.entries.map((entry) => ({ ...entry, colorHex: "#FF8040" })),
    };
    expect(getTierListResponseSchema.parse({ ok: true, tierList: colored }).tierList).toEqual(
      colored,
    );
    expect(
      submitTierListResponseSchema.parse({ ok: true, role: "host", tierList: colored }).tierList,
    ).toEqual(colored);
  });
  it("requires string labels, string arrays, and valid entry metadata", () => {
    for (const entry of [
      { label: 1, data: [] },
      { label: "S", data: [123] },
      { label: "S", data: "Pizza" },
    ]) {
      expect(
        submitTierListRequestSchema.safeParse({
          params: { roundId: id },
          body: { userId: id, entries: [entry] },
        }).success,
      ).toBe(false);
    }
    expect(
      getTierListResponseSchema.safeParse({ ok: true, tierList: { ...tierList, entries } }).success,
    ).toBe(false);
  });
});
