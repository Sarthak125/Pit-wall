import { expect, test } from 'vitest';
import { latestTeamLast, type DriverStanding, type Result } from '../../src/api/jolpica';
import { carPaint } from '../../src/lib/carPaint';
import { PATTERN_GLSL, PATTERNS } from '../../src/lib/carPatterns';
import { teamCar } from '../../src/lib/teamCars';
import { FALLBACK_COLOUR, teamColour } from '../../src/lib/teams';

const TEAMS_2026 = ['mclaren', 'ferrari', 'red_bull', 'mercedes', 'aston_martin', 'williams', 'alpine', 'haas', 'rb', 'audi', 'cadillac'];

test('every 2026 team has its own colour and its own car paint', () => {
  for (const id of TEAMS_2026) {
    expect(teamCar('2026', id), id).not.toBeNull();
    expect(teamColour(id), id).not.toBe(FALLBACK_COLOUR);
    expect(carPaint('2026', id, '#123456').main, id).not.toBe('#123456');
  }
  expect(new Set(TEAMS_2026.map((id) => teamColour(id))).size).toBe(11);
  expect(new Set(TEAMS_2026.map((id) => JSON.stringify(carPaint('2026', id, '')))).size).toBe(11);
  expect(carPaint('2019', 'williams', '#123456')).toMatchObject({ main: '#123456', accent: '#123456', pattern: 'plain' });
});

test('every 2026 team has its own pattern, and every pattern is drawn', () => {
  const used = TEAMS_2026.map((id) => carPaint('2026', id, '').pattern);
  expect([...used, 'plain'].sort()).toEqual([...PATTERNS].sort());
  // The shader knows a pattern by its place in the list.
  for (let i = 1; i < PATTERNS.length; i++) expect(PATTERN_GLSL, PATTERNS[i]).toContain(`uPattern == ${i})`);
});

test('a driver who went back to an earlier team is shown at the team of the latest race', () => {
  const driver = (driverId: string, ...teams: string[]) => ({ Driver: { driverId }, Constructors: teams.map((constructorId) => ({ constructorId })) }) as unknown as DriverStanding;
  const raced = (driverId: string, constructorId: string) => ({ Driver: { driverId }, Constructor: { constructorId } }) as unknown as Result;
  const teams = (rows: DriverStanding[]) => rows.map((s) => s.Constructors.map((c) => c.constructorId));
  const table = [driver('lawson', 'rb', 'red_bull'), driver('hadjar', 'red_bull'), driver('absent', 'haas', 'audi')];
  expect(teams(latestTeamLast(table, [raced('lawson', 'rb'), raced('hadjar', 'red_bull')]))).toEqual([['red_bull', 'rb'], ['red_bull'], ['haas', 'audi']]);
  // Unchanged tables come back as they are, so pages are not redrawn (or their refresh put off) for nothing.
  expect(latestTeamLast(table, [])).toBe(table);
  expect(latestTeamLast(table, [raced('lawson', 'red_bull')])).toBe(table);
});
