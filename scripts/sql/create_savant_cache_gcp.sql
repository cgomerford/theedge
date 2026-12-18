-- scripts/sql/create_savant_cache_gcp.sql
--
-- Gzip-compressed cache-aside table on GCP Cloud SQL (x9lab-db) for parsed Savant / lab payloads
-- that exceed Next.js's 2 MB fetch-cache ceiling (pitcher-pitch-log, batter-pitch-log, situational
-- zones, start trends, etc.). Replaces the uncompressed legacy Supabase `savant_fetch_cache`.
-- Reader/writer: src/lib/savant-cache.ts (and optional nightly pre-warmers).

CREATE TABLE IF NOT EXISTS public.savant_cache_gcp (
  cache_key   text        PRIMARY KEY,
  payload_gz  bytea       NOT NULL,
  fetched_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS savant_cache_gcp_fetched_at_idx
  ON public.savant_cache_gcp (fetched_at DESC);
