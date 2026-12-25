import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { shareOfTurn, still } from '../../src/lib/carSteer';

const share = (part: 'driver' | 'monocoque', x: number, up: number, side: number) => shareOfTurn(part, new Vector3(x, up, side));

describe('what turns with the steering wheel', () => {
  it('is the wheel, and not the car around it', () => {
    expect(share('monocoque', 0.735, 0.64, 0)).toBe(1);
    expect(share('monocoque', 0.735, 0.64, -0.13)).toBe(1); // a grip
    expect(share('monocoque', 0.8, 0.683, 0.203)).toBe(0); // the edge of the cockpit
    expect(share('monocoque', 0.632, 0.626, 0.2)).toBe(0); // the switches beside the driver
  });

  it('is the hands, and less and less of the arms', () => {
    for (const s of [-1, 1]) {
      expect(share('driver', 0.735, 0.64, 0.143 * s)).toBe(1); // a hand
      expect(share('driver', 0.655, 0.634, 0.14 * s)).toBe(1); // the wrist
      const [near, far] = [share('driver', 0.6, 0.615, 0.156 * s), share('driver', 0.48, 0.598, 0.17 * s)];
      expect(near).toBeGreaterThan(far);
      expect(far).toBeGreaterThan(0);
      expect(share('driver', 0.35, 0.6, 0.158 * s)).toBe(0); // the shoulder end
    }
    expect(share('driver', 0.36, 0.86, 0)).toBe(0); // the helmet
  });

  it('leaves the legs and the body out, however close they come to the arms', () => {
    const shape = (x: number[], z: number[]) => [[x[0], z[0]], [x[1], z[1]], [(x[0] + x[1]) / 2, z[0]]].map(([a, b]) => new Vector3(a, 0.56, b));
    const points = [...shape([0.3, 0.65], [0.13, 0.16]), ...shape([0.42, 1.1], [0.07, 0.12]), ...shape([0.2, 0.52], [-0.15, 0.15])];
    expect(still(points, [0, 1, 2, 3, 4, 5, 6, 7, 8])).toEqual([false, false, false, true, true, true, true, true, true]);
  });
});
