/** Two real laps on one road: where the rival is while you are somewhere on your lap, and the gap between you. */
import type { Road } from './lapRoad';
import type { TracePoint } from './telemetry';

export interface TimedRoad {
  road: Road;
  /** When the lap passed the start, the two sector lines and the finish, in seconds: 0 first, the lap time last. */
  marks: number[];
}
export interface Rival {
  /** Where the rival is `t` seconds into its lap: metres along your road, and metres beside your line (above 0 to the right). */
  at: (t: number) => { along: number; across: number };
  /** Seconds the rival is behind you, `t` seconds into your lap; below 0 it is ahead. */
  gap: (t: number) => number;
  /** The time in the rival's own readings, `t` seconds into its lap: OpenF1's lap starts can be a second off. */
  clock: (t: number) => number;
  /** The other way round: seconds into its lap, from a time in its readings. */
  official: (read: number) => number;
}

/** Seconds between two worked-out places. */
const EVERY = 0.1;
/** How far off a lap's start can be, in seconds. */
const SPARE = 2;

export function lapRival(mine: TimedRoad, theirs: TimedRoad): Rival {
  const { line } = mine.road;
  const flat = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const metres = mine.road.length / line.length;
  const other = theirs.road.line;
  const otherMetres = theirs.road.length / other.length;
  /** The point this many steps along a line that joins up at its ends. */
  const on = (l: Road['line'], k: number) => {
    const i = Math.floor(k);
    const [a, b] = [l[((i % l.length) + l.length) % l.length], l[(((i + 1) % l.length) + l.length) % l.length]];
    return a.map((v, j) => v + (b[j] - v) * (k - i));
  };

  const last = theirs.marks.at(-1)!;
  /** Where the rival is on its own road; at the speed it had there before its first reading and after its last. */
  const place = (t: number) => {
    const { along } = theirs.road;
    if (t < 0) return along(0) + (along(1) - along(0)) * t;
    return t > last ? along(last) + (along(last) - along(last - 1)) * (t - last) : along(t);
  };
  const count = Math.ceil((last + 2 * SPARE) / EVERY);
  const step = (last + 2 * SPARE) / count;
  const along: number[] = [];
  const across: number[] = [];
  const start = Math.round(mine.road.along(0) / metres);
  const first = on(other, place(-SPARE) / otherMetres);
  let k = start;
  for (let j = start - 100; j <= start + 100; j++) if (flat(on(line, j), first) < flat(on(line, k), first)) k = j;
  for (let i = 0; i <= count; i++) {
    const p = on(other, place(i * step - SPARE) / otherMetres);
    // The nearest point of my line, looking only close to the last one: a track can cross itself.
    let best = k;
    for (let j = Math.floor(k) - 10; j <= k + 25; j++) if (flat(on(line, j), p) < flat(on(line, best), p)) best = j;
    const [a, b] = [on(line, best - 1), on(line, best + 1)];
    const [dx, dy] = [(b[0] - a[0]) / flat(a, b), (b[1] - a[1]) / flat(a, b)];
    const c = on(line, best);
    k = best + ((p[0] - c[0]) * dx + (p[1] - c[1]) * dy) / metres;
    along.push(Math.max(k * metres, along.at(-1) ?? -Infinity)); // never backwards
    across.push((p[0] - c[0]) * dy - (p[1] - c[1]) * dx);
  }

  const read = (list: number[], t: number) => {
    const at = Math.min(count, Math.max(0, (t + SPARE) / step));
    const i = Math.min(count - 1, Math.floor(at));
    return list[i] + (list[i + 1] - list[i]) * (at - i);
  };
  /** When the rival reaches a place, by its own readings. */
  const reaches = (metre: number) => {
    const i = along.findIndex((v) => v >= metre);
    if (i < 0) return last + SPARE;
    return i ? (i - 1 + (metre - along[i - 1]) / (along[i] - along[i - 1])) * step - SPARE : -SPARE;
  };
  // The times at the start, the sector lines and the finish are official: both cars were at the same place then. They set the rival's
  // clock right. Moving the rival by metres instead would put it seconds off in a slow corner.
  const same = mine.marks.length === theirs.marks.length;
  const marks = same ? theirs.marks : [0, last];
  const mineAt = same ? mine.marks : [0, mine.marks.at(-1)!];
  const shown = marks.map((_, i) => reaches(mine.road.along(mineAt[i])));
  const between = (from: number[], to: number[], t: number) => {
    const m = Math.min(from.length - 1, Math.max(1, from.findIndex((v) => v >= t)));
    const f = (t - from[m - 1]) / (from[m] - from[m - 1]);
    return to[m - 1] + (to[m] - to[m - 1]) * f;
  };
  const clock = (t: number) => (t > last ? shown.at(-1)! + t - last : between(marks, shown, t));
  const official = (read: number) => (read > shown.at(-1)! ? last + read - shown.at(-1)! : between(shown, marks, read));
  const speed = place(last + 1) - place(last);

  return {
    // Past the finish it carries on at its last speed, for as long as your lap still takes.
    at: (t) => ({ along: read(along, clock(t)) + Math.max(0, clock(t) - last - SPARE) * speed, across: read(across, clock(t)) }),
    gap: (t) => official(reaches(mine.road.along(t))) - t,
    clock,
    official,
  };
}

/** Two laps' readings on one scale: metres along my road from where my lap starts, and seconds since each lap's official start. */
export function onOneRoad(mine: TimedRoad & { points: TracePoint[] }, theirs: TimedRoad & { points: TracePoint[] }): [TracePoint[], TracePoint[]] {
  const { at, clock, official } = lapRival(mine, theirs);
  const start = mine.road.along(0);
  const last = theirs.marks.at(-1)!;
  const { points } = theirs;
  // What the car did before its first reading and after its last is not known.
  const end = (t: number): TracePoint => {
    const near = points[t ? points.length - 1 : 0];
    return Math.abs(clock(t) - near.t) > 0.5 ? { t, d: 0, speed: NaN, throttle: NaN, brake: 0, gear: NaN, rpm: NaN } : { ...near, t };
  };
  const timed = [end(0), ...points.map((p) => ({ ...p, t: official(p.t) })).filter((p) => p.t > 0 && p.t < last), end(last)];
  return [mine.points.map((p) => ({ ...p, d: mine.road.along(p.t) - start })), timed.map((p) => ({ ...p, d: at(p.t).along - start }))];
}
