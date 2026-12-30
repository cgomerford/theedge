-- GCP Cloud SQL (x9lab).

-- Game conditions, one row per game. SOLE WRITER: scripts/load_game_conditions.py.
CREATE TABLE IF NOT EXISTS game_conditions (
  game_pk     integer PRIMARY KEY,
  game_date   date    NOT NULL,
  season      integer NOT NULL,
  game_type   text    NOT NULL,
  day_night   text,          -- 'day' | 'night'
  sky         text,          -- MLB's condition string, e.g. 'Sunny', 'Roof Closed', 'Dome'
  temp_f      integer,
  wind_mph    integer,
  wind_dir    text,          -- e.g. 'In From RF', 'Out To CF', 'L To R', 'None'
  venue_id    integer,
  venue_name  text,
  turf_type   text,          -- 'Grass' | 'Artificial Turf'
  roof_type   text,          -- 'Open' | 'Retractable' | 'Dome'
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Trend charts a member saves to My x9Lab. SOLE WRITER: src/app/api/me/saved-charts/route.ts.
CREATE TABLE IF NOT EXISTS saved_trend_charts (
  id            bigserial PRIMARY KEY,
  subscriber_id text    NOT NULL,
  player_id     integer NOT NULL,
  player_name   text    NOT NULL,
  title         text    NOT NULL,
  config        jsonb   NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saved_trend_charts_owner ON saved_trend_charts (subscriber_id, created_at DESC);
