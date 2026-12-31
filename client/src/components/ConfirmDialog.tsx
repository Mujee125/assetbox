import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { dangerButtonClass, secondaryButtonClass } from "./styles";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  // True while the request runs: both buttons are disabled and Esc is ignored.
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

// A confirmation for destructive actions, built on the native <dialog> element:
// the browser traps the focus, closes on Esc and returns the focus afterwards.
// The dialog stays mounted; `open` decides whether it is shown.
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Syncs the screen with the `open` value (the browser owns the dialog state).
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Esc: not while a request is running.
        if (busy) event.preventDefault();
      }}
      onClose={() => {
        // The browser closed it (Esc) while we still think it is open: tell the page.
        if (open) onCancel();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg p-6 shadow-lg backdrop:bg-black/40"
    >
      <h2 id={titleId} className="text-lg font-semibold text-gray-900">
        {title}
      </h2>
      <div className="mt-2 text-sm text-gray-600">{children}</div>
      <div className="mt-6 flex justify-end gap-2">
        {/* Cancel comes first, so it gets the focus when the dialog opens. */}
        <button type="button" onClick={onCancel} disabled={busy} className={secondaryButtonClass}>
          Cancel
        </button>
        <button type="button" onClick={onConfirm} disabled={busy} className={dangerButtonClass}>
          {busy ? "Working..." : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
