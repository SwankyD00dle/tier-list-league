"use client";
import { Button } from "@/components/Button";

type NumberInputProps = {
  label: string;
  describedBy?: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (value: number) => void;
};

export function NumberInput({
  label,
  describedBy,
  value,
  min,
  max,
  disabled = false,
  onChange,
}: NumberInputProps) {
  const clamp = (next: number) =>
    Math.min(max, Math.max(min, Number.isFinite(next) ? Math.trunc(next) : min));
  return (
    <div className="flex w-full items-center gap-3 rounded-lg border border-gray-300 px-3 py-2 focus-within:border-[#5865F2]">
      <input
        disabled={disabled}
        type="number"
        aria-label={label}
        aria-describedby={describedBy}
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(clamp(Number(event.target.value)))}
        className="w-full min-w-0 text-right text-gray-900 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:hidden [&::-webkit-outer-spin-button]:hidden"
      />
      <div className="flex shrink-0 flex-col">
        <Button
          variant="unstyled"
          type="button"
          aria-label={`Increase ${label.toLowerCase()}`}
          disabled={disabled || value >= max}
          onClick={() => onChange(clamp(value + 1))}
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
        </Button>
        <Button
          variant="unstyled"
          type="button"
          aria-label={`Decrease ${label.toLowerCase()}`}
          disabled={disabled || value <= min}
          onClick={() => onChange(clamp(value - 1))}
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
        </Button>
      </div>
    </div>
  );
}
