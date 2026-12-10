/**
 * The run past the pad: three lanes, things on them to get round or over, and how far he gets.
 * Distances here are metres past the pad.
 */

/** Past the end the street repeats in stretches this long, starting this far past the pad. */
export const LAP = 216;
export const LAP_AFTER = 130;
/** Each stretch has a gap in the buildings on his right, for a landmark. */
export const MARK = { from: 88, to: 148 };

export const RUN = {
  /** Metres between one lane and the next. */
  lane: 1.9,
  /** The two outer lanes begin this far past the pad. */
  from: 6,
  /** Where he waits for the word to go, standing on the start of the lanes. Distance is counted from here. */
  start: 7.5,
  /** Nothing is in the way before this. */
  clear: 46,
  /** What is on the lanes comes into view this far ahead of him. */
  ahead: 62,
  /** Metres a second: the pace at the start, and the pace it builds to. */
  slow: 13,
  fast: 25,
  buildOver: 1700,
  /** Seconds to hop from one lane to the next. */
  hop: 0.26,
  /** Seconds a jump lasts. */
  jump: 0.5,
};

/** Two things stand on the lanes, and they look nothing alike: cones are low and he jumps them, a barrier is tall and he goes round it. */
export type Kind = "cones" | "barrier";
export const KINDS: Kind[] = ["cones", "barrier"];
export const LOW: Record<Kind, boolean> = { cones: true, barrier: false };
/** One row across the three lanes, left to right. */
export type Row = { d: number; kinds: (Kind | null)[] };
export type Hit = { kind: Kind; d: number; lane: number };

export const paceAt = (d: number) => RUN.slow + (RUN.fast - RUN.slow) * Math.min(1, d / RUN.buildOver);

/** Beside a landmark the lanes are left clear, so it can be looked at. */
const sightseeing = (d: number) => {
  const along = (((d - LAP_AFTER) % LAP) + LAP) % LAP;
  const mid = (MARK.from + MARK.to) / 2;
  // Clear from before the camera starts to turn until a good second after it has straightened up again
  return d > LAP_AFTER && along > mid - 56 && along < mid + 46;
};

/**
 * A course that is laid out as far ahead as it is asked for. One lane in every row is always clear.
 * A first run opens with three rows that are always the same, one thing to learn in each: cones, a barrier, then both.
 */
export function course(seed: number, teach = false) {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rows: Row[] = [];
  let d = RUN.clear;
  let open = 1;
  if (teach) {
    rows.push({ d, kinds: [null, "cones", null] }, { d: d + 20, kinds: [null, "barrier", null] }, { d: d + 40, kinds: ["barrier", "cones", null] });
    d += 62;
    open = 2;
  }
  return {
    rows,
    extend(to: number) {
      while (d < to) {
        const wait = 0.78 + rnd() * 0.55; // seconds between this row and the last
        if (!sightseeing(d)) {
          // With little time since the last row, the clear lane is the same one or the one beside it
          const reach = wait < 1 ? 1 : 2;
          const lo = Math.max(0, open - reach);
          const hi = Math.min(2, open + reach);
          open = lo + Math.floor(rnd() * (hi - lo + 1));
          const busy = 0.5 + 0.35 * Math.min(1, d / 1200);
          const kinds: (Kind | null)[] = [0, 1, 2].map((lane) => {
            if (lane === open || rnd() > busy) return null;
            return rnd() < 0.45 ? "cones" : "barrier";
          });
          if (!kinds.some(Boolean)) kinds[open === 1 ? (rnd() < 0.5 ? 0 : 2) : 1] = "cones";
          rows.push({ d, kinds });
        }
        d += paceAt(d) * wait;
      }
    },
  };
}

/** What he runs into between two moments, if anything. `side` is his lane, -1 to 1; `air` how long he has been off the ground. */
export function hit(rows: Row[], from: number, to: number, side: number, air: number): Hit | null {
  const clearsLow = air > 0.07 && air < RUN.jump - 0.07;
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    if (row.d < from - 0.45) break;
    if (row.d > to + 0.45) continue;
    for (let lane = 0; lane < 3; lane++) {
      const kind = row.kinds[lane];
      // Clear of it by about a shoulder's width is clear
      if (!kind || Math.abs(side - (lane - 1)) * RUN.lane > 0.64) continue;
      if (LOW[kind] && clearsLow) continue;
      return { kind, d: row.d, lane };
    }
  }
  return null;
}

const KEY = "walk-run-best";
export const bestRun = () => {
  try {
    return Math.max(0, Math.floor(Number(localStorage.getItem(KEY)) || 0));
  } catch {
    return 0;
  }
};
export const saveBest = (metres: number) => {
  try {
    localStorage.setItem(KEY, String(Math.floor(metres)));
  } catch {
    // Private windows may refuse: the best run then lasts until the page is closed
  }
};
