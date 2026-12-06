import { useMemo, useState } from 'react';
import { useDriverPhotos } from '../api/photos';
import { useDriverCards } from '../hooks/useDriverCards';
import { useNow } from '../hooks/usePoll';
import { pick } from '../lib/driverCards';
import { addResult, answerFor, cluesFor, dayNumber, MAX_CLUES, NO_STATS, outcome, seasonFor, shareText, type GameState, type Guess, type GuessStats } from '../lib/dailyGuess';
import { DriverCard } from './DriverCard';
import { Empty, ErrorBox, Loading } from './States';

const SAVED = 'pitwall:daily-driver';

interface Saved {
  game: GameState;
  stats: GuessStats;
}

function load(day: number): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as Partial<Saved> | null;
    const stats = { ...NO_STATS, ...(s?.stats ?? {}) };
    const g = s?.game;
    const fresh = g && g.day === day && Array.isArray(g.guesses) && g.guesses.every((x) => x === null || typeof x === 'string');
    return { game: fresh ? { day, guesses: g.guesses.slice(0, MAX_CLUES) } : { day, guesses: [] }, stats };
  } catch {
    return { game: { day, guesses: [] }, stats: NO_STATS };
  }
}

function save(s: Saved) {
  try {
    localStorage.setItem(SAVED, JSON.stringify(s));
  } catch {
    // Private mode or full storage: the game still works, it just isn't remembered.
  }
}

/** Today's mystery driver: clues from one season's real card, a guess list, and a spoiler-free result to share. */
export function DailyGuess() {
  const day = dayNumber(useNow(60_000));
  const season = seasonFor(day);
  const { snapshots, isLoading, qualifyingLoading, error } = useDriverCards(season);
  const photos = useDriverPhotos();
  const history = useMemo(() => pick(snapshots), [snapshots]);
  const cards = useMemo(() => Object.values(history.last?.cards ?? {}), [history.last]);
  const answer = useMemo(() => answerFor(day, cards), [day, cards]);
  const [saved, setSaved] = useState(() => load(day));
  const [choice, setChoice] = useState('');
  const [shared, setShared] = useState('');

  // A new UTC day while the page is open starts the new puzzle.
  const state = saved.game.day === day ? saved : load(day);
  const guesses = state.game.guesses;

  if (error) return <ErrorBox error={error} what={`the ${season} driver cards`} />;
  // Wait for qualifying as well, so a clue never changes in the middle of a game.
  if (isLoading || qualifyingLoading) return <Loading rows={8} />;
  if (!answer) return <Empty>No mystery driver today: the {season} cards could not be built.</Empty>;

  const clues = cluesFor(answer, season);
  const result = outcome(guesses, answer.driverId);
  const shown = result === 'playing' ? Math.min(guesses.length + 1, MAX_CLUES) : MAX_CLUES;
  const byId = new Map(cards.map((c) => [c.driverId, c]));
  const options = cards.filter((c) => !guesses.includes(c.driverId)).sort((a, b) => a.family.localeCompare(b.family));

  const play = (g: Guess) => {
    const next = [...guesses, g];
    const done = outcome(next, answer.driverId);
    const stats = done === 'playing' ? state.stats : addResult(state.stats, day, done === 'won');
    const s = { game: { day, guesses: next }, stats };
    save(s);
    setSaved(s);
    setChoice('');
  };

  const share = async () => {
    const text = shareText(day, guesses, answer.driverId, `${location.origin}${location.pathname}#/play`);
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setShared('Copied. Paste it anywhere.'); }
    } catch (e) {
      // Closing the share sheet is not a failure.
      if ((e as Error)?.name !== 'AbortError') setShared('Could not share. Try again.');
    }
  };

  const { stats } = state;
  return (
    <div className="dg">
      <div className="dg-card">
        {result === 'playing' ? (
          <div className="dg-mystery" aria-hidden="true"><span>?</span><small>{season}</small></div>
        ) : (
          <DriverCard card={answer} trend={history.trend(answer.driverId)} ratingTrend={history.ratingTrend(answer.driverId)} photo={photos[answer.driverId]} />
        )}
      </div>

      <div className="dg-play">
        <h2 className="kicker">Clues · {shown} of {MAX_CLUES}</h2>
        <ol className="dg-clues">
          {clues.slice(0, shown).map((c, i) => <li key={i} className={i === shown - 1 && result === 'playing' ? 'dg-new' : ''}>{c}</li>)}
        </ol>

        {result === 'playing' ? (
          <form className="dg-form" onSubmit={(e) => { e.preventDefault(); if (choice) play(choice); }}>
            <label htmlFor="dg-pick" className="muted" style={{ fontSize: 12 }}>Your guess, from the {season} drivers</label>
            <select id="dg-pick" value={choice} onChange={(e) => setChoice(e.target.value)}>
              <option value="">Pick a driver…</option>
              {options.map((c) => <option key={c.driverId} value={c.driverId}>{c.family}, {c.given}</option>)}
            </select>
            <div className="dg-buttons">
              <button className="btn primary" type="submit" disabled={!choice}>Guess</button>
              <button className="btn" type="button" onClick={() => play(null)}>{guesses.length + 1 >= MAX_CLUES ? 'Give up' : 'Next clue'}</button>
            </div>
          </form>
        ) : (
          <div className="dg-result" role="status">
            <p className="dg-verdict">{result === 'won' ? `Got it with ${guesses.length} ${guesses.length === 1 ? 'clue' : 'clues'}.` : 'Out of clues.'} It was {answer.given} {answer.family}, {season}.</p>
            <button className="btn primary" type="button" onClick={() => void share()}>Share result</button>
            {shared && <span className="muted" style={{ fontSize: 12, marginLeft: 10 }}>{shared}</span>}
            <p className="muted" style={{ fontSize: 13 }}>A new driver at midnight UTC.</p>
          </div>
        )}

        {guesses.some((g) => g !== null) && (
          <ul className="dg-tried" aria-label="Your guesses">
            {guesses.map((g, i) => g && <li key={i} className={g === answer.driverId ? 'dg-right' : ''}>{g === answer.driverId ? '✓' : '✗'} {byId.get(g)?.given} {byId.get(g)?.family}</li>)}
          </ul>
        )}

        <dl className="dg-stats">
          <div><dt>Played</dt><dd>{stats.played}</dd></div>
          <div><dt>Won</dt><dd>{stats.played ? Math.round((stats.won / stats.played) * 100) : 0}%</dd></div>
          <div><dt>Streak</dt><dd>{stats.streak}</dd></div>
          <div><dt>Best</dt><dd>{stats.best}</dd></div>
        </dl>
      </div>
    </div>
  );
}
