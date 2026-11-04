"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { sections, type SectionId } from "@/content";
import { PixelIcon } from "@/components/PixelIcon";

// three.js only loads once someone actually enters the room
const RoomView = dynamic(() => import("@/components/room/RoomView"), { ssr: false });

export function RoomLauncher() {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState<SectionId | null>(null);

  const enter = (id: SectionId | null = null) => {
    setStart(id);
    setOpen(true);
  };

  useEffect(() => {
    if (open) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.key === "Enter" && (!el || el === document.body)) enter();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        onClick={() => enter()}
        className="pixel-btn group flex w-full items-center justify-center gap-4 bg-gold px-5 py-5 font-pixel text-sm text-night sm:text-base"
      >
        <span aria-hidden>▶</span>
        ENTER MY ROOM
        <span className="hidden border-2 border-night bg-ink px-2 py-1 text-[10px] sm:inline">ENTER</span>
      </button>

      <p className="mt-12 text-center font-pixel text-[10px] tracking-[0.3em] text-ink-dim sm:text-xs">
        OR GO STRAIGHT TO A CORNER
      </p>

      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {sections.map((s) => (
          <li key={s.id}>
            <button
              onClick={() => enter(s.id)}
              className="pixel-box group block w-full bg-panel p-3 text-left transition-transform hover:-translate-y-1"
            >
              <div
                className="dither-bg relative grid h-28 place-items-center"
                style={{ backgroundColor: `color-mix(in srgb, ${s.color} 22%, #161f3a)` }}
              >
                <PixelIcon id={s.id} color={s.color} />
                <span className="absolute right-2 top-2 border-2 border-night bg-ink px-1.5 font-pixel text-[10px] text-night">
                  {s.key}
                </span>
              </div>
              <p className="mt-3 font-pixel text-xs" style={{ color: s.color }}>
                {s.object.toUpperCase()}
              </p>
              <p className="mt-2 text-lg text-ink">{s.blurb}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {s.chips.map((c, i) => (
                  <li
                    key={`${c}-${i}`}
                    className="border-2 px-2 py-0.5 text-sm"
                    style={{ borderColor: `color-mix(in srgb, ${s.color} 55%, transparent)`, color: s.color }}
                  >
                    {c}
                  </li>
                ))}
              </ul>
            </button>
          </li>
        ))}
      </ul>

      {open && <RoomView initialSection={start} onExit={() => setOpen(false)} />}
    </>
  );
}
