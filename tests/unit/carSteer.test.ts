import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { pressOf, shapes, shareOfTurn, still, WHEEL, ACROSS, UP, OUT } from '../../src/lib/carSteer';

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
    const found = shapes(points, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(found).toEqual([[0, 1, 2], [3, 4, 5], [6, 7, 8]]);
    expect(found.map((f) => still(f.map((i) => points[i])))).toEqual([false, true, true]);
  });

  it('knows the thumb, its button and the paddle, on both sides', () => {
    const at = (across: number, up: number, out: number) => WHEEL.clone().addScaledVector(ACROSS, across).addScaledVector(UP, up).addScaledVector(OUT, out);
    for (const s of [-1, 1]) {
      expect(pressOf('monocoque', [at(0.068 * s, -0.014, 0.0215)])).toMatchObject({ how: 'push' });
      expect(pressOf('monocoque', [at(0.0725 * s, 0.012, 0.0215)])).toBeNull(); // another button
      expect(pressOf('monocoque', [at(0.15 * s, 0.03, -0.024)])).toMatchObject({ how: 'pull' });
      const thumb = pressOf('driver', [at(0.142 * s, -0.04, 0.03), at(0.102 * s, 0.015, 0.024)])!;
      expect(thumb.by[0].length()).toBeCloseTo(0);
      expect(thumb.by[1].x).toBeCloseTo(-0.031); // the tip goes inwards to the button
    }
  });
});
