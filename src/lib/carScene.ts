/**
 * The 3D car. The only file that uses three.js, and pages/Car3D.tsx loads it on demand, so nobody else downloads it.
 * The model is Pit Wall's own design, built by scripts/car3d/build_car.py.
 */
import {
  Box3, CanvasTexture, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Quaternion, Raycaster, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, type Material, type Object3D,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import carUrl from '../assets/car.glb?url';
import type { CarPaint } from './carPaint';
import { CAR_PARTS, partOf, type CarPart } from './carParts';
import { PATTERN_GLSL, PATTERNS } from './carPatterns';

export type CarView = 'front' | 'side' | 'rear' | 'top';

export interface CarScene {
  paint: (paint: CarPaint, number: string) => void;
  explode: (on: boolean) => void;
  /** Straight mode: the flaps on both wings lie flatter. */
  flaps: (open: boolean) => void;
  select: (part: CarPart | null) => void;
  view: (v: CarView) => void;
  /** The colour of the band on the tyres. */
  tyres: (colour: string) => void;
  dispose: () => void;
}

const VIEWS: Record<CarView, Vector3> = {
  front: new Vector3(6.6, 2.4, -4.6).normalize(),
  side: new Vector3(0, 0.9, -8).normalize(),
  rear: new Vector3(-6.4, 2.6, -4.6).normalize(),
  top: new Vector3(0, 8, -0.01).normalize(),
};
const CENTRE = new Vector3(0.1, 0.4, 0);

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

export async function createCar(host: HTMLElement, onPick: (part: CarPart | null) => void): Promise<CarScene> {
  const [gltf] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(carUrl),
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
  const parts = gltf.scene.children.map((object) => {
    const name = partOf(object.name);
    const [x, y, z] = object.userData.explode as [number, number, number];
    const h = object.userData.hinge as number[] | undefined;
    const hinge = h && { at: new Vector3(h[0], h[2], -h[1]), axis: new Vector3(h[3], h[5], -h[4]), angle: (-h[6] * Math.PI) / 180, home: object.quaternion.clone() };
    const meshes: { mesh: Mesh; material: Material }[] = [];
    object.traverse((o) => {
      if (!(o instanceof Mesh)) return;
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
      if (material.name === 'light') Object.assign(material, { emissive: material.color, emissiveIntensity: 0.8 });
      if (numbers[material.name]) Object.assign(material, { map: numbers[material.name], transparent: true, depthWrite: false });
      if (!lit.has(material) && !as && Math.max(material.color.r, material.color.g, material.color.b) < 0.05) {
        const m = material.clone();
        m.color.lerp(new Color('#8f9cae'), material.name === 'rubber' ? 0.25 : 0.7);
        lit.set(material, m);
        materials.add(m);
      }
      meshes.push({ mesh: o, material });
    });
    // Blender's axes (Z up) to three's (Y up).
    const { min, max } = new Box3().setFromObject(object);
    const corners = [min.x, max.x].flatMap((cx) => [min.y, max.y].flatMap((cy) => [min.z, max.z].map((cz) => new Vector3(cx, cy, cz))));
    return { object, name, hinge, home: object.position.clone(), away: new Vector3(x, z, -y), corners, meshes };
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
  scene.add(new Group().add(shadow));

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

  const camera = new PerspectiveCamera(30, 1, 0.1, 60);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(CENTRE);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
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
  let turnTo: Vector3 | null = null;
  let frame = 0;
  /** How much of the opening turn is left, 1 to 0. It starts with the first paint, and any touch ends it. */
  let sweep: number | null = null;
  let last = 0;
  let lastSeen = '';
  let stillTimer = 0;
  let checked = 0;
  const invalidate = () => { frame ||= requestAnimationFrame(draw); };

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
    const taken: Box[] = [];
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

  /** The camera distance at which the car fills the picture, from where the camera is now. */
  let fit = 1;
  /** Keeps the car filling the picture and in the middle of it, from every side, while a visitor's own zoom is kept. */
  function frameCar() {
    camera.lookAt(CENTRE);
    const [right, up, back] = [new Vector3(), new Vector3(), new Vector3()];
    camera.matrixWorld.compose(camera.position, camera.quaternion, camera.scale).extractBasis(right, up, back);
    const tall = Math.tan((camera.fov * Math.PI) / 360);
    const seen = parts.flatMap((p) => p.corners.map((c) => {
      const q = c.clone().addScaledVector(p.away, apart).sub(CENTRE);
      return [q.dot(right) / (tall * camera.aspect), q.dot(up) / tall, q.dot(back)];
    }));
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
    const zoomed = camera.position.distanceTo(CENTRE) / fit;
    const [x, y] = ([0, 1] as const).map((axis) => (edges(far, axis)[0] + edges(far, axis)[1]) / 2 / zoomed);
    fit = far;
    camera.position.sub(CENTRE).setLength(fit * zoomed).add(CENTRE);
    controls.minDistance = fit * 0.65;
    controls.maxDistance = fit * 1.5;
    // The size given here also sets the picture's shape, so it has to be the real one.
    const { aspect } = camera;
    camera.setViewOffset(aspect, 1, (x * aspect) / 2, -y / 2, aspect, 1);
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
    if (turnTo) {
      const offset = camera.position.clone().sub(CENTRE);
      const to = turnTo.clone().multiplyScalar(fit);
      const length = offset.length() + (to.length() - offset.length()) * step;
      offset.lerp(to, step);
      // Opposite views would swing through the car: go around its side instead.
      if (offset.length() < 0.35 * length) offset.z -= length;
      offset.setLength(length);
      if (offset.distanceTo(to) < 0.03) { offset.copy(to); turnTo = null; }
      camera.position.copy(CENTRE).add(offset);
    }
    if (sweep) {
      // The first frames are slow (the graphics card is still getting ready), so no frame counts for more than 50 ms.
      sweep = Math.max(0, sweep - Math.min(50, elapsed) / SWEEP_MS);
      const zoom = camera.position.distanceTo(CENTRE);
      camera.position.copy(VIEWS.front).applyAxisAngle(camera.up, SWEEP * sweep * sweep).multiplyScalar(zoom).add(CENTRE);
    }
    const moving = controls.update();
    frameCar();
    // Always from behind the car as you see it, so its outline is lit from every side. From above there is no behind.
    const { x, z } = camera.position;
    edge.position.set(-x, 3.5, -z);
    edge.intensity = (2 * Math.hypot(x, z)) / camera.position.length();
    renderer.render(scene, camera);
    let busy = moving || !!sweep || !!turnTo || apart !== apartTo || open !== openTo;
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
    for (const { object, home, away, hinge } of parts) {
      object.position.copy(home);
      if (hinge) {
        const turn = new Quaternion().setFromAxisAngle(hinge.axis, hinge.angle * open);
        object.position.sub(hinge.at).applyQuaternion(turn).add(hinge.at);
        object.quaternion.copy(turn).multiply(hinge.home);
      }
      object.position.addScaledVector(away, apart);
    }
    shadow.position.y = 0.005 - 0.6 * apart;
  }

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    camera.aspect = w / h;
    frameCar();
    renderer.setSize(w, h);
    invalidate();
  };
  camera.position.copy(VIEWS.front).add(CENTRE);
  resize();
  place();
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  controls.addEventListener('change', invalidate);
  controls.addEventListener('start', () => { sweep = 0; turnTo = null; invalidate(); });

  // A tap picks a part; a drag does not.
  let down: { x: number; y: number } | null = null;
  const press = (e: PointerEvent) => { down = e.isPrimary ? { x: e.clientX, y: e.clientY } : null; };
  const release = (e: PointerEvent) => {
    if (!down || !e.isPrimary || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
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
    explode(on) { if (on) sweep = 0; apartTo = on ? 1 : 0; invalidate(); },
    flaps(on) { openTo = on ? 1 : 0; invalidate(); },
    select(part) {
      if (part) sweep = 0;
      picked = part;
      look.uLift.value = !!part;
      for (const p of parts) for (const m of p.meshes) m.mesh.material = !part ? m.material : p.name === part ? lit.get(m.material) ?? m.material : ghost;
      invalidate();
    },
    view(v) { sweep = 0; turnTo = VIEWS[v]; invalidate(); },
    tyres(colour) {
      for (const m of materials) if (m.name === 'band') (m as MeshStandardMaterial).color.set(colour);
      invalidate();
    },
    dispose() {
      cancelAnimationFrame(frame);
      frame = -1;
      observer.disconnect();
      controls.dispose();
      host.removeEventListener('wheel', wheel, { capture: true });
      for (const p of parts) for (const m of p.meshes) m.mesh.geometry.dispose();
      shadow.geometry.dispose();
      light.geometry.dispose();
      for (const m of materials) m.dispose();
      for (const texture of Object.values(numbers)) texture.dispose();
      shadowTexture.dispose();
      poolTexture.dispose();
      env.dispose();
      renderer.dispose();
      clearTimeout(stillTimer);
      canvas.remove();
      layer.remove();
    },
  };
}
