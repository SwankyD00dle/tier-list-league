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
import { Text } from "@/components/Text";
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
    <main className="min-h-screen bg-canvas text-text-primary">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-10">
        {!lobby ? (
          <Link href="/game" className="text-brand hover:underline">
            <Text type="inherit">← Your games</Text>
          </Link>
        ) : null}
        {state.kind === "loading" ? (
          <Text as="p" type="inherit" role="status">
            Loading game…
          </Text>
        ) : null}
        {state.kind === "error" ? (
          <div
            className="rounded-2xl border border-danger-border bg-danger-surface p-6"
            role="alert"
          >
            <Text as="h1" type="inherit" className="font-semibold text-xl">
              {state.status === 401
                ? "Log in to view this game"
                : state.status === 403
                  ? "You do not have access to this game"
                  : state.status === 404
                    ? "Game not found"
                    : "We could not load this game"}
            </Text>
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
                    className="-ml-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted hover:text-text-primary focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <Icon name="back" size={20} />
                  </Link>
                  <Text
                    as="h1"
                    type="inherit"
                    className="min-w-0 break-words font-bold text-3xl leading-none"
                  >
                    {lobby.game.name}
                  </Text>
                  {isAdmin ? <Badge>Admin</Badge> : null}
                  <Badge>
                    {lobby.game.pointsTarget
                      ? `${lobby.game.pointsTarget} Points`
                      : `${lobby.game.roundCount} Rounds/player`}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-text-muted text-sm">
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
              <Text as="p" type="secondary" className="mt-2 whitespace-pre-wrap">
                {lobby.game.description}
              </Text>
              {isAdmin && lobby.game.status === "lobby" ? (
                <Button
                  variant="tertiary"
                  textType="brand"
                  type="button"
                  className="mt-3 underline"
                  disabled={!!loadError}
                  onClick={() => setEditingGame(true)}
                >
                  Edit game settings
                </Button>
              ) : null}
            </header>
            {lobby.game.status === "finished" ? (
              <section className="rounded-2xl border border-accent-border bg-accent-surface p-6">
                <Text as="h2" type="inherit" className="font-bold text-2xl">
                  {lobby.game.winnerIds.length > 1 ? "Joint winners" : "Game winner"}:{" "}
                  {lobby.game.winnerIds.map(name).join(", ")}
                </Text>
                {lobby.game.finishedAt ? (
                  <Text as="p" type="inherit">
                    Finished{" "}
                    <Text as="time" type="inherit" dateTime={lobby.game.finishedAt}>
                      {new Date(lobby.game.finishedAt).toLocaleString()}
                    </Text>
                  </Text>
                ) : null}
                <Text as="p" type="inherit">
                  All rounds remain available below.
                </Text>
              </section>
            ) : null}
            {lobby.game.status === "active"
              ? lobby.rounds
                  .filter((round) => round.phase !== "finalized")
                  .map((round) => (
                    <Text
                      as="p"
                      type="accent"
                      key={round.id}
                      className="rounded-xl bg-accent-surface p-4"
                    >
                      {round.hostedBy
                        ? `${name(round.hostedBy)}’s turn to host`
                        : "Waiting for the admin to assign a host"}{" "}
                      · Round {round.roundNumber}
                    </Text>
                  ))
              : null}
            {error ? (
              <Text as="p" type="dangerStrong" role="alert">
                {error}
              </Text>
            ) : null}

            <section aria-label="Rounds">
              {lobby.rounds.length === 0 ? (
                <Text as="p" type="secondary" className="mt-3">
                  No rounds yet.{" "}
                  {isAdmin
                    ? "Choose a host to start the game."
                    : "Waiting for the admin to start the game."}
                </Text>
              ) : (
                <ol className="flex flex-col gap-4">
                  {lobby.rounds.map((round) => (
                    <li
                      key={round.id}
                      className="relative rounded-xl border border-border bg-surface p-4 shadow-sm transition-[border-color,box-shadow] duration-150 hover:border-brand hover:shadow-md"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <Text
                          as="h3"
                          type="inherit"
                          className="min-w-0 flex-1 font-medium leading-body"
                        >
                          <Button
                            variant="unstyled"
                            type="button"
                            aria-label={`Open round ${round.roundNumber}`}
                            className="w-full cursor-pointer text-left after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand"
                            onClick={() => setSelectedRound(round.id)}
                          >
                            <Text
                              as="span"
                              type="inherit"
                              className="relative z-10 flex flex-wrap items-center gap-x-1 gap-y-2 break-words"
                            >
                              <Text as="span" type="inherit">
                                Round {round.roundNumber} · Host:
                              </Text>{" "}
                              {round.hostedBy ? (
                                <Text
                                  as="span"
                                  type="inherit"
                                  className="inline-flex max-w-full items-center gap-2"
                                >
                                  <Text
                                    as="span"
                                    type="inherit"
                                    aria-hidden="true"
                                    className="inline-flex shrink-0"
                                  >
                                    <Avatar
                                      name={name(round.hostedBy)}
                                      url={
                                        lobby.users.find((user) => user.id === round.hostedBy)
                                          ?.avatarUrl
                                      }
                                      size="sm"
                                    />
                                  </Text>
                                  <Text as="span" type="inherit" className="min-w-0 break-words">
                                    {name(round.hostedBy)}
                                  </Text>
                                </Text>
                              ) : (
                                "Unassigned"
                              )}{" "}
                              <Text as="span" type="inherit">
                                ·
                              </Text>{" "}
                              <Text as="span" type="inherit">
                                {round.phase === "awaiting_host"
                                  ? "Waiting for host submission"
                                  : round.phase === "guessing"
                                    ? "Guessing open"
                                    : round.phase === "judging"
                                      ? "Waiting for host to judge"
                                      : "Finalized"}
                              </Text>
                              <WaitingOn game={lobby.game} rounds={[round]} users={lobby.users} />
                            </Text>
                          </Button>
                        </Text>
                        {round.endsAt && round.phase !== "finalized" ? (
                          <Button
                            variant="unstyled"
                            textType="inherit"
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
                          textType="brand"
                          type="button"
                          disabled={busy || !!loadError}
                          className="relative z-10 mt-3 underline"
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
                  <Text as="label" type="inherit" className="flex flex-col gap-1">
                    Host
                    <Text
                      as="select"
                      type="inherit"
                      className={inputClasses}
                      aria-label="Host"
                      value={selectedHost}
                      onChange={(event) => setHostId(event.target.value)}
                      required
                      disabled={busy || !!loadError}
                    >
                      {lobby.game.participants.map((userId) => (
                        <Text as="option" type="inherit" key={userId} value={userId}>
                          {name(userId)}
                        </Text>
                      ))}
                    </Text>
                  </Text>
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
