-- Pit Wall: the admin activity log, the feedback inbox and feature switches. Run after 0003_admin_tools.sql, once,
-- in the Supabase SQL editor. As before, every rule here is checked by the database, not only by the app.

-- ---------- Activity log ----------
-- One row per admin action: roles changed, notices posted or removed, accounts removed, feedback handled, switches
-- changed. Email addresses are copied in at the time, so an entry still makes sense after an account is removed.
-- Admins can read it through admin_activity(); nobody can change or delete entries from the app. Entries older than
-- a year are dropped as new ones are written.
create table if not exists public.admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_email text,
  action text not null,
  target_email text,
  detail text
);
alter table public.admin_log enable row level security;
revoke all on public.admin_log from anon, authenticated;

-- Used only by the functions below (they run as the table owner); the app cannot call it.
create or replace function public.log_admin(action text, target uuid default null, detail text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.admin_log (actor_email, action, target_email, detail)
    values ((select email from auth.users where id = auth.uid()), action,
            (select email from auth.users where id = target), left(detail, 300));
  delete from public.admin_log where at < now() - interval '365 days';
end;
$$;
revoke all on function public.log_admin(text, uuid, text) from public, anon, authenticated;

create or replace function public.admin_activity(max_rows int default 100)
returns table (at timestamptz, actor_email text, action text, target_email text, detail text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role() not in ('admin', 'super_admin') then
    raise exception 'admins only';
  end if;
  return query
    select l.at, l.actor_email, l.action, l.target_email, l.detail from public.admin_log l
    order by l.at desc, l.id desc limit least(greatest(coalesce(max_rows, 100), 1), 500);
end;
$$;

-- The earlier admin functions again, now writing to the log. Their rules are unchanged.
create or replace function public.set_admin(target uuid, make_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() <> 'super_admin' then
    raise exception 'only the super admin can change admins';
  end if;
  if exists (select 1 from public.user_roles where user_id = target and role = 'super_admin') then
    raise exception 'the super admin role cannot be changed here';
  end if;
  if make_admin then
    insert into public.user_roles (user_id, role, granted_by) values (target, 'admin', auth.uid())
      on conflict (user_id) do update set role = 'admin', granted_at = now(), granted_by = auth.uid();
    perform public.log_admin('made admin', target);
  else
    delete from public.user_roles where user_id = target and role = 'admin';
    perform public.log_admin('made normal user', target);
  end if;
end;
$$;

create or replace function public.set_site_notice(message text, tone text default 'info', expires_at timestamptz default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() not in ('admin', 'super_admin') then
    raise exception 'admins only';
  end if;
  if message is null or btrim(message) = '' then
    delete from public.site_notice where id = 1;
    perform public.log_admin('removed the site notice');
    return;
  end if;
  if char_length(btrim(message)) > 280 then
    raise exception 'the notice can be at most 280 characters';
  end if;
  if coalesce(tone, 'info') not in ('info', 'warning') then
    raise exception 'the tone must be info or warning';
  end if;
  if expires_at is not null and expires_at <= now() then
    raise exception 'the end time must be in the future';
  end if;
  insert into public.site_notice (id, message, tone, expires_at, updated_at, updated_by)
    values (1, btrim(message), coalesce(tone, 'info'), expires_at, now(), auth.uid())
    on conflict (id) do update set message = excluded.message, tone = excluded.tone, expires_at = excluded.expires_at,
      updated_at = now(), updated_by = excluded.updated_by;
  perform public.log_admin('posted the site notice', null, btrim(message));
end;
$$;

create or replace function public.admin_delete_user(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() <> 'super_admin' then
    raise exception 'only the super admin can remove accounts';
  end if;
  if target = auth.uid() then
    raise exception 'you cannot remove your own account here';
  end if;
  if exists (select 1 from public.user_roles where user_id = target) then
    raise exception 'make this person a normal user before removing the account';
  end if;
  if not exists (select 1 from auth.users where id = target) then
    raise exception 'no such account';
  end if;
  -- Logged first, while the address can still be looked up.
  perform public.log_admin('removed account', target);
  delete from auth.users where id = target;
end;
$$;

-- ---------- Feedback inbox ----------
-- Anyone can send feedback (signed in or not) through send_feedback; only admins can read it. A contact address is
-- optional. Limits keep the inbox from being flooded: 5 messages an hour per signed-in account, 60 an hour in all,
-- and no more than 1,000 waiting to be read.
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('bug', 'idea', 'other')),
  message text not null check (char_length(message) between 3 and 2000),
  contact text check (char_length(contact) <= 200),
  page text check (char_length(page) <= 100),
  app_version text check (char_length(app_version) <= 40),
  user_id uuid references auth.users (id) on delete set null,
  status text not null default 'new' check (status in ('new', 'done')),
  handled_at timestamptz
);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

create or replace function public.send_feedback(kind text, message text, contact text default null, page text default null,
  app_version text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if kind is null or kind not in ('bug', 'idea', 'other') then
    raise exception 'choose bug, idea or other';
  end if;
  if message is null or char_length(btrim(message)) < 3 then
    raise exception 'please write a little more';
  end if;
  if char_length(btrim(message)) > 2000 then
    raise exception 'feedback can be at most 2,000 characters';
  end if;
  if auth.uid() is not null
     and (select count(*) from public.feedback f where f.user_id = auth.uid() and f.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'you have sent a lot of feedback in the last hour; please try again later';
  end if;
  if (select count(*) from public.feedback f where f.created_at > now() - interval '1 hour') >= 60
     or (select count(*) from public.feedback f where f.status = 'new') >= 1000 then
    raise exception 'Pit Wall cannot take more feedback just now; please try again later';
  end if;
  insert into public.feedback (kind, message, contact, page, app_version, user_id)
    values (kind, btrim(message), nullif(left(btrim(coalesce(contact, '')), 200), ''), left(page, 100), left(app_version, 40), auth.uid());
end;
$$;

create or replace function public.admin_feedback(include_done boolean default false)
returns table (id bigint, created_at timestamptz, kind text, message text, contact text, page text, app_version text,
  account_email text, status text, handled_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role() not in ('admin', 'super_admin') then
    raise exception 'admins only';
  end if;
  return query
    select f.id, f.created_at, f.kind, f.message, f.contact, f.page, f.app_version, u.email::text, f.status, f.handled_at
    from public.feedback f left join auth.users u on u.id = f.user_id
    where include_done or f.status = 'new'
    order by f.created_at desc limit 300;
end;
$$;

create or replace function public.set_feedback_done(feedback_id bigint, done boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() not in ('admin', 'super_admin') then
    raise exception 'admins only';
  end if;
  update public.feedback set status = case when done then 'done' else 'new' end, handled_at = case when done then now() end
    where id = feedback_id;
  if not found then
    raise exception 'no such feedback';
  end if;
  perform public.log_admin(case when done then 'marked feedback done' else 'reopened feedback' end, null, '#' || feedback_id);
end;
$$;

create or replace function public.delete_feedback(feedback_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() <> 'super_admin' then
    raise exception 'only the super admin can delete feedback';
  end if;
  delete from public.feedback where id = feedback_id;
  if not found then
    raise exception 'no such feedback';
  end if;
  perform public.log_admin('deleted feedback', null, '#' || feedback_id);
end;
$$;

-- ---------- Feature switches ----------
-- Switches that apply to everyone at once, for when a data source misbehaves. Anyone can read them (the app checks
-- them every ten minutes or so); only admins can change them, through set_feature. Each starts switched on.
create table if not exists public.feature_flags (
  key text primary key check (key in ('f1_feed', 'jolpica_copy', 'openf1_backup')),
  enabled boolean not null default true,
  note text check (char_length(note) <= 200),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
insert into public.feature_flags (key) values ('f1_feed'), ('jolpica_copy'), ('openf1_backup') on conflict (key) do nothing;
alter table public.feature_flags enable row level security;
drop policy if exists "switches: anyone can read" on public.feature_flags;
create policy "switches: anyone can read" on public.feature_flags for select to anon, authenticated using (true);
revoke all on public.feature_flags from anon, authenticated;
grant select (key, enabled, note, updated_at) on public.feature_flags to anon, authenticated;

create or replace function public.set_feature(feature text, enabled boolean, note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() not in ('admin', 'super_admin') then
    raise exception 'admins only';
  end if;
  if char_length(note) > 200 then
    raise exception 'the note can be at most 200 characters';
  end if;
  update public.feature_flags f set enabled = set_feature.enabled, note = nullif(btrim(coalesce(set_feature.note, '')), ''),
    updated_at = now(), updated_by = auth.uid()
    where f.key = feature;
  if not found then
    raise exception 'no such switch';
  end if;
  perform public.log_admin(case when enabled then 'switched on' else 'switched off' end, null,
    feature || coalesce(': ' || nullif(btrim(coalesce(note, '')), ''), ''));
end;
$$;

revoke all on function public.admin_activity(int) from public, anon;
revoke all on function public.send_feedback(text, text, text, text, text) from public;
revoke all on function public.admin_feedback(boolean) from public, anon;
revoke all on function public.set_feedback_done(bigint, boolean) from public, anon;
revoke all on function public.delete_feedback(bigint) from public, anon;
revoke all on function public.set_feature(text, boolean, text) from public, anon;
grant execute on function public.admin_activity(int) to authenticated;
grant execute on function public.send_feedback(text, text, text, text, text) to anon, authenticated;
grant execute on function public.admin_feedback(boolean) to authenticated;
grant execute on function public.set_feedback_done(bigint, boolean) to authenticated;
grant execute on function public.delete_feedback(bigint) to authenticated;
grant execute on function public.set_feature(text, boolean, text) to authenticated;
