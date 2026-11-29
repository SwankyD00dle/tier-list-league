"use client";

import { type FormEvent, useState } from "react";
import { api } from "@/api/api";
import { Modal } from "@/components/Modal";
import { NumberInput } from "@/components/NumberInput";
import { RequiredMark } from "@/components/RequiredMark";

type CreateGameModalProps = {
  onClose: () => void;
  onCreated: (gameId: string) => void;
};

const DEFAULT_ROUND_COUNT = 3;
const MAX_ROUND_COUNT = 99;
const MAX_NAME_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 2000;

export function CreateGameModal({ onClose, onCreated }: CreateGameModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [roundCount, setRoundCount] = useState(DEFAULT_ROUND_COUNT);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedName = name.trim();
  const canSubmit =
    trimmedName.length > 0 && roundCount >= 1 && roundCount <= MAX_ROUND_COUNT && !submitting;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) {
      return;
    }

    setSubmitting(true);
    setError(null);

    const result = await api.createGame({
      name: trimmedName,
      description: description.trim(),
      roundCount,
    });

    if (result.ok) {
      onCreated(result.data.game.id);
      return;
    }

    setSubmitting(false);
    setError(result.message || "Something went wrong creating the game.");
  }

  return (
    <Modal
      onClose={onClose}
      closeDisabled={submitting}
      onSubmit={(event) => void handleSubmit(event)}
    >
      <Modal.Header>Create a game</Modal.Header>
      <Modal.Content>
        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-start gap-4">
          <label className="flex min-w-0 flex-col gap-1">
            <span className="font-medium text-gray-700 text-sm">
              Title <RequiredMark />
            </span>
            <input
              type="text"
              aria-label="Title"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={MAX_NAME_LENGTH}
              placeholder="Friday Night Tier Lists"
              className="min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-gray-900 outline-none focus:border-[#5865F2]"
            />
          </label>
          <div className="flex flex-col items-end gap-1">
            <span className="flex items-center justify-end gap-1.5 font-medium text-gray-700 text-sm">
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
                className="text-gray-400"
              >
                <title>How many times each player hosts before the game can end.</title>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v6M12 7h.01" />
              </svg>
            </span>
            <NumberInput
              label="Rounds"
              describedBy="rounds-help"
              value={roundCount}
              min={1}
              max={MAX_ROUND_COUNT}
              onChange={setRoundCount}
              disabled={submitting}
            />
            <span id="rounds-help" className="sr-only">
              How many times each player hosts before the game can end.
            </span>
          </div>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-medium text-gray-700 text-sm">Description</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={MAX_DESCRIPTION_LENGTH}
            rows={3}
            placeholder="What is this league about?"
            className="resize-none rounded-lg border border-gray-300 px-3 py-2 text-gray-900 outline-none focus:border-[#5865F2]"
          />
        </label>

        {error ? <p className="text-red-600 text-sm">{error}</p> : null}
      </Modal.Content>
      <Modal.Footer>
        <button
          type="submit"
          disabled={!canSubmit}
          className="rounded-lg bg-[#5865F2] px-4 py-2 font-medium text-white transition-opacity disabled:opacity-50"
        >
          {submitting ? "Creating…" : "Create game"}
        </button>
      </Modal.Footer>
    </Modal>
  );
}
