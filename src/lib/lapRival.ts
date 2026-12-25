/** Two real laps on one road: where the rival is while you are somewhere on your lap, and the gap between you. */
import type { Road } from './lapRoad';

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
}

/** Seconds between two worked-out places. */
const EVERY = 0.1;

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
  const count = Math.ceil(last / EVERY);
  const along: number[] = [];
  const across: number[] = [];
  let k = mine.road.along(0) / metres;
  for (let i = 0; i <= count; i++) {
    const p = on(other, theirs.road.along((i / count) * last) / otherMetres);
    // The nearest point of my line, looking only close to the last one: a track can cross itself.
    let best = k;
    for (let j = Math.floor(k) - 10; j <= k + 25; j++) if (flat(on(line, j), p) < flat(on(line, best), p)) best = j;
    const [a, b] = [on(line, best - 1), on(line, best + 1)];
    const [dx, dy] = [(b[0] - a[0]) / flat(a, b), (b[1] - a[1]) / flat(a, b)];
    const c = on(line, best);
    k = best + ((p[0] - c[0]) * dx + (p[1] - c[1]) * dy) / metres;
    along.push(k * metres);
    across.push((p[0] - c[0]) * dy - (p[1] - c[1]) * dx);
  }

  const read = (list: number[], t: number) => {
    const at = Math.min(t, last) / last * count;
    const i = Math.min(count - 1, Math.floor(at));
    return list[i] + (list[i + 1] - list[i]) * (at - i);
  };
  // Positions are a few metres off, but the times at the start, the sector lines and the finish are official: both cars were at the same place then.
  const marks = mine.marks.length === theirs.marks.length ? theirs.marks : [0, last];
  const mineAt = marks === theirs.marks ? mine.marks : [0, mine.marks.at(-1)!];
  const off = marks.map((t, i) => mine.road.along(mineAt[i]) - read(along, t));
  let reached = -Infinity;
  const fixed = along.map((v, i) => {
    const t = (i / count) * last;
    const m = Math.max(1, marks.findIndex((mark) => mark >= t));
    const f = (t - marks[m - 1]) / (marks[m] - marks[m - 1]);
    return reached = Math.max(reached, v + off[m - 1] + (off[m] - off[m - 1]) * f); // never backwards
  });
  const speed = (fixed[count] - fixed[count - 10]) / ((10 * last) / count);

  return {
    // Past the finish it carries on at its last speed, for as long as your lap still takes.
    at: (t) => ({ along: read(fixed, t) + Math.max(0, t - last) * speed, across: read(across, t) }),
    gap: (t) => {
      const here = mine.road.along(t);
      const i = fixed.findIndex((v) => v >= here);
      if (i < 0) return last - t;
      if (!i) return -t;
      const f = (here - fixed[i - 1]) / (fixed[i] - fixed[i - 1]);
      return ((i - 1 + f) / count) * last - t;
    },
  };
}
