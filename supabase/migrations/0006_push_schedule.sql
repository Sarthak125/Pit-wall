-- Runs the "push" Edge Function every minute, so reminders, results and admin messages go out on time. Run this after
-- creating the function (see docs/NOTIFICATIONS.md). It needs Supabase's pg_cron and pg_net extensions; if the first
-- two lines fail, switch both on under Database, Extensions, then run this again.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- The function records its own address in push_config the first time it runs (a browser turning notifications on,
-- or the Admin page). Until then this job does nothing. Running it again replaces the job, so it is safe to repeat.
select cron.schedule(
  'pitwall-push',
  '* * * * *',
  $$
    select net.http_post(
      url := c.function_url,
      body := '{"action":"run"}'::jsonb,
      headers := '{"Content-Type":"application/json"}'::jsonb,
      timeout_milliseconds := 55000
    )
    from public.push_config c
    where c.id = 1 and c.function_url is not null;
  $$
);
