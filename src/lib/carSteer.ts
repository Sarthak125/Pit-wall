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

/**
 * The points of the driver that belong to the legs or the body. They come within millimetres of the arms, so place alone cannot
 * tell them apart, but they are separate shapes: a leg goes far forward, and the body has a left and a right side.
 */
export function still(points: Vector3[], index: ArrayLike<number>): boolean[] {
  const first = new Map<string, number>();
  const parent = points.map((p, i) => {
    const key = p.toArray().join();
    if (!first.has(key)) first.set(key, i);
    return first.get(key)!;
  });
  const root = (i: number) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let i = 0; i < index.length; i += 3) for (const k of [1, 2]) parent[root(index[i + k])] = root(index[i]);
  const size = new Map<number, { front: number; left: number; right: number }>();
  points.forEach((p, i) => {
    const s = size.get(root(i)) ?? { front: -Infinity, left: Infinity, right: -Infinity };
    size.set(root(i), { front: Math.max(s.front, p.x), left: Math.min(s.left, p.z), right: Math.max(s.right, p.z) });
  });
  return points.map((_, i) => { const s = size.get(root(i))!; return s.front > 0.9 || s.left * s.right < 0; });
}

/** Stores with each point its share of the turn, and where it is from the middle of the wheel. */
export function addSteer(geometry: BufferGeometry, part: 'driver' | 'monocoque', toCar: Matrix4) {
  const position = geometry.getAttribute('position');
  const middle = WHEEL.clone().applyMatrix4(toCar.clone().invert());
  const own = Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i));
  const points = own.map((p) => p.clone().applyMatrix4(toCar));
  const stays = part === 'driver' ? still(points, geometry.index!.array) : [];
  const steer = new Float32Array(position.count * 4);
  own.forEach((p, i) => steer.set([stays[i] ? 0 : shareOfTurn(part, points[i]), ...p.sub(middle).toArray()], i * 4));
  geometry.setAttribute('steer', new BufferAttribute(steer, 4));
}

/** Adds the turn, `uSteer` in radians and to the left when above 0, to a three.js vertex shader. Parts without it stay as they are. */
export const steerShader = (vertexShader: string) => `
  uniform float uSteer; attribute vec4 steer;
  vec3 steered(vec3 v) { float a = uSteer * steer.x; vec3 k = normalize(vec3(${OUT.toArray().map((n) => n.toFixed(4)).join(', ')})); return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
  ${vertexShader
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = steered(objectNormal);')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += steered(steer.yzw) - steer.yzw;')}`;
