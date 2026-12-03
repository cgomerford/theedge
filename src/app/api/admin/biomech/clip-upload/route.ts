// src/app/api/admin/biomech/clip-upload/route.ts
//
// Admin-only, local-dev-only. Saves a clip file that George chose on the Biomechanics Lab page into data/biomech/clips/ under the exact name the pipeline joins on
// ({game_pk}_{at_bat}_{pitch}.mp4), so a clip he saved by hand from Savant can be analysed. PUT ?name=<file>  body = the raw video bytes.
// Local only: production answers 404, so footage can never be uploaded to a deployed server. Writes nothing to Supabase.

import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/admin-auth'
import { log } from '@/lib/log'

export const dynamic = 'force-dynamic'

const DIR = path.join(process.cwd(), 'data', 'biomech', 'clips')
const NAME = /^\d+_\d+_\d+\.mp4$/
const MAX_BYTES = 300 * 1024 * 1024

export async function PUT(req: NextRequest) {
  if (process.env.NODE_ENV === 'production') return NextResponse.json({ error: 'Not available' }, { status: 404 })
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Admin only' }, { status: 401 })
  const name = req.nextUrl.searchParams.get('name') ?? ''
  if (!NAME.test(name)) return NextResponse.json({ error: 'Bad file name. It must look like 849841_10_3.mp4.' }, { status: 400 })
  const declared = Number(req.headers.get('content-length') ?? 0)
  if (declared > MAX_BYTES) return NextResponse.json({ error: 'That file is too large (300 MB limit).' }, { status: 413 })
  if (!req.body) return NextResponse.json({ error: 'No file received.' }, { status: 400 })

  const dest = path.join(DIR, name)
  const tmp = `${dest}.part`
  try {
    fs.mkdirSync(DIR, { recursive: true })
    let written = 0
    const source = Readable.fromWeb(req.body as never)
    source.on('data', (c: Buffer) => { written += c.length; if (written > MAX_BYTES) source.destroy(new Error('too large')) })
    await pipeline(source, fs.createWriteStream(tmp))
    // an mp4 starts with an 'ftyp' box: anything else is not a video
    const fd = fs.openSync(tmp, 'r')
    const head = Buffer.alloc(12)
    fs.readSync(fd, head, 0, 12, 0)
    fs.closeSync(fd)
    if (head.subarray(4, 8).toString('latin1') !== 'ftyp') {
      fs.rmSync(tmp, { force: true })
      return NextResponse.json({ error: 'That is not an mp4 video.' }, { status: 400 })
    }
    fs.renameSync(tmp, dest)
    return NextResponse.json({ saved: name, bytes: written })
  } catch (e) {
    fs.rmSync(tmp, { force: true })
    log.error('biomechClipUpload', 'could not save the clip', (e as Error).message)
    return NextResponse.json({ error: 'Could not save the clip.' }, { status: 500 })
  }
}
