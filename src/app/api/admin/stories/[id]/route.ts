// src/app/api/admin/stories/[id]/route.ts
//
// Protected admin API for a single Count Story draft:
//   GET     Fetch draft + last 20 revisions
//   PATCH   Update/autosave draft (validates content with Zod, saves revision snapshot)
//   DELETE  Delete draft

import { NextRequest, NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/admin-auth'
import { STORY_STATUSES, StoryContentSchema, type StoryStatus } from '@/lib/count-stories/schema'
import {
  deleteStoryDraft,
  getStoryDraftById,
  listStoryRevisions,
  updateStoryDraft,
} from '@/lib/count-stories/store'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function GET(req: NextRequest, { params }: RouteParams) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  }
  const { id } = await params
  const draft = await getStoryDraftById(id)
  if (!draft) {
    return NextResponse.json({ error: 'Story draft not found' }, { status: 404 })
  }
  const revisions = await listStoryRevisions(id)
  return NextResponse.json({ draft, revisions }, { status: 200 })
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  }
  const { id } = await params

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  let validatedContent
  if (body.content !== undefined) {
    const parsed = StoryContentSchema.safeParse(body.content)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      return NextResponse.json(
        { error: `Invalid content (${issue?.path?.join('.') || 'root'}): ${issue?.message}` },
        { status: 400 },
      )
    }
    validatedContent = parsed.data
  }

  const statusRaw = typeof body.status === 'string' ? body.status : undefined
  const status: StoryStatus | undefined =
    statusRaw && STORY_STATUSES.includes(statusRaw as StoryStatus) ? (statusRaw as StoryStatus) : undefined

  try {
    const updated = await updateStoryDraft(id, {
      title: typeof body.title === 'string' ? body.title : undefined,
      slug: typeof body.slug === 'string' ? body.slug : undefined,
      series: typeof body.series === 'string' ? body.series : undefined,
      topic: typeof body.topic === 'string' ? body.topic : undefined,
      status,
      post_text: typeof body.post_text === 'string' ? body.post_text : undefined,
      content: validatedContent,
      recordRevision: body.recordRevision !== false,
    })
    if (!updated) {
      return NextResponse.json({ error: 'Story draft not found' }, { status: 404 })
    }
    const revisions = await listStoryRevisions(id)
    return NextResponse.json({ draft: updated, revisions }, { status: 200 })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update story draft'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  }
  const { id } = await params
  const ok = await deleteStoryDraft(id)
  if (!ok) {
    return NextResponse.json({ error: 'Failed to delete story draft' }, { status: 500 })
  }
  return NextResponse.json({ deleted: true }, { status: 200 })
}
