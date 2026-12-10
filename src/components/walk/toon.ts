import * as THREE from "three";

/*
 * Everything in the street is shaded in three flat bands, lit, mid and shadow, the way pixel art is painted, rather
 * than in a smooth ramp. One ramp is shared by every material, so the walls, the props and the library models all
 * break into the same three tones under the sun.
 */
const ramp = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]), 3, 1);
ramp.magFilter = THREE.NearestFilter;
ramp.minFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

export type Matte = THREE.MeshToonMaterial;

/** A matte material in the street's three tones. */
export const matte = (color: THREE.ColorRepresentation, extra: THREE.MeshToonMaterialParameters = {}): Matte =>
  new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...extra });
