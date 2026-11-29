import type {
  GetGameResponse,
  GetRoundResponse,
  GetTierListResponse,
} from "@tier-list-league/api-schema";

export type Game = GetGameResponse["game"];
export type Round = GetRoundResponse["round"];
export type TierList = GetTierListResponse["tierList"];
export const tiers = ["SS", "S", "A", "B", "C", "D", "E", "F"] as const;
export const buttonClass =
  "rounded-lg bg-[#5865F2] px-4 py-2 font-medium text-white disabled:opacity-50";
export const inputClass = "min-w-0 rounded-lg border border-gray-300 px-3 py-2";
export const phaseLabel = {
  awaiting_host: "Waiting for host submission",
  guessing: "Guessing open",
  judging: "Waiting for host to judge",
  finalized: "Finalized",
};
export function expired(round: Round) {
  return !!round.endsAt && Date.parse(round.endsAt) <= Date.now();
}
