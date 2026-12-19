# Online results (Supabase)

The game works without this; these steps turn on the daily "better than X%"
line and the endless leaderboard.

1. Create a free project at https://supabase.com (any region near the players).
2. Dashboard → **SQL Editor** → New query → paste `schema.sql` → Run.
3. Dashboard → **Project Settings → API**: copy the **Project URL** and the
   **publishable** key (or the legacy `anon` key).
   Never use the `secret` / `service_role` key in the game.
4. Put them in `src/online/config.ts`, commit and push. GitHub Pages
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
