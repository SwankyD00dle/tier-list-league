"use client";

import type { GetRoundResponse, SubmitTierListRequest } from "@tier-list-league/api-schema";
import { type FormEvent, useState } from "react";
import { api } from "@/api/api";
import { ItemInputs, type TextItem } from "@/components/ItemInputs";
import { Modal } from "@/components/Modal";
import { RequiredMark } from "@/components/RequiredMark";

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
  const [items, setItems] = useState<Record<keyof TierData, TextItem[]>>({
    SS: [{ id: "SS-initial", value: "" }],
    S: [{ id: "S-initial", value: "" }],
    A: [{ id: "A-initial", value: "" }],
    B: [{ id: "B-initial", value: "" }],
    C: [{ id: "C-initial", value: "" }],
    D: [{ id: "D-initial", value: "" }],
    E: [{ id: "E-initial", value: "" }],
    F: [{ id: "F-initial", value: "" }],
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasItems = tiers.some((tier) => items[tier].some((item) => item.value.trim()));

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
        data[tier] = items[tier].map((item) => item.value.trim()).filter(Boolean);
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
    <Modal onClose={onClose} closeDisabled={submitting} onSubmit={(event) => void submit(event)}>
      <Modal.Header>Submit Tier List</Modal.Header>
      <Modal.Content>
        <fieldset disabled={submitting} className="flex min-w-0 flex-col gap-4">
          <label className="flex flex-col gap-1 font-medium">
            <span>
              Topic <RequiredMark />
            </span>
            <input
              aria-label="Topic"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              required
              maxLength={500}
              className="rounded-lg border border-gray-300 px-3 py-2 font-normal"
            />
          </label>
          <p className="text-gray-600 text-sm">You can leave tiers empty.</p>
          {tiers.map((tier) => (
            <div key={tier} className="flex items-start gap-3">
              <span className="w-8 shrink-0 pt-2 font-semibold">{tier}</span>
              <ItemInputs
                label={`${tier} tier`}
                items={items[tier]}
                onChange={(next) => setItems((current) => ({ ...current, [tier]: next }))}
              />
            </div>
          ))}
        </fieldset>
        {error ? (
          <p role="alert" className="text-red-700 text-sm">
            {error}
          </p>
        ) : null}
      </Modal.Content>
      <Modal.Footer>
        <button
          type="submit"
          disabled={submitting || !topic.trim() || !hasItems}
          className="rounded-lg bg-[#5865F2] px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {submitting ? "Submitting…" : "Submit tier list"}
        </button>
      </Modal.Footer>
    </Modal>
  );
}
