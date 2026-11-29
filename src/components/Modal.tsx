import { useEffect, useRef } from "react";
import { FlashBox, useFlash } from "./Flash";

/**
 * A popup window (native <dialog>): closes with ×, Esc or the form's cancel button.
 * Messages (e.g. a validation error) are shown inside it, since the page behind is covered.
 */
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { clear } = useFlash();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      clear(); // don't show an old page message inside the popup
      d.showModal();
    } else if (!open && d.open) d.close();
  }, [open, clear]);

  return (
    <dialog ref={ref} className="modal" onClose={onClose} aria-labelledby="modal-title">
      {open && (
        <>
          <div className="modal-head">
            <h2 id="modal-title">{title}</h2>
            <button type="button" className="btn ghost sm" aria-label="סגירה" onClick={onClose}>✕</button>
          </div>
          <div className="modal-body">
            <FlashBox />
            {children}
          </div>
        </>
      )}
    </dialog>
  );
}
