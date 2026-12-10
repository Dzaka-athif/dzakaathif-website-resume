import type * as THREE from "three";
import { along, blend, round2, round3, sculpt } from "./voxels";

/* The walker's body, sculpted in voxels one bone at a time. He faces +x, y is up, z is to his right.
   Each piece is in the space of the joint it hangs from, so the skeleton can pose it. */

export const SKIN = 0xc48a5c;
export const HAIR = 0x17130f;
const INK = 0x1b1c22;

export const L1 = 0.44; // thigh
export const L2 = 0.44; // shin
export const ANKLE = 0.06;
export const NECK = 0.64; // above the hips, where the head turns
export const SHOULDER = { y: 0.53, z: 0.27 };
export const ELBOW = 0.28;
export const HIP_Z = 0.097;

export type Outfit = {
  top: number;
  /** How far the top's sleeves reach. */
  sleeves: "none" | "short" | "long";
  bottom: number;
  legs: "shorts" | "long";
  shoes: number;
  /** Slides leave the heel and toes bare. */
  slides?: boolean;
  cap?: number;
  hood?: boolean;
  bag?: number;
  /** A watch on his left wrist. */
  watch?: boolean;
};

export type FigureParts = {
  pelvis: THREE.BufferGeometry;
  thigh: THREE.BufferGeometry;
  shin: THREE.BufferGeometry;
  foot: THREE.BufferGeometry;
  torso: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  upperArm: THREE.BufferGeometry;
  /** Right, then left: the watch is on the left. */
  forearm: [THREE.BufferGeometry, THREE.BufferGeometry];
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const AIR = -1;

/** v: the side of one voxel, in metres. */
export function figureParts(o: Outfit, v = 0.02): FigureParts {
  const long = o.legs === "long";
  const trim = blend(o.top, INK, 0.2); // hems, collar and cuffs
  const hem = blend(o.bottom, 0x8a8a8a, 0.3);
  const shade = blend(SKIN, 0x5a2f1e, 0.28);
  const cloth = { grain: 0.035, soft: 0.8, ao: 0.4 };

  // The hips carry the tail of the shirt as well, so the waistband never shows through when his body twists
  const pelvis = sculpt(
    [-0.14, -0.09, -0.22],
    [0.14, 0.26, 0.22],
    v,
    (x, y, z) => {
      if (y > 0.03 && round2(x - 0.004, 0.116, z, along([[0.03, 0.196], [0.26, 0.19]], y), 3.6) <= 1) return y < 0.06 ? trim : o.top;
      if (y > 0.14) return AIR;
      const rz = along([[-0.09, 0.172], [0.02, 0.182], [0.14, 0.166]], y);
      if (round2(x, 0.102, z, rz, 4) > 1) return AIR;
      // The seat rounds in underneath
      if (y < -0.03 && round2(x, 0.102, y + 0.03, 0.06, 2) > 1) return AIR;
      return y > 0.1 ? hem : o.bottom;
    },
    cloth,
  );

  const thigh = sculpt(
    [-0.11, -L1 - 0.03, -0.1],
    [0.11, 0.03, 0.1],
    v,
    (x, y, z) => {
      const t = -y / L1;
      if (long) return round2(x, lerp(0.092, 0.08, t), z, lerp(0.086, 0.074, t)) <= 1 ? o.bottom : AIR;
      if (y > -0.23) {
        // The shorts leg, a little loose over the thigh
        if (round2(x, lerp(0.094, 0.098, t * 2), z, lerp(0.088, 0.092, t * 2), 3.4) > 1) return AIR;
        return y < -0.2 ? hem : o.bottom;
      }
      return round2(x - 0.004, lerp(0.082, 0.064, t), z, lerp(0.076, 0.06, t), 2.6) <= 1 ? SKIN : AIR;
    },
    cloth,
  );

  const shin = sculpt(
    [-0.12, -L2 - 0.02, -0.09],
    [0.1, 0.035, 0.09],
    v,
    (x, y, z) => {
      const t = -y / L2;
      if (long) {
        if (round2(x, lerp(0.078, 0.074, t), z, lerp(0.072, 0.07, t)) > 1) return AIR;
        return y < -L2 + 0.035 ? hem : o.bottom;
      }
      // The calf sits behind the bone and is fullest a third of the way down
      const calf = Math.sin(Math.PI * Math.min(1, Math.max(0, t / 0.72))) ** 1.5;
      const rx = lerp(0.06, 0.04, t) + 0.016 * calf;
      const rz = lerp(0.058, 0.04, t) + 0.01 * calf;
      return round2(x + 0.006 + 0.018 * calf, rx, z, rz, 2.4) <= 1 ? SKIN : AIR;
    },
    cloth,
  );

  const sole = blend(o.shoes, 0xffffff, 0.6);
  const foot = sculpt(
    [-0.1, -ANKLE, -0.08],
    [0.22, 0.04, 0.08],
    v,
    (x, y0, z) => {
      const y = y0 + ANKLE; // height above the ground
      const outline = round2(x - 0.058, 0.148, z, 0.066, 3.2); // the foot from above, rounded at toe and heel
      if (o.slides) {
        if (y < 0.03) return outline <= 1 ? (y > 0.02 ? blend(o.shoes, 0xffffff, 0.18) : o.shoes) : AIR;
        // A bare foot on the footbed: high at the ankle, down to the toes
        const top = along([[-0.08, 0.075], [0.0, 0.1], [0.05, 0.085], [0.19, 0.05]], x);
        const strap = x > 0.045 && x < 0.135;
        if (strap && y < top + 0.016 && round2(x - 0.058, 0.148, z, 0.066, 3.2) <= 1) return o.shoes;
        if (y < top && round2(x - 0.05, 0.135, z, 0.052, 3) <= 1) return x > 0.165 ? shade : SKIN;
        return AIR;
      }
      if (outline > 1) return AIR;
      if (y < 0.03) return sole;
      const top = along([[-0.09, 0.1], [0.02, 0.105], [0.08, 0.085], [0.2, 0.05]], x);
      if (y > top) return AIR;
      if (x > 0.03 && x < 0.12 && Math.abs(z) < 0.028 && y > top - 0.03) return blend(o.shoes, 0xffffff, 0.35); // laces
      return o.shoes;
    },
    { grain: 0.03, soft: 0.6, ao: 0.5 },
  );

  const strap = o.bag !== undefined ? blend(o.bag, INK, 0.25) : 0;
  const torso = sculpt(
    [-0.3, 0.2, -0.26],
    [0.16, NECK + 0.03, 0.26],
    v,
    (x, y, z) => {
      // Neck
      if (y > 0.585 && round2(x + 0.005, 0.052, z, 0.056, 2.4) <= 1) return SKIN;
      // The shirt hangs loose over the waistband, fits across the chest and is widest at the shoulders
      const rz = along([[0.2, 0.184], [0.3, 0.184], [0.43, 0.208], [0.535, 0.228], [0.575, 0.2], [0.61, 0.1]], y);
      const rx = along([[0.2, 0.108], [0.3, 0.106], [0.45, 0.116], [0.56, 0.104], [0.61, 0.07]], y);
      const inside = y < 0.61 && round2(x - 0.004, rx, z, rz, 3.6) <= 1;
      if (inside) {
        if (o.bag !== undefined && Math.abs(Math.abs(z) - 0.125) < 0.024 && round2(x - 0.004, rx - 0.022, z, rz - 0.022, 3.6) > 1 && y > 0.2) return strap;
        if (y > 0.575 && Math.abs(z) < 0.1) return trim; // collar
        return o.top;
      }
      if (o.hood && round3(x + 0.125, 0.07, y - 0.555, 0.1, z, 0.15, 2.6) <= 1) return trim;
      if (o.bag !== undefined) {
        if (round3(x + 0.172, 0.068, y - 0.37, 0.185, z, 0.148, 4) <= 1) return y > 0.5 ? strap : o.bag;
        if (round3(x + 0.25, 0.022, y - 0.3, 0.075, z, 0.1, 4) <= 1) return strap;
      }
      return AIR;
    },
    cloth,
  );

  const fade = blend(HAIR, SKIN, 0.16);
  const head = sculpt(
    [-0.15, -0.03, -0.14],
    [0.26, 0.3, 0.14],
    v,
    (x, y, z) => {
      const az = Math.abs(z);
      if (o.cap !== undefined) {
        if (y > 0.168 && round3(x, 0.118, y - 0.168, 0.082, z, 0.104, 2.6) <= 1) return y < 0.186 ? blend(o.cap, 0xffffff, 0.12) : o.cap;
        if (y > 0.168 && y < 0.19 && x > 0.08 && round2(x - 0.1, 0.13, z, 0.088, 2.6) <= 1) return o.cap; // brim
      }
      // The skull narrows to the jaw
      const jaw = y < 0.075 ? lerp(0.8, 1, Math.max(0, y) / 0.075) : 1;
      const skull = round3(x - 0.005, 0.1 * (y < 0.075 ? lerp(0.9, 1, Math.max(0, y) / 0.075) : 1), y - 0.115, 0.118, z, 0.086 * jaw, 3);
      if (skull <= 1) {
        if (x > 0.08) {
          // The face: brows, eyes, mouth
          if (y > 0.144 && y < 0.162 && az > 0.018 && az < 0.064) return HAIR;
          if (y > 0.112 && y < 0.134 && az > 0.024 && az < 0.052) return INK;
          if (y > 0.048 && y < 0.062 && az < 0.03) return blend(SKIN, 0x6e2f28, 0.55);
        }
        return SKIN;
      }
      if (x > 0.09 && x < 0.118 && y > 0.082 && y < 0.118 && az < 0.016) return shade; // nose
      if (az < 0.106 && az > 0.08 && y > 0.085 && y < 0.14 && x > -0.03 && x < 0.014) return blend(SKIN, 0x5a2f1e, 0.12); // ears
      // Hair: short at the sides and back, fuller on top and swept forward
      const hairline = x > 0.05 ? 0.19 : x > -0.04 ? 0.14 : 0.06;
      const shell = round3(x + 0.002, 0.112, y - 0.12, 0.132, z, 0.098, 3);
      const crown = round3(x - 0.008, 0.1, y - 0.236, 0.026, z, 0.088, 2.6);
      if ((shell <= 1 && y > hairline) || crown <= 1) return y < 0.105 || (y < 0.165 && az > 0.08 && x > -0.05) ? fade : HAIR;
      return AIR;
    },
    { grain: 0.04, soft: 0.8, ao: 0.4 },
  );

  const upperArm = sculpt(
    [-0.1, -ELBOW - 0.03, -0.08],
    [0.1, 0.05, 0.08],
    v,
    (x, y, z) => {
      const t = -y / ELBOW;
      const bare = o.sleeves === "none" || (o.sleeves === "short" && y < -0.15);
      const rx = bare ? lerp(0.068, 0.05, t) : lerp(0.076, 0.064, t);
      const rz = bare ? lerp(0.058, 0.046, t) : lerp(0.062, 0.055, t);
      // The shoulder is a rounded cap
      if (y > 0 && round3(x, rx, y, 0.05, z, rz, 2.4) > 1) return AIR;
      if (round2(x, rx, z, rz, 2.8) > 1) return AIR;
      if (bare) return SKIN;
      if (o.sleeves === "short" && y < -0.125) return trim;
      return o.top;
    },
    cloth,
  );

  const forearmOf = (left: boolean) =>
    sculpt(
      [-0.08, -0.36, -0.07],
      [0.08, 0.03, 0.07],
      v,
      (x, y, z) => {
        const sleeve = o.sleeves === "long";
        if (y < -0.25) {
          // The hand, held flat against his side with the thumb forward
          const h = (-y - 0.25) / 0.1;
          return round2(x - 0.006, lerp(0.046, 0.036, h), z, 0.03, 3) <= 1 && y > -0.35 ? SKIN : AIR;
        }
        const t = -y / 0.25;
        const rx = sleeve ? lerp(0.062, 0.056, t) : lerp(0.052, 0.04, t);
        const rz = sleeve ? lerp(0.056, 0.05, t) : lerp(0.047, 0.037, t);
        if (o.watch && left && y < -0.19 && y > -0.222) {
          if (round2(x, rx + 0.008, z, rz + 0.008, 3) > 1) return AIR;
          return z < -rz + 0.006 && Math.abs(x) < 0.024 ? 0x7fd4ff : INK; // the face is on the outside of his wrist
        }
        if (round2(x, rx, z, rz, 2.8) > 1) return AIR;
        if (!sleeve) return SKIN;
        return y < -0.222 ? trim : o.top;
      },
      cloth,
    );

  return { pelvis, thigh, shin, foot, torso, head, upperArm, forearm: [forearmOf(false), forearmOf(true)] };
}
