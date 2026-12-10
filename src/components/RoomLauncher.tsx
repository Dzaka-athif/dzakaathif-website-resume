"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { profile, sections, type SectionId } from "@/content";
import { PixelIcon } from "@/components/PixelIcon";

// three.js loads right after the page does; the house then fades in behind the landing page
const RoomView = dynamic(() => import("@/components/room/RoomView"), { ssr: false });

export function RoomLauncher() {
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState<SectionId | null>(null);
  const pathname = usePathname();

  const enter = (id: SectionId | null = null) => {
    setActive(id);
    setPlaying(true);
  };

  const exit = () => {
    setActive(null);
    setPlaying(false);
  };

  // Enter on the landing page walks in (not while the résumé overlay is open)
  useEffect(() => {
    if (playing || pathname !== "/house") return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.key === "Enter" && (!el || el === document.body)) {
        setActive(null);
        setPlaying(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing, pathname]);

  // No page scrolling while walking around
  useEffect(() => {
    if (!playing) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [playing]);

  const [first, ...rest] = profile.name.toUpperCase().split(" ");

  return (
    <>
      <RoomView mode={playing ? "play" : "attract"} active={active} setActive={setActive} onExit={exit} />

      {/* darken the house behind the text so it stays readable */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[1] bg-[radial-gradient(ellipse_at_center,rgba(11,16,32,0.35)_0%,rgba(11,16,32,0.8)_75%)] transition-opacity duration-700"
        style={{ opacity: playing ? 0 : 1 }}
      />

      <main
        className={`relative z-10 mx-auto flex min-h-dvh w-full max-w-4xl flex-col justify-center px-5 py-5 transition-[opacity,transform] duration-500 ${
          playing ? "pointer-events-none -translate-y-3 opacity-0" : ""
        }`}
        aria-hidden={playing}
      >
        <header className="text-center">
          <h1 className="font-pixel text-[clamp(34px,7vw,64px)] leading-[1.15] text-ink drop-shadow-[4px_4px_0_#05070f]">
            {first}
            <br />
            {rest.join(" ")}
          </h1>
          <p className="mt-[clamp(8px,2.5vh,28px)] text-lg text-ink drop-shadow-[2px_2px_0_#05070f] sm:text-2xl">
            {profile.title} · {profile.company} · {profile.location}
          </p>
        </header>

        <div className="mt-[clamp(14px,4vh,48px)]">
          <button
            onClick={() => enter()}
            className="pixel-btn group flex w-full items-center justify-center gap-4 bg-gold px-5 py-[clamp(14px,2.5vh,22px)] font-pixel text-sm text-night sm:text-base"
          >
            <span aria-hidden>▶</span>
            ENTER MY HOUSE
            <span className="hidden border-2 border-night bg-ink px-2 py-1 text-[10px] sm:inline">ENTER</span>
          </button>

          <p className="mt-[clamp(12px,3vh,40px)] text-center font-pixel text-[10px] tracking-[0.3em] text-ink-dim drop-shadow-[2px_2px_0_#05070f] sm:text-xs">
            OR GO STRAIGHT TO A ROOM
          </p>

          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {sections.map((s, i) => (
              <li key={s.id} className={i === sections.length - 1 ? "max-sm:col-span-2" : undefined}>
                <button
                  onClick={() => enter(s.id)}
                  className="pixel-box group block h-full w-full bg-panel/85 p-2.5 text-left backdrop-blur-[2px] transition-transform hover:-translate-y-1 sm:p-3"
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
                    {s.chips.map((c, j) => (
                      <li
                        key={`${c}-${j}`}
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
              scroll={false}
              className="text-ink-dim underline decoration-2 underline-offset-4 drop-shadow-[2px_2px_0_#05070f] hover:text-ink"
            >
              or read it as a page →
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}
