"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";

type Props = {
  label: string;
  trigger: ReactNode;
  onOpen?: () => void;
  children: (close: () => void) => ReactNode;
};

export function Dropdown({ label, trigger, children, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  function close() {
    setOpen(false);
    button.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const initial = panel.current?.querySelector<HTMLElement>("input, button, [tabindex='0']");
    (initial ?? panel.current)?.focus();
    function dismiss(event: PointerEvent | FocusEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  return (
    <div className="relative" ref={container}>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        className="flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg px-2 text-gray-600 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-[#5865F2]"
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
      >
        {trigger}
      </button>
      {open ? (
        <section
          ref={panel}
          id={id}
          aria-label={label}
          tabIndex={-1}
          className="absolute top-full right-0 z-10 mt-2 flex w-72 max-w-[calc(100vw-5rem)] flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 text-gray-900 shadow-lg"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              close();
            }
          }}
        >
          {children(close)}
        </section>
      ) : null}
    </div>
  );
}
