"use client";

import type { GetGameResponse } from "@tier-list-league/api-schema";
import { type FormEvent, useState } from "react";
import { api } from "@/api/api";
import { Button } from "@/components/Button";
import { Modal } from "@/components/Modal";
import { NumberInput } from "@/components/NumberInput";
import { RequiredMark } from "@/components/RequiredMark";
import { Text } from "@/components/Text";
import { TextArea } from "@/components/TextArea";
import { inputClasses, TextInput } from "@/components/TextInput";

type CreateGameModalProps = {
  onClose: () => void;
  onCreated: (gameId: string) => void;
  game?: GetGameResponse["game"];
  onStale?: () => void;
  disabled?: boolean;
};

const DEFAULT_ROUND_COUNT = 3;
const MAX_ROUND_COUNT = 99;
const MAX_NAME_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 2000;

export function CreateGameModal({
  onClose,
  onCreated,
  game,
  onStale,
  disabled = false,
}: CreateGameModalProps) {
  const [name, setName] = useState(game?.name ?? "");
  const [description, setDescription] = useState(game?.description ?? "");
  const [roundCount, setRoundCount] = useState(game?.roundCount ?? DEFAULT_ROUND_COUNT);
  const [pointsMode, setPointsMode] = useState(game?.pointsTarget != null);
  const [pointsTarget, setPointsTarget] = useState(game?.pointsTarget ?? 10);
  const [timeoutDays, setTimeoutDays] = useState(game?.timeoutDays ?? 1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedName = name.trim();
  const canSubmit =
    trimmedName.length > 0 &&
    roundCount >= 1 &&
    roundCount <= MAX_ROUND_COUNT &&
    !submitting &&
    !disabled;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) {
      return;
    }

    setSubmitting(true);
    setError(null);

    const body = {
      name: trimmedName,
      description: description.trim(),
      roundCount,
      pointsTarget: pointsMode ? pointsTarget : null,
      timeoutDays,
    };
    const result = game ? await api.updateGame(game.id, body) : await api.createGame(body);

    if (result.ok) {
      onCreated(result.data.game.id);
      return;
    }

    onStale?.();
    setSubmitting(false);
    setError(result.message || "Something went wrong creating the game.");
  }

  return (
    <Modal
      onClose={onClose}
      closeDisabled={submitting}
      onSubmit={(event) => void handleSubmit(event)}
    >
      <Modal.Header>{game ? "Game settings" : "Create a game"}</Modal.Header>
      <Modal.Content>
        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-start gap-4">
          <Text as="label" type="inherit" className="flex min-w-0 flex-col gap-1">
            <Text as="span" type="label" className="font-medium text-sm">
              Title <RequiredMark />
            </Text>
            <TextInput
              type="text"
              aria-label="Title"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={MAX_NAME_LENGTH}
              placeholder="Friday Night Tier Lists"
              className="text-text-primary outline-none focus:border-brand"
            />
          </Text>
          <div className="flex flex-col items-end gap-1">
            <Text
              as="span"
              type="label"
              className="flex items-center justify-end gap-1.5 font-medium text-sm"
            >
              Rounds
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="text-text-placeholder"
              >
                <title>How many times each player hosts before the game can end.</title>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v6M12 7h.01" />
              </svg>
            </Text>
            <NumberInput
              label="Rounds"
              describedBy="rounds-help"
              value={roundCount}
              min={1}
              max={MAX_ROUND_COUNT}
              onChange={setRoundCount}
              disabled={submitting || disabled || pointsMode}
            />
            <Text as="span" type="inherit" id="rounds-help" className="sr-only">
              How many times each player hosts before the game can end.
            </Text>
          </div>
        </div>

        <Text as="label" type="inherit" className="flex flex-col gap-1">
          <Text as="span" type="label" className="font-medium text-sm">
            Description
          </Text>
          <TextArea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={MAX_DESCRIPTION_LENGTH}
            rows={3}
            placeholder="What is this league about?"
            className="resize-none text-text-primary outline-none focus:border-brand"
          />
        </Text>

        <Text as="label" type="inherit" className="flex flex-col gap-1">
          Game mode
          <Text
            as="select"
            type="inherit"
            className={inputClasses}
            value={pointsMode ? "points" : "rounds"}
            disabled={submitting || disabled}
            onChange={(event) => setPointsMode(event.target.value === "points")}
          >
            <Text as="option" type="inherit" value="rounds">
              Rounds per player
            </Text>
            <Text as="option" type="inherit" value="points">
              Points target
            </Text>
          </Text>
        </Text>
        {pointsMode ? (
          <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-3">
            <Text as="span" type="inherit">
              Points target
            </Text>
            <NumberInput
              label="Points target"
              value={pointsTarget}
              min={1}
              max={9999}
              onChange={setPointsTarget}
              disabled={submitting || disabled}
            />
          </div>
        ) : null}
        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-3">
          <Text as="span" type="inherit">
            Guessing window (days)
          </Text>
          <NumberInput
            label="Guessing window (days)"
            value={timeoutDays}
            min={1}
            max={365}
            onChange={setTimeoutDays}
            disabled={submitting || disabled}
          />
        </div>
        <Text as="p" type="muted" className="text-sm">
          {pointsMode
            ? "The game ends when a player reaches the points target."
            : "Rounds is the number of times each player hosts."}{" "}
          Settings lock when the first round starts.
        </Text>
        {error ? (
          <Text as="p" type="danger" role="alert" className="text-sm">
            {error}
          </Text>
        ) : null}
      </Modal.Content>
      <Modal.Footer>
        <Button type="submit" disabled={!canSubmit} className="transition-opacity">
          {submitting ? "Saving…" : game ? "Save game settings" : "Create game"}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
