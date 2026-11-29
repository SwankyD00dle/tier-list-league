import type { GetRoundResponse } from "@tier-list-league/api-schema";

export const tiers = ["SS", "S", "A", "B", "C", "D", "E", "F"] as const;
export function expired(round: GetRoundResponse["round"]) {
  return !!round.endsAt && Date.parse(round.endsAt) <= Date.now();
}
