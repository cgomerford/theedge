// src/app/api/admin/stories/[id]/revisions/[revId]/restore/route.ts

import { NextRequest, NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/admin-auth'
import { listStoryRevisions, restoreStoryRevision } from '@/lib/count-stories/store'

interface RouteParams {
  params: Promise<{ id: string; revId: string }>
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  }
  const { id, revId } = await params
  try {
    const restored = await restoreStoryRevision(id, revId)
    if (!restored) {
      return NextResponse.json({ error: 'Revision not found' }, { status: 404 })
    }
    const revisions = await listStoryRevisions(id)
    return NextResponse.json({ draft: restored, revisions }, { status: 200 })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to restore revision'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
