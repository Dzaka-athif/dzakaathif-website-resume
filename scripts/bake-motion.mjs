/*
 * Bakes the walker's motion clips from Quaternius' Universal Animation Library (Standard, CC0):
 *   https://quaternius.com/packs/universalanimationlibrary.html
 *
 *   node scripts/bake-motion.mjs path/to/AnimationLibrary_Godot_Standard.glb
 *
 * The library is mocap-style animation on one humanoid skeleton. The walker is not skinned: he is rigid voxel
 * parts on a small skeleton of his own (src/components/walk/Figure.ts). So each clip is sampled here, every bone's
 * turn in the world is carried over onto the matching joint of his skeleton, and the result is written as plain
 * numbers to public/motion/walker.json, about a sixtieth the size of the library's file.
 *
 * His skeleton faces +x with y up and z to his right. The library's faces +z with y up, so its right is -x.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

// From src/components/walk/voxelFigure.ts
const L1 = 0.44;
const L2 = 0.44;
const ANKLE = 0.06;
const HIP_Z = 0.097;
const STAND = 0.868 + ANKLE; // his hips above the ground, standing

const FPS = 30;
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../public/motion/walker.json");

/** His joints, in the order every frame lists them; and the library's bone for each. */
const JOINTS = [
  ["hips", "DEF-hips"],
  ["torso", "DEF-spine.003"],
  ["head", "DEF-head"],
  ["thighR", "DEF-thigh.R"],
  ["kneeR", "DEF-shin.R"],
  ["footR", "DEF-foot.R"],
  ["thighL", "DEF-thigh.L"],
  ["kneeL", "DEF-shin.L"],
  ["footL", "DEF-foot.L"],
  ["shoulderR", "DEF-upper_arm.R"],
  ["elbowR", "DEF-forearm.R"],
  ["shoulderL", "DEF-upper_arm.L"],
  ["elbowL", "DEF-forearm.L"],
];
const PARENT = { hips: null, torso: "hips", head: "torso", thighR: "hips", kneeR: "thighR", footR: "kneeR", thighL: "hips", kneeL: "thighL", footL: "kneeL", shoulderR: "torso", elbowR: "shoulderR", shoulderL: "torso", elbowL: "shoulderL" };
/** Limbs carry their direction over; the rest are upright in the library's rest pose, as his are.
    His torso is one rigid block hinged at the hips, where the library's spine curves: it is aimed down the spine as a
    whole, from the hips to the neck, and keeps the chest's facing. Following the chest alone would bend him double. */
const LIMB = new Set(["thighR", "kneeR", "thighL", "kneeL", "shoulderR", "elbowR", "shoulderL", "elbowL"]);

/** Loops are lined up so that the start of each is his right foot reaching furthest forward, as in Figure.pose. */
const CLIPS = {
  idle: { src: "Idle_Loop", loop: "time" },
  walk: { src: "Walk_Loop", loop: "stride" },
  jog: { src: "Jog_Fwd_Loop", loop: "stride" },
  sprint: { src: "Sprint_Loop", loop: "stride" },
  jumpStart: { src: "Jump_Start" },
  jumpLand: { src: "Jump_Land" },
  roll: { src: "Roll" },
};

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/bake-motion.mjs AnimationLibrary_Godot_Standard.glb");
  process.exit(1);
}
const buf = fs.readFileSync(file);
const gltf = await new Promise((ok, fail) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "", ok, fail));
const scene = gltf.scene;
const bone = (name) => {
  const b = scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
  if (!b) throw new Error(`no bone ${name}`);
  return b;
};

// The library's world into his: forward, up, right
const W = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1));
const toMine = (v) => new THREE.Vector3(v.z, v.y, -v.x);
const worldQ = (b) => W.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion()));

// In the rest pose, what each of his joints should be in the world, and so the fixed turn from the library's bone to his
scene.updateMatrixWorld(true);
const fix = {};
for (const [name, src] of JOINTS) {
  const b = bone(src);
  let want = new THREE.Quaternion();
  if (LIMB.has(name)) {
    // His limbs hang along -y, and their front is +x: point -y down the library's bone, keep +x as forward as it goes
    const child = b.children.find((c) => c.isBone) ?? b.children[0];
    const from = toMine(b.getWorldPosition(new THREE.Vector3()));
    const to = toMine(child.getWorldPosition(new THREE.Vector3()));
    const y = from.sub(to).normalize();
    const x = new THREE.Vector3(1, 0, 0).addScaledVector(y, -y.x).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }
  fix[name] = worldQ(b).invert().multiply(want);
}
/** The way the chest faces, in the chest's own space: forward in the rest pose. */
const chestFront = new THREE.Vector3(1, 0, 0).applyQuaternion(worldQ(bone("DEF-spine.003")).invert());
function spineLine() {
  const y = toMine(bone("DEF-neck").getWorldPosition(new THREE.Vector3()).sub(bone("DEF-hips").getWorldPosition(new THREE.Vector3()))).normalize();
  const front = chestFront.clone().applyQuaternion(worldQ(bone("DEF-spine.003")));
  const x = front.addScaledVector(y, -front.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
}
/** How far his pelvis turns with his torso rather than his hips. It carries the tail of his shirt, which would
    otherwise stick out behind him in a crouch. */
const PELVIS_WITH_TORSO = 0.5;

// Where he meets the ground: his heel and toe, and the library's heel and ball of the foot, in each foot's own space
const myFoot = [new THREE.Vector3(-0.08, -ANKLE, 0), new THREE.Vector3(0.2, -ANKLE, 0)];
const theirFoot = ["DEF-foot.L", "DEF-foot.R"].map((n) => {
  const f = bone(n);
  const ankle = f.getWorldPosition(new THREE.Vector3());
  const toe = bone(n.replace("foot", "toe")).getWorldPosition(new THREE.Vector3());
  const inv = f.matrixWorld.clone().invert();
  return { f, pts: [new THREE.Vector3(ankle.x, 0, ankle.z - 0.03).applyMatrix4(inv), new THREE.Vector3(toe.x, 0, toe.z).applyMatrix4(inv)] };
});
const theirHips = bone("DEF-hips");
const restHips = theirHips.getWorldPosition(new THREE.Vector3());
const k = STAND / restHips.y;

const lowestOfTheirs = () => Math.min(...theirFoot.flatMap(({ f, pts }) => pts.map((p) => p.clone().applyMatrix4(f.matrixWorld).y)));
/** His lowest heel or toe, with his hips at height 0, from the joints' turns in the world. */
const lowestOfMine = (Q) => {
  let low = Infinity;
  for (const [side, dz] of [["R", HIP_Z], ["L", -HIP_Z]]) {
    const hip = new THREE.Vector3(0, 0, dz).applyQuaternion(Q.hips);
    const knee = hip.clone().add(new THREE.Vector3(0, -L1, 0).applyQuaternion(Q[`thigh${side}`]));
    const ankle = knee.clone().add(new THREE.Vector3(0, -L2, 0).applyQuaternion(Q[`knee${side}`]));
    for (const p of myFoot) low = Math.min(low, ankle.clone().add(p.clone().applyQuaternion(Q[`foot${side}`])).y);
  }
  return low;
};

const mixer = new THREE.AnimationMixer(scene);
const r4 = (v) => Math.round(v * 10000) / 10000;

function frameAt(clip, t) {
  mixer.stopAllAction();
  const act = mixer.clipAction(clip);
  act.setLoop(THREE.LoopOnce, 1);
  act.clampWhenFinished = true;
  act.reset().play();
  mixer.setTime(Math.min(t, clip.duration - 1e-4));
  scene.updateMatrixWorld(true);
  const Q = {};
  for (const [name, src] of JOINTS) Q[name] = worldQ(bone(src)).multiply(fix[name]);
  Q.torso = spineLine();
  Q.hips.slerp(Q.torso, PELVIS_WITH_TORSO);
  // Hips: as high as the library's, then moved so his feet are as near the ground as its feet are
  const h = toMine(theirHips.getWorldPosition(new THREE.Vector3()).sub(new THREE.Vector3(restHips.x, 0, restHips.z))).multiplyScalar(k);
  h.y = lowestOfTheirs() * k - lowestOfMine(Q);
  const out = [r4(h.x), r4(h.y), r4(h.z)];
  for (const [name] of JOINTS) {
    const p = PARENT[name];
    const local = p ? Q[p].clone().invert().multiply(Q[name]) : Q[name].clone();
    if (local.w < 0) local.set(-local.x, -local.y, -local.z, -local.w); // one hemisphere, so neighbouring frames blend the short way
    out.push(r4(local.x), r4(local.y), r4(local.z), r4(local.w));
  }
  return out;
}

/** When, in a walk or run loop, his right foot is furthest ahead of his hips. */
function strideStart(clip) {
  let best = 0;
  let most = -Infinity;
  for (let t = 0; t < clip.duration; t += 1 / 120) {
    frameAt(clip, t);
    const ahead = toMine(bone("DEF-foot.R").getWorldPosition(new THREE.Vector3()).sub(theirHips.getWorldPosition(new THREE.Vector3()))).x;
    if (ahead > most) [most, best] = [ahead, t];
  }
  return best;
}

const clips = {};
for (const [name, { src, loop }] of Object.entries(CLIPS)) {
  const clip = gltf.animations.find((a) => a.name === src);
  if (!clip) throw new Error(`no clip ${src}`);
  const n = Math.max(2, Math.round(clip.duration * FPS));
  const from = loop === "stride" ? strideStart(clip) : 0;
  const frames = [];
  if (loop) for (let i = 0; i < n; i++) frames.push(frameAt(clip, (from + (i / n) * clip.duration) % clip.duration));
  else for (let i = 0; i <= n; i++) frames.push(frameAt(clip, (i / n) * clip.duration));
  clips[name] = { duration: r4(clip.duration), loop: Boolean(loop), frames };
  console.log(`${name.padEnd(10)} ${src.padEnd(14)} ${frames.length} frames${loop === "stride" ? `, stride from ${from.toFixed(3)} s` : ""}`);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ source: "Quaternius Universal Animation Library (Standard), CC0", joints: JOINTS.map(([n]) => n), clips }));
console.log(`wrote ${path.relative(process.cwd(), OUT)}: ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
