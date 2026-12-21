-- Per-round results of a daily: how many players landed each band on each
-- of the 7 rounds. Only counts leave the server, never a player's row.
-- Run after schema.sql (it reads daily_results). Safe to run again.

create or replace function public.daily_round_stats(p_day date)
returns table (round int, band int, players bigint)
language sql stable security definer set search_path = public as $$
  select r.i, substr(d.bands, r.i, 1)::int, count(*)
  from daily_results d
  cross join generate_series(1, 7) as r(i)
  where d.day = p_day
  group by r.i, substr(d.bands, r.i, 1)
  order by 1, 2;
$$;

revoke all on function public.daily_round_stats(date) from public;
grant execute on function public.daily_round_stats(date) to anon, authenticated;
