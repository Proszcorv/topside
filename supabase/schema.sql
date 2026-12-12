-- Smog to Stars: online results (daily comparison, endless leaderboard).
-- Run once in the Supabase SQL editor (Dashboard → SQL Editor → New query).
-- Safe to run again: everything is "create or replace" / "if not exists".
--
-- Security model: the browser uses the public (publishable/anon) key.
-- Row Level Security lets it INSERT results only; nothing can be read,
-- changed or deleted directly. Reading goes through the functions below,
-- which return only totals and the public leaderboard.
-- The server recomputes a daily altitude from the answer bands, and checks
-- endless runs for plausibility, so a typed-in score cannot be sent as is.

-- ------------------------------------------------------------ tables

create table if not exists public.players (
  id uuid primary key,
  name text check (name ~ '^[A-Za-z0-9 _.\-]{2,16}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.daily_results (
  day date not null,
  player uuid not null,
  -- one digit per round: 0 perfect, 1 great, 2 good, 3 ok, 4 bad, 5 miss
  bands text not null check (bands ~ '^[0-5]{7}$'),
  altitude int not null default 0,
  created_at timestamptz not null default now(),
  primary key (day, player)
);

create table if not exists public.endless_runs (
  id bigint generated always as identity primary key,
  player uuid not null,
  seconds real not null check (seconds >= 0 and seconds < 36000),
  answers int not null check (answers between 1 and 5000),
  peak int not null check (peak >= 0 and peak < 1000000),
  created_at timestamptz not null default now(),
  -- at most 10 s per answer, plus the take-off and the final fall
  check (seconds <= answers * 11 + 40)
);
create index if not exists endless_runs_player on public.endless_runs (player);
create index if not exists endless_runs_created on public.endless_runs (created_at);

-- ------------------------------------------------------------ checks

-- The daily altitude from the bands, the same rules as src/game/scoring.ts.
create or replace function public.altitude_of(bands text) returns int
language plpgsql immutable as $$
declare
  alt int := 0;
  combo int := 0;
  b int;
  base int;
begin
  for i in 1..length(bands) loop
    b := substr(bands, i, 1)::int;
    if b <= 2 then combo := combo + 1; else combo := 0; end if;
    base := (array[600, 360, 220, 120, -40, -110])[b + 1];
    if base > 0 then
      alt := alt + round(base * least(2, 1 + 0.25 * greatest(0, combo - 1)));
    else
      alt := alt + base;
    end if;
    alt := greatest(0, alt);
  end loop;
  return alt;
end $$;

create or replace function public.daily_results_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Europe/Budapest')::date;
begin
  if new.day < today - 1 or new.day > today then
    raise exception 'only today''s puzzle can be sent';
  end if;
  new.altitude := public.altitude_of(new.bands);
  new.created_at := now();
  return new;
end $$;

drop trigger if exists daily_results_check on public.daily_results;
create trigger daily_results_check before insert on public.daily_results
  for each row execute function public.daily_results_check();

create or replace function public.endless_runs_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- a run takes time: one per player per 20 seconds is plenty
  if exists (select 1 from public.endless_runs r where r.player = new.player and r.created_at > now() - interval '20 seconds') then
    raise exception 'too many runs';
  end if;
  -- each answer climbs at most 1,200 m (perfect at full combo), from a 400 m start
  if new.peak > 400 + new.answers * 1200 then
    raise exception 'implausible run';
  end if;
  new.created_at := now();
  return new;
end $$;

drop trigger if exists endless_runs_check on public.endless_runs;
create trigger endless_runs_check before insert on public.endless_runs
  for each row execute function public.endless_runs_check();

-- ------------------------------------------------------------ access

alter table public.players enable row level security;
alter table public.daily_results enable row level security;
alter table public.endless_runs enable row level security;

-- newer projects grant nothing on new tables: allow sending (insert) only
revoke all on public.players, public.daily_results, public.endless_runs from anon, authenticated;
grant insert on public.daily_results, public.endless_runs to anon, authenticated;

drop policy if exists "anyone can send a daily result" on public.daily_results;
create policy "anyone can send a daily result" on public.daily_results
  for insert to anon, authenticated with check (true);

drop policy if exists "anyone can send an endless run" on public.endless_runs;
create policy "anyone can send an endless run" on public.endless_runs
  for insert to anon, authenticated with check (true);

-- ------------------------------------------------------------ reading

-- How a daily altitude compares with everyone who sent one that day.
create or replace function public.daily_compare(p_day date, p_altitude int)
returns table (players bigint, below bigint, equal bigint, average int, best int)
language sql stable security definer set search_path = public as $$
  select count(*),
         count(*) filter (where altitude < p_altitude),
         count(*) filter (where altitude = p_altitude),
         coalesce(round(avg(altitude))::int, 0),
         coalesce(max(altitude), 0)
  from daily_results where day = p_day;
$$;

-- How an endless time compares with every player's best time.
create or replace function public.endless_compare(p_seconds real)
returns table (players bigint, below bigint, rank bigint)
language sql stable security definer set search_path = public as $$
  with best as (select player, max(seconds) s from endless_runs group by player)
  select count(*),
         count(*) filter (where s < p_seconds),
         1 + count(*) filter (where s > p_seconds)
  from best;
$$;

-- The leaderboard: each player's best run since p_since, longest first.
create or replace function public.endless_top(p_since timestamptz, p_limit int default 20, p_player uuid default null)
returns table (name text, seconds real, answers int, peak int, mine boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(p.name, 'Anonymous flyer'), b.seconds, b.answers, b.peak, b.player = p_player
  from (
    select distinct on (player) player, seconds, answers, peak
    from endless_runs
    where created_at >= p_since
    order by player, seconds desc
  ) b
  left join players p on p.id = b.player
  order by b.seconds desc
  limit least(greatest(p_limit, 1), 100);
$$;

-- Set (or change) the name shown on the leaderboard.
create or replace function public.set_name(p_player uuid, p_name text)
returns void
language sql volatile security definer set search_path = public as $$
  insert into players (id, name) values (p_player, nullif(trim(p_name), ''))
  on conflict (id) do update set name = excluded.name;
$$;

revoke all on function public.daily_compare(date, int) from public;
revoke all on function public.endless_compare(real) from public;
revoke all on function public.endless_top(timestamptz, int, uuid) from public;
revoke all on function public.set_name(uuid, text) from public;
grant execute on function public.daily_compare(date, int) to anon, authenticated;
grant execute on function public.endless_compare(real) to anon, authenticated;
grant execute on function public.endless_top(timestamptz, int, uuid) to anon, authenticated;
grant execute on function public.set_name(uuid, text) to anon, authenticated;
