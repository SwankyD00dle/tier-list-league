"use client";

import {
  createContext,
  type FormEventHandler,
  type ReactNode,
  type UIEventHandler,
  useContext,
  useEffect,
  useId,
  useRef,
} from "react";
import { Button } from "@/components/Button";
import { Text } from "@/components/Text";

type ModalProps = {
  children?: ReactNode;
  onClose: () => void;
  closeDisabled?: boolean;
  onSubmit?: FormEventHandler<HTMLFormElement>;
};

const ModalContext = createContext<{
  titleId: string;
  onClose: () => void;
  closeDisabled: boolean;
} | null>(null);

function ModalRoot({ children, onClose, closeDisabled = false, onSubmit }: ModalProps) {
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
    <ModalContext.Provider value={{ titleId, onClose, closeDisabled }}>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          if (!closeDisabled) onClose();
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl bg-surface px-0 py-6 text-text-primary shadow-xl backdrop:bg-overlay"
      >
        {onSubmit ? (
          <form onSubmit={onSubmit} className="flex max-h-[calc(90dvh-3rem)] flex-col gap-4">
            {children}
          </form>
        ) : (
          <div className="flex max-h-[calc(90dvh-3rem)] flex-col gap-4">{children}</div>
        )}
      </dialog>
    </ModalContext.Provider>
  );
}

function ModalHeader({ children }: { children: ReactNode }) {
  const context = useContext(ModalContext);
  if (!context) throw new Error("Modal.Header must be used inside Modal");
  return (
    <header className="flex shrink-0 items-center justify-between gap-4 px-6">
      <Text as="h2" type="inherit" id={context.titleId} className="font-semibold text-xl">
        {children}
      </Text>
      <Button
        variant="unstyled"
        textType="secondary"
        type="button"
        onClick={context.onClose}
        disabled={context.closeDisabled}
        aria-label="Close"
        className="rounded-lg px-3 py-2 hover:bg-surface-muted disabled:opacity-50"
      >
        ✕
      </Button>
    </header>
  );
}

function ModalContent({
  children,
  flushTop = false,
  onScroll,
}: {
  children: ReactNode;
  flushTop?: boolean;
  onScroll?: UIEventHandler<HTMLDivElement>;
}) {
  return (
    <div className="min-h-0 overflow-y-auto overscroll-contain" onScroll={onScroll}>
      <div className={`flex flex-col gap-4 px-6 pb-2 ${flushTop ? "pt-0" : "pt-2"}`}>
        {children}
      </div>
    </div>
  );
}

function ModalFooter({ children }: { children: ReactNode }) {
  return <footer className="flex shrink-0 justify-end gap-2 px-6">{children}</footer>;
}

export const Modal = Object.assign(ModalRoot, {
  Header: ModalHeader,
  Content: ModalContent,
  Footer: ModalFooter,
});
