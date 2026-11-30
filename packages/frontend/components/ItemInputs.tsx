"use client";

import { useId, useRef } from "react";
import { Button } from "@/components/Button";
import { TextInput } from "@/components/TextInput";

import { Icon } from "./Icon";

export type TextItem = { id: string; value: string };

export function ItemInputs({
  label,
  items,
  onChange,
}: {
  label: string;
  items: TextItem[];
  onChange: (items: TextItem[]) => void;
}) {
  const id = useId();
  const nextItemId = useRef(0);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <div key={item.id} className="flex items-center gap-3">
            <TextInput
              type="text"
              aria-label={index === 0 ? label : `${label} item ${index + 1}`}
              value={item.value}
              onChange={(event) =>
                onChange(
                  items.map((entry) =>
                    entry.id === item.id ? { ...entry, value: event.target.value } : entry,
                  ),
                )
              }
              className="flex-1"
            />
            <Button
              variant="unstyled"
              textType={isLast ? "secondary" : "danger"}
              type="button"
              aria-label={isLast ? `Add ${label} item` : `Remove ${label} item ${index + 1}`}
              title={isLast ? "Add item" : "Remove item"}
              onClick={() =>
                onChange(
                  isLast
                    ? [...items, { id: `${id}-${nextItemId.current++}`, value: "" }]
                    : items.filter((entry) => entry.id !== item.id),
                )
              }
              className={`flex h-10 w-9 shrink-0 items-center justify-center rounded-lg focus-visible:outline-2 ${isLast ? "hover:bg-surface-muted focus-visible:outline-brand" : "hover:bg-danger-hover hover:text-danger-strong focus-visible:outline-danger"}`}
            >
              <Icon name={isLast ? "plus" : "minus"} />
            </Button>
          </div>
        );
      })}
    </div>
  );
}
