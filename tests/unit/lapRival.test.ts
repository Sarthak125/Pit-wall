import { describe, expect, it } from 'vitest';
import { lapRival, onOneRoad } from '../../src/lib/lapRival';
import { lapRoad, type Place } from '../../src/lib/lapRoad';
import { at, type TracePoint } from '../../src/lib/telemetry';

/** A lap of a round track, `radius` metres from the middle, clockwise, in `seconds`: the turn made after `t` seconds is `turn(t)`, 1 for a whole lap. */
function lap(seconds: number, radius = 300, turn = (t: number) => t / seconds) {
  const length = 2 * Math.PI * radius;
  const times = Array.from({ length: Math.floor(seconds * 4) }, (_, i) => i / 4);
  const speed = (t: number) => ((turn(t + 0.01) - turn(t - 0.01)) / 0.02) * length * 3.6;
  const points: TracePoint[] = [...times, seconds].map((t) => ({ t, d: turn(t) * length, speed: speed(t), throttle: 100, brake: 0, gear: 5, rpm: 10000 }));
  const places: Place[] = times.map((t) => ({ t, x: 10 * radius * Math.cos(-2 * Math.PI * turn(t)), y: 10 * radius * Math.sin(-2 * Math.PI * turn(t)), z: 0 }));
  return { points, places, road: lapRoad(points, places)!, marks: [0, seconds] };
}

describe('two real laps on one road', () => {
  const [mine, slower] = [lap(40), lap(42)];

  it('gives the gap, from nothing at the start to the difference in lap time at the finish', () => {
    const { gap } = lapRival(mine, slower);
    expect(gap(0)).toBeCloseTo(0, 5);
    expect(gap(20)).toBeCloseTo(1, 1);
    expect(gap(40)).toBeCloseTo(2, 5);
    expect(lapRival(slower, mine).gap(42)).toBeCloseTo(-2, 5);
  });

  it('puts the rival on my road, on the side it drove', () => {
    const wide = lapRival(mine, lap(42, 303)); // going round to the right, further out is to the left
    const length = 2 * Math.PI * 300;
    for (const t of [5, 20, 35]) {
      expect(Math.abs(wide.at(t).along - (length * t) / 42)).toBeLessThan(3);
      expect(wide.at(t).across).toBeCloseTo(-3, 0);
    }
    // After its finish it drives on.
    const ahead = lapRival(slower, mine);
    expect(ahead.at(41).along - ahead.at(40).along).toBeCloseTo(length / 40, 0);
  });

  it('is exact at the official sector times', () => {
    const { gap } = lapRival({ ...mine, marks: [0, 10, 25, 40] }, { ...slower, marks: [0, 10.9, 26, 42] });
    expect(gap(10)).toBeCloseTo(0.9, 2);
    expect(gap(25)).toBeCloseTo(1, 2);
  });

  it('follows the positions where the speeds are missing', () => {
    // Braking to a third of the speed and away again, with no speed readings meanwhile.
    const turn = (t: number) => (t - 6 * Math.sin((2 * Math.PI * t) / 40) / 2) / 40;
    const whole = lap(40, 300, turn);
    const holed = lapRoad(whole.points.filter((p) => p.t < 10 || p.t > 30), whole.places)!;
    for (let t = 8; t < 32; t += 0.5) expect(Math.abs(holed.along(t) - whole.road.along(t))).toBeLessThan(2);
  });

  it('finds no gap in a slow corner because a lap start is a second off', () => {
    // The same lap twice, down to 34 km/h half way; the second one's readings began a second late.
    const turn = (t: number) => t / 40 + (0.8 * Math.sin((2 * Math.PI * t) / 40)) / (2 * Math.PI);
    const { gap, clock } = lapRival(lap(40, 300, turn), lap(40, 300, (t) => turn(t + 1)));
    for (let t = 1; t < 39; t += 0.5) expect(Math.abs(gap(t))).toBeLessThan(0.1);
    expect(clock(20)).toBeCloseTo(19, 1);
  });

  it('puts the readings of both laps on one scale, also when a lap start is a second off', () => {
    const turn = (t: number) => t / 40 + (0.8 * Math.sin((2 * Math.PI * t) / 40)) / (2 * Math.PI);
    const [a, b] = onOneRoad(lap(40, 300, turn), lap(40, 300, (t) => turn(t + 1)));
    for (let t = 2; t < 38; t += 1) {
      const d = at(a, t, 'd', 't');
      expect(Math.abs(at(b, d, 't') - t)).toBeLessThan(0.1);
      expect(Math.abs(at(b, d, 'speed') - at(a, d, 'speed'))).toBeLessThan(5);
    }
    // The second lap's readings began a second late: what it did in its first moments is not known.
    expect(b[0]).toMatchObject({ t: 0, speed: NaN });
    expect([a.at(-1)!.d, a.at(-1)!.t]).toEqual([expect.closeTo(b.at(-1)!.d, 0), b.at(-1)!.t]);
  });
});
