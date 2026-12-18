'use client'

// src/components/pitch-shape/dash/DashMap.tsx
//
// The dashboard's movement map (v4): league results by ride and run as crisp blocks, with axes in inches, the 0 lines, arm/glove side labels, every pitcher's average shape as a
// dot, and a readout that follows the pointer. Tap or click an empty spot to pick that shape; tap a dot to open the pitcher. Arrow keys move the pick by half an inch, Enter keeps it.
// Plain data in (built on the server by mapData.ts); the choice is written to the address so every view can be shared.
// Under the map: a sentence readout (ShapeReadout) that follows the pointer, or the chosen shape on a phone, and the optional shape finder, whose top five shapes
// are outlined and numbered on the map.
// Above the map: "Dial in an arm angle and a speed" (ShapeDial + dialMap.ts, George 2026-12-10). While it is open the map is redrawn from the arm-angle x speed bins for the
// chosen bands, on a colour scale held still from every arm angle and speed (or as the change against them), pitchers outside the dial fade, and the readout follows it.
// The dial is kept in the address (arm=, mph=, dm=, dv=) with replaceState, so a dialled view can be shared without a server round trip.
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createPortal } from 'react-dom'
import { C } from '@/components/team/ui'
import { paintBlocks } from '@/components/pitch-shape/heatPaint'
import { HEAT_GRADIENT_CSS, heatRgbAt, isLabDark } from '@/components/pitch-shape/heatGrid'
import { BACKGROUND, BACKGROUND_DARK } from '@/components/pitch-shape/heatPaint'
import { MEASURE_INFO, findRows, fmtMeasure, scalePos, unpackRead, type Dot, type FindMode, type MapData, type Read } from './mapData'
import ShapeReadout from './ShapeReadout'
import ShapeFinder, { type FinderCell } from './ShapeFinder'
import type { FinderPack } from './dashCharts'
import AreaBox from './AreaBox'
import AreaBuckets, { type Region } from './AreaBuckets'
import ShapeFilter, { PRESETS, type Span } from './ShapeFilter'
import ShapeMatches from './ShapeMatches'
import { critFromQuery, critToQuery, lineRange, passGrid, passShare, sortedValues, type Crit } from './filterMath'
import ShapeDial, { slotText, veloText, type DialView } from './ShapeDial'
import { DIAL_INFO, DIAL_MEASURES, changeScale, dialAt, dialGrid, dialLimits, dialPos, dialRate, dialScale, fmtDial, fmtDialDelta, inDial, type Dial, type DialMeasure } from './dialMap'

/** colour on this pitch's own scale (mapData.scaleOf): white at the league rate for the pitch, red better for the pitcher, blue worse */
const colourOf = (d: MapData, v: number | null) => (v == null ? null : heatRgbAt(scalePos(d.scale, v)))
const fmtVal = (d: MapData, v: number | null) => fmtMeasure(d.measure, v)
const valLabel = (d: MapData) => MEASURE_INFO[d.measure].label
const cntLabel = (d: MapData) => MEASURE_INFO[d.measure].count

type Props = {
  data: MapData; dots: Dot[]; sel: { hb: number; ivb: number }
  /** the dashboard address without hb, ivb and pitcher; the map adds its own */
  base: string
  focusId?: number | null
  label: string
  /** the server's exact numbers at the selected shape, every measure (the map samples sit on a 0.4 in lattice, so the readout uses these while the choice is the server's) */
  exactRead: Read
  /** "right-handers’ four-seams", for the readout sentence */
  pitchLabel: string
  /** the shape finder's rows (null hides it) and the arm angle / speed it opens on */
  finder: FinderPack | null
  finderDefaults: { slot: number | null; velo: number | null }
  /** the sample constant M behind R and the weighted gap that counts as "behind" / "ahead" (leadersData STATS for the measure) */
  gapRule: { M: number; level: number }
  /** the address's find= setting (the server draws the matching list in the right-hand column) */
  findInit: FindMode | null
}

/** Where the hover card sits: in the viewport (position: fixed), beside the pointer, flipped to the other side near the right or bottom edge so it is never cut off. */
function tipStyle(h: { cx: number; cy: number }): React.CSSProperties {
  const W = 220, vw = window.innerWidth, vh = window.innerHeight, s: React.CSSProperties = {}
  if (h.cx > vw - W - 28) s.right = Math.max(8, vw - h.cx + 14); else s.left = h.cx + 14
  if (h.cy > vh - 200) s.bottom = Math.max(8, vh - h.cy + 14); else s.top = Math.max(8, h.cy - 64)
  return s
}

export default function DashMap({ data, dots, sel, base, focusId = null, label, exactRead, pitchLabel, finder, finderDefaults, gapRule, findInit }: Props) {
  // the box that opens where the map is clicked, its radius, and the "results behind / ahead of their shape" finder
  const [area, setArea] = useState<{ hb: number; ivb: number } | null>(null)
  const [radius, setRadius] = useState(1.5)
  // "Draw an area": drag a box on the map; the right-hand column (#psd-area-slot) lists the pitchers inside it in three buckets (AreaBuckets)
  const [draw, setDraw] = useState(false)
  const [region, setRegion] = useState<Region | null>(null)
  const dragFrom = useRef<{ hb: number; ivb: number } | null>(null)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  // "Filter shapes by results": criteria on whiffs / CSW / ground balls / hard-hit / xwOBA on contact; the map fades shapes that fail, the right column lists who throws the rest
  const [filterOpen, setFilterOpen] = useState(false)
  const [crit, setCrit] = useState<Crit[]>([])
  const seeded = useRef(false)
  const regionRef = useRef<Region | null>(null)
  useEffect(() => { regionRef.current = region }, [region])
  useEffect(() => setSlot(document.getElementById('psd-area-slot')), [])
  const [find, setFindRaw] = useState<'off' | FindMode>(findInit ?? 'off')
  useEffect(() => setFindRaw(findInit ?? 'off'), [findInit])
  // the setting lives in the address, so the right-hand list (server) and the map labels (here) come from the same ranking
  const setFind = (f: 'off' | FindMode) => { setFindRaw(f); setArea(null); go({ find: f === 'off' ? '' : f }) }
  const foundList = useMemo(() => (find === 'off' ? [] : findRows(dots, find, gapRule.level)), [dots, find, gapRule.level])
  const rankOf = useMemo(() => new Map(foundList.map((d, i) => [d.id, i + 1])), [foundList])
  const THIN_R = 0.5
  const found = (d: Dot) => rankOf.has(d.id)
  const router = useRouter()
  const [pending, start] = useTransition()
  const cv = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [pick, setPick] = useState(sel)
  const [hover, setHover] = useState<{ hb: number; ivb: number; px: number; py: number; cx: number; cy: number; dot: Dot | null } | null>(null)
  // the last pointer position on screen, so the hover card can be recomputed when the page scrolls under a still mouse
  const ptr = useRef<{ x: number; y: number } | null>(null)
  const recalc = useRef<() => void>(() => {})
  const hovering = hover !== null
  useEffect(() => {
    if (!hovering) return
    let raf = 0
    const again = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => recalc.current()) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setHover(null) }
    window.addEventListener('scroll', again, true); window.addEventListener('resize', again); document.addEventListener('keydown', esc)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', again, true); window.removeEventListener('resize', again); document.removeEventListener('keydown', esc) }
  }, [hovering])
  const [cells, setCellsRaw] = useState<FinderCell[]>([])
  const setCells = useCallback((c: FinderCell[]) => setCellsRaw(c), [])
  const [finderOpen, setFinderOpen] = useState(false)
  const shownCells = finderOpen ? cells : []
  useEffect(() => setPick(sel), [sel])

  // ---- the arm angle + speed dial ----
  const limits = useMemo(() => (finder && finder.rows.length ? dialLimits(finder) : null), [finder])
  const fullDial = useMemo<Dial | null>(() => limits && limits.slots.length && limits.velos.length
    ? { slotLo: limits.slots[0].lo, slotHi: limits.slots[limits.slots.length - 1].lo, veloLo: limits.velos[0].lo, veloHi: limits.velos[limits.velos.length - 1].lo } : null, [limits])
  const [dialOn, setDialOn] = useState(false)
  const [dial, setDial] = useState<Dial | null>(null)
  const [dm, setDm] = useState<DialMeasure>('whiff')
  const [dv, setDv] = useState<DialView>('dial')
  // open on the address's dial if it has one, else on the chosen pitcher's bands, else everything
  useEffect(() => {
    if (!fullDial) return
    const q = new URLSearchParams(window.location.search)
    const pair = (k: string) => { const m = /^(\d+)-(\d+)$/.exec(q.get(k) ?? ''); return m ? [Number(m[1]), Number(m[2])] : null }
    const a = pair('arm'), v = pair('mph')
    if (a || v) {
      // the address reads in plain degrees and mph (arm=30-49&mph=94-97); snap each end to its band and keep it inside the dial's limits
      const sl = (x: number) => Math.min(fullDial.slotHi, Math.max(fullDial.slotLo, Math.floor(x / 10) * 10)), vl = (x: number) => Math.min(fullDial.veloHi, Math.max(fullDial.veloLo, Math.floor(x / 2) * 2))
      const d = { slotLo: a ? sl(a[0]) : fullDial.slotLo, slotHi: a ? sl(a[1]) : fullDial.slotHi, veloLo: v ? vl(v[0]) : fullDial.veloLo, veloHi: v ? vl(v[1]) : fullDial.veloHi }
      setDial({ slotLo: Math.min(d.slotLo, d.slotHi), slotHi: Math.max(d.slotLo, d.slotHi), veloLo: Math.min(d.veloLo, d.veloHi), veloHi: Math.max(d.veloLo, d.veloHi) })
      setDialOn(true)
    } else setDial(d => d ?? (finderDefaults.slot != null && finderDefaults.velo != null ? { slotLo: finderDefaults.slot, slotHi: finderDefaults.slot, veloLo: finderDefaults.velo, veloHi: finderDefaults.velo } : fullDial))
    const m = q.get('dm'); if ((DIAL_MEASURES as readonly string[]).includes(m ?? '')) setDm(m as DialMeasure)
    if (q.get('dv') === 'change') setDv('change')
  }, [fullDial]) // eslint-disable-line react-hooks/exhaustive-deps
  const armQ = (d: Dial) => `${d.slotLo}-${d.slotHi + 9}`, mphQ = (d: Dial) => `${d.veloLo}-${d.veloHi + 1}`
  const dialQuery = (): Record<string, string> => dialOn && dial ? { arm: armQ(dial), mph: mphQ(dial), dm, dv } : {}
  useEffect(() => {
    const u = new URL(window.location.href)
    for (const k of ['arm', 'mph', 'dm', 'dv']) u.searchParams.delete(k)
    if (dialOn && dial) { u.searchParams.set('arm', armQ(dial)); u.searchParams.set('mph', mphQ(dial)); u.searchParams.set('dm', dm); if (dv === 'change') u.searchParams.set('dv', dv) }
    window.history.replaceState(window.history.state, '', u.toString())
  }, [dialOn, dial, dm, dv])
  const lattice = useMemo(() => ({ x0: data.x0, y0: data.y0, step: data.step, n: data.n, w: data.w }), [data])
  const active = dialOn && !!finder && !!dial
  const allGrid = useMemo(() => (active && finder ? dialGrid(finder, null, lattice) : null), [active, finder, lattice])
  const dGrid = useMemo(() => (active && finder && dial ? dialGrid(finder, dial, lattice) : null), [active, finder, dial, lattice])
  const allRate = useMemo(() => (active && finder ? dialRate(finder, null, dm) : null), [active, finder, dm])
  const dRate = useMemo(() => (active && finder && dial ? dialRate(finder, dial, dm) : null), [active, finder, dial, dm])
  const dScale = useMemo(() => (allGrid && allRate?.v != null ? (dv === 'change' && dGrid ? changeScale(dGrid, allGrid, dm) : dialScale(allGrid, allRate.v, dm)) : null), [allGrid, dGrid, allRate, dm, dv])
  // the filter reads every arm angle and speed for its slider spans, and the dialled map (when the dial is on) for what passes
  const fullAll = useMemo(() => (filterOpen && finder ? allGrid ?? dialGrid(finder, null, lattice) : null), [filterOpen, finder, allGrid, lattice])
  const fGrid = active ? dGrid : fullAll
  const spans = useMemo(() => {
    if (!fullAll) return null
    const o = {} as Record<DialMeasure, Span>
    for (const k of DIAL_MEASURES) o[k] = lineRange(sortedValues(fullAll, k), k)
    return o
  }, [fullAll])
  const pass = useMemo(() => (filterOpen && fGrid && crit.length ? passGrid(fGrid, crit) : null), [filterOpen, fGrid, crit])
  const share = useMemo(() => (pass && fGrid ? passShare(fGrid, pass) : null), [pass, fGrid])
  const applyPreset = (ks: DialMeasure[]) => { if (spans) setCrit(ks.map(k => ({ k, v: spans[k].start }))) }
  // open on the address's lines (fl=), else on the first starting point
  useEffect(() => {
    const fl = critFromQuery(new URLSearchParams(window.location.search).get('fl'))
    if (fl.length) { setCrit(fl); setFilterOpen(true); seeded.current = true }
  }, [])
  useEffect(() => {
    if (filterOpen && spans && !seeded.current) { seeded.current = true; setCrit(PRESETS[0].ks.map(k => ({ k, v: spans[k].start }))) }
  }, [filterOpen, spans])
  useEffect(() => {
    const u = new URL(window.location.href)
    if (filterOpen && crit.length) u.searchParams.set('fl', critToQuery(crit)); else u.searchParams.delete('fl')
    window.history.replaceState(window.history.state, '', u.toString())
  }, [filterOpen, crit])
  const dialVal = (i: number): number | null => {
    if (!dGrid || !allGrid) return null
    const a = dialAt(dGrid, dm, i).v
    if (dv === 'dial' || a == null) return a
    const b = dialAt(allGrid, dm, i).v
    return b == null ? null : a - b
  }
  const dotIn = (d: Dot) => (find === 'off' || found(d)) && dotInDial(d) && dotPasses(d)
  const dotPasses = (d: Dot) => { if (!pass) return true; const i = indexAt(d.hb, d.ivb); return i != null && pass[i] === 1 }
  const dotInDial = (d: Dot) => !active || !dial || (d.slot != null && d.velo != null && inDial(dial, Math.floor(d.slot / 10) * 10, Math.floor(d.velo / 2) * 2))

  useEffect(() => {
    if (!cv.current) return
    // shapes that fail the filter are dimmed almost to the blank colour; the ones that pass keep their colour
    const bg = isLabDark() ? BACKGROUND_DARK : BACKGROUND
    const dim = (c: ArrayLike<number> | null, i: number) => (c && pass && !pass[i] ? [0, 1, 2].map(j => Math.round(c[j] * 0.15 + bg[j] * 0.85)) : c)
    if (active && dScale) paintBlocks(cv.current, data.n, i => { const v = dialVal(i); return dim(v == null ? null : heatRgbAt(dialPos(dScale, v)), i) })
    else paintBlocks(cv.current, data.n, i => dim(colourOf(data, data.val[i]), i))
  }, [data, active, dScale, dGrid, allGrid, pass]) // eslint-disable-line react-hooks/exhaustive-deps

  const span = (data.n - 1) * data.step
  const xMin = data.x0 - data.step / 2, xMax = data.x0 + span + data.step / 2, yMin = data.y0 - data.step / 2, yMax = data.y0 + span + data.step / 2
  const X = (hb: number) => ((hb - xMin) / (xMax - xMin)) * 100
  const Y = (ivb: number) => ((yMax - ivb) / (yMax - yMin)) * 100
  const ticks = useMemo(() => { const t: number[] = []; for (let v = Math.ceil(Math.min(xMin, yMin) / 5) * 5; v <= Math.max(xMax, yMax); v += 5) t.push(v); return t }, [xMin, xMax, yMin, yMax])
  const indexAt = (hb: number, ivb: number) => {
    const xx = Math.round((hb - data.x0) / data.step), yy = Math.round((ivb - data.y0) / data.step)
    return xx < 0 || yy < 0 || xx >= data.n || yy >= data.n ? null : yy * data.n + xx
  }
  const sampleAt = (hb: number, ivb: number) => {
    const i = indexAt(hb, ivb)
    return i == null ? null : { v: data.val[i], c: data.cnt[i] }
  }
  const readAt = (hb: number, ivb: number): Read | null => {
    const i = indexAt(hb, ivb)
    return i == null ? null : unpackRead(data.read, i)
  }
  /** pitchers whose average shape sits inside the ±w window around a spot, closest first */
  const inWindow = (hb: number, ivb: number) => dots.filter(d => dotIn(d) && Math.abs(d.hb - hb) <= data.w && Math.abs(d.ivb - ivb) <= data.w).sort((a, b) => Math.hypot(a.hb - hb, a.ivb - ivb) - Math.hypot(b.hb - hb, b.ivb - ivb))
  const visible = dots.filter(d => d.hb >= xMin && d.hb <= xMax && d.ivb >= yMin && d.ivb <= yMax)

  const toInches = (e: { clientX: number; clientY: number }) => {
    const r = (box.current as HTMLDivElement).getBoundingClientRect()
    const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height
    return { hb: xMin + fx * (xMax - xMin), ivb: yMax - fy * (yMax - yMin), px: e.clientX - r.left, py: e.clientY - r.top, w: r.width }
  }
  const nearDot = (px: number, py: number, w: number) => {
    let best: Dot | null = null, bd = 12
    for (const d of visible) { const dx = (X(d.hb) / 100) * w - px, dy = (Y(d.ivb) / 100) * w - py, dd = Math.hypot(dx, dy); if (dd < bd) { bd = dd; best = d } }
    return best
  }
  const recompute = () => {
    const el = box.current, q = ptr.current
    if (!el || !q || dragFrom.current || draw) return
    const r = el.getBoundingClientRect()
    if (q.x < r.left || q.x > r.right || q.y < r.top || q.y > r.bottom) { setHover(null); return }
    const p = toInches({ clientX: q.x, clientY: q.y })
    setHover({ hb: p.hb, ivb: p.ivb, px: p.px, py: p.py, cx: q.x, cy: q.y, dot: nearDot(p.px, p.py, p.w) })
  }
  useEffect(() => { recalc.current = recompute })   // the scroll handler above calls the latest copy, so it never reads a stale map
  const go = (q: Record<string, string>) => {
    const u = new URLSearchParams(base.split('?')[1] ?? '')
    for (const [k, v] of Object.entries({ ...dialQuery(), ...q })) { if (v === '') u.delete(k); else u.set(k, v) }
    start(() => router.push(`${base.split('?')[0]}?${u.toString()}`, { scroll: false }))
  }
  const choose = (hb: number, ivb: number) => {
    const p = { hb: Math.round(hb * 10) / 10, ivb: Math.round(ivb * 10) / 10 }
    setPick(p)
    go({ hb: String(p.hb), ivb: String(p.ivb) })
  }

  const clampIn = (p: { hb: number; ivb: number }) => ({ hb: Math.min(xMax, Math.max(xMin, p.hb)), ivb: Math.min(yMax, Math.max(yMin, p.ivb)) })
  const regionOf = (a: { hb: number; ivb: number }, b: { hb: number; ivb: number }): Region => ({ hb0: Math.min(a.hb, b.hb), hb1: Math.max(a.hb, b.hb), ivb0: Math.min(a.ivb, b.ivb), ivb1: Math.max(a.ivb, b.ivb) })
  const onDown = (e: React.PointerEvent) => {
    if (!draw || (e.pointerType === 'mouse' && e.button !== 0)) return
    const p = clampIn(toInches(e))
    dragFrom.current = p
    setRegion(regionOf(p, p)); setArea(null); setHover(null)
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
  }
  const onUp = () => {
    if (!dragFrom.current) return
    dragFrom.current = null
    // a tap or a sliver is not an area: keep it only if it is at least 1 in each way
    setRegion(r => (r && r.hb1 - r.hb0 >= 1 && r.ivb1 - r.ivb0 >= 1 ? r : null))
    // the results open at the top of the right-hand column: bring them into view if the page is scrolled past them
    setTimeout(() => { if (regionRef.current && regionRef.current.hb1 - regionRef.current.hb0 >= 1 && regionRef.current.ivb1 - regionRef.current.ivb0 >= 1) document.getElementById('psd-area-slot')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, 80)
  }
  const onMove = (e: React.PointerEvent) => {
    if (dragFrom.current) { setRegion(regionOf(dragFrom.current, clampIn(toInches(e)))); return }
    if (draw) return
    if (e.pointerType === 'touch') return
    const p = toInches(e)
    ptr.current = { x: e.clientX, y: e.clientY }
    setHover({ hb: p.hb, ivb: p.ivb, px: p.px, py: p.py, cx: e.clientX, cy: e.clientY, dot: nearDot(p.px, p.py, p.w) })
  }
  const onClick = (e: React.MouseEvent) => {
    if (draw) return   // while drawing, a drag makes the area; it never picks a shape
    const p = toInches(e), d = nearDot(p.px, p.py, p.w)
    // a click always opens the box of pitchers around the spot (in the crowded middle nearly every click lands on a dot); a pitcher opens from his row.
    // Only a click right on a dot's centre (within 5 px) still opens him directly.
    if (d && Math.hypot((X(d.hb) / 100) * p.w - p.px, (Y(d.ivb) / 100) * p.w - p.py) <= 5) go({ pitcher: String(d.id) })
    else { setArea({ hb: Math.round(p.hb * 10) / 10, ivb: Math.round(p.ivb * 10) / 10 }); choose(p.hb, p.ivb) }
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && region) { setRegion(null); return }
    const step = e.shiftKey ? 2 : 0.5
    const m: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }
    if (m[e.key]) { e.preventDefault(); setPick(p => ({ hb: Math.round((p.hb + m[e.key][0]) * 10) / 10, ivb: Math.round((p.ivb + m[e.key][1]) * 10) / 10 })) }
    else if (e.key === 'Enter') { e.preventDefault(); choose(pick.hb, pick.ivb) }
  }

  const hv = hover && !hover.dot ? sampleAt(hover.hb, hover.ivb) : null
  // the readout follows the pointer (desktop) or the chosen shape (a tap on a phone chooses); the chosen shape uses the server's exact window
  const hoverPos = hover && !hover.dot ? { hb: Math.round(hover.hb * 10) / 10, ivb: Math.round(hover.ivb * 10) / 10 } : null
  const rdPos = hoverPos ?? pick
  const rd = hoverPos ? readAt(hoverPos.hb, hoverPos.ivb) : pick.hb === sel.hb && pick.ivb === sel.ivb ? exactRead : readAt(pick.hb, pick.ivb)
  const dotColour = (d: Dot) => (d.gap == null || d.small ? C.stone : d.gap >= 0 ? C.orange : C.blue)
  const focus = focusId != null ? dots.find(d => d.id === focusId) ?? null : null
  // left end of the ramp (blue) is worse for the pitcher: for lower-is-better measures that is the HIGH number
  const keyTicks = active && dScale
    ? [-1, -0.5, 0, 0.5, 1].map(k => { const v = dScale.mid + k * dScale.dir * dScale.half; return dv === 'change' ? (Math.abs(v) < 1e-9 ? '0' : fmtDialDelta(dm, v).replace(' pts', '')) : fmtDial(dm, v) })
    : [-1, -0.5, 0, 0.5, 1].map(k => fmtVal(data, data.scale.mid + k * data.scale.dir * data.scale.half))
  // the dial at the readout's spot: the dialled number, every arm angle's number, and the samples
  const dialRead = (hb: number, ivb: number) => {
    const i = indexAt(hb, ivb)
    if (i == null || !dGrid || !allGrid) return null
    return { rows: DIAL_MEASURES.map(k => ({ k, a: dialAt(dGrid, k, i), b: dialAt(allGrid, k, i) })), n: dialAt(dGrid, 'csw', i).n }
  }
  const nDots = active ? dots.filter(dotIn).length : dots.length

  return (
    <div className="dm" aria-busy={pending}>
      <div className="dm-find" role="group" aria-label="Which pitchers the map shows">
        <span>Show</span>
        <button type="button" className={find === 'off' ? 'on' : ''} aria-pressed={find === 'off'} onClick={() => setFind('off')}>Every pitcher</button>
        <button type="button" className={find === 'behind' ? 'on' : ''} aria-pressed={find === 'behind'} onClick={() => setFind('behind')}>Results behind their shape</button>
        <button type="button" className={find === 'ahead' ? 'on' : ''} aria-pressed={find === 'ahead'} onClick={() => setFind('ahead')}>Results ahead of their shape</button>
        <button type="button" className={`dm-draw${draw ? ' on' : ''}`} aria-pressed={draw} onClick={() => { setDraw(d => !d); setArea(null); if (draw) setRegion(null) }}>{draw ? 'Drawing: drag on the map' : 'Draw an area'}</button>
      </div>
      {limits && dial && (
        <details className="sd-wrap" open={dialOn} onToggle={e => setDialOn((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>Dial in an arm angle and a speed <span>see how the map changes</span></summary>
          <ShapeDial limits={limits} dial={dial} measure={dm} view={dv} onDial={setDial} onMeasure={setDm} onView={setDv} onReset={() => fullDial && setDial(fullDial)}
            preset={finderDefaults.slot != null && finderDefaults.velo != null ? { slot: finderDefaults.slot, velo: finderDefaults.velo, label: `This pitcher's band (${finderDefaults.slot}–${finderDefaults.slot + 9}°, ${finderDefaults.velo}–${(finderDefaults.velo + 1.9).toFixed(1)} mph)` } : null} />
          {active && dRate && allRate && (
            <p className="sd-sum">
              <b>{slotText(dial)} · {veloText(dial)}</b>: {(dGrid?.pitches ?? 0).toLocaleString('en-US')} of {(limits.total).toLocaleString('en-US')} league {pitchLabel} ({limits.total ? Math.round((100 * (dGrid?.pitches ?? 0)) / limits.total) : 0}%), {nDots} pitchers on this season's board.
              {' '}{DIAL_INFO[dm].label.replace(/^[a-wyz]/, c => c.toUpperCase())}: <b>{fmtDial(dm, dRate.v)}</b> ({Math.round(dRate.n).toLocaleString('en-US')} {DIAL_INFO[dm].count}) against {fmtDial(dm, allRate.v)} at every arm angle and speed.
              {dv === 'change' ? ' The map shows the difference at each shape: red where this arm angle and speed did better for the pitcher than every arm angle at the same shape, blue where worse.' : ' Colours hold the scale of every arm angle and speed, so they compare directly with the full map.'}
            </p>
          )}
        </details>
      )}
      {finder && finder.rows.length > 0 && (
        <details className="sd-wrap" open={filterOpen} onToggle={e => setFilterOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>Filter shapes by results <span>find shapes that miss bats and allow soft contact</span></summary>
          {filterOpen && (spans
            ? <ShapeFilter crit={crit} spans={spans} onChange={setCrit} onPreset={applyPreset}
                summary={crit.length > 0 && share && pass ? <p className="sd-sum" style={{ padding: '12px 0 0' }}><b>{(100 * share.share).toFixed(share.share < 0.1 ? 1 : 0)}%</b> of league {pitchLabel} have a shape that passes{active ? ` inside the dial (${slotText(dial as Dial)}, ${veloText(dial as Dial)})` : ''}; {dots.filter(dotIn).length} of {dots.length} pitchers on this season’s board throw one. Dimmed map spots fail at least one line. Shapes are pooled and smoothed as the map is; a spot under a measure’s sample gate fails.</p>
                  : <p className="sd-sum" style={{ padding: '12px 0 0' }}>Choose a measure and a line. Shapes that miss it are dimmed on the map.</p>} />
            : <p className="sd-sum">Loading the shapes…</p>)}
        </details>
      )}
      <div className="dm-frame">
        <div className="dm-ylab" aria-hidden>Ride, in ↑</div>
        <div className="dm-plot">
          <div ref={box} className={`dm-box${draw ? ' drawing' : ''}`} tabIndex={0} role="application" aria-label={`${label}. Arrow keys move the selected shape by half an inch (shift: 2 in), Enter shows it.`}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => { ptr.current = null; setHover(null) }} onClick={onClick} onKeyDown={onKey} style={{ cursor: hover?.dot && !draw ? 'pointer' : 'crosshair', opacity: pending ? 0.75 : 1 }}>
            <canvas ref={cv} aria-hidden className="dm-canvas" />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="dm-svg">
              {ticks.filter(t => t > xMin && t < xMax).map(t => <line key={`x${t}`} x1={X(t)} x2={X(t)} y1={0} y2={100} stroke={t === 0 ? C.ink : C.card} strokeOpacity={t === 0 ? 0.5 : 0.55} strokeWidth={t === 0 ? 1.25 : 1} strokeDasharray={t === 0 ? '4 3' : undefined} vectorEffect="non-scaling-stroke" />)}
              {ticks.filter(t => t > yMin && t < yMax).map(t => <line key={`y${t}`} y1={Y(t)} y2={Y(t)} x1={0} x2={100} stroke={t === 0 ? C.ink : C.card} strokeOpacity={t === 0 ? 0.5 : 0.55} strokeWidth={t === 0 ? 1.25 : 1} strokeDasharray={t === 0 ? '4 3' : undefined} vectorEffect="non-scaling-stroke" />)}
              {shownCells.map(c => <rect key={`${c.hb}|${c.ivb}`} x={X(c.hb - c.half)} y={Y(c.ivb + c.half)} width={X(c.hb + c.half) - X(c.hb - c.half)} height={Y(c.ivb - c.half) - Y(c.ivb + c.half)} fill="none" stroke={C.ink} strokeWidth={c.rank === 1 ? 2.5 : 1.5} vectorEffect="non-scaling-stroke" />)}
              {area && <rect x={X(area.hb - radius)} y={Y(area.ivb + radius)} width={X(area.hb + radius) - X(area.hb - radius)} height={Y(area.ivb - radius) - Y(area.ivb + radius)} fill={C.ink} fillOpacity={0.06} stroke={C.ink} strokeWidth={2} strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />}
              {region && <rect x={X(region.hb0)} y={Y(region.ivb1)} width={X(region.hb1) - X(region.hb0)} height={Y(region.ivb0) - Y(region.ivb1)} fill={C.orange} fillOpacity={0.1} stroke={C.orangeText} strokeWidth={2} strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />}
              {focus && focus.sdHb != null && focus.sdIvb != null && <ellipse cx={X(focus.hb)} cy={Y(focus.ivb)} rx={(focus.sdHb / (xMax - xMin)) * 100} ry={(focus.sdIvb / (yMax - yMin)) * 100} fill="none" stroke={C.ink} strokeWidth={1.5} strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />}
            </svg>
            {visible.map(d => (
              <span key={d.id} className={`dm-dot${d.id === focusId ? ' on' : ''}${hover?.dot?.id === d.id ? ' hot' : ''}${dotIn(d) ? '' : ' out'}${find !== 'off' && found(d) ? ' found' : ''}`} style={{ left: `${X(d.hb)}%`, top: `${Y(d.ivb)}%`, background: dotColour(d) }} />
            ))}
            {find !== 'off' && (() => {
              // the same 15 the right-hand list shows, by rank: number + surname beside the dot; where that label would cover one already drawn, the number alone sits on the dot
              const LABELS = 15, placed: { x: number; y: number }[] = [], out: React.ReactNode[] = []
              for (const d of foundList.slice(0, LABELS)) {
                if (!dotInDial(d) || d.hb < xMin || d.hb > xMax || d.ivb < yMin || d.ivb > yMax) continue
                const x = X(d.hb), y = Y(d.ivb), r = rankOf.get(d.id) as number
                const clash = placed.some(p => Math.abs(p.x - x) < 16 && Math.abs(p.y - y) < 4.5)
                if (clash) { out.push(<span key={`lab${d.id}`} className={`dm-lab ${find} only`} style={{ left: `${x}%`, top: `${y}%` }}><b>{r}</b></span>); continue }
                placed.push({ x, y })
                out.push(<span key={`lab${d.id}`} className={`dm-lab ${find}${x > 72 ? ' left' : ''}`} style={{ left: `${x}%`, top: `${y}%` }}><b>{r}</b>{d.name.split(' ').slice(-1)[0]}</span>)
              }
              return out
            })()}
            {shownCells.map(c => <span key={`r${c.rank}`} className="dm-rank" style={{ left: `${X(c.hb - c.half)}%`, top: `${Y(c.ivb + c.half)}%` }}>{c.rank}</span>)}
            <span className="dm-cross" style={{ left: `${X(pick.hb)}%`, top: `${Y(pick.ivb)}%` }} />
            {hover && typeof document !== 'undefined' && createPortal(
              <div className="dm-tip" role="tooltip" style={tipStyle(hover)}>
                {hover.dot ? (
                  <><b>{hover.dot.name}</b> <small>{hover.dot.team}</small><br />
                    {hover.dot.gap == null ? 'too few to compare' : `${hover.dot.gap >= 0 ? 'better' : 'worse'} than his shape by ${data.measure === 'whiff' ? `${Math.abs(100 * hover.dot.gap).toFixed(1)} pts of whiffs` : data.measure === 'runs' ? `${Math.abs(hover.dot.gap).toFixed(2)} runs per 100` : `${Math.abs(hover.dot.gap).toFixed(3).replace(/^0/, '')} ${MEASURE_INFO[data.measure].tab}`}`}
                    <br /><small>{hover.dot.n.toLocaleString('en-US')} {cntLabel(data)}{hover.dot.small ? ' · small sample' : ''} · click his dot to open him, or near it to list everyone here</small></>
                ) : active ? (() => {
                  const i = indexAt(hover.hb, hover.ivb), a = i == null || !dGrid ? null : dialAt(dGrid, dm, i), b = i == null || !allGrid ? null : dialAt(allGrid, dm, i)
                  return <><b>{fmtDial(dm, a?.v)}</b> <small>{DIAL_INFO[dm].label}, {slotText(dial as Dial)} · {veloText(dial as Dial)}</small><br />
                    <small>every arm angle and speed: {fmtDial(dm, b?.v)}{a?.v != null && b?.v != null ? ` · change ${fmtDialDelta(dm, a.v - b.v)}` : ''}</small><br />
                    <small>{hover.ivb.toFixed(1)} in ride · {hover.hb.toFixed(1)} in run · {(a?.n ?? 0).toLocaleString('en-US')} {DIAL_INFO[dm].count}{a?.v == null ? ` (under ${DIAL_INFO[dm].gate})` : ''}</small></>
                })() : (
                  <><b>{fmtVal(data, hv?.v ?? null)}</b> <small>{valLabel(data)}</small><br />
                    <small>{hover.ivb.toFixed(1)} in ride · {hover.hb.toFixed(1)} in run · {(hv?.c ?? 0).toLocaleString('en-US')} {cntLabel(data)}{hv?.v == null ? ` (${MEASURE_INFO[data.measure].gate})` : ''}</small><br /><small>click to choose this shape and list the pitchers around it</small></>
                )}
              </div>, document.body)}
          </div>
          <div className="dm-xt" aria-hidden>{ticks.filter(t => t >= xMin && t <= xMax).map(t => <span key={t} style={{ left: `${X(t)}%` }}>{t}</span>)}</div>
          <div className="dm-yt" aria-hidden>{ticks.filter(t => t >= yMin && t <= yMax).map(t => <span key={t} style={{ top: `${Y(t)}%` }}>{t}</span>)}</div>
          <div className="dm-xlab" aria-hidden><span>← glove side</span><span>Run, in</span><span>arm side →</span></div>
        </div>
      </div>
      {filterOpen && pass && share && crit.length > 0 && (() => {
        const card = <ShapeMatches crit={crit} rows={dots.filter(d => dotInDial(d) && dotPasses(d))} measure={data.measure} M={gapRule.M} thin={THIN_R} share={share.share} pitchLabel={pitchLabel}
          dialNote={active ? `, inside the dial (${slotText(dial as Dial)}, ${veloText(dial as Dial)})` : ''} onPitcher={id => go({ pitcher: String(id) })} onClear={() => setCrit([])} />
        return slot ? createPortal(card, slot) : card
      })()}
      {region && (() => {
        const inside = dots.filter(d => dotInDial(d) && d.hb >= region.hb0 && d.hb <= region.hb1 && d.ivb >= region.ivb0 && d.ivb <= region.ivb1)
        const card = <AreaBuckets region={region} rows={inside} measure={data.measure} M={gapRule.M} level={gapRule.level} thin={THIN_R} pitchLabel={pitchLabel}
          filterNote={active ? `, inside the dial (${slotText(dial as Dial)}, ${veloText(dial as Dial)})` : ''} onPitcher={id => go({ pitcher: String(id) })} onClear={() => setRegion(null)} />
        // on the right of the map when the page has the slot (the league dashboard); under the map otherwise (a pitcher's screen)
        return slot ? createPortal(card, slot) : card
      })()}
      {area && (() => {
        const rows = dots.filter(d => dotInDial(d) && Math.abs(d.hb - area.hb) <= radius && Math.abs(d.ivb - area.ivb) <= radius).map(d => ({ ...d, d: Math.hypot(d.hb - area.hb, d.ivb - area.ivb) }))
        return <AreaBox mode="area" rows={rows} measure={data.measure} M={gapRule.M} thin={THIN_R} radius={radius} onRadius={setRadius}
          title={`Pitchers within ±${radius} in of ${area.ivb.toFixed(1)} in ride · ${area.hb.toFixed(1)} in run`}
          sub={`${rows.length} on this season's board${active ? `, inside the dial (${slotText(dial as Dial)}, ${veloText(dial as Dial)})` : ''} · ${MEASURE_INFO[data.measure].label}`}
          at={null} onPitcher={id => go({ pitcher: String(id) })} onClose={() => setArea(null)} />
      })()}
      {active && (() => {
        const r = dialRead(rdPos.hb, rdPos.ivb)
        if (!r) return null
        return (
          <div className="sd-read" aria-live="polite">
            <p><span className="sd-kick">{hoverPos ? 'Under the pointer' : 'Chosen shape'}, dialled</span>
              Near <b>{rdPos.ivb.toFixed(1)} in ride · {rdPos.hb.toFixed(1)} in run</b> (Gaussian, σ = {Math.max(1, data.w)} in), league {pitchLabel} from <b>{slotText(dial as Dial)}</b> at <b>{veloText(dial as Dial)}</b>:{' '}
              {r.rows.map((x, j) => <span key={x.k}>{j ? ' · ' : ''}<b>{fmtDial(x.k, x.a.v)}</b> {DIAL_INFO[x.k].word}{x.a.v != null && x.b.v != null ? <small> ({fmtDialDelta(x.k, x.a.v - x.b.v)} vs every arm angle)</small> : ''}</span>)}.
            </p>
            <p className="psd-note">Samples behind them: {r.rows.map(x => `${x.a.n.toLocaleString('en-US')} ${DIAL_INFO[x.k].count}`).filter((t, i, all) => all.indexOf(t) === i).join(' · ')}. A dash means under that measure's minimum. AVG, SLG, wOBA and runs saved aren't stored by arm angle and speed yet, so the dial shows the measures above; close the dial for those.</p>
          </div>
        )
      })()}
      {rd ? <ShapeReadout r={rd} league={data.league} hb={rdPos.hb} ivb={rdPos.ivb} w={data.w} pitchLabel={pitchLabel} measure={data.measure}
        pitchers={inWindow(rdPos.hb, rdPos.ivb)} mode={hoverPos ? 'hover' : 'chosen'} pending={pending} onPitcher={id => go({ pitcher: String(id) })} />
        : <p className="psd-note">That spot is off the map. Nothing is estimated in its place.</p>}
      <div className="dm-key">
        <span className="dm-ramp" style={{ background: HEAT_GRADIENT_CSS }} />
        <span className="dm-ticks">{keyTicks.map(t => <i key={t}>{t}</i>)}</span>
        {active ? <span>{dv === 'change' ? `Change in ${DIAL_INFO[dm].label}${dm === 'xwcon' ? '' : ' (points)'} against every arm angle and speed at the same shape: white = no change` : `${DIAL_INFO[dm].label} for ${slotText(dial as Dial)} at ${veloText(dial as Dial)}, on the scale of every arm angle and speed: white = ${fmtDial(dm, allRate?.v)}`}; <b>red = better for the pitcher</b>, blue = worse{DIAL_INFO[dm].lowerBetter ? ' (lower is better here)' : ''} · blank: under {DIAL_INFO[dm].gate} {DIAL_INFO[dm].count} (weighted) · faded dots: pitchers outside the dial · source: pitch_shape_bins, lefties mirrored</span> : <span>{valLabel(data)}, scaled to this pitch: white = its league {data.measure === 'runs' ? 'level (0.00)' : `rate (${fmtVal(data, data.scale.mid)})`}; <b>red = better for the pitcher</b>, blue = worse{MEASURE_INFO[data.measure].lowerBetter ? ' (lower is better here, so red is the low numbers)' : ''} · blank: {MEASURE_INFO[data.measure].gate} · lefties mirrored</span>}
        <span className="dm-dots"><i style={{ background: C.orange }} />better than his shape <i style={{ background: C.blue }} />worse <i style={{ background: C.stone }} />small sample</span>
      </div>
      {finder && finder.rows.length > 0 && (
        <details className="psd-sfwrap" id="finder" onToggle={e => setFinderOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>Find a shape for an arm angle and a speed</summary>
          <ShapeFinder pack={finder} defaults={finderDefaults} onCells={setCells} onChoose={choose} />
        </details>
      )}
    </div>
  )
}
