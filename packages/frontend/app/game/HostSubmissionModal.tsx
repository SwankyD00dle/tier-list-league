"use client";

import type { GetRoundResponse, SubmitTierListRequest } from "@tier-list-league/api-schema";
import { type FormEvent, useState } from "react";
import { api } from "@/api/api";
import { Button } from "@/components/Button";
import { ItemInputs, type TextItem } from "@/components/ItemInputs";
import { Modal } from "@/components/Modal";
import { RequiredMark } from "@/components/RequiredMark";
import { Text } from "@/components/Text";
import { TextInput } from "@/components/TextInput";

const defaultTiers = ["S", "A", "B", "C", "D", "F"] as const;

type TierItem = TextItem & { photoUrl?: string | null };

type TierData = SubmitTierListRequest["body"]["entries"];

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
  const [topic, setTopic] = useState(round.topic);
  const [tiers, setTiers] = useState(() =>
    (initialData ?? defaultTiers.map((label) => ({ label, entries: [] }))).map((entry, index) => ({
      id: `tier-${index}`,
      name: entry.label,
      items: (entry.entries.length ? entry.entries : [{ label: "", photoUrl: null }]).map<TierItem>(
        (item, itemIndex) => ({
          id: `tier-${index}-${itemIndex}`,
          value: item.label,
          photoUrl: item.photoUrl ?? null,
        }),
      ),
    })),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasItems = tiers.some((tier) => tier.items.some((item) => item.value.trim()));
  const tierNames = tiers.map((tier) => tier.name.trim());
  const nameError = tierNames.some((name) => !name)
    ? "Give each tier a name."
    : new Set(tierNames).size !== tierNames.length
      ? "Each tier needs a unique name."
      : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || submitting || !topic.trim() || !hasItems || nameError) return;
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
      const entries: TierData = tiers.map((tier) => ({
        label: tier.name.trim(),
        entries: tier.items
          .filter((item) => item.value.trim())
          .map((item) => ({
            label: item.value.trim(),
            photoUrl: item.photoUrl ?? null,
          })),
      }));
      const result = await api.submitTierList(round.id, { userId, entries });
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
            <Text as="label" type="inherit" className="flex flex-col gap-1 font-medium">
              <Text as="span" type="inherit">
                Topic <RequiredMark />
              </Text>
              <TextInput
                aria-label="Topic"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                required
                maxLength={500}
                className="font-normal"
              />
            </Text>
          ) : (
            <Text as="p" type="inherit">
              This optional tier list is separate from your text guess.
            </Text>
          )}
          <Text as="p" type="secondary" className="text-sm">
            You can leave tiers empty.
          </Text>
          {tiers.map((tier, index) => (
            <div key={tier.id} className="flex items-start gap-3">
              <TextInput
                aria-label={`Tier ${index + 1} name`}
                value={tier.name}
                required
                aria-invalid={!!nameError}
                aria-describedby={nameError ? "tier-name-error" : undefined}
                onChange={(event) =>
                  setTiers((current) =>
                    current.map((entry) =>
                      entry.id === tier.id ? { ...entry, name: event.target.value } : entry,
                    ),
                  )
                }
                className="w-24 shrink-0 font-semibold sm:w-32"
              />
              <ItemInputs
                label={`${tier.name} tier`}
                items={tier.items}
                onChange={(next) =>
                  setTiers((current) =>
                    current.map((entry) =>
                      entry.id === tier.id ? { ...entry, items: next } : entry,
                    ),
                  )
                }
              />
            </div>
          ))}
        </fieldset>
        {nameError ? (
          <Text as="p" type="dangerStrong" id="tier-name-error" role="alert" className="text-sm">
            {nameError}
          </Text>
        ) : null}
        {error ? (
          <Text as="p" type="dangerStrong" role="alert" className="text-sm">
            {error}
          </Text>
        ) : null}
      </Modal.Content>
      <Modal.Footer>
        <Button
          type="submit"
          disabled={disabled || submitting || !topic.trim() || !hasItems || !!nameError}
        >
          {submitting ? "Submitting…" : "Submit tier list"}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
