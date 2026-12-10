import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPixelatedPass } from "three/examples/jsm/postprocessing/RenderPixelatedPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { DitherShader } from "../pixelDither";
import { COFFEE_X, CREW, CROSSING, DAY_GAP, DOG_X, FORK, GOAL, KAMAY_DAY, LANE, MERGE, NIGHT, PUDDLES, RADARS, SPEED_LIMIT, STEP, WALK_SPEED, YEAR_DAYS, careerZ, dayX, pathZ, signs, steps, yellowZ, type Sign } from "@/walk/data";

/* The street, in metres, drawn as 3D pixel art (the same low-resolution, outlined, dithered render as the house).
   x runs along the paths, the way he walks and the way the camera looks, so the path goes straight up the screen.
   y is up, z is to his right: the road is on his left (negative z).
   The white career path runs along z = 0; the yellow challenge path forks off it to z = LANE. */

const INK = 0x1b1c22;
const WHITE = 0xf4f1e8;
const YELLOW = 0xf6c21c;
const SKIN = 0xc48a5c;
const HAIR = 0x17130f;
const PATH_W = 0.66; // half the width of a path
const PACE_AT = 7; // metres ahead of him that the pacing car settles
const BOARD_W = 4.6; // metres across a billboard beside the path (a wider sign is wider in proportion)
const GANTRY_W = 4.2; // and across one that spans the path, on a narrow screen
const KERB = -6.6; // left edge of the footpath: wide enough that a billboard on that side stands, and falls, on the paving
const PAVE = 9; // its right edge
const ROAD_Y = -0.07;
const PAD_H = 0.1;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Where a sign's board stands. On the left it keeps clear of the career path. */
type CarKind = "sedan" | "hatch" | "ute" | "van" | "bus";
/** cab: where its middle is along the body, how long it is, how tall. */
const CAR_SPECS: Record<CarKind, { len: number; wid: number; body: number; axle: number; cab: [number, number, number] }> = {
  sedan: { len: 4.2, wid: 1.7, body: 0.5, axle: 0.75, cab: [-0.28, 2.15, 0.48] },
  hatch: { len: 3.6, wid: 1.65, body: 0.52, axle: 0.65, cab: [-0.4, 2.3, 0.5] },
  ute: { len: 4.9, wid: 1.8, body: 0.56, axle: 0.85, cab: [0.55, 1.7, 0.56] },
  van: { len: 4.8, wid: 1.85, body: 0.75, axle: 0.9, cab: [-0.25, 4.2, 0.85] },
  bus: { len: 9.6, wid: 2.3, body: 1.05, axle: 1.9, cab: [0, 9.6, 1.35] },
};

const lambert = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, ...extra });

/* ------------------------------------------------------------------ */
/* The walker: a blocky figure on a small skeleton, with Dzaka's build from his walking pad videos
   (broad shoulders, fitted tee, shorts above the knee, slides, short dark hair).
   The team are the same figure in other clothes. He faces +x. */

const L1 = 0.44; // thigh
const L2 = 0.44; // shin
const ANKLE = 0.06;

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
};

const ME: Outfit = { top: WHITE, sleeves: "short", bottom: 0x1d1d22, legs: "shorts", shoes: 0x45464d, slides: true };
const TEAM: Outfit[] = [
  { top: 0x2f4f8f, sleeves: "long", bottom: 0x6f7480, legs: "long", shoes: 0xe9e6dc, bag: 0x3a3f4a }, // at work
  { top: 0x25252b, sleeves: "none", bottom: 0x8d9099, legs: "shorts", shoes: 0x1d1d22 }, // at the gym
  { top: 0xe5643c, sleeves: "short", bottom: 0x1d1d22, legs: "shorts", shoes: 0xe9e6dc, cap: 0x1d1d22 }, // on a run
  { top: 0x3f7f5a, sleeves: "long", bottom: 0x1d1d22, legs: "long", shoes: 0x45464d, hood: true }, // in a hoodie
];

const mix = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

class Figure {
  readonly root = new THREE.Group();
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group; foot: THREE.Group }[] = [];
  private arms: { shoulder: THREE.Group; elbow: THREE.Group }[] = [];

  constructor(o: Outfit) {
    const skin = lambert(SKIN);
    const top = lambert(o.top);
    const trim = lambert(mix(o.top, INK, 0.17)); // hems, collar and cuffs
    const bottom = lambert(o.bottom);
    const hem = lambert(mix(o.bottom, 0x8a8a8a, 0.28));
    const shoes = lambert(o.shoes);
    const sole = lambert(mix(o.shoes, 0xffffff, 0.55));
    const hair = lambert(HAIR);
    // depth (front to back), height, width (side to side)
    const part = (d: number, h: number, w: number, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(d, h, w), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    const long = o.legs === "long";

    this.root.add(this.hips);
    part(0.2, 0.2, 0.37, bottom, this.hips, 0, 0.03);

    // Legs: index 0 is his right
    [0.097, -0.097].forEach((z) => {
      const hip = new THREE.Group();
      hip.position.z = z;
      this.hips.add(hip);
      part(0.18, 0.22, 0.17, bottom, hip, 0, -0.11); // shorts leg
      if (!long) part(0.185, 0.03, 0.175, hem, hip, 0, -0.21);
      part(long ? 0.16 : 0.145, 0.24, long ? 0.15 : 0.135, long ? bottom : skin, hip, 0, -0.32);
      const knee = new THREE.Group();
      knee.position.y = -L1;
      hip.add(knee);
      part(long ? 0.15 : 0.12, 0.43, long ? 0.14 : 0.115, long ? bottom : skin, knee, 0, -0.215);
      if (!long) part(0.08, 0.2, 0.125, skin, knee, -0.045, -0.15); // calf
      const foot = new THREE.Group();
      foot.position.y = -L2;
      knee.add(foot);
      if (o.slides) {
        part(0.27, 0.035, 0.12, shoes, foot, 0.06, -ANKLE + 0.018);
        part(0.22, 0.045, 0.1, skin, foot, 0.05, -ANKLE + 0.058);
        part(0.1, 0.06, 0.125, shoes, foot, 0.09, -ANKLE + 0.062); // the strap
      } else {
        part(0.27, 0.025, 0.125, sole, foot, 0.06, -ANKLE + 0.012);
        part(0.27, 0.07, 0.12, shoes, foot, 0.06, -ANKLE + 0.06);
      }
      this.legs.push({ hip, knee, foot });
    });

    this.hips.add(this.torso);
    part(0.19, 0.25, 0.33, top, this.torso, 0, 0.2); // waist
    part(0.2, 0.03, 0.34, trim, this.torso, 0, 0.088); // hem
    part(0.22, 0.27, 0.45, top, this.torso, 0, 0.445); // chest and shoulders
    part(0.14, 0.03, 0.17, trim, this.torso, 0, 0.587); // collar
    part(0.1, 0.07, 0.11, skin, this.torso, 0, 0.61);
    part(0.21, 0.22, 0.2, skin, this.torso, 0.01, 0.745); // head
    for (const z of [0.048, -0.048]) part(0.012, 0.028, 0.035, hair, this.torso, 0.118, 0.75, z); // eyes
    // Hair: a full, rounded top that comes down over the ears and the back of the neck
    part(0.26, 0.09, 0.26, hair, this.torso, 0, 0.85);
    part(0.2, 0.04, 0.2, hair, this.torso, -0.005, 0.91);
    part(0.08, 0.2, 0.26, hair, this.torso, -0.1, 0.765);
    for (const z of [0.115, -0.115]) part(0.19, 0.13, 0.03, hair, this.torso, -0.005, 0.79, z);
    part(0.04, 0.07, 0.24, hair, this.torso, 0.115, 0.815);
    if (o.cap !== undefined) {
      const cap = lambert(o.cap);
      part(0.27, 0.07, 0.27, cap, this.torso, 0, 0.9);
      part(0.14, 0.025, 0.2, cap, this.torso, 0.19, 0.87);
    }
    if (o.hood) part(0.12, 0.2, 0.3, trim, this.torso, -0.15, 0.56);
    if (o.bag !== undefined) {
      part(0.13, 0.36, 0.29, lambert(o.bag), this.torso, -0.17, 0.37);
      part(0.04, 0.14, 0.2, lambert(mix(o.bag, INK, 0.3)), this.torso, -0.245, 0.3);
    }

    [0.27, -0.27].forEach((z) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(0, 0.53, z);
      this.torso.add(shoulder);
      part(0.15, 0.17, 0.12, o.sleeves === "none" ? skin : top, shoulder, 0, -0.065);
      if (o.sleeves === "short") part(0.155, 0.03, 0.125, trim, shoulder, 0, -0.14);
      const sleeve = o.sleeves === "long" ? top : skin;
      part(0.11, 0.14, 0.1, sleeve, shoulder, 0, -0.21);
      const elbow = new THREE.Group();
      elbow.position.y = -0.28;
      shoulder.add(elbow);
      part(0.1, 0.25, 0.09, sleeve, elbow, 0, -0.125);
      if (o.sleeves === "long") part(0.105, 0.03, 0.095, trim, elbow, 0, -0.24);
      part(0.09, 0.09, 0.075, skin, elbow, 0, -0.29);
      this.arms.push({ shoulder, elbow });
    });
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

/** Where each of the team walks, relative to him: metres behind, metres to his right. */
const CREW_SPOTS = [
  [-0.5, -1.2],
  [-0.6, 1.15],
  [-1.5, -2.1],
  [-1.6, 2.0],
];

/* ------------------------------------------------------------------ */

type Ibis = { at: number; group: THREE.Group; wings: THREE.Object3D[]; home: THREE.Vector3; t0: number; gone: boolean };
type Board = {
  sign: Sign;
  group: THREE.Group;
  face: THREE.Mesh;
  back: THREE.Mesh;
  posts: THREE.Mesh[];
  tex: THREE.Texture | null;
  /** Width against an ordinary sign, and height over width: both come from the text it carries. */
  ratio: number;
  aspect: number;
  w: number;
  cy: number;
  cz: number;
  /** Metres ahead of him at which it has left: the point its words fade and it is put away. */
  exit: number;
  sink: number;
};

export type WalkSceneOptions = {
  /** Day number of today; the path ends here. */
  today: number;
  reducedMotion: boolean;
  /** The page's lettering, for everything written in the street. */
  font: string;
  /** Sky colours, for the page behind the canvas. */
  onSky: (top: string, bottom: string) => void;
};

/** lane: 0 on the career road, 1 on the challenge path, between the two while he steps across. run: 0 walking, 1 running. */
/** pace: how fast he is going, in metres a second (0 under reduced motion, which also stills the gags that hang on it). */
export type Frame = { x: number; now: number; dt: number; walk: number; jumpAt: number; lane: number; run: number; pace: number };

export class WalkScene {
  readonly end: number;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private pixelPass: RenderPixelatedPass;
  private ditherPass: ShaderPass;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.5, 260);
  private rig = { back: 10, cy: 4.2, ahead: 7, ty: 1.6 };
  private rigWalk = { ...this.rig };
  private rigRest = { ...this.rig };
  private x = 0;
  private narrow = false;
  private overhead = false; // boards span the path instead of standing beside it
  private z = 0; // how far right of the career road he is
  private camZ = 0;
  private lane = 0;
  private turn = 0;
  private phase: number | null = null;
  private lastX = 0;
  private halfView = 1;
  private fov = 50;
  private gust = 0;
  private born = -1;
  private velS = 0;
  private dust!: THREE.InstancedMesh;
  private puffs: { at: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number }[] = [];
  private puffNext = 0;
  private dustRnd = rng(77);
  private foot = 0;
  private air = false;
  private windT = 0;
  private wind!: THREE.InstancedMesh;
  private streaks: { p: number; y: number; z: number; len: number; v: number }[] = [];
  private width = 1;
  private height = 1;

  private me: Figure;
  private crew: { fig: Figure; k: number }[] = [];
  private boards: (Board | null)[] = [];
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private lampLights: THREE.PointLight[] = [];
  private lampHead = new THREE.MeshBasicMaterial({ color: 0x6b717b });
  /** rel: how far ahead of him each car is. The pacer is the driver who finds himself level with a pedestrian. */
  private traffic: { car: THREE.Group; rel: number; along: boolean; pacer?: boolean }[] = [];
  private convoy = 0;
  private vel = 0;
  private bang = new THREE.Group();
  private radars: { x: number; group: THREE.Group; right: boolean; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; shown: number; flash: THREE.Mesh; light: THREE.PointLight; at: number }[] = [];
  private drops!: THREE.InstancedMesh;
  private dropSeeds: [number, number, number][] = [];
  private splash = { at: -1e9, x: 0 };
  private steam: THREE.Mesh[] = [];
  private walker: { fig: Figure; group: THREE.Group; dog: THREE.Group; tail: THREE.Group; x: number; spinAt: number } | null = null;
  private skyline = new THREE.Group();
  private skyMats = [new THREE.MeshBasicMaterial({ fog: false }), new THREE.MeshBasicMaterial({ fog: false })];
  private facades: THREE.MeshLambertMaterial[] = [];
  private shopMat!: THREE.MeshLambertMaterial;
  private car!: THREE.Group;
  private carGlow!: THREE.PointLight;
  private cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private kamaySun: THREE.Mesh | null = null;
  private ibises: Ibis[] = [];
  private dots!: THREE.InstancedMesh;
  private dotOf: { index: number; r: number }[] = [];
  private hereDay = 0;
  private night = -1;
  private endPhase = 0;
  private v = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();

  private skyCanvas = document.createElement("canvas");
  private skyTex: THREE.CanvasTexture;
  private stars: [number, number][] = [];
  // Morning, sunrise, night
  private skyTop = [new THREE.Color(0x4a9be0), new THREE.Color(0x3a5596), new THREE.Color(0x0c1030)];
  private skyLow = [new THREE.Color(0xd6e9f2), new THREE.Color(0xf5a678), new THREE.Color(0x2b3a78)];
  private tmp = new THREE.Color();

  constructor(
    private mount: HTMLElement,
    private opts: WalkSceneOptions,
  ) {
    this.end = dayX(opts.today);

    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.BasicShadowMap;
    renderer.toneMapping = THREE.NoToneMapping;
    this.renderer = renderer;
    mount.appendChild(renderer.domElement);

    // The sky is a small painted texture: a gradient that the dither turns into bands, and the night's stars.
    this.skyCanvas.width = this.skyCanvas.height = 256;
    const starRnd = rng(5);
    for (let i = 0; i < 70; i++) this.stars.push([Math.floor(starRnd() * 256), Math.floor(starRnd() * 96)]);
    this.skyTex = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTex.colorSpace = THREE.SRGBColorSpace;
    this.skyTex.magFilter = THREE.NearestFilter;
    this.skyTex.generateMipmaps = false;
    this.skyTex.minFilter = THREE.LinearFilter;
    this.scene.background = this.skyTex;
    this.scene.fog = new THREE.Fog(this.skyLow[0].getHex(), 30, 115);

    this.hemi = new THREE.HemisphereLight(0xbcd2ff, 0xc2ab8c, 1.05);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xffdcae, 3.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -30;
    sc.right = 30;
    sc.top = 30;
    sc.bottom = -30;
    sc.near = 1;
    sc.far = 110;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    this.sun = sun;
    this.scene.add(sun, sun.target);

    this.buildGround();
    this.buildPath();
    this.buildSigns();
    this.buildCity();
    this.buildClouds();
    this.buildSkyline();
    this.buildFurniture();
    this.buildKamay();
    this.buildNightProps();
    this.buildIbises();
    this.buildPad();
    this.buildWind();
    this.buildDust();
    this.buildRadars();
    this.buildPuddles();
    this.buildCoffee();
    this.buildDogWalker();

    // People
    this.me = new Figure(ME);
    this.scene.add(this.me.root);
    TEAM.forEach((outfit, i) => {
      const fig = new Figure(outfit);
      fig.root.visible = false;
      this.scene.add(fig.root);
      this.crew.push({ fig, k: i + 1 });
    });

    this.composer = new EffectComposer(renderer);
    this.pixelPass = new RenderPixelatedPass(2, this.scene, this.camera, { normalEdgeStrength: 0.3, depthEdgeStrength: 0.45 });
    this.composer.addPass(this.pixelPass);
    this.composer.addPass(new OutputPass());
    this.ditherPass = new ShaderPass(DitherShader);
    this.ditherPass.uniforms.levels.value = 20;
    this.ditherPass.uniforms.strength.value = 0.8;
    this.composer.addPass(this.ditherPass);
  }

  /* Building the street ------------------------------------------- */

  /** While set, box() builds into this group instead of the scene. */
  private into: THREE.Object3D | null = null;

  private add<T extends THREE.Object3D>(o: T) {
    this.scene.add(o);
    return o;
  }

  private slab(x0: number, x1: number, z0: number, z1: number, y: number, mat: THREE.Material, shadow = true) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    m.receiveShadow = shadow;
    return this.add(m);
  }

  private box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    (parent ?? this.into ?? this.scene).add(m);
    return m;
  }

  private canvasTexture(size: number, draw: (c: CanvasRenderingContext2D) => void) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = size;
    draw(cv.getContext("2d")!);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.NearestFilter;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  /** A line of painted lettering on a plain ground, for shopfronts and the road. */
  private lettering(text: string, ground: string, ink: string) {
    const cv = document.createElement("canvas");
    const font = `900 26px ${this.opts.font}`;
    const c = cv.getContext("2d")!;
    c.font = font;
    cv.width = Math.ceil(c.measureText(text).width) + 10;
    cv.height = 32;
    c.fillStyle = ground;
    c.fillRect(0, 0, cv.width, cv.height);
    c.font = font;
    c.fillStyle = ink;
    c.textBaseline = "middle";
    c.fillText(text, 5, 17);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { mat: lambert(0xffffff, { map: tex }), aspect: cv.width / cv.height };
  }

  private buildGround() {
    const x0 = -40;
    const x1 = this.end + 130;
    const far = lambert(0xc8c6c0);
    const kerb = lambert(0xa9a293);

    // Footpath pavers, in two runs with the side street between them
    const pavers = this.canvasTexture(64, (c) => {
      const tones = ["#d6d2c8", "#cecac0", "#d2cec4", "#dad6cc"];
      for (let i = 0; i < 4; i++) {
        c.fillStyle = tones[i];
        c.fillRect((i % 2) * 32, Math.floor(i / 2) * 32, 32, 32);
      }
      c.fillStyle = "#b1afa9";
      for (const v of [0, 32]) {
        c.fillRect(v, 0, 1, 64);
        c.fillRect(0, v, 64, 1);
      }
      c.fillStyle = "#bfbdb7";
      for (const [x, y] of [[9, 12], [44, 7], [21, 50], [53, 41], [38, 27]]) c.fillRect(x, y, 2, 1);
    });
    const run = (a: number, b: number) => {
      const tex = pavers.clone();
      tex.repeat.set((b - a) / 2.4, (PAVE - KERB) / 2.4);
      tex.needsUpdate = true;
      this.slab(a, b, KERB, PAVE, 0, lambert(0xffffff, { map: tex }));
      this.box(b - a, 0.14, 0.2, kerb, (a + b) / 2, -0.07, KERB - 0.1);
      this.slab(a, b, PAVE, 60, -0.02, far, false); // the ground the buildings on his right stand on
    };
    run(x0, CROSSING.from);
    run(CROSSING.to, x1);

    // The road on his left, and the side street he crosses
    const asphalt = lambert(0x3b3e47);
    this.slab(x0, x1, KERB - 6.4, KERB - 0.2, ROAD_Y, asphalt);
    this.slab(CROSSING.from, CROSSING.to, KERB - 0.2, 60, ROAD_Y, asphalt);
    // Painted on the side street where he steps off the kerb, as at any Sydney crossing
    const look = this.lettering("LOOK RIGHT", "#3b3e47", "#f4f1e8");
    const painted = new THREE.Mesh(
      new THREE.PlaneGeometry(look.aspect * 0.62, 0.62).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2),
      look.mat,
    );
    painted.position.set(CROSSING.from + 0.6, ROAD_Y + 0.012, LANE + 2.2 + (look.aspect * 0.62) / 2);
    painted.receiveShadow = true;
    this.add(painted);
    const dashes = this.canvasTexture(16, (c) => {
      c.fillStyle = "#e6e1d2";
      c.fillRect(0, 0, 9, 16);
    });
    dashes.repeat.set((x1 - x0) / 3, 1);
    this.slab(x0, x1, KERB - 3.4, KERB - 3.2, ROAD_Y + 0.004, new THREE.MeshBasicMaterial({ map: dashes, transparent: true }), false);

    // Zebra crossing
    const stripe = lambert(0xefeadc);
    for (let x = CROSSING.from + 0.38; x < CROSSING.to - 0.2; x += 0.72) {
      this.slab(x, x + 0.42, -1.7, LANE + 1.7, ROAD_Y + 0.006, stripe);
    }

    // Far side: a grass verge for the trees, then the ground that side's buildings stand on
    this.slab(x0, x1, KERB - 9, KERB - 6.4, 0, lambert(0x6aa857));
    this.box(x1 - x0, 0.14, 0.2, kerb, (x0 + x1) / 2, -0.07, KERB - 6.5);
    this.slab(x0 - 60, x1 + 60, -120, KERB - 9, -0.02, far, false);
  }

  /** A flat strip from a to b, `half` wide either side of a line `offset` metres to the right of it. */
  private strip(ax: number, az: number, bx: number, bz: number, half: number, y: number, mat: THREE.Material, offset = 0) {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len * 1.03, half * 2), mat);
    m.rotation.order = "YXZ";
    m.rotation.x = -Math.PI / 2;
    m.rotation.y = -Math.atan2(dz, dx);
    m.position.set((ax + bx) / 2 - (dz / len) * offset, y, (az + bz) / 2 + (dx / len) * offset);
    m.receiveShadow = true;
    return this.add(m);
  }

  /** The white career path, and the yellow challenge path that comes out of it after the crossing and runs beside it. */
  private buildPath() {
    const { today } = this.opts;
    const to = this.end + 130;
    const edge = lambert(INK);
    const E = 0.07; // width of a path's ink edge

    // Career: white, with faint arrows pointing on, and a line across it at each thing on the signs
    const arrows = this.canvasTexture(32, (c) => {
      c.fillStyle = "#f4f1e8";
      c.fillRect(0, 0, 32, 32);
      c.fillStyle = "#d2ccbc";
      for (let r = 0; r < 12; r++) {
        c.fillRect(10 + r, 4 + r, 4, 1);
        c.fillRect(10 + r, 27 - r, 4, 1);
      }
    });
    const career = (a: number, b: number) => {
      const tex = arrows.clone();
      tex.repeat.set((b - a) / 2.6, 1);
      tex.needsUpdate = true;
      this.slab(a, b, -PATH_W, PATH_W, 0.012, lambert(0xffffff, { map: tex }));
      this.slab(a, b, -PATH_W - E, -PATH_W, 0.014, edge);
    };
    // The last stretch: both paths curve in to the line between them and arrive at the walking pad as one
    const m0 = this.end - MERGE.hold - MERGE.len;
    const m1 = this.end - MERGE.hold;
    const mid = LANE / 2;
    const cz = (x: number) => careerZ(x, this.end);
    const yz = (x: number) => yellowZ(x, this.end);
    const white = lambert(0xf4f1e8);
    const yellow = lambert(YELLOW);
    const M = 16;
    const curve = (i: number) => [m0 + (MERGE.len * i) / M, m0 + (MERGE.len * (i + 1)) / M] as const;

    career(-40, CROSSING.from);
    career(CROSSING.to, m0);
    // Its right-hand edge breaks where the challenge path comes out from under it, and again where they join
    const clear = FORK.from + (FORK.to - FORK.from) * 0.62;
    this.slab(-40, CROSSING.from, PATH_W, PATH_W + E, 0.014, edge);
    this.slab(CROSSING.to, FORK.from + 0.5, PATH_W, PATH_W + E, 0.014, edge);
    this.slab(clear, m0, PATH_W, PATH_W + E, 0.014, edge);
    for (const s of signs) if (s.kind === "work") this.slab(s.x - 0.06, s.x + 0.06, -PATH_W, PATH_W, 0.016, edge);

    // Challenge: yellow. It leaves the career path in a curve, then runs beside it.
    const N = 12;
    for (let i = 0; i < N; i++) {
      const a = FORK.from + ((FORK.to - FORK.from) * i) / N;
      const b = FORK.from + ((FORK.to - FORK.from) * (i + 1)) / N;
      this.strip(a, pathZ(a), b, pathZ(b), PATH_W, 0.004, yellow);
      this.strip(a, pathZ(a), b, pathZ(b), E / 2, 0.006, edge, PATH_W + E / 2);
      this.strip(a, pathZ(a), b, pathZ(b), E / 2, 0.006, edge, -PATH_W - E / 2);
    }
    this.slab(FORK.to, m0, LANE - PATH_W, LANE + PATH_W, 0.004, yellow);
    this.slab(FORK.to, m0, LANE - PATH_W - E, LANE - PATH_W, 0.006, edge);
    this.slab(FORK.to, m0, LANE + PATH_W, LANE + PATH_W + E, 0.006, edge);

    for (let i = 0; i < M; i++) {
      const [a, b] = curve(i);
      this.strip(a, cz(a), b, cz(b), PATH_W, 0.012, white);
      this.strip(a, yz(a), b, yz(b), PATH_W, 0.004, yellow);
      // The outer edges run all the way in; the two between the paths stop where the paths meet
      this.strip(a, cz(a), b, cz(b), E / 2, 0.014, edge, -PATH_W - E / 2);
      this.strip(a, yz(a), b, yz(b), E / 2, 0.014, edge, PATH_W + E / 2);
      if (yz(b) - cz(b) > 2 * PATH_W + E) {
        this.strip(a, cz(a), b, cz(b), E / 2, 0.014, edge, PATH_W + E / 2);
        this.strip(a, yz(a), b, yz(b), E / 2, 0.006, edge, -PATH_W - E / 2);
      }
    }
    // From the pad on there is one path: half career white, half challenge yellow, carrying the days to come
    this.slab(m1, to, mid - PATH_W, mid, 0.012, white);
    this.slab(m1, to, mid, mid + PATH_W, 0.012, yellow);
    this.slab(m1, to, mid - PATH_W - E, mid - PATH_W, 0.014, edge);
    this.slab(m1, to, mid + PATH_W, mid + PATH_W + E, 0.014, edge);

    // One raised bar across it per day: the longer the bar, the more steps that day
    const last = Math.min(YEAR_DAYS, today + 70);
    const ink = new THREE.Color(INK);
    const yel = new THREE.Color(YELLOW);
    const pending = yel.clone().lerp(ink, 0.5);
    const future = yel.clone().lerp(ink, 0.22);
    const dots = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lambert(0xffffff), last);
    const along = new THREE.BoxGeometry(0.04, 0.04, 0.62);
    const across = new THREE.BoxGeometry(0.38, 0.04, 0.04);
    let n = 0;
    for (let d = 1; d <= last; d++) {
      const s = steps[d - 1];
      if (s !== undefined && s < GOAL) {
        // A short day is an open outline
        for (const [geo, dx, dz] of [
          [along, 0.17, 0],
          [along, -0.17, 0],
          [across, 0, 0.29],
          [across, 0, -0.29],
        ] as const) {
          const m = new THREE.Mesh(geo, edge);
          m.position.set(dayX(d) + dx, 0.02, yz(dayX(d)) + dz);
          this.add(m);
        }
        this.dotOf[d] = { index: -1, r: 0 };
        continue;
      }
      const r = s !== undefined ? 0.16 + 0.42 * clamp((s - GOAL) / 8000, 0, 1) : d <= today ? 0.14 : 0.07;
      this.dotOf[d] = { index: n, r };
      this.placeDot(dots, n, d, r, 1);
      dots.setColorAt(n, s !== undefined ? ink : d <= today ? pending : future);
      n++;
    }
    dots.count = n;
    dots.instanceMatrix.needsUpdate = true;
    if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
    dots.receiveShadow = true;
    this.dots = this.add(dots);
  }

  private placeDot(mesh: THREE.InstancedMesh, index: number, day: number, r: number, grow: number) {
    this.m4.compose(this.v.set(dayX(day), 0.02 * grow, yellowZ(dayX(day), this.end)), this.q.identity(), new THREE.Vector3(0.34 * grow, 0.04 * grow, 2 * r));
    mesh.setMatrixAt(index, this.m4);
  }

  /** Each sign is a board on two posts. Its words are painted on its face: see setBoardFace. */
  private buildSigns() {
    const post = lambert(0x3c4049);
    const back = lambert(INK);
    // Until its words are painted on, a board shows a heading and a few lines of writing
    const written = (paper: string, heading: string, line: string) =>
      new THREE.MeshBasicMaterial({
        map: this.canvasTexture(64, (c) => {
          c.fillStyle = paper;
          c.fillRect(0, 0, 64, 64);
          c.fillStyle = heading;
          c.fillRect(6, 11, 28, 7);
          c.fillStyle = line;
          [48, 44, 30].forEach((w, i) => c.fillRect(6, 26 + i * 8, w, 3));
          c.fillRect(6, 52, 18, 2);
        }),
      });
    const faces = { work: written("#ffffff", "#606060", "#bfbfbf"), walk: written("#ffdf20", "#604000", "#bf9f20") };
    const unit = new THREE.BoxGeometry(1, 1, 1);
    signs.forEach((s) => {
      if (s.day && s.day > this.opts.today) {
        this.boards.push(null);
        return;
      }
      const group = new THREE.Group();
      const mesh = (mat: THREE.Material) => {
        const m = new THREE.Mesh(unit, mat);
        m.castShadow = true;
        group.add(m);
        return m;
      };
      const b: Board = {
        sign: s,
        group,
        posts: [mesh(post), mesh(post)],
        back: mesh(back),
        face: mesh(faces[s.kind].clone()),
        tex: null,
        ratio: s.wide ? 1.13 : 1,
        aspect: 0.6,
        w: 1,
        cy: 0,
        cz: 0,
        exit: -2,
        sink: -1,
      };
      this.add(group);
      this.boards.push(b);
      this.layoutBoard(b);
    });
  }

  /**
   * Paint a sign's words onto its board. The canvas becomes the texture of the board's face, so the text is
   * part of the street: pixelated with it, soft in the distance and sharp close up, and hidden behind whatever
   * stands in front. The board takes the shape of the canvas; `unit` is the width of an ordinary one.
   */
  setBoardFace(i: number, canvas: HTMLCanvasElement, unit: number) {
    const b = this.boards[i];
    if (!b) return;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const mat = b.face.material as THREE.MeshBasicMaterial;
    b.tex?.dispose();
    b.tex = tex;
    mat.map = tex;
    mat.needsUpdate = true;
    b.ratio = canvas.width / unit;
    b.aspect = canvas.height / canvas.width;
    this.layoutBoard(b);
  }

  private layoutBoard(b: Board) {
    const { x, lane, side } = b.sign;
    const beside = x > FORK.from + 2; // the two paths run side by side here
    const w = (this.overhead ? GANTRY_W : BOARD_W) * b.ratio;
    const h = w * b.aspect;
    let bottom = 1.7;
    let postZ = w / 2 - 0.55;
    let postH = bottom + h / 2;
    if (this.overhead) {
      // A tall screen has no room at the sides: the board spans its own path and he walks under it
      b.cz = lane ? LANE : 0;
      bottom = 2.4;
      postZ = w / 2 + 0.07;
      postH = bottom + h;
      b.exit = -1.4;
    } else {
      const half = PATH_W + w / 2;
      // Career signs stand either side of the road until the challenge path joins it, then keep to its left;
      // the challenge's own signs stand to the right of its path
      b.cz = side < 0 ? -half - 0.75 : lane || b.sign.far ? LANE + half + 0.6 : half + 1.05;
    }
    b.w = w;
    b.cy = bottom + h / 2;
    b.group.position.set(x, b.group.position.y, b.cz);
    // Where the paths run side by side, the leg between them stands in the gap and the board overhangs it
    const legs = [-postZ, postZ];
    const GAP = LANE / 2 + 0.3;
    if (this.overhead && beside) legs[lane ? 0 : 1] = GAP - b.cz;
    b.posts.forEach((post, i) => {
      post.scale.set(0.14, postH, 0.14);
      post.position.set(0.02, postH / 2, legs[i]);
    });
    b.back.scale.set(0.1, h + 0.16, w + 0.16);
    b.back.position.set(0, b.cy, 0);
    b.face.scale.set(0.03, h, w);
    b.face.position.set(-0.06, b.cy, 0);
  }

  private buildCity() {
    const rnd = rng(11);
    const kx = dayX(KAMAY_DAY);
    const open = (x: number) => x > kx - 11 && x < kx + 9; // the coast has no buildings

    // One facade texture: four by four windows with frames, glazing bars and sills. At night some are lit.
    const lit: boolean[] = [];
    const winRnd = rng(3);
    for (let i = 0; i < 16; i++) lit.push(winRnd() < 0.55);
    // Three kinds of wall: sash windows, pairs of tall terrace windows, and office strips
    const windows = (glow: boolean, kind: number) =>
      this.canvasTexture(128, (c) => {
        c.fillStyle = glow ? "#000000" : "#e4e4e4";
        c.fillRect(0, 0, 128, 128);
        const panes = kind === 1 ? [[5, 5, 8, 21], [19, 5, 8, 21]] : kind === 2 ? [[3, 9, 26, 14]] : [[9, 7, 14, 18]];
        for (let i = 0; i < 16; i++) {
          const cx = (i % 4) * 32;
          const cy = Math.floor(i / 4) * 32;
          if (glow) {
            c.fillStyle = "#ffffff";
            if (lit[i]) for (const [x, y, w, h] of panes) c.fillRect(cx + x, cy + y, w, h);
            continue;
          }
          c.fillStyle = "#cdcdcd"; // the line of each floor
          c.fillRect(0, cy, 128, 1);
          for (const [x, y, w, h] of panes) {
            c.fillStyle = "#ffffff";
            c.fillRect(cx + x - 2, cy + y - 2, w + 4, h + 4);
            c.fillStyle = "#4d5b73";
            c.fillRect(cx + x, cy + y, w, h);
            c.fillStyle = "#6f819d"; // sky in the top of the pane
            c.fillRect(cx + x, cy + y, w, Math.ceil(h * 0.28));
            c.fillStyle = "#ffffff";
            if (kind === 2) for (let m = 8; m < w; m += 9) c.fillRect(cx + x + m, cy + y, 1, h);
            else {
              c.fillRect(cx + x + Math.floor(w / 2) - 1, cy + y, 2, h);
              c.fillRect(cx + x, cy + y + Math.floor(h / 2), w, 1);
            }
            c.fillStyle = "#a6a6a6";
            c.fillRect(cx + x - 3, cy + y + h + 2, w + 6, 2);
          }
        }
      });
    const maps = [0, 1, 2].map((kind) => ({ map: windows(false, kind), glow: windows(true, kind) }));
    const walls = [0xbd6b4c, 0xe0c08e, 0x9db0c4, 0xe9e1d0, 0x8a94a3, 0xcf9a72, 0xd9d3c6].map((wall, i) =>
      lambert(wall, { map: maps[i % 3].map, emissive: 0xffcf6a, emissiveMap: maps[i % 3].glow, emissiveIntensity: 0 }),
    );
    this.facades = [...walls];
    // Street level: shopfronts with awnings, lit from inside at night
    const shop = lambert(0x2c3440, { emissive: 0xffc97a, emissiveIntensity: 0 });
    this.shopMat = shop;
    const fascia = lambert(0xece6d6);
    const door = lambert(0x6b4a34);
    const names = ["KEBABS", "NEWSAGENCY", "CHEMIST", "BAKERY", "PHO", "ESPRESSO", "BOTTLE SHOP", "FRUIT & VEG", "BARBER", "THAI", "LAUNDRY", "BOOKS"].map(
      (t) => this.lettering(t, "#ece6d6", "#1b1c22"),
    );
    const awnings = [0xb8402e, 0x2f6f5f, 0x2f4f8f, 0xd99a2b, 0xefe9da].map((c) => lambert(c));
    const plant = lambert(0x8d9099);
    const tank = lambert(0x8a6a4a);
    const roof = lambert(0x5b5f6a);

    const rows = [
      { z: KERB - 13.4, w: [5, 9], h: [5.2, 10.4] },
      { z: KERB - 25.4, w: [7, 12], h: [10.4, 20.8] },
      { z: PAVE + 6.5, w: [5, 9], h: [5.2, 10.4] }, // his side of the street
    ];
    for (const [ri, row] of rows.entries()) {
      for (let x = -45; x < this.end + 140; ) {
        const w = Math.round(lerp(row.w[0], row.w[1], rnd()) / 2.2) * 2.2;
        const h = Math.round(lerp(row.h[0], row.h[1], rnd()) / 2.6) * 2.6;
        const left = row.z < 0;
        const skip = left ? open(x + w / 2) : x + w > CROSSING.from - 1 && x < CROSSING.to + 1;
        const d = 6.6;
        if (!skip) {
          const geo = new THREE.BoxGeometry(w, h, d);
          // Tile the windows across each wall; the roof takes a plain corner of the texture
          const uv = geo.attributes.uv;
          for (let i = 0; i < uv.count; i++) {
            const face = Math.floor(i / 4); // +x, -x, +y, -y, +z, -z
            if (face === 2 || face === 3) uv.setXY(i, 0.01, 0.99);
            else uv.setXY(i, (uv.getX(i) * (face < 2 ? d : w)) / 8.8, (uv.getY(i) * h) / 10.4);
          }
          const m = new THREE.Mesh(geo, walls[Math.floor(rnd() * walls.length)]);
          const z = row.z + (left ? -1 : 1) * rnd() * 1.5;
          m.position.set(x + w / 2, h / 2, z);
          m.castShadow = left && ri === 0; // the row the sun is behind
          this.add(m);
          const cx = x + w / 2;
          this.box(w + 0.3, 0.3, d + 0.3, roof, cx, h + 0.15, z);
          if (ri !== 1) this.box(w + 0.14, 0.34, d + 0.14, fascia, cx, h - 0.4, z); // a cornice under the roof line
          if (rnd() < 0.55) this.box(1.3, 0.7, 1, plant, cx + (rnd() - 0.5) * (w - 2.4), h + 0.65, z + (rnd() - 0.5) * 3);
          if (rnd() < 0.25) this.box(1.3, 1.5, 1.3, tank, cx + (rnd() - 0.5) * (w - 2.4), h + 1.05, z + (rnd() - 0.5) * 3);
          if (ri !== 1) {
            // the wall that faces the street
            const out = left ? 1 : -1;
            const face = z + out * (d / 2);
            this.box(w - 0.5, 2.5, 0.16, shop, cx, 1.35, face + out * 0.06);
            this.box(w, 0.5, 0.24, fascia, cx, 2.9, face + out * 0.1);
            this.box(w - 0.3, 0.14, 1.2, awnings[Math.floor(rnd() * awnings.length)], cx, 2.56, face + out * 0.7).castShadow = true;
            this.box(0.95, 2.1, 0.06, door, x + 0.9 + rnd() * (w - 1.8), 1.05, face + out * 0.16);
            const name = names[Math.floor(rnd() * names.length)];
            if (w > name.aspect * 0.36 + 0.8) {
              const label = new THREE.Mesh(new THREE.PlaneGeometry(name.aspect * 0.36, 0.36), name.mat);
              label.position.set(cx, 2.9, face + out * 0.225);
              if (out < 0) label.rotation.y = Math.PI;
              this.add(label);
            }
          }
        }
        x += w + (rnd() < 0.3 ? 2.5 + rnd() * 3 : 0.4);
      }
    }

    // Street trees: on the far verge, and along the right of the footpath, so he walks up an avenue
    const trunk = lambert(0x6d4c33);
    const soil = lambert(0x5a4636);
    const pale = lambert(0xd8d0bd);
    const green = [lambert(0x3f8f4a), lambert(0x58a857), lambert(0x2f6f45), lambert(0x6f8f52), lambert(0x86a05e)];
    const bloom = [lambert(0x9a7fd1), lambert(0xb9a2e6)];
    const frond = lambert(0x4f9a4a);
    const planter = lambert(0x8d9099);
    const grow = (kind: number, x: number, z: number) => {
      const b = (w: number, h: number, d: number, m: THREE.Material, dx: number, y: number, dz = 0) => {
        this.box(w, h, d, m, x + dx, y, z + dz).castShadow = true;
      };
      const j = rnd();
      if (kind === 0) {
        // Plane tree: a boxy crown
        const h = 1.8 + Math.floor(j * 3) * 0.4;
        const r = 1.9 + Math.floor(rnd() * 3) * 0.3;
        b(0.32, h, 0.32, trunk, 0, h / 2);
        b(r, r * 0.8, r, green[0], 0, h + r * 0.4);
        b(r * 0.62, r * 0.45, r * 0.62, green[1], 0.1, h + r, -0.1);
      } else if (kind === 1) {
        // Jacaranda, in flower as it is in a Sydney spring
        const h = 2 + j * 0.6;
        b(0.3, h, 0.3, trunk, 0, h / 2);
        b(3.1, 0.9, 3.1, bloom[0], 0, h + 0.45);
        b(2.1, 0.6, 2.1, bloom[1], 0.15, h + 1.2, -0.1);
        b(1.1, 0.4, 1.1, bloom[0], -0.2, h + 1.7, 0.2);
      } else if (kind === 2) {
        // Gum: a tall pale trunk and an open olive crown
        const h = 3.4 + j * 1.2;
        b(0.26, h, 0.26, pale, 0, h / 2);
        b(2, 1, 1.7, green[3], 0.2, h + 0.3, 0.3);
        b(1.5, 0.9, 1.6, green[4], -0.3, h + 1, -0.4);
        b(1.1, 0.7, 1, green[3], 0.5, h + 1.6, -0.1);
      } else if (kind === 3) {
        // Palm
        const h = 4.6 + j * 1.4;
        b(0.3, h * 0.5, 0.3, trunk, 0, h * 0.25);
        b(0.24, h * 0.5, 0.24, trunk, 0.05, h * 0.75);
        b(0.5, 0.36, 0.5, frond, 0.05, h + 0.1);
        b(3.2, 0.12, 0.44, frond, 0.05, h + 0.28);
        b(0.44, 0.12, 3.2, frond, 0.05, h + 0.28);
        for (const [dx, dz] of [
          [1.75, 0],
          [-1.75, 0],
          [0, 1.75],
          [0, -1.75],
        ]) b(dx ? 0.5 : 0.44, 0.12, dz ? 0.5 : 0.44, frond, 0.05 + dx, h + 0.04, dz);
      } else if (kind === 4) {
        // Cypress
        const h = 2.6 + j;
        b(0.24, 0.7, 0.24, trunk, 0, 0.35);
        b(1, h, 1, green[2], 0, 0.7 + h / 2);
        b(0.6, 0.9, 0.6, green[2], 0, 0.7 + h + 0.45);
      } else {
        // A shrub in a planter
        b(1.1, 0.5, 1.1, planter, 0, 0.25);
        b(0.9, 0.7, 0.9, green[1], 0, 0.85);
      }
    };
    const kinds = { verge: [0, 2, 3, 1, 0, 2, 4], footpath: [0, 1, 0, 5, 3, 1, 4, 2] };
    for (const z of [KERB - 7.7, PAVE - 1.1]) {
      for (let x = z < 0 ? 20 : 26; x < this.end + 120; ) {
        const list = z < 0 ? kinds.verge : kinds.footpath;
        const kind = list[Math.floor(rnd() * list.length)];
        // No tree stands in front of, or under, a billboard on that side
        const boarded = z > 0 && signs.some((s) => s.side > 0 && (s.lane === 1 || s.far) && x > s.x - 5 && x < s.x + 6.5);
        if (!boarded && (z < 0 || x < CROSSING.from - 2 || x > CROSSING.to + 2)) {
          if (z > 0 && kind !== 5) this.slab(x - 0.7, x + 0.7, z - 0.7, z + 0.7, 0.004, soil);
          grow(kind, x, z);
        }
        x += 6 + rnd() * 6;
      }
    }
  }

  /** A far skyline that stays on the horizon as he walks: the city he is walking towards, with Sydney Tower. */
  private buildSkyline() {
    const g = this.skyline;
    const rnd = rng(21);
    for (let z = -170; z < 170; ) {
      const w = 6 + rnd() * 11;
      const h = 7 + rnd() * 19;
      this.box(4, h, w, this.skyMats[Math.floor(rnd() * 2)], 214 + rnd() * 10, h / 2, z + w / 2, g);
      z += w + rnd() * 5;
    }
    const tz = -24;
    const m = this.skyMats[0];
    this.box(1.5, 34, 1.5, m, 212, 17, tz, g);
    this.box(6, 4.4, 6, m, 212, 36, tz, g);
    this.box(4.2, 2.4, 4.2, m, 212, 39.4, tz, g);
    this.box(0.6, 11, 0.6, m, 212, 46, tz, g);
    this.add(g);
  }

  /** Benches and bins outside the shops, and the bollards and signals at the crossing. */
  private buildFurniture() {
    const wood = lambert(0x9a6b3f);
    const metal = lambert(0x3c4049);
    const bin = lambert(0x2f5d3a);
    const lid = lambert(0x3f7a4d);
    for (let x = 13; x < this.end + 60; x += 19) {
      if (x > CROSSING.from - 3 && x < CROSSING.to + 4) continue;
      const z = PAVE + 1.3;
      this.box(1.7, 0.07, 0.46, wood, x, 0.46, z).castShadow = true;
      this.box(1.7, 0.4, 0.07, wood, x, 0.78, z + 0.22).castShadow = true;
      for (const dx of [-0.7, 0.7]) this.box(0.07, 0.46, 0.4, metal, x + dx, 0.23, z);
      this.box(0.5, 0.85, 0.5, bin, x + 1.7, 0.425, z).castShadow = true;
      this.box(0.56, 0.1, 0.56, lid, x + 1.7, 0.9, z);
    }

    const cap = lambert(YELLOW);
    for (const x of [CROSSING.from - 0.35, CROSSING.to + 0.35]) {
      for (const z of [-2.6, -1.5, 1.5, LANE + 2.6]) {
        this.box(0.16, 0.85, 0.16, metal, x, 0.425, z).castShadow = true;
        this.box(0.18, 0.08, 0.18, cap, x, 0.89, z);
      }
    }
    // On the far side, the green walking figure
    const go = new THREE.MeshBasicMaterial({ color: 0x35d06a });
    const stop = lambert(0x4a1f1c);
    const housing = lambert(INK);
    // The one on his right stands close in, clear of the sign that introduces the yellow path
    for (const z of [-3.4, LANE + 0.9]) {
      const x = CROSSING.to + 0.5;
      this.box(0.12, 3.1, 0.12, metal, x, 1.55, z).castShadow = true;
      this.box(0.3, 0.78, 0.36, housing, x, 2.78, z);
      this.box(0.04, 0.26, 0.24, stop, x - 0.16, 2.96, z);
      this.box(0.04, 0.26, 0.24, go, x - 0.16, 2.6, z);
    }
  }

  private buildClouds() {
    const rnd = rng(8);
    for (let x = -10; x < this.end + 190; ) {
      const g = new THREE.Group();
      const s = 2 + Math.floor(rnd() * 3);
      this.box(2, s * 0.7, s * 4, this.cloudMat, 0, 0, 0, g);
      this.box(2, s * 0.6, s * 2.2, this.cloudMat, 0, s * 0.6, s * 0.5, g);
      this.box(2, s * 0.5, s * 1.8, this.cloudMat, 0, -s * 0.05, -s * 2.4, g);
      g.position.set(x, 13 + rnd() * 9, -70 + rnd() * 140);
      this.add(g);
      x += 9 + rnd() * 12;
    }
    this.cloudMat.fog = false;
  }

  /** The coast walk on the biggest day: sea and two headlands instead of buildings, and a sun that comes up ahead. */
  private buildKamay() {
    if (this.opts.today < KAMAY_DAY) return;
    const kx = dayX(KAMAY_DAY);
    const waves = this.canvasTexture(32, (c) => {
      c.fillStyle = "#2f8fcf";
      c.fillRect(0, 0, 32, 32);
      c.fillStyle = "#62b1e2";
      c.fillRect(4, 6, 10, 1);
      c.fillRect(20, 18, 8, 1);
      c.fillStyle = "#2a7fbb";
      c.fillRect(13, 26, 10, 1);
    });
    waves.repeat.set(26 / 4, 100 / 4);
    this.slab(kx - 14, kx + 12, -110, KERB - 11.4, 0.03, lambert(0xffffff, { map: waves }), false);
    this.slab(kx - 14, kx + 12, KERB - 11.4, KERB - 8.95, 0.035, lambert(0xe3cf9a), false); // the beach
    const white = lambert(WHITE);
    for (const [dx, z] of [
      [-5, KERB - 22],
      [4, KERB - 33],
      [0, KERB - 50],
    ]) {
      this.box(2.4, 0.4, 0.8, white, kx + dx, 0.25, z);
      this.box(0.08, 2.9, 0.08, white, kx + dx, 1.7, z);
      this.box(0.06, 2.1, 1.3, white, kx + dx, 1.75, z - 0.72);
    }
    const rock = new THREE.DodecahedronGeometry(1, 0);
    const sand = lambert(0xd9b77e, { flatShading: true });
    const scrub = lambert(0x4f9a56, { flatShading: true });
    const headland = (x: number, z: number, sx: number, sy: number, sz: number, turn: number) => {
      const a = new THREE.Mesh(rock, sand);
      a.scale.set(sx, sy, sz);
      a.position.set(x, sy * 0.25, z);
      a.rotation.y = turn;
      const b = new THREE.Mesh(rock, scrub);
      b.scale.set(sx * 0.82, sy * 0.3, sz * 0.82);
      b.position.set(x, sy * 1.02, z);
      b.rotation.y = turn + 0.6;
      this.add(a);
      this.add(b);
    };
    headland(kx - 10.5, KERB - 15.4, 6.5, 3.4, 5, 0.3);
    headland(kx + 9.5, KERB - 23.4, 7.5, 2.8, 5.5, 1.1);
    const sun = new THREE.Mesh(new THREE.SphereGeometry(4, 20, 12), new THREE.MeshBasicMaterial({ color: 0xffd23a, fog: false }));
    sun.position.set(kx + 70, -6, -16);
    sun.visible = false;
    this.kamaySun = this.add(sun);
  }

  /** A boxy vehicle, facing +x. */
  private makeCar(kind: CarKind, color: number, upper = color) {
    const car = new THREE.Group();
    const { len, wid, body, axle, cab } = CAR_SPECS[kind];
    const [cx, cl, ch] = cab;
    const paint = lambert(color);
    const glass = lambert(0x23272f);
    const under = lambert(0x2a2d33);
    const base = 0.34;
    const top = base + body;
    const part = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z = 0) => this.box(w, h, d, m, x, y, z, car);
    part(len, body, wid, paint, 0, base + body / 2).castShadow = true;
    part(len - 0.1, 0.14, wid - 0.04, under, 0, base - 0.05);
    if (kind === "van" || kind === "bus") {
      part(cl, ch, wid, lambert(upper), cx, top + ch / 2).castShadow = true;
      part(cl - 0.6, ch * 0.42, wid + 0.02, glass, cx, top + ch * 0.56); // windows down both sides
      part(0.04, ch * 0.5, wid - 0.3, glass, cx + cl / 2 + 0.005, top + ch * 0.55); // windscreen
      part(0.04, ch * 0.4, wid - 0.4, glass, cx - cl / 2 - 0.005, top + ch * 0.6);
    } else {
      part(cl, ch, wid - 0.2, glass, cx, top + ch / 2).castShadow = true;
      part(cl - 0.15, 0.08, wid - 0.16, paint, cx, top + ch + 0.03);
    }
    if (kind === "ute") {
      // The tray: from behind the cab to the tail
      const tl = len / 2 + cx - cl / 2 - 0.05;
      const tx = -len / 2 + tl / 2 + 0.03;
      for (const z of [-1, 1]) part(tl, 0.26, 0.08, paint, tx, top + 0.13, z * (wid / 2 - 0.04));
      part(0.08, 0.26, wid, paint, -len / 2 + 0.04, top + 0.13);
      part(tl - 0.1, 0.03, wid - 0.16, under, tx, top + 0.02);
    }
    const tyre = lambert(INK);
    const hub = lambert(0xb9bcc2);
    const r = kind === "bus" ? 0.82 : 0.62;
    for (const x of [-(len / 2 - axle), len / 2 - axle]) {
      for (const z of [-(wid / 2 - 0.09), wid / 2 - 0.09]) {
        part(r, r, 0.26, tyre, x, r / 2 + 0.02, z);
        part(r * 0.48, r * 0.48, 0.28, hub, x, r / 2 + 0.02, z);
      }
    }
    const tail = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
    const ty = base + body * 0.6;
    const lz = wid / 2 - 0.29;
    const rear = -len / 2 - 0.02;
    for (const z of [-lz, lz]) part(0.06, 0.2, 0.46, tail, rear, ty, z);
    if (kind === "sedan") {
      // The outline his thesis read
      for (const z of [-lz, lz]) part(0.06, 0.07, 0.16, tail, rear, ty - 0.16, z * 1.25);
      part(0.06, 0.05, 0.7, tail, rear, ty + 0.09);
    }
    part(0.05, 0.12, 0.42, lambert(WHITE), rear - 0.01, base + 0.12); // number plate
    const front = new THREE.MeshBasicMaterial({ color: 0xfff1c2 });
    for (const z of [-lz, lz]) part(0.06, 0.15, 0.38, front, len / 2 + 0.02, ty - 0.04, z);
    return car;
  }

  /** Street lamps, the car that comes past at the thesis sign, and the traffic coming the other way. */
  private buildNightProps() {
    const pole = lambert(0x4d525c);
    const z = KERB + 0.2;
    // A lamp that would stand between him and a billboard on that side goes just past the board instead,
    // so no post ever runs through a sign's words
    const clear = (x: number) => {
      const hit = signs.find((s) => s.side < 0 && s.x - x > -0.8 && s.x - x < 8);
      return hit ? hit.x + 1.2 : x;
    };
    for (let at = -19; at < this.end + 110; at += 14) {
      const x = clear(at);
      if (x > CROSSING.from - 1 && x < CROSSING.to + 1) continue;
      this.box(0.26, 0.3, 0.26, pole, x, 0.15, z);
      this.box(0.12, 5, 0.12, pole, x, 2.5, z).castShadow = true;
      this.box(0.1, 0.1, 0.9, pole, x, 4.95, z + 0.4);
      this.box(0.5, 0.12, 0.34, this.lampHead, x, 4.86, z + 0.8);
    }
    for (const x of [-5, 9, 23, 37].map(clear)) {
      const light = new THREE.PointLight(0xffd9a0, 0, 22, 1.4);
      light.position.set(x, 4.7, z + 1.2);
      this.add(light);
      this.lampLights.push(light);
    }

    this.car = this.makeCar("sedan", 0xe7e3d8);
    this.carGlow = new THREE.PointLight(0xff2a1f, 0, 8, 1.6);
    this.carGlow.position.set(-2.7, 0.6, 0);
    this.car.add(this.carGlow);
    this.car.position.set(0, ROAD_Y, KERB - 1.75); // the lane beside him: traffic keeps left
    this.car.visible = false;
    this.add(this.car);

    const oncoming: [CarKind, number, number?][] = [
      ["hatch", 0xb8402e],
      ["bus", 0x2f6fb5, 0xf0ede4],
      ["ute", 0xe9e6dc],
      ["sedan", 0x2b3a55],
      ["van", 0xd99a2b],
      ["hatch", 0x4f8f6a],
    ];
    oncoming.forEach(([kind, color, upper], i) => {
      const car = this.makeCar(kind, color, upper);
      car.rotation.y = Math.PI;
      car.position.set(0, ROAD_Y, KERB - 4.75);
      this.add(car);
      this.traffic.push({ car, rel: ((i * 46 + (i % 2) * 13) % 270) - 70, along: false });
    });
    const overtaking: [CarKind, number][] = [
      ["ute", 0x3c4049],
      ["van", 0xf0ede4],
      ["sedan", 0x8b2f3a],
    ];
    overtaking.forEach(([kind, color], i) => {
      const car = this.makeCar(kind, color);
      car.position.set(0, ROAD_Y, KERB - 1.75);
      this.add(car);
      // The cars going his way travel together: the first is the pacer, the others keep their distance from it
      this.traffic.push({ car, rel: [-30, 22, -24][i], along: true, pacer: i === 0 });
      if (i === 0) {
        // What the driver thinks of it
        const ink = new THREE.MeshBasicMaterial({ color: INK });
        this.box(0.1, 0.96, 0.72, ink, 0, 0, 0, this.bang);
        this.box(0.1, 0.84, 0.6, new THREE.MeshBasicMaterial({ color: YELLOW }), -0.02, 0, 0, this.bang);
        this.box(0.1, 0.38, 0.13, ink, -0.04, 0.12, 0, this.bang);
        this.box(0.1, 0.13, 0.13, ink, -0.04, -0.24, 0, this.bang);
        this.bang.position.y = 2.7;
        this.bang.visible = false;
        car.add(this.bang);
      }
    });
  }

  private buildIbises() {
    const white = lambert(WHITE);
    const black = lambert(INK);
    const spots = [19, 46, 67, 91, 113, 134, 152, ...[9, 22, 34, 47, 60, 74, 87, 101].map(dayX)].filter((x) => x < this.end - 20);
    spots.forEach((at, n) => {
      const g = new THREE.Group();
      const add = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = g) => {
        const m = this.box(w, h, d, mat, x, y, z, parent);
        m.castShadow = true;
        return m;
      };
      add(0.46, 0.26, 0.26, white, 0, 0.44, 0);
      add(0.16, 0.14, 0.2, black, -0.3, 0.46, 0); // tail
      add(0.03, 0.32, 0.03, black, -0.02, 0.16, 0.06);
      add(0.03, 0.32, 0.03, black, 0.06, 0.16, -0.06);
      add(0.08, 0.3, 0.08, black, 0.26, 0.66, 0); // bare black neck and head
      add(0.14, 0.11, 0.1, black, 0.3, 0.84, 0);
      add(0.26, 0.04, 0.04, black, 0.48, 0.79, 0).rotation.z = -0.5; // the long curved bill
      const wings = [1, -1].map((side) => {
        const pivot = new THREE.Group();
        pivot.position.set(-0.02, 0.54, side * 0.1);
        g.add(pivot);
        add(0.36, 0.04, 0.3, white, 0, 0, side * 0.16, pivot);
        pivot.visible = false;
        return pivot;
      });
      const home = new THREE.Vector3(at, 0, n % 3 === 2 ? -1.5 : pathZ(at) + (n % 2 ? 1.85 : 1.25));
      g.position.copy(home);
      g.rotation.y = n % 2 ? 0.5 : -0.35;
      this.add(g);
      this.ibises.push({ at, group: g, wings, home, t0: 0, gone: false });
    });
  }

  /** Where the path ends: his walking pad, with the laptop stand and the fan, as in his videos. */
  private buildPad() {
    const x = this.end;
    this.into = new THREE.Group();
    this.into.position.z = LANE / 2;
    this.add(this.into);
    const shell = lambert(0xe6e3da);
    const dark = lambert(0x1f2228);
    const pad = this.box(1.75, PAD_H, 0.74, shell, x + 0.1, PAD_H / 2, 0);
    pad.castShadow = pad.receiveShadow = true;
    this.box(1.4, 0.012, 0.54, dark, x + 0.02, PAD_H + 0.006, 0).receiveShadow = true;
    this.box(0.24, 0.14, 0.74, shell, x + 0.94, 0.07, 0).castShadow = true;
    this.box(0.03, 0.03, 0.3, new THREE.MeshBasicMaterial({ color: YELLOW }), x + 0.86, 0.15, 0);

    // The desk in front of it
    const dx = x + 1.55;
    const wood = lambert(0xc9a06a);
    const top = this.box(0.5, 0.05, 1.1, wood, dx, 0.92, 0);
    top.castShadow = top.receiveShadow = true;
    for (const lx of [-0.21, 0.21]) for (const lz of [-0.5, 0.5]) this.box(0.05, 0.9, 0.05, shell, dx + lx, 0.45, lz).castShadow = true;
    this.box(0.34, 0.2, 0.44, lambert(0xb58a55), dx, 1.045, 0).castShadow = true; // the box the laptop stands on
    this.box(0.28, 0.025, 0.38, dark, dx - 0.02, 1.16, 0);
    const lid = this.box(0.025, 0.27, 0.38, dark, dx + 0.14, 1.29, 0);
    lid.rotation.z = -0.25;
    lid.castShadow = true;
    const screen = this.box(0.01, 0.22, 0.33, new THREE.MeshBasicMaterial({ color: 0xcfe0ff }), dx + 0.118, 1.292, 0);
    screen.rotation.z = -0.25;

    // The pedestal fan
    const fz = 1.05;
    this.box(0.44, 0.05, 0.44, dark, dx - 0.2, 0.025, fz).castShadow = true;
    this.box(0.05, 1.15, 0.05, dark, dx - 0.2, 0.6, fz).castShadow = true;
    this.box(0.12, 0.62, 0.62, dark, dx - 0.26, 1.3, fz).castShadow = true;
    this.box(0.04, 0.5, 0.5, lambert(0x8d9099), dx - 0.33, 1.3, fz);
    this.into = null;
  }

  /**
   * Wind: thin white streaks that rush past the camera while he runs, as in a racing game. They lie along the
   * street, so they fan out from the far end of it, and they stay close to the lens, where that reads as speed.
   */
  /** Dust his feet kick up: a few small blocks that stay where they were raised and shrink away. */
  private buildDust() {
    this.dust = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lambert(0xddd6c8), 20);
    this.dust.frustumCulled = false;
    this.m4.makeScale(0, 0, 0);
    for (let i = 0; i < 20; i++) {
      this.puffs.push({ at: -1e9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0 });
      this.dust.setMatrixAt(i, this.m4);
    }
    this.add(this.dust);
  }

  private puff(now: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number) {
    Object.assign(this.puffs[this.puffNext++ % this.puffs.length], { at: now, x, y, z, vx, vy, vz, s });
  }

  private settleDust(now: number) {
    this.q.identity();
    this.puffs.forEach((p, i) => {
      const t = (now - p.at) / 420;
      const s = t < 1 ? p.s * (1 - t * t) : 0;
      const k = Math.min(t, 1) * 0.42;
      this.v.set(p.x + p.vx * k, p.y + p.vy * k * (1 - 0.6 * Math.min(t, 1)), p.z + p.vz * k);
      this.dust.setMatrixAt(i, this.m4.compose(this.v, this.q, this.v2.set(s, s, s)));
    });
    this.dust.instanceMatrix.needsUpdate = true;
  }

  private buildWind() {
    const rnd = rng(5);
    const N = 20;
    this.wind = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), N);
    this.wind.frustumCulled = false;
    this.wind.visible = false;
    for (let i = 0; i < N; i++) {
      // Out to the sides of the view and above it, never across the middle where he is
      const side = i % 2 ? 1 : -1;
      this.streaks.push({ p: rnd(), y: -2.3 + rnd() * 3.4, z: side * (2.1 + rnd() * 2.6), len: 1.1 + rnd() * 1.6, v: 0.7 + rnd() * 0.7 });
    }
    this.add(this.wind);
  }

  private blow(dt: number) {
    const g = this.gust;
    this.wind.visible = g > 0.04;
    if (!this.wind.visible) return;
    this.windT += dt * (0.4 + 1.2 * g);
    const cam = this.camera.position;
    this.streaks.forEach((s, i) => {
      const u = (s.p + this.windT * s.v) % 1;
      // Each one grows as it comes and is at full length as it goes by
      const len = s.len * g * Math.min(1, u * 2.5);
      this.v.set(cam.x + lerp(17, -3, u), Math.max(0.2, cam.y + s.y), cam.z + s.z);
      this.m4.compose(this.v, this.q.identity(), this.v2.set(Math.max(0.001, len), 0.015, 0.015));
      this.wind.setMatrixAt(i, this.m4);
    });
    this.wind.instanceMatrix.needsUpdate = true;
  }

  /** A plane that faces back down the street, towards the camera. */
  private facing(w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.rotation.y = -Math.PI / 2;
    m.position.set(x, y, z);
    (parent ?? this.scene).add(m);
    return m;
  }

  /**
   * The gag: he walks at the speed of traffic. Roadside "your speed" signs read him as he comes up (a happy
   * face under the limit, a sad one over it), and the camera on top goes off if he runs past.
   */
  private buildRadars() {
    const pole = lambert(0x4d525c);
    const housing = lambert(0x1f2228);
    const label = this.lettering("YOUR SPEED", "#ffdf20", "#202020");
    const roundel = new THREE.MeshBasicMaterial({
      alphaTest: 0.5,
      map: this.canvasTexture(64, (c) => {
        const disc = (r: number, fill: string) => {
          c.fillStyle = fill;
          c.beginPath();
          c.arc(32, 32, r, 0, Math.PI * 2);
          c.fill();
        };
        disc(31, "#df2020");
        disc(22, "#ffffff");
        c.fillStyle = "#202020";
        c.font = `900 30px ${this.opts.font}`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(String(SPEED_LIMIT), 32, 34);
      }),
    });
    RADARS.forEach((x, i) => {
      if (x > this.end - 30) return;
      // Each stands in its own group, so a narrow screen can bring the second one in beside the career road
      const group = new THREE.Group();
      this.add(group);
      this.into = group;
      const z = 0;
      this.box(0.1, 4.5, 0.1, pole, x, 2.25, z).castShadow = true;
      this.box(0.12, 1.3, 1.3, housing, x, 2.3, z).castShadow = true;
      const cv = document.createElement("canvas");
      cv.width = cv.height = 64;
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      this.facing(1.16, 1.16, new THREE.MeshBasicMaterial({ map: tex }), x - 0.065, 2.3, z, group);
      this.facing(1.3, 1.3 / label.aspect, label.mat, x - 0.065, 3.1, z, group);
      this.facing(0.84, 0.84, roundel, x - 0.065, 3.72, z, group);
      this.box(0.34, 0.24, 0.28, housing, x, 4.42, z);
      this.box(0.04, 0.1, 0.1, new THREE.MeshBasicMaterial({ color: 0x8fd0ff }), x - 0.18, 4.42, z);
      const flash = this.facing(0.75, 0.75, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), x - 0.22, 4.42, z, group);
      flash.rotation.z = Math.PI / 4;
      flash.visible = false;
      const light = new THREE.PointLight(0xffffff, 0, 36, 1.2);
      light.position.set(x - 1.2, 4.2, 0.6);
      group.add(light);
      this.into = null;
      const radar = { x, group, right: i > 0, ctx: cv.getContext("2d")!, tex, shown: -1, flash, light, at: -1e9 };
      this.radars.push(radar);
      this.drawRadar(radar, 0);
    });
  }

  private drawRadar(r: (typeof this.radars)[number], kmh: number) {
    r.shown = kmh;
    const c = r.ctx;
    const over = kmh > SPEED_LIMIT;
    c.fillStyle = "#101010";
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = over ? "#ff4020" : "#40ff60";
    // The number, in seven-segment figures
    const SEG = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];
    const digits = String(Math.min(999, kmh));
    const W = 14;
    const H = 26;
    const T = 4;
    let x = (64 - digits.length * W - (digits.length - 1) * 4) / 2;
    for (const ch of digits) {
      const on = SEG[Number(ch)];
      const half = H / 2;
      const bars: Record<string, [number, number, number, number]> = {
        a: [x + 2, 5, W - 4, T],
        b: [x + W - T, 7, T, half - 3],
        c: [x + W - T, 6 + half, T, half - 3],
        d: [x + 2, 5 + H - T, W - 4, T],
        e: [x, 6 + half, T, half - 3],
        f: [x, 7, T, half - 3],
        g: [x + 2, 5 + half - T / 2, W - 4, T],
      };
      for (const k of on) c.fillRect(...bars[k]);
      x += W + 4;
    }
    // And what the sign makes of it
    c.fillRect(23, 39, 5, 5);
    c.fillRect(36, 39, 5, 5);
    c.fillRect(24, over ? 51 : 54, 16, 3);
    c.fillRect(21, over ? 54 : 51, 3, 3);
    c.fillRect(40, over ? 54 : 51, 3, 3);
    r.tex.needsUpdate = true;
  }

  /** Puddles on the career road. He can jump them; if he doesn't, they splash. */
  private buildPuddles() {
    const water = lambert(0x4f9fd8);
    const shine = lambert(0xa8d8f5);
    for (const x of PUDDLES) {
      if (x > this.end - 30) continue;
      this.slab(x - 0.85, x + 0.85, -0.4, 0.4, 0.02, water);
      this.slab(x - 0.5, x + 0.5, -0.58, 0.58, 0.02, water);
      this.slab(x - 0.45, x + 0.15, -0.28, -0.14, 0.023, shine);
    }
    const rnd = rng(23);
    const N = 14;
    this.drops = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0x9fd0f5 }), N);
    this.drops.frustumCulled = false;
    this.drops.visible = false;
    for (let i = 0; i < N; i++) this.dropSeeds.push([1.5 + rnd() * 5, 2.6 + rnd() * 2.6, (rnd() - 0.5) * 5.5]);
    this.add(this.drops);
  }

  /** A coffee cart facing up the street, with someone behind the counter and steam off the machine. */
  private buildCoffee() {
    if (COFFEE_X > this.end - 30) return;
    const g = new THREE.Group();
    g.position.set(COFFEE_X, 0, 3);
    this.add(g);
    const part = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = this.box(w, h, d, mat, x, y, z, g);
      m.castShadow = true;
      return m;
    };
    const dark = lambert(0x1f2228);
    const stripes = lambert(0xffffff, {
      map: this.canvasTexture(16, (c) => {
        c.fillStyle = "#f4f1e8";
        c.fillRect(0, 0, 16, 16);
        c.fillStyle = "#c8452f";
        c.fillRect(0, 0, 16, 8);
      }),
    });
    stripes.map!.repeat.set(1, 5);
    stripes.map!.rotation = Math.PI / 2;
    part(1, 0.86, 1.7, lambert(0xc8452f), 0, 0.6, 0);
    part(1.12, 0.06, 1.82, lambert(0xb58a55), 0, 1.06, 0);
    for (const z of [-0.6, 0.6]) part(0.34, 0.34, 0.12, dark, 0.25, 0.17, z);
    part(0.3, 0.36, 0.44, lambert(0xc9ccd4), 0.15, 1.27, -0.5);
    for (const z of [0.2, 0.42]) part(0.1, 0.13, 0.1, lambert(0xf4f1e8), -0.3, 1.155, z);
    for (const x of [-0.48, 0.48]) for (const z of [-0.84, 0.84]) part(0.06, 1.36, 0.06, dark, x, 1.77, z);
    part(1.5, 0.1, 2.04, stripes, -0.12, 2.5, 0);
    part(0.06, 0.24, 2.04, stripes, -0.86, 2.36, 0);
    const name = this.lettering("COFFEE", "#f4f1e8", "#202020");
    this.facing(1.3, 1.3 / name.aspect, name.mat, -0.51, 0.62, 0, g);
    const steam = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 3; i++) this.steam.push(this.box(0.1, 0.1, 0.1, steam, 0.15, 1.5, -0.5, g));

    const barista = new Figure({ top: 0x2b2b33, sleeves: "short", bottom: 0x3a3f4a, legs: "long", shoes: 0x1d1d22, cap: 0xc8452f });
    barista.pose(0, 0, STEP / 2);
    barista.root.position.set(0.85, 0, 0.1);
    barista.root.rotation.y = Math.PI;
    g.add(barista.root);
  }

  /** Someone out with a dog, going his way at an ordinary pace. The dog has opinions about being passed. */
  private buildDogWalker() {
    if (DOG_X > this.end - 30) return;
    const group = new THREE.Group();
    const fig = new Figure({ top: 0xd9a441, sleeves: "long", bottom: 0x3a4a6b, legs: "long", shoes: 0xe9e6dc });
    group.add(fig.root);
    const dog = new THREE.Group();
    dog.position.set(1.05, 0, -0.5);
    group.add(dog);
    const coat = lambert(0xa9713a);
    const dark = lambert(0x3a2a1c);
    const part = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = dog) => {
      const m = this.box(w, h, d, mat, x, y, z, parent);
      m.castShadow = true;
      return m;
    };
    part(0.5, 0.2, 0.2, coat, 0, 0.34, 0);
    part(0.2, 0.2, 0.2, coat, 0.3, 0.47, 0);
    part(0.1, 0.08, 0.1, dark, 0.44, 0.43, 0);
    for (const z of [0.075, -0.075]) part(0.05, 0.1, 0.05, dark, 0.26, 0.6, z);
    for (const x of [0.18, -0.18]) for (const z of [0.07, -0.07]) part(0.06, 0.25, 0.06, coat, x, 0.125, z);
    const tail = new THREE.Group();
    tail.position.set(-0.25, 0.42, 0);
    dog.add(tail);
    part(0.05, 0.24, 0.05, coat, -0.03, 0.11, 0, tail);
    // The lead, from his hand to its collar
    const from = new THREE.Vector3(0.1, 0.8, -0.3);
    const to = new THREE.Vector3(1.25, 0.5, -0.5);
    const lead = this.box(from.distanceTo(to), 0.02, 0.02, dark, 0, 0, 0, group);
    lead.position.copy(from).add(to).multiplyScalar(0.5);
    lead.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), to.clone().sub(from).normalize());
    group.position.set(DOG_X, 0, -2.3);
    this.add(group);
    this.walker = { fig, group, dog, tail, x: DOG_X, spinAt: -1e9 };
  }

  /** The things on the street that answer to him going past. */
  private streetLife(f: Frame, prev: number) {
    const { x, now } = f;
    const kmh = Math.round(f.pace * 3.6);
    for (const r of this.radars) {
      const d = r.x - x;
      if (d < 90 && d > -8 && kmh !== r.shown) this.drawRadar(r, kmh);
      if (prev < r.x && x >= r.x && kmh > SPEED_LIMIT + 8) r.at = now;
      const p = (now - r.at) / 260;
      const on = p >= 0 && p < 1;
      r.flash.visible = on && (p < 0.35 || p > 0.55);
      r.light.intensity = on ? 90 * (1 - p) : 0;
    }

    // Straight through a puddle, with both feet on the ground
    const air = (now - f.jumpAt) / 1000;
    if (!(air > 0.04 && air < 0.46) && f.pace > 1) {
      for (const px of PUDDLES) if (px < this.end - 30 && (prev - px) * (x - px) < 0) this.splash = { at: now, x: px };
    }
    const t = (now - this.splash.at) / 1000;
    this.drops.visible = t >= 0 && t < 0.75;
    if (this.drops.visible) {
      this.dropSeeds.forEach(([vx, vy, vz], i) => {
        this.m4.compose(this.v.set(this.splash.x + vx * t, Math.max(0.03, 0.05 + vy * t - 7 * t * t), vz * t), this.q.identity(), this.v2.setScalar(1));
        this.drops.setMatrixAt(i, this.m4);
      });
      this.drops.instanceMatrix.needsUpdate = true;
    }

    const still = this.opts.reducedMotion;
    this.steam.forEach((m, i) => {
      const u = still ? i / 3 : (now * 0.0006 + i / 3) % 1;
      m.position.y = 1.5 + u * 0.55;
      m.scale.setScalar(1 - u * 0.7);
    });

    const w = this.walker;
    if (w) {
      if (Math.abs(x - w.x) > 90) w.x = DOG_X;
      else if (!still) w.x += 1.3 * f.dt;
      w.group.visible = Math.abs(x - w.x) < 95;
      w.group.position.x = w.x;
      w.fig.pose(still ? 0.6 : now * 0.0062, 1, STEP / 2);
      w.tail.rotation.x = still ? 0.3 : Math.sin(now * 0.02) * 0.6;
      // Passed at speed, the dog goes round twice
      if (prev < w.x && x >= w.x && f.pace > 8) w.spinAt = now;
      const p = clamp((now - w.spinAt) / 850, 0, 1);
      w.dog.rotation.y = p < 1 ? Math.PI * 4 * p * (2 - p) : 0;
      w.dog.position.y = Math.sin(Math.PI * p) * 0.4;
    }
  }

  /* Each frame ----------------------------------------------------- */

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);
    const px = width < 640 ? 1 : 2; // a phone already has few pixels across
    this.pixelPass.setPixelSize(px);
    this.ditherPass.uniforms.pixelSize.value = px;

    this.narrow = width < 640;
    const aspect = width / height;
    this.overhead = this.narrow || aspect < 1.3;
    // The camera follows straight behind him and looks straight up the path. Tall screens sit closer and higher.
    const t = clamp((aspect - 0.62) / (1.35 - 0.62), 0, 1);
    this.fov = lerp(58, 40, t);
    this.camera.fov = this.fov + 9 * this.gust;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.halfView = Math.tan((this.camera.fov * Math.PI) / 360) * aspect;
    this.rigWalk = { back: lerp(8.5, 10.5, t), cy: lerp(4.7, 4.3, t), ahead: lerp(5, 7, t), ty: lerp(1.3, 1.6, t) };
    // Standing at either end, it sits a little lower and looks more level.
    this.rigRest = { ...this.rigWalk, cy: this.rigWalk.cy - 0.8, ty: this.rigWalk.ty + 0.4 };
    for (const b of this.boards) if (b) this.layoutBoard(b);
    // The second speed sign stands right of the yellow path where there is room, and left of the career road on a narrow screen
    for (const r of this.radars) {
      const out = r.right && !this.overhead;
      r.group.position.z = out ? LANE + 1.45 : -2.05;
      r.light.position.z = out ? -0.6 : 0.6;
    }
  }

  update(f: Frame) {
    const { x, now, walk } = f;
    const { rig, camera } = this;
    const atEnd = x >= this.end - 0.02;
    const prev = this.x;
    this.vel = f.dt > 0 ? clamp((x - prev) / f.dt, -80, 80) : 0;
    this.x = x;

    const k = smooth(0.6, 3.2, x) * (1 - smooth(this.end - 3.4, this.end - 0.4, x));
    rig.back = lerp(this.rigRest.back, this.rigWalk.back, k);
    rig.cy = lerp(this.rigRest.cy, this.rigWalk.cy, k);
    rig.ty = lerp(this.rigRest.ty, this.rigWalk.ty, k);
    rig.ahead = this.rigWalk.ahead;

    // He keeps to the career road unless asked across; the camera follows a moment behind, so you see him step over
    const z = lerp(careerZ(x, this.end), yellowZ(x, this.end), f.lane);
    const first = this.phase === null;
    this.camZ = first ? z : this.camZ + (z - this.camZ) * (1 - Math.exp(-f.dt * 7));
    const camZ = this.camZ;
    const side = first || f.dt <= 0 ? 0 : (z - this.z) / f.dt;
    this.turn += (clamp(-side * 0.3, -0.7, 0.7) - this.turn) * Math.min(1, f.dt * 12);
    this.z = z;
    this.lane = f.lane;
    // Running: the view opens out and wind streaks past
    const gust = f.run;
    if (Math.abs(gust - this.gust) > 0.002) {
      this.gust = gust;
      camera.fov = this.fov + 9 * this.gust;
      camera.updateProjectionMatrix();
      this.halfView = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    }
    // The camera has weight: it starts close behind him and draws back as the page opens, and at speed he pulls
    // ahead of it, so it settles back in when he slows
    if (this.born < 0) this.born = now;
    const still = this.opts.reducedMotion;
    const open = still ? 0 : 1 - smooth(0, 1700, now - this.born);
    this.velS += (this.vel - this.velS) * Math.min(1, f.dt * 4);
    const lag = still ? 0 : clamp(this.velS * 0.07, -1, 2.6);
    camera.position.set(x - rig.back - lag + 3.2 * open, rig.cy - 0.35 * this.gust - 1.1 * open, camZ);
    camera.lookAt(x + rig.ahead - lag * 0.4, rig.ty, camZ);
    camera.updateMatrixWorld();
    this.blow(f.dt);

    // A low sun from behind him over the road: the back we see is bright, and long shadows fall ahead across the footpath
    this.sun.position.set(x + 8 - 30, 21, 1 - 33);
    this.sun.target.position.set(x + 8, 0, 1);

    this.setNight(1 - smooth(NIGHT.out0, NIGHT.out1, x));

    // A board he has passed takes its words with it: beside the path it drops into the ground, over the path it lifts away
    for (const b of this.boards) {
      if (!b) continue;
      const d = b.sign.x - x;
      let sink: number;
      if (this.overhead) {
        // Only the boards over the path he is on are up, and one lifts away before it is wider than the frame
        if (d < 24 && d > -3) b.exit = Math.max(-1.4, (Math.abs(b.cz - camZ) + b.w / 2 + 0.15) / this.halfView - this.rigWalk.back);
        sink = Math.max(smooth(b.exit + 1.2, b.exit, d), smooth(0.15, 0.85, Math.abs(f.lane - b.sign.lane)));
      } else {
        // Beside the path a board he has passed drops flat on its back, like a target he has knocked over,
        // so nothing he has read stands between him and the camera
        sink = smooth(0.6, -2.6, d);
      }
      if (sink === b.sink) continue;
      b.sink = sink;
      b.group.visible = sink < 1;
      b.group.position.y = this.overhead ? sink * sink * 9 : 0;
      b.group.rotation.z = this.overhead ? 0 : -sink * sink * (Math.PI / 2 - 0.02);
    }

    // He covers far more ground than his legs could: a footfall every 2.4 m at a walk, more at a run. On the pad he walks on the spot.
    const onPad = atEnd;
    this.endPhase = onPad ? this.endPhase + f.dt * 7.2 : 0;
    this.phase =
      this.phase === null
        ? (Math.PI * (x - (dayX(1) - STEP / 2))) / STEP
        : this.phase + (Math.PI * (x - this.lastX)) / lerp(2.4, 6.5, f.run);
    this.lastX = x;
    const phi = this.phase + this.endPhase;
    const hop = (delay: number) => {
      const t = (now - f.jumpAt) / 1000 - delay;
      return t > 0 && t < 0.5 ? Math.sin((Math.PI * t) / 0.5) * 0.42 : 0;
    };
    const dip = smooth(CROSSING.from - 0.1, CROSSING.from + 0.25, x) * (1 - smooth(CROSSING.to - 0.25, CROSSING.to + 0.1, x));
    const ground = ROAD_Y * dip + PAD_H * smooth(this.end - 0.75, this.end - 0.55, x);

    this.me.pose(phi, walk, STEP / 2, f.run);
    const up = hop(0);
    this.me.root.position.set(x, ground + up, z);
    // Each footfall kicks up a little dust behind him, and so does landing from a jump
    const foot = Math.floor(phi / Math.PI);
    const r = this.dustRnd;
    if (foot !== this.foot && walk > 0.5 && f.pace > 4 && up === 0) {
      const sd = foot % 2 ? 1 : -1;
      const big = 0.1 + 0.1 * f.run;
      this.puff(now, x - 0.2, ground + 0.07, z + sd * 0.13, -1.6 - 2 * r(), 0.9 + r(), sd * (0.3 + r()), big);
      this.puff(now, x - 0.35, ground + 0.05, z + sd * 0.2, -2.4 - 2 * r(), 0.5 + r(), sd * (0.8 + r()), big * 0.65);
    }
    this.foot = foot;
    if (this.air && up === 0 && !still) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + r();
        this.puff(now, x, ground + 0.06, z, Math.cos(a) * 2.2 + this.vel * 0.3, 0.7, Math.sin(a) * 2.2, 0.16);
      }
    }
    this.air = up > 0;
    this.settleDust(now);
    this.me.root.rotation.y = this.turn;

    // The team waits for him at the sign where he took them on, walks with him, and stops at the crossing.
    const withMe = x > CREW.from && x < CREW.to;
    const near = x > CREW.from - 26 && x < CREW.to + 16;
    const cx = clamp(x, CREW.from, CREW.to);
    for (const c of this.crew) {
      const r = c.fig.root;
      r.visible = near;
      if (!near) continue;
      c.fig.pose(phi + c.k * 1.7, withMe ? walk : 0, STEP / 2, f.run);
      const [dx, dz] = CREW_SPOTS[c.k - 1];
      r.position.set(cx + dx, withMe ? hop(c.k * 0.09) : 0, dz * (this.narrow ? 0.82 : 1));
    }

    // The car comes past from behind in the far lane and its taillights pull away up the road.
    const carX = x + 4 * (x - NIGHT.carPass);
    this.car.position.x = carX;
    this.car.visible = this.night > 0.02 || (carX > x && carX - x < 110);
    // Traffic does city speed, which is also his walking pace: at a walk the cars going his way hang beside
    // him, at a run he leaves them behind, and when he stands still they drive on.
    const wrap = (rel: number) => ((((rel + 70) % 270) + 270) % 270) - 70;
    const walking = f.pace > 6 && f.pace < WALK_SPEED + 6;
    for (const c of this.traffic) {
      let rel = c.rel;
      if (c.pacer) {
        // One driver ends up just ahead of him in the next lane, where he can see it, and cannot get away:
        // it stays there for as long as he keeps to a walk
        const v = walking ? clamp(f.pace + 2.5 * (PACE_AT - c.rel), WALK_SPEED - 10, WALK_SPEED + 14) : WALK_SPEED;
        if (!this.opts.reducedMotion) c.rel = wrap(c.rel + (v - this.vel) * f.dt);
        rel = this.convoy = c.rel;
        this.bang.visible = walking && Math.abs(c.rel - PACE_AT) < 3 && x > NIGHT.traffic;
        this.bang.position.y = 2.7 + 0.09 * Math.sin(now * 0.012);
      } else if (c.along) rel = this.convoy + c.rel;
      else if (!this.opts.reducedMotion) rel = c.rel = wrap(c.rel - (WALK_SPEED * 0.8 + this.vel) * f.dt);
      c.car.position.x = x + rel;
      c.car.visible = !c.along || x > NIGHT.traffic;
    }
    this.streetLife(f, prev);
    this.skyline.position.x = x;

    if (this.kamaySun) {
      // It comes up ahead of him as he reaches the coast, and goes down again after it
      const kx = dayX(KAMAY_DAY);
      const up = smooth(kx - 20, kx - 11, x) * (1 - smooth(kx + 2, kx + 9, x));
      this.kamaySun.visible = up > 0;
      this.kamaySun.position.y = lerp(-6, 9.5, up);
    }

    for (const b of this.ibises) this.updateIbis(b, x, now);

    const day = Math.floor((x - dayX(1)) / DAY_GAP + 1.5);
    this.setHere(day >= 1 ? Math.min(day, this.opts.today) : 0);

    this.composer.render();
  }

  /** A sky colour for how much night is left: night, then sunrise, then morning. */
  private skyAt(keys: THREE.Color[], n: number) {
    return n > 0.5 ? this.tmp.copy(keys[1]).lerp(keys[2], n * 2 - 1) : this.tmp.copy(keys[0]).lerp(keys[1], n * 2);
  }

  private setNight(n: number) {
    if (Math.abs(n - this.night) < 0.004) return;
    this.night = n;
    const top = this.skyAt(this.skyTop, n).getStyle();
    const low = this.skyAt(this.skyLow, n).getStyle();
    this.opts.onSky(top, low);

    // Repaint the sky: the horizon sits about a third of the way down, and everything below it is fog colour
    const c = this.skyCanvas.getContext("2d")!;
    const grad = c.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, top);
    grad.addColorStop(0.34, low);
    grad.addColorStop(1, low);
    c.fillStyle = grad;
    c.fillRect(0, 0, 256, 256);
    const starry = smooth(0.45, 1, n);
    if (starry > 0.05) {
      c.fillStyle = `rgb(255 255 240 / ${starry.toFixed(2)})`;
      for (const [sx, sy] of this.stars) c.fillRect(sx, sy, 1, 1);
    }
    this.skyTex.needsUpdate = true;

    (this.scene.fog as THREE.Fog).color.copy(this.skyAt(this.skyLow, n));
    this.hemi.intensity = lerp(1.05, 0.6, n);
    this.hemi.color.set(0xbcd2ff).lerp(this.tmp.set(0x8fa0d8), n);
    // The sun comes up orange and whitens as the morning goes on
    this.sun.intensity = lerp(3.4, 0.1, smooth(0.3, 0.95, n));
    this.sun.color.set(0xffdcae).lerp(this.tmp.set(0xff8f4f), Math.min(1, n * 2.2));
    this.cloudMat.color.set(0xffffff).lerp(this.tmp.set(0x3a4577), n);
    for (const m of this.facades) m.emissiveIntensity = 1.4 * n;
    this.shopMat.emissiveIntensity = 0.5 * n;
    for (const l of this.lampLights) l.intensity = 46 * n;
    // The boards are painted, not lit, so they dim with the street by hand
    for (const b of this.boards) if (b) (b.face.material as THREE.MeshBasicMaterial).color.setScalar(1 - 0.25 * n);
    this.lampHead.color.set(0x6b717b).lerp(this.tmp.set(0xffe2ad), n);
    const fog = (this.scene.fog as THREE.Fog).color;
    this.tmp.set(0x6f93b8).lerp(this.skyTop[2], n);
    this.skyMats[0].color.copy(fog).lerp(this.tmp, 0.42);
    this.skyMats[1].color.copy(fog).lerp(this.tmp, 0.26);
    this.carGlow.intensity = 9 * n;
  }

  private updateIbis(b: Ibis, x: number, now: number) {
    if (x < b.at - 11) {
      if (b.gone) {
        b.gone = false;
        b.group.visible = true;
        b.group.position.copy(b.home);
        b.group.rotation.z = 0;
        b.wings.forEach((w) => (w.visible = false));
      }
      return;
    }
    if (x > b.at - 8 && !b.gone) {
      b.gone = true;
      b.t0 = now;
      b.wings.forEach((w) => (w.visible = true));
      if (this.opts.reducedMotion) b.group.visible = false;
    }
    if (!b.gone || !b.group.visible) return;
    const p = (now - b.t0) / 1900;
    if (p > 1.25) {
      b.group.visible = false;
      return;
    }
    b.group.position.set(b.home.x + 3 * p + 3.5 * p * p, b.home.y + 5.2 * Math.pow(p, 1.35), b.home.z - 7 * p);
    b.group.rotation.z = 0.35 * Math.min(1, p * 3);
    const flap = Math.sin(now * 0.028) * 0.9;
    b.wings[0].rotation.x = -flap;
    b.wings[1].rotation.x = flap;
  }

  private setHere(day: number) {
    if (day === this.hereDay) return;
    const swap = (d: number, grow: number) => {
      const dot = this.dotOf[d];
      if (dot && dot.index >= 0) this.placeDot(this.dots, dot.index, d, dot.r, grow);
    };
    swap(this.hereDay, 1);
    swap(day, 1.4);
    this.hereDay = day;
    this.dots.instanceMatrix.needsUpdate = true;
  }

  get boardsOverhead() {
    return this.overhead;
  }

  dispose() {
    for (const b of this.boards) b?.tex?.dispose();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
        (m as THREE.MeshLambertMaterial).map?.dispose();
        m.dispose();
      }
    });
    this.skyTex.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
