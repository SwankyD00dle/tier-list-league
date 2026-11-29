"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";

type ModalProps = {
  title: string;
  children?: ReactNode;
  onClose: () => void;
  closeDisabled?: boolean;
};

export function Modal({ title, children, onClose, closeDisabled = false }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!closeDisabled) onClose();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl bg-white p-6 text-gray-900 shadow-xl backdrop:bg-black/40"
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id={titleId} className="font-semibold text-xl">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          disabled={closeDisabled}
          aria-label="Close"
          className="rounded-lg px-3 py-2 text-gray-600 hover:bg-gray-100 disabled:opacity-50"
        >
          ✕
        </button>
      </div>
      {children}
    </dialog>
  );
}
