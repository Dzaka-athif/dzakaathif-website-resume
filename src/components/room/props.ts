import * as THREE from "three";

/*
 * Hand-built low-poly props for things the Kenney kit doesn't have.
 * Every prop sits on y = 0 and is centred on x/z, like the normalised Kenney models.
 */

const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

const glow = (color: string, intensity = 0.9) => mat(color, { emissive: color, emissiveIntensity: intensity });

function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  return mesh;
}

function cyl(r: number, len: number, m: THREE.Material, axis: "x" | "y" | "z", x = 0, y = 0, z = 0, seg = 10) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
  if (axis === "x") mesh.rotation.z = Math.PI / 2;
  if (axis === "z") mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

function group(...children: THREE.Object3D[]) {
  const g = new THREE.Group();
  g.add(...children);
  return g;
}

/** A small hatchback, nose pointing to -z. */
function car() {
  const paint = mat("#c8443c", { roughness: 0.5 });
  const dark = mat("#1c1c24");
  const glass = mat("#6fa8c9", { roughness: 0.2, emissive: "#24435a", emissiveIntensity: 0.4 });
  const trim = mat("#9aa0b5");
  const parts: THREE.Object3D[] = [];

  for (const x of [-0.36, 0.36]) {
    for (const z of [-0.62, 0.62]) {
      parts.push(cyl(0.13, 0.1, dark, "x", x, 0.13, z, 12));
      parts.push(cyl(0.06, 0.11, trim, "x", x, 0.13, z, 8));
    }
  }
  parts.push(box(0.8, 0.26, 2.0, paint, 0, 0.27, 0)); // body
  parts.push(box(0.72, 0.25, 1.05, paint, 0, 0.525, 0.12)); // cabin
  parts.push(box(0.735, 0.15, 0.85, glass, 0, 0.53, 0.12)); // side windows
  parts.push(box(0.64, 0.15, 0.02, glass, 0, 0.53, -0.41)); // windscreen
  parts.push(box(0.64, 0.13, 0.02, glass, 0, 0.53, 0.65)); // rear window
  parts.push(box(0.82, 0.07, 0.05, dark, 0, 0.16, -1.0)); // bumpers
  parts.push(box(0.82, 0.07, 0.05, dark, 0, 0.16, 1.0));
  for (const x of [-0.27, 0.27]) {
    parts.push(box(0.15, 0.06, 0.02, glow("#fff1c4"), x, 0.33, -1.005)); // headlights
    parts.push(box(0.13, 0.06, 0.02, glow("#ff4d4d", 0.7), x, 0.33, 1.005)); // tail lights
  }
  parts.push(box(0.22, 0.07, 0.01, mat("#efe9dc"), 0, 0.22, 1.03)); // number plate
  return group(...parts);
}

/** Treadmill, console at -z. */
function treadmill() {
  const frame = mat("#2a2a33");
  const parts: THREE.Object3D[] = [
    box(0.44, 0.08, 1.0, frame, 0, 0.06, 0),
    box(0.34, 0.012, 0.92, mat("#111116"), 0, 0.106, 0.02),
    box(0.04, 0.6, 0.04, frame, -0.2, 0.4, -0.46),
    box(0.04, 0.6, 0.04, frame, 0.2, 0.4, -0.46),
    box(0.44, 0.1, 0.16, frame, 0, 0.72, -0.44),
    box(0.22, 0.06, 0.012, glow("#8fe388", 0.8), 0, 0.73, -0.355),
    box(0.03, 0.03, 0.32, frame, -0.21, 0.64, -0.3),
    box(0.03, 0.03, 0.32, frame, 0.21, 0.64, -0.3),
  ];
  return group(...parts);
}

/** Power rack with a loaded barbell; the bar runs along x, open side at +z. */
function squatRack() {
  const steel = mat("#3a3f55");
  const plate = mat("#1d1d24");
  const accent = mat("#c8443c");
  const parts: THREE.Object3D[] = [box(1.12, 0.02, 0.72, mat("#7d5f42"), 0, 0.01, 0)]; // platform
  for (const x of [-0.42, 0.42]) {
    for (const z of [-0.22, 0.22]) parts.push(box(0.05, 0.96, 0.05, steel, x, 0.5, z));
    parts.push(box(0.05, 0.05, 0.49, steel, x, 0.955, 0));
    parts.push(box(0.05, 0.03, 0.62, steel, x, 0.035, 0));
  }
  for (const z of [-0.22, 0.22]) parts.push(box(0.89, 0.05, 0.05, steel, 0, 0.955, z));
  parts.push(cyl(0.016, 1.34, mat("#c9ccd6"), "x", 0, 0.62, 0.25)); // bar
  for (const s of [-1, 1]) {
    parts.push(cyl(0.15, 0.05, plate, "x", s * 0.53, 0.62, 0.25, 14));
    parts.push(cyl(0.11, 0.035, accent, "x", s * 0.58, 0.62, 0.25, 14));
  }
  return group(...parts);
}

/** Flat bench, long side along z. */
function weightBench() {
  const steel = mat("#3a3f55");
  const pad = mat("#2b2b38");
  return group(
    box(0.26, 0.07, 0.82, pad, 0, 0.36, 0),
    box(0.06, 0.3, 0.06, steel, 0, 0.17, -0.32),
    box(0.06, 0.3, 0.06, steel, 0, 0.17, 0.32),
    box(0.4, 0.04, 0.07, steel, 0, 0.02, -0.32),
    box(0.4, 0.04, 0.07, steel, 0, 0.02, 0.32),
    box(0.06, 0.04, 0.64, steel, 0, 0.16, 0),
  );
}

/** Two-tier dumbbell rack, long side along x. */
function dumbbellRack() {
  const steel = mat("#3a3f55");
  const head = mat("#1d1d24");
  const handle = mat("#c9ccd6");
  const parts: THREE.Object3D[] = [];
  for (const x of [-0.44, 0.44]) parts.push(box(0.04, 0.42, 0.3, steel, x, 0.21, 0));
  const shelves = [0.2, 0.36];
  for (const y of shelves) parts.push(box(0.92, 0.03, 0.3, steel, 0, y, 0));
  shelves.forEach((y, row) => {
    for (let i = 0; i < 5; i++) {
      const x = -0.34 + i * 0.17;
      const r = 0.032 + (row === 0 ? i : i * 0.6) * 0.004;
      parts.push(cyl(0.012, 0.14, handle, "z", x, y + 0.015 + r, 0));
      parts.push(cyl(r, 0.04, head, "z", x, y + 0.015 + r, -0.075));
      parts.push(cyl(r, 0.04, head, "z", x, y + 0.015 + r, 0.075));
    }
  });
  return group(...parts);
}

function yogaMat() {
  return group(box(0.36, 0.012, 0.92, mat("#c79bf2"), 0, 0.006, 0), cyl(0.04, 0.36, mat("#b086dd"), "x", 0, 0.04, -0.46));
}

export const props = { car, treadmill, squatRack, weightBench, dumbbellRack, yogaMat };
export type PropName = keyof typeof props;
