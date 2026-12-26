import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Race } from '../api/jolpica';
import { findMeeting, meetingSessions, openf1, type Lap, type Weather } from '../api/openf1';
import { Footer } from '../components/Shell';
import { RealLap } from '../components/RealLap';
import { ErrorBox } from '../components/States';
import { useFavourite } from '../hooks/useFavourite';
import { useDriverStandings, useResults } from '../hooks/useSeason';
import { carPaint, type CarPaint } from '../lib/carPaint';
import { CAR_AIR, CAR_BEHIND, CAR_PARTS, type CarPart } from '../lib/carParts';
import type { CarScene, CarView, Follow } from '../lib/carScene';
import { carHref, driverHref, useRouteParam } from '../lib/router';
import { averageAir, topSpeeds } from '../lib/sessionExtras';
import { useSettings } from '../lib/settings';
import { teamColour, TYRE } from '../lib/teams';
import { applyUpdate, loadedFine, mayUpdateItself } from '../lib/update';

const PARTS = Object.keys(CAR_PARTS) as CarPart[];
/** The tyre is black in both themes, so hard is always white here. */
const TYRES = { SOFT: TYRE.SOFT.colour, MEDIUM: TYRE.MEDIUM.colour, HARD: '#F2F2F2' };
const TYRE_WORDS = { SOFT: 'The most grip, but it wears out fastest.', MEDIUM: 'Between the other two: some grip, some life.', HARD: 'The least grip, but it lasts the longest.' };
const VIEWS: [CarView, string][] = [['front', 'Front'], ['side', 'Side'], ['rear', 'Rear'], ['top', 'Top'], ['cockpit', 'Cockpit']];
/** During a real lap: from the driver's eyes, closer to the steering wheel, and from behind the car on the road. */
const LAP_VIEWS: typeof VIEWS = [['driver', 'Driver'], ['cockpit', 'Wheel'], ['chase', 'Chase'], ['side', 'Side'], ['rear', 'Rear'], ['top', 'Top']];
type Mode = 'car' | 'parts' | 'air' | 'lap';

/** A few choices side by side, one of them on. */
function Choice<T extends string>({ label, options, value, onPick, disabled }: { label: string; options: [T, ReactNode][]; value: T; onPick: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={value === v} disabled={disabled} onClick={() => onPick(v)}>{text}</button>)}
    </div>
  );
}

/** A slider with its value large above it and a scale below. */
function Dial({ label, name = label, shown, unit, scale, min, max, value, onChange }: { label: string; name?: string; shown: string; unit?: string; scale: (string | number)[]; min: number; max: number; value: number; onChange: (v: number) => void }) {
  return (
    <div className="car3d-dial">
      <div className="car3d-dial-top"><h2 className="kicker">{label}</h2><span className="mono"><b>{shown}</b>{unit && ` ${unit}`}</span></div>
      <input type="range" aria-label={name} min={min} max={max} step={10} value={value} aria-valuetext={unit ? `${shown} ${unit}` : shown} style={{ '--at': `${((value - min) / (max - min)) * 100}%` } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
      <div className="car3d-scale mono" aria-hidden="true">{scale.map((n) => <span key={n}>{n}</span>)}</div>
    </div>
  );
}

/** The air during a race, and the fastest any car was measured in it, from OpenF1. */
async function loadRaceAir(race: Race, signal: AbortSignal) {
  const meeting = await findMeeting([race.date], signal);
  const session = meeting && (await meetingSessions(meeting.meeting_key, signal)).find((s) => s.session_name === 'Race');
  if (!session) return null;
  const params = { session_key: session.session_key };
  // The air can do without the speeds, so a failure there only leaves that number out.
  const [weather, laps] = await Promise.all([openf1<Weather>('weather', params, signal), openf1<Lap>('laps', params, signal).catch(() => [])]);
  const air = averageAir(weather, session.date_start, session.date_end);
  return air && { ...air, topSpeed: Math.max(0, ...topSpeeds(laps).flat().map((s) => s.time)) || null };
}
type Loaded = NonNullable<Awaited<ReturnType<typeof loadRaceAir>>>;

/** What that air does to the car. The same change counts for grip and drag. */
function airWords(name: string, density: number) {
  const change = Math.round((density - 1) * 100);
  const [thick, more] = change < 0 ? ['thinner', 'less'] : ['thicker', 'more'];
  return `At the ${name} the air was ${change ? `${Math.abs(change)}% ${thick} than` : 'about as thick as'} standard air (15\u00a0°C at sea level)${change ? `: ${more} grip, but ${more} drag too` : ''}.`;
}

/** The numbers behind the arrows: physics, and readings from the race. How much downforce or drag a real car makes is not public. */
function airNumbers(density: number, speed: number, race?: Loaded | null): [label: string, value: string, unit: string][] {
  const kgPerM3 = density * 1.225;
  const whole = (v: number | null) => (v == null ? '-' : `${Math.round(v)}`);
  return [
    ['Push', whole((kgPerM3 * (speed / 3.6) ** 2) / 2 / 9.81), 'kg/m²'],
    ['Power', `${+((speed / 100) ** 3).toFixed(1)}×`, ''],
    ['Density', kgPerM3.toFixed(2), 'kg/m³'],
    ...(race ? [['Top speed', whole(race.topSpeed), 'km/h'], ['Wind', whole(race.wind), 'km/h'], ['Temperature', whole(race.temp), '°C']] as [string, string, string][] : []),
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
  const resultsQuery = useResults(season);
  const results = resultsQuery.data?.races;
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
  const [mode, setMode] = useState<Mode>('car');
  const [apart, setApart] = useState(false);
  const [open, setOpen] = useState(false);
  // Until 2025 the front wing did not move, and the rear flap had its own rules (DRS).
  const movable = Number(year) >= 2026;
  const air = mode === 'air';
  const lap = mode === 'lap';
  // Nothing says when the flaps were open during a real lap, so they stay closed in it.
  const straight = open && movable && !lap;
  /** The view the camera is in, or null once a visitor has turned away from it. */
  const [at, setAt] = useState<CarView | null>(null);
  /** During a real lap: riding along to watch the road, or turning around the car to see its air. */
  const riding = at === 'driver' || at === 'cockpit' || at === 'chase';
  /** For `pick`, which the car keeps from the first time this page was drawn. */
  const inLap = useRef(false);
  useEffect(() => { inLap.current = lap; }, [lap]);
  const [speed, setSpeed] = useState(200);
  // OpenF1's readings start in 2023. Only races with results are listed, so none that was cancelled or is still to come.
  const races = (results ?? []).filter((r) => r.Results?.length && Number(r.season) >= 2023);
  const [raceKey, setRaceKey] = useState('');
  const race = races.find((r) => `${r.season}-${r.round}` === raceKey);
  const [behind, setBehind] = useState<Follow | null>(null);
  const raceAir = useQuery({ queryKey: ['race-air', race?.season, race?.round], enabled: air && !!race, staleTime: 60 * 60_000, queryFn: ({ signal }) => loadRaceAir(race!, signal) });
  const density = (race && raceAir.data?.density) || 1;
  const [gap, setGap] = useState(0);
  const gapName = gap < 30 ? 'Close' : gap < 70 ? 'Middle' : 'Far';
  const [tyres, setTyres] = useState<keyof typeof TYRES>('SOFT');
  const [part, setPart] = useState<CarPart | null>(null);
  /** On a phone the car moves to the top, so the numbers fit below it. */
  const show = (v: CarView) => { car?.view(v); host.current!.scrollIntoView({ block: matchMedia('(max-width: 599px), (max-height: 500px)').matches ? 'start' : 'nearest', behavior: 'smooth' }); };
  /** A tap on the car. With the air on, the part shows with its air; otherwise it belongs to the parts. */
  const pick = (p: CarPart | null) => { if (inLap.current) return; setPart((was) => (was === p ? null : p)); if (p) setMode((m) => (m === 'air' ? m : 'parts')); };
  const go = (to: Mode) => {
    if (to === mode) return;
    setMode(to);
    setApart(to === 'parts');
    setPart(null);
    setBehind(null);
    if (to === 'air') show('side'); // the arrows are easiest to compare from there
    if (lap && riding && to === 'car') car?.view('front'); // these views are only for the road
    if (to === 'lap') show('driver');
  };

  useEffect(() => {
    let gone = false;
    let made: CarScene | undefined;
    import('../lib/carScene')
      .then((m) => (gone ? undefined : m.createCar(host.current!, pick, setAt)))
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

  const wings = movable && behind !== 'corner' && (
    <div className="car3d-row">
      <span className="kicker">Wings</span>
      <Choice label="Wings" options={[['corner', 'Corner mode'], ['straight', 'Straight mode']]} value={open ? 'straight' : 'corner'} disabled={!car} onPick={(v) => setOpen(v === 'straight')} />
    </div>
  );

  return (
    <>
      <div className="car3d-head" style={{ borderColor: teamColour(team?.constructorId) }}>
        <div>
          <p className="kicker">{team ? <>{team.name}{number && ` · #${number}`} · <a className="link" href={driverHref(code)}>Driver page</a></> : standings.isLoading ? 'Loading the drivers…' : 'Pick a driver'}</p>
          <h1>{me ? `${me.Driver.familyName}'s car in 3D` : 'The car in 3D'}</h1>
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
        <div className={air || lap ? 'car3d-view windy' : 'car3d-view'}>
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
          <div className="car3d-angles seg" role="group" aria-label="View from">
            {(lap ? LAP_VIEWS : VIEWS).map(([v, label]) => <button key={v} type="button" aria-pressed={at === v} disabled={!car} onClick={() => { if (!lap && v === 'cockpit') go('car'); car?.view(v); }}>{label}</button>)}
          </div>
          {(air || (lap && !riding)) && (
            <div className="legend car3d-legend">
              <span><i className="down" />Downforce</span><span><i className="drag" />Drag</span><span><i className="smooth" />Smooth air</span><span><i className="messy" />Messy air</span>
            </div>
          )}
        </div>
        <div className="car3d-side">
          <Choice label="What to look at" options={[['car', 'Overview'], ['parts', 'Parts'], ['air', 'Air flow'], ['lap', 'Real lap']]} value={mode} disabled={!car} onPick={go} />

          {mode === 'car' && (
            <>
              <div className="car3d-row">
                <span className="kicker">Tyres</span>
                <Choice label="Tyres" options={(Object.keys(TYRES) as (keyof typeof TYRES)[]).map((t) => [t, <><i style={{ borderColor: TYRES[t] }} />{TYRE[t].name}</>])} value={tyres} disabled={!car} onPick={setTyres} />
              </div>
              <div className="car3d-text" role="status"><p>{TYRE_WORDS[tyres]}</p></div>
              {wings}
              {movable && <div className="car3d-text" role="status">
                {straight ? <p>The flaps on both wings lie flatter, so the air slows the car less and it goes faster. Drivers can use this on the straights marked for it.</p>
                  : <p>The flaps on both wings are closed, to press the car onto the track. This gives the most grip.</p>}
              </div>}
              <div className="car3d-more">
                <button type="button" disabled={!car} onClick={() => go('parts')}><b>Pull it apart</b><span>{PARTS.length} parts, and what each one does</span></button>
                <button type="button" disabled={!car} onClick={() => go('air')}><b>Show the air</b><span>Downforce, drag and the real air of a race</span></button>
              </div>
            </>
          )}

          {mode === 'parts' && (
            <>
              <div className="car3d-parts" ref={row} role="group" aria-label="Choose a part">
                {PARTS.map((p) => <button key={p} type="button" aria-pressed={part === p} onClick={() => pick(p)}>{CAR_PARTS[p][0]}</button>)}
              </div>
              <div className="car3d-text" role="status">
                {part ? <><h2>{CAR_PARTS[part][0]}</h2><p>{CAR_PARTS[part][1]}</p></> : <p>Pick a part, here or on the car, to see it on its own and read what it does.</p>}
              </div>
              <button type="button" className="btn" onClick={() => setApart(!apart)}>{apart ? 'Put it together' : 'Pull it apart'}</button>
            </>
          )}

          {air && (
            <>
              {behind ? <Dial key="gap" label="Gap" name="Gap to the car behind" shown={gapName} scale={['Close', 'Middle', 'Far']} min={0} max={100} value={gap} onChange={setGap} />
                : <Dial key="speed" label="Speed" shown={`${speed}`} unit="km/h" scale={[100, 150, 200, 250, 300]} min={100} max={300} value={speed} onChange={setSpeed} />}
              {!behind && !part && races.length > 0 && (
                <label className="car3d-row">
                  <span className="kicker">Race air</span>
                  <select className="select" aria-label="Race air" value={race ? raceKey : ''} onChange={(e) => setRaceKey(e.target.value)}>
                    <option value="">Standard air</option>
                    {races.map((r) => <option key={r.round} value={`${r.season}-${r.round}`}>{r.raceName}</option>)}
                  </select>
                </label>
              )}
              {!behind && !part && (
                <div className="car3d-data" role="group" aria-label="The air in numbers">
                  {airNumbers(density, speed, race && raceAir.data).map(([label, value, unit]) => <div key={label}><span>{label}</span><b className="mono">{value}<small> {unit}</small></b></div>)}
                </div>
              )}
              {!behind && (
                <label className="car3d-row">
                  <span className="kicker">Part</span>
                  <select className="select" aria-label="Part" value={part ?? ''} onChange={(e) => setPart((e.target.value || null) as CarPart | null)}>
                    <option value="">Whole car</option>
                    {PARTS.filter((p) => CAR_AIR[p] || p === part).map((p) => <option key={p} value={p}>{CAR_PARTS[p][0]}</option>)}
                  </select>
                </label>
              )}
              {!part && (
                <div className="car3d-row">
                  <span className="kicker">Cars</span>
                  {/* The flaps open only on straights. */}
                  <Choice label="Cars" options={[['alone', 'Alone'], ['tow', CAR_BEHIND.tow[0]], ['corner', CAR_BEHIND.corner[0]]]} value={behind ?? 'alone'} onPick={(v) => { if (!behind !== (v === 'alone')) show('side'); setBehind(v === 'alone' ? null : v); if (v === 'corner') setOpen(false); }} />
                </div>
              )}
              {wings}
              {!behind && !part && race && raceAir.error && !raceAir.data && <ErrorBox error={raceAir.error} what="the air readings, so this is standard air" />}
              <div className="car3d-text" role="status">
                {part ? <p>{CAR_AIR[part] ?? CAR_PARTS[part][1]}</p> : behind ? <p>{CAR_BEHIND[behind][1]} {gap < 70 ? 'The closer it is, the bigger the effect.' : 'This far back, the effect is small.'}</p>
                  : <p>{speed === 100 ? 'At twice this speed the air pushes four times as hard.' : `The air pushes ${+((speed / 100) ** 2).toFixed(1)} times as hard as at 100 km/h, and takes ${+((speed / 100) ** 3).toFixed(1)} times the power.`}{race && (raceAir.data ? ` ${airWords(race.raceName, raceAir.data.density)}` : raceAir.isPending ? ' Loading the air readings…' : raceAir.error ? '' : ' OpenF1 has no air readings for this race, so this is standard air.')}{straight && ' With the flaps open, only the floor arrow keeps its length.'}</p>}
              </div>
            </>
          )}
          {lap && !results && (resultsQuery.error ? <ErrorBox error={resultsQuery.error} what="the races" /> : <div className="car3d-text" role="status"><p>Loading the races…</p></div>)}
          {lap && car && results && <RealLap key={code} car={car} races={races} number={number} name={me?.Driver.familyName ?? 'this driver'} colour={teamColour(team?.constructorId)} riding={riding} />}
        </div>
      </section>
      <p className="muted car3d-note">Drag to turn, pinch to zoom. Illustration only: Pit Wall's own car shape, with paint based on the team's colours. Not the team's real car.{(air || (lap && !riding)) && ' The air and the arrows are drawn to show the idea, not measured, and are the same for every team.'}{air && !behind && !part && race && raceAir.data && ` The race's numbers are real readings (OpenF1): its fastest top speed, and its average wind and temperature. The density is worked out from its averages, with ${Math.round(raceAir.data.pressure)} mbar and ${Math.round(raceAir.data.humidity)}% humidity.`}{behind && ' The gap is drawn shorter than in a race.'}{lap && ' The speed, gear, revs, throttle and brake are real readings (OpenF1), about four a second, filled in between. A dash means a reading is missing. Which revs light which lamp is our own choice. The road follows the line the car drove, up and down too, from its positions (OpenF1); its width, kerbs and surroundings are drawn. How far the steering wheel turns is worked out from the bends in that line, not measured. The hands pull the paddles at the real gear changes, but the button presses are drawn, because OpenF1 does not record those. The wing flaps and the tyre colour do not follow the lap. A rival drives as a see-through car, placed by its own readings; the two laps were not driven at the same time. The gap is official at the start, the sector lines and the finish; in between it is worked out, usually to about a tenth of a second, but small bumps in the gap line, up to about two tenths, can come from the readings, and it can be off by a second or more for a moment where they froze.'}</p>
      <Footer />
    </>
  );
}
