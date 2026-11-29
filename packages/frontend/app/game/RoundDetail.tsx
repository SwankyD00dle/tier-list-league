"use client";

import type {
  GetGameResponse,
  GetRoundGuessesResponse,
  GetRoundResponse,
  GetTierListResponse,
  RecordGameScoreResponse,
} from "@tier-list-league/api-schema";
import { useRef, useState } from "react";
import { type ApiResult, api } from "@/api/api";
import { usePolling } from "@/api/usePolling";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Modal } from "@/components/Modal";
import { RequiredMark } from "@/components/RequiredMark";
import { TextArea } from "@/components/TextArea";
import { TextInput } from "@/components/TextInput";
import { HostSubmissionModal } from "./HostSubmissionModal";
import { RequestError } from "./RequestError";
import { TierListDisplay } from "./TierListDisplay";
import { expired } from "./util";

const phaseLabel = {
  awaiting_host: "Waiting for host submission",
  guessing: "Guessing open",
  judging: "Waiting for host to judge",
  finalized: "Finalized",
};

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
  name: (id: string) => string;
  onClose: () => void;
  onRefresh: () => void;
  onScored: (result: RecordGameScoreResponse) => void;
  disabled?: boolean;
};

export function RoundDetail(props: Props) {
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
      <Modal.Header>Round {data?.round.roundNumber ?? "details"}</Modal.Header>
      <Modal.Content>
        {error ? <RequestError error={error} retry={reload} /> : null}
        {!data && !error ? <p role="status">Loading round…</p> : null}
        {data ? (
          <RoundContent
            key={`${props.userId}:${data.round.id}:${data.round.hostedBy}:${data.round.tierList ?? "none"}`}
            {...props}
            detail={data}
            refresh={reload}
            disabled={props.disabled || !!error}
          />
        ) : null}
      </Modal.Content>
      <Modal.Footer>
        <button
          type="button"
          onClick={props.onClose}
          className="rounded-lg px-4 py-2 hover:bg-gray-100"
        >
          Back to game
        </button>
      </Modal.Footer>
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
}: Props & { detail: Detail; refresh: () => void }) {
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
      <div>
        <h3 className="break-words font-semibold text-xl">{round.topic || "Topic to be chosen"}</h3>
        <p className="text-gray-600">
          Host: {round.hostedBy ? name(round.hostedBy) : "Unassigned"}
        </p>
        <Badge>{phaseLabel[round.phase]}</Badge>
      </div>
      {round.endsAt ? (
        <p className="text-gray-600 text-sm">
          Guessing deadline:{" "}
          <time dateTime={round.endsAt}>{new Date(round.endsAt).toLocaleString()}</time>
          {expired(round) && round.phase !== "finalized"
            ? " · Deadline passed. The server decides whether to judge or reassign an empty round."
            : ""}
        </p>
      ) : (
        <p className="text-gray-600 text-sm">
          A {game.timeoutDays}-day guessing window starts with the host submission.
        </p>
      )}
      {round.phase === "awaiting_host" ? (
        <p className="text-gray-600">
          Waiting for {round.hostedBy ? name(round.hostedBy) : "the admin to assign a host"}. Empty
          expired rounds reuse this round with a different host and a fresh tier list.{" "}
          {expired(round) ? "The admin must update the expired deadline before submission." : ""}
        </p>
      ) : null}
      {canonical ? (
        <TierListDisplay data={canonical.data} />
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
      {canGuess ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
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
          className="flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1 font-medium">
            <span>
              Your guess <RequiredMark />
            </span>
            <TextArea
              rows={3}
              maxLength={2000}
              required
              disabled={busy}
              value={draft ?? ownGuess?.data ?? ""}
              onChange={(event) => {
                setDraft(event.target.value);
                setConfirmed(false);
              }}
            />
          </label>
          <p className="text-gray-500 text-sm">
            Write a text guess. You can replace it until guessing closes.
          </p>
          <Button type="submit" disabled={busy || !(draft ?? ownGuess?.data ?? "").trim()}>
            {busy ? "Saving…" : ownGuess ? "Replace guess" : "Submit guess"}
          </Button>
        </form>
      ) : null}
      {ownGuess || confirmed ? (
        <p role="status" className="text-green-800">
          Guess submitted.{round.phase === "guessing" ? " Waiting for the other players." : ""}
        </p>
      ) : null}
      {ownGuess && !canGuess && round.phase !== "finalized" ? (
        <p className="whitespace-pre-wrap break-words">Your guess: {ownGuess.data}</p>
      ) : null}
      {round.phase === "guessing" ? (
        <div>
          <h4 className="font-medium">Waiting for guesses</h4>
          <p className="text-gray-600">
            {round.pendingGuessers.map(name).join(", ") || "Checking submissions…"}
          </p>
          {!host && !ownGuess && !round.pendingGuessers.includes(userId) ? (
            <p>You joined after guessing opened. You can guess next round.</p>
          ) : null}
        </div>
      ) : null}
      {round.phase === "judging" && !host ? (
        <p>
          Waiting for {round.hostedBy ? name(round.hostedBy) : "the host"} to choose the awards.
        </p>
      ) : null}
      {awarded && round.phase !== "finalized" ? (
        <p role="status">Awards recorded. Loading results…</p>
      ) : null}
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
      {round.phase === "finalized" ? (
        <section className="flex flex-col gap-3">
          <h4 className="font-semibold text-lg">Round results</h4>
          {guesses.map((guess) => (
            <div key={guess.id} className="rounded-xl border border-gray-200 p-3">
              <p className="whitespace-pre-wrap break-words">
                <strong>{guess.createdBy ? name(guess.createdBy) : "Former player"}</strong>:{" "}
                {guess.data}
              </p>
              {round.winningGuess === guess.id ? <Badge>Winning guess</Badge> : null}
              {round.honorableMentionDetails
                .filter((mention) => mention.guessId === guess.id)
                .map((mention) => (
                  <p key={mention.guessId} className="break-words text-indigo-700">
                    {mention.title}
                  </p>
                ))}
            </div>
          ))}
          <ul>
            {Object.entries(round.scoreDeltas).map(([id, delta]) => (
              <li key={id}>
                {name(id)}: +{delta.score} points{" "}
                <span className="text-gray-500">
                  ({delta.entries.map((entry) => entry.reason).join(", ")})
                </span>
              </li>
            ))}
          </ul>
        </section>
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
          initialData={ownList?.data}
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
            <TierListDisplay data={list.data} />
          </details>
        ))}
    </div>
  );
}
