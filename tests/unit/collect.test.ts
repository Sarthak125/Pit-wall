import { describe, expect, it } from 'vitest';
import type { RaceWithQualifying, RaceWithResults } from '../../src/api/jolpica';
import { actualFor, collection, MAX_POINTS, scorePicks, validPicks } from '../../src/lib/collect';

const res = (id: string, pos: string) => ({ positionText: pos, position: pos, Driver: { driverId: id } });
const race = { round: '5', raceName: 'Test Grand Prix', Results: [res('ham', '3'), res('ver', '1'), res('nor', '2'), res('lec', 'R'), res('pia', '4')] } as unknown as RaceWithResults;
const quali = { round: '5', QualifyingResults: [{ position: '2', Driver: { driverId: 'ver' } }, { position: '1', Driver: { driverId: 'nor' } }] } as unknown as RaceWithQualifying;

describe('collect the cards', () => {
  it('reads the official pole and podium in order', () => {
    expect(actualFor(race, quali)).toEqual({ pole: 'nor', podium: ['ver', 'nor', 'ham'] });
    expect(actualFor(race, undefined).pole).toBeNull();
  });

  it('scores the exact podium in full and turns the winner gold', () => {
    const s = scorePicks({ pole: 'nor', podium: ['ver', 'nor', 'ham'] }, actualFor(race, quali));
    expect(s.points).toBe(MAX_POINTS);
    expect(s.gold).toBe('ver');
    expect(s.unlocked.sort()).toEqual(['ham', 'nor', 'ver']);
  });

  it('gives a little for a driver on the podium in another place, nothing for a miss, and no gold', () => {
    const s = scorePicks({ pole: 'ver', podium: ['nor', 'pia', 'ham'] }, actualFor(race, quali));
    expect(s.pole).toBe(false);
    expect(s.places).toEqual(['podium', 'miss', 'exact']);
    expect(s.points).toBe(2 + 5);
    expect(s.unlocked.sort()).toEqual(['ham', 'nor']);
    expect(s.gold).toBeNull();
  });

  it('keeps the round each card was first won, and turns it gold later', () => {
    const a = actualFor(race, quali);
    const owned = collection([
      { round: 7, score: scorePicks({ pole: 'nor', podium: ['ver', 'nor', 'ham'] }, a) },
      { round: 3, score: scorePicks({ pole: 'x', podium: ['ver', 'a', 'b'] }, a) },
    ]);
    expect(owned.get('ver')).toEqual({ round: 3, gold: true });
    expect(owned.get('ham')).toEqual({ round: 7, gold: false });
  });

  it('needs a pole pick and three different podium drivers', () => {
    expect(validPicks({ pole: 'a', podium: ['b', 'c', 'd'] })).toBe(true);
    expect(validPicks({ pole: '', podium: ['b', 'c', 'd'] })).toBe(false);
    expect(validPicks({ pole: 'a', podium: ['b', 'b', 'd'] })).toBe(false);
    expect(validPicks({ pole: 'a', podium: ['b', 'c', ''] })).toBe(false);
  });
});
