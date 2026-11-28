/**
 * Team cards: each constructor's season as six stats, each a 1 to 99 rating against the other teams (99 the best of
 * the field, higher always better), and an overall rating with fixed weights. Worked out round by round from
 * Jolpica's race, sprint and qualifying results, like the driver cards (src/lib/driverCards.ts). The weights are
 * Pit Wall's own choice, not an official measure.
 */
import type { RaceWithQualifying, RaceWithResults, Result } from '../api/jolpica';
import { isClassified } from './driverStats';
import { rateFromPercent } from './driverCards';

/** Rounds a team needs before its ratings appear. */
export const TEAM_MIN_ROUNDS = 3;

export const TEAM_STAT_LABELS = ['Points / round', 'Qualifying', 'Race finish', 'Points finishes', 'Reliability', 'Driver pairing'] as const;
/** Weight of each stat in the overall rating (they add up to 1). */
export const TEAM_WEIGHTS = [0.35, 0.15, 0.2, 0.1, 0.1, 0.1] as const;

export interface TeamDriver {
  driverId: string;
  code: string;
  family: string;
  starts: number;
  points: number;
}

export interface TeamCardData {
  teamId: string;
  name: string;
  pos: number;
  points: number;
  rounds: number;
  /** Car starts (two a round, more with a stand-in). */
  starts: number;
  wins: number;
  podiums: number;
  poles: number;
  dnfs: number;
  /** Drivers who raced for the team, most starts first. */
  drivers: TeamDriver[];
  /** The real figures behind the ratings, in the order of TEAM_STAT_LABELS. */
  raw: { pointsPerRound: number | null; qualifying: number | null; finish: number | null; pointsFinishes: number | null; reliability: number | null; pairing: [number, number] | null };
  ratings: (number | null)[] | null;
  overall: number | null;
}

export interface TeamSnapshot {
  round: number;
  race: string;
  teams: Record<string, TeamCardData>;
}

interface Acc {
  teamId: string;
  name: string;
  rounds: Set<number>;
  starts: number;
  points: number;
  wins: number;
  podiums: number;
  poles: number;
  dnfs: number;
  classified: number;
  inPoints: number;
  finishes: number[];
  qualis: number[];
  drivers: Map<string, TeamDriver>;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round1 = (n: number | null) => (n == null ? null : Math.round(n * 10) / 10);

export function teamOverall(ratings: (number | null)[] | null): number | null {
  if (!ratings || ratings.some((r) => r == null)) return null;
  return Math.round(ratings.reduce<number>((sum, r, i) => sum + (r as number) * TEAM_WEIGHTS[i], 0));
}

/** The two drivers with most starts: points of the lower scorer and the higher scorer. */
function pairing(drivers: TeamDriver[]): [number, number] | null {
  const top = [...drivers].sort((a, b) => b.starts - a.starts).slice(0, 2);
  if (top.length < 2) return null;
  const [a, b] = top.map((d) => d.points).sort((x, y) => x - y);
  return [a, b];
}

/**
 * One snapshot per round with results. `official` (constructor id to position and points) replaces the computed
 * standing in the last snapshot, so the cards agree with the Standings page.
 */
export function teamCardSnapshots(
  races: RaceWithResults[],
  sprints: RaceWithResults[],
  quali: RaceWithQualifying[],
  official?: Map<string, { pos: number; points: number }>,
): TeamSnapshot[] {
  const run = races.filter((r) => r.Results?.length).sort((a, b) => Number(a.round) - Number(b.round));
  const acc = new Map<string, Acc>();
  const out: TeamSnapshot[] = [];
  const team = (id: string, name: string) => {
    let a = acc.get(id);
    if (!a) {
      a = { teamId: id, name, rounds: new Set(), starts: 0, points: 0, wins: 0, podiums: 0, poles: 0, dnfs: 0, classified: 0, inPoints: 0, finishes: [], qualis: [], drivers: new Map() };
      acc.set(id, a);
    }
    a.name = name;
    return a;
  };
  const driver = (a: Acc, r: Pick<Result, 'Driver'>) => {
    let d = a.drivers.get(r.Driver.driverId);
    if (!d) {
      d = { driverId: r.Driver.driverId, code: r.Driver.code ?? r.Driver.familyName.slice(0, 3).toUpperCase(), family: r.Driver.familyName, starts: 0, points: 0 };
      a.drivers.set(d.driverId, d);
    }
    return d;
  };

  run.forEach((race, index) => {
    const roundNo = Number(race.round);
    for (const r of race.Results as Result[]) {
      const a = team(r.Constructor.constructorId, r.Constructor.name);
      const d = driver(a, r);
      const pts = Number(r.points) || 0;
      a.rounds.add(roundNo);
      a.starts++;
      a.points += pts;
      d.starts++;
      d.points += pts;
      if (isClassified(r)) {
        const p = Number(r.positionText);
        a.classified++;
        a.finishes.push(p);
        if (p === 1) a.wins++;
        if (p <= 3) a.podiums++;
        if (p <= 10) a.inPoints++;
      } else a.dnfs++;
    }
    for (const q of quali.find((x) => x.round === race.round)?.QualifyingResults ?? []) {
      const a = acc.get(q.Constructor.constructorId);
      if (!a) continue;
      a.qualis.push(Number(q.position));
      if (Number(q.position) === 1) a.poles++;
    }
    for (const s of sprints.find((x) => x.round === race.round)?.SprintResults ?? []) {
      const a = acc.get(s.Constructor.constructorId);
      if (!a) continue;
      const pts = Number(s.points) || 0;
      a.points += pts;
      driver(a, s).points += pts;
    }

    const all = [...acc.values()];
    const order = [...all].sort((x, y) => y.points - x.points || y.wins - x.wins || x.name.localeCompare(y.name));
    const posOf = new Map(order.map((a, i) => [a.teamId, i + 1]));
    const last = index === run.length - 1;

    const raws = new Map<string, TeamCardData['raw']>();
    for (const a of all) {
      raws.set(a.teamId, {
        pointsPerRound: a.rounds.size ? round1(a.points / a.rounds.size) : null,
        qualifying: round1(mean(a.qualis)),
        finish: round1(mean(a.finishes)),
        pointsFinishes: a.starts ? Math.round((100 * a.inPoints) / a.starts) : null,
        reliability: a.starts ? Math.round((100 * a.classified) / a.starts) : null,
        pairing: pairing([...a.drivers.values()]),
      });
    }
    const score = (raw: TeamCardData['raw'], k: number): number | null => {
      switch (k) {
        case 0: return raw.pointsPerRound;
        case 1: return raw.qualifying == null ? null : -raw.qualifying;
        case 2: return raw.finish == null ? null : -raw.finish;
        case 3: return raw.pointsFinishes;
        case 4: return raw.reliability;
        default: {
          // How evenly the two drivers score: 1 when level, 0 when one has every point. Both on 0 counts as level.
          if (!raw.pairing) return null;
          const [lo, hi] = raw.pairing;
          return hi === 0 ? 1 : lo / hi;
        }
      }
    };
    const eligible = all.filter((a) => a.rounds.size >= TEAM_MIN_ROUNDS);
    const field = Array.from({ length: 6 }, (_, k) => eligible.map((a) => score(raws.get(a.teamId)!, k)).filter((v): v is number => v != null));

    const teams: Record<string, TeamCardData> = {};
    for (const a of all) {
      const raw = raws.get(a.teamId)!;
      let ratings: (number | null)[] | null = null;
      if (a.rounds.size >= TEAM_MIN_ROUNDS) {
        ratings = Array.from({ length: 6 }, (_, k) => {
          const v = score(raw, k);
          if (v == null || !field[k].length) return null;
          const rank = 1 + field[k].filter((x) => x > v).length;
          return rateFromPercent((100 * (field[k].length - rank)) / Math.max(1, field[k].length - 1));
        });
      }
      const off = last ? official?.get(a.teamId) : undefined;
      teams[a.teamId] = {
        teamId: a.teamId, name: a.name, pos: off?.pos ?? posOf.get(a.teamId)!, points: off?.points ?? a.points, rounds: a.rounds.size, starts: a.starts,
        wins: a.wins, podiums: a.podiums, poles: a.poles, dnfs: a.dnfs,
        drivers: [...a.drivers.values()].sort((x, y) => y.starts - x.starts || y.points - x.points),
        raw, ratings, overall: teamOverall(ratings),
      };
    }
    out.push({ round: roundNo, race: race.raceName, teams });
  });
  return out;
}

/** The real figure behind team stat `k`. */
export function teamStatFigure(k: number, t: TeamCardData): string {
  const r = t.raw;
  switch (k) {
    case 0: return r.pointsPerRound == null ? '-' : r.pointsPerRound.toFixed(1);
    case 1: return r.qualifying == null ? '-' : `P${r.qualifying.toFixed(1)}`;
    case 2: return r.finish == null ? '-' : `P${r.finish.toFixed(1)}`;
    case 3: return r.pointsFinishes == null ? '-' : `${r.pointsFinishes}%`;
    case 4: return r.reliability == null ? '-' : `${r.reliability}%`;
    default: return r.pairing ? `${r.pairing[1] - r.pairing[0]} pts apart` : '-';
  }
}
