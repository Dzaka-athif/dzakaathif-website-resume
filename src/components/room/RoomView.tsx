"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sections, type SectionId } from "@/content";
import { SectionContent } from "@/components/SectionContent";
import { RoomScene, type SceneMode } from "./RoomScene";

function hasWebGL() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

type Props = {
  /** attract = landing-page background, play = walking around */
  mode: SceneMode;
  active: SectionId | null;
  setActive: (next: SectionId | null | ((cur: SectionId | null) => SectionId | null)) => void;
  onExit: () => void;
};

export default function RoomView({ mode, active, setActive, onExit }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<RoomScene | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const hoverRef = useRef<SectionId | null>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const nearRef = useRef<SectionId | null>(null);
  const [hovered, setHovered] = useState<SectionId | null>(null);
  const [near, setNear] = useState<SectionId | null>(null);
  const [touch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  // ssr: false, so the DOM is available here
  const [failed, setFailed] = useState(() => !hasWebGL());
  const playing = mode === "play";

  // Create / destroy the three.js scene (once; it lives behind the landing page)
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || failed) return;
    let scene: RoomScene;
    try {
      scene = new RoomScene(mount, {
        onProgress: setProgress,
        onReady: () => setReady(true),
        onError: () => setFailed(true),
        onSelect: (id) => setActive(id),
        onNear: (id, x, y) => {
          if (promptRef.current) {
            promptRef.current.style.transform = `translate(-50%, -100%) translate(${x}px, ${y - 8}px)`;
          }
          if (id !== nearRef.current) {
            nearRef.current = id;
            setNear(id);
          }
        },
        onHover: (id, x, y) => {
          if (tipRef.current) {
            tipRef.current.style.transform = `translate(${x + 16}px, ${y + 16}px)`;
          }
          if (id !== hoverRef.current) {
            hoverRef.current = id;
            setHovered(id);
          }
        },
      });
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [failed, setActive]);

  // Background ↔ walking, and fly to whichever section is open
  useEffect(() => {
    const scene = sceneRef.current;
    if (!ready || !scene) return;
    scene.setMode(mode);
    if (mode !== "play") return;
    const wide = window.innerWidth >= 768;
    scene.focus(active, wide ? { x: 0.2, y: 0 } : { x: 0, y: -0.18 });
  }, [mode, active, ready]);

  // Enter uses whatever the person is standing next to (or closes the open panel)
  const interact = useCallback(() => {
    if (active) setActive(null);
    else if (nearRef.current) setActive(nearRef.current);
  }, [active, setActive]);

  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (active) setActive(null);
        else onExit();
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        interact();
        return;
      }
      // walking away closes the panel
      if (active && /^(Arrow(Up|Down|Left|Right)|[wasdWASD])$/.test(e.key)) {
        setActive(null);
        return;
      }
      const s = sections.find((x) => x.key === e.key);
      if (s) setActive((cur) => (cur === s.id ? null : s.id));
    },
    [active, onExit, interact, setActive],
  );

  useEffect(() => {
    if (!playing) return;
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onKey, playing]);

  const activeSection = playing ? sections.find((s) => s.id === active) : undefined;
  const hoveredSection = playing ? sections.find((s) => s.id === hovered) : undefined;

  return (
    <>
      {/* The house. Behind everything on the landing page, interactive once you enter. */}
      <div
        ref={mountRef}
        aria-hidden={!playing}
        className={`fixed inset-0 transition-opacity duration-700 ${playing ? "z-40" : "pointer-events-none z-0"}`}
        style={{ opacity: ready ? 1 : 0 }}
      />

      {playing && (
        <div className="fixed inset-0 z-50 pointer-events-none" role="dialog" aria-modal="true" aria-label="Dzaka's house">
          {/* HUD */}
          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-4">
            <div>
              <p className="font-pixel text-xs text-gold sm:text-sm">DZAKA&apos;S HOUSE</p>
              <p className="mt-2 hidden text-ink-dim sm:block">arrows / WASD to walk · enter to use · drag to look</p>
            </div>
            <button
              onClick={onExit}
              className="pixel-btn pointer-events-auto bg-ink px-3 py-2 font-pixel text-[10px] text-night"
            >
              EXIT <span className="opacity-60">[ESC]</span>
            </button>
          </div>

          {/* "Press Enter" prompt above the person's head */}
          <div
            ref={promptRef}
            className="fixed left-0 top-0 z-10 transition-opacity"
            style={{ opacity: near && !activeSection && ready ? 1 : 0 }}
          >
            {near && (
              <div className="pixel-box flex items-center gap-2 whitespace-nowrap bg-panel px-2 py-1.5">
                <span className="bg-ink px-1.5 font-pixel text-[9px] text-night">{touch ? "A" : "ENTER"}</span>
                <span className="font-pixel text-[9px]" style={{ color: sections.find((s) => s.id === near)?.color }}>
                  {sections.find((s) => s.id === near)?.object.toUpperCase()}
                </span>
              </div>
            )}
          </div>

          {/* On-screen controls for touch devices */}
          {touch && ready && !activeSection && (
            <div className="pointer-events-auto absolute inset-x-0 bottom-20 flex items-end justify-between px-4">
              <div className="grid grid-cols-3 gap-1" aria-label="Walk">
                {(
                  [
                    ["up", "▲", "col-start-2"],
                    ["left", "◀", "col-start-1 row-start-2"],
                    ["down", "▼", "col-start-2 row-start-2"],
                    ["right", "▶", "col-start-3 row-start-2"],
                  ] as const
                ).map(([dir, label, pos]) => (
                  <button
                    key={dir}
                    aria-label={`Walk ${dir}`}
                    className={`pixel-box h-12 w-12 select-none bg-panel/90 text-ink ${pos}`}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      sceneRef.current?.setHeld(dir, true);
                    }}
                    onPointerUp={() => sceneRef.current?.setHeld(dir, false)}
                    onPointerCancel={() => sceneRef.current?.setHeld(dir, false)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                onClick={interact}
                className="pixel-btn h-16 w-16 rounded-full bg-gold font-pixel text-sm text-night"
                aria-label="Use"
              >
                A
              </button>
            </div>
          )}

          {/* Hover label */}
          <div
            ref={tipRef}
            className="fixed left-0 top-0 z-10 hidden md:block"
            style={{ opacity: hoveredSection && !activeSection ? 1 : 0 }}
          >
            {hoveredSection && (
              <div className="pixel-box bg-panel px-3 py-2">
                <p className="font-pixel text-[10px]" style={{ color: hoveredSection.color }}>
                  {hoveredSection.key} · {hoveredSection.object.toUpperCase()}
                </p>
                <p className="mt-1 text-ink">{hoveredSection.blurb}</p>
              </div>
            )}
          </div>

          {/* Hotbar */}
          <nav
            className={`pointer-events-auto absolute inset-x-0 bottom-0 flex justify-center gap-2 p-3 sm:gap-3 sm:p-4 ${
              activeSection ? "max-md:hidden md:justify-start md:pl-4 md:pr-[470px]" : ""
            }`}
            aria-label="Rooms"
          >
            {sections.map((s) => (
              <button
                key={s.id}
                onClick={() => setActive((cur) => (cur === s.id ? null : s.id))}
                className={`pixel-box flex items-center gap-2 bg-panel px-2 py-2 text-left sm:px-3 ${
                  active === s.id ? "outline-2 outline-offset-2" : ""
                }`}
                style={{ outlineColor: s.color }}
              >
                <span className="bg-ink px-1.5 font-pixel text-[10px] text-night">{s.key}</span>
                <span className="hidden font-pixel text-[9px] sm:inline lg:text-[10px]" style={{ color: s.color }}>
                  {s.title.toUpperCase()}
                </span>
              </button>
            ))}
          </nav>

          {/* Section panel */}
          {activeSection && (
            <aside
              className="pixel-box pointer-events-auto absolute inset-x-2 bottom-2 max-h-[58vh] overflow-y-auto bg-panel/95 p-4 md:inset-x-auto md:bottom-4 md:right-4 md:top-20 md:max-h-none md:w-[440px]"
              aria-label={activeSection.title}
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <p className="font-pixel text-[10px]" style={{ color: activeSection.color }}>
                    {activeSection.key} · {activeSection.object.toUpperCase()}
                  </p>
                  <h3 className="mt-2 font-pixel text-base leading-relaxed">{activeSection.title}</h3>
                </div>
                <button
                  onClick={() => setActive(null)}
                  className="pixel-btn bg-ink px-2 py-1 font-pixel text-[10px] text-night"
                  aria-label="Close panel"
                >
                  ✕
                </button>
              </div>
              <SectionContent id={activeSection.id} />
            </aside>
          )}

          {/* Still loading, or no WebGL */}
          {(!ready || failed) && (
            <div className="pointer-events-auto absolute inset-0 grid place-items-center bg-night">
              {failed ? (
                <div className="max-w-sm p-6 text-center">
                  <p className="font-pixel text-xs leading-relaxed text-gold">THE HOUSE WOULDN&apos;T LOAD</p>
                  <p className="mt-4 text-ink-dim">Your browser may not support WebGL. Everything is on the page version too.</p>
                  <button onClick={onExit} className="pixel-btn mt-6 bg-gold px-4 py-2 font-pixel text-xs text-night">
                    BACK
                  </button>
                </div>
              ) : (
                <div className="w-64 text-center">
                  <p className="font-pixel text-xs text-ink">TIDYING UP…</p>
                  <div className="pixel-box mt-4 h-5 bg-night-2 p-0.5">
                    <div className="h-full bg-gold transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
