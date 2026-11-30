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
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { SignInForm } from "@/components/SignInForm";
import { inputClasses } from "@/components/TextInput";
import { Avatar } from "../Avatar";
import { CreateGameModal } from "../CreateGameModal";
import { DeadlineTimer } from "../DeadlineTimer";
import { HostSubmissionModal } from "../HostSubmissionModal";
import { MembersDropdown } from "../MembersDropdown";
import { RequestError } from "../RequestError";
import { RoundDetail } from "../RoundDetail";
import { RoundSettingsModal } from "../RoundSettingsModal";
import { expired } from "../util";
import { WaitingOn } from "../WaitingOn";

type Lobby = {
  user: MeResponse;
  game: GetGameResponse["game"];
  users: ListUsersResponse["users"];
  rounds: GetRoundResponse["round"][];
  scores: GameScores;
};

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
              <Button type="button" className="mt-3" onClick={() => refresh()}>
                Try again
              </Button>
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
                users={lobby.users}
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
                <div className="flex flex-wrap items-center gap-2 text-gray-500 text-sm">
                  <MembersDropdown
                    game={lobby.game}
                    users={lobby.users}
                    scores={lobby.scores}
                    rounds={lobby.rounds}
                    currentUserId={lobby.user.id}
                    busy={busy || !!loadError}
                    onAdd={(userId, onSuccess) =>
                      void mutate(() => api.addParticipant(id, { userId }), onSuccess)
                    }
                    onRemove={(userId) => void mutate(() => api.removeParticipant(id, userId))}
                  />
                </div>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-gray-600">{lobby.game.description}</p>
              {isAdmin && lobby.game.status === "lobby" ? (
                <Button
                  variant="tertiary"
                  type="button"
                  className="mt-3"
                  disabled={!!loadError}
                  onClick={() => setEditingGame(true)}
                >
                  Edit game settings
                </Button>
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
            {error ? (
              <p role="alert" className="text-red-700">
                {error}
              </p>
            ) : null}

            <section aria-label="Rounds">
              {lobby.rounds.length === 0 ? (
                <p className="mt-3 text-gray-600">
                  No rounds yet.{" "}
                  {isAdmin
                    ? "Choose a host to start the game."
                    : "Waiting for the admin to start the game."}
                </p>
              ) : (
                <ol className="flex flex-col gap-4">
                  {lobby.rounds.map((round) => (
                    <li
                      key={round.id}
                      className="relative rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-[border-color,box-shadow] duration-150 hover:border-[#5865F2] hover:shadow-md"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="min-w-0 flex-1 font-medium leading-6">
                          <Button
                            variant="unstyled"
                            type="button"
                            aria-label={`Open round ${round.roundNumber}`}
                            className="w-full cursor-pointer text-left after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-[#5865F2]"
                            onClick={() => setSelectedRound(round.id)}
                          >
                            <span className="relative z-10 flex flex-wrap items-center gap-x-1 gap-y-2 break-words">
                              <span>Round {round.roundNumber} · Host:</span>{" "}
                              {round.hostedBy ? (
                                <span className="inline-flex max-w-full items-center gap-2">
                                  <span aria-hidden="true" className="inline-flex shrink-0">
                                    <Avatar
                                      name={name(round.hostedBy)}
                                      url={
                                        lobby.users.find((user) => user.id === round.hostedBy)
                                          ?.avatarUrl
                                      }
                                      size="sm"
                                    />
                                  </span>
                                  <span className="min-w-0 break-words">
                                    {name(round.hostedBy)}
                                  </span>
                                </span>
                              ) : (
                                "Unassigned"
                              )}{" "}
                              <span>·</span>{" "}
                              <span>
                                {round.phase === "awaiting_host"
                                  ? "Waiting for host submission"
                                  : round.phase === "guessing"
                                    ? "Guessing open"
                                    : round.phase === "judging"
                                      ? "Waiting for host to judge"
                                      : "Finalized"}
                              </span>
                              <WaitingOn game={lobby.game} rounds={[round]} users={lobby.users} />
                            </span>
                          </Button>
                        </h3>
                        {round.endsAt && round.phase !== "finalized" ? (
                          <Button
                            variant="unstyled"
                            type="button"
                            tabIndex={-1}
                            aria-label={`View round ${round.roundNumber} deadline`}
                            onClick={() => setSelectedRound(round.id)}
                            className="relative z-10 flex shrink-0 cursor-pointer items-center whitespace-nowrap text-right"
                          >
                            <DeadlineTimer
                              endsAt={round.endsAt}
                              pending={
                                lobby.game.status === "active" &&
                                lobby.game.participants.includes(lobby.user.id) &&
                                (round.phase === "guessing"
                                  ? round.pendingGuessers.includes(lobby.user.id)
                                  : round.hostedBy === lobby.user.id)
                              }
                            />
                          </Button>
                        ) : null}
                      </div>
                      {isAdmin &&
                      lobby.game.status === "active" &&
                      round.phase === "awaiting_host" ? (
                        <Button
                          variant="tertiary"
                          type="button"
                          disabled={busy || !!loadError}
                          className="relative z-10 mt-3"
                          onClick={() => setSettingsRound(round.id)}
                        >
                          Edit round settings
                        </Button>
                      ) : null}
                      {lobby.game.status === "active" &&
                      round.phase === "awaiting_host" &&
                      round.hostedBy === lobby.user.id &&
                      lobby.game.participants.includes(lobby.user.id) ? (
                        <Button
                          type="button"
                          className="relative z-10 mt-3"
                          disabled={busy || !!loadError || expired(round)}
                          onClick={() => setSubmissionRound(round)}
                        >
                          Submit tier list
                        </Button>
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
                      className={inputClasses}
                      aria-label="Host"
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
                  <Button
                    type="submit"
                    className="self-start"
                    disabled={
                      busy || !!loadError || !lobby.game.participants.includes(selectedHost)
                    }
                  >
                    Start first round
                  </Button>
                </form>
              ) : null}
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
