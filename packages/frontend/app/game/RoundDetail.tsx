"use client";

import type {
  GetGameResponse,
  GetRoundGuessesResponse,
  GetRoundResponse,
  GetTierListResponse,
  ListUsersResponse,
  RecordGameScoreResponse,
} from "@tier-list-league/api-schema";
import { useId, useRef, useState } from "react";
import { type ApiResult, api } from "@/api/api";
import { usePolling } from "@/api/usePolling";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { TextInput } from "@/components/TextInput";
import { Avatar } from "./Avatar";
import { HostSubmissionModal } from "./HostSubmissionModal";
import { RequestError } from "./RequestError";
import { TierListDisplay } from "./TierListDisplay";
import { expired } from "./util";

type Guesses = GetRoundGuessesResponse["guesses"];
type Detail = {
  round: GetRoundResponse["round"];
  guesses: Guesses;
  lists: GetTierListResponse["tierList"][];
};
type Props = {
  roundId: string;
  game: GetGameResponse["game"];
  userId: string;
  users: ListUsersResponse["users"];
  name: (id: string) => string;
  onClose: () => void;
  onRefresh: () => void;
  onScored: (result: RecordGameScoreResponse) => void;
  disabled?: boolean;
};

export function RoundDetail(props: Props) {
  const [topicCollapse, setTopicCollapse] = useState(0);
  const { data, error, refresh } = usePolling<Detail>(
    `${props.roundId}:${props.userId}`,
    async () => {
      // Guess reads can process deadlines too. Read the round last to avoid retaining pre-expiry associations.
      const guesses = await api.getRoundGuesses(props.roundId);
      if (!guesses.ok) return guesses;
      const result = await api.getRound(props.roundId);
      if (!result.ok) return result;
      const round = result.data.round;
      const lists = await Promise.all(
        [...(round.tierList ? [round.tierList] : []), ...(round.participantTierLists ?? [])].map(
          api.getTierList,
        ),
      );
      const failure = lists.find((list) => !list.ok);
      if (failure && !failure.ok) return failure;
      return {
        ok: true,
        status: 200,
        data: {
          round,
          guesses: guesses.data.guesses,
          lists: lists.flatMap((list) => (list.ok ? [list.data.tierList] : [])),
        },
      };
    },
  );
  const reload = () => {
    refresh();
    props.onRefresh();
  };
  return (
    <Modal onClose={props.onClose}>
      <Modal.Header>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>Round {data?.round.roundNumber ?? "details"}</span>
          {data ? (
            <span className="flex min-w-0 items-center gap-1 font-normal text-gray-600">
              <span aria-hidden="true" className="mr-2">
                ·
              </span>
              Host:
              {data.round.hostedBy ? (
                <span className="flex min-w-0 items-center gap-3">
                  <Avatar
                    showInitial
                    name={props.name(data.round.hostedBy)}
                    url={props.users.find((user) => user.id === data.round.hostedBy)?.avatarUrl}
                    size="sm"
                  />
                  <span className="min-w-0 break-words">{props.name(data.round.hostedBy)}</span>
                </span>
              ) : (
                "Unassigned"
              )}
            </span>
          ) : null}
        </span>
      </Modal.Header>
      <Modal.Content
        flushTop
        onScroll={(event) =>
          setTopicCollapse(Math.min(1, Math.max(0, event.currentTarget.scrollTop / 96)))
        }
      >
        {error ? <RequestError error={error} retry={reload} /> : null}
        {!data && !error ? <p role="status">Loading round…</p> : null}
        {data ? (
          <RoundContent
            key={`${props.userId}:${data.round.id}:${data.round.hostedBy}:${data.round.tierList ?? "none"}`}
            {...props}
            detail={data}
            topicCollapse={topicCollapse}
            refresh={reload}
            disabled={props.disabled || !!error}
          />
        ) : null}
      </Modal.Content>
    </Modal>
  );
}

function RoundContent({
  detail,
  game,
  userId,
  name,
  refresh,
  onScored,
  disabled,
  topicCollapse,
}: Props & { detail: Detail; refresh: () => void; topicCollapse: number }) {
  const { round, guesses, lists } = detail;
  const ownGuess = guesses.find((guess) => guess.createdBy === userId);
  const [draft, setDraft] = useState<string | null>(null);
  const [winner, setWinner] = useState("");
  const [mentions, setMentions] = useState<Record<string, string>>({});
  const [error, setError] = useState<Extract<ApiResult<unknown>, { ok: false }> | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [awarded, setAwarded] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [editingList, setEditingList] = useState(false);
  const [topicRevealed, setTopicRevealed] = useState(false);
  const topicId = useId();
  const host = round.hostedBy === userId;
  const memberCanPlay = game.status === "active" && game.participants.includes(userId);
  const active = memberCanPlay && !disabled;
  const canGuess =
    active &&
    !host &&
    round.phase === "guessing" &&
    !expired(round) &&
    (!!ownGuess || round.pendingGuessers.includes(userId));
  const canJudge = active && host && round.phase === "judging" && !awarded;
  const cap = Math.max(0, Math.floor(game.participants.length / 5) - 1);
  const selectedMentions = Object.entries(mentions).filter(([id]) =>
    guesses.some((g) => g.id === id),
  );
  const ownList = lists.find((list) => list.createdBy === userId);
  const canonical = lists.find((list) => list.id === round.tierList);

  async function mutate(action: () => Promise<ApiResult<unknown>>, done: () => void) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    const result = await action();
    if (result.ok) done();
    else setError(result);
    saving.current = false;
    setBusy(false);
    refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      {host || canGuess || ownGuess ? (
        <div className="sticky top-0 z-10 bg-white">
          {host ? (
            <div
              className="grid items-center"
              style={{ gridTemplateColumns: `${(1 - topicCollapse) * 6}rem minmax(0, 1fr)` }}
            >
              <div className="min-w-0 overflow-hidden">
                <label
                  htmlFor={topicId}
                  className="block whitespace-nowrap motion-reduce:transform-none"
                  style={{
                    transform: `translateX(-${topicCollapse * 100}%)`,
                    opacity: 1 - topicCollapse,
                  }}
                >
                  Your topic:
                </label>
              </div>
              <div className="relative min-w-0 flex-1">
                <TextInput
                  id={topicId}
                  type="text"
                  value={topicRevealed ? (round.topic ?? "") : "●".repeat(round.topic?.length ?? 0)}
                  placeholder="Topic to be chosen"
                  autoComplete="off"
                  readOnly
                  className="w-full pr-12 text-base leading-6 focus:outline-2 focus:-outline-offset-2 focus:outline-[#5865F2]"
                />
                <button
                  type="button"
                  aria-label={topicRevealed ? "Hide topic" : "Reveal topic"}
                  aria-controls={topicId}
                  aria-pressed={topicRevealed}
                  onClick={() => setTopicRevealed((revealed) => !revealed)}
                  className="absolute inset-y-1 right-1 flex w-9 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-[#5865F2]"
                >
                  <Icon name={topicRevealed ? "eyeOff" : "eye"} />
                </button>
              </div>
            </div>
          ) : null}
          {!host ? (
            <form
              className="flex flex-col gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!canGuess) return;
                const text = (draft ?? ownGuess?.data ?? "").trim();
                if (!text) return;
                void mutate(
                  () => api.submitGuess(round.id, { userId, data: text }),
                  () => {
                    setConfirmed(true);
                    setDraft(text);
                  },
                );
              }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex min-w-0 flex-[1_1_14rem] items-center gap-3">
                  <span className="shrink-0">Your guess:</span>
                  <TextInput
                    className="w-full focus:outline-2 focus:-outline-offset-2 focus:outline-[#5865F2]"
                    maxLength={2000}
                    required={canGuess}
                    readOnly={!canGuess}
                    disabled={busy}
                    value={canGuess ? (draft ?? ownGuess?.data ?? "") : (ownGuess?.data ?? "")}
                    onChange={(event) => {
                      setDraft(event.target.value);
                      setConfirmed(false);
                    }}
                  />
                </label>
                {canGuess ? (
                  <Button
                    type="submit"
                    aria-label={ownGuess ? "Replace guess" : "Submit guess"}
                    disabled={busy || !(draft ?? ownGuess?.data ?? "").trim()}
                  >
                    {busy ? "Saving…" : ownGuess ? "Update" : "Submit"}
                  </Button>
                ) : null}
              </div>
              {ownGuess || confirmed ? (
                <p role="status" className="text-green-800 text-sm">
                  Guess submitted.
                </p>
              ) : null}
            </form>
          ) : null}
        </div>
      ) : null}
      {round.phase === "awaiting_host" ? (
        <p className="text-gray-600">
          Waiting for {round.hostedBy ? name(round.hostedBy) : "the admin to assign a host"}. Empty
          expired rounds reuse this round with a different host and a fresh tier list.{" "}
          {expired(round) ? "The admin must update the expired deadline before submission." : ""}
        </p>
      ) : null}
      {canonical ? (
        <TierListDisplay entries={canonical.entries} />
      ) : (
        <p className="text-gray-500">No host tier list submitted yet.</p>
      )}
      {error ? (
        <RequestError
          error={error}
          retry={() => {
            setError(null);
            refresh();
          }}
        />
      ) : null}
      {round.phase === "guessing" &&
      !host &&
      !ownGuess &&
      !round.pendingGuessers.includes(userId) ? (
        <p>You joined after guessing opened. You can guess next round.</p>
      ) : null}
      {round.phase === "judging" && !host ? (
        <p>
          Waiting for {round.hostedBy ? name(round.hostedBy) : "the host"} to choose the awards.
        </p>
      ) : null}
      {awarded && round.phase !== "finalized" ? <p role="status">Awards recorded.</p> : null}
      {canJudge ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!winner || selectedMentions.length > cap) return;
            void mutate(
              async () => {
                const result = await api.recordGameScore(game.id, {
                  round: {
                    id: round.id,
                    hostedBy: userId,
                    winningGuess: winner,
                    honorableMentions: selectedMentions.map(([guessId, title]) => ({
                      guessId,
                      title: title.trim(),
                    })),
                  },
                });
                if (result.ok) {
                  setAwarded(true);
                  onScored(result.data);
                }
                return result;
              },
              () => {},
            );
          }}
        >
          <h4 className="font-semibold text-lg">Choose awards</h4>
          <p className="text-gray-600 text-sm">
            Choose one winner. Up to {cap} honorable mentions. Awards are final; the server
            calculates points.
          </p>
          <fieldset disabled={busy} className="flex flex-col gap-3">
            <legend className="sr-only">Winning guess</legend>
            {guesses.map((guess) => (
              <div key={guess.id} className="rounded-xl border border-gray-200 p-3">
                <label className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="winner"
                    value={guess.id}
                    required
                    checked={winner === guess.id}
                    onChange={() => setWinner(guess.id)}
                    className="mt-1"
                  />
                  <span className="min-w-0 whitespace-pre-wrap break-words">
                    <strong>{guess.createdBy ? name(guess.createdBy) : "Former player"}</strong>:{" "}
                    {guess.data}
                  </span>
                </label>
                {cap > 0 || guess.id in mentions ? (
                  <div className="mt-3">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={guess.id in mentions}
                        disabled={!(guess.id in mentions) && selectedMentions.length >= cap}
                        onChange={(event) =>
                          setMentions((current) => {
                            const next = { ...current };
                            if (event.target.checked) next[guess.id] = "";
                            else delete next[guess.id];
                            return next;
                          })
                        }
                      />
                      Honorable mention
                    </label>
                    {guess.id in mentions ? (
                      <label className="mt-2 flex flex-col gap-1">
                        Mention title for{" "}
                        {guess.createdBy ? name(guess.createdBy) : "Former player"}
                        <TextInput
                          required
                          maxLength={200}
                          value={mentions[guess.id]}
                          onChange={(event) =>
                            setMentions((current) => ({
                              ...current,
                              [guess.id]: event.target.value,
                            }))
                          }
                        />
                      </label>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </fieldset>
          <Button
            type="submit"
            disabled={
              busy ||
              !guesses.some((g) => g.id === winner) ||
              selectedMentions.length > cap ||
              selectedMentions.some(([, title]) => !title.trim())
            }
          >
            {busy ? "Recording awards…" : "Finalize awards"}
          </Button>
        </form>
      ) : null}
      {active && !host && (round.phase === "guessing" || round.phase === "judging") ? (
        <button
          type="button"
          onClick={() => setEditingList(true)}
          className="self-start text-[#5865F2] underline"
        >
          {ownList ? "Edit your tier list" : "Add your own tier list"}
        </button>
      ) : null}
      {editingList &&
      memberCanPlay &&
      !host &&
      (round.phase === "guessing" || round.phase === "judging") ? (
        <HostSubmissionModal
          round={round}
          userId={userId}
          participant
          disabled={disabled}
          initialData={ownList?.entries}
          onClose={() => setEditingList(false)}
          onSubmitted={() => {
            setEditingList(false);
            refresh();
          }}
          onStale={refresh}
        />
      ) : null}
      {lists
        .filter((list) => list.id !== round.tierList)
        .map((list) => (
          <details key={list.id}>
            <summary className="cursor-pointer text-[#5865F2]">
              {list.createdBy ? name(list.createdBy) : "Former player"}’s tier list
            </summary>
            <TierListDisplay entries={list.entries} />
          </details>
        ))}
    </div>
  );
}
