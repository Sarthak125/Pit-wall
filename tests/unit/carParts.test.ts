import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { CAR_PARTS, partOf } from '../../src/lib/carParts';

test('every part in the car model has an explanation, a place to move to, and the other way round', () => {
  const file = readFileSync('src/assets/car.glb');
  const model = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { nodes: { name: string; extras?: { explode?: number[]; hinge?: number[] } }[]; materials: { name: string }[]; meshes: { name: string; primitives: { attributes: Record<string, number> }[] }[] };
  const parts = model.nodes.map((n) => n.name).map(partOf);
  expect([...new Set(parts)].sort()).toEqual(Object.keys(CAR_PARTS).sort());
  expect(model.nodes.every((n) => n.extras?.explode?.length === 3)).toBe(true);
  expect(model.nodes.filter((n) => n.extras?.hinge?.length === 7).map((n) => n.name).sort()).toEqual(['front_flap_l', 'front_flap_r', 'rear_flap']);
  expect(model.materials.map((m) => m.name)).toEqual(expect.arrayContaining(['team', 'number', 'number_side', 'band', 'light', 'carbon']));
  // The soft shading: an export without it still loads, only flatter, so nothing else would notice.
  expect(model.meshes.filter((m) => m.primitives.some((p) => !('COLOR_0' in p.attributes))).map((m) => m.name).sort()).toEqual(['number_panel', 'number_side']);
});
