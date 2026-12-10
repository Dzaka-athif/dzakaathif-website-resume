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
  /** What is on the lanes comes into view this far ahead of him at the start, and at most this far once he is flying. */
  ahead: 62,
  aheadMost: 125,
  /** Metres a second: the pace at the start, how much faster it gets each second in the long run, and where it stops. */
  slow: 16,
  gain: 0.5,
  top: 80,
  /** How much faster it gets each second at the very start, and over about how many metres that eases to `gain`. */
  kick: 3,
  kickFor: 300,
  /** Seconds to hop from one lane to the next. */
  hop: 0.26,
  /** Seconds a jump lasts. */
  jump: 0.5,
  /** Seconds a roll lasts, from going down to being up and running again. */
  roll: 0.75,
  /** Seconds into a roll when all of him is below the bar, which hangs BAR metres up, and when he comes up past it.
      Kept in step with rollClip, which says how the roll is played. */
  under: [0.11, 0.5],
  /** Seconds he is unsteady after running into the edge of the road. Running into it again in that time stops him. */
  stagger: 1,
};

/**
 * On the walk, running into the edge again while still staggering puts him on the ground: seconds to go down,
 * to lie there, and to get up again. On the run it is the end of the run, and he stays down.
 */
export const FALL = { down: 0.83, still: 1, up: 1.53 };

/**
 * Three things stand on the lanes, and they look nothing alike: cones are low and he jumps them, a barrier is tall
 * and he goes round it, and a bar hangs across at chest height and he rolls under it.
 */
export type Kind = "cones" | "barrier" | "bar";
/** How high the underside of the bar is, in metres. */
export const BAR = 1.2;
/** How far into the roll clip he is at p, 0 to 1 through the roll: quickly down, a long while low, and up again. */
export const rollClip = (p: number) => (p < 0.12 ? (p / 0.12) * 0.14 : p < 0.7 ? 0.14 + ((p - 0.12) / 0.58) * 0.45 : 0.59 + ((p - 0.7) / 0.3) * 0.41);
export const KINDS: Kind[] = ["cones", "barrier", "bar"];
/** What gets him past each: over it, round it, or under it. */
export const PAST: Record<Kind, "jump" | "round" | "roll"> = { cones: "jump", barrier: "round", bar: "roll" };
/** One row across the three lanes, left to right. */
export type Row = { d: number; kinds: (Kind | null)[] };
export type Hit = { kind: Kind; d: number; lane: number };

/**
 * He keeps getting faster for as long as he lasts. He pulls away hard off the line and that eases into a steady
 * push: 58 km/h at the start, 105 after five seconds, 138 after ten, 196 after half a minute, flat out at 288 after
 * about 80 seconds. (The push is `gain` plus an extra that fades away over `kickFor` metres, so the speed squared
 * grows by twice that.)
 */
const KICK = 2 * RUN.kickFor * (RUN.kick - RUN.gain);
export const paceAt = (d: number) => {
  const m = Math.max(0, d);
  return Math.min(RUN.top, Math.sqrt(RUN.slow * RUN.slow + 2 * RUN.gain * m + KICK * (1 - Math.exp(-m / RUN.kickFor))));
};
/**
 * On the run the day goes round quickly, so it can be seen: metres of day, of dusk, of night and of dawn, then
 * again, counted from the line he starts on. About 20 seconds round at speed. The first landmark he reaches at night
 * is the Opera House, around 410 to 470 m.
 */
export const DAY_ROUND = { day: 280, dusk: 90, night: 330, dawn: 100 };
const ROUND = DAY_ROUND.day + DAY_ROUND.dusk + DAY_ROUND.night + DAY_ROUND.dawn;
const ease = (t: number) => t * t * (3 - 2 * t);
/** How dark it is on the run, 0 broad day to 1 night, `d` metres from the start line. */
export const nightAt = (d: number) => {
  let t = ((d % ROUND) + ROUND) % ROUND;
  if ((t -= DAY_ROUND.day) < 0) return 0;
  if (t < DAY_ROUND.dusk) return ease(t / DAY_ROUND.dusk);
  if ((t -= DAY_ROUND.dusk) < DAY_ROUND.night) return 1;
  return 1 - ease((t - DAY_ROUND.night) / DAY_ROUND.dawn);
};
/** 0 at the start, 1 flat out. */
export const rushAt = (d: number) => (paceAt(d) - RUN.slow) / (RUN.top - RUN.slow);
/** The faster he goes, the further ahead things come into view, so there is always about the same time to see them. */
export const aheadAt = (d: number) => Math.min(RUN.aheadMost, Math.max(RUN.ahead, paceAt(d) * 1.65));

/**
 * A course that is laid out as far ahead as it is asked for. One lane in every row is always clear.
 * A first run opens with four rows that are always the same, one thing to learn in each: cones, a barrier, a bar,
 * then cones and a barrier together.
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
    // A little over a second apart, however quickly he has got going by then
    const lessons: (Kind | null)[][] = [
      [null, "cones", null],
      [null, "barrier", null],
      [null, "bar", null],
      ["barrier", "cones", null],
    ];
    for (const kinds of lessons) {
      rows.push({ d, kinds });
      d += paceAt(d) * 1.2;
    }
    d += paceAt(d) * 0.1;
    open = 2;
  }
  return {
    rows,
    extend(to: number) {
      while (d < to) {
        // Seconds between this row and the last. Flat out they come a little closer together in time as well
        const wait = (0.78 + rnd() * 0.55) * (1 - 0.15 * rushAt(d));
        // Beside a landmark the camera turns to take it in, and the lanes stay as busy as ever: the turn is part of it
        {
          // With little time since the last row, the clear lane is the same one or the one beside it
          const reach = wait < 1 ? 1 : 2;
          const lo = Math.max(0, open - reach);
          const hi = Math.min(2, open + reach);
          open = lo + Math.floor(rnd() * (hi - lo + 1));
          const busy = 0.5 + 0.35 * Math.min(1, d / 1200);
          const kinds: (Kind | null)[] = [0, 1, 2].map((lane) => {
            if (lane === open || rnd() > busy) return null;
            const r = rnd();
            return r < 0.38 ? "cones" : r < 0.62 ? "bar" : "barrier";
          });
          if (!kinds.some(Boolean)) kinds[open === 1 ? (rnd() < 0.5 ? 0 : 2) : 1] = "cones";
          rows.push({ d, kinds });
        }
        d += paceAt(d) * wait;
      }
    },
  };
}

/**
 * What he runs into between two moments, if anything. `side` is his lane, -1 to 1; `air` how long he has been off
 * the ground; `roll` how long he has been rolling, or less than 0 when he is not.
 */
export function hit(rows: Row[], from: number, to: number, side: number, air: number, roll = -1): Hit | null {
  const clearsLow = air > 0.07 && air < RUN.jump - 0.07;
  // Rolling, he is down below the bar from just after he goes down until he starts to come up
  const underHigh = roll > RUN.under[0] && roll < RUN.under[1];
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    if (row.d < from - 0.45) break;
    if (row.d > to + 0.45) continue;
    for (let lane = 0; lane < 3; lane++) {
      const kind = row.kinds[lane];
      // Clear of it by about a shoulder's width is clear
      if (!kind || Math.abs(side - (lane - 1)) * RUN.lane > 0.64) continue;
      if ((PAST[kind] === "jump" && clearsLow) || (PAST[kind] === "roll" && underHigh)) continue;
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
