import { describe, expect, it } from 'vitest';
import type { RaceWithQualifying, RaceWithResults } from '../../src/api/jolpica';
import { driverCardSnapshots, teamOfWeekend, type CardData, type CardSnapshot } from '../../src/lib/driverCards';
import { teamCardSnapshots, teamOverall, teamStatFigure, TEAM_WEIGHTS } from '../../src/lib/teamCards';

const driver = (id: string) => ({ driverId: id, code: id.slice(0, 3).toUpperCase(), givenName: id, familyName: id, permanentNumber: '7', nationality: 'Dutch' });
const team = (id: string) => ({ constructorId: id, name: id.toUpperCase() });
type Row = [string, string, string, string]; // driver, team, positionText, points
const result = ([id, t, pos, pts]: Row) => ({ number: '7', position: pos, positionText: pos, points: pts, Driver: driver(id), Constructor: team(t), grid: '1', laps: '50', status: pos === 'R' ? 'Engine' : 'Finished' });
const race = (round: number, rows: Row[]) => ({ season: '2026', round: String(round), raceName: `Test ${round} Grand Prix`, date: '2026-01-01', Results: rows.map(result) }) as unknown as RaceWithResults;
const quali = (round: number, rows: [string, string, string][]) =>
  ({ round: String(round), QualifyingResults: rows.map(([id, t, pos]) => ({ number: '7', position: pos, Driver: driver(id), Constructor: team(t) })) }) as unknown as RaceWithQualifying;

// Team "x" is strong and reliable; "y" wins round 4; "z" retires twice.
const rows = (n: number): Row[] =>
  n === 4
    ? [['cat', 'y', '1', '25'], ['ace', 'x', '2', '18'], ['bob', 'x', '3', '15'], ['dee', 'y', '4', '12'], ['eve', 'z', '5', '10'], ['fay', 'z', 'R', '0']]
    : [['ace', 'x', '1', '25'], ['bob', 'x', '2', '18'], ['cat', 'y', '3', '15'], ['dee', 'y', '4', '12'], ['eve', 'z', n === 2 ? 'R' : '5', n === 2 ? '0' : '10'], ['fay', 'z', '6', '8']];
const races = [1, 2, 3, 4].map((n) => race(n, rows(n)));
const qualis = [1, 2, 3, 4].map((n) => quali(n, [['ace', 'x', '1'], ['bob', 'x', '2'], ['cat', 'y', '3'], ['dee', 'y', '4'], ['eve', 'z', '5'], ['fay', 'z', '6']]));

describe('team cards', () => {
  const snaps = teamCardSnapshots(races, [], qualis);
  it('adds up each team across both cars', () => {
    const x = snaps[3].teams.x;
    expect(x.name).toBe('X');
    expect(x.points).toBe(25 * 3 + 18 * 3 + 18 + 15);
    expect(x.starts).toBe(8);
    expect(x.wins).toBe(3);
    expect(x.poles).toBe(4);
    expect(x.drivers.map((d) => d.family)).toEqual(['ace', 'bob']);
    expect(snaps[3].teams.z.dnfs).toBe(2);
    expect(snaps[3].teams.z.raw.reliability).toBe(75);
  });
  it('rates teams from the third round, best of the field at 99', () => {
    expect(snaps[1].teams.x.ratings).toBeNull();
    const x = snaps[3].teams.x;
    expect(x.ratings!.slice(0, 5)).toEqual([99, 99, 99, 99, 99]);
    expect(x.pos).toBe(1);
    expect(snaps[3].teams.z.ratings![4]).toBe(1);
    expect(teamOverall([99, 99, 99, 99, 99, 99])).toBe(99);
    expect(TEAM_WEIGHTS.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
  it('rates the pairing by how evenly both drivers score', () => {
    const y = snaps[3].teams.y;
    expect(y.raw.pairing).toEqual([12 * 4, 15 * 3 + 25]);
    expect(teamStatFigure(5, y)).toBe(`${15 * 3 + 25 - 48} pt gap`);
  });
  it('uses the official standing in the last round', () => {
    const s = teamCardSnapshots(races, [], qualis, new Map([['y', { pos: 1, points: 500 }]]));
    expect(s[3].teams.y.pos).toBe(1);
    expect(s[2].teams.y.pos).toBe(2);
  });
});

describe('team of the weekend', () => {
  const snaps = driverCardSnapshots(races, [], qualis);
  it('picks the drivers whose overall rating rose most, biggest first', () => {
    const t = teamOfWeekend(snaps)!;
    expect(t.round).toBe(4);
    expect(t.picks.length).toBeGreaterThan(0);
    expect(t.picks.length).toBeLessThanOrEqual(5);
    expect(t.picks.every((p) => p.rise > 0)).toBe(true);
    for (let i = 1; i < t.picks.length; i++) expect(t.picks[i - 1].rise).toBeGreaterThanOrEqual(t.picks[i].rise);
    // The first pick has the largest rise of anyone in the field.
    const rises = Object.values(snaps[3].cards).map((c) => (c.overall ?? 0) - (snaps[2].cards[c.driverId]?.overall ?? 0));
    expect(t.picks[0].rise).toBe(Math.max(...rises));
    const cat = t.picks.find((p) => p.card.family === 'cat');
    if (cat) expect(cat.points).toBe(25);
  });
  it('has nothing before there are ratings on both sides of a round', () => {
    expect(teamOfWeekend(snaps, 1)).toBeNull();
    expect(teamOfWeekend(snaps, 3)?.picks ?? []).toEqual([]);
  });
  it('breaks ties by points scored that weekend', () => {
    const card = (id: string, overall: number, points: number, starts = 3) => ({ driverId: id, overall, points, pos: 1, starts }) as unknown as CardData;
    const s: CardSnapshot[] = [
      { round: 1, race: 'A', cards: { a: card('a', 50, 10), b: card('b', 50, 10) } },
      { round: 2, race: 'B', cards: { a: card('a', 52, 12, 4), b: card('b', 52, 30, 4) } },
    ];
    expect(teamOfWeekend(s)!.picks.map((p) => p.card.driverId)).toEqual(['b', 'a']);
  });
  it('leaves out a driver who did not race that weekend, even if their rating rose', () => {
    const card = (id: string, overall: number, starts: number) => ({ driverId: id, overall, points: 0, pos: 1, starts }) as unknown as CardData;
    const s: CardSnapshot[] = [
      { round: 1, race: 'A', cards: { raced: card('raced', 50, 3), reserve: card('reserve', 30, 3) } },
      { round: 2, race: 'B', cards: { raced: card('raced', 51, 4), reserve: card('reserve', 35, 3) } },
    ];
    expect(teamOfWeekend(s)!.picks.map((p) => p.card.driverId)).toEqual(['raced']);
  });
});
