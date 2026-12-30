'use client'

// src/components/pitching-lab/dashboard/LeagueRank.tsx
//
// "Where he ranks" for the Pitching Lab Overview (George chose the combination from mockups/pitching-lab-percentile-options.html, 2026-12-08):
//   GradeStrip: six 20-80 grades (option D). Tapping one opens that stat's league dot row (option A) and his neighbours by rank (option B),
//               with the Show-math steps percentile -> z -> grade.
//   LeagueMap:  every pitcher on K-BB% against xwOBA allowed, with his three closest lookalikes labelled (option C). A dashboard panel.
// Data: PitcherKpis from the server (league_player_season, MLB pitchers with 50+ IP). Must sit inside <ChartTips> for the data-tip hovers.

import { useEffect, useMemo, useRef, useState } from 'react'
import { C, percentileBand } from '@/components/team/ui'
import { Tip } from '@/components/pitch-shape/InfoTip'
import { STAT_INFO, type StatInfo } from '@/lib/pitch-shape/stat-info'
import { ordinal } from '@/lib/ordinal'
import { scoutGrade, gradeToPct, ols } from '@/lib/pitching-lab/dashboard'
import type { KpiKey, PitcherKpis } from '@/lib/pitching-lab/kpis'   // type only

const pctF = (v: number) => `${(v * 100).toFixed(1)}%`
const f3 = (v: number) => v.toFixed(3).replace(/^0/, '')
export const KPI_META: { key: KpiKey; label: string; fmt: (v: number) => string; lowerBetter: boolean; info: StatInfo }[] = [
  { key: 'kPct', label: 'Strikeout rate', fmt: pctF, lowerBetter: false, info: { title: 'Strikeout rate', what: 'Strikeouts divided by batters faced. Higher is better for the pitcher.', caution: 'Settles after about 70 batters faced.' } },
  { key: 'bbPct', label: 'Walk rate', fmt: pctF, lowerBetter: true, info: { title: 'Walk rate', what: 'Walks divided by batters faced. Lower is better, so the grade is turned around: a high grade means few walks.', caution: 'Settles after about 170 batters faced.' } },
  { key: 'kbb', label: 'K−BB%', fmt: pctF, lowerBetter: false, info: { title: 'K−BB%', what: 'Strikeout rate minus walk rate: one quick read of how well he controls the plate appearance.' } },
  { key: 'whiff', label: 'Whiff rate', fmt: pctF, lowerBetter: false, info: STAT_INFO.whiff },
  { key: 'xwoba', label: 'xwOBA allowed', fmt: f3, lowerBetter: true, info: STAT_INFO.xwoba },
  { key: 'fip', label: 'FIP', fmt: v => v.toFixed(2), lowerBetter: true, info: STAT_INFO.fip },
]
const GRADE_INFO: StatInfo = {
  title: '20–80 grades',
  what: 'The scouting scale, where every 10 points is one standard deviation: 50 is average, 60 is about the top 16%, 70 about the top 2%, 80 the very best. Here it is worked out from where he ranks among MLB pitchers with 50+ innings: grade = 50 + 10 × z, where z is the normal score of his rank, rounded to the nearest 5. So the 90th percentile is a 65, not a 70.',
  caution: 'A statistical translation of his rank, not a scout’s opinion. Tap a grade to see the whole league and the steps.',
}

/* ------------------------------------------------------------------ grades + detail */
export function GradeStrip({ k }: { k: PitcherKpis }) {
  const [open, setOpen] = useState<KpiKey | null>(null)
  const meta = KPI_META.find(m => m.key === open) ?? null
  return (
    <section>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '0 0 8px' }}>
        <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>Where he ranks · 20–80 grades</span>
        <Tip info={GRADE_INFO} />
      </div>
      <div className="pd-grades">
        {KPI_META.map(m => {
          const c = k.values[m.key]
          const g = c.share != null ? scoutGrade(c.share) : null
          const tone = c.pct != null ? percentileBand(c.pct) : null
          const isOpen = open === m.key
          return (
            <button key={m.key} className="pd-grade" aria-expanded={isOpen} aria-controls="pd-grade-detail"
              onClick={() => setOpen(o => (o === m.key ? null : m.key))}
              style={{ background: tone?.bg ?? C.card, border: `2px solid ${isOpen ? C.ink : tone?.bar ?? C.line}` }}>
              <span className="l">{m.label}</span>
              <span className="g" style={{ color: tone?.bar === C.stone ? C.ink : tone?.bar ?? C.faint }}>{g ? g.grade : '–'}</span>
              <span className="w" style={{ color: tone?.fg ?? C.faint }}>{g ? g.word : 'No grade'}</span>
              <span className="s">{c.value == null ? '–' : m.fmt(c.value)}{c.pct != null ? ` · ${ordinal(c.pct)} pct` : ''}</span>
              {g && <GradeScale grade={g.grade} />}
              <span className="more">{isOpen ? 'Close ▴' : 'See the league ▾'}</span>
            </button>
          )
        })}
      </div>
      <p className="pd-src" style={{ marginTop: 8 }}>20–80 scale: 50 = average · 60 ≈ top 16% · 70 ≈ top 2% · 80 = the very best. Each bar runs 20 to 80, coloured by the percentile each grade stands for.</p>
      {meta && <GradeDetail k={k} m={meta} onClose={() => setOpen(null)} />}
      <p className="pd-src">{k.season} MLB season, {k.ip != null ? `${k.ip.toFixed(1)} IP` : 'innings unknown'}{k.bf ? `, ${k.bf} batters faced` : ''}. Graded against the {k.poolN} pitchers with 50+ innings; walk rate, xwOBA and FIP are turned around so a higher grade is always better for the pitcher.{k.belowPool ? ' He threw under 50 innings, so read these with care.' : ''}{k.era != null ? ` ERA ${k.era.toFixed(2)}.` : ''} FIP uses this season’s league constant{k.fipC != null ? ` (${k.fipC.toFixed(2)})` : ''}. Sources: MLB Stats API, Baseball Savant.</p>
    </section>
  )
}

/** A small 20-80 bar: 13 steps of 5, each coloured by the percentile that grade stands for, with his grade marked. */
function GradeScale({ grade }: { grade: number }) {
  const steps = Array.from({ length: 13 }, (_, i) => 20 + i * 5)
  return (
    <span aria-hidden="true" style={{ display: 'flex', gap: 2, width: '100%', maxWidth: 160, marginTop: 6 }}>
      {steps.map(st => (
        <span key={st} style={{ flex: 1, height: st === grade ? 10 : 6, alignSelf: 'center', borderRadius: 2, background: percentileBand(gradeToPct(st)).bar, opacity: st === grade ? 1 : st < grade ? 0.55 : 0.2, outline: st === grade ? `2px solid ${C.ink}` : undefined }} />
      ))}
    </span>
  )
}

function GradeDetail({ k, m, onClose }: { k: PitcherKpis; m: (typeof KPI_META)[number]; onClose: () => void }) {
  const mine = k.values[m.key].value
  const rows = useMemo(() => k.pool.filter(p => p.v[m.key] != null && p.id !== k.playerId).map(p => ({ id: p.id, name: p.name, v: p.v[m.key]! })), [k, m.key])
  if (mine == null) return null
  // Best first. He is placed in the list even when he is below the 50-inning line.
  const ranked = [...rows, { id: k.playerId, name: k.name, v: mine }].sort((a, b) => (m.lowerBetter ? a.v - b.v : b.v - a.v))
  const at = ranked.findIndex(r => r.id === k.playerId)
  const from = Math.max(0, Math.min(at - 2, ranked.length - 5))
  const near = ranked.slice(from, from + 5)
  const pct = k.values[m.key].pct
  const { share, beats, of } = k.values[m.key]
  const g = share != null ? scoutGrade(share) : null
  const xs = rows.map(r => r.v).sort((a, b) => a - b)
  const median = xs[Math.floor(xs.length / 2)]

  return (
    <div id="pd-grade-detail" className="pd-card" style={{ marginTop: 8, borderColor: C.orangeBorder }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: 16 }}>{m.label}: {ordinal(at + 1)} of {ranked.length}</h2>
        <button className="pd-link" onClick={onClose}>Close</button>
      </div>
      <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> where does his {m.label.toLowerCase()} rank among every pitcher with 50+ innings?</p>
      <Swarm rows={rows} me={{ name: k.name, v: mine }} m={m} median={median} />
      <div className="pd-detail-grid">
        <div>
          <div className="pd-mini-h">His neighbours</div>
          <ol className="pd-nb">
            {near.map((r, i) => (
              <li key={r.id} className={r.id === k.playerId ? 'me' : ''}>
                <span className="r" style={{ color: percentileBand(Math.round((100 * (ranked.length - (from + i + 1))) / ranked.length)).fg, fontWeight: 800 }}>{from + i + 1}</span><span className="n">{r.name}</span><span className="v">{m.fmt(r.v)}</span>
              </li>
            ))}
          </ol>
        </div>
        <details className="pd-read" open style={{ borderTop: 0, marginTop: 0 }}>
          <summary>Show math</summary>
          <ul>
            <li>His {m.label.toLowerCase()}: <b>{m.fmt(mine)}</b>; league median {m.fmt(median)}; {rows.length} pitchers in the pool.</li>
            <li>Percentile: share of the pool he is better than{m.lowerBetter ? ' (lower is better here, so it is turned around)' : ''} = <b>{pct ?? '–'}</b>.</li>
            {g && share != null && <li>Rank share = (pitchers he beats + 0.5) ÷ pitchers = ({beats} + 0.5) ÷ {of} = {share.toFixed(3)}; z = normal score of that = <b>{g.z.toFixed(2)}</b>.</li>}
            {g && <li>Grade = 50 + 10 × {g.z.toFixed(2)} = {(50 + 10 * g.z).toFixed(1)}, rounded to the nearest 5 = <b>{g.grade} ({g.word.toLowerCase()})</b>.</li>}
          </ul>
        </details>
      </div>
    </div>
  )
}

function Swarm({ rows, me, m, median }: { rows: { id: number; name: string; v: number }[]; me: { name: string; v: number }; m: (typeof KPI_META)[number]; median: number }) {
  // Drawn at the container's real width, so dots stay 3px on a phone and the row grows taller instead of shrinking to specks.
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(900)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(e => setW(Math.max(280, Math.round(e[0].contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const pad = 12, STEP = 6.5, COL = 7
  const all = [...rows.map(r => r.v), me.v]
  const lo = Math.min(...all), hi = Math.max(...all)
  const x = (v: number) => { const t = hi > lo ? (v - lo) / (hi - lo) : 0.5; return pad + (m.lowerBetter ? 1 - t : t) * (W - pad * 2) }
  // Dots that land in the same 7px column stack alternately above and below the middle line.
  const bins = new Map<number, number>()
  const placed = [...rows].sort((a, b) => a.v - b.v).map(r => {
    const cx = x(r.v), b = Math.round(cx / COL), i = bins.get(b) ?? 0
    bins.set(b, i + 1)
    return { ...r, cx, off: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * STEP }
  })
  const half = Math.max(24, ...placed.map(d => Math.abs(d.off))) + 10
  const H = half * 2, mid = half
  return (
    <div ref={box} style={{ width: '100%' }}>
      <svg viewBox={`0 0 ${W} ${H + 14}`} width={W} height={H + 14} role="img" aria-label={`${m.label} for every pitcher; better to the right`} style={{ display: 'block', maxWidth: '100%' }}>
        <line x1={x(median)} x2={x(median)} y1={2} y2={H - 2} stroke={C.ink} strokeWidth={1.5} data-tip={`League median: ${m.fmt(median)}`} />
        {placed.map((d, i) => {
          const pctile = Math.round((100 * (m.lowerBetter ? placed.length - 1 - i : i)) / placed.length)
          return <circle key={d.id} cx={d.cx} cy={mid + d.off} r={3} fill={percentileBand(pctile).bar} fillOpacity={0.75} data-tip={`${d.name}: ${m.fmt(d.v)}\n${ordinal(pctile)} percentile`} />
        })}
        <circle cx={x(me.v)} cy={mid} r={9} fill={C.card} stroke={C.ink} strokeWidth={3} data-tip={`${me.name}: ${m.fmt(me.v)}`} />
        <circle cx={x(me.v)} cy={mid} r={4} fill={C.ink} />
        <text x={pad} y={H + 12} fontSize={10} fill={C.faint}>worse</text>
        <text x={W - pad} y={H + 12} fontSize={10} fill={C.faint} textAnchor="end">better →</text>
      </svg>
    </div>
  )
}

/* ------------------------------------------------------------------ league map panel */
/** plain: numbers and labels only, without the sentence that reads his gap out (the new Profile tabs). */
export function LeagueMap({ k, plain = false }: { k: PitcherKpis; plain?: boolean }) {
  const me = { id: k.playerId, name: k.name, x: k.values.kbb.value, y: k.values.xwoba.value }
  const pts = k.pool.filter(p => p.id !== k.playerId && p.v.kbb != null && p.v.xwoba != null).map(p => ({ id: p.id, name: p.name, x: p.v.kbb!, y: p.v.xwoba! }))
  if (me.x == null || me.y == null || pts.length < 30) {
    return <><p className="pd-q"><b style={{ color: C.ink }}>The question:</b> what kind of pitcher is he?</p><div className="pd-empty">Not enough league data for the map this season.</div></>
  }
  const mx0 = me.x, my0 = me.y
  // Chart skill (dataviz): emphasis, not eight colours. Every other pitcher is one quiet grey; colour is kept for him (orange),
  // his three closest (ink) and the two corners that mean something (tints). Hairline solid grid, labels with a card halo so dots
  // never hide them, a legend for the marks, and hover targets larger than the dots.
  const W = 1000, H = 470, L = 52, R = 16, T = 12, B = 42
  const xs = [...pts.map(p => p.x), mx0], ys = [...pts.map(p => p.y), my0]
  const xl = Math.min(...xs) - 0.01, xh = Math.max(...xs) + 0.01, yl = Math.min(...ys) - 0.005, yh = Math.max(...ys) + 0.005
  const X = (v: number) => L + ((v - xl) / (xh - xl)) * (W - L - R)
  const Y = (v: number) => T + ((v - yl) / (yh - yl)) * (H - T - B)   // low xwOBA (softer contact) at the top
  const med = (a: number[]) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)]
  const mx = med(pts.map(p => p.x)), my = med(pts.map(p => p.y))
  const near = pts.map(p => ({ p, d: Math.hypot((p.x - mx0) / (xh - xl), (p.y - my0) / (yh - yl)) })).sort((a, b) => a.d - b.d).slice(0, 3).map(o => o.p)
  const nearIds = new Set(near.map(p => p.id))
  // Labels in a column beside the group, with leader lines, so close points never overlap.
  const grp = [{ ...me, x: mx0, y: my0 }, ...near].map(p => ({ p, px: X(p.x), py: Y(p.y) })).sort((a, b) => a.py - b.py)
  const maxX = Math.max(...grp.map(g => g.px)), minX = Math.min(...grp.map(g => g.px))
  const right = maxX < W - 230
  const lx = right ? maxX + 36 : minX - 36
  const cy0 = Math.min(H - B - 12 - (grp.length - 1) * 18, Math.max(T + 30, grp.reduce((t, g) => t + g.py, 0) / grp.length - (grp.length - 1) * 9))
  const tip = (p: { name: string; x: number; y: number }) => `${p.name}\nK−BB ${pctF(p.x)} · xwOBA ${f3(p.y)}`
  // League trend: least squares of xwOBA on K−BB% across the pool (him excluded). His gap from the line = contact quality beyond what his K−BB% alone suggests.
  const fit = ols(pts)
  const expY = fit ? fit.a + fit.b * mx0 : null
  const gap = expY != null ? my0 - expY : null
  const trendTip = fit ? `League trend (least squares, ${pts.length} pitchers)\nxwOBA = ${fit.a.toFixed(3)} ${fit.b < 0 ? '−' : '+'} ${Math.abs(fit.b).toFixed(3)} × K−BB%\nr = ${fit.r.toFixed(2)}` : ''
  const xTicks = Array.from({ length: 12 }, (_, i) => -0.05 + i * 0.05).filter(v => v >= xl && v <= xh)
  const yTicks = Array.from({ length: 30 }, (_, i) => 0.200 + i * 0.020).filter(v => v >= yl && v <= yh)
  const halo = { stroke: C.card, strokeWidth: 4, paintOrder: 'stroke' as const, strokeLinejoin: 'round' as const }
  const quad = (tx: number, ty: number, anchor: 'start' | 'end', t: string, fill: string) => <text x={tx} y={ty} textAnchor={anchor} fontSize={12} fontWeight={800} fill={fill} {...halo}>{t}</text>
  const key = (dot: React.ReactNode, label: string) => <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{dot}{label}</span>
  const dot = (bg: string, size = 10) => <i style={{ width: size, height: size, borderRadius: size, background: bg, display: 'inline-block' }} />
  return (
    <>
      <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> what kind of pitcher is he, and who looks most like him?</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', fontSize: 12, color: C.body, marginBottom: 8 }}>
        {key(dot(C.orange, 12), k.name)}
        {key(dot(C.ink), 'Closest three on this map')}
        {key(dot(C.stone), `Every other pitcher with ${'50+'} innings`)}
        {key(<i style={{ width: 18, height: 2, background: C.ink, opacity: 0.55, display: 'inline-block' }} />, 'League trend')}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Every pitcher by K−BB% and xwOBA allowed" style={{ display: 'block', maxWidth: 1200, margin: '0 auto' }}>
        <rect x={X(mx)} y={T} width={W - R - X(mx)} height={Y(my) - T} fill={C.orangeTint} />
        <rect x={L} y={Y(my)} width={X(mx) - L} height={H - B - Y(my)} fill={C.blueTint} />
        {xTicks.map(v => <g key={`xt${v}`}><line x1={X(v)} x2={X(v)} y1={T} y2={H - B} stroke={C.line} /><text x={X(v)} y={H - B + 16} textAnchor="middle" fontSize={11} fill={C.mute}>{Math.round(v * 100)}%</text></g>)}
        {yTicks.map(v => <g key={`yt${v}`}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={C.line} /><text x={L - 6} y={Y(v) + 4} textAnchor="end" fontSize={11} fill={C.mute}>{f3(v)}</text></g>)}
        <line x1={X(mx)} x2={X(mx)} y1={T} y2={H - B} stroke={C.lineStrong} />
        <line x1={L} x2={W - R} y1={Y(my)} y2={Y(my)} stroke={C.lineStrong} />
        {pts.map(p => nearIds.has(p.id) ? null : <circle key={p.id} cx={X(p.x)} cy={Y(p.y)} r={3.5} fill={C.stone} fillOpacity={0.7} />)}
        {fit && (() => {
          // Drawn only across the K−BB% range where pitchers actually are.
          const a = Math.min(...pts.map(p => p.x)), b = Math.max(...pts.map(p => p.x))
          const ya = fit.a + fit.b * a, yb = fit.a + fit.b * b
          const tx = X(a + (b - a) * 0.8), ty = Y(fit.a + fit.b * (a + (b - a) * 0.8))
          const ang = (Math.atan2(Y(yb) - Y(ya), X(b) - X(a)) * 180) / Math.PI
          return <g data-tip={trendTip}>
            <line x1={X(a)} y1={Y(ya)} x2={X(b)} y2={Y(yb)} stroke={C.ink} strokeWidth={2} strokeOpacity={0.55} />
            <line x1={X(a)} y1={Y(ya)} x2={X(b)} y2={Y(yb)} stroke="transparent" strokeWidth={16} />
            <text x={tx} y={ty - 7} transform={`rotate(${ang.toFixed(1)} ${tx} ${ty})`} textAnchor="middle" fontSize={12} fontWeight={800} fill={C.body} {...halo}>League trend</text>
          </g>
        })()}
        {quad(W - R - 8, T + 18, 'end', 'Controls the at-bat, limits contact', C.orangeText)}
        {quad(L + 8, T + 18, 'start', 'Gets by on soft contact', C.mute)}
        {quad(W - R - 8, H - B - 10, 'end', 'Misses bats, but hit hard when hit', C.mute)}
        {quad(L + 8, H - B - 10, 'start', 'Walks hitters and gets hit', C.blueText)}
        <text x={X(mx) + 4} y={H - B - 26} fontSize={10} fill={C.faint} {...halo}>median</text>
        {expY != null && gap != null && Math.abs(Y(expY) - Y(my0)) > 4 && <>
          <line x1={X(mx0)} x2={X(mx0)} y1={Y(expY)} y2={Y(my0)} stroke={C.orange} strokeWidth={2} />
          <text x={X(mx0) + (right ? -6 : 6)} y={(Y(expY) + Y(my0)) / 2 + 4} textAnchor={right ? 'end' : 'start'} fontSize={11} fontWeight={800} fill={C.orangeText} {...halo}>{gap > 0 ? '+' : '−'}{f3(Math.abs(gap))} vs trend</text>
        </>}
        {grp.map((g, i) => {
          const ly = cy0 + i * 18, isMe = g.p.id === me.id
          return (
            <g key={`l${g.p.id}`}>
              <line x1={g.px} y1={g.py} x2={lx} y2={ly - 4} stroke={isMe ? C.orange : C.mute} />
              <text x={right ? lx + 4 : lx - 4} y={ly} textAnchor={right ? 'start' : 'end'} fontSize={isMe ? 14 : 12} fontWeight={isMe ? 800 : 600} fill={isMe ? C.orangeText : C.ink} {...halo}>{g.p.name}</text>
            </g>
          )
        })}
        {near.map(p => <circle key={`n${p.id}`} cx={X(p.x)} cy={Y(p.y)} r={5.5} fill={C.ink} stroke={C.card} strokeWidth={2} />)}
        <circle cx={X(mx0)} cy={Y(my0)} r={9} fill={C.orange} stroke={C.card} strokeWidth={2.5} />
        {/* Hover targets: bigger than the dots, drawn last so they sit on top. */}
        {pts.map(p => <circle key={`h${p.id}`} cx={X(p.x)} cy={Y(p.y)} r={9} fill="transparent" data-tip={tip(p)} />)}
        <circle cx={X(mx0)} cy={Y(my0)} r={14} fill="transparent" data-tip={tip({ name: me.name, x: mx0, y: my0 })} />
        <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" fontSize={12} fontWeight={700} fill={C.mute}>K−BB% → more strikeouts than walks</text>
        <text transform={`translate(12 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" fontSize={12} fontWeight={700} fill={C.mute}>xwOBA allowed · softer contact ↑</text>
      </svg>
      {!plain && gap != null && expY != null && (
        <p style={{ fontSize: 13, color: C.body, margin: '8px 0 0' }}>
          For his K−BB% ({pctF(mx0)}), the league trend line sits at a <b style={{ color: C.ink }}>{f3(expY)}</b> xwOBA. His is <b style={{ color: C.ink }}>{f3(my0)}</b>:{' '}
          <b style={{ color: Math.abs(gap) < 0.005 ? C.body : gap < 0 ? C.goodText : C.badText }}>{Math.abs(gap) < 0.005 ? 'right on the line' : `${f3(Math.abs(gap))} ${gap < 0 ? 'softer' : 'harder'} contact than the line`}</b>.
        </p>
      )}
      <p className="pd-tip">The grey lines are the league medians. Orange corner: better than the median on both; blue corner: worse on both. The orange tick is his distance from the trend line. Hover or tap any dot for the pitcher.</p>
      <details className="pd-read"><summary>How to read this</summary><ul>
        <li>Right = more strikeouts relative to walks (K−BB%). Up = softer contact allowed (lower xwOBA).</li>
        <li>The medians split the league into four kinds of pitcher, named in each corner.</li>
        <li>The trend line is a straight-line fit through every dot (hover it for the formula). Above the line = softer contact than his strikeout-to-walk profile would suggest.</li>
        <li>“Closest” means nearest on these two measures only, scaled to the chart, not the same pitch mix.</li></ul></details>
      <p className="pd-src">{k.season} MLB, {pts.length + 1} pitchers. K−BB% from the MLB Stats API; xwOBA allowed from Baseball Savant.</p>
    </>
  )
}
