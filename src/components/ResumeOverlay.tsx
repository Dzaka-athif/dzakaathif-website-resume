"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** Full-screen overlay over the home page (the house keeps running behind it). Closing goes back to "/". */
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
      className="fixed inset-0 z-[60] overflow-y-auto bg-night/90 outline-none backdrop-blur-[4px] animate-[overlay-in_250ms_ease-out]"
    >
      <button
        onClick={() => router.back()}
        aria-label="Close"
        className="pixel-btn fixed right-4 top-4 z-10 bg-ink px-3 py-2 font-pixel text-[10px] text-night"
      >
        ✕
      </button>
      {children}
    </div>
  );
}

export function BackToHouse() {
  const router = useRouter();
  return (
    <button onClick={() => router.back()} className="underline decoration-2 underline-offset-4 hover:text-ink">
      ← back to the house
    </button>
  );
}
