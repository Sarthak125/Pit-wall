# Changelog

All notable changes to Pit Wall, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and version numbers follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html), applied to an app like this:

- **Major** (2.0.0): a change that breaks something people rely on, such as removing a page or a feature, or settings that no longer carry over.
- **Minor** (1.1.0): new features or visible improvements.
- **Patch** (1.0.1): fixes and wording in the app, and behind-the-scenes changes.

The number for a release is chosen from the biggest change it contains.

Changes go live as soon as they are deployed and are listed under **Unreleased** until the next release. A release is cut when the owner decides, grouping everything since the last one: it gets a version number here, a git tag (for example `v1.1.0`) and an entry on the [GitHub releases page](https://github.com/Sarthak125/Pit-wall/releases). Between releases, Settings, About shows the version with a build code (for example "1.0.1 (build 1453c82)"), which is the commit that is live. How each feature works today is in [docs/FEATURES.md](docs/FEATURES.md).

## [Unreleased]

### Added

- **3D car:** a car you can turn, zoom and pull apart for every driver, opened with **See the car in 3D** on the driver's page or the team's page. Choose a **Team** or a **Driver** above the car to switch. One switch beside the car (below it on a phone) picks what to look at: **Overview**, **Parts** or **Air flow**. Under **Parts** the car comes apart, and picking any of its 13 parts says what it does; on a phone the parts are a row to swipe under the car, so the car and the text stay on the screen together. The car fills its area and stays in the middle from every side, whatever the screen size. The shape is Pit Wall's own and the same for every team, with no logos or sponsors. It has scooped sidepods with cooling slots, brake discs behind open wheels, a rain light at the back, and the driver's number on the nose and both sides of the engine cover. **Soft**, **Medium** and **Hard** change the coloured band on the tyres. Pulled apart, the parts you can see carry their names, and tapping a name picks that part (a phone has room for only a few). **Straight mode** shows the 2026 rule that lets the flaps on both wings lie flatter on marked straights (the choice is not there for earlier seasons, when the front wing did not move). The car turns slowly to face you when the page opens, unless your device is set to reduce motion. A driver in a plain helmet sits belted into the cockpit, hands on a steering wheel with a display, rev lights, buttons, dials and paddles (our own layout; the display shows nothing real), and the car stands in a pool of light so its black parts can be seen. For 2026 each team's paint follows the main colour areas of its real car, matched by eye to photos from launches and testing (for example Ferrari's white airbox, or Cadillac's white side and black side); earlier seasons use the team colour on black.
- **3D car, air flow:** **Air flow** draws the air streaming around the car, blue where it is smooth and yellow where it is messy. White arrows show where the air presses the car down and a red one shows the drag that holds it back, and a **Speed** slider from 100 to 300 km/h changes them: at twice the speed the air pushes four times as hard. **Straight mode** makes the trail and most arrows smaller, and picking a **Part** says what the air does there. **Race air** (2023 onward) puts the car in the real air of a finished race, worked out from OpenF1's temperature, pressure and humidity readings: in Mexico City's thin air, for example, the arrows are about a quarter shorter. Numbers under the slider follow along: how hard the air pushes on a square metre, the power it takes compared with 100 km/h and the air's density, and for a race also the top speed measured in it, the wind and the temperature. **Slipstream** and **Dirty air** put a plain grey car in the trail, to show less drag on a straight and less grip in a corner, with a slider for the gap. The air and the arrows are drawn to show the idea, not measured, and are the same for every team; the numbers of a race come from real readings.
- Team cards (Drivers, Teams) and team pages show each team's car and engine for 2026, for example McLaren MCL40 with a Mercedes power unit. They come from formula1.com's team pages, since none of Pit Wall's data sources have them; earlier seasons show neither.
- Season picker: after the season's last race, the next season shows at the top (for example "2027 (next)") as soon as its calendar is in Pit Wall's race data, without waiting for Jolpica to make it the current season. Picking it shows its calendar and the countdown to its first race.
- Live Timing: a **Top speeds** panel beside Best sectors, with each driver's highest speed at the two intermediates, the finish line and the speed trap, from Formula 1's live feed during sessions and OpenF1's laps afterwards.
- Pit Wall's code is now open source under the MIT License (the new `LICENSE` file). The data and the self-hosted fonts keep their own licences, as the README explains.

### Fixed

- iPhone and Safari: the dropdowns (season, team, driver, sorting, settings) are as tall as the buttons beside them. Safari drew them at about half that height, which made them hard to tap.
- Phones held sideways: the page keeps clear of the camera cut-out, which covered its left edge.
- 3D car: zoomed in, a part that is out of the picture no longer leaves its name at the edge.
- The note at the bottom of each page now has the wording Formula 1 asks unofficial sites to use.
- 3D car: after an update, a visitor whose browser still had the older version saved got "could not load" with no way forward. The page now brings in the new version by itself, waiting for it to download first when the connection is slow. If that does not help, or if Pit Wall is open in another tab (which would reload too), it says so and has a **Reload** button. If the browser's 3D graphics are off, it says that instead. The wait for it is shorter too: the new version's files download side by side, and no more race data is asked for meanwhile.
- Team colours now match the 2026 values in OpenF1's data. The clearest changes are Williams (deep blue instead of light blue), Cadillac (grey instead of gold) and Audi (a brighter red). Earlier seasons show the same colours.
- A driver who changed teams and then went back is shown with the team they raced for last. Liam Lawson was shown as a Red Bull driver after returning to Racing Bulls.
- The top bar stays on one row on smaller laptop screens (about 1160 to 1360 px wide). The Sign in button pushed it onto two, which took space from every page.
- Accessibility: the text on the tyre strategy bars, and in the tyre key on How to use, is now dark on every tyre colour. White was too faint on soft, intermediate and wet tyres. The stripes of a used set no longer run behind the text.
- Accessibility: the cars on the live track map, which link to each driver's page, are now announced to screen readers. The whole map was marked as one picture, which hides what is inside it.
- Accessibility: labels such as "Your team" and the race countdown on the Dashboard, and the overall rating on driver and team cards, were set in a way screen readers may ignore. They are now read out properly.
- Favourites: choosing a driver or team is an even grid of cards again, with a large photo of the driver (or the team's flag), the team and the championship position. The cards had lost their layout and wrapped unevenly. In spoiler-free mode they are in alphabetical order without positions, and if the standings can't be loaded the page says so.
- Driver cards: past seasons now show the car number each driver raced with that season. They showed today's number, so 2022 had Lando Norris as #1 and Max Verstappen as #3 instead of #4 and #1.
- Calendar: the title no longer starts with an empty gap (" Calendar") between seasons, when the new season's calendar is not out yet. The space kept for the year while the page loads (added in 1.1.1) stayed after loading when there was no year to show.
- Dashboard and Calendar: between seasons, the note no longer says the new calendar "has not been published yet" when only Pit Wall's race data (Jolpica) is missing it, as with 2027, which F1 has already announced. It now says the calendar isn't in Pit Wall's data yet and links to formula1.com for the official one.
- Standings: no "After round 0" for a season that hasn't started.
- Dashboard: the Track conditions card no longer says "No weather readings yet" above "Last reading from …". With no reading it names the session it has none for, and the time beside a reading is when it was taken (with the day, once the session is over), not when the page loaded it.
- Dashboard: once the race has started, the next-race card says "Race day" instead of "Next race", and no longer says "Until lights out".
- Season picker: on the narrowest phones (340 px and below) it reads "2026 now" and "2027 next", so the year is not cut off.
- Team cards: the back of a team with more than two drivers in the season (Haas in 2026) no longer cuts off the last line of the credits after the car and engine row was added.
- Dashboard: during a live session the LIVE banner's space is kept while the live data loads, so the page no longer jumps down when it appears (on a device that has opened Pit Wall before; a first visit still has to wait for the calendar).

## [1.1.1] - 2026-12-06

### Fixed

- Live Timing: a finished race no longer reads "lap 58/57". OpenF1 records an untimed cool-down lap for the winner, which the page counted as the winner's current lap; it also left the winner's sector times blank. Checked on the Qatar Grand Prix.
- Pages no longer jump while they load. The Dashboard waits for the champions banner before drawing its cards, the driver cards wait for qualifying data (so Team of the weekend no longer appears above them later), and Live Timing waits for the session bar's parts (and keeps room for the temperature chart and the knockout note), but no page waits more than about 1.5 seconds. Measured layout shift (CLS, where under 0.1 is good) fell from 0.31 to 0.01 on the Dashboard, 0.37 to under 0.01 on Drivers and 0.71 to about 0.08 on Live Timing on a phone (measured on a local build with Pit Wall's own data copy, as in production).
- Live Timing on phones no longer jumps while it loads on a real phone connection. The wait for the session bar's parts (above) runs out after 1.5 seconds, and on a phone connection the parts take 2 to 4 seconds, so the knockout times, pit loss and the other boxes still arrived late and pushed the timing tower down. The knockout times and pit loss now keep their place from the start (with dashes until the numbers arrive), and on phones the session boxes sit in a fixed grid so values filling in never reflow them. Lighthouse (phone, local production build): layout shift 0.53 to 0.00, score 54 to 77.
- Drivers on phones: the footer no longer shows under the loading placeholder and then jumps down when the cards arrive. Pages now draw sooner (see the fonts change below), which had exposed it. Layout shift 0.08 to 0.00.
- Standings and Calendar on phones no longer jump while they load. Their loading placeholders are now a screen tall, like the tables and boards they stand in for, and the headers keep room for "After round", the season year and the Add to calendar button before they load. Layout shift on a throttled phone: Standings 0.30 to 0.02, Calendar 0.17 to 0.00.
- The card hint on Drivers says "Tap a card to turn it over" on touch screens and "Click" with a mouse.
- On the narrowest phones (320 px wide) the top bar no longer runs 27 px past the screen edge, and the card filters on the Drivers page no longer push the page 3 px wider on small phones.
- Live Timing: drivers out of the session are shown in muted text instead of faded out, which made their small text too faint to read easily (below the WCAG contrast minimum).

### Changed

- Fonts (Barlow Condensed, Inter and JetBrains Mono) now come from Pit Wall's own site instead of Google Fonts, so the first paint no longer waits on Google's stylesheet: about 0.5 s sooner on every page in Lighthouse's phone test. They are also saved for offline use with the rest of the app, and shared card images use the same files.
- Team of the weekend: the four cards after the Driver of the weekend now carry a **Top riser** ribbon instead of repeating the heading's "Team of the weekend".
- The Dashboard loads the driver card code only when the Team of the weekend strip needs it, so the first download is slightly smaller.

## [1.1.0] - 2026-11-29

### Added

- **Team cards:** a **Teams** tab on the Drivers page with a card for every constructor, showing both drivers' photos: six stats rated against the other teams (points per round, qualifying, race finish, points finishes, reliability, driver pairing), an overall rating, the drivers and a back with the season chart.
- **Team of the weekend:** above the driver cards, the five drivers who raced that weekend and whose rating rose most, with a gold Driver of the weekend card; also on the Dashboard (hidden in spoiler-free mode).
- **Share a card:** save or share any driver or team card as an image, marked as an unofficial Pit Wall rating.
- **Rating movement:** the overall rating shows how much it moved since the previous round, and the back of a card can switch its chart to the overall rating across the season.
- **Phone notifications:** in Settings, turn on reminders before sessions (races, qualifying or every session; 15, 30 or 60 minutes before), results when they are in (no names in spoiler-free mode) and messages from Pit Wall. They arrive like any app's notifications, even with Pit Wall closed, and need no account. Admins can send a message from the Admin page. Sent by a Supabase Edge Function on the free plan; set up once with [docs/NOTIFICATIONS.md](docs/NOTIFICATIONS.md).
- **Knockout times in qualifying:** the Live Timing session bar shows the Q1 and Q2 cut-offs and the Q3 pole time: real once a part is over, live while it runs, and projected before it starts from the same places in the last qualifying at that circuit (labelled as a rough guide). It also shows the 107% time, the same figure Formula 1's timing gives. Checked against Lusail on 28 Nov 2026: at the start of Q2 it projected a Q2 cut-off of 1:23.418 and pole of 1:21.849; the real times were 1:23.127 and 1:21.695.
- **Sign-in is switched on:** Settings, Account lets you sign in by email link to keep your settings the same on every device. Pit Wall now has its own Supabase project, and the deploy uses its address and public key.
- **Continue with Google:** sign in with a Google account as well as by email link. While Pit Wall's Google app is in testing, only listed test accounts can use it.
- **Admin tools:** admins can post a short **site notice** shown at the top of every page (information or warning, for a set time or until removed), see a **usage** overview (accounts, new and active this week, most-followed drivers and teams) and **data health** (when Pit Wall's own data copies were last refreshed). The super admin can also **remove** a normal user's account after confirming. Needs `supabase/migrations/0003_admin_tools.sql` run once.
- **Account button in the top bar:** **Sign in** when signed out; when signed in, a round badge with your initial opens a small menu with the account you are signed in as, your role, Settings, the Admin page (admins) and Sign out. Admins also get an **Admin** tab next to Drivers. On a phone the badge takes the Settings button's place.
- **Feedback:** a **Send feedback** form on How to use (bug, idea or other, optional email for a reply), no account needed. Admins read and handle the messages on the Admin page.
- **Feature switches:** admins can turn the Formula 1 live feed, the Jolpica copy or the OpenF1 backup off for everyone if one misbehaves, with a reason, without a code change.
- **Activity log:** the Admin page lists every admin action with who did it and when. Needs `supabase/migrations/0004_log_feedback_switches.sql` run once.
- **Temperature through the session:** Live Timing shows the track and air temperature through a session as a chart, with the latest readings and how much each moved since the start. Hover or tap for the readings at a moment. Single broken sensor readings (for example one track reading of 0 °C) are left out.
- **Best sectors:** Live Timing ranks every driver's best time in each of the three sectors (quickest in purple) and each driver's ideal lap, their three best sectors added up, plus the field's ideal lap. Top five by default, with Show all. Hidden in spoiler-free mode.
- **Season finale:** on the final weekend, while a title is still open, the Dashboard says who can still be champion and what each contender needs (for example "Verstappen needs P1 with Antonelli P4 or lower"), and whether the Constructors' title is still open. Hidden in spoiler-free mode and on every other weekend.

### Changed

- Settings and How to use no longer say favourites and settings stay on one device only: while signed out they point to sign-in, and How to use explains what an account keeps in step.
- Releases are cut only when the owner asks, instead of one per deploy: changes go live straight away and collect here until then. Settings, About shows a build code next to the version, so you can see exactly what is live.
- README: badges for the latest release and the deploy status.
- README: the Live Timing summary mentions the knockout times, and the sign-in line says what it keeps in step and that Google works too, mentions the admin tools, and points to Send feedback for help.

### Fixed

- On phones, signed out, the top bar no longer shows a Sign in button that pushed the page wider than the screen (sign in from Settings there).
- Phone notifications show Pit Wall's mark as their small icon on Android, instead of a plain square.
- Light theme: the back of driver and team cards showed the name, stats and drivers in dark text on the dark card. Cards now keep light text in both themes.
- Screen readers and the keyboard no longer reach the buttons and links on the hidden side of a driver or team card.

## [1.0.1] - 2026-11-29

### Changed

- Releases are now published automatically: after each successful deploy, a GitHub workflow tags every new version in this changelog and publishes it on the releases page with these notes, and deletes branches that are already merged into `main`. Nothing changes in the app itself.

## [1.0.0] - 2026-11-29

The first numbered release: everything Pit Wall did up to 29 November 2026. Before this the app was deployed continuously without version numbers, so the changes below are not dated or split into earlier releases. Newest first.

### Latest changes before 1.0.0

- **Version numbers and release history:** this changelog is organised by release, each release is tagged in git and published on the GitHub releases page, and Settings, About shows the version you are running.
- **Shorter team names:** Jolpica's long names "RB F1 Team", "Alpine F1 Team", "Haas F1 Team" and "Cadillac F1 Team" now show as **Racing Bulls**, **Alpine**, **Haas** and **Cadillac** on every page that uses Jolpica data. RB keeps its name for seasons before 2025, when it was not yet Racing Bulls. Live Timing keeps the names Formula 1's feed sends.
- **Drivers with few starts on Standings:** a driver who started a quarter or fewer of the Grands Prix held (once 6 have been held) carries a small tag such as "1 of 21 races", so a low place is not read as a full season. It states the count only, not why.
- **Standings: movement, ties and what is still to play for:** both tables show places gained or lost since the round before (▲1, ▼2) and the points scored in it (+18). When two are level on points, a note under the table says why one is ahead (for example "Russell is ahead on countback: more 2nd places in Grand Prix results (4 to 2)"). A new **Still to play for** panel under the Constructors' table says how many races and points are left and which places are settled and which can still change. See [Standings, Calendar and Drivers](docs/FEATURES.md#standings-calendar-and-drivers).
- **Live pit lane times:** during races the Pit stops panel now fills in live from Formula 1's free feed, with each stop's pit lane time (entry to exit) and the quickest one in the header. The time standing still in the box is not in the free feed and still arrives from OpenF1 after the session. The feed only repeats each driver's latest stop, so stops made before you opened Pit Wall can be missing until then.
- **Out laps in the timing tower:** a car leaving the garage now shows **Out lap** instead of a "last lap" such as 19:56.697 (the feed counts the whole break between qualifying parts). Any last lap over 5 minutes is treated as an out lap and left out of lap charts and long runs.
- **FIA messages: Show more and Show less:** the FIA feed on Live Timing starts with the newest 8 messages (5 on a phone). **Show 10 more** adds the next ten, **Show less** goes back, and "Showing 8 of 59" says how many there are. A different tab or driver starts from the newest again.
- **Sector leaders above the track map:** on Live Timing the three sector boxes (fastest three in each sector, with your driver's place) now sit above the track map instead of below it, so they are visible without scrolling past the map. The Sectors button still hides them.
- **Optional sign-in with settings sync:** Settings has an **Account** card. Sign in with an email link (or Google and GitHub once turned on) and your favourite driver and team, alerts, track map, spoiler-free mode, theme and session reminders are the same on every device. The OpenF1 token and limit, system notifications and TV delay stay on each device. Everything else works without an account, and the sign-in code only downloads for people who use it. The card stays hidden until a Supabase project is connected. See [Sign-in (optional)](docs/SIGN-IN.md#sign-in-optional).
- **Roles: one super admin, up to 5 admins, everyone else a user:** the super admin gets an **Admin** page listing every account and can make people admins or normal users again; admins can see the list but not change it. The database enforces the rules, not just the app. See [Roles: super admin, admins and users](docs/SIGN-IN.md#roles-super-admin-admins-and-users).
- **MET Norway as a second forecast source:** if Open-Meteo also refuses the job that saves the weekend forecast, the job now gets it from MET Norway (the Norwegian Meteorological Institute, behind yr.no) instead, and the forecast card credits MET Norway when it shows that copy. See [Our own copy of the weekend forecast](docs/DATA.md#our-own-copy-of-the-weekend-forecast).
- **Weekend forecast when Open-Meteo refuses:** Open-Meteo caps requests per network address per day, which a shared mobile or office connection can reach. Pit Wall now saves the forecast for the current and next race weekend with the site every 3 hours, and the forecast card uses that copy (saying when it was saved) when Open-Meteo does not answer. See [Our own copy of the weekend forecast](docs/DATA.md#our-own-copy-of-the-weekend-forecast).
- **Remind me for the whole weekend:** one button on the Calendar's next race panel and the Dashboard's next race card sets a reminder for every session still to come, and turns them all off again.
- **Session reminders:** a bell beside every session still to come (Dashboard weekend schedule, the Calendar board, the Month tab's day panel and Upcoming list) gives you a notification 15 minutes before it starts, while Pit Wall is open. See [Session reminders](docs/FEATURES.md#session-reminders).
- **Sprint wins in the season wrap-up:** the wrap-up after the final race now lists sprint winners too (on 2025: 6 sprints, Norris and Verstappen 2 each, Hamilton and Piastri 1 each).
- **Faster deploys:** the browser tests run in four parts on separate machines, four at a time on each, alongside the unit tests and the build. A deploy now takes under 3 minutes instead of about 10.
- **Season wrap-up on the Calendar:** once the final race is over, the Calendar board shows the champion and their points, the Constructors' champion, how many races, different winners and winning teams there were, wins by team as bars, the top five winners and a link to the season review. Pick an earlier season to see it now. See [Standings, Calendar and Drivers](docs/FEATURES.md#standings-calendar-and-drivers).
- **Your driver's result on the Calendar:** with a favourite driver set, the last race panel, the timeline and the Month tab show where they finished (P7, DNF and so on), and the podium marks them with a star. See [Standings, Calendar and Drivers](docs/FEATURES.md#standings-calendar-and-drivers).
- **Accessibility checks:** every page is checked automatically with axe (WCAG 2.1 A and AA) in both themes at laptop and phone width before each deploy. The first run found low-contrast grey and green text in the light theme, faded rounds on the Dashboard strip, and phone menu links and the season picker without names for screen readers; all are fixed. See [Works everywhere](docs/FEATURES.md#works-everywhere).
- **Calendar: Week and Upcoming views, and overnight sessions:** the Month tab's panel now switches between **Month**, **Week** (Monday to Sunday with every session and its time) and **Upcoming** (every session still to come, grouped by weekend). With a favourite driver set (Settings), the board, timeline and Month tab also show where they finished each race: a row under the last race's podium ("★ Your driver · P7 · Lewis Hamilton") or a star on the podium if they were on it, a short tag beside each winner in the timeline ("★ HAM P6", or DNF, DSQ or DNS), and a "Your driver" row on race days in the Month tab; none of it shows for a race hidden in spoiler-free mode. Sessions that start between midnight and 6 am in your time zone are tagged **☾ Overnight** across the Calendar. See [Standings, Calendar and Drivers](docs/FEATURES.md#standings-calendar-and-drivers).
- **Calendar: Month tab:** a new **Month** tab between Timeline and Table shows the season as a month grid, with a dot for each practice, qualifying and sprint session and a small square for each race. Pick a day to see its sessions and times in your time zone beside the grid, with the winner on race days. Filter chips show only practice, qualifying, sprint or race sessions. See [Standings, Calendar and Drivers](docs/FEATURES.md#standings-calendar-and-drivers).
- **Calendar: race-week board, timeline and table:** the Calendar now opens with three panels (the last race with its podium, the next weekend with a countdown and every session in your time zone, and the weekend after that) and a strip with one block per round coloured by the winning team. Below it a **Timeline** lists every round with its dates, a Sprint badge, the winner and a "Today" line before the next race. The old table is still there as the **Table** tab. See [Standings, Calendar and Drivers](docs/FEATURES.md#standings-calendar-and-drivers).
- **Driver page: the biography sits beside the card:** the Wikipedia summary now appears next to the driver's card (above "How to read the card", or under the card on a phone) instead of in a separate About section with a second photo. The card already carries the photo, with its credit on the back. A driver without a card still gets the summary on its own. See [Driver cards](docs/FEATURES.md#driver-cards).
- **Cards after any round:** a **Cards after** picker on the Cards view, the Compare view and the card on each driver page shows the cards as they were after an earlier round (the latest is the default). The change arrows compare with the round before the chosen one, and the position chart on the back stops at it. After round 1 every card is still "building". See [Driver cards](docs/FEATURES.md#driver-cards).
- **Licensed photos on driver pages:** the driver page header now uses the same licensed Commons photo as the cards (a plain placeholder when there is none), while the team radio cards keep the OpenF1 headshots (formula1.com images) with initials as the fallback, so the Drivers page, the driver page header and the cards no longer use formula1.com headshots. The team radio cards, which also appear on driver and team pages, still load them.
- **Drivers page is now the driver cards:** the page opens on the card grid (4 columns on a laptop, one per row on a phone), sortable by standing, overall rating or any stat and filterable by team. Under every card there is an **Open <driver> profile** link and the favourite star. The old List tab is gone, since each card already shows team, number, standing, points and recent form, and the formula1.com headshots are replaced by the freely licensed photos. Compare stays as the second tab. See [Driver cards](docs/FEATURES.md#driver-cards).
- **Compare two drivers:** a **Compare** tab on the Drivers page puts two drivers' cards side by side, with a table below showing each one's overall rating and six stat ratings next to the real figures. The higher rating on each line is marked in gold. See [Driver cards](docs/FEATURES.md#driver-cards).
- **Cleaner card chart:** on the back of a driver card, the position chart's axis labels now sit in their own column instead of on top of the line.
- **Driver cards:** every driver has a collectible card built from this season's results: a photo, an overall rating, six stat ratings from 1 to 99 (higher is always better) with the real figure under each, and a back with the season trend, best and lowest results and the head-to-head with the team-mate. It is on every driver page, and the Drivers page has a **Cards** view you can sort and filter by team. The ratings move after every race. See [Driver cards](docs/FEATURES.md#driver-cards).
- **Title what-if on driver pages:** when a driver can still win the title (or leads and could still lose it), the Title maths card has a **What if?**: pick a rival and where each of the two finishes in every remaining Grand Prix and sprint, and see who ends the season ahead, plus the lowest finish the driver can afford. See [Driver and team pages](docs/FEATURES.md#driver-and-team-pages).
- **Data copy fix:** the Jolpica copy job had left out 54 files of the 2025 season (including its final standings), so the app asked Jolpica for them. It now fetches any file the live copy lacks, even for a finished season, and names any that stay missing in its log.
- **Pit stops:** every race page has a Pit stops card ranking each stop by how long the car stood still, with the lap and the tyres taken off and fitted. Standings has a **Pit stops by team** table (typical stop, fastest stop and number of stops), loaded when you ask for it. See [Race and circuit pages](docs/FEATURES.md#race-and-circuit-pages).
- **Qualifying gap between team-mates:** each team-mate battle in the Season review now shows the typical gap between the pair's qualifying laps, in percent and seconds.
- **Pit Wall's own copy of finished OpenF1 sessions:** laps, stints, pit stops, race control messages, drivers, results and grids of this season's finished sessions are copied onto the site, so race pages open at once, spend none of OpenF1's request budget and keep working while OpenF1 is slow or refusing requests. See [Our own copy of the OpenF1 data](docs/DATA.md#our-own-copy-of-the-openf1-data).
- **Data copy status and alert:** Settings has a Data copy card saying how old the Jolpica copy is, with a warning when refreshes have stopped. If the copy is more than 12 hours old, the deploy workflow opens a GitHub issue (and closes it once the copy is fresh again).
- **Pit Wall's own copy of the Jolpica data:** the calendar, results and standings are refreshed every 3 hours and published with the site, and the app reads that copy first. First visits are faster (Calendar about 1.9 s and Dashboard about 1.7 s, from 3.9 s and 6.0 s) and these pages keep working when Jolpica is slow or down. See [Our own copy of the Jolpica data](docs/DATA.md#our-own-copy-of-the-jolpica-data).
- **Slow servers no longer stall pages:** if a source has not answered after 5 seconds and the device has a saved copy, the page shows that copy with a yellow note and refreshes itself when the source answers. A gateway timeout is no longer retried straight away.
- **Several missing races covered:** if Jolpica is behind by more than one race, every missing weekend (up to four) is filled in from OpenF1 timing data, with the standings built across them. See [Between a race and Jolpica](docs/FEATURES.md#between-a-race-and-jolpica).
- **Live Timing for any earlier weekend:** a Weekend picker next to the Session picker opens any weekend of the chosen season (2023 onward) with its full timing tower, tyres, sectors, track map replay, FIA messages and team radio.
- **Fastest laps compared point by point:** a second view in the race page's lap time comparison: speed, the gap between two drivers, throttle and braking along their fastest laps, and a track map coloured by who was quicker where.
- **Race pace and tyre wear:** a card on race pages ranking each driver's typical race-pace lap, with every stint's tyre and time lost per lap.
- **About cards from Wikipedia:** a short summary on driver, team and circuit pages, with credit and a link (on a driver page it sits beside the driver's card, which carries the photo).
- **Sectors on every track map:** every 2026 circuit map now shows its three timing sectors.
  - **Races still to come:** the sector lines come from the latest earlier weekend at the same circuit (for example Qatar's from 2025), and switch to the weekend's own once its first session has run.
  - **Circuits MultiViewer has no layout for:** currently Madring (Spanish Grand Prix) and Sepang (Malaysia). The map is now drawn from where a car actually went on the weekend's fastest lap, instead of saying no layout is available. These maps have no turn numbers.
  - See [Race and circuit pages](docs/FEATURES.md#race-and-circuit-pages).
- **Race story:** each race page tells the race as a timeline, worked out from the data: the start, lead changes, safety cars, virtual safety cars and red flags, pit stops with the tyres fitted, stewards' penalties, retirements, the fastest lap and the finish. See [Race and circuit pages](docs/FEATURES.md#race-and-circuit-pages).
- **Lap time comparison:** on race pages, pick any session of the weekend (practice, qualifying, sprint or race) and two drivers to see their lap times side by side, with pit stops and tyre changes marked.
- **Light theme:** Settings, Appearance: **Dark** (the default), **Light**, or **Auto** to follow your device. See [Settings](docs/FEATURES.md#settings).
- **Faster loading:** the first visit to the Dashboard or Calendar takes about half as long (Calendar about 4 s instead of 9 s, Dashboard about 6 s instead of 11 s), and coming back later downloads much less, because results already shown stay on the device. See [Notes](docs/DATA.md#notes).
- **Season review:** a page with the season in numbers (`#/review`, linked from Standings): champions, highlights such as most wins, the biggest climb and the closest win, every driver's and team's record, and the team-mate battles. Works for past seasons too. See [Season review](docs/FEATURES.md#season-review).
- **Ready for the off-season:** after the final race the Dashboard says the season is over and counts down to the next season's opener once its calendar is out; before a new season's first race, standings, results and the champions show the season before, labelled **Final <year> standings**. See [Between seasons](docs/FEATURES.md#between-seasons).
- **Champions banner:** once a title can no longer be lost, the Dashboard names the World Champion and the Constructors' Champions, with when each title was decided (for 2026: Antonelli at the Mexico City Grand Prix, Mercedes at the Brazilian Grand Prix), and the standings tag them as **Champion**.
- **Smaller fixes:** race pages show **Add to calendar** only for races still to come (it showed on past races while their results loaded), times read "India Standard Time" style rather than "Asia/Calcutta", and tyre strategy bars are big enough to tap on phones.
- **Live check script:** `tests/live/check-live.cjs` checks Live Timing on the live site during a real session (see [Tests](docs/DEVELOPMENT.md#tests)).
- **Dates in schedules:** the Dashboard's weekend schedule and upcoming race pages show each session's weekday and date over its time ("Fri 27 Nov" / "19:00"), and the Calendar shows each weekend's dates ("27 – 29 Nov") with every session's day and time ("Fri 27 · 19:00"), all in your time zone.
- **Standings updated right after a race:** until Jolpica publishes a race (which can take hours), standings, the title chart, the last race card, the Calendar winner and the race page use Formula 1 timing data from OpenF1 (the race classification and OpenF1's championship standings), labelled **Updated after <race> · F1 timing**. Jolpica's confirmed results replace it automatically.
- **Android app:** a free 1 MB app (Android 7 or newer) that opens Pit Wall full screen, downloadable from the How to use page. See [Use it on your Android tablet or phone](README.md#on-an-android-tablet-or-phone).
- **How to use page:** a guide inside the app (the **?** button next to Settings, or `#/help`): getting started, race day and the feed status pill, reading Live Timing (colours, tags, qualifying, long runs, charts), watching later, planning ahead and common questions.
- **Qualifying knockout view:** Q1, Q2 and Q3 columns in the timing tower, the drop zone shaded with a line at the cut, the current part and cut-off time in the session bar, and OUT Q1 / OUT Q2 tags. See [Qualifying](docs/FEATURES.md#live-timing).
- **TV delay:** hold live timing back by up to 2 minutes so overtakes and flags appear when you see them on TV or a stream.
- **Spoiler-free mode:** hides the latest race weekend's results, standings and live timing until you press Reveal.
- **Tyre strategy chart:** every driver's stints as coloured bars across the race, live on Live Timing and on race pages for finished races and sprints.
- **Live history kept across reloads:** during live sessions on F1's feed, the laps recorded so far survive a reload or a dropped connection, so the gap chart and sector colours do not start over.
- **Add to calendar:** download a race weekend, or the rest of the season, as a calendar file for Google Calendar, Apple Calendar or Outlook.
- **Rain watch:** during a live session, whether rain is expected at the circuit in the next 2 hours, in 15-minute steps.
- **Long-run pace in practice:** each driver's longest run on one set of tyres, with average lap, laps and how much time they lost per lap.
- **Feed status:** a pill in the session bar says whether F1's live feed is live, quiet, reconnecting or offline. If the connection drops, the last timing stays on screen while it reconnects.
- **Automated tests before every deploy:** the site only goes live if the unit and browser tests pass. See [Tests](docs/DEVELOPMENT.md#tests).
### Earlier changes

- **Positions lap by lap on Live Timing:** during a live race it uses Formula 1's free lap-by-lap positions, so the chart is complete from the start however late you open the page; after the race it comes from OpenF1. See [Positions lap by lap](docs/FEATURES.md#live-timing).
- **Pit stops panel:** every stop with its stationary time and pit lane time, the stop number, and the fastest stop highlighted.
- **Clearer title fight chart on the Dashboard:** normal-sized text on any screen, the second car of a team dashed, end labels with points, more round markers, and a hover or tap tooltip with the race, points and gap to the leader.
- **DRS / overtake mode tag:** with live car data, a tag next to the speed shows DRS (open or eligible) for 2025 and earlier. From 2026 DRS was replaced by overtake mode; that tag stays hidden until OpenF1's 2026 data is confirmed to report it.
- **Free live timing during live sessions:** OpenF1 is limited to paying supporters while a session is live, so Live Timing and the Dashboard now read Formula 1's own live timing feed instead, straight from the browser and for free. Timing tower, tyres, FIA messages, weather, lap count and team radio are all live; live car positions and car speed need an F1 TV subscription and fill in from OpenF1 after the session. See [During live sessions](docs/FEATURES.md#during-live-sessions).
- **Clear message when OpenF1 is paused:** instead of loading forever, pages say OpenF1 is paused while a session is live, with the time free access should return, and fill in by themselves afterwards.
- **Faster switching:** sessions and pages you have already opened show straight away, and quickly flicking between them no longer uses up the request budget.
- **Phone layout:** the whole app now works on phones (see [Works everywhere](docs/FEATURES.md#works-everywhere)).
- **Live Timing**
  - **Timing tower:** mini-sector bars, IN PIT / PIT OUT / STOP / RETIRED tags, tyre history, places gained or lost (DIFF), live speed and pedals, a purple fastest lap, and pinned POS and DRIVER columns.
  - **PIT NOW predictor:** where each car would rejoin if it pitted this lap.
  - **Championship if it ended now:** drivers and constructors re-ranked from the current order.
  - **Gap to leader chart:** every driver's gap, lap by lap.
  - **Track map:** every car moving, with S1 / S2 / S3 sector colours, a top 3 per sector, flag highlights, and a replay bar for finished sessions.
  - **Session bar:** lap X/Y, pit stop time loss and fuller weather.
  - **Before a race:** the starting grid with a countdown.
  - **Team radio:** cards with photo, lap, time and a playback timer.
  - **FIA feed:** messages in plain English.
  - **Track limits panel:** session totals, the worst corner, bars that turn amber and red, and badges for black and white flags and penalties actually issued.
  - **Under investigation panel:** each open incident in plain English with the drivers, lap, time and decision status.
- **Race and circuit pages:** a circuit overview (map, facts, history and lap record), weekend weather, and a lap-by-lap position chart.
- **Dashboard:** a LIVE banner during sessions, the next race's circuit map and key facts (the map grows to match the forecast and last race column beside it), the weekend forecast, the last race podium, and wind in km/h.
- **Driver and team pages** use the same team radio cards.
- **Reliability:**
  - Live Timing stays within OpenF1's request budget, and goes faster if you raise it.
  - A banner offers **Reload** when a new version is ready.
  - Rate-limit waits are capped, so a page never stalls.
- **Readability:** larger text on all screens.

[Unreleased]: https://github.com/Sarthak125/Pit-wall/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/Sarthak125/Pit-wall/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/Sarthak125/Pit-wall/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/Sarthak125/Pit-wall/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/Sarthak125/Pit-wall/releases/tag/v1.0.0
