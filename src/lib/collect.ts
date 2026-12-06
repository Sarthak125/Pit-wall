/**
 * Collect the cards, replay prototype: predict a past race (pole and podium) with its result hidden, then score the
 * picks against the official result. Every driver you correctly put on pole or on the podium joins your collection;
 * the exact podium in order turns the winner's card gold. The live version (2027) would lock picks on the server
 * before each session; this replay keeps picks on the device and has no lock.
 */
import type { RaceWithQualifying, RaceWithResults } from '../api/jolpica';

export interface Picks {
  pole: string;
  podium: [string, string, string];
}

export const POINTS = { pole: 5, winner: 10, place: 5, onPodium: 2 } as const;
export const MAX_POINTS = POINTS.pole + POINTS.winner + 2 * POINTS.place;

export interface Actual {
  pole: string | null;
  podium: string[];
}

/** The official pole sitter (qualifying P1) and the top three finishers of a race. */
export function actualFor(race: RaceWithResults, quali: RaceWithQualifying | undefined): Actual {
  const pole = quali?.QualifyingResults?.find((q) => q.position === '1')?.Driver.driverId ?? null;
  const podium = [...(race.Results ?? [])]
    .filter((r) => /^[123]$/.test(r.positionText))
    .sort((a, b) => Number(a.positionText) - Number(b.positionText))
    .map((r) => r.Driver.driverId);
  return { pole, podium };
}

export interface Score {
  points: number;
  pole: boolean;
  /** Per podium pick: 'exact' place, 'podium' (on it, wrong place) or 'miss'. */
  places: ('exact' | 'podium' | 'miss')[];
  /** Drivers this race adds to the collection. */
  unlocked: string[];
  /** The winner's driverId when the whole podium was picked in order. */
  gold: string | null;
}

export function scorePicks(p: Picks, a: Actual): Score {
  const pole = !!a.pole && p.pole === a.pole;
  const places = p.podium.map((id, i) => (a.podium[i] === id ? 'exact' : a.podium.includes(id) ? 'podium' : 'miss'));
  const points = (pole ? POINTS.pole : 0) + places.reduce((s, x, i) => s + (x === 'exact' ? (i === 0 ? POINTS.winner : POINTS.place) : x === 'podium' ? POINTS.onPodium : 0), 0);
  const unlocked = [...new Set([...(pole ? [p.pole] : []), ...p.podium.filter((_, i) => places[i] !== 'miss')])];
  const gold = places.every((x) => x === 'exact') && a.podium.length === 3 ? p.podium[0] : null;
  return { points, pole, places, unlocked, gold };
}

export interface Owned {
  /** The round the card was first won. */
  round: number;
  gold: boolean;
}

/** The collection from every scored race: when each card was first won, and whether it has turned gold. */
export function collection(scores: { round: number; score: Score }[]): Map<string, Owned> {
  const out = new Map<string, Owned>();
  for (const { round, score } of [...scores].sort((a, b) => a.round - b.round)) {
    for (const id of score.unlocked) if (!out.has(id)) out.set(id, { round, gold: false });
    if (score.gold) out.set(score.gold, { ...(out.get(score.gold) ?? { round }), gold: true });
  }
  return out;
}

/** Whether a set of picks can be sent: pole chosen and three different drivers on the podium. */
export const validPicks = (p: Picks) => !!p.pole && p.podium.every(Boolean) && new Set(p.podium).size === 3;
