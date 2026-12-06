/**
 * Daily guess the driver: one mystery driver a day, the same for everyone (picked from the UTC date, so no server is
 * needed). Clues come from the driver's real card for one finished season, revealed one at a time; each wrong guess or
 * skip reveals the next one.
 */
import { MIN_STARTS, type CardData } from './driverCards';

/** Finished seasons only, so a day's answer never changes as new results come in. */
export const GUESS_SEASONS = ['2022', '2023', '2024', '2025'] as const;
export const MAX_CLUES = 7;
const FIRST_DAY = Date.UTC(2026, 11, 6);

/** Puzzle number for a moment: 1 on 6 December 2026 (UTC), then one more each UTC day. */
export function dayNumber(now: number): number {
  return Math.floor((now - FIRST_DAY) / 86_400_000) + 1;
}

/** A well-mixed whole number from the day, so neighbouring days don't pick neighbouring drivers. */
function mix(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export const seasonFor = (day: number) => GUESS_SEASONS[mix(day) % GUESS_SEASONS.length];

/** The day's driver among the season's final cards: only drivers with enough starts to have real stats. */
export function answerFor(day: number, cards: CardData[]): CardData | null {
  const pool = cards.filter((c) => c.starts >= MIN_STARTS).sort((a, b) => a.driverId.localeCompare(b.driverId));
  return pool.length ? pool[mix(day * 31 + 7) % pool.length] : null;
}

const fig = (n: number | null, digits = 0) => (n == null ? '-' : n.toFixed(digits));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The clues, hardest first. Every one is a real figure from the card. */
export function cluesFor(c: CardData, season: string): string[] {
  const r = c.raw;
  return [
    `${season} season: ${plural(c.starts, 'race start')}, finished ${fig(r.finishRate)}% of them.`,
    `${fig(r.pointsPerRace, 1)} points a race, in the points ${fig(r.pointsFinishes)}% of the time.`,
    r.qualifying == null ? `Finished P${fig(r.finish, 1)} on average.` : `Qualified P${fig(r.qualifying, 1)} and finished P${fig(r.finish, 1)} on average.`,
    `${plural(c.wins, 'win')}, ${plural(c.podiums, 'podium')}, ${plural(c.poles, 'pole')}.`,
    `P${c.pos} in the championship with ${plural(c.points, 'point')}.`,
    `${c.nationality}, car number ${c.number}.`,
    `Last team of the season: ${c.team}.`,
  ];
}

/** A guess is a driverId, or null for a skipped clue. */
export type Guess = string | null;

export interface GameState {
  day: number;
  guesses: Guess[];
}

export function outcome(g: Guess[], answerId: string): 'won' | 'lost' | 'playing' {
  if (g.length && g[g.length - 1] === answerId) return 'won';
  return g.length >= MAX_CLUES ? 'lost' : 'playing';
}

/** Spoiler-free result to paste anywhere: one square per clue. */
export function shareText(day: number, g: Guess[], answerId: string, url: string): string {
  const won = outcome(g, answerId) === 'won';
  const squares = Array.from({ length: MAX_CLUES }, (_, i) => (i >= g.length ? '⬜' : g[i] === answerId ? '🟩' : g[i] === null ? '⬛' : '🟥')).join('');
  return `Pit Wall daily driver #${day}\n${squares} ${won ? g.length : 'X'}/${MAX_CLUES}\n${url}`;
}

export interface GuessStats {
  played: number;
  won: number;
  streak: number;
  best: number;
  /** Day of the last finished game. */
  last: number;
}

export const NO_STATS: GuessStats = { played: 0, won: 0, streak: 0, best: 0, last: 0 };

/** Stats after finishing `day`'s game. A day already counted is not counted again. */
export function addResult(s: GuessStats, day: number, won: boolean): GuessStats {
  if (day <= s.last) return s;
  const streak = won ? (s.last === day - 1 ? s.streak + 1 : 1) : 0;
  return { played: s.played + 1, won: s.won + (won ? 1 : 0), streak, best: Math.max(s.best, streak), last: day };
}
