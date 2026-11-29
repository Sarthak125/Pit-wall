import { describe, expect, it } from 'vitest';
import { finale } from '../../src/lib/finale';

const s = (...rows: [string, number][]) => rows.map(([name, points]) => ({ id: name.toLowerCase(), name, points }));

describe('season finale', () => {
  it('is nothing when the title is already decided', () => {
    expect(finale(s(['Norris', 400], ['Verstappen', 370]), false)).toBeNull();
    expect(finale(s(['Norris', 400]), false)).toBeNull();
  });
  it('says what the leader needs, whatever the rival does', () => {
    // 12 ahead, one Grand Prix (25 points) left: P4 (12 points) is not enough if the rival wins (12 + 12 = 24 < 25), P3 (15) is.
    const f = finale(s(['Norris', 400], ['Verstappen', 388], ['Piastri', 300]), false)!;
    expect(f.max).toBe(25);
    expect(f.contenders.map((c) => c.name)).toEqual(['Norris', 'Verstappen']);
    expect(f.lines[0]).toBe('Norris is champion with P3 or better, whatever Verstappen does.');
  });
  it('lists what the rival needs, best finish first', () => {
    const f = finale(s(['Norris', 400], ['Verstappen', 388]), false)!;
    // A win takes Verstappen to 413: Norris on 412 (P4) or less loses. P2 makes 406: Norris needs under 6 (P8). P3 makes 403: under 3 (P9).
    expect(f.lines[1]).toBe('Verstappen needs P1 with Norris P4 or lower; or P2 with Norris P8 or lower; or P3 with Norris P9 or lower.');
  });
  it('counts sprint points on a sprint weekend', () => {
    const f = finale(s(['Norris', 400], ['Verstappen', 370]), true)!;
    expect(f.max).toBe(33);
    expect(f.contenders).toHaveLength(2);
    expect(f.lines[0]).toContain('in the sprint and the Grand Prix');
  });
  it('mentions a third driver who can still mathematically win', () => {
    const f = finale(s(['Norris', 400], ['Verstappen', 390], ['Piastri', 376]), false)!;
    expect(f.contenders.map((c) => c.name)).toEqual(['Norris', 'Verstappen', 'Piastri']);
    expect(f.lines[2]).toBe('Piastri is 24 points behind and needs to win with Norris and Verstappen scoring almost nothing.');
  });
  it('calls a best case of a tie a tie, decided on wins', () => {
    const f = finale(s(['Norris', 400], ['Verstappen', 375]), false)!;
    expect(f.lines[1]).toBe('Verstappen can only tie on points at best, and a tie goes to whoever has more wins.');
  });
});
