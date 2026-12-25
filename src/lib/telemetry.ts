/**
 * Comparing two laps from OpenF1 car data (about 3.7 readings a second): speed, throttle, brake and gear along the
 * lap, the time gap between the two cars at each point, and who was quicker in each part of the lap.
 *
 * OpenF1 gives no distance, so distance comes from integrating speed over time. Each sector is then scaled to the
 * same length for both laps, so the same point on track lines up for both cars, and exactly so at the sector lines.
 */
import type { CarData, Lap } from '../api/openf1';

export interface TracePoint {
  /** Metres from the start of the lap (after `align`, the same for both laps). */
  d: number;
  /** Seconds from the start of the lap. */
  t: number;
  speed: number;
  throttle: number;
  brake: number;
  gear: number;
  rpm: number;
}

export const fastestLap = (laps: Lap[], driver: number) =>
  laps.filter((l) => l.driver_number === driver && l.date_start && l.lap_duration && !l.is_pit_out_lap).sort((x, y) => x.lap_duration! - y.lap_duration!)[0];

/** OpenF1's date filters for the readings taken during a lap. */
export function lapWindow(l: Lap) {
  const s = Date.parse(l.date_start!);
  return { 'date>': new Date(s).toISOString(), 'date<': new Date(s + l.lap_duration! * 1000).toISOString() };
}

/**
 * A lap's readings with distance and time from the start of the lap. Readings start and stop a fraction of a second
 * away from the line, so the first and last are carried to the line (time 0 and the official lap time): the gap
 * between two laps then starts at zero and ends at the real difference in lap time.
 */
export function lapTrace(rows: CarData[], lapStart: number, lapSeconds: number): { points: TracePoint[]; length: number } {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date)).filter((r) => {
    const t = (Date.parse(r.date) - lapStart) / 1000;
    // A pedal cannot be above 100%. Where OpenF1 says 104, the speed and gear seen next to it were the last ones repeated, so it looks like a missing reading.
    return t > 0 && t < lapSeconds && r.throttle <= 100 && r.brake <= 100;
  });
  if (!sorted.length) return { points: [], length: 0 };
  const reading = (r: CarData, t: number) => ({ t, speed: r.speed, throttle: r.throttle, brake: r.brake > 0 ? 100 : 0, gear: r.n_gear, rpm: r.rpm });
  const timed = [
    reading(sorted[0], 0),
    ...sorted.map((r) => reading(r, (Date.parse(r.date) - lapStart) / 1000)),
    reading(sorted[sorted.length - 1], lapSeconds),
  ];
  const points: TracePoint[] = [];
  let d = 0;
  timed.forEach((p, i) => {
    if (i) d += (((timed[i - 1].speed + p.speed) / 2) / 3.6) * (p.t - timed[i - 1].t);
    points.push({ d, ...p });
  });
  return { points, length: d };
}

/** When a lap passed the start, the two sector lines (if OpenF1 has them) and the finish, in seconds. */
export function lapMarks(l: Lap): number[] {
  const [one, two] = [l.duration_sector_1, l.duration_sector_2];
  return [0, ...(one && two ? [one, one + two] : []), l.lap_duration!];
}

/** Lines two laps up: both cars were at the same place at each of their marks, so the metres between two marks are made the same. */
export function align(a: TracePoint[], b: TracePoint[], marksA: number[], marksB: number[]): [TracePoint[], TracePoint[]] {
  const ends = (m: number[]) => [m[0], m[m.length - 1]];
  const marks = marksA.length === marksB.length ? [marksA, marksB] : [ends(marksA), ends(marksB)];
  const from = [a, b].map((pts, i) => marks[i].map((t) => at(pts, t, 'd', 't')));
  const to = from[0].map((d, k) => (d + from[1][k]) / 2);
  return [a, b].map((pts, i) => pts.map((p) => {
    const k = Math.max(1, marks[i].findIndex((t) => t >= p.t));
    const [d0, d1] = [from[i][k - 1], from[i][k]];
    return { ...p, d: to[k - 1] + (d1 > d0 ? (p.d - d0) / (d1 - d0) : 0) * (to[k] - to[k - 1]) };
  })) as [TracePoint[], TracePoint[]];
}

/** Linear interpolation of a trace field at a distance, or at a time with `by` 't'. */
export function at(points: TracePoint[], where: number, key: keyof TracePoint, by: 'd' | 't' = 'd'): number {
  if (!points.length) return NaN;
  if (where <= points[0][by]) return points[0][key];
  for (let i = 1; i < points.length; i++) {
    if (points[i][by] >= where) {
      const a = points[i - 1], b = points[i];
      const f = b[by] === a[by] ? 0 : (where - a[by]) / (b[by] - a[by]);
      return a[key] + (b[key] - a[key]) * f;
    }
  }
  return points[points.length - 1][key];
}

/** Readings normally come less than two seconds apart. */
const HOLE_S = 2;

export const holes = (points: TracePoint[]) => points.slice(1).map((p, i) => p.t - points[i].t).filter((s) => s > HOLE_S);

/**
 * Fills the holes in a trace: how far the car went there comes from its measured positions (`along`, see lib/lapRoad), four
 * times a second. What it did there stays unknown (NaN).
 */
export function fillHoles(points: TracePoint[], along: (t: number) => number): TracePoint[] {
  const out: TracePoint[] = [];
  points.forEach((p, i) => {
    const a = points[i - 1];
    const last = out[i ? out.length - 1 : 0];
    if (a && p.t - a.t > HOLE_S) {
      const from = last.d - along(a.t);
      for (let t = a.t + 0.25; t < p.t; t += 0.25) out.push({ t, d: from + along(t), speed: NaN, throttle: NaN, brake: 0, gear: NaN, rpm: NaN });
      out.push({ ...p, d: from + along(p.t) });
    } else out.push({ ...p, d: a ? last.d + p.d - a.d : p.d });
  });
  return out;
}

/** What the car was doing `t` seconds into its lap, or null in a hole in the readings. */
export function readingAt(points: TracePoint[], t: number): Omit<TracePoint, 'd'> | null {
  // The first and the last reading count for half a second around them.
  const near = Math.min(points[points.length - 1].t, Math.max(points[0].t, t));
  if (Math.abs(near - t) > 0.5) return null;
  t = near;
  const i = points.findIndex((p) => p.t >= t);
  const b = points[i];
  const a = points[i - 1] ?? b;
  if (b.t - a.t > HOLE_S) return null;
  const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
  const mix = (k: 'speed' | 'throttle' | 'rpm') => a[k] + (b[k] - a[k]) * f;
  // The gear, the brake (only on or off) and the revs of a gear change in one go, so those stay as last read.
  return { t, speed: mix('speed'), throttle: mix('throttle'), brake: a.brake, gear: a.gear, rpm: a.gear === b.gear ? mix('rpm') : a.rpm };
}

/** Gap at `n` points along the lap: positive means car B is behind (took longer to get there). */
export function gapAlong(a: TracePoint[], b: TracePoint[], length: number, n = 200): { d: number; gap: number }[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const d = (length * i) / n;
    return { d, gap: at(b, d, 't') - at(a, d, 't') };
  });
}

/** The lap cut into `n` equal parts, each with which car was quicker through it and by how much. */
export function segmentWinners(a: TracePoint[], b: TracePoint[], length: number, n = 25): { from: number; to: number; faster: 'a' | 'b'; by: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const from = (length * i) / n, to = (length * (i + 1)) / n;
    const ta = at(a, to, 't') - at(a, from, 't');
    const tb = at(b, to, 't') - at(b, from, 't');
    return { from, to, faster: ta <= tb ? 'a' : 'b', by: Math.abs(ta - tb) };
  });
}
