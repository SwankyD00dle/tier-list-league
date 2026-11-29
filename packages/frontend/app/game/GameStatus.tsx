import type { ListGamesResponse } from "@tier-list-league/api-schema";
import { Text } from "@/components/Text";

export function GameStatus({ status }: { status: ListGamesResponse["games"][number]["status"] }) {
  const { label, color } = {
    lobby: { label: "Not started", color: "bg-border-strong" },
    active: { label: "In progress", color: "bg-status-active" },
    finished: { label: "Finished", color: "bg-text-muted" },
  }[status];

  return (
    <Text
      as="span"
      type="inherit"
      role="img"
      aria-label={label}
      title={label}
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${color}`}
    />
  );
}
