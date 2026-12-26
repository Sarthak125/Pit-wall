# Features

Everything Pit Wall does, page by page. For a short overview see the [README](../README.md); for what changed recently see the [changelog](../CHANGELOG.md).

## Features

### Dashboard

- A **LIVE** banner at the top while any session is running, with how long it has been going; tap it to open Live Timing.
- Next race card with a live countdown to lights out and the weekend schedule (practice, sprint, qualifying, race), each session with its weekday and date over its time in your time zone ("Fri 27 Nov" / "19:00") and marked Done, Live, Next or Upcoming, and an **Add to calendar** button for the weekend's sessions. A bell beside each session still to come sets a reminder (see [Session reminders](#session-reminders)).
- Next race circuit: track map with S1 / S2 / S3 colours and turn numbers, lap length, turns and race laps, with a link to the full circuit and race page. On laptops the map grows to match the height of the column beside it; on tablets it is sized to the card's width.
- Weekend forecast for the next race (once it is within about 16 days), and the last race podium and fastest lap beside it. Right after a race, before Jolpica has published it, the podium comes from F1 timing data and is labelled **Updated after <race>** (see [Data sources](DATA.md#data-sources)).
- Track conditions from the latest session: air and track temperature, humidity, wind (km/h and direction), pressure, rain, and track status (green, yellow, safety car, red, chequered) while a session is live, with a compact **rain watch** underneath (see [Live Timing](#live-timing)).
- Drivers' and Constructors' Championship tables, labelled **Updated after <race> · F1 timing** while they include a race Jolpica has not published yet.
- **Season finale** on the final weekend, while a title is still open: who can still be champion (points and gap), what the leader needs to be sure of it, the rival's combinations (for example "P1 with the leader P4 or lower"), and whether the Constructors' title is still open. With a sprint, positions mean the same place in both. A tie on points goes to whoever has more wins, which the sentences do not work out. Hidden in spoiler-free mode and on every other weekend.
- **Champions banner** at the top once a title is decided: the World Champion with team, points and the race where the title was clinched (plus the lead and points still left while races remain), and the Constructors' Champions on a line below. Hidden in spoiler-free mode while the standings are.
- **Title fight chart:** cumulative points after each round for the top four, plus your favourite driver (drawn thicker). Team-mates share their team colour with the second car dashed, each line ends in a label with its points, and hovering or tapping a round shows the race, everyone's points and the gap to the leader. It is drawn at the card's real width, so text stays a normal size on any screen.
- Season calendar strip.
- "Your driver" and "Your team" strips when favourites are set.

### Live Timing

Pick any session of the current race weekend; live sessions update automatically. From top to bottom:

**Session bar**

- **Knockout times** (Grand Prix qualifying): the Q1 and Q2 cut-offs (time of the last car through) and the Q3 pole time. A part that is over shows its real value, the running part shows the value right now, and later parts are projected (marked ≈) from the same places in the last qualifying at that circuit, from Jolpica: the Q2 cut-off from today's time for that place in Q1, and pole from today's fastest lap, each scaled by how those times fell last time. A rough guide, not a prediction: weather, red flags and this year's cars all move it. Beside them is the **107% time** (107% of the fastest Q1 lap), the slowest Q1 time sure to be allowed to start the race; the stewards can still let a slower car start.
- Lap. In races and sprints it shows "lap 35/51" and laps left; the total is the distance run in the latest race or sprint at that circuit, since no free source publishes the planned lap count.
- Elapsed time in races, time left in practice and qualifying, or a countdown before the session starts (shown as **UPCOMING**).
- Pit stop time loss at the circuit, normally and under safety car and virtual safety car (MultiViewer's estimate).
- Track and air temperature, humidity, wind speed and direction, rain, and track status.
- **Temperature through the session:** track and air temperature as two lines, each labelled with its latest reading, and how much each moved since the start. Hover or tap for the readings at that moment. From OpenF1's weather (one reading a minute) or, during live sessions, Formula 1's feed. A single reading far from both neighbours (a sensor glitch) is left out.
- In qualifying, **PART** (Q1, Q2 or Q3, with how many cars go through) and **CUT-OFF** (the time of the last car currently through) replace the lap count.
- While timing comes from F1's feed: a **feed status** pill and, with a TV delay set, a **Delayed 30 s** pill (see [During live sessions](#during-live-sessions)).
- **Any earlier weekend:** a **Weekend** picker next to the Session picker lists every weekend of the chosen season that has started (2023 onward, newest first, pre-season testing left out). Pick one and the Session picker switches to that weekend's sessions, opened on its last one (usually the race), with the same timing tower, tyres, sectors, track map replay, FIA messages, team radio and charts as for the latest weekend. While a session is live, Live Timing still opens on it.
- **Rain watch** while a session is live: a headline such as "No rain expected in the next 2 hours" or "Rain expected from about 14:45", rain bars for each 15 minutes of the next 2 hours, and the chance of rain for each of the next 3 hours. From Open-Meteo, refreshed every 10 minutes. It is a forecast, not radar.

#### During live sessions

OpenF1 shares data only with paying supporters from 30 minutes before a session until 30 minutes after it ends (past sessions included). Without an OpenF1 token, the app handles that window like this:

- **Live Timing reads Formula 1's own live timing feed**, the source OpenF1 is built on, directly from your browser. No server, no account and none of the OpenF1 request budget. A blue note at the top of the page says so.
- **Live from the feed:** positions, gaps and intervals, last and best laps with personal and overall bests, sectors and mini-sectors, in pit / pit out / stopped / retired, tyres and stint history, grid positions (DIFF), lap X/Y, time left, track status and flags, weather, FIA messages (feed, penalties, track limits, investigations), team radio, PIT NOW and "Championship if it ended now". The Dashboard's LIVE banner and track conditions use it too.
- **Not in the free feed:** live car positions on the track map, live speed and pedals, and the time a car stands still in its pit box need an F1 TV subscription. Pit lane times are in the free feed and show live. The SPEED and PEDALS columns are hidden, and the track map shows flags and sector times without cars, with a note. The gap chart starts from when the page first connected during the session.
- **Feed status pill** in the session bar: **F1 feed live** (green; hover over it on a laptop for the time of the last update), **No updates for 1 min** (amber: still connected but nothing new for over 45 seconds, normal during a red flag), **Reconnecting in 6 s** (red, with **Retry now**) or **Offline**. While it reconnects, the page keeps showing the last timing it received instead of going blank.
- **History kept across reloads:** laps recorded from the feed (used by the gap chart and last-lap sector colours) are saved on the device for the current session, so a reload, a dropped connection or reopening the app carries on where it left off. Only the latest session is kept.
- **TV delay:** F1's feed is usually 30 to 60 seconds ahead of TV and streams. Pick a delay (off, 10, 20, 30, 45, 60, 90 or 120 seconds) on Live Timing or in Settings and the feed is held back by that much, so overtakes and flags appear when you see them. It applies to timing from F1's feed, not to OpenF1 data.
- **After the session:** about 30 minutes after it ends, OpenF1 opens up again and the page switches back to full OpenF1 data on its own, including the track map replay and the complete gap chart.
- **If F1's feed is unavailable** (it is unofficial and can change), pages show a "paused while the session is live" message with the estimated time free access returns and a countdown, check OpenF1 every 2 minutes, and fill in by themselves.
- **With an OpenF1 token** (paid supporter plan), the app keeps using OpenF1 during live sessions, including live car positions and car data.

**Timing tower** (one table, no separate car data or tyre strategy panels)

- Position, gap and interval (interval only in races), last lap (**Out lap** for a car leaving the garage), and best lap, with the session's fastest lap in a purple pill.
- Sector 1, 2 and 3 times for each driver's latest lap, each with a **mini-sector bar** underneath: yellow, green for a personal best, purple for the overall best, blue in the pit lane. While live they fill in as the car goes round. A small coloured marker on each heading matches the sector colours on the track map.
- Status tags in the last-lap column: **IN PIT** and **PIT OUT** while a car is in the pit lane, **STOP** when it is stopped out on track (0 km/h), and **RETIRED**, **DNS** or **DSQ** from the official classification (checked every minute while live). Retired rows are dimmed. In a race, a stopped or parked car that has not started a lap for 4 minutes while others have is marked RETIRED until the official result arrives.
- **Tyre history**: every set used, oldest first, as its age in laps followed by the tyre (for example "3 S  33 M"), with the current set in bold.
- **DIFF** (races and sprints): places gained (green ↑) or lost (red ↓) against the starting grid.
- **Speed** and **pedals** (throttle and brake bars) from live car data; without live data they show 0. Hidden while timing comes from Formula 1's free feed, which does not carry car data.
- **DRS tag** next to the speed when DRS is open (green) or available in the zone (outlined), for 2025 and earlier sessions. DRS no longer exists from 2026 (it was replaced by overtake mode); the tag would then read OVERTAKE, but stays hidden until OpenF1's 2026 car data is confirmed to report overtake mode. Needs live car data, so an OpenF1 token.
- **PIT NOW** (live races and sprints): where each car would rejoin if it pitted this lap, as its position and the car it would be behind (for example "P7 · HAM +1.7"). Worked out from its gap to the leader plus the circuit's pit loss, using the smaller safety car or VSC figure while the race is neutralised. Rejoining within a second of another car shows in amber with a ⚠ (traffic). Cars in the pits, retired cars and lapped cars are left out.
- POS and DRIVER stay pinned when the table scrolls sideways on narrower screens. With every column filled, the whole table fits from about 1366 px wide.
- Before a race or sprint starts, the tower follows the official **starting grid** (penalties included, from the matching qualifying session; the qualifying order until the grid is published) and shows each driver's qualifying lap.

**Qualifying** (qualifying, sprint qualifying and shootouts)

- The timing tower gets **Q1**, **Q2** and **Q3** columns with each driver's best time in each part, and the gap is to the fastest time in the current part (or, once finished, the last part the driver ran).
- While live, the cars in the drop zone are shaded with a line at the cut, so you can see who is out if nothing changes. Knocked-out drivers are dimmed with an **OUT Q1** or **OUT Q2** tag.
- Once finished, lines mark where Q1 and Q2 cut, using the number of cars in each part (22, 16 and 10 in 2026). Live from F1's feed; after the session from OpenF1's classification.

**Best sectors** (every session once times are in)

- Each driver's best time in sector 1, 2 and 3, ranked across the field with the quickest in purple and the gap to it, and each driver's **ideal lap** (their three best sectors added up, usually set on different laps). The header gives the field's ideal lap from the three quickest sectors and who set them. The top five by default, **Show all** for everyone; your favourite is highlighted. During live sessions Formula 1's feed sends each driver's best sectors directly, so laps from before the page was open count too. Hidden in spoiler-free mode.

**Top speeds** (every session once speeds are in)

- Each driver's highest speed at Formula 1's measuring points: intermediate 1, intermediate 2, the finish line and the speed trap, fastest in purple with the gap in km/h. Same layout as Best sectors: top five by default, **Show all** for everyone, your favourite highlighted. During live sessions the speeds come from Formula 1's feed (all four points, including laps from before the page was open); afterwards from OpenF1's laps, which have no finish-line speed, so that column is left out. Hidden in spoiler-free mode.

**Championship if it ended now** (live races and sprints)

- Drivers' and constructors' standings recalculated from the current order: points before this session plus what each current position would score (25 to 1, or 8 to 1 in a sprint), with places gained or lost in the championship and the gap to the leader. Retired cars score nothing. Shows the top 10 drivers and top 5 teams plus your favourites, and steps aside once the official standings include the session.

**Gap to leader** (races and sprints)

- Each driver's gap to the leader at the end of every lap, in team colours (the second car of a team dashed), top 10 by default with a button for everyone, and a hover tooltip with every gap on that lap. Pit stops show as jumps and safety cars squeeze the lines together. It uses the lap data Live Timing already loads, so it costs no extra requests.

**Positions lap by lap** (races and sprints)

- One line per driver from the grid to the latest lap, in team colours (the second car of a team dashed), top 10 by default with a button for everyone, and a hover tooltip with the order on that lap. During a live race the lap axis spans the full race distance and fills in from the left.
- Live without an OpenF1 token it comes from Formula 1's free lap-by-lap positions, so it is complete from the start even if you open the page mid-race (the gap chart above only has laps since you opened the page, because the free feed has no lap-by-lap gaps). After the session it comes from OpenF1. Live with an OpenF1 token it appears after the session.

**Pit stops** (races and sprints)

- Every stop, newest first: lap, driver, **stationary** time (standing still in the box), **pit lane** time (entry to exit, the time a stop really costs) and which stop it was for that driver. The fastest stop of the session is in a purple pill and in the panel header. Top 10 with "Show all".
- From OpenF1. Stationary times can arrive a few hours after a 2026 session ("later" until then).
- During a live session read from Formula 1's free feed, each stop appears as it happens with its pit lane time, and the header shows the quickest pit lane time. The stationary time is not in that feed ("later" until OpenF1 has it). The feed only repeats each driver's latest stop, so stops made before you opened Pit Wall are missing until OpenF1 has the full list, about 30 minutes after the session; stops are kept on the device, so a reload does not lose them.

**Tyre strategy** (races and sprints)

- One row per driver in race order, with each stint as a bar in its tyre colour across the race laps, labelled with the tyre and its length (for example "M 18"). Used sets (fitted with laps already on them) are striped, and the joins between bars are pit stops. On touch screens the bars are 24px tall, so they are easy to tap. Hover or tap a stint for its laps and the tyre's age. Live, the current stint grows lap by lap.

**Long-run pace** (practice)

- Each driver's longest run on one set of tyres, fastest average first: tyre, laps in the run, average lap, gap to the fastest average with a bar, time lost per lap over the run, and best lap in the run. Tabs filter by tyre when more than one was used.
- Only representative laps count: the out-lap, in-lap and laps more than 7% slower than the best in the run (traffic, cool-down) are left out, and a run needs at least 5 laps. Long runs are the usual guide to race pace on Fridays, since the fastest single laps are set on low fuel. They do not account for different fuel loads.

**Track map**

- The circuit with numbered turns and the start/finish line, and every car moving on it in team colours: your favourite driver ringed in gold, your team's cars in white. Tap a car to open that driver's page.
- The three timing sectors in their own colours: **S1 red, S2 light blue, S3 yellow**, the same everywhere sectors appear. The sector lines are worked out from where a car crossed them on a clean lap. The Sectors button turns the colours and the sector top 3 off.
- A top 3 for each sector above the map: each driver's best sector time so far, with a team-coloured driver tile, plus your favourite driver's position and gap if they are outside the top 3.
- Flags stand out: the flagged part of the track glows yellow (or orange for double yellow) with a dashed black stripe, so it still shows on the yellow sector; the whole track pulses red under a red flag and turns dashed amber behind the safety car; and a banner says what is happening and where (for example "Yellow flag · Turn 2").
- Live, it plays about 15 seconds behind (less with a bigger request budget) so cars move smoothly between position updates. For finished sessions, a replay bar lets you scrub to any moment and play at 1×, 4× or 8×.

**Team radio**

- Cards with the driver's photo and a mic button to play, name, the lap it was sent on, date and time, a playback timer (for example 0:04 / 0:09) and a progress bar. One clip plays at a time; audio only.
- Filter by driver, your driver or your team.

**FIA race control and stewards**

- Every official message, newest first (the newest 8 at first, 5 on a phone, with **Show 10 more** and **Show less**), in plain English with the reason underneath (for example "Turn 4 incident involving VER and NOR · Causing a collision"), and the exact official wording one tap away.
- Labelled Penalty, Under Investigation, Noted, No Further Action, Track Limits, Flag, Safety Car, Session or Info. The All tab hides routine sector and blue flag messages unless you choose to show them.
- Filter by type, by driver, by your favourite driver or by your favourite team.
- Penalties this session (with whether each is marked as served).
- **Track limits**: totals for the session (lap times deleted, drivers, the corner with most deletions), then each driver with a bar of deletions (in races it turns amber at 3 and red from 4), the corner where most happened, and badges for a black and white flag or a track limits penalty, shown only when the FIA actually issued them. Top 8 with "Show all".
- **Under investigation**: each open incident in plain English with the reason, lap and time, the drivers in team colours, and whether the decision is pending or comes after the race or session.

### Race and circuit pages

Open any race from the Calendar (or anywhere a race name links). Addresses: `#/race/20` follows the season picker, `#/race/2023/21` is a specific season.

- **Results:** podium, full race results (grid, places gained or lost, laps, time or status, fastest lap, points), sprint results on sprint weekends and qualifying (Q1, Q2, Q3), with links to the previous and next race. Upcoming races show the weekend schedule instead (each session's weekday and date over its time, in your time zone), with an **Add to calendar** button.
- **Right after a race**, before Jolpica has published it, the results table comes from F1 timing data (OpenF1's classification, with grid positions from its starting grid) and is labelled **Updated after <race> · F1 timing**. A driver who changed team during the season is listed under the team they drove for in that race. Fastest laps and qualifying appear once Jolpica has the round.
- **Circuit overview:**
  - Track map with numbered turns, the three timing sectors in the same colours as on Live Timing (sector lines placed from the fastest lap of that weekend), the start/finish line and the direction of travel.
  - **Before a weekend has run any laps** (an upcoming race), the sector lines come from the latest earlier weekend at the same circuit, and the note under the map names the year (for example "from the fastest lap of the 2025 weekend here, until this weekend's first session"). The app checks again every 30 minutes, so the weekend's own lines replace them after its first session.
  - **A circuit MultiViewer has no layout for** (a new venue such as Madring, or one F1 has not raced at for years such as Sepang) is drawn from OpenF1's recorded car positions on the weekend's fastest lap (qualifying if it has run), with the start/finish line where that lap began. These maps have the sectors and the direction of travel but no turn numbers or pit stop time loss, so those facts show "-". The same outline is used on the Dashboard's next-race card and the Live Timing map, where flags for individual marshal sectors cannot be shown.
  - Lap length (measured along the recorded track outline, so it can be a little off the official figure), number of turns, circuit type (permanent, street or temporary road course), race laps and distance, and pit stop time loss normally and under safety car / VSC.
  - History from every Grand Prix held there: first Grand Prix, how many have been held, how often the pole sitter won, the win from furthest back, the fastest race lap on record (fastest laps are recorded from 2004, and layouts change over the years), most wins by a driver and by a team, and the last six winners with grid slot and pole sitter.
  - A link to a map of the area.
- **Weekend weather:** one card per day, in local track time, with that day's sessions: conditions, high and low temperature, rain and wind. A forecast (with rain chance) once the weekend is within about 16 days, and the recorded weather for past races.
- **Race story** (finished races and sprints from 2023 onward): the race as a timeline, lap by lap, for the race or sprint tab you are on:
  - **Start:** who led lap 1, and from where on the grid.
  - **Lead changes:** the leader is the first car across the line on each lap. Back-and-forth swaps between the same two drivers a few laps apart show as one **Battle for the lead** (for example Russell and Verstappen swapping the lead 6 times from lap 28 to lap 38 in Las Vegas, 2026).
  - **Safety car, virtual safety car and red flag** periods, with the laps they covered.
  - **Pit stops** with the tyres taken off and fitted and the stop time (for example "Soft to Medium · 2.4 s stop"). Stops by drivers outside the top five are hidden behind **Show all pit stops**; your favourite driver's are always shown.
  - **Stewards' penalties** with the reason, **retirements** with the cause where known, the **fastest lap** and the **finish** with the winning margin.
  - Your favourite driver's moments are highlighted. Sources: OpenF1 positions, laps, pit stops, tyres and race control messages, plus the classification.
- **Lap time comparison** (from the first session of a weekend, 2023 onward): pick a session (FP1, FP2, FP3, sprint qualifying, sprint, qualifying or race) and two drivers.
  - One line per driver (the second dashed), lower is faster. Pit stops are marked under the chart, a dot in the tyre's colour marks each new set, and laps far slower than normal pace (safety car, cool-down laps) sit at the top edge so they do not squash the rest.
  - Hover or tap a lap for both drivers' times, the tyre and how many laps old it was, and who was quicker.
  - In races and sprints: the average gap over the laps both drivers did at full pace (pit laps left out). In practice and qualifying, where drivers run different programmes, it compares best laps instead. A lap whose time race control deleted (track limits, yellow flags) does not count as a best or fastest lap, here and in the view below, but still shows in the chart and the table.
  - Drivers are listed in finishing order for races, by best lap otherwise; your favourite is picked first. **Show laps as a table** lists every lap.
- **Fastest laps compared** (the lap time comparison's second view, "Fastest laps: speed and gap"): the same two drivers and session, their fastest laps point by point from OpenF1 car data (about 4 readings a second). A track map coloured by who was quicker in each of 25 parts of the lap, and charts along the lap for speed, the gap between them, throttle and braking, with a hover or tap tooltip showing both speeds, gears and who was ahead there. Both laps are put on one road from the cars' speeds and measured positions, and lined up in time at the start, the sector lines and the finish (`onOneRoad` in `src/lib/lapRival.ts`, the same maths as the 3D car's rival), because OpenF1's start of a lap can be a second off. So the gap matches the official times there and is an estimate in between: usually to about a tenth of a second, but it can be further off in slow corners or where OpenF1's readings froze. Without positions for both cars the laps are lined up in metres instead, which can be seconds off in slow corners; the page then says so. Where OpenF1 has no speeds for more than two seconds, the lines stop and the gap follows the car's measured positions; the text under the chart says so. Without positions either, the laps are not compared.
- **Pit stops** (finished races and sprints from 2023 onward): every stop ranked by stationary time, fastest first, with the lap and the tyres taken off and fitted (for example soft to medium). A line above the table gives the fastest stop and the typical stop (the middle time). Stops of 6 seconds or more are marked long and left out of the typical time, so one unusually long stop does not decide it; OpenF1 does not record why a stop was long. The top 10 and your favourite are shown, with a button for all stops. If OpenF1 has no stationary times for a race, stops are ranked by time in the pit lane instead, and the card says so (pit lane time depends on the circuit, so it is only used within one race).
- **Race pace and tyre wear** (finished races and sprints from 2023 onward): drivers ranked by their typical lap at race pace (the middle lap time, leaving out the first lap, pit laps and laps more than 7% slower than that tyre set's best: safety car, virtual safety car and traffic), with the gap to the best and, for every stint, the tyre, the laps that count and the time lost per lap (a straight-line fit over 5 or more laps; fuel burning off makes cars faster, so it can be below zero). The top 10 and your favourite are shown, with a button for everyone. A leader managing the gap often looks slower than the cars fighting behind, so treat small gaps with care.
- **About the circuit:** a short Wikipedia summary at the bottom of the circuit card (named by the article Jolpica links to, which for some circuits is the race's article).
- **Tyre strategy** (finished races and sprints from 2023 onward): the same chart as on Live Timing, in finishing order, for the race or sprint tab you are on.
- **Positions lap by lap** (finished races and sprints from 2023 onward): one line per driver in team colours (team-mates share a colour, the second car is dashed), the top 10 by default with a button for everyone, and a hover tooltip with the order on each lap. These are positions on track, so post-race penalties are not reflected; the results table has the official classification.

### Favourites: Driver tab

Pick a favourite driver from the cards on this tab (photo, team and championship position), with the star on the Drivers page or in Settings. They are highlighted in the standings, Live Timing and the FIA feed, and the **Favourites** page shows:

- Championship position, points and gaps to the drivers around them.
- Season stats: wins, podiums, poles, front-row starts, fastest laps, points finishes, average finish, average grid, positions gained, DNFs, sprint points and points per race.
- Grid vs finish chart for every round, with DNFs marked.
- Compare with the team-mate or any other driver: points, ahead in races, ahead in qualifying, wins and podiums.
- Title maths: whether they can still win the championship with the points left.
- Career totals: starts, wins, podiums, poles, fastest laps, titles and career points.
- History at the next circuit.
- Race-by-race results for Grands Prix, sprints and qualifying.
- This weekend's session results and the latest team radio, as the same cards used on Live Timing (photo, play button, lap, date and time).
- **Live section** during any session: position, gaps to the cars ahead and behind with the change over the last lap, tyre, pit stops, lap time chart, sector times, car data, overtakes made and lost (races), FIA messages about them and team radio. An optional live track map (Settings) shows where they are on the circuit.

### Favourites: Team tab

Pick a favourite team from the cards on this tab, with the flag button in the Constructors' standings or in Settings. Its drivers are tinted in the standings and Live Timing, and the **Team** tab shows:

- Constructors' position, points and gaps.
- Season stats: wins, podiums, one-two finishes, double points finishes, poles, front-row starts, fastest laps, DNFs, best result, average finish, points per race and sprint points.
- Points per round, split between the two drivers.
- Team-mate comparison and constructors' title maths.
- The team's history at the next circuit.
- Race-by-race results for both cars.
- This weekend's session results for both drivers and their team radio, as radio cards.
- **Live view** during sessions: both cars side by side, team FIA messages and team radio.

### Alerts

While the app is open and a session is live, pop-up alerts tell you when your favourite driver changes position, pits, or gets an FIA decision (penalty, investigation, noted, no further action, track limits). You can also turn on device notifications in Settings; they arrive while the app is open or in the background, not after it has been closed.

### Standings, Calendar and Drivers

- **Standings:** full Drivers' and Constructors' tables, with your favourites highlighted and the flag button to pick a team. Driver and team names open their pages (see below). In the hours after a race, before Jolpica publishes it, the tables come from OpenF1's championship standings after that race and carry an **Updated after <race> · F1 timing** label; hover over it for the details. Jolpica's confirmed standings replace them automatically. Once a title is decided, the champion driver and team carry a gold **Champion** tag; hover over it for when it was decided.
  - **Movement:** a green ▲ or red ▼ beside each position shows places gained or lost since the round before (from Jolpica's table after that round), and a small "+18" under the points shows what was scored in it.
  - **Ties:** the lower of two entries level on points says "level" under its gap, and a note under the table gives the reason from Grand Prix results: the first finishing place, from wins down, where one has more. When those results do not explain the order (sprint results or another rule decided it), the note only says the order follows the official standings.
  - **Still to play for** (under the Constructors' table, while races are left): races and sprints left and the most points a driver (25 a race, 8 a sprint) and a team (43 and 15) can still score. The top 10 is split into groups: within a group the order can still change, and a group of one is a place already secured (or the **Champion**). Neighbours stay in one group while the gap between them is no more than the points left. Your favourites are in gold.
  - **Few starts:** a driver who started a quarter or fewer of the season's Grands Prix (once 6 have been held) has a tag such as "1 of 21 races" beside their name.
  - The "After round" heading names the round the tables are from, which can be a round behind the race results while Jolpica catches up.
- **Calendar:** it opens with the **race-week board**: **Last race** (the podium and a link to the full result), **Next race** (a countdown in days, hours and minutes to the race, every session of the weekend in your time zone with finished ones dimmed, **Open race page** and **Add this weekend to calendar**; it reads "This weekend" while the weekend is under way), and **Then** (the weekend after, with its sessions). Under the panels a strip has one block per round, coloured by the winning team and linking to the race, with the next race outlined. The number of panels follows the season: after the last race the board shows that race and a **season wrap-up** (the champion and their points, the Constructors' champion, the number of races, different winners and winning teams, wins by team as bars, the five drivers with most wins, sprint winners with their sprint wins, and a link to the season review; in spoiler-free mode it waits until the final race is revealed), and before a season's first race it shows the first race as next. On a narrow screen the next race comes first. Below the board, the **Timeline** tab (the default) lists every round with its dates, a Sprint badge, its place, the winner or the race time, and a "Today" line before the next race; in spoiler-free mode the hidden race shows no podium, no strip colour and no winner. The **Month** tab shows one month as a grid, Monday first. Each day has a dot per kind of session on it: practice (blue), qualifying including sprint qualifying (green), sprint (amber), and a small square for the race (red), so race days do not rely on colour alone. Race days are tinted red and today is outlined. Beside the grid (above it on a phone), the picked day lists each weekend's sessions with their times in your time zone, finished ones dimmed, a link to the race page and, on race day, the winner and team ("Winner hidden" in spoiler-free mode). **Prev day** and **Next day** step through the days and turn the month over when needed; a day with nothing on track offers the previous session day and the next one. Chips above (**All sessions**, **Practice**, **Qualifying**, **Sprint**, **Race**, each with its count) narrow both the grid and the day. A switch above the grid offers two more views: **Week** lists Monday to Sunday of the picked day's week, each day with its sessions and times (race days tinted, today outlined; the arrows move a week, and tapping a day opens it), and **Upcoming** lists every session still to come, grouped by weekend with its date and time (the first 12, then **Show all**; tapping a session opens its day). The filter chips apply to all three. During the season the tab opens on today; outside it, on the next race day (or the final race once the season is over), and **Go to today** returns from another month. The **Table** tab keeps the full table: every round with its **weekend** dates, from the first session to the race in your time zone ("27 – 29 Nov", "31 Oct – 2 Nov"), every session's weekday, day and time ("Practice 1 Fri 27 · 19:00"), and the winner (and their team) of each finished race. Sessions that start between midnight and 6 am in your time zone are tagged **☾ Overnight** on the board, the Month tab (the Week view shows a moon), the timeline and the table. Sessions that fall after midnight where you are show the next day, so a race in the Americas can read "Race Mon 26 · 01:30" in India. Tap a race name for its race and circuit page (see above). Right after a race, the winner shows from F1 timing data before Jolpica has published the result. An **Add remaining 2 races to calendar** button (the number follows the season) (or **Add season to calendar** before the season starts) downloads every session still to come.
- **On phones:** the Drivers' table shows position, driver, gap and points (the colour bar still shows the team), and the Calendar shows the board (next race first) and the timeline with each round's dates and winner; the Month tab puts the grid (or the week, or the upcoming list) above the picked day. The Table tab's session times are also on each race page. Wider tables can be swiped sideways.
- **Drivers:** every driver of the season as a card (see [Driver cards](#driver-cards)), with a link under it to the driver's page (see below) and the star to pick your favourite.
- **Pit stops by team** (2023 onward): below the standings, a button loads every finished race's pit stops and shows each team's typical stop (the middle stationary time, without stops of 6 seconds or more), fastest stop and number of stops. It reads one request per race, so it loads only when asked, and fills quickly for races held in Pit Wall's own OpenF1 copy. Hidden in spoiler-free mode while the standings are. Sprints are not included.

### Driver cards

- **Where:** a **Driver card** section on every driver page (with the explanation beside it), and the Drivers page, which shows every driver's card (tabs **Cards**, **Teams** and **Compare**), sortable by championship standing, overall rating or any one stat, and filterable by team. Under each card are an **Open <driver> profile** link, a **share** button and the favourite star; clicking the card itself turns it over. In spoiler-free mode the cards are covered, because they are worked out from the results, and the page lists only the drivers' names with the same link and star.
- **Compare:** pick any two drivers (by default your favourite, or the leader, against the next driver) to see their two cards side by side and a table with the overall rating and each stat: the 1 to 99 rating in bold with the real figure beside it (for example "19.5 pts" or "15 of 19 rounds"). Gold marks the higher rating; a line is left unmarked when the ratings are level or a driver does not yet have three starts.
- **The six stats** (this season so far, from Jolpica results): points per race, qualifying (average position), race finish (average position when classified), points finishes (share of starts in the top 10), finish rate (share of starts classified) and team-mate duel (rounds qualified ahead of the team-mate).
- **Ratings:** each stat is turned into a rating from 1 to 99 showing where the driver stands among everyone with at least three starts: 99 is the best of the field and higher is always better (gold 85 and up, green 70 and up, amber 50 and up). A rating follows the order of the field, not the size of the gaps. The real figure sits under it, and a small arrow shows how the rating moved since the previous round. Until a driver has three starts the card shows how many races are missing instead of ratings.
- **Overall rating:** the big number is a weighted mix of the six ratings: points per race 30%, race finish 20%, qualifying 15%, team-mate duel 15%, points finishes 10%, finish rate 10%. The weights are Pit Wall's own choice, not an official measure, so the order can differ from the championship (the card also shows the real position and points). The card says so.
- **Frame:** gold for the championship leader, silver for the rest of the top three, team colour for everyone else, and a plain frame for a driver still building.
- **Rating movement:** a small arrow next to the overall rating shows how much it moved since the previous round (for example ▲2).
- **Back of the card** (click, or the turn button for keyboards): a chart of the championship position or (switch) the overall rating after each round, best and lowest finish with the race, wins, podiums, poles and retirements, and the head-to-head with the team-mate (races ahead, qualifying ahead, points). It also credits the photo.
- **Photos:** each driver's lead Wikipedia photo when it is a freely licensed image on Wikimedia Commons (Creative Commons, public domain or the Open Government Licence), saved with its author and licence, credited on the back with a link to the licence. A driver without one gets a silhouette. Photos from formula1.com, teams or agencies are not used: a credit does not give permission to use them. See [Our own copy of the driver photos](DATA.md#our-own-copy-of-the-driver-photos).
- **Earlier rounds:** the **Cards after** picker shows every card as it stood after a chosen round, worked out from the results up to that round. Arrows compare with the round before it and the back's position chart ends there. It does not change the official standings: only the latest round uses them.
- **Team of the weekend:** above the cards, the five drivers whose overall rating rose most after the round shown (ties: more points that weekend), each with how far it rose, from what and the weekend's points. The biggest riser gets a gold card with a **Driver of the weekend** ribbon, the other four a gold-edged card with a **Top riser** ribbon (the section's own heading already says they are the team); on wide screens they sit side by side and spread across the full width, however many there are that weekend. Only drivers who started that round and had a rating before and after it count, and only rises (a rating can also move when others' results reorder the field, so someone who did not race is left out). The Dashboard shows the latest one as a short list (hidden in spoiler-free mode).
- **Share a card:** the share button draws the front of the card as an image (with the photo, at twice its size) with a strip underneath: "Pit Wall rating from race results. Unofficial, not a Formula 1 or FIA rating" and the site address. On a phone it opens the share menu; elsewhere it saves a PNG. Team cards can be shared the same way.
- **Team cards (Teams tab):** one card per constructor in championship order, with six stats rated 1 to 99 against the other teams once a team has run three rounds: points per round (races and sprints), qualifying (average of both cars), race finish, points finishes and reliability (shares of car starts), and driver pairing (how evenly the two regular drivers score; the figure is the points gap). The overall rating weights them 35%, 15%, 20%, 10%, 10% and 10% (Pit Wall's own choice). The front shows the two regular drivers' photos side by side (the same freely licensed photos as their own cards, credited on the back) with their names and points; the back has the same position or rating chart, wins, podiums, poles and retirements, the car name and engine (from formula1.com, for seasons Pit Wall has them for), and each driver's starts and points. **How team ratings work** above the cards explains each stat. **Cards after** works as for drivers.
- **Motion:** the card tilts and a soft foil shimmer follows the pointer; it is off for touch and when the device asks for reduced motion.

### Driver and team pages

Every driver and team has its own page, with the same layout as the Favourites tabs:

- **About cards:** driver, team and circuit pages show a short summary from Wikipedia (the article Jolpica links to). On a driver page the text sits beside the driver's card, which carries the photo (see [Driver cards](#driver-cards)), so there is no second photo; other pages use a photo from Wikimedia Commons only where there is a freely licensed one (logos and fair-use images are left out). Each card links to its Wikipedia article (and the photo's Commons page where there is a photo), notes the text licence (CC BY-SA 4.0) and that it may not include the latest results, and in spoiler-free mode driver and team cards are hidden until the weekend is revealed. If Wikipedia cannot be reached the card simply does not appear.
- **Driver page** (`#/driver/VER`, by three-letter code): season stats, grid vs finish, compare with any driver, title maths, career totals, history at the next circuit, race-by-race results, this weekend's sessions and team radio, plus the live section during sessions.
- **3D car** (`#/car/VER`, from **See the car in 3D** on a driver or team page): turn the car by dragging, zoom, switch between set views (**Cockpit** flies in to the steering wheel, where you can look around a little; the wheel is our own design and its display shows nothing real; the button of the view you are in is highlighted, until you turn the car away from it), choose a team (which opens its best placed driver) or a driver. One switch picks what to look at. **Overview** has the tyres and the wings, **Parts** pulls the car apart (the parts in view then carry their names, as many as fit), and **Air flow** and **Real lap** are below. You can open and close the flaps on both wings (**Straight mode** and **Corner mode**; 2026 onwards only, and how far they move is our own drawing, not a team's), choose soft, medium or hard tyres (only the colour of the band changes; it says nothing about what a driver raced on), and tap one of its 13 parts to read in plain words what it does. On a phone the parts are a row to swipe under the car, and with the phone sideways, or on a screen of 960 px or wider, the controls sit beside it. The car's shape is Pit Wall's own, built by `scripts/car3d/build_car.py` in Blender, and the same for every team, with no logos or sponsors (the words on the tyres are our own); its soft shadows are worked out in Blender and stored in the model, so phones do not have to; only the paint and the number follow the driver and the season. When the page opens the car makes one slow turn of about five seconds to the front view; any touch ends it, and it is off for people who prefer less motion. Each 2026 team's paint follows the main colour areas of its real car, matched by eye to photos from launches and testing (`src/lib/carPaint.ts` and `carPatterns.ts`), and earlier seasons use the team colour on black.
  - **Air flow** (`src/lib/carAir.ts`): lines of air around the car, smooth in blue and messy in yellow, with white arrows for downforce (front wing, floor, rear wing) and a red one for drag. Two rules are real physics: the force grows with the square of the speed, from 100 to 300 km/h, and in step with the thickness (density) of the air. **Race air** lists the season's finished races (2023 onward) and works out the density from the average of OpenF1's temperature, pressure and humidity readings between the race session's scheduled start and end, compared with standard air (15 °C, 1013.25 mbar, dry). Without readings the arrows stay at standard air and the page says so. Three numbers sit under the slider, and three more for a race: the push per m² (dynamic pressure, half the density times the speed squared, as the weight in kg that presses as hard), the power it takes to push through the air compared with 100 km/h in the same air (the speed ratio cubed) and the air's density; then the race's top speed (the highest reading of any car at the two intermediates or the speed trap, whichever is fastest there), and its average wind and temperature. Wind is not part of the push. How much downforce or drag a team's car makes is not public, so the page shows no number for it. It compares the same car at the same speed: teams fit bigger wings where the air is thin, and that is not shown. The path of the air, how long the arrows are next to each other and how much they shrink with the flaps open are drawn by hand, not calculated, and are the same for every team; the page says so. **Part** says what the air does at one part. The picture stays dark in the light theme too, so the pale lines and arrows show. **Slipstream** and **Dirty air** show a plain grey car in the trail: **Slipstream** compares the drag of both cars on a straight, **Dirty air** the grip of both in a corner, and **Gap** moves the grey car (drawn closer than in a race); both cars drive in the same air, so Race air is hidden there. The flaps open only with Slipstream. The air stands still for people who prefer less motion, and nothing is redrawn while the car is off the screen.
  - **Real lap** (`src/components/RealLap.tsx`): the driver's fastest lap in Grand Prix qualifying of a finished race (2023 onward), played at its real speed from OpenF1's car readings (about 4 a second). Laps whose time race control deleted do not count. **Driver** looks out from the seat, **Wheel** at the steering wheel, and **Chase** follows on the road about 7 metres behind, so the car turns in front of you in corners. **Side**, **Rear** and **Top** turn around the car, with the air of the Air flow view. The steering wheel's display shows the real speed, gear, throttle, brake and lap time; which revs light its lamps is our choice. The road (`src/lib/lapRoad.ts`, `carRoad.ts`) follows the line the car drove, height included, from OpenF1's positions, smoothed; its width, kerbs and surroundings are drawn. OpenF1 has no steering angle, so the steering wheel and the front wheels turn with the bends in that line (`src/lib/carSteer.ts`), by an amount we chose. The fingers pull a paddle at each gear change in the readings; the thumbs press a button on long straights, which is drawn, since OpenF1 does not record presses (`src/lib/lapHands.ts`). The wing flaps and the tyre colour do not follow the lap. Where the readings have a hole of more than two seconds, the numbers show "-". For people who prefer less motion the lap waits until they press **Play**. **Rival** puts a second driver's fastest qualifying lap from the same race on the same road, as a see-through car in the team's colour, or white for a teammate (`src/lib/lapRival.ts`, `carGhost.ts`). Both laps start at the line together, so the picture shows who is where after the same time, and the gap is how many seconds later (or earlier) the rival passes the same place. At the start, the sector lines and the finish the gap is the official one; in between it is worked out from positions about four times a second. OpenF1's start of a lap can be a second off, so those official times also set the rival's clock right. Tested by leaving the sector lines out for 52 pairs of real 2026 laps (24 laps, five tracks), it was off there by 0.05 s or less in half the cases and about 0.1 s at most. Where OpenF1's readings freeze and its positions run on, it can be further off: in one of those 24 laps by over a second for about six seconds. When either car has no readings for a moment, the gap shows "-". Under the slider, on the same time scale, a line shows that gap over the whole lap (above zero the driver whose lap it is, is ahead) with the corner numbers below it; tapping it moves the car there, and it stops where the gap is not known. Its scale never spans less than half a second and nobody is named as ahead by less than 0.2 s, because in slow corners the gap can be about that far off. A table shows both drivers' official sector times and the difference, when OpenF1 has all of them. Corner numbers and places come from MultiViewer's track layout, and are missing where it has none. From the driver's seat the rival fades away when it is right beside you, and with **Chase** when it is just behind you, or it would hide your car.
- **Team page** (`#/team/ferrari`, by team id): the car name and engine under the team name (from formula1.com, where Pit Wall has them for the season), season stats, points per round, team-mate comparison, constructors' title maths, history at the next circuit, race-by-race results for both cars, this weekend's sessions and team radio, plus both cars live during sessions.

For a driver or team that isn't your favourite, the page has a back link instead of the Driver | Team tabs, highlights Drivers or Standings in the menu, and shows an empty ☆ or ⚑ to make it your favourite. Only your favourite driver triggers alerts. Each page has its own address, so you can bookmark or share it, and it follows the season picker (for example 2024 stats).

Where names link to (driver page, team page or race results page):

| Where | Driver page | Team page | Race results page |
| --- | --- | --- | --- |
| Dashboard | Names in the Drivers' Championship table, Last race podium | Constructors' bars, Team column of the drivers' table, Last race podium | Last race name, each round in the calendar strip |
| Live Timing | Codes in the timing tower, cars on the track map, drivers in the sector top 3, driver chips under FIA messages, names on the team radio cards | | |
| Driver and team pages | Driver names on the team radio cards | | Race names in the race-by-race tables, seasons in the circuit history tables |
| Standings | Driver names | Team names | |
| Calendar | Winner of each finished race | Winner's team | Race names |
| Race and circuit pages | Podium and every driver in the race, sprint and qualifying tables; lap record holder; recent winners and pole sitters | Podium teams, team names in those tables, recent winners' teams | Previous and next race; seasons in the recent winners table |
| Drivers | The favourite's star under their card is filled | | |

Notes:

- Race results addresses come in two forms. `#/race/20` follows the season picker (used by the Dashboard and Calendar). `#/race/2023/21` carries its own season (used by the circuit history tables), and its previous and next links stay in that season.
- Every link has a faint underline, so it is clear what you can tap (there is no hover on a tablet); the underline brightens on hover or keyboard focus.
- **Title what-if:** under Title maths, shown while the title is still open for the driver (a rival can still be caught, or the driver leads by less than the points left). Choose a rival (the leader, or the closest chaser for the leader) and a finishing position for each driver, from P1 to outside the points. Both take that position in every remaining Grand Prix and sprint (25 to 1 points, 8 to 1 in sprints, no fastest-lap point), and the card shows each driver's final points, who would be champion, and the lowest position the driver can have and still finish ahead. A tie on points is reported as level, because countback (most wins first) is not modelled. It is a guide: real seasons are messier.

### Watching on TV or later

- **TV delay:** see [During live sessions](#during-live-sessions).
- **Spoiler-free mode** (Settings): hides the latest race weekend until you press **Reveal**. Its sessions on Live Timing, its race page and the Dashboard's last race card are covered, and once its sprint or race has started so are the standings, the title fight chart and the winner on the Calendar (the Calendar board also hides that race's podium and its strip colour, and the Month tab shows "Winner hidden"). Alerts for your favourite driver are paused too. Reveal opens that weekend only; when the next weekend starts, protection moves on to it. Settings has **Hide it again**.

### Session reminders

- Tap the bell beside a session still to come (Dashboard weekend schedule, the Calendar board, and the Month tab's day panel and Upcoming list) to be reminded 15 minutes before it starts. The bell fills in amber when a reminder is on; tap it again to turn it off.
- When it is time, Pit Wall shows a pop-up and, if you allow notifications (the browser asks the first time you set a reminder), a system notification. If you block notifications you still get the pop-up inside Pit Wall.
- Reminders are kept on this device (and with your account when signed in) and fire **only while Pit Wall is open** (in a tab, or the installed app running). Pit Wall has no server to wake your phone, so for a reminder with the app closed use **Add to calendar** and your calendar's own alerts.
- **Remind me for the whole weekend** (under Add to calendar on the Dashboard's next race card and the Calendar's next race panel) sets a reminder for every session of the weekend still to come; it then reads "Reminders on for all 5 sessions", and tapping it again turns them all off. Partway through a weekend it covers the sessions left.
- A reminder that has gone off is removed. One missed by more than 10 minutes (Pit Wall was closed at the time) is removed without a notification.

### Add to calendar

- Buttons on the Dashboard's next race card, upcoming race pages and the Calendar download a standard calendar file (.ics) that Google Calendar, Apple Calendar and Outlook can import. Each session is its own event, with the circuit as the location and a link back to Pit Wall.
- Times are exact start times in UTC, so your calendar shows them in your own time zone. End times are estimates (the usual session length), and the file is a one-off download: if F1 moves a session later, download it again.

### Season review

Open it from **Season review →** on the Standings page (or `#/review`; after the final race, also from the Dashboard). It follows the season picker, so any past season can be reviewed, and for the season in progress it is the story so far ("21 of 23 Grands Prix").

- **Champions:** the same banner as the Dashboard, once a title is decided.
- **Highlights:** how many different Grand Prix winners, most wins, most poles, most podiums, the biggest climb in one race (grid to finish), the closest win (gap to second), most retirements, most one-twos and most sprint wins. Each links to the driver, team or race.
- **Drivers:** every driver's points, wins, podiums, poles, fastest laps, best and average finish, retirements (Grands Prix not classified) and places gained or lost from the grid.
- **Team-mate battles:** for each team's regular pair (the two drivers with the most Grands Prix for it), who finished ahead in races they both started, who qualified ahead, and points, with bars in the team colour, plus the typical qualifying gap between the pair: the middle of the per-round gaps, each taken in the last qualifying session both drivers set a time in, as a share of the lap and in seconds. The middle is used so one wet session or crash does not decide it.
- **Teams:** points, wins, podiums, one-twos and best result.

Figures are for Grands Prix, except points, which include sprints. A driver who changed team during the season is listed with the team of their latest race.

### Between a race and Jolpica

Jolpica can take hours to publish a race, or longer when it is having trouble. Until it does, standings, the title chart, the last race card, the Calendar winner and the race page use Formula 1 timing data from OpenF1 (the official classification, the starting grid and OpenF1's championship standings), marked **Updated after <race> · F1 timing**. If Jolpica is behind by more than one race, every missing weekend (up to four) is filled in, oldest first, with the points added up across them and OpenF1's own championship table correcting the final totals; the note then names every race it covers. Jolpica's confirmed data replaces all of this automatically as soon as it has it. Only OpenF1's data from 2023 onward can be used this way.

### Between seasons

- **After the final race:** the Dashboard says the season is complete and links to its review. As soon as the next season's calendar is published, it counts down to the opener instead.
- **Before a new season's first race:** Jolpica moves its "current" season to the new year before any race is run. Until the first race, the standings, results, title chart, last race card, champions banner and season review show the season before, labelled **Final <year> standings** (hover for why), while the Calendar shows the new season. If the new calendar is not out yet, the Dashboard and Calendar say so.
- **Season picker:** labelled from the data (for example "2027 (current)"), so around New Year it never shows the same season twice. After the last race of a season, the next one is added at the top (for example "2027 (next)") as soon as Jolpica has its calendar, which can be weeks before Jolpica moves its current season on. Picking it shows that calendar and the countdown to its first race; once it becomes the current season, the picker switches back to "current" by itself.

### Phone notifications

**Settings, Phone notifications** turns on notifications that arrive even when Pit Wall is closed: session reminders (races and sprints, plus qualifying, or every session; 15, 30 or 60 minutes before), results when they are in (no names with spoiler-free mode on) and messages from Pit Wall's admins. No account is needed; **Send a test** checks the device. On iPhone and iPad, Pit Wall must be on the Home Screen first. Live race alerts still need the app open. How it works and the one-time setup: [NOTIFICATIONS.md](NOTIFICATIONS.md).

### How to use

The **?** button in the header (next to Settings) opens a guide to the app, also linked from the footer of every page. It covers getting started (favourites, installing, alerts), race day (where live data comes from, the feed status pill, what needs F1 TV), reading Live Timing (mini-sector, sector, tyre and fastest-lap colours, the tags and columns, qualifying, long runs and the race charts), watching later (TV delay and spoiler-free mode), planning ahead and common questions, and ends with a **Send feedback** form (a bug, an idea or something else, with an optional email for a reply; no account needed) whose messages go to the admins. The examples on it use the same styles as the app.

### Settings

- **Account (optional):** sign in by email link or with Google so favourites, alerts, the track map setting, spoiler-free mode, theme and session reminders follow you between devices; sign out, Sync now, and Delete account. When signed in, a round badge with your initial in the top right opens a menu with your account, role, Settings, the Admin page (admins) and Sign out; signed out, the same place shows **Sign in**. The super admin and admins also get an **Admin** tab and a link to the Admin page: the site notice, phone notifications, feature switches, feedback, usage, data health, accounts and the activity log (see [Admin tools](SIGN-IN.md#admin-tools)). Shown only when the site has a Supabase project connected (see [Sign-in (optional)](SIGN-IN.md#sign-in-optional)).
- Favourite driver and favourite team.
- Alerts on or off, and device notifications.
- Live track map on the Favourites driver page on or off (Live Timing always has its own map).
- **Watching on TV or later:** TV delay and spoiler-free mode (see above).
- **Appearance:** **Dark** (the default), **Light**, or **Auto**, which follows your device's light or dark setting and changes with it. Track maps stay dark in both themes, and the hard tyre shows as silver on the light theme so it stands out from the page.
- **Data copy:** how long ago Pit Wall's own copy of the Jolpica data was fetched, and a note when it is more than 12 hours old (the refresh has missed several runs).
- Optional OpenF1 access token and request budget. OpenF1 allows 30 requests a minute (3 a second) for free use and 60 a minute (6 a second) with its paid supporter plan; the per-second cap follows the per-minute setting. At the default 30 Live Timing stays just under it, and at 60 or more everything updates up to twice as often. Without a token, live sessions use Formula 1's free feed instead (see [During live sessions](#during-live-sessions)).
- Clear cached data.
- **About:** where the data comes from, and the version you are running and its build code (the exact deploy), with a **What's new** link to the [changelog](../CHANGELOG.md).

Settings are saved on each device. When signed in, the ones listed under Account also follow the account; the OpenF1 token and request budget, device notifications and TV delay always stay on the device.

### Works everywhere

- Laptop layout with a top menu; tablet and phone layout with a bottom menu and large touch targets.
- **On phones** (screens under 600px wide):
  - The header fits on one row: logo, season picker, refresh, **?** (How to use) and settings (or, signed in, the account badge), down to 360px wide.
  - The bottom menu uses short labels: Home, Live, Faves, Standings, Calendar, Drivers.
  - Cards, padding and headings are a little tighter, and every page fits the screen width with no sideways scrolling (checked at 390px and 360px wide).
  - Wide tables such as the timing tower swipe sideways, with POS and DRIVER pinned on the left.
  - The FIA feed on Live Timing starts with the newest 5 messages, with **Show 10 more** and **Show less**.
- **Accessibility:** every page is checked automatically with [axe](https://github.com/dequelabs/axe-core) against WCAG 2.1 A and AA, in the dark and light themes at laptop and phone width, before each deploy (`tests/e2e/a11y.spec.ts`). Text meets 4.5:1 contrast in both themes, the bottom menu links and season picker have names for screen readers, and keyboard focus is outlined. An automated check finds only part of what matters, so it has not replaced testing with a screen reader.
- Installable on Android (and desktop Chrome or Edge) and opens offline with the last loaded standings, calendar, circuit layouts and weather. There is also a free **Android app** (see [Use it on your Android tablet or phone](../README.md#on-an-android-tablet-or-phone)).
- The short address https://sarthak125.github.io/ forwards to Pit Wall.
- When a new version is published, a banner says "A new version of Pit Wall is ready" with a **Reload** button (or **Later**). The app checks when you open it, when you come back to it, and every 30 minutes. If the 3D car's file is gone because of an update, the car page loads the new version by itself, once, which takes a few seconds. It asks first when Pit Wall is also open in another tab, because that tab would reload too.
- **Light or dark:** pick a theme in Settings (see above). The choice is applied before the page first draws, so there is no flash of the other theme.
- Season picker for standings, results, the calendar and the season review from previous years.
- All times in the device's local time zone, named in everyday words (for example "Times in India Standard Time"); weather days use the circuit's local date.
- Text is about 10% larger on laptops and 5% larger on tablets, for reading from a distance. Phones use the normal size so more fits on screen.
