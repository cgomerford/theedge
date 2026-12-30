// src/app/api/admin/stories/[id]/duplicate/route.ts

import { NextRequest, NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/admin-auth'
import { duplicateStoryDraft } from '@/lib/count-stories/store'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  }
  const { id } = await params
  try {
    const copy = await duplicateStoryDraft(id)
    if (!copy) {
      return NextResponse.json({ error: 'Story draft not found' }, { status: 404 })
    }
    return NextResponse.json({ draft: copy }, { status: 201 })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to duplicate story draft'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
