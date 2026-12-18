'use client'

// src/components/pitch-shape/ShapeExportCard.tsx
//
// The Pitch Shape Lab's pitcher card as a picture for X: the league movement map with his pitches on it, his velocity, ride and run against the league's pitches of that type, his results against what his shape has produced, and the reasons
// the data points to. Plain data in, fixed pixel size out (landscape 1200 x 675, portrait 1080 x 1350), overflow hidden so it exports at exactly that size. Same look as the graphics studio:
// cream paper, Red Hat Display only, the x9Lab wordmark, one orange accent, and the fixed footer and handle (src/lib/graphics/constants.ts) that nothing can edit away.
// Descriptions of what has happened with the sample behind them; not a forecast.

import { useEffect, useRef } from 'react'
import { FOOTER_TEXT, GT, HANDLE, OT, SIZES } from '@/lib/graphics/constants'
import { SANS } from '@/components/team/ui'
import type { MovementCellsPayload } from '@/lib/pitch-shape/data'
import type { Dist } from '@/lib/similar-pitchers/types'
import ShapeExportPortrait, { pitchCodeOf } from './ShapeExportPortrait'
import { BreakArrow } from '@/components/similar-pitchers/TradeGraphics'
import { HEAT_COLORS, heatRgbAt, makeGrid, type Span } from './heatGrid'
import { MAP_BG, boxColour } from './finder-math'

export type ExportData = {
  name: string; team: string; hand: 'R' | 'L'; pitchName: string; season: number
  verdict: 'ahead' | 'behind' | 'level' | null
  /** one or two sentences: what the data points to */
  headline: string
  /** number of pitches in this season sample (optional) */
  ownPitches?: number
  /** a and b are the numbers behind his and shape (for the paired bars); null when there is nothing */
  stats: { label: string; his: string; shape: string; a: number | null; b: number | null; /** the league figure, when there is one (drawn as a tick) */ c?: number | null; /** the stat's own noise band, used to scale the paired dots */ band: number; tone: 'good' | 'bad' | 'level' }[]
  /** his pitch's physical shape and where each measure sits among the league's pitchers of the same pitch (the portrait card draws it) */
  physical?: { velo: number | null; ivb: number; hb: number; slot: number | null; nLeague: number; dist: Partial<Record<'velo' | 'ivb' | 'hb' | 'arm', Dist>> }
  factors: { label: string; status: 'explains' | 'helps' | 'small' | 'note' | 'unknown'; number: string; text?: string }[]
  /** the league whiff map; null where the page has no league map loaded (a pitcher's own page, a minor-league level): the card then draws the pitch's movement instead */
  map: { payload: MovementCellsPayload; span: Span; leagueRate: number; points: [number, number][]; avg: { hb: number; ivb: number } } | null
  /** catcher's-view release spots across his pitches (primary pitch first), for ReleaseFigure on portrait */
  release?: { code: string; x: number; z: number; arm: number | null; ext: number | null; n: number }[] | null
  /** slot-adjusted movement deltas, extension, approach angle (VAA/HAA) and reliability weight R */
  slotDelta?: { ivbVsExp: number | null; hbVsExp: number | null; R: number | null; ext: number | null; approachDeg: number | null; approachKind: 'VAA' | 'HAA'; leagueAvgArm: number | null } | null
  /** month-by-month speed and break for the Season Shape Trend panel on portrait */
  trends?: { months: { month: number; label: string; n: number; velo: number; ivb: number; hb: number }[]; leagueVelo: number | null; leagueIvb: number | null; leagueHb: number | null } | null
  /** 'MLB' or the minor-league level, for the captions */
  levelLabel: string
}

const TONE = { good: '#13694F', bad: '#A8391F', level: '#5b5347' } as const

export function MapCanvas({ m, px, to, marks, markSize = 1, variant = 'classic' }: {
  m: NonNullable<ExportData['map']>; px: number
  /** the same pitch with changes: drawn as an arrow from his average to this spot (the "what if" graphic) */
  to?: { hb: number; ivb: number } | null
  /** other pitchers' averages, drawn as rings in their colour */
  marks?: { hb: number; ivb: number; color: string }[]
  /** ring size multiplier for `marks` (a small map needs bigger rings) */
  markSize?: number
  /** 'thermal' uses the DashMap RdBu crimson-to-blue block ramp + inch axes + average crosshair */
  variant?: 'classic' | 'thermal'
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const grid = makeGrid(m.payload, m.span)
  const N = 2 * grid.h10 + 1
  const thermal = variant === 'thermal'
  const blockStep = thermal ? 4 : 1   // crisp 0.4 in blocks on thermal, matching DashMap
  const bgRgb: [number, number, number] = thermal ? [239, 236, 228] : MAP_BG

  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const dim = thermal ? Math.ceil(N / blockStep) : N
    cv.width = dim; cv.height = dim
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const img = ctx.createImageData(dim, dim)
    for (let by = 0; by < dim; by++) for (let bx = 0; bx < dim; bx++) {
      const xx = Math.min(N - 1, bx * blockStep + Math.floor(blockStep / 2))
      const yy = Math.min(N - 1, by * blockStep + Math.floor(blockStep / 2))
      const x = grid.gx0 + grid.m10 + xx, y = grid.gy0 + grid.m10 + yy
      const r10 = 10
      const gx = x - grid.gx0, gy = y - grid.gy0
      const x0 = Math.max(0, gx - r10), x1 = Math.min(grid.size - 1, gx + r10), y0 = Math.max(0, gy - r10), y1 = Math.min(grid.size - 1, gy + r10)
      const w = (t: Float64Array) => t[(y1 + 1) * (grid.size + 1) + (x1 + 1)] - t[y0 * (grid.size + 1) + (x1 + 1)] - t[(y1 + 1) * (grid.size + 1) + x0] + t[y0 * (grid.size + 1) + x0]
      const sw = w(grid.iS), wh = w(grid.iW)
      let rgb: [number, number, number] = bgRgb
      if (thermal) {
        if (sw >= 25) {
          // Center white at league average whiff rate; +/-8 pts reaches deep crimson red / deep blue
          const pos = 0.5 + ((wh / sw) - m.leagueRate) / 0.16
          rgb = heatRgbAt(pos, false)
        }
      } else {
        rgb = boxColour(sw, wh, m.leagueRate) ?? MAP_BG
      }
      const o = ((dim - 1 - by) * dim + bx) * 4
      img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
  })

  const hbMin = (grid.gx0 + grid.m10) / 10
  const hbMax = (grid.gx0 + grid.m10 + N - 1) / 10
  const ivbMin = (grid.gy0 + grid.m10) / 10
  const ivbMax = (grid.gy0 + grid.m10 + N - 1) / 10
  const box = (hb: number, ivb: number) => ({ x: hb * 10 - (grid.gx0 + grid.m10) + 0.5, y: N - (ivb * 10 - (grid.gy0 + grid.m10) + 0.5) })
  const a = box(m.avg.hb, m.avg.ivb)

  const ticksIn = (lo: number, hi: number, step = 5) => {
    const out: number[] = []
    for (let v = Math.ceil(lo / step) * step; v <= Math.floor(hi / step) * step; v += step) out.push(v)
    return out
  }

  const plotBox = (
    <div style={{ position: 'relative', width: px, height: px, border: '1px solid #E2DDD3', borderRadius: thermal ? 8 : 10, overflow: 'hidden', background: thermal ? '#EFECE4' : 'var(--x9-dk-EDE8DC, #EDE8DC)' }}>
      <canvas ref={ref} style={{ width: '100%', height: '100%', display: 'block', imageRendering: 'pixelated' }} />
      <svg viewBox={`0 0 ${N} ${N}`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        {thermal && ticksIn(hbMin, hbMax).map(t => {
          const x = box(t, ivbMin).x
          return <line key={`gx${t}`} x1={x} y1={0} x2={x} y2={N} stroke={t === 0 ? '#5B5347' : '#FFFFFF'} strokeOpacity={t === 0 ? 0.65 : 0.45} strokeWidth={t === 0 ? N / 260 : N / 360} strokeDasharray={t === 0 ? `${N / 45} ${N / 55}` : undefined} />
        })}
        {thermal && ticksIn(ivbMin, ivbMax).map(t => {
          const y = box(hbMin, t).y
          return <line key={`gy${t}`} x1={0} y1={y} x2={N} y2={y} stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={N / 360} />
        })}
        {m.points.map((p, i) => {
          const b = box(p[0], p[1])
          return <circle key={i} cx={b.x} cy={b.y} r={thermal ? N / 95 : N / 120} fill={thermal ? '#4A453F' : GT.ink} fillOpacity={thermal ? 0.78 : 0.7} stroke="#fff" strokeWidth={thermal ? N / 340 : N / 500} />
        })}
        {thermal ? (
          <>
            <line x1={a.x - N / 26} y1={a.y} x2={a.x + N / 26} y2={a.y} stroke="#FFFFFF" strokeWidth={N / 75} strokeLinecap="round" />
            <line x1={a.x} y1={a.y - N / 26} x2={a.x} y2={a.y + N / 26} stroke="#FFFFFF" strokeWidth={N / 75} strokeLinecap="round" />
            <line x1={a.x - N / 28} y1={a.y} x2={a.x + N / 28} y2={a.y} stroke={GT.ink} strokeWidth={N / 135} strokeLinecap="round" />
            <line x1={a.x} y1={a.y - N / 28} x2={a.x} y2={a.y + N / 28} stroke={GT.ink} strokeWidth={N / 135} strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx={a.x} cy={a.y} r={N / 38} fill="none" stroke={GT.ink} strokeWidth={N / 140} />
            <circle cx={a.x} cy={a.y} r={N / 120} fill={GT.accent} />
          </>
        )}
        {(marks ?? []).map((k, i) => { const b = box(k.hb, k.ivb); return <circle key={`mk${i}`} cx={b.x} cy={b.y} r={(N / 30) * markSize} fill="none" stroke={k.color} strokeWidth={(N / 90) * markSize} /> })}
        {to && (() => { const t = box(to.hb, to.ivb); return (<><line x1={a.x} y1={a.y} x2={t.x} y2={t.y} stroke={GT.accent} strokeWidth={N / 90} strokeDasharray={`${N / 40} ${N / 70}`} /><circle cx={t.x} cy={t.y} r={N / 30} fill={GT.accent} stroke="var(--x9-card, #fff)" strokeWidth={N / 110} /></>) })()}
      </svg>
    </div>
  )

  if (!thermal) return plotBox

  const xTicks = ticksIn(hbMin, hbMax)
  const yTicks = ticksIn(ivbMin, ivbMax)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'stretch', gap: 4 }}>
        {/* Y-axis label + inch ticks */}
        <div style={{ width: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#5B5347', writingMode: 'vertical-rl', transform: 'rotate(180deg)', whiteSpace: 'nowrap' }}>Ride, in ↑</span>
        </div>
        <div style={{ width: 22, height: px, position: 'relative', fontSize: 10.5, fontWeight: 700, color: '#7B7266', fontVariantNumeric: 'tabular-nums' }}>
          {yTicks.map(t => {
            const pct = ((ivbMax - t) / (ivbMax - ivbMin)) * 100
            if (pct < 4 || pct > 96) return null
            return <span key={t} style={{ position: 'absolute', right: 2, top: `${pct}%`, transform: 'translateY(-50%)' }}>{t}</span>
          })}
        </div>
        {plotBox}
      </div>
      {/* X-axis inch ticks + glove/arm side captions */}
      <div style={{ paddingLeft: 40, width: px + 40 }}>
        <div style={{ position: 'relative', height: 15, fontSize: 10.5, fontWeight: 700, color: '#7B7266', fontVariantNumeric: 'tabular-nums' }}>
          {xTicks.map(t => {
            const pct = ((t - hbMin) / (hbMax - hbMin)) * 100
            if (pct < 4 || pct > 96) return null
            return <span key={t} style={{ position: 'absolute', left: `${pct}%`, transform: 'translateX(-50%)' }}>{t}</span>
          })}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, fontWeight: 700, color: '#5B5347', marginTop: 1 }}>
          <span>← glove side</span>
          <span>Run, in</span>
          <span>arm side →</span>
        </div>
      </div>
    </div>
  )
}

export const THERMAL_LEGEND_CSS = `linear-gradient(to right, ${HEAT_COLORS.join(', ')})`

const PCT_ORD = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10 > 3 ? 0 : n % 10]}`

/** One measure of the pitch with where it sits among the league's pitches of the same type (percentile, from the real distribution; nothing is shown when there is none). */
export function MeasureTile({ label, value, unit, pct, delta, deltaMuted }: { label: string; value: string; unit: string; pct: number | null; delta?: string | null; deltaMuted?: boolean }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
        <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', color: GT.muted, textTransform: 'uppercase' }}>{label}</span>
        {delta && <span style={{ fontSize: 11, fontWeight: deltaMuted ? 600 : 800, color: deltaMuted ? GT.muted : '#C83B0E', whiteSpace: 'nowrap' }}>{delta}</span>}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 1 }}><b style={{ fontSize: 27, lineHeight: 1, letterSpacing: '-.02em', fontWeight: 900, fontVariantNumeric: 'tabular-nums' }}>{value}</b><span style={{ fontSize: 13, fontWeight: 600, color: GT.muted }}>{unit}</span></div>
      {pct != null && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center', marginTop: 5 }}>
          <div style={{ position: 'relative', height: 8, borderRadius: 4, background: GT.panel }}>
            <div style={{ width: `${Math.max(2, Math.min(100, pct))}%`, height: 8, borderRadius: 4, background: pct < 35 ? '#3F7CC4' : GT.accent }} />
            <div style={{ position: 'absolute', left: '50%', top: -3, width: 2, height: 14, background: GT.ink, opacity: 0.35 }} />
          </div>
          <span style={{ fontSize: 12, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{PCT_ORD(Math.round(pct))}</span>
        </div>
      )}
    </div>
  )
}

/** His result (orange dot) against what his shape has produced (ring) on one line. The scale is centred on the pair and sized by the stat's own noise band, so a bigger gap draws longer. */
export function PairLine({ s, W, borderTop = true }: { s: ExportData['stats'][number]; W: number; borderTop?: boolean }) {
  const a = s.a, b = s.b
  const head = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
      <span style={{ fontWeight: 800, fontSize: 14 }}>{s.label}</span>
      <span style={{ fontSize: 13, color: GT.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>him <b style={{ fontSize: 15, color: TONE[s.tone] }}>{s.his}</b> · shape <b style={{ fontSize: 15, color: GT.ink }}>{s.shape}</b></span>
    </div>
  )
  const topBorder = borderTop ? { borderTop: `1px solid ${OT.border}` } : {}
  if (a == null || b == null) return <div style={{ padding: '5px 0', ...topBorder }}>{head}</div>
  const mid = (a + b) / 2, half = Math.max(Math.abs(a - b) * 1.5, s.band * 2, s.c != null ? Math.abs(s.c - mid) * 1.15 : 0)
  const x = (v: number) => 14 + ((v - (mid - half)) / (2 * half)) * (W - 28)
  return (
    <div style={{ padding: borderTop ? '3px 0 0' : '0', ...topBorder }}>
      {head}
      <svg width={W} height={24} viewBox={`0 0 ${W} 24`} role="img" aria-label={`${s.label}: him ${s.his}, his shape ${s.shape}`} style={{ display: 'block', width: '100%', height: 'auto' }}>
        <line x1={14} y1={12} x2={W - 14} y2={12} stroke={OT.border} strokeWidth={2} />
        <line x1={x(a)} y1={12} x2={x(b)} y2={12} stroke={s.tone === 'bad' ? '#D4533B' : s.tone === 'good' ? '#1D9E75' : GT.tile} strokeWidth={5} strokeLinecap="round" strokeOpacity={0.55} />
        {s.c != null && <line x1={x(s.c)} y1={4} x2={x(s.c)} y2={20} stroke={GT.tile} strokeWidth={3} />}
        <circle cx={x(b)} cy={12} r={7} fill="#fff" stroke={GT.ink} strokeWidth={2.5} />
        <circle cx={x(a)} cy={12} r={8} fill={GT.accent} stroke="#fff" strokeWidth={2.5} />
      </svg>
    </div>
  )
}

export default function ShapeExportCard({ d, size }: { d: ExportData; size: 'landscape' | 'portrait' }) {
  const { w, h } = SIZES[size]
  if (size === 'portrait') return <ShapeExportPortrait d={d} map={d.map ? <MapCanvas m={d.map} px={360} variant="thermal" /> : null} />
  const mapPx = 372
  const pn = d.pitchName.toLowerCase()
  const verdictWord = d.verdict === 'ahead' ? 'Results ahead of his shape' : d.verdict === 'behind' ? 'Results behind his shape' : d.verdict === 'level' ? 'Results in line with his shape' : null
  const verdictBg = d.verdict === 'ahead' ? '#E3F3EC' : d.verdict === 'behind' ? '#FBE6E1' : GT.panel
  const verdictCol = d.verdict === 'ahead' ? '#13694F' : d.verdict === 'behind' ? '#A8391F' : '#5b5347'
  const stats = d.stats.slice(0, 4)
  const ph = d.physical
  const label: React.CSSProperties = { fontSize: 11, letterSpacing: '.14em', fontWeight: 800, color: GT.accent, textTransform: 'uppercase' }
  const card: React.CSSProperties = { background: OT.card, border: `1px solid ${OT.border}`, borderRadius: 6, padding: '8px 14px' }
  const headline = d.headline
  return (
    <div data-graphic-root style={{ width: w, height: h, overflow: 'hidden', boxSizing: 'border-box', background: GT.paper, color: GT.ink, fontFamily: SANS, padding: '22px 44px 16px', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
        <span style={{ ...label, fontSize: 12 }}>Pitch Shape Lab · {d.hand === 'R' ? 'RHP' : 'LHP'} · {d.team} · {d.season}</span>
        <span style={{ fontWeight: 800, fontSize: 24, letterSpacing: '-.02em' }}>x9<span style={{ color: GT.accent }}>Lab</span></span>
      </div>
      <div style={{ flexShrink: 0, marginTop: 2 }}>
        <div style={{ fontWeight: 800, fontSize: 42, lineHeight: 1.02, letterSpacing: '-.03em' }}>{d.name}’s <span style={{ color: GT.accent }}>{pn}</span></div>
        {headline && <div style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.3, marginTop: 3, color: OT.subtitle, maxWidth: 1100, display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{headline}</div>}
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: `${mapPx + 28}px 1fr`, gap: 16, marginTop: 10 }}>
        <div style={{ ...card, padding: 14 }}>
          <div style={{ ...label, marginBottom: 6 }}>Where it sits among league {pn}s</div>
          {d.map ? <MapCanvas m={d.map} px={mapPx} /> : <BreakArrow type={pitchCodeOf(d.pitchName)} his={{ hb: ph?.hb ?? null, ivb: ph?.ivb ?? null }} w={176} h={176} scale={mapPx / 176} />}
          <div style={{ fontSize: 11, color: GT.muted, marginTop: 6, lineHeight: 1.3 }}>
            {d.map ? 'Orange: hitters miss more than average. Blue-grey: fewer. Dots are his pitches, the ring his average.' : 'From where a spin-free pitch would be to where his pitch ends up, in inches.'}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
          {ph && (
            <div style={card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={label}>His {pn} vs league {pn}s · percentile</span>
                {verdictWord && <span style={{ background: verdictBg, color: verdictCol, fontWeight: 800, fontSize: 12, borderRadius: 6, padding: '3px 10px' }}>{verdictWord}</span>}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 18 }}>
                <MeasureTile label="Velocity" value={ph.velo == null ? '—' : ph.velo.toFixed(1)} unit="mph" pct={ph.dist.velo?.pct ?? null} />
                <MeasureTile label="Ride" value={`${ph.ivb < 0 ? '−' : '+'}${Math.abs(ph.ivb).toFixed(1)}`} unit="in" pct={ph.dist.ivb?.pct ?? null} />
                <MeasureTile label="Run" value={`${ph.hb < 0 ? '−' : '+'}${Math.abs(ph.hb).toFixed(1)}`} unit="in" pct={ph.dist.hb?.pct ?? null} />
              </div>
            </div>
          )}
          <div style={{ ...card, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
              <span style={label}>His results vs pitches shaped like his</span>
              <span style={{ display: 'flex', gap: 12, fontSize: 11, fontWeight: 700, color: GT.muted }}>
                <span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: GT.accent, marginRight: 4 }} />Him</span>
                <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 5, border: `2px solid ${GT.ink}`, marginRight: 4 }} />His shape</span>
                {stats.some(x => x.c != null) && <span><i style={{ display: 'inline-block', width: 3, height: 12, background: GT.tile, marginRight: 4, verticalAlign: 'middle' }} />League</span>}
              </span>
            </div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>{stats.map(s => <PairLine key={s.label} s={s} W={640} />)}</div>
          </div>
        </div>
      </div>
      <div style={{ flexShrink: 0, borderTop: `2px solid ${GT.ink}`, marginTop: 10, paddingTop: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16 }}>
        <span style={{ fontSize: 13, fontWeight: 500 }}>{FOOTER_TEXT}</span>
        <span style={{ fontWeight: 800, fontSize: 17, color: GT.accent, whiteSpace: 'nowrap' }}>{HANDLE}</span>
      </div>
    </div>
  )
}
