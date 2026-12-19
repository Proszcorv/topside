-- Topside: profiles (a username and a password, no email) and save sync.
-- Run in the Supabase SQL editor AFTER schema.sql and groups.sql.
-- Safe to run again.
--
-- A profile ties a username and a password to the random player id the
-- browser already keeps. Signing in on another device hands that player id
-- over, and the saves (streak, flight log, daily progress) are kept here, so
-- every device signed in to a profile flies the same progress.
--
-- Only players with a profile appear on the endless leaderboard and may be
-- in a group. Playing the daily and endless needs no profile.
--
-- The username may change once a week; the password any time (without an
-- email, a device still signed in is the only way back in).
--
-- Until this has run, the game keeps the old behaviour: it calls
-- accounts_ready once, and a missing function means "no profiles here".
--
-- Security: the same model as schema.sql. The tables are closed to the
-- browser's public key; everything goes through the functions below.
-- Passwords are stored as bcrypt hashes (pgcrypto), never as text, and five
-- wrong passwords lock a username for 15 minutes.

create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------ tables

create table if not exists public.accounts (
  player uuid primary key,
  username text not null check (username ~ '^[A-Za-z0-9 _.\-]{2,16}$'),
  pass_hash text not null,
  -- the last username change (null: never changed since it was made)
  renamed_at timestamptz,
  created_at timestamptz not null default now(),
  failed int not null default 0,
  locked_until timestamptz
);
create unique index if not exists accounts_username on public.accounts (lower(username));

create table if not exists public.player_saves (
  player uuid primary key references public.accounts (player) on delete cascade,
  saves jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.accounts enable row level security;
alter table public.player_saves enable row level security;
revoke all on public.accounts, public.player_saves from anon, authenticated;

-- ------------------------------------------------------------ profiles

create or replace function public.accounts_ready()
returns boolean
language sql stable security definer set search_path = public as $$
  select true;
$$;

-- Make a profile for this player. The username becomes the shown name.
create or replace function public.create_account(p_player uuid, p_username text, p_password text)
returns table (username text, renamed_at timestamptz)
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  u text := trim(p_username);
begin
  if u !~ '^[A-Za-z0-9 _.\-]{2,16}$' then
    raise exception 'A name has 2-16 letters, digits, spaces, _ . -';
  end if;
  if length(coalesce(p_password, '')) not between 6 and 72 then
    raise exception 'A password has 6-72 characters.';
  end if;
  if exists (select 1 from accounts a where a.player = p_player) then
    raise exception 'This device has a profile already.';
  end if;
  if exists (select 1 from accounts a where lower(a.username) = lower(u)) then
    raise exception 'That name is taken: pick another.';
  end if;
  insert into accounts (player, username, pass_hash) values (p_player, u, crypt(p_password, gen_salt('bf', 8)));
  insert into players (id, name) values (p_player, u) on conflict (id) do update set name = excluded.name;
  return query select a.username, a.renamed_at from accounts a where a.player = p_player;
end $$;

-- Sign in: the player id of the profile, or an error text (not an exception,
-- so that a wrong password is still counted).
create or replace function public.sign_in(p_username text, p_password text)
returns table (player uuid, error text)
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  a accounts%rowtype;
begin
  select * into a from accounts x where lower(x.username) = lower(trim(p_username));
  if not found then
    return query select null::uuid, 'Wrong name or password.';
    return;
  end if;
  if a.locked_until > now() then
    return query select null::uuid, 'Too many tries: wait a few minutes and try again.';
    return;
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    if a.failed + 1 >= 5 then
      update accounts x set failed = 0, locked_until = now() + interval '15 minutes' where x.player = a.player;
    else
      update accounts x set failed = a.failed + 1 where x.player = a.player;
    end if;
    return query select null::uuid, 'Wrong name or password.';
    return;
  end if;
  update accounts x set failed = 0, locked_until = null where x.player = a.player;
  return query select a.player, null::text;
end $$;

-- The profile of this player, if any.
create or replace function public.my_account(p_player uuid)
returns table (username text, renamed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.username, a.renamed_at from accounts a where a.player = p_player;
$$;

-- Change the username: once a week.
create or replace function public.rename_account(p_player uuid, p_username text)
returns table (username text, renamed_at timestamptz)
language plpgsql volatile security definer set search_path = public as $$
declare
  u text := trim(p_username);
  last timestamptz;
begin
  select a.renamed_at into last from accounts a where a.player = p_player;
  if not found then
    raise exception 'Make a profile first.';
  end if;
  if last > now() - interval '7 days' then
    raise exception 'You can change your name again on %.', to_char(last + interval '7 days', 'FMMonth FMDD');
  end if;
  if u !~ '^[A-Za-z0-9 _.\-]{2,16}$' then
    raise exception 'A name has 2-16 letters, digits, spaces, _ . -';
  end if;
  if exists (select 1 from accounts a where lower(a.username) = lower(u) and a.player <> p_player) then
    raise exception 'That name is taken: pick another.';
  end if;
  update accounts a set username = u, renamed_at = now() where a.player = p_player;
  update players p set name = u where p.id = p_player;
  return query select a.username, a.renamed_at from accounts a where a.player = p_player;
end $$;

-- Change the password: any time, from a device that is signed in.
create or replace function public.set_password(p_player uuid, p_password text)
returns void
language plpgsql volatile security definer set search_path = public, extensions as $$
begin
  if length(coalesce(p_password, '')) not between 6 and 72 then
    raise exception 'A password has 6-72 characters.';
  end if;
  update accounts a set pass_hash = crypt(p_password, gen_salt('bf', 8)), failed = 0, locked_until = null
  where a.player = p_player;
  if not found then
    raise exception 'Make a profile first.';
  end if;
end $$;

-- ------------------------------------------------------------ saves

-- The saves of a profile (null if none yet).
create or replace function public.saves_get(p_player uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select s.saves from player_saves s where s.player = p_player;
$$;

-- Keep the saves of a profile (the game merges them before it sends them).
create or replace function public.saves_put(p_player uuid, p_saves jsonb)
returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not exists (select 1 from accounts a where a.player = p_player) then
    raise exception 'Make a profile first.';
  end if;
  if jsonb_typeof(p_saves) <> 'object' or length(p_saves::text) > 1048576 then
    raise exception 'These saves are too big to keep.';
  end if;
  insert into player_saves (player, saves, updated_at) values (p_player, p_saves, now())
  on conflict (player) do update set saves = excluded.saves, updated_at = now();
end $$;

-- ------------------------------------------------------------ leaderboard and groups: profiles only

-- The leaderboard: each profile's best run since p_since, longest first.
create or replace function public.endless_top(p_since timestamptz, p_limit int default 20, p_player uuid default null)
returns table (name text, seconds real, answers int, peak int, mine boolean)
language sql stable security definer set search_path = public as $$
  select a.username, b.seconds, b.answers, b.peak, b.player = p_player
  from (
    select distinct on (player) player, seconds, answers, peak
    from endless_runs
    where created_at >= p_since
    order by player, seconds desc
  ) b
  join accounts a on a.player = b.player
  order by b.seconds desc
  limit least(greatest(p_limit, 1), 100);
$$;

-- How an endless time compares with every profile's best time.
create or replace function public.endless_compare(p_seconds real)
returns table (players bigint, below bigint, rank bigint)
language sql stable security definer set search_path = public as $$
  with best as (
    select r.player, max(r.seconds) s from endless_runs r join accounts a on a.player = r.player group by r.player
  )
  select count(*),
         count(*) filter (where s < p_seconds),
         1 + count(*) filter (where s > p_seconds)
  from best;
$$;

-- Only profiles may be group members.
create or replace function public.group_members_need_account() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from accounts a where a.player = new.player) then
    raise exception 'Make a profile to join groups.';
  end if;
  return new;
end $$;

drop trigger if exists group_members_need_account on public.group_members;
create trigger group_members_need_account before insert on public.group_members
  for each row execute function public.group_members_need_account();

-- Making a group adds its maker as a member, so it needs a profile too:
-- check before the group is made, so no empty group is left behind.
create or replace function public.groups_need_account() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from accounts a where a.player = new.created_by) then
    raise exception 'Make a profile to make a group.';
  end if;
  return new;
end $$;

drop trigger if exists groups_need_account on public.groups;
create trigger groups_need_account before insert on public.groups
  for each row execute function public.groups_need_account();

-- ------------------------------------------------------------ the move to profiles (safe to run again)

-- members without a profile leave their groups, and empty groups go
delete from public.group_members m where not exists (select 1 from public.accounts a where a.player = m.player);
delete from public.groups g where not exists (select 1 from public.group_members m where m.group_code = g.code);

-- "Mate" was a test player: their runs go (unless a profile owns them since)
delete from public.endless_runs r
where r.player in (select p.id from public.players p where p.name = 'Mate')
  and not exists (select 1 from public.accounts a where a.player = r.player);

-- names now come from profiles
revoke execute on function public.set_name(uuid, text) from anon, authenticated;

-- the one-time device codes are replaced by profiles
drop function if exists public.create_link(uuid, jsonb);
drop function if exists public.claim_link(text);
drop function if exists public.link_ready();
drop table if exists public.device_links;

-- ------------------------------------------------------------ access

revoke all on function public.accounts_ready() from public;
revoke all on function public.create_account(uuid, text, text) from public;
revoke all on function public.sign_in(text, text) from public;
revoke all on function public.my_account(uuid) from public;
revoke all on function public.rename_account(uuid, text) from public;
revoke all on function public.set_password(uuid, text) from public;
revoke all on function public.saves_get(uuid) from public;
revoke all on function public.saves_put(uuid, jsonb) from public;
grant execute on function public.accounts_ready() to anon, authenticated;
grant execute on function public.create_account(uuid, text, text) to anon, authenticated;
grant execute on function public.sign_in(text, text) to anon, authenticated;
grant execute on function public.my_account(uuid) to anon, authenticated;
grant execute on function public.rename_account(uuid, text) to anon, authenticated;
grant execute on function public.set_password(uuid, text) to anon, authenticated;
grant execute on function public.saves_get(uuid) to anon, authenticated;
grant execute on function public.saves_put(uuid, jsonb) to anon, authenticated;
