-- Called Shot (/called-shot): two NEW tables on Cloud SQL. Nothing existing is changed.
-- Only writer: src/lib/called-shot/store.ts
-- subscriber_id is the id in subscribers (which lives on the VM Postgres, so there is no foreign key). No email is ever stored here.
-- test = true marks rows made by a local dev server, so trying the game on localhost never reaches the public boards.

create table if not exists called_shot_players (
  subscriber_id uuid not null,
  test          boolean not null default false,
  name          text not null check (char_length(name) between 2 and 16),
  name_key      text not null,                       -- lower case, letters and digits only: stops look-alike names
  hidden        boolean not null default false,      -- set by hand to take a name off the boards
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (subscriber_id, test),
  unique (name_key, test)
);

-- One row per person per day: the calls they made, scored on the server as they were made.
create table if not exists called_shot_runs (
  id            uuid primary key,                    -- also kept in the player's cs_run cookie, so a round can be picked up again
  day           date not null,                       -- New York day
  subscriber_id uuid,                                -- null until the player signs in
  test          boolean not null default false,
  calls         jsonb not null default '[]'::jsonb,  -- [{t, x, z, pts, data}] in order
  points        smallint not null default 0,
  data_points   smallint not null default 0,
  right_calls   smallint not null default 0,
  perfect       smallint not null default 0,         -- pitches worth 90 or more
  badge         text,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz                          -- set with the tenth call; only finished rounds count
);
create unique index if not exists called_shot_runs_one_a_day on called_shot_runs (subscriber_id, day, test) where subscriber_id is not null;
create index if not exists called_shot_runs_board on called_shot_runs (day, points desc) where finished_at is not null and subscriber_id is not null;
