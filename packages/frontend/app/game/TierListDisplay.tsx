"use client";

import { useId, useRef, useState } from "react";
import { ItemInputs } from "@/components/ItemInputs";
import { Text } from "@/components/Text";
import { TextInput } from "@/components/TextInput";

export type EditableTier = {
  id: string;
  label: string;
  entries: { id: string; label: string; photoUrl?: string | null }[];
};

type TierListDisplayProps = {
  entries: EditableTier[];
  disabled?: boolean;
  nameErrorId?: string;
} & (
  | { isEditable: true; onChange: (entries: EditableTier[]) => void }
  | { isEditable?: false; onChange?: (entries: EditableTier[]) => void }
);

export function TierListDisplay({
  entries,
  isEditable = false,
  onChange,
  disabled = false,
  nameErrorId,
}: TierListDisplayProps) {
  const instructionsId = useId();
  const listRef = useRef<HTMLDListElement>(null);
  const [drag, setDrag] = useState<{ source: string; target: string | null } | null>(null);
  const [announcement, setAnnouncement] = useState("");

  function move(source: string, target: string) {
    if (!isEditable || disabled || !onChange || source === target) return;
    const from = entries.findIndex((tier) => tier.id === source);
    const to = entries.findIndex((tier) => tier.id === target);
    if (from < 0 || to < 0) return;
    const next = [...entries];
    const [tier] = next.splice(from, 1);
    if (!tier) return;
    next.splice(to, 0, tier);
    onChange(next);
    setAnnouncement(`${tier.label} moved to position ${to + 1} of ${entries.length}.`);
  }

  function targetAt(x: number, y: number) {
    const row = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-tier-id]");
    return row && listRef.current?.contains(row) ? (row.dataset.tierId ?? null) : null;
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {isEditable ? (
        <Text as="p" type="secondary" id={instructionsId} className="text-sm">
          Drag a tier handle to reorder. You can also focus a handle and use the up and down arrow
          keys. You can leave tiers empty.
        </Text>
      ) : null}
      <dl
        ref={listRef}
        className="overflow-hidden rounded-xl border border-border"
        aria-label="Tier list"
      >
        {entries.map(({ id, label: tier, entries: items }, index) => (
          <div
            key={id}
            data-tier-id={id}
            className={`flex border-border border-b last:border-b-0 ${isEditable && drag?.target === id ? "bg-accent-surface ring-2 ring-inset ring-brand" : ""} ${isEditable && drag?.source === id ? "opacity-50" : ""}`}
          >
            <Text
              as="dt"
              type="accent"
              className="flex w-24 shrink-0 flex-col items-center justify-center gap-2 break-words bg-accent-surface p-2 text-center font-bold sm:w-32"
            >
              {isEditable ? (
                <>
                  <Text
                    as="button"
                    type="secondary"
                    htmlType="button"
                    disabled={disabled}
                    aria-label={`Move ${tier || `tier ${index + 1}`}`}
                    aria-describedby={instructionsId}
                    className="min-h-9 w-full touch-none select-none rounded-lg cursor-grab active:cursor-grabbing hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
                    onPointerDown={(event) => {
                      if (disabled || event.button !== 0) return;
                      event.currentTarget.setPointerCapture(event.pointerId);
                      setDrag({ source: id, target: id });
                    }}
                    onPointerMove={(event) => {
                      if (!drag || drag.source !== id) return;
                      setDrag({ source: id, target: targetAt(event.clientX, event.clientY) });
                    }}
                    onPointerUp={(event) => {
                      if (!drag || drag.source !== id) return;
                      const target = targetAt(event.clientX, event.clientY);
                      if (target) move(id, target);
                      setDrag(null);
                    }}
                    onPointerCancel={() => setDrag(null)}
                    onLostPointerCapture={() => setDrag(null)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") setDrag(null);
                      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                      event.preventDefault();
                      const target = entries[index + (event.key === "ArrowUp" ? -1 : 1)];
                      if (target) move(id, target.id);
                    }}
                  >
                    ↕
                  </Text>
                  <TextInput
                    aria-label={`Tier ${index + 1} name`}
                    value={tier}
                    required
                    disabled={disabled}
                    aria-invalid={!!nameErrorId}
                    aria-describedby={nameErrorId}
                    className="w-full bg-surface text-center font-bold"
                    onChange={(event) =>
                      onChange?.(
                        entries.map((entry) =>
                          entry.id === id ? { ...entry, label: event.target.value } : entry,
                        ),
                      )
                    }
                  />
                </>
              ) : (
                tier
              )}
            </Text>
            <Text
              as="dd"
              type="inherit"
              className="flex min-w-0 flex-1 flex-wrap items-center gap-2 p-3"
            >
              {isEditable ? (
                <fieldset disabled={disabled} className="min-w-0 w-full">
                  <ItemInputs
                    label={`${tier} tier`}
                    items={
                      items.length
                        ? items.map((item) => ({ ...item, value: item.label }))
                        : [{ id: `${id}-draft`, value: "" }]
                    }
                    onChange={(next) =>
                      onChange?.(
                        entries.map((entry) =>
                          entry.id === id
                            ? {
                                ...entry,
                                entries: next.map((item) => ({
                                  ...items.find((existing) => existing.id === item.id),
                                  id: item.id,
                                  label: item.value,
                                })),
                              }
                            : entry,
                        ),
                      )
                    }
                  />
                </fieldset>
              ) : items.length ? (
                items.map((item) => (
                  <Text
                    as="span"
                    type="inherit"
                    key={item.id}
                    className="max-w-full break-words rounded-lg bg-surface-muted px-3 py-1"
                  >
                    {item.label}
                  </Text>
                ))
              ) : (
                <Text as="span" type="placeholder" className="text-sm">
                  Empty
                </Text>
              )}
            </Text>
          </div>
        ))}
      </dl>
      {isEditable ? (
        <Text as="p" type="inherit" role="status" className="sr-only">
          {announcement}
        </Text>
      ) : null}
    </div>
  );
}
