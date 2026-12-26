/**
 * The 3D car. The only file that uses three.js, and pages/Car3D.tsx loads it on demand, so nobody else downloads it.
 * The model is Pit Wall's own design, built by scripts/car3d/build_car.py.
 */
import {
  Box3, CanvasTexture, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Quaternion, Raycaster, Scene, SRGBColorSpace, TextureLoader, Vector2, Vector3, Vector4, WebGLRenderer, type Material, type Object3D,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import carUrl from '../assets/car.glb?url';
import shadowUrl from '../assets/car-shadow.jpg?url';
import { createAir, createArrows } from './carAir';
import { createDash, type Dash } from './carDash';
import type { CarPaint } from './carPaint';
import { CAR_PARTS, partOf, type CarPart } from './carParts';
import { createGhost } from './carGhost';
import { createRoad } from './carRoad';
import { addSteer, steerShader, WHEEL } from './carSteer';
import type { Hands } from './lapHands';
import { PATTERN_GLSL, PATTERNS } from './carPatterns';

export type CarView = 'front' | 'side' | 'rear' | 'top' | 'cockpit' | 'driver' | 'chase';

export type Follow = 'tow' | 'corner';

export interface CarScene {
  paint: (paint: CarPaint, number: string) => void;
  explode: (on: boolean) => void;
  /** Straight mode: the flaps on both wings lie flatter. */
  flaps: (open: boolean) => void;
  select: (part: CarPart | null) => void;
  view: (v: CarView) => void;
  /** The air streaming around the car at this speed in km/h, or null for none. `density` is 1 for standard air. */
  air: (speed: number | null, density?: number) => void;
  /**
   * A second car behind this one, or null for none: 'tow' shows what it gains on a straight, 'corner' what it loses in a corner.
   * `gap` is 0 for right behind and 1 for far back.
   */
  follow: (what: Follow | null, gap: number) => void;
  /** The colour of the band on the tyres. */
  tyres: (colour: string) => void;
  /** Real readings on the steering wheel's display, or null for the drawn one. */
  dash: (d: Dash | null) => void;
  /** The road to drive on (see lib/lapRoad), or null for the studio. */
  road: (line: [number, number, number][] | null) => void;
  /** What the driver's hands press (see lib/lapHands). */
  hands: (h: Hands) => void;
  /** The colour of a rival on the same road, or null for none. */
  rival: (colour: string | null) => void;
  /** How far along the road the car is, in metres, and where the rival is (see lib/lapRival). */
  drive: (along: number, rival?: { along: number; across: number }) => void;
  dispose: () => void;
}

type Inside = 'cockpit' | 'driver';
/** The views with a place of their own. The others turn around the car. */
type Fixed = Inside | 'chase';
type Outside = Exclude<CarView, Fixed>;
const isInside = (v: CarView | null): v is Inside => v === 'cockpit' || v === 'driver';
const isFixed = (v: CarView): v is Fixed => isInside(v) || v === 'chase';
const VIEWS: Record<Outside, Vector3> = {
  front: new Vector3(6.6, 2.4, -4.6).normalize(),
  side: new Vector3(0, 0.9, -8).normalize(),
  rear: new Vector3(-6.4, 2.6, -4.6).normalize(),
  top: new Vector3(0, 8, -0.01).normalize(),
};
/** The middle of the car. */
const MIDDLE = new Vector3(0.1, 0.4, 0);
/** How wide the camera sees around the car, in degrees. */
const LENS = 30;
/** The views from inside. Cockpit: from just above the driver's visor to the steering wheel. Driver: from the visor over the wheel to the road. */
const SEATS: Record<Inside, { from: Vector3; at: Vector3; lens: number }> = {
  cockpit: { from: new Vector3(0.46, 0.93, 0), at: WHEEL, lens: 50 },
  driver: { from: new Vector3(0.53, 0.815, 0), at: new Vector3(1.5, 0.52, 0), lens: 74 },
};
/** The chase camera drives on the road this far behind the middle of the car and this high above it, in metres. */
const CHASE = { back: 6.8, up: 1.9 };
/** How far the camera sees, in metres: in the studio, and on the road. */
const NEAR_BY = 60;
const FAR_AWAY = 900;
const TYRE_RADIUS = 0.358;
const WHEELBASE = 3.4;
/** How far the steering wheel turns for each degree of the front wheels, and at most (radians). Our own choice: teams do not publish theirs. */
const STEERING = 9;
const FULL_LOCK = 0.95;
/** The way in and out bends around this point above the back of the car, so the camera does not go through the halo. */
const OVER = new Vector3(-2.5, 3, -2);
const FLIGHT_MS = 1600;
/** From one car to the next when they touch, and the smallest and largest gap drawn: shorter than in a race, or they would not fit the picture. */
const CAR_LENGTH = 5.4;
const GAP = [1.4, 4.4];

/** The turn when the page opens: from this far round (radians) to the front view, in this many milliseconds. */
const SWEEP = 1.7;
const SWEEP_MS = 4800;

/**
 * Where the name of each part points when the car is pulled apart, on the car in one piece. The last number counts from the
 * middle outwards, to the side you are looking at. A small screen has room for only the first few.
 */
const NAMED: [CarPart, number, number, number][] = [
  ['front_wing', 2.55, 0.17, 0.55], ['rear_wing', -2.25, 0.93, 0.3], ['engine_cover', -0.75, 0.88, 0], ['floor', -0.1, 0.07, 0.7],
  ['wheels', 1.7, 0.7, 0.8], ['nose', 2.15, 0.47, 0], ['driver', 0.36, 0.86, 0], ['sidepods', -0.1, 0.59, 0.5], ['battery', -0.47, 0.24, 0],
  ['halo', 0.6, 0.89, 0.24], ['power_unit', -1.1, 0.46, 0.1], ['monocoque', 1.15, 0.66, 0.05], ['suspension', 1.72, 0.42, 0.4],
];
type Box = { l: number; r: number; t: number; b: number };
/** The height of a name with the gap below it, in pixels. */
const NAME_ROW = 24;

type Shade = Exclude<keyof CarPaint, 'pattern' | 'number' | 'coverNumber'>;

/** The painted body objects, as the patterns count them (see PATTERN_GLSL). */
const SHELL: Record<string, number> = { nose: 0, monocoque: 0, engine_cover: 1, sidepods: 2, front_wing: 3, rear_wing: 3, halo: 3 };
/** Which paint a surface of a part takes, or nothing for bare carbon, tyres, the helmet and other parts that never change. */
function paintFor(object: CarPart, material: string): Shade | undefined {
  if (object === 'halo') return 'halo';
  if (material === 'team') return object === 'front_wing' ? 'wing' : object === 'rear_wing' ? 'tail' : SHELL[object] !== undefined || object === 'driver' ? 'main' : 'trim';
  if (SHELL[object] < 3 && material === 'body') return 'body';
  if (SHELL[object] < 3 && material === 'white') return 'stripe';
}

export async function createCar(host: HTMLElement, onPick: (part: CarPart | null) => void, onView: (v: CarView | null) => void): Promise<CarScene> {
  const [gltf, contact] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(carUrl),
    new TextureLoader().loadAsync(shadowUrl),
    document.fonts.load('800 100px "Barlow Condensed"', '0123456789').catch(() => []),
  ]);
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.toneMapping = NeutralToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = 0.5;
  const key = new DirectionalLight('#ffffff', 2.2);
  key.position.set(4, 7, -5);
  const rim = new DirectionalLight('#dfe8ff', 1.6);
  rim.position.set(-6, 4, 6);
  const edge = new DirectionalLight('#ffffff', 2);
  scene.add(key, rim, edge, gltf.scene);

  // The soft shading stored in the model: how much light reaches each point, with the car in one piece (red) and with each part on its own (green).
  const uAlone = { value: 0 };
  const uSteer = { value: 0 };
  const uHands = { value: new Vector4() };
  const shade = (material: Material) => {
    const before = material.onBeforeCompile;
    // three.js tells shaders apart by this text, and the step below reads the same for painted and plain parts.
    const key = before.toString();
    material.customProgramCacheKey = () => key;
    material.onBeforeCompile = (shader, r) => {
      before.call(material, shader, r);
      shader.uniforms.uAlone = uAlone;
      Object.assign(shader.uniforms, { uSteer, uHands });
      shader.vertexShader = steerShader(shader.vertexShader);
      shader.fragmentShader = `uniform float uAlone;\n${shader.fragmentShader
        .replace('#include <color_fragment>', '')
        .replace('#include <opaque_fragment>', 'outgoingLight *= 0.3 + 0.7 * mix(vColor.r, vColor.g, uAlone);\n#include <opaque_fragment>')}`;
    };
  };
  // The car: each named object with where it starts, how far it moves when pulled apart, and its own materials.
  const painted: { material: MeshStandardMaterial; as: Shade }[] = [];
  const look = { uMain: { value: new Color() }, uBody: { value: new Color() }, uStripe: { value: new Color() }, uAccent: { value: new Color() }, uExtra: { value: new Color() }, uLift: { value: false } };
  gltf.scene.updateMatrixWorld(true);
  // The driver's number: one square on the nose, and two side by side for the left and right of the engine cover.
  const digits = (squares: number) => {
    const texture = new CanvasTexture(Object.assign(document.createElement('canvas'), { width: 256 * squares, height: 256 }));
    texture.colorSpace = SRGBColorSpace;
    texture.flipY = false;
    texture.anisotropy = 4;
    return texture;
  };
  const numbers: Record<string, CanvasTexture> = { number: digits(1), number_side: digits(2) };
  const ghost = new MeshBasicMaterial({ color: '#8b96a5', transparent: true, opacity: 0.07, depthWrite: false });
  const materials = new Set<Material>([ghost]);
  // Black parts would vanish against the dark page when shown on their own, so they turn grey then.
  const lit = new Map<Material, Material>();
  const shaded = new Set<Material>();
  const parts = gltf.scene.children.map((object) => {
    const name = partOf(object.name);
    const [x, y, z] = object.userData.explode as [number, number, number];
    const h = object.userData.hinge as number[] | undefined;
    const hinge = h && { at: new Vector3(h[0], h[2], -h[1]), axis: new Vector3(h[3], h[5], -h[4]), angle: (-h[6] * Math.PI) / 180, home: object.quaternion.clone() };
    const meshes: { mesh: Mesh; material: Material }[] = [];
    object.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      if (name === 'driver' || name === 'monocoque') addSteer(o.geometry, name, o.matrixWorld);
      let material = o.material as MeshStandardMaterial;
      const as = paintFor(name, material.name);
      if (as) {
        material = material.clone();
        material.metalness = 0;
        material.defines = { ...material.defines, uPattern: 0 };
        painted.push({ material, as });
        const place = SHELL[name];
        if (place !== undefined) {
          // Where the mesh sits on the car in one piece, so the pattern stays with it when the car is pulled apart.
          const own = { uCar: { value: o.matrixWorld.clone() }, uKind: { value: as === 'body' ? 0 : as === 'stripe' ? 2 : 1 }, uPart: { value: place } };
          material.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, look, own);
            shader.vertexShader = `uniform mat4 uCar;\nvarying vec3 vCar;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = (uCar * vec4(position, 1.0)).xyz;')}`;
            shader.fragmentShader = `${PATTERN_GLSL}${shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = smoothLivery(diffuseColor.rgb);')}`;
          };
        }
        o.material = material;
      }
      materials.add(material);
      // Bare carbon mirrors the bright studio and turns silver without this.
      if (material.name === 'carbon' && !as) Object.assign(material, { color: new Color('#101318'), roughness: 0.75, metalness: 0, clearcoat: 0, specularIntensity: 0.35 });
      // The thin wing flaps are too curved for glossy lacquer: it breaks up into bright patches.
      if (name === 'front_wing' && (as || material.name === 'body')) {
        if (!as) o.material = material = material.clone();
        Object.assign(material, { roughness: 0.7, metalness: 0, clearcoat: 0, specularIntensity: 0.4 });
        materials.add(material);
      }
      // The suit is cloth, not paint.
      if (name === 'driver' && as) Object.assign(material, { roughness: 0.9, clearcoat: 0, specularIntensity: 0.3 });
      if (material.name === 'light') Object.assign(material, { emissive: material.color, emissiveIntensity: 0.8 });
      if (numbers[material.name]) Object.assign(material, { map: numbers[material.name], transparent: true, depthWrite: false });
      if (!lit.has(material) && !as && Math.max(material.color.r, material.color.g, material.color.b) < 0.05) {
        const m = material.clone();
        m.color.lerp(new Color('#8f9cae'), material.name === 'rubber' ? 0.25 : 0.7);
        lit.set(material, m);
        materials.add(m);
      }
      meshes.push({ mesh: o, material });
      if (o.geometry.hasAttribute('color')) for (const m of [material, lit.get(material)]) if (m && !shaded.has(m)) { shaded.add(m); shade(m); }
    });
    // Blender's axes (Z up) to three's (Y up).
    const { min, max } = new Box3().setFromObject(object);
    const corners = [min.x, max.x].flatMap((cx) => [min.y, max.y].flatMap((cy) => [min.z, max.z].map((cz) => new Vector3(cx, cy, cz))));
    return { object, name, hinge, home: object.position.clone(), away: new Vector3(x, z, -y), corners, meshes };
  });

  // The car behind: the same shape in plain grey and without a number, so nobody takes it for another team's.
  const plain = new MeshStandardMaterial({ color: '#69727f', roughness: 0.6 });
  materials.add(plain);
  const twin = gltf.scene.clone();
  const paints = new Set<Material>(painted.map((p) => p.material));
  twin.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    if (numbers[o.material.name]) o.visible = false;
    else if (paints.has(o.material)) o.material = plain;
  });

  // A soft shadow under the car.
  const blob = Object.assign(document.createElement('canvas'), { width: 256, height: 128 });
  const b2 = blob.getContext('2d')!;
  b2.scale(1, 0.5);
  const fade = b2.createRadialGradient(128, 128, 20, 128, 128, 128);
  fade.addColorStop(0, 'rgba(0,0,0,0.85)');
  fade.addColorStop(0.35, 'rgba(0,0,0,0.75)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  b2.fillStyle = fade;
  b2.fillRect(0, 0, 256, 256);
  const shadowTexture = new CanvasTexture(blob);
  // A pool of light on the ground, so the black parts stand out against it.
  const glow = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const g2 = glow.getContext('2d')!;
  const pool = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, strength] of [[0, 0.34], [0.25, 0.27], [0.5, 0.14], [0.75, 0.04], [1, 0]]) pool.addColorStop(at, `rgba(150,162,182,${strength})`);
  g2.fillStyle = pool;
  g2.fillRect(0, 0, 128, 128);
  const poolTexture = new CanvasTexture(glow);
  const shadowMaterial = new MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false });
  materials.add(shadowMaterial);
  const shadow = new Mesh(new PlaneGeometry(7.6, 3.6), shadowMaterial);
  const poolMaterial = new MeshBasicMaterial({ map: poolTexture, transparent: true, depthWrite: false, toneMapped: false });
  materials.add(poolMaterial);
  const light = new Mesh(new PlaneGeometry(13, 9), poolMaterial);
  light.position.z = -0.004;
  light.renderOrder = -1;
  shadow.add(light);
  shadow.rotation.x = -Math.PI / 2;
  // Right under the car, the shadow it really casts, tyres and all (made with the model). It goes when the car comes apart.
  const contactMaterial = new MeshBasicMaterial({ color: '#000000', alphaMap: contact, transparent: true, depthWrite: false });
  materials.add(contactMaterial);
  const under = new Mesh(new PlaneGeometry(7.2, 3.6), contactMaterial);
  under.position.z = 0.002;
  shadow.add(under);
  scene.add(new Group().add(shadow));
  const air = createAir();
  const arrows = createArrows();
  const arrows2 = createArrows();
  const second = new Group().add(twin, new Group().add(shadow.clone()), air.second, arrows2.group);
  second.visible = false;
  const dash = createDash();
  const road = createRoad();
  scene.add(air.mesh, arrows.group, air.wake, second, dash.mesh, road.group);

  // The names, drawn over the picture. The buttons under the car say the same, so screen readers skip these.
  const layer = Object.assign(document.createElement('div'), { className: 'car3d-names', hidden: true });
  layer.setAttribute('aria-hidden', 'true');
  const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  layer.append(lines);
  host.append(layer);
  const names = NAMED.map(([name, x, y, z]) => {
    const text = Object.assign(document.createElement('span'), { textContent: CAR_PARTS[name][0] });
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    layer.append(text);
    lines.append(line);
    // `row` is how many rows above (below 0) or below its point the name sits, and `at` where it is on its way there.
    return { name, x, y, z, text, line, point: new Vector3(), behind: false, hidden: false, row: -1, at: -1, box: null as Box | null };
  });

  const centre = MIDDLE.clone();
  const camera = new PerspectiveCamera(LENS, 1, 0.05, NEAR_BY);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(centre);
  controls.enablePan = false;
  controls.enableDamping = true;
  // A finger moving up or down scrolls the page; sideways turns the car.
  canvas.style.touchAction = 'pan-y';
  // The mouse wheel scrolls the page too. Only a pinch (which browsers send as ctrl + wheel) zooms.
  const wheel = (e: WheelEvent) => { if (!e.ctrlKey) e.stopPropagation(); };
  host.addEventListener('wheel', wheel, { capture: true, passive: true });

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let apart = 0;
  let apartTo = 0;
  let open = 0;
  let openTo = 0;
  let speed: number | null = null;
  let density = 1;
  let force = 0;
  let following: Follow | null = null;
  /** What changes when a car joins behind, each on its way to the value in `followTo`: is it there, how far back, and how much of each force shows. */
  const follow = { there: 0, gap: 0, down: 1, drag: 1 };
  const followTo = { ...follow };
  /** How close the car behind is, from 1 right behind to 0.25 far back: the closer, the messier its air. */
  const close = () => 1 - 0.75 * follow.gap;
  const distance = () => CAR_LENGTH + GAP[0] + (GAP[1] - GAP[0]) * follow.gap;
  /** Air that nobody can see is not worth the battery. */
  let onScreen = true;
  let turnTo: Vector3 | null = null;
  /** The view with a place of its own that the camera is in, or on its way to. */
  let seated: Fixed | null = null;
  const seats = { ...SEATS, chase: { from: new Vector3(-CHASE.back, CHASE.up, 0), at: new Vector3(2, 0.7, 0), lens: 42 } };
  /** How far the wheels have rolled, in radians. */
  let rolled = 0;
  /** How far the front wheels point to the left, in radians. */
  let steered = 0;
  /** The camera's way into or out of the cockpit, with `t` from 0 to 1. */
  let flight: { from: Shot; via: Vector3; to: CarView; t: number } | null = null;
  let frame = 0;
  /** How much of the opening turn is left, 1 to 0. It starts with the first paint, and any touch ends it. */
  let sweep: number | null = null;
  let last = 0;
  let lastSeen = '';
  let stillTimer = 0;
  let checked = 0;
  const invalidate = () => { frame ||= requestAnimationFrame(draw); };

  /** The rival's car, made when there first is one. */
  let rivalCar: ReturnType<typeof createGhost> | null = null;
  let picked: CarPart | null = null;
  /** The point each name belongs to, on the side of the car you are looking at. */
  function aim() {
    const side = camera.position.z < 0 ? -1 : 1;
    for (const n of names) {
      const owner = parts.find((p) => p.name === n.name && (n.name !== 'wheels' || p.object.name === (side < 0 ? 'wheel_fl' : 'wheel_fr')))!;
      n.point.set(n.x, n.y, n.z * side).addScaledVector(owner.away, apart);
    }
  }
  /** Finds out if the part of a name is behind another part from here. */
  function checkHidden(n: (typeof names)[number], still = false) {
    const way = n.point.clone().sub(camera.position);
    const hit = new Raycaster(camera.position, way.clone().normalize(), 0, way.length() - 0.1).intersectObjects(parts.map((p) => p.object))[0];
    let of: Object3D | null = hit?.object ?? null;
    while (of && of.parent !== gltf.scene) of = of.parent;
    const behind = !!of && partOf(of.name) !== n.name;
    if (still || behind === n.behind) n.hidden = behind; // twice the same in a turn, or names blink when something thin passes in front
    n.behind = behind;
  }
  /** Puts each name by its part, clear of the others. Says whether any is still moving. */
  function placeNames(step: number) {
    const { clientWidth: w, clientHeight: h } = host;
    const room = Math.round((w * h) / 18000);
    const at = new Map(names.map((n) => { const v = n.point.clone().project(camera); return [n, [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]]; }));
    const inside = ([x, y]: number[]) => x > 0 && x < w && y > 0 && y < h; // zoomed in, a part can be out of the picture
    const shown = names.filter((n) => (picked ? n.name === picked : !n.hidden) && inside(at.get(n)!)).slice(0, room);
    let moving = false;
    // The view buttons lie over the picture, so no name goes there.
    const bar = host.nextElementSibling as HTMLElement | null;
    const taken: Box[] = bar ? [{ l: bar.offsetLeft, r: bar.offsetLeft + bar.offsetWidth, t: bar.offsetTop, b: bar.offsetTop + bar.offsetHeight }] : [];
    for (const n of names) {
      const [x, y] = at.get(n)!;
      const half = n.text.offsetWidth / 2;
      const mid = Math.min(w - half - 4, Math.max(half + 4, x));
      const spot = (row: number): Box => ({ l: mid - half - 3, r: mid + half + 3, t: y + (row - 0.5) * NAME_ROW, b: y + (row + 0.5) * NAME_ROW });
      let best: number | undefined;
      let least = Infinity;
      for (const row of shown.includes(n) ? [-1, -2, 1, -3, 2, -4, 3] : []) {
        const s = spot(row);
        if (s.t < 2 || s.b > h - 2 || taken.some((o) => s.r > o.l && s.l < o.r && s.b > o.t && s.t < o.b)) continue;
        const covers = shown.some((m) => { const [px, py] = at.get(m)!; return m !== n && px > s.l && px < s.r && py > s.t && py < s.b; });
        // Close by, above rather than below, and off the other parts' points. Where it was counts too, so names do not jump about.
        const cost = Math.abs(row) + (row > 0 ? 0.5 : 0) + (covers ? 1.5 : 0) - (row === n.row ? 1.2 : 0);
        if (cost < least) [best, least] = [row, cost];
      }
      // A name without room fades away where it was, still following its part.
      const off = best === undefined;
      n.text.classList.toggle('off', off);
      n.line.classList.toggle('off', off);
      n.row = best ?? n.row;
      if (!off) taken.push(spot(n.row));
      n.at = Math.abs(n.row - n.at) < 0.02 ? n.row : n.at + (n.row - n.at) * step;
      moving ||= n.at !== n.row;
      n.box = off ? null : spot(n.at);
      n.text.style.transform = `translate(${mid - half}px, ${spot(n.at).t + 2}px)`;
      for (const [k, value] of [['x1', x], ['y1', y], ['x2', mid], ['y2', y + n.at * NAME_ROW]] as const) n.line.setAttribute(k, String(value));
    }
    return moving;
  }

  /** What the camera shows: from where, looking at what, how wide, and how far the picture is shifted. */
  interface Shot { from: Vector3; at: Vector3; lens: number; x: number; y: number }
  function lens(degrees: number, x: number, y: number) {
    camera.fov = degrees;
    // The size given here also sets the picture's shape, so it has to be the real one.
    camera.setViewOffset(camera.aspect, 1, x, y, camera.aspect, 1);
  }
  const shot = (): Shot => ({ from: camera.position.clone(), at: controls.target.clone(), lens: camera.fov, x: camera.view?.offsetX ?? 0, y: camera.view?.offsetY ?? 0 });
  /** Drops what is left of a turn. Pushed against a limit it would wait there, and go off in the next view. */
  function settle() {
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
  }
  function fly(to: CarView) {
    flight = { from: shot(), via: isInside(seated) && isInside(to) ? SEATS[to].from : OVER, to, t: 0 };
    settle();
    seated = isFixed(to) ? to : null;
    controls.enabled = false;
  }
  /** One step of the flight. The end is worked out again each time, because the car can come apart on the way. */
  function flyOn({ from, via, to, t }: NonNullable<typeof flight>) {
    if (isFixed(to)) {
      camera.position.copy(seats[to].from);
      controls.target.copy(seats[to].at);
      lens(seats[to].lens, 0, 0);
    } else {
      camera.position.copy(VIEWS[to]).multiplyScalar(fit).add(centre);
      controls.target.copy(centre);
      camera.fov = LENS;
      frameCar();
    }
    if (t < 1) {
      const end = shot();
      const u = t * t * (3 - 2 * t);
      const mix = (a: number, b: number) => a + (b - a) * u;
      camera.position.lerpVectors(from.from, via, u).lerp(via.clone().lerp(end.from, u), u);
      controls.target.lerpVectors(from.at, end.at, u);
      lens(mix(from.lens, end.lens), mix(from.x, end.x), mix(from.y, end.y));
    } else {
      flight = null;
      controls.enabled = to !== 'driver' && to !== 'chase';
      limit();
    }
    camera.lookAt(controls.target);
  }
  /** How far a visitor can turn and zoom: all around the car (`frameCar` sets how close), but in the cockpit only as far as the helmet and the halo leave room. */
  function limit() {
    const back = -Math.PI / 2;
    Object.assign(controls, seated
      ? { minAzimuthAngle: back - 0.5, maxAzimuthAngle: back + 0.5, minPolarAngle: 0.4, maxPolarAngle: 0.95, minDistance: 0.28, maxDistance: 0.46 }
      : { minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity, minPolarAngle: 0, maxPolarAngle: Math.PI / 2 - 0.04 });
  }
  limit();

  let told: CarView | null = null;
  /** Tells the page which view the camera is in or on its way to, or null once a visitor has turned away from it. */
  function tell() {
    const way = turnTo ?? (sweep ? VIEWS.front : camera.position.clone().sub(centre).normalize());
    const v = seated ?? flight?.to ?? (Object.keys(VIEWS) as Outside[]).find((name) => VIEWS[name].distanceTo(way) < 0.1) ?? null;
    if (v !== told) onView(told = v);
  }

  /** The camera distance at which the car fills the picture, from where the camera is now. */
  let fit = 1;
  /** Keeps the car filling the picture and in the middle of it, from every side, while a visitor's own zoom is kept. */
  function frameCar() {
    camera.lookAt(centre);
    const [right, up, back] = [new Vector3(), new Vector3(), new Vector3()];
    camera.matrixWorld.compose(camera.position, camera.quaternion, camera.scale).extractBasis(right, up, back);
    const tall = Math.tan((camera.fov * Math.PI) / 360);
    const inView = (point: Vector3) => {
      const q = point.sub(centre);
      return [q.dot(right) / (tall * camera.aspect), q.dot(up) / tall, q.dot(back)];
    };
    const seen = parts.flatMap((p) => p.corners.map((c) => inView(c.clone().addScaledVector(p.away, apart))));
    // With the air on, the trail behind the car and the longest arrows belong in the picture too.
    const show = air.uniforms.uShow.value;
    if (show) {
      for (const [x, y, z] of [[-2.5 - 1.1 * show, 0.2, 0.5], [-2.5 - 1.1 * show, 1 + 0.45 * show, 0.5], [-2.3, 1 + 0.85 * show, 0.1], [2.45, 0.3 + 0.9 * show, 0.6]]) {
        seen.push(inView(new Vector3(x, y, z)), inView(new Vector3(x, y, -z)));
      }
    }
    // The car behind counts from the start, so the picture widens smoothly while it drives up.
    if (follow.there) {
      const back = distance() * follow.there;
      seen.push(inView(new Vector3(-3.3 - back, 0.55, 0))); // its drag arrow
      seen.push(...parts.flatMap((p) => p.corners.map((c) => inView(new Vector3(c.x - back, c.y, c.z)))));
    }
    // The car's edges in the picture (-1 to 1) from this far away.
    const edges = (d: number, axis: 0 | 1) => {
      const at = seen.map((q) => q[axis] / (d - q[2]));
      return [Math.min(...at), Math.max(...at)];
    };
    let near = Math.max(...seen.map((q) => q[2])) + 0.1;
    let far = 60;
    for (let i = 0; i < 26; i++) {
      const d = (near + far) / 2;
      if (([0, 1] as const).every((axis) => edges(d, axis)[1] - edges(d, axis)[0] < 1.8)) far = d;
      else near = d;
    }
    const zoomed = camera.position.distanceTo(centre) / fit;
    const [x, y] = ([0, 1] as const).map((axis) => (edges(far, axis)[0] + edges(far, axis)[1]) / 2 / zoomed);
    fit = far;
    camera.position.sub(centre).setLength(fit * zoomed).add(centre);
    controls.minDistance = fit * 0.65;
    controls.maxDistance = fit * 1.5;
    lens(LENS, (x * camera.aspect) / 2, -y / 2);
  }

  /** One step of turning around the car. Says whether it still moves. */
  function orbit(shift: number, step: number, elapsed: number) {
    camera.position.x += shift;
    controls.target.copy(centre);
    if (turnTo) {
      const offset = camera.position.clone().sub(centre);
      const to = turnTo.clone().multiplyScalar(fit);
      const length = offset.length() + (to.length() - offset.length()) * step;
      offset.lerp(to, step);
      // Opposite views would swing through the car: go around its side instead.
      if (offset.length() < 0.35 * length) offset.z -= length;
      offset.setLength(length);
      if (offset.distanceTo(to) < 0.03) { offset.copy(to); turnTo = null; }
      camera.position.copy(centre).add(offset);
    }
    if (sweep) {
      // The first frames are slow (the graphics card is still getting ready), so no frame counts for more than 50 ms.
      sweep = Math.max(0, sweep - Math.min(50, elapsed) / SWEEP_MS);
      const zoom = camera.position.distanceTo(centre);
      camera.position.copy(VIEWS.front).applyAxisAngle(camera.up, SWEEP * sweep * sweep).multiplyScalar(zoom).add(centre);
    }
    const moving = controls.update();
    frameCar();
    return moving;
  }

  function draw(now: number) {
    frame = 0;
    const elapsed = last ? now - last : 16;
    const step = calm.matches ? 1 : Math.min(1, elapsed / 180);
    last = now;
    if (apart !== apartTo || open !== openTo) {
      const near = (a: number, to: number) => (Math.abs(to - a) < 0.002 ? to : a + (to - a) * step);
      apart = near(apart, apartTo);
      open = near(open, openTo);
      place();
    }
    const { uShow, uOpen, uTime, uStill } = air.uniforms;
    const showTo = speed ? 1 : 0;
    uShow.value = Math.abs(showTo - uShow.value) < 0.01 ? showTo : uShow.value + (showTo - uShow.value) * step;
    uOpen.value = open;
    uStill.value = calm.matches;
    // Slowed down a lot, or it would be a blur: real air passes the whole car in a tenth of a second at 200 km/h.
    uTime.value = (uTime.value + (Math.min(50, elapsed) / 1000) * ((speed ?? 100) / 125)) % 1000;
    air.mesh.visible = uShow.value > 0;
    const forceTo = speed ? (speed / 100) ** 2 * density : 0;
    force = Math.abs(forceTo - force) < 0.01 ? forceTo : force + (forceTo - force) * step;
    let settling = false;
    for (const k of ['there', 'gap', 'down', 'drag'] as const) {
      if (follow[k] === followTo[k]) continue;
      follow[k] = Math.abs(followTo[k] - follow[k]) < 0.002 ? followTo[k] : follow[k] + (followTo[k] - follow[k]) * step;
      settling = true;
    }
    const thick = 1 + 0.8 * follow.there; // two cars are smaller in the picture
    arrows.set(force, open, picked, follow.down, follow.drag, thick);
    second.visible = follow.there > 0;
    air.wake.visible = second.visible;
    air.second.visible = second.visible;
    if (second.visible) {
      second.position.x = -distance() - 12 * (1 - follow.there); // it drives in from behind
      air.behind.uShow.value = uShow.value * follow.there ** 3;
      air.behind.uDirty.value = close();
      air.wake.position.x = -3.2;
      air.wake.scale.x = distance() - 3.2 - 1.6;
      // How much it gains and loses is drawn by hand, like the rest of the air.
      arrows2.set(force * follow.there, open, null, follow.down * (1 - 0.6 * close()), follow.drag * (1 - 0.6 * close()), thick);
    }
    // The picture turns around the middle of both cars.
    const shift = MIDDLE.x - (distance() / 2) * follow.there - centre.x;
    centre.x += shift;
    let moving = !!flight;
    if (flight) {
      flight.t = calm.matches ? 1 : Math.min(1, flight.t + elapsed / FLIGHT_MS);
      flyOn(flight);
    } else if (seated === 'driver') camera.lookAt(controls.target);
    else if (seated === 'chase') {
      camera.position.copy(seats.chase.from);
      camera.lookAt(controls.target);
    }
    else if (seated) {
      moving = controls.update();
      if (!moving) settle();
    } else moving = orbit(shift, step, elapsed);
    // Always from behind the car as you see it, so its outline is lit from every side. From above there is no behind.
    const { x, z } = camera.position;
    edge.position.set(-x, 3.5, -z);
    edge.intensity = (2 * Math.hypot(x, z)) / camera.position.length();
    if (rivalCar?.group.visible) {
      // Side by side in the seat you would sit inside it, and behind the car it would hide yours from the chase camera, so it fades away there. The gap says where it is.
      const [eye, gone, clear] = seated === 'chase' ? [camera.position, 5.2, 6.8] : [new Vector3(), 4, 8];
      const metres = Math.hypot(rivalCar.group.matrix.elements[12] - eye.x, rivalCar.group.matrix.elements[14] - eye.z);
      rivalCar.uniforms.uShow.value = seated ? Math.min(1, Math.max(0, (metres - gone) / (clear - gone))) : 1;
    }
    renderer.render(scene, camera);
    tell();
    let busy = moving || !!sweep || !!turnTo || apart !== apartTo || open !== openTo || settling || uShow.value !== showTo || force !== forceTo || (!!speed && onScreen && !calm.matches);
    // The names appear as the car comes apart.
    const named = Math.max(0, (apart - 0.6) / 0.4);
    layer.style.opacity = String(named);
    layer.hidden = !named;
    if (named) {
      aim();
      // One name for each picture, because looking through the whole car takes a while. All of them once it stands still.
      const seen = camera.matrixWorld.toArray().join() + apart;
      if (seen !== lastSeen) {
        lastSeen = seen;
        checked = (checked + 1) % names.length;
        checkHidden(names[checked]);
        clearTimeout(stillTimer);
        stillTimer = window.setTimeout(() => { for (const n of names) checkHidden(n, true); invalidate(); }, 150);
      }
      busy = placeNames(step) || busy;
    }
    if (busy) invalidate();
    else last = 0;
  }

  function place() {
    uSteer.value = FULL_LOCK * Math.tanh((steered * STEERING) / FULL_LOCK); // slows down towards the end instead of stopping
    dash.turn(uSteer.value);
    for (const { object, name, home, away, hinge } of parts) {
      object.position.copy(home);
      if (name === 'wheels') object.rotation.set(0, object.name.startsWith('wheel_f') ? steered : 0, rolled, 'YXZ');
      if (hinge) {
        const turn = new Quaternion().setFromAxisAngle(hinge.axis, hinge.angle * open);
        object.position.sub(hinge.at).applyQuaternion(turn).add(hinge.at);
        object.quaternion.copy(turn).multiply(hinge.home);
      }
      object.position.addScaledVector(away, apart);
    }
    shadow.position.y = 0.005 - 0.6 * apart;
    uAlone.value = picked ? 1 : apart;
    contactMaterial.opacity = 0.9 * (1 - apart);
    parts.forEach(({ object }, i) => { twin.children[i].position.copy(object.position); twin.children[i].quaternion.copy(object.quaternion); });
  }

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    camera.aspect = w / h;
    if (seated) lens(seats[seated].lens, 0, 0);
    else if (!flight) frameCar();
    renderer.setSize(w, h);
    invalidate();
  };
  camera.position.copy(VIEWS.front).add(centre);
  resize();
  place();
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const watcher = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) invalidate(); });
  watcher.observe(host);
  controls.addEventListener('change', invalidate);
  controls.addEventListener('start', () => { sweep = 0; turnTo = null; invalidate(); });

  // A tap picks a part; a drag does not.
  let down: { x: number; y: number } | null = null;
  const press = (e: PointerEvent) => { down = e.isPrimary ? { x: e.clientX, y: e.clientY } : null; };
  const release = (e: PointerEvent) => {
    if (following || !down || !e.isPrimary || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const r = canvas.getBoundingClientRect();
    // From 0 to 1, because the page is zoomed on wide screens and the names are placed in unzoomed pixels.
    const [fx, fy] = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    const [x, y] = [fx * host.clientWidth, fy * host.clientHeight];
    const named = names.find(({ box }) => apart && box && x > box.l && x < box.r && y > box.t && y < box.b);
    if (named) return onPick(named.name);
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(fx * 2 - 1, 1 - fy * 2), camera);
    let hit: Object3D | null = ray.intersectObjects(parts.map((p) => p.object))[0]?.object ?? null;
    while (hit && hit.parent !== gltf.scene) hit = hit.parent;
    onPick(hit ? partOf(hit.name) : null);
  };
  canvas.addEventListener('pointerdown', press);
  canvas.addEventListener('pointerup', release);

  return {
    paint(paint, number) {
      const c = new Color(paint.main);
      const uPattern = PATTERNS.indexOf(paint.pattern);
      for (const { material, as } of painted) {
        material.color.set(paint[as]);
        if (material.defines!.uPattern === uPattern) continue;
        material.defines!.uPattern = uPattern;
        material.needsUpdate = true;
      }
      look.uMain.value.set(paint.main);
      look.uBody.value.set(paint.body);
      look.uStripe.value.set(paint.stripe);
      look.uAccent.value.set(paint.accent);
      look.uExtra.value.set(paint.extra);
      // Dark digits on light paint, white on the rest (colour channels are linear here, so this is luminance).
      const [dark, white] = ['#0b0d10', '#ffffff'];
      const nose = paint.number ?? (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.18 ? dark : white);
      const side = paint.coverNumber ?? nose;
      const split = paint.pattern === 'split'; // one side of the car is white, the other black
      for (const [name, colours] of [['number', [nose]], ['number_side', split ? [dark, white] : [side, side]]] as const) {
        const g = (numbers[name].image as HTMLCanvasElement).getContext('2d')!;
        g.clearRect(0, 0, 512, 256);
        g.font = '800 230px "Barlow Condensed", "Arial Narrow", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        colours.forEach((colour, i) => {
          g.fillStyle = colour;
          if (split && name === 'number') {
            // The digits on the nose swap colour at the middle.
            const halves = g.createLinearGradient(0, 0, 256, 0);
            halves.addColorStop(0.5, white);
            halves.addColorStop(0.5, dark);
            g.fillStyle = halves;
          }
          g.fillText(number, 128 + 256 * i, 140, 250);
        });
        numbers[name].needsUpdate = true;
      }
      sweep ??= calm.matches ? 0 : 1;
      invalidate();
    },
    explode(on) { if (on) sweep = 0; if (on && seated) fly('front'); apartTo = on ? 1 : 0; invalidate(); },
    flaps(on) { openTo = on ? 1 : 0; invalidate(); },
    select(part) {
      if (part) sweep = 0;
      picked = part;
      look.uLift.value = !!part;
      uAlone.value = part ? 1 : apart; // the rest turns to glass, so it no longer keeps the light off this part
      for (const p of parts) for (const m of p.meshes) m.mesh.material = !part ? m.material : p.name === part ? lit.get(m.material) ?? m.material : ghost;
      invalidate();
    },
    view(v) {
      sweep = 0;
      turnTo = null;
      if (isFixed(v) || seated || flight) fly(v);
      else turnTo = VIEWS[v];
      tell();
      invalidate();
    },
    air(kmh, thickness = 1) { speed = kmh; density = thickness; invalidate(); },
    follow(what, gap) {
      following = what;
      Object.assign(followTo, { there: what ? 1 : 0, gap, down: what === 'tow' ? 0 : 1, drag: what === 'corner' ? 0 : 1 });
      invalidate();
    },
    tyres(colour) {
      for (const m of materials) if (m.name === 'band') (m as MeshStandardMaterial).color.set(colour);
      invalidate();
    },
    road(line) {
      road.build(line);
      light.visible = !line;
      camera.far = line ? FAR_AWAY : NEAR_BY;
      camera.updateProjectionMatrix();
      if (!line) { rolled = steered = 0; seats.chase.from.set(-CHASE.back, CHASE.up, 0); place(); }
      invalidate();
    },
    hands(h) {
      if (uHands.value.toArray().every((v, i) => v === h[i])) return;
      uHands.value.set(...h);
      invalidate();
    },
    rival(colour) {
      if (colour && !rivalCar) {
        const now = [apart, open, rolled, steered];
        [apart, open, rolled, steered] = [0, 0, 0, 0];
        place();
        gltf.scene.updateMatrixWorld(true);
        // Nobody can see its engine and battery.
        rivalCar = createGhost(parts.filter((p) => p.name !== 'power_unit' && p.name !== 'battery').map((p) => p.object));
        [apart, open, rolled, steered] = now;
        place();
        scene.add(rivalCar.group);
      }
      if (!rivalCar) return;
      rivalCar.group.visible = !!colour;
      if (colour) rivalCar.uniforms.uColour.value.set(colour);
      invalidate();
    },
    drive(along, rival) {
      steered = -Math.atan(WHEELBASE * road.at(along));
      seats.chase.from.copy(road.behind(along, CHASE.back)).y += CHASE.up;
      if (rival && rivalCar) {
        rivalCar.group.matrix.copy(road.pose(rival.along, rival.across)).premultiply(road.group.matrix);
        rivalCar.group.matrixWorldNeedsUpdate = true;
      }
      rolled = -(along / TYRE_RADIUS) % (2 * Math.PI);
      place();
      invalidate();
    },
    dash(d) { if (dash.show(d)) invalidate(); },
    dispose() {
      cancelAnimationFrame(frame);
      frame = -1;
      observer.disconnect();
      watcher.disconnect();
      air.dispose();
      dash.dispose();
      road.dispose();
      rivalCar?.dispose();
      arrows.dispose();
      arrows2.dispose();
      controls.dispose();
      host.removeEventListener('wheel', wheel, { capture: true });
      for (const p of parts) for (const m of p.meshes) m.mesh.geometry.dispose();
      shadow.geometry.dispose();
      light.geometry.dispose();
      for (const m of materials) m.dispose();
      for (const texture of Object.values(numbers)) texture.dispose();
      shadowTexture.dispose();
      contact.dispose();
      under.geometry.dispose();
      poolTexture.dispose();
      env.dispose();
      renderer.dispose();
      clearTimeout(stillTimer);
      canvas.remove();
      layer.remove();
    },
  };
}
