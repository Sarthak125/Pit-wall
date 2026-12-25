import { describe, expect, it } from 'vitest';
import { cornerTimes, lapRoad } from '../../src/lib/lapRoad';
import type { TracePoint } from '../../src/lib/telemetry';

// A round track, 200 m from the middle, driven at a steady speed in 40 s. Positions four times a second, read a little early or late.
const LAP = 2 * Math.PI * 200;
const kmh = (LAP / 40) * 3.6;
const points: TracePoint[] = Array.from({ length: 161 }, (_, i) => ({ t: i / 4, d: (LAP * i) / 160, speed: kmh, throttle: 100, brake: 0, gear: 5, rpm: 10000 }));
const places = Array.from({ length: 159 }, (_, i) => {
  const t = i / 4 + 0.1, a = (2 * Math.PI * (t + (i % 2 ? 0.05 : -0.05))) / 40;
  return { t, x: 2000 * Math.cos(a), y: 2000 * Math.sin(a), z: 100 };
});

describe('the road of a real lap', () => {
  it('follows the positions, in metres and joined up', () => {
    const { line } = lapRoad(points, places)!;
    for (const [x, y, z] of line) {
      expect(Math.abs(Math.hypot(x, y) - 200)).toBeLessThan(1);
      expect(z).toBeCloseTo(10, 5);
    }
    const gaps = line.map((p, i) => Math.hypot(p[0] - line[(i + 1) % line.length][0], p[1] - line[(i + 1) % line.length][1]));
    expect(Math.max(...gaps)).toBeLessThan(3.2);
    expect(Math.min(...gaps)).toBeGreaterThan(2.7);
  });

  it('has no kink where positions are missing', () => {
    // Exactly on the circle here, with one second missing.
    const { line } = lapRoad(points, places.filter((p) => p.t < 18 || p.t > 19).map((p) => ({ ...p, x: 2000 * Math.cos((2 * Math.PI * p.t) / 40), y: 2000 * Math.sin((2 * Math.PI * p.t) / 40) })))!;
    const way = line.map((p, i) => { const q = line[(i + 1) % line.length]; return Math.atan2(q[1] - p[1], q[0] - p[0]); });
    const turns = way.map((w, i) => { const by = way[(i + 1) % way.length] - w; return Math.atan2(Math.sin(by), Math.cos(by)); });
    for (const by of turns.slice(5, -5)) expect(Math.abs(by * 200 - 3)).toBeLessThan(0.6); // 3 m further round a circle of 200 m, each time
  });

  it('leaves out one reading with the height of another road', () => {
    const { line } = lapRoad(points, places.map((p, i) => (i === 80 ? { ...p, z: 40 } : p)))!;
    for (const [, , z] of line) expect(z).toBeCloseTo(10, 5);
  });

  it('moves the car at its speed, without the jumps of the positions', () => {
    const { along } = lapRoad(points, places)!;
    for (let t = 2; t < 38; t += 0.1) expect((along(t + 0.1) - along(t)) / 0.1).toBeCloseTo(LAP / 40, 0);
  });

  it('drives on where the positions stand still for a moment', () => {
    // They run ahead for a second and a half, then wait 1.2 seconds for the car to get there.
    const stuck = places.map((p) => {
      const early = p.t < 18.5 || p.t > 21.2 ? 0 : p.t < 20 ? (p.t - 18.5) * 0.8 : 21.2 - p.t;
      const a = (2 * Math.PI * (p.t + early)) / 40;
      return { ...p, x: 2000 * Math.cos(a), y: 2000 * Math.sin(a) };
    });
    const { along } = lapRoad(points.filter((p) => p.t < 18.3 || p.t > 21.3), stuck)!;
    for (let t = 17; t < 23; t += 0.1) expect(Math.abs((along(t + 0.1) - along(t)) / 0.1 - LAP / 40)).toBeLessThan(4);
  });

  it('does not fold back where an old position comes again', () => {
    const again = places.map((p, i) => (i === 80 || i === 81 ? { ...places[i - 3], t: p.t } : p));
    expect(Math.abs(lapRoad(points, again)!.length - LAP)).toBeLessThan(3);
  });

  it('keeps the road where positions are missing round a hairpin', () => {
    // Two straights of 500 m joined by tight half circles, 20 m across, driven at a steady speed in 40 s.
    const lap = 1000 + 2 * Math.PI * 10;
    const at = (m: number) => {
      const bend = Math.PI * 10;
      if (m < 500) return [m, 0];
      if (m < 500 + bend) return [500 + 10 * Math.sin((m - 500) / 10), 10 - 10 * Math.cos((m - 500) / 10)];
      if (m < 1000 + bend) return [1000 + bend - m, 20];
      return [-10 * Math.sin((m - 1000 - bend) / 10), 10 + 10 * Math.cos((m - 1000 - bend) / 10)];
    };
    const hairpins = Array.from({ length: 159 }, (_, i) => { const t = i / 4 + 0.1, [x, y] = at((lap * t) / 40); return { t, x: x * 10, y: y * 10, z: 0 }; });
    const drive = points.map((p) => ({ ...p, d: (lap * p.t) / 40, speed: (lap / 40) * 3.6 }));
    const { line } = lapRoad(drive, hairpins.filter((p) => p.t < 18.3 || p.t > 20.1))!;
    // One way along y = 0 and back along y = 20, not cutting across to the start.
    const straights = line.filter(([x]) => x > 100 && x < 400).map(([, y]) => y);
    expect(Math.max(...straights.map((y) => Math.min(Math.abs(y), Math.abs(y - 20))))).toBeLessThan(1);
    expect(straights.filter((y) => y > 10).length).toBeGreaterThan(90);
  });

  it('gives no road when positions are missing for a while', () => {
    expect(lapRoad(points, places.filter((p) => p.t < 10 || p.t > 14))).toBeNull();
    expect(lapRoad(points, [])).toBeNull();
  });

  it('knows when the lap passes each corner', () => {
    // The last one is just before the finish line.
    const turns = [0.25, 0.5, 0.99];
    const corners = turns.map((turn, i) => ({ number: i + 1, trackPosition: { x: 2000 * Math.cos(2 * Math.PI * turn), y: 2000 * Math.sin(2 * Math.PI * turn) } }));
    const times = cornerTimes(lapRoad(points, places)!, corners, 40);
    expect(times.map((c) => c.number)).toEqual([1, 2, 3]);
    times.forEach((c, i) => expect(Math.abs(c.t - turns[i] * 40)).toBeLessThan(0.2));
  });
});
