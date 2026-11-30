import type {
  GetGameResponse,
  GetRoundResponse,
  ListUsersResponse,
} from "@tier-list-league/api-schema";
import { Text } from "@/components/Text";
import { AvatarStack } from "./AvatarStack";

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
  const pendingUsers = pending.map((id) => {
    const user = users.find((user) => user.id === id);
    return { id, name: user?.name ?? "Unknown player", url: user?.avatarUrl };
  });
  return (
    <>
      <Text type="inherit">{" · "}</Text>
      <Text
        as="span"
        type="inherit"
        className="inline-flex items-center gap-2 align-middle"
        title={`Waiting on: ${pendingUsers.map((user) => user.name).join(", ")}`}
      >
        <Text as="span" type="inherit" className="whitespace-nowrap">
          Waiting on:
        </Text>
        <AvatarStack users={pendingUsers} />
      </Text>
    </>
  );
}
