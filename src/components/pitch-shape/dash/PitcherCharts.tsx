'use client'

// src/components/pitch-shape/dash/PitcherCharts.tsx
//
// Pitch Shape Lab dashboard (v4), a pitcher's "Over the season" tab (George, 2026-12-10: "how his shape has developed since 2024, how it changed per level"):
//   ShapeTrail   his average shape on this pitch, season by season and level by level, as a trail on the movement plot, with small charts of speed, arm angle, ride, run and whiffs
//                per swing under it. Reads pitcherYears (pitch_shape_pitcher at MLB, pitch_shape_pitcher_milb in the minors); a season or level with no rows is simply absent.
//   MonthCharts  the same pitch month by month (pitcherMonths, MLB, latest season and the one before): speed, ride, run and whiffs per swing against his season average, with the
//                ±1 mph / ±1 in band the lab flags changes at; thin months hollow, last season faint.
// Describes what changed and what happened, not why, and not what comes next.
import { useEffect, useMemo, useState } from 'react'
import { C } from '@/components/team/ui'
import { pitcherMonths, pitcherYears, type MonthRow, type MonthsResult, type YearRow } from '@/app/mlb/lab/pitch-shape/actions'
import { log } from '@/lib/log'
import type { Board, BoardRow } from '@/lib/pitch-shape/results'
import { MATCHED_LEVEL_RUNS } from '@/lib/pitch-shape/results-math'
import { SD, shapeDistance } from '@/lib/milb-shape/closest'
import { Face } from './storyKit'
import { BOARD_CHART_CSS } from './BoardCharts'

const LEVELS: { key: string; label: string; colour: string }[] = [
  { key: 'mlb', label: 'MLB', colour: C.orange },
  { key: 'aaa', label: 'Triple-A', colour: C.blue },
  { key: 'fsl', label: 'Florida State League', colour: C.stone },
]
const FIRST = 2024
const MIN_SEASON = 100, MIN_MONTH = 50, MIN_SWINGS = 40

type Pt = YearRow & { level: string; colour: string; label: string }

/** a small line chart: one series per key, x = categories in order, y auto; hollow points for thin samples; optional reference value with a ± band */
function Mini({ title, unit, xs, series, fmt, ref, band }: {
  title: string; unit: string; xs: string[]
  series: { colour: string; faint?: boolean; pts: { i: number; v: number | null; thin?: boolean; tip: string }[] }[]
  fmt: (v: number) => string; ref?: number | null; band?: number
}) {
  const vals = series.flatMap(s => s.pts.map(p => p.v)).filter((v): v is number => v != null)
  if (ref != null) vals.push(ref - (band ?? 0), ref + (band ?? 0))
  if (!vals.length) return <div className="pc-mini"><div className="pc-mt">{title}</div><p className="pc-none">No {title.toLowerCase()} with enough pitches.</p></div>
  let lo = Math.min(...vals), hi = Math.max(...vals)
  const pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.05 || 1; lo -= pad; hi += pad
  const W = 240, H = 96, L = 40, R = 20, T = 10, B = 20
  const X = (i: number) => L + (xs.length === 1 ? (W - L - R) / 2 : (i / (xs.length - 1)) * (W - L - R))
  const Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  return (
    <div className="pc-mini">
      <div className="pc-mt">{title} <span>{unit}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} by ${xs.length > 6 ? 'month' : 'season'}: ${series[series.length - 1]?.pts.map(p => p.tip).join('; ')}`}>
        {ref != null && band != null && <rect x={L} width={W - L - R} y={Y(ref + band)} height={Math.max(0, Y(ref - band) - Y(ref + band))} fill={C.sand} />}
        {ref != null && <line x1={L} x2={W - R} y1={Y(ref)} y2={Y(ref)} stroke={C.stone} strokeDasharray="4 3" />}
        <text x={L - 6} y={Y(hi - pad) + 4} textAnchor="end" fontSize={11} fill={C.mute}>{fmt(hi - pad)}</text>
        <text x={L - 6} y={Y(lo + pad) + 4} textAnchor="end" fontSize={11} fill={C.mute}>{fmt(lo + pad)}</text>
        {xs.map((x, i) => <text key={x + i} x={X(i)} y={H - 6} textAnchor={xs.length > 1 && i === xs.length - 1 ? 'end' : xs.length > 1 && i === 0 ? 'start' : 'middle'} fontSize={11} fill={C.mute}>{x}</text>)}
        {series.map((s, k) => {
          const pts = s.pts.filter(p => p.v != null)
          return <g key={k} opacity={s.faint ? 0.35 : 1}>
            <polyline fill="none" stroke={s.colour} strokeWidth={2} points={pts.map(p => `${X(p.i)},${Y(p.v as number)}`).join(' ')} />
            {pts.map(p => <circle key={p.i} cx={X(p.i)} cy={Y(p.v as number)} r={4} fill={p.thin ? C.card : s.colour} stroke={s.colour} strokeWidth={1.5}><title>{p.tip}</title></circle>)}
          </g>
        })}
      </svg>
    </div>
  )
}

/** his shape on this pitch since 2024, at each level he threw it */
export function ShapeTrail({ id, type, lc, name }: { id: number; type: string; lc: string; name: string }) {
  const [pts, setPts] = useState<Pt[] | null | undefined>(undefined)
  const [locked, setLocked] = useState(false)
  useEffect(() => {
    let live = true
    setPts(undefined)
    Promise.all(LEVELS.map(l => pitcherYears({ id, type, level: l.key }).then(r => ({ l, r }))))
      .then(all => {
        if (!live) return
        if (all.some(a => !a.r.ok && a.r.error === 'pro')) setLocked(true)
        setPts(all.flatMap(({ l, r }) => (r.ok ? r.rows.filter(x => x.season >= FIRST).map(x => ({ ...x, level: l.key, colour: l.colour, label: l.label })) : [])))
      })
      .catch(e => { log.error('ShapeTrail', 'pitcherYears failed', e instanceof Error ? e.message : String(e)); if (live) setPts(null) })
    return () => { live = false }
  }, [id, type])
  const seasons = useMemo(() => (pts ? [...new Set(pts.map(p => p.season))].sort() : []), [pts])
  if (pts === undefined) return <div className="pc-card"><p className="pc-none">Reading his {lc} since {FIRST}…</p></div>
  if (locked && !pts?.length) return <div className="pc-card"><p className="pc-none">His {lc} season by season is part of Pro.</p></div>
  if (!pts || !pts.length) return <div className="pc-card"><p className="pc-none">We hold no season of his {lc}s since {FIRST}. Nothing is estimated in its place.</p></div>
  // the movement plot: one point per season and level, MLB seasons joined in order
  const hbs = pts.map(p => p.hb), ivbs = pts.map(p => p.ivb)
  const cx = (Math.min(...hbs) + Math.max(...hbs)) / 2, cy = (Math.min(...ivbs) + Math.max(...ivbs)) / 2
  const half = Math.max(3, (Math.max(...hbs) - Math.min(...hbs)) / 2 + 1.5, (Math.max(...ivbs) - Math.min(...ivbs)) / 2 + 1.5)
  const S = 300, P = 34
  const X = (hb: number) => P + ((hb - (cx - half)) / (2 * half)) * (S - 2 * P)
  const Y = (ivb: number) => P + (1 - (ivb - (cy - half)) / (2 * half)) * (S - 2 * P)
  const ticks = (c: number) => { const out: number[] = []; for (let v = Math.ceil(c - half); v <= c + half; v++) if (v % (half > 6 ? 4 : 2) === 0) out.push(v); return out }
  const byLevel = LEVELS.map(l => ({ ...l, rows: pts.filter(p => p.level === l.key).sort((a, b) => a.season - b.season) })).filter(l => l.rows.length)
  const mlb = byLevel.find(l => l.key === 'mlb')?.rows ?? []
  const first = mlb[0], last = mlb[mlb.length - 1]
  const moved = first && last && first !== last ? { ivb: last.ivb - first.ivb, hb: last.hb - first.hb, velo: last.velo - first.velo, slot: last.slot - first.slot } : null
  const sgn = (v: number, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`
  const xs = seasons.map(String)
  const line = (get: (r: Pt) => number | null) => byLevel.map(l => ({ colour: l.colour, pts: l.rows.map(r => ({ i: seasons.indexOf(r.season), v: get(r), thin: r.nPitches < MIN_SEASON, tip: `${l.label} ${r.season}: ${get(r)?.toFixed(1) ?? 'none'} (${r.nPitches} pitches)` })) }))
  return (
    <section className="pc-card">
      <h3>How his {lc} has developed since {FIRST}</h3>
      <p className="pc-q">{moved ? <>From {first.season} to {last.season} at MLB his average {lc} moved <b>{sgn(moved.ivb)} in of ride</b> and <b>{sgn(moved.hb)} in of run</b>, at <b>{sgn(moved.velo)} mph</b> and <b>{sgn(moved.slot, 0)}°</b> of arm angle.</> : <>Each point is his average {lc} for one season at one level.</>}</p>
      <div className="pc-trail">
        <svg viewBox={`0 0 ${S} ${S}`} className="pc-move" role="img" aria-label={`${name}'s average ${lc} by season and level: ${pts.map(p => `${p.label} ${p.season} ride ${p.ivb.toFixed(1)} run ${p.hb.toFixed(1)}`).join('; ')}`}>
          <defs><marker id="pc-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill={C.orange} /></marker></defs>
          {ticks(cx).map(t => <g key={`x${t}`}><line x1={X(t)} x2={X(t)} y1={P} y2={S - P} stroke={C.line} /><text x={X(t)} y={S - P + 14} fontSize={11} textAnchor="middle" fill={C.mute}>{t}</text></g>)}
          {ticks(cy).map(t => <g key={`y${t}`}><line y1={Y(t)} y2={Y(t)} x1={P} x2={S - P} stroke={C.line} /><text x={P - 5} y={Y(t) + 4} fontSize={11} textAnchor="end" fill={C.mute}>{t}</text></g>)}
          <text x={S / 2} y={S - 4} fontSize={11} textAnchor="middle" fill={C.mute}>Run, in (arm side →)</text>
          <text x={10} y={S / 2} fontSize={11} textAnchor="middle" fill={C.mute} transform={`rotate(-90 10 ${S / 2})`}>Ride, in</text>
          {byLevel.map(l => l.rows.length > 1 && <polyline key={l.key} fill="none" stroke={l.colour} strokeWidth={2} strokeOpacity={0.7} markerEnd={l.key === 'mlb' ? 'url(#pc-arrow)' : undefined}
            points={l.rows.map(r => `${X(r.hb)},${Y(r.ivb)}`).join(' ')} />)}
          {(() => { const placed: { x: number; y: number }[] = []; return byLevel.flatMap(l => l.rows.map(r => {
            const px = X(r.hb), py = Y(r.ivb), clash = placed.some(q => Math.abs(q.x - px) < 34 && Math.abs(q.y - py) < 18)
            placed.push({ x: px, y: py })
            return <g key={`${l.key}${r.season}`}>
            <circle cx={X(r.hb)} cy={Y(r.ivb)} r={r.nPitches < MIN_SEASON ? 5 : 7} fill={r.nPitches < MIN_SEASON ? C.card : l.colour} stroke={l.colour} strokeWidth={2}><title>{`${l.label} ${r.season}: ride ${r.ivb.toFixed(1)} in, run ${r.hb.toFixed(1)} in, ${r.velo.toFixed(1)} mph, ${r.nPitches} pitches`}</title></circle>
            <text x={clash ? px - 9 : px + 9} y={clash ? py + 17 : py - 7} textAnchor={clash ? 'end' : 'start'} fontSize={11} fontWeight={700} fill={C.ink}>{`${r.season}${l.key === 'mlb' ? '' : ` ${l.key.toUpperCase()}`}`}</text>
          </g>
          })) })()}
        </svg>
        <div className="pc-minis">
          <Mini title="Speed" unit="mph" xs={xs} series={line(r => r.velo)} fmt={v => v.toFixed(1)} />
          <Mini title="Arm angle" unit="°" xs={xs} series={line(r => r.slot)} fmt={v => v.toFixed(0)} />
          <Mini title="Ride" unit="in" xs={xs} series={line(r => r.ivb)} fmt={v => v.toFixed(1)} />
          <Mini title="Run" unit="in" xs={xs} series={line(r => r.hb)} fmt={v => v.toFixed(1)} />
          <Mini title="Whiffs per swing" unit="%" xs={xs} series={line(r => (r.nSwings >= MIN_SWINGS ? (100 * r.nWhiffs) / r.nSwings : null))} fmt={v => v.toFixed(0)} />
        </div>
      </div>
      <div className="pc-key">{byLevel.map(l => <span key={l.key}><i style={{ background: l.colour }} />{l.label}</span>)}<span><i style={{ background: C.card, border: `2px solid ${C.mute}` }} />Under {MIN_SEASON} pitches (thin)</span></div>
      <details className="pc-foot"><summary>How to read this</summary>His average {lc} in each season we hold from {FIRST}, at MLB (pitch_shape_pitcher) and in the minors (pitch_shape_pitcher_milb, {byLevel.some(l => l.key !== 'mlb') ? 'only the seasons loaded so far' : 'no minor-league seasons loaded for him'}). Whiffs per swing needs {MIN_SWINGS}+ swings. Ride and run are measured the same way at every level, but parks and tracking systems differ between levels.</details>
    </section>
  )
}

const MONTHS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** the latest season month by month against his season average, last season faint behind it */
export function MonthCharts({ id, type, lc }: { id: number; type: string; lc: string }) {
  const [res, setRes] = useState<MonthsResult | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    pitcherMonths({ id, type }).then(r => { if (live) setRes(r) }).catch(e => { log.error('MonthCharts', 'pitcherMonths failed', e instanceof Error ? e.message : String(e)); if (live) setRes(null) })
    return () => { live = false }
  }, [id, type])
  if (!res || !res.ok || !res.seasons.length) return null   // the table below says why there is nothing
  const cur = res.seasons[res.seasons.length - 1], prev = res.seasons.length > 1 ? res.seasons[res.seasons.length - 2] : null
  const months = [...new Set(res.seasons.flatMap(s => s.months.map(m => m.month)))].sort((a, b) => a - b)
  const xs = months.map(m => MONTHS[m] ?? String(m))
  const full = cur.months.filter(m => m.n >= MIN_MONTH), n = full.reduce((t, m) => t + m.n, 0)
  const avg = (f: (m: MonthRow) => number) => (n ? full.reduce((t, m) => t + f(m) * m.n, 0) / n : null)
  const wr = (m: MonthRow) => (m.swings != null && m.whiffs != null && m.swings >= MIN_SWINGS ? (100 * m.whiffs) / m.swings : null)
  const sw = full.reduce((t, m) => t + (m.swings ?? 0), 0), wh = full.reduce((t, m) => t + (m.whiffs ?? 0), 0)
  const ser = (get: (m: MonthRow) => number | null) => [
    ...(prev ? [{ colour: C.stone, faint: true, pts: prev.months.map(m => ({ i: months.indexOf(m.month), v: get(m), thin: m.n < MIN_MONTH, tip: `${prev.season} ${MONTHS[m.month]}: ${get(m)?.toFixed(1) ?? 'none'} (${m.n} pitches)` })) }] : []),
    { colour: C.orange, pts: cur.months.map(m => ({ i: months.indexOf(m.month), v: get(m), thin: m.n < MIN_MONTH, tip: `${cur.season} ${MONTHS[m.month]}: ${get(m)?.toFixed(1) ?? 'none'} (${m.n} pitches)` })) },
  ]
  return (
    <section className="pc-card">
      <h3>{cur.season} month by month</h3>
      <p className="pc-q">Orange is {cur.season}{prev ? `, grey ${prev.season}` : ''}. The dashed line is his {cur.season} average; the shaded band is ±1 mph or ±1 in around it, the size the lab flags as a change.</p>
      <div className="pc-minis four">
        <Mini title="Speed" unit="mph" xs={xs} series={ser(m => m.speed)} fmt={v => v.toFixed(1)} ref={avg(m => m.speed)} band={1} />
        <Mini title="Ride" unit="in" xs={xs} series={ser(m => m.ivb)} fmt={v => v.toFixed(1)} ref={avg(m => m.ivb)} band={1} />
        <Mini title="Run" unit="in" xs={xs} series={ser(m => m.hb)} fmt={v => v.toFixed(1)} ref={avg(m => m.hb)} band={1} />
        <Mini title="Whiffs per swing" unit="%" xs={xs} series={ser(wr)} fmt={v => v.toFixed(0)} ref={sw >= MIN_SWINGS ? (100 * wh) / sw : null} />
      </div>
      <details className="pc-foot"><summary>How to read this</summary>Hollow points: under {MIN_MONTH} {lc}s that month (left out of the average). Whiffs per swing needs {MIN_SWINGS}+ swings in the month. Hover or tap a point for its numbers; the table below has every month.</details>
    </section>
  )
}

export const PITCHER_CHART_CSS = `
.pc-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:12px 16px;margin:0 0 12px}
.pc-card h3{margin:0 0 4px;font-size:16px;font-weight:700;color:${C.ink}}
.pc-q{margin:0 0 12px;font-size:13px;line-height:1.5;color:${C.body}}
.pc-none{margin:0;font-size:13px;color:${C.body}}
.pc-trail{display:grid;grid-template-columns:minmax(240px,320px) 1fr;gap:16px;align-items:start}
.pc-move{width:100%;height:auto;display:block}
.pc-minis{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px}
.pc-minis.four{grid-template-columns:repeat(4,minmax(0,1fr))}
.pc-mini{border:1px solid ${C.line};border-radius:6px;padding:6px 8px}
.pc-mini svg{width:100%;height:auto;display:block}
.pc-mt{font-size:12px;font-weight:700;color:${C.ink};margin-bottom:2px}.pc-mt span{font-weight:500;color:${C.mute}}
.pc-key{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:12px;font-size:12px;color:${C.body}}
.pc-key i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:-1px}
.pc-foot{margin:8px 0 0;font-size:12px;line-height:1.5;color:${C.mute};max-width:1000px}
.pc-foot summary{cursor:pointer;font-weight:700;color:${C.body};min-height:28px;display:flex;align-items:center}
.pc-table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
.pc-table th{font-size:11px;font-weight:700;color:${C.mute};text-align:right;padding:4px 6px;border-bottom:1px solid ${C.lineStrong}}
.pc-table td{text-align:right;padding:6px;border-bottom:1px solid ${C.line}}
.pc-table th:first-child,.pc-table td:first-child{text-align:left}
.pc-table td:first-child button{all:unset;cursor:pointer;font-weight:700;color:${C.ink}} .pc-table td:first-child span{color:${C.mute};font-size:12px}
.pc-table tr.me td{background:${C.orangeTint};font-weight:700}
.pc-table tr.thin td{color:${C.faint}}
.pc-table tbody tr:not(.me):hover td{background:${C.soft};cursor:pointer}
@media(max-width:760px){.pc-trail{grid-template-columns:1fr}.pc-minis.four{grid-template-columns:repeat(2,minmax(0,1fr))}}
${BOARD_CHART_CSS}
`

// ---- How he lines up: pitchers with his speed and arm angle, and where the ones whose results ran ahead of their shape sat --------------------------------------------------

/** the steps the peer group widens through (speed mph, arm angle degrees) until it holds enough pitchers with a gap; the step used is printed */
const PEER_STEPS = [{ v: 1.5, s: 5 }, { v: 2.5, s: 8 }, { v: 3.5, s: 12 }]
const MIN_PEERS = 8, MIN_SIDE = 3

export function LinesUp({ board, row, lc, onOpen }: { board: Board; row: BoardRow; lc: string; onOpen: (id: number) => void }) {
  const [tip, setTip] = useState<number | null>(null)
  if (row.velo == null || row.slot == null) return null
  const me = { velo: row.velo, slot: row.slot, ivb: row.ivb, hb: row.hb }
  const others = board.rows.filter(r => r.pitcherId !== row.pitcherId && r.velo != null && r.slot != null)
  // the closest on physical shape alone (speed, ride, run, arm angle; the same spreads as the lab's "closest shape")
  const comps = others.map(r => ({ r, d: shapeDistance(me, { velo: r.velo as number, slot: r.slot as number, ivb: r.ivb, hb: r.hb }) })).sort((a, b) => a.d - b.d).slice(0, 8)
  // peers: his speed and arm angle, widened in fixed steps until there are enough with a gap
  let step = PEER_STEPS[0], peers: BoardRow[] = []
  for (const s of PEER_STEPS) {
    step = s
    peers = others.filter(r => Math.abs((r.velo as number) - me.velo) <= s.v && Math.abs((r.slot as number) - me.slot) <= s.s && r.gap != null)
    if (peers.length >= MIN_PEERS) break
  }
  const ahead = peers.filter(r => r.verdict === 'ahead'), behind = peers.filter(r => r.verdict === 'behind')
  const mean = (rs: BoardRow[], f: (r: BoardRow) => number) => rs.reduce((t, r) => t + f(r), 0) / rs.length
  const aC = ahead.length >= MIN_SIDE ? { hb: mean(ahead, r => r.hb), ivb: mean(ahead, r => r.ivb) } : null
  const bC = behind.length >= MIN_SIDE ? { hb: mean(behind, r => r.hb), ivb: mean(behind, r => r.ivb) } : null
  const all = [...peers, row]
  const hbs = all.map(r => r.hb), ivbs = all.map(r => r.ivb)
  const cx = (Math.min(...hbs) + Math.max(...hbs)) / 2, cy = (Math.min(...ivbs) + Math.max(...ivbs)) / 2
  const half = Math.max(3, (Math.max(...hbs) - Math.min(...hbs)) / 2 + 1, (Math.max(...ivbs) - Math.min(...ivbs)) / 2 + 1)
  const S = 320, P = 34
  const X = (hb: number) => P + ((hb - (cx - half)) / (2 * half)) * (S - 2 * P)
  const Y = (ivb: number) => P + (1 - (ivb - (cy - half)) / (2 * half)) * (S - 2 * P)
  const tickStep = half > 6 ? 4 : 2
  const ticks = (c: number) => { const out: number[] = []; for (let v = Math.ceil(c - half); v <= c + half; v++) if (v % tickStep === 0) out.push(v); return out }
  const sgn = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`
  const col = (r: BoardRow) => (r.verdict === 'ahead' ? C.good : r.verdict === 'behind' ? C.bad : C.stone)
  const sel = tip != null ? peers.find(p => p.pitcherId === tip) ?? null : null
  const gapTxt = (g: number | null) => (g == null ? '—' : `${g > 0 ? '+' : g < 0 ? '−' : ''}${Math.abs(g).toFixed(2)}`)
  return (
    <section className="pc-card">
      <h3>How he lines up with pitchers who throw it like him</h3>
      <p className="pc-q">
        {peers.length} {lc}s on the board within ±{step.v} mph of his speed and ±{step.s}° of his arm angle.{' '}
        {aC ? <>The {ahead.length} whose results ran ahead of their shape averaged <b>{sgn(aC.ivb - row.ivb)} in of ride</b> and <b>{sgn(aC.hb - row.hb)} in of run</b> against his {lc}{bC ? <>; the {behind.length} whose results trailed averaged {sgn(bC.ivb - row.ivb)} in and {sgn(bC.hb - row.hb)} in</> : null}.</>
          : <>Fewer than {MIN_SIDE} of them ran ahead of their shape, so there is no group to set his shape against.</>}
      </p>
      <div className="pc-trail">
        <div>
          <div style={{ position: 'relative' }} onMouseLeave={() => setTip(null)}>
          <svg viewBox={`0 0 ${S} ${S}`} className="pc-move" role="img" aria-label={`Pitchers with his speed and arm angle by ride and run, coloured by whether their results ran ahead of their shape; ${row.name} ride ${row.ivb.toFixed(1)}, run ${row.hb.toFixed(1)}`}>
            <defs><marker id="lu-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill={C.ink} /></marker></defs>
            {ticks(cx).map(t => <g key={`x${t}`}><line x1={X(t)} x2={X(t)} y1={P} y2={S - P} stroke={C.line} /><text x={X(t)} y={S - P + 14} fontSize={11} textAnchor="middle" fill={C.mute}>{t}</text></g>)}
            {ticks(cy).map(t => <g key={`y${t}`}><line y1={Y(t)} y2={Y(t)} x1={P} x2={S - P} stroke={C.line} /><text x={P - 5} y={Y(t) + 4} fontSize={11} textAnchor="end" fill={C.mute}>{t}</text></g>)}
            <text x={S / 2} y={S - 4} fontSize={11} textAnchor="middle" fill={C.mute}>Run, in (arm side →)</text>
            <text x={10} y={S / 2} fontSize={11} textAnchor="middle" fill={C.mute} transform={`rotate(-90 10 ${S / 2})`}>Ride, in</text>
            {peers.map(p => <circle key={p.pitcherId} cx={X(p.hb)} cy={Y(p.ivb)} r={tip === p.pitcherId ? 7 : 5} fill={p.small ? C.card : col(p)} stroke={col(p)} strokeWidth={1.5} style={{ cursor: 'pointer' }}
              onClick={() => setTip(t => (t === p.pitcherId ? null : p.pitcherId))} onMouseEnter={() => setTip(p.pitcherId)} />)}
            {bC && <g><rect x={X(bC.hb) - 6} y={Y(bC.ivb) - 6} width={12} height={12} fill={C.card} stroke={C.bad} strokeWidth={2.5} transform={`rotate(45 ${X(bC.hb)} ${Y(bC.ivb)})`} /></g>}
            {aC && <g><rect x={X(aC.hb) - 6} y={Y(aC.ivb) - 6} width={12} height={12} fill={C.card} stroke={C.good} strokeWidth={2.5} transform={`rotate(45 ${X(aC.hb)} ${Y(aC.ivb)})`} />
              {Math.hypot(X(aC.hb) - X(row.hb), Y(aC.ivb) - Y(row.ivb)) > 18 && <line x1={X(row.hb)} y1={Y(row.ivb)} x2={X(aC.hb)} y2={Y(aC.ivb)} stroke={C.ink} strokeWidth={1.5} strokeDasharray="4 3" markerEnd="url(#lu-arrow)" />}</g>}
            <circle cx={X(row.hb)} cy={Y(row.ivb)} r={9} fill={C.orange} stroke={C.card} strokeWidth={2.5} />
            <text x={X(row.hb)} y={Y(row.ivb) - 14} textAnchor="middle" fontSize={12} fontWeight={800} fill={C.ink} stroke={C.card} strokeWidth={4} paintOrder="stroke" strokeLinejoin="round">{row.name.split(' ').slice(-1)[0]}</text>
          </svg>
          {sel && (() => { const fx = X(sel.hb) / S > 0.55, fy = Y(sel.ivb) / S > 0.55; return (
            <div className="bc-mini" role="dialog" aria-label={sel.name} onMouseEnter={() => setTip(sel.pitcherId)}
              style={{ left: `${(X(sel.hb) / S) * 100}%`, top: `${(Y(sel.ivb) / S) * 100}%`, transform: `translate(${fx ? 'calc(-100% - 12px)' : '12px'}, ${fy ? 'calc(-100% + 8px)' : '-8px'})` }}>
              <Face id={sel.pitcherId} name={sel.name} team={sel.teamAbbr} size={36} />
              <div className="bc-lines"><span>Ride {sel.ivb.toFixed(1)} in, run {sel.hb.toFixed(1)} in</span><span>{sel.velo?.toFixed(1)} mph · {sel.slot?.toFixed(0)}° arm angle</span><span>Gap {gapTxt(sel.gap)} runs per 100{sel.small ? ' · small sample' : ''}</span></div>
              <button type="button" className="bc-open" onClick={() => onOpen(sel.pitcherId)}>Open his story →</button>
            </div>) })()}
          </div>
          <div className="pc-key">
            <span><i style={{ background: C.orange }} />{row.name}</span><span><i style={{ background: C.good }} />Results ahead of their shape</span><span><i style={{ background: C.bad }} />Trailed their shape</span><span><i style={{ background: C.stone }} />About level</span>
            <span>◇ the average of each group</span>
          </div>
        </div>
        <div>
          <div className="pc-mt" style={{ marginBottom: 6 }}>Closest shapes on the board <span>speed, ride, run and arm angle</span></div>
          <div style={{ overflowX: 'auto' }}><table className="pc-table">
            <thead><tr><th>Pitcher</th><th>mph</th><th>Arm</th><th>Ride</th><th>Run</th><th>Gap</th></tr></thead>
            <tbody>
              <tr className="me"><td>{row.name}</td><td>{row.velo.toFixed(1)}</td><td>{row.slot.toFixed(0)}°</td><td>{row.ivb.toFixed(1)}</td><td>{row.hb.toFixed(1)}</td><td>{gapTxt(row.gap)}</td></tr>
              {comps.map(({ r }) => <tr key={r.pitcherId} onClick={() => onOpen(r.pitcherId)} className={r.small ? 'thin' : ''}>
                <td><button type="button" onClick={() => onOpen(r.pitcherId)}>{r.name}</button> <span>{r.teamAbbr}</span></td><td>{(r.velo as number).toFixed(1)}</td><td>{(r.slot as number).toFixed(0)}°</td><td>{r.ivb.toFixed(1)}</td><td>{r.hb.toFixed(1)}</td>
                <td style={{ color: col(r), fontWeight: 700 }}>{gapTxt(r.gap)}</td></tr>)}
            </tbody>
          </table></div>
        </div>
      </div>
      <details className="pc-foot"><summary>How to read this</summary>Gap: his runs saved per 100 minus what pitches with his shape, speed and arm angle produced, weighted by his sample; green ahead by more than {MATCHED_LEVEL_RUNS}, red behind by more. Hollow dots and greyed rows are small samples. The group averages describe where pitchers who got better or worse results than their shape sat this season; they do not show that moving his shape there would change his results (they differ in location, sequencing and much else, and a season’s gap drifts back toward zero). Closest shapes use the lab’s spreads: {SD.velo} mph, {SD.ivb} in of ride and run, {SD.slot}° of arm angle.</details>
    </section>
  )
}
