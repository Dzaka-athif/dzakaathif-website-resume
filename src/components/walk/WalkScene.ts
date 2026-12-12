import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPixelatedPass } from "three/examples/jsm/postprocessing/RenderPixelatedPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { DitherShader } from "../pixelDither";
import { matte, type Matte } from "./toon";
import { Figure } from "./Figure";
import { loadMotion } from "./motion";
import type { Outfit } from "./voxelFigure";
import { LANDMARKS, buildLandmarks } from "./landmarks";
import { placed, swapIn } from "./models";
import { Kit, type Swap } from "./kit";
import { BAR, FALL, KINDS, LAP, LAP_AFTER, MARK, RUN, aheadAt, nightAt, rollClip, rushAt, type Kind, type Row } from "./run";
import { CAR_BASE, CAR_SPECS, carBody, type CarKind } from "./voxelProps";
import { BLOCKS, blockStart, READ, CREW, CROSSING, DAY_GAP, FORK, GOAL, KAMAY_DAY, LANE, MERGE, NIGHT, RADARS, SPEED_LIMIT, STEP, WALK_SPEED, YEAR_DAYS, careerZ, dayX, pathZ, signs, steps, yellowZ, type BlockId, type Sign } from "@/walk/data";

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
/**
 * Where the fronts of the buildings stand: across the road and verge on his left, and right at the back of the
 * footpath on his right, so the street is about 24 metres from wall to wall, as a real one is, and the buildings
 * frame the path instead of standing off across a plaza.
 */
const FACE_L = KERB - 8.7;
const FACE_R = PAVE + 0.4;

/* The city's kit: every piece it is built from, so they load together before the street is set out. */
const CITY = {
  modular: ["building-block", "building-steps-narrow-windows-round", "building-windows-sills-round", "building-windows-high-middle", "building-windows-high-top-round", "building-door-window", "building-window-door-window-round", "building-window-awnings", "building-window-large", "building-window-balcony", "building-windows-round", "building-windows-sills", "roof-gable"].map((n) => `city/modular/${n}.glb`),
  castle: ["tower-square-base", "tower-square-mid", "tower-square-mid-windows", "tower-square-top", "tower-square-top-roof-high"].map((n) => `city/castle/${n}.glb`),
  kaykit: [..."ABCDEFGH"].map((n) => `city/kaykit/building_${n}_withoutBase.gltf`).concat(["city/kaykit/bush.gltf"]),
  commercial: [..."abcdefghiklmn"].map((n) => `city/commercial/building-${n}.glb`)
    .concat([..."abcde"].map((n) => `city/commercial/building-skyscraper-${n}.glb`))
    .concat([..."abcdefghijklm"].map((n) => `city/commercial/low-detail-building-${n}.glb`), ["city/commercial/low-detail-building-wide-a.glb", "city/commercial/low-detail-building-wide-b.glb"]),
  nature: ["tree_oak", "tree_default", "tree_detailed", "tree_fat", "tree_plateau", "tree_cone", "tree_pineTallA", "tree_palmTall", "tree_palmDetailedTall"].map((n) => `city/nature/${n}.glb`),
};
/** After hours' painted terraces. */
const PASTELS = [0xf2b8a8, 0xa9d4bd, 0xf3dfa2, 0xa9c3e3, 0xe3b3cf, 0xf4efe6];
/** Chakra Labs' offices: white concrete, cool grey, pale stone. */
const CONCRETE = [0xe4e7ea, 0xb4c1cf, 0xd8ccb6, 0x9eadbf];
/** Each kind of tree's leaves. */
const LEAVES: Record<string, number> = {
  tree_oak: 0x5a9a3f, tree_default: 0x6aa84a, tree_detailed: 0x4f8f3a, tree_fat: 0x5f9f44, tree_plateau: 0x6d9e3c,
  tree_cone: 0x2f6b45, tree_pineTallA: 0x2b6040, tree_palmTall: 0x6fae48, tree_palmDetailedTall: 0x67a843,
};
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

const lambert = (color: number, extra: THREE.MeshToonMaterialParameters = {}) => matte(color, extra);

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

/**
 * People out on the footpath in each block, standing about in twos and threes: students with bags by the
 * university, a coffee crowd in Lyra, people in work clothes outside Chakra Labs, and gym clothes After hours.
 * at: metres into the block; the group stands near the shopfronts on his right.
 */
const LOCALS: Record<BlockId, { at: number; who: Outfit[] }[]> = {
  uni: [
    { at: 9, who: [
      { top: 0x7a3b5e, sleeves: "long", bottom: 0x2c3a5a, legs: "long", shoes: 0xe9e6dc, bag: 0x2f3a2a },
      { top: 0xd9c9a3, sleeves: "short", bottom: 0x3a3f4a, legs: "long", shoes: 0x45464d, bag: 0x8a3b2a },
    ] },
    { at: 30, who: [
      { top: 0x3b5e7a, sleeves: "long", bottom: 0x1d1d22, legs: "long", shoes: 0xe9e6dc, hood: true },
      { top: 0xe0b04a, sleeves: "short", bottom: 0x5a6070, legs: "shorts", shoes: 0x45464d, bag: 0x25252b },
      { top: 0xf2f2ee, sleeves: "short", bottom: 0x2c3a5a, legs: "long", shoes: 0x8a3b2a },
    ] },
  ],
  lyra: [
    { at: 14, who: [
      { top: 0x9a5a3a, sleeves: "long", bottom: 0x2c2c30, legs: "long", shoes: 0x25252b },
      { top: 0xeae2d0, sleeves: "short", bottom: 0x4a5a7a, legs: "long", shoes: 0xe9e6dc, cap: 0x4a5a7a },
    ] },
    { at: 50, who: [
      { top: 0x25252b, sleeves: "short", bottom: 0x8d9099, legs: "long", shoes: 0xe9e6dc },
      { top: 0xc8604a, sleeves: "long", bottom: 0x1d1d22, legs: "long", shoes: 0x45464d, bag: 0x6b4a34 },
    ] },
  ],
  chakra: [
    { at: 22, who: [
      { top: 0xf0f0f4, sleeves: "long", bottom: 0x2a2e38, legs: "long", shoes: 0x1d1d22, bag: 0x25252b },
      { top: 0x6f7c8f, sleeves: "long", bottom: 0x1d1d22, legs: "long", shoes: 0x45464d },
      { top: 0x2a2e38, sleeves: "long", bottom: 0x5a6070, legs: "long", shoes: 0xe9e6dc, hood: true },
    ] },
    { at: 104, who: [
      { top: 0x3a6a8f, sleeves: "long", bottom: 0x2a2e38, legs: "long", shoes: 0x1d1d22 },
      { top: 0xe8e4da, sleeves: "short", bottom: 0x3a3f4a, legs: "long", shoes: 0x45464d, bag: 0x3a3f4a },
    ] },
    { at: 176, who: [
      { top: 0x2a2e38, sleeves: "short", bottom: 0x8d9099, legs: "long", shoes: 0xe9e6dc },
      { top: 0x8f3a4a, sleeves: "long", bottom: 0x1d1d22, legs: "long", shoes: 0x1d1d22 },
    ] },
  ],
  after: [
    { at: 12, who: [
      { top: 0x1d1d22, sleeves: "none", bottom: 0x1d1d22, legs: "shorts", shoes: 0xe9e6dc },
      { top: 0x4a8f6a, sleeves: "short", bottom: 0x3a3f4a, legs: "shorts", shoes: 0x45464d, cap: 0x1d1d22 },
    ] },
    { at: 70, who: [
      { top: 0xe07a9a, sleeves: "short", bottom: 0x25252b, legs: "long", shoes: 0xe9e6dc },
      { top: 0xd9c9a3, sleeves: "long", bottom: 0x2c3a5a, legs: "long", shoes: 0x8a3b2a },
      { top: 0x25252b, sleeves: "short", bottom: 0x5a6070, legs: "long", shoes: 0x45464d },
    ] },
  ],
};

/** Where each of the team walks, relative to him: metres behind, metres to his right. */
const CREW_SPOTS = [
  [-0.5, -1.2],
  [-0.6, 1.15],
  [-1.5, -2.1],
  [-1.6, 2.0],
];

/* ------------------------------------------------------------------ */

/**
 * The light of the street, block by block. Each block has a grade of its own and the street crossfades between them
 * over the corner, so walking into the next block feels like stepping into another air: a warm early morning on
 * campus, clear bright daylight among Lyra's brick, a cool clean light round the glass of Chakra Labs, and the gold
 * of late afternoon for After hours. It is a split grade, as a painter would light it: the shadows always go cool
 * (lilac, blue, teal, violet) and only the lit side takes the block's warmth. high scales the lit tones, shadow is
 * added to the dark ones, sat is colour, dusk how far towards evening the sky is.
 */
type Tone = { high: [number, number, number]; shadow: [number, number, number]; sat: number; dusk: number };
const TONES: Record<BlockId | "street", Tone> = {
  uni: { high: [1.08, 1, 0.88], shadow: [0.05, 0.02, 0.09], sat: 1.05, dusk: 0 },
  lyra: { high: [1.03, 1.01, 0.97], shadow: [0, 0.02, 0.07], sat: 1.1, dusk: 0 },
  chakra: { high: [0.99, 1.01, 1.04], shadow: [0, 0.05, 0.06], sat: 1.02, dusk: 0 },
  after: { high: [1.1, 0.98, 0.86], shadow: [0.07, 0.01, 0.1], sat: 1.12, dusk: 0.26 },
  street: { high: [1, 1, 1], shadow: [0, 0, 0], sat: 1, dusk: 0 },
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    high: { value: new THREE.Vector3(1, 1, 1) },
    shadow: { value: new THREE.Vector3(0, 0, 0) },
    sat: { value: 1 },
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
    uniform vec3 high;
    uniform vec3 shadow;
    uniform float sat;
    varying vec2 vUv;
    void main() {
      vec4 t = texture2D(tDiffuse, vUv);
      float l = dot(t.rgb, vec3(0.299, 0.587, 0.114));
      vec3 c = mix(vec3(l), t.rgb, sat);
      c *= mix(vec3(1.0), high, smoothstep(0.3, 0.95, l));
      c += shadow * (1.0 - smoothstep(0.05, 0.6, l));
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), t.a);
    }
  `,
};

/** The layer the boards' faces are on as well as the street's, so they can be drawn again by themselves. */
const FACE_LAYER = 1;

/**
 * A board beside the path goes over a few metres before he is level with it (never before where "Walk for me" stops to
 * read it): falling (ms, gathering speed), lying there, then sinking away. Walking back past that point, it rises
 * out of the ground again.
 */
const TOPPLE = { ahead: 3, lie: 1100, sink: 900, rise: 1200 };

/**
 * The street is drawn at a few screen pixels to each of its own, which is the look, but it turns a board's words to
 * mush. So after it, the boards' faces are drawn again where they are, at the screen's full resolution: still the
 * board's own face on the board, at its angle and in its light, and still hidden behind whatever stands in front of
 * it, because the whole street goes down first as depth alone, at that resolution. The grade and the dither after
 * it then treat the words like everything else. Only while a board is up and ahead, and only where the street is
 * pixelated at all.
 */
class SharpFaces extends Pass {
  on = false;
  private depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });

  constructor(
    private scene: THREE.Scene,
    private camera: THREE.Camera,
  ) {
    super();
    this.needsSwap = false;
  }

  render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    if (!this.on) return;
    const { scene, camera } = this;
    const auto = renderer.autoClear;
    const shadows = renderer.shadowMap.autoUpdate;
    const sky = scene.background;
    const mask = camera.layers.mask;
    // Over what is drawn already: no clearing, no sky, and the shadows as they are
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    scene.background = null;
    renderer.setRenderTarget(read);
    renderer.clearDepth();
    scene.overrideMaterial = this.depthOnly;
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    camera.layers.set(FACE_LAYER);
    renderer.render(scene, camera);
    camera.layers.mask = mask;
    scene.background = sky;
    renderer.shadowMap.autoUpdate = shadows;
    renderer.autoClear = auto;
  }
}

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
  /** Beside the path: when it started to fall (NaN while it stands), whether it has hit the ground, how far over it is. */
  fellAt: number;
  /** When it started to rise back out of the ground (NaN unless it is). */
  riseAt: number;
  hit: boolean;
  tilt: number;
  /** How this fall goes, picked afresh each time it goes over: forwards (1) or back towards him (-1), on the foot of
   *  which leg (across the board, from its middle), how far it swings round as it falls, and how long it takes. */
  tip: number;
  foot: number;
  turn: number;
  fallMs: number;
  /** The crack its top leaves in the paving, made the first time it lands. */
  crack: THREE.Mesh | null;
  crackAt: number;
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
  private sharpPass: SharpFaces;
  /** Screen pixels to each of the street's. */
  private px = 1;
  private ditherPass: ShaderPass;
  private gradePass: ShaderPass;
  private tone: Tone = { ...TONES.uni, high: [...TONES.uni.high], shadow: [...TONES.uni.shadow] };
  /** How far time has slowed at a billboard (0 to 1), and the street's own clock, which runs slow with it. */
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
  /** The dust a falling board throws up: bigger, slower blocks than his feet raise. */
  private smoke!: THREE.InstancedMesh;
  private smokes: { at: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; turn: number }[] = [];
  private smokeNext = 0;
  private crackMat: THREE.Material | null = null;
  /** A jolt of the camera when a board lands near him: when, and how hard. */
  private shake = { at: -1e9, amp: 0 };
  /** Where he was last frame, to tell a step from a jump along the route. */
  private boardX = NaN;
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
  private locals: { fig: Figure; x: number; k: number }[] = [];
  private signalGo = new THREE.MeshBasicMaterial({ color: 0x1d3a26 });
  private signalStop = new THREE.MeshBasicMaterial({ color: 0xff4a3a });
  private signalOn = false;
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
  private skyline = new THREE.Group();
  private skyMats = [new THREE.MeshBasicMaterial({ fog: false }), new THREE.MeshBasicMaterial({ fog: false })];
  private facades: Matte[] = [];
  private car!: THREE.Group;
  private carGlow!: THREE.PointLight;
  private cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  /** Every voxel model carries its colours in the mesh, so they all share this one material. */
  private voxMat = matte(0xffffff, { vertexColors: true });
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
  private e = new THREE.Euler();
  private q2 = new THREE.Quaternion();

  private skyCanvas = document.createElement("canvas");
  private skyTex: THREE.CanvasTexture;
  private stars: [number, number][] = [];
  // Morning, sunrise, night
  private skyTop = [new THREE.Color(0x4a9be0), new THREE.Color(0x3a5596), new THREE.Color(0x0c1030)];
  private skyLow = [new THREE.Color(0xd6e9f2), new THREE.Color(0xf5a678), new THREE.Color(0x2b3a78)];
  private tmp = new THREE.Color();

  /** Settles once the city's buildings and his moves are in, so the street can be shown whole. */
  readonly ready: Promise<void>;
  private cityIn: () => void = () => {};

  constructor(
    private mount: HTMLElement,
    private opts: WalkSceneOptions,
  ) {
    const city = new Promise<void>((r) => (this.cityIn = r));
    this.end = dayX(opts.today);
    this.lapFrom = this.end + LAP_AFTER;

    // With alpha, so the street can come in over the page's own sky through the dither (see reveal below)
    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "high-performance" });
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
    this.scene.fog = new THREE.Fog(this.skyLow[0].getHex(), 40, 150);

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
    this.buildStreetSigns();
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
    this.buildSmoke();
    this.buildRadars();
    this.buildLap();
    this.buildRunProps();

    // People
    this.me = new Figure(ME, this.voxMat);
    // The street is shown once the city and the motion clips are in; without the clips everyone walks in the drawn poses
    this.ready = Promise.all([city, loadMotion()]).then(() => undefined);
    this.scene.add(this.me.root);
    TEAM.forEach((outfit, i) => {
      const fig = new Figure(outfit, this.voxMat);
      fig.root.visible = false;
      // The same model, but not all one height
      fig.root.scale.setScalar([0.95, 1.03, 0.91, 0.99, 1.05][i % 5]);
      this.scene.add(fig.root);
      this.crew.push({ fig, k: i + 1, back: 0 });
    });
    // People on the footpath, in a loose ring, each turned to the middle of the group, clear of the boards
    const boardsOnRight = signs.filter((s) => s.side === 1 && s.lane === 0).map((s) => s.x);
    let k = 0;
    for (const { id } of BLOCKS) {
      for (const g of LOCALS[id]) {
        let gx = blockStart(id) + g.at;
        while (boardsOnRight.some((b) => Math.abs(b - gx) < 4.5)) gx += 2;
        const gz = PAVE - 1.9;
        g.who.forEach((outfit, i) => {
          const a = (i / g.who.length) * Math.PI * 2 + k;
          const fig = new Figure(outfit, this.voxMat);
          const px = gx + Math.cos(a) * 0.62;
          const pz = gz + Math.sin(a) * 0.55;
          fig.root.position.set(px, 0, pz);
          fig.root.rotation.y = Math.atan2(-(gz - pz), gx - px);
          fig.root.scale.setScalar(0.92 + ((k * 7) % 5) * 0.03);
          fig.root.visible = false;
          this.scene.add(fig.root);
          this.locals.push({ fig, x: gx, k });
          k++;
        });
      }
    }

    this.composer = new EffectComposer(renderer);
    this.pixelPass = new RenderPixelatedPass(2, this.scene, this.camera, { normalEdgeStrength: 0.15, depthEdgeStrength: 0.75 });
    this.composer.addPass(this.pixelPass);
    this.sharpPass = new SharpFaces(this.scene, this.camera);
    this.composer.addPass(this.sharpPass);
    this.composer.addPass(new OutputPass());
    this.gradePass = new ShaderPass(GradeShader);
    this.composer.addPass(this.gradePass);
    this.ditherPass = new ShaderPass(DitherShader);
    this.ditherPass.uniforms.levels.value = 20;
    this.ditherPass.uniforms.strength.value = 0.8;
    this.composer.addPass(this.ditherPass);
  }

  /**
   * The billboard on his path that he is close enough to read: how close he is to reading it (0 to 1), which
   * he looks across at it by and its words sharpen by, which sign it is, and how far he is from the closest
   * he comes to it.
   */
  reading(x: number, yellow: boolean) {
    let w = 0;
    let at = -1;
    let near = Infinity;
    this.boards.forEach((b, i) => {
      if (!b || (b.sign.lane === 1) !== yellow) return;
      const to = Math.max(b.exit, 0.3) + 0.2;
      const d = b.sign.x - x;
      if (d < to - READ.out || d > to + READ.zone + READ.in) return;
      const v = Math.min(smooth(to + READ.zone + READ.in, to + READ.zone, d), smooth(to - READ.out, to, d));
      if (v > w) {
        w = v;
        at = i;
        // Over the path, on a phone, a board fills the frame as soon as it can be read; coming any closer takes its top
        // under the header, so there it counts as close as it gets from the start
        near = this.overhead ? 0 : d - to;
      }
    });
    // near: metres short of the closest he comes while it is still whole in the frame, where it is at its largest
    return { w, at, near };
  }

  /**
   * The board whose links to offer: the next one on his path, from a good way off (well before it can be read)
   * until it has fallen and gone into the ground. One that has fallen and is still going down keeps them until it
   * has gone, then the next one along takes over.
   */
  linking(x: number, yellow: boolean) {
    let at = -1;
    let best = Infinity;
    this.boards.forEach((b, i) => {
      if (!b || (b.sign.lane === 1) !== yellow || !b.group.visible) return;
      const d = b.sign.x - x;
      if (d > 30 || d < -14 || d >= best) return;
      best = d;
      at = i;
    });
    return at;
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
  private lapCity: (a: number, b: number, gap: [number, number]) => Promise<THREE.Object3D[]> = async () => [];
  private lapReady: (() => void) | null = null;
  private cityLoaded = false;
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

    // Footpath paving, a different stone in each block so the ground changes underfoot as the buildings do:
    // sandstone flags at the university, brick pavers in Lyra, big concrete slabs round Chakra Labs, a tiled
    // terracotta-and-cream path for After hours, and plain grey pavers past the end of the street.
    const paving = (kind: BlockId | "street") =>
      this.canvasTexture(64, (c) => {
        const fill = (tones: string[], joint: string, rows: number, cols: number, stagger: boolean) => {
          const h = 64 / rows;
          const w = 64 / cols;
          c.fillStyle = joint;
          c.fillRect(0, 0, 64, 64);
          for (let r = 0; r < rows; r++)
            for (let k = -1; k < cols; k++) {
              const x = k * w + (stagger && r % 2 ? w / 2 : 0);
              c.fillStyle = tones[(r * 3 + k * 5 + 7) % tones.length];
              c.fillRect(x + 1, r * h + 1, w - 1, h - 1);
            }
        };
        if (kind === "uni") fill(["#e4cfa2", "#dcc595", "#e8d6ae", "#d8c08f"], "#b49c72", 3, 2, true);
        else if (kind === "lyra") fill(["#a95c45", "#9d533e", "#b4684f", "#8f4b38", "#a65a43"], "#6b3a2d", 8, 4, true);
        else if (kind === "chakra") {
          fill(["#cdd0d4", "#c6c9ce", "#d2d5d8"], "#a2a7ae", 1, 1, false);
          c.fillStyle = "#a2a7ae";
          c.fillRect(0, 32, 64, 1);
        } else if (kind === "after") {
          // Black-and-cream Victorian tiles, laid on the diagonal
          c.fillStyle = "#efe2c6";
          c.fillRect(0, 0, 64, 64);
          c.fillStyle = "#c46f52";
          for (const [x, y] of [[0, 0], [32, 32], [64, 0], [0, 64], [64, 64]]) {
            c.beginPath();
            c.moveTo(x, y - 16);
            c.lineTo(x + 16, y);
            c.lineTo(x, y + 16);
            c.lineTo(x - 16, y);
            c.fill();
          }
          c.fillStyle = "#2b2a30";
          for (const [x, y] of [[32, 0], [0, 32], [64, 32], [32, 64]]) c.fillRect(x - 3, y - 3, 6, 6);
        } else {
          fill(["#d6d2c8", "#cecac0", "#d2cec4", "#dad6cc"], "#b1afa9", 2, 2, false);
          c.fillStyle = "#bfbdb7";
          for (const [x, y] of [[9, 12], [44, 7], [21, 50], [53, 41], [38, 27]]) c.fillRect(x, y, 2, 1);
        }
      });
    const tiles = new Map<string, THREE.CanvasTexture>();
    // Where one block's paving meets the next, a band of dark granite across the footpath: the threshold
    const granite = lambert(0x4a4d55);
    const run = (a: number, b: number, kind: BlockId | "street") => {
      if (b <= a) return;
      let base = tiles.get(kind);
      if (!base) tiles.set(kind, (base = paving(kind)));
      const tex = base.clone();
      tex.repeat.set((b - a) / 2.4, (PAVE - KERB) / 2.4);
      tex.needsUpdate = true;
      this.slab(a, b, KERB, PAVE, 0, lambert(0xffffff, { map: tex }));
      this.box(b - a, 0.14, 0.2, kerb, (a + b) / 2, -0.07, KERB - 0.1);
      this.slab(a, b, PAVE, 60, -0.02, far, false); // the ground the buildings on his right stand on
      if (kind !== "uni" && kind !== "street") this.slab(a, a + 0.6, KERB, PAVE, 0.004, granite);
    };
    const lyra = blockStart("lyra");
    const chakra = blockStart("chakra");
    const street = this.end - 15;
    run(x0, lyra, "uni");
    run(lyra, chakra, "lyra");
    run(chakra, CROSSING.from, "chakra");
    run(CROSSING.to, street, "after");
    run(street, x1, "street");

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
      run(a, b, "street");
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

    /*
     * Beside the yellow path, the same days as a bar chart he walks past: one column a day, as tall as its steps,
     * under a yellow rail at 15,000. A day over the goal pokes up through the rail; a short day stops under it.
     */
    const PER = 0.62; // metres of height for 10,000 steps
    const railH = (GOAL / 10000) * PER;
    const counted = Math.min(today, steps.length);
    const cols = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lambert(0xffffff), counted);
    const shortDay = new THREE.Color(0xc0503a);
    const overGoal = new THREE.Color(0x6b5410);
    const side = PATH_W + 0.32;
    for (let d = 1; d <= counted; d++) {
      const s = steps[d - 1] ?? 0;
      const h = Math.max(0.04, (s / 10000) * PER);
      const at = dayX(d);
      this.m4.compose(this.v.set(at, h / 2, yellowZ(at, this.end) + side), this.q.identity(), new THREE.Vector3(DAY_GAP * 0.32, h, 0.18));
      cols.setMatrixAt(d - 1, this.m4);
      cols.setColorAt(d - 1, s >= GOAL ? overGoal : shortDay);
    }
    cols.instanceMatrix.needsUpdate = true;
    if (cols.instanceColor) cols.instanceColor.needsUpdate = true;
    cols.castShadow = true;
    cols.receiveShadow = true;
    this.add(cols);
    // The rail at 15,000, on a post every ten days
    const rail = lambert(YELLOW);
    const railFrom = dayX(1) - DAY_GAP / 2;
    const railTo = dayX(counted) + DAY_GAP / 2;
    for (let x = railFrom; x < railTo; x += DAY_GAP) {
      const z0 = yellowZ(x, this.end) + side;
      const z1 = yellowZ(x + DAY_GAP, this.end) + side;
      const piece = this.box(Math.hypot(DAY_GAP, z1 - z0), 0.06, 0.08, rail, x + DAY_GAP / 2, railH, (z0 + z1) / 2);
      piece.rotation.y = -Math.atan2(z1 - z0, DAY_GAP);
    }
    for (let d = 0; d <= counted; d += 10) {
      const at = dayX(Math.max(1, d)) - (d === 0 ? DAY_GAP / 2 : 0);
      this.box(0.06, railH, 0.06, stand, at, railH / 2, yellowZ(at, this.end) + side + 0.12);
    }
  }

  private placeDot(mesh: THREE.InstancedMesh, index: number, day: number, r: number, grow: number) {
    this.m4.compose(this.v.set(dayX(day), 0.02 * grow, yellowZ(dayX(day), this.end)), this.q.identity(), new THREE.Vector3(0.34 * grow, 0.04 * grow, 2 * r));
    mesh.setMatrixAt(index, this.m4);
  }

  /** Each sign is a board on two posts. Its words are painted on its face: see setBoardFace. */
  private buildSigns() {
    const post = lambert(0x3c4049);
    const back = lambert(INK);
    /*
     * Each block's boards are housed the way that street would put them up: a noticeboard in sandstone on oak posts
     * at the university, a poster framed in brick red on black steel in Lyra, a slim aluminium panel at Chakra Labs,
     * and a frame lit in pink neon on green iron posts for After hours. The yellow path's own signs stay ink.
     */
    const housings: Record<BlockId, { post: THREE.Material; back: THREE.Material }> = {
      uni: { post: lambert(0x6b4a34), back: lambert(0xd9b98a) },
      lyra: { post: lambert(0x1f2228), back: lambert(0x8e4733) },
      chakra: { post: lambert(0x3a4654), back: lambert(0xb8c0c8, { emissive: 0x9fc7ff, emissiveIntensity: 0.08 }) },
      after: { post: lambert(0x2f5a4c), back: new THREE.MeshBasicMaterial({ color: 0xff7fbf }) },
    };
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
        posts: [mesh(s.block ? housings[s.block].post : post), mesh(s.block ? housings[s.block].post : post)],
        back: mesh(s.block ? housings[s.block].back : back),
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
        fellAt: NaN,
        riseAt: NaN,
        hit: false,
        tilt: 0,
        crack: null,
        crackAt: 0,
        tip: 1,
        foot: 0,
        turn: 0,
        fallMs: 620,
      };
      b.face.layers.enable(FACE_LAYER);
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

  /*
   * The buildings, from free model kits, set out block by block so walking into the next one is plain to see: the
   * university in sandstone college ranges with tall arched windows, battlements and slate-roofed towers; Lyra in
   * red-brick walk-ups with shopfronts and water towers; Chakra Labs in glass and concrete offices; After hours in
   * painted terraces, each with its own gable to the street. Past the end of the street, on the run, it is a mix.
   * Behind each block a second row of plainer, taller buildings; behind them the skyline.
   */
  private buildCity() {
    const kit = this.cityKit();
    const paths = Object.values(CITY).flat();
    void kit.load(paths).then(async () => {
      const layout = this.cityLayout(kit);
      layout.build(-45, this.lapFrom);
      layout.avenue(20, this.lapFrom - 4);
      layout.clockTower();
      this.groundShade(-45, this.lapFrom);
      for (const m of await kit.build()) this.scene.add(m);
      this.lapCity = async (a, b, gap) => {
        layout.build(a, b, gap);
        layout.avenue(a + 2, b - 3, gap);
        return kit.build();
      };
      this.cityLoaded = true;
      this.cityIn();
      this.lapReady?.();
    });
  }

  /**
   * Where a wall meets the ground the light can't get in: a soft dark band along the foot of each row of buildings,
   * so they stand on the street instead of floating on it.
   */
  private groundShade(x0: number, x1: number) {
    const fade = this.canvasTexture(16, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 16);
      g.addColorStop(0, "rgba(20,16,28,0.55)");
      g.addColorStop(1, "rgba(20,16,28,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 16, 16);
    });
    fade.magFilter = THREE.LinearFilter;
    const mat = new THREE.MeshBasicMaterial({ map: fade, transparent: true, depthWrite: false, fog: true });
    for (const [face, out] of [[FACE_L, 1], [FACE_R, -1]] as const) {
      const band = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 1.6), mat);
      band.rotation.x = -Math.PI / 2;
      if (out < 0) band.rotation.z = Math.PI;
      band.position.set((x0 + x1) / 2, 0.012, face + out * 0.8);
      band.renderOrder = 1;
      this.scene.add(band);
    }
  }

  /** The kit the city is built from, with each block's colours and the windows that light at dusk. */
  private cityKit() {
    // Walls in the block's colour, and glass a deeper blue than the kit's so the windows read against them
    const wall = (to: number) => ({
      pack: "modular",
      swaps: [
        { at: [448, 384, 64, 128] as Swap["at"], to },
        { at: [352, 256, 32, 128] as Swap["at"], to: 0x4b6286 },
      ],
    });
    const palettes: Record<string, { pack: string; swaps: Swap[] }> = {
      sandstone: wall(0xe9c891),
      // The castle kit's walls in the college's sandstone, and its blue roofs in slate
      college: { pack: "castle", swaps: [{ at: [384, 384, 128, 128], to: 0xe9c891 }, { at: [256, 256, 64, 128], to: 0x59606e }] },
    };
    for (const [i, c] of PASTELS.entries()) palettes[`pastel${i}`] = wall(c);
    for (const [i, c] of CONCRETE.entries()) palettes[`office${i}`] = { pack: "commercial", swaps: [{ at: [0, 256, 64, 128], to: c }] };
    return new Kit({
      palettes,
      windows: {
        "city/modular": [[352, 256, 32, 128]],
        "city/castle": [[32, 384, 32, 128]],
        "city/commercial": [[320, 128, 64, 128]],
        "city/kaykit": [[0, 128, 64, 128]],
      },
      made: (mat, path) => {
        if (mat.emissiveMap) this.facades.push(mat);
        // The leaves of each block's trees: deep green oaks, dark cypresses, bright palms
        const leaf = LEAVES[path.split("/").pop()!.replace(".glb", "")];
        if (leaf && /leaf|green/i.test(mat.name)) mat.color.setHex(leaf);
        if (/wood|trunk/i.test(mat.name)) mat.color.setHex(0x7a5a3f);
      },
    });
  }

  private cityLayout(kit: Kit) {
    const rnd = rng(11);
    const kx = dayX(KAMAY_DAY);
    const open = (x: number) => x > kx - 11 && x < kx + 9; // the coast has no buildings
    const pick = <T,>(list: T[]) => list[Math.floor(rnd() * list.length)];
    const S = 5; // a modular cell: 5 m wide and deep, a 3.15 m storey
    const STOREY = 0.63 * S;
    const m = (n: string) => `city/modular/${n}.glb`;

    /** Sets a whole model down with its left end at x and its front on the building line; returns its width. */
    const drop = (path: string, x: number, left: boolean, front: number, scale: number, o: { palette?: string; shadow?: boolean; y?: number } = {}) => {
      const b = kit.box(path);
      const turn = left ? 0 : Math.PI;
      const ox = left ? x - b.min.x * scale : x + b.max.x * scale;
      const oz = left ? front - b.max.z * scale : front + b.max.z * scale;
      kit.put(path, ox, (o.y ?? 0) - b.min.y * scale, oz, turn, scale, o);
      return (b.max.x - b.min.x) * scale;
    };

    /** A building of modular cells: cols wide, floors high, two cells deep, its front on the building line. */
    const cells = (x: number, left: boolean, front: number, cols: number, floors: number, palette: string, face: (col: number, floor: number) => string, roof: (put: (path: string, depth: number) => void) => void) => {
      const turn = left ? 0 : Math.PI;
      const out = left ? 1 : -1;
      for (let c = 0; c < cols; c++) {
        const cx = x + (c + 0.5) * S;
        for (const depth of [0, 1]) {
          const cz = front - out * (depth + 0.5) * S;
          for (let f = 0; f < floors; f++) kit.put(depth ? m("building-block") : face(c, f), cx, f * STOREY, cz, turn, S, { palette, shadow: true });
          roof((path, d) => kit.put(path, cx, floors * STOREY, front - out * (d + 0.5) * S, turn, S, { palette: path.includes("castle") ? "college" : palette, shadow: true }));
        }
      }
      return cols * S;
    };

    const college = (x: number, left: boolean, front: number, room = 99) => {
      const cols = Math.min(2 + Math.floor(rnd() * 2), Math.floor(room / S));
      if (cols < 1) return 0;
      const door = Math.floor(rnd() * cols);
      return cells(
        x, left, front, cols, 3, "sandstone",
        (c, f) => (f === 0 ? (c === door ? m("building-steps-narrow-windows-round") : m("building-windows-sills-round")) : f === 1 ? m("building-windows-high-middle") : m("building-windows-high-top-round")),
        (put) => [0, 1].forEach((d) => put("city/castle/tower-square-top.glb", d)),
      );
    };
    const tower = (x: number, left: boolean, front: number, mids: number) => {
      const w = 5.2;
      const sc = w / 0.93;
      const turn = left ? 0 : Math.PI;
      const cx = x + w / 2;
      const cz = front - (left ? 1 : -1) * (w / 2);
      let y = 0;
      const stack = (n: string, h: number) => {
        kit.put(`city/castle/${n}.glb`, cx, y, cz, turn, sc, { palette: "college", shadow: true });
        y += h * sc;
      };
      stack("tower-square-base", 1.01);
      for (let i = 0; i < mids; i++) stack(i % 2 ? "tower-square-mid" : "tower-square-mid-windows", 1.01);
      stack("tower-square-top", 0.3);
      y -= 0.3 * sc;
      stack("tower-square-top-roof-high", 1.35);
      return { w, top: y, cx, cz, sc };
    };
    const terrace = (x: number, left: boolean, front: number) => {
      const cols = rnd() < 0.6 ? 1 : 2;
      const palette = `pastel${Math.floor(rnd() * PASTELS.length)}`;
      const ground = pick(["building-door-window", "building-window-door-window-round", "building-window-awnings", "building-steps-narrow-windows-round"]);
      const upper = pick(["building-window-balcony", "building-windows-round", "building-windows-sills"]);
      return cells(x, left, front, cols, 2, palette, (c, f) => m(f === 0 ? (c === 0 ? ground : "building-window-large") : upper), (put) => {
        put(m("roof-gable"), 0);
        put(m("roof-gable"), 1);
      });
    };
    const KAY = ["A", "B", "C", "D", "E", "F", "G", "H"].map((n) => `city/kaykit/building_${n}_withoutBase.gltf`);
    const walkUp = (x: number, left: boolean, front: number) => drop(pick(KAY), x, left, front, 6.2, { shadow: true });
    const OFFICE = "abcdefghiklmn".split("").map((n) => `city/commercial/building-${n}.glb`);
    const TALL = "abcde".split("").map((n) => `city/commercial/building-skyscraper-${n}.glb`);
    // Chakra Labs' street: low offices with glass towers among them
    const office = (x: number, left: boolean, front: number) =>
      rnd() < 0.35
        ? drop(pick(TALL), x, left, front, 6.4, { shadow: true, palette: `office${Math.floor(rnd() * CONCRETE.length)}` })
        : drop(pick(OFFICE), x, left, front + (left ? -1 : 1) * rnd() * 0.6, 8.6, { shadow: true, palette: `office${Math.floor(rnd() * CONCRETE.length)}` });
    const LOW = "abcdefghijklm".split("").map((n) => `city/commercial/low-detail-building-${n}.glb`).concat(["a", "b"].map((n) => `city/commercial/low-detail-building-wide-${n}.glb`));

    type Theme = { near: (x: number, left: boolean, front: number, room?: number) => number; back: () => [string, number]; trees: { verge: string[]; footpath: string[] } };
    const n = (t: string) => `city/nature/${t}.glb`;
    const themes: Record<BlockId | "street", Theme> = {
      uni: { near: college, back: () => [pick(LOW), 6.5], trees: { verge: [n("tree_oak"), n("tree_default")], footpath: [n("tree_oak"), n("tree_detailed")] } },
      lyra: { near: walkUp, back: () => [pick(LOW), 8], trees: { verge: [n("tree_fat"), n("tree_detailed")], footpath: [n("tree_detailed"), n("tree_plateau")] } },
      chakra: { near: office, back: () => (rnd() < 0.55 ? [pick(TALL), 7] : [pick(LOW), 11]), trees: { verge: [n("tree_cone"), n("tree_pineTallA")], footpath: [n("tree_cone"), n("tree_pineTallA")] } },
      after: { near: terrace, back: () => [pick(LOW), 6], trees: { verge: [n("tree_palmTall"), n("tree_palmDetailedTall")], footpath: [n("tree_palmTall"), n("tree_palmDetailedTall"), n("tree_oak")] } },
      street: {
        near: (x, l, f) => pick([walkUp, office, terrace])(x, l, f),
        back: () => [pick(LOW), 9],
        trees: { verge: [n("tree_default"), n("tree_oak"), n("tree_palmTall")], footpath: [n("tree_default"), n("tree_detailed"), n("tree_cone")] },
      },
    };
    const corners = (["lyra", "chakra"] as const).map((id) => blockStart(id));
    const themeAt = (x: number): Theme => {
      if (x >= this.end - 15) return themes.street;
      for (const id of ["after", "chakra", "lyra"] as const) if (x >= blockStart(id)) return themes[id];
      return themes.uni;
    };
    const TOWER = { x: 27, w: 5.2 };
    const blocked = (x: number, w: number, left: boolean, gap?: [number, number]) =>
      (left ? open(x + w / 2) : x + w > CROSSING.from - 1 && x < CROSSING.to + 1) ||
      (!!gap && !left && x + w > gap[0] && x < gap[1]) ||
      // A lane at each corner where one block ends and the next begins
      corners.some((c) => x + w > c - 3 && x < c + 3) ||
      (left && x + w > TOWER.x - TOWER.w / 2 - 0.5 && x < TOWER.x + TOWER.w / 2 + 0.5);

    const build = (xa: number, xb: number, gap?: [number, number]) => {
      // The two rows that face the street, his side and across the road
      for (const [left, front] of [[true, FACE_L], [false, FACE_R]] as const) {
        for (let x = xa; x < xb; ) {
          const th = themeAt(x + 3);
          // Measure first, by laying it out in a scratch kit? Cheaper: try it, and undo if it overruns
          const room = Math.min(xb, ...corners.filter((c) => c - 3 > x).map((c) => c - 3));
          // The university's ranges are cut to fit what room is left; the others are whole models, so they wait
          const est = th === themes.uni ? S : th === themes.after ? 10 : th === themes.chakra ? 18 : 13;
          const until = left && x < TOWER.x ? Math.min(room, TOWER.x - TOWER.w / 2 - 0.5) : room;
          if (blocked(x, Math.min(est, 6), left, gap) || x + est > until + (th === themes.uni ? 0 : 6)) {
            x += 1;
            continue;
          }
          const w = th === themes.uni && rnd() < 0.22 && !(left && Math.abs(x - TOWER.x) < 14) ? tower(x, left, front, 2 + Math.floor(rnd() * 2)).w : th.near(x, left, front, until - x);
          if (w <= 0) {
            x += 1;
            continue;
          }
          x += w + (rnd() < 0.3 ? 2.5 + rnd() * 3 : 0.3);
        }
      }
      // The taller, plainer row behind, across the road
      for (let x = xa; x < xb; ) {
        const [path, sc] = themeAt(x + 3).back();
        const b = kit.box(path);
        const w = (b.max.x - b.min.x) * sc;
        if (!open(x + w / 2)) drop(path, x, true, FACE_L - 12 - rnd() * 3, sc);
        x += w + 0.6 + rnd() * 2.5;
      }
    };

    const avenue = (xa: number, xb: number, gap?: [number, number]) => {
      for (const z of [KERB - 7.4, PAVE - 1.1]) {
        for (let x = xa + (z < 0 ? 0 : 6); x < xb; ) {
          const t = themeAt(x).trees;
          const path = pick(z < 0 ? t.verge : t.footpath);
          // No tree stands in front of, or under, a billboard on that side
          const boarded = z > 0 && signs.some((s) => s.side > 0 && x > s.x - 7.5 && x < s.x + (s.lane === 1 || s.far ? 6.5 : 2.5));
          const cleared = !!gap && z > 0 && x > gap[0] - 2 && x < gap[1] + 2; // nothing between him and a landmark
          if (!boarded && !cleared && (z < 0 || x < CROSSING.from - 2 || x > CROSSING.to + 2)) {
            const palm = path.includes("palm");
            // Street trees a little taller than the lamps: about 6 m, the palms 7 m
            const sc = (palm ? 4.8 : path.includes("cone") || path.includes("pine") ? 4 : 4.2) * (0.9 + rnd() * 0.2);
            kit.put(path, x, 0, z, Math.floor(rnd() * 4) * (Math.PI / 2), sc, { shadow: true });
            if (z > 0) kit.put("city/kaykit/bush.gltf", x + 0.9, 0, z + 0.4, rnd() * 6, 3.2);
          }
          x += 6 + rnd() * 6;
        }
      }
    };

    // The university's clock tower: the one building of the block that stands taller than the rest
    const clockTower = () => {
      const t = tower(TOWER.x - TOWER.w / 2, true, FACE_L, 4);
      const clock = new THREE.MeshBasicMaterial({
        map: this.canvasTexture(32, (c) => {
          c.fillStyle = "#e9c891";
          c.fillRect(0, 0, 32, 32);
          c.fillStyle = "#f6f1e2";
          c.beginPath();
          c.arc(16, 16, 14, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = "#1b1c22";
          c.fillRect(15, 6, 2, 11);
          c.fillRect(15, 15, 8, 2);
        }),
      });
      // On the faces he walks towards and past, just under the battlements
      const y = t.top - 1.35 * t.sc - 0.3 * t.sc - 0.45 * t.sc;
      const half = (0.93 * t.sc) / 2 + 0.03;
      const front = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), clock);
      front.position.set(t.cx, y, t.cz + half);
      const side = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), clock);
      side.position.set(t.cx - half, y, t.cz);
      side.rotation.y = -Math.PI / 2;
      this.scene.add(front, side);
    };

    return { build, avenue, clockTower };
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
      const z = PAVE - 0.35;
      // Not in front of a board standing on his right
      if (signs.some((s) => s.side > 0 && Math.abs(s.x - x) < 4.5)) continue;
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
    // On the far side, the walking signal: red as he comes up the block, green as he reaches the kerb
    const go = this.signalGo;
    const stop = this.signalStop;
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
    const sand = lambert(0xd9b77e);
    const scrub = lambert(0x4f9a56);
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

  /**
   * A Sydney street sign at the corner where each block of the street starts: white lettering on a blue blade, on a
   * post at the kerb, turned to face him so the name can be read as he walks up to it.
   */
  private buildStreetSigns() {
    const post = lambert(0x4d525c);
    const rim = lambert(0xf4f6f8);
    const H = 0.42;
    for (const b of BLOCKS) {
      let x = blockStart(b.id);
      // It stands across the path from the block's first board, so it never hides the board's words. Past the
      // crossing the right is the challenge path's, so there it keeps to the left
      const first = signs.find((s) => s.block === b.id)!;
      const right = first.side < 0 && x < FORK.from;
      if (!right) {
        // Not where a lamp stands: they come every 14 metres from 19 metres back
        const lamp = (((x + 19) % 14) + 14) % 14;
        if (lamp < 2) x += 2 - lamp;
        else if (lamp > 12) x -= lamp - 12;
      }
      const z = right ? 3.4 : KERB + 0.55;
      this.box(0.22, 0.24, 0.22, post, x, 0.12, z);
      this.box(0.1, 3.4, 0.1, post, x, 1.7, z).castShadow = true;
      const { mat, aspect } = this.lettering(b.street.toUpperCase(), "#1c4f9c", "#ffffff");
      const w = H * aspect;
      // The blade hangs off the post away from the path, with a white rim round it: on the left out over the road
      const cz = right ? z + 0.08 + w / 2 : z - 0.08 - w / 2;
      this.box(0.06, H + 0.08, w + 0.08, rim, x, 3.15, cz).castShadow = true;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, H), mat);
      face.rotation.y = -Math.PI / 2;
      face.position.set(x - 0.035, 3.15, cz);
      this.add(face);
    }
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
    this.lapBenches(a + 9, b - 4);
    this.lapLamps(a + 4, b - 3);
    this.lap = null;
    const twin = g.clone();
    this.scene.add(g, twin);
    this.laps = [g, twin];
    // Its buildings come from the city's kit, so they join both laps once it has loaded
    const fill = () =>
      void this.lapCity(a, b, gap).then((parts) => {
        for (const p of parts) {
          g.add(p);
          twin.add(p.clone());
        }
      });
    if (this.cityLoaded) fill();
    else this.lapReady = fill;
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

  private buildSmoke() {
    const N = 80;
    this.smoke = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lambert(0xcfc6b6), N);
    this.smoke.frustumCulled = false;
    this.m4.makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) {
      this.smokes.push({ at: -1e9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, turn: 0 });
      this.smoke.setMatrixAt(i, this.m4);
    }
    this.add(this.smoke);
  }

  /** Each block of a board's dust swells as it is thrown out, drifts up as it slows, and shrinks away. */
  private settleSmoke(now: number) {
    let any = false;
    this.smokes.forEach((p, i) => {
      const t = (now - p.at) / 1500;
      let s = 0;
      if (t >= 0 && t < 1) {
        any = true;
        s = p.s * smooth(0, 0.12, t) * (1 - smooth(0.35, 1, t));
      }
      const k = 1 - (1 - Math.min(Math.max(t, 0), 1)) ** 3;
      this.v.set(p.x + p.vx * k, p.y + p.vy * k + 0.5 * Math.max(t, 0), p.z + p.vz * k);
      this.q.setFromAxisAngle(this.v2.set(0, 1, 0), p.turn);
      this.smoke.setMatrixAt(i, this.m4.compose(this.v, this.q, this.v2.set(s, s, s)));
    });
    this.smoke.visible = any;
    if (any) this.smoke.instanceMatrix.needsUpdate = true;
  }

  /**
   * A board goes over a few metres before he reaches it, like a target he has knocked down: it gathers speed, slams
   * onto the paving in a burst of dust that cracks the stone under its top edge and jolts the camera, lies there a
   * moment, and sinks away. Beside the path it goes over on its back, away from him. Over the path, on a tall screen,
   * it goes over on its outer leg and swings round as it falls, so it lands at an angle on the paving beside the path
   * rather than across it. Arriving by a jump along the route, already past it, or with it lifted out of sight, it is
   * simply down. Walking back, it rises out of the ground again.
   */
  private topple(b: Board, d: number, now: number, dt: number, jumped: boolean, away: number) {
    // Where it goes over: beside the path, a few metres short of him, but always past the point he stops at to read
    // it. Over the path he stops to read it well short of there, and it goes just before it would be wider than the
    // frame and its words would slide under the header.
    const at = this.overhead ? b.exit + 1.2 : Math.min(TOPPLE.ahead, Math.max(b.exit, 0.3) + 0.2 - 0.8);
    const top = b.cy + (b.w * b.aspect) / 2;
    const quiet = jumped || away > 0.5;
    if (Number.isNaN(b.fellAt)) {
      if (d <= at) {
        this.pickFall(b);
        const still = quiet || d < at - 3;
        b.fellAt = still ? now - 1e5 : now;
        b.riseAt = NaN;
        b.hit = still;
        if (still) this.cracked(b, now - 1e5);
      }
    } else if (d > at + 1.5) {
      // Gone into the ground, it comes back up out of it; caught still falling, it just tips back up
      const sunk = now - b.fellAt > b.fallMs + TOPPLE.lie;
      b.fellAt = NaN;
      b.hit = false;
      if (b.crack) b.crack.visible = false;
      if (sunk) {
        b.tilt = 0;
        b.riseAt = quiet ? NaN : now;
        if (!quiet) this.risen(b, now);
      }
    }
    let under = 0;
    let lift = 0;
    let landing = false;
    if (Number.isNaN(b.fellAt)) {
      b.tilt = Math.max(0, b.tilt - dt / 0.45);
      const t = now - b.riseAt;
      if (t >= 0 && t < TOPPLE.rise) {
        // Pushing up out of the paving, overshooting a touch and settling back down onto its feet
        const p = t / TOPPLE.rise;
        const up = smooth(0, 0.8, p) + 0.05 * Math.sin(Math.PI * smooth(0.55, 1, p));
        lift = -(top + 0.3) * (1 - up);
      }
    } else {
      const t = now - b.fellAt;
      b.tilt = Math.min(1, (t / b.fallMs) ** 2);
      if (!b.hit && t >= b.fallMs) {
        b.hit = true;
        landing = true;
      }
      under = smooth(b.fallMs + TOPPLE.lie, b.fallMs + TOPPLE.lie + TOPPLE.sink, t);
    }
    // Hitting the ground it bounces a touch before it settles
    const bounce = b.hit ? 0.06 * Math.max(0, Math.sin((now - b.fellAt - b.fallMs) / 70)) * (1 - smooth(b.fallMs, b.fallMs + 260, now - b.fellAt)) : 0;
    b.sink = b.tilt;
    b.group.visible = under < 1 && away < 1;
    this.pose(b, b.tilt - bounce, -0.5 * under + lift + away * away * 9);
    if (landing) this.landed(b, now);
    if (b.crack?.visible) b.crack.scale.y = b.w * (0.55 + 0.45 * smooth(0, 140, now - b.crackAt));
  }

  /**
   * No two go over quite alike. Beside the path one goes over on its back away from him or on its face towards him,
   * twisting as it goes, always outwards, away from the path. Over the path one goes over forwards, never back onto
   * him, on its left leg or its right, and swings round on it onto the paving that side.
   */
  private pickFall(b: Board) {
    const r = this.dustRnd;
    b.fallMs = 500 + 260 * r();
    if (this.overhead) {
      const leg = b.posts[r() < 0.5 ? 0 : 1].position.z;
      const out = Math.sign(leg) || 1;
      b.tip = 1;
      b.foot = leg;
      b.turn = -out * (0.6 + 0.55 * r());
    } else {
      const out = b.sign.side < 0 ? -1 : 1;
      b.tip = r() < 0.5 ? 1 : -1;
      // On its outer leg, so the twist carries it out over the paving, not in across the path
      b.foot = (out * b.w) / 2;
      b.turn = -out * b.tip * (r() < 0.25 ? 0 : 0.2 + 0.5 * r());
    }
  }

  /** Stand the board, or tip it over by `tilt` (0 to 1) on its foot, swinging round with it, `y` above the ground. */
  private pose(b: Board, tilt: number, y: number) {
    this.e.set(0, b.turn * Math.sqrt(Math.max(0, tilt)), -b.tip * tilt * (Math.PI / 2 - 0.02), "YXZ");
    b.group.quaternion.setFromEuler(this.e);
    // Turned about its foot, not its middle: the foot stays where it stands
    this.v.set(0, 0, b.foot).applyQuaternion(b.group.quaternion);
    b.group.position.set(b.sign.x - this.v.x, y - this.v.y, b.cz + b.foot - this.v.z);
  }

  /** Where a point on the board (across it, up it, from its middle at the ground) lies once it has gone over. */
  private flat(b: Board, up: number, across: number, out = new THREE.Vector3()) {
    this.e.set(0, b.turn, -b.tip * (Math.PI / 2 - 0.02), "YXZ");
    this.q2.setFromEuler(this.e);
    out.set(0, up, across - b.foot).applyQuaternion(this.q2);
    return out.set(out.x + b.sign.x, out.y, out.z + b.cz + b.foot);
  }

  /** As a board breaks back up through the paving, dust and grit kick out from round its feet. */
  private risen(b: Board, now: number) {
    const r = this.dustRnd;
    for (let i = 0; i < 24; i++) {
      const z = b.cz + (r() - 0.5) * (b.w + 0.4);
      const side = r() < 0.5 ? -1 : 1;
      Object.assign(this.smokes[this.smokeNext++ % this.smokes.length], {
        at: now + 60 + 160 * r(),
        x: b.sign.x + side * 0.25,
        y: 0.1,
        z,
        vx: side * (0.6 + 1.2 * r()),
        vy: 0.4 + 0.8 * r(),
        vz: (z - b.cz) * 0.4 + (r() - 0.5) * 0.6,
        s: 0.16 + 0.22 * r(),
        turn: r() * Math.PI,
      });
    }
  }

  /** The moment a board hits the paving. */
  private landed(b: Board, now: number) {
    const top = b.cy + (b.w * b.aspect) / 2;
    const r = this.dustRnd;
    this.cracked(b, now);
    const mid = this.flat(b, top * 0.55, 0);
    const at = new THREE.Vector3();
    // Out from the middle of where it lies, along the ground
    const puff = (speed: number, s: number) => {
      const ox = at.x - mid.x;
      const oz = at.z - mid.z;
      const n = Math.hypot(ox, oz) || 1;
      Object.assign(this.smokes[this.smokeNext++ % this.smokes.length], {
        at: now - 40 * r(),
        x: at.x,
        y: 0.15,
        z: at.z,
        vx: (ox / n) * speed + (r() - 0.5) * 0.6,
        vy: 0.3 + 0.7 * r(),
        vz: (oz / n) * speed + (r() - 0.5) * 0.6,
        s,
        turn: r() * Math.PI,
      });
    };
    // Dust bursts from under its top edge, where it hits hardest, and puffs out along both long sides
    for (let i = 0; i < 30; i++) {
      this.flat(b, top + 0.1, (r() - 0.5) * b.w, at);
      puff(1 + 1.8 * r(), 0.22 + 0.26 * r());
    }
    for (let i = 0; i < 26; i++) {
      this.flat(b, 0.4 + r() * (top - 0.4), (i % 2 ? 1 : -1) * (b.w / 2 + 0.1), at);
      puff(1.1 + 1.5 * r(), 0.16 + 0.2 * r());
    }
    if (!this.opts.reducedMotion) {
      this.flat(b, top, 0, at);
      const far = Math.hypot(at.x - this.camera.position.x, at.z - this.camera.position.z);
      this.shake = { at: now, amp: 0.16 * clamp(1.4 - far / 18, 0.25, 1) };
    }
  }

  /** A crack in the paving under where the board's top edge came down. */
  private cracked(b: Board, at: number) {
    if (!b.crack) {
      // Without mipmaps: averaged down, a thin crack fades under the cut-out and is gone at any distance
      const map = (tex: THREE.Texture) => {
        tex.generateMipmaps = false;
        tex.minFilter = THREE.NearestFilter;
        return tex;
      };
      this.crackMat ??= lambert(0xffffff, {
        map: map(
          this.canvasTexture(64, (c) => {
            const r = rng(11);
            c.clearRect(0, 0, 64, 64);
            // One crack running the length of the edge, with short branches off it, and chips knocked out along it
            const line = (x0: number, y0: number, steps: number, dx: number, dy: number, w: number) => {
              let x = x0;
              let y = y0;
              for (let i = 0; i < steps; i++) {
                c.fillStyle = "rgba(40,34,30,0.95)";
                c.fillRect(Math.round(x), Math.round(y), w, w);
                c.fillStyle = "rgba(255,250,240,0.55)";
                c.fillRect(Math.round(x) + w, Math.round(y), 1, w);
                x += dx + (r() - 0.5) * 1.6;
                y += dy;
              }
            };
            line(30, 1, 62, 0, 1, 3);
            for (let i = 0; i < 7; i++) {
              const y = 6 + r() * 52;
              const dir = r() < 0.5 ? -1 : 1;
              line(31, y, 6 + r() * 10, dir * (0.9 + r()), (r() - 0.5) * 1.4, 2);
            }
            c.fillStyle = "rgba(40,34,30,0.85)";
            for (let i = 0; i < 10; i++) c.fillRect(24 + r() * 16, r() * 62, 2, 2);
          }),
        ),
        transparent: true,
        alphaTest: 0.4,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      b.crack = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.crackMat);
      b.crack.receiveShadow = true;
      this.add(b.crack);
    }
    // Along the line its top edge came down on, however it lies
    const top = b.cy + (b.w * b.aspect) / 2;
    const p = this.flat(b, top - 0.05, 0);
    const edge = this.flat(b, top - 0.05, 1).sub(p);
    b.crack.position.set(p.x, 0.01, p.z);
    b.crack.rotation.set(-Math.PI / 2, Math.atan2(edge.x, edge.z), 0, "YXZ");
    b.crack.scale.set(1.1, b.w, 1);
    b.crack.visible = true;
    b.crackAt = at;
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
  }

  /* Each frame ----------------------------------------------------- */

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);
    // About 400 art pixels tall, so the pixels are the same size on a laptop and a big screen. A phone already has
    // few pixels across, and the boards have to stay readable on it.
    const px = width < 640 ? 1 : clamp(Math.round(height / 420), 2, 3);
    this.px = px;
    this.pixelPass.setPixelSize(px);
    this.ditherPass.uniforms.pixelSize.value = px;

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
    this.worldNow += f.dt * 1000;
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
      fog.near = 40 + 25 * this.rush;
      fog.far = 150 + 60 * this.rush;
      this.halfView = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    }
    // The camera has weight: it starts close behind him and draws back as the page opens, and at speed he pulls
    // ahead of it, so it settles back in when he slows
    if (this.born < 0) this.born = now;
    const still = this.opts.reducedMotion;
    const open = still ? 0 : 1 - smooth(0, 1700, now - this.born);
    // The street comes in from the ground up through the dither as the camera rises into place, not all at once
    this.ditherPass.uniforms.reveal.value = still ? 1 : smooth(0, 1400, now - this.born);
    this.velS += (this.vel - this.velS) * Math.min(1, f.dt * 4);
    const lag = still ? 0 : clamp(this.velS * 0.07, -1, 2.6);
    // For a landmark the camera swings round behind him to look across at it. A wide screen also puts him off
    // to one side; a narrow one has no room for that, so there it swings further and he stays in the middle
    const wide = clamp((this.halfView - 0.3) / 0.25, 0, 1);
    const swing = this.see * lerp(0.62, 0.3, wide);
    const pan = this.see * wide;
    // A board landing near him jolts the camera: a few quick, fading shudders
    const jt = now - this.shake.at;
    const jolt = jt < 600 ? this.shake.amp * Math.exp(-jt / 140) : 0;
    camera.position.set(
      x - rig.back * Math.cos(swing) - lag + 3.2 * open,
      rig.cy - 0.35 * this.gust - 1.1 * open + jolt * Math.sin(jt * 0.075),
      camZ - rig.back * Math.sin(swing) - 2 * pan + 0.6 * jolt * Math.sin(jt * 0.11 + 1.3),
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
    const tone = this.toneAt(ran > 0 ? Infinity : x);
    this.setNight(ran > 0 ? NIGHT.run * nightAt(ran) : Math.max(NIGHT.first * (1 - smooth(NIGHT.out0, NIGHT.out1, x)), tone.dusk));
    const g = this.gradePass.uniforms;
    (g.high.value as THREE.Vector3).set(...tone.high);
    (g.shadow.value as THREE.Vector3).set(...tone.shadow);
    g.sat.value = tone.sat;

    // A board he has passed falls over (see topple). Over the path, on a tall screen, only the boards over the path he
    // is on are up: the others are lifted out of sight
    const jumped = Math.abs(x - this.boardX) > 3;
    for (const b of this.boards) {
      if (!b) continue;
      const d = b.sign.x - x;
      let away = 0;
      if (this.overhead) {
        // Where it would grow wider than the frame
        if (d < 24 && d > -3) b.exit = Math.max(-1.4, (Math.abs(b.cz - camZ) + b.w / 2 + 0.15) / this.halfView - this.rigWalk.back);
        away = smooth(0.15, 0.85, Math.abs(f.lane - b.sign.lane));
        // The first board would hang behind the opening words, so it comes down as he sets off and they clear
        if (b === this.boards[0]) away = Math.max(away, 1 - smooth(0.6, 2.4, x));
      } else if (d < 24 && d > -4) {
        // Where it would no longer be whole in the frame: a tall one with its top under the header, one across the
        // other path with its far edge past the side. "Walk for me" stops short of this to read it.
        const reach = Math.abs(b.cz - camZ) + b.w / 2 + 0.25;
        b.exit = Math.max(0.6, b.exitTop, reach / (this.halfView * 0.95) - rig.back);
      }
      this.topple(b, d, now, f.dt, jumped, away);
    }
    this.boardX = x;
    this.settleSmoke(now);
    // The words are drawn sharp only while a board is up somewhere ahead, and only where the street is pixelated
    this.sharpPass.on = this.px > 1 && this.boards.some((b) => b?.group.visible && b.sign.x - x < 70 && b.sign.x - x > -8);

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
      // Left at the kerb, they wave him across, one a beat after another
      if (!withMe && x > CREW.to) c.fig.wave(now / 1000 + c.k * 0.4, smooth(CREW.to + 0.3, CREW.to + 1.6, x - c.k * 0.15) * (1 - smooth(CREW.to + 14, CREW.to + 18, x)));
    }

    // The people on the footpath stand about while he is near enough to see them
    for (const l of this.locals) {
      const seen = l.x > x - 12 && l.x < x + 70;
      l.fig.root.visible = seen;
      if (seen) l.fig.pose(0, 0, STEP / 2);
    }

    // The walking signal across the road changes as he reaches the kerb
    const green = x > CROSSING.from - 3.5;
    if (green !== this.signalOn) {
      this.signalOn = green;
      this.signalGo.color.setHex(green ? 0x35d06a : 0x1d3a26);
      this.signalStop.color.setHex(green ? 0x4a1f1c : 0xff4a3a);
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
        this.bang.visible = walking && !f.game && Math.abs(c.rel - PACE_AT) < 3 && x > NIGHT.traffic;
        this.bang.position.y = 2.7 + 0.09 * Math.sin(this.worldNow * 0.012);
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

    for (const b of this.ibises) this.updateIbis(b, x, this.worldNow);

    const day = Math.floor((x - dayX(1)) / DAY_GAP + 1.5);
    this.setHere(day >= 1 ? Math.min(day, this.opts.today) : 0);

    this.composer.render();
  }

  /** A sky colour for how much night is left: night, then sunrise, then morning. */
  private skyAt(keys: THREE.Color[], n: number) {
    return n > 0.5 ? this.tmp.copy(keys[1]).lerp(keys[2], n * 2 - 1) : this.tmp.copy(keys[0]).lerp(keys[1], n * 2);
  }

  /** The light where he stands: each block's own, crossfaded over the 24 metres round each corner. */
  private toneAt(x: number): Tone {
    const t = this.tone;
    const from = (k: BlockId | "street") => {
      const o = TONES[k];
      t.high = [...o.high];
      t.shadow = [...o.shadow];
      t.sat = o.sat;
      t.dusk = o.dusk;
    };
    const to = (k: BlockId | "street", a: number) => {
      if (a <= 0) return;
      const o = TONES[k];
      for (let i = 0; i < 3; i++) {
        t.high[i] = lerp(t.high[i], o.high[i], a);
        t.shadow[i] = lerp(t.shadow[i], o.shadow[i], a);
      }
      t.sat = lerp(t.sat, o.sat, a);
      t.dusk = lerp(t.dusk, o.dusk, a);
    };
    from("uni");
    for (const id of ["lyra", "chakra", "after"] as const) {
      const c = blockStart(id);
      to(id, smooth(c - 12, c + 12, x));
    }
    // Back to plain daylight on the way to the pad, ready for the run
    to("street", smooth(this.end - 45, this.end - 10, x));
    return t;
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
    for (const m of this.facades) m.emissiveIntensity = 0.9 * n;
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
        (m as Matte).map?.dispose();
        m.dispose();
      }
    });
    this.skyTex.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
