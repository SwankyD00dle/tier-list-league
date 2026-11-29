"use client";

import { type FormEvent, useState } from "react";
import { api } from "@/api/api";
import { Modal } from "@/components/Modal";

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
    <Modal title="Create a game" onClose={onClose} closeDisabled={submitting}>
      <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-start gap-4">
          <label className="flex min-w-0 flex-col gap-1">
            <span className="font-medium text-gray-700 text-sm">
              Title{" "}
              <span className="text-red-600" title="Required" aria-hidden="true">
                *
              </span>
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
            <div className="flex w-22 items-center gap-3 rounded-lg border border-gray-300 px-3 py-2 focus-within:border-[#5865F2]">
              <input
                type="number"
                aria-label="Rounds"
                aria-describedby="rounds-help"
                min={1}
                max={MAX_ROUND_COUNT}
                value={roundCount}
                onChange={(event) =>
                  setRoundCount(
                    Math.min(
                      MAX_ROUND_COUNT,
                      Math.max(1, Math.trunc(Number(event.target.value)) || 1),
                    ),
                  )
                }
                className="w-full min-w-0 text-right text-gray-900 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:hidden [&::-webkit-outer-spin-button]:hidden"
              />
              <div className="flex shrink-0 flex-col">
                <button
                  type="button"
                  aria-label="Increase rounds"
                  disabled={roundCount >= MAX_ROUND_COUNT}
                  onClick={() => setRoundCount((count) => Math.min(MAX_ROUND_COUNT, count + 1))}
                  className="rounded-sm text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-[#5865F2] disabled:opacity-30"
                >
                  <svg
                    aria-hidden="true"
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <path d="m3 8 3-3 3 3" />
                  </svg>
                </button>
                <button
                  type="button"
                  aria-label="Decrease rounds"
                  disabled={roundCount <= 1}
                  onClick={() => setRoundCount((count) => Math.max(1, count - 1))}
                  className="rounded-sm text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-[#5865F2] disabled:opacity-30"
                >
                  <svg
                    aria-hidden="true"
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <path d="m3 4 3 3 3-3" />
                  </svg>
                </button>
              </div>
            </div>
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

        <div className="mt-2 flex justify-end gap-2">
          <button
            type="submit"
            disabled={!canSubmit}
            className="rounded-lg bg-[#5865F2] px-4 py-2 font-medium text-white transition-opacity disabled:opacity-50"
          >
            {submitting ? "Creating…" : "Create game"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
