import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { Race } from '../api/jolpica';
import { findMeeting, meetingSessions, openf1, type CarData, type CarLocation, type Lap, type RaceControlMsg } from '../api/openf1';
import type { CarScene } from '../lib/carScene';
import { fmtLap } from '../lib/format';
import { lapHands } from '../lib/lapHands';
import { lapRoad } from '../lib/lapRoad';
import { lapsThatCount } from '../lib/raceControl';
import { getLayout } from '../lib/sectorLines';
import { fastestLap, lapTrace, lapWindow, readingAt } from '../lib/telemetry';
import { geometry } from '../lib/trackGeometry';
import { ErrorBox } from './States';

/** A driver's fastest lap in qualifying, reading by reading, with where the car was on the track. */
async function loadLap(race: Race, driver: number, signal: AbortSignal) {
  const meeting = await findMeeting([race.date], signal);
  const session = meeting && (await meetingSessions(meeting.meeting_key, signal)).find((s) => s.session_name === 'Qualifying');
  if (!session) return null;
  const who = { session_key: session.session_key, driver_number: driver };
  const [laps, messages] = await Promise.all([
    openf1<Lap>('laps', who, signal),
    openf1<RaceControlMsg>('race_control', { session_key: session.session_key }, signal),
  ]);
  const lap = fastestLap(lapsThatCount(laps, messages), driver);
  if (!lap) return null;
  const start = Date.parse(lap.date_start!);
  // The lap can do without the map.
  const [rows, places, layout] = await Promise.all([
    openf1<CarData>('car_data', { ...who, ...lapWindow(lap) }, signal),
    openf1<CarLocation>('location', { ...who, ...lapWindow(lap) }, signal).catch(() => []),
    getLayout(session.circuit_key, session.year, session.meeting_key, signal).catch(() => null),
  ]);
  const { points } = lapTrace(rows, start, lap.lap_duration!);
  if (points.length < 20) return null;
  const where = places.filter((p) => p.x || p.y).map((p) => ({ t: (Date.parse(p.date) - start) / 1000, x: p.x, y: p.y, z: p.z })).sort((a, b) => a.t - b.t);
  return { points, where, layout, road: lapRoad(points, where), hands: lapHands(points), seconds: lap.lap_duration!, topRevs: Math.max(...points.map((p) => p.rpm)) };
}

type LoadedLap = NonNullable<Awaited<ReturnType<typeof loadLap>>>;

/** Pick a race, and the car follows this driver's fastest qualifying lap in it. */
export function RealLap({ races, number, name, ...rest }: { car: CarScene; races: Race[]; number: string; name: string; colour: string; inside: boolean }) {
  const [round, setRound] = useState('');
  const race = races.find((r) => r.round === round) ?? races.at(-1);
  const lap = useQuery({
    queryKey: ['real-lap', race?.season, race?.round, number],
    enabled: !!race && !!number,
    staleTime: Infinity,
    queryFn: ({ signal }) => loadLap(race!, Number(number), signal),
  });
  if (!race) return <div className="car3d-text"><p>There is no lap to show for this season. Car readings start in 2023.</p></div>;
  return (
    <>
      {lap.data && <LapPlayer key={race.round} lap={lap.data} track={race.raceName} {...rest} />}
      <label className="car3d-row">
        <span className="kicker">Race</span>
        <select className="select" aria-label="Race" value={race.round} onChange={(e) => setRound(e.target.value)}>
          {races.map((r) => <option key={r.round} value={r.round}>{r.raceName}</option>)}
        </select>
      </label>
      {lap.error && <ErrorBox error={lap.error} what="this lap" />}
      <div className="car3d-text" role="status">
        <p>{lap.isLoading ? 'Loading the lap…' : lap.data ? `${name}'s fastest lap in qualifying for the ${race.raceName}.` : !lap.error && `There are no car readings for a timed lap by ${name} in qualifying for the ${race.raceName}.`}</p>
      </div>
    </>
  );
}

/** Plays a lap at its real speed: its readings on the steering wheel and in numbers, and where the car is on the track. */
function LapPlayer({ car, lap, track, colour, inside }: { car: CarScene; lap: LoadedLap; track: string; colour: string; inside: boolean }) {
  const [t, setT] = useState(0);
  // It starts by itself, unless the visitor asked for less movement.
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const over = t >= lap.seconds;
  const running = playing && !over;
  useEffect(() => {
    if (!running) return;
    let last = 0;
    let frame = requestAnimationFrame(function tick(now) {
      // A hidden page draws nothing, so the lap waits instead of jumping ahead.
      const passed = last && now - last < 1000 ? (now - last) / 1000 : 0;
      last = now;
      setT((was) => Math.min(lap.seconds, was + passed));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [running, lap]);

  const now = useMemo(() => readingAt(lap.points, t), [lap, t]);
  const speed = now && Math.round(now.speed);
  useEffect(() => {
    car.dash({
      speed, gear: now && now.gear, throttle: now && Math.round(now.throttle), brake: !!now?.brake, time: fmtLap(t).slice(0, -2),
      // Which revs light which lamp is our own choice: the first at three quarters of the lap's highest revs, all of them at the top.
      lights: now ? Math.round(15 * Math.max(0, (now.rpm / lap.topRevs - 0.75) * 4)) : 0,
    });
  }, [car, lap, now, speed, t]);
  // Air can't be seen from the seat. The picture leaves room for the arrows up to 300 km/h.
  useEffect(() => { if (inside) car.air(null); else if (speed != null) car.air(Math.min(300, speed)); }, [car, inside, speed]);
  useEffect(() => () => { car.dash(null); car.air(null); car.hands([0, 0, 0, 0]); }, [car]);

  useEffect(() => { car.road(lap.road?.line ?? null); return () => car.road(null); }, [car, lap]);
  useEffect(() => car.hands(lap.hands(t)), [car, lap, t]);
  useEffect(() => { if (lap.road) car.drive(lap.road.along(t)); }, [car, lap, t]);

  const map = useMemo(() => {
    const geo = lap.layout && lap.where.length > 20 ? geometry(lap.layout) : null;
    return geo && { ...geo, spots: lap.where.map((p) => ({ t: p.t, ...geo.project(p.x, p.y) })) };
  }, [lap]);
  const spot = useMemo(() => {
    if (!map) return null;
    const i = map.spots.findIndex((p) => p.t >= t);
    const b = map.spots[i] ?? map.spots.at(-1)!;
    const a = map.spots[i - 1] ?? b;
    const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }, [map, t]);

  const figure = (v: number | null | undefined) => (v == null ? '-' : v.toLocaleString('en-GB'));
  return (
    <>
      <div className="car3d-play">
        <button type="button" className="btn primary" onClick={() => { if (over) setT(0); setPlaying(!running); }}>{running ? 'Pause' : over ? 'Again' : 'Play'}</button>
        <div className="car3d-dial">
          <div className="car3d-dial-top"><span className="mono"><b>{fmtLap(t).slice(0, -2)}</b></span><span className="mono">{fmtLap(lap.seconds)}</span></div>
          <input type="range" aria-label="Place in the lap" min={0} max={lap.seconds} step="any" value={t} aria-valuetext={`${Math.round(t)} of ${Math.round(lap.seconds)} seconds`} style={{ '--at': `${(t / lap.seconds) * 100}%` } as CSSProperties} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} />
        </div>
      </div>
      <div className="car3d-data" role="group" aria-label="The car now">
        <div><span>Speed</span><b className="mono">{figure(speed)}<small> km/h</small></b></div>
        <div><span>Gear</span><b className="mono">{figure(now?.gear)}</b></div>
        <div><span>Revs</span><b className="mono">{figure(now && Math.round(now.rpm / 100) * 100)}</b></div>
      </div>
      <div className="car3d-pedals">
        <span>Throttle</span><div className="meter"><div style={{ width: `${now?.throttle ?? 0}%`, background: 'var(--green)' }} /></div>
        <span>Brake</span><div className="meter"><div style={{ width: now?.brake ? '100%' : 0, background: 'var(--down)' }} /></div>
      </div>
      {map && spot && (
        <svg viewBox={map.viewBox} className="tmap-svg static car3d-map" role="img" aria-label={`Where the car is on the track of the ${track}`}>
          <path d={map.path} className="tmap-edge" style={{ strokeWidth: map.size / 45 }} />
          <circle cx={spot.x} cy={spot.y} r={map.size / 34} fill={colour} stroke="#fff" strokeWidth={map.size / 160} />
        </svg>
      )}
    </>
  );
}
