-- One precomputed row per hitter, season and batting side for the Batting Lab Swing and Contact tabs.
-- Only writer of both tables: scripts/build_hitter_visual.py (nightly, after load_pitch_swing.py). Regular season only.
CREATE TABLE IF NOT EXISTS hitter_visual_season (
  season         smallint    NOT NULL,
  batter_id      integer     NOT NULL,
  stand          char(1)     NOT NULL CHECK (stand IN ('L', 'R')),
  averages       jsonb       NOT NULL,
  months         jsonb       NOT NULL,
  by_pitch       jsonb       NOT NULL,
  bat_speed_bins jsonb       NOT NULL,
  depth_bins     jsonb       NOT NULL,
  depth_outcome  jsonb       NOT NULL,
  swing_dots     jsonb       NOT NULL,
  zone           jsonb       NOT NULL,
  batted_balls   jsonb       NOT NULL,
  launch_bins    jsonb       NOT NULL,
  contact        jsonb       NOT NULL,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (season, batter_id, stand)
);
CREATE INDEX IF NOT EXISTS hitter_visual_season_batter_idx ON hitter_visual_season (batter_id, season);
CREATE TABLE IF NOT EXISTS hitter_visual_league (
  season     smallint    PRIMARY KEY,
  averages   jsonb       NOT NULL,  -- {hitters, <measure>: {p10, p50, p90}} for hitters with 200+ full swings
  by_pitch   jsonb       NOT NULL,  -- {<pitch type>: {hitters, aa, tilt, depth}}: middle of hitters with 25+ full swings at it
  updated_at timestamptz NOT NULL DEFAULT now()
);
