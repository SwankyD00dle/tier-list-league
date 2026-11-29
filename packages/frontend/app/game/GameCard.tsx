import type { ListGamesResponse, ListUsersResponse } from "@tier-list-league/api-schema";
import Link from "next/link";
import { Avatar } from "./Avatar";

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
  const status = {
    lobby: { label: "Not started", color: "bg-gray-300" },
    active: { label: "In progress", color: "bg-emerald-500" },
    finished: { label: "Finished", color: "bg-gray-500" },
  }[game.status];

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
      className={`flex flex-col gap-4 rounded-2xl border bg-white p-5 shadow-sm transition-[border-color,box-shadow] duration-150 hover:border-[#5865F2] hover:shadow-md focus-visible:outline-2 focus-visible:outline-[#5865F2] focus-visible:outline-offset-2 ${
        needsAction ? "border-[#5865F2] ring-2 ring-[#5865F2]/30" : "border-gray-200"
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {isAdmin ? (
              <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-0.5 font-medium text-gray-600 text-xs">
                Admin
              </span>
            ) : null}
            <h2 className="truncate font-semibold text-gray-900 text-lg">{game.name}</h2>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-gray-600 text-sm">
            <span
              role="img"
              aria-label={status.label}
              title={status.label}
              className={`inline-block h-2 w-2 rounded-full ${status.color}`}
            />
            <span>
              {game.pointsTarget === null
                ? `Round ${currentRound}/${totalRounds}`
                : `FT ${game.pointsTarget}`}
            </span>
          </div>
        </div>
        {game.description ? (
          <p className="mt-1 line-clamp-2 text-gray-500 text-sm">{game.description}</p>
        ) : null}
      </div>

      {needsAction ? (
        <p className="font-medium text-[#5865F2] text-sm">Your turn is pending</p>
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
            <span className="ml-2 text-gray-500 text-xs">+{hiddenCount}</span>
          ) : null}
        </div>
        <span className="text-gray-500 text-xs">
          {game.participants.length} {game.participants.length === 1 ? "player" : "players"}
        </span>
      </div>
    </Link>
  );
}
