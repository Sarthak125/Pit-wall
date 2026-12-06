import { describe, expect, it } from 'vitest';
import type { CardData } from '../../src/lib/driverCards';
import { addResult, answerFor, cluesFor, dayNumber, GUESS_SEASONS, MAX_CLUES, NO_STATS, outcome, seasonFor, shareText } from '../../src/lib/dailyGuess';

const card = (driverId: string, starts: number): CardData => ({
  driverId, code: driverId.slice(0, 3).toUpperCase(), given: 'Test', family: driverId, number: '7', nationality: 'British', team: 'Team', teamId: 'team',
  starts, points: 1, pos: 10, wins: 0, podiums: 1, poles: 2, dnfs: 0, form: [], best: null, worst: null,
  raw: { pointsPerRace: 0.25, qualifying: 9.5, finish: 11.25, pointsFinishes: 25, finishRate: 90, duel: [1, 4] }, ratings: null, overall: null, mate: null,
});

describe('daily guess the driver', () => {
  it('numbers days by the UTC date', () => {
    expect(dayNumber(Date.UTC(2026, 11, 6, 0, 0))).toBe(1);
    expect(dayNumber(Date.UTC(2026, 11, 6, 23, 59))).toBe(1);
    expect(dayNumber(Date.UTC(2026, 11, 7, 0, 0))).toBe(2);
  });

  it('picks the same driver for everyone on a day, never one with too few starts, whatever the card order', () => {
    const cards = [card('albon', 20), card('bearman', 2), card('gasly', 22), card('zhou', 21)];
    for (let day = 1; day < 60; day++) {
      const a = answerFor(day, cards);
      expect(a?.driverId).toBe(answerFor(day, [...cards].reverse())?.driverId);
      expect(a?.driverId).not.toBe('bearman');
      expect(GUESS_SEASONS).toContain(seasonFor(day));
    }
    expect(answerFor(1, [card('bearman', 2)])).toBeNull();
  });

  it('gives seven clues from the real figures, with singular words where they fit', () => {
    const clues = cluesFor(card('gasly', 22), '2024');
    expect(clues).toHaveLength(MAX_CLUES);
    expect(clues[0]).toBe('2024 season: 22 race starts, finished 90% of them.');
    expect(clues[1]).toBe('0.3 points a race, in the points 25% of the time.');
    expect(clues[3]).toBe('0 wins, 1 podium, 2 poles.');
    expect(clues[4]).toBe('P10 in the championship with 1 point.');
  });

  it('knows when a game is won or lost, and shares it without naming the driver', () => {
    expect(outcome([], 'gasly')).toBe('playing');
    expect(outcome(['albon', null, 'gasly'], 'gasly')).toBe('won');
    expect(outcome(Array(MAX_CLUES).fill(null), 'gasly')).toBe('lost');
    const text = shareText(3, ['albon', null, 'gasly'], 'gasly', 'https://x/#/play');
    expect(text).toBe('Pit Wall daily driver #3\n🟥⬛🟩⬜⬜⬜⬜ 3/7\nhttps://x/#/play');
    expect(text).not.toContain('gasly');
  });

  it('keeps a streak across days in a row, resets it on a loss or a gap, and counts a day once', () => {
    let s = addResult(NO_STATS, 1, true);
    s = addResult(s, 2, true);
    expect(s).toMatchObject({ played: 2, won: 2, streak: 2, best: 2 });
    expect(addResult(s, 2, false)).toBe(s);
    expect(addResult(s, 4, true).streak).toBe(1);
    expect(addResult(s, 3, false)).toMatchObject({ played: 3, won: 2, streak: 0, best: 2 });
  });
});
