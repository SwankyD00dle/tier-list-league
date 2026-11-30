"use client";

import type {
  ListGamesResponse,
  ListUsersResponse,
  MeResponse,
} from "@tier-list-league/api-schema";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { api } from "@/api/api";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { SignInForm } from "@/components/SignInForm";
import { Text } from "@/components/Text";
import { CreateGameModal } from "./CreateGameModal";
import { GameCard } from "./GameCard";

type Game = ListGamesResponse["games"][number];
type UserSummary = ListUsersResponse["users"][number];
type LoadState = "loading" | "ready" | "error";

export default function GamesPage() {
  const router = useRouter();
  const [user, setUser] = useState<MeResponse | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [usersById, setUsersById] = useState<Map<string, UserSummary>>(new Map());
  const [state, setState] = useState<LoadState>("loading");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const me = await api.me();
    if (!me.ok) {
      if (me.status === 401) {
        setUser(null);
        setState("ready");
      } else setState("error");
      return;
    }
    setUser(me.data);

    const gamesResult = await api.listGames();

    if (!gamesResult.ok) {
      setState("error");
      return;
    }

    // The API scopes games to the session; load names only for these participants.
    const users = await Promise.all(
      [...new Set(gamesResult.data.games.flatMap((game) => game.participants))].map((id) =>
        api.getUser(id),
      ),
    );
    setUsersById(
      new Map<string, UserSummary>(
        users.flatMap((result) => (result.ok ? [[result.data.user.id, result.data.user]] : [])),
      ),
    );
    setGames(
      gamesResult.data.games.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
    );
    setState("ready");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (state === "loading") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas text-text-primary">
        <Text as="p" type="secondary" className="text-lg">
          Loading…
        </Text>
      </main>
    );
  }

  if (!user && state !== "error") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas text-text-primary">
        <Text as="h1" type="inherit" className="font-bold text-3xl tracking-tight">
          Your games
        </Text>
        <SignInForm onSignedIn={() => void load()} />
      </main>
    );
  }

  let content: ReactNode;
  if (state === "error") {
    content = (
      <div className="rounded-2xl border border-danger-border bg-danger-surface p-6 text-center">
        <Text as="p" type="dangerStrong">
          We could not load your games.
        </Text>
        <Button
          variant="unstyled"
          textType="dangerStrong"
          type="button"
          onClick={() => {
            setState("loading");
            void load();
          }}
          className="mt-3 rounded-lg border border-danger-disabled px-4 py-2 font-medium"
        >
          Try again
        </Button>
      </div>
    );
  } else if (games.length === 0) {
    content = (
      <div className="rounded-2xl border border-border border-dashed bg-surface p-10 text-center">
        <Text as="h2" type="primary" className="font-semibold text-lg">
          No games?
        </Text>
        <Text as="p" type="muted" className="mx-auto mt-1 max-w-sm text-sm">
          Create your first game to start playing
        </Text>
        <Button type="button" onClick={() => setCreating(true)} className="mt-4">
          Create game
        </Button>
      </div>
    );
  } else {
    content = (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {games.map((game) => (
          <GameCard
            key={game.id}
            game={game}
            currentUserId={user?.id ?? ""}
            usersById={usersById}
          />
        ))}
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-canvas text-text-primary">
      <div className="mx-auto max-w-5xl px-4 py-10">
        <header className="mb-8 flex items-center justify-between gap-4">
          <Text as="h1" type="inherit" className="font-bold text-3xl tracking-tight">
            Your games
          </Text>
          <Button
            variant="unstyled"
            textType="secondary"
            type="button"
            onClick={() => setCreating(true)}
            aria-label="Create game"
            title="Create game"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand"
          >
            <Icon name="plus" size={20} />
          </Button>
        </header>

        {content}
      </div>

      {creating ? (
        <CreateGameModal
          onClose={() => setCreating(false)}
          onCreated={(gameId) => {
            setCreating(false);
            router.push(`/game/${encodeURIComponent(gameId)}`);
          }}
        />
      ) : null}
    </main>
  );
}
