import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { Race, RaceWithResults } from '../api/jolpica';
import { findMeeting, meetingSessions, openf1, type CarData, type CarLocation, type Lap, type RaceControlMsg } from '../api/openf1';
import type { CarScene } from '../lib/carScene';
import { fmtLap } from '../lib/format';
import { lapHands } from '../lib/lapHands';
import { lapRival } from '../lib/lapRival';
import { lapRoad } from '../lib/lapRoad';
import { lapsThatCount } from '../lib/raceControl';
import { getLayout } from '../lib/sectorLines';
import { fastestLap, lapTrace, lapWindow, readingAt } from '../lib/telemetry';
import { teamColour } from '../lib/teams';
import { geometry } from '../lib/trackGeometry';
import { ErrorBox } from './States';

/** A driver's fastest lap in qualifying, reading by reading, with where the car was on the track. */
async function loadLap(race: Race, driver: number, signal: AbortSignal, client: QueryClient) {
  const meeting = await findMeeting([race.date], signal);
  const session = meeting && (await meetingSessions(meeting.meeting_key, signal)).find((s) => s.session_name === 'Qualifying');
  if (!session) return null;
  const who = { session_key: session.session_key, driver_number: driver };
  const [laps, messages] = await Promise.all([
    openf1<Lap>('laps', who, signal),
    // The same for both cars, so asked once.
    client.fetchQuery({ queryKey: ['real-lap-messages', session.session_key], staleTime: Infinity, queryFn: () => openf1<RaceControlMsg>('race_control', { session_key: session.session_key }) }),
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
  // When it passed the start, the sector lines and the finish.
  const [one, two] = [lap.duration_sector_1, lap.duration_sector_2];
  const marks = [0, ...(one && two ? [one, one + two] : []), lap.lap_duration!];
  return { points, where, layout, marks, road: lapRoad(points, where), hands: lapHands(points), seconds: lap.lap_duration!, topRevs: Math.max(...points.map((p) => p.rpm)) };
}

type LoadedLap = NonNullable<Awaited<ReturnType<typeof loadLap>>>;

const useLap = (race: Race | undefined, driver: string | undefined) => useQuery({
  queryKey: ['real-lap', race?.season, race?.round, driver],
  enabled: !!race && !!driver,
  staleTime: Infinity,
  queryFn: ({ signal, client }) => loadLap(race!, Number(driver), signal, client),
});

/** Pick a race, and the car follows this driver's fastest qualifying lap in it. */
export function RealLap({ races, number, name, ...rest }: { car: CarScene; races: RaceWithResults[]; number: string; name: string; colour: string; inside: boolean }) {
  const [round, setRound] = useState('');
  const race = races.find((r) => r.round === round) ?? races.at(-1);
  const lap = useLap(race, number);
  // Kept from race to race, for as long as that driver took part.
  const [against, setAgainst] = useState('');
  const others = (race?.Results ?? []).filter((r) => r.number !== number).sort((a, b) => a.Driver.familyName.localeCompare(b.Driver.familyName));
  const other = others.find((r) => r.Driver.driverId === against);
  const second = useLap(race, other?.number);
  const colours = other && teamColour(other.Constructor.constructorId);
  const rival = other && second.data?.road && lap.data?.road ? { lap: second.data, name: other.Driver.familyName, colour: colours === rest.colour ? '#ffffff' : colours! } : null;
  if (!race) return <div className="car3d-text"><p>There is no lap to show for this season. Car readings start in 2023.</p></div>;
  return (
    <>
      {lap.data && <LapPlayer key={race.round} lap={lap.data} track={race.raceName} rival={rival} {...rest} />}
      <label className="car3d-row">
        <span className="kicker">Race</span>
        <select className="select" aria-label="Race" value={race.round} onChange={(e) => setRound(e.target.value)}>
          {races.map((r) => <option key={r.round} value={r.round}>{r.raceName}</option>)}
        </select>
      </label>
      {lap.data?.road && (
        <label className="car3d-row">
          <span className="kicker">Rival</span>
          <select className="select" aria-label="Rival" value={other ? against : ''} onChange={(e) => setAgainst(e.target.value)}>
            <option value="">Nobody</option>
            {others.map((r) => <option key={r.Driver.driverId} value={r.Driver.driverId}>{r.Driver.givenName} {r.Driver.familyName}</option>)}
          </select>
        </label>
      )}
      {other && second.error && <ErrorBox error={second.error} what={`${other.Driver.familyName}'s lap`} />}
      {lap.error && <ErrorBox error={lap.error} what="this lap" />}
      <div className="car3d-text" role="status">
        <p>{lap.isLoading ? 'Loading the lap…' : lap.data ? `${name}'s fastest lap in qualifying for the ${race.raceName}.` : !lap.error && `There are no car readings for a timed lap by ${name} in qualifying for the ${race.raceName}.`}</p>
        {other && lap.data && !second.error && <p>{second.isLoading ? `Loading ${other.Driver.familyName}'s lap…` : rival ? versus(rival.name, rival.lap.seconds, lap.data.seconds) : `${other.Driver.familyName}'s lap can't be shown: OpenF1 has no timed lap for it, or too few readings.`}</p>}
      </div>
    </>
  );
}

function versus(name: string, theirs: number, mine: number) {
  const by = Math.round((theirs - mine) * 1000) / 1000;
  return `${name}'s fastest lap was ${fmtLap(theirs)}, ${by ? `${Math.abs(by).toFixed(3)} s ${by < 0 ? 'quicker' : 'slower'}` : 'exactly as quick'}.`;
}

interface Against { lap: LoadedLap; name: string; colour: string }

/** Plays a lap at its real speed: its readings on the steering wheel and in numbers, and where the car is on the track. */
function LapPlayer({ car, lap, track, colour, inside, rival }: { car: CarScene; lap: LoadedLap; track: string; colour: string; inside: boolean; rival: Against | null }) {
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
  const theirs = rival?.lap;
  const race = useMemo(() => (theirs?.road && lap.road ? lapRival({ road: lap.road, marks: lap.marks }, { road: theirs.road, marks: theirs.marks }) : null), [lap, theirs]);
  const ghost = race ? rival!.colour : null;
  useEffect(() => { car.rival(ghost); return () => car.rival(null); }, [car, ghost]);
  useEffect(() => { if (lap.road) car.drive(lap.road.along(t), race?.at(t)); }, [car, lap, t, race, ghost]);
  const then = theirs && t <= theirs.seconds ? readingAt(theirs.points, t) : null;
  // Without readings of both cars nobody knows the gap, except at the finish.
  const gap = race && (over || (now && (then || t > theirs!.seconds))) ? race.gap(t) : null;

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
  // The rival's place on the same road, so both dots sit on one line. The road counts in metres, the map in tenths.
  const rivalSpot = useMemo(() => {
    if (!map || !race || !lap.road) return null;
    const { line } = lap.road;
    const [x, y] = line[((Math.round((race.at(t).along / lap.road.length) * line.length) % line.length) + line.length) % line.length];
    return map.project(x * 10, y * 10);
  }, [map, race, lap, t]);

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
      {rival && (
        <div className="car3d-data car3d-rival" role="group" aria-label="The rival now">
          <div><span>{rival.name}</span><b className="mono">{gap == null ? '-' : Math.abs(gap).toFixed(over ? 3 : 2)}<small> s {gap == null ? '' : gap < 0 ? 'ahead' : 'behind'}</small></b></div>
          <div><span>Speed</span><b className="mono">{figure(then && Math.round(then.speed))}<small> km/h</small></b></div>
          <div><span>Gear</span><b className="mono">{figure(then?.gear)}</b></div>
        </div>
      )}
      <div className="car3d-pedals">
        <span>Throttle</span><div className="meter"><div style={{ width: `${now?.throttle ?? 0}%`, background: 'var(--green)' }} /></div>
        <span>Brake</span><div className="meter"><div style={{ width: now?.brake ? '100%' : 0, background: 'var(--down)' }} /></div>
      </div>
      {map && spot && (
        <svg viewBox={map.viewBox} className="tmap-svg static car3d-map" role="img" aria-label={`Where the car is on the track of the ${track}`}>
          <path d={map.path} className="tmap-edge" style={{ strokeWidth: map.size / 45 }} />
          {rivalSpot && <circle cx={rivalSpot.x} cy={rivalSpot.y} r={map.size / 42} fill={rival!.colour} stroke="#0b0b0d" strokeWidth={map.size / 160} />}
          <circle cx={spot.x} cy={spot.y} r={map.size / 34} fill={colour} stroke="#fff" strokeWidth={map.size / 160} />
        </svg>
      )}
    </>
  );
}
