'use client'

// src/components/spray-lab/LeagueChart.tsx
//
// The league view's main chart: one dot per hitter. Across: how often he pulls fly balls and line drives (share of his balls in play). Up: how many points of wOBA on contact his results ran above or below Statcast's number
// (what happened minus xwOBA; the default, because it does not depend on our model). A toggle offers our experimental spray gap instead once sxwOBA is published. Beside it a read-out says, in the filtered hitters' own numbers,
// how strong the link is, whether it holds with power kept roughly fixed, and whether either measure repeats from last season. Props are plain data. Describes hitters who already played; nothing looks forward.

import { useMemo, useState } from 'react'
import { BODY, INK, LINE, ORANGE, ORANGE_TEXT, SOFT, diffColour, fmtN, pct1, pts } from './format'
import { loess } from '@/lib/spray-lab/hex'
import { olsFit, repeatability } from '@/lib/spray-lab/league'
import type { Placed } from './charts'
import type { SprayRow } from '@/lib/spray-lab/data'

const evColour = (ev: number | null): string => {
  if (ev == null) return '#B0A898'
  const t = Math.min(1, Math.max(0, (ev - 98) / 12))
  const a = [217, 212, 199], m = [138, 130, 117], b = [26, 26, 26]
  const [p, q, u] = t < 0.5 ? [a, m, t * 2] : [m, b, (t - 0.5) * 2]
  return `rgb(${[0, 1, 2].map(k => Math.round(p[k] + (q[k] - p[k]) * u)).join(',')})`
}

export default function LeagueChart({ rows, allRows, season, open, selectedId, onSelect, colourBy }: {
  rows: Placed[]; allRows: SprayRow[]; season: number; open: boolean; selectedId: number | null; onSelect: (id: number) => void; colourBy: 'ev90' | 'diff'
}) {
  const [yMode, setYMode] = useState<'results' | 'model'>('results')
  const [hoverId, setHoverId] = useState<number | null>(null)
  const mode = open ? yMode : 'results'
  const yName = mode === 'model' ? 'Spray gap (experimental)' : 'What happened minus Statcast’s number'

  const items = useMemo(() => rows.flatMap(r => {
    const y = mode === 'model' ? r.gap : r.resid
    return r.pullFlyLineRate == null || y == null ? [] : [{ r, x: r.pullFlyLineRate * 100, y: y * 1000 }]
  }), [rows, mode])
  const fit = useMemo(() => olsFit(items.map(i => ({ x: i.x, y: i.y }))), [items])
  const trend = useMemo(() => loess(items.map(i => ({ x: i.x, y: i.y }))), [items])
  const byPower = useMemo(() => [1, 2, 3, 4].flatMap(g => { const f = olsFit(items.filter(i => i.r.powerGroup === g).map(i => ({ x: i.x, y: i.y }))); return f && f.n >= 25 ? [{ g, per5: f.slope * 5, n: f.n }] : [] }), [items])
  const rep = useMemo(() => repeatability(allRows, season), [allRows, season])
  const meanX = items.length ? items.reduce((a, i) => a + i.x, 0) / items.length : 0
  const meanY = items.length ? items.reduce((a, i) => a + i.y, 0) / items.length : 0

  const W = 640, H = 430, L = 56, R = 16, T = 16, B = 48
  const xs = items.map(i => i.x), ys = items.map(i => i.y)
  const xLo = xs.length ? Math.floor(Math.min(...xs) - 1) : 0, xHi = xs.length ? Math.ceil(Math.max(...xs) + 1) : 1
  const yAbs = ys.length ? Math.max(40, Math.ceil(Math.max(...ys.map(Math.abs)) / 20) * 20) : 40
  const X = (v: number) => L + ((v - xLo) / (xHi - xLo)) * (W - L - R)
  const Y = (v: number) => T + ((yAbs - v) / (2 * yAbs)) * (H - T - B)
  const hp = items.find(i => i.r.batterId === (hoverId ?? selectedId)) ?? null
  const rank = (id: number) => 1 + items.filter(i => i.x > (items.find(j => j.r.batterId === id)?.x ?? 0)).length
  const pill = (on: boolean): React.CSSProperties => ({ border: `1.5px solid ${on ? INK : LINE}`, background: on ? INK : '#fff', color: on ? '#fff' : INK, borderRadius: 4, padding: '7px 12px', fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' })

  if (items.length < 10) return <div style={{ fontSize: 14, color: BODY }}>Too few hitters meet the filters to draw this.</div>
  const per5 = fit ? fit.slope * 5 : null
  const share = fit ? fit.r * fit.r : null
  return (
    <div className="spl-lc">
      <div>
        {open && (
          <div role="group" aria-label="What the up axis shows" style={{ display: 'flex', gap: 6, margin: '0 0 8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, fontWeight: 800, color: BODY }}>Up axis</span>
            <button type="button" aria-pressed={mode === 'results'} onClick={() => setYMode('results')} style={pill(mode === 'results')}>What happened minus Statcast</button>
            <button type="button" aria-pressed={mode === 'model'} onClick={() => setYMode('model')} style={pill(mode === 'model')}>Our spray gap (experimental)</button>
          </div>
        )}
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`One dot per hitter: share of balls in play that are pulled fly balls and line drives against ${yName.toLowerCase()}, ${items.length} hitters`} style={{ display: 'block' }} onMouseLeave={() => setHoverId(null)}>
          {Array.from({ length: (2 * yAbs) / 20 + 1 }, (_, i) => -yAbs + 20 * i).map(t => <g key={t}><line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} stroke={t === 0 ? INK : LINE} strokeDasharray={t === 0 ? '5 4' : undefined} /><text x={L - 6} y={Y(t) + 4} textAnchor="end" fontSize={11} fill={BODY}>{t === 0 ? '0' : `${t > 0 ? '+' : '−'}${Math.abs(t)}`}</text></g>)}
          {Array.from({ length: Math.floor((xHi - xLo) / 2) + 1 }, (_, i) => xLo + i * 2).map(t => <text key={t} x={X(t)} y={H - 28} textAnchor="middle" fontSize={11} fill={BODY}>{t}%</text>)}
          <line x1={X(meanX)} x2={X(meanX)} y1={T} y2={H - B} stroke={INK} strokeOpacity={0.55} strokeDasharray="4 4" />
          <text x={X(meanX) + 4} y={T + 10} fontSize={10.5} fontWeight={800} fill={INK}>League average {meanX.toFixed(1)}%</text>
          <line x1={L} x2={W - R} y1={Y(meanY)} y2={Y(meanY)} stroke={ORANGE_TEXT} strokeOpacity={0.7} strokeDasharray="2 4" />
          <text x={W - R - 4} y={Y(meanY) - 5} textAnchor="end" fontSize={10.5} fontWeight={800} fill={ORANGE_TEXT}>League average {pts(meanY / 1000)}</text>
          {items.map(i => (
            <circle key={i.r.batterId} cx={X(i.x)} cy={Y(i.y)} r={i.r.batterId === selectedId ? 7.5 : 5} fill={colourBy === 'ev90' ? evColour(i.r.ev90) : diffColour(i.y / 1000)} fillOpacity={0.92} stroke={i.r.batterId === selectedId ? INK : '#fff'} strokeWidth={i.r.batterId === selectedId ? 2.5 : 0.9}
              onMouseEnter={() => setHoverId(i.r.batterId)} onClick={() => onSelect(i.r.batterId)} style={{ cursor: 'pointer' }} />
          ))}
          {trend && <polyline points={trend.map(t => `${X(t.x).toFixed(1)},${Y(Math.max(-yAbs, Math.min(yAbs, t.y))).toFixed(1)}`).join(' ')} fill="none" stroke={ORANGE} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />}
          <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" fontSize={11.5} fontWeight={800} fill={BODY}>Share of his balls in play that are pulled fly balls and line drives</text>
          <text transform={`translate(13 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" fontSize={11.5} fontWeight={800} fill={BODY}>{mode === 'model' ? 'Spray gap' : 'Results vs Statcast'} (points of wOBA)</text>
        </svg>
        <div aria-live="polite" style={{ minHeight: 56, background: SOFT, borderRadius: 6, padding: '10px 12px', fontSize: 13.5, color: BODY, lineHeight: 1.5, marginTop: 6 }}>
          {hp ? <><b style={{ color: INK }}>{hp.r.name ?? '—'}</b> {hp.r.team ?? ''} · pulls the air {pct1(hp.r.pullFlyLineRate)} of his balls in play (rank {rank(hp.r.batterId)} of {items.length}) · {mode === 'model' ? 'spray gap' : 'results vs Statcast'} <b style={{ color: INK }}>{pts(hp.y / 1000)}</b> · power group {hp.r.powerGroup ?? '—'} · n = {fmtN(hp.r.bbe)} balls in play. Click to open him.</>
            : <>Move over a dot for a hitter; click one to open him. Colour: {colourBy === 'ev90' ? 'light is a lower 90th-percentile exit speed (98 mph), dark is higher (110 mph)' : 'orange is above Statcast’s number, slate is below'}.</>}
        </div>
        <p style={{ margin: '8px 0 0', fontSize: 12.5, lineHeight: 1.5, color: BODY }}>One dot per hitter with the minimum balls in play, {season}. The orange line is a smooth trend through the dots. Results are wOBA on contact (balls in play only); the league’s average gap is above zero in every season because Statcast’s number is built from a slightly different set of balls. Hitters with few balls in play move around more than the rest.</p>
      </div>

      <div className="spl-readout">
        <div style={{ fontSize: 11, letterSpacing: '.14em', fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase' }}>Read-out, {season}</div>
        <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-.02em', color: INK, lineHeight: 1.1, margin: '4px 0' }}>{per5 == null ? '—' : pts(per5 / 1000)}</div>
        <p style={{ margin: '0 0 10px', fontSize: 14, lineHeight: 1.5, color: BODY }}>for every 5 points more pulled air, across {fmtN(items.length)} hitters. {share == null ? '' : <>{share < 0.05 ? 'A weak link' : share < 0.2 ? 'A modest link' : 'A clear link'}: how often a hitter pulls the air explains about {Math.max(0, Math.round(share * 100))}% of the differences between hitters.</>}</p>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
          <tbody>
            <tr><td style={td}>Same power group only</td><td style={{ ...td, textAlign: 'right', fontWeight: 800, color: INK }}>{byPower.length ? `${pts(Math.min(...byPower.map(b => b.per5)) / 1000)} to ${pts(Math.max(...byPower.map(b => b.per5)) / 1000)}` : '—'}</td></tr>
            <tr><td style={td}>Pull rate repeats next year?</td><td style={{ ...td, textAlign: 'right', fontWeight: 800, color: INK }}>{rep ? `yes, r = ${rep.pullR.toFixed(2)}` : '—'}</td></tr>
            <tr><td style={td}>The gap repeats next year?</td><td style={{ ...td, textAlign: 'right', fontWeight: 800, color: INK }}>{rep ? `barely, r = ${rep.residR.toFixed(2)}` : '—'}</td></tr>
          </tbody>
        </table>
        <p style={{ margin: '10px 0 0', fontSize: 12.5, lineHeight: 1.5, color: BODY }}>{rep ? <>Repeat figures use the {fmtN(rep.n)} hitters with enough balls in play in both {season - 1} and {season}. </> : null}r runs from 0 (no link) to 1 (a perfect line). The power-group range is the same measure inside each of the four power groups. This describes what has already happened; it is not a forecast.</p>
        {open && <p style={{ margin: '8px 0 0', fontSize: 12.5, lineHeight: 1.5, color: ORANGE_TEXT, fontWeight: 700 }}>Our sxwOBA is experimental: it did not beat Statcast’s xwOBA in our test.</p>}
      </div>
    </div>
  )
}
const td: React.CSSProperties = { padding: '7px 0', borderTop: `1px solid ${LINE}`, color: BODY }
