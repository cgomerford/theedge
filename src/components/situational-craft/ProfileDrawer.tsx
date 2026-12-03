'use client'

// src/components/situational-craft/ProfileDrawer.tsx
//
// The slide-over profile for one club or hitter: the six-pillar radar (percentiles within the pool), the environment waterfall (observed runs -> minus runner speed, outfield arms, outfield range, ballpark
// -> environment-adjusted runs), the park-fit badge (park-actual vs all-parks xSit+ v2), the outer-half spray picture (bases empty vs a runner to move) and the v1 runner conversions. Plain data in, no fetches.

import { useEffect } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BODY, GREY, INK, LINE, ORANGE, ORANGE_TEXT, SOFT, fmtN } from '../spray-lab/format'
import { sgn, type Row } from './model'
import type { ConvKind } from '@/lib/situational-craft/data'

const kicker: React.CSSProperties = { fontSize: 11, letterSpacing: '.14em', fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase' }
const sub: React.CSSProperties = { fontSize: 12.5, fontWeight: 800, color: INK, margin: '16px 0 4px' }
const note: React.CSSProperties = { margin: '6px 0 0', fontSize: 11.5, lineHeight: 1.5, color: GREY }
const KINDS: { k: ConvKind; label: string }[] = [
  { k: 'A', label: 'Runner on 3rd, < 2 outs: scored' }, { k: 'B', label: 'Runner on 2nd, < 2 outs: reached 3rd or scored' }, { k: 'C', label: 'Runner on 1st only, < 2 outs: reached scoring position' },
]

export type Axis = { label: string; pct: number | null; n: number | null }

/** a fan from home plate with the two average directions on outer-half pitches; negative = pulled, positive = opposite field */
function SprayFan({ empty, adv }: { empty: [number | null, number] | null; adv: [number | null, number] | null }) {
  const W = 300, H = 170, ox = W / 2, oy = H - 12, R = 140
  const ray = (deg: number) => { const a = ((deg - 90) * Math.PI) / 180; return [ox + R * Math.cos(a), oy + R * Math.sin(a)] }
  const fan = (a: number, b: number) => { const [x1, y1] = ray(a), [x2, y2] = ray(b); return `M${ox},${oy} L${x1},${y1} A${R},${R} 0 0 1 ${x2},${y2} Z` }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 360 }} role="img" aria-label="Average direction of contact on outer-half pitches, bases empty and with a runner to move">
      <path d={fan(-45, 45)} fill={SOFT} stroke={LINE} />
      <text x={ray(-40)[0] - 4} y={ray(-40)[1] + 14} fontSize={10.5} fill={BODY} textAnchor="end">pull</text>
      <text x={ray(40)[0] + 4} y={ray(40)[1] + 14} fontSize={10.5} fill={BODY}>opposite field</text>
      {empty?.[0] != null && (() => { const [x, y] = ray(empty[0]); return <g><line x1={ox} y1={oy} x2={x} y2={y} stroke={GREY} strokeWidth={3} /><text x={x} y={y - 6} fontSize={11} fill={BODY} textAnchor="middle">empty {sgn(empty[0], 0)}°</text></g> })()}
      {adv?.[0] != null && (() => { const [x, y] = ray(adv[0]); return <g><line x1={ox} y1={oy} x2={x} y2={y} stroke={ORANGE} strokeWidth={3} /><text x={x} y={y - 18} fontSize={11} fill={INK} fontWeight={800} textAnchor="middle">runner to move {sgn(adv[0], 0)}°</text></g> })()}
    </svg>
  )
}

export default function ProfileDrawer({ row, xsit, xsitPark, axes, leagueConv, season, onClose }: {
  row: Row; xsit: number | null; xsitPark: number | null; axes: Axis[]; leagueConv: Record<ConvKind, { n: number; done: number }>; season: number; onClose: () => void
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onClose])
  const steps = [{ k: 'Runner speed', v: row.speed }, { k: 'Outfield arms', v: row.arm }, { k: 'Outfield range', v: row.oaa }, { k: 'Ballpark', v: row.park }]
  const adjusted = row.raw != null && row.total != null ? row.raw - row.total : null
  // waterfall: each bar floats from the running total; removing a bias moves the total by minus that bias
  const wf: { name: string; base: number; size: number; fill: string; label: string }[] = []
  if (row.raw != null) {
    let run = row.raw
    wf.push({ name: 'Observed', base: Math.min(0, run), size: Math.abs(run), fill: INK, label: sgn(run) })
    for (const s of steps) {
      const d = -(s.v ?? 0), next = run + d
      wf.push({ name: s.k, base: Math.min(run, next), size: Math.abs(d), fill: d >= 0 ? '#5C6B73' : ORANGE, label: sgn(d) })
      run = next
    }
    wf.push({ name: 'Env.-adjusted', base: Math.min(0, run), size: Math.abs(run), fill: INK, label: sgn(run) })
  }
  const parkDelta = xsit != null && xsitPark != null ? xsitPark - xsit : null

  return (
    <div role="dialog" aria-modal="true" aria-label={`${row.name} profile`} style={{ position: 'fixed', inset: 0, zIndex: 60 }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(26,26,26,.28)' }} />
      <div className="sc-drawer" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(600px, 100vw)', background: '#FAF8F3', boxShadow: '-10px 0 30px rgba(0,0,0,.15)', overflowY: 'auto', padding: '18px 20px 40px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={kicker}>{row.isTeam ? 'Club' : `${row.team || 'Hitter'} · ${season}`}</div>
            <div style={{ fontSize: 30, fontWeight: 800, color: INK, letterSpacing: '-.01em', lineHeight: 1.1 }}>{row.name}</div>
            <div style={{ fontSize: 13, color: BODY, marginTop: 2 }}>{row.pa != null ? `${fmtN(row.pa)} PA, ` : ''}{fmtN(row.paRob)} with a runner on{row.thin ? ' · thin sample, heavily shrunk' : ''}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: 0, background: 'none', fontSize: 26, color: BODY, cursor: 'pointer', alignSelf: 'flex-start' }}>×</button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 10, marginTop: 12 }}>
          {[{ t: 'xSit+ v2', v: xsit != null ? xsit.toFixed(0) : '—', s: 'descriptive, 100 = average' }, { t: 'Observed runs', v: sgn(row.raw), s: 'with runners on, vs same-state average' }, { t: 'Env.-adjusted', v: sgn(adjusted), s: 'observed minus the four biases' }].map(x => (
            <div key={x.t} style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, padding: '9px 11px' }}>
              <div style={{ fontSize: 10.5, letterSpacing: '.1em', fontWeight: 800, color: BODY, textTransform: 'uppercase' }}>{x.t}</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' }}>{x.v}</div>
              <div style={{ fontSize: 11.5, color: BODY }}>{x.s}</div>
            </div>
          ))}
        </div>

        <div style={sub}>Six situational pillars (percentile within the {row.isTeam ? '30 clubs' : 'pool of hitters with 100+ runners-on PAs'})</div>
        <div style={{ width: '100%', height: 270, background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6 }}>
          <ResponsiveContainer>
            <RadarChart data={axes.map(a => ({ axis: a.label, v: a.pct ?? 0 }))} outerRadius="70%">
              <PolarGrid stroke={LINE} />
              <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11, fill: INK }} />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              <Radar dataKey="v" stroke={ORANGE} fill={ORANGE} fillOpacity={0.3} isAnimationActive={false} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
        <p style={note}>{axes.map(a => `${a.label} ${a.pct != null ? `${a.pct}th` : '—'}${a.n != null ? ` (n ${fmtN(a.n)})` : ''}`).join(' · ')}. Hitter figures are shrunk toward the league average by their sample.</p>

        <div style={sub}>From observed runs to environment-adjusted runs</div>
        {wf.length ? (
          <div style={{ width: '100%', height: 230, background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6 }}>
            <ResponsiveContainer>
              <BarChart data={wf} margin={{ top: 14, right: 10, bottom: 4, left: 0 }}>
                <CartesianGrid stroke={SOFT} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10.5, fill: BODY }} interval={0} />
                <YAxis tick={{ fontSize: 10.5, fill: BODY }} width={38} />
                <ReferenceLine y={0} stroke={GREY} />
                <Tooltip cursor={false} content={({ payload }) => { const d = payload?.[1]?.payload ?? payload?.[0]?.payload; return d ? <div style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 4, padding: '5px 8px', fontSize: 12.5 }}><b>{d.name}</b> {d.label} runs</div> : null }} />
                <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
                <Bar dataKey="size" stackId="w" isAnimationActive={false}>
                  {wf.map((d, i) => <Cell key={i} fill={d.fill} />)}
                  <LabelList dataKey="label" position="top" style={{ fontSize: 10.5, fill: INK, fontWeight: 700 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : <p style={{ fontSize: 13, color: BODY }}>No runners-on run figures for this season.</p>}
        <p style={note}>Runs above the average of the same base-out situations, {season}. Each environment bar removes what that confounder moved (model estimate, centred so the league sums to zero). {steps.map(s => `${s.k} ${sgn(s.v, 2)}`).join(', ')}.</p>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 14, padding: '10px 12px', background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6 }}>
          <span style={{ padding: '3px 9px', borderRadius: 6, fontWeight: 800, fontSize: 12.5, background: parkDelta == null ? SOFT : parkDelta > 1 ? ORANGE : parkDelta < -1 ? '#5C6B73' : SOFT, color: parkDelta != null && Math.abs(parkDelta) > 1 ? '#fff' : INK }}>Park fit {sgn(parkDelta, 1)}</span>
          <span style={{ fontSize: 13, color: BODY, lineHeight: 1.45 }}>
            {parkDelta == null ? 'No park comparison for this season.'
              : Math.abs(parkDelta) <= 1 ? 'Scores about the same in the parks where the balls were hit as in an average park.'
              : parkDelta > 0 ? `Scores ${parkDelta.toFixed(1)} higher in the parks where the balls were hit: the contact suited those parks' shape${row.isTeam ? '' : ' (mostly his home park)'}.`
              : `Scores ${Math.abs(parkDelta).toFixed(1)} lower in the parks where the balls were hit than in an average park: the shape of those parks cost the same contact runs.`}
          </span>
        </div>

        <div style={sub}>Where the contact went on outer-half pitches</div>
        <div style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, padding: '8px 10px' }}>
          {row.shift ? <SprayFan empty={row.shift.empty} adv={row.shift.adv} /> : <p style={{ fontSize: 13, color: BODY }}>No spray data.</p>}
        </div>
        <p style={note}>Average direction of balls in play off pitches on the half of the plate away from the hitter: bases empty (grey, n {row.shift?.empty?.[1] ?? 0}) vs a runner who could be moved up (orange, n {row.shift?.adv?.[1] ?? 0}). Raw averages; the location-controlled shift (same pitch type and spot) is {sgn(row.spray, 1)}°.</p>

        {row.conv && (
          <>
            <div style={sub}>Runners converted (and how many of those the runners’ speed made possible)</div>
            <table style={{ borderCollapse: 'collapse', width: '100%', background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6 }}>
              <thead><tr>{['Situation', 'Converted', 'League', 'From speed'].map((h, i) => <th key={h} style={{ textAlign: i ? 'right' : 'left', padding: '5px 8px', fontSize: 10.5, letterSpacing: '.06em', textTransform: 'uppercase', color: BODY, fontWeight: 800, borderBottom: `1px solid ${LINE}` }}>{h}</th>)}</tr></thead>
              <tbody>{KINDS.map(({ k, label }) => {
                const c = row.conv?.[k], lg = leagueConv[k]
                return c ? (
                  <tr key={k}>
                    <td style={{ padding: '5px 8px', fontSize: 12.5, color: INK, borderBottom: `1px solid ${SOFT}` }}>{label}</td>
                    <td style={{ padding: '5px 8px', fontSize: 13, textAlign: 'right', fontVariantNumeric: 'tabular-nums', borderBottom: `1px solid ${SOFT}`, whiteSpace: 'nowrap' }}><b>{c.done}</b> of {c.n} ({((c.done / c.n) * 100).toFixed(0)}%)</td>
                    <td style={{ padding: '5px 8px', fontSize: 13, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: BODY, borderBottom: `1px solid ${SOFT}` }}>{lg.n ? `${((lg.done / lg.n) * 100).toFixed(0)}%` : '—'}</td>
                    <td style={{ padding: '5px 8px', fontSize: 13, textAlign: 'right', fontVariantNumeric: 'tabular-nums', borderBottom: `1px solid ${SOFT}` }}>{sgn(c.credit)}</td>
                  </tr>
                ) : null
              })}</tbody>
            </table>
          </>
        )}
        <p style={{ ...note, marginTop: 14 }}>Source: Baseball Savant Statcast, sprint speed, arm strength and outs above average leaderboards, {season} regular season. Every figure describes plays that already happened.</p>
      </div>
    </div>
  )
}
