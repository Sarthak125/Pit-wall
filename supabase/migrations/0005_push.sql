-- Pit Wall phone notifications (web push): session reminders, results and messages from the admins, delivered even
-- when Pit Wall is closed. Run after 0004_log_feedback_switches.sql, once, in the Supabase SQL editor. Then create the
-- "push" Edge Function (supabase/functions/push) and run 0006_push_schedule.sql; docs/NOTIFICATIONS.md has the steps.
--
-- The tables below have row rules switched on and no grants for the public key, so only the functions here and the
-- Edge Function (which uses the project's own service key, inside Supabase) can read or write them.

-- ---------- Devices that turned notifications on ----------
-- A browser's push endpoint is a long, unguessable address; it stands in for the device. No account is needed and
-- none is stored: just the endpoint, its two public encryption keys and the device's choices.
create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  -- reminders: 'off', 'race' (races and sprints), 'quali_race' (plus qualifying and sprint qualifying) or 'all'.
  reminders text not null default 'quali_race' check (reminders in ('off', 'race', 'quali_race', 'all')),
  lead_minutes int not null default 15 check (lead_minutes in (15, 30, 60)),
  results boolean not null default true,
  news boolean not null default true,
  -- Spoiler-free mode on that device: result notifications then leave out names.
  spoiler_free boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_test_at timestamptz
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- Turns notifications on for a device, or updates its choices. Anyone can call it; the endpoint must be a real push
-- service address. At most 50,000 devices, to keep the free plan safe.
create or replace function public.push_subscribe(endpoint text, p256dh text, auth text, reminders text default 'quali_race',
  lead_minutes int default 15, results boolean default true, news boolean default true, spoiler_free boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if endpoint is null or endpoint !~ '^https://[a-z0-9.-]+\.(googleapis\.com|mozilla\.com|mozaws\.net|push\.apple\.com|notify\.windows\.com)/' then
    raise exception 'not a push service address';
  end if;
  if not exists (select 1 from public.push_subscriptions s where s.endpoint = push_subscribe.endpoint)
     and (select count(*) from public.push_subscriptions) >= 50000 then
    raise exception 'Pit Wall cannot take more devices just now';
  end if;
  insert into public.push_subscriptions as s (endpoint, p256dh, auth, reminders, lead_minutes, results, news, spoiler_free)
    values (push_subscribe.endpoint, push_subscribe.p256dh, push_subscribe.auth, push_subscribe.reminders, push_subscribe.lead_minutes,
            push_subscribe.results, push_subscribe.news, push_subscribe.spoiler_free)
    on conflict on constraint push_subscriptions_pkey do update set p256dh = excluded.p256dh, auth = excluded.auth, reminders = excluded.reminders,
      lead_minutes = excluded.lead_minutes, results = excluded.results, news = excluded.news, spoiler_free = excluded.spoiler_free,
      updated_at = now();
end;
$$;

-- Turns notifications off for a device (the browser forgets its endpoint too).
create or replace function public.push_unsubscribe(endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions s where s.endpoint = push_unsubscribe.endpoint;
$$;

-- ---------- Settings kept by the Edge Function ----------
-- The signing keys (VAPID) are made by the Edge Function the first time it runs and never leave Supabase; the public
-- half is handed to browsers. The calendar is cached here so Jolpica is asked at most once an hour.
create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  vapid_public text,
  vapid_private text,
  function_url text,
  schedule jsonb,
  schedule_at timestamptz,
  last_run_at timestamptz
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;
insert into public.push_config (id) values (1) on conflict (id) do nothing;

-- What has already been sent (so a reminder or a result goes out once), kept for 60 days.
create table if not exists public.push_sent (
  key text primary key,
  at timestamptz not null default now(),
  devices int not null default 0
);
alter table public.push_sent enable row level security;
revoke all on public.push_sent from anon, authenticated;

-- ---------- Messages from the admins ----------
create table if not exists public.push_queue (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  title text not null check (char_length(title) between 1 and 60),
  body text not null check (char_length(body) between 1 and 180),
  url text not null default '#/' check (url ~ '^#/[a-z/0-9-]*$'),
  created_by text,
  sent_at timestamptz,
  devices int,
  failed int
);
alter table public.push_queue enable row level security;
revoke all on public.push_queue from anon, authenticated;

-- Queues a notification to every device that allows messages from Pit Wall (admins only). The Edge Function sends it
-- within a minute or so. At most 10 an hour, so nobody is flooded.
create or replace function public.push_broadcast(title text, body text, url text default '#/') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() not in ('admin', 'super_admin') then
    raise exception 'admins only';
  end if;
  if char_length(btrim(coalesce(title, ''))) not between 1 and 60 or char_length(btrim(coalesce(body, ''))) not between 1 and 180 then
    raise exception 'the title can be up to 60 characters and the message up to 180';
  end if;
  if coalesce(nullif(btrim(url), ''), '#/') !~ '^#/[a-z/0-9-]*$' then
    raise exception 'the link must be a Pit Wall page';
  end if;
  if (select count(*) from public.push_queue q where q.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'at most 10 notifications an hour; please wait a little';
  end if;
  insert into public.push_queue (title, body, url, created_by)
    values (btrim(title), btrim(body), coalesce(nullif(btrim(url), ''), '#/'), (select email from auth.users where id = auth.uid()));
  perform public.log_admin('sent a notification', null, btrim(title) || ': ' || btrim(body));
end;
$$;

-- For the Admin page: how many devices have notifications on, by choice, and the latest messages (admins only).
create or replace function public.admin_push_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role() not in ('admin', 'super_admin') then
    raise exception 'admins only';
  end if;
  return jsonb_build_object(
    'devices', (select count(*) from public.push_subscriptions),
    'reminders', (select count(*) from public.push_subscriptions where reminders <> 'off'),
    'results', (select count(*) from public.push_subscriptions where results),
    'news', (select count(*) from public.push_subscriptions where news),
    'ready', (select vapid_public is not null from public.push_config where id = 1),
    'last_run_at', (select last_run_at from public.push_config where id = 1),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('title', q.title, 'body', q.body, 'created_at', q.created_at,
        'created_by', q.created_by, 'sent_at', q.sent_at, 'devices', q.devices, 'failed', q.failed) order by q.created_at desc)
      from (select * from public.push_queue order by created_at desc limit 10) q), '[]'::jsonb),
    'automatic', coalesce((select jsonb_agg(jsonb_build_object('key', s.key, 'at', s.at, 'devices', s.devices) order by s.at desc)
      from (select * from public.push_sent order by at desc limit 10) s), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.push_subscribe(text, text, text, text, int, boolean, boolean, boolean) from public;
revoke all on function public.push_unsubscribe(text) from public;
revoke all on function public.push_broadcast(text, text, text) from public, anon;
revoke all on function public.admin_push_stats() from public, anon;
grant execute on function public.push_subscribe(text, text, text, text, int, boolean, boolean, boolean) to anon, authenticated;
grant execute on function public.push_unsubscribe(text) to anon, authenticated;
grant execute on function public.push_broadcast(text, text, text) to authenticated;
grant execute on function public.admin_push_stats() to authenticated;
