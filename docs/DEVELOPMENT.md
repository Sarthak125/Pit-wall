# Development

Running Pit Wall locally, the tests, deploying and the project layout. Back to the [README](../README.md).

## Run on your laptop

Needs [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open the address it prints (http://localhost:3030).

## Tests

```bash
npm test
```

```bash
npm run build
```

```bash
npm run test:e2e
```

- **Unit tests** (Vitest, `tests/unit`): merging F1 feed updates, lap time parsing, turning a real feed snapshot into the timing tower, long-run pace, qualifying knockouts, calendar files, OpenF1's live windows, the request limiter, the cache (shared requests, keeping past results, dropping the oldest entries when storage is full), the race story, the lap time comparison, telemetry and race pace calculations, the file names of the Jolpica and OpenF1 copies and the OpenF1 backup across several missing weekends, the age of the data copy, driver card ratings, overall rating and the compare table, team cards and Team of the weekend, the copy job itself (run against a stand-in Jolpica), pit stop ranking and team summaries, the qualifying gap between team-mates, title what-if scenarios, and the Calendar's helpers (next race, countdown, month and week layout, overnight sessions, finish labels and the season wrap-up), and when session reminders go off. Also the account sync rules (which settings follow an account, how a new device merges with the saved copy), the admin helpers and feature switches, and the push sender (reminder timing and choices, result wording with spoiler-free mode, sending once, dropping expired devices; run against a fake database) and the service worker's notification handler.
- **Browser tests** (Playwright, `tests/e2e`): every page at laptop and phone width with no errors and no sideways scrolling; the finished race (gaps, positions chart, pit stops, tyre strategy), qualifying knockouts, practice long runs, spoiler-free mode, the calendar download, Live Timing on a stand-in F1 feed during a live race, the feed dropping and reconnecting, the race story, the lap time comparison, picking the light theme, moving between pages showing only the new page, fastest laps compared, race pace, the Wikipedia cards, a page showing saved data within seconds when Jolpica is slow, and pages loading from Pit Wall's own copy with Jolpica down, the Calendar's board, timeline, Month, Week and Upcoming views, overnight tags, your driver's result, the season wrap-up and a session reminder going off, and the axe accessibility check of every page in both themes. Sign-in, sync, sign out, delete account and roles (super admin, admin, user, the limit of 5 admins) run against a stand-in for Supabase answered by the test itself (`tests/e2e/account.spec.ts`); the test build points at `https://pitwall-test.supabase.co`, which is never contacted.
- The browser tests use recorded API responses from the 2026 Las Vegas weekend (`tests/fixtures`) and a fixed clock, so they do not depend on OpenF1, Jolpica, MultiViewer or Open-Meteo being up or within their limits. If an app change needs data the recordings do not have, the test fails rather than calling the real service; record again in that case, or add the missing response as a file (the standings after round 20, `tests/fixtures/r20-*.json`, were added this way).
- The first time, install the browser with `npx playwright install chromium`.
- **Off-season check** (`tests/manual/offseason.cjs`, not part of the automatic tests): fakes the date and Jolpica's answers for four stages between seasons (season over, next calendar out, new season with no races, new season with no calendar) and reports what the Dashboard, Standings, Calendar, season review and Settings show, with screenshots. Run it against a local build:

```bash
npx vite preview --port 4173
```

```bash
node tests/manual/offseason.cjs offseason-check http://localhost:4173/
```

- **Live check** (`tests/live/check-live.cjs`, not part of the automatic tests): run during a real session to check the live site. It opens Live Timing at laptop and phone size for a minute and reports whether Formula 1's feed connects and sends data, the feed status pill, the timing tower filling in and updating, the Dashboard's LIVE banner, sideways scrolling and errors, with screenshots:

```bash
node tests/live/check-live.cjs https://sarthak125.github.io/Pit-wall/ live-check
```

## Deploy

The build is a static site in `dist/`:

```bash
npm run build
```

- **GitHub Pages:** in the repository go to Settings, Pages, and set Source to **GitHub Actions**. The workflow in `.github/workflows/deploy.yml` runs on every push to `main`: the unit tests, the browser tests (split into four quarters on separate machines) and the site build with the data copies all run at the same time, and the site is published only when all of them pass; if any test fails, nothing is published and the live site stays as it was. Each test machine runs four tests at a time, since most of a test is spent waiting on the app's paced requests rather than the processor. A deploy takes under 3 minutes from push to live (measured on 27 Nov 2026: 2 minutes 37 seconds, with the slowest test quarter at about 2 minutes, down from about 10 minutes when everything ran one after another). A run that has a lot of OpenF1 data to copy for the first time can take 15 minutes or more, because the copy job is allowed up to 14 minutes. Scheduled runs skip the tests. The site is served at `https://<user>.github.io/<repo>/` (for this repository, https://sarthak125.github.io/Pit-wall/). The workflow builds with the repository's name as the path, so renaming the repository moves the site to the new address on the next deploy and the old address stops working.
- **Netlify, Vercel or Cloudflare Pages:** build command `npm run build`, output folder `dist`.
- **Android app:** the APK in `public/pit-wall.apk` deploys with the site. The file that lets it open without an address bar (`/.well-known/assetlinks.json`) lives in the separate [`Sarthak125.github.io`](https://github.com/Sarthak125/sarthak125.github.io) repository, which serves https://sarthak125.github.io/ and forwards the home page to Pit Wall. Building and signing new versions: [`android/README.md`](../android/README.md).

## Releases

Pit Wall uses version numbers ([Semantic Versioning](https://semver.org/spec/v2.0.0.html)) and keeps its release history in [CHANGELOG.md](../CHANGELOG.md), in the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format. For an app:

- **Major** (2.0.0): something people rely on breaks or goes, such as a removed page or settings that no longer carry over.
- **Minor** (1.1.0): new features or visible improvements.
- **Patch** (1.0.1): fixes and wording in the app, and behind-the-scenes changes.

Deploying and releasing are separate:

1. **Deploy** (every change, as often as needed): the change is described under **[Unreleased]** in `CHANGELOG.md` (Added, Changed, Fixed or Removed) and goes live. No version number or release.
2. **Release** (only when the owner asks, for example "release it"): **[Unreleased]** becomes a numbered, dated section (for example `## [1.1.0] - 2026-12-01`), with the number chosen from the biggest change it contains; `version` in `package.json` is set to match and the compare links at the bottom of the changelog are updated. That is deployed like any other change.
3. After a deploy passes, the **Release** workflow (`.github/workflows/release.yml`, running `scripts/release.mjs`) publishes every numbered changelog version that has no tag yet: a tag (`v1.1.0`) and a GitHub release with that section as its notes, on the [releases page](https://github.com/Sarthak125/Pit-wall/releases). Each tag points at the last commit on `main` that had that version in `package.json`. Deploys without a new version publish nothing. The same workflow deletes branches that are fully merged into `main` (never `main` itself or an unmerged branch), and can be started by hand from the Actions tab.

Settings, About shows the version the app was built from (`__APP_VERSION__`, from `package.json`) and the build code (`__APP_BUILD__`, the commit it was built from), both set in `vite.config.ts`, with a link to the changelog.

## Claude Code settings

`.claude/settings.json` allows `git push origin --delete <branch>` without a prompt. Cloud sessions cannot delete branches or publish releases themselves, so the Release workflow does both after each deploy (see [Releases](#releases)). A branch that has not been merged into `main` is only deleted when the owner asks.

## Project layout

```
src/api/         OpenF1, Jolpica, MultiViewer (circuits) and Open-Meteo (weather) clients, Formula 1 live timing
                 feed client (f1live), rate limiter, cache, site notice and feature switches (notice, switches)
src/hooks/       Polling, live timing, season data and favourites hooks
src/lib/         Race story (raceStory), lap time comparison (lapCompare), telemetry and race pace (telemetry, racePace), copy file names (mirrorKey), theme, title decisions (titles), season review figures (seasonReview), FIA message classifier and plain-English wording, driver stats, alerts, formatting, team colours,
                 calendar files (ics), long runs, temperature trend and best sectors (sessionExtras), season finale (finale),
                 settings, account sign-in and sync (account, syncDoc, cloudConfig, supabaseClient), phone notifications (push), team cards (teamCards), card images (shareCard), routing, track geometry, sector lines, lap-by-lap positions, app updates, OpenF1 live
                 windows (openf1Window), F1 feed to app data adapter (f1adapter)
src/pages/       Dashboard, Live Timing, Favourites (My Driver, My Team), Standings, Calendar, Race results, Drivers, Settings, How to use (Help), Season review, Admin
src/components/  App shell, charts, live track map, live championship, gap chart, dashboard extras, circuit overview and outline, weekend weather,
                 position chart, live driver and team views, team radio cards, FIA messages, strips, alerts, update
                 banner, champions banner, feed status, tyre strategy, long-run pace, rain watch, add to calendar, spoiler cover,
                 TV delay picker, race story, lap time comparison, fastest laps compared, race pace, Wikipedia cards, slow-server note, loading and error states
public/fonts/    The app's fonts (Barlow Condensed, Inter, JetBrains Mono; Latin and Latin Extended), served from the site
                 itself instead of Google Fonts; licence in OFL.txt, @font-face rules in src/fonts.css
scripts/         Data copy jobs (mirror-jolpica.mjs, mirror-openf1.mjs, mirror-photos.mjs) and the copy freshness check (check-copy.mjs), run by the deploy workflow every 3 hours
supabase/        Database setup (migrations, run once each in the SQL Editor): profiles with row rules (0001), roles (0002), admin
                 tools (0003), activity log, feedback and switches (0004), phone notifications (0005) and their schedule
                 (0006); the push Edge Function (functions/push), pasted into Supabase (docs/NOTIFICATIONS.md)
android/         Android app (Trusted Web Activity) project, generator, Digital Asset Links file and build notes
tests/           Unit tests (unit), browser tests (e2e), recorded API responses and feed snapshot (fixtures), and the
                 live session check (live) and off-season check (manual)
```
