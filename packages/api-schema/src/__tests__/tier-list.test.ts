import { describe, expect, it } from "vitest";
import {
  submitTierListRequestSchema,
  submitTierListResponseSchema,
} from "../schema/round-tier-list-schema";
import { getTierListResponseSchema } from "../schema/tier-list-schema";

const tierList = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  createdBy: null,
  data: { SS: ["Pizza", "日本語"], S: [], A: [], B: [], C: [], D: [], E: [], F: ["Cold soup"] },
  createdAt: "2026-11-28T00:00:00.000Z",
  updatedAt: "2026-11-28T00:00:00.000Z",
};
describe("tier list read/write contract", () => {
  it("reads exactly the item strings accepted by submission, including empty tiers", () => {
    const submitted = submitTierListResponseSchema.parse({ ok: true, role: "host", tierList });
    expect(
      getTierListResponseSchema.parse({ ok: true, tierList: submitted.tierList }).tierList,
    ).toEqual(tierList);
  });
  it("accepts arbitrary tier names without requiring the default tiers", () => {
    const data = { Favorites: ["Pizza"], "No thanks": [], 日本語: ["Cold soup"] };
    const request = submitTierListRequestSchema.parse({
      params: { roundId: tierList.id },
      body: { userId: tierList.id, data },
    });
    expect(request.body.data).toEqual(data);
    expect(
      getTierListResponseSchema.parse({ ok: true, tierList: { ...tierList, data } }).tierList.data,
    ).toEqual(data);
  });
  it("still requires arrays of string items", () => {
    for (const data of [{ Favorites: [123] }, { Favorites: "Pizza" }]) {
      expect(
        getTierListResponseSchema.safeParse({
          ok: true,
          tierList: { ...tierList, data },
        }).success,
      ).toBe(false);
    }
  });
});
