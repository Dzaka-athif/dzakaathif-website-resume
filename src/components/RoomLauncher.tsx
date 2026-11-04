"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { sections, type SectionId } from "@/content";
import { PixelIcon } from "@/components/PixelIcon";

// three.js only loads once someone actually enters the house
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
        className="pixel-btn group flex w-full items-center justify-center gap-4 bg-gold px-5 py-[clamp(14px,2.5vh,22px)] font-pixel text-sm text-night sm:text-base"
      >
        <span aria-hidden>▶</span>
        ENTER MY HOUSE
        <span className="hidden border-2 border-night bg-ink px-2 py-1 text-[10px] sm:inline">ENTER</span>
      </button>

      <p className="mt-[clamp(12px,3vh,40px)] text-center font-pixel text-[10px] tracking-[0.3em] text-ink-dim sm:text-xs">
        OR GO STRAIGHT TO A ROOM
      </p>

      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {sections.map((s, i) => (
          <li key={s.id} className={i === sections.length - 1 ? "max-sm:col-span-2" : undefined}>
            <button
              onClick={() => enter(s.id)}
              className="pixel-box group block h-full w-full bg-panel p-2.5 text-left transition-transform hover:-translate-y-1 sm:p-3"
            >
              <div
                className="dither-bg relative grid h-[clamp(40px,7vh,96px)] place-items-center"
                style={{ backgroundColor: `color-mix(in srgb, ${s.color} 22%, #161f3a)` }}
              >
                <PixelIcon id={s.id} color={s.color} scale={3} />
                <span className="absolute right-1.5 top-1.5 border-2 border-night bg-ink px-1.5 font-pixel text-[10px] text-night">
                  {s.key}
                </span>
              </div>
              <p className="mt-2.5 font-pixel text-[10px] sm:text-xs" style={{ color: s.color }}>
                {s.object.toUpperCase()}
              </p>
              <p className="mt-1 text-sm leading-tight text-ink sm:text-base">{s.blurb}</p>
              <ul className="mt-2 hidden flex-wrap gap-1.5 sm:flex">
                {s.chips.map((c, i) => (
                  <li
                    key={`${c}-${i}`}
                    className="border-2 px-1.5 py-0.5 text-xs"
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

      <p className="mt-[clamp(10px,2.5vh,32px)] text-center text-lg">
        <Link
          href="/resume"
          className="text-ink-dim underline decoration-2 underline-offset-4 hover:text-ink"
        >
          or read it as a page →
        </Link>
      </p>

      {open && <RoomView initialSection={start} onExit={() => setOpen(false)} />}
    </>
  );
}
