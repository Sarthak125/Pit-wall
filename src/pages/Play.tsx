import { useState } from 'react';
import { Collect } from '../components/Collect';
import { DailyGuess } from '../components/DailyGuess';
import { HigherLower } from '../components/HigherLower';
import { StatBattle } from '../components/StatBattle';
import { Footer } from '../components/Shell';

const GAMES = {
  daily: { name: 'Daily driver', about: "Guess today's mystery driver from their real stats for one season, 2022 to 2025. Each wrong guess or skip shows another clue." },
  hl: { name: 'Higher or lower', about: 'Two drivers, one real stat from their season. Tap the one with the better figure, and see how long a run you can make.' },
  battle: { name: 'Stat battle', about: 'You and the computer get six driver cards each. Each round the top cards meet: pick a stat, and the better real figure wins both cards.' },
  collect: { name: 'Collect', about: 'Replay a season: predict each race with the result hidden, and win the cards of the drivers you get right. Picks stay on this device.' },
} as const;

/** Game prototypes. Not linked from the navigation: reached only at #/play while they are being play-tested. */
export function Play() {
  const [game, setGame] = useState<keyof typeof GAMES>('daily');
  return (
    <>
      <section className="card" aria-labelledby="play">
        <div className="card-head">
          <h1 className="h2" id="play">Games</h1>
          <span className="pill" style={{ background: 'var(--inset)', border: '1px solid var(--line-strong)' }}>Prototype</span>
          <div className="tabs" role="tablist" aria-label="Game" style={{ marginBottom: 0, marginLeft: 'auto' }}>
            {(Object.keys(GAMES) as (keyof typeof GAMES)[]).map((k) => (
              <button key={k} role="tab" className="tab" aria-selected={game === k} onClick={() => setGame(k)}>{GAMES[k].name}</button>
            ))}
          </div>
        </div>
        <p className="muted" style={{ marginTop: 6 }}>{GAMES[game].about} Stats from Jolpica-F1.</p>
        {game === 'daily' ? <DailyGuess /> : game === 'hl' ? <HigherLower /> : game === 'battle' ? <StatBattle /> : <Collect />}
      </section>
      <Footer />
    </>
  );
}
