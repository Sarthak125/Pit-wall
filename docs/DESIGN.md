# Design

The design canvas and what each board shows. Back to the [README](../README.md).

## Design

The screen designs live on a design canvas: [Pit Wall design canvas](https://claude.ai/artifact/UgpQJAyUaffXnHjuGgJke8). The canvas is private to its owner; others can open it only after it is shared from its Share menu. All boards use sample data with Max Verstappen as the favourite driver and Ferrari as the favourite team, and the boards link to each other through their menus. Driver, team and race names on the boards are links too, drawn with the same faint underline as in the app, and open the matching example board (one example driver, team and race).

| Page | Laptop board | Android tablet board (portrait) |
| --- | --- | --- |
| Dashboard (LIVE banner, next race, circuit map and facts, weekend forecast, last race, favourites, standings) | Dashboard (laptop) | Dashboard (Android tablet, portrait) |
| Live Timing (timing tower with mini-sectors, tyre history, DIFF, PIT NOW, speed and pedals; championship if it ended now; track map with sector top 3; team radio cards; FIA feed; track limits and investigations panels) | Live Timing (laptop), and Live Timing before the race starts (laptop) for the starting-grid view | Live Timing (Android tablet, portrait), and Live Timing: track map and team radio (Android tablet, portrait) for the screen further down |
| Live Timing during a live session without an OpenF1 token (timing from Formula 1's feed: note at the top, no SPEED or PEDALS columns, track map with flags and sector top 3 but no cars), and the "OpenF1 paused" notice shown if F1's feed is unavailable | Live Timing from F1's live feed (laptop), and OpenF1 paused during a live session (laptop) | Live Timing (phone) shows the feed note |
| Favourites: Driver tab | Favourites: Driver tab (laptop) | Favourites: Driver tab (Android tablet, portrait) |
| Favourites: Team tab | Favourites: Team tab and where the team appears | Favourites: Team tab (Android tablet, portrait) |
| Standings | Standings (laptop) | Standings (Android tablet, portrait) |
| Calendar: the race-week board and timeline, with the Month and Table tabs on their own boards | Calendar: race-week board and timeline (laptop), Calendar: Month tab (laptop), Calendar: Week and Upcoming views (laptop), Calendar: season wrap-up and your driver's result (laptop), Calendar: Table tab (laptop, sample data) | Calendar: board and timeline (Android tablet, portrait), Calendar: Month tab (Android tablet, portrait) |
| Race results (opened from Calendar), with the circuit overview, weekend weather and positions lap by lap | Race results (laptop) | Race results (Android tablet, portrait), and Race page: circuit, weather and positions (Android tablet, portrait) for the screen further down |
| Drivers (the card grid, with a profile link and favourite star under each card) | Drivers page: cards with a profile link and favourite star (laptop) | Drivers page: cards with a profile link and favourite star (Android tablet, portrait) |
| Driver page, any driver (opened from Drivers) | Driver page, any driver (laptop, real 2026 data) | Driver page, any driver (Android tablet, portrait, real 2026 data), and Drivers: Compare view (Android tablet, portrait) |
| Settings, including "Watching on TV or later" (TV delay and spoiler-free mode) | Settings (laptop) | Settings (Android tablet, portrait) |
| Live Timing: qualifying knockout view (Q1 to Q3 columns, drop zone and cut line, PART and CUT-OFF, OUT tags) with rain watch | Live Timing: qualifying knockout view, with rain watch (laptop) | Live Timing: qualifying (phone) |
| Live Timing: tyre strategy chart and the four feed status pills (live, quiet, reconnecting, offline) | Live Timing: tyre strategy and feed status (laptop) | |
| Live Timing: practice long-run pace | Live Timing: practice long-run pace (laptop) | |
| Spoiler-free mode (Standings before Reveal, and what stays hidden) | Spoiler-free mode: Standings before Reveal (laptop) | |
| How to use (getting started, race day, reading Live Timing, watching later, planning ahead, questions) | How to use Pit Wall (laptop) | How to use Pit Wall (phone) |

Every board's header has the **?** button that opens the How to use board, as in the app. The Dashboard board also shows the **Add to calendar** button and a compact rain watch, the Calendar board the **Add remaining races to calendar** button, and the live feed boards the feed status pill and TV delay picker.

There is also a "Favourite driver: where it appears" board that maps every place the favourite driver shows up in the app.

Newer boards, added as features arrived (laptop unless marked phone):

- **Race story and lap time comparison** (also phone), **Race pace and tyre wear, and fastest laps compared** (also phone), and **Pit stops** (also phone): the cards on race pages.
- **Light theme: Dashboard and the Appearance setting** (also phone): recaptured on 27 Nov 2026 from the live site after the contrast fixes, with the whole real Dashboard beside the Appearance card (the phone board's weather forecast card shows the weather service not answering at the time of capture).
- **Track maps:** sectors for upcoming races and for circuits without a MultiViewer layout.
- **About cards from Wikipedia:** driver, team and circuit summaries (the driver one has no photo of its own, since the card carries it; the photo placeholder remains only where a page shows a Commons photo). Also a phone board for the card layout. The driver card boards show the biography beside the card.
- **Live Timing: pick any earlier weekend:** the Weekend picker.
- **When a source is slow or down:** the yellow saved-data note and Pit Wall's own data copy.
- **Data copy status and alerts:** the Settings card in its three states, the OpenF1 copy and the freshness check.
- **Team-mate qualifying gap:** the Season review battle cards with the new gap line.
- **Title what-if on driver pages** (also phone): shown with example standings (Antonelli's points cut), because the real 2026 title is already decided and the card does not appear on the live site.
- **Calendar:** the race-week board (last race, next race with countdown and sessions, the race after, and the season strip) with the timeline below it, on laptop, Android tablet and phone, plus the old table as a Table tab board (laptop) and the **Month** tab (the month grid and the picked day, on laptop and phone, real 2026 data on 27 Nov 2026 in India Standard Time), with its **Week** and **Upcoming** views (laptop, the Upcoming board in Pacific Time to show the Overnight tags), a tablet Month tab board, and a **season wrap-up and your driver's result** board (laptop, with a phone version of the wrap-up): the wrap-up is shown on the 2025 season, and your driver's result with Lewis Hamilton as the favourite. The three new boards use the real 2026 calendar as it stands on 25 Nov 2026, in India Standard Time, and are taller than one screen, so each shows the whole page.
- **Driver cards:** the Drivers page as a grid of cards, on laptop, Android tablet and phone (the Drivers boards in the table above), with the driver page's card shown front and back (also phone), and the Compare view (also phone). The old List view no longer has a board. These boards also show the **Cards after** round picker, and one more laptop board shows the cards after round 8 next to the same driver's card now.

- **Session reminders** (laptop): **Remind me for the whole weekend** tapped on the Calendar's next race panel, so every Qatar session has its bell on, with the same bells on the Dashboard's next race card and the Month tab's Upcoming list (where the picked day's sessions have a quiet marker).
- **Weekend forecast from Pit Wall's saved copy** (laptop): the forecast card when Open-Meteo refuses, twice: with the copy the job got from Open-Meteo (the real Qatar copy on the live site), and with a copy made from MET Norway (a real MET Norway forecast for Lusail fetched on 27 Nov 2026), credited to MET Norway and showing rain in mm. The browser's refusal is simulated for the capture. The season wrap-up boards were recaptured at the same time to include sprint wins.
- **Refreshed 27 Nov 2026:** the three driver page boards (laptop, Android tablet and phone) now show the whole real page for Max Verstappen, with the licensed photo and driver card, instead of sample data with a placeholder headshot (the team radio photos, which the app loads from formula1.com, are shown as plain circles on the boards). New tablet boards show Drivers: Compare view and the Calendar's Month tab. These sit together in a row at the bottom of the canvas.
- **Refreshed 6 Dec 2026:** Live Timing extras gain the **Top speeds** panel (laptop and phone; the finish-line column uses made-up values, as the recorded data has none). The team card backs and the three team page boards show each team's car and engine. Between seasons shows the new off-season wording with its formula1.com link and the Track conditions card with and without a reading. Two new boards beside Season finale: **Season picker** ("2027 (next)", and "2026 now" on phones 340 px and narrower) and **Race day** (the next-race card while the race runs, laptop and 320 px phone).

Several of the newest boards (Pit stops, Team-mate qualifying gap, Data copy, the Calendar boards, the driver card boards and the race analysis boards) use real values read from the app on 2026 data (the Las Vegas Grand Prix and the season to 24 November) instead of the sample data used elsewhere (the Data copy board labels which of its example times are made up). Photos on the About boards are placeholders, while the driver card boards use the real licensed photos (credited on the back of each card).

The tablet boards show one screen (800 × 1280) with the bottom menu (Dashboard, Live Timing, Favourites, Standings, Calendar, Drivers). The app's tablet layout is a single scrolling column with the same sections, so some boards note what sits further down the page. Every page also has a phone board (390 × 844, titled "(phone)") in a row below the others: Dashboard, Live Timing, Favourites (Driver and Team tabs), Standings, Calendar, Drivers, Settings, Race results, the driver page, Live Timing in qualifying, and How to use. They use the compact header, the short bottom menu labels and the trimmed tables described under [Works everywhere](FEATURES.md#works-everywhere), and their menus link to each other.
