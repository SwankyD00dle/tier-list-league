import { describe, expect, it } from "vitest";
import { submitTierListResponseSchema } from "../schema/round-tier-list-schema";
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
  it("still requires all eight tiers and string items", () => {
    const { F: _removed, ...missingTier } = tierList.data;
    expect(
      getTierListResponseSchema.safeParse({
        ok: true,
        tierList: { ...tierList, data: missingTier },
      }).success,
    ).toBe(false);
    expect(
      getTierListResponseSchema.safeParse({
        ok: true,
        tierList: { ...tierList, data: { ...tierList.data, SS: [123] } },
      }).success,
    ).toBe(false);
  });
});
