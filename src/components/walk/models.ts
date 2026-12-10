import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/*
 * Models from other people's libraries, in /public/models: Kenney's (CC0) and the Opera House by Nick Reinhardt
 * (CC-BY 4.0, credited on the page). Each loads once and is shared; until it arrives, or if it never does, the street
 * keeps what was built for it in code.
 */

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<THREE.Object3D | null>>();
const mattes = new Map<string, THREE.Material>();

/**
 * The street is lit as matte things under a low sun. A library model's own materials are turned into matte ones
 * with the same colours and pictures, so the light and the pixel pass treat it like everything else.
 */
function matte(m: THREE.Material) {
  let out = mattes.get(m.uuid);
  if (!out) {
    const s = m as THREE.MeshStandardMaterial;
    out = new THREE.MeshLambertMaterial({
      color: s.color ?? 0xffffff,
      map: s.map ?? null,
      emissive: s.emissive ?? 0x000000,
      emissiveMap: s.emissiveMap ?? null,
      transparent: s.transparent,
      opacity: s.opacity,
      alphaTest: s.alphaTest,
      side: s.side,
    });
    out.name = m.name;
    mattes.set(m.uuid, out);
  }
  return out;
}

export function loadModel(path: string) {
  let p = cache.get(path);
  if (!p) {
    p = loader
      .loadAsync(`/models/${path}`)
      .then((gltf) => {
        gltf.scene.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          o.material = Array.isArray(o.material) ? o.material.map(matte) : matte(o.material);
          o.castShadow = true;
          o.receiveShadow = true;
        });
        return gltf.scene;
      })
      .catch(() => null);
    cache.set(path, p);
  }
  return p;
}

export type Fit = {
  /** How long it should be along this axis, after turning, in metres. */
  size: number;
  axis: "x" | "y" | "z";
  /** Turned this much about the vertical first. */
  turn?: number;
};

/** A copy of a model turned and scaled to fit, standing on y = 0 with its middle over the origin. */
export async function placed(path: string, fit: Fit) {
  const src = await loadModel(path);
  if (!src) return null;
  const turned = new THREE.Group();
  const copy = src.clone(true);
  copy.rotation.y = fit.turn ?? 0;
  turned.add(copy);
  const box = new THREE.Box3().setFromObject(turned);
  const size = box.getSize(new THREE.Vector3());
  turned.scale.setScalar(fit.size / size[fit.axis]);
  const c = box.getCenter(new THREE.Vector3());
  copy.position.set(-c.x, -box.min.y, -c.z);
  return turned;
}

/**
 * Puts a library model into `group` in place of what was built for it in code, once it has loaded. `stand` turns
 * and scales it; `at` moves it within the group; `tune` adjusts each of its materials once. The parts it replaces are
 * hidden rather than removed, so nothing else that points at them breaks.
 */
export function swapIn(
  group: THREE.Object3D,
  replaces: THREE.Object3D[],
  path: string,
  stand: Fit,
  at?: THREE.Vector3Like,
  tune?: (material: THREE.MeshLambertMaterial) => void,
) {
  void placed(path, stand).then((m) => {
    if (!m) return;
    if (at) m.position.set(at.x, at.y, at.z);
    if (tune) {
      const seen = new Set<THREE.Material>();
      m.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
          if (seen.has(mat)) continue;
          seen.add(mat);
          tune(mat as THREE.MeshLambertMaterial);
        }
      });
    }
    for (const r of replaces) r.visible = false;
    group.add(m);
  });
}
