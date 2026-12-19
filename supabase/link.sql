-- Topside: play on another device (same player, same progress, no account).
-- Run in the Supabase SQL editor AFTER schema.sql. Safe to run again.
--
-- The device you have played on asks for a code; it uploads its saves with
-- it. The other device enters the code (or opens ?link=CODE) and becomes the
-- same player: it gets the player id and the saves. A code works once and
-- for 10 minutes, then it is gone.
--
-- Until this has run, the game hides the device link: it calls link_ready
-- once, and a missing function means "no device link here".
--
-- Security: the same model as schema.sql. The browser's public key may not
-- touch the table; everything goes through the functions below. A code hands
-- over the player id, which is what a player is here, so codes are short
-- lived, single use and replaced when a new one is asked for.

create table if not exists public.device_links (
  code text primary key check (code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  player uuid not null,
  -- the device's saves (localStorage), at most 512 KB
  save jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists device_links_player on public.device_links (player);

alter table public.device_links enable row level security;
revoke all on public.device_links from anon, authenticated;

-- Whether the device link is installed (the game asks once).
create or replace function public.link_ready()
returns boolean
language sql stable security definer set search_path = public as $$
  select true;
$$;

-- A new code for a player, with the saves to hand over. Earlier codes of
-- the player and every expired code are removed.
create or replace function public.create_link(p_player uuid, p_save jsonb)
returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
begin
  if jsonb_typeof(p_save) <> 'object' or length(p_save::text) > 524288 then
    raise exception 'These saves are too big to hand over.';
  end if;
  delete from device_links d where d.player = p_player or d.created_at < now() - interval '10 minutes';
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from device_links d where d.code = c);
  end loop;
  insert into device_links (code, player, save) values (c, p_player, p_save);
  return c;
end $$;

-- Use a code: returns the player id and the saves, and the code is spent.
create or replace function public.claim_link(p_code text)
returns table (player uuid, save jsonb)
language plpgsql volatile security definer set search_path = public as $$
declare
  c text := upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g'));
begin
  return query
    delete from device_links d
    where d.code = c and d.created_at >= now() - interval '10 minutes'
    returning d.player, d.save;
  if not found then
    raise exception 'This code is wrong or has expired: get a new one on your other device.';
  end if;
end $$;

revoke all on function public.link_ready() from public;
revoke all on function public.create_link(uuid, jsonb) from public;
revoke all on function public.claim_link(text) from public;
grant execute on function public.link_ready() to anon, authenticated;
grant execute on function public.create_link(uuid, jsonb) to anon, authenticated;
grant execute on function public.claim_link(text) to anon, authenticated;
