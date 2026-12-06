import { useMemo, useState } from 'react';
import { useDriverPhotos } from '../api/photos';
import { useDriverCards } from '../hooks/useDriverCards';
import { GUESS_SEASONS } from '../lib/dailyGuess';
import { pick, statFigure } from '../lib/driverCards';
import { BATTLE_STATS, computerPick, deal, MAX_ROUNDS, newBattle, play, winnerOf, type Battle } from '../lib/statBattle';
import { DriverCard } from './DriverCard';
import { Empty, ErrorBox, Loading } from './States';

/** You against the computer: top cards meet, the picker chooses a stat, the better real figure takes both cards. */
export function StatBattle() {
  const [season, setSeason] = useState<string>(GUESS_SEASONS[GUESS_SEASONS.length - 1]);
  const { snapshots, isLoading, qualifyingLoading, error } = useDriverCards(season);
  const photos = useDriverPhotos();
  const history = useMemo(() => pick(snapshots), [snapshots]);
  const cards = useMemo(() => Object.values(history.last?.cards ?? {}), [history.last]);
  const start = () => { const hands = deal(cards, Math.random); return hands ? newBattle(hands) : null; };
  const [battle, setBattle] = useState<Battle | null>(start);
  const [showing, setShowing] = useState(false);

  // A new season (or its cards arriving) deals a new game.
  const [forCards, setForCards] = useState(cards);
  if (forCards !== cards) {
    setForCards(cards);
    setBattle(start());
    setShowing(false);
  }

  if (error) return <ErrorBox error={error} what={`the ${season} driver cards`} />;
  const ready = !isLoading && !qualifyingLoading;
  const card = (c: Battle['you'][number]) => <DriverCard card={c} trend={history.trend(c.driverId)} ratingTrend={history.ratingTrend(c.driverId)} photo={photos[c.driverId]} />;
  const go = (k: number) => { if (battle) { setBattle(play(battle, k)); setShowing(true); } };
  const over = battle ? winnerOf(battle) : null;
  const last = battle?.last;

  return (
    <div className="hl">
      <div className="hl-top">
        <label className="muted" style={{ fontSize: 13 }}>Season{' '}
          <select value={season} onChange={(e) => setSeason(e.target.value)} aria-label="Season for the cards">
            {GUESS_SEASONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        {battle && (
          <dl className="dg-stats" style={{ margin: 0 }}>
            <div><dt>You</dt><dd>{battle.you.length}</dd></div>
            <div><dt>Computer</dt><dd>{battle.cpu.length}</dd></div>
            <div><dt>Round</dt><dd>{Math.min(battle.round + (showing ? 0 : 1), MAX_ROUNDS)}/{MAX_ROUNDS}</dd></div>
          </dl>
        )}
      </div>

      {!ready ? <Loading rows={8} /> : !battle ? <Empty>Not enough {season} drivers to deal two hands.</Empty> : showing && last ? (
        <>
          <div className="sb-after" role="status">
            <p className="dg-verdict">
              {BATTLE_STATS[last.stat].label}, picked by {last.picker === 'you' ? 'you' : 'the computer'}: {statFigure(last.stat, last.yours)} against {statFigure(last.stat, last.theirs)}.{' '}
              {last.result === 1 ? 'You win both cards.' : last.result === -1 ? 'The computer wins both cards.' : 'A tie: each keeps their own card.'}
            </p>
            {over ? (
              <>
                <p className="dg-verdict">{over === 'you' ? 'You win the game' : over === 'cpu' ? 'The computer wins the game' : 'The game is a draw'}, {battle.you.length} cards to {battle.cpu.length}.</p>
                <button className="btn primary" type="button" onClick={() => { setBattle(start()); setShowing(false); }}>Play again</button>
              </>
            ) : (
              <button className="btn primary" type="button" onClick={() => setShowing(false)} autoFocus>Next round</button>
            )}
          </div>
          <div className="sb-cards">
            <figure><figcaption className="kicker">Your card</figcaption>{card(last.yours)}</figure>
            <figure><figcaption className="kicker">Computer's card</figcaption>{card(last.theirs)}</figure>
          </div>
        </>
      ) : (
        <>
          {battle.picker === 'you' ? (
            <div className="sb-pick">
              <h2 className="hl-q">Pick a stat from your card</h2>
              <div className="sb-stats">
                {BATTLE_STATS.map((s, k) => (
                  <button key={s.label} type="button" className="btn" onClick={() => go(k)} disabled={s.value(battle.you[0]) == null}>
                    {s.label} <span className="sb-fig">{statFigure(k, battle.you[0])}</span>
                  </button>
                ))}
              </div>
              <p className="muted" style={{ fontSize: 12, margin: 0 }}>Lower is better for qualifying and race finish (average positions). The better real figure wins.</p>
            </div>
          ) : (
            <div className="sb-pick">
              <h2 className="hl-q">The computer picks this round</h2>
              <button className="btn primary" type="button" onClick={() => go(computerPick(battle.cpu[0], Math.random))} autoFocus>See its pick</button>
            </div>
          )}
          <div className="sb-cards">
            <figure><figcaption className="kicker">Your card</figcaption>{card(battle.you[0])}</figure>
            <figure><figcaption className="kicker">Computer's card</figcaption><div className="dg-mystery" aria-label="Hidden until the stat is picked"><span>?</span><small>{season}</small></div></figure>
          </div>
        </>
      )}
    </div>
  );
}
