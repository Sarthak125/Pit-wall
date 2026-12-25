import { expect, it } from 'vitest';
import { lapHands } from '../../src/lib/lapHands';
import type { TracePoint } from '../../src/lib/telemetry';

it('pulls a paddle at each gear change, and presses the buttons only on a straight', () => {
  // Flat out from 2 to 12 seconds, up to 5th at 6 seconds, down to 3rd at 14.
  const points: TracePoint[] = Array.from({ length: 81 }, (_, i) => {
    const t = i / 4;
    return { t, d: t * 50, speed: 180, throttle: t >= 2 && t <= 12 ? 100 : 20, brake: 0, gear: t < 6 ? 4 : t < 14 ? 5 : 3, rpm: 10000 };
  });
  const hands = lapHands(points);
  expect(hands(6)).toEqual([0, 1, 0, 0]);
  expect(hands(14)[0]).toBe(1);
  expect(hands(13.875)[0]).toBe(1); // two gears between two readings are two pulls
  expect(hands(5)).toEqual([0, 0, 0, 0]);
  const thumbs = Array.from({ length: 200 }, (_, i) => i / 10).filter((t) => hands(t)[2] || hands(t)[3]);
  expect(Math.min(...thumbs)).toBeGreaterThan(2);
  expect(Math.max(...thumbs)).toBeLessThan(12);
  // Nothing moves over a hole in the readings.
  expect(lapHands([points[0], { ...points[80], gear: 3 }])(20)).toEqual([0, 0, 0, 0]);
});
