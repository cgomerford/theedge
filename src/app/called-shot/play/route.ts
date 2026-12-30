// /called-shot/play  the game itself, as a page of its own: no site header, footer or React, so the phone has nothing else to carry.
// It is built per visitor on the server: today's ten with the answers left out, any round they have begun, and whether they are Pro.
import { NextResponse, type NextRequest } from 'next/server'
import { publicUrl } from '@/lib/public-url'
import { SITE_URL } from '@/lib/site'
import assets from '@/lib/called-shot/assets.json'
import { dayOf, nextTenAt, shift } from '@/lib/called-shot/day'
import { HOLDS, shown } from '@/lib/called-shot/daily'
import { TEN } from '@/lib/called-shot/rules'
import { entriesOf, findRun, myDays, nameOf } from '@/lib/called-shot/store'
import { getVisitor, newRunId, runCookie } from '@/lib/called-shot/visitor'

export const dynamic = 'force-dynamic'
const MODES = ['daily', 'ab', 'cage', 'duel']
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')

export async function GET(req: NextRequest) {
  const ask = req.nextUrl.searchParams, mode = ask.get('mode') ?? 'daily', open = ask.get('open') === 'notes' ? 'notes' : ''
  const who = await getVisitor(), pro = who.tier === 'pro'
  if (!MODES.includes(mode)) return NextResponse.redirect(publicUrl(req, '/called-shot'), 307)
  if (mode !== 'daily' && !pro) return NextResponse.redirect(publicUrl(req, `/called-shot?for=${mode}#pro`), 307)

  let day = dayOf()
  let found = await findRun(day, who.run, who.id)
  // a round begun before midnight can still be finished
  if (found.ok && !found.run && who.run) { const last = await findRun(shift(day, -1), who.run, who.id); if (last.run && !last.run.done) { found = last; day = last.run.day } }
  const run = found.run, id = run?.id ?? newRunId(), log = run ? entriesOf(run) : []
  const [mine, name] = who.id ? await Promise.all([myDays(who.id, day), nameOf(who.id)]) : [null, null]
  const { q, ...pack } = shown(day, log.length)
  // the pitch tapped on the front page: the first call, still to be given a spot
  const first = ask.get('call'), call = mode === 'daily' && !log.length && first && pack.games[0].types.includes(first) ? first : ''
  const back = `/called-shot/leaderboard?claim=${id}`
  const cs = {
    mode, open, call, day, next: nextTenAt().getTime(), pack, q, log, done: log.length === TEN, ok: found.ok, pro, signedIn: !!who.id, name, days: mine?.days ?? [], streak: mine?.streak ?? 0, holds: HOLDS,
    site: SITE_URL, signup: `/signup?source=called-shot&return_to=${encodeURIComponent(back)}`, figure: assets.figure, sound: assets.sound, dev: process.env.NODE_ENV !== 'production',
  }
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,${'viewport-fit=cover'}">
<title>Play Called Shot: today’s ten pitches</title>
<meta name="description" content="Call ten real big-league pitches from behind the plate.">
<link rel="canonical" href="${SITE_URL}/called-shot">
<meta name="robots" content="noindex, follow">
<meta name="theme-color" content="#FAF8F3">
<link rel="icon" href="/icon.png">
<link rel="preload" href="${assets.font}" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${assets.figure}" as="fetch" crossorigin>
<link rel="stylesheet" href="${assets.css}">
<script>window.__CS=${json(cs)}</script>
<script defer src="${assets.three}"></script>
<script defer src="${assets.engine}"></script>
</head>
<body data-screen="load">
<div id="app">
  <header id="top"></header>
  <main id="stage"><canvas id="park3d" aria-hidden="true"></canvas><canvas id="park" aria-label="The ballpark through the catcher's eyes. When asked, put your target where the pitch will cross, or use the arrow keys and Enter." tabindex="0"></canvas><div id="who"></div><div id="past"></div><div id="burst" role="status" hidden></div><div id="prompt" role="status"></div><div id="coach" role="status" hidden></div><div id="drawer" hidden></div><div id="no3d" role="status" hidden></div><div id="pcom"></div></main>
  <aside id="side" aria-label="Scout report and scorecard"></aside>
  <aside id="right"><div id="tray"></div></aside>
  <div id="over" hidden></div>
  <div id="load"><b>Called Shot</b><i></i><p role="status">Opening the ballpark</p><noscript><p>The game needs JavaScript switched on.</p></noscript></div>
</div>
</body>
</html>`
  const res = new NextResponse(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' } })
  if (id !== who.run) res.cookies.set(runCookie(id))
  return res
}
