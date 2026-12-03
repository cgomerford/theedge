-- The MLB test, step 2: pitch maps, hot zones and batted-ball shape for every minor leaguer, from the game feed. Run this file yourself in the Supabase SQL editor before scripts/build_milb_pitch_maps.py is run.
-- Additive only: two new tables, nothing existing is touched.
--
--   milb_pitch_maps          one row per player, role, level and season. role 'bat' = the pitches he FACED as a batter; role 'pitch' = the pitches he THREW. Compact by design (about 4 to 8 KB a row,
--                            roughly 15,000 to 25,000 rows for two seasons of every level), so it holds summaries, not every pitch row:
--       cells     a 12 x 16 grid of quarter-foot squares over the plate (x -1.5 to 1.5 ft, z 0.5 to 4.5 ft, catcher's view) with counts per square: pitches, swings, whiffs, called strikes, and for the
--                 pitch that ended the plate appearance: at-bats, hits, total bases, strikeouts. This is what the hot-zone map and its colors are built from.
--       points    up to 300 pitches sampled evenly across the season, [x, z, outcome] with outcome 0 ball, 1 called strike, 2 swing and miss, 3 foul, 4 in play out, 5 in play hit, 6 home run.
--                 The pitch map draws these; the counts in `cells` and `tracked` say how many pitches there really were.
--       spray     up to 200 balls in play, [coordX, coordY, outcome] (Savant-style hit coordinates), role 'bat' only.
--       batted    counts of balls in play by trajectory (ground ball, line drive, fly ball, pop-up), hard-hit (95+ mph) and sums of exit speed and launch angle with their counts.
--       monthly   the same batted-ball counts by month, so a change in how he hits the ball (more ground balls, a lower launch angle) shows up over time.
--       Pitch location, speed and type exist for Triple-A and Single-A only (High-A has the pitch type, Double-A neither); every level has batted-ball data. A level without location has tracked = 0 and
--       an empty grid: the page says so and never fills it in.
--   milb_pitch_maps_games    the games already counted, so the nightly run adds only new games and a re-run never counts a game twice.
--
-- Single writer for both: scripts/build_milb_pitch_maps.py (source: MLB Stats API /api/v1/game/{pk}/playByPlay, curl-verified 2026-11-14: playEvents[].pitchData.coordinates.pX / pZ, strikeZoneTop /
-- strikeZoneBottom, details.call.code / description / type, and hitData.launchSpeed / launchAngle / trajectory / coordinates on the in-play pitch).
-- Storage: two seasons of every level is about 100 to 200 MB. Nothing here is read by a browser; the site reads it server-side with the service role.

create table if not exists milb_pitch_maps (
  role        text         not null check (role in ('bat', 'pitch')),
  player_id   int          not null,
  level       text         not null check (level in ('aaa', 'aa', 'higha', 'a', 'fsl')),
  season      smallint     not null,
  pitches     int          not null default 0,     -- every pitch in the games counted
  tracked     int          not null default 0,     -- pitches that have a location
  bip         int          not null default 0,     -- balls in play
  sz_top      numeric,                              -- mean top and bottom of the batter's strike zone over the tracked pitches (feet)
  sz_bot      numeric,
  cells       jsonb,
  points      jsonb,
  spray       jsonb,
  batted      jsonb,
  monthly     jsonb,
  updated_at  timestamptz  not null default now(),
  primary key (role, player_id, level, season)
);
create index if not exists idx_milb_pitch_maps_player on milb_pitch_maps (player_id, role);

create table if not exists milb_pitch_maps_games (
  game_pk     bigint       primary key,
  level       text         not null,
  season      smallint     not null,
  counted_at  timestamptz  not null default now()
);
