import { describe, expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import { createArrows } from '../../src/lib/carAir';

/** The size of every arrow that shows: down arrows by height, the drag arrow by length. */
function sizes(force: number, open = 0, picked: Parameters<ReturnType<typeof createArrows>['set']>[2] = null) {
  const arrows = createArrows();
  arrows.set(force, open, picked);
  arrows.group.updateMatrixWorld(true);
  return arrows.group.children.filter((a) => a.visible).map((a) => {
    const size = new Box3().setFromObject(a).getSize(new Vector3());
    return a.rotation.z ? size.x : size.y;
  });
}

describe('force arrows', () => {
  it('are four times as long at twice the speed', () => {
    const slow = sizes(1);
    expect(slow).toHaveLength(6);
    sizes(4).forEach((length, i) => expect(length / slow[i]).toBeCloseTo(4, 3));
  });

  it('shrink with the flaps open, except on the floor', () => {
    const ratio = sizes(9, 1).map((length, i) => length / sizes(9)[i]);
    expect(ratio.filter((r) => r > 0.999)).toHaveLength(2);
    expect(ratio.filter((r) => r < 0.7)).toHaveLength(4);
  });

  it('show only the drag on a straight and only the grip in a corner, for two cars', () => {
    const arrows = createArrows();
    const shown = (down: number, drag: number) => { arrows.set(9, 0, null, down, drag); return arrows.group.children.filter((a) => a.visible).length; };
    expect(shown(0, 0.4)).toBe(1);
    expect(shown(0.4, 0)).toBe(5);
  });

  it('show only on the picked part, and not at all with the air off', () => {
    expect(sizes(4, 0, 'rear_wing')).toHaveLength(1);
    expect(sizes(4, 0, 'halo')).toHaveLength(0);
    expect(sizes(0)).toHaveLength(0);
  });
});
