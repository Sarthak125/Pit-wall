import { describe, expect, it } from 'vitest';
import { countback, fewStarts, finishCounts, groups, movement, placeName, stillToPlay, type Entry } from '../../src/lib/standingsInsights';
import type { Race, RaceWithResults } from '../../src/api/jolpica';

const e = (id: string, pos: number, points: number): Entry => ({ id, name: id, pos, points });

// The 2026 table after round 21 (top seven), from the live site on 29 Nov 2026.
const now = [e('ant', 1, 402), e('ver', 2, 304), e('ham', 3, 267), e('rus', 4, 264), e('nor', 5, 264), e('lec', 6, 250), e('pia', 7, 167)];

describe('standings insights', () => {
  it('shows places gained or lost and points scored since the previous round', () => {
    const before = [e('ant', 1, 377), e('ver', 2, 286), e('rus', 3, 252), e('ham', 4, 255), e('nor', 5, 250), e('lec', 6, 240), e('pia', 7, 160)];
    const m = movement(now, before);
    expect(m.get('ham')).toEqual({ change: 1, scored: 12 });
    expect(m.get('rus')).toEqual({ change: -1, scored: 12 });
    expect(m.get('ant')).toEqual({ change: 0, scored: 25 });
    expect(movement([e('new', 1, 10)], []).get('new')).toBeUndefined();
  });

  it('counts the points left from the calendar', () => {
    const cal = [{ round: '21' }, { round: '22' }, { round: '23', Sprint: { date: '2026-12-05' } }] as Race[];
    expect(stillToPlay(cal, 21)).toMatchObject({ races: 2, sprints: 1, driverMax: 58, teamMax: 101 });
    expect(stillToPlay(cal, 23)).toMatchObject({ races: 0, driverMax: 0 });
  });

  it('with one race (25 points) left, Verstappen has P2 secured and P3 to P6 are still open', () => {
    const g = groups(now, 25);
    expect(g.map((x) => `${x.from}-${x.to}`)).toEqual(['1-1', '2-2', '3-6', '7-7']);
    expect(g[2].members.map((m) => m.id)).toEqual(['ham', 'rus', 'nor', 'lec']);
  });

  it('a gap exactly equal to the points left is still open (a tie goes to countback)', () => {
    expect(groups([e('a', 1, 50), e('b', 2, 25)], 25)).toHaveLength(1);
    expect(groups([e('a', 1, 50), e('b', 2, 24)], 25)).toHaveLength(2);
  });

  it('explains a tie by the first finishing place where one has more', () => {
    const r = (pos: Record<string, number>): RaceWithResults =>
      ({ round: '1', Results: Object.entries(pos).map(([id, p]) => ({ positionText: String(p), Driver: { driverId: id }, Constructor: { constructorId: id } })) }) as unknown as RaceWithResults;
    const counts = finishCounts([r({ rus: 1, nor: 1 }), r({ rus: 2, nor: 3 }), r({ rus: 2, nor: 2 }), r({ rus: 4, nor: 'R' as unknown as number })], 'driver');
    // Russell: 1 win, 2 seconds; Norris: 1 win, 1 second.
    expect(countback(counts, 'rus', 'nor')).toEqual({ place: 2, ahead: 2, behind: 1 });
    // If the data says the other way round, no reason is given.
    expect(countback(counts, 'nor', 'rus')).toBeNull();
    expect(placeName(2, 2)).toBe('2nd places');
    expect(placeName(1, 1)).toBe('win');
  });
});

describe('few starts', () => {
  const race = (round: number, ids: string[]) => ({ round: String(round), Results: ids.map((id) => ({ Driver: { driverId: id } })) }) as unknown as RaceWithResults;
  it('marks drivers who started a quarter or fewer of the races held', () => {
    const races = Array.from({ length: 21 }, (_, i) => race(i + 1, ['ver', i === 4 ? 'hirakawa' : 'ocon', ...(i < 3 ? ['tsunoda'] : []), ...(i > 18 ? ['camara'] : [])]));
    const f = fewStarts(races);
    expect(f.get('hirakawa')).toEqual([1, 21]);
    expect(f.get('camara')).toEqual([2, 21]);
    expect(f.get('tsunoda')).toEqual([3, 21]);
    expect(f.has('ocon')).toBe(false);
    expect(f.has('ver')).toBe(false);
  });
  it('says nothing early in the season', () => {
    expect(fewStarts([race(1, ['a']), race(2, ['b'])]).size).toBe(0);
  });
});
