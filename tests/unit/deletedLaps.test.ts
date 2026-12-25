import { expect, it } from 'vitest';
import type { Lap, RaceControlMsg } from '../../src/api/openf1';
import { lapsThatCount } from '../../src/lib/raceControl';

const lap = (driver_number: number, lap_number: number, lap_duration: number | null) => ({ driver_number, lap_number, lap_duration }) as Lap;
const msg = (minute: number, message: string) => ({ date: `2026-12-05T14:${minute}:00`, message, driver_number: null }) as RaceControlMsg;

it('leaves out laps whose time was deleted, unless it was given back', () => {
  const laps = [lap(27, 9, 85.196), lap(27, 6, 85.4), lap(4, 9, 85.196), lap(11, 3, 83.559), lap(10, 2, null)];
  const messages = [
    msg(40, 'CAR 11 (PER) TIME 1:23.559 WILL BE REINSTATED'), // not in order, as OpenF1 does not promise one
    msg(30, 'CAR 11 (PER) TIME 1:23.559 DELETED - TRACK LIMITS AT TURN 1 LAP 3 18:05:38'),
    msg(31, 'CAR 27 (HUL) TIME 1:25.196 DELETED - TRACK LIMITS AT TURN 16 LAP 9 18:30:43'),
    msg(32, 'CAR 10 (GAS) LAP DELETED - TRACK LIMITS AT TURN 10 (NEXT LAP PIT)'),
  ];
  expect(lapsThatCount(laps, messages)).toEqual(laps.slice(1));
  expect(lapsThatCount(laps, [])).toEqual(laps);
});
