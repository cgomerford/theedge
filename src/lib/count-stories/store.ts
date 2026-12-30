// src/lib/count-stories/store.ts
//
// Server-only GCP Cloud SQL (x9lab-db via getGcpSqlPool()) storage for
// `public.story_drafts` and `public.story_draft_revisions`.
// RLS is enabled with no public policies; only server code reads and writes these tables.

import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import {
  StoryContentSchema,
  slugifyStory,
  type StoryContent,
  type StoryDraftRecord,
  type StoryDraftSummary,
  type StoryRevisionRecord,
  type StorySource,
  type StoryStatus,
} from './schema'
import {
  SAMPLE_STORY_POST_TEXT,
  SAMPLE_STORY_SERIES,
  SAMPLE_STORY_SLUG,
  SAMPLE_STORY_TITLE,
  SAMPLE_STORY_TOPIC,
  buildSampleStoryContent,
} from './sample'

const MAX_REVISIONS = 20

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString()
  return v ? String(v) : new Date().toISOString()
}

function normalizeRow(row: Record<string, unknown>): StoryDraftRecord {
  const parsedContent = StoryContentSchema.safeParse(row.content)
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    series: String(row.series ?? 'Count Stories'),
    topic: String(row.topic ?? ''),
    status: (row.status === 'edited' || row.status === 'final' ? row.status : 'draft') as StoryStatus,
    content: parsedContent.success ? parsedContent.data : buildSampleStoryContent(),
    post_text: String(row.post_text ?? ''),
    source: (row.source === 'assistant' ? 'assistant' : 'manual') as StorySource,
    revision: Number(row.revision ?? 1),
    created_at: toIso(row.created_at),
    updated_at: toIso(row.updated_at),
  }
}

function normalizeRevision(row: Record<string, unknown>): StoryRevisionRecord {
  const parsedContent = StoryContentSchema.safeParse(row.content)
  return {
    id: String(row.id),
    draft_id: String(row.draft_id),
    revision: Number(row.revision ?? 1),
    title: String(row.title ?? ''),
    status: (row.status === 'edited' || row.status === 'final' ? row.status : 'draft') as StoryStatus,
    content: parsedContent.success ? parsedContent.data : buildSampleStoryContent(),
    post_text: String(row.post_text ?? ''),
    source: (row.source === 'assistant' ? 'assistant' : 'manual') as StorySource,
    saved_at: toIso(row.saved_at),
  }
}

function isMissingTableError(err: unknown): boolean {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : ''
  const msg = err instanceof Error ? err.message : String(err)
  return code === '42P01' || (/story_drafts/i.test(msg) && /does not exist/i.test(msg))
}

function requirePool() {
  const pool = getGcpSqlPool()
  if (!pool) {
    throw new Error('GCP Cloud SQL pool is not configured (set GCP_DATABASE_URL or GCP_CONTRACTS_DATABASE_URL).')
  }
  return pool
}

export async function listStoryDrafts(): Promise<{ drafts: StoryDraftSummary[]; migrationMissing: boolean; error?: string }> {
  const pool = getGcpSqlPool()
  if (!pool) {
    return {
      drafts: [],
      migrationMissing: false,
      error: 'GCP Cloud SQL is not configured (set GCP_DATABASE_URL or GCP_CONTRACTS_DATABASE_URL).',
    }
  }

  try {
    const { rows } = await pool.query(
      `SELECT id, slug, title, series, topic, status, source, revision,
              coalesce(jsonb_array_length(content->'pages'), 0)::int AS page_count,
              created_at, updated_at
       FROM public.story_drafts
       ORDER BY updated_at DESC`,
    )
    noteGcpSqlSuccess()
    const drafts: StoryDraftSummary[] = rows.map(r => {
      const row = r as Record<string, unknown>
      return {
        id: String(row.id),
        slug: String(row.slug),
        title: String(row.title),
        series: String(row.series ?? 'Count Stories'),
        topic: String(row.topic ?? ''),
        status: (row.status === 'edited' || row.status === 'final' ? row.status : 'draft') as StoryStatus,
        source: (row.source === 'assistant' ? 'assistant' : 'manual') as StorySource,
        revision: Number(row.revision ?? 1),
        page_count: Number(row.page_count ?? 0),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      }
    })
    return { drafts, migrationMissing: false }
  } catch (err) {
    if (isMissingTableError(err)) {
      return {
        drafts: [],
        migrationMissing: true,
        error: 'Table public.story_drafts does not exist yet on GCP Cloud SQL. Run supabase/migrations/20261230150000_story_drafts.sql against x9lab-db.',
      }
    }
    noteGcpSqlFailure(err)
    return {
      drafts: [],
      migrationMissing: false,
      error: err instanceof Error ? err.message : 'GCP Cloud SQL query failed',
    }
  }
}

export async function getStoryDraftById(id: string): Promise<StoryDraftRecord | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  try {
    const { rows } = await pool.query(
      'SELECT * FROM public.story_drafts WHERE id = $1 LIMIT 1',
      [id],
    )
    noteGcpSqlSuccess()
    return rows[0] ? normalizeRow(rows[0] as Record<string, unknown>) : null
  } catch (err) {
    noteGcpSqlFailure(err)
    return null
  }
}

export async function getStoryDraftBySlug(slug: string): Promise<StoryDraftRecord | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  try {
    const { rows } = await pool.query(
      'SELECT * FROM public.story_drafts WHERE slug = $1 LIMIT 1',
      [slug],
    )
    noteGcpSqlSuccess()
    return rows[0] ? normalizeRow(rows[0] as Record<string, unknown>) : null
  } catch (err) {
    noteGcpSqlFailure(err)
    return null
  }
}

export async function listStoryRevisions(draftId: string): Promise<StoryRevisionRecord[]> {
  const pool = getGcpSqlPool()
  if (!pool) return []
  try {
    const { rows } = await pool.query(
      `SELECT id, draft_id, revision, title, status, content, post_text, source, saved_at
       FROM public.story_draft_revisions
       WHERE draft_id = $1
       ORDER BY saved_at DESC
       LIMIT $2`,
      [draftId, MAX_REVISIONS],
    )
    noteGcpSqlSuccess()
    return rows.map(r => normalizeRevision(r as Record<string, unknown>))
  } catch (err) {
    noteGcpSqlFailure(err)
    return []
  }
}

async function snapshotRevision(draft: StoryDraftRecord): Promise<void> {
  const pool = requirePool()
  await pool.query(
    `INSERT INTO public.story_draft_revisions
       (draft_id, revision, title, status, content, post_text, source)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
    [
      draft.id,
      draft.revision,
      draft.title,
      draft.status,
      JSON.stringify(draft.content),
      draft.post_text,
      draft.source,
    ],
  )
  await pool.query(
    `DELETE FROM public.story_draft_revisions
     WHERE id IN (
       SELECT id FROM public.story_draft_revisions
       WHERE draft_id = $1
       ORDER BY saved_at DESC
       OFFSET $2
     )`,
    [draft.id, MAX_REVISIONS],
  )
}

async function ensureUniqueSlug(baseSlug: string, excludeId?: string): Promise<string> {
  const pool = requirePool()
  const stem = slugifyStory(baseSlug)
  let candidate = stem
  for (let i = 0; i < 20; i++) {
    const { rows } = excludeId
      ? await pool.query('SELECT id FROM public.story_drafts WHERE slug = $1 AND id <> $2 LIMIT 1', [candidate, excludeId])
      : await pool.query('SELECT id FROM public.story_drafts WHERE slug = $1 LIMIT 1', [candidate])
    if (rows.length === 0) return candidate
    candidate = `${stem}-${i + 2}`
  }
  return `${stem}-${Date.now().toString(36)}`
}

export async function createStoryDraft(input: {
  title: string
  slug?: string
  series?: string
  topic?: string
  status?: StoryStatus
  source?: StorySource
  post_text?: string
  content: StoryContent
}): Promise<StoryDraftRecord> {
  const pool = requirePool()
  const validated = StoryContentSchema.parse(input.content)
  const slug = await ensureUniqueSlug(input.slug || input.title)

  const { rows } = await pool.query(
    `INSERT INTO public.story_drafts
       (slug, title, series, topic, status, source, post_text, content, revision, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, 1, now(), now())
     RETURNING *`,
    [
      slug,
      input.title.trim(),
      input.series?.trim() || 'Count Stories',
      input.topic?.trim() || '',
      input.status ?? 'draft',
      input.source ?? 'manual',
      input.post_text ?? '',
      JSON.stringify(validated),
    ],
  )
  noteGcpSqlSuccess()
  const created = normalizeRow(rows[0] as Record<string, unknown>)
  await snapshotRevision(created)
  return created
}

export async function updateStoryDraft(
  id: string,
  patch: {
    title?: string
    slug?: string
    series?: string
    topic?: string
    status?: StoryStatus
    post_text?: string
    content?: StoryContent
    source?: StorySource
    recordRevision?: boolean
  },
): Promise<StoryDraftRecord | null> {
  const existing = await getStoryDraftById(id)
  if (!existing) return null

  const pool = requirePool()
  const validatedContent = patch.content ? StoryContentSchema.parse(patch.content) : existing.content
  const nextSlug =
    patch.slug && patch.slug.trim() && patch.slug.trim() !== existing.slug
      ? await ensureUniqueSlug(patch.slug.trim(), id)
      : existing.slug

  const nextRevision = existing.revision + 1

  const { rows } = await pool.query(
    `UPDATE public.story_drafts
     SET title = $1,
         slug = $2,
         series = $3,
         topic = $4,
         status = $5,
         post_text = $6,
         content = $7::jsonb,
         source = $8,
         revision = $9,
         updated_at = now()
     WHERE id = $10
     RETURNING *`,
    [
      patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
      nextSlug,
      patch.series !== undefined ? patch.series.trim() : existing.series,
      patch.topic !== undefined ? patch.topic.trim() : existing.topic,
      patch.status ?? existing.status,
      patch.post_text !== undefined ? patch.post_text : existing.post_text,
      JSON.stringify(validatedContent),
      patch.source ?? existing.source,
      nextRevision,
      id,
    ],
  )
  noteGcpSqlSuccess()
  if (!rows[0]) return null
  const updated = normalizeRow(rows[0] as Record<string, unknown>)
  if (patch.recordRevision !== false) {
    await snapshotRevision(updated)
  }
  return updated
}

export async function deleteStoryDraft(id: string): Promise<boolean> {
  const pool = getGcpSqlPool()
  if (!pool) return false
  try {
    await pool.query('DELETE FROM public.story_drafts WHERE id = $1', [id])
    noteGcpSqlSuccess()
    return true
  } catch (err) {
    noteGcpSqlFailure(err)
    return false
  }
}

export async function duplicateStoryDraft(id: string): Promise<StoryDraftRecord | null> {
  const existing = await getStoryDraftById(id)
  if (!existing) return null
  return createStoryDraft({
    title: `${existing.title} (Copy)`,
    slug: `${existing.slug}-copy`,
    series: existing.series,
    topic: existing.topic,
    status: 'draft',
    source: 'manual',
    post_text: existing.post_text,
    content: structuredClone(existing.content),
  })
}

export async function restoreStoryRevision(
  draftId: string,
  revisionId: string,
): Promise<StoryDraftRecord | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  try {
    const { rows } = await pool.query(
      `SELECT id, draft_id, revision, title, status, content, post_text, source, saved_at
       FROM public.story_draft_revisions
       WHERE id = $1 AND draft_id = $2
       LIMIT 1`,
      [revisionId, draftId],
    )
    if (!rows[0]) return null
    const rev = normalizeRevision(rows[0] as Record<string, unknown>)
    return updateStoryDraft(draftId, {
      title: rev.title,
      status: rev.status,
      content: rev.content,
      post_text: rev.post_text,
      recordRevision: true,
    })
  } catch (err) {
    noteGcpSqlFailure(err)
    return null
  }
}

export async function seedSampleStoryDraft(): Promise<StoryDraftRecord> {
  const existing = await getStoryDraftBySlug(SAMPLE_STORY_SLUG)
  if (existing) return existing
  return createStoryDraft({
    title: SAMPLE_STORY_TITLE,
    slug: SAMPLE_STORY_SLUG,
    series: SAMPLE_STORY_SERIES,
    topic: SAMPLE_STORY_TOPIC,
    status: 'draft',
    source: 'assistant',
    post_text: SAMPLE_STORY_POST_TEXT,
    content: buildSampleStoryContent(),
  })
}
