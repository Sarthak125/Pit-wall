/**
 * The season finale: when one round is left and a title is still open, who can still win it and what each contender
 * needs. Points are 25 to 1 for the Grand Prix and 8 to 1 for a sprint (no fastest-lap point since 2025). A tie on
 * points goes to whoever has more wins (countback), which these sentences do not model, so a tie is called a tie.
 */
import { GP_POINTS, SPRINT_POINTS, pointsAt } from './titleScenario';

export interface Contender {
  id: string;
  name: string;
  points: number;
}

export interface Finale {
  /** Most points one driver can still score (25, or 33 with a sprint). */
  max: number;
  sprint: boolean;
  /** Everyone who can still be champion, leader first. */
  contenders: (Contender & { behind: number })[];
  /** Plain sentences, leader first. */
  lines: string[];
}

/** Points for finishing in `p` in both the sprint (when there is one) and the Grand Prix; null is outside the points. */
const weekend = (p: number | null, sprint: boolean) => pointsAt(GP_POINTS, p) + (sprint ? pointsAt(SPRINT_POINTS, p) : 0);
const pos = (p: number) => `P${p}`;

/**
 * Who can still win and what they need, from the standings (most points first) before a final round. Null when the
 * title is already decided (nobody can catch the leader).
 */
export function finale(standings: Contender[], sprint: boolean): Finale | null {
  if (standings.length < 2) return null;
  const sorted = [...standings].sort((a, b) => b.points - a.points);
  const leader = sorted[0];
  const max = weekend(1, sprint);
  const contenders = sorted.filter((c) => leader.points - c.points <= max).map((c) => ({ ...c, behind: leader.points - c.points }));
  if (contenders.length < 2) return null;
  const rival = contenders[1];
  const lines: string[] = [];
  const how = sprint ? 'in the sprint and the Grand Prix' : '';

  // The leader: the lowest finish that wins whatever the rival does (the rival winning everything).
  let safe: number | 'any' | null = null;
  if (leader.points > rival.points + max) safe = 'any';
  else {
    for (let p = 10; p >= 1; p--) {
      if (leader.points + weekend(p, sprint) > rival.points + max) {
        safe = p;
        break;
      }
    }
  }
  if (safe === 'any') lines.push(`${leader.name} is champion whatever happens.`);
  else if (safe != null) lines.push(`${leader.name} is champion with ${pos(safe)} or better${how ? ` ${how}` : ''}, whatever ${rival.name} does.`);
  else lines.push(`${leader.name} cannot clinch it alone: it depends on where ${rival.name} finishes.`);

  // The rival: for each of their finishes that can still be enough, how low the leader must finish.
  const needs: string[] = [];
  for (let rp = 1; rp <= 10; rp++) {
    const rivalTotal = rival.points + weekend(rp, sprint);
    // The best leader finish that still leaves the rival ahead (positions are shared, so the leader is never the same place).
    let worstLeader: number | 'outside' | null = null;
    for (let lp = 1; lp <= 11; lp++) {
      if (lp === rp) continue;
      const leaderTotal = leader.points + (lp === 11 ? 0 : weekend(lp, sprint));
      if (rivalTotal > leaderTotal) {
        worstLeader = lp === 11 ? 'outside' : lp;
        break;
      }
    }
    if (worstLeader == null) break;
    needs.push(worstLeader === 'outside' ? `${pos(rp)} with ${leader.name} out of the points` : `${pos(rp)} with ${leader.name} ${pos(worstLeader)} or lower`);
    if (needs.length === 3) break;
  }
  if (needs.length) lines.push(`${rival.name} needs ${needs.join('; or ')}${how ? ` (the same place ${how})` : ''}.`);
  else lines.push(`${rival.name} can only tie on points at best, and a tie goes to whoever has more wins.`);

  // Anyone further back who can still mathematically win.
  for (const c of contenders.slice(2)) {
    lines.push(`${c.name} is ${c.behind} points behind and needs to win with ${leader.name} and ${rival.name} scoring almost nothing.`);
  }
  return { max, sprint, contenders, lines };
}
