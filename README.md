# Pit Wall: F1 dashboard

[![Latest release](https://img.shields.io/github/v/release/Sarthak125/Pit-wall?label=release)](https://github.com/Sarthak125/Pit-wall/releases/latest) [![Deploy](https://github.com/Sarthak125/Pit-wall/actions/workflows/deploy.yml/badge.svg)](https://github.com/Sarthak125/Pit-wall/actions/workflows/deploy.yml)

An installable web app (PWA) for Formula 1: live timing with a moving track map, FIA race control messages in plain English, team radio, standings, a calendar, race and circuit pages, driver and team pages, and a personal page for your favourite driver and team. One codebase runs in a laptop browser and installs on an Android tablet or phone like an app.

**Live site:** https://sarthak125.github.io/Pit-wall/

Unofficial fan project. Not affiliated with Formula 1, the FIA or any team.

## Features

- **Live Timing:** timing tower with gaps, sectors and mini-sectors, tyres and pit stops; pit stop predictions (where a car would rejoin) and live championship standings; a track map with flags and sector leaders; the qualifying knockout view, with the cut-off times and pole (projected before each part) and the 107% time; tyre strategy, positions and gap charts; track and air temperature through the session; every driver's best sectors ranked, with ideal laps; team radio; and every FIA message explained. During live sessions it reads Formula 1's own free timing feed.
- **Dashboard:** the next or current session, your favourite driver and team, the title fight and the weekend forecast; on the final weekend, a season finale card says who can still be champion and what each contender needs.
- **Standings:** both championships with movement since the last race, ties explained, and what is still to play for.
- **Calendar:** race-week board, timeline, month, week and upcoming views, session reminders and calendar files.
- **Race and circuit pages:** results, race story, lap time and speed trace comparisons, race pace and tyre wear, pit stops, circuit history and weather.
- **Drivers:** driver and team cards with ratings, Team of the weekend, card sharing as images, a compare view, and a page for every driver and team.
- **Favourites:** a driver and a team followed across the app, with live alerts.
- **Phone notifications:** session reminders, results and messages from Pit Wall on your lock screen, even when the app is closed (optional, no account needed).
- **Watching later:** a TV delay to match your stream and a spoiler-free mode.
- **Optional sign-in** by email link or Google, to keep your favourites, alerts, theme and reminders the same on every device, with super admin, admin and user roles. Admins get a site notice for everyone, feature switches, a feedback inbox, a usage overview, a data health check and an activity log.
- Works offline once opened, in dark and light themes, and is checked for accessibility (WCAG 2.1 AA) on every deploy.

The full list, page by page, is in [docs/FEATURES.md](docs/FEATURES.md). What changed in each version is in the [changelog](CHANGELOG.md). Settings, About shows the version and build you are running. Releases are published when a set of changes is ready, not on every deploy.

## Use it

Open the [live site](https://sarthak125.github.io/Pit-wall/) in any modern browser.

### On an Android tablet or phone

Open the live site above in Chrome, tap the three-dot menu, then **Install app** (or **Add to Home screen**). Pit Wall then opens from the home screen, full screen like a normal app.

Or install the **Android app**: on the How to use page, tap **Download for Android** (or open https://sarthak125.github.io/Pit-wall/pit-wall.apk), open the file and allow installs from your browser when asked. It is a Trusted Web Activity: a 1 MB app (Android 7 or newer) that opens this site full screen in Chrome, so it always has the latest version. It is not on the Play Store. How it is built, signed and updated is in [`android/README.md`](android/README.md).

Installing needs the site to be served over **HTTPS**, which GitHub Pages does. For a quick test without hosting, run `npm run dev` on the laptop and open `http://<laptop-ip>:3030` on the tablet or phone while both are on the same Wi-Fi. That works in the browser, but Android will not install it as an app over plain HTTP.

## Run it locally

Needs [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open the address it prints (http://localhost:3030). Tests, deploying and the project layout are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Data sources

Formula 1 has no public official API. Pit Wall uses free community and public sources: [OpenF1](https://openf1.org), Formula 1's live timing feed, [Jolpica-F1](https://github.com/jolpica/jolpica-f1), [Open-Meteo](https://open-meteo.com) and [MET Norway](https://api.met.no/) for weather, [MultiViewer](https://multiviewer.app) for circuit layouts, and [Wikipedia](https://en.wikipedia.org) for biographies and freely licensed photos. What each is used for, their limits and terms, and the copies Pit Wall keeps on its own site are in [docs/DATA.md](docs/DATA.md).

## Documentation

| Document | What is in it |
| --- | --- |
| [docs/FEATURES.md](docs/FEATURES.md) | Every page and feature in detail |
| [CHANGELOG.md](CHANGELOG.md) | Release history: what changed in each version, newest first (also on the [releases page](https://github.com/Sarthak125/Pit-wall/releases)) |
| [docs/DATA.md](docs/DATA.md) | Data sources, Pit Wall's own data copies, request limits and loading |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Running locally, tests, deploying, project layout |
| [docs/SIGN-IN.md](docs/SIGN-IN.md) | Setting up optional sign-in (Supabase) and the roles |
| [docs/NOTIFICATIONS.md](docs/NOTIFICATIONS.md) | Phone notifications: what they send and how to set them up |
| [docs/DESIGN.md](docs/DESIGN.md) | The design canvas and its boards |
| [android/README.md](android/README.md) | Building, signing and updating the Android app |

## Help

The in-app **How to use** page (the ? button at the top) explains every page, and ends with a **Send feedback** form for bugs and ideas.

## Licence

Pit Wall's code is open source under the [MIT License](LICENSE). That covers the code only:

- The data shown comes from the sources above, each under its own terms (see [docs/DATA.md](docs/DATA.md)). Jolpica-F1's and OpenF1's data is under CC BY-NC-SA 4.0, so it may only be used non-commercially.
- The self-hosted fonts in `public/fonts` keep their own licence, the SIL Open Font License ([OFL.txt](public/fonts/OFL.txt)).
