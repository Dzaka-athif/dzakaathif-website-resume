import * as THREE from "three";

/* Voxel models for the street. A model is sculpted by a function that says what colour, if any, fills each
   small cube of space; the cubes are then skinned into one mesh. Where cubes meet in a corner the faces are
   shaded a little darker, which is what gives a voxel model its form under flat light. */

/** The colour at a point (metres, in the model's own space), or -1 for air. */
export type Paint = (x: number, y: number, z: number) => number;

export type SculptOptions = {
  /** How much each cube's brightness wanders, 0 to 1. Cloth and leaves want some; paint and glass want none. */
  grain?: number;
  seed?: number;
  /** 0 lights each face flat, as a hard edge; towards 1 the light rolls round the form, for bodies and leaves. */
  soft?: number;
  /** How dark the corners where cubes meet go, 0 to 1. */
  ao?: number;
};

// A face's normal and the two directions that span it, wound so the face points outward
const FACES: [number[], number[], number[]][] = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
];
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
const SHADE = [0.56, 0.72, 0.88, 1];

const hash = (i: number, j: number, k: number, seed: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 144665) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
};

/** Smooth noise over space, 0 to 1: lumps for tree crowns and mottling for bark. */
export function lumps(x: number, y: number, z: number, scale: number, seed = 1) {
  const fx = x / scale;
  const fy = y / scale;
  const fz = z / scale;
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const k = Math.floor(fz);
  const s = (t: number) => t * t * (3 - 2 * t);
  const u = s(fx - i);
  const v = s(fy - j);
  const w = s(fz - k);
  const at = (a: number, b: number, c: number) => hash(i + a, j + b, k + c, seed);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(
    mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v),
    mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v),
    w,
  );
}

const linear = new Map<number, [number, number, number]>();
const rgb = (hex: number) => {
  let c = linear.get(hex);
  if (!c) {
    const col = new THREE.Color(hex);
    c = [col.r, col.g, col.b];
    linear.set(hex, c);
  }
  return c;
};

/**
 * Sculpt the box of space from min to max in cubes of side v, and skin it.
 * The mesh is in the same metres the paint function was asked about.
 */
export function sculpt(min: number[], max: number[], v: number, paint: Paint, opts: SculptOptions = {}) {
  const { grain = 0.05, seed = 1, soft = 0, ao: aoK = 1 } = opts;
  const nx = Math.max(1, Math.ceil((max[0] - min[0]) / v - 1e-6));
  const ny = Math.max(1, Math.ceil((max[1] - min[1]) / v - 1e-6));
  const nz = Math.max(1, Math.ceil((max[2] - min[2]) / v - 1e-6));
  const cells = new Int32Array(nx * ny * nz).fill(-1);
  const at = (i: number, j: number, k: number) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : cells[(i * ny + j) * nz + k]);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++) cells[(i * ny + j) * nz + k] = paint(min[0] + (i + 0.5) * v, min[1] + (j + 0.5) * v, min[2] + (k + 0.5) * v);

  // The way the surface faces at a grid corner, taken from where the solid lies around it
  const facing = new Map<number, number[]>();
  const faceAt = (ci: number, cj: number, ck: number) => {
    const key = (ci * (ny + 1) + cj) * (nz + 1) + ck;
    let f = facing.get(key);
    if (!f) {
      f = [0, 0, 0];
      for (let a = -2; a < 2; a++)
        for (let b = -2; b < 2; b++)
          for (let c = -2; c < 2; c++)
            if (at(ci + a, cj + b, ck + c) >= 0) {
              f[0] -= a + 0.5;
              f[1] -= b + 0.5;
              f[2] -= c + 0.5;
            }
      const len = Math.hypot(f[0], f[1], f[2]) || 1;
      f[0] /= len;
      f[1] /= len;
      f[2] /= len;
      facing.set(key, f);
    }
    return f;
  };

  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const ao = [0, 0, 0, 0];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++) {
        const c = cells[(i * ny + j) * nz + k];
        if (c < 0) continue;
        const [r, g, b] = rgb(c);
        const tone = 1 + grain * (hash(i, j, k, seed) * 2 - 1);
        for (const [n, u, w] of FACES) {
          const a = i + n[0];
          const bb = j + n[1];
          const cc = k + n[2];
          if (at(a, bb, cc) >= 0) continue;
          const base = pos.length / 3;
          CORNERS.forEach(([su, sw], q) => {
            const s1 = at(a + su * u[0], bb + su * u[1], cc + su * u[2]) >= 0 ? 1 : 0;
            const s2 = at(a + sw * w[0], bb + sw * w[1], cc + sw * w[2]) >= 0 ? 1 : 0;
            const s3 = at(a + su * u[0] + sw * w[0], bb + su * u[1] + sw * w[1], cc + su * u[2] + sw * w[2]) >= 0 ? 1 : 0;
            ao[q] = s1 && s2 ? 0 : 3 - s1 - s2 - s3;
            pos.push(
              min[0] + (i + 0.5 + 0.5 * (n[0] + su * u[0] + sw * w[0])) * v,
              min[1] + (j + 0.5 + 0.5 * (n[1] + su * u[1] + sw * w[1])) * v,
              min[2] + (k + 0.5 + 0.5 * (n[2] + su * u[2] + sw * w[2])) * v,
            );
            if (soft > 0) {
              const hx = 0.5 * (n[0] + su * u[0] + sw * w[0]);
              const hy = 0.5 * (n[1] + su * u[1] + sw * w[1]);
              const hz = 0.5 * (n[2] + su * u[2] + sw * w[2]);
              const s = faceAt(i + 0.5 + hx, j + 0.5 + hy, k + 0.5 + hz);
              const mx = n[0] * (1 - soft) + s[0] * soft;
              const my = n[1] * (1 - soft) + s[1] * soft;
              const mz = n[2] * (1 - soft) + s[2] * soft;
              const len = Math.hypot(mx, my, mz) || 1;
              nor.push(mx / len, my / len, mz / len);
            } else nor.push(n[0], n[1], n[2]);
            const f = tone * (1 - (1 - SHADE[ao[q]]) * aoK);
            col.push(r * f, g * f, b * f);
          });
          // Split the face along the diagonal that keeps the corner shading even
          if (ao[0] + ao[2] > ao[1] + ao[3]) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          else idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
        }
      }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/* Shapes to sculpt with -------------------------------------------- */

/** Inside a rounded cross-section (1 at its edge): p = 2 is an ellipse, higher is squarer. */
export const round2 = (a: number, ra: number, b: number, rb: number, p = 3) => Math.abs(a / ra) ** p + Math.abs(b / rb) ** p;
/** The same in three directions. */
export const round3 = (a: number, ra: number, b: number, rb: number, c: number, rc: number, p = 3) =>
  Math.abs(a / ra) ** p + Math.abs(b / rb) ** p + Math.abs(c / rc) ** p;
/** A value read off a line drawn through points [at, value], sorted by at. */
export function along(points: number[][], at: number) {
  if (at <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    if (at <= points[i][0]) {
      const [a0, v0] = points[i - 1];
      const [a1, v1] = points[i];
      return v0 + ((v1 - v0) * (at - a0)) / (a1 - a0);
    }
  }
  return points[points.length - 1][1];
}
export const blend = (a: number, b: number, t: number) => {
  const k = Math.min(1, Math.max(0, t));
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  return (Math.round(ar + (((b >> 16) & 255) - ar) * k) << 16) | (Math.round(ag + (((b >> 8) & 255) - ag) * k) << 8) | Math.round(ab + ((b & 255) - ab) * k);
};
