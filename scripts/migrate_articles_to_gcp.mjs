// scripts/migrate_articles_to_gcp.mjs
//
// Applies scripts/sql/create_articles_gcp.sql to GCP Cloud SQL and upserts
// all existing articles and article_revisions from Supabase into GCP Cloud SQL.

import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import pg from 'pg'

const envPath = path.resolve(process.cwd(), '.env.local')
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^([^#=]+)=(.*)$/)
    if (m && !process.env[m[1].trim()]) {
      process.env[m[1].trim()] = m[2].trim().replace(/^['"]|['"]$/g, '')
    }
  }
}

const gcpUrl =
  process.env.GCP_DATABASE_URL ||
  process.env.GCP_CONTRACTS_DATABASE_URL ||
  process.env.DATABASE_URL
const supaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supaKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!gcpUrl) throw new Error('Missing GCP_DATABASE_URL / GCP_CONTRACTS_DATABASE_URL')
if (!supaUrl || !supaKey) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY')

const pool = new pg.Pool({ connectionString: gcpUrl })
const supa = createClient(supaUrl, supaKey)

async function main() {
  const ddl = fs.readFileSync(path.resolve(process.cwd(), 'scripts/sql/create_articles_gcp.sql'), 'utf8')
  await pool.query(ddl)
  console.log('Applied create_articles_gcp.sql to GCP Cloud SQL')

  const { data: articles, error: aErr } = await supa
    .from('articles')
    .select('*')
    .order('created_at', { ascending: true })
  if (aErr) throw new Error(`Supabase articles error: ${aErr.message}`)

  for (const a of articles ?? []) {
    await pool.query(
      `INSERT INTO public.articles (
        id, title, slug, body, excerpt, hero_image, team_tags, sport, author,
        status, published_at, created_at, updated_at, subject_player_id, subject_player_name,
        dek, section, layout, seo_description, hero_width, hero_height, hero_alt
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,
        $10,$11,$12,$13,$14,$15,
        $16,$17,$18,$19,$20,$21,$22
      )
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        slug = EXCLUDED.slug,
        body = EXCLUDED.body,
        excerpt = EXCLUDED.excerpt,
        hero_image = EXCLUDED.hero_image,
        team_tags = EXCLUDED.team_tags,
        sport = EXCLUDED.sport,
        author = EXCLUDED.author,
        status = EXCLUDED.status,
        published_at = EXCLUDED.published_at,
        updated_at = EXCLUDED.updated_at,
        subject_player_id = EXCLUDED.subject_player_id,
        subject_player_name = EXCLUDED.subject_player_name,
        dek = EXCLUDED.dek,
        section = EXCLUDED.section,
        layout = EXCLUDED.layout,
        seo_description = EXCLUDED.seo_description,
        hero_width = EXCLUDED.hero_width,
        hero_height = EXCLUDED.hero_height,
        hero_alt = EXCLUDED.hero_alt`,
      [
        a.id,
        a.title,
        a.slug,
        JSON.stringify(a.body ?? { type: 'doc', content: [] }),
        a.excerpt ?? null,
        a.hero_image ?? null,
        Array.isArray(a.team_tags) ? a.team_tags : [],
        a.sport ?? 'mlb',
        a.author ?? 'George',
        a.status ?? 'draft',
        a.published_at ?? null,
        a.created_at ?? new Date().toISOString(),
        a.updated_at ?? new Date().toISOString(),
        a.subject_player_id ?? null,
        a.subject_player_name ?? null,
        a.dek ?? null,
        a.section ?? null,
        a.layout ?? 'standard',
        a.seo_description ?? null,
        a.hero_width ?? null,
        a.hero_height ?? null,
        a.hero_alt ?? null,
      ],
    )
  }
  console.log(`Synced ${(articles ?? []).length} articles into GCP Cloud SQL`)

  const { data: revs, error: rErr } = await supa
    .from('article_revisions')
    .select('*')
    .order('saved_at', { ascending: true })
  if (rErr) {
    console.warn(`Supabase article_revisions warning: ${rErr.message}`)
  } else {
    for (const r of revs ?? []) {
      await pool.query(
        `INSERT INTO public.article_revisions (id, article_id, title, body, meta, kind, saved_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO NOTHING`,
        [
          r.id,
          r.article_id,
          r.title,
          JSON.stringify(r.body ?? { type: 'doc', content: [] }),
          JSON.stringify(r.meta ?? {}),
          r.kind ?? 'autosave',
          r.saved_at ?? new Date().toISOString(),
        ],
      )
    }
    console.log(`Synced ${(revs ?? []).length} article_revisions into GCP Cloud SQL`)
  }
}

main()
  .catch(err => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => pool.end())
