"use client";
import type {
  GameScores,
  GetGameResponse,
  GetRoundResponse,
  ListUsersResponse,
} from "@tier-list-league/api-schema";
import { useState } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Dropdown } from "@/components/Dropdown";
import { Icon } from "@/components/Icon";
import { AddPlayerDropdown } from "./AddPlayerDropdown";
import { Avatar } from "./Avatar";

type Props = {
  game: GetGameResponse["game"];
  scores: GameScores;
  users: ListUsersResponse["users"];
  rounds: GetRoundResponse["round"][];
  currentUserId: string;
  busy: boolean;
  onAdd: (userId: string, onSuccess: () => void) => void;
  onRemove: (userId: string) => void;
};

export function MembersDropdown(props: Props) {
  const { game } = props;
  return (
    <Dropdown
      label={`Members (${game.participants.length})`}
      trigger={
        <>
          <span>{game.participants.length}</span>
          <Icon name="user" size={18} />
        </>
      }
    >
      <MembersContent {...props} />
    </Dropdown>
  );
}

function MembersContent({
  game,
  scores,
  users,
  rounds,
  currentUserId,
  busy,
  onAdd,
  onRemove,
}: Props) {
  const [addingMember, setAddingMember] = useState(false);
  const isAdmin = game.createdBy === currentUserId && game.status !== "finished";
  const name = (userId: string) =>
    users.find((user) => user.id === userId)?.name ?? "Unknown player";
  const showScores = game.status !== "lobby";
  const participants = [...game.participants].sort(
    (a, b) => (scores[b]?.total ?? 0) - (scores[a]?.total ?? 0) || name(a).localeCompare(name(b)),
  );
  return addingMember && isAdmin ? (
    <AddPlayerDropdown
      users={users.filter((user) => !game.participants.includes(user.id))}
      onBack={() => setAddingMember(false)}
      busy={busy}
      onAdd={onAdd}
    />
  ) : (
    <Dropdown.View label="Members">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold text-xl">
          <Icon name="user" size={18} className="shrink-0" />
          Members ({game.participants.length})
        </h2>
        {isAdmin ? (
          <Button
            variant="unstyled"
            type="button"
            aria-label="Add member"
            onClick={() => setAddingMember(true)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-[#5865F2]"
          >
            <Icon name="plus" size={20} />
          </Button>
        ) : null}
      </div>
      <Dropdown.ScrollArea className="max-h-80">
        <ol className="-mx-4 flex flex-col gap-2">
          {participants.map((userId, index) => (
            <li
              key={userId}
              className="group flex min-h-10 items-center gap-3 py-1 pr-6 pl-4 hover:bg-gray-50 focus-within:bg-gray-50"
            >
              {index < 3 ? (
                <span
                  role="img"
                  aria-label={`${["1st", "2nd", "3rd"][index]} place`}
                  title={`${["1st", "2nd", "3rd"][index]} place`}
                  className={`relative h-7 w-7 shrink-0 ${["text-amber-600", "text-slate-500", "text-orange-700"][index]}`}
                >
                  <Icon name="medal" size={28} />
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-[13px] text-center font-semibold text-[9px] leading-[10px]"
                  >
                    {index + 1}
                  </span>
                </span>
              ) : null}
              {index >= 3 ? (
                <Avatar
                  name={name(userId)}
                  url={users.find((user) => user.id === userId)?.avatarUrl}
                  size="sm"
                />
              ) : null}
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className="min-w-0 break-words">{name(userId)}</span>
                {userId === game.createdBy && !(showScores && (scores[userId]?.total ?? 0) > 0) ? (
                  <Badge>Admin</Badge>
                ) : null}
              </span>
              {showScores && (scores[userId]?.total ?? 0) > 0 ? (
                <span className="shrink-0 tabular-nums">{scores[userId]?.total ?? 0}</span>
              ) : null}
              {isAdmin && game.status === "lobby" && userId !== currentUserId ? (
                <Button
                  variant="unstyled"
                  type="button"
                  disabled={
                    busy || rounds.some((round) => round.hostedBy === userId && !round.winningGuess)
                  }
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-red-600 opacity-0 hover:bg-red-100 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-red-600 disabled:cursor-not-allowed disabled:text-red-300 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100"
                  aria-label={`Remove ${name(userId)}`}
                  title={`Remove ${name(userId)}`}
                  onClick={() => onRemove(userId)}
                >
                  <Icon name="minus" size={20} />
                </Button>
              ) : null}
            </li>
          ))}
        </ol>
      </Dropdown.ScrollArea>
    </Dropdown.View>
  );
}
