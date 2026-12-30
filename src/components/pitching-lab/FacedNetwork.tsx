'use client'

// src/components/pitching-lab/FacedNetwork.tsx
//
// H2H "who he has faced most" as a network (George, 2026-12-09; interactive version approved from the h2h mockup the same day).
// Read from the middle out: the subject (centre) → groups (inner ring) → opponents (outer ring). Line thickness and face size = plate appearances.
//   Group by: club (the club the opponent played for in most of their meetings) · result (better / about / worse than his usual / too few) ·
//   side (the side the hitter batted from; pitcher's tab only) · orbit (one ring, the more often they met the closer to the middle).
//   Colour: xwOBA, K% or AVG against the subject's own line over every meeting shown (h2hShared.toneOf), never called under the H2H floor.
//   Tap an opponent: the rest fade, a bead per plate appearance rings his face (from the game counts: order inside a game is not kept), and the
//   card lists his line game by game. "Light up next opponent" picks out his next opponent's lineup (or club, if no lineup is posted).
//   Career only: a season slider (and play button) shows the meetings up to that season.
// The layout is deterministic (no physics). Motion: React renders every node at its new place; one tween (useLayoutEffect + rAF) then moves the
// faces, club bubbles, lines and bead ring from where they were, writing transforms and SVG attributes directly (no re-render per frame), easing
// out over 420–640 ms; a tap mid-move carries on from where things are. Reduced motion: things jump straight to their new places. Nodes are HTML buttons over an SVG line
// layer, so each is a real 44px tap target and nothing depends on hover.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { espnHeadshotUrl } from '@/lib/espn-headshot'
import { C, SANS } from '@/components/team/ui'
import { MIN_SAMPLE } from '@/lib/min-sample'
import { MLB_TEAMS } from '@/lib/teams'
import { BEAD, METRIC_LABEL, TONE_COLOR, beadsOf, f3, fmtM, lineOf, mainClub, mainSide, pc, toneOf, valueOf, type H2HMetric, type H2HOpp, type Line, type Tone } from './h2hShared'

type Mode = 'club' | 'result' | 'side' | 'orbit'
type Pt = { x: number; y: number }
type Hub = Pt & { key: string; label: string; pa: number; teamId: number | null }
/** The photo over the initials; with no photo the initials show. (MLB's host serves none during the lockout.) */
function Face({ id, size }: { id: number; size: number }) {
  const src = espnHeadshotUrl(id)
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img key={id} src={src} alt="" width={size} height={size} onError={e => { e.currentTarget.style.display = 'none' }} style={{ position: 'relative', width: size, height: size, borderRadius: '50%', objectFit: 'cover', objectPosition: 'top', background: C.card }} /> : null
}
const U = 1000, CX = 500, CY = 500
// Surname for a label: skips suffixes, so "Ronald Acuña Jr." reads "Acuña", not "Jr.".
const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i
const last = (n: string) => { const w = n.split(' ').filter(Boolean); while (w.length > 1 && SUFFIX.test(w[w.length - 1])) w.pop(); return w[w.length - 1] ?? n }
const initials = (n: string) => { const w = n.split(' ').filter(x => x && !SUFFIX.test(x)); return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() }

/**
 * Pushes faces apart until no face or name label covers another face, label, group bubble or the subject. Each opponent is a rectangle (face plus
 * the name under it) in the 1000-unit box; obstacles (subject, group bubbles) don't move. Deterministic: same input, same picture. Each face is
 * pulled gently back to its spot on the ring so groups stay together.
 */
type Box = { x: number; y: number; w: number; h: number; dy: number }
function relax(items: (Box & { id: number })[], obstacles: Box[]) {
  const home = items.map(b => ({ x: b.x, y: b.y })), GAP = 6
  const sep = (a: Box, b: Box) => {
    const dx = b.x - a.x, dy = (b.y + b.dy) - (a.y + a.dy)
    const ox = (a.w + b.w) / 2 + GAP - Math.abs(dx), oy = (a.h + b.h) / 2 + GAP - Math.abs(dy)
    if (ox <= 0 || oy <= 0) return null
    return ox < oy ? { x: (dx >= 0 ? 1 : -1) * ox, y: 0 } : { x: 0, y: (dy >= 0 ? 1 : -1) * oy }
  }
  for (let it = 0; it < 500; it++) {
    let moved = false
    for (let i = 0; i < items.length; i++) {
      const a = items[i]
      for (let j = i + 1; j < items.length; j++) {
        const v = sep(a, items[j]); if (!v) continue
        moved = true; a.x -= v.x / 2; a.y -= v.y / 2; items[j].x += v.x / 2; items[j].y += v.y / 2
      }
      for (const o of obstacles) { const v = sep(o, a); if (v) { moved = true; a.x += v.x; a.y += v.y } }
    }
    for (let i = 0; i < items.length; i++) {
      const a = items[i]
      if (it < 300) { const k = 0.03 * (1 - it / 300); a.x += (home[i].x - a.x) * k; a.y += (home[i].y - a.y) * k }
      a.x = Math.min(U - a.w / 2 - 4, Math.max(a.w / 2 + 4, a.x))
      a.y = Math.min(U - a.h / 2 - a.dy - 4, Math.max(a.h / 2 - a.dy + 4, a.y))
    }
    if (!moved && it > 20) break
  }
  let left = 0
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) if (sep(items[i], items[j])) left++
    for (const o of obstacles) if (sep(o, items[i])) left++
  }
  return left
}
const teamOf = (id: number | null) => (id == null ? null : MLB_TEAMS.find(t => t.id === id) ?? null)

export type NextOpp = { name: string; teamId: number; ids: number[]; posted: boolean } | null
export default function FacedNetwork({ opps, subjectId, subjectName, role, scope, stackLabel, loadNext, onPick, onTeam }: {
  opps: H2HOpp[]; subjectId: number; subjectName: string; role: 'pitcher' | 'batter'; scope: 'season' | 'career'
  /** The stacked seasons on the H2H tab (e.g. "2023–2025"), or null for every season. */
  stackLabel?: string | null
  /** The pitcher's next opponent (posted lineup if any); null when none is scheduled. Pitcher's tab only. */
  loadNext?: () => Promise<NextOpp>
  onPick: (p: { id: number; name: string }) => void; onTeam: (teamId: number) => void
}) {
  const opp = role === 'batter' ? 'pitcher' : 'hitter'
  const [top, setTop] = useState(30)
  const [mode, setMode] = useState<Mode>('club')
  const [m, setM] = useState<H2HMetric>('xw')
  const [sel, setSel] = useState<{ kind: 'opp' | 'hub'; id: number | string } | null>(null)
  const [lightNext, setLightNext] = useState(false)
  const [next, setNext] = useState<{ name: string; teamId: number; ids: Set<number>; posted: boolean } | null | 'none'>(null)
  useEffect(() => { if (window.matchMedia('(max-width: 560px)').matches) setTop(15) }, [])   // eslint-disable-line react-hooks/set-state-in-effect -- screen size is only known after mount

  // Seasons in range, for the career slider.
  const years = useMemo(() => [...new Set(opps.flatMap(o => o.games.map(g => Number(g.d.slice(0, 4)))))].sort((a, b) => a - b), [opps])
  const [upTo, setUpTo] = useState<number | null>(null)
  const yr = upTo ?? years[years.length - 1] ?? 0
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => setUpTo(y => { const cur = y ?? years[0]; const i = years.indexOf(cur); if (i < 0 || i >= years.length - 1) { setPlaying(false); return cur } return years[i + 1] }), 1200)
    return () => clearInterval(t)
  }, [playing, years])

  // His next opponent (pitcher's tab): the posted lineup if there is one, else the whole club.
  useEffect(() => {
    if (!lightNext || next !== null || !loadNext) return
    let off = false
    loadNext().then(n => { if (!off) setNext(n ? { ...n, ids: new Set(n.ids) } : 'none') }).catch(() => { if (!off) setNext('none') })
    return () => { off = true }
  }, [lightNext, next, loadNext])

  // The box's width on screen, so faces and name labels can be measured in the 1000-unit layout and kept apart.
  const boxRef = useRef<HTMLDivElement>(null)
  const [boxW, setBoxW] = useState(860)
  useEffect(() => {
    const el = boxRef.current; if (!el) return
    const ro = new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (w > 0) setBoxW(w) })
    ro.observe(el); return () => ro.disconnect()
  }, [])
  const phone = boxW < 480
  const view = useMemo(() => {
    const inRange = (o: H2HOpp) => (scope === 'career' ? o.games.filter(g => Number(g.d.slice(0, 4)) <= yr) : o.games)
    const rows = opps.map(o => {
      const gs = inRange(o)
      // Every club he faced the subject for, most plate appearances first (a hitter who moved clubs has more than one).
      const split = new Map<number, number>()
      for (const g of gs) if (g.team != null) split.set(g.team, (split.get(g.team) ?? 0) + g.agg.den)
      return { ...o, gs, line: lineOf(gs), club: mainClub(gs), side: mainSide(gs), clubs: [...split.entries()].sort((a, b) => b[1] - a[1]) }
    }).filter(o => o.line.pa > 0)
    const usual = lineOf(rows.flatMap(o => o.gs))
    const shown = [...rows].sort((a, b) => b.line.pa - a.line.pa).slice(0, phone ? Math.min(top, 30) : top)   // 50 faces don't fit a phone
    return { shown, usual, maxPa: Math.max(1, ...shown.map(o => o.line.pa)) }
  }, [opps, scope, yr, top, phone])
  const tone = (l: Line): Tone => toneOf(l, view.usual, m, role)
  const hasSide = view.shown.some(o => o.side)

  const kpx = U / boxW                      // layout units per screen pixel
  const fs = phone ? 10 : 11                // name label font size (px)
  const meU = phone ? 170 : 110
  const faceU = (pa: number) => (44 + 36 * Math.sqrt(pa / view.maxPa)) * Math.min(1.4, Math.max(0.7, Math.sqrt(26 / top))) * (phone ? 1.25 : 1)
  const labelOf = (o: { name: string; line: Line }) => `${last(o.name)} ${o.line.pa}`
  // On a narrow box the names can't all fit round the ring: label the six most-faced (plus the tapped face); the rest are tap-only.
  const PHONE_LABELS = 6
  const labelled = (i: number) => !phone || i < PHONE_LABELS

  // Target positions for the current grouping.
  const layout = useMemo(() => {
    const target = new Map<number, Pt & { hub: Hub | null }>()
    const hubs: Hub[] = []
    const { shown, maxPa } = view
    const finish = () => {
      // Measure each face plus its label, and each obstacle, in layout units; then push apart.
      const labH = (fs + 5) * kpx
      const me: Box = { x: CX, y: CY, w: Math.max(meU, (last(subjectName).length * 13 * 0.62 + 10) * kpx), h: meU + 18 * kpx, dy: 9 * kpx }
      // Group bubbles first: nudge apart any that touch (many one-hitter clubs can land side by side), then they become fixed obstacles.
      const hubPx = phone ? 34 : 48
      const hubBoxes = hubs.map((h, i) => ({ id: i, x: h.x, y: h.y, w: (mode === 'club' ? hubPx : Math.min(phone ? 72 : 88, h.label.length * (phone ? 5.6 : 6.6) + 18)) * kpx, h: hubPx * kpx, dy: 0 }))
      relax(hubBoxes, [me])
      hubBoxes.forEach((b, i) => { hubs[i].x = b.x; hubs[i].y = b.y })
      const obstacles: Box[] = [me, ...hubBoxes]
      // If a crowded corner can't be untangled, shrink every face a step and try again (down to 70%).
      const start = new Map([...target].map(([id, t]) => [id, { x: t.x, y: t.y }]))
      let scale = 1, left = 1
      for (; scale >= 0.7 && left > 0; scale -= 0.1) {
        const items = shown.map((o, i) => {
          const t = start.get(o.id)!, f = faceU(o.line.pa) * scale
          if (!labelled(i)) return { id: o.id, x: t.x, y: t.y, w: f, h: f, dy: 0 }
          const lw = (labelOf(o).length * fs * 0.68 + 14) * kpx
          return { id: o.id, x: t.x, y: t.y, w: Math.max(f, lw), h: f + labH, dy: labH / 2 }
        })
        left = relax(items, obstacles)
        for (const b of items) { const t = target.get(b.id)!; t.x = b.x; t.y = b.y }
        if (left === 0) break
      }
      return { target, hubs, scale: Math.max(0.7, scale) }
    }
    if (mode === 'orbit') {
      const order = [...shown].sort((a, b) => (a.club ?? 0) - (b.club ?? 0) || b.line.pa - a.line.pa)
      order.forEach((o, i) => { const a = -Math.PI / 2 + (i / order.length) * Math.PI * 2, r = 150 + (1 - o.line.pa / maxPa) * 300; target.set(o.id, { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a), hub: null }) })
      return finish()
    }
    const groups: { key: string; label: string; teamId: number | null; os: typeof shown }[] = []
    if (mode === 'club') {
      const g = new Map<number, typeof shown>()
      for (const o of shown) { const k = o.club ?? 0; if (!g.has(k)) g.set(k, []); g.get(k)!.push(o) }
      for (const [k, os] of g) groups.push({ key: `c${k}`, label: teamOf(k)?.abbrev ?? '—', teamId: k || null, os })
      groups.sort((a, b) => b.os.reduce((s, o) => s + o.line.pa, 0) - a.os.reduce((s, o) => s + o.line.pa, 0))
    } else if (mode === 'side') {
      for (const [k, l] of [['L', 'Bats left'], ['R', 'Bats right'], ['?', 'Side not known']] as const) {
        const os = shown.filter(o => (o.side ?? '?') === k); if (os.length) groups.push({ key: k, label: role === 'pitcher' ? l : l.replace('Bats', 'Throws'), teamId: null, os })
      }
    } else {
      for (const [k, l] of [['good', 'He did better'], ['even', 'About usual'], ['bad', 'He did worse'], ['thin', 'Too few']] as const) {
        const os = shown.filter(o => tone(o.line) === k); if (os.length) groups.push({ key: k, label: l, teamId: null, os })
      }
    }
    const club = mode === 'club', GAP = club ? 0.8 : 2, slots = shown.length + groups.length * GAP
    let at = 0
    for (const [gi, g] of groups.entries()) {
      const a0 = at + GAP / 2, a1 = a0 + g.os.length, ang = (s: number) => -Math.PI / 2 + (s / slots) * Math.PI * 2, mid = ang((a0 + a1) / 2)
      const R = club ? (groups.length > 12 && gi % 2 ? 275 : 230) : 215   // many clubs: stagger the bubbles over two rings so none touch
      const hub: Hub = { key: g.key, label: g.label, teamId: g.teamId, x: CX + R * Math.cos(mid), y: CY + R * Math.sin(mid), pa: g.os.reduce((s, o) => s + o.line.pa, 0) }
      hubs.push(hub)
      g.os.forEach((o, i) => { const a = ang(a0 + i + 0.5), r = (club ? [395, 455] : [385, 445])[i % 2]; target.set(o.id, { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a), hub }) })
      at = a1 + GAP / 2
    }
    return finish()
  }, [view, mode, m, boxW, top]) // eslint-disable-line react-hooks/exhaustive-deps -- tone, faceU and labels follow view, m, boxW and top

  // Motion. Positions on screen during a move, keyed 'o<id>' (faces) and 'h<key>' (group bubbles): x, y and face size f, in layout units.
  const curRef = useRef(new Map<string, { x: number; y: number; f: number }>())
  const firstRef = useRef(true)
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box) return
    const cur = curRef.current, first = firstRef.current
    firstRef.current = false
    const el = new Map<string, HTMLElement | SVGElement>()
    box.querySelectorAll<HTMLElement | SVGElement>('[data-k]').forEach(e => el.set(e.dataset.k!, e))
    const hubs = layout.hubs.map(h => { const c = cur.get(`h${h.key}`); return { key: h.key, tx: h.x, ty: h.y, fx: c?.x ?? CX, fy: c?.y ?? CY, enter: !c } })
    const hubAt = new Map(hubs.map(h => [h.key, h]))
    const faces = view.shown.map((o, i) => {
      const t = layout.target.get(o.id)!, c = cur.get(`o${o.id}`), hub = t.hub ? hubAt.get(t.hub.key) ?? null : null, tf = faceU(o.line.pa) * layout.scale
      // A face that is new to the picture grows out of its group bubble (or the subject), so it reads as joining that group.
      return { id: o.id, hub, tx: t.x, ty: t.y, tf, fx: c?.x ?? hub?.fx ?? CX, fy: c?.y ?? hub?.fy ?? CY, ff: c?.f ?? tf * 0.35, enter: !c, delay: first ? Math.min(i * 12, 320) : 0 }
    })
    cur.clear()
    const settle = () => {
      for (const h of hubs) cur.set(`h${h.key}`, { x: h.tx, y: h.ty, f: 0 })
      for (const f of faces) cur.set(`o${f.id}`, { x: f.tx, y: f.ty, f: f.tf })
      el.forEach(e => { if (e instanceof HTMLElement) { e.style.transform = ''; e.style.opacity = '' } })
      el.get('beads')?.removeAttribute('transform')
    }
    const far = Math.max(0, ...faces.map(f => Math.hypot(f.tx - f.fx, f.ty - f.fy)), ...hubs.map(h => Math.hypot(h.tx - h.fx, h.ty - h.fy)))
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || far < 0.5) { settle(); return }
    const dur = far > 120 ? 640 : 420                 // a regroup travels further than a season step
    const ease = (p: number) => 1 - (1 - p) ** 4      // out-quart: quick start, soft landing
    const lerp = (a: number, b: number, e: number) => a + (b - a) * e
    const t0 = performance.now(), end = dur + Math.max(0, ...faces.map(f => f.delay))
    let raf = 0
    const frame = (now: number) => {
      const hp = new Map<string, Pt>()
      for (const h of hubs) {
        const p = Math.min(1, (now - t0) / dur), e = ease(p), x = lerp(h.fx, h.tx, e), y = lerp(h.fy, h.ty, e)
        hp.set(h.key, { x, y }); cur.set(`h${h.key}`, { x, y, f: 0 })
        const n = el.get(`h${h.key}`) as HTMLElement | undefined
        if (n) { n.style.transform = `translate(-50%,-50%) translate(${(x - h.tx) / kpx}px,${(y - h.ty) / kpx}px)`; if (h.enter) n.style.opacity = String(Math.min(1, p * 2)) }
        el.get(`hp${h.key}`)?.setAttribute('d', `M${CX},${CY} Q${(CX + x) / 2 + (y - CY) * 0.12},${(CY + y) / 2 - (x - CX) * 0.12} ${x},${y}`)
      }
      for (const f of faces) {
        const p = Math.min(1, Math.max(0, (now - t0 - f.delay) / dur)), e = ease(p), x = lerp(f.fx, f.tx, e), y = lerp(f.fy, f.ty, e), sz = lerp(f.ff, f.tf, e)
        cur.set(`o${f.id}`, { x, y, f: sz })
        const n = el.get(`o${f.id}`) as HTMLElement | undefined
        if (n) { n.style.transform = `translate(-50%,-50%) translate(${(x - f.tx) / kpx}px,${(y - f.ty) / kpx}px) scale(${sz / f.tf})`; if (f.enter) n.style.opacity = String(Math.min(1, p * 2.5)) }
        const l = el.get(`l${f.id}`), from = (f.hub && hp.get(f.hub.key)) || { x: CX, y: CY }
        if (l) { l.setAttribute('x1', String(from.x)); l.setAttribute('y1', String(from.y)); l.setAttribute('x2', String(x)); l.setAttribute('y2', String(y)); if (f.enter) (l as SVGElement).style.opacity = String(Math.min(1, p * 2)) }
        if (sel?.kind === 'opp' && sel.id === f.id) el.get('beads')?.setAttribute('transform', `translate(${x - f.tx},${y - f.ty})`)
      }
      if (now - t0 < end) raf = requestAnimationFrame(frame)
      else { settle(); el.forEach(e => { if (e instanceof SVGElement) e.style.opacity = '' }) }
    }
    frame(t0)
    return () => cancelAnimationFrame(raf)
  }, [layout]) // eslint-disable-line react-hooks/exhaustive-deps -- view, kpx, faceU and sel are read for this layout only

  if (!opps.length) return null
  const nextOn = lightNext && next && next !== 'none'
  const inNext = (o: { id: number; club: number | null }) => !nextOn || (next.posted ? next.ids.has(o.id) : o.club === next.teamId)
  const lit = (o: (typeof view.shown)[number]) => inNext(o) && (!sel || (sel.kind === 'opp' ? sel.id === o.id : layout.target.get(o.id)?.hub?.key === sel.id))
  const selOpp = sel?.kind === 'opp' ? view.shown.find(o => o.id === sel.id) ?? null : null
  const selHub = sel?.kind === 'hub' ? layout.hubs.find(h => h.key === sel.id) ?? null : null
  const maxHub = Math.max(1, ...layout.hubs.map(h => h.pa))
  const P = (id: number) => layout.target.get(id) ?? { x: CX, y: CY }   // where a node sits; the tween moves it there from where it was
  const pct = (v: number) => `${(v / U) * 100}%`
  const chip = (on: boolean) => ({ 'aria-pressed': on, className: 'fn-chip' })

  return (
    <div className="fn" style={{ fontFamily: SANS }}>
      <style>{FN_CSS}</style>
      <div className="fn-top">
        <div className="fn-kick">Who {subjectName} has faced most · {scope === 'season' ? 'this season' : stackLabel ? (yr < Number(stackLabel.slice(-4)) ? `${stackLabel}, up to ${yr}` : stackLabel) : `career to ${yr}`}</div>
        <p className="fn-q"><b>The question:</b> which {opp}s has he seen most, and how have those meetings gone against his usual? Regroup the same faces with one tap; tap a face for every plate appearance.</p>
      </div>
      <div className="fn-chips fn-swipe" role="group" aria-label="Group by"><span className="fn-lab">Group</span>
        <button type="button" {...chip(mode === 'club')} onClick={() => { setMode('club'); setSel(null) }}>By club</button>
        <button type="button" {...chip(mode === 'result')} onClick={() => { setMode('result'); setSel(null) }}>By result</button>
        {hasSide && <button type="button" {...chip(mode === 'side')} onClick={() => { setMode('side'); setSel(null) }}>By side</button>}
        <button type="button" {...chip(mode === 'orbit')} onClick={() => { setMode('orbit'); setSel(null) }}>Orbit</button>
      </div>
      <div className="fn-chips fn-swipe" role="group" aria-label="Colour and size"><span className="fn-lab">Colour</span>
        {(['xw', 'k', 'avg'] as H2HMetric[]).map(k => <button key={k} type="button" {...chip(m === k)} onClick={() => setM(k)}>{METRIC_LABEL[k]}</button>)}
        <span className="fn-lab" style={{ marginLeft: 8 }}>Show</span>
        {(phone ? [15, 30] : [15, 30, 50]).map(n => <button key={n} type="button" {...chip(top === n)} onClick={() => { setTop(n); setSel(null) }}>Top {n}</button>)}
        {loadNext && <button type="button" {...chip(lightNext)} onClick={() => { setLightNext(v => !v); setSel(null) }}>Light up next opponent</button>}
      </div>
      {mode === 'club' && <p className="fn-tip fn-note"><b>Clubs are as they played.</b> Each {opp} sits under the club he faced {last(subjectName)} for (the one with the most plate appearances if there was more than one). Players who have moved since stay with that club, so the photo may show a different cap. Tap a face to see every club he faced him for.</p>}
      {lightNext && next === 'none' && <p className="fn-tip">No next outing on the schedule yet, so nobody is lit up.</p>}
      {nextOn && <p className="fn-tip"><b>Lit up:</b> {next.posted ? `the posted ${next.name} lineup` : `every ${next.name} hitter shown (no lineup posted yet)`}. Matchup notes from past meetings only.</p>}

      <div className="fn-body">
        <div>
          <div className="fn-box" ref={boxRef} onClick={() => setSel(null)}>
            <svg viewBox={`0 0 ${U} ${U}`} className="fn-svg" aria-hidden>
              {layout.hubs.map(h => (
                <path key={`h${h.key}`} data-k={`hp${h.key}`} className="fn-ln" d={`M${CX},${CY} Q${(CX + h.x) / 2 + (h.y - CY) * 0.12},${(CY + h.y) / 2 - (h.x - CX) * 0.12} ${h.x},${h.y}`}
                  fill="none" stroke={C.ink} style={{ strokeOpacity: !sel || (sel.kind === 'hub' && sel.id === h.key) ? 0.24 : 0.06 }} strokeWidth={1.5 + 12 * Math.sqrt(h.pa / maxHub)} strokeLinecap="round" />
              ))}
              {view.shown.map(o => {
                const p = P(o.id), hub = layout.target.get(o.id)?.hub, from = hub ?? { x: CX, y: CY }
                return <line key={`l${o.id}`} data-k={`l${o.id}`} className="fn-ln" x1={from.x} y1={from.y} x2={p.x} y2={p.y} stroke={TONE_COLOR[tone(o.line)]} style={{ strokeOpacity: lit(o) ? 0.75 : 0.08 }} strokeWidth={1 + 7 * Math.sqrt(o.line.pa / view.maxPa)} strokeLinecap="round" />
              })}
              {selOpp && (() => {
                const p = P(selOpp.id), beads = [...selOpp.gs].sort((a, b) => (a.d < b.d ? -1 : 1)).flatMap(g => beadsOf(g).map(b => ({ b, d: g.d })))
                const br = (beads.length > 40 ? 3 : 4) * kpx, R = faceU(selOpp.line.pa) * layout.scale / 2 + br + 4 * kpx
                // The ring fills clockwise from twelve o'clock in game order, so the first meeting lands first (total under half a second).
                const step = Math.min(14, 420 / beads.length)
                return <g key={`beads${selOpp.id}`} data-k="beads">{beads.map((x, i) => { const a = -Math.PI / 2 + (i / beads.length) * Math.PI * 2
                  return <circle key={i} className="fn-bead" style={{ animationDelay: `${Math.round(i * step)}ms` }} cx={p.x + R * Math.cos(a)} cy={p.y + R * Math.sin(a)} r={br} fill={BEAD[x.b].color} stroke={C.card} strokeWidth={1.5 * kpx} /> })}</g>
              })()}
            </svg>

            <div className="fn-node fn-me" style={{ left: '50%', top: '50%', width: pct(meU) }} aria-label={subjectName}>
              <span className="fn-face big"><span className="fn-ini" style={{ fontSize: meU / kpx * 0.34 }}>{initials(subjectName)}</span><Face id={subjectId} size={Math.round(meU / kpx)} /></span>
              <span className="fn-lab2 strong">{last(subjectName)}</span>
            </div>

            {layout.hubs.map(h => {
              const on = sel?.kind === 'hub' && sel.id === h.key, tm = teamOf(h.teamId)
              return (
                <button key={`hub${h.key}`} data-k={`h${h.key}`} type="button" className={`fn-node fn-hub${on ? ' on' : ''}${!sel || on ? '' : ' dim'}`} style={{ left: pct(h.x), top: pct(h.y) }}
                  onClick={e => { e.stopPropagation(); setSel(on ? null : { kind: 'hub', id: h.key }) }} aria-label={`${h.label}: ${h.pa} plate appearances`}>
                  <span className={`fn-abbr${phone ? ' sm' : ''}`} style={{ borderColor: tm?.primary_color ?? C.ink }}>{h.label}</span>
                </button>
              )
            })}

            {view.shown.map((o, oi) => {
              const t = tone(o.line), on = sel?.kind === 'opp' && sel.id === o.id, f = faceU(o.line.pa) * layout.scale, px = Math.round(f / kpx), p = P(o.id)
              return (
                <button key={`o${o.id}`} data-k={`o${o.id}`} type="button" className={`fn-node fn-opp${on ? ' on' : ''}${lit(o) ? '' : ' dim'}`} style={{ left: pct(p.x), top: pct(p.y), width: pct(f) }}
                  onClick={e => { e.stopPropagation(); setSel(on ? null : { kind: 'opp', id: o.id }) }}
                  aria-label={`${o.name}: ${o.line.pa} plate appearances, ${METRIC_LABEL[m]} ${fmtM(m, valueOf(o.line, m))}`}>
                  <span className="fn-face" style={{ borderColor: TONE_COLOR[t] }}><span className="fn-ini" style={{ fontSize: px * 0.36 }}>{initials(o.name)}</span><Face id={o.id} size={px} /></span>
                  {(labelled(oi) || on) && <span className="fn-lab2" style={{ fontSize: fs }}>{last(o.name)} <i>{o.line.pa}</i></span>}
                </button>
              )
            })}
          </div>
          {scope === 'career' && years.length > 1 && (
            <div className="fn-slider">
              <button type="button" className="fn-chip" onClick={() => { if (!playing && yr >= years[years.length - 1]) setUpTo(years[0]); setPlaying(v => !v) }}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
              <input type="range" min={years[0]} max={years[years.length - 1]} step={1} value={yr} onChange={e => { setPlaying(false); setUpTo(Number(e.target.value)); setSel(null) }} aria-label="Show meetings up to this season" />
              <span className="fn-yr">{yr}</span>
            </div>
          )}
        </div>

        <aside className="fn-side">
          {selOpp ? (
            <div className="fn-card">
              <div className="fn-kick">Faced him for {teamOf(selOpp.club)?.name ?? 'a club not known'}{selOpp.side ? ` · ${role === 'pitcher' ? 'bats' : 'throws'} ${selOpp.side === 'L' ? 'left' : 'right'}` : ''}</div>
              <b className="fn-name">{selOpp.name}</b>
              <dl className="fn-dl">
                <div><dt>PA</dt><dd>{selOpp.line.pa}</dd></div><div><dt>AVG</dt><dd>{f3(selOpp.line.avg)}</dd></div><div><dt>xwOBA</dt><dd>{f3(selOpp.line.xw)}</dd></div>
                <div><dt>K%</dt><dd>{pc(selOpp.line.kp)}</dd></div><div><dt>HR</dt><dd>{selOpp.line.hr}</dd></div><div><dt>Games</dt><dd>{selOpp.line.games}</dd></div>
              </dl>
              {selOpp.clubs.length > 0 && (
                <p className="fn-tip"><b>Faced him for:</b> {selOpp.clubs.map(([t, pa]) => `${teamOf(t)?.abbrev ?? '—'} ${pa} PA`).join(' · ')}.{' '}
                  {selOpp.clubs.length > 1 ? `Sits under ${teamOf(selOpp.club)?.abbrev}, where most of their meetings came.` : 'The photo shows the club he plays for now, which may be different.'}</p>
              )}
              <p className="fn-tip">{tone(selOpp.line) === 'thin' ? `Under ${MIN_SAMPLE.h2hPA} plate appearances: too few to set against his usual.` : `His usual ${METRIC_LABEL[m]} over every meeting shown: ${fmtM(m, valueOf(view.usual, m))}. Against ${last(selOpp.name)}: ${fmtM(m, valueOf(selOpp.line, m))} (${selOpp.line.pa} PA).`}</p>
              <div className="fn-kick" style={{ marginTop: 12 }}>Game by game · the beads around his face</div>
              <div className="fn-games">
                {[...selOpp.gs].sort((a, b) => (a.d < b.d ? 1 : -1)).map((g, i) => (
                  <div key={i}><span>{g.d}</span><span className="fn-beads">{beadsOf(g).map((b, j) => <i key={j} title={BEAD[b].label} style={{ background: BEAD[b].color }} />)}</span></div>
                ))}
              </div>
              <button type="button" className="fn-go" onClick={() => onPick({ id: selOpp.id, name: selOpp.name })}>Open every meeting →</button>
            </div>
          ) : selHub ? (
            <div className="fn-card">
              <div className="fn-kick">{mode === 'club' ? 'Club' : 'Group'}</div>
              <b className="fn-name">{selHub.teamId ? teamOf(selHub.teamId)?.name : selHub.label}</b>
              <p className="fn-tip">{selHub.pa} plate appearances across the {view.shown.filter(o => layout.target.get(o.id)?.hub?.key === selHub.key).length} {opp}s shown in this group.</p>
              {selHub.teamId ? <button type="button" className="fn-go" onClick={() => onTeam(selHub.teamId!)}>Show this club’s {opp}s →</button> : null}
            </div>
          ) : (
            <div className="fn-card">
              <div className="fn-kick">How to read it</div>
              <p className="fn-tip" style={{ marginTop: 4 }}>Middle: {subjectName}. {mode === 'orbit' ? 'The closer a face sits to the middle, the more often they have met.' : `Inner ring: ${mode === 'club' ? 'clubs' : 'groups'}. Outer ring: the ${view.shown.length} ${opp}s he has faced most.`} Thicker line and bigger face = more plate appearances.</p>
              <p className="fn-tip">Tap a face: the rest go pale and a bead for each plate appearance rings it. Tap the background to clear.</p>
            </div>
          )}
          <div className="fn-card">
            <div className="fn-kick">Colour · {METRIC_LABEL[m]}</div>
            <div className="fn-key">
              <span><i style={{ background: C.orange }} />he did better than his usual</span>
              <span><i style={{ background: C.blue }} />he did worse than his usual</span>
              <span><i style={{ background: C.stone }} />about his usual</span>
              <span><i style={{ background: C.lineStrong }} />under {MIN_SAMPLE.h2hPA} PA</span>
            </div>
            <p className="fn-tip">Usual = his {METRIC_LABEL[m]} over every meeting shown ({fmtM(m, valueOf(view.usual, m))}, {view.usual.pa} PA).</p>
            <div className="fn-key" style={{ marginTop: 8 }}>{(Object.keys(BEAD) as (keyof typeof BEAD)[]).map(b => <span key={b}><i style={{ background: BEAD[b].color }} />{BEAD[b].label}</span>)}</div>
          </div>
        </aside>
      </div>
      <p className="fn-src">Regular season, Statcast data (2015 on). Club = the club the {opp} played for when they met (most plate appearances if more than one), not his club today. Beads come from each game’s counts, so inside one game they are grouped by result, not in the order they happened.</p>
    </div>
  )
}

const FN_CSS = `
  .fn{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px}
  .fn-kick{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText}}
  .fn-q{margin:4px 0 8px;font-size:13px;color:${C.body};line-height:1.5;max-width:900px} .fn-q b{color:${C.ink}}
  .fn-chips{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}
  .fn-lab{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute};margin-right:4px}
  @media (max-width:700px){.fn-swipe{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.fn-swipe>*{flex-shrink:0}}
  .fn-chip{all:unset;box-sizing:border-box;cursor:pointer;min-height:44px;padding:0 12px;display:inline-flex;align-items:center;border:1px solid ${C.lineStrong};border-radius:6px;font-size:13px;font-weight:700;color:${C.ink};background:${C.card};white-space:nowrap}
  .fn-chip[aria-pressed="true"]{border-color:${C.orange};background:${C.orangeTint};color:${C.orangeText}}
  .fn-chip:focus-visible,.fn-node:focus-visible,.fn-go:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  .fn-tip{font-size:12px;color:${C.body};line-height:1.5;margin:8px 0 0} .fn-tip b{color:${C.ink}}
  .fn-body{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;align-items:start;margin-top:8px}
  @media (max-width:1000px){.fn-body{grid-template-columns:minmax(0,1fr)}}
  .fn-box{position:relative;width:100%;max-width:860px;aspect-ratio:1/1;margin:0 auto}
  .fn-svg{position:absolute;inset:0;width:100%;height:100%}
  .fn-node{all:unset;box-sizing:border-box;position:absolute;transform:translate(-50%,-50%);display:block;cursor:pointer;transition:opacity .2s cubic-bezier(.16,1,.3,1)}
  .fn-ln{transition:stroke-opacity .2s cubic-bezier(.16,1,.3,1)}
  .fn-bead{transform-box:fill-box;transform-origin:center;animation:fn-bead .32s cubic-bezier(.16,1,.3,1) both}
  @keyframes fn-bead{from{opacity:0;transform:scale(.2)}to{opacity:1;transform:none}}
  .fn-opp .fn-face{transition:border-color .2s}
  @media (prefers-reduced-motion:reduce){.fn-bead{animation-name:fn-fade}@keyframes fn-fade{from{opacity:0}to{opacity:1}}}
  .fn-opp::before{content:'';position:absolute;left:50%;top:50%;width:44px;height:44px;transform:translate(-50%,-50%)}
  .fn-node.dim{opacity:.18}
  .fn-face{position:relative;display:block;width:100%;aspect-ratio:1/1;border-radius:50%;overflow:hidden;border:3px solid ${C.lineStrong};background:${C.sand};box-sizing:border-box}
  .fn-face > img{position:relative;display:block;width:100%!important;min-width:0!important;height:100%!important;border:0!important}
  .fn-face > svg{display:none!important}
  .fn-ini{position:absolute;inset:0;display:grid;place-items:center;font-weight:800;color:${C.body};letter-spacing:.02em}
  .fn-face.big{border-color:${C.orange}}
  .fn-me{cursor:default}
  .fn-opp.on .fn-face{outline:2px solid ${C.ink};outline-offset:3px}
  .fn-lab2{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:2px;font-size:11px;font-weight:700;color:${C.ink};white-space:nowrap;background:${C.card};padding:0 4px;border-radius:4px;font-variant-numeric:tabular-nums}
  .fn-lab2 i{font-style:normal;font-weight:500;color:${C.mute}} .fn-lab2.strong{font-size:13px;font-weight:800}
  .fn-hub{min-width:44px;min-height:44px;display:grid;place-items:center}
  .fn-opp.on .fn-lab2{z-index:2;border:1px solid ${C.lineStrong}}
  .fn-abbr{display:grid;place-items:center;min-width:46px;height:46px;padding:0 6px;border-radius:23px;background:${C.card};border:2px solid;font-size:11px;font-weight:800;color:${C.ink};box-sizing:border-box;text-align:center;line-height:1.05;max-width:84px}
  .fn-abbr.sm{min-width:32px;height:32px;border-radius:16px;font-size:9px;max-width:68px;padding:0 4px;border-width:1.5px}
  .fn-hub.on .fn-abbr{outline:2px solid ${C.ink};outline-offset:2px}
  @media (max-width:560px){.fn-lab2.strong{font-size:12px}}
  .fn-slider{display:flex;align-items:center;gap:12px;margin-top:12px}
  .fn-slider input{flex:1;accent-color:${C.orange};height:44px}
  .fn-yr{font-size:22px;font-weight:800;min-width:56px;font-variant-numeric:tabular-nums}
  .fn-side{display:flex;flex-direction:column;gap:12px;position:sticky;top:72px}
  @media (max-width:1000px){.fn-side{position:static}}
  .fn-card{border:1px solid ${C.line};border-radius:6px;padding:12px;background:${C.card}}
  .fn-name{display:block;font-size:18px;font-weight:700;color:${C.ink};margin-top:2px}
  .fn-dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0 0;font-variant-numeric:tabular-nums}
  .fn-dl dt{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:${C.faint}} .fn-dl dd{margin:0;font-size:16px;font-weight:800;color:${C.ink}}
  .fn-key{display:flex;flex-direction:column;gap:4px;margin-top:8px;font-size:12px;color:${C.body}}
  .fn-key i,.fn-beads i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:-1px}
  .fn-games{max-height:220px;overflow:auto;margin-top:6px;border-top:1px solid ${C.line}}
  .fn-games > div{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid ${C.line};font-size:12px;font-variant-numeric:tabular-nums}
  .fn-beads{display:flex;flex-wrap:wrap;gap:3px;justify-content:flex-end} .fn-beads i{margin:0}
  .fn-go{all:unset;box-sizing:border-box;cursor:pointer;margin-top:12px;min-height:44px;padding:0 14px;display:inline-flex;align-items:center;border-radius:6px;background:${C.orange};color:${C.card};font-size:13px;font-weight:800}
  .fn-note{background:${C.sand};border:1px solid ${C.line};border-radius:6px;padding:8px 12px;max-width:900px}
  .fn-src{font-size:10px;color:${C.faint};margin:12px 0 0}
`
