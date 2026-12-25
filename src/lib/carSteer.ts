/**
 * Turning the steering wheel with the driver's hands on it. The model has both in one piece with the parts around them,
 * so each point gets a share of the turn: all of it on the wheel and the gloves, less and less along the sleeves.
 * The shapes below come from scripts/car3d/build_car.py. If the wheel or the arms move there, they have to move here.
 */
import { BufferAttribute, Matrix4, Vector3, type BufferGeometry } from 'three';

/** The middle of the wheel, and its face: across it, up it and towards the driver. */
export const WHEEL = new Vector3(0.735, 0.64, 0);
export const [ACROSS, UP, OUT] = [new Vector3(0, 0, 1), new Vector3(0.469, 0.883, 0), new Vector3(-0.883, 0.469, 0)];

// The middle line of the driver's arm, for the side where z is above 0.
const ARM = [[0.29, 0.556, 0.138], [0.37, 0.575, 0.165], [0.54, 0.56, 0.172], [0.655, 0.6, 0.14]].map((p) => new Vector3(...p));
const step = new Vector3();
const near = new Vector3();
function away(p: Vector3, line: Vector3[]) {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) {
    step.subVectors(line[i], line[i - 1]);
    near.subVectors(p, line[i - 1]);
    near.addScaledVector(step, -Math.min(1, Math.max(0, near.dot(step) / step.lengthSq())));
    least = Math.min(least, near.length());
  }
  return least;
}

/** How much of the turn a point takes, from 0 to 1. For the driver, only for shapes that can move (see `still`). */
export function shareOfTurn(part: 'driver' | 'monocoque', point: Vector3): number {
  const p = point.clone().sub(WHEEL);
  const [up, across, out] = [p.dot(UP), Math.abs(p.dot(ACROSS)), p.dot(OUT)];
  if (part === 'monocoque') return Math.abs(up) < 0.08 && across < 0.165 && out > -0.06 && out < 0.045 ? 1 : 0;
  const side = point.clone().setZ(Math.abs(point.z));
  if (across > 0.09 && across < 0.19 && up > -0.095 && up < 0.075 && out > -0.045 && out < 0.066) return 1;
  if (away(side, ARM) > 0.047) return 0;
  const u = Math.min(1, Math.max(0, (point.x - 0.4) / 0.22));
  return u * u * (3 - 2 * u);
}

/** Splits points into the separate shapes they form, each a list of point numbers. */
export function shapes(points: Vector3[], index: ArrayLike<number>): number[][] {
  const first = new Map<string, number>();
  const parent = points.map((p, i) => {
    const key = p.toArray().join();
    if (!first.has(key)) first.set(key, i);
    return first.get(key)!;
  });
  const root = (i: number) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let i = 0; i < index.length; i += 3) for (const k of [1, 2]) parent[root(index[i + k])] = root(index[i]);
  const found = new Map<number, number[]>();
  points.forEach((_, i) => { const r = root(i); if (!found.has(r)) found.set(r, []); found.get(r)!.push(i); });
  return [...found.values()];
}

/**
 * Whether a shape of the driver is a leg or the body. They come within millimetres of the arms, so place alone cannot tell them
 * apart, but a leg goes far forward, and the body has a left and a right side.
 */
export const still = (shape: Vector3[]) => shape.some((p) => p.x > 0.9) || (shape.some((p) => p.z > 0) && shape.some((p) => p.z < 0));

/** A point as the driver sees the wheel: across (to the outside, on both sides), up its face, and out towards the driver. */
const onWheel = (point: Vector3) => {
  const p = point.clone().sub(WHEEL);
  return new Vector3(Math.abs(p.dot(ACROSS)), p.dot(UP), p.dot(OUT));
};
/** The thumb from its base to its tip, the button it presses, and the row of the finger that pulls the paddle. */
const THUMB = [[0.142, -0.04, 0.03], [0.127, -0.01, 0.031], [0.11, 0.008, 0.027], [0.102, 0.015, 0.024]].map((p) => new Vector3(...p));
const BUTTON = new Vector3(0.068, -0.014, 0.018);
const FINGER = 0.031;
const TRAVEL = 0.009;

/** How far a shape's points move when the hand presses: 'pull' for a gear paddle and its finger, 'push' for a button and its thumb. */
export function pressOf(part: 'driver' | 'monocoque', shape: Vector3[]): { how: 'pull' | 'push'; by: Vector3[] } | null {
  const at = shape.map(onWheel);
  if (part === 'monocoque') {
    if (at.every((p) => p.z > -0.034 && p.z < -0.017 && p.y > -0.006 && p.y < 0.046 && p.x > 0.05 && p.x < 0.165)) return { how: 'pull', by: at.map(() => new Vector3(0, 0, TRAVEL)) };
    if (at.every((p) => Math.hypot(p.x - BUTTON.x, p.y - BUTTON.y) < 0.0064 && Math.abs(p.z - BUTTON.z) < 0.006)) return { how: 'push', by: at.map(() => new Vector3(0, 0, -0.002)) };
    return null;
  }
  if (at.every((p) => away(p, THUMB) < 0.0145)) {
    const [base, tip] = [THUMB[0], THUMB[3]];
    const along = tip.clone().sub(base);
    // The tip goes to the button and the base stays in the hand.
    const reach = new Vector3(BUTTON.x + 0.003, BUTTON.y + 0.001, 0.0275).sub(tip);
    return { how: 'push', by: at.map((p) => reach.clone().multiplyScalar(Math.min(1, Math.max(0, p.sub(base).dot(along) / along.lengthSq())))) };
  }
  if (at.every((p) => Math.abs(p.y - FINGER) < 0.0125 && p.x > 0.085 && p.x < 0.168 && Math.abs(p.z) < 0.037)) {
    // It bends more than the paddle needs, or it could not be seen behind the hand.
    return { how: 'pull', by: at.map((p) => new Vector3(-0.004, -0.004, TRAVEL * (p.z < 0 ? 1 : 0.7))) };
  }
  return null;
}

/** Stores with each point its share of the turn, where it is from the middle of the wheel, and how it moves with a press. */
export function addSteer(geometry: BufferGeometry, part: 'driver' | 'monocoque', toCar: Matrix4) {
  const position = geometry.getAttribute('position');
  const toOwn = toCar.clone().invert();
  const middle = WHEEL.clone().applyMatrix4(toOwn);
  const size = toOwn.getMaxScaleOnAxis();
  const own = Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i));
  const points = own.map((p) => p.clone().applyMatrix4(toCar));
  const steer = new Float32Array(position.count * 4);
  const press = new Float32Array(position.count * 4);
  for (const shape of shapes(points, geometry.index!.array)) {
    const at = shape.map((i) => points[i]);
    const stays = part === 'driver' && still(at);
    const moves = pressOf(part, at);
    const right = at[0].z > 0;
    shape.forEach((i, k) => {
      steer.set([stays ? 0 : shareOfTurn(part, points[i]), ...own[i].sub(middle).toArray()], i * 4);
      if (!moves) return;
      const { x, y, z } = moves.by[k];
      const by = new Vector3().addScaledVector(ACROSS, right ? x : -x).addScaledVector(UP, y).addScaledVector(OUT, z).multiplyScalar(size);
      // Which hand and what it does, counted as in `Hands` (lib/lapHands), from 1.
      press.set([(moves.how === 'pull' ? 1 : 3) + (right ? 1 : 0), ...by.toArray()], i * 4);
    });
  }
  geometry.setAttribute('steer', new BufferAttribute(steer, 4));
  geometry.setAttribute('press', new BufferAttribute(press, 4));
}

/** Adds the turn, `uSteer` in radians and to the left when above 0, and the presses to a three.js vertex shader. Other parts stay as they are. */
export const steerShader = (vertexShader: string) => `
  uniform float uSteer; uniform vec4 uHands; attribute vec4 steer; attribute vec4 press;
  // Halfway to the button a thumb is lifted a little.
  vec3 pressed() { float a = press.x > 3.5 ? uHands.w : press.x > 2.5 ? uHands.z : press.x > 1.5 ? uHands.y : press.x > 0.5 ? uHands.x : 0.0; return press.yzw * a + vec3(${OUT.toArray().map((n) => n.toFixed(4)).join(', ')}) * (press.x > 2.5 ? length(press.yzw) * a * (1.0 - a) : 0.0); }
  vec3 steered(vec3 v) { float a = uSteer * steer.x; vec3 k = normalize(vec3(${OUT.toArray().map((n) => n.toFixed(4)).join(', ')})); return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
  ${vertexShader
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = steered(objectNormal);')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += steered(steer.yzw + pressed()) - steer.yzw;')}`;
