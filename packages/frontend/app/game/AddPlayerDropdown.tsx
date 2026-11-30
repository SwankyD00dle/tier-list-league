"use client";

import type { ListUsersResponse } from "@tier-list-league/api-schema";
import { useState } from "react";
import { Button } from "@/components/Button";
import { Dropdown } from "@/components/Dropdown";
import { Icon } from "@/components/Icon";

type Props = {
  users: ListUsersResponse["users"];
  busy: boolean;
  onBack: () => void;
  onAdd: (userId: string, onSuccess: () => void) => void;
};

export function AddPlayerDropdown({ users, busy, onAdd, onBack }: Props) {
  const [query, setQuery] = useState("");
  const matches = users.filter((user) =>
    user.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <Dropdown.View label="Add member" onBack={onBack}>
      <div className="flex items-center gap-2">
        <Button
          variant="unstyled"
          type="button"
          aria-label="Back to members"
          title="Back to members"
          onClick={onBack}
          className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-[#5865F2]"
        >
          <Icon name="back" size={20} />
        </Button>
        <div className="relative min-w-0 flex-1">
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
          />
          <input
            type="search"
            aria-label="Search for players"
            placeholder="Search for players"
            value={query}
            disabled={busy}
            className="w-full min-w-0 rounded-lg border border-gray-300 py-2 pr-3 pl-9 text-sm"
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </div>
      </div>
      {matches.length ? (
        <Dropdown.ScrollArea className="max-h-96">
          <ul>
            {matches.map((user) => (
              <li key={user.id}>
                <Button
                  variant="unstyled"
                  type="button"
                  aria-label={`Add ${user.name}`}
                  disabled={busy}
                  className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-2 focus-visible:outline-[#5865F2] disabled:opacity-50"
                  onClick={() => {
                    if (busy) return;
                    onAdd(user.id, onBack);
                  }}
                >
                  <span className="min-w-0 break-words">{user.name}</span>
                  <Icon
                    name="plus"
                    size={16}
                    className="shrink-0 text-gray-600 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                  />
                </Button>
              </li>
            ))}
          </ul>
        </Dropdown.ScrollArea>
      ) : (
        <p role="status" className="text-gray-500 text-sm">
          {users.length ? "No players found." : "No players available to add."}
        </p>
      )}
    </Dropdown.View>
  );
}
