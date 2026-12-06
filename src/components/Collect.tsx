import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type CSSProperties } from 'react';
import { getQualifying, type RaceWithResults } from '../api/jolpica';
import { useDriverPhotos } from '../api/photos';
import { useDriverCards } from '../hooks/useDriverCards';
import { useResults } from '../hooks/useSeason';
import { actualFor, collection, MAX_POINTS, scorePicks, validPicks, type Picks, type Score } from '../lib/collect';
import { GUESS_SEASONS } from '../lib/dailyGuess';
import { pick, shortRace, type CardData } from '../lib/driverCards';
import { teamColour } from '../lib/teams';
import { DriverCard } from './DriverCard';
import { Empty, ErrorBox, Loading } from './States';

type Saved = Record<string, Picks>;
const key = (year: string) => `pitwall:collect:${year}`;

function load(year: string): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(key(year)) ?? '{}') as Saved;
    return s && typeof s === 'object' ? s : {};
  } catch {
    return {};
  }
}

const EMPTY: Picks = { pole: '', podium: ['', '', ''] };

/** Replay of a season: predict each race's pole and podium with the result hidden, and collect the drivers you get right. */
export function Collect() {
  const [season, setSeason] = useState('current');
  const results = useResults(season);
  const { snapshots, isLoading, qualifyingLoading, error } = useDriverCards(season);
  const quali = useQuery({ queryKey: ['quali-all', season], queryFn: () => getQualifying(season), staleTime: 15 * 60_000 });
  const photos = useDriverPhotos();
  const year = results.data?.races[0]?.season ?? '';
  const [savedFor, setSavedFor] = useState('');
  const [saved, setSaved] = useState<Saved>({});
  const [draft, setDraft] = useState<Picks>(EMPTY);
  const [viewing, setViewing] = useState<number | null>(null);
  if (year && savedFor !== year) {
    setSavedFor(year);
    setSaved(load(year));
    setDraft(EMPTY);
    setViewing(null);
  }

  // Official results only: a race filled in from OpenF1's provisional classification can still change.
  const races = useMemo(() => {
    const p = results.data?.provisional;
    const provisional = new Set([p?.raceName, ...(p?.earlier ?? [])]);
    return (results.data?.races ?? []).filter((r) => r.Results?.length && !provisional.has(r.raceName));
  }, [results.data]);
  const qualiByRound = useMemo(() => new Map((quali.data ?? []).map((q) => [q.round, q])), [quali.data]);
  const scores = useMemo(
    () => races.filter((r) => saved[r.round]).map((r) => ({ round: Number(r.round), score: scorePicks(saved[r.round], actualFor(r, qualiByRound.get(r.round))) })),
    [races, saved, qualiByRound],
  );
  const owned = useMemo(() => collection(scores), [scores]);
  const all = useMemo(() => Object.values(snapshots[snapshots.length - 1]?.cards ?? {}).sort((a, b) => a.pos - b.pos), [snapshots]);

  if (error || results.error) return <ErrorBox error={error ?? results.error} what="the season's results" />;
  const ready = !isLoading && !qualifyingLoading && !results.isLoading;
  const points = scores.reduce((s, x) => s + x.score.points, 0);
  const next = races.find((r) => !saved[r.round]);
  const shown = viewing != null ? races.find((r) => Number(r.round) === viewing) : undefined;

  const submit = (race: RaceWithResults) => {
    const s = { ...saved, [race.round]: draft };
    try { localStorage.setItem(key(year), JSON.stringify(s)); } catch { /* not remembered, still playable */ }
    setSaved(s);
    setDraft(EMPTY);
    setViewing(Number(race.round));
  };
  const reset = () => {
    if (!window.confirm(`Start the ${year} replay again? Your picks and collection for ${year} on this device will be cleared.`)) return;
    try { localStorage.removeItem(key(year)); } catch { /* nothing saved */ }
    setSaved({});
    setViewing(null);
  };

  return (
    <div className="hl">
      <div className="hl-top">
        <label className="muted" style={{ fontSize: 13 }}>Season{' '}
          <select value={season} onChange={(e) => setSeason(e.target.value)} aria-label="Season to replay">
            <option value="current">{season === 'current' && year ? year : 'Latest season'}</option>
            {[...GUESS_SEASONS].reverse().map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        {ready && (
          <dl className="dg-stats" style={{ margin: 0 }}>
            <div><dt>Cards</dt><dd>{owned.size}/{all.length}</dd></div>
            <div><dt>Points</dt><dd>{points}</dd></div>
            <div><dt>Races</dt><dd>{scores.length}/{races.length}</dd></div>
          </dl>
        )}
      </div>

      {!ready ? <Loading rows={8} /> : !races.length ? <Empty>No official results for this season yet.</Empty> : shown && saved[shown.round] ? (
        <RaceResult race={shown} picks={saved[shown.round]} score={scorePicks(saved[shown.round], actualFor(shown, qualiByRound.get(shown.round)))} pole={actualFor(shown, qualiByRound.get(shown.round)).pole} snapshots={snapshots} photos={photos}
          onNext={() => setViewing(null)} last={!next} />
      ) : next ? (
        <PickForm race={next} entrants={(next.Results ?? []).map((r) => r.Driver)} draft={draft} setDraft={setDraft} onSubmit={() => submit(next)} total={races.length} />
      ) : (
        <div className="sb-after">
          <p className="dg-verdict">Replay finished: {points} of {races.length * MAX_POINTS} points, {owned.size} of {all.length} cards.</p>
          <button className="btn" type="button" onClick={reset}>Start this season again</button>
        </div>
      )}

      {ready && races.length > 0 && (
        <section aria-labelledby="col-h">
          <h2 className="kicker" id="col-h" style={{ marginBottom: 10 }}>Your collection · {owned.size} of {all.length}{[...owned.values()].some((o) => o.gold) ? ` · ${[...owned.values()].filter((o) => o.gold).length} gold` : ''}</h2>
          <div className="cl-grid">
            {all.map((c) => <Tile key={c.driverId} card={c} owned={owned.get(c.driverId)} photo={photos[c.driverId]?.url} />)}
          </div>
          {scores.length > 0 && next && <button className="btn" type="button" style={{ marginTop: 14 }} onClick={reset}>Start this season again</button>}
        </section>
      )}
    </div>
  );
}

function PickForm({ race, entrants, draft, setDraft, onSubmit, total }: {
  race: RaceWithResults; entrants: { driverId: string; givenName: string; familyName: string }[]; draft: Picks; setDraft: (p: Picks) => void; onSubmit: () => void; total: number;
}) {
  // Alphabetical, so the list gives nothing away about the result.
  const sorted = [...entrants].sort((a, b) => a.familyName.localeCompare(b.familyName));
  const select = (label: string, value: string, onChange: (v: string) => void, taken: string[] = []) => (
    <label className="cl-pick">
      <span className="kicker">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Pick a driver…</option>
        {sorted.map((d) => <option key={d.driverId} value={d.driverId} disabled={taken.includes(d.driverId) && d.driverId !== value}>{d.familyName}, {d.givenName}</option>)}
      </select>
    </label>
  );
  const setPlace = (i: number) => (v: string) => { const podium = [...draft.podium] as Picks['podium']; podium[i] = v; setDraft({ ...draft, podium }); };
  return (
    <form className="sb-pick" onSubmit={(e) => { e.preventDefault(); if (validPicks(draft)) onSubmit(); }}>
      <h2 className="hl-q">Round {race.round} of {total}: {race.raceName}</h2>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>The result stays hidden until you send your picks. Get a driver on pole or on the podium to win their card; the exact podium turns the winner's card gold.</p>
      <div className="cl-picks">
        {select('Pole position', draft.pole, (v) => setDraft({ ...draft, pole: v }))}
        {select('Winner', draft.podium[0], setPlace(0), draft.podium)}
        {select('Second', draft.podium[1], setPlace(1), draft.podium)}
        {select('Third', draft.podium[2], setPlace(2), draft.podium)}
      </div>
      <button className="btn primary" type="submit" disabled={!validPicks(draft)}>Send picks</button>
    </form>
  );
}

function RaceResult({ race, picks, score, pole, snapshots, photos, onNext, last }: {
  race: RaceWithResults; picks: Picks; score: Score; pole: string | null; snapshots: ReturnType<typeof useDriverCards>['snapshots']; photos: ReturnType<typeof useDriverPhotos>; onNext: () => void; last: boolean;
}) {
  const at = pick(snapshots, Number(race.round));
  const name = (id: string) => { const c = at.last?.cards[id]; return c ? `${c.given} ${c.family}` : id; };
  const actual = actualFor(race, undefined).podium;
  const mark = (x: 'exact' | 'podium' | 'miss') => (x === 'exact' ? '✓' : x === 'podium' ? '≈' : '✗');
  return (
    <div className="sb-after" role="status">
      <h2 className="hl-q">{shortRace(race.raceName)}: {score.points} points</h2>
      <ul className="cl-lines">
        <li>{score.pole ? '✓' : '✗'} Pole: you picked {name(picks.pole)}, it was {pole ? name(pole) : 'not known'}.</li>
        {picks.podium.map((id, i) => <li key={i}>{mark(score.places[i])} P{i + 1}: you picked {name(id)}, it was {actual[i] ? name(actual[i]) : 'no one classified'}.</li>)}
      </ul>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>✓ right place · ≈ on the podium, other place · ✗ missed</p>
      {score.unlocked.length ? <p className="dg-verdict">{score.gold ? `Exact podium: ${name(score.gold)}'s card is now gold.` : `Cards won: ${score.unlocked.map(name).join(', ')}.`}</p> : <p className="dg-verdict">No cards this time.</p>}
      {score.unlocked.length > 0 && (
        <div className="sb-cards">
          {score.unlocked.slice(0, 4).map((id) => at.last?.cards[id] && <DriverCard key={id} card={at.last.cards[id] as CardData} trend={at.trend(id)} ratingTrend={at.ratingTrend(id)} photo={photos[id]} />)}
        </div>
      )}
      <button className="btn primary" type="button" onClick={onNext} autoFocus>{last ? 'See the summary' : 'Next race'}</button>
    </div>
  );
}

function Tile({ card, owned, photo }: { card: CardData; owned?: { round: number; gold: boolean }; photo?: string }) {
  return (
    <div className={`hl-card cl-tile${owned ? '' : ' cl-locked'}${owned?.gold ? ' cl-gold' : ''}`} style={{ '--tc': owned ? teamColour(card.teamId || card.team) : 'var(--line-strong)' } as CSSProperties}
      aria-label={owned ? `${card.given} ${card.family}, won in round ${owned.round}${owned.gold ? ', gold' : ''}` : `${card.given} ${card.family}, not collected yet`}>
      <span className="hl-photo">{owned && photo ? <img src={photo} alt="" loading="lazy" decoding="async" /> : <b>{owned ? card.code : '?'}</b>}</span>
      <span className="hl-name"><small>{card.given}</small>{card.family}</span>
      <span className="hl-team">{owned ? `${owned.gold ? 'Gold · ' : ''}Round ${owned.round}` : 'Not yet'}</span>
    </div>
  );
}
