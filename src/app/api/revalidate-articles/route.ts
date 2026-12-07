// src/app/api/revalidate-articles/route.ts
//
// Admin-authenticated endpoint that purges Next.js ISR cache for article surfaces
// when an article is published from local dev or an external workflow.

import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { isAdminRequest } from '@/lib/admin-auth'
import { authorFor } from '@/lib/authors'
import { log } from '@/lib/log'

export async function POST(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: { slug?: string; author?: string } = {}
  try {
    body = (await req.json()) as { slug?: string; author?: string }
  } catch {
    // empty body is fine
  }

  const paths = ['/articles', '/', '/sitemap.xml', '/news-sitemap.xml']
  if (body.slug) paths.push(`/articles/${body.slug}`)
  if (body.author) paths.push(`/authors/${authorFor(body.author).slug}`)

  const revalidated: string[] = []
  for (const p of paths) {
    try {
      revalidatePath(p)
      revalidated.push(p)
    } catch (err) {
      log.error('POST /api/revalidate-articles', 'revalidate failed', [p, err instanceof Error ? err.message : err].join(' '))
    }
  }

  return NextResponse.json({ ok: true, revalidated }, { status: 200 })
}
