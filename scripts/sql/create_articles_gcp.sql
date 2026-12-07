-- scripts/sql/create_articles_gcp.sql
--
-- Creates public.articles and public.article_revisions in GCP Cloud SQL (x9lab-db)
-- with the exact schema used by src/lib/articles.ts and /admin/articles.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.articles (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title                text NOT NULL,
  slug                 text NOT NULL UNIQUE,
  body                 jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  excerpt              text,
  hero_image           text,
  team_tags            text[] NOT NULL DEFAULT '{}'::text[],
  sport                text NOT NULL DEFAULT 'mlb',
  author               text NOT NULL DEFAULT 'George',
  status               text NOT NULL DEFAULT 'draft',
  published_at         timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  subject_player_id    int,
  subject_player_name  text,
  dek                  text,
  section              text,
  layout               text NOT NULL DEFAULT 'standard',
  seo_description      text,
  hero_width           int,
  hero_height          int,
  hero_alt             text
);

CREATE INDEX IF NOT EXISTS articles_published_idx
  ON public.articles (status, published_at DESC);

CREATE INDEX IF NOT EXISTS articles_team_tags_gin
  ON public.articles USING gin (team_tags);

CREATE TABLE IF NOT EXISTS public.article_revisions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id  uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  title       text NOT NULL,
  body        jsonb NOT NULL,
  meta        jsonb NOT NULL DEFAULT '{}'::jsonb,
  kind        text NOT NULL DEFAULT 'autosave',
  saved_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS article_revisions_article_idx
  ON public.article_revisions (article_id, saved_at DESC);
