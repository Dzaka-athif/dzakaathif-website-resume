import * as THREE from "three";
import { placed } from "./models";
import { sculpt } from "./voxels";

/**
 * What stands by the water on the bonus run past the end of the walk, one to each lap of the street.
 * Each is built around x = 0, the middle of the gap left in the buildings for it; z0 is where its ground begins.
 */
export const LANDMARKS = ["Sydney Harbour Bridge", "Sydney Opera House", "Bondi Beach"];

type Opts = { half: number; z0: number; far: number; voxMat: THREE.Material };

const lam = (color: number) => new THREE.MeshLambertMaterial({ color });
const HARBOUR = 0x3d78a8;
const SANDSTONE = 0xcdb892;

function base(o: Opts, ground: number) {
  const g = new THREE.Group();
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const flat = (x0: number, x1: number, z0: number, z1: number, y: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  flat(-o.half, o.half, o.z0, o.far, -0.012, lam(ground));
  // A low sea wall along the footpath side
  box(o.half * 2, 0.5, 0.36, lam(SANDSTONE), 0, 0.25, o.z0 - 0.1).castShadow = true;
  return { g, box, flat };
}

/** The bridge seen side on across the water: a steel arch between two pairs of stone pylons, the deck hung beneath it. */
function bridge(o: Opts) {
  const { g, box } = base(o, HARBOUR);
  const steel = lam(0x69707b);
  const stone = lam(SANDSTONE);
  const zc = o.z0 + 10;
  const S = 22;
  const deckY = 4.4;
  const top = (t: number) => 6.4 + 7.4 * (1 - t * t);
  const bot = (t: number) => 2.4 + 8.6 * (1 - t * t);
  const N = 14;
  const beam = (x0: number, y0: number, x1: number, y1: number, thick: number, z: number) => {
    const m = box(Math.hypot(x1 - x0, y1 - y0) + 0.08, thick, thick, steel, (x0 + x1) / 2, (y0 + y1) / 2, z);
    m.rotation.z = Math.atan2(y1 - y0, x1 - x0);
    return m;
  };
  for (const dz of [-1.3, 1.3]) {
    for (let i = 0; i < N; i++) {
      const t0 = -1 + (2 * i) / N;
      const t1 = -1 + (2 * (i + 1)) / N;
      beam(t0 * S, top(t0), t1 * S, top(t1), 0.4, zc + dz).castShadow = true;
      beam(t0 * S, bot(t0), t1 * S, bot(t1), 0.4, zc + dz).castShadow = true;
      // The web between the two chords, and the hangers that carry the deck
      beam(t0 * S, bot(t0), t1 * S, top(t1), 0.16, zc + dz);
      if (i < N - 1) {
        beam(t1 * S, bot(t1), t1 * S, top(t1), 0.16, zc + dz);
        beam(t1 * S, deckY, t1 * S, bot(t1), 0.1, zc + dz);
      }
    }
  }
  box(2 * S + 18, 0.5, 3.4, lam(0x474c55), 0, deckY, zc).castShadow = true;
  for (const sx of [-1, 1]) {
    box(3, 10, 4.6, stone, sx * (S + 1.6), 5, zc).castShadow = true;
    box(3.5, 0.5, 5.1, stone, sx * (S + 1.6), 10.25, zc);
    box(1.2, deckY, 2.6, stone, sx * (S + 7.5), deckY / 2, zc);
  }
  return g;
}

/** The Opera House: two rows of white shells on a stone podium, each a half shell with its glass mouth to the harbour. */
function operaHouse(o: Opts) {
  const { g } = base(o, HARBOUR);
  const SHELL = 0xffffff;
  const GLASS = 0x4a3f2e;
  const PODIUM = 0xc7a58a;
  const BASE = 1.5;
  // Where each shell's mouth stands, how tall, how long and how wide it is, and which way the mouth faces
  const row = (z: number, k: number, dx: number) => [
    { cx: -9 + dx, cz: z, h: 13 * k, len: 11 * k, wid: 4.4 * k, dir: -1 },
    { cx: -1 + dx, cz: z, h: 10 * k, len: 9 * k, wid: 3.8 * k, dir: -1 },
    { cx: 5.5 + dx, cz: z, h: 7.2 * k, len: 7 * k, wid: 3.1 * k, dir: -1 },
    { cx: 13.5 + dx, cz: z, h: 6 * k, len: 6 * k, wid: 3 * k, dir: 1 },
  ];
  const shells = [...row(-3.5, 1, 0), ...row(4.3, 0.8, 1)];
  const geo = sculpt(
    [-16.5, 0, -9],
    [16.5, 15.3, 9],
    0.3,
    (x, y, z) => {
      if (y < BASE) return Math.abs(x) < 15.6 && Math.abs(z) < 8.6 && y < BASE * Math.min(1, (x + 15.6) / 2.4 + 0.25) ? PODIUM : -1;
      let hit = -1;
      for (const s of shells) {
        const u = ((s.cx - x) * s.dir) / s.len;
        if (u < 0 || u > 1) continue;
        const yy = (y - BASE) / s.h;
        const zz = Math.abs(z - s.cz) / s.wid;
        const r = u * u + yy * yy + zz ** 1.5;
        if (r > 1) continue;
        // The mouth of each shell is glass, set back a little inside its rim
        if (u * s.len < 0.5 && r < 0.72) hit = hit < 0 ? GLASS : hit;
        else hit = SHELL;
      }
      return hit;
    },
    { grain: 0.012, soft: 0.85, ao: 0.3 },
  );
  const m = new THREE.Mesh(geo, o.voxMat);
  m.position.set(2, 0, o.z0 + 17);
  m.scale.setScalar(0.9);
  m.castShadow = true;
  g.add(m);
  // Nick Reinhardt's model takes its place once it has loaded (CC-BY 4.0, credited on the page)
  // Nick Reinhardt's model takes its place once it has loaded (CC-BY 4.0, credited on the page). It was made for a
  // night view, with the night's light painted into its pictures and its windows and lamps glowing. That is how it
  // looks here at night; by day it keeps its shape in plain bright colours, so the street's sun lights it like
  // everything else
  const DAY: Record<string, number> = { FINS: 0xfdfcf8, STONE: 0xe8dac6, GLASS: 0x4a4540, BRONZE: 0x9a7a58, LIGHTPOLE: 0x3a3d44, LIGHT: 0xfff4dc, material: 0xdcd3c6 };
  const parts: { mesh: THREE.Mesh; day: THREE.Material; night: THREE.MeshLambertMaterial }[] = [];
  // Warm light thrown out of the foyers onto the forecourt and the water
  const glow = [-6, 9].map((x) => {
    const l = new THREE.PointLight(0xffc77a, 0, 26, 1.5);
    l.position.set(m.position.x + x, 3, m.position.z - 9);
    g.add(l);
    return l;
  });
  let dark = 0;
  const light = (n: number) => {
    dark = n;
    for (const l of glow) l.intensity = 60 * n;
    for (const p of parts) {
      p.mesh.material = n > 0.5 ? p.night : p.day;
      p.night.emissiveIntensity = 1.5 * n;
    }
  };
  void placed("opera-house.glb", { size: 34, axis: "x" }).then((model) => {
    if (!model) return;
    model.position.copy(m.position);
    const days = new Map<THREE.Material, THREE.Material>();
    model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const night = o.material as THREE.MeshLambertMaterial;
      let day = days.get(night);
      if (!day) {
        day = lam(DAY[night.name] ?? 0xeeeae2);
        days.set(night, day);
      }
      parts.push({ mesh: o, day, night });
    });
    m.visible = false;
    g.add(model);
    light(dark);
  });
  g.userData.night = light;
  return g;
}

/** Bondi: sand, surf, the lifeguard tower, the red and yellow flags you swim between, and a few umbrellas. */
function bondi(o: Opts) {
  const { g, box, flat } = base(o, 0x2f8fb8);
  const sand = lam(0xe9d9ae);
  const foam = lam(0xf4f8fa);
  const white = lam(0xf2efe6);
  const shore = o.z0 + 10;
  flat(-o.half, o.half, o.z0, shore, -0.008, sand);
  flat(-o.half, o.half, shore - 0.3, shore + 0.5, -0.006, foam);
  for (const [x0, x1, dz] of [[-28, -6, 3], [2, 24, 3.4], [-16, 10, 6.5], [-30, -18, 9], [14, 30, 10]]) flat(x0, x1, shore + dz, shore + dz + 0.45, -0.006, foam);

  // The lifeguard tower
  const tz = o.z0 + 5;
  for (const dx of [-0.8, 0.8]) for (const dz of [-0.8, 0.8]) box(0.12, 1.7, 0.12, white, dx, 0.85, tz + dz);
  box(2.2, 1.4, 2.2, lam(0x2f6fb5), 0, 2.4, tz).castShadow = true;
  box(2.24, 0.3, 2.24, white, 0, 2.5, tz);
  box(2.6, 0.14, 2.6, white, 0, 3.17, tz).castShadow = true;
  box(1, 0.08, 1.6, white, -1.4, 1.2, tz).rotation.z = 0.7; // the ramp down to the sand

  // Swim between the flags
  const red = lam(0xd9372b);
  const yel = lam(0xf6c21c);
  for (const x of [-9, 9]) {
    box(0.07, 2.4, 0.07, white, x, 1.2, shore - 1.2);
    box(0.03, 0.3, 0.8, red, x, 2.25, shore - 0.8);
    box(0.03, 0.3, 0.8, yel, x, 1.95, shore - 0.8);
  }

  // Umbrellas and towels
  const shades = [0xd9372b, 0x2f8f83, 0xf6c21c, 0x2f6fb5, 0xf2efe6, 0xe07a3f];
  const spots = [[-22, 3.5], [-15, 6.5], [-6, 3.2], [6, 7.4], [13, 3.8], [21, 6.2], [-26, 7.5]];
  spots.forEach(([x, dz], i) => {
    const z = o.z0 + dz;
    box(0.06, 1.7, 0.06, white, x, 0.85, z);
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.5, 8), lam(shades[i % shades.length]));
    top.position.set(x, 1.85, z);
    top.castShadow = true;
    g.add(top);
    box(1.6, 0.03, 0.7, lam(shades[(i + 2) % shades.length]), x + 0.9, 0.012, z + 0.6);
  });
  return g;
}

export function buildLandmarks(o: Opts) {
  return [bridge(o), operaHouse(o), bondi(o)];
}
