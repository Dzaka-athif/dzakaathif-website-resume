/*
 * The walker's motion clips: walking, jogging, sprinting, standing, jumping, rolling, flinching, being knocked
 * down and getting up, from Quaternius' Universal Animation Libraries 1 and 2 (CC0), carried over onto his skeleton by
 * scripts/bake-motion.mjs.
 *
 * A frame is his hips' place (x, y, z: y is their height above the ground) and then each joint's turn as a
 * quaternion, in the order of JOINTS. Until the file has come in, the figures keep their drawn poses.
 */

export const JOINTS = ["hips", "torso", "head", "thighR", "kneeR", "footR", "thighL", "kneeL", "footL", "shoulderR", "elbowR", "shoulderL", "elbowL"] as const;
export const FRAME = 3 + JOINTS.length * 4;

export type ClipName = "idle" | "walk" | "jog" | "sprint" | "jumpStart" | "jumpLand" | "roll" | "flinch" | "knockdown" | "getUp";
type Clip = { duration: number; loop: boolean; frames: Float32Array[] };

let clips: Record<ClipName, Clip> | null = null;
let loading: Promise<void> | null = null;

export const motionReady = () => clips !== null;

export function loadMotion(url = "/motion/walker.json"): Promise<void> {
  loading ??= fetch(url)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`))))
    .then((data: { joints: string[]; clips: Record<ClipName, { duration: number; loop: boolean; frames: number[][] }> }) => {
      if (data.joints.join() !== JOINTS.join()) throw new Error("motion joints do not match");
      const out = {} as Record<ClipName, Clip>;
      for (const [name, c] of Object.entries(data.clips) as [ClipName, (typeof data.clips)[ClipName]][]) {
        out[name] = { duration: c.duration, loop: c.loop, frames: c.frames.map((f) => Float32Array.from(f)) };
      }
      clips = out;
    })
    .catch(() => {
      // Without the clips he keeps the poses drawn in Figure.pose, which are a fine walk in their own right
      loading = null;
    });
  return loading;
}

/** How long a clip is, in seconds, or 0 before the clips are in. */
export const clipLength = (name: ClipName) => clips?.[name].duration ?? 0;

/**
 * A frame from part way through a clip: u runs 0 to 1 over it. Loops go round; the others stop at their ends.
 * Returns false before the clips are in.
 */
export function sample(name: ClipName, u: number, out: Float32Array): boolean {
  const c = clips?.[name];
  if (!c) return false;
  const n = c.frames.length;
  let f: number;
  if (c.loop) f = (((u % 1) + 1) % 1) * n;
  else f = Math.min(1, Math.max(0, u)) * (n - 1);
  const i = Math.floor(f);
  const a = c.frames[i % n];
  const b = c.frames[c.loop ? (i + 1) % n : Math.min(n - 1, i + 1)];
  mix(a, b, f - i, out);
  return true;
}

/** out = a blended towards b by t. out may be a. Quaternions take the short way and are kept whole. */
export function mix(a: Float32Array, b: Float32Array, t: number, out: Float32Array) {
  for (let k = 0; k < 3; k++) out[k] = a[k] + (b[k] - a[k]) * t;
  for (let k = 3; k < FRAME; k += 4) {
    const s = a[k] * b[k] + a[k + 1] * b[k + 1] + a[k + 2] * b[k + 2] + a[k + 3] * b[k + 3] < 0 ? -1 : 1;
    let x = a[k] + (s * b[k] - a[k]) * t;
    let y = a[k + 1] + (s * b[k + 1] - a[k + 1]) * t;
    let z = a[k + 2] + (s * b[k + 2] - a[k + 2]) * t;
    let w = a[k + 3] + (s * b[k + 3] - a[k + 3]) * t;
    const l = Math.hypot(x, y, z, w) || 1;
    x /= l;
    y /= l;
    z /= l;
    w /= l;
    out[k] = x;
    out[k + 1] = y;
    out[k + 2] = z;
    out[k + 3] = w;
  }
}
