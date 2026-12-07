-- scripts/sql/create_contracts_gcp.sql
--
-- Cloud SQL (PostgreSQL 16) schema for MLB player contract & CBT commitments
-- on x9lab-prod:us-central1:x9lab-db (database: x9lab).
-- Matches src/lib/front-office/team.ts & scripts/load_contracts_csv.py.

create table if not exists player_contract_seasons (
  player_id     integer  not null,
  season        smallint not null,
  salary_usd    bigint   not null,
  deferred_usd  bigint   not null default 0,
  guaranteed    boolean  not null default true,
  option_type   text,
  source_url    text     not null,
  verified_at   date     not null,
  primary key (player_id, season)
);

create index if not exists idx_player_contract_seasons_season
  on player_contract_seasons (season, salary_usd desc);

create table if not exists player_contracts (
  player_id            integer primary key,
  player_name          text,
  expires_after_season smallint not null,
  source               text,
  updated_at           timestamptz not null default now()
);
