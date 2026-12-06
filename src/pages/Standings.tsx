import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getConstructorStandingsAt, getDriverStandingsAt } from '../api/jolpica';
import { countback, fewStarts, finishCounts, groups, movement, placeName, stillToPlay, type Entry } from '../lib/standingsInsights';
import { SeasonPitStops } from '../components/PitStops';
import { OffseasonNote } from '../components/OffseasonNote';
import { ChampionTag } from '../components/Champions';
import { titleDecisions } from '../lib/titles';
import { ProvisionalNote } from '../components/ProvisionalNote';
import { SpoilerCover } from '../components/SpoilerCover';
import { useSpoilers } from '../hooks/useSpoilers';
import type React from 'react';
import { Empty, ErrorBox, Loading } from '../components/States';
import { Footer } from '../components/Shell';
import { useConstructorStandings, useDriverStandings, useResults, useSchedule } from '../hooks/useSeason';
import { useSettings } from '../lib/settings';
import { teamColour } from '../lib/teams';
import { StarIcon } from '../components/Icons';
import { useFavourite, useFavouriteTeam } from '../hooks/useFavourite';
import { FlagIcon } from '../components/Icons';
import { rowProps } from '../lib/rowStyle';
import { setFavoriteTeam } from '../lib/settings';
import { driverHref, href, teamHref } from '../lib/router';

export function Standings() {
  const { season } = useSettings();
  const drivers = useDriverStandings(season);
  const spoilers = useSpoilers();
  const hidden = season === 'current' && spoilers.standingsHidden;
  const teams = useConstructorStandings(season);
  const fav = useFavourite();
  const favTeam = useFavouriteTeam();
  const results = useResults(season);
  const [showPits, setShowPits] = useState(false);
  // The calendar of the season the results are from (last season's before a new season's first race).
  const schedule = useSchedule(results.data?.offseason?.shown ?? season);
  const titles = schedule.data && results.data ? titleDecisions(schedule.data, results.data.races, results.data.sprints) : null;
  const doneRound = (results.data?.races ?? []).reduce((m, r) => (r.Results?.length ? Math.max(m, Number(r.round)) : m), 0);
  // The round the tables are from: Jolpica can be a round behind the results (which may include provisional ones).
  const standRound = drivers.data?.round || doneRound;
  const leader = Number(drivers.data?.standings[0]?.points ?? 0);
  const teamLeader = Number(teams.data?.standings[0]?.points ?? 0);

  // Movement: the official tables after the round before, compared with now.
  const year = drivers.data?.offseason?.shown ?? drivers.data?.season ?? '';
  const prev = useQuery({
    queryKey: ['standings-before', year, standRound - 1],
    enabled: !!year && standRound > 1 && !hidden,
    staleTime: 60 * 60_000,
    queryFn: async () => {
      const [d, c] = await Promise.all([getDriverStandingsAt(year, standRound - 1), getConstructorStandingsAt(year, standRound - 1)]);
      return { drivers: d.standings, teams: c.standings };
    },
  });
  const driverEntries: Entry[] = (drivers.data?.standings ?? []).map((d, i) => ({ id: d.Driver.driverId, name: d.Driver.familyName, points: Number(d.points), pos: Number(d.position ?? i + 1) }));
  const teamEntries: Entry[] = (teams.data?.standings ?? []).map((t, i) => ({ id: t.Constructor.constructorId, name: t.Constructor.name, points: Number(t.points), pos: Number(t.position ?? i + 1) }));
  const driverMoves = prev.data ? movement(driverEntries, prev.data.drivers.map((d, i) => ({ id: d.Driver.driverId, name: d.Driver.familyName, points: Number(d.points), pos: Number(d.position ?? i + 1) }))) : null;
  const teamMoves = prev.data ? movement(teamEntries, prev.data.teams.map((t, i) => ({ id: t.Constructor.constructorId, name: t.Constructor.name, points: Number(t.points), pos: Number(t.position ?? i + 1) }))) : null;
  // Ties: the reason one is listed above the other, from Grand Prix finishes.
  const driverCounts = results.data ? finishCounts(results.data.races, 'driver') : null;
  const teamCounts = results.data ? finishCounts(results.data.races, 'team') : null;
  const ties = (list: Entry[], counts: Map<string, number[]> | null) =>
    list.slice(1).flatMap((e, i) => (e.points > 0 && e.points === list[i].points ? [{ above: list[i], below: e, why: counts ? countback(counts, list[i].id, e.id) : null }] : []));
  const driverTies = ties(driverEntries, driverCounts);
  const teamTies = ties(teamEntries, teamCounts);
  const few = results.data ? fewStarts(results.data.races) : new Map<string, [number, number]>();
  const tiedBelow = new Set([...driverTies, ...teamTies].map((t) => t.below.id));
  const left = schedule.data && !drivers.data?.offseason ? stillToPlay(schedule.data, standRound) : null;

  return (
    <>
      <div className="row top">
        <section className="card w3" aria-labelledby="d">
          <div className="card-head">
            <h1 className="h2" id="d">Drivers' Championship</h1>
            {!hidden && <ProvisionalNote data={drivers.data} />}
            <OffseasonNote data={drivers.data} />
            {/* Hidden until the results load (and before a season's first round), but holding its place so the header does not rewrap and move the link. */}
            <span className="muted" style={results.data && standRound ? undefined : { visibility: 'hidden' }} aria-hidden={results.data && standRound ? undefined : true}>After round {results.data && standRound ? standRound : '00'}</span>
            <a className="link" href={href('review')}>Season review →</a>
          </div>
          {hidden ? <SpoilerCover what="The standings" /> : drivers.error ? <ErrorBox error={drivers.error} what="driver standings" /> : drivers.isLoading ? <Loading rows={12} minHeight="100vh" /> : !drivers.data?.standings.length ? <Empty>No standings yet.</Empty> : (
            <div className="scroll-x">
              <table className="tbl standings-drivers">
                <thead>
                  <tr>
                    <th>Pos</th>
                    <th>Driver</th>
                    <th className="hide-sm">Team</th>
                    <th className="r hide-sm">Wins</th>
                    <th className="r">Gap</th>
                    <th className="r">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {drivers.data.standings.map((d, i) => {
                    const team = d.Constructors[d.Constructors.length - 1];
                    return (
                      <tr key={d.Driver.driverId} {...rowProps(d.Driver.code, fav?.code, favTeam)}>
                        <td className="mono muted"><span className="pos-cell">{d.position ?? d.positionText}<Move m={driverMoves?.get(d.Driver.driverId)} round={standRound} /></span></td>
                        <td className="wrap">
                          <div className="who">
                            <span className="team-bar" style={{ background: teamColour(team?.constructorId ?? team?.name) }} />
                            {d.Driver.code ? (
                              <a className="name-link" href={driverHref(d.Driver.code)}>{d.Driver.givenName} {d.Driver.familyName}</a>
                            ) : (
                              <span style={{ fontWeight: 600 }}>{d.Driver.givenName} {d.Driver.familyName}</span>
                            )}
                            {fav?.code === d.Driver.code && <span className="fav-star" role="img" aria-label="Favourite"><StarIcon filled size={14} /></span>}
                            {titles?.driver?.id === d.Driver.driverId && <ChampionTag decision={titles.driver} />}
                            <span className="faint mono hide-sm" style={{ fontSize: 12 }}>{d.Driver.permanentNumber}</span>
                            {few.has(d.Driver.driverId) && (
                              <span className="starts-tag" title={`Started ${few.get(d.Driver.driverId)![0]} of the ${few.get(d.Driver.driverId)![1]} Grands Prix held this season`}>
                                {few.get(d.Driver.driverId)![0]} of {few.get(d.Driver.driverId)![1]} races
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="muted hide-sm wrap">{d.Constructors.map((c) => c.name).join(' / ')}</td>
                        <td className="r mono hide-sm">{d.wins}</td>
                        <td className="r mono muted">{i === 0 ? 'Leader' : `-${leader - Number(d.points)}`}{tiedBelow.has(d.Driver.driverId) && <span className="mv-pts">level</span>}</td>
                        <td className="r mono" style={{ fontWeight: 600 }}>{d.points}<Scored m={driverMoves?.get(d.Driver.driverId)} round={standRound} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <TieNotes ties={driverTies} />
            </div>
          )}
        </section>

        <div className="col w2">
        <section className="card" aria-labelledby="c">
          <div className="card-head">
            <h2 className="h2" id="c">Constructors' Championship</h2>
            {!hidden && <ProvisionalNote data={teams.data} />}
            <OffseasonNote data={teams.data} />
            <span className="muted" style={{ fontSize: 12 }}>Tap the flag to pick your team</span>
          </div>
          {hidden ? <SpoilerCover what="The standings" compact /> : teams.error ? <ErrorBox error={teams.error} what="constructor standings" /> : teams.isLoading ? <Loading rows={10} /> : !teams.data?.standings.length ? <Empty>No standings yet.</Empty> : (
            <div className="scroll-x">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Team</th>
                  <th className="r">Wins</th>
                  <th className="r">Gap</th>
                  <th className="r">Points</th>
                  <th><span className="sr-only">Favourite</span></th>
                </tr>
              </thead>
              <tbody>
                {teams.data.standings.map((t, i) => (
                  <tr key={t.Constructor.constructorId} className={favTeam?.id === t.Constructor.constructorId ? 'team' : undefined} style={{ '--team': teamColour(t.Constructor.constructorId) } as React.CSSProperties}>
                    <td className="mono muted"><span className="pos-cell">{t.position ?? t.positionText}<Move m={teamMoves?.get(t.Constructor.constructorId)} round={standRound} /></span></td>
                    <td className="wrap">
                      <div className="who">
                        <span className="team-bar" style={{ background: teamColour(t.Constructor.constructorId) }} />
                        <a className="name-link" href={teamHref(t.Constructor.constructorId)}>{t.Constructor.name}</a>
                        {titles?.team?.id === t.Constructor.constructorId && <ChampionTag decision={titles.team} />}
                      </div>
                    </td>
                    <td className="r mono">{t.wins}</td>
                    <td className="r mono muted">{i === 0 ? 'Leader' : `-${teamLeader - Number(t.points)}`}{tiedBelow.has(t.Constructor.constructorId) && <span className="mv-pts">level</span>}</td>
                    <td className="r mono" style={{ fontWeight: 600 }}>{t.points}<Scored m={teamMoves?.get(t.Constructor.constructorId)} round={standRound} /></td>
                    <td style={{ padding: '4px 8px', width: 52 }}>
                      <button
                        className="flag-btn"
                        aria-pressed={favTeam?.id === t.Constructor.constructorId}
                        aria-label={favTeam?.id === t.Constructor.constructorId ? `Remove ${t.Constructor.name} as your team` : `Make ${t.Constructor.name} your team`}
                        onClick={() => setFavoriteTeam(t.Constructor.constructorId, t.Constructor.name)}
                      >
                        <FlagIcon filled={favTeam?.id === t.Constructor.constructorId} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <TieNotes ties={teamTies} />
            </div>
          )}
        </section>
        {!hidden && left && left.races > 0 && driverEntries.length > 0 && (
          <StillToPlayPanel left={left} drivers={driverEntries} teams={teamEntries} favDriver={drivers.data?.standings.find((d) => d.Driver.code === fav?.code)?.Driver.driverId} favTeam={favTeam?.id} champion={titles?.driver?.id} championTeam={titles?.team?.id} />
        )}
        </div>
      </div>
      {!hidden && results.data && Number(results.data.races.find((r) => r.Results?.length)?.season ?? 0) >= 2023 && (
        <section className="card" aria-labelledby="season-pits">
          <div className="card-head">
            <h2 className="h2" id="season-pits">Pit stops by team</h2>
          </div>
          {showPits ? <SeasonPitStops races={results.data.races} /> : (
            <>
              <p className="muted" style={{ marginTop: 0 }}>Each team's typical and fastest stop this season. It reads every race's pit data, so it loads when you ask for it.</p>
              <button className="btn" onClick={() => setShowPits(true)}>Show pit stops by team</button>
            </>
          )}
        </section>
      )}
      <Footer />
    </>
  );
}

type Moved = { change: number; scored: number } | undefined;

/** Places gained or lost since the previous round. */
function Move({ m, round }: { m: Moved; round: number }) {
  if (!m || m.change === 0) return null;
  const up = m.change > 0;
  const n = Math.abs(m.change);
  return (
    <span className={`mv ${up ? 'up' : 'down'}`} title={`${up ? 'Up' : 'Down'} ${n} place${n === 1 ? '' : 's'} since round ${round - 1}`}>
      <span aria-hidden="true">{up ? '▲' : '▼'}{n}</span>
      <span className="sr-only">{up ? 'up' : 'down'} {n}</span>
    </span>
  );
}

/** Points scored in the latest round. */
function Scored({ m, round }: { m: Moved; round: number }) {
  if (!m || m.scored <= 0) return null;
  return <span className="mv-pts" title={`Points scored in round ${round}`}>+{m.scored}</span>;
}

type Tie = { above: Entry; below: Entry; why: ReturnType<typeof countback> };

/** Why entries level on points are in this order. */
function TieNotes({ ties }: { ties: Tie[] }) {
  if (!ties.length) return null;
  return (
    <ul className="tie-notes">
      {ties.map((t) => (
        <li key={t.below.id}>
          <b>{t.above.name}</b> and <b>{t.below.name}</b> are level on {t.above.points} point{t.above.points === 1 ? '' : 's'}.{' '}
          {t.why
            ? `${t.above.name} is ahead on countback: more ${placeName(t.why.place, 2)} in Grand Prix results (${t.why.ahead} to ${t.why.behind}).`
            : 'Their order follows the official standings.'}
        </li>
      ))}
    </ul>
  );
}

/** With the season nearly done: which places are settled and which can still change. */
function StillToPlayPanel({ left, drivers, teams, favDriver, favTeam, champion, championTeam }: { left: ReturnType<typeof stillToPlay>; drivers: Entry[]; teams: Entry[]; favDriver?: string; favTeam?: string; champion?: string; championTeam?: string }) {
  const nextName = left.next[0]?.raceName;
  const what = `${left.races} race${left.races === 1 ? '' : 's'}${left.sprints ? ` and ${left.sprints} sprint${left.sprints === 1 ? '' : 's'}` : ''}`;
  return (
    <section className="card" aria-labelledby="still">
      <div className="card-head">
        <h2 className="h2 sm" id="still">Still to play for</h2>
      </div>
      <p className="muted" style={{ margin: '0 0 12px' }}>
        {what} left{left.races === 1 && nextName ? `: the ${nextName}` : ''}. Up to <b className="mono">{left.driverMax}</b> points per driver and <b className="mono">{left.teamMax}</b> per team.
      </p>
      <GroupList title="Drivers" groups={groups(drivers, left.driverMax)} fav={favDriver} champion={champion} />
      <GroupList title="Constructors" groups={groups(teams, left.teamMax)} fav={favTeam} champion={championTeam} />
      <p className="faint" style={{ fontSize: 12, margin: '10px 0 0' }}>
        A group's order can still change; nobody outside it can reach it, so a place on its own is secured. Assumes 25 points for a Grand Prix win and 8 for a sprint win. Places level on points are decided on countback.
      </p>
    </section>
  );
}

function GroupList({ title, groups: list, fav, champion }: { title: string; groups: ReturnType<typeof groups>; fav?: string; champion?: string }) {
  const shown = list.filter((g) => g.from <= 10);
  return (
    <div className="still-block">
      <h3 className="still-h">{title}</h3>
      <ul className="still-list">
        {shown.map((g) => {
          const one = g.members.length === 1;
          const spread = g.members[0].points - g.members[g.members.length - 1].points;
          const to = Math.min(g.to, 10);
          return (
            <li key={g.from} className={one ? 'settled' : 'open'}>
              <span className="still-pos mono">{one ? `P${g.from}` : `P${g.from}–${to}${g.to > 10 ? '+' : ''}`}</span>
              <span className="still-who">
                {g.members.filter((m) => m.pos <= 10).map((m, i) => (
                  <span key={m.id}>
                    {i > 0 && ', '}
                    <span className={m.id === fav ? 'still-fav' : undefined}>{m.name}</span> <span className="faint mono">{m.points}</span>
                  </span>
                ))}
                {g.to > 10 && <span className="faint"> and more</span>}
              </span>
              <span className={`still-tag ${one ? 'done' : 'live'}`}>{one ? (g.members[0].id === champion ? 'Champion' : 'Secured') : g.to > 10 ? 'Open' : `${spread} pts apart`}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
