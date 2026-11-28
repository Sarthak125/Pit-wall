/**
 * Extra reading of the championship tables: movement since the previous round, what is still to play for, and why
 * two entries level on points are in the order they are.
 */
import type { Race, RaceWithResults } from '../api/jolpica';

export interface Entry {
  id: string;
  name: string;
  points: number;
  /** Position in the table (1 = leader). */
  pos: number;
}

/** Positions gained (positive) or lost since the previous round, and points scored in it. Missing when not in the previous table. */
export function movement(now: Entry[], before: Entry[]): Map<string, { change: number; scored: number }> {
  const prev = new Map(before.map((e) => [e.id, e]));
  const out = new Map<string, { change: number; scored: number }>();
  for (const e of now) {
    const p = prev.get(e.id);
    if (p) out.set(e.id, { change: p.pos - e.pos, scored: Math.round((e.points - p.points) * 10) / 10 });
  }
  return out;
}

/** Most points a driver or a team can still score: a Grand Prix win is 25 (25 + 18 for a team's one-two), a sprint win 8 (8 + 7). */
export const MAX_POINTS = { driver: { race: 25, sprint: 8 }, team: { race: 43, sprint: 15 } };

export interface StillToPlay {
  races: number;
  sprints: number;
  driverMax: number;
  teamMax: number;
  /** The rounds still to come, in order. */
  next: Race[];
}

/** What is left after the last round with results. Sprint weekends are those the calendar lists with a sprint. */
export function stillToPlay(schedule: Race[], doneRound: number): StillToPlay {
  const next = schedule.filter((r) => Number(r.round) > doneRound).sort((a, b) => Number(a.round) - Number(b.round));
  const sprints = next.filter((r) => !!r.Sprint).length;
  return {
    races: next.length,
    sprints,
    driverMax: next.length * MAX_POINTS.driver.race + sprints * MAX_POINTS.driver.sprint,
    teamMax: next.length * MAX_POINTS.team.race + sprints * MAX_POINTS.team.sprint,
    next,
  };
}

export interface Group {
  from: number;
  to: number;
  members: Entry[];
}

/**
 * Splits the table into groups whose order can still change: neighbours stay in one group while the gap between
 * them is no more than the points left. Across a gap bigger than that nobody below can catch anybody above, so each
 * group's places are settled from outside, and a group of one is a position already secured.
 */
export function groups(table: Entry[], left: number): Group[] {
  const out: Group[] = [];
  for (const e of [...table].sort((a, b) => a.pos - b.pos)) {
    const last = out[out.length - 1];
    const prev = last?.members[last.members.length - 1];
    if (last && prev && prev.points - e.points <= left) {
      last.members.push(e);
      last.to = e.pos;
    } else {
      out.push({ from: e.pos, to: e.pos, members: [e] });
    }
  }
  return out;
}

/** How many times each finishing place was reached in Grand Prix results, per driver (or per team, counting both cars). */
export function finishCounts(races: RaceWithResults[], by: 'driver' | 'team'): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const r of races) {
    for (const res of r.Results ?? []) {
      const place = Number(res.positionText);
      if (!Number.isInteger(place) || place < 1) continue;
      const id = by === 'driver' ? res.Driver.driverId : res.Constructor.constructorId;
      const c = out.get(id) ?? [];
      c[place] = (c[place] ?? 0) + 1;
      out.set(id, c);
    }
  }
  return out;
}

export interface Countback {
  /** The finishing place that separates them (1 = wins, 2 = second places...). */
  place: number;
  ahead: number;
  behind: number;
}

/**
 * Why `ahead` is listed above `behind` when level on points: the first finishing place, from wins down, where it
 * has more. Null when the Grand Prix finishes do not explain the order (for example when sprint results or another
 * rule decided it), so the app never claims a reason the data does not show.
 */
export function countback(counts: Map<string, number[]>, ahead: string, behind: string): Countback | null {
  const a = counts.get(ahead) ?? [];
  const b = counts.get(behind) ?? [];
  const last = Math.max(a.length, b.length);
  for (let place = 1; place < last; place++) {
    const x = a[place] ?? 0;
    const y = b[place] ?? 0;
    if (x !== y) return x > y ? { place, ahead: x, behind: y } : null;
  }
  return null;
}

export const placeName = (n: number, count: number) => {
  const word = n === 1 ? 'win' : `${n}${n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'} place`;
  return count === 1 ? word : `${word}s`;
};

/**
 * Drivers who started only a few of the season's Grands Prix (a quarter or fewer, once 6 have been held): stand-ins and
 * late arrivals, so a low place in the table is not read as a full season. Returns driverId to [started, held].
 */
export function fewStarts(races: RaceWithResults[]): Map<string, [number, number]> {
  const held = races.filter((r) => r.Results?.length);
  const starts = new Map<string, number>();
  for (const r of held) for (const res of r.Results ?? []) starts.set(res.Driver.driverId, (starts.get(res.Driver.driverId) ?? 0) + 1);
  const out = new Map<string, [number, number]>();
  if (held.length < 6) return out;
  for (const [id, n] of starts) if (n <= held.length / 4) out.set(id, [n, held.length]);
  return out;
}
