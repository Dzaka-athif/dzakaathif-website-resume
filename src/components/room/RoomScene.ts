import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPixelatedPass } from "three/examples/jsm/postprocessing/RenderPixelatedPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { sections, type SectionId } from "@/content";
import { props, type PropName } from "./props";

/* ------------------------------------------------------------------ */
/* House layout. Units are Kenney tiles (1 = one floor tile).           */
/* The house spans x and z from -4 to 4; outer walls at -x and -z.      */
/*                                                                      */
/*        back (-z)                                                     */
/*   ┌──────────┬──────────┐                                            */
/*   │ BEDROOM  │  GARAGE  │   low inside walls with doorways between   */
/*   ├──  ──────┼────  ────┤   bedroom↔office, office↔gym, gym↔garage   */
/*   │  OFFICE     HOME GYM│                                            */
/*   └──────────┴──────────┘  front (+z, +x) is open to the camera      */
/* ------------------------------------------------------------------ */

type Placement = {
  m?: string; // Kenney model in /public/models (without .glb)
  prop?: PropName; // or a hand-built prop
  p: [number, number, number]; // bottom-centre position
  r?: number; // rotation around Y (radians)
  s?: number; // uniform scale
  sy?: number; // extra vertical scale (low walls)
  tint?: string; // recolour (floors)
  section?: SectionId;
  walk?: boolean; // can be walked over (rugs, mats)
};

const F = 0.05; // top of the floor tiles
const HALF_PI = Math.PI / 2;
const DESK_TOP = F + 0.38;
const HALF = 4; // half the house width
const LOW_WALL = 0.42; // inside walls are scaled down so you can see over them
const WALL_OFFSET = HALF + 0.045;

const FLOOR_TINTS = {
  bedroom: "#8f86b8",
  office: undefined,
  garage: "#8e9099",
  gym: "#5f6478",
};

const furniture: Placement[] = [
  /* ---------- Bedroom (x<0, z<0): about me + say hello ---------- */
  { m: "bedSingle", p: [-3.4, F, -3.36], s: 0.66, section: "personal" },
  { m: "bear", p: [-3.4, F + 0.2, -3.72], s: 0.65, section: "personal" },
  { m: "sideTable", p: [-2.3, F, -3.86], section: "contact" },
  { m: "radio", p: [-2.3, F + 0.38, -3.86], section: "contact" },
  { m: "bookcaseClosedDoors", p: [-0.3, F, -3.2], r: -HALF_PI },
  { m: "rugRound", p: [-2.2, F, -2.0], walk: true },
  { m: "lampRoundFloor", p: [-1.05, F, -3.75] },
  { m: "pottedPlant", p: [-3.7, F, -0.4] },

  /* ---------- Office (x<0, z>0): main work ---------- */
  { m: "desk", p: [-3.7, F, 2.0], r: HALF_PI, section: "work" },
  { m: "computerScreen", p: [-3.84, DESK_TOP, 2.0], r: HALF_PI, section: "work" },
  { m: "computerKeyboard", p: [-3.6, DESK_TOP, 2.02], r: HALF_PI, section: "work" },
  { m: "computerMouse", p: [-3.6, DESK_TOP, 1.78], r: HALF_PI, section: "work" },
  { m: "lampSquareTable", p: [-3.84, DESK_TOP, 2.31], r: HALF_PI, section: "work" },
  { m: "chairDesk", p: [-3.12, F, 2.0], r: -HALF_PI, section: "work" },
  { m: "bookcaseOpen", p: [-3.0, F, 0.2] },
  { m: "books", p: [-3.0, F + 0.88, 0.18] },
  { m: "rugRectangle", p: [-2.1, F, 2.2], r: HALF_PI, walk: true },
  { m: "loungeChair", p: [-1.0, F, 3.3], r: -2.4 },
  { m: "coatRackStanding", p: [-3.75, F, 2.9] },
  { m: "pottedPlant", p: [-0.3, F, 0.35] },

  /* ---------- Garage (x>0, z<0): side projects ---------- */
  { prop: "car", p: [2.5, F, -2.15], section: "projects" },
  { m: "desk", p: [0.33, F, -2.0], r: HALF_PI, section: "projects" },
  { m: "laptop", p: [0.36, DESK_TOP, -2.0], r: HALF_PI, section: "projects" },
  { m: "chairDesk", p: [0.9, F, -2.0], r: -HALF_PI, section: "projects" },
  { m: "washerDryerStacked", p: [0.3, F, -3.7], r: HALF_PI },
  { m: "cardboardBoxClosed", p: [3.62, F, -0.4], r: 0.2 },
  { m: "cardboardBoxClosed", p: [3.65, F, -0.85], r: -0.15 },
  { m: "cardboardBoxOpen", p: [3.15, F, -0.35], r: 0.4 },

  /* ---------- Home gym (x>0, z>0): hobbies ---------- */
  { prop: "treadmill", p: [3.4, F, 1.25], section: "hobby" },
  { prop: "squatRack", p: [1.1, F, 3.35], section: "hobby" },
  { prop: "weightBench", p: [2.45, F, 2.85], section: "hobby" },
  { prop: "dumbbellRack", p: [2.85, F, 0.3], section: "hobby" },
  { prop: "yogaMat", p: [1.35, F, 1.55], walk: true },
  { m: "pottedPlant", p: [3.7, F, 3.7] },
];

/** Floors and walls. Returns the placements plus the inside-wall tiles (for collision). */
function shell() {
  const out: Placement[] = [];
  const insideWalls: Placement[] = [];
  const tiles = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5];

  for (const x of tiles) {
    for (const z of tiles) {
      const tint =
        x < 0 && z < 0 ? FLOOR_TINTS.bedroom : x < 0 ? FLOOR_TINTS.office : z < 0 ? FLOOR_TINTS.garage : FLOOR_TINTS.gym;
      out.push({ m: "floorFull", p: [x, 0, z], tint });
    }
  }

  // Outer walls (full height)
  const back: Record<number, string> = { [-2.5]: "wallWindow", [-1.5]: "wallWindow", 2.5: "wallDoorwayWide" };
  for (const x of tiles) out.push({ m: back[x] ?? "wall", p: [x, 0, -WALL_OFFSET] });
  const left: Record<number, string> = { [-1.5]: "wallWindow", 2.5: "wallWindow", 3.5: "wallDoorway" };
  for (const z of tiles) out.push({ m: left[z] ?? "wall", p: [-WALL_OFFSET, 0, z], r: HALF_PI });

  // Inside walls (low), with doorway gaps
  const gapsX0 = [1.5]; // office ↔ gym, along x = 0
  const gapsZ0 = [-1.5, 1.5]; // bedroom ↔ office, garage ↔ gym, along z = 0
  for (const z of tiles) {
    if (gapsX0.includes(z)) continue;
    insideWalls.push({ m: "wall", p: [0, 0, z], r: HALF_PI, sy: LOW_WALL });
  }
  for (const x of tiles) {
    if (gapsZ0.includes(x)) continue;
    insideWalls.push({ m: "wall", p: [x, 0, 0], sy: LOW_WALL });
  }
  return { out: [...out, ...insideWalls], insideWalls };
}

/* ------------------------------------------------------------------ */
/* Ordered (Bayer 4×4) dither + colour quantisation, applied per pixel  */
/* block so it lines up with the pixelated render.                      */
/* ------------------------------------------------------------------ */

const DitherShader = {
  uniforms: {
    tDiffuse: { value: null },
    pixelSize: { value: 3 },
    levels: { value: 7 },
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
    uniform float pixelSize;
    uniform float levels;
    varying vec2 vUv;

    float bayer4(vec2 p) {
      int x = int(mod(p.x, 4.0));
      int y = int(mod(p.y, 4.0));
      int i = x + y * 4;
      float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
      return m[i] / 16.0;
    }

    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 cell = floor(gl_FragCoord.xy / pixelSize);
      float t = bayer4(cell) - 0.5;
      vec3 q = floor(c.rgb * levels + t + 0.5) / levels;
      gl_FragColor = vec4(clamp(q, 0.0, 1.0), 1.0);
    }
  `,
};

/* ------------------------------------------------------------------ */

export type RoomCallbacks = {
  onHover?: (id: SectionId | null, x: number, y: number) => void;
  onSelect?: (id: SectionId) => void;
  /** Fires every frame: the thing the person is standing next to, and where their head is on screen. */
  onNear?: (id: SectionId | null, x: number, y: number) => void;
  onProgress?: (fraction: number) => void;
  onReady?: () => void;
  onError?: (err: unknown) => void;
};

type Tween = {
  from: { target: THREE.Vector3; zoom: number };
  to: { target: THREE.Vector3; zoom: number };
  start: number;
  duration: number;
};

const HOME_TARGET = new THREE.Vector3(0, 0.3, 0);
const CAMERA_DIR = new THREE.Vector3(1, 0.82, 1).normalize();
const FOLLOW_ZOOM = 1.8;
const ATTRACT_ZOOM = 1.05;
const ATTRACT_POLAR = Math.acos(CAMERA_DIR.y);

export type SceneMode = "attract" | "play";
const FOCUS_ZOOM = 2.6;

// Walkable floor (inside the outer walls, short of the open front edges)
const BOUNDS = { minX: -HALF + 0.12, maxX: HALF - 0.1, minZ: -HALF + 0.12, maxZ: HALF - 0.1 };
const PLAYER_RADIUS = 0.12;
const PLAYER_SPEED = 1.7;
const REACH = 0.36; // how close you must stand to use something
const UP = new THREE.Vector3(0, 1, 0);

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
type Dir = "up" | "down" | "left" | "right";
const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  s: "down",
  a: "left",
  d: "right",
  W: "up",
  S: "down",
  A: "left",
  D: "right",
};

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class RoomScene {
  private container: HTMLElement;
  private cb: RoomCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.OrthographicCamera;
  private controls: OrbitControls;
  private composer: EffectComposer;
  private pixelPass: RenderPixelatedPass;
  private ditherPass: ShaderPass;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(9, 9);
  private pointerClient = { x: 0, y: 0 };
  private downAt: { x: number; y: number } | null = null;
  private interactive: THREE.Mesh[] = [];
  private sectionMeshes = new Map<SectionId, THREE.Mesh[]>();
  private sectionCentres = new Map<SectionId, THREE.Vector3>();
  private markers = new Map<SectionId, THREE.Mesh>();
  private hovered: SectionId | null = null;
  private focused: SectionId | null = null;
  private following = false;
  private mode: SceneMode = "attract";
  private tween: Tween | null = null;
  private raf = 0;
  private resizeObserver: ResizeObserver;
  private disposed = false;
  private reducedMotion: boolean;
  private viewHeight = 9;
  private clock = new THREE.Clock();

  // the person
  private player = new THREE.Group();
  private limbs!: { legL: THREE.Object3D; legR: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D };
  private walkPhase = 0;
  private held = new Set<Dir>();
  private obstacles: Rect[] = [];
  private sectionRects = new Map<SectionId, Rect>();
  private near: SectionId | null = null;
  private highlighted: SectionId | null = null;

  constructor(container: HTMLElement, cb: RoomCallbacks = {}) {
    this.container = container;
    this.cb = cb;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const { clientWidth: w, clientHeight: h } = container;

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.domElement.className = "pixelated block h-full w-full touch-none";
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color("#0b1020");

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
    this.camera.position.copy(HOME_TARGET).addScaledVector(CAMERA_DIR, 40);
    this.camera.lookAt(HOME_TARGET);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(HOME_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minAzimuthAngle = 0.12;
    this.controls.maxAzimuthAngle = HALF_PI - 0.12;
    this.controls.minPolarAngle = 0.55;
    this.controls.maxPolarAngle = 1.2;
    this.controls.minZoom = 0.8;
    this.controls.maxZoom = 4;
    this.controls.rotateSpeed = 0.6;
    this.controls.enabled = false; // starts as the landing-page background
    this.camera.zoom = ATTRACT_ZOOM;
    this.camera.updateProjectionMatrix();

    this.composer = new EffectComposer(this.renderer);
    this.pixelPass = new RenderPixelatedPass(this.pixelSizeFor(w), this.scene, this.camera, {
      normalEdgeStrength: 0.35,
      depthEdgeStrength: 0.5,
    });
    this.composer.addPass(this.pixelPass);
    this.composer.addPass(new OutputPass());
    this.ditherPass = new ShaderPass(DitherShader);
    this.composer.addPass(this.ditherPass);

    this.resize();
    this.addLights();
    this.addStars();
    this.addBase();
    this.addPlayer();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    const el = this.renderer.domElement;
    el.addEventListener("pointermove", this.onPointerMove);
    el.addEventListener("pointerdown", this.onPointerDown);
    el.addEventListener("pointerup", this.onPointerUp);
    el.addEventListener("pointerleave", this.onPointerLeave);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);

    this.load().catch((err) => this.cb.onError?.(err));
    this.loop();
  }

  /* ---------------------------- setup ------------------------------ */

  private pixelSizeFor(width: number) {
    return width < 640 ? 2 : 3;
  }

  private addLights() {
    this.scene.add(new THREE.HemisphereLight("#8796e0", "#2b2440", 1.5));

    const moon = new THREE.DirectionalLight("#c3ccff", 1.5);
    moon.position.set(8, 12, 9);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    const s = moon.shadow.camera;
    s.left = -6.5;
    s.right = 6.5;
    s.top = 6.5;
    s.bottom = -6.5;
    s.near = 1;
    s.far = 40;
    moon.shadow.bias = -0.002;
    this.scene.add(moon);

    const point = (color: string, intensity: number, distance: number, x: number, y: number, z: number) => {
      const l = new THREE.PointLight(color, intensity, distance, 1.5);
      l.position.set(x, y, z);
      this.scene.add(l);
    };
    point("#ffc88a", 1.6, 3.2, -1.05, F + 0.95, -3.75); // bedroom floor lamp
    point("#ffb46b", 0.6, 1.6, -3.55, DESK_TOP + 0.3, 2.31); // office desk lamp
    point("#8fd8ff", 0.8, 1.4, -3.45, DESK_TOP + 0.2, 2.0); // monitor glow
    point("#ffe2b0", 1.0, 3.6, -1.8, 1.1, 2.0); // office ceiling
    point("#dfe7ff", 1.4, 4.2, 2.0, 1.2, -2.0); // garage strip light
    point("#ffd9a0", 1.3, 4.2, 2.0, 1.2, 2.0); // gym
  }

  private addStars() {
    const count = 520;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // scatter on a big shell behind the house (away from the camera)
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 - 0.25, Math.random() - 0.5).normalize();
      if (v.dot(CAMERA_DIR) > -0.05) v.addScaledVector(CAMERA_DIR, -2 * v.dot(CAMERA_DIR) - 0.3).normalize();
      v.multiplyScalar(55);
      pos.set([v.x, v.y, v.z], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: "#e8ecff", size: 1.2, sizeAttenuation: false });
    this.scene.add(new THREE.Points(geo, mat));
  }

  private addBase() {
    // A dark slab under the floor so the house reads as a floating diorama.
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(HALF * 2 + 0.2, 0.35, HALF * 2 + 0.2),
      new THREE.MeshStandardMaterial({ color: "#2a2346", roughness: 1 }),
    );
    base.position.set(-0.05, -0.175, -0.05);
    base.receiveShadow = true;
    this.scene.add(base);
  }

  /** A small blocky person, built from boxes so it matches the pixel look. */
  private addPlayer() {
    const mat = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    const box = (w: number, h: number, d: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };
    const skin = mat("#d9a273");
    const shirt = mat("#f2c94c");
    const pants = mat("#2c3866");
    const shoes = mat("#1a1a24");
    const hair = mat("#21160f");
    const eye = mat("#14141c");

    const LEG = 0.28;
    const TORSO = 0.25;
    const HEAD = 0.18;

    // legs pivot at the hip
    const leg = (x: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, LEG, 0);
      const l = box(0.085, LEG - 0.04, 0.095, pants);
      l.position.y = -(LEG - 0.04) / 2;
      const shoe = box(0.09, 0.04, 0.12, shoes);
      shoe.position.set(0, -LEG + 0.02, 0.012);
      pivot.add(l, shoe);
      return pivot;
    };
    const legL = leg(-0.055);
    const legR = leg(0.055);

    const torso = box(0.23, TORSO, 0.13, shirt);
    torso.position.y = LEG + TORSO / 2;

    // arms pivot at the shoulder
    const arm = (x: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, LEG + TORSO - 0.02, 0);
      const sleeve = box(0.065, 0.1, 0.075, shirt);
      sleeve.position.y = -0.05;
      const forearm = box(0.06, 0.13, 0.07, skin);
      forearm.position.y = -0.165;
      pivot.add(sleeve, forearm);
      return pivot;
    };
    const armL = arm(-0.15);
    const armR = arm(0.15);

    const head = new THREE.Group();
    head.position.y = LEG + TORSO + HEAD / 2 + 0.01;
    const face = box(HEAD, HEAD, HEAD, skin);
    const hairTop = box(HEAD + 0.02, 0.05, HEAD + 0.02, hair);
    hairTop.position.y = HEAD / 2;
    const hairBack = box(HEAD + 0.02, HEAD * 0.45, 0.035, hair);
    hairBack.position.set(0, HEAD * 0.26, -HEAD / 2 - 0.005);
    const eyeL = box(0.025, 0.035, 0.01, eye);
    eyeL.position.set(-0.04, 0.01, HEAD / 2 + 0.003);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.04;
    head.add(face, hairTop, hairBack, eyeL, eyeR);

    this.player.add(legL, legR, torso, armL, armR, head);
    this.player.position.set(-1.6, F, 1.4); // in the office, by the doorway to the gym
    this.player.rotation.y = Math.PI / 4; // facing the camera
    this.limbs = { legL, legR, armL, armR };
    this.scene.add(this.player);
  }

  private async load() {
    const { out: shellItems, insideWalls } = shell();
    const all = [...shellItems, ...furniture];
    const names = [...new Set(all.flatMap((a) => (a.m ? [a.m] : [])))];
    const loader = new GLTFLoader();
    const cache = new Map<string, THREE.Object3D>();
    let done = 0;

    await Promise.all(
      names.map(async (name) => {
        const gltf = await loader.loadAsync(`/models/${name}.glb`);
        cache.set(name, gltf.scene);
        done++;
        this.cb.onProgress?.(done / names.length);
      }),
    );
    if (this.disposed) return;

    const tinted = new Map<string, THREE.Material>();
    const tintMaterial = (m: THREE.Material, colour: string) => {
      const key = `${m.uuid}:${colour}`;
      if (!tinted.has(key)) {
        const c = m.clone();
        if (c instanceof THREE.MeshStandardMaterial) c.color.set(colour);
        tinted.set(key, c);
      }
      return tinted.get(key)!;
    };

    for (const item of all) {
      let obj: THREE.Object3D;
      if (item.prop) {
        obj = props[item.prop]();
      } else {
        const src = item.m ? cache.get(item.m) : undefined;
        if (!src) continue;
        obj = src.clone(true);
        const box = new THREE.Box3().setFromObject(obj);
        const c = box.getCenter(new THREE.Vector3());
        obj.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
      }

      const g = new THREE.Group();
      g.add(obj);
      g.position.set(...item.p);
      g.rotation.y = item.r ?? 0;
      const s = item.s ?? 1;
      g.scale.set(s, s * (item.sy ?? 1), s);

      const isStructure = !!item.m && (item.m.startsWith("wall") || item.m.startsWith("floor"));
      if ((furniture.includes(item) && !item.walk) || insideWalls.includes(item)) {
        g.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(g);
        this.obstacles.push({ minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z });
      }

      g.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.castShadow = !isStructure;
        o.receiveShadow = true;
        if (item.tint) {
          o.material = Array.isArray(o.material)
            ? o.material.map((m) => tintMaterial(m, item.tint!))
            : tintMaterial(o.material, item.tint);
        }
        if (item.section) {
          // own materials so highlighting one object doesn't light up its twins
          o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            if (m instanceof THREE.MeshStandardMaterial) {
              m.userData.baseEmissive = m.emissive.clone();
              m.userData.baseIntensity = m.emissiveIntensity;
            }
          }
          o.userData.section = item.section;
          this.interactive.push(o);
          const list = this.sectionMeshes.get(item.section) ?? [];
          list.push(o);
          this.sectionMeshes.set(item.section, list);
        }
      });
      this.scene.add(g);
    }

    // Close the seam where the back and left walls meet, using the wall's own material.
    let wallMat: THREE.Material | undefined;
    cache.get("wall")?.traverse((o) => {
      if (!wallMat && o instanceof THREE.Mesh) wallMat = Array.isArray(o.material) ? o.material[0] : o.material;
    });
    const wallH = new THREE.Box3().setFromObject(cache.get("wall")!).max.y;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, wallH, 0.1), wallMat);
    post.position.set(-WALL_OFFSET, wallH / 2, -WALL_OFFSET);
    post.receiveShadow = true;
    this.scene.add(post);

    this.scene.updateMatrixWorld(true);
    for (const s of sections) {
      const meshes = this.sectionMeshes.get(s.id);
      if (!meshes?.length) continue;
      const box = new THREE.Box3();
      meshes.forEach((m) => box.expandByObject(m));
      const centre = box.getCenter(new THREE.Vector3());
      this.sectionCentres.set(s.id, centre);
      this.sectionRects.set(s.id, { minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z });

      const marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.08),
        new THREE.MeshBasicMaterial({ color: s.color }),
      );
      marker.position.set(centre.x, box.max.y + 0.25, centre.z);
      marker.userData.baseY = marker.position.y;
      marker.userData.section = s.id;
      this.scene.add(marker);
      this.markers.set(s.id, marker);
      this.interactive.push(marker);
    }

    this.cb.onReady?.();
  }

  /* --------------------------- events ------------------------------ */

  private onPointerMove = (e: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.pointerClient = { x: e.clientX, y: e.clientY };
  };

  private onPointerDown = (e: PointerEvent) => {
    this.downAt = { x: e.clientX, y: e.clientY };
    this.onPointerMove(e);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.downAt) return;
    const moved = Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y);
    this.downAt = null;
    if (moved > 6) return;
    this.onPointerMove(e);
    const hit = this.pick();
    if (hit) this.cb.onSelect?.(hit);
  };

  private onPointerLeave = () => {
    this.pointer.set(9, 9);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const dir = KEY_DIRS[e.key];
    if (!dir || this.mode !== "play") return;
    if (e.key.startsWith("Arrow")) e.preventDefault();
    this.held.add(dir);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const dir = KEY_DIRS[e.key];
    if (dir) this.held.delete(dir);
  };

  private onBlur = () => this.held.clear();

  /** For on-screen arrow buttons on touch devices. */
  setHeld(dir: Dir, down: boolean) {
    if (down && this.mode === "play") this.held.add(dir);
    else this.held.delete(dir);
  }

  private blocked(x: number, z: number) {
    if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) return true;
    const r = PLAYER_RADIUS;
    return this.obstacles.some((o) => x > o.minX - r && x < o.maxX + r && z > o.minZ - r && z < o.maxZ + r);
  }

  private playerTarget() {
    return new THREE.Vector3(this.player.position.x, 0.35, this.player.position.z);
  }

  private updatePlayer(dt: number) {
    const p = this.player.position;
    const ix = (this.held.has("right") ? 1 : 0) - (this.held.has("left") ? 1 : 0);
    const iy = (this.held.has("up") ? 1 : 0) - (this.held.has("down") ? 1 : 0);
    const moving = ix !== 0 || iy !== 0;

    if (moving) {
      // screen-relative: "up" walks away from the camera
      const forward = this.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
      const right = new THREE.Vector3().crossVectors(forward, UP).normalize();
      const move = forward.multiplyScalar(iy).addScaledVector(right, ix).normalize();
      const step = PLAYER_SPEED * dt;
      const nx = p.x + move.x * step;
      const nz = p.z + move.z * step;
      if (!this.blocked(nx, p.z)) p.x = nx;
      if (!this.blocked(p.x, nz)) p.z = nz;

      const target = Math.atan2(move.x, move.z);
      let diff = target - this.player.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.player.rotation.y += diff * Math.min(1, dt * 14);
      this.walkPhase += dt * 11;

      // first steps: zoom in and start following
      if (!this.following && !this.focused) {
        this.following = true;
        this.tweenTo(this.playerTarget(), Math.max(this.camera.zoom, FOLLOW_ZOOM), 600);
      }
    }

    // swing limbs while walking, settle when standing
    const swing = moving ? Math.sin(this.walkPhase) * 0.65 : 0;
    const k = Math.min(1, dt * 12);
    const { legL, legR, armL, armR } = this.limbs;
    legL.rotation.x += (swing - legL.rotation.x) * k;
    legR.rotation.x += (-swing - legR.rotation.x) * k;
    armL.rotation.x += (-swing * 0.8 - armL.rotation.x) * k;
    armR.rotation.x += (swing * 0.8 - armR.rotation.x) * k;
    this.player.position.y = F + (moving ? Math.abs(Math.sin(this.walkPhase)) * 0.015 : 0);

    // what's within reach?
    let best: SectionId | null = null;
    let bestD = REACH;
    this.sectionRects.forEach((r, id) => {
      const dx = Math.max(r.minX - p.x, 0, p.x - r.maxX);
      const dz = Math.max(r.minZ - p.z, 0, p.z - r.maxZ);
      const d = Math.hypot(dx, dz);
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    });
    this.near = best;

    const head = p.clone().add(new THREE.Vector3(0, 0.95, 0)).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.cb.onNear?.(
      this.near,
      rect.left + ((head.x + 1) / 2) * rect.width,
      rect.top + ((1 - head.y) / 2) * rect.height,
    );
  }

  private pick(): SectionId | null {
    if (this.mode !== "play") return null;
    if (Math.abs(this.pointer.x) > 1 || Math.abs(this.pointer.y) > 1) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.interactive, false)[0];
    return (hit?.object.userData.section as SectionId | undefined) ?? null;
  }

  private setHovered(id: SectionId | null) {
    if (id !== this.hovered) {
      this.hovered = id;
      this.renderer.domElement.style.cursor = id ? "pointer" : "grab";
    }
    const glowId = id ?? this.near;
    if (glowId === this.highlighted) return;
    if (this.highlighted) this.highlight(this.highlighted, 0);
    this.highlighted = glowId;
    if (glowId) this.highlight(glowId, 0.28);
  }

  private highlight(id: SectionId, amount: number) {
    const colour = new THREE.Color(sections.find((s) => s.id === id)?.color ?? "#ffffff");
    for (const mesh of this.sectionMeshes.get(id) ?? []) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        if (amount > 0) {
          m.emissive.copy(colour);
          m.emissiveIntensity = amount;
        } else {
          m.emissive.copy(m.userData.baseEmissive ?? new THREE.Color(0));
          m.emissiveIntensity = m.userData.baseIntensity ?? 1;
        }
      }
    }
  }

  /* --------------------------- camera ------------------------------ */

  /** Move the orbit target without changing the viewing angle. */
  private setTarget(v: THREE.Vector3) {
    const delta = v.clone().sub(this.controls.target);
    this.controls.target.add(delta);
    this.camera.position.add(delta);
  }

  private tweenTo(target: THREE.Vector3, zoom: number, duration = 700) {
    this.tween = {
      from: { target: this.controls.target.clone(), zoom: this.camera.zoom },
      to: { target, zoom },
      start: performance.now(),
      duration: this.reducedMotion ? 1 : duration,
    };
  }

  /** attract = slowly drifting landing-page background; play = zoom in on the person and follow them. */
  setMode(mode: SceneMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.held.clear();
    this.focused = null;
    this.markers.forEach((m) => (m.visible = true));
    if (mode === "play") {
      this.controls.enabled = true;
      this.following = true;
      this.tweenTo(this.playerTarget(), FOLLOW_ZOOM, 1100);
    } else {
      this.controls.enabled = false;
      this.following = false;
      this.tweenTo(HOME_TARGET.clone(), ATTRACT_ZOOM, 1100);
    }
  }

  /** Background mode: sway gently around the house. */
  private drift(t: number, dt: number) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    const theta = Math.PI / 4 + (this.reducedMotion ? 0 : Math.sin(t * 0.12) * 0.3);
    const k = 1 - Math.exp(-dt * 2);
    sph.theta += (theta - sph.theta) * k;
    sph.phi += (ATTRACT_POLAR - sph.phi) * k;
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(sph));
    this.camera.lookAt(this.controls.target);
  }

  /** Fly to a section (or back to the person / the whole house).
   *  offset is a fraction of the view to push the object away from centre
   *  (e.g. left of a right-hand panel). */
  focus(id: SectionId | null, offset: { x: number; y: number } = { x: 0, y: 0 }) {
    this.focused = id;
    this.markers.forEach((m, key) => (m.visible = key !== id));
    const centre = id ? this.sectionCentres.get(id) : null;

    if (!centre) {
      if (this.following) this.tweenTo(this.playerTarget(), Math.max(FOLLOW_ZOOM, Math.min(this.camera.zoom, 2.4)));
      else this.tweenTo(HOME_TARGET.clone(), 1);
      return;
    }

    const zoom = FOCUS_ZOOM;
    const target = centre.clone();
    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    const viewW = (this.viewHeight * aspect) / zoom;
    const viewH = this.viewHeight / zoom;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    target.addScaledVector(right, offset.x * viewW).addScaledVector(up, offset.y * viewH);
    this.tweenTo(target, zoom);
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    // keep the whole house in view on tall (phone) screens
    this.viewHeight = Math.max(8.6, 12 / aspect);
    this.camera.left = (-this.viewHeight * aspect) / 2;
    this.camera.right = (this.viewHeight * aspect) / 2;
    this.camera.top = this.viewHeight / 2;
    this.camera.bottom = -this.viewHeight / 2;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    const px = this.pixelSizeFor(w);
    this.pixelPass.setPixelSize(px);
    this.ditherPass.uniforms.pixelSize.value = px;
  }

  /* ---------------------------- loop ------------------------------- */

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;
    this.updatePlayer(dt);

    if (this.tween) {
      const k = Math.min(1, (performance.now() - this.tween.start) / this.tween.duration);
      const e = ease(k);
      this.setTarget(new THREE.Vector3().lerpVectors(this.tween.from.target, this.tween.to.target, e));
      this.camera.zoom = THREE.MathUtils.lerp(this.tween.from.zoom, this.tween.to.zoom, e);
      this.camera.updateProjectionMatrix();
      if (k >= 1) this.tween = null;
    } else if (this.following && !this.focused) {
      const goal = this.playerTarget();
      this.setTarget(this.controls.target.clone().lerp(goal, 1 - Math.exp(-dt * 6)));
    }
    if (this.mode === "attract") this.drift(t, dt);
    else this.controls.update();

    if (!this.reducedMotion) {
      this.markers.forEach((m, key) => {
        const phase = sections.findIndex((s) => s.id === key);
        m.position.y = m.userData.baseY + Math.sin(t * 2.2 + phase) * 0.05;
        m.rotation.y = t * 1.5 + phase;
      });
    }

    const hit = this.pick();
    this.setHovered(hit);
    this.cb.onHover?.(hit, this.pointerClient.x, this.pointerClient.y);

    this.composer.render();
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener("pointermove", this.onPointerMove);
    el.removeEventListener("pointerdown", this.onPointerDown);
    el.removeEventListener("pointerup", this.onPointerUp);
    el.removeEventListener("pointerleave", this.onPointerLeave);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    this.controls.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m: THREE.Material) => m.dispose());
      }
    });
    this.composer.dispose();
    this.renderer.dispose();
    el.remove();
  }
}
