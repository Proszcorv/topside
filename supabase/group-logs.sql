-- Topside: a group member's flight log. Run after schema.sql, groups.sql and
-- accounts.sql, in the Supabase SQL Editor. Safe to run again.
--
-- Members of a group may see each other's daily results (altitude and bands
-- per day, never the answers) and endless record, as the flight log shows
-- them. The game builds the rest (streaks, categories, combos) from the bands
-- and the day's seed. Until this runs, the member names in a group are not
-- clickable.

create or replace function public.group_member_log(p_player uuid, p_code text, p_name text)
returns jsonb
language sql stable security definer set search_path = public as $$
  with member as (
    select m.player
    from group_members m
    join accounts a on a.player = m.player
    where m.group_code = upper(trim(p_code))
      and lower(a.username) = lower(trim(p_name))
      and exists (select 1 from group_members me where me.group_code = m.group_code and me.player = p_player)
  )
  select case when not exists (select 1 from member) then null else jsonb_build_object(
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', r.day, 'altitude', r.altitude, 'bands', r.bands) order by r.day)
      from daily_results r where r.player = (select player from member)
    ), '[]'::jsonb),
    'endless', (
      select jsonb_build_object('seconds', max(e.seconds), 'peak', max(e.peak))
      from endless_runs e where e.player = (select player from member)
      having count(*) > 0
    )
  ) end;
$$;

revoke all on function public.group_member_log(uuid, text, text) from public;
grant execute on function public.group_member_log(uuid, text, text) to anon, authenticated;
