import { describe, expect, it } from 'vitest';
import type { CardData } from '../../src/lib/driverCards';
import { makeRound, QUESTIONS, winner } from '../../src/lib/higherLower';

const card = (driverId: string, o: Partial<CardData> = {}): CardData => ({
  driverId, code: driverId.slice(0, 3).toUpperCase(), given: 'Test', family: driverId, number: '7', nationality: 'British', team: 'Team', teamId: 'team',
  starts: 20, points: 10, pos: 10, wins: 0, podiums: 0, poles: 0, dnfs: 1, form: [], best: null, worst: null,
  raw: { pointsPerRace: 0.5, qualifying: 10, finish: 10, pointsFinishes: 20, finishRate: 90, duel: [1, 2] }, ratings: null, overall: null, mate: null, ...o,
});

// A fixed sequence instead of Math.random, so the test is repeatable.
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };

describe('higher or lower', () => {
  it('never asks about two equal figures, a driver against himself, or a driver with too few starts', () => {
    const cards = [card('a', { points: 50, pos: 3 }), card('b', { points: 50, pos: 4 }), card('c', { starts: 2, points: 99 })];
    for (let k = 0; k < 50; k++) {
      const r = makeRound(cards, seq(k / 50, (k * 7 % 50) / 50, (k * 13 % 50) / 50))!;
      expect(r.a.driverId).not.toBe(r.b.driverId);
      expect(r.q.value(r.a)).not.toBe(r.q.value(r.b));
      expect([r.a.driverId, r.b.driverId]).not.toContain('c');
    }
  });

  it('finds the one fair question even when the random draws keep missing it', () => {
    const cards = [card('a', { pos: 1 }), card('b', { pos: 2 })];
    const r = makeRound(cards, () => 0)!;
    expect(r.q.key).toBe('pos');
    expect(winner(r)).toBe('a');
  });

  it('gives null when no fair round exists', () => {
    expect(makeRound([card('a')], Math.random)).toBeNull();
    expect(makeRound([card('a'), card('b')], Math.random)).toBeNull();
  });

  it('treats a lower average position as better, and more points as better', () => {
    const q = (key: string) => QUESTIONS.find((x) => x.key === key)!;
    const a = card('a', { points: 100, raw: { ...card('a').raw, qualifying: 3.2 } });
    const b = card('b', { points: 40, raw: { ...card('b').raw, qualifying: 8.5 } });
    expect(winner({ q: q('quali'), a: b, b: a })).toBe('a');
    expect(winner({ q: q('points'), a: b, b: a })).toBe('a');
    expect(winner({ q: q('dnfs'), a: card('x', { dnfs: 0 }), b: card('y', { dnfs: 3 }) })).toBe('x');
  });

  it('avoids the question just asked when another is possible', () => {
    const cards = [card('a', { points: 50, pos: 1 }), card('b', { points: 20, pos: 2 })];
    for (let k = 0; k < 20; k++) expect(makeRound(cards, seq(k / 20, 0, 0.9), ['points'])!.q.key).not.toBe('points');
  });
});
