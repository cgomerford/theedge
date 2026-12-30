'use client'

// src/components/lab-profile/SimilarFluidMap.tsx
//
// Dynamic fluid similarity network modeled on H2H's FacedNetwork & H2HClusters:
//   - Subject pitcher's ESPN headshot sits at the center (5px orange ring).
//   - Comp pitchers' ESPN circular headshots orbit or smoothly regroup into soft cluster bubbles
//     ("Orbit", "Archetype", "Pillar") with a 520ms rAF out-quart tween and collision-free relax().
//   - Switch lens between "Pitch shape" (works for MLB + MiLB) and "Result profile" (K%, GB%,
//     Whiff%, Chase%, BB%, Hard-Hit%).
//   - Tap any face to highlight and morph the paired Spider Wheel + DNA cards.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import { espnHeadshotUrl } from '@/lib/espn-headshot'
import type { PitcherArchetype, SpiderProfile } from '@/lib/similar-pitchers/profiles'

export type FluidCompNode = {
  id: number
  rank: number
  name: string
  team: string | null
  score: number
  archetype: PitcherArchetype
  pillar: 'Shape' | 'Delivery' | 'Mix' | 'Location'
  profile: SpiderProfile | null
}

type GroupMode = 'orbit' | 'archetype' | 'pillar'
type Pt = { x: number; y: number }
type Hub = Pt & { key: string; label: string; color: string; count: number }
type Box = { x: number; y: number; w: number; h: number; dy: number }

const U = 1000
const CX = 500
const CY = 500
const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i
const lastOf = (n: string) => {
  const w = n.split(' ').filter(Boolean)
  while (w.length > 1 && SUFFIX.test(w[w.length - 1])) w.pop()
  return w[w.length - 1] ?? n
}
const initialsOf = (n: string) => {
  const w = n.split(' ').filter(x => x && !SUFFIX.test(x))
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase()
}

const ARCH_COLOR: Record<PitcherArchetype, string> = {
  Strikeout: '#FF5722',
  'Ground-ball': '#1D9E75',
  'Bat-misser': '#2F6DB5',
  Command: '#8A6B38',
  Balanced: '#7B7266',
}

const PILLAR_COLOR: Record<FluidCompNode['pillar'], string> = {
  Shape: '#FF5722',
  Delivery: '#2F6DB5',
  Mix: '#1D9E75',
  Location: '#8A6B38',
}

function EspnFace({ id, size }: { id: number; size: number }) {
  const src = espnHeadshotUrl(id)
  if (!src) return null
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      key={id}
      src={src}
      alt=""
      width={size}
      height={size}
      onError={e => {
        e.currentTarget.style.display = 'none'
      }}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        borderRadius: '50%',
        objectFit: 'cover',
        objectPosition: 'top',
        background: C.card,
        display: 'block',
      }}
    />
  )
}

function relax(items: (Box & { id: number })[], obstacles: Box[]) {
  const home = items.map(b => ({ x: b.x, y: b.y }))
  const GAP = 10
  const sep = (a: Box, b: Box) => {
    const dx = b.x - a.x
    const dy = b.y + b.dy - (a.y + a.dy)
    const ox = (a.w + b.w) / 2 + GAP - Math.abs(dx)
    const oy = (a.h + b.h) / 2 + GAP - Math.abs(dy)
    if (ox <= 0 || oy <= 0) return null
    return ox < oy ? { x: (dx >= 0 ? 1 : -1) * ox, y: 0 } : { x: 0, y: (dy >= 0 ? 1 : -1) * oy }
  }
  for (let it = 0; it < 360; it++) {
    let moved = false
    for (let i = 0; i < items.length; i++) {
      const a = items[i]
      for (let j = i + 1; j < items.length; j++) {
        const v = sep(a, items[j])
        if (!v) continue
        moved = true
        a.x -= v.x / 2
        a.y -= v.y / 2
        items[j].x += v.x / 2
        items[j].y += v.y / 2
      }
      for (const o of obstacles) {
        const v = sep(o, a)
        if (v) {
          moved = true
          a.x += v.x
          a.y += v.y
        }
      }
    }
    for (let i = 0; i < items.length; i++) {
      const a = items[i]
      if (it < 240) {
        const k = 0.03 * (1 - it / 240)
        a.x += (home[i].x - a.x) * k
        a.y += (home[i].y - a.y) * k
      }
      a.x = Math.min(U - a.w / 2 - 14, Math.max(a.w / 2 + 14, a.x))
      a.y = Math.min(U - a.h / 2 - a.dy - 14, Math.max(a.h / 2 - a.dy + 14, a.y))
    }
    if (!moved && it > 20) break
  }
}

export default function SimilarFluidMap({
  subjectId,
  subjectName,
  subjectSub,
  nodes,
  selectedId,
  onSelect,
  lens,
  canOutcomeLens,
  onChangeLens,
}: {
  subjectId: number
  subjectName: string
  subjectSub: string
  nodes: FluidCompNode[]
  selectedId: number | null
  onSelect: (id: number) => void
  lens: 'shape' | 'outcome'
  canOutcomeLens: boolean
  onChangeLens: (l: 'shape' | 'outcome') => void
}) {
  const [groupMode, setGroupMode] = useState<GroupMode>('orbit')
  const boxRef = useRef<HTMLDivElement>(null)
  const [boxW, setBoxW] = useState(640)

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(es => {
      const w = Math.round(es[0].contentRect.width)
      if (w > 0) setBoxW(w)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const phone = boxW < 460
  const kpx = U / Math.max(300, boxW)
  const meU = phone ? 180 : 148
  const maxScore = Math.max(1, ...nodes.map(n => n.score))
  const minScore = Math.min(...nodes.map(n => n.score), maxScore - 10)
  const span = Math.max(8, maxScore - minScore)

  const faceU = (score: number, rank: number) => {
    const t = Math.max(0, Math.min(1, (score - minScore) / span))
    const base = rank === 1 ? 116 : 84 + 28 * t
    return base * (phone ? 1.12 : 1)
  }

  const layout = useMemo(() => {
    const target = new Map<number, Pt & { hub: Hub | null; color: string }>()
    const hubs: Hub[] = []

    if (groupMode === 'orbit') {
      nodes.forEach((n, i) => {
        const ang = -Math.PI / 2 + (i / Math.max(1, nodes.length)) * Math.PI * 2
        const norm = Math.max(0, Math.min(1, (maxScore - n.score) / span))
        const r = 215 + norm * 195
        target.set(n.id, {
          x: CX + r * Math.cos(ang),
          y: CY + r * Math.sin(ang),
          hub: null,
          color: ARCH_COLOR[n.archetype],
        })
      })
    } else {
      const grouped = new Map<string, { label: string; color: string; list: FluidCompNode[] }>()
      for (const n of nodes) {
        const key = groupMode === 'archetype' ? n.archetype : n.pillar
        const color = groupMode === 'archetype' ? ARCH_COLOR[n.archetype] : PILLAR_COLOR[n.pillar]
        if (!grouped.has(key)) grouped.set(key, { label: key, color, list: [] })
        grouped.get(key)!.list.push(n)
      }
      const groups = [...grouped.entries()].sort((a, b) => b[1].list.length - a[1].list.length)
      const GAP = 1.4
      const slots = nodes.length + groups.length * GAP
      let at = 0
      for (const [key, g] of groups) {
        const a0 = at + GAP / 2
        const a1 = a0 + g.list.length
        const ang = (s: number) => -Math.PI / 2 + (s / slots) * Math.PI * 2
        const mid = ang((a0 + a1) / 2)
        const hub: Hub = {
          key,
          label: g.label,
          color: g.color,
          count: g.list.length,
          x: CX + 225 * Math.cos(mid),
          y: CY + 225 * Math.sin(mid),
        }
        hubs.push(hub)
        g.list.forEach((n, idx) => {
          const a = ang(a0 + idx + 0.5)
          const r = idx % 2 === 0 ? 390 : 435
          target.set(n.id, { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a), hub, color: g.color })
        })
        at = a1 + GAP / 2
      }
    }

    const labH = 22 * kpx
    const meBox: Box = { x: CX, y: CY, w: meU + 16, h: meU + labH, dy: labH / 2 }
    const hubBoxes = hubs.map((h, i) => ({
      id: i,
      x: h.x,
      y: h.y,
      w: Math.max(86, h.label.length * 8 + 26) * kpx,
      h: 40 * kpx,
      dy: 0,
    }))
    relax(hubBoxes, [meBox])
    hubBoxes.forEach((b, i) => {
      hubs[i].x = b.x
      hubs[i].y = b.y
    })

    const faceBoxes = nodes.map(n => {
      const t = target.get(n.id)!
      const f = faceU(n.score, n.rank)
      const lw = (lastOf(n.name).length * 7.2 + 34) * kpx
      return { id: n.id, x: t.x, y: t.y, w: Math.max(f, lw), h: f + labH, dy: labH / 2 }
    })
    relax(faceBoxes, [meBox, ...hubBoxes])
    for (const b of faceBoxes) {
      const t = target.get(b.id)!
      t.x = b.x
      t.y = b.y
    }

    return { target, hubs }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, groupMode, boxW])

  // Fluid rAF tween (identical technique to H2H FacedNetwork)
  const curRef = useRef(new Map<string, { x: number; y: number; f: number }>())
  const firstRef = useRef(true)
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box) return
    const cur = curRef.current
    const first = firstRef.current
    firstRef.current = false
    const el = new Map<string, HTMLElement | SVGElement>()
    box.querySelectorAll<HTMLElement | SVGElement>('[data-k]').forEach(e => el.set(e.dataset.k!, e))

    const hubs = layout.hubs.map(h => {
      const c = cur.get(`h${h.key}`)
      return { key: h.key, tx: h.x, ty: h.y, fx: c?.x ?? CX, fy: c?.y ?? CY, enter: !c }
    })
    const hubAt = new Map(hubs.map(h => [h.key, h]))
    const faces = nodes.map((n, i) => {
      const t = layout.target.get(n.id)!
      const c = cur.get(`n${n.id}`)
      const hub = t.hub ? hubAt.get(t.hub.key) ?? null : null
      const tf = faceU(n.score, n.rank)
      return {
        id: n.id,
        hub,
        tx: t.x,
        ty: t.y,
        tf,
        fx: c?.x ?? hub?.fx ?? CX,
        fy: c?.y ?? hub?.fy ?? CY,
        ff: c?.f ?? tf * 0.4,
        enter: !c,
        delay: first ? Math.min(i * 22, 220) : 0,
      }
    })
    cur.clear()

    const settle = () => {
      for (const h of hubs) cur.set(`h${h.key}`, { x: h.tx, y: h.ty, f: 0 })
      for (const f of faces) cur.set(`n${f.id}`, { x: f.tx, y: f.ty, f: f.tf })
      el.forEach(e => {
        if (e instanceof HTMLElement) {
          e.style.transform = ''
          e.style.opacity = ''
        }
      })
    }

    const far = Math.max(
      0,
      ...faces.map(f => Math.hypot(f.tx - f.fx, f.ty - f.fy)),
      ...hubs.map(h => Math.hypot(h.tx - h.fx, h.ty - h.fy)),
    )
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || far < 0.5) {
      settle()
      return
    }

    const dur = far > 120 ? 540 : 380
    const ease = (p: number) => 1 - (1 - p) ** 4
    const lerp = (a: number, b: number, e: number) => a + (b - a) * e
    const t0 = performance.now()
    const end = dur + Math.max(0, ...faces.map(f => f.delay))
    let raf = 0

    const frame = (now: number) => {
      const hp = new Map<string, Pt>()
      for (const h of hubs) {
        const p = Math.min(1, (now - t0) / dur)
        const e = ease(p)
        const x = lerp(h.fx, h.tx, e)
        const y = lerp(h.fy, h.ty, e)
        hp.set(h.key, { x, y })
        cur.set(`h${h.key}`, { x, y, f: 0 })
        const dom = el.get(`h${h.key}`) as HTMLElement | undefined
        if (dom) {
          dom.style.transform = `translate(-50%,-50%) translate(${(x - h.tx) / kpx}px,${(y - h.ty) / kpx}px)`
          if (h.enter) dom.style.opacity = String(Math.min(1, p * 2))
        }
        el.get(`hp${h.key}`)?.setAttribute(
          'd',
          `M${CX},${CY} Q${(CX + x) / 2 + (y - CY) * 0.14},${(CY + y) / 2 - (x - CX) * 0.14} ${x},${y}`,
        )
      }
      for (const f of faces) {
        const p = Math.min(1, Math.max(0, (now - t0 - f.delay) / dur))
        const e = ease(p)
        const x = lerp(f.fx, f.tx, e)
        const y = lerp(f.fy, f.ty, e)
        const sz = lerp(f.ff, f.tf, e)
        cur.set(`n${f.id}`, { x, y, f: sz })
        const dom = el.get(`n${f.id}`) as HTMLElement | undefined
        if (dom) {
          dom.style.transform = `translate(-50%,-50%) translate(${(x - f.tx) / kpx}px,${(y - f.ty) / kpx}px) scale(${sz / f.tf})`
          if (f.enter) dom.style.opacity = String(Math.min(1, p * 2.2))
        }
        const ln = el.get(`l${f.id}`)
        const from = (f.hub && hp.get(f.hub.key)) || { x: CX, y: CY }
        if (ln) {
          ln.setAttribute('x1', String(from.x))
          ln.setAttribute('y1', String(from.y))
          ln.setAttribute('x2', String(x))
          ln.setAttribute('y2', String(y))
          if (f.enter) (ln as SVGElement).style.opacity = String(Math.min(1, p * 2))
        }
      }
      if (now - t0 < end) raf = requestAnimationFrame(frame)
      else {
        settle()
        el.forEach(e => {
          if (e instanceof SVGElement) e.style.opacity = ''
        })
      }
    }
    frame(t0)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout])

  const pctPos = (v: number) => `${(v / U) * 100}%`

  return (
    <div className="sfm" style={{ fontFamily: SANS }}>
      <style>{SFM_CSS}</style>
      <div className="sfm-tools">
        {canOutcomeLens && (
          <div className="sfm-seg" role="group" aria-label="Match lens">
            <span>Match</span>
            <button type="button" aria-pressed={lens === 'shape'} onClick={() => onChangeLens('shape')}>
              Pitch shape
            </button>
            <button type="button" aria-pressed={lens === 'outcome'} onClick={() => onChangeLens('outcome')}>
              Result profile
            </button>
          </div>
        )}
        <div className="sfm-seg" role="group" aria-label="Group map by">
          <span>Layout</span>
          <button type="button" aria-pressed={groupMode === 'orbit'} onClick={() => setGroupMode('orbit')}>
            Orbit
          </button>
          <button type="button" aria-pressed={groupMode === 'archetype'} onClick={() => setGroupMode('archetype')}>
            Archetype
          </button>
          {lens === 'shape' && (
            <button type="button" aria-pressed={groupMode === 'pillar'} onClick={() => setGroupMode('pillar')}>
              Pillar
            </button>
          )}
        </div>
      </div>

      <div className="sfm-stage" ref={boxRef}>
        <svg viewBox={`0 0 ${U} ${U}`} className="sfm-svg" aria-hidden>
          {groupMode === 'orbit' &&
            [220, 320, 420].map(r => (
              <circle key={r} cx={CX} cy={CY} r={r} fill="none" stroke={C.line} strokeWidth={1.6} strokeDasharray="5 6" />
            ))}
          {layout.hubs.map(h => (
            <path
              key={`hp${h.key}`}
              data-k={`hp${h.key}`}
              d={`M${CX},${CY} Q${(CX + h.x) / 2 + (h.y - CY) * 0.14},${(CY + h.y) / 2 - (h.x - CX) * 0.14} ${h.x},${h.y}`}
              fill="none"
              stroke={h.color}
              strokeOpacity={0.34}
              strokeWidth={4 + h.count * 1.4}
              strokeLinecap="round"
            />
          ))}
          {nodes.map(n => {
            const p = layout.target.get(n.id)
            if (!p) return null
            const from = p.hub ?? { x: CX, y: CY }
            const isSel = selectedId === n.id
            return (
              <line
                key={`l${n.id}`}
                data-k={`l${n.id}`}
                x1={from.x}
                y1={from.y}
                x2={p.x}
                y2={p.y}
                stroke={isSel ? '#2F6DB5' : p.color}
                strokeOpacity={selectedId == null || isSel ? 0.72 : 0.14}
                strokeWidth={isSel ? 5.5 : 2.2 + (n.rank === 1 ? 2 : 0)}
                strokeLinecap="round"
              />
            )
          })}
        </svg>

        {/* Subject center node */}
        <div className="sfm-node sfm-me" style={{ left: '50%', top: '50%', width: pctPos(meU) }}>
          <span className="sfm-face big">
            <span className="sfm-ini" style={{ fontSize: Math.round((meU / kpx) * 0.32) }}>
              {initialsOf(subjectName)}
            </span>
            <EspnFace id={subjectId} size={Math.round(meU / kpx)} />
          </span>
          <span className="sfm-lbl strong">
            {lastOf(subjectName)} <i>{subjectSub}</i>
          </span>
        </div>

        {/* Cluster hubs */}
        {layout.hubs.map(h => (
          <div
            key={`h${h.key}`}
            data-k={`h${h.key}`}
            className="sfm-node sfm-hub"
            style={{ left: pctPos(h.x), top: pctPos(h.y), borderColor: h.color }}
          >
            {h.label}
          </div>
        ))}

        {/* Orbiting / clustered comp ESPN faces */}
        {nodes.map(n => {
          const p = layout.target.get(n.id)
          if (!p) return null
          const f = faceU(n.score, n.rank)
          const px = Math.round(f / kpx)
          const isSel = selectedId === n.id
          const dim = selectedId != null && !isSel
          return (
            <button
              key={`n${n.id}`}
              data-k={`n${n.id}`}
              type="button"
              className={`sfm-node sfm-comp${isSel ? ' on' : ''}${dim ? ' dim' : ''}`}
              style={{ left: pctPos(p.x), top: pctPos(p.y), width: pctPos(f) }}
              onClick={() => onSelect(n.id)}
              aria-pressed={isSel}
              aria-label={`${n.name}, similarity ${Math.round(n.score)}, ${n.archetype}`}
            >
              <span className="sfm-face" style={{ borderColor: isSel ? '#2F6DB5' : p.color }}>
                <span className="sfm-ini" style={{ fontSize: Math.max(11, Math.round(px * 0.34)) }}>
                  {initialsOf(n.name)}
                </span>
                <EspnFace id={n.id} size={px} />
              </span>
              <span className="sfm-lbl">
                {lastOf(n.name)} <i>{Math.round(n.score)}</i>
              </span>
            </button>
          )
        })}
      </div>

      {/* Compact color key */}
      <div className="sfm-key">
        {(Object.entries(ARCH_COLOR) as [PitcherArchetype, string][]).map(([k, col]) => (
          <span key={k}>
            <i style={{ background: col }} />
            {k}
          </span>
        ))}
      </div>
    </div>
  )
}

const SFM_CSS = `
.sfm{display:grid;gap:10px;font-variant-numeric:tabular-nums}
.sfm-tools{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center}
.sfm-seg{display:inline-flex;align-items:center;gap:2px;background:${C.sand};border-radius:6px;padding:3px;max-width:100%;overflow-x:auto}
.sfm-seg>span{font-size:11px;font-weight:700;color:${C.mute};padding:0 8px}
.sfm-seg button{min-height:40px;padding:0 12px;border:1px solid transparent;border-radius:6px;background:none;font:inherit;font-size:12.5px;font-weight:700;color:${C.body};cursor:pointer;white-space:nowrap}
.sfm-seg button[aria-pressed=true]{background:${C.card};border-color:${C.line};color:${C.orangeText}}
.sfm-stage{position:relative;width:100%;max-width:660px;aspect-ratio:1/1;margin:0 auto;background:${C.cream};border:1px solid ${C.line};border-radius:6px;overflow:hidden}
.sfm-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.sfm-node{all:unset;box-sizing:border-box;position:absolute;transform:translate(-50%,-50%);display:block;transition:opacity .2s cubic-bezier(.16,1,.3,1)}
.sfm-comp{cursor:pointer}
.sfm-comp::before{content:'';position:absolute;left:50%;top:50%;width:44px;height:44px;transform:translate(-50%,-50%)}
.sfm-comp.dim{opacity:.24}
.sfm-comp.on{z-index:4}
.sfm-face{position:relative;display:block;width:100%;aspect-ratio:1/1;border-radius:50%;overflow:hidden;border:3px solid ${C.lineStrong};background:${C.sand};box-sizing:border-box}
.sfm-face.big{border:5px solid ${C.orange}}
.sfm-comp.on .sfm-face{outline:2px solid ${C.ink};outline-offset:3px}
.sfm-ini{position:absolute;inset:0;display:grid;place-items:center;font-weight:800;color:${C.body}}
.sfm-lbl{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:3px;font-size:11px;font-weight:700;color:${C.ink};white-space:nowrap;background:${C.card};border:1px solid ${C.line};padding:1px 6px;border-radius:4px}
.sfm-lbl i{font-style:normal;font-weight:800;color:${C.orangeText};margin-left:2px}
.sfm-lbl.strong{font-size:12px;font-weight:800;border-color:${C.lineStrong}}
.sfm-hub{padding:4px 10px;background:${C.card};border:2px solid;border-radius:6px;font-size:11px;font-weight:800;color:${C.ink};white-space:nowrap;z-index:2;pointer-events:none}
.sfm-key{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:11.5px;font-weight:600;color:${C.mute}}
.sfm-key i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;vertical-align:-1px}
`
