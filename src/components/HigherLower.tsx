import { useMemo, useState, type CSSProperties } from 'react';
import { useDriverPhotos } from '../api/photos';
import { useDriverCards } from '../hooks/useDriverCards';
import { GUESS_SEASONS } from '../lib/dailyGuess';
import type { CardData } from '../lib/driverCards';
import { makeRound, winner, type Round } from '../lib/higherLower';
import { teamColour } from '../lib/teams';
import { Empty, ErrorBox, Loading } from './States';

const BEST = 'pitwall:higher-lower-best';
const readBest = () => Number(localStorage.getItem(BEST)) || 0;

/** Two drivers, one real stat: tap the better one. Keeps going until a wrong answer; the best run is kept on the device. */
export function HigherLower() {
  const [season, setSeason] = useState<string>(GUESS_SEASONS[GUESS_SEASONS.length - 1]);
  const { snapshots, isLoading, qualifyingLoading, error } = useDriverCards(season);
  const photos = useDriverPhotos();
  const cards = useMemo(() => Object.values(snapshots[snapshots.length - 1]?.cards ?? {}), [snapshots]);
  const [round, setRound] = useState<Round | null>(() => makeRound(cards, Math.random));
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(readBest);

  // A new season (or its cards arriving) starts a new run.
  const [forCards, setForCards] = useState(cards);
  if (forCards !== cards) {
    setForCards(cards);
    setRound(makeRound(cards, Math.random));
    setPicked(null);
    setScore(0);
  }

  if (error) return <ErrorBox error={error} what={`the ${season} driver cards`} />;
  const ready = !isLoading && !qualifyingLoading;
  const right = round && picked ? picked === winner(round) : null;

  const choose = (id: string) => {
    if (!round || picked) return;
    setPicked(id);
    if (id === winner(round)) {
      const s = score + 1;
      setScore(s);
      if (s > best) { setBest(s); try { localStorage.setItem(BEST, String(s)); } catch { /* not remembered, still playable */ } }
    }
  };
  const next = () => {
    if (right === false) setScore(0);
    setRound(makeRound(cards, Math.random, round ? [round.q.key] : []));
    setPicked(null);
  };

  return (
    <div className="hl">
      <div className="hl-top">
        <label className="muted" style={{ fontSize: 13 }}>Season{' '}
          <select value={season} onChange={(e) => setSeason(e.target.value)} aria-label="Season for the questions">
            {GUESS_SEASONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <dl className="dg-stats" style={{ margin: 0 }}>
          <div><dt>Run</dt><dd>{score}</dd></div>
          <div><dt>Best</dt><dd>{best}</dd></div>
        </dl>
      </div>

      {!ready ? <Loading rows={6} /> : !round ? <Empty>Not enough {season} drivers to play with.</Empty> : (
        <>
          <h2 className="hl-q">{round.q.ask(season)}</h2>
          <div className="hl-pair">
            {[round.a, round.b].map((c) => (
              <Choice key={c.driverId} card={c} photo={photos[c.driverId]?.url} onPick={() => choose(c.driverId)} disabled={!!picked}
                reveal={picked ? round.q.show(c) : null} state={!picked ? '' : c.driverId === winner(round) ? 'hl-better' : c.driverId === picked ? 'hl-wrong' : ''} />
            ))}
          </div>
          {picked && (
            <div className="hl-after" role="status">
              <p className="dg-verdict">{right ? 'Right.' : `Not this time. Your run ended at ${score}.`}</p>
              <button className="btn primary" type="button" onClick={next} autoFocus>{right ? 'Next' : 'Play again'}</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Choice({ card, photo, onPick, disabled, reveal, state }: { card: CardData; photo?: string; onPick: () => void; disabled: boolean; reveal: string | null; state: string }) {
  return (
    <button type="button" className={`hl-card ${state}`} style={{ '--tc': teamColour(card.teamId || card.team) } as CSSProperties} onClick={onPick} disabled={disabled}
      aria-label={reveal ? `${card.given} ${card.family}: ${reveal}` : `${card.given} ${card.family}, ${card.team}`}>
      <span className="hl-photo">{photo ? <img src={photo} alt="" loading="lazy" decoding="async" /> : <b>{card.code}</b>}</span>
      <span className="hl-name"><small>{card.given}</small>{card.family}</span>
      <span className="hl-team">{card.team} · #{card.number}</span>
      <span className="hl-value">{reveal ?? '?'}</span>
    </button>
  );
}
