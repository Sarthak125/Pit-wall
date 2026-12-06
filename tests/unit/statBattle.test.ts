import { describe, expect, it } from 'vitest';
import type { CardData } from '../../src/lib/driverCards';
import { compare, computerPick, deal, MAX_ROUNDS, newBattle, play, winnerOf } from '../../src/lib/statBattle';

const raw = { pointsPerRace: 1, qualifying: 10, finish: 10, pointsFinishes: 20, finishRate: 90, duel: [1, 2] as [number, number] };
const card = (driverId: string, o: Partial<CardData> = {}, r: Partial<CardData['raw']> = {}): CardData => ({
  driverId, code: driverId.slice(0, 3).toUpperCase(), given: 'Test', family: driverId, number: '7', nationality: 'British', team: 'Team', teamId: 'team',
  starts: 20, points: 10, pos: 10, wins: 0, podiums: 0, poles: 0, dnfs: 1, form: [], best: null, worst: null,
  raw: { ...raw, ...r }, ratings: [50, 50, 50, 50, 50, 50], overall: 50, mate: null, ...o,
});
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };

describe('stat battle', () => {
  it('compares real figures, lower winning for average positions, and a missing figure losing', () => {
    expect(compare(0, card('a', {}, { pointsPerRace: 9 }), card('b'))).toBe(1);
    expect(compare(1, card('a', {}, { qualifying: 3 }), card('b'))).toBe(1);
    expect(compare(2, card('a', {}, { finish: 15 }), card('b'))).toBe(-1);
    expect(compare(5, card('a', {}, { duel: [3, 4] }), card('b'))).toBe(1);
    expect(compare(5, card('a', {}, { duel: [0, 0] }), card('b'))).toBe(-1);
    expect(compare(3, card('a'), card('b'))).toBe(0);
  });

  it('deals two hands of different drivers, balanced by points, skipping drivers with too few starts', () => {
    const cards = Array.from({ length: 16 }, (_, i) => card(`d${i}`, { points: i * 10, starts: i === 0 ? 2 : 20 }));
    for (let k = 0; k < 20; k++) {
      const [you, cpu] = deal(cards, seq((k % 10) / 10, 0.37, 0.71))!;
      expect(you).toHaveLength(6);
      expect(cpu).toHaveLength(6);
      const ids = [...you, ...cpu].map((c) => c.driverId);
      expect(new Set(ids).size).toBe(12);
      expect(ids).not.toContain('d0');
      const sum = (h: CardData[]) => h.reduce((s, c) => s + c.points, 0);
      expect(Math.abs(sum(you) - sum(cpu))).toBeLessThanOrEqual(60);
    }
    expect(deal(cards.slice(0, 5), Math.random)).toBeNull();
  });

  it('gives both cards to the winner, keeps cards apart on a tie, and passes the pick to the winner', () => {
    const a = card('a', {}, { pointsPerRace: 9 }), b = card('b'), c = card('c'), d = card('d');
    let g = play(newBattle([[a, c], [b, d]]), 0);
    expect(g.you.map((x) => x.driverId)).toEqual(['c', 'a', 'b']);
    expect(g.cpu.map((x) => x.driverId)).toEqual(['d']);
    expect(g.picker).toBe('you');
    g = play(g, 3); // c against d: equal figures
    expect(g.you.map((x) => x.driverId)).toEqual(['a', 'b', 'c']);
    expect(g.cpu.map((x) => x.driverId)).toEqual(['d']);
    expect(g.last?.result).toBe(0);
    expect(winnerOf(g)).toBeNull();
  });

  it('ends when one side has every card, or after the last round with the most cards', () => {
    const g = play(newBattle([[card('a', {}, { pointsPerRace: 9 })], [card('b')]]), 0);
    expect(winnerOf(g)).toBe('you');
    const long = { ...newBattle([[card('a'), card('c')], [card('b')]]), round: MAX_ROUNDS };
    expect(winnerOf(long)).toBe('you');
  });

  it("usually picks the computer card's best-rated stat, and never one it has no figure for", () => {
    const c = card('c', { ratings: [10, 20, 95, 30, 40, 50] });
    expect(computerPick(c, () => 0)).toBe(2);
    const noDuel = card('n', { ratings: [10, 20, 30, 40, 50, 99] }, { duel: [0, 0] });
    expect(computerPick(noDuel, () => 0)).toBe(4);
    for (let k = 0; k < 10; k++) expect(computerPick(noDuel, seq(0.99, k / 10))).not.toBe(5);
  });
});
