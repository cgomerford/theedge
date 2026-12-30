// /called-shot/bat?level=easy  batting, as a page of its own like /called-shot/play. ?guess= carries the answer given on the front page into the first pitch.
import { NextResponse, type NextRequest } from 'next/server'
import assets from '@/lib/called-shot/assets.json'
import { batShown } from '@/lib/called-shot/bat-daily'
import { BATTING, KIND_NAME, isKind, isLevel } from '@/lib/called-shot/batting'
import { dayOf } from '@/lib/called-shot/day'
import { publicUrl } from '@/lib/public-url'
import { SITE_URL } from '@/lib/site'

export const dynamic = 'force-dynamic'
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')

export async function GET(req: NextRequest) {
  const ask = req.nextUrl.searchParams, level = ask.get('level') ?? 'easy', g = ask.get('guess')
  if (!BATTING || !isLevel(level)) return NextResponse.redirect(publicUrl(req, '/called-shot'), 307)
  const day = dayOf(), guess = isKind(g) ? g : null, { q, ...pack } = batShown(day, level), sound = Object.fromEntries(Object.entries(assets.sound).filter(([k]) => k !== 'voice' && k !== 'beep'))
  const cs = { mode: 'bat', level, guess, day, days: [], pack, q, site: SITE_URL, figure: assets.figure, sound, dev: process.env.NODE_ENV !== 'production' }
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Batting: Called Shot</title>
<meta name="description" content="Guess the pitch, then hit it. Ten real big-league pitches a day.">
<link rel="canonical" href="${SITE_URL}/called-shot">
<meta name="robots" content="noindex, follow">
<meta name="theme-color" content="#FAF8F3">
<link rel="icon" href="/icon.png">
<link rel="preload" href="${assets.font}" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${assets.figure}" as="fetch" crossorigin>
<link rel="stylesheet" href="${assets.batcss}">
<script>window.__CS=${json(cs)}</script>
<script defer src="${assets.three}"></script>
<script defer src="${assets.bat}"></script>
</head>
<body data-s="load">
<div id="app"><section id="stage"><canvas id="park3d" aria-hidden="true"></canvas><canvas id="park" aria-label="The ballpark from behind the plate"></canvas><div id="hud"></div><div id="shout" role="status" hidden>Gone!</div><div id="feet" hidden></div></section><aside id="tray" aria-live="polite"></aside></div>
<dialog id="sheet"></dialog>
<div id="load"><b>${guess ? KIND_NAME[guess] : 'Called Shot'}</b><p role="status">${guess ? 'That’s your guess. Here he comes.' : 'Opening the ballpark'}</p><noscript><p>The game needs JavaScript switched on.</p></noscript></div>
</body>
</html>`
  return new NextResponse(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' } })
}
