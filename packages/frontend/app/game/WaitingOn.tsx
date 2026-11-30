import type {
  GetGameResponse,
  GetRoundResponse,
  ListUsersResponse,
} from "@tier-list-league/api-schema";
import { Text } from "@/components/Text";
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
      <Text type="inherit">{" · "}</Text>
      <Text
        as="span"
        type="inherit"
        className="inline-flex items-center gap-2 align-middle"
        title={`Waiting on: ${pending.map(name).join(", ")}`}
      >
        <Text as="span" type="inherit" className="whitespace-nowrap">
          Waiting on:
        </Text>
        <Text as="span" type="inherit" className="flex -space-x-2 font-normal">
          {visible.map((id) => (
            <Avatar
              key={id}
              name={name(id)}
              url={users.find((user) => user.id === id)?.avatarUrl}
              size="sm"
              showInitial
            />
          ))}
        </Text>
        {pending.length > visible.length ? (
          <Text as="span" type="inherit" className="text-xs">
            +{pending.length - visible.length}
          </Text>
        ) : null}
      </Text>
    </>
  );
}
