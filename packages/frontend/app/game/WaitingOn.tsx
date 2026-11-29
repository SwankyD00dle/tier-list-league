import type {
  GetGameResponse,
  GetRoundResponse,
  ListUsersResponse,
} from "@tier-list-league/api-schema";
import { Avatar } from "./Avatar";

export function WaitingOn({
  game,
  rounds,
  users,
}: {
  game: GetGameResponse["game"];
  rounds: GetRoundResponse["round"][];
  users: ListUsersResponse["users"];
}) {
  if (game.status !== "active") return null;
  const pending = [
    ...new Set(
      rounds.flatMap((round) => {
        if (round.phase === "finalized") return [];
        if (round.phase === "guessing") return round.pendingGuessers;
        const responsible = round.hostedBy ?? game.createdBy;
        return responsible ? [responsible] : [];
      }),
    ),
  ].filter((id) => game.participants.includes(id));
  if (!pending.length) return null;
  const name = (id: string) => users.find((user) => user.id === id)?.name ?? "Unknown player";
  const visible = pending.slice(0, 5);
  return (
    <>
      {" · "}
      <span
        className="inline-flex items-center gap-2 align-middle"
        title={`Waiting on: ${pending.map(name).join(", ")}`}
      >
        <span className="whitespace-nowrap">Waiting on:</span>
        <span className="flex -space-x-2 font-normal">
          {visible.map((id) => (
            <Avatar
              key={id}
              name={name(id)}
              url={users.find((user) => user.id === id)?.avatarUrl}
              size="sm"
              showInitial
            />
          ))}
        </span>
        {pending.length > visible.length ? (
          <span className="text-xs">+{pending.length - visible.length}</span>
        ) : null}
      </span>
    </>
  );
}
