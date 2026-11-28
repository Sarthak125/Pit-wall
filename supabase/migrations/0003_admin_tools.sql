-- Pit Wall admin tools: the site notice, the usage overview and removing an account. Run after 0002_roles.sql, once,
-- in the Supabase SQL editor. Like the roles, every rule here is checked by the database, not only by the app.

-- ---------- Site notice ----------
-- One short message shown to everyone at the top of every page (for example "Live timing may be delayed today").
-- Anyone can read it, signed in or not; only admins and the super admin can change it, through set_site_notice.
create table if not exists public.site_notice (
  id int primary key default 1 check (id = 1),
  message text not null check (char_length(message) between 1 and 280),
  tone text not null default 'info' check (tone in ('info', 'warning')),
  expires_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

alter table public.site_notice enable row level security;
drop policy if exists "notice: read while showing" on public.site_notice;
create policy "notice: read while showing" on public.site_notice for select to anon, authenticated
  using (expires_at is null or expires_at > now());
revoke all on public.site_notice from anon, authenticated;
-- Who posted it stays private: the public key can read only these columns.
grant select (id, message, tone, expires_at, updated_at) on public.site_notice to anon, authenticated;

-- Posts or replaces the notice (admins and the super admin). An empty message removes it.
create or replace function public.set_site_notice(message text, tone text default 'info', expires_at timestamptz default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() not in ('admin', 'super_admin') then
    raise exception 'admins only';
  end if;
  if message is null or btrim(message) = '' then
    delete from public.site_notice where id = 1;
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
end;
$$;

-- ---------- Usage overview ----------
-- Counts only: how many accounts, how many are new or active, and the most-followed drivers and teams. No email
-- addresses or other personal details. Admins and the super admin.
create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  out jsonb;
begin
  if public.my_role() not in ('admin', 'super_admin') then
    raise exception 'admins only';
  end if;
  select jsonb_build_object(
    'accounts', (select count(*) from auth.users),
    'new_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'active_7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'synced', (select count(*) from public.profiles),
    'drivers', coalesce((
      select jsonb_agg(jsonb_build_object('name', name, 'count', n) order by n desc, name)
      from (
        select p.data -> 'settings' ->> 'favoriteName' as name, count(*) as n
        from public.profiles p
        where coalesce(p.data -> 'settings' ->> 'favoriteName', '') <> ''
        group by 1 order by 2 desc, 1 limit 5
      ) d), '[]'::jsonb),
    'teams', coalesce((
      select jsonb_agg(jsonb_build_object('name', name, 'count', n) order by n desc, name)
      from (
        select p.data -> 'settings' ->> 'favoriteTeamName' as name, count(*) as n
        from public.profiles p
        where coalesce(p.data -> 'settings' ->> 'favoriteTeamName', '') <> ''
        group by 1 order by 2 desc, 1 limit 5
      ) t), '[]'::jsonb)
  ) into out;
  return out;
end;
$$;

-- ---------- Removing an account ----------
-- The super admin removes someone's sign-in and saved settings (for example a spam or abandoned account). Only normal
-- users can be removed: an admin has to be made a normal user first, and the super admin cannot be removed here.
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
  delete from auth.users where id = target;
  if not found then
    raise exception 'no such account';
  end if;
end;
$$;

revoke all on function public.set_site_notice(text, text, timestamptz) from public, anon;
revoke all on function public.admin_stats() from public, anon;
revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.set_site_notice(text, text, timestamptz) to authenticated;
grant execute on function public.admin_stats() to authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;
