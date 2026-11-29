import type { ListGamesResponse } from "@tier-list-league/api-schema";

export function GameStatus({ status }: { status: ListGamesResponse["games"][number]["status"] }) {
  const { label, color } = {
    lobby: { label: "Not started", color: "bg-gray-300" },
    active: { label: "In progress", color: "bg-emerald-500" },
    finished: { label: "Finished", color: "bg-gray-500" },
  }[status];

  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${color}`}
    />
  );
}
