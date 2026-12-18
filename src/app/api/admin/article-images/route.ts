// src/app/api/admin/article-images/route.ts
//
// The article writer's image library: the newest uploads in the `article-images` bucket, so a picture used once can be used again.
// Auth: isAdminRequest. Read only; uploads go through /api/admin/upload.

import { NextRequest, NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/admin-auth'
import { ARTICLE_IMAGES_BUCKET, getStorage, publicUrl } from '@/lib/gcs'
import { log } from '@/lib/log'

export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  try {
    const [files] = await getStorage().bucket(ARTICLE_IMAGES_BUCKET).getFiles({ maxResults: 500 })
    const images = files
      .filter(f => /\.(png|jpe?g|webp|gif|avif)$/i.test(f.name))
      .map(f => ({ name: f.name, url: publicUrl(ARTICLE_IMAGES_BUCKET, f.name), created_at: f.metadata.timeCreated ?? null }))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .slice(0, 60)
    return NextResponse.json({ images })
  } catch (e) {
    log.error('GET /api/admin/article-images', 'GCS list error', e instanceof Error ? e.message : String(e))
    return NextResponse.json({ images: [] })
  }
}
