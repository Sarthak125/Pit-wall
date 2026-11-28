# Phone notifications

Notifications that arrive on a phone, tablet or computer even when Pit Wall is closed: reminders before sessions, results when they are in, and messages from Pit Wall's admins. Back to the [README](../README.md).

## What people get

In **Settings, Phone notifications**, anyone can turn them on for a device. No account is needed. Each device chooses:

- **Session reminders:** none, races and sprints, qualifying plus sprints and races, or every session including practice; 15 minutes, 30 minutes or an hour before.
- **Results when they are in:** qualifying, sprint and race, usually within about 5 to 10 minutes of Jolpica publishing them (often an hour or two after the session). With spoiler-free mode on for that device, they say only that results are ready, with no names.
- **Messages from Pit Wall:** sent by admins from the Admin page, at most 10 an hour, for things like a delayed start.
- **Send a test** checks the device straight away.

They show like any other app's notifications (lock screen, notification list, sound), and tapping one opens the right page.

Where it works: Chrome, Edge, Firefox and Samsung Internet on Android and computers, the Pit Wall Android app, and Safari on a Mac. On iPhone and iPad (iOS or iPadOS 16.4 or newer), Pit Wall must be added to the Home Screen and opened from there first; the Settings card says so.

What it does not do: live race alerts (pit stops, position changes, flags) with Pit Wall closed. Those need a server connected to Formula 1's feed for the whole session; they still work while Pit Wall is open.

## How it works

- The browser gives each device a push address at its push service (Google's, Mozilla's, Apple's or Microsoft's). Pit Wall stores that address, its two public encryption keys and the device's choices in Supabase (`push_subscriptions`). Nothing else is stored; turning notifications off deletes it.
- A Supabase **Edge Function** called `push` ([`supabase/functions/push/index.ts`](../supabase/functions/push/index.ts)) does the sending. On its first run it makes its own signing keys (VAPID); they are kept in the database and never leave Supabase.
- Supabase's scheduler runs the function **every minute**. Each run sends any admin message waiting, checks the calendar (fetched from Jolpica at most once an hour) for sessions starting 15, 30 or 60 minutes from now, and, every 5 minutes in the hours after a qualifying, sprint or race, checks Jolpica for results. Each reminder and result is sent once (`push_sent`).
- Devices whose push address has expired are removed automatically.
- Cost: everything runs on Supabase's free plan. The function runs about 1,440 times a day, well within the free plan's allowance at the time of writing (check Supabase's pricing page for current limits).

## Setting it up (once)

1. In the Supabase **SQL Editor**, run [`supabase/migrations/0005_push.sql`](../supabase/migrations/0005_push.sql).
2. Create the function: **Edge Functions**, **Deploy a new function**, **Via Editor**. Name it exactly `push`, replace the example code with the whole of [`supabase/functions/push/index.ts`](../supabase/functions/push/index.ts), and click **Deploy**.
3. Open the function's **Details** (or settings) and turn **off** "Verify JWT" (it may be called "Enforce JWT verification" or "Verify JWT with legacy secret"), then save. The function checks what it needs itself; browsers that are not signed in must be able to call it.
4. Open Pit Wall's **Admin** page once. That wakes the function, which makes its keys and records its own address; the **Phone notifications** section should then show no warning.
5. In the SQL Editor, run [`supabase/migrations/0006_push_schedule.sql`](../supabase/migrations/0006_push_schedule.sql) to run the function every minute. If it says the extensions are missing, switch on **pg_cron** and **pg_net** under **Database, Extensions** and run it again.
6. On your phone: **Settings, Phone notifications, Turn on**, then **Send a test**.

When `supabase/functions/push/index.ts` changes in this repository, paste the new version into the function and deploy it again: deploying the website does not update the function.

## Checking on it

- The Admin page shows how many devices have notifications on, when the sender last ran, and the latest messages and automatic notifications with how many devices each reached.
- In Supabase, **Edge Functions, push, Logs** shows each run, and **Integrations, Cron** (or `select * from cron.job_run_details order by start_time desc limit 20;`) shows the schedule.
- To stop everything: `select cron.unschedule('pitwall-push');` in the SQL Editor.
