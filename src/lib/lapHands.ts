/** What the driver's hands do during a real lap. The gear changes are real, the button presses are drawn: OpenF1 does not record those. */
import type { TracePoint } from './telemetry';

/** How far each is pressed, from 0 to 1: the left paddle (a gear down), the right one (a gear up), the left thumb and the right thumb. */
export type Hands = [number, number, number, number];

/** From 0 up to 1, a moment there, and back: `t` seconds from when it is pressed fully. */
const press = (t: number, down: number, hold: number, back: number) => Math.max(0, Math.min(1, 1 + t / down, 1 - (t - hold) / back));

export function lapHands(points: TracePoint[]): (t: number) => Hands {
  const shifts: { t: number; side: 0 | 1 }[] = [];
  const thumbs: { t: number; side: 2 | 3 }[] = [];
  let flat = 0; // when the throttle was last opened fully
  points.forEach((b, i) => {
    const a = points[i - 1];
    if (!a) return;
    const steps = Math.abs(b.gear - a.gear);
    // Over a hole in the readings nobody knows when the gears changed.
    if (steps && a.gear && b.gear && b.t - a.t < 2) for (let k = 1; k <= steps; k++) shifts.push({ t: a.t + ((b.t - a.t) * k) / steps, side: b.gear < a.gear ? 0 : 1 });
    if (b.throttle >= 95 && i < points.length - 1) return;
    // A long time flat out is a straight: one press early in it and one near its end.
    if (a.t - flat > 4) thumbs.push({ t: flat + 1.4, side: 2 }, { t: a.t - 1.2, side: 3 });
    flat = b.t;
  });
  return (t) => {
    const hands: Hands = [0, 0, 0, 0];
    for (const s of shifts) hands[s.side] = Math.max(hands[s.side], press(t - s.t, 0.07, 0.05, 0.12));
    for (const s of thumbs) hands[s.side] = Math.max(hands[s.side], press(t - s.t, 0.25, 0.15, 0.3));
    return hands;
  };
}
