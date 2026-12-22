import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getQualifying } from '../api/jolpica';
import { useConstructorStandings, useResults } from '../hooks/useSeason';
import { ratingTier, shortRace } from '../lib/driverCards';
import { TEAM_STAT_LABELS, teamCardSnapshots, teamStatFigure, type TeamCardData, type TeamSnapshot } from '../lib/teamCards';
import { teamColour } from '../lib/teams';
import { teamCar, type TeamCar } from '../lib/teamCars';
import { BackChart, ShareButton } from './DriverCard';
import { turnHint } from '../lib/format';
import { useDriverPhotos, type DriverPhoto } from '../api/photos';
import { Empty, ErrorBox, Loading } from './States';

const TIER = { gold: 'dc-g', green: 'dc-gr', amber: 'dc-am', grey: 'dc-lo' } as const;

/** Team cards for a season, one snapshot per round run. */
function useTeamCards(season: string): { snapshots: TeamSnapshot[]; isLoading: boolean; error: unknown } {
  const results = useResults(season);
  const standings = useConstructorStandings(season);
  const quali = useQuery({ queryKey: ['quali-all', season], queryFn: () => getQualifying(season), staleTime: 15 * 60_000 });
  const snapshots = useMemo(() => {
    if (!results.data) return [];
    const official = new Map((standings.data?.standings ?? []).map((s) => [s.Constructor.constructorId, { pos: Number(s.position ?? s.positionText), points: Number(s.points) }]));
    return teamCardSnapshots(results.data.races, results.data.sprints, quali.data ?? [], official.size ? official : undefined);
  }, [results.data, quali.data, standings.data]);
  return { snapshots, isLoading: results.isLoading || standings.isLoading, error: results.error ?? standings.error };
}

/**
 * A team's card: overall rating, six stat ratings against the other teams (1 to 99, higher is better) with the real
 * figure under each, the drivers, and a back with the season's trend and the team's wins, podiums, poles and
 * retirements. Click, or use the turn button, to turn it over.
 */
export function TeamCard({ team, prev, trend, ratingTrend, photos = {}, car = null }: { team: TeamCardData; prev?: TeamCardData | null; trend: [number, number][]; ratingTrend: [number, number][]; photos?: Record<string, DriverPhoto>; car?: TeamCar | null }) {
  const [flipped, setFlipped] = useState(false);
  const flipRef = useRef<HTMLDivElement>(null);
  const colour = teamColour(team.teamId || team.name);
  const building = !team.ratings;
  const rarity = building ? 'dc-building' : team.pos === 1 ? 'dc-gold' : team.pos <= 3 ? 'dc-silver' : '';
  const rareLabel = building ? 'Building' : team.pos === 1 ? 'Leader' : team.pos <= 3 ? 'Top 3' : '';
  const move = team.overall != null && prev?.overall != null ? team.overall - prev.overall : 0;
  const turn = () => setFlipped((v) => !v);
  // The two regular drivers (most starts), higher scorer on the left, each with their photo.
  const pair = team.drivers.slice(0, 2).sort((a, b) => b.points - a.points);

  return (
    <div className="dc dc-teamcard">
      <div className="dc-tilt">
        <div ref={flipRef} className={`dc-flip${flipped ? ' dc-is-flipped' : ''}`} onClick={turn} data-testid="team-card">
          <div className={`dc-face dc-front ${rarity}`} style={{ '--tc': colour } as CSSProperties} aria-hidden={flipped} inert={flipped}>
            <div className="dc-poly dc-a" /><div className="dc-poly dc-b" /><div className="dc-poly dc-c" />
            <div className="dc-ghost">{team.pos}</div>
            <div className="dc-badge">
              {team.overall != null ? (
                <>
                  <div className="dc-ovr">
                    <b className={TIER[ratingTier(team.overall)]} role="img" aria-label={`Overall rating ${team.overall}`}>{team.overall}</b>{move !== 0 && <em className={`dc-ovr-move ${move > 0 ? 'dc-up' : 'dc-down'}`} title={`Overall rating ${move > 0 ? 'up' : 'down'} ${Math.abs(move)} since the previous round`}>{move > 0 ? '▲' : '▼'}{Math.abs(move)}</em>}<span>OVR</span>
                  </div>
                  <div className="dc-meta">P{team.pos} · {team.points} pts</div>
                </>
              ) : (
                <><div className="dc-pos">P{team.pos}</div><div className="dc-pts">{team.points} pts</div></>
              )}
              <div className="dc-rule" />
              <div className="dc-nat">{team.rounds} {team.rounds === 1 ? 'round' : 'rounds'}</div>
              {rareLabel && <div className="dc-rare">{rareLabel}</div>}
            </div>
            <div className="dc-photo dc-duo">
              {pair.map((d) => (
                <figure key={d.driverId}>
                  {photos[d.driverId] ? <img src={photos[d.driverId].url} alt="" loading="lazy" decoding="async" /> : <TeamSilhouette />}
                  <figcaption>{d.family}<small>{d.points} pts</small></figcaption>
                </figure>
              ))}
            </div>
            <div className="dc-name dc-team-name"><b>{team.name}</b><i /></div>
            {building ? (
              <div className="dc-building-note"><div className="dc-big">{team.rounds}<small> / 3</small></div><div>rounds. Ratings appear after the third.</div></div>
            ) : (
              <div className="dc-grid">
                {TEAM_STAT_LABELS.map((label, k) => {
                  const v = team.ratings ? team.ratings[k] : null;
                  const before = prev?.ratings?.[k];
                  const d = v != null && before != null ? v - before : 0;
                  return (
                    <div className="dc-cell" key={label}>
                      <b className={`dc-r ${TIER[ratingTier(v)]}`}>{v ?? '-'}</b>
                      <div className="dc-m">
                        <span className="dc-l">{label}</span>
                        <span className="dc-v"><span>{teamStatFigure(k, team)}</span>{d !== 0 && <em className={`dc-ar ${d > 0 ? 'dc-up' : 'dc-down'}`}>{d > 0 ? '▲' : '▼'}{Math.abs(d)}</em>}</span>
                        <i className="dc-bar"><u style={{ width: `${v ?? 0}%` }} /></i>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="dc-foot">
              <div className="dc-form"><i className={team.wins ? 'dc-w' : ''}>{team.wins} W</i><i className={team.podiums ? 'dc-p' : ''}>{team.podiums} PD</i><i>{team.poles} P</i></div>
              <button type="button" className="dc-turn" aria-label={`Turn ${team.name}'s card over`} onClick={(e) => { e.stopPropagation(); turn(); }}>↻</button>
            </div>
            <div className="dc-grain" /><div className="dc-foil" /><div className="dc-foil dc-edge" /><div className="dc-glare" /><div className="dc-sweep" /><div className="dc-ring" />
          </div>
          <div className="dc-face dc-back" style={{ '--tc': colour } as CSSProperties} aria-hidden={!flipped} inert={!flipped}>
            <div className="dc-grain" />
            <div className="dc-bk dc-bk-team">
              <h3>{team.name}</h3>
              <BackChart pos={trend} rating={ratingTrend} colour={colour} />
              <div className="dc-tiles">
                <div className="dc-tile"><b>{team.wins} W · {team.podiums} PD</b><span>Wins and podiums</span></div>
                <div className="dc-tile"><b>{team.poles} P · {team.dnfs} DNF</b><span>Poles and retirements</span></div>
                {/* One grid for all four tiles: a second grid's extra gap pushed the longest credit lines off the card. */}
                {car && <div className="dc-tile"><b>{car.car}</b><span>Car</span></div>}
                {car && <div className="dc-tile"><b>{car.engine}</b><span>Engine</span></div>}
              </div>
              <div>
                <h4>Drivers</h4>
                <div className="dc-duel">
                  {team.drivers.map((d) => <div className="dc-row dc-team-row" key={d.driverId}><b>{d.family}</b><span>{d.starts} {d.starts === 1 ? 'start' : 'starts'}</span><b>{d.points} pts</b></div>)}
                </div>
              </div>
              <div className="dc-credit">
                {pair.some((d) => photos[d.driverId]) && <>Photos: {pair.filter((d) => photos[d.driverId]).map((d, i) => <span key={d.driverId}>{i ? '; ' : ''}{d.family} by {photos[d.driverId].artist || 'unknown author'}, <a href={photos[d.driverId].page} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{photos[d.driverId].licence}</a></span>)}, via Wikimedia Commons. </>}
                Ratings compare the team with every team that has run at least 3 rounds. Pit Wall rating, not an official measure.{car ? ' Car and engine from formula1.com.' : ''}
              </div>
              <button type="button" className="dc-turn dc-turn-back" aria-label={`Turn ${team.name}'s card back over`} onClick={(e) => { e.stopPropagation(); turn(); }}>↻</button>
            </div>
            <div className="dc-ring" />
          </div>
        </div>
      </div>
    </div>
  );
}

function TeamSilhouette() {
  return (
    <svg className="dc-silhouette" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="50" cy="38" r="17" fill="rgba(255,255,255,.14)" />
      <path d="M10 100c2-26 18-36 40-36s38 10 40 36z" fill="rgba(255,255,255,.14)" />
    </svg>
  );
}

/** What the team ratings mean. */
export function TeamCardHowTo() {
  return (
    <details className="dc-howto-details">
      <summary>How team ratings work</summary>
      <dl>
        <dt>Points / round</dt><dd>Championship points (races and sprints) divided by rounds run.</dd>
        <dt>Qualifying</dt><dd>Average qualifying position of both cars.</dd>
        <dt>Race finish</dt><dd>Average finishing position when classified.</dd>
        <dt>Points finishes</dt><dd>Share of car starts finished in the top 10.</dd>
        <dt>Reliability</dt><dd>Share of car starts that were classified.</dd>
        <dt>Driver pairing</dt><dd>How evenly the two regular drivers score: highest when level. The figure is the points gap between them.</dd>
      </dl>
      <p>Each is a rating from 1 to 99 against the other teams (99 the best). The overall rating weights them 35%, 15%, 20%, 10%, 10% and 10%; the weights are Pit Wall's own choice, not an official measure.</p>
    </details>
  );
}

/** Every team's card, in championship order, after the latest round or a chosen one. */
export function TeamCardGrid({ season }: { season: string }): ReactNode {
  const { snapshots, isLoading, error } = useTeamCards(season);
  // The year the cards are from (last season's between seasons), for the car and engine names.
  const year = useResults(season).data?.races[0]?.season;
  const photos = useDriverPhotos();
  const [round, setRound] = useState<number | null>(null);
  const view = useMemo(() => {
    const at = round == null ? snapshots.length - 1 : snapshots.findIndex((s) => s.round === round);
    const end = at < 0 ? snapshots.length - 1 : at;
    const upTo = snapshots.slice(0, end + 1);
    return {
      last: snapshots[end],
      prev: end > 0 ? snapshots[end - 1] : null,
      trend: (id: string): [number, number][] => upTo.filter((s) => s.teams[id]).map((s) => [s.round, s.teams[id].pos]),
      ratingTrend: (id: string): [number, number][] => upTo.filter((s) => s.teams[id]?.overall != null).map((s) => [s.round, s.teams[id].overall as number]),
    };
  }, [snapshots, round]);
  if (error) return <ErrorBox error={error} what="team cards" />;
  if (isLoading) return <Loading rows={6} />;
  if (!view.last) return <Empty>Cards appear after the first race.</Empty>;
  const latest = snapshots[snapshots.length - 1].round;
  const teams = Object.values(view.last.teams).sort((a, b) => a.pos - b.pos);
  return (
    <>
      <div className="dc-toolbar">
        {snapshots.length > 1 && (
          <label>Cards after
            <select value={round ?? latest} onChange={(e) => setRound(Number(e.target.value) === latest ? null : Number(e.target.value))} aria-label="Show team cards after round">
              {[...snapshots].reverse().map((s) => <option key={s.round} value={s.round}>Round {s.round}{s.race ? `: ${shortRace(s.race)}` : ''}{s.round === latest ? ' (latest)' : ''}</option>)}
            </select>
          </label>
        )}
        <span className="muted" style={{ fontSize: 12 }}>After round {view.last.round}. {turnHint()}</span>
      </div>
      <TeamCardHowTo />
      <div className="dc-collection">
        {teams.map((t) => (
          <div className="dc-item" key={t.teamId}>
            <TeamCard team={t} prev={view.prev?.teams[t.teamId]} trend={view.trend(t.teamId)} ratingTrend={view.ratingTrend(t.teamId)} photos={photos} car={teamCar(year, t.teamId)} />
            <div className="dc-actions"><span className="muted">{t.drivers.slice(0, 2).map((d) => d.family).join(' and ')}</span><span className="dc-actions-r"><ShareButton name={t.name} /></span></div>
          </div>
        ))}
      </div>
    </>
  );
}
