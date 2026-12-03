// src/app/api/admin/biomech/file/route.ts
//
// Admin-only, local-dev-only. Serves the Biomechanics Lab's own overlay videos and freeze-frame images from data/biomech/overlays/ so the admin page can show them.
// These are renderings of copyrighted footage, so: production answers 404, there is no listing, and the name must match the exact pattern the pipeline writes
// ({game_pk}_{at_bat}_{pitch}[_{event}].mp4|jpg). Range requests are supported so the video can be scrubbed. Writes nothing.

import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/admin-auth'
import { log } from '@/lib/log'

export const dynamic = 'force-dynamic'

const DIR = path.join(process.cwd(), 'data', 'biomech', 'overlays')
const NAME = /^\d+_\d+_\d+(_[a-z_]+)?\.(mp4|jpg)$/

export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === 'production') return NextResponse.json({ error: 'Not available' }, { status: 404 })
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Admin only' }, { status: 401 })
  const name = req.nextUrl.searchParams.get('name') ?? ''
  if (!NAME.test(name)) return NextResponse.json({ error: 'Bad name' }, { status: 400 })
  const file = path.join(DIR, name)
  let size: number
  try {
    size = fs.statSync(file).size
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  const type = name.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg'
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '')
  try {
    if (range) {
      const start = range[1] ? Number(range[1]) : 0
      const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
      if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } })
      return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream, {
        status: 206,
        headers: { 'content-type': type, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1), 'accept-ranges': 'bytes', 'cache-control': 'private, no-store' },
      })
    }
    return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream, {
      headers: { 'content-type': type, 'content-length': String(size), 'accept-ranges': 'bytes', 'cache-control': 'private, no-store' },
    })
  } catch (e) {
    log.error('biomechFile', 'could not stream the file', (e as Error).message)
    return NextResponse.json({ error: 'Could not read the file' }, { status: 500 })
  }
}
