// src/lib/articles.ts
//
// SERVER-ONLY FILE. Reads and writes `public.articles` and `public.article_revisions`
// in GCP Cloud SQL (x9lab-db via getGcpSqlPool()), with a safe fallback to Supabase
// only when GCP_DATABASE_URL / GCP_CONTRACTS_DATABASE_URL is not configured.

import { cache } from 'react'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { createAdminClient } from '@/lib/supabase'
import { logOnce } from '@/lib/log'

export interface TiptapDoc {
  type: 'doc'
  content?: Record<string, unknown>[]
}

export type ArticleLayout = 'standard' | 'feature' | 'data' | 'quick'
export const ARTICLE_LAYOUTS: ArticleLayout[] = ['standard', 'feature', 'data', 'quick']

export interface Article {
  id: string
  title: string
  slug: string
  body: TiptapDoc
  excerpt: string | null
  hero_image: string | null
  team_tags: string[]
  sport: string
  author: string
  status: 'draft' | 'published'
  published_at: string | null
  created_at: string
  updated_at: string
  subject_player_id: number | null
  subject_player_name: string | null
  dek: string | null
  section: string | null
  layout: ArticleLayout
  seo_description: string | null
  hero_width?: number | null
  hero_height?: number | null
  hero_alt?: string | null
}

export type ArticleSummary = Omit<Article, 'body' | 'dek' | 'section' | 'layout' | 'seo_description'>

export interface AdminArticleRow {
  id: string
  title: string
  slug: string
  status: 'draft' | 'published'
  team_tags: string[]
  published_at: string | null
  updated_at: string
}

const SUMMARY_COLUMNS =
  'id, title, slug, excerpt, hero_image, team_tags, sport, author, status, published_at, created_at, updated_at, subject_player_id, subject_player_name'

function toIso(v: unknown): string | null {
  if (v == null) return null
  if (v instanceof Date) return v.toISOString()
  return String(v)
}

function normalizeArticle(r: Record<string, unknown>): Article {
  return {
    id: String(r.id),
    title: String(r.title),
    slug: String(r.slug),
    body: (r.body as TiptapDoc) ?? { type: 'doc', content: [] },
    excerpt: (r.excerpt as string | null) ?? null,
    hero_image: (r.hero_image as string | null) ?? null,
    team_tags: Array.isArray(r.team_tags) ? (r.team_tags as string[]) : [],
    sport: String(r.sport ?? 'mlb'),
    author: String(r.author ?? 'George'),
    status: r.status === 'published' ? 'published' : 'draft',
    published_at: toIso(r.published_at),
    created_at: toIso(r.created_at) ?? new Date().toISOString(),
    updated_at: toIso(r.updated_at) ?? new Date().toISOString(),
    subject_player_id: r.subject_player_id != null ? Number(r.subject_player_id) : null,
    subject_player_name: (r.subject_player_name as string | null) ?? null,
    dek: (r.dek as string | null) ?? null,
    section: (r.section as string | null) ?? null,
    layout: ARTICLE_LAYOUTS.includes(r.layout as ArticleLayout) ? (r.layout as ArticleLayout) : 'standard',
    seo_description: (r.seo_description as string | null) ?? null,
    hero_width: r.hero_width != null ? Number(r.hero_width) : null,
    hero_height: r.hero_height != null ? Number(r.hero_height) : null,
    hero_alt: (r.hero_alt as string | null) ?? null,
  }
}

function normalizeSummary(r: Record<string, unknown>): ArticleSummary {
  const full = normalizeArticle(r)
  const { body: _b, dek: _d, section: _s, layout: _l, seo_description: _seo, ...rest } = full
  void _b; void _d; void _s; void _l; void _seo
  return rest
}

export async function getArticleById(id: string): Promise<Article | null> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const { rows } = await pool.query('SELECT * FROM public.articles WHERE id = $1 LIMIT 1', [id])
      return rows[0] ? normalizeArticle(rows[0] as Record<string, unknown>) : null
    } catch (err) {
      logOnce('getArticleById:gcp', 'getArticleById', 'GCP SQL error', err instanceof Error ? err.message : err)
      return null
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase.from('articles').select('*').eq('id', id).maybeSingle()
  if (error) {
    logOnce('getArticleById:supa', 'getArticleById', 'Supabase error', error.message)
    return null
  }
  return data
}

export const getLatestArticles = cache(async (limit = 6): Promise<ArticleSummary[]> => {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const { rows } = await pool.query(
        `SELECT ${SUMMARY_COLUMNS}
         FROM public.articles
         WHERE status = 'published' AND published_at <= now()
         ORDER BY published_at DESC
         LIMIT $1`,
        [limit],
      )
      return rows.map(r => normalizeSummary(r as Record<string, unknown>))
    } catch (err) {
      logOnce('getLatestArticles:gcp', 'getLatestArticles', 'GCP SQL error', err instanceof Error ? err.message : err)
      return []
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('articles')
    .select(SUMMARY_COLUMNS)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .order('published_at', { ascending: false })
    .limit(limit)
  if (error) {
    logOnce('getLatestArticles:supa', 'getLatestArticles', 'Supabase error', error.message)
    return []
  }
  return data ?? []
})

export async function getAllPublishedArticles(limit = 50): Promise<ArticleSummary[]> {
  return getLatestArticles(limit)
}

export async function getAllArticlesForAdmin(): Promise<AdminArticleRow[]> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const { rows } = await pool.query(
        `SELECT id, title, slug, status, team_tags, published_at, updated_at
         FROM public.articles
         ORDER BY updated_at DESC`,
      )
      return rows.map(r => {
        const row = r as Record<string, unknown>
        return {
          id: String(row.id),
          title: String(row.title),
          slug: String(row.slug),
          status: row.status === 'published' ? 'published' : 'draft',
          team_tags: Array.isArray(row.team_tags) ? (row.team_tags as string[]) : [],
          published_at: toIso(row.published_at),
          updated_at: toIso(row.updated_at) ?? new Date().toISOString(),
        }
      })
    } catch (err) {
      logOnce('getAllArticlesForAdmin:gcp', 'getAllArticlesForAdmin', 'GCP SQL error', err instanceof Error ? err.message : err)
      return []
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('articles')
    .select('id, title, slug, status, team_tags, published_at, updated_at')
    .order('updated_at', { ascending: false })
  if (error) {
    logOnce('getAllArticlesForAdmin:supa', 'getAllArticlesForAdmin', 'Supabase error', error.message)
    return []
  }
  return (data ?? []) as AdminArticleRow[]
}

export async function getPublishedArticlesWithBody(limit = 500): Promise<Article[]> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const { rows } = await pool.query(
        `SELECT *
         FROM public.articles
         WHERE status = 'published' AND published_at <= now()
         ORDER BY published_at DESC
         LIMIT $1`,
        [limit],
      )
      return rows.map(r => normalizeArticle(r as Record<string, unknown>))
    } catch (err) {
      logOnce('getPublishedArticlesWithBody:gcp', 'getPublishedArticlesWithBody', 'GCP SQL error', err instanceof Error ? err.message : err)
      return []
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('articles')
    .select('*')
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .order('published_at', { ascending: false })
    .limit(limit)
  if (error) {
    logOnce('getPublishedArticlesWithBody:supa', 'getPublishedArticlesWithBody', 'Supabase error', error.message)
    return []
  }
  return (data ?? []) as Article[]
}

export async function getRecentArticlesForNewsSitemap(
  sinceIso: string,
  nowIso: string,
  limit: number,
): Promise<{ slug: string; title: string; published_at: string }[]> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const { rows } = await pool.query(
        `SELECT slug, title, published_at
         FROM public.articles
         WHERE status = 'published' AND published_at >= $1 AND published_at <= $2
         ORDER BY published_at DESC
         LIMIT $3`,
        [sinceIso, nowIso, limit],
      )
      return rows.map(r => {
        const row = r as Record<string, unknown>
        return {
          slug: String(row.slug),
          title: String(row.title),
          published_at: toIso(row.published_at) ?? nowIso,
        }
      })
    } catch (err) {
      logOnce('news-sitemap:gcp', 'news-sitemap', 'GCP SQL error', err instanceof Error ? err.message : err)
      return []
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('articles')
    .select('slug, title, published_at')
    .eq('status', 'published')
    .gte('published_at', sinceIso)
    .lte('published_at', nowIso)
    .order('published_at', { ascending: false })
    .limit(limit)
  if (error) {
    logOnce('news-sitemap:supa', 'news-sitemap', 'Supabase error', error.message)
    return []
  }
  return (data ?? []) as { slug: string; title: string; published_at: string }[]
}

export async function getArticlesByTeam(teamCode: string, limit = 10): Promise<ArticleSummary[]> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const { rows } = await pool.query(
        `SELECT ${SUMMARY_COLUMNS}
         FROM public.articles
         WHERE status = 'published' AND published_at <= now() AND team_tags @> ARRAY[$1]::text[]
         ORDER BY published_at DESC
         LIMIT $2`,
        [teamCode, limit],
      )
      return rows.map(r => normalizeSummary(r as Record<string, unknown>))
    } catch (err) {
      logOnce('getArticlesByTeam:gcp', 'getArticlesByTeam', 'GCP SQL error', err instanceof Error ? err.message : err)
      return []
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('articles')
    .select(SUMMARY_COLUMNS)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .contains('team_tags', [teamCode])
    .order('published_at', { ascending: false })
    .limit(limit)
  if (error) {
    logOnce('getArticlesByTeam:supa', 'getArticlesByTeam', 'Supabase error', error.message)
    return []
  }
  return data ?? []
}

export async function getArticleBySlug(slug: string): Promise<Article | null> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const { rows } = await pool.query(
        `SELECT *
         FROM public.articles
         WHERE slug = $1 AND status = 'published' AND published_at <= now()
         LIMIT 1`,
        [slug],
      )
      return rows[0] ? normalizeArticle(rows[0] as Record<string, unknown>) : null
    } catch (err) {
      logOnce('getArticleBySlug:gcp', 'getArticleBySlug', 'GCP SQL error', err instanceof Error ? err.message : err)
      return null
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('articles')
    .select('*')
    .eq('slug', slug)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .maybeSingle()
  if (error) {
    logOnce('getArticleBySlug:supa', 'getArticleBySlug', 'Supabase error', error.message)
    return null
  }
  return data
}

export async function getArticleBySlugForAdmin(slug: string): Promise<Article | null> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const { rows } = await pool.query('SELECT * FROM public.articles WHERE slug = $1 LIMIT 1', [slug])
      return rows[0] ? normalizeArticle(rows[0] as Record<string, unknown>) : null
    } catch (err) {
      logOnce('getArticleBySlugForAdmin:gcp', 'getArticleBySlugForAdmin', 'GCP SQL error', err instanceof Error ? err.message : err)
      return null
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase.from('articles').select('*').eq('slug', slug).maybeSingle()
  if (error) {
    logOnce('getArticleBySlugForAdmin:supa', 'getArticleBySlugForAdmin', 'Supabase error', error.message)
    return null
  }
  return data
}

export interface CreateArticleInput {
  title: string
  slug: string
  body: TiptapDoc
  excerpt?: string
  hero_image?: string
  team_tags: string[]
  sport?: string
  author?: string
  dek?: string
  section?: string
  layout?: ArticleLayout
  seo_description?: string
  subject_player_id?: number | null
  subject_player_name?: string | null
  hero_width?: number | null
  hero_height?: number | null
  hero_alt?: string
}

export interface UpdateArticleInput {
  id: string
  title?: string
  body?: TiptapDoc
  excerpt?: string
  hero_image?: string
  team_tags?: string[]
  author?: string
  dek?: string
  section?: string
  layout?: ArticleLayout
  seo_description?: string
  hero_width?: number | null
  hero_height?: number | null
  hero_alt?: string
  subject_player_id?: number | null
  subject_player_name?: string | null
}

function extraFields(i: Partial<CreateArticleInput>) {
  const o: Record<string, unknown> = {}
  if (i.dek !== undefined) o.dek = i.dek || null
  if (i.section !== undefined) o.section = i.section || null
  if (i.layout !== undefined && ARTICLE_LAYOUTS.includes(i.layout)) o.layout = i.layout
  if (i.seo_description !== undefined) o.seo_description = i.seo_description || null
  if (i.hero_width !== undefined) o.hero_width = i.hero_width
  if (i.hero_height !== undefined) o.hero_height = i.hero_height
  if (i.hero_alt !== undefined) o.hero_alt = i.hero_alt || null
  if (i.subject_player_id !== undefined) o.subject_player_id = i.subject_player_id
  if (i.subject_player_name !== undefined) o.subject_player_name = i.subject_player_name
  return o
}

export async function createArticle(input: CreateArticleInput): Promise<Article | null> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const layout = input.layout && ARTICLE_LAYOUTS.includes(input.layout) ? input.layout : 'standard'
      const { rows } = await pool.query(
        `INSERT INTO public.articles (
          title, slug, body, excerpt, hero_image, team_tags, sport, author, status,
          dek, section, layout, seo_description, hero_width, hero_height, hero_alt,
          subject_player_id, subject_player_name
        ) VALUES (
          $1,$2,$3::jsonb,$4,$5,$6::text[],$7,$8,'draft',
          $9,$10,$11,$12,$13,$14,$15,$16,$17
        ) RETURNING *`,
        [
          input.title,
          input.slug,
          JSON.stringify(input.body ?? { type: 'doc', content: [] }),
          input.excerpt ?? null,
          input.hero_image ?? null,
          input.team_tags ?? [],
          input.sport ?? 'mlb',
          input.author ?? 'George',
          input.dek || null,
          input.section || null,
          layout,
          input.seo_description || null,
          input.hero_width ?? null,
          input.hero_height ?? null,
          input.hero_alt || null,
          input.subject_player_id ?? null,
          input.subject_player_name ?? null,
        ],
      )
      return rows[0] ? normalizeArticle(rows[0] as Record<string, unknown>) : null
    } catch (err) {
      logOnce('createArticle:gcp', 'createArticle', 'GCP SQL error', err instanceof Error ? err.message : err)
      return null
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('articles')
    .insert({
      title: input.title,
      slug: input.slug,
      body: input.body,
      excerpt: input.excerpt ?? null,
      hero_image: input.hero_image ?? null,
      team_tags: input.team_tags,
      sport: input.sport ?? 'mlb',
      author: input.author ?? 'George',
      status: 'draft',
      ...extraFields(input),
    })
    .select()
    .single()
  if (error) {
    logOnce('createArticle:supa', 'createArticle', 'Supabase error', error.message)
    return null
  }
  return data
}

export async function updateArticle(input: UpdateArticleInput): Promise<Article | null> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const sets: string[] = ['updated_at = now()']
      const vals: unknown[] = []
      const push = (col: string, val: unknown, cast = '') => {
        vals.push(val)
        sets.push(`${col} = $${vals.length}${cast}`)
      }
      if (input.title !== undefined) push('title', input.title)
      if (input.body !== undefined) push('body', JSON.stringify(input.body), '::jsonb')
      if (input.excerpt !== undefined) push('excerpt', input.excerpt || null)
      if (input.hero_image !== undefined) push('hero_image', input.hero_image || null)
      if (input.team_tags !== undefined) push('team_tags', input.team_tags, '::text[]')
      if (input.author !== undefined) push('author', input.author)
      if (input.dek !== undefined) push('dek', input.dek || null)
      if (input.section !== undefined) push('section', input.section || null)
      if (input.layout !== undefined && ARTICLE_LAYOUTS.includes(input.layout)) push('layout', input.layout)
      if (input.seo_description !== undefined) push('seo_description', input.seo_description || null)
      if (input.hero_width !== undefined) push('hero_width', input.hero_width)
      if (input.hero_height !== undefined) push('hero_height', input.hero_height)
      if (input.hero_alt !== undefined) push('hero_alt', input.hero_alt || null)
      if (input.subject_player_id !== undefined) push('subject_player_id', input.subject_player_id)
      if (input.subject_player_name !== undefined) push('subject_player_name', input.subject_player_name)

      vals.push(input.id)
      const { rows } = await pool.query(
        `UPDATE public.articles SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`,
        vals,
      )
      return rows[0] ? normalizeArticle(rows[0] as Record<string, unknown>) : null
    } catch (err) {
      logOnce('updateArticle:gcp', 'updateArticle', 'GCP SQL error', err instanceof Error ? err.message : err)
      return null
    }
  }
  const supabase = createAdminClient()
  const { id, ...fields } = input
  const { dek, section, layout, seo_description, hero_width, hero_height, hero_alt, subject_player_id, subject_player_name, ...core } = fields
  const { data, error } = await supabase
    .from('articles')
    .update({ ...core, ...extraFields({ dek, section, layout, seo_description, hero_width, hero_height, hero_alt, subject_player_id, subject_player_name }) })
    .eq('id', id)
    .select()
    .single()
  if (error) {
    logOnce('updateArticle:supa', 'updateArticle', 'Supabase error', error.message)
    return null
  }
  return data
}

export async function publishArticle(id: string, at?: string | null): Promise<Article | null> {
  const when = at && !Number.isNaN(Date.parse(at)) ? new Date(at).toISOString() : new Date().toISOString()
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const { rows } = await pool.query(
        `UPDATE public.articles
         SET status = 'published', published_at = $1, updated_at = now()
         WHERE id = $2
         RETURNING *`,
        [when, id],
      )
      return rows[0] ? normalizeArticle(rows[0] as Record<string, unknown>) : null
    } catch (err) {
      logOnce('publishArticle:gcp', 'publishArticle', 'GCP SQL error', err instanceof Error ? err.message : err)
      return null
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('articles')
    .update({ status: 'published', published_at: when })
    .eq('id', id)
    .select()
    .single()
  if (error) {
    logOnce('publishArticle:supa', 'publishArticle', 'Supabase error', error.message)
    return null
  }
  return data
}

export async function unpublishArticle(id: string): Promise<Article | null> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const { rows } = await pool.query(
        `UPDATE public.articles SET status = 'draft', updated_at = now() WHERE id = $1 RETURNING *`,
        [id],
      )
      return rows[0] ? normalizeArticle(rows[0] as Record<string, unknown>) : null
    } catch (err) {
      logOnce('unpublishArticle:gcp', 'unpublishArticle', 'GCP SQL error', err instanceof Error ? err.message : err)
      return null
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase.from('articles').update({ status: 'draft' }).eq('id', id).single()
  if (error) {
    logOnce('unpublishArticle:supa', 'unpublishArticle', 'Supabase error', error.message)
    return null
  }
  return data
}

// ---- Revisions ----

export interface ArticleRevision {
  id: string
  article_id: string
  title: string
  kind: string
  saved_at: string
}

const MAX_REVISIONS = 40

export async function saveRevision(
  articleId: string,
  title: string,
  body: TiptapDoc,
  meta: Record<string, unknown>,
  kind: 'autosave' | 'save' | 'publish',
): Promise<void> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      await pool.query(
        `INSERT INTO public.article_revisions (article_id, title, body, meta, kind)
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)`,
        [articleId, title, JSON.stringify(body), JSON.stringify(meta), kind],
      )
      await pool.query(
        `DELETE FROM public.article_revisions
         WHERE id IN (
           SELECT id FROM public.article_revisions
           WHERE article_id = $1
           ORDER BY saved_at DESC
           OFFSET $2
         )`,
        [articleId, MAX_REVISIONS],
      )
      return
    } catch (err) {
      logOnce('saveRevision:gcp', 'saveRevision', 'GCP SQL error', err instanceof Error ? err.message : err)
      return
    }
  }
  const supabase = createAdminClient()
  const { error } = await supabase.from('article_revisions').insert({ article_id: articleId, title, body, meta, kind })
  if (error) {
    logOnce('saveRevision:supa', 'saveRevision', 'Supabase error', error.message)
    return
  }
  const { data } = await supabase
    .from('article_revisions')
    .select('id')
    .eq('article_id', articleId)
    .order('saved_at', { ascending: false })
    .range(MAX_REVISIONS, MAX_REVISIONS + 200)
  const old = (data ?? []).map((r: { id: string }) => r.id)
  if (old.length) await supabase.from('article_revisions').delete().in('id', old)
}

export async function listRevisions(articleId: string): Promise<ArticleRevision[]> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const { rows } = await pool.query(
        `SELECT id, article_id, title, kind, saved_at
         FROM public.article_revisions
         WHERE article_id = $1
         ORDER BY saved_at DESC
         LIMIT $2`,
        [articleId, MAX_REVISIONS],
      )
      return rows.map(r => {
        const row = r as Record<string, unknown>
        return {
          id: String(row.id),
          article_id: String(row.article_id),
          title: String(row.title),
          kind: String(row.kind),
          saved_at: toIso(row.saved_at) ?? new Date().toISOString(),
        }
      })
    } catch (err) {
      logOnce('listRevisions:gcp', 'listRevisions', 'GCP SQL error', err instanceof Error ? err.message : err)
      return []
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('article_revisions')
    .select('id, article_id, title, kind, saved_at')
    .eq('article_id', articleId)
    .order('saved_at', { ascending: false })
    .limit(MAX_REVISIONS)
  if (error) {
    logOnce('listRevisions:supa', 'listRevisions', 'Supabase error', error.message)
    return []
  }
  return (data ?? []) as ArticleRevision[]
}

export async function getRevision(
  id: string,
): Promise<{ title: string; body: TiptapDoc; meta: Record<string, unknown> } | null> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const { rows } = await pool.query(
        'SELECT title, body, meta FROM public.article_revisions WHERE id = $1 LIMIT 1',
        [id],
      )
      if (!rows[0]) return null
      const row = rows[0] as Record<string, unknown>
      return {
        title: String(row.title),
        body: (row.body as TiptapDoc) ?? { type: 'doc', content: [] },
        meta: (row.meta as Record<string, unknown>) ?? {},
      }
    } catch (err) {
      logOnce('getRevision:gcp', 'getRevision', 'GCP SQL error', err instanceof Error ? err.message : err)
      return null
    }
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('article_revisions')
    .select('title, body, meta')
    .eq('id', id)
    .maybeSingle()
  if (error) {
    logOnce('getRevision:supa', 'getRevision', 'Supabase error', error.message)
    return null
  }
  return data as { title: string; body: TiptapDoc; meta: Record<string, unknown> } | null
}
