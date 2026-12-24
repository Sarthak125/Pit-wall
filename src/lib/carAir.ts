/**
 * The air around the 3D car, drawn by hand to show the idea: it is not calculated, and it is the same for every team.
 * Only the change in force with speed and with the thickness of the air (averageAir in sessionExtras.ts) is real physics.
 * The lines were laid around the model's own measurements, so moving a part in build_car.py means moving its lines too.
 */
import { BufferAttribute, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, ShaderMaterial, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CarPart } from './carParts';

/** x is forwards, y up, and z outwards from the middle: every line is drawn on both sides. */
type Path = [number, number, number][];
interface Line { path: Path; /** The end of the line with the flaps open. */ open?: Path; pace?: number; messy?: boolean }

/** Messy air: a line that swirls wider and wider as it is left behind. */
function swirl([x, y, z]: Path[number], length: number, rise: number, width: number, turns: number, phase = 0): Path {
  return Array.from({ length: 34 }, (_, i) => {
    const t = i / 33;
    const a = phase + t * turns * Math.PI * 2;
    const r = width * Math.sqrt(t);
    return [x - length * t, Math.max(0.05, y + rise * t + r * Math.sin(a)), z + r * Math.cos(a) - r * Math.cos(phase)];
  });
}
const messy = (from: Path[number], length: number, rise: number, width: number, turns: number, phase = 0, open?: [number, number]): Line => ({
  path: swirl(from, length, rise, width, turns, phase), open: open && swirl(from, length, open[0], open[1], turns, phase), pace: 0.6, messy: true,
});

const LINES: Line[] = [
  // Over the nose, the driver and the engine cover, and up off the rear wing.
  { path: [[3.8, 0.44, 0.07], [2.9, 0.42, 0.07], [2.3, 0.5, 0.07], [1.7, 0.69, 0.07], [1.15, 0.92, 0.07], [0.7, 1, 0.07], [0.2, 1.01, 0.07], [-0.4, 1.03, 0.07], [-1.2, 0.97, 0.07], [-1.9, 0.98, 0.07], [-2.3, 1.07, 0.07], [-2.6, 1.22, 0.07], [-3.3, 1.55, 0.07], [-4.2, 1.8, 0.07]],
    open: [[-2.3, 1.05, 0.07], [-2.6, 1.07, 0.07], [-3.3, 1.12, 0.07], [-4.2, 1.17, 0.07]] },
  // Along the cockpit and the engine cover, and under the rear wing.
  { path: [[3.8, 0.37, 0.22], [2.8, 0.36, 0.22], [2.1, 0.54, 0.22], [1.4, 0.71, 0.24], [0.8, 0.77, 0.38], [0.2, 0.75, 0.42], [-0.5, 0.73, 0.34], [-1.3, 0.72, 0.26], [-1.9, 0.73, 0.24], [-2.3, 0.81, 0.24], [-2.6, 1, 0.24], [-3.3, 1.35, 0.24], [-4.2, 1.58, 0.24]],
    open: [[-2.3, 0.79, 0.24], [-2.6, 0.81, 0.24], [-3.3, 0.86, 0.24], [-4.2, 0.9, 0.24]] },
  // Over the front wing, past the front wheel's inside, and down the back of the sidepod.
  { path: [[3.8, 0.24, 0.42], [2.9, 0.22, 0.42], [2.45, 0.41, 0.43], [2, 0.57, 0.42], [1.3, 0.61, 0.42], [0.7, 0.67, 0.45], [0.2, 0.68, 0.48], [-0.5, 0.65, 0.48], [-1, 0.53, 0.44], [-1.5, 0.38, 0.42], [-2, 0.4, 0.38], [-2.5, 0.53, 0.38], [-3.2, 0.76, 0.42], [-4.2, 0.95, 0.44]] },
  // Off the end of the front wing and around both wheels.
  { path: [[3.8, 0.24, 0.76], [2.9, 0.24, 0.78], [2.5, 0.4, 0.84], [2.15, 0.5, 1], [1.7, 0.5, 1.08], [1.2, 0.44, 1.02], [0.5, 0.4, 0.92], [-0.4, 0.37, 0.9], [-1.2, 0.38, 1.02], [-1.7, 0.42, 1.09], [-2.2, 0.45, 1.06], [-3, 0.52, 1.02], [-4.2, 0.6, 1.02]] },
  // Under the front wing, then along the bottom of the sidepod.
  { path: [[3.8, 0.12, 0.34], [2.9, 0.07, 0.34], [2.5, 0.05, 0.34], [2.1, 0.13, 0.34], [1.5, 0.17, 0.45], [0.95, 0.27, 0.62], [0.4, 0.26, 0.7], [-0.2, 0.18, 0.62], [-0.9, 0.18, 0.58], [-1.4, 0.16, 0.5], [-1.8, 0.17, 0.47], [-2.15, 0.29, 0.46], [-2.7, 0.46, 0.46], [-3.3, 0.62, 0.48], [-4.2, 0.78, 0.5]], pace: 1.2 },
  // Squeezed under the floor, and up out of the diffuser.
  ...[0.14, 0.42].map((z): Line => ({ path: [[3.8, 0.12, z], [2.9, 0.07, z], [2.4, 0.05, z], [1.7, 0.05, z], [1, 0.024, z], [0, 0.022, z], [-1.4, 0.022, z], [-1.9, 0.05, z], [-2.25, 0.14, z], [-2.7, 0.33, z], [-3.3, 0.54, z], [-4.2, 0.7, z]], pace: 1.5 })),
  // Clear of the car.
  { path: [[3.8, 1.18, 0.4], [1.5, 1.22, 0.4], [0, 1.32, 0.4], [-1.6, 1.3, 0.4], [-2.6, 1.45, 0.4], [-4.2, 1.95, 0.4]], open: [[-2.6, 1.3, 0.4], [-4.2, 1.38, 0.4]] },
  { path: [[3.8, 0.78, 0.95], [2, 0.86, 1.02], [0.2, 0.82, 1.06], [-1.6, 0.88, 1.05], [-4.2, 0.92, 1.05]] },
  // The wheels. The 2026 rules turn the air behind the front ones inwards, along the car.
  messy([1.3, 0.5, 0.94], 1.7, -0.12, 0.09, 2.2), messy([1.3, 0.22, 0.94], 1.5, 0.05, 0.09, 1.8),
  messy([-2.08, 0.52, 0.72], 2.1, 0.1, 0.2, 2.6), messy([-2.08, 0.25, 0.8], 2, 0.1, 0.18, 2.3, 2), messy([-2.02, 0.62, 0.86], 1.9, 0, 0.16, 2.2, 4),
  // The rear wing and its ends.
  messy([-2.52, 0.97, 0.48], 1.7, 0.62, 0.2, 3.4, 1, [0.12, 0.07]), messy([-2.52, 0.92, 0.34], 1.6, 0.55, 0.17, 2.4, 3, [0.06, 0.05]), messy([-2.52, 0.94, 0.14], 1.6, 0.6, 0.15, 2, 5, [0.08, 0.04]),
];

/** The messy air from one car to the next, from x 0 back to -1. */
const WAKE: Path[] = ([[0.95, 0.5, 0.2, 2.5, 0], [0.6, 0.85, 0.2, 2, 2], [0.35, 0.6, 0.15, 3, 4], [0.7, 0.25, 0.22, 2, 1], [0.2, 0.95, 0.12, 2.5, 3]] as const)
  .map(([y, z, width, turns, phase]) => swirl([0, y, z], 1, 0, width, turns, phase));

const STEPS = 150;
const SIDES = 5;

function tube(path: Path, side: number) {
  const curve = new CatmullRomCurve3(path.map(([x, y, z]) => new Vector3(x, y, z * side)), false, 'centripetal');
  return { geometry: new TubeGeometry(curve, STEPS, 0.0085, SIDES), length: curve.getLength() };
}

export function createAir() {
  const geometry = mergeGeometries(LINES.flatMap(({ path, open, pace = 1, messy: rough }, i) => [1, -1].map((side) => {
    const { geometry: g, length } = tube(path, side);
    const changed = open && (open.length === path.length ? open : [...path.slice(0, -open.length), ...open]);
    const flat = changed ? tube(changed, side).geometry : g;
    const uv = g.attributes.uv;
    const flow = new Float32Array(uv.count * 4);
    for (let v = 0; v < uv.count; v++) flow.set([uv.getX(v), length / pace, (i * 0.37 + (side > 0 ? 0 : 0.18)) % 1, rough ? 1 : 0], v * 4);
    g.setAttribute('flow', new BufferAttribute(flow, 4));
    g.setAttribute('flat_', flat.attributes.position.clone());
    if (flat !== g) flat.dispose();
    return g;
  })));
  const uniforms = {
    uTime: { value: 0 }, uShow: { value: 0 }, uOpen: { value: 0 }, uStill: { value: false },
    // Blue and yellow stay apart for colour-blind people too, and yellow is no team's main colour.
    uSmooth: { value: new Color('#8fd0ff') }, uMessy: { value: new Color('#ffe45c') },
  };
  const shader = {
    transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 flow; attribute vec3 flat_; uniform float uOpen, uDirty; varying vec4 vFlow;
      void main() { vFlow = flow; vFlow.w = max(flow.w, smoothstep(flow.z - 0.05, flow.z + 0.05, uDirty * 1.2 - 0.1)); gl_Position = projectionMatrix * modelViewMatrix * vec4(mix(position, flat_, uOpen), 1.0); }`,
    // Streaks with a tail, running along a faint line. Both ends of a line fade out.
    fragmentShader: `uniform float uTime, uShow; uniform bool uStill; uniform vec3 uSmooth, uMessy; varying vec4 vFlow;
      void main() {
        float at = fract(vFlow.x * vFlow.y / 1.5 - uTime + vFlow.z);
        float streak = uStill ? 0.55 : smoothstep(0.3, 0.95, at) * (1.0 - smoothstep(0.96, 1.0, at));
        float ends = smoothstep(0.0, vFlow.w > 0.5 ? 0.03 : 0.12, vFlow.x) * (1.0 - smoothstep(0.7, 1.0, vFlow.x));
        gl_FragColor = vec4(mix(uSmooth, uMessy, vFlow.w), (0.16 + 0.84 * streak) * ends * uShow);
        #include <colorspace_fragment>
      }`,
  };
  const wakeGeometry = mergeGeometries(WAKE.flatMap((path, i) => [1, -1].map((side) => {
    const { geometry: g } = tube(path, side);
    const uv = g.attributes.uv;
    const flow = new Float32Array(uv.count * 4);
    for (let v = 0; v < uv.count; v++) flow.set([uv.getX(v), 7, (i * 0.37 + (side > 0 ? 0 : 0.18)) % 1, 1], v * 4);
    g.setAttribute('flow', new BufferAttribute(flow, 4));
    g.setAttribute('flat_', g.attributes.position.clone());
    return g;
  })));
  /** `uDirty` is how much of the smooth air has turned messy, 0 to 1. */
  const make = (shape: typeof geometry, uShow: { value: number }, uDirty: { value: number }) => {
    const mesh = new Mesh(shape, new ShaderMaterial({ ...shader, uniforms: { ...uniforms, uShow, uDirty } }));
    mesh.renderOrder = 1;
    mesh.visible = false;
    return mesh;
  };
  const behind = { uShow: { value: 0 }, uDirty: { value: 0 } };
  const mesh = make(geometry, uniforms.uShow, { value: 0 });
  const second = make(geometry, behind.uShow, behind.uDirty);
  const wake = make(wakeGeometry, behind.uShow, { value: 1 });
  return {
    mesh, uniforms,
    /** The air of a car behind, and the messy air between the two cars: it is 1 long, so stretch it to fit. */
    second, wake, behind,
    dispose() { for (const m of [mesh, second, wake]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}

/** The point each arrow ends at, the part it belongs to, and how much of it is left with the flaps open (drawn by hand, like the air). */
const FORCES: { tip: [number, number, number]; part?: CarPart; open: number }[] = [
  { tip: [2.45, 0.37, 0.55], part: 'front_wing', open: 0.45 }, { tip: [2.45, 0.37, -0.55], part: 'front_wing', open: 0.45 },
  { tip: [-0.2, 0.08, 0.86], part: 'floor', open: 1 }, { tip: [-0.2, 0.08, -0.86], part: 'floor', open: 1 },
  { tip: [-2.3, 1.03, 0], part: 'rear_wing', open: 0.45 },
  { tip: [-2.62, 0.55, 0], open: 0.65 }, // drag starts here instead, and points backwards
];
/** The length of an arrow at 100 km/h. It grows with the force, so at 300 km/h it is nine times this. */
const LENGTH = 0.088;

/** What the air does to the car: white arrows press it down, a red one holds it back. */
export function createArrows() {
  const group = new Group();
  const shaft = new CylinderGeometry(0.028, 0.028, 1, 14).translate(0, 0.5, 0);
  const head = new ConeGeometry(0.075, 1, 20).rotateX(Math.PI).translate(0, 0.5, 0);
  const [white, red] = ['#ffffff', '#ff6b5e'].map((color) => new MeshBasicMaterial({ color, toneMapped: false }));
  const arrows = FORCES.map(({ tip, part, open }) => {
    const arrow = new Group().add(new Mesh(shaft, part ? white : red), new Mesh(head, part ? white : red));
    arrow.position.set(...tip);
    if (!part) arrow.rotation.z = -Math.PI / 2;
    group.add(arrow);
    return { arrow, part, open, x: tip[0] };
  });
  return {
    group,
    /** `force` is 1 at 100 km/h, and 0 hides them. `down` and `drag` are how much of each is left, and `thick` makes them easier to see from far away. */
    set(force: number, open: number, picked: CarPart | null, down = 1, drag = 1, thick = 1) {
      for (const a of arrows) {
        const length = LENGTH * force * (1 + (a.open - 1) * open) * (a.part ? down : drag);
        a.arrow.visible = length > 0.004 && (!picked || a.part === picked);
        if (!a.arrow.visible) continue;
        const wide = Math.min(1, 0.5 + length) * thick;
        const point = Math.min(0.17 * thick, length * 0.6);
        const [line, tip] = a.arrow.children;
        line.position.y = point;
        line.scale.set(wide, length - point, wide);
        tip.scale.set(wide, point, wide);
        if (!a.part) a.arrow.position.x = a.x - length;
      }
    },
    dispose() { for (const x of [shaft, head, white, red]) x.dispose(); },
  };
}
