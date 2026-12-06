import { useMemo, useState } from 'react';
import type { Lap, OF1Driver } from '../api/openf1';
import { bestSectors, lapClock, SPEED_POINTS, tempChange, topSpeeds, type SectorTime, type TempPoint } from '../lib/sessionExtras';
import { teamColour } from '../lib/teams';

/* ---------- Temperature through the session ---------- */

const W = 1100;
const H = 170;
const PAD = { l: 34, r: 92, t: 12, b: 22 };

/**
 * Track and air temperature through the session as two lines, each labelled at its end with the latest reading, and
 * how much it moved since the start. Hovering (or tapping) a point gives its time and both readings.
 */
export function TempTrend({ points, start, pending = false }: { points: TempPoint[]; start: number; pending?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 3) {
    // While the readings are on their way, keep the chart's space so the page does not jump when it arrives.
    return pending ? (
      <div className="temp-trend" aria-hidden="true">
        <div className="temp-trend-head"><span className="l">TEMPERATURE THROUGH THE SESSION</span><span className="muted">Waiting for the first readings…</span></div>
        <svg viewBox={`0 0 ${W} ${H}`} />
      </div>
    ) : null;
  }
  const all = points.flatMap((p) => [p.track, p.air]);
  const lo = Math.floor(Math.min(...all) / 5) * 5;
  const hi = Math.ceil(Math.max(...all) / 5) * 5 || lo + 5;
  const t0 = Math.min(start, points[0].at);
  const t1 = points[points.length - 1].at;
  const X = (t: number) => PAD.l + ((t - t0) / Math.max(1, t1 - t0)) * (W - PAD.l - PAD.r);
  const Y = (v: number) => PAD.t + ((hi - v) / Math.max(1, hi - lo)) * (H - PAD.t - PAD.b);
  const path = (k: 'track' | 'air') => points.map((p, i) => `${i ? 'L' : 'M'}${X(p.at).toFixed(1)} ${Y(p[k]).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  const dTrack = tempChange(points, 'track');
  const dAir = tempChange(points, 'air');
  const mins = Math.round((t1 - t0) / 60_000);
  const sign = (d: number | null) => (d == null ? '' : `${d > 0 ? '+' : ''}${d.toFixed(1)}°`);
  const grid = [hi, Math.round((hi + lo) / 2), lo];
  const h = hover == null ? null : points[hover];
  // Labels at the line ends: keep them apart when the two readings are close.
  let yTrack = Y(last.track);
  let yAir = Y(last.air);
  if (Math.abs(yTrack - yAir) < 16) {
    const mid = (yTrack + yAir) / 2;
    yTrack = last.track >= last.air ? mid - 8 : mid + 8;
    yAir = last.track >= last.air ? mid + 8 : mid - 8;
  }
  const summary = `Track ${last.track.toFixed(1)}°C (${sign(dTrack)} since the start), air ${last.air.toFixed(1)}°C (${sign(dAir)}), over ${mins} minutes.`;

  return (
    <div className="temp-trend">
      <div className="temp-trend-head">
        <span className="l">TEMPERATURE THROUGH THE SESSION</span>
        <span className="muted">{h ? `${new Date(h.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: track ${h.track.toFixed(1)}°C, air ${h.air.toFixed(1)}°C` : `Track ${sign(dTrack)}, air ${sign(dAir)} since the start`}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Temperature through the session. ${summary}`} onPointerLeave={() => setHover(null)}>
        {grid.map((g) => (
          <g key={g}>
            <line x1={PAD.l} x2={W - PAD.r} y1={Y(g)} y2={Y(g)} className="tt-grid" />
            <text x={PAD.l - 6} y={Y(g) + 4} textAnchor="end" className="tt-axis">{g}°</text>
          </g>
        ))}
        <text x={PAD.l} y={H - 4} className="tt-axis">Start</text>
        <text x={W - PAD.r} y={H - 4} textAnchor="end" className="tt-axis">{mins} min</text>
        <path d={path('track')} className="tt-track" />
        <path d={path('air')} className="tt-air" />
        <circle cx={X(last.at)} cy={Y(last.track)} r="4" className="tt-track-dot" />
        <circle cx={X(last.at)} cy={Y(last.air)} r="4" className="tt-air-dot" />
        <text x={X(last.at) + 8} y={yTrack + 4} className="tt-label">Track {last.track.toFixed(1)}°</text>
        <text x={X(last.at) + 8} y={yAir + 4} className="tt-label">Air {last.air.toFixed(1)}°</text>
        {h && <line x1={X(h.at)} x2={X(h.at)} y1={PAD.t} y2={H - PAD.b} className="tt-cross" />}
        {points.map((p, i) => {
          const x0 = i ? (X(points[i - 1].at) + X(p.at)) / 2 : PAD.l;
          const x1 = i < points.length - 1 ? (X(p.at) + X(points[i + 1].at)) / 2 : W - PAD.r;
          return <rect key={p.at} x={x0} y={PAD.t} width={Math.max(1, x1 - x0)} height={H - PAD.t - PAD.b} fill="transparent" onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />;
        })}
      </svg>
    </div>
  );
}

/* ---------- Best sectors ---------- */

const SHOW = 5;

const timeGap = (t: number, best: number) => `+${(t - best).toFixed(3)}`;

function SectorList({ title, list, drivers, favNum, all, value = lapClock, gap = timeGap }: { title: string; list: SectorTime[]; drivers: Map<number, OF1Driver>; favNum: number | null; all: boolean; value?: (t: number) => string; gap?: (t: number, best: number) => string }) {
  const best = list[0]?.time;
  return (
    <div className="bs-col">
      <h3>{title}</h3>
      {list.length ? (
        <ol>
          {(all ? list : list.slice(0, SHOW)).map((s, i) => {
            const d = drivers.get(s.driver);
            return (
              <li key={s.driver} className={s.driver === favNum ? 'fav' : undefined}>
                <span className="mono muted bs-pos">{i + 1}</span>
                <span className="team-bar" style={{ background: teamColour(d?.team_name, d?.team_colour) }} />
                <span className="code">{d?.name_acronym ?? s.driver}</span>
                <span className={`mono bs-time${i === 0 ? ' bs-best' : ''}`}>{value(s.time)}</span>
                <span className="mono muted bs-gap">{i === 0 ? '' : gap(s.time, best as number)}</span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="muted" style={{ margin: 0 }}>No times yet.</p>
      )}
    </div>
  );
}

/**
 * Every driver's best time in each sector, ranked across the field (quickest in purple, like the timing screens),
 * and each driver's ideal lap: their three best sectors added up. The top five of each by default.
 */
export function BestSectorsPanel({ laps, feedStats, drivers, favNum }: { laps: Lap[]; feedStats?: unknown; drivers: Map<number, OF1Driver>; favNum: number | null }) {
  const [all, setAll] = useState(false);
  const b = useMemo(() => bestSectors(laps, feedStats), [laps, feedStats]);
  if (!b.sectors.some((s) => s.length)) return null;
  const longest = Math.max(...b.sectors.map((s) => s.length), b.ideal.length);
  return (
    <section className="card tight" aria-labelledby="bestsectors">
      <div className="card-head">
        <h2 className="h2" id="bestsectors">Best sectors</h2>
        {b.fieldIdeal && (
          <span className="muted">
            Ideal lap from the field&apos;s best sectors: <b className="mono">{lapClock(b.fieldIdeal.time)}</b> ({b.fieldIdeal.by.map((n) => drivers.get(n)?.name_acronym ?? n).join(', ')})
          </span>
        )}
      </div>
      <div className="bs-grid">
        <SectorList title="Sector 1" list={b.sectors[0]} drivers={drivers} favNum={favNum} all={all} />
        <SectorList title="Sector 2" list={b.sectors[1]} drivers={drivers} favNum={favNum} all={all} />
        <SectorList title="Sector 3" list={b.sectors[2]} drivers={drivers} favNum={favNum} all={all} />
        <SectorList title="Ideal lap" list={b.ideal} drivers={drivers} favNum={favNum} all={all} />
      </div>
      {longest > SHOW && (
        <button type="button" className="btn sm" style={{ marginTop: 10 }} onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? 'Show top 5' : `Show all ${longest}`}
        </button>
      )}
      <p className="hint" style={{ margin: '8px 0 0' }}>Each driver&apos;s best time in each sector this session. The ideal lap adds up a driver&apos;s three best sectors, set on different laps.</p>
    </section>
  );
}

/* ---------- Top speeds ---------- */

const kmh = (v: number) => `${Math.round(v)} km/h`;
const speedGap = (v: number, best: number) => `-${Math.round(best - v)}`;

/**
 * Every driver's highest speed at each of F1's measuring points (the intermediates, the finish line and the speed trap),
 * fastest first, the top five by default. Points with no readings (OpenF1 has no finish-line speed) are left out.
 */
export function TopSpeedsPanel({ laps, feedStats, drivers, favNum }: { laps: Lap[]; feedStats?: unknown; drivers: Map<number, OF1Driver>; favNum: number | null }) {
  const [all, setAll] = useState(false);
  const speeds = useMemo(() => topSpeeds(laps, feedStats), [laps, feedStats]);
  const cols = SPEED_POINTS.map((p, i) => ({ ...p, list: speeds[i] })).filter((c) => c.list.length);
  if (!cols.length) return null;
  const longest = Math.max(...cols.map((c) => c.list.length));
  return (
    <section className="card tight" aria-labelledby="topspeeds">
      <div className="card-head">
        <h2 className="h2" id="topspeeds">Top speeds</h2>
      </div>
      <div className="bs-grid">
        {cols.map((c) => (
          <SectorList key={c.key} title={c.label} list={c.list} drivers={drivers} favNum={favNum} all={all} value={kmh} gap={speedGap} />
        ))}
      </div>
      {longest > SHOW && (
        <button type="button" className="btn sm" style={{ marginTop: 10 }} onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? 'Show top 5' : `Show all ${longest}`}
        </button>
      )}
      <p className="hint" style={{ margin: '8px 0 0' }}>Each driver&apos;s highest speed this session at Formula 1&apos;s measuring points, in km/h. The gap is to the fastest at that point.</p>
    </section>
  );
}
