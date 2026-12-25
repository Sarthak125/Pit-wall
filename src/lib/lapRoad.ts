/** The road of a real lap: the line the car drove, from OpenF1's positions (about four a second), and how far along it the car was. */
import type { TracePoint } from './telemetry';

export interface Place { t: number; x: number; y: number; z: number }
export interface Road {
  /** The line, a point every STEP metres, joined up at the ends: x and y as on the track map, z is the height. All in metres. */
  line: [number, number, number][];
  /** Metres along the line `t` seconds into the lap. */
  along: (t: number) => number;
}

const STEP = 3;
/** With a longer hole than this in the positions, the line would cut across the corners. */
const HOLE_S = 2.5;
/** How far the line is smoothed, in metres, and how far the car's place on it, in seconds. */
const SMOOTH_M = 7;
const SMOOTH_S = 0.8;

const bell = (x: number, wide: number) => Math.exp(-(x * x) / (2 * wide * wide));

export function lapRoad(points: TracePoint[], places: Place[]): Road | null {
  // OpenF1 counts in tenths of a metre.
  const at = places.map((p) => ({ t: p.t, p: [p.x / 10, p.y / 10, p.z / 10] })).filter((q, i, all) => !i || Math.hypot(q.p[0] - all[i - 1].p[0], q.p[1] - all[i - 1].p[1]) > 1);
  const n = at.length;
  if (n < 50 || points.length < 2 || at.some((q, i) => i && q.t - at[i - 1].t > HOLE_S)) return null;

  // A curve through the positions (Catmull-Rom), and how far along it each of them is.
  const curve: number[][] = [];
  const metres: number[] = [];
  const reached: number[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => at[(i + k + n) % n].p);
    for (let k = 0; k < 10; k++) {
      const u = k / 10;
      const q = b.map((_, j) => b[j] + 0.5 * u * (c[j] - a[j] + u * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + u * (3 * (b[j] - c[j]) + d[j] - a[j]))));
      const last = curve.at(-1);
      metres.push(last ? metres.at(-1)! + Math.hypot(...q.map((v, j) => v - last[j])) : 0);
      curve.push(q);
      if (!k) reached.push(metres.at(-1)!);
    }
  }
  const length = metres.at(-1)! + Math.hypot(...curve[0].map((v, j) => v - curve.at(-1)![j]));

  // The same curve with a point every few metres, smoothed.
  const count = Math.round(length / STEP);
  const even: number[][] = [];
  for (let i = 0, k = 0; i < count; i++) {
    const m = (i * length) / count;
    while (k < metres.length - 1 && metres[k + 1] <= m) k++;
    const [from, to] = [curve[k], curve[(k + 1) % curve.length]];
    const f = (m - metres[k]) / ((metres[k + 1] ?? length) - metres[k] || 1);
    even.push(from.map((v, j) => v + (to[j] - v) * f));
  }
  const reach = Math.ceil((3 * SMOOTH_M) / STEP);
  const line = even.map((_, i) => {
    const sum = [0, 0, 0];
    let all = 0;
    for (let k = -reach; k <= reach; k++) {
      const w = bell(k * STEP, SMOOTH_M);
      all += w;
      even[(i + k + count) % count].forEach((v, j) => { sum[j] += v * w; });
    }
    return sum.map((v) => v / all) as [number, number, number];
  });

  // The speeds give a smooth ride but drift, the positions are right but jumpy: ride on the speeds, pulled gently to the positions.
  const driven = (t: number) => {
    const next = points.findIndex((p) => p.t >= t);
    const i = next < 0 ? points.length - 1 : Math.max(1, next);
    const [a, b] = [points[i - 1], points[i]];
    const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
    // The speed changes evenly between two readings.
    return a.d + (((a.speed + ((b.speed - a.speed) * f) / 2) / 3.6) * (b.t - a.t)) * f;
  };
  const off = at.map((q, i) => ({ t: q.t, by: reached[i] - driven(q.t) }));
  const along = (t: number) => {
    let sum = 0;
    let all = 0;
    for (const o of off) {
      if (Math.abs(o.t - t) > 4 * SMOOTH_S) continue;
      const w = bell(o.t - t, SMOOTH_S);
      sum += o.by * w;
      all += w;
    }
    return driven(t) + (all ? sum / all : 0);
  };
  return { line, along };
}
