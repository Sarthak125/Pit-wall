/**
 * Higher or lower: two drivers from one season and one stat; tap the driver with the better figure. Every figure is a
 * real one from the season's driver cards. Pairs with equal figures are never asked.
 */
import { MIN_STARTS, type CardData } from './driverCards';

export interface Question {
  key: string;
  ask: (season: string) => string;
  value: (c: CardData) => number | null;
  show: (c: CardData) => string;
  /** True when the smaller number is the better one (average positions). */
  lowerWins?: boolean;
}

const n = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;

export const QUESTIONS: Question[] = [
  { key: 'points', ask: (s) => `Who scored more points in ${s}?`, value: (c) => c.points, show: (c) => n(c.points, 'point') },
  { key: 'wins', ask: (s) => `Who won more races in ${s}?`, value: (c) => c.wins, show: (c) => n(c.wins, 'win') },
  { key: 'podiums', ask: (s) => `Who had more podiums in ${s}?`, value: (c) => c.podiums, show: (c) => n(c.podiums, 'podium') },
  { key: 'poles', ask: (s) => `Who took more poles in ${s}?`, value: (c) => c.poles, show: (c) => n(c.poles, 'pole') },
  { key: 'pos', ask: (s) => `Who finished higher in the ${s} championship?`, value: (c) => c.pos, show: (c) => `P${c.pos}`, lowerWins: true },
  { key: 'quali', ask: (s) => `Who qualified higher on average in ${s}?`, value: (c) => c.raw.qualifying, show: (c) => (c.raw.qualifying == null ? '-' : `P${c.raw.qualifying.toFixed(1)}`), lowerWins: true },
  { key: 'finish', ask: (s) => `Who finished races higher on average in ${s}?`, value: (c) => c.raw.finish, show: (c) => (c.raw.finish == null ? '-' : `P${c.raw.finish.toFixed(1)}`), lowerWins: true },
  { key: 'inPoints', ask: (s) => `Who scored points in more of their races in ${s}?`, value: (c) => c.raw.pointsFinishes, show: (c) => `${c.raw.pointsFinishes ?? '-'}% of races` },
  { key: 'dnfs', ask: (s) => `Who retired from fewer races in ${s}?`, value: (c) => c.dnfs, show: (c) => n(c.dnfs, 'retirement'), lowerWins: true },
];

export interface Round {
  q: Question;
  a: CardData;
  b: CardData;
}

/**
 * A random question and pair whose figures differ, or null if the cards have none. `rand` returns 0 to 1 (Math.random
 * in the game, fixed in tests). `skip` lists questions to avoid if possible, so the same one doesn't come twice running.
 */
export function makeRound(cards: CardData[], rand: () => number, skip: string[] = []): Round | null {
  const pool = cards.filter((c) => c.starts >= MIN_STARTS);
  const fresh = QUESTIONS.filter((q) => !skip.includes(q.key));
  const qs = fresh.length ? fresh : QUESTIONS;
  const any = <T,>(xs: T[]) => xs[Math.min(xs.length - 1, Math.floor(rand() * xs.length))];
  const fair = (q: Question, a: CardData, b: CardData) => a !== b && q.value(a) != null && q.value(b) != null && q.value(a) !== q.value(b);
  if (pool.length < 2) return null;
  for (let tries = 0; tries < 40; tries++) {
    const q = any(qs), a = any(pool), b = any(pool);
    if (fair(q, a, b)) return { q, a, b };
  }
  // Unlucky draws: take the first fair pair in order, so a round is always found when one exists.
  for (const q of [...qs, ...QUESTIONS]) for (const a of pool) for (const b of pool) if (fair(q, a, b)) return { q, a, b };
  return null;
}

/** The driverId with the better figure. */
export function winner(r: Round): string {
  const va = r.q.value(r.a) as number, vb = r.q.value(r.b) as number;
  return (r.q.lowerWins ? va < vb : va > vb) ? r.a.driverId : r.b.driverId;
}
