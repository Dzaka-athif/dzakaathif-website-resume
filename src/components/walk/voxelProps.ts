import type * as THREE from "three";
import { along, blend, lumps, round2, round3, sculpt } from "./voxels";

/* The street's trees and cars, sculpted in voxels. Trees stand on the origin; cars face +x with the road at y = 0. */

const AIR = -1;
const INK = 0x1b1c22;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sat = (v: number) => Math.min(1, Math.max(0, v));
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/* Trees ------------------------------------------------------------- */

export const TREE_KINDS = 6;
const TV = 0.14; // the side of a leaf clump
const LEAF = { grain: 0.07, soft: 0.75, ao: 0.75 };

type Blob = [number, number, number, number, number, number];
/** A crown made of overlapping lumps, lighter towards the top where the light gets in. */
function crown(blobs: Blob[], tones: number[], seed: number, open = 0.5) {
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const b of blobs) {
    y0 = Math.min(y0, b[1] - b[4]);
    y1 = Math.max(y1, b[1] + b[4]);
  }
  return (x: number, y: number, z: number) => {
    let d = Infinity;
    for (const [cx, cy, cz, rx, ry, rz] of blobs) d = Math.min(d, round3(x - cx, rx, y - cy, ry, z - cz, rz, 2));
    if (d + (lumps(x, y, z, 0.55, seed) - 0.5) * open > 1) return AIR;
    const t = (y - y0) / (y1 - y0) + (lumps(x, y, z, 0.3, seed + 7) - 0.5) * 0.7;
    return tones[Math.min(tones.length - 1, Math.max(0, Math.floor(t * tones.length)))];
  };
}

/** A limb from a to b: metres from the point to the limb, and how far along it the nearest point is. */
function limb(x: number, y: number, z: number, a: number[], b: number[]) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const t = sat(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz));
  return [Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t), t];
}

/** One tree of a kind; the seed picks its height, spread and lumps. */
export function tree(kind: number, seed: number): THREE.BufferGeometry {
  const rnd = rng(seed * 7919 + kind * 104729 + 11);
  const j = rnd();
  const k = rnd();
  const bark = 0x6d4c33;
  const barkDark = 0x57391f;

  if (kind === 0) {
    // Plane tree: a round, full crown on a straight trunk
    const h = 1.9 + j * 0.9;
    const r = 1.05 + k * 0.4;
    const blobs: Blob[] = [[0, h + r * 0.75, 0, r, r * 0.8, r]];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rnd();
      blobs.push([Math.cos(a) * r * 0.55, h + r * (0.45 + rnd() * 0.7), Math.sin(a) * r * 0.55, r * 0.55, r * 0.5, r * 0.55]);
    }
    const leaves = crown(blobs, [0x2c6a40, 0x3a8747, 0x4c9c50, 0x63b25c], seed);
    return sculpt(
      [-r * 1.6, 0, -r * 1.6],
      [r * 1.6, h + r * 2, r * 1.6],
      TV,
      (x, y, z) => {
        if (y < h + r * 0.5 && round2(x, y < 0.3 ? 0.24 : 0.17, z, y < 0.3 ? 0.24 : 0.17, 2.4) <= 1) return lumps(x, y * 0.4, z, 0.25, seed) > 0.55 ? barkDark : bark;
        return leaves(x, y, z);
      },
      LEAF,
    );
  }

  if (kind === 1) {
    // Jacaranda, in flower as it is in a Sydney spring: a forked trunk under a wide, flat cloud of purple
    const h = 2.1 + j * 0.6;
    const blobs: Blob[] = [];
    const forks: number[][] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + rnd() * 1.2;
      const d = 0.55 + rnd() * 0.5;
      const top = h + 0.55 + rnd() * 0.7;
      forks.push([Math.cos(a) * d, top, Math.sin(a) * d]);
      blobs.push([Math.cos(a) * d * 1.25, top + 0.25, Math.sin(a) * d * 1.25, 1.0 + rnd() * 0.3, 0.42 + rnd() * 0.15, 1.0 + rnd() * 0.3]);
    }
    blobs.push([0, h + 1.35, 0, 0.9, 0.4, 0.9]);
    const bloom = crown(blobs, [0x7458ae, 0x8d70c6, 0xa58bdc, 0xbfa8ec], seed, 0.7);
    return sculpt(
      [-2.3, 0, -2.3],
      [2.3, h + 2.2, 2.3],
      TV,
      (x, y, z) => {
        if (y < h * 0.72 && round2(x, 0.17, z, 0.17, 2.4) <= 1) return bark;
        for (const f of forks) {
          const [d] = limb(x, y, z, [0, h * 0.66, 0], f);
          if (d < 0.1) return barkDark;
        }
        const c = bloom(x, y, z);
        // A few green leaves show among the flowers
        return c !== AIR && lumps(x, y, z, 0.16, seed + 3) > 0.78 ? 0x4c9c50 : c;
      },
      LEAF,
    );
  }

  if (kind === 2) {
    // Gum: a tall pale trunk, mottled where the bark has peeled, and an open olive crown
    const h = 3.5 + j * 1.2;
    const lean = (k - 0.5) * 0.5;
    const limbs: number[][] = [];
    const blobs: Blob[] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + rnd() * 1.4;
      const d = 0.6 + rnd() * 0.5;
      const tip = [lean + Math.cos(a) * d, h + 0.4 + rnd() * 1.1, Math.sin(a) * d];
      limbs.push(tip);
      blobs.push([tip[0], tip[1] + 0.2, tip[2], 0.62 + rnd() * 0.25, 0.42 + rnd() * 0.15, 0.62 + rnd() * 0.25]);
    }
    const leaves = crown(blobs, [0x4f6a3b, 0x688749, 0x7f9d57, 0x96b267], seed, 0.9);
    return sculpt(
      [-1.9, 0, -1.9],
      [1.9, h + 2.3, 1.9],
      TV,
      (x, y, z) => {
        const cx = lean * sat(y / h) ** 2;
        const pale = lumps(x, y * 0.35, z, 0.3, seed) > 0.6 ? 0xb4a88f : 0xd8d0bd;
        if (y < h && round2(x - cx, lerp(0.17, 0.11, y / h), z, lerp(0.17, 0.11, y / h), 2.4) <= 1) return pale;
        for (const t of limbs) {
          const [d] = limb(x, y, z, [lean, h - 0.2, 0], t);
          if (d < 0.085) return pale;
        }
        return leaves(x, y, z);
      },
      LEAF,
    );
  }

  if (kind === 3) {
    // Palm: a ringed trunk with a slight lean, and fronds that arch out and droop
    const h = 4.6 + j * 1.4;
    const lean = (k - 0.5) * 0.9;
    const n = 9;
    const turn = rnd() * 6;
    const reach = Array.from({ length: n }, () => 1.7 + rnd() * 0.55);
    const droop = Array.from({ length: n }, () => 1.1 + rnd() * 0.7);
    return sculpt(
      [-2.5, 0, -2.5],
      [2.5, h + 1, 2.5],
      0.11,
      (x, y, z) => {
        const cx = lean * sat(y / h) ** 1.6;
        if (y < h && round2(x - cx, lerp(0.19, 0.13, y / h), z, lerp(0.19, 0.13, y / h), 2.2) <= 1) return Math.floor(y / 0.3) % 2 ? 0x7a5a3c : 0x66472e;
        const px = x - lean;
        const py = y - h;
        const r = Math.hypot(px, z);
        if (r < 0.26 && py > -0.3 && py < 0.2) return 0x5d7a35; // the boss the fronds grow from
        const a = Math.atan2(z, px) - turn;
        const i = ((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n;
        const off = a - (i / n) * Math.PI * 2;
        const side = Math.abs(Math.sin(off)) * r;
        const t = r / reach[i];
        if (t > 1 || Math.cos(off) < 0) return AIR;
        const yf = 0.75 * t - droop[i] * t ** 2.1;
        if (Math.abs(py - yf) > 0.085 + 0.05 * (1 - t)) return AIR;
        if (side > lerp(0.26, 0.07, t)) return AIR;
        return side < 0.05 ? 0x3d7a3a : t > 0.7 ? 0x6fb35c : 0x4f9a4a;
      },
      { grain: 0.05, soft: 0.5, ao: 0.6 },
    );
  }

  if (kind === 4) {
    // Cypress: a dark column that comes to a point
    const h = 3.2 + j * 1.2;
    const w = 0.5 + k * 0.12;
    return sculpt(
      [-0.9, 0, -0.9],
      [0.9, h + 0.9, 0.9],
      TV,
      (x, y, z) => {
        if (y < 0.6) return round2(x, 0.12, z, 0.12, 2.2) <= 1 ? bark : AIR;
        const r = along([[0.5, w * 0.55], [1.3, w], [h * 0.6, w * 0.92], [h + 0.8, 0.06]], y) + (lumps(x, y, z, 0.4, seed) - 0.5) * 0.22;
        if (Math.hypot(x, z) > r) return AIR;
        const t = lumps(x, y, z, 0.28, seed + 5);
        return t > 0.62 ? 0x3f8552 : t > 0.38 ? 0x2f6f45 : 0x235838;
      },
      LEAF,
    );
  }

  // A clipped shrub in a concrete planter
  const flower = [0xf2e9d8, 0xe58fa5, 0xf6c21c][Math.floor(j * 3)];
  return sculpt(
    [-0.7, 0, -0.7],
    [0.7, 1.4, 0.7],
    0.07,
    (x, y, z) => {
      if (y < 0.52) {
        if (round2(x, 0.56, z, 0.56, 8) > 1) return AIR;
        if (y > 0.42 && round2(x, 0.47, z, 0.47, 8) <= 1) return 0x5a4636; // soil
        return y > 0.44 ? 0xa3a6ae : 0x8d9099;
      }
      if (round3(x, 0.52, y - 0.72, 0.48, z, 0.52, 2.6) + (lumps(x, y, z, 0.3, seed) - 0.5) * 0.35 > 1) return AIR;
      const t = lumps(x, y, z, 0.17, seed + 9);
      if (t > 0.8 && y > 0.75) return flower;
      return t > 0.5 ? 0x58a857 : 0x3f8f4a;
    },
    { grain: 0.05, soft: 0.6, ao: 0.7 },
  );
}

/* Cars -------------------------------------------------------------- */

export type CarKind = "sedan" | "hatch" | "ute" | "van" | "bus";
/** cab: where its middle is along the body, how long it is, how tall. */
export const CAR_SPECS: Record<CarKind, { len: number; wid: number; body: number; axle: number; cab: [number, number, number] }> = {
  sedan: { len: 4.2, wid: 1.7, body: 0.5, axle: 0.75, cab: [-0.28, 2.15, 0.48] },
  hatch: { len: 3.6, wid: 1.65, body: 0.52, axle: 0.65, cab: [-0.4, 2.3, 0.5] },
  ute: { len: 4.9, wid: 1.8, body: 0.56, axle: 0.85, cab: [0.55, 1.7, 0.56] },
  van: { len: 4.8, wid: 1.85, body: 0.75, axle: 0.9, cab: [-0.25, 4.2, 0.85] },
  bus: { len: 9.6, wid: 2.3, body: 1.05, axle: 1.9, cab: [0, 9.6, 1.35] },
};
export const CAR_BASE = 0.34; // the road to the sill

/** The body, glass and wheels of a car as one mesh. Its lamps are added by the street, so they can glow. */
export function carBody(kind: CarKind, paint: number, upper = paint): THREE.BufferGeometry {
  const { len, wid, body, axle, cab } = CAR_SPECS[kind];
  const [cx, cl, ch] = cab;
  const hw = wid / 2;
  const hl = len / 2;
  const base = CAR_BASE;
  const top = base + body;
  const box = kind === "van" || kind === "bus";
  const R = kind === "bus" ? 0.43 : 0.33;
  const wy = R + 0.01;
  const wheels = [-(hl - axle), hl - axle];
  const glassLow = 0x222730;
  const glassHigh = 0x46566a;
  const dark = 0x2a2d33;
  const line = blend(paint, INK, 0.3);
  const rake = { sedan: [0.55, 0.62], hatch: [0.5, 0.22], ute: [0.42, 0.08], van: [0, 0], bus: [0, 0] }[kind];
  const v = kind === "bus" ? 0.09 : 0.07;

  return sculpt(
    [-hl - 0.02, 0, -hw - 0.16],
    [hl + 0.02, top + ch + 0.12, hw + 0.16],
    v,
    (x, y, z) => {
      const az = Math.abs(z);
      // Wheels, and the arches cut out of the body for them
      for (const wx of wheels) {
        const d = Math.hypot(x - wx, y - wy);
        if (az > hw - 0.25 && az < hw - 0.01 && d <= R) return d < R * 0.52 && az > hw - 0.09 ? (d < R * 0.2 ? 0x6f737b : 0xb9bcc2) : INK;
        if (az > hw - 0.27 && d <= R + 0.07) return AIR;
      }
      // Mirrors
      if (!box && az > hw - 0.04 && az < hw + 0.13 && Math.abs(x - (cx + cl / 2 - 0.42)) < 0.08 && y > top - 0.02 && y < top + 0.12) return paint;
      if (box && az > hw - 0.04 && az < hw + 0.15 && Math.abs(x - (hl - 0.5)) < 0.07 && y > top + ch * 0.35 && y < top + ch * 0.6) return dark;

      const plan = round2(x, hl, z, hw, 9);
      if (y >= base - 0.12 && y < top) {
        if (plan > 1) return AIR;
        // The bonnet and boot fall away a little towards the ends
        const nose = box ? 0 : 0.11 * sat((Math.abs(x) - (hl - 1)) / 1) ** 2;
        if (y > top - nose) return AIR;
        if (y < base) return az < hw - 0.06 && Math.abs(x) < hl - 0.06 ? dark : AIR;
        if (y < base + 0.09) return dark; // sills and the lower lip of the bumpers
        if (Math.abs(x) > hl - 0.09 && y < base + 0.24) return dark; // bumpers
        if (x > hl - 0.08 && y > base + 0.24 && y < base + 0.4 && az < hw * 0.55 && !box) return INK; // grille
        const side = az > hw - 0.08;
        if (side && !box) {
          // Door seams and handles
          if (Math.abs(x - (cx + cl * 0.02)) < 0.04 || Math.abs(x - (cx + cl / 2 - 0.4)) < 0.04 || Math.abs(x - (cx - cl / 2 + 0.45)) < 0.04) return line;
          if (y > top - 0.17 && y < top - 0.1 && (Math.abs(x - (cx + 0.3)) < 0.09 || Math.abs(x - (cx - cl / 4 - 0.05)) < 0.09)) return INK;
        }
        if (side && box && kind === "van" && (Math.abs(x - 0.9) < 0.04 || Math.abs(x + 0.5) < 0.04)) return line;
        return kind === "bus" && y > top - 0.22 ? upper : paint;
      }

      if (kind === "ute" && y >= top && y < top + 0.3) {
        // The tray, from behind the cab to the tail
        const tx1 = cx - cl / 2 - 0.02;
        if (x < tx1 && x > -hl && plan <= 1) {
          if (az > hw - 0.09 || x < -hl + 0.09) return paint;
          return y < top + 0.05 ? dark : AIR;
        }
      }

      if (y >= top && y <= top + ch) {
        const t = (y - top) / ch;
        if (box) {
          // A van or bus: flat sides that round into the roof, with a band of windows
          const roofIn = sat((y - (top + ch - 0.2)) / 0.2) ** 2 * 0.16;
          if (Math.abs(x - cx) > cl / 2 || az > hw - roofIn) return AIR;
          if (round2(x - cx, cl / 2, z, hw, 9) > 1) return AIR;
          const band = t > 0.3 && t < 0.78;
          const glass = t > 0.54 ? glassHigh : glassLow;
          if (band && az > hw - 0.08) {
            const along0 = x - (cx - cl / 2);
            if (along0 < 0.5 || along0 > cl - 0.35) return upper;
            const bay = kind === "bus" ? 1.25 : 1.5;
            return along0 % bay < 0.12 ? upper : glass;
          }
          if (x > cx + cl / 2 - 0.08 && t > 0.24 && t < 0.82 && az < hw - 0.16) return glass; // windscreen
          if (x < cx - cl / 2 + 0.08 && t > 0.4 && t < 0.78 && az < hw - 0.3) return glass;
          if (kind === "bus" && x > cx + cl / 2 - 0.08 && t > 0.84 && az < hw - 0.3) return 0xf6c21c; // destination board
          return upper;
        }
        // A cabin: glass that leans in to the roof, raked at the windscreen and the back window
        const xf = cx + cl / 2 - rake[0] * t;
        const xr = cx - cl / 2 + rake[1] * t;
        const cw = hw - 0.07 - 0.13 * t;
        if (x > xf || x < xr || az > cw) return AIR;
        if (t > 0.86) return paint; // roof
        const pillar = x > xf - 0.1 || x < xr + 0.1 || (az > cw - 0.08 && Math.abs(x - (cx + cl * 0.02)) < 0.05);
        if (pillar && az > cw - 0.08) return paint;
        return t > 0.5 ? glassHigh : glassLow;
      }
      return AIR;
    },
    { grain: 0, soft: 0.25, ao: 0.7 },
  );
}
