import type { GetRoundResponse } from "@tier-list-league/api-schema";

export function expired(round: GetRoundResponse["round"]) {
  return !!round.endsAt && Date.parse(round.endsAt) <= Date.now();
}
