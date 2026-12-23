import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { CAR_PARTS } from '../../src/lib/carParts';

test('every part in the car model has an explanation, a place to move to, and the other way round', () => {
  const file = readFileSync('src/assets/car.glb');
  const model = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { nodes: { name: string; extras?: { explode?: number[] } }[]; materials: { name: string }[] };
  const parts = model.nodes.map((n) => n.name).filter((n) => !n.startsWith('number_')).map((n) => (n.startsWith('wheel') ? 'wheels' : n));
  expect([...new Set(parts)].sort()).toEqual(Object.keys(CAR_PARTS).sort());
  expect(model.nodes.every((n) => n.extras?.explode?.length === 3)).toBe(true);
  expect(model.materials.map((m) => m.name)).toEqual(expect.arrayContaining(['team', 'number', 'number_side', 'band', 'light', 'carbon']));
});
