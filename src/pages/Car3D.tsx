import { useEffect, useRef, useState } from 'react';
import { Footer } from '../components/Shell';
import { ErrorBox } from '../components/States';
import { useFavourite } from '../hooks/useFavourite';
import { useDriverStandings, useResults } from '../hooks/useSeason';
import { carPaint, type CarPaint } from '../lib/carPaint';
import { CAR_PARTS, type CarPart } from '../lib/carParts';
import type { CarScene, CarView } from '../lib/carScene';
import { carHref, driverHref, useRouteParam } from '../lib/router';
import { useSettings } from '../lib/settings';
import { teamColour, TYRE } from '../lib/teams';
import { applyUpdate, loadedFine, mayUpdateItself } from '../lib/update';

const PARTS = Object.keys(CAR_PARTS) as CarPart[];
/** The tyre is black in both themes, so hard is always white here. */
const TYRES = { SOFT: TYRE.SOFT.colour, MEDIUM: TYRE.MEDIUM.colour, HARD: '#F2F2F2' };
const VIEWS: [CarView, string][] = [['front', 'Front'], ['side', 'Side'], ['rear', 'Rear'], ['top', 'Top']];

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
  const [tyres, setTyres] = useState<keyof typeof TYRES>('SOFT');
  const [part, setPart] = useState<CarPart | null>(null);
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
        <div className="car3d-parts" ref={row} role="group" aria-label="Choose a part">
          {PARTS.map((p) => <button key={p} className="tab" aria-pressed={part === p} disabled={!car} onClick={() => pick(p)}>{CAR_PARTS[p][0]}</button>)}
        </div>
        <div role="status" className="car3d-text">
          {part ? <><h2>{CAR_PARTS[part][0]}</h2><p>{CAR_PARTS[part][1]}</p></>
            : straight ? <><h2>Straight mode</h2><p>The flaps on both wings lie flatter, so the air slows the car less and it goes faster. Drivers can use this on the straights marked for it. For corners the flaps close again, to press the car onto the track.</p></>
            : <p className="muted">Tap a part, or pick one above, to see it on its own and read what it does.</p>}
        </div>
        <div className="car3d-bar">
          <button className="btn primary" aria-pressed={apart} disabled={!car} onClick={() => setApart(!apart)}>{apart ? 'Put it together' : 'Pull it apart'}</button>
          {/* A picked part hides the rest of the car, the wings included. */}
          {movable && <button className="btn" aria-pressed={open} disabled={!car} onClick={() => { setOpen(!open); setPart(null); }}>{open ? 'Close the flaps' : 'Open the flaps'}</button>}
          <select className="select" aria-label="Tyres" value={tyres} disabled={!car} onChange={(e) => setTyres(e.target.value as keyof typeof TYRES)}>
            {(Object.keys(TYRES) as (keyof typeof TYRES)[]).map((t) => <option key={t} value={t}>{TYRE[t].name} tyres</option>)}
          </select>
          <div role="group" aria-label="View from">
            {VIEWS.map(([v, label]) => <button key={v} className="tab" disabled={!car} onClick={() => car?.view(v)}>{label}</button>)}
          </div>
        </div>
        <p className="muted car3d-note">Drag to turn, pinch to zoom. Illustration only: Pit Wall's own car shape, with paint based on the team's colours. Not the team's real car.</p>
      </section>
      <Footer />
    </>
  );
}
