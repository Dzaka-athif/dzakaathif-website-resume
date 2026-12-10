import * as THREE from "three";
import { ANKLE, ELBOW, HIP_Z, L1, L2, NECK, SHOULDER, figureParts, type Outfit } from "./voxelFigure";

/* The walker: a voxel figure on a small skeleton, with Dzaka's build from his walking pad videos
   (broad shoulders, fitted tee, shorts above the knee, slides, short dark hair).
   The team are the same figure in other clothes. He faces +x. */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class Figure {
  readonly root = new THREE.Group();
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group; foot: THREE.Group }[] = [];
  private arms: { shoulder: THREE.Group; elbow: THREE.Group }[] = [];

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
  }

  /** Turn the head: yaw to his left (positive) or right, and pitch up. */
  look(yaw: number, up = 0) {
    this.head.rotation.set(0, yaw, up);
  }

  /** phi: where he is in the stride. w: 0 standing, 1 walking. half: half a step, in metres. */
  pose(phi: number, w: number, half: number, run = 0) {
    // Running is drawn large: a long reach, knees up, a deep lean, pumping arms, and both feet off the ground between strides
    half *= 1 + 0.85 * run;
    const hipH = lerp(0.868, 0.815 - 0.05 * run - (0.025 + 0.03 * run) * Math.cos(2 * phi), w);
    const sway = Math.cos(phi) * w;
    const flight = 0.13 * run * w * Math.abs(Math.cos(phi));
    this.hips.position.y = hipH + ANKLE + flight;
    this.hips.rotation.y = (0.1 + 0.14 * run) * sway;
    this.torso.rotation.y = -(0.24 + 0.22 * run) * sway;
    this.torso.rotation.z = -0.05 * w - 0.4 * run * w;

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
      leg.hip.rotation.z = reach + open;
      leg.knee.rotation.z = -bend;
      leg.foot.rotation.z = -(reach + open - bend) - 0.5 * lift * Math.max(0, Math.sin(ph + 0.9));
    });

    this.arms.forEach((arm, i) => {
      const swing = -(0.62 + 0.75 * run) * Math.cos(phi + i * Math.PI) * w;
      arm.shoulder.rotation.z = swing + 0.25 * run * w;
      arm.elbow.rotation.z = 0.12 + (0.5 + 1.15 * run) * w + 0.2 * Math.max(0, swing);
    });
  }
}
