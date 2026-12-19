-- Topside: friend groups (private groups that see each other's daily result).
-- Run in the Supabase SQL editor AFTER schema.sql (it uses its players and
-- daily_results tables). Safe to run again.
--
-- Until this has run, the game hides everything about groups: it asks for
-- my_groups once, and a missing function just means "no groups here".
--
-- Same security model as schema.sql: the browser's public key may not touch
-- these tables at all; everything goes through the functions below. A player
-- is the random id the browser keeps (no account), so a group code is only as
-- private as the links people share. Groups only ever show names, altitudes
-- and the colored squares of a day, never answers.
--
-- Limits: at most 30 members a group, at most 3 groups per player, and one
-- group of their own at a time (after leaving it they may make another).

-- ------------------------------------------------------------ tables

create table if not exists public.groups (
  -- 6 letters/digits without look-alikes (no 0/O, 1/I/L)
  code text primary key check (code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  name text not null check (name ~ '^[A-Za-z0-9 _.\-]{2,24}$'),
  created_by uuid not null,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_code text not null references public.groups (code) on delete cascade,
  player uuid not null,
  joined_at timestamptz not null default now(),
  primary key (group_code, player)
);
create index if not exists group_members_player on public.group_members (player);

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
-- no policies and no grants: not even reading works directly
revoke all on public.groups, public.group_members from anon, authenticated;

-- ------------------------------------------------------------ functions

-- A group's name and size, to show before joining. Empty if there is no such group.
create or replace function public.group_info(p_code text)
returns table (code text, name text, members bigint)
language sql stable security definer set search_path = public as $$
  select g.code, g.name, (select count(*) from group_members m where m.group_code = g.code)
  from groups g where g.code = upper(trim(p_code));
$$;

-- The groups a player is in.
create or replace function public.my_groups(p_player uuid)
returns table (code text, name text, members bigint)
language sql stable security definer set search_path = public as $$
  select g.code, g.name, (select count(*) from group_members x where x.group_code = g.code)
  from group_members m join groups g on g.code = m.group_code
  where m.player = p_player
  order by m.joined_at;
$$;

-- Join a group by its code. Returns the group, or raises a readable error.
create or replace function public.join_group(p_player uuid, p_code text)
returns table (code text, name text, members bigint)
language plpgsql volatile security definer set search_path = public as $$
declare
  c text := upper(trim(p_code));
begin
  if not exists (select 1 from groups g where g.code = c) then
    raise exception 'no such group';
  end if;
  if not exists (select 1 from group_members m where m.group_code = c and m.player = p_player) then
    if (select count(*) from group_members m where m.player = p_player) >= 3 then
      raise exception 'you are in 3 groups already';
    end if;
    if (select count(*) from group_members m where m.group_code = c) >= 30 then
      raise exception 'this group is full';
    end if;
    insert into group_members (group_code, player) values (c, p_player);
  end if;
  return query select * from group_info(c);
end $$;

-- Make a group (the maker joins it). Returns the new group.
create or replace function public.create_group(p_player uuid, p_name text)
returns table (code text, name text, members bigint)
language plpgsql volatile security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
begin
  -- one group of their own at a time (leaving it frees the slot)
  if exists (select 1 from groups g join group_members m on m.group_code = g.code and m.player = p_player
             where g.created_by = p_player) then
    raise exception 'You have a group of your own already: leave it to make another.';
  end if;
  if (select count(*) from group_members m where m.player = p_player) >= 3 then
    raise exception 'you are in 3 groups already';
  end if;
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from groups g where g.code = c);
  end loop;
  insert into groups (code, name, created_by) values (c, trim(p_name), p_player);
  insert into group_members (group_code, player) values (c, p_player);
  return query select * from group_info(c);
end $$;

-- Leave a group; the last one out deletes it.
create or replace function public.leave_group(p_player uuid, p_code text)
returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  c text := upper(trim(p_code));
begin
  delete from group_members m where m.group_code = c and m.player = p_player;
  if not exists (select 1 from group_members m where m.group_code = c) then
    delete from groups g where g.code = c;
  end if;
end $$;

-- A day in a group: every member with their result (null if not flown).
-- Only members may look.
create or replace function public.group_day(p_player uuid, p_code text, p_day date)
returns table (name text, altitude int, bands text, mine boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(p.name, 'Anonymous flyer'), r.altitude, r.bands, m.player = p_player
  from group_members m
  left join players p on p.id = m.player
  left join daily_results r on r.player = m.player and r.day = p_day
  where m.group_code = upper(trim(p_code))
    and exists (select 1 from group_members me where me.group_code = m.group_code and me.player = p_player)
  order by r.altitude desc nulls last, m.joined_at;
$$;

revoke all on function public.group_info(text) from public;
revoke all on function public.my_groups(uuid) from public;
revoke all on function public.join_group(uuid, text) from public;
revoke all on function public.create_group(uuid, text) from public;
revoke all on function public.leave_group(uuid, text) from public;
revoke all on function public.group_day(uuid, text, date) from public;
grant execute on function public.group_info(text) to anon, authenticated;
grant execute on function public.my_groups(uuid) to anon, authenticated;
grant execute on function public.join_group(uuid, text) to anon, authenticated;
grant execute on function public.create_group(uuid, text) to anon, authenticated;
grant execute on function public.leave_group(uuid, text) to anon, authenticated;
grant execute on function public.group_day(uuid, text, date) to anon, authenticated;
