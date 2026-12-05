import { describe, expect, it } from 'vitest';
import { teamCar } from '../../src/lib/teamCars';

describe('team car and engine', () => {
  it('has every 2026 team (Jolpica constructorIds)', () => {
    const ids = ['alpine', 'aston_martin', 'audi', 'cadillac', 'ferrari', 'haas', 'mclaren', 'mercedes', 'rb', 'red_bull', 'williams'];
    for (const id of ids) expect(teamCar('2026', id), id).not.toBeNull();
    expect(teamCar('2026', 'mclaren')).toEqual({ car: 'MCL40', engine: 'Mercedes' });
  });

  it('shows nothing for a season or team it does not have', () => {
    expect(teamCar('2025', 'mclaren')).toBeNull();
    expect(teamCar(undefined, 'mclaren')).toBeNull();
    expect(teamCar('2026', 'sauber')).toBeNull();
  });
});
