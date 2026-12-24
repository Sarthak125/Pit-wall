import { useEffect, type ReactNode } from 'react';
import { useSchedule } from '../hooks/useSeason';
import { useSpoilers } from '../hooks/useSpoilers';
import { setSpoilerGuard } from '../lib/alerts';
import { activeWindow, getBlocked, setLiveWindows } from '../lib/openf1Window';
import { openf1 } from '../api/openf1';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { href, useRouteParam, type Route } from '../lib/router';
import { getSettings, updateSettings, useSettings } from '../lib/settings';
import { raceStart } from '../lib/format';
import { useNow } from '../hooks/usePoll';
import { AccountMenu } from './AccountMenu';
import { useAccount } from '../lib/account';
import { CalendarIcon, DashIcon, GearIcon, HelmetIcon, HelpIcon, RefreshIcon, StarIcon, TimerIcon, TrophyIcon } from './Icons';

const NAV: { route: Route; label: string; short?: string; icon: () => ReactNode }[] = [
  { route: 'dashboard', label: 'Dashboard', short: 'Home', icon: DashIcon },
  { route: 'live', label: 'Live Timing', short: 'Live', icon: TimerIcon },
  { route: 'driver', label: 'Favourites', short: 'Faves', icon: () => <StarIcon size={20} /> },
  { route: 'standings', label: 'Standings', icon: TrophyIcon },
  { route: 'calendar', label: 'Calendar', icon: CalendarIcon },
  { route: 'drivers', label: 'Drivers', icon: HelmetIcon },
];

export function Shell({ route, live, children }: { route: Route; live: boolean; children: ReactNode }) {
  const { season, favoriteDriver, favoriteTeam } = useSettings();
  const param = useRouteParam();
  // A driver page for someone other than the favourite belongs under Drivers.
  // Pages for drivers or teams other than the favourites belong under Drivers or Standings.
  const active: Route =
    route === 'driver' && param && param !== favoriteDriver
      ? 'drivers'
      : route === 'team' && param && param !== favoriteTeam
        ? 'standings'
        : route === 'team'
          ? 'driver'
          : route === 'race'
            ? 'calendar'
            : route;
  // Spoiler-free mode silences alerts about the weekend it hides.
  const spoilers = useSpoilers();
  useEffect(() => setSpoilerGuard(spoilers.on), [spoilers.on]);
  // The current calendar tells the OpenF1 client when a live session's window is open (see lib/openf1Window).
  const calendar = useSchedule('current');
  useEffect(() => {
    setLiveWindows(calendar.data ?? []);
    // Inside a live window without a token, check OpenF1 straight away (it answers fast now), so the "paused"
    // notice shows without waiting for slower requests that started before the calendar was known.
    if (!getSettings().openf1Token.trim() && activeWindow() && !getBlocked()) openf1('sessions', { meeting_key: 'latest' }).catch(() => undefined);
  }, [calendar.data]);
  const qc = useQueryClient();
  const fetching = useIsFetching();
  // The year "current" stands for comes from the calendar itself: around New Year it can differ from today's year.
  const account = useAccount();
  const isAdmin = account.status === 'signed-in' && account.role !== 'user';
  const now = useNow(60_000);
  const year = Number(calendar.data?.[0]?.season) || new Date(now).getFullYear();
  // Once the current season's last race has started, offer next season too as soon as Jolpica has its calendar (it can
  // have it weeks before it moves "current" on). Same query as the Dashboard's countdown, so no extra request there.
  const lastStart = calendar.data?.length ? raceStart(calendar.data[calendar.data.length - 1])?.getTime() : undefined;
  const following = useSchedule(String(year + 1), lastStart !== undefined && lastStart < now);
  const next = following.data?.length ? String(year + 1) : null;
  // On the narrowest phones "2026 (current)" does not fit beside the logo and buttons, so the labels get shorter.
  const tiny = window.matchMedia?.('(max-width: 340px)').matches;
  const seasons = [...(next ? [next] : []), 'current', ...Array.from({ length: 4 }, (_, i) => String(year - 1 - i))];
  // Someone who picked next season early follows "current" once Jolpica moves on to it.
  useEffect(() => {
    if (calendar.data?.length && season === String(year)) updateSettings({ season: 'current' });
  }, [calendar.data, season, year]);

  return (
    <>
      <header className="topbar">
        <a className="brand" href={href('dashboard')} aria-label="Pit Wall home">
          <span className="brand-mark" />
          <span className="brand-name">PIT WALL</span>
        </a>
        <nav className="topnav" aria-label="Main">
          {NAV.map((n) => (
            <a key={n.route} href={href(n.route)} aria-current={active === n.route ? 'page' : undefined} aria-label={n.route === 'live' && live ? `${n.label}, live now` : n.label}>
              {n.route === 'driver' && <span className="fav-star"><StarIcon filled size={14} /></span>}
              {n.label}
              {n.route === 'live' && live && <span className="live-dot on" />}
            </a>
          ))}
          {isAdmin && (
            <a href={href('admin')} aria-current={route === 'admin' ? 'page' : undefined}>
              Admin
            </a>
          )}
        </nav>
        <div className={`topbar-tools${account.status === 'signed-in' ? ' signed-in' : ''}`}>
          <label className="field">
            <span className="field-label">Season</span>
            <select className="select" aria-label="Season" value={season} onChange={(e) => updateSettings({ season: e.target.value })}>
              {seasons.map((s) => (
                <option key={s} value={s}>
                  {s === 'current' ? `${year} ${tiny ? 'now' : '(current)'}` : s === next ? `${s} ${tiny ? 'next' : '(next)'}` : s}
                </option>
              ))}
            </select>
          </label>
          <button
            className="icon-btn"
            aria-label="Refresh data"
            title={fetching ? 'Refreshing' : 'Refresh data'}
            onClick={() => qc.invalidateQueries()}
          >
            <RefreshIcon />
          </button>
          <a className="icon-btn help-btn" href={href('help')} aria-label="How to use Pit Wall" title="How to use Pit Wall" aria-current={route === 'help' ? 'page' : undefined}>
            <HelpIcon />
          </a>
          <a className="icon-btn settings-btn" href={href('settings')} aria-label="Settings" aria-current={route === 'settings' ? 'page' : undefined}>
            <GearIcon />
          </a>
          <AccountMenu />
        </div>
      </header>

      <main className="main">{children}</main>

      <nav className="bottomnav" aria-label="Main">
        {NAV.map((n) => (
          <a key={n.route} href={href(n.route)} aria-current={active === n.route ? 'page' : undefined} aria-label={n.route === 'live' && live ? `${n.label}, live now` : n.label}>
            <n.icon />
            <span className="bn-label">
              <span className={n.short ? 'bn-long' : undefined}>{n.label}</span>
              {n.short && <span className="bn-short" aria-hidden="true">{n.short}</span>}
              {n.route === 'live' && live ? ' ●' : ''}
            </span>
          </a>
        ))}
      </nav>
    </>
  );
}

/** The "unofficial" sentences are Formula 1's own wording for fan sites (formula1.com, Guidelines, "Internet"): keep them as they are. */
export function Footer() {
  return (
    <footer className="footer">
      Data: <a href="https://openf1.org" target="_blank" rel="noreferrer">OpenF1</a> (live timing) and{' '}
      <a href="https://github.com/jolpica/jolpica-f1" target="_blank" rel="noreferrer">Jolpica-F1</a> (results and standings). Times
      are in your local time zone. This website is unofficial and is not associated in any way with the
      Formula 1 companies. F1, FORMULA ONE, FORMULA 1, FIA FORMULA ONE WORLD CHAMPIONSHIP, GRAND PRIX and related marks are trade marks
      of Formula One Licensing B.V. <a href={href('help')}>How to use Pit Wall</a>
    </footer>
  );
}
