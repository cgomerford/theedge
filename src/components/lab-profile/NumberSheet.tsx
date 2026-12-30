'use client'

// src/components/lab-profile/NumberSheet.tsx
//
// "Every number, one place": tap a row to open its beeswarm (every pitcher in the pool) and how the number is calculated.
import { useEffect, useMemo, useRef, useState } from 'react'
import { C, percentileBand } from '@/components/team/ui'
import { METRICS } from '@/lib/lab-profile/metrics'

export type Measure = { key: string; group: string; label: string; what: string; value: string | null; league: string; pct: number | null; raw: number | null; vals: (number | null)[]; how: string; his: string | null }
const RAMP = [C.blueText, C.blue, C.stone, C.orange, C.orangeText]
const tone = (pct: number) => RAMP[pct >= 90 ? 4 : pct >= 67 ? 3 : pct >= 34 ? 2 : pct >= 10 ? 1 : 0]
const H = 190, R = 4.2

function Swarm({ m, names, role }: { m: Measure; names: string[]; role: 'pitching' | 'hitting' }) {
  const [hit, setHit] = useState<number | null>(null)
  const def = METRICS[role].find(d => d.key === m.key)!
  const who = role === 'hitting' ? 'hitter' : 'pitcher'
  const whoPl = role === 'hitting' ? 'hitters' : 'pitchers'
  const box = useRef<HTMLDivElement>(null), [W, setW] = useState(900)
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(Math.max(260, Math.round(el.clientWidth)))); ro.observe(el); return () => ro.disconnect() }, [])
  const { dots, me, mid } = useMemo(() => {
    const all = m.vals.map((v, i) => ({ v, i })).filter((d): d is { v: number; i: number } => d.v != null).sort((a, b) => a.v - b.v)
    const every = [...all.map(d => d.v), ...(m.raw == null ? [] : [m.raw])], lo = Math.min(...every), hi = Math.max(...every)
    // better is always to the right, so lower-is-better stats run backwards
    const X = (v: number) => 20 + ((def.lowerBetter ? hi - v : v - lo) / (hi - lo || 1)) * (W - 40)
    const placed: { x: number; y: number; i: number; v: number; pct: number }[] = []
    all.forEach((d, rank) => {
      const x = X(d.v)
      let y = H / 2
      for (let k = 0; k < 60; k++) { y = H / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * R * 1.5; if (!placed.some(p => (p.x - x) ** 2 + (p.y - y) ** 2 < R * R * 3.6)) break }
      const share = Math.round((rank / Math.max(1, all.length - 1)) * 100)
      placed.push({ x: Math.round(x * 10) / 10, y: Math.round(Math.max(R, Math.min(H - R, y)) * 10) / 10, i: d.i, v: d.v, pct: def.lowerBetter ? 100 - share : share })
    })
    const sorted = all.map(d => d.v)
    return { dots: placed, me: m.raw == null ? null : X(m.raw), mid: sorted.length ? X(sorted[Math.floor(sorted.length / 2)]) : null }
  }, [m, def, W])
  const h = hit == null ? null : dots.find(d => d.i === hit) ?? null
  const near = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * W, y = ((e.clientY - b.top) / b.height) * H
    let best: number | null = null, d2 = 400
    for (const d of dots) { const q = (d.x - x) ** 2 + (d.y - y) ** 2; if (q < d2) { d2 = q; best = d.i } }
    setHit(best)
  }
  return (
    <div ref={box}>
      <p className="nb-read" aria-live="polite">{h ? <><b>{names[h.i]}</b> {def.fmt(h.v)}</> : <>Hover or tap a dot to see the {who}. <b>{dots.length}</b> in the pool.</>}</p>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" onPointerMove={near} onPointerDown={near} onPointerLeave={() => setHit(null)} role="img" aria-label={`${m.label}: him against ${dots.length} ${whoPl}`} style={{ touchAction: 'pan-y' }}>
        {mid != null && <line x1={mid} x2={mid} y1={4} y2={H - 4} stroke={C.lineStrong} strokeDasharray="4 4" />}
        {dots.map(d => <circle key={d.i} cx={d.x} cy={d.y} r={d.i === hit ? R + 2.5 : R} fill={tone(d.pct)} opacity={hit == null || d.i === hit ? 0.85 : 0.35} />)}
        {me != null && <><line x1={me} x2={me} y1={6} y2={H - 6} stroke={C.ink} strokeWidth={2} /><circle cx={me} cy={H / 2} r={10} fill={m.pct == null ? C.stone : tone(m.pct)} stroke={C.ink} strokeWidth={3} /></>}
      </svg>
      <div className="nb-ends"><span>← {def.left}</span><span>league middle {m.league}</span><span>{def.right} →</span></div>
    </div>
  )
}

export default function NumberSheet({ measures, names, role = 'pitching' }: { measures: Measure[]; names: string[]; role?: 'pitching' | 'hitting' }) {
  const [open, setOpen] = useState<string | null>(null)
  const whoPl = role === 'hitting' ? 'hitters' : 'pitchers'
  const poolDesc = role === 'hitting' ? 'hitters with 200+ plate appearances' : 'pitchers with 50+ innings'
  return (
    <>
      <style>{CSS}</style>
      <p className="ov-src">Tap any number to see where he sits among other {whoPl} and how it is worked out.</p>
      <div className="nb">{[0, 1].map(col => (
        <div key={col} className="nb-col">{[...new Set(measures.map(m => m.group))].filter((_, i) => i % 2 === col).map(g => (
        <section key={g} className="ov-card">
          <h4 className="nb-g">{g}</h4>
          {measures.filter(m => m.group === g).map(m => {
            const on = open === m.key, t = m.pct == null ? null : percentileBand(m.pct)
            return (
              <div key={m.key} className={`nb-item${on ? ' on' : ''}`}>
                <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : m.key)}>
                  <span className="nb-n">{m.label}</span><b>{m.value ?? '–'}</b>
                  <span className="nb-bar">{m.pct != null && <i style={{ width: `${m.pct}%`, background: tone(m.pct) }} />}</span>
                  <span className="nb-p" style={t ? { background: t.bg, color: t.fg } : undefined}>{m.pct ?? '–'}</span>
                  <span className="nb-x" aria-hidden="true">{on ? '−' : '+'}</span>
                </button>
                {on && <div className="nb-body">
                  <p>{m.what}</p>
                  <Swarm m={m} names={names} role={role} />
                  <p className="nb-how"><b>How it is worked out:</b> {m.how}</p>
                  {m.his && <p className="nb-how"><b>His numbers:</b> {m.his}</p>}
                </div>}
              </div>
            )
          })}
        </section>))}</div>))}</div>
      <p className="ov-src">Percentile: 99 is best. League = the middle of {poolDesc}. Style measures (like ground-ball or pull rate) have no percentile.</p>
    </>
  )
}

const CSS = `
.nb{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}.nb-col{display:flex;flex-direction:column;gap:16px;min-width:0}@media(max-width:1100px){.nb{grid-template-columns:minmax(0,1fr)}}.nb-g{margin:0 0 4px;font-size:16px;font-weight:800}
.nb-item{border-top:1px solid ${C.line}}.nb-item.on{background:${C.cream};border-radius:6px}
.nb-item>button{display:grid;grid-template-columns:minmax(0,1.2fr) 80px minmax(40px,1fr) 44px 16px;gap:12px;align-items:center;width:100%;min-height:48px;padding:0 8px;border:0;background:none;font:inherit;color:${C.ink};text-align:left;cursor:pointer}
.nb-item>button:hover{background:${C.soft}}.nb-n{font-size:13px;font-weight:700}.nb-item b{font-variant-numeric:tabular-nums}.nb-item>button>b{font-size:15px;text-align:right}
.nb-bar{height:8px;border-radius:6px;background:${C.sand};overflow:hidden}.nb-bar i{display:block;height:100%;border-radius:6px}
.nb-p{font-size:12px;font-weight:800;border-radius:6px;padding:2px 0;text-align:center}.nb-x{font-size:18px;font-weight:800;color:${C.orangeText}}
.nb-body{padding:4px 12px 12px}.nb-body p{font-size:13px;color:${C.body};margin:4px 0}.nb-how{line-height:1.5}
.nb-read{min-height:20px}.nb-ends{display:flex;justify-content:space-between;gap:8px;font-size:11px;color:${C.mute}}
@media(max-width:599px){.nb-item>button{grid-template-columns:minmax(0,1fr) 72px 40px 16px;gap:8px}.nb-bar{display:none}}
`
