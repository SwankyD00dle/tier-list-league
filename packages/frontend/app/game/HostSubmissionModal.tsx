"use client";

import type { GetRoundResponse, SubmitTierListRequest } from "@tier-list-league/api-schema";
import { type FormEvent, useState } from "react";
import { api } from "@/api/api";
import { Button } from "@/components/Button";
import { ItemInputs, type TextItem } from "@/components/ItemInputs";
import { Modal } from "@/components/Modal";
import { RequiredMark } from "@/components/RequiredMark";
import { TextInput } from "@/components/TextInput";
import { defaultTiers } from "./util";

type TierData = SubmitTierListRequest["body"]["data"];

type HostSubmissionModalProps = {
  round: GetRoundResponse["round"];
  userId: string;
  onClose: () => void;
  onSubmitted: () => void;
  onStale?: () => void;
  participant?: boolean;
  initialData?: TierData;
  disabled?: boolean;
};

export function HostSubmissionModal({
  round,
  userId,
  onClose,
  onSubmitted,
  onStale,
  participant = false,
  initialData,
  disabled = false,
}: HostSubmissionModalProps) {
  const [tiers] = useState(() => (initialData ? Object.keys(initialData) : [...defaultTiers]));
  const [topic, setTopic] = useState(round.topic);
  const [items, setItems] = useState<Record<keyof TierData, TextItem[]>>(
    () =>
      Object.fromEntries(
        tiers.map((tier) => [
          tier,
          (initialData?.[tier]?.length ? initialData[tier] : [""]).map((value, index) => ({
            id: `${tier}-${index}`,
            value,
          })),
        ]),
      ) as Record<keyof TierData, TextItem[]>,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasItems = Object.values(items).some((tierItems) =>
    tierItems.some((item) => item.value.trim()),
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || submitting || !topic.trim() || !hasItems) return;
    setSubmitting(true);
    setError(null);
    try {
      if (!participant && topic.trim() !== round.topic) {
        const updated = await api.updateRound(round.id, { topic: topic.trim() });
        if (!updated.ok) {
          setError(updated.message);
          onStale?.();
          return;
        }
      }
      const data: TierData = Object.fromEntries(
        Object.entries(items).map(([tier, tierItems]) => [
          tier,
          tierItems.map((item) => item.value.trim()).filter(Boolean),
        ]),
      );
      const result = await api.submitTierList(round.id, { userId, data });
      if (!result.ok) {
        setError(result.message);
        onStale?.();
        return;
      }
      onSubmitted();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal onClose={onClose} closeDisabled={submitting} onSubmit={(event) => void submit(event)}>
      <Modal.Header>{participant ? "Your Tier List" : "Submit Tier List"}</Modal.Header>
      <Modal.Content>
        <fieldset disabled={submitting || disabled} className="flex min-w-0 flex-col gap-4">
          {!participant ? (
            <label className="flex flex-col gap-1 font-medium">
              <span>
                Topic <RequiredMark />
              </span>
              <TextInput
                aria-label="Topic"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                required
                maxLength={500}
                className="font-normal"
              />
            </label>
          ) : (
            <p>This optional tier list is separate from your text guess.</p>
          )}
          <p className="text-gray-600 text-sm">You can leave tiers empty.</p>
          {Object.entries(items).map(([tier, tierItems]) => (
            <div key={tier} className="flex items-start gap-3">
              <span className="w-8 shrink-0 pt-2 font-semibold">{tier}</span>
              <ItemInputs
                label={`${tier} tier`}
                items={tierItems}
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
        <Button type="submit" disabled={disabled || submitting || !topic.trim() || !hasItems}>
          {submitting ? "Submitting…" : "Submit tier list"}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
