/**
 * Stat battle against the computer: each side gets a hand of driver cards from one finished season. Each round the
 * top cards meet; whoever's turn it is picks one of the six card stats, and the better real figure wins both cards.
 * The game ends when one side has every card, or after MAX_ROUNDS (most cards wins).
 */
import { MIN_STARTS, STAT_LABELS, type CardData } from './driverCards';

export const HAND = 6;
export const MAX_ROUNDS = 15;

export interface BattleStat {
  label: (typeof STAT_LABELS)[number];
  value: (c: CardData) => number | null;
  lowerWins?: boolean;
}

/** The six stats on the front of a card, compared by their real figures (not the 1 to 99 ratings). */
export const BATTLE_STATS: BattleStat[] = [
  { label: STAT_LABELS[0], value: (c) => c.raw.pointsPerRace },
  { label: STAT_LABELS[1], value: (c) => c.raw.qualifying, lowerWins: true },
  { label: STAT_LABELS[2], value: (c) => c.raw.finish, lowerWins: true },
  { label: STAT_LABELS[3], value: (c) => c.raw.pointsFinishes },
  { label: STAT_LABELS[4], value: (c) => c.raw.finishRate },
  { label: STAT_LABELS[5], value: (c) => (c.raw.duel[1] ? c.raw.duel[0] / c.raw.duel[1] : null) },
];

/** 1 when `a` has the better figure, -1 when `b` has, 0 for a tie. A missing figure loses to any real one. */
export function compare(k: number, a: CardData, b: CardData): 1 | -1 | 0 {
  const s = BATTLE_STATS[k];
  const va = s.value(a), vb = s.value(b);
  if (va === vb) return 0;
  if (va == null) return -1;
  if (vb == null) return 1;
  return (s.lowerWins ? va < vb : va > vb) ? 1 : -1;
}

function shuffle<T>(xs: T[], rand: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Two hands of `size` random drivers, dealt so neither side gets all the strong ones: the cards are sorted by points
 * and dealt in a snake (you, computer, computer, you, ...), then each hand is shuffled.
 */
export function deal(cards: CardData[], rand: () => number, size = HAND): [CardData[], CardData[]] | null {
  const pool = cards.filter((c) => c.starts >= MIN_STARTS);
  if (pool.length < size * 2) return null;
  const picked = shuffle(pool, rand).slice(0, size * 2).sort((a, b) => b.points - a.points);
  const you: CardData[] = [], cpu: CardData[] = [];
  picked.forEach((c, i) => ((i % 4 === 0 || i % 4 === 3) ? you : cpu).push(c));
  return [shuffle(you, rand), shuffle(cpu, rand)];
}

/** The computer's pick: usually its card's best-rated stat, sometimes a random one, so it can be beaten. */
export function computerPick(c: CardData, rand: () => number, smart = 0.7): number {
  const usable = BATTLE_STATS.map((s, k) => (s.value(c) == null ? -1 : k)).filter((k) => k >= 0);
  if (!usable.length) return 0;
  if (rand() < smart && c.ratings) return usable.reduce((best, k) => ((c.ratings![k] ?? 0) > (c.ratings![best] ?? 0) ? k : best), usable[0]);
  return usable[Math.floor(rand() * usable.length)];
}

export interface Battle {
  you: CardData[];
  cpu: CardData[];
  /** Who picks the stat this round: the winner of the last round (a tie keeps the same picker). */
  picker: 'you' | 'cpu';
  round: number;
  last: { stat: number; yours: CardData; theirs: CardData; result: 1 | -1 | 0; picker: 'you' | 'cpu' } | null;
}

export const newBattle = (hands: [CardData[], CardData[]]): Battle => ({ you: hands[0], cpu: hands[1], picker: 'you', round: 0, last: null });

/** Plays the top cards on stat `k`: the winner puts both at the bottom of their pile; on a tie each keeps their own. */
export function play(b: Battle, k: number): Battle {
  const [yours, ...youRest] = b.you;
  const [theirs, ...cpuRest] = b.cpu;
  const result = compare(k, yours, theirs);
  const you = result === 1 ? [...youRest, yours, theirs] : result === 0 ? [...youRest, yours] : youRest;
  const cpu = result === -1 ? [...cpuRest, theirs, yours] : result === 0 ? [...cpuRest, theirs] : cpuRest;
  const picker = result === 1 ? 'you' : result === -1 ? 'cpu' : b.picker;
  return { you, cpu, picker, round: b.round + 1, last: { stat: k, yours, theirs, result, picker: b.picker } };
}

export function winnerOf(b: Battle): 'you' | 'cpu' | 'draw' | null {
  if (b.you.length && b.cpu.length && b.round < MAX_ROUNDS) return null;
  return b.you.length === b.cpu.length ? 'draw' : b.you.length > b.cpu.length ? 'you' : 'cpu';
}
