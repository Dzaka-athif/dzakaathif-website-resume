"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef } from "react";

/* How the overlay it is in closes, for a way back inside the résumé itself */
const CloseContext = createContext<(() => void) | null>(null);

/**
 * A panel over the page it was opened from: the page stays in view behind it and keeps its place. Closing goes back,
 * unless the page that opened it says how to close it (onClose). actions sit beside Close.
 */
export function ResumeOverlay({ children, onClose, actions }: { children: React.ReactNode; onClose?: () => void; actions?: React.ReactNode }) {
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);
  const close = onClose ?? (() => router.back());
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    scrollRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <CloseContext.Provider value={close}>
      <div
        ref={scrollRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Résumé"
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="resume-scrim fixed inset-0 z-[60] overflow-y-auto outline-none animate-[overlay-in_250ms_ease-out]"
      >
        <div className="resume-sheet">
          <div className="pointer-events-none sticky top-0 z-10 flex justify-end gap-2 p-3">
            {actions && <div className="pointer-events-auto flex gap-2">{actions}</div>}
            <button onClick={close} className="plate-btn pointer-events-auto">
              Close
            </button>
          </div>
          {children}
        </div>
      </div>
    </CloseContext.Provider>
  );
}

export function BackToHouse() {
  const router = useRouter();
  const close = useContext(CloseContext) ?? (() => router.back());
  return (
    <button onClick={close} className="underline decoration-2 underline-offset-4 hover:decoration-sign">
      Back
    </button>
  );
}
