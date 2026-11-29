import type {
  GetGameResponse,
  GetRoundResponse,
  GetTierListResponse,
} from "@tier-list-league/api-schema";

export type Game = GetGameResponse["game"];
export type Round = GetRoundResponse["round"];
export type TierList = GetTierListResponse["tierList"];
export const tiers = ["SS", "S", "A", "B", "C", "D", "E", "F"] as const;
export function expired(round: Round) {
  return !!round.endsAt && Date.parse(round.endsAt) <= Date.now();
}
