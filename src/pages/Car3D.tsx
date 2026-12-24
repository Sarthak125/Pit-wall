import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { Race } from '../api/jolpica';
import { findMeeting, meetingSessions, openf1, type Weather } from '../api/openf1';
import { Footer } from '../components/Shell';
import { ErrorBox } from '../components/States';
import { useFavourite } from '../hooks/useFavourite';
import { useDriverStandings, useResults } from '../hooks/useSeason';
import { carPaint, type CarPaint } from '../lib/carPaint';
import { CAR_AIR, CAR_BEHIND, CAR_PARTS, type CarPart } from '../lib/carParts';
import type { CarScene, CarView, Follow } from '../lib/carScene';
import { carHref, driverHref, useRouteParam } from '../lib/router';
import { averageAir, type RaceAir } from '../lib/sessionExtras';
import { useSettings } from '../lib/settings';
import { teamColour, TYRE } from '../lib/teams';
import { applyUpdate, loadedFine, mayUpdateItself } from '../lib/update';

const PARTS = Object.keys(CAR_PARTS) as CarPart[];
/** The tyre is black in both themes, so hard is always white here. */
const TYRES = { SOFT: TYRE.SOFT.colour, MEDIUM: TYRE.MEDIUM.colour, HARD: '#F2F2F2' };
const VIEWS: [CarView, string][] = [['front', 'Front'], ['side', 'Side'], ['rear', 'Rear'], ['top', 'Top']];

/** The air during a race, from OpenF1's readings at the track. */
async function loadRaceAir(race: Race, signal: AbortSignal): Promise<RaceAir | null> {
  const meeting = await findMeeting([race.date], signal);
  const session = meeting && (await meetingSessions(meeting.meeting_key, signal)).find((s) => s.session_name === 'Race');
  return session ? averageAir(await openf1<Weather>('weather', { session_key: session.session_key }, signal), session.date_start, session.date_end) : null;
}

/** What that air does to the car. The same change counts for grip and drag. */
function airWords(name: string, { density }: RaceAir) {
  const change = Math.round((density - 1) * 100);
  const by = `${Math.abs(change)}%`;
  const [thick, more] = change < 0 ? ['thinner', 'less'] : ['thicker', 'more'];
  return `At the ${name} the air was ${change ? `${by} ${thick} than` : 'about as thick as'} standard air (15 °C at sea level)${change ? `, so at the same speed it pushes ${by} ${more}: ${more} grip, but ${more} drag too` : ''}. Temperature, pressure and humidity are the race's averages, from OpenF1.`;
}

const STANDARD_AIR: RaceAir = { temp: 15, pressure: 1013.25, humidity: 0, density: 1 };

/** The numbers behind the arrows. All of them are physics or readings: how much downforce or drag a real car makes is not public. */
function airNumbers({ temp, pressure, humidity, density }: RaceAir, speed: number): [label: string, value: string, unit: string][] {
  const kgPerM3 = density * 1.225;
  return [
    ['Push per m²', `${Math.round((kgPerM3 * (speed / 3.6) ** 2) / 2 / 9.81)}`, 'kg'],
    ['Power', `${+((speed / 100) ** 3).toFixed(1)}×`, ''],
    ['Density', kgPerM3.toFixed(2), 'kg/m³'],
    ['Temperature', `${Math.round(temp)}`, '°C'],
    ['Pressure', `${Math.round(pressure)}`, 'mbar'],
    ['Humidity', `${Math.round(humidity)}`, '%'],
  ];
}

/** One 3D car for every driver, in their team's colour with their number: turn it, pull it apart, tap a part. */
export function Car3D() {
  const param = useRouteParam();
  const fav = useFavourite();
  const { season } = useSettings();
  const standings = useDriverStandings(season);
  const table = standings.data;
  const list = [...(table?.standings ?? [])].sort((a, b) => a.Driver.familyName.localeCompare(b.Driver.familyName));
  const results = useResults(season).data?.races;
  const code = param || fav?.code || list[0]?.Driver.code || '';
  const me = list.find((d) => d.Driver.code === code);
  const team = me?.Constructors.at(-1);
  const year = table?.offseason?.shown ?? table?.season;
  const paint = carPaint(year, team?.constructorId, teamColour(team?.constructorId));
  const paintKey = JSON.stringify(paint);
  // The number raced with. A champion's can differ from their own number, so that one is used only when the results have none.
  const raced = results?.flatMap((r) => r.Results ?? []).findLast((r) => r.Driver.code === code)?.number;
  const number = raced ?? (results && me?.Driver.permanentNumber) ?? '';

  // One entry per team, for the best placed driver who raced for it last. In A to Z order, so it gives no standings away.
  const teams = (table?.standings ?? [])
    .flatMap((d) => { const t = d.Constructors.at(-1); return t && d.Driver.code ? [{ id: t.constructorId, name: t.name, code: d.Driver.code }] : []; })
    .filter((t, i, all) => all.findIndex((x) => x.id === t.id) === i)
    .sort((a, b) => a.name.localeCompare(b.name));

  const host = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [car, setCar] = useState<CarScene | null>(null);
  const [failed, setFailed] = useState<'graphics' | 'files' | 'reloading' | null>(null);
  const [apart, setApart] = useState(false);
  const [open, setOpen] = useState(false);
  // Until 2025 the front wing did not move, and the rear flap had its own rules (DRS).
  const movable = Number(year) >= 2026;
  const straight = open && movable;
  const [air, setAir] = useState(false);
  const [speed, setSpeed] = useState(200);
  // OpenF1's readings start in 2023. Only races with results are listed, so none that was cancelled or is still to come.
  const races = (results ?? []).filter((r) => r.Results?.length && Number(r.season) >= 2023);
  const [raceKey, setRaceKey] = useState('');
  const race = races.find((r) => `${r.season}-${r.round}` === raceKey);
  const [behind, setBehind] = useState<Follow | null>(null);
  const raceAir = useQuery({ queryKey: ['race-air', race?.season, race?.round], enabled: air && !!race, staleTime: 60 * 60_000, queryFn: ({ signal }) => loadRaceAir(race!, signal) });
  const density = (race && raceAir.data?.density) || 1;
  const [gap, setGap] = useState(0);
  const gapName = gap < 30 ? 'close' : gap < 70 ? 'middle' : 'far';
  const [tyres, setTyres] = useState<keyof typeof TYRES>('SOFT');
  const [part, setPart] = useState<CarPart | null>(null);
  /** From the side the arrows are easiest to compare. On a small phone the button is so far down that the car is partly off the screen. */
  const showSide = () => { car?.view('side'); host.current!.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  const pick = (p: CarPart | null) => setPart((was) => (was === p ? null : p));

  useEffect(() => {
    let gone = false;
    let made: CarScene | undefined;
    import('../lib/carScene')
      .then((m) => (gone ? undefined : m.createCar(host.current!, pick)))
      .then((c) => {
        if (gone) c?.dispose();
        else if (c) { setCar(made = c); loadedFine(); }
      })
      .catch(async (e: unknown) => {
        console.error('3D car', e);
        if (gone) return;
        if (!document.createElement('canvas').getContext('webgl2')) return setFailed('graphics');
        // After a deploy, a saved older version asks for a file that is gone; only the new version can load the car.
        const itself = await mayUpdateItself();
        if (gone) return;
        setFailed(itself ? 'reloading' : 'files');
        if (itself) void applyUpdate(() => !gone);
      });
    return () => { gone = true; made?.dispose(); };
  }, []);
  useEffect(() => car?.paint(JSON.parse(paintKey) as CarPaint, number), [car, paintKey, number]);
  useEffect(() => car?.tyres(TYRES[tyres]), [car, tyres]);
  useEffect(() => car?.explode(apart), [car, apart]);
  // With two cars in the picture everything is small, so the arrows are at their longest. Both drive in the same air, so the race does not matter.
  useEffect(() => car?.air(air ? (behind ? 300 : speed) : null, behind ? 1 : density), [car, air, speed, behind, density]);
  useEffect(() => car?.follow(behind, gap / 100), [car, behind, gap]);
  useEffect(() => car?.flaps(straight), [car, straight]);
  useEffect(() => {
    car?.select(part);
    // On a phone the parts are one row: bring the picked one into it (not scrollIntoView, which can move the page too).
    const on = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (on) row.current!.scrollTo({ left: on.offsetLeft - (row.current!.clientWidth - on.offsetWidth) / 2 });
  }, [car, part]);

  return (
    <>
      <div className="car3d-head">
        <div>
          <h1>{me ? `${me.Driver.familyName}'s car in 3D` : 'The car in 3D'}</h1>
          <p className="muted">{team ? <>{team.name}{number && ` · #${number}`} · <a className="link" href={driverHref(code)}>Driver page</a></> : standings.isLoading ? 'Loading the drivers…' : 'Pick a driver'}</p>
        </div>
        <div className="car3d-pick">
          <label className="field">
            <span className="field-label">Team</span>
            {/* A picked part hides the rest of the car, paint included, so another team starts with the whole car. */}
            <select className="select" aria-label="Team" value={teams.find((t) => t.id === team?.constructorId)?.code ?? ''} onChange={(e) => { window.location.hash = carHref(e.target.value); setPart(null); }}>
              {!team && <option value="">Choose</option>}
              {teams.map((t) => <option key={t.id} value={t.code}>{t.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Driver</span>
            <select className="select" aria-label="Driver" value={me ? code : ''} onChange={(e) => { window.location.hash = carHref(e.target.value); }}>
              {!me && <option value="">Choose</option>}
              {list.filter((d) => d.Driver.code).map((d) => <option key={d.Driver.driverId} value={d.Driver.code}>{d.Driver.givenName} {d.Driver.familyName}</option>)}
            </select>
          </label>
        </div>
      </div>
      {standings.error && <ErrorBox error={standings.error} what="the drivers" />}
      <section className="card car3d" aria-label="3D car">
        <div className="car3d-stage" ref={host}>
          {!car && (
            <p role="status">
              {failed === 'graphics' ? "The car can't be shown because 3D graphics are off in this browser. Restart the browser, or turn on graphics acceleration in its settings."
                : failed === 'reloading' ? 'Getting the latest version of Pit Wall. This can take a minute on a slow connection.'
                : failed ? 'The car could not load. Pit Wall may have been updated since your last visit, or your connection dropped.' : 'Loading the car…'}
              {failed === 'files' && <button className="btn primary" onClick={() => { setFailed('reloading'); void applyUpdate(); }}>Reload</button>}
            </p>
          )}
        </div>
        <div className="car3d-parts" ref={row} role="group" aria-label={behind ? 'Choose what to compare' : 'Choose a part'}>
          {/* The flaps open only on straights. */}
          {behind ? (Object.keys(CAR_BEHIND) as Follow[]).map((b) => <button key={b} className="tab" aria-pressed={behind === b} onClick={() => { setBehind(b); if (b === 'corner') setOpen(false); }}>{CAR_BEHIND[b][0]}</button>)
            : PARTS.map((p) => <button key={p} className="tab" aria-pressed={part === p} disabled={!car} onClick={() => pick(p)}>{CAR_PARTS[p][0]}</button>)}
        </div>
        <div className="car3d-text">
          {air && !part && (
            <div className="car3d-speed">
              <h2>{behind ? 'Gap' : 'Air flow'}</h2>
              {behind ? <input key="gap" type="range" aria-label="Gap to the car behind" min={0} max={100} step={10} value={gap} aria-valuetext={gapName} onChange={(e) => setGap(Number(e.target.value))} />
                : <input key="speed" type="range" aria-label="Speed" min={100} max={300} step={10} value={speed} aria-valuetext={`${speed} km/h`} onChange={(e) => setSpeed(Number(e.target.value))} />}
              <span className="mono">{behind ? gapName : `${speed} km/h`}</span>
            </div>
          )}
          {air && !part && !behind && races.length > 0 && (
            <label className="field car3d-race">
              Race air
              <select className="select" aria-label="Race air" value={race ? raceKey : ''} onChange={(e) => setRaceKey(e.target.value)}>
                <option value="">Standard air</option>
                {races.map((r) => <option key={r.round} value={`${r.season}-${r.round}`}>{r.raceName}</option>)}
              </select>
            </label>
          )}
          {air && !part && !behind && (
            <div className="stat-grid three car3d-data" role="group" aria-label="The air in numbers">
              {airNumbers(raceAir.data ?? STANDARD_AIR, speed).map(([label, value, unit], i) => (
                <div key={label} className="stat inset"><div className="l">{label}</div><div className="v">{race && raceAir.isPending && i !== 1 ? '…' : value}<span className="u"> {unit}</span></div></div>
              ))}
            </div>
          )}
          {air && !part && !behind && race && raceAir.error && !raceAir.data && <ErrorBox error={raceAir.error} what="the air readings, so this is standard air" />}
          <div role="status">
            {part ? <><h2>{CAR_PARTS[part][0]}</h2><p>{(air && CAR_AIR[part]) || CAR_PARTS[part][1]}</p></>
              : behind ? <p>{CAR_BEHIND[behind][1]} {gap < 70 ? 'The closer it is, the bigger the effect.' : 'This far back, the effect is small.'}</p>
              : air ? <p>{speed === 100 ? 'At twice this speed the air pushes four times as hard, and getting through it takes eight times the power.' : `The air pushes about ${+((speed / 100) ** 2).toFixed(1)} times as hard as at 100 km/h, and getting through it takes about ${+((speed / 100) ** 3).toFixed(1)} times the power.`} {race && raceAir.data ? airWords(race.raceName, raceAir.data) : !race || raceAir.error ? 'White arrows press the car down, the red one holds it back. Blue air is smooth, yellow is messy.' : raceAir.isPending ? 'Loading the air readings…' : 'OpenF1 has no air readings for this race, so this is standard air.'}{straight && ' With the flaps open, only the floor arrow keeps its length.'}</p>
              : straight ? <><h2>Straight mode</h2><p>The flaps on both wings lie flatter, so the air slows the car less and it goes faster. Drivers can use this on the straights marked for it. For corners the flaps close again, to press the car onto the track.</p></>
              : <p className="muted">Tap a part, or pick one above, to see it on its own and read what it does.</p>}
          </div>
        </div>
        <div className="car3d-bar">
          <button className="btn primary" aria-pressed={apart} disabled={!car} onClick={() => { setApart(!apart); setAir(false); setBehind(null); }}>{apart ? 'Put it together' : 'Pull it apart'}</button>
          {/* A picked part hides the rest of the car, the wings included. */}
          {movable && <button className="btn" aria-pressed={open} disabled={!car} onClick={() => { setOpen(!open); setPart(null); if (behind) setBehind('tow'); }}>{open ? 'Close the flaps' : 'Open the flaps'}</button>}
          <button className="btn" aria-pressed={air} disabled={!car} onClick={() => { if (!air) showSide(); setAir(!air); setApart(false); setPart(null); setBehind(null); }}>{air ? 'Hide the air' : 'Show the air'}</button>
          {air && <button className="btn" aria-pressed={!!behind} onClick={() => { showSide(); setBehind(behind ? null : 'tow'); setPart(null); }}>{behind ? 'Remove the car behind' : 'Add a car behind'}</button>}
          <select className="select" aria-label="Tyres" value={tyres} disabled={!car} onChange={(e) => setTyres(e.target.value as keyof typeof TYRES)}>
            {(Object.keys(TYRES) as (keyof typeof TYRES)[]).map((t) => <option key={t} value={t}>{TYRE[t].name} tyres</option>)}
          </select>
          <div role="group" aria-label="View from">
            {VIEWS.map(([v, label]) => <button key={v} className="tab" disabled={!car} onClick={() => car?.view(v)}>{label}</button>)}
          </div>
        </div>
        <p className="muted car3d-note">Drag to turn, pinch to zoom. Illustration only: Pit Wall's own car shape, with paint based on the team's colours. Not the team's real car.{air && ' The air and the arrows are drawn to show the idea, not measured, and are the same for every team.'}{air && !behind && race && raceAir.data && ' Only how thick the air was comes from real readings.'}{behind && ' The gap is drawn shorter than in a race.'}</p>
      </section>
      <Footer />
    </>
  );
}
