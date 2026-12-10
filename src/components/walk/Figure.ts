import * as THREE from "three";
import { ANKLE, ELBOW, HIP_Z, L1, L2, NECK, SHOULDER, figureParts, type Outfit } from "./voxelFigure";
import { FRAME, mix, sample, type ClipName } from "./motion";

/* The walker: a voxel figure on a small skeleton, with Dzaka's build from his walking pad videos
   (broad shoulders, fitted tee, shorts above the knee, slides, short dark hair).
   The team are the same figure in other clothes. He faces +x.
   He moves by motion clips (motion.ts) once they have loaded, and by the drawn poses below until then. */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class Figure {
  readonly root = new THREE.Group();
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group; foot: THREE.Group }[] = [];
  private arms: { shoulder: THREE.Group; elbow: THREE.Group }[] = [];
  /** His joints in the order of a motion frame (motion.ts JOINTS); the pose they are in; and room to blend. */
  private joints: THREE.Object3D[] = [];
  private cur = new Float32Array(FRAME);
  private tmp = [new Float32Array(FRAME), new Float32Array(FRAME), new Float32Array(FRAME)];
  private gaze = new THREE.Quaternion();
  private euler = new THREE.Euler();

  constructor(o: Outfit, mat: THREE.Material) {
    const parts = figureParts(o);
    const put = (geo: THREE.BufferGeometry, parent: THREE.Object3D) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      parent.add(m);
    };
    const joint = (parent: THREE.Object3D, x: number, y: number, z: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    };

    this.root.add(this.hips);
    put(parts.pelvis, this.hips);
    // Legs: index 0 is his right
    for (const z of [HIP_Z, -HIP_Z]) {
      const hip = joint(this.hips, 0, 0, z);
      put(parts.thigh, hip);
      const knee = joint(hip, 0, -L1, 0);
      put(parts.shin, knee);
      const foot = joint(knee, 0, -L2, 0);
      put(parts.foot, foot);
      this.legs.push({ hip, knee, foot });
    }

    this.hips.add(this.torso);
    put(parts.torso, this.torso);
    // The head turns on the neck, so he can look at a billboard as he passes it
    this.head.position.y = NECK;
    this.torso.add(this.head);
    put(parts.head, this.head);

    [SHOULDER.z, -SHOULDER.z].forEach((z, i) => {
      const shoulder = joint(this.torso, 0, SHOULDER.y, z);
      put(parts.upperArm, shoulder);
      const elbow = joint(shoulder, 0, -ELBOW, 0);
      put(parts.forearm[i], elbow);
      this.arms.push({ shoulder, elbow });
    });
    const [r, l] = this.legs;
    const [ra, la] = this.arms;
    this.joints = [this.hips, this.torso, this.head, r.hip, r.knee, r.foot, l.hip, l.knee, l.foot, ra.shoulder, ra.elbow, la.shoulder, la.elbow];
    this.capture();
  }

  /** Put his joints in the pose in `cur`, and his head's turn on top of it. */
  private commit() {
    const c = this.cur;
    this.hips.position.set(c[0], c[1], c[2]);
    this.joints.forEach((j, i) => j.quaternion.fromArray(c, 3 + i * 4));
    this.head.quaternion.multiply(this.gaze);
  }

  /** Read the drawn pose back, so that clips laid over it blend from where he is. */
  private capture() {
    const c = this.cur;
    c[0] = this.hips.position.x;
    c[1] = this.hips.position.y;
    c[2] = this.hips.position.z;
    this.joints.forEach((j, i) => j.quaternion.toArray(c, 3 + i * 4));
  }

  /**
   * Lay part of a clip over the pose he is in: u runs 0 to 1 through it, and w is how much of it shows.
   * Several can be laid one over another; the last is on top. With `arms`, only his arms take it up.
   * Does nothing before the clips have loaded.
   */
  act(name: ClipName, u: number, w: number, arms = false) {
    if (w <= 0.001 || !sample(name, u, this.tmp[0])) return;
    if (arms) {
      // The arms are the last four joints of a frame: lay the rest of the clip's frame over with what he has now
      this.tmp[0].set(this.cur.subarray(0, FRAME - 16));
    }
    mix(this.cur, this.tmp[0], Math.min(1, w), this.cur);
    this.commit();
  }

  /** Wave with the right hand over his head: t in seconds, w how far into the wave he is (0 to 1). */
  wave(t: number, w: number) {
    if (w <= 0.001) return;
    const [ra] = this.arms;
    // The arm swings up and out to his right; the forearm sways from the elbow
    this.waveQ.setFromEuler(this.euler.set(-2.55, 0, 0.25));
    ra.shoulder.quaternion.slerp(this.waveQ, w);
    this.waveQ.setFromEuler(this.euler.set(Math.sin(t * 9) * 0.55, 0, 0));
    ra.elbow.quaternion.slerp(this.waveQ, w);
  }
  private waveQ = new THREE.Quaternion();

  /** Turn the head: yaw to his left (positive) or right, and pitch up. */
  look(yaw: number, up = 0) {
    this.gaze.setFromEuler(this.euler.set(0, yaw, up));
    this.head.quaternion.fromArray(this.cur, 3 + 2 * 4).multiply(this.gaze);
  }

  /**
   * phi: where he is in the stride; each half turn is a footfall, and at 0 his right foot is furthest forward.
   * w: 0 standing, 1 walking. half: half a step, in metres (the drawn poses only). run: 0 walking, 1 running.
   */
  pose(phi: number, w: number, half: number, run = 0) {
    const [a, b, idle] = this.tmp;
    const u = phi / (Math.PI * 2);
    // Walking, he goes through a jog into a flat-out sprint as run comes up
    const fast = run < 0.5;
    if (sample(fast ? "walk" : "jog", u, a) && sample(fast ? "jog" : "sprint", u, b) && sample("idle", performance.now() / 2500, idle)) {
      mix(a, b, fast ? run * 2 : run * 2 - 1, a);
      mix(idle, a, w, this.cur);
      this.commit();
      return;
    }
    this.drawn(phi, w, half, run);
    this.capture();
    this.commit();
  }

  /** The pose drawn by hand, from before there were clips. */
  private drawn(phi: number, w: number, half: number, run: number) {
    // Running is drawn large: a long reach, knees up, a deep lean, pumping arms, and both feet off the ground between strides
    half *= 1 + 0.85 * run;
    const hipH = lerp(0.868, 0.815 - 0.05 * run - (0.025 + 0.03 * run) * Math.cos(2 * phi), w);
    const sway = Math.cos(phi) * w;
    const flight = 0.13 * run * w * Math.abs(Math.cos(phi));
    this.hips.position.set(0, hipH + ANKLE + flight, 0);
    this.head.rotation.set(0, 0, 0);
    this.hips.rotation.set(0, (0.1 + 0.14 * run) * sway, 0);
    this.torso.rotation.set(0, -(0.24 + 0.22 * run) * sway, -0.05 * w - 0.4 * run * w);

    this.legs.forEach((leg, i) => {
      const ph = phi + i * Math.PI;
      // On the ground the foot travels back a full step; in the air it swings forward again.
      const fx = w * half * Math.cos(ph) + (1 - w) * (i ? -0.04 : 0.04);
      const lift = w * Math.max(0, -Math.sin(ph)) * (0.15 + 0.3 * run);
      const dy = hipH - lift;
      const dist = Math.hypot(fx, dy);
      const d = Math.min(dist, L1 + L2 - 0.004);
      const reach = Math.atan2(fx, dy);
      const open = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
      const bend = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
      leg.hip.rotation.set(0, 0, reach + open);
      leg.knee.rotation.set(0, 0, -bend);
      leg.foot.rotation.set(0, 0, -(reach + open - bend) - 0.5 * lift * Math.max(0, Math.sin(ph + 0.9)));
    });

    this.arms.forEach((arm, i) => {
      const swing = -(0.62 + 0.75 * run) * Math.cos(phi + i * Math.PI) * w;
      arm.shoulder.rotation.set(0, 0, swing + 0.25 * run * w);
      arm.elbow.rotation.set(0, 0, 0.12 + (0.5 + 1.15 * run) * w + 0.2 * Math.max(0, swing));
    });
  }
}
