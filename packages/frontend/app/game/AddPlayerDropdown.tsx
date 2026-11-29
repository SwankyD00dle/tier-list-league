"use client";

import type { ListUsersResponse } from "@tier-list-league/api-schema";
import { useEffect, useRef, useState } from "react";

type Props = {
  users: ListUsersResponse["users"];
  busy: boolean;
  onBack: () => void;
  onAdd: (userId: string, onSuccess: () => void) => void;
};

export function AddPlayerDropdown({ users, busy, onAdd, onBack }: Props) {
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    search.current?.focus();
  }, []);
  const matches = users.filter((user) =>
    user.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <section
      aria-label="Add member"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onBack();
        }
      }}
      className="flex flex-col gap-3"
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Back to members"
          title="Back to members"
          onClick={onBack}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-[#5865F2]"
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m12 5-7 7 7 7M5 12h14" />
          </svg>
        </button>
        <div className="relative min-w-0 flex-1">
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
          <input
            ref={search}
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
        <ul className="max-h-48 overflow-y-auto">
          {matches.map((user) => (
            <li key={user.id}>
              <button
                type="button"
                aria-label={`Add ${user.name}`}
                disabled={busy}
                className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-2 focus-visible:outline-[#5865F2] disabled:opacity-50"
                onClick={() => {
                  if (busy) return;
                  onAdd(user.id, () => {
                    onBack();
                    setQuery("");
                  });
                }}
              >
                <span className="min-w-0 break-words">{user.name}</span>
                <svg
                  aria-hidden="true"
                  className="shrink-0 text-gray-600 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="text-gray-500 text-sm">
          {users.length ? "No players found." : "No players available to add."}
        </p>
      )}
    </section>
  );
}
