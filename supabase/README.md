# Online results (Supabase)

The game works without this; these steps turn on the daily "better than X%"
line and the endless leaderboard.

1. Create a free project at https://supabase.com (any region near the players).
2. Dashboard → **SQL Editor** → New query → paste `schema.sql` → Run.
3. Dashboard → **Project Settings → API**: copy the **Project URL** and the
   **publishable** key (or the legacy `anon` key).
   Never use the `secret` / `service_role` key in the game.
4. Put them in `src/online/config.ts`, commit and push. Cloudflare Pages
   rebuilds and the online features appear.

Everything the browser may do is limited by Row Level Security: it can only
insert results and call the read functions in `schema.sql`.

## Friend groups (optional)

Private groups whose members see each other's daily result (altitude and
colored squares, never the answers), joined with a 6-character code or an
invite link (`?group=CODE`).

1. Run `schema.sql` first (groups use its `players` and `daily_results`).
2. SQL Editor → New query → paste `groups.sql` → Run. It is safe to run again.

Until `groups.sql` has run, the game hides everything about groups: it calls
`my_groups` once on load, and a missing function means "no groups here".
Limits (in `groups.sql`): 30 members a group, 3 groups per player, and one
group of their own at a time (after leaving it they may make another).

## Profiles and save sync (optional)

A username and a password (no email). A profile keeps the progress on every
device signed in to it, and only profiles appear on the endless leaderboard
and may be in groups. The daily and endless need no profile.

1. Run `schema.sql` and `groups.sql` first.
2. SQL Editor → New query → paste `accounts.sql` → Run. It is safe to run again.

Running it also moves the game to profiles: group members without a profile
leave their groups, and the old name-only leaderboard entries stop showing
(a player who makes a profile on the same device gets their runs back).
It also removes the one-time device codes of an earlier version.

Until `accounts.sql` has run, the game keeps the old name field: it calls
`accounts_ready` once, and a missing function means "no profiles here".

## Group members' flight logs (optional)

In a group, a member's name opens their flight log: every daily they flew
(altitude and squares, never the answers), streaks, categories and their
endless record. The game rebuilds the stats from the bands and each day's seed.

1. Run `schema.sql`, `groups.sql` and `accounts.sql` first.
2. SQL Editor → New query → paste `group-logs.sql` → Run. It is safe to run again.

Until it has run, the names in a group are plain text.

## Per-round stats (optional)

After a daily (and on an archive day), each row of "Round by round" shows a
thin bar of how everyone's answers landed on that round and the share that
got "Nice" or better. Only counts per round and band leave the server.

1. Run `schema.sql` first (it reads `daily_results`).
2. SQL Editor → New query → paste `round-stats.sql` → Run. It is safe to run again.

Until it has run, the rows stay as they were.
