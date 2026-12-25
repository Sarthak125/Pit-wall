/** The road of a real lap: the line the car drove, from OpenF1's positions (about four a second), and how far along it the car was. */
import type { CarLocation } from '../api/openf1';
import type { TracePoint } from './telemetry';

export interface Place { t: number; x: number; y: number; z: number }
/** A lap's positions, with the seconds since it started. (0, 0) means OpenF1 had none. */
export const lapPlaces = (rows: CarLocation[], lapStart: number): Place[] =>
  rows.filter((p) => p.x || p.y).map((p) => ({ t: (Date.parse(p.date) - lapStart) / 1000, x: p.x, y: p.y, z: p.z })).sort((a, b) => a.t - b.t);

export interface Road {
  /** The line, a point every STEP metres, joined up at the ends: x and y as on the track map, z is the height. All in metres. */
  line: [number, number, number][];
  /** Once around that line, in metres. */
  length: number;
  /** Metres along the line `t` seconds into the lap. */
  along: (t: number) => number;
}

const STEP = 3;
/** With a longer hole than this in the positions, the line would cut across the corners. */
const HOLE_S = 2.5;
/** With a longer hole than this in the speeds, only the positions say how far the car went. */
const NO_SPEED_S = 1;
/** How long before a standstill the positions are already wrong. */
const STALL_S = 1.5;
/** How far the line is smoothed, in metres, and how far the car's place on it, in seconds. */
const SMOOTH_M = 7;
const SMOOTH_S = 0.8;

const bell = (x: number, wide: number) => Math.exp(-(x * x) / (2 * wide * wide));

export function lapRoad(points: TracePoint[], places: Place[]): Road | null {
  // OpenF1 counts in tenths of a metre.
  let [kept, way, since] = [places.length ? [places[0].x / 10, places[0].y / 10] : [], [0, 0], 0];
  const at = places.map((p) => ({ t: p.t, p: [p.x / 10, p.y / 10, p.z / 10] })).filter((q, i, all) => {
    if (!i) return true;
    const [x, y] = [q.p[0] - kept[0], q.p[1] - kept[1]];
    // Now and then an old position comes again: going backwards would fold the line. Given a second, though, a car can be round a hairpin.
    if (Math.hypot(q.p[0] - all[i - 1].p[0], q.p[1] - all[i - 1].p[1]) <= 1 || (q.t - since < 1 && x * way[0] + y * way[1] < 0)) return false;
    [kept, way, since] = [q.p, [x, y], q.t];
    return true;
  });
  const n = at.length;
  if (n < 50 || points.length < 2 || at.some((q, i) => i && q.t - at[i - 1].t > HOLE_S)) return null;
  // Where Suzuka crosses itself, one reading can have the height of the other road, 6 metres off. The middle one of every three leaves it out.
  const heights = at.map((_, i) => [-1, 0, 1].map((k) => at[(i + k + n) % n].p[2]).sort((a, b) => a - b)[1]);
  at.forEach((q, i) => { q.p[2] = heights[i]; });

  // A curve through the positions (Catmull-Rom), and how far along it each of them is.
  const curve: number[][] = [];
  const metres: number[] = [];
  const reached: number[] = [];
  const apart = (i: number) => Math.max(1, Math.hypot(...at[(i + n) % n].p.map((v, j) => at[(i + 1 + n) % n].p[j] - v)));
  /** Which way the curve goes through a position, per metre. The nearer neighbour counts for more, or a missing position next to it would make a kink. */
  const through = (i: number) => {
    const [before, after] = [apart(i - 1), apart(i)];
    const [a, b, c] = [-1, 0, 1].map((k) => at[(i + k + n) % n].p);
    return b.map((v, j) => (((v - a[j]) / before) * after + ((c[j] - v) / after) * before) / (before + after));
  };
  for (let i = 0; i < n; i++) {
    const [b, c] = [at[i].p, at[(i + 1) % n].p];
    const [out, into] = [through(i), through((i + 1) % n)].map((way) => way.map((v) => v * apart(i)));
    for (let k = 0; k < 10; k++) {
      const u = k / 10;
      const q = b.map((v, j) => v + u * (out[j] + u * (3 * (c[j] - v) - 2 * out[j] - into[j] + u * (2 * (v - c[j]) + out[j] + into[j]))));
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

  // No car stands still on a fast lap. Where the positions do, they ran on too far just before, so those say nothing about when it was where.
  const stalls = at.flatMap((q, i) => (i && q.t - at[i - 1].t > 0.5 && reached[i] - reached[i - 1] < 5 * (q.t - at[i - 1].t) ? [{ from: at[i - 1].t - STALL_S, to: q.t }] : []));
  const timed = at.map((q, i) => ({ t: q.t, m: reached[i] }));
  for (const s of stalls) {
    const first = timed.findIndex((q) => q.t > s.from);
    const next = timed.findIndex((q) => q.t >= s.to);
    if (first < 1) continue;
    // Even steps between the good positions on both sides.
    const [a, b] = [timed[first - 1], timed[next]];
    const steps = Math.round((b.t - a.t) / 0.25);
    timed.splice(first, next - first, ...Array.from({ length: steps - 1 }, (_, i) => ({ t: a.t + ((b.t - a.t) * (i + 1)) / steps, m: a.m + ((b.m - a.m) * (i + 1)) / steps })));
  }

  // The speeds give a smooth ride but drift, the positions are right but jumpy: ride on the speeds, pulled gently to the positions.
  /** How far the car was by its positions alone: a curve (a weighted parabola) through those around `t`. */
  const byPlaces = (t: number) => {
    const [s, y] = [[0, 0, 0, 0, 0], [0, 0, 0]];
    timed.forEach((q) => {
      const x = q.t - t;
      if (Math.abs(x) > 4 * SMOOTH_S) return;
      const w = bell(x, SMOOTH_S);
      s.forEach((_, k) => { s[k] += w * x ** k; });
      y.forEach((_, k) => { y[k] += w * x ** k * q.m; });
    });
    const three = (a: number, b: number, c: number) => a * (s[2] * s[4] - s[3] ** 2) - b * (s[1] * s[4] - s[2] * s[3]) + c * (s[1] * s[3] - s[2] ** 2);
    return three(y[0], y[1], y[2]) / three(s[0], s[1], s[2]);
  };
  const hole = (i: number) => points[i].t - points[i - 1].t > NO_SPEED_S;
  const metresAt = [0];
  for (let i = 1; i < points.length; i++) metresAt.push(metresAt[i - 1] + (hole(i) ? byPlaces(points[i].t) - byPlaces(points[i - 1].t) : points[i].d - points[i - 1].d));
  const driven = (t: number) => {
    const next = points.findIndex((p) => p.t >= t);
    const i = next < 0 ? points.length - 1 : Math.max(1, next);
    const [a, b] = [points[i - 1], points[i]];
    if (hole(i)) return metresAt[i - 1] + byPlaces(t) - byPlaces(a.t);
    const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
    // The speed changes evenly between two readings.
    return metresAt[i - 1] + (((a.speed + ((b.speed - a.speed) * f) / 2) / 3.6) * (b.t - a.t)) * f;
  };
  const off = timed.map((q) => ({ t: q.t, by: q.m - driven(q.t) }));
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
  return { line, along, length: line.reduce((sum, p, i) => sum + Math.hypot(...p.map((v, j) => v - line[(i + 1) % count][j])), 0) };
}

/** When a lap passes each corner, in seconds. */
export function cornerTimes(road: Road, corners: { number: number; trackPosition: { x: number; y: number } }[], seconds: number) {
  const times = Array.from({ length: Math.ceil(seconds * 20) }, (_, i) => i / 20);
  const metres = times.map(road.along);
  return corners.flatMap(({ number, trackPosition: p }) => {
    const away = road.line.map(([x, y]) => Math.hypot(x * 10 - p.x, y * 10 - p.y));
    const place = (away.indexOf(Math.min(...away)) / road.line.length) * road.length;
    // The road joins up, so a place just before the start is at the end of the lap.
    const i = metres.findIndex((m) => m >= place + Math.ceil((metres[0] - place) / road.length) * road.length);
    return i < 0 ? [] : [{ number, t: times[i] }];
  });
}
