"use client";

import type {
  GameScores,
  GetGameResponse,
  GetRoundResponse,
  ListUsersResponse,
  MeResponse,
} from "@tier-list-league/api-schema";
import Link from "next/link";
import { useParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { type ApiResult, api } from "@/api/api";
import { usePolling } from "@/api/usePolling";
import { Badge } from "@/components/Badge";
import { Icon } from "@/components/Icon";
import { SignInForm } from "@/components/SignInForm";
import { CreateGameModal } from "../CreateGameModal";
import { GameStatus } from "../GameStatus";
import { expired } from "../game-ui";
import { HostSubmissionModal } from "../HostSubmissionModal";
import { MembersDropdown } from "../MembersDropdown";
import { RequestError } from "../RequestError";
import { RoundDetail } from "../RoundDetail";
import { RoundSettingsModal } from "../RoundSettingsModal";

type Lobby = {
  user: MeResponse;
  game: GetGameResponse["game"];
  users: ListUsersResponse["users"];
  rounds: GetRoundResponse["round"][];
  scores: GameScores;
};
const buttonClass = "rounded-lg bg-[#5865F2] px-4 py-2 font-medium text-white disabled:opacity-50";
const inputClass = "rounded-lg border border-gray-300 px-3 py-2";

export default function GameLobbyPage() {
  const { id } = useParams<{ id: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hostId, setHostId] = useState("");
  const [submissionRound, setSubmissionRound] = useState<GetRoundResponse["round"] | null>(null);
  const [selectedRound, setSelectedRound] = useState<string | null>(null);
  const [settingsRound, setSettingsRound] = useState<string | null>(null);
  const [editingGame, setEditingGame] = useState(false);
  const {
    data: lobby,
    error: loadError,
    refresh,
    update,
  } = usePolling<Lobby>(id, async () => {
    const me = await api.me();
    if (!me.ok) return me;
    const gameResult = await api.getGame(id);
    if (!gameResult.ok) return gameResult;
    const game = gameResult.data.game;
    const roundResults = await Promise.all(game.rounds.map(api.getRound));
    const failure = roundResults.find((result) => !result.ok);
    if (failure && !failure.ok) return failure;
    const rounds = roundResults
      .flatMap((result) => (result.ok ? [result.data.round] : []))
      .sort((a, b) => a.roundNumber - b.roundNumber);
    const scores = await api.getGameScores(id);
    if (!scores.ok) return scores;
    const userIds = [
      ...new Set([
        ...game.participants,
        ...Object.keys(scores.data.scores),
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
    if (!usersResult.ok) return usersResult;
    return {
      ok: true,
      status: 200,
      data: {
        user: me.data,
        game,
        rounds,
        scores: scores.data.scores,
        users: usersResult.data.users,
      },
    };
  });
  const state = lobby
    ? { kind: "ready" as const }
    : loadError
      ? { kind: "error" as const, ...loadError }
      : { kind: "loading" as const };
  const selectedHost = lobby?.game.participants.includes(hostId)
    ? hostId
    : lobby?.game.participants.includes(lobby.game.createdBy ?? "")
      ? (lobby.game.createdBy ?? "")
      : (lobby?.game.participants[0] ?? "");

  async function mutate(action: () => Promise<ApiResult<unknown>>, onSuccess?: () => void) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await action();
    if (result.ok) {
      onSuccess?.();
      refresh();
    } else {
      setError(result.message);
      if ([401, 403, 409].includes(result.status)) refresh();
    }
    setBusy(false);
  }

  function createRound(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedHost) return;
    void mutate(
      () => api.createRound(id, { hostedBy: selectedHost, expectedRoundCount: 0 }),
      () => {
        setHostId("");
      },
    );
  }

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
              <SignInForm onSignedIn={() => refresh()} />
            ) : state.status !== 403 && state.status !== 404 ? (
              <button type="button" className={`${buttonClass} mt-3`} onClick={() => refresh()}>
                Try again
              </button>
            ) : null}
          </div>
        ) : null}
        {lobby ? (
          <>
            {loadError ? <RequestError error={loadError} retry={refresh} /> : null}
            {selectedRound ? (
              <RoundDetail
                roundId={selectedRound}
                game={lobby.game}
                userId={lobby.user.id}
                name={name}
                onClose={() => setSelectedRound(null)}
                onRefresh={refresh}
                disabled={!!loadError}
                onScored={(result) => {
                  update((current) => ({
                    ...current,
                    game: result.game,
                    scores: result.scores,
                    rounds: [
                      ...current.rounds.map((round) =>
                        round.id === result.round.id
                          ? ({
                              ...round,
                              phase: "finalized",
                              winningGuess: result.round.winningGuess,
                              honorableMentionDetails: result.round.honorableMentions,
                              scoreDeltas: result.round.scoreDeltas,
                            } as GetRoundResponse["round"])
                          : round,
                      ),
                      ...(result.nextRound &&
                      !current.rounds.some((round) => round.id === result.nextRound?.id)
                        ? [result.nextRound]
                        : []),
                    ],
                  }));
                  refresh();
                }}
              />
            ) : null}
            {editingGame && lobby.game.status === "lobby" ? (
              <CreateGameModal
                game={lobby.game}
                disabled={!!loadError}
                onClose={() => setEditingGame(false)}
                onCreated={() => {
                  setEditingGame(false);
                  refresh();
                }}
                onStale={refresh}
              />
            ) : null}
            {settingsRound
              ? lobby.rounds
                  .filter(
                    (round) =>
                      round.id === settingsRound &&
                      round.phase === "awaiting_host" &&
                      lobby.game.status === "active",
                  )
                  .map((round) => (
                    <RoundSettingsModal
                      key={`${round.id}:${round.hostedBy}`}
                      round={round}
                      disabled={!!loadError}
                      game={lobby.game}
                      name={name}
                      onClose={() => setSettingsRound(null)}
                      onSaved={() => {
                        setSettingsRound(null);
                        refresh();
                      }}
                      onRefresh={refresh}
                    />
                  ))
              : null}
            {submissionRound &&
            lobby.game.status === "active" &&
            lobby.rounds.some(
              (round) =>
                round.id === submissionRound.id &&
                round.hostedBy === lobby.user.id &&
                round.phase === "awaiting_host" &&
                round.tierList === submissionRound.tierList,
            ) ? (
              <HostSubmissionModal
                round={submissionRound}
                disabled={!!loadError}
                userId={lobby.user.id}
                onStale={refresh}
                onClose={() => setSubmissionRound(null)}
                onSubmitted={() => {
                  setSubmissionRound(null);
                  refresh();
                }}
              />
            ) : null}
            <header>
              <div className="flex flex-wrap items-center justify-between gap-4">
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
                  <Badge>
                    {lobby.game.pointsTarget
                      ? `${lobby.game.pointsTarget} Points`
                      : `${lobby.game.roundCount} Rounds/player`}
                  </Badge>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-gray-500 text-sm">
                  <MembersDropdown
                    game={lobby.game}
                    users={lobby.users}
                    rounds={lobby.rounds}
                    currentUserId={lobby.user.id}
                    busy={busy || !!loadError}
                    onAdd={(userId, onSuccess) =>
                      void mutate(() => api.addParticipant(id, { userId }), onSuccess)
                    }
                    onRemove={(userId) => void mutate(() => api.removeParticipant(id, userId))}
                  />
                  <GameStatus status={lobby.game.status} />
                </div>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-gray-600">{lobby.game.description}</p>
              {isAdmin && lobby.game.status === "lobby" ? (
                <button
                  type="button"
                  className="mt-3 text-[#5865F2] underline"
                  disabled={!!loadError}
                  onClick={() => setEditingGame(true)}
                >
                  Edit game settings
                </button>
              ) : null}
            </header>
            {lobby.game.status === "finished" ? (
              <section className="rounded-2xl border border-indigo-200 bg-indigo-50 p-6">
                <h2 className="font-bold text-2xl">
                  {lobby.game.winnerIds.length > 1 ? "Joint winners" : "Game winner"}:{" "}
                  {lobby.game.winnerIds.map(name).join(", ")}
                </h2>
                {lobby.game.finishedAt ? (
                  <p>
                    Finished{" "}
                    <time dateTime={lobby.game.finishedAt}>
                      {new Date(lobby.game.finishedAt).toLocaleString()}
                    </time>
                  </p>
                ) : null}
                <p>All rounds remain available below.</p>
              </section>
            ) : null}
            {lobby.game.status === "active"
              ? lobby.rounds
                  .filter((round) => round.phase !== "finalized")
                  .map((round) => (
                    <p key={round.id} className="rounded-xl bg-indigo-50 p-4 text-indigo-900">
                      {round.hostedBy
                        ? `${name(round.hostedBy)}’s turn to host`
                        : "Waiting for the admin to assign a host"}{" "}
                      · Round {round.roundNumber}
                    </p>
                  ))
              : null}
            <section
              className="rounded-2xl border border-gray-200 bg-white p-6"
              aria-label="Leaderboard"
            >
              <h2 className="font-semibold text-xl">Leaderboard</h2>
              <ol className="mt-3 flex flex-col gap-2">
                {[...new Set([...lobby.game.participants, ...Object.keys(lobby.scores)])]
                  .sort(
                    (a, b) =>
                      (lobby.scores[b]?.total ?? 0) - (lobby.scores[a]?.total ?? 0) ||
                      name(a).localeCompare(name(b)),
                  )
                  .map((id) => (
                    <li key={id} className="flex justify-between gap-3">
                      <span className="break-words">
                        {name(id)}
                        {lobby.game.winnerIds.includes(id) ? " · Winner" : ""}
                        {!lobby.game.participants.includes(id) ? " (former player)" : ""}
                      </span>
                      <strong className="shrink-0">{lobby.scores[id]?.total ?? 0} points</strong>
                    </li>
                  ))}
              </ol>
            </section>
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
                      <div className="mt-3 flex flex-wrap gap-3">
                        <button
                          type="button"
                          className="text-[#5865F2] underline"
                          onClick={() => setSelectedRound(round.id)}
                        >
                          Open round {round.roundNumber}
                        </button>
                        {isAdmin &&
                        lobby.game.status === "active" &&
                        round.phase === "awaiting_host" ? (
                          <button
                            type="button"
                            disabled={busy || !!loadError}
                            className="text-[#5865F2] underline"
                            onClick={() => setSettingsRound(round.id)}
                          >
                            Edit round settings
                          </button>
                        ) : null}
                      </div>
                      {round.endsAt ? (
                        <p className="mt-2 text-gray-500 text-sm">
                          Deadline: {new Date(round.endsAt).toLocaleString()}
                          {expired(round) && round.phase === "awaiting_host"
                            ? " · Expired; admin must reset the deadline."
                            : ""}
                        </p>
                      ) : null}
                      {lobby.game.status === "active" &&
                      round.phase === "awaiting_host" &&
                      round.hostedBy === lobby.user.id &&
                      lobby.game.participants.includes(lobby.user.id) ? (
                        <button
                          type="button"
                          className={`${buttonClass} mt-3`}
                          disabled={busy || !!loadError || expired(round)}
                          onClick={() => setSubmissionRound(round)}
                        >
                          Submit tier list
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
              {isAdmin && lobby.game.status === "lobby" && lobby.rounds.length === 0 ? (
                <form onSubmit={createRound} className="mt-5 flex flex-col gap-3">
                  <label className="flex flex-col gap-1">
                    Host
                    <select
                      aria-label="Host"
                      className={inputClass}
                      value={selectedHost}
                      onChange={(event) => setHostId(event.target.value)}
                      required
                      disabled={busy || !!loadError}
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
                    disabled={
                      busy || !!loadError || !lobby.game.participants.includes(selectedHost)
                    }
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
