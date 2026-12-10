/*
 * Bakes the walker's motion clips from Quaternius' Universal Animation Libraries 1 and 2 (Standard, CC0):
 *   https://quaternius.com/packs/universalanimationlibrary.html
 *   https://quaternius.com/packs/universalanimationlibrary2.html
 *
 *   node scripts/bake-motion.mjs path/to/AnimationLibrary_Godot_Standard.glb path/to/UAL2_Standard.glb
 *
 * The libraries are mocap-style animation on one humanoid skeleton (the second names its bones differently). The walker is not skinned: he is rigid voxel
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
const NECK = 0.64;
const SHOULDER = { y: 0.53, z: 0.27 };
const ELBOW = 0.28;
const STAND = 0.868 + ANKLE; // his hips above the ground, standing

const FPS = 30;
const r4 = (v) => Math.round(v * 10000) / 10000;
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../public/motion/walker.json");

/** His joints, in the order every frame lists them. */
const JOINTS = ["hips", "torso", "head", "thighR", "kneeR", "footR", "thighL", "kneeL", "footL", "shoulderR", "elbowR", "shoulderL", "elbowL"];
/** Each library's name for the bones used: his joints, and the neck and toes. */
const BONES = [
  {
    hips: "DEF-hips", torso: "DEF-spine.003", head: "DEF-head", neck: "DEF-neck",
    thighR: "DEF-thigh.R", kneeR: "DEF-shin.R", footR: "DEF-foot.R", toeR: "DEF-toe.R",
    thighL: "DEF-thigh.L", kneeL: "DEF-shin.L", footL: "DEF-foot.L", toeL: "DEF-toe.L",
    shoulderR: "DEF-upper_arm.R", elbowR: "DEF-forearm.R", shoulderL: "DEF-upper_arm.L", elbowL: "DEF-forearm.L",
  },
  {
    hips: "pelvis", torso: "spine_03", head: "Head", neck: "neck_01",
    thighR: "thigh_r", kneeR: "calf_r", footR: "foot_r", toeR: "ball_r",
    thighL: "thigh_l", kneeL: "calf_l", footL: "foot_l", toeL: "ball_l",
    shoulderR: "upperarm_r", elbowR: "lowerarm_r", shoulderL: "upperarm_l", elbowL: "lowerarm_l",
  },
];
const PARENT = { hips: null, torso: "hips", head: "torso", thighR: "hips", kneeR: "thighR", footR: "kneeR", thighL: "hips", kneeL: "thighL", footL: "kneeL", shoulderR: "torso", elbowR: "shoulderR", shoulderL: "torso", elbowL: "shoulderL" };
/** Limbs carry their direction over; the rest are upright in the library's rest pose, as his are.
    His torso is one rigid block hinged at the hips, where the library's spine curves: it is aimed down the spine as a
    whole, from the hips to the neck, and keeps the chest's facing. Following the chest alone would bend him double. */
const LIMB = new Set(["thighR", "kneeR", "thighL", "kneeL", "shoulderR", "elbowR", "shoulderL", "elbowL"]);

/** Which library (0 or 1) and clip each comes from. Loops are lined up so that the start of each is his right
    foot reaching furthest forward, as in Figure.pose. */
const CLIPS = {
  idle: { lib: 0, src: "Idle_Loop", loop: "time" },
  walk: { lib: 0, src: "Walk_Loop", loop: "stride" },
  jog: { lib: 0, src: "Jog_Fwd_Loop", loop: "stride" },
  sprint: { lib: 0, src: "Sprint_Loop", loop: "stride" },
  jumpStart: { lib: 0, src: "Jump_Start" },
  jumpLand: { lib: 0, src: "Jump_Land" },
  // The library's roll is a dive roll, up over something; this one has to go under a bar. So it is kept on the
  // ground: in every frame his hips are let down as far as they go with some part of him still on the road
  roll: { lib: 0, src: "Roll", ground: "body" },
  flinch: { lib: 0, src: "Hit_Chest" },
  knockdown: { lib: 1, src: "Hit_Knockback" },
  getUp: { lib: 1, src: "LayToIdle" },
};

const files = process.argv.slice(2, 4);
if (files.length < 2) {
  console.error("usage: node scripts/bake-motion.mjs AnimationLibrary_Godot_Standard.glb UAL2_Standard.glb");
  process.exit(1);
}

/** One library, ready to sample: its clips, and a frame of any of them carried over onto his skeleton. */
async function library(file, names) {
  const buf = fs.readFileSync(file);
  const gltf = await new Promise((ok, fail) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "", ok, fail));
  const scene = gltf.scene;
  const bone = (key) => {
    const b = scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(names[key]));
    if (!b) throw new Error(`no bone ${names[key]} in ${file}`);
    return b;
  };

  // The library's world into his: forward, up, right
  const W = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1));
  const toMine = (v) => new THREE.Vector3(v.z, v.y, -v.x);
  const worldQ = (b) => W.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion()));

  // In the rest pose, what each of his joints should be in the world, and so the fixed turn from the library's bone to his
  scene.updateMatrixWorld(true);
  const fix = {};
  for (const name of JOINTS) {
    const b = bone(name);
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
  const chestFront = new THREE.Vector3(1, 0, 0).applyQuaternion(worldQ(bone("torso")).invert());
  function spineLine() {
    const y = toMine(bone("neck").getWorldPosition(new THREE.Vector3()).sub(bone("hips").getWorldPosition(new THREE.Vector3()))).normalize();
    const front = chestFront.clone().applyQuaternion(worldQ(bone("torso")));
    const x = front.addScaledVector(y, -front.dot(y)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
  }
  /** How far his pelvis turns with his torso rather than his hips. It carries the tail of his shirt, which would
      otherwise stick out behind him in a crouch. */
  const PELVIS_WITH_TORSO = 0.5;

  // Where he meets the ground: his heel and toe, and the library's heel and ball of the foot, in each foot's own space
  const myFoot = [new THREE.Vector3(-0.08, -ANKLE, 0), new THREE.Vector3(0.2, -ANKLE, 0)];
  const theirFoot = ["L", "R"].map((side) => {
    const f = bone(`foot${side}`);
    const ankle = f.getWorldPosition(new THREE.Vector3());
    const toe = bone(`toe${side}`).getWorldPosition(new THREE.Vector3());
    const inv = f.matrixWorld.clone().invert();
    return { f, pts: [new THREE.Vector3(ankle.x, 0, ankle.z - 0.03).applyMatrix4(inv), new THREE.Vector3(toe.x, 0, toe.z).applyMatrix4(inv)] };
  });
  const theirHips = bone("hips");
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
  /** The lowest and highest of him, feet, knees, seat, back, shoulders, head and hands, with his hips at height 0. */
  const extentOfMine = (Q) => {
    const at = (q, p) => p.clone().applyQuaternion(q);
    const pts = [];
    for (const [side, dz] of [["R", HIP_Z], ["L", -HIP_Z]]) {
      const hip = at(Q.hips, new THREE.Vector3(0, 0, dz));
      const knee = hip.clone().add(at(Q[`thigh${side}`], new THREE.Vector3(0, -L1, 0)));
      const ankle = knee.clone().add(at(Q[`knee${side}`], new THREE.Vector3(0, -L2, 0)));
      pts.push(knee.clone().add(at(Q[`knee${side}`], new THREE.Vector3(0.06, 0, 0))));
      for (const p of myFoot) pts.push(ankle.clone().add(at(Q[`foot${side}`], p)));
    }
    for (const x of [-0.11, 0.11]) for (const y of [-0.08, 0.25, 0.6]) for (const z of [-0.2, 0.2]) pts.push(at(y < 0 ? Q.hips : Q.torso, new THREE.Vector3(x, y, z)));
    const neck = at(Q.torso, new THREE.Vector3(0, NECK, 0));
    for (const p of [[0, 0.29, 0], [0.1, 0.12, 0], [-0.1, 0.12, 0], [0, 0.12, 0.09], [0, 0.12, -0.09]]) pts.push(neck.clone().add(at(Q.head, new THREE.Vector3(...p))));
    for (const [side, dz] of [["R", SHOULDER.z], ["L", -SHOULDER.z]]) {
      const elbow = at(Q.torso, new THREE.Vector3(0, SHOULDER.y, dz)).add(at(Q[`shoulder${side}`], new THREE.Vector3(0, -ELBOW, 0)));
      pts.push(elbow, elbow.clone().add(at(Q[`elbow${side}`], new THREE.Vector3(0, -0.34, 0))));
    }
    return { low: Math.min(...pts.map((p) => p.y)), high: Math.max(...pts.map((p) => p.y)) };
  };

  const mixer = new THREE.AnimationMixer(scene);

  function frameAt(clip, t, ground = "feet") {
    mixer.stopAllAction();
    const act = mixer.clipAction(clip);
    act.setLoop(THREE.LoopOnce, 1);
    act.clampWhenFinished = true;
    act.reset().play();
    mixer.setTime(Math.min(t, clip.duration - 1e-4));
    scene.updateMatrixWorld(true);
    const Q = {};
    for (const name of JOINTS) Q[name] = worldQ(bone(name)).multiply(fix[name]);
    Q.torso = spineLine();
    Q.hips.slerp(Q.torso, PELVIS_WITH_TORSO);
    // Hips: as high as the library's, then moved so his feet are as near the ground as its feet are
    const h = toMine(theirHips.getWorldPosition(new THREE.Vector3()).sub(new THREE.Vector3(restHips.x, 0, restHips.z))).multiplyScalar(k);
    h.y = lowestOfTheirs() * k - lowestOfMine(Q);
    if (ground === "body") {
      const { low, high } = extentOfMine(Q);
      h.y = Math.min(h.y, -low);
      frameAt.high = h.y + high;
    }
    const out = [r4(h.x), r4(h.y), r4(h.z)];
    for (const name of JOINTS) {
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
      const ahead = toMine(bone("footR").getWorldPosition(new THREE.Vector3()).sub(theirHips.getWorldPosition(new THREE.Vector3()))).x;
      if (ahead > most) [most, best] = [ahead, t];
    }
    return best;
  }

  return { gltf, frameAt, strideStart };
}

const libs = [];
for (let i = 0; i < files.length; i++) libs.push(await library(files[i], BONES[i]));

const clips = {};
for (const [name, { lib, src, loop, ground }] of Object.entries(CLIPS)) {
  const { gltf, frameAt, strideStart } = libs[lib];
  const clip = gltf.animations.find((a) => a.name === src);
  if (!clip) throw new Error(`no clip ${src}`);
  const n = Math.max(2, Math.round(clip.duration * FPS));
  const from = loop === "stride" ? strideStart(clip) : 0;
  const frames = [];
  if (loop) for (let i = 0; i < n; i++) frames.push(frameAt(clip, (from + (i / n) * clip.duration) % clip.duration));
  else
    for (let i = 0; i <= n; i++) {
      frames.push(frameAt(clip, (i / n) * clip.duration, ground));
      if (ground && process.env.SHOW_HEIGHT) console.log(`  u ${(i / n).toFixed(3)}  top of him ${frameAt.high.toFixed(2)} m  hips ${frames.at(-1)[1].toFixed(2)} m`);
    }
  clips[name] = { duration: r4(clip.duration), loop: Boolean(loop), frames };
  console.log(`${name.padEnd(10)} ${src.padEnd(14)} ${frames.length} frames${loop === "stride" ? `, stride from ${from.toFixed(3)} s` : ""}`);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ source: "Quaternius Universal Animation Libraries 1 and 2 (Standard), CC0", joints: JOINTS, clips }));
console.log(`wrote ${path.relative(process.cwd(), OUT)}: ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
