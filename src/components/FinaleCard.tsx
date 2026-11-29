import type { ConstructorStanding, DriverStanding, Race } from '../api/jolpica';
import { finale } from '../lib/finale';
import { stillToPlay } from '../lib/standingsInsights';

/**
 * Dashboard, final weekend only: how the title can still be decided, while it is open. Shows nothing on other
 * weekends or once a title is settled (the champions banner takes over then).
 */
export function FinaleCard({ schedule, drivers, teams, doneRound }: { schedule: Race[]; drivers: DriverStanding[]; teams: ConstructorStanding[]; doneRound: number }) {
  const left = stillToPlay(schedule, doneRound);
  if (left.races !== 1 || !drivers.length) return null;
  const last = left.next[0];
  const sprint = !!last.Sprint;
  const f = finale(drivers.map((d) => ({ id: d.Driver.driverId, name: d.Driver.familyName, points: Number(d.points) })), sprint);
  const sortedTeams = [...teams].sort((a, b) => Number(b.points) - Number(a.points));
  const teamGap = sortedTeams.length > 1 ? Number(sortedTeams[0].points) - Number(sortedTeams[1].points) : null;
  const teamOpen = teamGap != null && teamGap <= left.teamMax;
  if (!f && !teamOpen) return null;
  const race = last.raceName.replace(/ Grand Prix$/, ' GP');

  return (
    <section className="card finale" aria-labelledby="finale-h">
      <div className="card-head">
        <h2 className="h2" id="finale-h">Season finale: {race} decides it</h2>
        <span className="muted">One round left{sprint ? ', with a sprint' : ''}. Up to {left.driverMax} points for a driver, {left.teamMax} for a team.</span>
      </div>
      {f && (
        <div className="finale-body">
          <ol className="finale-who" aria-label="Who can still be champion">
            {f.contenders.map((c, i) => (
              <li key={c.id}>
                <b>{c.name}</b>
                <span className="mono">{c.points} pts</span>
                <span className="muted">{i === 0 ? 'Leader' : `${c.behind} behind`}</span>
              </li>
            ))}
          </ol>
          <ul className="finale-lines">
            {f.lines.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </div>
      )}
      <p className="hint" style={{ margin: '10px 0 0' }}>
        {teamOpen
          ? `Constructors' title: still open, ${sortedTeams[0].Constructor.name} lead ${sortedTeams[1].Constructor.name} by ${teamGap} points.`
          : sortedTeams.length ? `Constructors' title: settled, ${sortedTeams[0].Constructor.name} cannot be caught.` : ''}{' '}
        A tie on points goes to whoever has more wins. Positions here are for the Grand Prix{sprint ? ' and the same place in the sprint' : ''}; other combinations can also be enough.
      </p>
    </section>
  );
}
