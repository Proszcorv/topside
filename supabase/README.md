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
