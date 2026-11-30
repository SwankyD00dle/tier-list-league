"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/Button";

type Props = {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
};

function DropdownRoot({ label, trigger, children }: Props) {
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
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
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
      <Button
        variant="unstyled"
        textType="secondary"
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        className="flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg px-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand"
        onClick={() => {
          setOpen(!open);
        }}
      >
        {trigger}
      </Button>
      {open ? (
        <section
          ref={panel}
          id={id}
          aria-label={label}
          tabIndex={-1}
          className="absolute top-full right-0 z-20 mt-2 flex w-72 max-w-[calc(100vw-5rem)] flex-col gap-3 rounded-xl border border-border bg-surface p-4 text-text-primary shadow-lg"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              close();
            }
          }}
        >
          {children}
        </section>
      ) : null}
    </div>
  );
}

function DropdownScrollArea({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`-mx-4 overflow-y-auto overscroll-contain ${className}`}>
      <div className="px-4 py-1">{children}</div>
    </div>
  );
}

function DropdownView({
  children,
  label,
  onBack,
}: {
  children: ReactNode;
  label: string;
  onBack?: () => void;
}) {
  const view = useRef<HTMLElement>(null);
  useEffect(() => {
    const initial =
      view.current?.querySelector<HTMLElement>("input:not(:disabled)") ??
      view.current?.querySelector<HTMLElement>("button:not(:disabled)");
    (initial ?? view.current)?.focus();
  }, []);
  return (
    <section
      ref={view}
      aria-label={label}
      tabIndex={-1}
      className="flex flex-col gap-3"
      onKeyDown={(event) => {
        if (event.key === "Escape" && onBack) {
          event.stopPropagation();
          onBack();
        }
      }}
    >
      {children}
    </section>
  );
}

export const Dropdown = Object.assign(DropdownRoot, {
  ScrollArea: DropdownScrollArea,
  View: DropdownView,
});
