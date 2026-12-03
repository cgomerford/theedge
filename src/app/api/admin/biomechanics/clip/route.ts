// src/app/api/admin/biomechanics/clip/route.ts
//
// Admin-only helper for the "Biomechanics from video" mockup (mockups/biomechanics-video.html).
//   GET ?url=<savant play link>   -> JSON { playId, title, src }   (src is this same route with ?play=<id>)
//   GET ?play=<playId>            -> the clip itself, streamed from our own origin
//
// WHY the clip is proxied: sporty-clips.mlb.com sends no CORS permission, so a page cannot read the pixels of a clip it plays from there
// and the pose model would get nothing. Serving the bytes from our own origin makes the frames readable.
// George confirmed (2026-12-03) he wants this paste-a-link flow for his own admin tool. It is local/admin-only, stores nothing (no
// disk, no Supabase) and only ever talks to two fixed MLB hosts, so it cannot be pointed at other sites (SSRF guard below).
// Not verified against the live clip host when written: that host answered 403 to a bare request, so see CLIP_HEADERS.
// Writes no tables, so there is no table owner.

import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/admin-auth'
import { log } from '@/lib/log'

export const dynamic = 'force-dynamic'

const PLAY_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const CLIP_URL = /^https:\/\/sporty-clips\.mlb\.com\/[A-Za-z0-9_=-]+\.mp4$/
// what a browser sends when it plays the clip from Savant's own page
const CLIP_HEADERS = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36', referer: 'https://baseballsavant.mlb.com/' }

/** Savant play link (or a bare play id) -> the play id. Only baseballsavant.mlb.com is accepted. */
function parsePlayId(input: string): string | null {
  const s = input.trim()
  if (PLAY_ID.test(s)) return s.toLowerCase()
  try {
    const u = new URL(s)
    if (u.hostname !== 'baseballsavant.mlb.com') return null
    const id = u.searchParams.get('playId')
    return id && PLAY_ID.test(id) ? id.toLowerCase() : null
  } catch { return null }
}

async function playPage(playId: string): Promise<{ title: string; clip: string } | null> {
  try {
    const res = await fetch(`https://baseballsavant.mlb.com/sporty-videos?playId=${playId}`, { cache: 'no-store' })
    if (!res.ok) { log.error('biomechanicsClip', `play page HTTP ${res.status}`, playId); return null }
    // Savant HTML-encodes the base64 padding in the clip address (== becomes &#x3D;&#x3D;), so decode before matching
    const html = (await res.text()).replace(/&#x3D;/gi, '=')
    const clip = html.match(/https:\/\/sporty-clips\.mlb\.com\/[A-Za-z0-9_=-]+\.mp4/)?.[0]
    const title = html.match(/<title>([^<]*)<\/title>/i)?.[1]?.replace(/\s*\|\s*Baseball Savant.*$/i, '').trim() ?? ''
    if (!clip || !CLIP_URL.test(clip)) { log.error('biomechanicsClip', 'no clip address on the play page', playId); return null }
    return { title, clip }
  } catch (e) {
    log.error('biomechanicsClip', 'play page fetch failed', (e as Error).message)
    return null
  }
}

export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Admin only' }, { status: 401 })
  const sp = req.nextUrl.searchParams

  // 1) stream the clip (Range is forwarded so the video can be scrubbed)
  const play = sp.get('play')
  if (play) {
    if (!PLAY_ID.test(play)) return NextResponse.json({ error: 'Bad play id.' }, { status: 400 })
    const page = await playPage(play.toLowerCase())
    if (!page) return NextResponse.json({ error: 'Could not find that clip on Savant.' }, { status: 404 })
    const range = req.headers.get('range')
    try {
      const up = await fetch(page.clip, { cache: 'no-store', headers: { ...CLIP_HEADERS, ...(range ? { range } : {}) } })
      if (!up.ok && up.status !== 206) {
        log.error('biomechanicsClip', `clip host HTTP ${up.status}`, play)
        return NextResponse.json({ error: `Savant's clip host refused the request (HTTP ${up.status}). Choose the clip file on the page instead.` }, { status: 502 })
      }
      const h = new Headers({ 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'private, no-store' })
      for (const k of ['content-length', 'content-range']) { const v = up.headers.get(k); if (v) h.set(k, v) }
      return new Response(up.body, { status: up.status, headers: h })
    } catch (e) {
      log.error('biomechanicsClip', 'clip fetch failed', (e as Error).message)
      return NextResponse.json({ error: 'Could not download the clip.' }, { status: 502 })
    }
  }

  // 2) look up the play
  const playId = parsePlayId(sp.get('url') ?? '')
  if (!playId) return NextResponse.json({ error: 'Paste a Baseball Savant play video link, e.g. baseballsavant.mlb.com/sporty-videos?playId=…' }, { status: 400 })
  const page = await playPage(playId)
  if (!page) return NextResponse.json({ error: 'Savant has no video for that play id.' }, { status: 404 })
  return NextResponse.json({ playId, title: page.title, src: `/api/admin/biomechanics/clip?play=${playId}` })
}
