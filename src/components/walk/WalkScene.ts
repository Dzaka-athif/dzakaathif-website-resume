import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPixelatedPass } from "three/examples/jsm/postprocessing/RenderPixelatedPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { DitherShader } from "../pixelDither";
import { Figure } from "./Figure";
import { loadMotion } from "./motion";
import type { Outfit } from "./voxelFigure";
import { LANDMARKS, buildLandmarks } from "./landmarks";
import { placed, swapIn } from "./models";
import { BAR, FALL, KINDS, LAP, LAP_AFTER, MARK, RUN, aheadAt, nightAt, rollClip, rushAt, type Kind, type Row } from "./run";
import { CAR_BASE, CAR_SPECS, carBody, tree, type CarKind } from "./voxelProps";
import { COFFEE_X, READ, CREW, CROSSING, DAY_GAP, DOG_X, FORK, GOAL, KAMAY_DAY, LANE, MERGE, NIGHT, PUDDLES, RADARS, SPEED_LIMIT, STEP, WALK_SPEED, YEAR_DAYS, careerZ, dayX, pathZ, signs, steps, yellowZ, type Sign } from "@/walk/data";

/* The street, in metres, drawn as 3D pixel art (the same low-resolution, outlined, dithered render as the house).
   x runs along the paths, the way he walks and the way the camera looks, so the path goes straight up the screen.
   y is up, z is to his right: the road is on his left (negative z).
   The white career path runs along z = 0; the yellow challenge path forks off it to z = LANE. */

const INK = 0x1b1c22;
const WHITE = 0xf4f1e8;
const YELLOW = 0xf6c21c;
/** Kenney's car kit model for each kind of car in the street. It has no bus, so the bus stays ours. */
const KENNEY_CARS: Partial<Record<CarKind, string>> = { sedan: "sedan", hatch: "hatchback-sports", ute: "truck", van: "van" };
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
const CLOUD_SPAN = 260;

const lambert = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, ...extra });

/** Seconds from touching down after a jump to running freely again. */
const LAND = 0.38;

/* The walker and the team: one voxel figure (Figure.ts) in different clothes. */

const ME: Outfit = { top: WHITE, sleeves: "short", bottom: 0x1d1d22, legs: "shorts", shoes: 0x45464d, slides: true, watch: true };
const TEAM: Outfit[] = [
  { top: 0x2f4f8f, sleeves: "long", bottom: 0x6f7480, legs: "long", shoes: 0xe9e6dc, bag: 0x3a3f4a }, // at work
  { top: 0x25252b, sleeves: "none", bottom: 0x8d9099, legs: "shorts", shoes: 0x1d1d22 }, // at the gym
  { top: 0xe5643c, sleeves: "short", bottom: 0x1d1d22, legs: "shorts", shoes: 0xe9e6dc, cap: 0x1d1d22 }, // on a run
  { top: 0x3f7f5a, sleeves: "long", bottom: 0x1d1d22, legs: "long", shoes: 0x45464d, hood: true }, // in a hoodie
];

/** Where each of the team walks, relative to him: metres behind, metres to his right. */
const CREW_SPOTS = [
  [-0.5, -1.2],
  [-0.6, 1.15],
  [-1.5, -2.1],
  [-1.6, 2.0],
];

/* ------------------------------------------------------------------ */

/**
 * Time slowing at a billboard: the street loses its colour and closes in at the edges while the board he is
 * reading keeps its own, the colours split a little away from it, and as it starts a ripple goes out from the board.
 * s: how far time has slowed, 0 to 1. focus: the board on the screen. ring: how far the ripple has gone, 0 to 1.
 */
const SlowShader = {
  uniforms: {
    tDiffuse: { value: null },
    s: { value: 0 },
    focus: { value: new THREE.Vector2(0.5, 0.5) },
    aspect: { value: 1 },
    ring: { value: -1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float s;
    uniform vec2 focus;
    uniform float aspect;
    uniform float ring;
    varying vec2 vUv;

    void main() {
      vec2 d = vUv - focus;
      d.x *= aspect;
      float r = length(d);
      vec2 uv = vUv;
      float wave = 0.0;
      if (ring >= 0.0 && ring < 1.0) {
        float k = (r - ring * 1.5) / 0.05;
        wave = exp(-k * k) * (1.0 - ring);
        uv -= normalize(d + 1e-5) * vec2(1.0 / aspect, 1.0) * wave * 0.005;
      }
      float keep = smoothstep(0.6, 0.3, r);
      vec2 split = (vUv - focus) * 0.0025 * s * (1.0 - keep);
      vec3 c = vec3(texture2D(tDiffuse, uv + split).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - split).b);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      vec3 cold = vec3(l) * vec3(0.95, 0.99, 1.05);
      c = mix(c, cold, 0.22 * s * (1.0 - keep));
      c *= 1.0 - 0.12 * s * smoothstep(0.45, 1.0, length((vUv - 0.5) * 1.414));
      c += wave * 0.03;
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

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
  /** The same, as far as the top of the board staying under the header goes. */
  exitTop: number;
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
export type Frame = {
  x: number;
  now: number;
  dt: number;
  walk: number;
  jumpAt: number;
  /** When he last went into a roll, on the run. */
  rollAt: number;
  /** When he last ran into the edge of the road and was set staggering, and which way it was (1 is his right). */
  staggerAt: number;
  staggerDir: number;
  /** When running into the edge a second time knocked him off his feet: Infinity while he is up. */
  floorAt: number;
  lane: number;
  run: number;
  pace: number;
  /** How far into reading a billboard he is, and which sign. */
  read: number;
  readAt: number;
  /** The run past the pad: 1 while it is on. side: how far he is from the middle lane, in metres. down: 1 once he has tripped forward over something, -1 once he has gone back off it. */
  game: number;
  side: number;
  down: number;
  /** His last hop from one lane or path to the next: when, which way (1 is to the right) and how many seconds it takes. */
  hopAt: number;
  hopDir: number;
  hopFor: number;
};

export class WalkScene {
  readonly end: number;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private pixelPass: RenderPixelatedPass;
  private ditherPass: ShaderPass;
  private slowPass: ShaderPass;
  /** How far time has slowed at a billboard (0 to 1), and the street's own clock, which runs slow with it. */
  private slow = 0;
  private slowing = false;
  private ringAt = -1e9;
  private worldNow = 0;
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
  /** 0 facing up the street, 1 turned round to walk back down it. */
  private back = 0;
  private backTo = 0;
  /** How far he has gone against the way he faces since he last went with it. */
  private turning = 0;
  private phase: number | null = null;
  private lastX = 0;
  private halfView = 1;
  private fov = 50;
  /** How far the run has got towards flat out, eased, for the view and the wind. */
  private rush = 0;
  private rushWas = 0;
  private gust = 0;
  private gaze = 0;
  private gazeUp = 0;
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
  private crew: { fig: Figure; k: number; back: number }[] = [];
  /** When a speed camera last went off, for the page to give it a sound. */
  flashAt = -1e9;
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
  private radars: { x: number; group: THREE.Group; right: boolean; peak: number; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; shown: number; flash: THREE.Mesh; light: THREE.PointLight; at: number }[] = [];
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
  /** Every voxel model carries its colours in the mesh, so they all share this one material. */
  private voxMat = new THREE.MeshLambertMaterial({ vertexColors: true });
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
    this.lapFrom = this.end + LAP_AFTER;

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
    this.buildLap();
    this.buildRunProps();

    // People
    this.me = new Figure(ME, this.voxMat);
    // The motion clips come in after the street is up; until then everyone walks in the drawn poses
    void loadMotion();
    this.scene.add(this.me.root);
    TEAM.forEach((outfit, i) => {
      const fig = new Figure(outfit, this.voxMat);
      fig.root.visible = false;
      // The same model, but not all one height
      fig.root.scale.setScalar([0.95, 1.03, 0.91, 0.99, 1.05][i % 5]);
      this.scene.add(fig.root);
      this.crew.push({ fig, k: i + 1, back: 0 });
    });

    this.composer = new EffectComposer(renderer);
    this.pixelPass = new RenderPixelatedPass(2, this.scene, this.camera, { normalEdgeStrength: 0.3, depthEdgeStrength: 0.45 });
    this.composer.addPass(this.pixelPass);
    this.composer.addPass(new OutputPass());
    this.slowPass = new ShaderPass(SlowShader);
    this.slowPass.enabled = false;
    this.composer.addPass(this.slowPass);
    this.ditherPass = new ShaderPass(DitherShader);
    this.ditherPass.uniforms.levels.value = 20;
    this.ditherPass.uniforms.strength.value = 0.8;
    this.composer.addPass(this.ditherPass);
  }

  /**
   * The billboard on his path that he is close enough to read: how close he is to reading it (0 to 1), which
   * he looks across at it by and its words sharpen by, and which sign it is.
   */
  reading(x: number, yellow: boolean) {
    let w = 0;
    let at = -1;
    this.boards.forEach((b, i) => {
      if (!b || (b.sign.lane === 1) !== yellow) return;
      const to = Math.max(b.exit, 0.3) + 0.2;
      const d = b.sign.x - x;
      if (d < to - READ.out || d > to + READ.zone + READ.in) return;
      const v = Math.min(smooth(to + READ.zone + READ.in, to + READ.zone, d), smooth(to - READ.out, to, d));
      if (v > w) {
        w = v;
        at = i;
      }
    });
    return { w, at };
  }

  /* Building the street ------------------------------------------- */

  /** While set, box() builds into this group instead of the scene. */
  private into: THREE.Object3D | null = null;
  /** While the repeating stretch is being built, everything made goes into it. */
  private lap: THREE.Group | null = null;
  private laps: THREE.Group[] = [];
  private marks: THREE.Group[] = [];
  private lapFrom = 0;
  private lapGround: (a: number, b: number) => void = () => {};
  private lapPath: (a: number, b: number) => void = () => {};
  private lapCity: (a: number, b: number, gap: [number, number]) => void = () => {};
  private lapBenches: (a: number, b: number) => void = () => {};
  private lapLamps: (a: number, b: number) => void = () => {};
  private tailClouds: { g: THREE.Group; x: number }[] = [];
  /** How far the camera has turned to take in a landmark, 0 to 1. */
  private see = 0;
  /** The run past the pad: its two outer lanes, how far out they have come, and what stands on the lanes. */
  private sideLanes = new THREE.Group();
  private lanesOut = 0;
  private props: Record<Kind, THREE.Group[]> = { cones: [], barrier: [], bar: [] };
  private course: Row[] | null = null;
  private rowLo = 0;
  /** The one he ran into: which row and lane, when, and whether it was low enough to go over. */
  private knocked: { d: number; lane: number; at: number; low: boolean } | null = null;
  private gameOn = 0;

  private add<T extends THREE.Object3D>(o: T) {
    (this.lap ?? this.scene).add(o);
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
    (parent ?? this.into ?? this.lap ?? this.scene).add(m);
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
    const x1 = this.lapFrom;
    const far = lambert(0xc8c6c0);
    const grass = lambert(0x6aa857);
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
    this.slab(x0, x1, KERB - 9, KERB - 6.4, 0, grass);
    this.box(x1 - x0, 0.14, 0.2, kerb, (x0 + x1) / 2, -0.07, KERB - 6.5);
    this.slab(x0 - 60, x1, -120, KERB - 9, -0.02, far, false);

    // The same ground, for the stretch that repeats past the end
    this.lapGround = (a, b) => {
      run(a, b);
      this.slab(a, b, KERB - 6.4, KERB - 0.2, ROAD_Y, asphalt);
      const lines = dashes.clone();
      lines.repeat.set((b - a) / 3, 1);
      lines.needsUpdate = true;
      this.slab(a, b, KERB - 3.4, KERB - 3.2, ROAD_Y + 0.004, new THREE.MeshBasicMaterial({ map: lines, transparent: true }), false);
      this.slab(a, b, KERB - 9, KERB - 6.4, 0, grass);
      this.box(b - a, 0.14, 0.2, kerb, (a + b) / 2, -0.07, KERB - 6.5);
      this.slab(a, b, -120, KERB - 9, -0.02, far, false);
    };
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
    const to = this.lapFrom;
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
    // The run past the pad has three lanes. They are one plain strip of road laid over the path, with a painted line
    // between each lane and the next, so that what stands on a lane is the brightest thing on it
    const strip = lambert(0x4a4e58);
    const half = RUN.lane * 1.5;
    // It lies just over the bars of the days to come, which wait under it until the run is over
    const outer = (a: number, b: number, at: number) => {
      this.slab(a, b, at - half, at + half, 0.046, strip);
      for (const dz of [-RUN.lane / 2, RUN.lane / 2]) this.slab(a, b, at + dz - 0.045, at + dz + 0.045, 0.049, yellow);
    };
    this.lap = this.sideLanes;
    outer(this.end + RUN.from, to, 0);
    this.lap = null;
    this.sideLanes.position.z = mid;
    this.sideLanes.visible = false;
    this.scene.add(this.sideLanes);
    this.lapPath = (a, b) => {
      this.slab(a, b, mid - PATH_W, mid, 0.012, white);
      this.slab(a, b, mid, mid + PATH_W, 0.012, yellow);
      this.slab(a, b, mid - PATH_W - E, mid - PATH_W, 0.014, edge);
      this.slab(a, b, mid + PATH_W, mid + PATH_W + E, 0.014, edge);
      outer(a, b, mid);
    };

    // Two fine lines along the path mark 15,000: a bar that reaches past them is a day over the goal
    const goal = lambert(0x9a7400);
    for (const dz of [-0.14, 0.14]) this.slab(FORK.to, m0, LANE + dz - 0.02, LANE + dz + 0.02, 0.009, goal);
    // Every tenth day has a low marker standing between the two paths, so the days can be counted from either
    const stand = lambert(INK);
    for (let d = 10; d <= today; d += 10) {
      const at = dayX(d);
      if (at < FORK.to + 1 || at > m0 - 1) continue;
      const label = this.lettering(String(d), "#f6c21c", "#1b1c22");
      const h = 0.44;
      const w = h * label.aspect;
      this.box(0.05, h + 0.06, w + 0.06, stand, at, 0.2 + h / 2, LANE / 2).castShadow = true;
      for (const dz of [-w / 2 + 0.05, w / 2 - 0.05]) this.box(0.04, 0.2, 0.04, stand, at, 0.1, LANE / 2 + dz);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), label.mat);
      face.rotation.y = -Math.PI / 2;
      face.position.set(at - 0.027, 0.2 + h / 2, LANE / 2);
      this.add(face);
    }

    // One raised bar across it per day: the longer the bar, the more steps that day
    const last = Math.min(YEAR_DAYS, today + 58); // as far as the street is built once; past that it repeats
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
      // Most days land between 15,000 and 18,000, so the scale opens out there to tell them apart
      const r = s !== undefined ? 0.14 + 0.44 * clamp((s - GOAL) / 8500, 0, 1) ** 0.6 : d <= today ? 0.14 : 0.07;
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
        exitTop: 0,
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
      // How close he can come before the top of the board would slide under the header
      const tan = Math.tan((this.fov * Math.PI) / 360);
      b.exitTop = Math.max(
        ...[this.rigWalk, this.rigRest].map((r) => {
          const up = Math.atan(tan * 0.8) - Math.atan2(r.cy - r.ty, r.back + r.ahead);
          return (bottom + h + 0.1 - r.cy) / Math.tan(Math.max(0.03, up)) - r.back;
        }),
      );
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
    const build = (xa: number, xb: number, gap?: [number, number]) => {
    for (const [ri, row] of rows.entries()) {
      for (let x = xa; x < xb; ) {
        const w = Math.round(lerp(row.w[0], row.w[1], rnd()) / 2.2) * 2.2;
        const h = Math.round(lerp(row.h[0], row.h[1], rnd()) / 2.6) * 2.6;
        if (x + w > xb) break;
        const left = row.z < 0;
        const skip =
          (left ? open(x + w / 2) : x + w > CROSSING.from - 1 && x < CROSSING.to + 1) || (!!gap && !left && x + w > gap[0] && x < gap[1]);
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
    };
    build(-45, this.lapFrom);

    // Street trees: on the far verge, and along the right of the footpath, so he walks up an avenue
    const soil = lambert(0x5a4636);
    // Three of each kind are sculpted; each tree in the street is one of them, turned and scaled a little
    const grown = new Map<number, THREE.BufferGeometry>();
    const grow = (kind: number, x: number, z: number) => {
      const j = rnd();
      const k = kind === 0 ? rnd() : j * 7.3;
      const variant = kind * 3 + Math.floor(j * 3);
      let geo = grown.get(variant);
      if (!geo) {
        geo = tree(kind, 1 + Math.floor(j * 3));
        grown.set(variant, geo);
      }
      const m = new THREE.Mesh(geo, this.voxMat);
      m.position.set(x, 0, z);
      m.rotation.y = Math.floor(k * 4) * (Math.PI / 2);
      m.scale.setScalar(0.92 + ((k * 13) % 1) * 0.2);
      m.castShadow = true;
      this.add(m);
    };
    const kinds = { verge: [0, 2, 3, 1, 0, 2, 4], footpath: [0, 1, 0, 5, 3, 1, 4, 2] };
    const avenue = (xa: number, xb: number, gap?: [number, number]) => {
    for (const z of [KERB - 7.7, PAVE - 1.1]) {
      for (let x = xa + (z < 0 ? 0 : 6); x < xb; ) {
        const list = z < 0 ? kinds.verge : kinds.footpath;
        const kind = list[Math.floor(rnd() * list.length)];
        // No tree stands in front of, or under, a billboard on that side
        const boarded = z > 0 && signs.some((s) => s.side > 0 && x > s.x - 7.5 && x < s.x + (s.lane === 1 || s.far ? 6.5 : 2.5));
        const cleared = !!gap && z > 0 && x > gap[0] - 2 && x < gap[1] + 2; // nothing between him and a landmark
        if (!boarded && !cleared && (z < 0 || x < CROSSING.from - 2 || x > CROSSING.to + 2)) {
          if (z > 0 && kind !== 5) this.slab(x - 0.7, x + 0.7, z - 0.7, z + 0.7, 0.004, soil);
          grow(kind, x, z);
        }
        x += 6 + rnd() * 6;
      }
    }
    };
    avenue(20, this.lapFrom - 4);
    this.lapCity = (a, b, gap) => {
      build(a, b, gap);
      avenue(a + 2, b - 3, gap);
    };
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
    const benches = (xa: number, xb: number) => {
    for (let x = xa; x < xb; x += 19) {
      if (x > CROSSING.from - 3 && x < CROSSING.to + 4) continue;
      const z = PAVE + 1.3;
      this.box(1.7, 0.07, 0.46, wood, x, 0.46, z).castShadow = true;
      this.box(1.7, 0.4, 0.07, wood, x, 0.78, z + 0.22).castShadow = true;
      for (const dx of [-0.7, 0.7]) this.box(0.07, 0.46, 0.4, metal, x + dx, 0.23, z);
      this.box(0.5, 0.85, 0.5, bin, x + 1.7, 0.425, z).castShadow = true;
      this.box(0.56, 0.1, 0.56, lid, x + 1.7, 0.9, z);
    }
    };
    benches(13, this.lapFrom - 3);
    this.lapBenches = benches;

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
      if (x > this.end + 190 - CLOUD_SPAN) this.tailClouds.push({ g, x });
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

  /**
   * A vehicle facing +x. It is drawn in code at first; where Kenney's car kit has one like it, that takes its place
   * once it has loaded, sized to the same width (his are toys: shorter for their width than ours). The lamps stay
   * ours, moved to the ends of whichever body it has, because at night they are what is seen.
   */
  private makeCar(kind: CarKind, color: number, upper = color) {
    const car = new THREE.Group();
    const { len, wid, body } = CAR_SPECS[kind];
    const base = CAR_BASE;
    const part = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z = 0) => this.box(w, h, d, m, x, y, z, car);
    const shell = new THREE.Mesh(carBody(kind, color, upper), this.voxMat);
    shell.castShadow = true;
    car.add(shell);
    const tail = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
    const ty = base + body * 0.6;
    const lz = wid / 2 - 0.29;
    const rear = -len / 2 - 0.02;
    const back: THREE.Mesh[] = [];
    const ahead: THREE.Mesh[] = [];
    for (const z of [-lz, lz]) back.push(part(0.06, 0.2, 0.46, tail, rear, ty, z));
    if (kind === "sedan") {
      // The outline his thesis read
      for (const z of [-lz, lz]) back.push(part(0.06, 0.07, 0.16, tail, rear, ty - 0.16, z * 1.25));
      back.push(part(0.06, 0.05, 0.7, tail, rear, ty + 0.09));
    }
    const plate = part(0.05, 0.12, 0.42, lambert(WHITE), rear - 0.01, base + 0.12);
    const front = new THREE.MeshBasicMaterial({ color: 0xfff1c2 });
    for (const z of [-lz, lz]) ahead.push(part(0.06, 0.15, 0.38, front, len / 2 + 0.02, ty - 0.04, z));
    const model = KENNEY_CARS[kind];
    if (model) {
      void placed(`kenney-car/${model}.glb`, { size: wid, axis: "z", turn: Math.PI / 2 }).then((m) => {
        if (!m) return;
        shell.visible = plate.visible = false;
        // Measured before it joins the car, so the box is in the car's own terms wherever the car is
        const box = new THREE.Box3().setFromObject(m);
        car.add(m);
        // Lamps a little under halfway up his body, the same way in from its sides as on ours
        const lift = box.max.y * 0.42 - ty;
        for (const b of back) b.position.set(box.min.x - 0.02, b.position.y + lift, b.position.z);
        for (const a of ahead) a.position.set(box.max.x + 0.02, a.position.y + lift, a.position.z);
      });
    }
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
    const lamps = (from: number, to: number) => {
    for (let at = from; at < to; at += 14) {
      const x = clear(at);
      if (x > CROSSING.from - 1 && x < CROSSING.to + 1) continue;
      this.box(0.26, 0.3, 0.26, pole, x, 0.15, z);
      this.box(0.12, 5, 0.12, pole, x, 2.5, z).castShadow = true;
      this.box(0.1, 0.1, 0.9, pole, x, 4.95, z + 0.4);
      this.box(0.5, 0.12, 0.34, this.lampHead, x, 4.86, z + 0.8);
    }
    };
    lamps(-19, this.lapFrom - 3);
    this.lapLamps = lamps;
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

  /**
   * Past the end the street goes on for as long as he does: one stretch of it, built once and laid down twice,
   * end to end, and moved along under him. Each lap has a gap in the buildings on his right for a landmark.
   */
  private buildLap() {
    const a = this.lapFrom;
    const b = a + LAP;
    const gap: [number, number] = [a + MARK.from, a + MARK.to];
    const g = new THREE.Group();
    this.lap = g;
    this.lapGround(a, b);
    this.lapPath(a, b);
    this.lapCity(a, b, gap);
    this.lapBenches(a + 9, b - 4);
    this.lapLamps(a + 4, b - 3);
    this.lap = null;
    const twin = g.clone();
    this.scene.add(g, twin);
    this.laps = [g, twin];
    this.marks = buildLandmarks({ half: (MARK.to - MARK.from) / 2, z0: PAVE + 2.6, far: 60, voxMat: this.voxMat });
    for (const m of this.marks) {
      m.visible = false;
      this.scene.add(m);
    }
  }

  /**
   * What stands on the lanes of the run. There are three things and they look nothing alike: a row of orange
   * cones, low and bright, which he jumps; a road-closed barrier, a dark slab taller than he can jump with a
   * red and white board across it, which he goes round; and a height bar, yellow and black on two thin posts with
   * nothing under it, hung too high to jump and too low to run under, which he rolls under.
   */
  private buildRunProps() {
    const orange = lambert(0xff6a13);
    const band = lambert(0xfbfcfc);
    const dark = lambert(0x1b1e23);
    const foot = lambert(0x0f1114);
    const board = lambert(0xffffff, {
      map: this.canvasTexture(32, (c) => {
        c.fillStyle = "#fbfcfc";
        c.fillRect(0, 0, 32, 32);
        c.fillStyle = "#d8232a";
        for (let i = -32; i < 64; i += 16) {
          c.beginPath();
          c.moveTo(i, 32);
          c.lineTo(i + 8, 32);
          c.lineTo(i + 40, 0);
          c.lineTo(i + 32, 0);
          c.fill();
        }
      }),
    });
    const hazard = lambert(0xffffff, {
      map: this.canvasTexture(32, (c) => {
        c.fillStyle = "#f6c21c";
        c.fillRect(0, 0, 32, 32);
        c.fillStyle = "#14171a";
        for (let i = 0; i < 32; i += 8) c.fillRect(i, 0, 4, 32);
      }),
    });
    const post = lambert(0x9aa0a8);
    const make: Record<Kind, (g: THREE.Group) => void> = {
      cones: (g) => {
        // Kenney's construction cones once they have loaded, and ours until then
        const own = new THREE.Group();
        g.add(own);
        for (const dz of [-0.5, 0, 0.5]) {
          this.box(0.36, 0.06, 0.36, orange, 0, 0.03, dz, own);
          this.box(0.24, 0.2, 0.24, orange, 0, 0.16, dz, own);
          this.box(0.17, 0.12, 0.17, band, 0, 0.32, dz, own);
          this.box(0.11, 0.14, 0.11, orange, 0, 0.45, dz, own);
          swapIn(g, [own], "kenney-roads/construction-cone.glb", { size: 0.56, axis: "y" }, { x: 0, y: 0, z: dz });
        }
      },
      barrier: (g) => {
        this.box(0.2, 1.62, 1.52, dark, 0, 0.87, 0, g);
        for (const dz of [-0.62, 0.62]) this.box(0.72, 0.08, 0.22, foot, 0, 0.04, dz, g);
        // The board faces the way he comes from
        this.box(0.05, 0.62, 1.36, board, -0.12, 1.22, 0, g);
        this.box(0.24, 0.07, 1.56, foot, 0, 1.7, 0, g);
      },
      bar: (g) => {
        for (const dz of [-0.84, 0.84]) {
          this.box(0.09, BAR + 0.3, 0.09, post, 0, (BAR + 0.3) / 2, dz, g);
          this.box(0.5, 0.06, 0.2, foot, 0, 0.03, dz, g);
        }
        this.box(0.12, 0.2, 1.78, hazard, 0, BAR + 0.1, 0, g);
      },
    };
    for (const kind of KINDS) {
      for (let i = 0; i < 16; i++) {
        const g = new THREE.Group();
        make[kind](g);
        g.traverse((o) => {
          o.castShadow = true;
        });
        g.visible = false;
        this.scene.add(g);
        this.props[kind].push(g);
      }
    }
  }

  /** The rows of things on the lanes of the run, or none when it is not on. The list is added to as he goes. */
  setCourse(rows: Row[] | null) {
    this.course = rows;
    this.rowLo = 0;
    this.knocked = null;
  }

  /**
   * Jumping, landing, rolling and hopping across, laid over a figure's stride as motion clips.
   * delay: how many seconds behind him this one does it (the team jump a beat after him, one after another).
   */
  private moves(fig: Figure, f: Frame, now: number, delay = 0, hops = false) {
    const jt = (now - f.jumpAt) / 1000 - delay;
    const rt = (now - f.rollAt) / 1000 - delay;
    const kt = (now - f.floorAt) / 1000 - delay;
    if (kt >= 0) {
      // Knocked off his feet: thrown back from the edge and down flat. On the run there he stays. On the walk he
      // lies there a moment, settling into how he will push himself up, then gets up and walks on
      const { down, still, up } = FALL;
      const g = (kt - down - still) / up;
      if (f.game || g < 0) {
        fig.act("knockdown", Math.min(1, kt / down), smooth(0, 0.06, kt));
        if (!f.game) fig.act("getUp", 0, smooth(down, down + still, kt));
      } else fig.act("getUp", g, 1 - smooth(0.85, 1, g));
      return;
    }
    if (f.rollAt > f.jumpAt && rt >= 0 && rt < RUN.roll) {
      // Down onto his hands, over his shoulder and up again, eased in and out of his stride
      const p = rt / RUN.roll;
      fig.act("roll", rollClip(p), smooth(0, 0.05, p) * (1 - smooth(0.82, 1, p)));
    } else if (jt >= 0 && jt < RUN.jump) {
      // Off the ground he tucks his knees up, then reaches down for the landing
      const a = jt / RUN.jump;
      fig.act("jumpStart", 0.07 + 0.53 * a, smooth(0, 0.1, a));
      fig.act("jumpLand", 0, smooth(0.62, 1, a));
    } else if (jt >= RUN.jump && jt < RUN.jump + LAND) {
      // He lands into a crouch, and runs on out of it. On the run there is no time for a deep one
      const l = (jt - RUN.jump) / LAND;
      fig.act("jumpLand", 0.32 * l, (1 - smooth(0.35, 1, l)) * (1 - 0.35 * f.game));
    }
    if (hops && !this.opts.reducedMotion) {
      // Across a lane he gathers his legs under him, as in a small jump
      const ht = (now - f.hopAt) / (f.hopFor * 1000);
      if (ht > 0 && ht < 1) fig.act("jumpStart", 0.2, 0.55 * Math.sin(Math.PI * ht));
    }
    const st = (now - f.staggerAt) / 1000 - delay;
    if (st >= 0 && st < RUN.stagger) {
      // Into the edge: his head and chest snap back, and his arms go out to catch his balance until he has it again
      fig.act("flinch", Math.min(1, st / 0.4), 1 - smooth(0.3, 0.55, st));
      fig.act("jumpStart", 0.3, 0.9 * smooth(0.02, 0.1, st) * (1 - smooth(0.45, RUN.stagger, st)), true);
    }
  }

  /**
   * How he is thrown about by running into the edge, t seconds after: a step sideways into it and back off it,
   * and a wobble from side to side that dies away. Each is 0 when he is steady.
   */
  private stagger(f: Frame, now: number) {
    const t = (now - f.staggerAt) / 1000;
    if (this.opts.reducedMotion || t < 0 || t >= RUN.stagger || now >= f.floorAt) return { side: 0, lean: 0, twist: 0 };
    const d = f.staggerDir;
    return {
      side: d * 0.22 * (t < 0.07 ? smooth(0, 0.07, t) : 1 - smooth(0.07, 0.4, t)),
      lean: d * 0.36 * Math.exp(-3.4 * t) * Math.cos(10.5 * t) * smooth(0, 0.04, t),
      twist: -d * 0.3 * Math.exp(-5 * t) * Math.sin(9 * t),
    };
  }

  /** He ran into the thing in this row and lane: cones go over, a barrier rocks and stays up. */
  knock(d: number, lane: number, low: boolean, now: number) {
    this.knocked = { d, lane, at: now, low };
  }

  /**
   * He has been put somewhere else in one go: nothing should read that as a stride, or as turning back. Wherever
   * he has been put, he starts there facing up the street.
   */
  skip() {
    this.phase = null;
    this.back = this.backTo = this.turning = 0;
  }

  /** The landmark he is running past on the bonus run, if any. */
  markNear(x: number) {
    const i = this.marks.findIndex((m) => m.visible && Math.abs(m.position.x - x) < 48);
    return i < 0 ? null : LANDMARKS[i];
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
    // Its round cage, with the blades showing through the front
    const round = (r: number, depth: number, mat: THREE.Material, at: number) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, depth, 16), mat);
      m.rotation.z = Math.PI / 2;
      m.position.set(at, 1.34, fz);
      this.into!.add(m);
      return m;
    };
    round(0.36, 0.13, dark, dx - 0.26).castShadow = true;
    round(0.31, 0.02, lambert(0xaab0ba), dx - 0.33);
    const blade = lambert(0x3a3f4a);
    for (let i = 0; i < 3; i++) {
      const b = this.box(0.012, 0.56, 0.13, blade, dx - 0.344, 1.34, fz);
      b.rotation.x = (i * Math.PI) / 3 + 0.3;
    }
    round(0.075, 0.03, dark, dx - 0.35);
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
    this.windT += dt * (0.4 + 1.2 * g) * (1 + 1.3 * this.rush);
    const cam = this.camera.position;
    this.streaks.forEach((s, i) => {
      const u = (s.p + this.windT * s.v) % 1;
      // Each one grows as it comes and is at full length as it goes by
      const len = s.len * g * Math.min(1, u * 2.5);
      // On the run they keep to the footpath either side: nothing white crosses the lanes
      this.v.set(cam.x + lerp(17, -3, u), Math.max(0.2, cam.y + s.y), cam.z + s.z + Math.sign(s.z) * 1.9 * this.gameOn);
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
      const radar = { x, group, right: i > 0, peak: -1, ctx: cv.getContext("2d")!, tex, shown: -1, flash, light, at: -1e9 };
      this.radars.push(radar);
      this.drawRadar(radar, -1);
    });
  }

  private drawRadar(r: (typeof this.radars)[number], kmh: number) {
    r.shown = kmh;
    const c = r.ctx;
    const over = kmh > SPEED_LIMIT;
    c.fillStyle = "#101010";
    c.fillRect(0, 0, 64, 64);
    r.tex.needsUpdate = true;
    if (kmh < 0) {
      // Nothing in range: two dim bars
      c.fillStyle = "#1f3a26";
      c.fillRect(19, 18, 10, 4);
      c.fillRect(35, 18, 10, 4);
      return;
    }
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

    const barista = new Figure({ top: 0x2b2b33, sleeves: "short", bottom: 0x3a3f4a, legs: "long", shoes: 0x1d1d22, cap: 0xc8452f }, this.voxMat);
    barista.pose(0, 0, STEP / 2);
    barista.root.position.set(0.85, 0, 0.1);
    barista.root.rotation.y = Math.PI;
    g.add(barista.root);
  }

  /** Someone out with a dog, going his way at an ordinary pace. The dog has opinions about being passed. */
  private buildDogWalker() {
    if (DOG_X > this.end - 30) return;
    const group = new THREE.Group();
    const fig = new Figure({ top: 0xd9a441, sleeves: "long", bottom: 0x3a4a6b, legs: "long", shoes: 0xe9e6dc }, this.voxMat);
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
      // It reads him over the last stretch before it and holds the fastest it saw; until then it is dark
      if (d > 18 || d < -40) r.peak = -1;
      else if (d > 0.5) r.peak = Math.max(r.peak, kmh);
      const show = this.opts.reducedMotion ? -1 : r.peak;
      if (show !== r.shown) this.drawRadar(r, show);
      if (prev < r.x && x >= r.x && r.peak > SPEED_LIMIT) r.at = this.flashAt = now;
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
      const u = still ? i / 3 : (this.worldNow * 0.0006 + i / 3) % 1;
      m.position.y = 1.5 + u * 0.55;
      m.scale.setScalar(1 - u * 0.7);
    });

    const w = this.walker;
    if (w) {
      if (Math.abs(x - w.x) > 90) w.x = DOG_X;
      else if (!still) w.x += 1.3 * this.pace * f.dt;
      w.group.visible = Math.abs(x - w.x) < 95;
      w.group.position.x = w.x;
      w.fig.pose(still ? 0.6 : this.worldNow * 0.0062, 1, STEP / 2);
      w.tail.rotation.x = still ? 0.3 : Math.sin(this.worldNow * 0.02) * 0.6;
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
    this.slowPass.uniforms.aspect.value = width / height;

    this.narrow = width < 640;
    const aspect = width / height;
    this.overhead = this.narrow || aspect < 1.3;
    // The camera follows straight behind him and looks straight up the path. Tall screens sit closer and higher.
    const t = clamp((aspect - 0.62) / (1.35 - 0.62), 0, 1);
    this.fov = lerp(58, 40, t);
    this.camera.fov = this.fov + 9 * this.gust + 7 * this.rush;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.halfView = Math.tan((this.camera.fov * Math.PI) / 360) * aspect;
    this.rigWalk = { back: lerp(8.5, 10.5, t), cy: lerp(4.7, 4.3, t), ahead: lerp(5, 7, t), ty: lerp(1.3, 1.6, t) };
    // Standing at either end, it sits a little lower and looks more level.
    this.rigRest = { ...this.rigWalk, cy: this.rigWalk.cy - 0.8, ty: this.rigWalk.ty + 0.4 };
    for (const b of this.boards) if (b) this.layoutBoard(b);
    // The speed signs stand out to the right where there is room, and left of the career road on a narrow screen
    for (const r of this.radars) {
      const z = this.overhead ? -2.05 : r.right ? LANE + 1.45 : 4.6;
      r.group.position.z = z;
      r.light.position.z = z > 0 ? -0.6 : 0.6;
    }
  }

  update(f: Frame) {
    const { x, now, walk } = f;
    const { rig, camera } = this;
    const atEnd = x >= this.end - 0.02 && x <= this.end + 0.05;
    const prev = this.x;
    this.vel = f.dt > 0 ? clamp((x - prev) / f.dt, -80, 80) : 0;
    this.x = x;

    // The camera sits in close at the start and at the pad, and draws back again if he runs on past it
    const k = smooth(0.6, 3.2, x) * (1 - smooth(this.end - 3.4, this.end - 0.4, x) * (1 - smooth(this.end + 0.4, this.end + 4, x)));
    rig.back = lerp(this.rigRest.back, this.rigWalk.back, k);
    rig.cy = lerp(this.rigRest.cy, this.rigWalk.cy, k);
    rig.ty = lerp(this.rigRest.ty, this.rigWalk.ty, k);
    rig.ahead = this.rigWalk.ahead;

    // He keeps to the career road unless asked across; the camera follows a moment behind, so you see him step over
    // Running on past the pad, he steps off it to the left and round the desk
    const round = smooth(this.end + 0.15, this.end + 1, x) * (1 - smooth(this.end + 2.4, this.end + 3.6, x));
    const z = lerp(careerZ(x, this.end), yellowZ(x, this.end), f.lane) - 1.15 * round + f.side;

    // Past the end the repeating stretch is laid under him, with the next landmark ahead
    const lapNo = Math.max(0, Math.floor((x - 30 - this.lapFrom) / LAP));
    this.laps[0].position.x = lapNo * LAP;
    this.laps[1].position.x = (lapNo + 1) * LAP;
    this.marks.forEach((m, j) => {
      const at = lapNo + ((((j - lapNo) % 3) + 3) % 3);
      m.visible = at <= lapNo + 1 && x > this.end - 40;
      m.position.x = this.lapFrom + at * LAP + (MARK.from + MARK.to) / 2;
    });
    // Coming up to a landmark the camera turns to take it in, and he looks across at it
    let see = 0;
    if (!this.opts.reducedMotion) {
      for (const m of this.marks) {
        const d = m.position.x - x;
        if (m.visible) see = Math.max(see, smooth(52, 30, d) * (1 - smooth(-2, -14, d)));
      }
    }
    this.see += (see - this.see) * Math.min(1, f.dt * 2.2);
    this.slowTime(f);
    // On the run the two outer lanes slide out from under the path, and what is on the lanes is set out ahead
    this.lanesOut += (f.game - this.lanesOut) * Math.min(1, f.dt * 5);
    this.sideLanes.visible = this.lanesOut > 0.01;
    this.sideLanes.scale.z = Math.max(0.001, this.lanesOut * this.lanesOut * (3 - 2 * this.lanesOut));
    this.gameOn = this.lanesOut;
    const used: Record<Kind, number> = { cones: 0, barrier: 0, bar: 0 };
    if (this.course) {
      const rows = this.course;
      const d = x - this.end;
      const hitAt = this.knocked;
      while (this.rowLo < rows.length && rows[this.rowLo].d < d - 14) this.rowLo++;
      const ahead = aheadAt(d);
      for (let i = this.rowLo; i < rows.length && rows[i].d < d + ahead; i++) {
        // Each one comes up out of the road as it comes into view, so the far end of the lanes is never a crowd
        const up = smooth(ahead, ahead - 9, rows[i].d - d);
        for (let lane = 0; lane < 3; lane++) {
          const kind = rows[i].kinds[lane];
          const g = kind ? this.props[kind][used[kind]] : null;
          if (!kind || !g) continue;
          used[kind]++;
          g.visible = true;
          g.position.set(this.end + rows[i].d, 0, LANE / 2 + (lane - 1) * RUN.lane);
          g.scale.set(1, Math.max(0.001, up), 1);
          let tip = 0;
          if (hitAt && hitAt.d === rows[i].d && hitAt.lane === lane) {
            const t = (now - hitAt.at) / 1000;
            // Cones go over the way he was going; a barrier takes the knock, rocks and settles
            tip = hitAt.low ? -1.5 * smooth(0, 0.22, t) : -0.2 * Math.exp(-t * 5) * Math.cos(t * 16) * smooth(0, 0.05, t);
          }
          g.rotation.z = tip;
        }
      }
    }
    for (const kind of KINDS) for (let i = used[kind]; i < this.props[kind].length; i++) this.props[kind][i].visible = false;
    for (const c of this.tailClouds) c.g.position.x = c.x + Math.max(0, Math.ceil((x - 60 - c.x) / CLOUD_SPAN)) * CLOUD_SPAN;
    const first = this.phase === null;
    // On the run it stays over the middle lane, so all three are in view whichever he is on
    const camTo = z - 0.85 * f.side;
    this.camZ = first ? camTo : this.camZ + (camTo - this.camZ) * (1 - Math.exp(-f.dt * 7));
    const camZ = this.camZ;
    const side = first || f.dt <= 0 ? 0 : (z - this.z) / f.dt;
    this.turn += (clamp(-side * 0.3, -0.7, 0.7) - this.turn) * Math.min(1, f.dt * 12);
    this.z = z;
    this.lane = f.lane;
    // Running: the view opens out and wind streaks past
    const gust = f.run;
    // and the faster the run gets, the wider the view and the harder the wind
    const rush = this.course && f.game > 0.5 ? rushAt(x - this.end) : 0;
    this.rush += (rush - this.rush) * Math.min(1, f.dt * 2);
    if (Math.abs(gust - this.gust) > 0.002 || Math.abs(this.rush - this.rushWas) > 0.002) {
      this.gust = gust;
      this.rushWas = this.rush;
      camera.fov = this.fov + 9 * this.gust + 7 * this.rush;
      camera.updateProjectionMatrix();
      // The fog draws back too, so what is coming can be seen in time
      const fog = this.scene.fog as THREE.Fog;
      fog.near = 30 + 25 * this.rush;
      fog.far = 115 + 60 * this.rush;
      this.halfView = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    }
    // The camera has weight: it starts close behind him and draws back as the page opens, and at speed he pulls
    // ahead of it, so it settles back in when he slows
    if (this.born < 0) this.born = now;
    const still = this.opts.reducedMotion;
    const open = still ? 0 : 1 - smooth(0, 1700, now - this.born);
    this.velS += (this.vel - this.velS) * Math.min(1, f.dt * 4);
    const lag = still ? 0 : clamp(this.velS * 0.07, -1, 2.6);
    // For a landmark the camera swings round behind him to look across at it. A wide screen also puts him off
    // to one side; a narrow one has no room for that, so there it swings further and he stays in the middle
    const wide = clamp((this.halfView - 0.3) / 0.25, 0, 1);
    const swing = this.see * lerp(0.62, 0.3, wide);
    const pan = this.see * wide;
    camera.position.set(
      x - rig.back * Math.cos(swing) - lag + 3.2 * open,
      rig.cy - 0.35 * this.gust - 1.1 * open,
      camZ - rig.back * Math.sin(swing) - 2 * pan,
    );
    camera.lookAt(x + rig.ahead * Math.cos(swing) - lag * 0.4, rig.ty + 0.8 * this.see, camZ + rig.ahead * Math.sin(swing) + 6.5 * pan);
    camera.updateMatrixWorld();
    this.blow(f.dt);

    // A low sun from behind him over the road: the back we see is bright, and long shadows fall ahead across the footpath
    this.sun.position.set(x + 8 - 30, 21, 1 - 33);
    this.sun.target.position.set(x + 8, 0, 1);

    // The page opens just before sunrise, with light enough to read by, and is in full morning a little way up the
    // street. On the run past the pad the day goes round, quickly, as he goes
    const ran = x - this.end - RUN.start;
    this.setNight(ran > 0 ? NIGHT.run * nightAt(ran) : NIGHT.first * (1 - smooth(NIGHT.out0, NIGHT.out1, x)));

    // A board he has passed takes its words with it: beside the path it drops into the ground, over the path it lifts away
    for (const b of this.boards) {
      if (!b) continue;
      const d = b.sign.x - x;
      let sink: number;
      if (this.overhead) {
        // Only the boards over the path he is on are up, and one lifts away before it is wider than the frame
        if (d < 24 && d > -3) b.exit = Math.max(-1.4, (Math.abs(b.cz - camZ) + b.w / 2 + 0.15) / this.halfView - this.rigWalk.back);
        sink = Math.max(smooth(b.exit + 1.2, b.exit, d), smooth(0.15, 0.85, Math.abs(f.lane - b.sign.lane)));
        // The first board would hang behind the opening words, so it comes down as he sets off and they clear
        if (b === this.boards[0]) sink = Math.max(sink, 1 - smooth(0.6, 2.4, x));
      } else {
        // Beside the path a board drops flat on its back as he passes, like a target he has knocked over, so nothing
        // he has read stands between him and the camera. It goes while it is still whole in the frame: a tall one
        // before its top reaches the header, and one across the other path before its far edge reaches the side.
        if (d < 24 && d > -4) {
          const reach = Math.abs(b.cz - camZ) + b.w / 2 + 0.25;
          b.exit = Math.max(0.6, b.exitTop, reach / (this.halfView * 0.95) - rig.back);
        }
        sink = smooth(b.exit, b.exit - 2.4, d);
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
    // Going back down the street he turns round and walks that way, rather than walking backwards. Stopping, he
    // stays facing the way he was going: he turns back up the street only when he walks up it again
    const dx = this.phase === null ? 0 : x - this.lastX;
    // He turns only once he has really gone the other way, not for a flicker of the scroll
    if (Math.abs(dx) > 0.003) {
      const way = dx < 0 ? 1 : 0;
      if (way === this.backTo) this.turning = 0;
      else if ((this.turning += Math.abs(dx)) > 0.4) {
        this.backTo = way;
        this.turning = 0;
      }
    }
    this.back += (this.backTo - this.back) * Math.min(1, f.dt * 9);
    const facing = this.back > 0.5 ? -1 : 1;
    this.phase =
      this.phase === null
        ? (Math.PI * (x - (dayX(1) - STEP / 2))) / STEP
        : this.phase + (Math.PI * dx * facing) / lerp(2.4, 6.5, f.run);
    this.lastX = x;
    const phi = this.phase + this.endPhase;
    const hop = (delay: number) => {
      const t = (now - f.jumpAt) / 1000 - delay;
      return t > 0 && t < RUN.jump ? Math.sin((Math.PI * t) / RUN.jump) * 0.42 * (1 + 0.6 * f.game) : 0;
    };
    const dip = smooth(CROSSING.from - 0.1, CROSSING.from + 0.25, x) * (1 - smooth(CROSSING.to - 0.25, CROSSING.to + 0.1, x));
    const ground = ROAD_Y * dip + PAD_H * smooth(this.end - 0.75, this.end - 0.55, x) * (1 - smooth(this.end + 0.2, this.end + 0.7, x));

    this.me.pose(phi, walk, STEP / 2, f.run);
    this.moves(this.me, f, now, 0, true);
    // He looks at the billboard he is reading: across at one beside the path, up at one that spans it
    const board = f.readAt >= 0 ? this.boards[f.readAt] : null;
    const across = board && !this.overhead ? -Math.atan2(board.cz - this.z, Math.max(1, board.sign.x - x)) : 0;
    const turnBy = Math.min(1, f.dt * 6);
    this.gaze += ((clamp(across, -1.1, 1.1) * f.read - 0.75 * this.see) * (1 - this.back) - this.gaze) * turnBy;
    this.gazeUp += ((board && this.overhead ? 0.32 : 0) * f.read - this.gazeUp) * turnBy;
    this.me.look(this.gaze, this.gazeUp);
    // Changing lane or path is a hop across: off the ground, leaning into it, and a little give in the knees on landing
    const ht = this.opts.reducedMotion ? 2 : (now - f.hopAt) / (f.hopFor * 1000);
    const arc = ht > 0 && ht < 1 ? Math.sin(Math.PI * ht) : 0;
    const land = ht >= 1 && ht < 1.7 ? Math.sin((Math.PI * (ht - 1)) / 0.7) : 0;
    const up = hop(0) + 0.24 * arc;
    const reel = this.stagger(f, now);
    this.me.root.position.set(x, ground + up, z + reel.side);
    this.me.root.rotation.x = f.hopDir * 0.34 * arc + reel.lean;
    // Down: forward over something low, back off something tall
    this.me.root.rotation.z = -1.4 * f.down;
    this.me.root.scale.set(1 + 0.05 * land, 1 - 0.09 * land, 1 + 0.05 * land);
    // Each footfall kicks up a little dust behind him, and so does landing from a jump
    const foot = Math.floor(phi / Math.PI);
    const r = this.dustRnd;
    if (foot !== this.foot && walk > 0.5 && f.pace > 4 && up === 0) {
      const sd = foot % 2 ? 1 : -1;
      const big = 0.1 + 0.1 * f.run;
      this.puff(now, x - 0.2 * facing, ground + 0.07, z + sd * 0.13, (-1.6 - 2 * r()) * facing, 0.9 + r(), sd * (0.3 + r()), big);
      this.puff(now, x - 0.35 * facing, ground + 0.05, z + sd * 0.2, (-2.4 - 2 * r()) * facing, 0.5 + r(), sd * (0.8 + r()), big * 0.65);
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
    const about = this.back * this.back * (3 - 2 * this.back);
    // Knocked down off the edge, he is turned to face it, so that it throws him away from it; getting up on the
    // walk, he turns back to face up the street
    const kt = (now - f.floorAt) / 1000;
    const rising = f.game ? 0 : smooth(FALL.down + FALL.still, FALL.down + FALL.still + FALL.up, kt);
    const floored = kt >= 0 ? -f.staggerDir * 1.1 * smooth(0, 0.25, kt) * (1 - rising) : 0;
    this.me.root.rotation.y = this.turn * (1 - 2 * about) + Math.PI * about + reel.twist + floored;

    // The team waits for him at the sign where he took them on, walks with him, and stops at the crossing.
    const withMe = x > CREW.from && x < CREW.to;
    const near = x > CREW.from - 26 && x < CREW.to + 16;
    const cx = clamp(x, CREW.from, CREW.to);
    for (const c of this.crew) {
      const r = c.fig.root;
      r.visible = near;
      if (!near) continue;
      c.fig.pose(phi + c.k * 1.7, withMe ? walk : 0, STEP / 2, f.run);
      if (withMe) this.moves(c.fig, f, now, c.k * 0.09);
      const [dx, dz] = CREW_SPOTS[c.k - 1];
      r.position.set(cx + dx, withMe ? hop(c.k * 0.09) : 0, dz * (this.narrow ? 0.82 : 1));
      // When he turns to walk back they turn with him, one a beat after another
      c.back += ((withMe ? this.backTo : 0) - c.back) * Math.min(1, f.dt * (8.5 - c.k * 1.3));
      r.rotation.y = Math.PI * c.back * c.back * (3 - 2 * c.back);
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
        if (!this.opts.reducedMotion) c.rel = wrap(c.rel + (v * this.pace - this.vel) * f.dt);
        rel = this.convoy = c.rel;
        this.bang.visible = walking && !f.game && Math.abs(c.rel - PACE_AT) < 3 && x > NIGHT.traffic;
        this.bang.position.y = 2.7 + 0.09 * Math.sin(this.worldNow * 0.012);
      } else if (c.along) rel = this.convoy + c.rel;
      else if (!this.opts.reducedMotion) rel = c.rel = wrap(c.rel - (WALK_SPEED * 0.8 * this.pace + this.vel) * f.dt);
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

    for (const b of this.ibises) this.updateIbis(b, x, this.worldNow);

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
    for (const m of this.marks) (m.userData.night as ((n: number) => void) | undefined)?.(n);
  }

  /**
   * Reading a billboard slows the street: its clock runs at a fraction of his, the screen goes cold around the
   * board, and a ripple marks the moment it starts. Not on the run, and not with reduced motion.
   */
  private slowTime(f: Frame) {
    const want = f.game || this.opts.reducedMotion ? 0 : f.read;
    this.slow += (want - this.slow) * Math.min(1, f.dt * 4);
    if (this.slow < 0.002) this.slow = 0;
    this.worldNow += f.dt * 1000 * this.pace;
    if (want > 0.15 && !this.slowing) {
      this.slowing = true;
      this.ringAt = f.now;
    } else if (want < 0.05) this.slowing = false;

    const ring = (f.now - this.ringAt) / 900;
    const u = this.slowPass.uniforms;
    u.s.value = this.slow;
    u.ring.value = ring < 1 ? ring : -1;
    this.slowPass.enabled = this.slow > 0 || ring < 1;
    const board = f.readAt >= 0 ? this.boards[f.readAt] : null;
    if (board && this.slowPass.enabled) {
      this.v.setFromMatrixPosition(board.face.matrixWorld).project(this.camera);
      if (this.v.z < 1) (u.focus.value as THREE.Vector2).set(clamp((this.v.x + 1) / 2, 0, 1), clamp((this.v.y + 1) / 2, 0, 1));
    }
  }

  /** The share of its own pace the street keeps while time is slowed. */
  private get pace() {
    return 1 - READ.world * this.slow;
  }

  /** How far time has slowed at a billboard, 0 to 1, for the sound to follow. */
  get slowness() {
    return this.slow;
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
