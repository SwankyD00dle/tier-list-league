"use client";

import type {
  GetGameResponse,
  GetRoundResponse,
  ListUsersResponse,
  MeResponse,
} from "@tier-list-league/api-schema";
import Link from "next/link";
import { useParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { type ApiResult, api } from "@/api/api";
import { Badge } from "@/components/Badge";
import { Icon } from "@/components/Icon";
import { SignInForm } from "@/components/SignInForm";
import { GameStatus } from "../GameStatus";
import { HostSubmissionModal } from "../HostSubmissionModal";
import { MembersDropdown } from "../MembersDropdown";

type Lobby = {
  user: MeResponse;
  game: GetGameResponse["game"];
  users: ListUsersResponse["users"];
  rounds: GetRoundResponse["round"][];
};
type LoadState =
  | { kind: "loading" }
  | { kind: "error"; status: number; message: string }
  | { kind: "ready"; lobby: Lobby };

const buttonClass = "rounded-lg bg-[#5865F2] px-4 py-2 font-medium text-white disabled:opacity-50";
const inputClass = "rounded-lg border border-gray-300 px-3 py-2";

export default function GameLobbyPage() {
  const { id } = useParams<{ id: string }>();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hostId, setHostId] = useState("");
  const [submissionRound, setSubmissionRound] = useState<GetRoundResponse["round"] | null>(null);

  // A successful mutation or explicit retry must reload the authoritative game state.
  // biome-ignore lint/correctness/useExhaustiveDependencies: revision is the reload trigger.
  useEffect(() => {
    let cancelled = false;
    setState((previous) =>
      previous.kind === "ready" && previous.lobby.game.id === id ? previous : { kind: "loading" },
    );
    async function load() {
      const me = await api.me();
      if (cancelled) return;
      if (!me.ok) {
        setState({ kind: "error", status: me.status, message: me.message });
        return;
      }
      const gameResult = await api.getGame(id);
      if (cancelled) return;
      if (!gameResult.ok) {
        setState({ kind: "error", status: gameResult.status, message: gameResult.message });
        return;
      }
      const game = gameResult.data.game;
      const roundResults = await Promise.all(game.rounds.map((roundId) => api.getRound(roundId)));
      if (cancelled) return;
      const roundFailure = roundResults.find((result) => !result.ok);
      if (roundFailure && !roundFailure.ok) {
        setState({ kind: "error", status: roundFailure.status, message: roundFailure.message });
        return;
      }
      const rounds = roundResults
        .flatMap((result) => (result.ok ? [result.data.round] : []))
        .sort((a, b) => a.roundNumber - b.roundNumber);
      const userIds = [
        ...new Set([
          ...game.participants,
          ...rounds.flatMap((round) => (round.hostedBy ? [round.hostedBy] : [])),
        ]),
      ];
      const usersResult =
        game.createdBy === me.data.id
          ? await api.listUsers()
          : await Promise.all(userIds.map((userId) => api.getUser(userId))).then(
              (results): ApiResult<ListUsersResponse> => {
                const failure = results.find((result) => !result.ok);
                if (failure && !failure.ok) return failure;
                return {
                  ok: true,
                  status: 200,
                  data: {
                    ok: true,
                    users: results.flatMap((result) => (result.ok ? [result.data.user] : [])),
                  },
                };
              },
            );
      if (cancelled) return;
      if (!usersResult.ok) {
        setState({ kind: "error", status: usersResult.status, message: usersResult.message });
        return;
      }
      setHostId((selected) =>
        game.participants.includes(selected)
          ? selected
          : game.createdBy && game.participants.includes(game.createdBy)
            ? game.createdBy
            : "",
      );
      setState({
        kind: "ready",
        lobby: {
          user: me.data,
          game,
          users: usersResult.data.users,
          rounds,
        },
      });
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, revision]);

  async function mutate(action: () => Promise<ApiResult<unknown>>, onSuccess?: () => void) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await action();
    if (result.ok) {
      onSuccess?.();
      setRevision((value) => value + 1);
    } else {
      setError(result.message);
    }
    setBusy(false);
  }

  function createRound(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hostId) return;
    void mutate(
      () => api.createRound(id, { hostedBy: hostId, expectedRoundCount: 0 }),
      () => {
        setHostId("");
      },
    );
  }

  const lobby = state.kind === "ready" ? state.lobby : null;
  const isAdmin = lobby?.game.createdBy === lobby?.user.id;
  const name = (userId: string) =>
    lobby?.users.find((user) => user.id === userId)?.name ?? "Unknown player";

  return (
    <main className="min-h-screen bg-gray-50 text-gray-900">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-10">
        {!lobby ? (
          <Link href="/game" className="text-[#5865F2] hover:underline">
            ← Your games
          </Link>
        ) : null}
        {state.kind === "loading" ? <p role="status">Loading game…</p> : null}
        {state.kind === "error" ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6" role="alert">
            <h1 className="font-semibold text-xl">
              {state.status === 401
                ? "Log in to view this game"
                : state.status === 403
                  ? "You do not have access to this game"
                  : state.status === 404
                    ? "Game not found"
                    : "We could not load this game"}
            </h1>
            {state.status === 401 ? (
              <SignInForm onSignedIn={() => setRevision((value) => value + 1)} />
            ) : state.status !== 403 && state.status !== 404 ? (
              <button
                type="button"
                className={`${buttonClass} mt-3`}
                onClick={() => setRevision((value) => value + 1)}
              >
                Try again
              </button>
            ) : null}
          </div>
        ) : null}
        {lobby ? (
          <>
            {submissionRound ? (
              <HostSubmissionModal
                round={submissionRound}
                userId={lobby.user.id}
                onClose={() => setSubmissionRound(null)}
                onSubmitted={() => {
                  setSubmissionRound(null);
                  setRevision((value) => value + 1);
                }}
              />
            ) : null}
            <header>
              <div className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-2">
                  <Link
                    href="/game"
                    aria-label="Back to your games"
                    title="Back to your games"
                    className="-ml-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-[#5865F2]"
                  >
                    <Icon name="back" size={20} />
                  </Link>
                  <h1 className="min-w-0 break-words font-bold text-3xl leading-none">
                    {lobby.game.name}
                  </h1>
                  {isAdmin ? <Badge>Admin</Badge> : null}
                  <Badge>{lobby.game.roundCount} Rounds</Badge>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-gray-500 text-sm">
                  <MembersDropdown
                    game={lobby.game}
                    users={lobby.users}
                    rounds={lobby.rounds}
                    currentUserId={lobby.user.id}
                    busy={busy}
                    onAdd={(userId, onSuccess) =>
                      void mutate(() => api.addParticipant(id, { userId }), onSuccess)
                    }
                    onRemove={(userId) => void mutate(() => api.removeParticipant(id, userId))}
                  />
                  <GameStatus status={lobby.game.status} />
                </div>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-gray-600">{lobby.game.description}</p>
            </header>
            {error ? (
              <p role="alert" className="text-red-700">
                {error}
              </p>
            ) : null}

            <section
              className="rounded-2xl border border-gray-200 bg-white p-6"
              aria-labelledby="rounds-title"
            >
              <h2 id="rounds-title" className="font-semibold text-xl">
                Rounds
              </h2>
              {lobby.rounds.length === 0 ? (
                <p className="mt-3 text-gray-600">
                  No rounds yet.{" "}
                  {isAdmin
                    ? "Choose a host to start the game."
                    : "Waiting for the admin to start the game."}
                </p>
              ) : (
                <ol className="mt-4 flex flex-col gap-4">
                  {lobby.rounds.map((round) => (
                    <li key={round.id}>
                      <h3 className="font-medium">
                        Round {round.roundNumber}
                        {round.topic ? `: ${round.topic}` : ""}
                      </h3>
                      <p className="text-gray-600 text-sm">
                        Host: {round.hostedBy ? name(round.hostedBy) : "Unassigned"} ·{" "}
                        {round.phase === "awaiting_host"
                          ? "Waiting for host submission"
                          : round.phase === "guessing"
                            ? "Guessing open"
                            : round.phase === "judging"
                              ? "Waiting for host to judge"
                              : "Finalized"}
                      </p>
                      {lobby.game.status === "active" &&
                      round.phase === "awaiting_host" &&
                      round.hostedBy === lobby.user.id &&
                      lobby.game.participants.includes(lobby.user.id) ? (
                        <button
                          type="button"
                          className={`${buttonClass} mt-3`}
                          disabled={busy}
                          onClick={() => setSubmissionRound(round)}
                        >
                          Submit tier list
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
              {isAdmin && lobby.rounds.length === 0 ? (
                <form onSubmit={createRound} className="mt-5 flex flex-col gap-3">
                  <label className="flex flex-col gap-1">
                    Host
                    <select
                      className={inputClass}
                      value={hostId}
                      onChange={(event) => setHostId(event.target.value)}
                      required
                      disabled={busy}
                    >
                      {lobby.game.participants.map((userId) => (
                        <option key={userId} value={userId}>
                          {name(userId)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="submit"
                    className={`${buttonClass} self-start`}
                    disabled={busy || !lobby.game.participants.includes(hostId)}
                  >
                    Start first round
                  </button>
                </form>
              ) : null}
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
