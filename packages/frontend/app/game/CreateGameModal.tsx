"use client";

import { type FormEvent, useState } from "react";
import { api } from "@/api/api";
import { Modal } from "@/components/Modal";

type CreateGameModalProps = {
  onClose: () => void;
  onCreated: (gameId: string) => void;
};

const DEFAULT_ROUND_COUNT = 3;
const MAX_NAME_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 2000;

export function CreateGameModal({ onClose, onCreated }: CreateGameModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [roundCount, setRoundCount] = useState(DEFAULT_ROUND_COUNT);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedName = name.trim();
  const canSubmit = trimmedName.length > 0 && roundCount >= 1 && !submitting;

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
        <label className="flex flex-col gap-1">
          <span className="font-medium text-gray-700 text-sm">Game name</span>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={MAX_NAME_LENGTH}
            placeholder="Friday Night Tier Lists"
            className="rounded-lg border border-gray-300 px-3 py-2 text-gray-900 outline-none focus:border-[#5865F2]"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-medium text-gray-700 text-sm">Description (optional)</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={MAX_DESCRIPTION_LENGTH}
            rows={3}
            placeholder="What is this league about?"
            className="resize-none rounded-lg border border-gray-300 px-3 py-2 text-gray-900 outline-none focus:border-[#5865F2]"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-medium text-gray-700 text-sm">Rounds per player</span>
          <input
            type="number"
            min={1}
            value={roundCount}
            onChange={(event) => setRoundCount(Math.max(1, Number(event.target.value) || 1))}
            className="w-24 rounded-lg border border-gray-300 px-3 py-2 text-gray-900 outline-none focus:border-[#5865F2]"
          />
          <span className="text-gray-500 text-xs">
            How many times each player hosts before the game can end.
          </span>
        </label>

        {error ? <p className="text-red-600 text-sm">{error}</p> : null}

        <div className="mt-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700"
          >
            Cancel
          </button>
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
