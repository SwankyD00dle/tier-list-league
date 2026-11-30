import type { ListGamesResponse, ListUsersResponse } from "@tier-list-league/api-schema";
import Link from "next/link";
import { Badge } from "@/components/Badge";
import { Text } from "@/components/Text";
import { Avatar } from "./Avatar";
import { GameStatus } from "./GameStatus";

type Game = ListGamesResponse["games"][number];
type UserSummary = ListUsersResponse["users"][number];

type GameCardProps = {
  game: Game;
  currentUserId: string;
  usersById: Map<string, UserSummary>;
  /**
   * Highlights the card when it is the current user's turn to act. Wiring this to
   * real turn state needs per-round data (host + submission status), which is not
   * available from the games list endpoint yet, so it stays off for now.
   */
  needsAction?: boolean;
};

const MAX_VISIBLE_AVATARS = 5;

export function GameCard({ game, currentUserId, usersById, needsAction = false }: GameCardProps) {
  const isAdmin = game.createdBy === currentUserId;
  const currentRound = game.rounds.length;
  const totalRounds = game.roundCount * game.participants.length;

  const visibleParticipants = game.participants.slice(0, MAX_VISIBLE_AVATARS);
  const hiddenCount = game.participants.length - visibleParticipants.length;

  function displayName(userId: string): string {
    if (userId === currentUserId) {
      return "You";
    }
    return usersById.get(userId)?.name ?? "Unknown player";
  }

  return (
    <Link
      href={`/game/${encodeURIComponent(game.id)}`}
      aria-label={game.name}
      className={`flex flex-col gap-4 rounded-2xl border bg-surface p-5 shadow-sm transition-[border-color,box-shadow] duration-150 hover:border-brand hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2 ${
        needsAction ? "border-brand ring-2 ring-brand-ring" : "border-border"
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Text as="h2" type="primary" className="truncate font-semibold text-lg">
              {game.name}
            </Text>
            {isAdmin ? <Badge>Admin</Badge> : null}
          </div>
          <div className="flex shrink-0 items-center gap-2 text-text-secondary text-sm">
            <Text as="span" type="inherit">
              {game.pointsTarget === null
                ? `Round ${currentRound}/${totalRounds}`
                : `FT ${game.pointsTarget}`}
            </Text>
            <GameStatus status={game.status} />
          </div>
        </div>
        {game.description ? (
          <Text as="p" type="muted" className="mt-1 line-clamp-2 text-sm">
            {game.description}
          </Text>
        ) : null}
      </div>

      {needsAction ? (
        <Text as="p" type="brand" className="font-medium text-sm">
          Your turn is pending
        </Text>
      ) : null}

      <div className="mt-auto flex items-center justify-between">
        <div className="flex items-center">
          <div className="flex -space-x-2">
            {visibleParticipants.map((userId) => (
              <Avatar
                key={userId}
                name={displayName(userId)}
                url={usersById.get(userId)?.avatarUrl}
                size="sm"
              />
            ))}
          </div>
          {hiddenCount > 0 ? (
            <Text as="span" type="muted" className="ml-2 text-xs">
              +{hiddenCount}
            </Text>
          ) : null}
        </div>
        <Text as="span" type="muted" className="text-xs">
          {game.participants.length} {game.participants.length === 1 ? "player" : "players"}
        </Text>
      </div>
    </Link>
  );
}
