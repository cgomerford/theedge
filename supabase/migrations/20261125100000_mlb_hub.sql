-- The /mlb hub: one shared snapshot row per day, and a small per-person "jump back in" list.
-- NOT APPLIED. Written for George's review (CLAUDE.md: schema locked -> data layer -> precompute cron -> UI).
--
-- Two tables, one writer each:
--   mlb_hub_snapshot  written ONLY by scripts/sync_mlb_hub_snapshot.py (nightly cron, after the daily data jobs). The page and /api/me/hub only read it.
--   viewer_recent     written ONLY by record_viewer_recent() below, which src/lib/viewer-recent.ts calls (service role). Nothing else inserts or deletes.
-- Row shapes inside the jsonb columns are the types in src/lib/mlb-hub/types.ts; change both together.
-- numeric comes back as a string: Number() it. Neither table is read by the browser directly: RLS is on with no policies, so only the service role can touch them.

create table if not exists mlb_hub_snapshot (
  snapshot_date  date primary key,                                           -- the ET calendar day the snapshot is for
  season_phase   text not null check (season_phase in ('spring','regular','postseason','offseason')),
  built_at       timestamptz not null default now(),
  games          jsonb not null default '[]'::jsonb,                          -- HubGame[]: that day's slate (first pitch, probables, matchup_line)
  leaders        jsonb not null default 'null'::jsonb,                        -- HubLeaders: which board (regular or postseason) and its stat lists
  articles       jsonb not null default '[]'::jsonb,                          -- HubArticle[]: latest x9Lab articles
  farm           jsonb not null default '{"aaa":[],"aa":[],"pitches":[]}'::jsonb, -- HubFarm: AAA / AA hitters by OPS; pitches stays [] until the minor-league pitch grading exists
  key_dates      jsonb not null default '[]'::jsonb,                          -- HubKeyDate[]: offseason calendar (empty in season)
  news           jsonb not null default '[]'::jsonb,                          -- HubNews[]: around the league (source, url, published_at or null)
  featured       jsonb not null default 'null'::jsonb                         -- HubFeatured: stat of the day, and the lab spotlight
);
alter table mlb_hub_snapshot enable row level security;
-- The page asks for the newest row ("order by snapshot_date desc limit 1"): the primary key already serves that, so there is no extra index.

-- Jump back in: the last things a signed-in person opened. One row per (person, kind, thing); opening it again moves viewed_at forward. The newest 20 per person are kept.
create table if not exists viewer_recent (
  subscriber_id  uuid not null references subscribers(id) on delete cascade,
  kind           text not null check (kind in ('player','lab','game','ask','saved_view','farm_board')),
  ref_id         text not null,                                               -- player id, lab slug, game slug, ask phrase hash, saved-view id, 'aaa' / 'aa'
  label          text not null,                                               -- what the row says ("Cristopher Sánchez", "Pitch Shape Lab")
  href           text not null,                                               -- a site path only (starts with '/')
  viewed_at      timestamptz not null default now(),
  primary key (subscriber_id, kind, ref_id),                                  -- this is the unique (subscriber_id, kind, ref_id)
  check (href like '/%' and href not like '//%')
);
create index if not exists viewer_recent_latest_idx on viewer_recent (subscriber_id, viewed_at desc);
alter table viewer_recent enable row level security;

-- The one writer: upsert the row, then drop everything older than the newest 20 for that person. One call, one round trip, no race between two tabs.
create or replace function record_viewer_recent(p_subscriber uuid, p_kind text, p_ref text, p_label text, p_href text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into viewer_recent (subscriber_id, kind, ref_id, label, href, viewed_at)
  values (p_subscriber, p_kind, p_ref, left(p_label, 120), p_href, now())
  on conflict (subscriber_id, kind, ref_id) do update set label = excluded.label, href = excluded.href, viewed_at = now();

  delete from viewer_recent v
  where v.subscriber_id = p_subscriber
    and (v.kind, v.ref_id) not in (
      select r.kind, r.ref_id from viewer_recent r where r.subscriber_id = p_subscriber order by r.viewed_at desc limit 20);
end $$;
revoke all on function record_viewer_recent(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function record_viewer_recent(uuid, text, text, text, text) to service_role;
