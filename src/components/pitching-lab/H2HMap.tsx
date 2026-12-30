'use client'

// src/components/pitching-lab/H2HMap.tsx
//
// H2H "Network" for the new Profile tab (George approved the mockup, 2026-12-23): one zoomable map.
//   all clubs (a line per club, a ring per season) → one club (its players, their seasons linked) → one player (every plate appearance)
//   → one plate appearance (pitch by pitch, under the map).
// Mouse wheel or pinch zooms toward the pointer; zooming far enough flows into what is under it, and zooming out flows back.
// Levels 1 and 2 come from the compact matchup rows the tab already has; a player's pitch log is fetched when he is opened.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { C } from '@/components/team/ui'
import { espnHeadshotUrl } from '@/lib/espn-headshot'
import { batterAsPitchLog, labJson } from '@/lib/lab-log'
import { teamLogoUrl } from '@/lib/mlb'
import { MIN_SAMPLE } from '@/lib/min-sample'
import { MLB_TEAMS } from '@/lib/teams'
import type { BatterPitchLog } from '@/lib/batter-pitch-log'
import type { PitcherPitchLog } from '@/lib/pitcher-pitch-log'
import H2HStory from './H2HStory'
import { buildPAs, resCode, resWord, type PA } from './h2hPA'
import { METRIC_LABEL, TONE_COLOR, fmtM, lineOf, toneOf, valueOf, type H2HGame, type H2HMetric, type H2HOpp, type Line } from './h2hShared'

type Role = 'pitcher' | 'batter'
type Scene = { level: 0 } | { level: 1; t: number } | { level: 2; t: number | null; b: number }
type Cam = { z: number; x: number; y: number }
type Seen = { scene: Scene; key: string; dir: 'in' | 'out' | null; origin: string }
/** Something the zoom can flow into: where it sits in the drawing and where it leads. */
type Target = { x: number; y: number; to: Scene }

const Z_MAX = 2.4, Z_DIVE = 2.2
const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i
const last = (n: string) => n.split(' ').filter(w => !SUFFIX.test(w)).slice(-1)[0] ?? n
const initials = (n: string) => n.split(' ').filter(w => !SUFFIX.test(w)).map(w => w[0]).slice(0, 2).join('')
const club = (id: number | null) => MLB_TEAMS.find(t => t.id === id) ?? null
const yearOf = (g: H2HGame) => Number(g.d.slice(0, 4))
const sceneKey = (s: Scene) => (s.level === 0 ? '0' : s.level === 1 ? `1-${s.t}` : `2-${s.t}-${s.b}`)
function groupBy<T>(rows: T[], f: (r: T) => number): Map<number, T[]> {
  const m = new Map<number, T[]>()
  for (const r of rows) { const k = f(r); if (!m.has(k)) m.set(k, []); m.get(k)!.push(r) }
  return m
}

export default function H2HMap({ opps, subjectId, subjectName, role, season, scope, onPick }: {
  opps: H2HOpp[]; subjectId: number; subjectName: string; role: Role; season: number; scope: 'season' | 'career'
  /** Opens a player in the Record view. */
  onPick: (p: { id: number; name: string }) => void
}) {
  const [views, setViews] = useState<{ now: Seen; was: Seen | null }>({ now: { scene: { level: 0 }, key: '0', dir: null, origin: '50% 50%' }, was: null })
  const [m, setM] = useState<H2HMetric>('xw')
  const [tilt, setTilt] = useState(0)
  const [phone, setPhone] = useState(false)
  const [logs, setLogs] = useState<Record<number, PitcherPitchLog | 'loading' | 'error'>>({})
  const [pa, setPa] = useState<PA | null>(null)
  const [who, setWho] = useState<'teams' | 'players'>('teams')   // what the lines of the first level are
  const [story, setStory] = useState(false)
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement | null>(null)
  const cam = useRef<Cam>({ z: 1, x: 0, y: 0 })
  const goal = useRef<Cam>({ z: 1, x: 0, y: 0 })
  const raf = useRef(0)
  const wheel = useRef({ at: 0, locked: false, out: 0 })
  const dragged = useRef(false)
  const scene = views.now.scene
  const opp = role === 'pitcher' ? 'hitter' : 'pitcher'

  const usual = useMemo(() => lineOf(opps.flatMap(o => o.games)), [opps])
  const years = useMemo(() => [...new Set(opps.flatMap(o => o.games.map(yearOf)))].sort((a, b) => a - b), [opps])
  const clubs = useMemo(() => {
    const by = new Map<number, H2HGame[]>()
    for (const o of opps) for (const g of o.games) if (g.team != null && club(g.team)) { if (!by.has(g.team)) by.set(g.team, []); by.get(g.team)!.push(g) }
    return [...by].map(([id, gs]) => ({ id, gs, line: lineOf(gs) })).sort((a, b) => b.line.pa - a.line.pa)
  }, [opps])
  const faces = useMemo(() => opps.map(o => ({ id: o.id, gs: o.games, line: lineOf(o.games) })).filter(x => x.line.pa > 0).sort((a, b) => b.line.pa - a.line.pa).slice(0, 30), [opps])
  const names = useMemo(() => new Map(opps.map(o => [o.id, o.name])), [opps])
  const name = (id: number) => names.get(id) ?? `#${id}`
  const tone = (l: Line) => toneOf(l, usual, m, role)
  const describe = (title: string, l: Line) => `${title} · ${l.pa} PA · ${METRIC_LABEL[m]} ${fmtM(m, valueOf(l, m))}${l.pa < MIN_SAMPLE.h2hPA ? ` · under ${MIN_SAMPLE.h2hPA} PA, not coloured` : ''}`

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => { if (e.contentRect.width) setPhone(e.contentRect.width < 600) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /* ── camera: the wheel sets a goal, each frame eases the picture toward it ── */
  const paint = useCallback(() => {
    const el = layer.current
    if (el) { el.style.transform = `translate(${cam.current.x}px,${cam.current.y}px) scale(${cam.current.z})`; el.style.cursor = cam.current.z > 1.01 ? 'grab' : 'default' }
  }, [])
  const step = useCallback(function step() {
    const c = cam.current, g = goal.current, k = 0.2
    c.z += (g.z - c.z) * k; c.x += (g.x - c.x) * k; c.y += (g.y - c.y) * k
    if (Math.abs(g.z - c.z) < 0.002 && Math.abs(g.x - c.x) < 0.3 && Math.abs(g.y - c.y) < 0.3) { Object.assign(c, g); raf.current = 0 } else raf.current = requestAnimationFrame(step)
    paint()
  }, [paint])
  const aim = useCallback((next: Cam) => {
    const el = stage.current
    if (!el) return
    const w = el.clientWidth, h = el.clientHeight
    goal.current = { z: next.z, x: Math.min(0, Math.max(w * (1 - next.z), next.x)), y: Math.min(0, Math.max(h * (1 - next.z), next.y)) }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { cam.current = { ...goal.current }; paint(); return }
    if (!raf.current) raf.current = requestAnimationFrame(step)
  }, [paint, step])
  /** Zoom so that the point (px, py) of the stage stays under the pointer. */
  const zoomAt = useCallback((z: number, px: number, py: number) => {
    const g = goal.current, k = z / g.z
    aim({ z, x: px - (px - g.x) * k, y: py - (py - g.y) * k })
  }, [aim])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const go = useCallback((to: Scene, at?: { x: number; y: number }, back = false) => {
    const el = stage.current
    const origin = at && el ? `${(at.x / el.clientWidth) * 100}% ${(at.y / el.clientHeight) * 100}%` : '50% 50%'
    cancelAnimationFrame(raf.current); raf.current = 0
    cam.current = { z: 1, x: 0, y: 0 }; goal.current = { z: 1, x: 0, y: 0 }
    wheel.current.locked = true; wheel.current.out = 0
    setPa(null); setTip(null)
    setViews(v => (sceneKey(to) === v.now.key ? v : { now: { scene: to, key: sceneKey(to), dir: back ? 'out' : 'in', origin }, was: { ...v.now, dir: back ? 'out' : 'in', origin } }))
  }, [])
  useEffect(() => {
    if (!views.was) return
    const t = setTimeout(() => setViews(v => ({ ...v, was: null })), 480)
    return () => clearTimeout(t)
  }, [views.was])
  const up: Scene | null = scene.level === 0 ? null : scene.level === 1 || scene.t == null ? { level: 0 } : { level: 1, t: scene.t }

  // The player's pitch log, once, when his level opens.
  const openId = scene.level === 2 ? scene.b : null
  useEffect(() => {
    if (openId == null || logs[openId]) return
    setLogs(l => ({ ...l, [openId]: 'loading' }))
    const url = role === 'pitcher'
      ? `/api/mlb/pitch-log?playerId=${subjectId}&season=${season}&range=${scope}&batterId=${openId}`
      : `/api/mlb/batter-pitch-log?batterId=${subjectId}&season=${season}&range=${scope}&pitcherId=${openId}`
    labJson(url).then(j => setLogs(l => ({ ...l, [openId]: j.error ? 'error' : role === 'pitcher' ? j : batterAsPitchLog(j as BatterPitchLog) })))
  }, [openId, logs, role, subjectId, season, scope])

  /* ── what each level draws, and what the zoom can flow into ── */
  const targets: Target[] = []

  const face = (id: number, x: number, y: number, r: number, ring: string, w = 3) => {
    const src = espnHeadshotUrl(id), clip = `hm-${sceneKey(scene)}-${id}-${Math.round(x)}-${Math.round(y)}`
    return (
      <>
        <clipPath id={clip}><circle cx={x} cy={y} r={r - w / 2} /></clipPath>
        <circle cx={x} cy={y} r={r} fill={C.card} />
        <text x={x} y={y + r * 0.22} textAnchor="middle" fontSize={r * 0.6}>{initials(id === subjectId ? subjectName : name(id))}</text>
        {src && (
          <g clipPath={`url(#${clip})`} onError={e => { (e.currentTarget as SVGGElement).style.display = 'none' }}>
            <circle cx={x} cy={y} r={r} fill={C.card} />
            <image href={src} x={x - r * 1.35} y={y - r} width={r * 2.7} height={r * 2} />
          </g>
        )}
        <circle className="hm-halo" cx={x} cy={y} r={r} fill="none" stroke={ring} strokeWidth={w} />
      </>
    )
  }
  const dot = (x: number, y: number, r: number, l: Line) => {
    const t = tone(l)
    return <circle className="hm-halo" cx={x} cy={y} r={r} fill={t === 'thin' ? C.card : TONE_COLOR[t]} stroke={t === 'thin' ? C.stone : C.card} strokeWidth={2} />
  }
  const hit = (key: string | number, text: string, run: () => void, children: React.ReactNode) => (
    <g key={key} className="hm-hit" role="button" tabIndex={0} aria-label={text}
      onClick={() => { if (!dragged.current) run() }}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); run() } }}
      onPointerMove={e => { if (e.pointerType !== 'touch') setTip({ x: e.clientX, y: e.clientY, text }) }}
      onPointerLeave={() => setTip(null)}>{children}</g>
  )
  /** Where a point of the drawing is on the stage (before any zoom): the drawing is fitted inside the stage. */
  const onStage = (vw: number, vh: number, x: number, y: number) => {
    const el = stage.current
    if (!el) return { x: 0, y: 0 }
    const s = Math.min(el.clientWidth / vw, el.clientHeight / vh)
    return { x: (el.clientWidth - vw * s) / 2 + x * s, y: (el.clientHeight - vh * s) / 2 + y * s }
  }
  const dive = (vw: number, vh: number, x: number, y: number, to: Scene) => () => go(to, onStage(vw, vh, x, y))

  function allClubs() {
    const S = 860, mid = S / 2, r0 = 118, gap = years.length > 1 ? Math.min(40, 234 / (years.length - 1)) : 0, R = r0 + 234
    const spokes = who === 'teams'
      ? clubs.map(c => ({ key: c.id, gs: c.gs, line: c.line, label: club(c.id)!.abbrev, colour: club(c.id)!.primary_color, to: { level: 1, t: c.id } as Scene }))
      : faces.map(f => ({ key: f.id, gs: f.gs, line: f.line, label: last(name(f.id)).slice(0, 11), colour: C.stone, to: { level: 2, t: null, b: f.id } as Scene }))
    const slot = (2 * Math.PI) / Math.max(1, spokes.length)
    const most = Math.max(1, ...spokes.flatMap(c => [...groupBy(c.gs, yearOf).values()].map(v => lineOf(v).pa)))
    const ringAt = (y: number) => (years.length > 1 ? r0 + years.indexOf(y) * gap : (r0 + R) / 2)
    return {
      vw: S, vh: S,
      body: (
        <>
          {years.map(y => <g key={y}><circle cx={mid} cy={mid} r={ringAt(y)} fill="none" stroke={C.line} strokeDasharray="2 5" /><text x={mid} y={mid - ringAt(y) + 3} textAnchor="middle" fontSize={9} className="hm-m">{`'${String(y).slice(2)}`}</text></g>)}
          {spokes.map((c, i) => {
            const a = -Math.PI / 2 + slot / 2 + i * slot, pt = (r: number) => ({ x: mid + r * Math.cos(a), y: mid + r * Math.sin(a) })
            const p1 = pt(62), p2 = pt(R + 14), l = pt(R + 34)
            targets.push({ ...onStage(S, S, pt((r0 + R) / 2).x, pt((r0 + R) / 2).y), to: c.to })
            return hit(c.key, describe(who === 'teams' ? `${c.label}, all seasons` : `${name(c.key)}, all seasons`, c.line), dive(S, S, l.x, l.y, c.to), (
              <>
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={c.colour} strokeOpacity={0.35} strokeWidth={2} />
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="transparent" strokeWidth={22} />
                {[...groupBy(c.gs, yearOf)].map(([y, v]) => { const q = pt(ringAt(y)), ln = lineOf(v); return <g key={y}>{dot(q.x, q.y, 4 + 6 * Math.sqrt(ln.pa / most), ln)}</g> })}
                {who === 'teams'
                  ? <image href={teamLogoUrl(c.key)} x={l.x - 13} y={l.y - 13} width={26} height={26} />
                  : face(c.key, l.x, l.y, 19, tone(c.line) === 'thin' ? C.stone : TONE_COLOR[tone(c.line)], 2.5)}
                <text x={l.x} y={l.y + (who === 'teams' ? 22 : 29)} textAnchor="middle" fontSize={9} className="hm-m">{c.label}</text>
              </>
            ))
          })}
          {face(subjectId, mid, mid, 52, C.orange, 5)}
        </>
      ),
    }
  }

  function oneClub(t: number) {
    const gamesOf = (o: H2HOpp) => o.games.filter(g => g.team === t)
    const all = opps.map(o => ({ o, gs: gamesOf(o) })).filter(x => x.gs.length).map(x => ({ ...x, line: lineOf(x.gs) })).filter(x => x.line.pa > 0).sort((a, b) => b.line.pa - a.line.pa)
    const often = all.filter(x => x.line.pa >= MIN_SAMPLE.h2hPA)
    const shown = (often.length ? often : all).slice(0, phone ? 18 : 16)
    const seen = shown.flatMap(x => x.gs.map(yearOf))
    const span = years.filter(y => y >= Math.min(...seen) && y <= Math.max(...seen))
    const elsewhere = (o: H2HOpp) => [...new Set(o.games.filter(g => g.team != null && g.team !== t).map(g => club(g.team)?.abbrev).filter(Boolean))]
    const busiest = Math.max(1, ...shown.flatMap(x => [...groupBy(x.gs, yearOf).values()].map(v => lineOf(v).pa)))
    const ring = (l: Line) => (tone(l) === 'thin' ? C.stone : TONE_COLOR[tone(l)])
    const note = `The ${shown.length} ${opp}s he has met most, linked season to season. A dashed link is a season without a meeting.${all.length > shown.length ? ` ${all.length - shown.length} others with fewer meetings are not drawn.` : ''}`

    if (!phone) {
      const lane = 64, left = 56, top = 190, rowH = 52, W = left + Math.max(8, shown.length) * lane + 12, H = top + span.length * rowH + 16
      const off = (W - left - shown.length * lane) / 2
      return {
        vw: W, vh: H, note,
        body: (
          <>
            {face(subjectId, W / 2, 40, 30, C.orange, 4)}
            <image href={teamLogoUrl(t)} x={W / 2 + 36} y={22} width={34} height={34} />
            {span.map((y, i) => <g key={y}><line x1={40} x2={W - 8} y1={top + i * rowH} y2={top + i * rowH} stroke={C.line} /><text x={6} y={top + i * rowH + 4} fontSize={12} className="hm-m">{y}</text></g>)}
            {shown.map((x, i) => {
              const cx = left + off + lane * i + lane / 2, by = groupBy(x.gs, yearOf), ys = [...by.keys()].sort((a, b) => a - b), to: Scene = { level: 2, t, b: x.o.id }
              const yy = (y: number) => top + span.indexOf(y) * rowH
              targets.push({ ...onStage(W, H, cx, H / 2), to })
              return hit(x.o.id, describe(x.o.name, x.line), dive(W, H, cx, 126, to), (
                <>
                  <rect x={cx - lane / 2} y={100} width={lane} height={H - 104} fill="transparent" />
                  <path d={`M${W / 2},72 C${W / 2},104 ${cx},86 ${cx},104`} fill="none" stroke={C.lineStrong} strokeWidth={1 + (4 * x.line.pa) / shown[0].line.pa} />
                  {face(x.o.id, cx, 126, 22, ring(x.line))}
                  <text x={cx} y={164} textAnchor="middle" fontSize={10}>{last(x.o.name).slice(0, 11)}</text>
                  {elsewhere(x.o).length > 0 && <text x={cx} y={176} textAnchor="middle" fontSize={8.5} className="hm-m">also {elsewhere(x.o).slice(0, 2).join(' ')}</text>}
                  {ys.slice(1).map((y, j) => <line key={y} x1={cx} x2={cx} y1={yy(ys[j])} y2={yy(y)} stroke={C.faint} strokeWidth={2} strokeDasharray={y - ys[j] > 1 ? '3 4' : undefined} />)}
                  {ys.map(y => { const ln = lineOf(by.get(y)!), r = 8 + 9 * Math.sqrt(ln.pa / busiest); return <g key={y}>{dot(cx, yy(y), r, ln)}<text x={cx + r + 2} y={yy(y) - 6} fontSize={9} className="hm-m">{ln.pa}</text></g> })}
                </>
              ))
            })}
          </>
        ),
      }
    }
    const W = 358, rowH = 52, top = 112, H = top + shown.length * rowH + 8, col = (W - 122) / Math.max(1, span.length)
    return {
      vw: W, vh: H, note,
      body: (
        <>
          {face(subjectId, W / 2, 40, 30, C.orange, 4)}
          <image href={teamLogoUrl(t)} x={W / 2 + 38} y={22} width={34} height={34} />
          {span.map((y, i) => <text key={y} x={122 + col * i + col / 2} y={top - 12} textAnchor="middle" fontSize={9} className="hm-m">{`'${String(y).slice(2)}`}</text>)}
          {shown.map((x, i) => {
            const yy = top + rowH * i + rowH / 2, by = groupBy(x.gs, yearOf), ys = [...by.keys()].sort((a, b) => a - b), to: Scene = { level: 2, t, b: x.o.id }
            const px = (y: number) => 122 + col * span.indexOf(y) + col / 2
            return hit(x.o.id, describe(x.o.name, x.line), dive(W, H, W / 2, yy, to), (
              <>
                <rect x={0} y={yy - rowH / 2} width={W} height={rowH} fill={i % 2 ? C.soft : 'transparent'} />
                {face(x.o.id, 24, yy, 20, ring(x.line))}
                <text x={50} y={yy + 1} fontSize={11}>{last(x.o.name).slice(0, 11)}</text>
                <text x={50} y={yy + 14} fontSize={9} className="hm-m">{x.line.pa} PA</text>
                {ys.slice(1).map((y, j) => <line key={y} x1={px(ys[j])} x2={px(y)} y1={yy} y2={yy} stroke={C.faint} strokeWidth={2} strokeDasharray={y - ys[j] > 1 ? '3 3' : undefined} />)}
                {ys.map(y => { const ln = lineOf(by.get(y)!); return <g key={y}>{dot(px(y), yy, Math.min(col / 2 - 1, 4 + 7 * Math.sqrt(ln.pa / busiest)), ln)}</g> })}
              </>
            ))
          })}
        </>
      ),
    }
  }

  function onePlayer(b: number) {
    const o = opps.find(x => x.id === b), log = logs[b]
    const whole = lineOf(o?.games ?? [])
    const W = phone ? 358 : 960, twig = 48, left = 92, per = Math.max(1, Math.floor((W - left - 8) / twig))
    const head = (
      <>
        {face(subjectId, 34, 40, 28, C.orange, 4)}
        {face(b, W - 36, 40, 28, C.ink)}
        <line x1={70} x2={W - 72} y1={40} y2={40} stroke={C.lineStrong} strokeWidth={3} />
        <text x={W / 2} y={32} textAnchor="middle" fontSize={14}>{whole.pa} PA · {whole.agg.hits} hits · {whole.k} K</text>
        <text x={W / 2} y={60} textAnchor="middle" fontSize={11} className="hm-m">{METRIC_LABEL[m]} {fmtM(m, valueOf(whole, m))} (his usual {fmtM(m, valueOf(usual, m))})</text>
      </>
    )
    if (!log || log === 'loading' || log === 'error') {
      return { vw: W, vh: 200, body: <>{head}<text x={W / 2} y={140} textAnchor="middle" fontSize={13} className="hm-m">{log === 'error' ? 'These plate appearances could not be loaded.' : 'Loading every plate appearance…'}</text></> }
    }
    const games = new Set((o?.games ?? []).map(g => g.g))
    const pas = buildPAs(log.pitches).filter(p => p.kind !== 'open' && games.has(Number(p.key.split('-')[0]))).reverse()
    const bySeason = [...groupBy(pas, p => Number(p.date.slice(0, 4)))].sort((a, c) => a[0] - c[0])
    let y = 104
    const rows = bySeason.map(([yr, v]) => {
      const gs = (o?.games ?? []).filter(g => yearOf(g) === yr), at = y
      y += Math.ceil(v.length / per) * twig + 20
      return { yr, v, at, ln: lineOf(gs), teams: [...new Set(gs.map(g => g.team).filter((t): t is number => t != null))] }
    })
    // for a pitcher a strikeout is his good result; for a hitter a hit is
    const colourOf = (p: PA) => {
      const isHit = p.kind === 'hit' || p.kind === 'hr', isK = p.kind === 'k'
      return !isHit && !isK ? null : (role === 'pitcher' ? isK : isHit) ? TONE_COLOR.good : TONE_COLOR.bad
    }
    const short = (p: PA) => (p.kind === 'hr' ? 'HR' : p.kind === 'k' ? 'K' : p.kind === 'bb' ? (p.event === 'hit_by_pitch' ? 'HBP' : 'BB') : p.kind === 'hit' ? (p.event === 'double' ? '2B' : p.event === 'triple' ? '3B' : '1B') : 'OUT')
    return {
      vw: W, vh: y,
      body: (
        <>
          {rows.length > 1 && <path d={`M26,${rows[0].at} V${rows.at(-1)!.at}`} stroke={C.faint} strokeWidth={2} fill="none" />}
          {head}
          {rows.map(r => (
            <g key={r.yr}>
              {r.teams.length > 0 && <image href={teamLogoUrl(r.teams.at(-1)!)} x={54} y={r.at - 12} width={24} height={24} />}
              {dot(26, r.at, 15, r.ln)}
              <text x={26} y={r.at + 31} textAnchor="middle" fontSize={11}>{r.yr}</text>
              <text x={66} y={r.at + 24} textAnchor="middle" fontSize={9} className="hm-m">{r.teams.map(t => club(t)?.abbrev).join(' ')}</text>
              {r.v.map((p, i) => {
                const cx = left + (i % per) * twig + twig / 2, cy = r.at + Math.floor(i / per) * twig, fill = colourOf(p)
                return (
                  <g key={p.key}>
                    {i % per === 0 && <line x1={80} x2={left + Math.min(per, r.v.length - i) * twig - twig / 2} y1={cy} y2={cy} stroke={C.lineStrong} strokeWidth={2} />}
                    {hit(p.key, `${p.date} · ${p.text} · ${p.pitches.length} pitches`, () => setPa(p), (
                      <>
                        <circle cx={cx} cy={cy} r={22} fill="transparent" />
                        <circle className="hm-halo" cx={cx} cy={cy} r={18} fill={fill ?? C.card} stroke={fill ?? C.stone} strokeWidth={2} />
                        <text x={cx} y={cy + 4} textAnchor="middle" fontSize={10} style={fill ? { fill: C.card } : undefined}>{short(p)}</text>
                      </>
                    ))}
                  </g>
                )
              })}
            </g>
          ))}
        </>
      ),
    }
  }

  const draw = (s: Scene) => (s.level === 0 ? allClubs() : s.level === 1 ? oneClub(s.t) : onePlayer(s.b))
  const now = draw(scene)
  const nowTargets = targets.slice()
  const was = views.was ? draw(views.was.scene) : null

  // The wheel needs a non-passive listener so it can hold the page still while it zooms the map.
  const live = useRef({ scene, up, targets: nowTargets })
  live.current = { scene, up, targets: nowTargets }
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const w = wheel.current, quiet = e.timeStamp - w.at > 220
      w.at = e.timeStamp
      const { scene: s, up: parent, targets: list } = live.current
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1) * (e.ctrlKey ? 6 : 1)   // ctrlKey is how a trackpad pinch arrives
      if (w.locked && !quiet) { e.preventDefault(); return }                          // the tail of the gesture that changed level
      w.locked = false
      const g = goal.current
      if (s.level === 0 && delta > 0 && g.z <= 1.001) return                          // fully out: the page scrolls as usual
      e.preventDefault()
      setTip(null)
      const box = el.getBoundingClientRect(), px = e.clientX - box.left, py = e.clientY - box.top
      if (delta > 0 && g.z <= 1.001) {
        w.out += delta
        if (parent && w.out > 80) go(parent, { x: px, y: py }, true)
        return
      }
      w.out = 0
      const z = Math.min(Z_MAX, Math.max(1, g.z * Math.exp(-delta * 0.0018)))
      if (z >= Z_DIVE && delta < 0 && list.length) {
        const at = { x: (px - g.x) / g.z, y: (py - g.y) / g.z }                       // the pointer, on the unzoomed drawing
        const near = list.reduce((a, b) => (Math.hypot(a.x - at.x, a.y - at.y) <= Math.hypot(b.x - at.x, b.y - at.y) ? a : b))
        go(near.to, { x: px, y: py })
        return
      }
      zoomAt(z, px, py)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [go, zoomAt])

  const drag = (e: React.PointerEvent) => {
    dragged.current = false
    if (goal.current.z <= 1.01) return
    const sx = e.clientX - goal.current.x, sy = e.clientY - goal.current.y, x0 = e.clientX, y0 = e.clientY
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 4) dragged.current = true
      if (dragged.current) { setTip(null); aim({ z: goal.current.z, x: ev.clientX - sx, y: ev.clientY - sy }) }
    }
    const end = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end) }
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end)
  }
  const button = (factor: number) => { const el = stage.current; if (el) zoomAt(Math.min(Z_MAX, Math.max(1, goal.current.z * factor)), el.clientWidth / 2, el.clientHeight / 2) }

  if (!opps.length) return null
  const sub = scene.level === 0 ? `Each line is ${who === 'teams' ? 'a club' : `one of the ${faces.length} ${opp}s met most`}, each ring a season (${years[0]} in the middle). Bigger dot = more plate appearances. Scroll into a line, or tap it.`
    : scene.level === 1 ? `${(now as { note?: string }).note} Scroll into a ${opp}, or tap him.`
    : 'Every plate appearance, season by season. Tap one for its pitches. Scroll out to go back.'
  const title = scene.level === 0 ? `Who ${subjectName} has faced, ${who === 'teams' ? 'club by club' : `${opp} by ${opp}`}, year by year` : scene.level === 1 ? `${last(subjectName)} against ${club(scene.t)?.name}` : `${last(subjectName)} against ${name(scene.b)}`
  const list = phone && scene.level === 0     // phone: the lines are too close to tap, so the first level is a list

  return (
    <div className="hm">
      <style>{CSS}</style>
      <h3>{title}</h3>
      <p className="hm-sub">{list ? `Tap a ${who === 'teams' ? 'club' : opp}. Each dot is a season, oldest first.` : sub}</p>
      <div className="hm-bar">
        <nav aria-label="You are here">
          {scene.level === 0 ? (
            <>
              <div className="hm-seg" role="group" aria-label="Lines">{(['teams', 'players'] as const).map(k => <button key={k} type="button" aria-pressed={who === k} onClick={() => { setWho(k); aim({ z: 1, x: 0, y: 0 }) }}>{k === 'teams' ? 'Teams' : 'Players'}</button>)}</div>
              <button type="button" className="hm-play" onClick={() => setStory(true)}>▶ Play</button>
            </>
          ) : <button type="button" onClick={() => go({ level: 0 }, undefined, true)}>{who === 'teams' ? 'All clubs' : `All ${opp}s`}</button>}
          {scene.level === 1 && <b>{club(scene.t)?.abbrev}</b>}
          {scene.level === 2 && <>{scene.t != null && <button type="button" onClick={() => go({ level: 1, t: scene.t! }, undefined, true)}>{club(scene.t)?.abbrev}</button>}<b>{name(scene.b)}</b><button type="button" onClick={() => onPick({ id: scene.b, name: name(scene.b) })}>Open in Record</button></>}
        </nav>
        <div className="hm-ctl">
          <div className="hm-seg" role="group" aria-label="Colour">{(['xw', 'k', 'avg'] as H2HMetric[]).map(k => <button key={k} type="button" aria-pressed={m === k} onClick={() => setM(k)}>{METRIC_LABEL[k]}</button>)}</div>
          {!list && <>
            <button type="button" onClick={() => button(1.4)} aria-label="Zoom in">+</button>
            <button type="button" onClick={() => button(1 / 1.4)} aria-label="Zoom out">−</button>
            <button type="button" onClick={() => { aim({ z: 1, x: 0, y: 0 }); setTilt(0) }}>Reset</button>
            {!phone && <label>Angle <input type="range" min={0} max={25} value={tilt} onChange={e => setTilt(Number(e.target.value))} /></label>}
          </>}
        </div>
      </div>

      <div ref={stage} className="hm-stage" style={list ? { height: 'auto' } : undefined} onPointerDown={drag}
        onKeyDown={e => { if (e.key === 'Escape' && up) go(up, undefined, true) }}>
        {list ? (
          <div className="hm-list">
            {(who === 'teams'
              ? clubs.map(c => ({ key: c.id, gs: c.gs, pa: c.line.pa, label: club(c.id)!.abbrev, img: teamLogoUrl(c.id) as string | null, to: { level: 1, t: c.id } as Scene }))
              : faces.map(f => ({ key: f.id, gs: f.gs, pa: f.line.pa, label: last(name(f.id)), img: espnHeadshotUrl(f.id), to: { level: 2, t: null, b: f.id } as Scene }))
            ).map(c => (
              <button key={c.key} type="button" onClick={() => go(c.to)}>
                {c.img
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={c.img} alt="" width={28} height={28} style={{ objectFit: 'cover' }} />
                  : <span style={{ width: 28, textAlign: 'center' }}>{initials(name(c.key))}</span>}
                <span><b>{c.label}</b> {c.pa} PA</span>
                <span className="hm-dots">{[...groupBy(c.gs, yearOf)].sort((a, b) => a[0] - b[0]).map(([y, v]) => { const t = tone(lineOf(v)); return <i key={y} style={{ background: t === 'thin' ? C.card : TONE_COLOR[t], borderColor: t === 'thin' ? C.stone : TONE_COLOR[t] }} /> })}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="hm-tilt" style={{ transform: `rotateX(${tilt}deg)` }}>
            {[views.was && was ? { seen: views.was, pic: was, leaving: true } : null, { seen: views.now, pic: now, leaving: false }].map(v => v && (
              <div key={v.seen.key} className={`hm-anim${v.seen.dir ? ` ${v.leaving ? 'leave' : 'enter'}-${v.seen.dir}` : ''}`} style={{ transformOrigin: v.seen.origin }} aria-hidden={v.leaving || undefined}>
                <div className="hm-cam" ref={v.leaving ? undefined : el => { layer.current = el; paint() }}>
                  <svg viewBox={`0 0 ${v.pic.vw} ${v.pic.vh}`}>{v.pic.body}</svg>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {story && <H2HStory opps={opps} subjectId={subjectId} subjectName={subjectName} role={role} onClose={() => setStory(false)} />}
      {tip && <div className="hm-tip" style={{ left: tip.x + 12, top: tip.y + 12 }}>{tip.text}</div>}

      {pa && scene.level === 2 && <Pitches pa={pa} title={`${name(scene.b)} · ${pa.date} · ${pa.text}`} names={typeof logs[scene.b] === 'object' ? (logs[scene.b] as PitcherPitchLog).pitchNames : {}} onClose={() => setPa(null)} />}

      <div className="hm-key">
        <span><i style={{ background: TONE_COLOR.good }} />{last(subjectName)} did better than his usual</span>
        <span><i style={{ background: TONE_COLOR.bad }} />worse than his usual</span>
        <span><i style={{ background: TONE_COLOR.even }} />about his usual</span>
        <span><i style={{ background: C.card, border: `2px solid ${C.stone}` }} />under {MIN_SAMPLE.h2hPA} PA</span>
        {scene.level === 2 && <span>Filled circle: {role === 'pitcher' ? 'orange = strikeout, blue = hit' : 'orange = hit, blue = strikeout'}</span>}
      </div>
      <p className="hm-src">Regular season, Statcast data (2015 on). Usual = his {METRIC_LABEL[m]} over every meeting shown: {fmtM(m, valueOf(usual, m))} in {usual.pa} PA. A player’s club is the one he played for in that game.</p>
    </div>
  )
}

function Pitches({ pa, title, names, onClose }: { pa: PA; title: string; names: Record<string, string>; onClose: () => void }) {
  const sx = (x: number) => 110 + x * 50, sz = (z: number) => 212 - z * 50
  return (
    <div className="hm-panel">
      <div className="hm-ph"><b>{title}</b><button type="button" onClick={onClose}>Close</button></div>
      <div className="hm-pw">
        <figure>
          <svg viewBox="0 0 220 220" width={220} height={220} aria-hidden>
            <rect x={sx(-0.83)} y={sz(3.4)} width={sx(0.83) - sx(-0.83)} height={sz(1.6) - sz(3.4)} fill="none" stroke={C.faint} />
            {pa.pitches.map((p, i) => Number.isFinite(p.plateX) && Number.isFinite(p.plateZ) && (
              <g key={i}>
                <circle cx={sx(p.plateX)} cy={sz(p.plateZ)} r={9} fill={i === pa.pitches.length - 1 ? C.orange : C.card} stroke={C.orange} strokeWidth={2} />
                <text x={sx(p.plateX)} y={sz(p.plateZ) + 3.5} textAnchor="middle" fontSize={10} style={i === pa.pitches.length - 1 ? { fill: C.card } : undefined}>{i + 1}</text>
              </g>
            ))}
          </svg>
          <figcaption>Catcher’s view. Box = a typical zone.</figcaption>
        </figure>
        <div>
          <table>
            <thead><tr><th>#</th><th>Count</th><th>Pitch</th><th>mph</th><th>Call</th></tr></thead>
            <tbody>
              {pa.pitches.map((p, i) => (
                <tr key={i}><td>{i + 1}</td><td>{p.balls ?? '—'}-{p.strikes ?? '—'}</td><td>{names[p.pitchType] ?? p.pitchType}</td><td>{p.velo?.toFixed(1) ?? '—'}</td><td>{resWord[resCode(p.description)] ?? '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

const CSS = `
.hm{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;font-variant-numeric:tabular-nums}
.hm h3{margin:0;font-size:18px;font-weight:800}
.hm-sub{margin:4px 0 0;font-size:13px;color:${C.body};line-height:1.5}
.hm button{font:inherit;font-size:13px;font-weight:700;color:${C.ink};background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px;min-height:44px;min-width:44px;padding:0 12px;cursor:pointer}
.hm button:focus-visible,.hm-hit:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.hm-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:12px 0}
.hm-bar nav,.hm-ctl{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.hm-bar nav b{font-size:13px;padding:0 4px}
.hm-seg{display:flex;gap:2px;background:${C.sand};border-radius:6px;padding:3px}
.hm .hm-seg button{border-color:transparent;background:none}.hm .hm-seg button[aria-pressed=true]{background:${C.card};border-color:${C.line};color:${C.orangeText}}
.hm-ctl label{display:flex;align-items:center;gap:6px;font-size:12px;color:${C.mute}}.hm-ctl input{width:80px;height:44px;accent-color:${C.orange}}
.hm-stage{position:relative;height:clamp(480px,78vh,860px);background:${C.cream};border-radius:6px;overflow:hidden;perspective:1200px;user-select:none}
.hm .hm-play{background:${C.orange};border-color:${C.orange};color:${C.card}}
.hm-tilt,.hm-anim,.hm-cam{position:absolute;inset:0}
.hm-cam{transform-origin:0 0}.hm-cam svg{display:block;width:100%;height:100%}
.hm-stage text,.hm-panel svg text{font-weight:700;fill:${C.ink}}.hm-stage text.hm-m{fill:${C.mute};font-weight:600}
.hm-hit{cursor:pointer}.hm-hit:hover .hm-halo{stroke:${C.ink}}
.hm-anim.enter-in{animation:hm-enter-in .45s cubic-bezier(.22,1,.36,1) both}
.hm-anim.leave-in{animation:hm-leave-in .45s cubic-bezier(.22,1,.36,1) both;pointer-events:none}
.hm-anim.enter-out{animation:hm-enter-out .45s cubic-bezier(.22,1,.36,1) both}
.hm-anim.leave-out{animation:hm-leave-out .45s cubic-bezier(.22,1,.36,1) both;pointer-events:none}
@keyframes hm-enter-in{from{opacity:0;transform:scale(.45)}to{opacity:1;transform:none}}
@keyframes hm-leave-in{from{opacity:1;transform:none}70%{opacity:0}to{opacity:0;transform:scale(2.6)}}
@keyframes hm-enter-out{from{opacity:0;transform:scale(2.2)}to{opacity:1;transform:none}}
@keyframes hm-leave-out{from{opacity:1;transform:none}70%{opacity:0}to{opacity:0;transform:scale(.45)}}
.hm-list{display:grid;gap:6px;padding:8px}
.hm .hm-list button{display:flex;align-items:center;gap:10px;min-height:52px;text-align:left}
.hm-list span{font-size:12px;font-weight:600;color:${C.body};white-space:nowrap}.hm-list b{color:${C.ink};font-size:13px;margin-right:4px}
.hm-list .hm-dots{display:flex;gap:3px;margin-left:auto}.hm-dots i{width:10px;height:10px;box-sizing:border-box;border:2px solid;border-radius:50%}
.hm-tip{position:fixed;z-index:50;pointer-events:none;max-width:260px;background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px;padding:8px 10px;font-size:12px;color:${C.ink}}
.hm-panel{margin-top:12px;border:1px solid ${C.line};border-radius:6px;padding:12px}
.hm-ph{display:flex;justify-content:space-between;align-items:center;gap:12px}
.hm-pw{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start}.hm-pw figure{margin:0}.hm-pw>div{flex:1;min-width:260px;overflow-x:auto}
.hm-pw figcaption{font-size:11px;color:${C.faint}}
.hm-panel table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px}.hm-panel th,.hm-panel td{text-align:left;padding:8px 6px;border-bottom:1px solid ${C.line};white-space:nowrap}
.hm-panel tbody tr:nth-child(even){background:${C.soft}}
.hm-key{display:flex;flex-wrap:wrap;gap:14px;margin-top:12px;font-size:12px;color:${C.body}}.hm-key i{display:inline-block;width:10px;height:10px;box-sizing:border-box;border-radius:50%;margin-right:6px}
.hm-src{margin:8px 0 0;font-size:11px;color:${C.faint}}
@media(prefers-reduced-motion:reduce){.hm-anim{animation:none!important}.hm-anim[aria-hidden]{display:none}}
`
