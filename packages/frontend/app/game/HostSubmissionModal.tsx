"use client";

import type { GetRoundResponse, SubmitTierListRequest } from "@tier-list-league/api-schema";
import { type FormEvent, useState } from "react";
import { api } from "@/api/api";
import { Modal } from "@/components/Modal";

type TierData = SubmitTierListRequest["body"]["data"];
const tiers = ["SS", "S", "A", "B", "C", "D", "E", "F"] as const;

type HostSubmissionModalProps = {
  round: GetRoundResponse["round"];
  userId: string;
  onClose: () => void;
  onSubmitted: () => void;
};

export function HostSubmissionModal({
  round,
  userId,
  onClose,
  onSubmitted,
}: HostSubmissionModalProps) {
  const [topic, setTopic] = useState(round.topic);
  const [items, setItems] = useState<Record<keyof TierData, string>>({
    SS: "",
    S: "",
    A: "",
    B: "",
    C: "",
    D: "",
    E: "",
    F: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasItems = tiers.some((tier) => items[tier].trim());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !topic.trim() || !hasItems) return;
    setSubmitting(true);
    setError(null);
    try {
      if (topic.trim() !== round.topic) {
        const updated = await api.updateRound(round.id, { topic: topic.trim() });
        if (!updated.ok) {
          setError(updated.message);
          return;
        }
      }
      const data: TierData = { SS: [], S: [], A: [], B: [], C: [], D: [], E: [], F: [] };
      for (const tier of tiers)
        data[tier] = items[tier]
          .split("\n")
          .map((item) => item.trim())
          .filter(Boolean);
      const result = await api.submitTierList(round.id, { userId, data });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onSubmitted();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Submit your tier list" onClose={onClose} closeDisabled={submitting}>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
        <p className="text-gray-600 text-sm">
          Submitting opens guessing and locks your topic and tier list for this round.
        </p>
        <fieldset disabled={submitting} className="flex min-w-0 flex-col gap-4">
          <label className="flex flex-col gap-1 font-medium">
            Topic
            <input
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              required
              maxLength={500}
              className="rounded-lg border border-gray-300 px-3 py-2 font-normal"
            />
          </label>
          <p className="text-gray-600 text-sm">
            Enter one item per line. You can leave tiers empty.
          </p>
          {tiers.map((tier) => (
            <label key={tier} className="flex items-start gap-3">
              <span className="w-8 shrink-0 pt-2 font-semibold">{tier}</span>
              <textarea
                aria-label={`${tier} tier`}
                rows={2}
                value={items[tier]}
                onChange={(event) => setItems({ ...items, [tier]: event.target.value })}
                className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
          ))}
        </fieldset>
        {error ? (
          <p role="alert" className="text-red-700 text-sm">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-gray-300 px-4 py-2 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !topic.trim() || !hasItems}
            className="rounded-lg bg-[#5865F2] px-4 py-2 font-medium text-white disabled:opacity-50"
          >
            {submitting ? "Submitting…" : "Submit tier list"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
