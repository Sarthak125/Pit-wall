import { DailyGuess } from '../components/DailyGuess';
import { Footer } from '../components/Shell';

/** Game prototypes. Not linked from the navigation: reached only at #/play while they are being play-tested. */
export function Play() {
  return (
    <>
      <section className="card" aria-labelledby="play">
        <div className="card-head">
          <h1 className="h2" id="play">Daily driver</h1>
          <span className="pill" style={{ background: 'var(--inset)', border: '1px solid var(--line-strong)' }}>Prototype</span>
        </div>
        <p className="muted" style={{ marginTop: 6 }}>
          Guess today's mystery driver from their real stats for one season, 2022 to 2025. Each wrong guess or skip shows another clue. Stats from Jolpica-F1.
        </p>
        <DailyGuess />
      </section>
      <Footer />
    </>
  );
}
