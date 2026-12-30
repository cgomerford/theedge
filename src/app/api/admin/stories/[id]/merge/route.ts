// src/app/api/admin/stories/[id]/merge/route.ts
//
// Safe merge endpoint: accepts a newer assistant JSON payload, preserves all George-authored
// blocks (author === 'george'), updates untouched assistant blocks, saves a revision, and returns
// any conflicts so George can inspect what changed and choose "Keep mine" or "Accept assistant".

import { NextRequest, NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/admin-auth'
import { parseStoryImport } from '@/lib/count-stories/schema'
import { mergeAssistantContent } from '@/lib/count-stories/merge'
import {
  getStoryDraftById,
  listStoryRevisions,
  updateStoryDraft,
} from '@/lib/count-stories/store'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  }
  const { id } = await params
  const existing = await getStoryDraftById(id)
  if (!existing) {
    return NextResponse.json({ error: 'Story draft not found' }, { status: 404 })
  }

  let body: { json?: unknown }
  try {
    body = (await req.json()) as { json?: unknown }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  try {
    const raw = typeof body.json === 'string' ? JSON.parse(body.json) : body.json
    const imported = parseStoryImport(raw)
    const { merged, conflicts, changes } = mergeAssistantContent(existing.content, imported.content)
    const updated = await updateStoryDraft(id, {
      content: merged,
      post_text: existing.post_text.trim() ? existing.post_text : (imported.post_text ?? ''),
      recordRevision: true,
    })
    const revisions = await listStoryRevisions(id)
    return NextResponse.json({ draft: updated, revisions, conflicts, changes }, { status: 200 })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON payload'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
