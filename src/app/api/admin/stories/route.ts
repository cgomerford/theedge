// src/app/api/admin/stories/route.ts
//
// Protected admin API for Count Stories drafts:
//   GET   List all story_drafts
//   POST  Create a new draft (blank preset, sample seed, or validated JSON import with safe merge on matching slug)

import { NextRequest, NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/admin-auth'
import {
  STORY_LAYOUTS,
  parseStoryImport,
  slugifyStory,
  type StoryLayoutPreset,
} from '@/lib/count-stories/schema'
import { buildBlankStoryContent } from '@/lib/count-stories/sample'
import { mergeAssistantContent } from '@/lib/count-stories/merge'
import {
  createStoryDraft,
  getStoryDraftBySlug,
  listStoryDrafts,
  seedSampleStoryDraft,
  updateStoryDraft,
} from '@/lib/count-stories/store'

export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  }
  const result = await listStoryDrafts()
  if (result.error && !result.migrationMissing) {
    return NextResponse.json({ error: result.error }, { status: 500 })
  }
  return NextResponse.json(result, { status: 200 })
}

export async function POST(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  try {
    // 1. Seed the sample draft ("0-0: the first pitch")
    if (body.action === 'seed-sample') {
      const seeded = await seedSampleStoryDraft()
      return NextResponse.json({ draft: seeded }, { status: 200 })
    }

    // 2. Import JSON (envelope or raw StoryContent)
    if (body.action === 'import') {
      const rawJson = typeof body.json === 'string' ? JSON.parse(body.json) : body.json
      const imported = parseStoryImport(rawJson)
      const desiredSlug = imported.slug ? slugifyStory(imported.slug) : imported.title ? slugifyStory(imported.title) : undefined

      // If a draft with the same slug already exists, safely merge without overwriting George's blocks
      if (desiredSlug) {
        const existing = await getStoryDraftBySlug(desiredSlug)
        if (existing) {
          const { merged, conflicts, changes } = mergeAssistantContent(existing.content, imported.content)
          const updated = await updateStoryDraft(existing.id, {
            title: existing.status === 'edited' || existing.status === 'final' ? existing.title : (imported.title ?? existing.title),
            series: imported.series ?? existing.series,
            topic: imported.topic ?? existing.topic,
            post_text: existing.post_text.trim() ? existing.post_text : (imported.post_text ?? ''),
            content: merged,
            recordRevision: true,
          })
          return NextResponse.json(
            { draft: updated, merged: true, conflicts, changes },
            { status: 200 },
          )
        }
      }

      const created = await createStoryDraft({
        title: imported.title || imported.content.pages[0]?.headline || 'Imported Count Story',
        slug: desiredSlug,
        series: imported.series ?? 'Count Stories',
        topic: imported.topic ?? '',
        status: imported.status ?? 'draft',
        source: imported.source ?? 'assistant',
        post_text: imported.post_text ?? '',
        content: imported.content,
      })
      return NextResponse.json({ draft: created, merged: false, conflicts: [], changes: [] }, { status: 201 })
    }

    // 3. Create new blank draft with chosen starting layout preset
    const layoutRaw = typeof body.layout === 'string' ? body.layout : 'balanced'
    const layout: StoryLayoutPreset = STORY_LAYOUTS.includes(layoutRaw as StoryLayoutPreset)
      ? (layoutRaw as StoryLayoutPreset)
      : 'balanced'
    const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : 'Untitled Count Story'
    const series = typeof body.series === 'string' && body.series.trim() ? body.series.trim() : 'Count Stories'
    const topic = typeof body.topic === 'string' ? body.topic.trim() : ''

    const created = await createStoryDraft({
      title,
      slug: typeof body.slug === 'string' && body.slug.trim() ? body.slug.trim() : undefined,
      series,
      topic,
      status: 'draft',
      source: 'manual',
      post_text: '',
      content: buildBlankStoryContent(layout),
    })
    return NextResponse.json({ draft: created }, { status: 201 })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to create story draft'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
