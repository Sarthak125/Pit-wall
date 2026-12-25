import { describe, expect, it } from 'vitest';
import { createRoad } from '../../src/lib/carRoad';

// A round track, 50 m from the middle, driven anticlockwise as seen on a map: always turning left.
const line = Array.from({ length: 105 }, (_, i): [number, number, number] => [50 * Math.cos((2 * Math.PI * i) / 105), 50 * Math.sin((2 * Math.PI * i) / 105), 3]);

describe('the road under the car', () => {
  it('has the chase camera behind the car, out to the side in a corner, also over the start line', () => {
    const road = createRoad();
    road.build(line);
    for (const along of [2, 100, 200]) {
      expect(road.at(along)).toBeCloseTo(-1 / 50, 3);
      const eye = road.behind(along, 7);
      expect(eye.x).toBeCloseTo(-50 * Math.sin(7 / 50), 1);
      expect(eye.y).toBeCloseTo(0, 5);
      expect(eye.z).toBeCloseTo(-50 * (1 - Math.cos(7 / 50)), 1); // to the left, where the car came from
    }
    road.dispose();
  });
});
