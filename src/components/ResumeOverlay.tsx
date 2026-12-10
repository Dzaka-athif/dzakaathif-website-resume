"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** A panel over the page it was opened from: the walk stays in view behind it and keeps its place. Closing goes back. */
export function ResumeOverlay({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") router.back();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    scrollRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [router]);

  return (
    <div
      ref={scrollRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Résumé"
      onClick={(e) => {
        if (e.target === e.currentTarget) router.back();
      }}
      className="resume-scrim fixed inset-0 z-[60] overflow-y-auto outline-none animate-[overlay-in_250ms_ease-out]"
    >
      <div className="resume-sheet">
        <div className="pointer-events-none sticky top-0 z-10 flex justify-end p-3">
          <button onClick={() => router.back()} className="plate-btn pointer-events-auto">
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function BackToHouse() {
  const router = useRouter();
  return (
    <button onClick={() => router.back()} className="underline decoration-2 underline-offset-4 hover:decoration-sign">
      Back
    </button>
  );
}
