import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { loadModel } from "./models";
import type { Matte } from "./toon";

/*
 * The street's buildings, trees and furniture are pieces from free model kits (Kenney, KayKit: CC0), set out in
 * hundreds of places. Each piece is drawn once however many times it stands in the street: its parts are merged and
 * drawn as one instanced mesh per material. The Kenney kits share one palette texture, so a block can have walls of
 * its own colour by swapping a few swatches of that texture, without touching the models.
 */

/** A rectangle of a palette texture, in its pixels, repainted in another colour with the same shading. */
export type Swap = { at: [x: number, y: number, w: number, h: number]; to: number };

type Part = { geo: THREE.BufferGeometry; mat: Matte };
type Source = { parts: Part[]; box: THREE.Box3 };

const sources = new Map<string, Promise<Source | null>>();

/** A model's parts in its own space, merged by material. */
function source(path: string) {
  let p = sources.get(path);
  if (!p) {
    p = loadModel(path).then((scene) => {
      if (!scene) return null;
      scene.updateMatrixWorld(true);
      const byMat = new Map<Matte, THREE.BufferGeometry[]>();
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const geo = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld);
        const list = byMat.get(o.material as Matte) ?? [];
        list.push(geo);
        byMat.set(o.material as Matte, list);
      });
      const parts: Part[] = [];
      const box = new THREE.Box3();
      for (const [mat, geos] of byMat) {
        // Merging needs the same attributes on every piece
        const names = Object.keys(geos[0].attributes).filter((n) => geos.every((g) => g.attributes[n]));
        for (const g of geos) for (const n of Object.keys(g.attributes)) if (!names.includes(n)) g.deleteAttribute(n);
        // ...and either all indexed or none
        const mixed = geos.some((g) => g.index) && geos.some((g) => !g.index);
        const same = mixed ? geos.map((g) => (g.index ? g.toNonIndexed() : g)) : geos;
        const geo = same.length === 1 ? same[0] : mergeGeometries(same, false);
        if (!geo) continue;
        geo.computeBoundingBox();
        box.union(geo.boundingBox!);
        parts.push({ geo, mat });
      }
      return { parts, box };
    });
    sources.set(path, p);
  }
  return p;
}

/** Repaints swatches of a palette texture, keeping each pixel's shading relative to the swatch's brightest one. */
function repaint(map: THREE.Texture, swaps: Swap[]) {
  const img = map.image as CanvasImageSource & { width: number; height: number };
  const cv = document.createElement("canvas");
  cv.width = img.width;
  cv.height = img.height;
  const c = cv.getContext("2d", { willReadFrequently: true })!;
  c.drawImage(img, 0, 0);
  const s = img.width / 512; // swaps are written for a 512 pixel palette
  for (const { at, to } of swaps) {
    const [x, y, w, h] = at.map((v) => Math.round(v * s));
    const data = c.getImageData(x, y, w, h);
    const d = data.data;
    let ref = 1;
    for (let i = 0; i < d.length; i += 4) ref = Math.max(ref, d[i], d[i + 1], d[i + 2]);
    const [r, g, b] = [(to >> 16) & 255, (to >> 8) & 255, to & 255];
    for (let i = 0; i < d.length; i += 4) {
      const l = Math.max(d[i], d[i + 1], d[i + 2]) / ref;
      d[i] = Math.round(r * l);
      d[i + 1] = Math.round(g * l);
      d[i + 2] = Math.round(b * l);
    }
    c.putImageData(data, x, y);
  }
  const t = new THREE.CanvasTexture(cv);
  t.flipY = map.flipY;
  t.colorSpace = map.colorSpace;
  t.magFilter = map.magFilter;
  t.minFilter = map.minFilter;
  t.wrapS = map.wrapS;
  t.wrapT = map.wrapT;
  return t;
}

/** White over the window swatches and black elsewhere: what glows when the windows are lit. */
function glowMask(map: THREE.Texture, windows: Swap["at"][]) {
  const img = map.image as { width: number; height: number };
  const cv = document.createElement("canvas");
  cv.width = img.width;
  cv.height = img.height;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#000";
  c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = "#fff";
  const s = img.width / 512;
  for (const [x, y, w, h] of windows) c.fillRect(x * s, y * s, w * s, h * s);
  const t = new THREE.CanvasTexture(cv);
  t.flipY = map.flipY;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  return t;
}

export type KitOptions = {
  /** Named recolourings of a palette, by the folder of the models that use it. */
  palettes?: Record<string, { pack: string; swaps: Swap[] }>;
  /** The window swatches of each pack's palette, which light up at night. */
  windows?: Record<string, Swap["at"][]>;
  /** Called once with each material made, so the caller can light the windows at dusk or tint the leaves. */
  made?: (mat: Matte, path: string) => void;
};

type Placing = { path: string; palette: string; mats: THREE.Matrix4[]; shadow: boolean };

export class Kit {
  private placing = new Map<string, Placing>();
  private boxes = new Map<string, THREE.Box3>();
  private mats = new Map<string, Matte>();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(private opts: KitOptions = {}) {}

  /** Loads the pieces, so their sizes are known before they are set out. */
  async load(paths: string[]) {
    const got = await Promise.all(paths.map(source));
    got.forEach((src, i) => src && this.boxes.set(paths[i], src.box));
    return got.every(Boolean);
  }

  /** A loaded piece's extent in its own space. */
  box(path: string) {
    return this.boxes.get(path) ?? new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
  }

  has(path: string) {
    return this.boxes.has(path);
  }

  /**
   * Sets a piece down with its own origin at (x, y, z), turned about the vertical and scaled. sy, if given, scales
   * its height apart from its width.
   */
  put(path: string, x: number, y: number, z: number, turn: number, scale: number, o: { palette?: string; shadow?: boolean; sy?: number; sz?: number } = {}) {
    if (!this.boxes.has(path)) return;
    const key = `${path}|${o.palette ?? ""}|${o.shadow ? 1 : 0}`;
    let p = this.placing.get(key);
    if (!p) {
      p = { path, palette: o.palette ?? "", mats: [], shadow: !!o.shadow };
      this.placing.set(key, p);
    }
    this.q.setFromAxisAngle(this.up, turn);
    this.s.set(scale, scale * (o.sy ?? 1), scale * (o.sz ?? 1));
    p.mats.push(this.m.compose(this.v.set(x, y, z), this.q, this.s).clone());
  }

  private material(src: Matte, palette: string, path: string) {
    const key = `${src.uuid}|${palette}`;
    let mat = this.mats.get(key);
    if (mat) return mat;
    mat = src.clone();
    const pack = path.split("/").slice(0, -1).join("/");
    const pal = palette ? this.opts.palettes?.[palette] : undefined;
    if (src.map && pal) mat.map = repaint(src.map, pal.swaps);
    const win = this.opts.windows?.[pack];
    if (src.map && win) {
      mat.emissive = new THREE.Color(0xffcf6a);
      mat.emissiveMap = glowMask(src.map, win);
      mat.emissiveIntensity = 0;
    }
    this.opts.made?.(mat, path);
    this.mats.set(key, mat);
    return mat;
  }

  /** Everything set out so far, as instanced meshes, ready to add to the scene. Clears the list. */
  async build() {
    const out: THREE.InstancedMesh[] = [];
    for (const p of this.placing.values()) {
      const src = await source(p.path);
      if (!src) continue;
      for (const part of src.parts) {
        const mesh = new THREE.InstancedMesh(part.geo, this.material(part.mat, p.palette, p.path), p.mats.length);
        p.mats.forEach((m, i) => mesh.setMatrixAt(i, m));
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        mesh.castShadow = p.shadow;
        mesh.receiveShadow = true;
        out.push(mesh);
      }
    }
    this.placing.clear();
    return out;
  }
}
