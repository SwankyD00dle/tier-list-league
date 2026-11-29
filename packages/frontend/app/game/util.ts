import type { GetRoundResponse } from "@tier-list-league/api-schema";

export const defaultTiers = ["S", "A", "B", "C", "D", "F"] as const;
export function expired(round: GetRoundResponse["round"]) {
  return !!round.endsAt && Date.parse(round.endsAt) <= Date.now();
}
