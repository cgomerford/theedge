'use client'

// src/components/milb/MilbVisualLab.tsx
//
// Compact 4-tab visual lab for Minor League club pages (/milb/teams/[slug]):
//   1. Season Curve    — FT/ONS open-canvas Games Over .500 linear curve + Monthly W–L
//   2. Hitter Approach — BB% vs ISO 2x2 quadrant scatter (40+ PA) with last-name labels
//   3. SP vs Bullpen   — Starter vs Reliever split KPIs + K% vs BB% command scatter (10+ IP)
//   4. Roster & Steals — L/R balance, Age-for-level histogram, Birth country & SB efficiency

import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import type { MilbSeasonRecord, MinorLeaguerMeta, MinorLeaguerSeasonLine } from '@/lib/fantasy-minors'
import { C, SANS } from '@/components/team/ui'

type ViewKey = 'season' | 'approach' | 'pitching' | 'roster'

const VIEWS: { key: ViewKey; label: string; blurb: string }[] = [
  { key: 'season', label: 'Season Curve', blurb: 'Games over .500 trajectory across the regular season plus monthly W–L splits.' },
  { key: 'approach', label: 'Hitter Approach', blurb: 'Walk % (patience) vs ISO (isolated power) for hitters with 40+ PA.' },
  { key: 'pitching', label: 'SP vs Bullpen', blurb: 'Rotation vs bullpen aggregate output and K% vs BB% command scatter (10+ IP).' },
  { key: 'roster', label: 'Roster & Steals', blurb: 'L/R handedness mix, age-for-level curve, birth countries, and stolen-base efficiency.' },
]

const NAVY = '#0D3B66'
const COOL_BLUE = '#3F7CC4'

function parseIp(ip: string | null | undefined): number {
  if (!ip) return 0
  const [w, f] = ip.split('.')
  const whole = Number(w) || 0
  const frac = Number(f) || 0
  return whole + frac / 3
}

function shortLastName(full: string): string {
  const parts = full.trim().split(/\s+/)
  if (parts.length <= 1) return full
  const last = parts[parts.length - 1]
  if (/^(Jr\.?|Sr\.?|II|III|IV)$/i.test(last) && parts.length >= 2) return parts[parts.length - 2]
  return last
}

function isPitcherRole(p: MinorLeaguerMeta): boolean {
  const pos = (p.primaryPosition ?? '').toUpperCase()
  const type = (p.primaryPositionType ?? '').toLowerCase()
  return type.includes('pitcher') || ['P', 'SP', 'RP'].includes(pos)
}

export default function MilbVisualLab({
  level,
  roster,
  seasonStats,
  seasonRecord,
}: {
  level: string
  roster: MinorLeaguerMeta[]
  seasonStats: Record<number, MinorLeaguerSeasonLine>
  seasonRecord: MilbSeasonRecord | null
}) {
  const defaultView: ViewKey = seasonRecord && seasonRecord.timeline.length >= 3 ? 'season' : 'approach'
  const [view, setView] = useState<ViewKey>(defaultView)
  const activeMeta = VIEWS.find(v => v.key === view) ?? VIEWS[0]

  const hitters = roster.filter(p => !isPitcherRole(p))
  const pitchers = roster.filter(p => isPitcherRole(p))

  // 2. Hitter Approach 2x2 (BB% vs ISO, min 40 PA)
  const approachRows = hitters
    .map(p => {
      const s = seasonStats[p.playerId]
      const pa = s?.pa ?? ((s?.atBats ?? 0) + (s?.bb ?? 0))
      if (!s || pa < 40 || s.slg == null || s.avg == null || s.bb == null) return null
      const bbPct = Math.round((s.bb / pa) * 1000) / 10
      const iso = Math.round(Math.max(0, s.slg - s.avg) * 1000)
      return {
        id: p.playerId,
        name: p.fullName,
        shortName: shortLastName(p.fullName),
        pos: p.primaryPosition ?? '—',
        age: p.age,
        pa,
        ops: s.ops,
        bbPct,
        iso,
      }
    })
    .filter((x): x is NonNullable<typeof x> => x != null)
  const avgBb = approachRows.length ? Math.round((approachRows.reduce((a, b) => a + b.bbPct, 0) / approachRows.length) * 10) / 10 : 9.5
  const avgIso = approachRows.length ? Math.round(approachRows.reduce((a, b) => a + b.iso, 0) / approachRows.length) : 145
  const maxIso = Math.max(220, ...approachRows.map(r => r.iso + 30))
  const maxBb = Math.max(16, ...approachRows.map(r => r.bbPct + 2))

  // 3. SP vs Bullpen + K% vs BB% command scatter (10+ IP)
  const spList = pitchers.filter(p => (seasonStats[p.playerId]?.gamesStarted ?? 0) > 0)
  const bpList = pitchers.filter(p => (seasonStats[p.playerId]?.gamesStarted ?? 0) === 0 && parseIp(seasonStats[p.playerId]?.inningsPitched) > 0)

  const aggPitch = (list: MinorLeaguerMeta[]) => {
    let ip = 0
    let er = 0
    let k = 0
    let bb = 0
    for (const p of list) {
      const s = seasonStats[p.playerId]
      const i = parseIp(s?.inningsPitched)
      if (i <= 0) continue
      ip += i
      if (s?.era != null) er += (s.era * i) / 9
      k += s?.strikeOuts ?? 0
      bb += s?.walks ?? 0
    }
    return {
      count: list.length,
      ip: ip.toFixed(1),
      era: ip > 0 ? ((er * 9) / ip).toFixed(2) : '—',
      k9: ip > 0 ? ((k * 9) / ip).toFixed(1) : '—',
      bb9: ip > 0 ? ((bb * 9) / ip).toFixed(1) : '—',
    }
  }
  const spAgg = aggPitch(spList)
  const bpAgg = aggPitch(bpList)

  const pitchScatter = pitchers
    .map(p => {
      const s = seasonStats[p.playerId]
      const ip = parseIp(s?.inningsPitched)
      const bf = s?.battersFaced ?? Math.round(ip * 4.3)
      if (!s || ip < 10 || bf < 40 || s.strikeOuts == null || s.walks == null) return null
      const kPct = Math.round((s.strikeOuts / bf) * 1000) / 10
      const bbPct = Math.round((s.walks / bf) * 1000) / 10
      return {
        id: p.playerId,
        name: p.fullName,
        shortName: shortLastName(p.fullName),
        role: (s.gamesStarted ?? 0) > 0 ? 'SP' : 'RP',
        ip: s.inningsPitched ?? '—',
        era: s.era,
        kPct,
        bbPct,
        z: Math.round(ip),
      }
    })
    .filter((x): x is NonNullable<typeof x> => x != null)
  const avgKPct = pitchScatter.length ? Math.round((pitchScatter.reduce((a, b) => a + b.kPct, 0) / pitchScatter.length) * 10) / 10 : 23.0
  const avgPBbPct = pitchScatter.length ? Math.round((pitchScatter.reduce((a, b) => a + b.bbPct, 0) / pitchScatter.length) * 10) / 10 : 9.5
  const maxKPct = Math.max(32, ...pitchScatter.map(r => r.kPct + 3))
  const maxPBbPct = Math.max(16, ...pitchScatter.map(r => r.bbPct + 2))

  // 4. Roster & Steals (L/R, Age-for-level, Birth Country, SB-CS)
  const hHand = {
    R: hitters.filter(p => p.bats === 'R').length,
    L: hitters.filter(p => p.bats === 'L').length,
    S: hitters.filter(p => p.bats === 'S').length,
  }
  const pHand = {
    R: pitchers.filter(p => p.throws === 'R').length,
    L: pitchers.filter(p => p.throws === 'L').length,
  }
  const ageBuckets = ['≤20', '21–22', '23–24', '25+'].map(label => {
    const inB = roster.filter(p => {
      if (p.age == null) return false
      if (label === '≤20') return p.age <= 20
      if (label === '21–22') return p.age >= 21 && p.age <= 22
      if (label === '23–24') return p.age >= 23 && p.age <= 24
      return p.age >= 25
    })
    return {
      label,
      Hitters: inB.filter(p => !isPitcherRole(p)).length,
      Pitchers: inB.filter(p => isPitcherRole(p)).length,
    }
  })

  const countryCounts = new Map<string, number>()
  for (const p of roster) {
    const c = p.birthCountry ?? 'Unknown'
    countryCounts.set(c, (countryCounts.get(c) ?? 0) + 1)
  }
  const countries = [...countryCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)

  const totalSb = hitters.reduce((s, p) => s + (seasonStats[p.playerId]?.sb ?? 0), 0)
  const totalCs = hitters.reduce((s, p) => s + (seasonStats[p.playerId]?.cs ?? 0), 0)
  const sbPct = totalSb + totalCs > 0 ? Math.round((totalSb / (totalSb + totalCs)) * 100) : null
  const topStealers = [...hitters]
    .filter(p => (seasonStats[p.playerId]?.sb ?? 0) > 0)
    .sort((a, b) => (seasonStats[b.playerId]?.sb ?? 0) - (seasonStats[a.playerId]?.sb ?? 0))
    .slice(0, 4)

  // Timeline Y domain
  const tl = seasonRecord?.timeline ?? []
  const overVals = tl.map(t => t.over500)
  const tlMin = Math.min(-2, ...overVals) - 1
  const tlMax = Math.max(2, ...overVals) + 1

  return (
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums', minWidth: 0, maxWidth: '100%' }}>
      <style>{`
        .ml-seg {
          display: inline-flex;
          flex-wrap: wrap;
          gap: 4px;
          padding: 3px;
          border-radius: 9px;
          background: ${C.cream};
          border: 1px solid ${C.line};
          margin-bottom: 10px;
        }
        .ml-tab {
          border: 0;
          background: transparent;
          color: ${C.body};
          font-family: ${SANS};
          font-size: 12px;
          font-weight: 800;
          padding: 7px 11px;
          min-height: 36px;
          border-radius: 7px;
          cursor: pointer;
          transition: background 140ms ease, color 140ms ease;
        }
        .ml-tab[data-active="true"] {
          background: ${C.surface};
          color: ${C.ink};
          box-shadow: 0 1px 4px rgba(35, 31, 27, 0.08);
        }
        .ml-grid-2 {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
        }
        .ml-kpis-4 {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
          margin-bottom: 12px;
        }
        @media (max-width: 720px) {
          .ml-grid-2 {
            grid-template-columns: 1fr;
          }
          .ml-kpis-4 {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      <div className="ml-seg" role="tablist" aria-label="MiLB club visual diagnostics">
        {VIEWS.map(v => (
          <button
            key={v.key}
            type="button"
            role="tab"
            aria-selected={view === v.key}
            data-active={view === v.key}
            className="ml-tab"
            onClick={() => setView(v.key)}
          >
            {v.label}
          </button>
        ))}
      </div>

      <p style={{ margin: '0 0 12px', fontSize: 12.5, color: C.mute, lineHeight: 1.45 }}>
        {activeMeta.blurb}
      </p>

      {/* VIEW 1: Season Curve */}
      {view === 'season' && (
        <div>
          {!seasonRecord || tl.length === 0 ? (
            <div style={{ padding: '18px 14px', borderRadius: 8, background: C.cream, color: C.mute, fontSize: 13 }}>
              No completed regular-season games logged for this {level} club yet.
            </div>
          ) : (
            <>
              <div className="ml-kpis-4">
                <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px' }}>
                  <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.mute }}>Record</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, marginTop: 1 }}>{seasonRecord.w}–{seasonRecord.l}</div>
                  <div style={{ fontSize: 10.5, color: C.mute }}>L10 {seasonRecord.lastTen}</div>
                </div>
                <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px' }}>
                  <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.mute }}>Run diff</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: seasonRecord.diff >= 0 ? C.orangeText : COOL_BLUE, marginTop: 1 }}>
                    {seasonRecord.diff > 0 ? `+${seasonRecord.diff}` : seasonRecord.diff}
                  </div>
                  <div style={{ fontSize: 10.5, color: C.mute }}>{seasonRecord.rs} RS · {seasonRecord.ra} RA</div>
                </div>
                <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px' }}>
                  <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.mute }}>RS / RA per G</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, marginTop: 1 }}>
                    {(seasonRecord.rs / seasonRecord.games).toFixed(2)} / {(seasonRecord.ra / seasonRecord.games).toFixed(2)}
                  </div>
                  <div style={{ fontSize: 10.5, color: C.mute }}>n = {seasonRecord.games} games</div>
                </div>
                <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px' }}>
                  <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.mute }}>Home / Road</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, marginTop: 1 }}>{seasonRecord.home}</div>
                  <div style={{ fontSize: 10.5, color: C.mute }}>Road {seasonRecord.road}</div>
                </div>
              </div>

              <div style={{ width: '100%', height: 205 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={tl} margin={{ top: 10, right: 14, left: -16, bottom: 4 }}>
                    <CartesianGrid stroke={C.line} vertical={false} />
                    <XAxis dataKey="g" tick={{ fontSize: 11, fill: C.mute }} tickLine={false} axisLine={{ stroke: C.line }} />
                    <YAxis domain={[tlMin, tlMax]} tick={{ fontSize: 11, fill: C.mute }} tickLine={false} axisLine={false} />
                    <ReferenceLine y={0} stroke={C.mute} strokeDasharray="4 4" />
                    <Tooltip
                      contentStyle={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, fontSize: 12 }}
                      formatter={(val: unknown) => {
                        const n = Number(val)
                        return [`${n > 0 ? '+' : ''}${n}`, 'Games over .500']
                      }}
                      labelFormatter={(g: unknown) => `Game ${g}`}
                    />
                    <Line
                      type="linear"
                      dataKey="over500"
                      stroke={NAVY}
                      strokeWidth={2.4}
                      dot={false}
                      activeDot={{ r: 5, fill: C.orange, stroke: '#FFFFFF', strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {seasonRecord.monthly.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {seasonRecord.monthly.map(m => (
                    <span
                      key={m.month}
                      style={{
                        fontSize: 11.5,
                        fontWeight: 800,
                        padding: '4px 9px',
                        borderRadius: 6,
                        background: m.w >= m.l ? C.orangeTint : '#EEF4FB',
                        color: m.w >= m.l ? C.orangeText : COOL_BLUE,
                        border: `1px solid ${m.w >= m.l ? C.orangeBorder : '#C9DDF3'}`,
                      }}
                    >
                      {m.month}: {m.w}–{m.l}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* VIEW 2: Hitter Approach 2x2 */}
      {view === 'approach' && (
        <div>
          {approachRows.length === 0 ? (
            <div style={{ padding: '18px 14px', borderRadius: 8, background: C.cream, color: C.mute, fontSize: 13 }}>
              No hitters with 40+ plate appearances at {level} yet.
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11, fontWeight: 700, color: C.mute, marginBottom: 6 }}>
                <span>Top-Right: Patient Power</span>
                <span>·</span>
                <span>Top-Left: Aggressive Power</span>
                <span>·</span>
                <span>Bottom-Right: Patient Contact</span>
              </div>
              <div style={{ width: '100%', height: 235 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 16, right: 18, bottom: 20, left: 0 }}>
                    <CartesianGrid stroke={C.line} strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      dataKey="bbPct"
                      domain={[0, maxBb]}
                      tick={{ fontSize: 11, fill: C.mute }}
                      tickFormatter={(v: number) => `${v}%`}
                      label={{ value: 'Walk % (BB%)', position: 'insideBottom', offset: -12, fontSize: 11, fill: C.mute }}
                    />
                    <YAxis
                      type="number"
                      dataKey="iso"
                      domain={[0, maxIso]}
                      tick={{ fontSize: 11, fill: C.mute }}
                      width={44}
                      tickFormatter={(v: number) => `.${String(Math.round(v)).padStart(3, '0')}`}
                      label={{ value: 'ISO', angle: -90, position: 'insideLeft', offset: 10, fontSize: 11, fill: C.mute }}
                    />
                    <ZAxis type="number" dataKey="pa" range={[55, 190]} />
                    <ReferenceLine x={avgBb} stroke={C.mute} strokeDasharray="4 4" />
                    <ReferenceLine y={avgIso} stroke={C.mute} strokeDasharray="4 4" />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null
                        const d = payload[0].payload as (typeof approachRows)[number]
                        return (
                          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px', fontSize: 12, color: C.ink }}>
                            <div style={{ fontWeight: 800 }}>
                              {d.name} <span style={{ color: C.mute, fontWeight: 600 }}>({d.pos}{d.age ? ` · ${d.age}` : ''})</span>
                            </div>
                            <div style={{ marginTop: 4, display: 'grid', gap: 2, fontSize: 11.5 }}>
                              <span>BB%: <b>{d.bbPct}%</b> · ISO: <b>.{String(d.iso).padStart(3, '0')}</b></span>
                              <span>OPS: <b>{d.ops != null ? d.ops.toFixed(3).replace(/^0/, '') : '—'}</b> ({d.pa} PA)</span>
                            </div>
                          </div>
                        )
                      }}
                    />
                    <Scatter data={approachRows} fill={C.orange} fillOpacity={0.85} stroke={NAVY} strokeWidth={1.2} isAnimationActive={false}>
                      <LabelList
                        dataKey="shortName"
                        position="top"
                        offset={6}
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          fill: C.ink,
                          paintOrder: 'stroke',
                          stroke: '#FFFFFF',
                          strokeWidth: 3,
                          strokeLinejoin: 'round',
                          pointerEvents: 'none',
                        }}
                      />
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW 3: SP vs Bullpen + K% vs BB% Command Scatter */}
      {view === 'pitching' && (
        <div>
          <div className="ml-grid-2" style={{ marginBottom: 12 }}>
            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: NAVY }}>
                Rotation ({spAgg.count} arms · {spAgg.ip} IP)
              </div>
              <div style={{ display: 'flex', gap: 14, marginTop: 5, fontSize: 13 }}>
                <span>ERA <b style={{ color: C.ink }}>{spAgg.era}</b></span>
                <span>K/9 <b style={{ color: C.orangeText }}>{spAgg.k9}</b></span>
                <span>BB/9 <b style={{ color: C.ink }}>{spAgg.bb9}</b></span>
              </div>
            </div>
            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.orangeText }}>
                Bullpen ({bpAgg.count} arms · {bpAgg.ip} IP)
              </div>
              <div style={{ display: 'flex', gap: 14, marginTop: 5, fontSize: 13 }}>
                <span>ERA <b style={{ color: C.ink }}>{bpAgg.era}</b></span>
                <span>K/9 <b style={{ color: C.orangeText }}>{bpAgg.k9}</b></span>
                <span>BB/9 <b style={{ color: C.ink }}>{bpAgg.bb9}</b></span>
              </div>
            </div>
          </div>

          {pitchScatter.length === 0 ? (
            <div style={{ padding: '18px 14px', borderRadius: 8, background: C.cream, color: C.mute, fontSize: 13 }}>
              No pitchers with 10+ IP at {level} yet.
            </div>
          ) : (
            <div style={{ width: '100%', height: 225 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 16, right: 18, bottom: 20, left: 0 }}>
                  <CartesianGrid stroke={C.line} strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="bbPct"
                    domain={[0, maxPBbPct]}
                    tick={{ fontSize: 11, fill: C.mute }}
                    tickFormatter={(v: number) => `${v}%`}
                    label={{ value: 'Walk % (lower is better)', position: 'insideBottom', offset: -12, fontSize: 11, fill: C.mute }}
                  />
                  <YAxis
                    type="number"
                    dataKey="kPct"
                    domain={[8, maxKPct]}
                    tick={{ fontSize: 11, fill: C.mute }}
                    width={42}
                    tickFormatter={(v: number) => `${v}%`}
                    label={{ value: 'Strikeout %', angle: -90, position: 'insideLeft', offset: 10, fontSize: 11, fill: C.mute }}
                  />
                  <ZAxis type="number" dataKey="z" range={[55, 190]} />
                  <ReferenceLine x={avgPBbPct} stroke={C.mute} strokeDasharray="4 4" />
                  <ReferenceLine y={avgKPct} stroke={C.mute} strokeDasharray="4 4" />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null
                      const d = payload[0].payload as (typeof pitchScatter)[number]
                      return (
                        <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px', fontSize: 12, color: C.ink }}>
                          <div style={{ fontWeight: 800 }}>
                            {d.name} <span style={{ color: C.mute, fontWeight: 600 }}>({d.role} · {d.ip} IP)</span>
                          </div>
                          <div style={{ marginTop: 4, fontSize: 11.5 }}>
                            K%: <b>{d.kPct}%</b> · BB%: <b>{d.bbPct}%</b> · ERA: <b>{d.era != null ? d.era.toFixed(2) : '—'}</b>
                          </div>
                        </div>
                      )
                    }}
                  />
                  <Scatter data={pitchScatter} fill={NAVY} fillOpacity={0.85} stroke={C.orange} strokeWidth={1.2} isAnimationActive={false}>
                    <LabelList
                      dataKey="shortName"
                      position="top"
                      offset={6}
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        fill: C.ink,
                        paintOrder: 'stroke',
                        stroke: '#FFFFFF',
                        strokeWidth: 3,
                        strokeLinejoin: 'round',
                        pointerEvents: 'none',
                      }}
                    />
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* VIEW 4: Roster & Steals (L/R, Age-for-level, Origin, SB efficiency) */}
      {view === 'roster' && (
        <div className="ml-grid-2">
          <div style={{ display: 'grid', gap: 12 }}>
            {/* L/R Balance */}
            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>
                L / R handedness mix
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                    <span style={{ color: C.body }}>Hitters ({hitters.length})</span>
                    <span style={{ color: C.ink }}>{hHand.R}R · {hHand.L}L · {hHand.S}S</span>
                  </div>
                  <div style={{ display: 'flex', height: 10, borderRadius: 999, overflow: 'hidden', background: C.sand, gap: 2 }}>
                    {hHand.R > 0 && <div style={{ width: `${(hHand.R / Math.max(1, hitters.length)) * 100}%`, background: C.orange }} />}
                    {hHand.L > 0 && <div style={{ width: `${(hHand.L / Math.max(1, hitters.length)) * 100}%`, background: NAVY }} />}
                    {hHand.S > 0 && <div style={{ width: `${(hHand.S / Math.max(1, hitters.length)) * 100}%`, background: COOL_BLUE }} />}
                  </div>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                    <span style={{ color: C.body }}>Pitchers ({pitchers.length})</span>
                    <span style={{ color: C.ink }}>{pHand.R} RHP · {pHand.L} LHP</span>
                  </div>
                  <div style={{ display: 'flex', height: 10, borderRadius: 999, overflow: 'hidden', background: C.sand, gap: 2 }}>
                    {pHand.R > 0 && <div style={{ width: `${(pHand.R / Math.max(1, pitchers.length)) * 100}%`, background: C.orange }} />}
                    {pHand.L > 0 && <div style={{ width: `${(pHand.L / Math.max(1, pitchers.length)) * 100}%`, background: NAVY }} />}
                  </div>
                </div>
              </div>
            </div>

            {/* Age-for-level Histogram */}
            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute, marginBottom: 4 }}>
                Age-for-level distribution ({level})
              </div>
              <div style={{ width: '100%', height: 145 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={ageBuckets} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                    <CartesianGrid stroke={C.line} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.body }} axisLine={{ stroke: C.line }} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10.5, fill: C.mute }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, fontSize: 12 }} />
                    <Bar dataKey="Hitters" stackId="a" fill={C.orange} />
                    <Bar dataKey="Pitchers" stackId="a" fill={NAVY} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 12 }}>
            {/* Stolen base efficiency */}
            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>
                  Running game · SB efficiency
                </span>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: C.ink }}>
                  {totalSb}–{totalCs} {sbPct != null ? `(${sbPct}%)` : ''}
                </span>
              </div>
              {totalSb + totalCs > 0 && (
                <div style={{ height: 8, borderRadius: 999, overflow: 'hidden', background: C.sand, display: 'flex', marginBottom: 8 }}>
                  <div style={{ width: `${sbPct ?? 0}%`, background: C.orange }} />
                  <div style={{ width: `${100 - (sbPct ?? 0)}%`, background: C.badText }} />
                </div>
              )}
              {topStealers.length === 0 ? (
                <div style={{ fontSize: 12, color: C.mute }}>No stolen bases recorded yet.</div>
              ) : (
                <div style={{ display: 'grid', gap: 4 }}>
                  {topStealers.map(p => {
                    const s = seasonStats[p.playerId]
                    return (
                      <div key={p.playerId} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                        <span style={{ fontWeight: 700, color: C.ink }}>{p.fullName}</span>
                        <span style={{ fontWeight: 800, color: C.orangeText }}>
                          {s?.sb ?? 0} SB <span style={{ color: C.mute, fontWeight: 600 }}>({s?.cs ?? 0} CS)</span>
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Birth Country Bars */}
            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>
                Birth countries ({roster.length} players)
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                {countries.map(([country, count], idx) => (
                  <div key={country} style={{ display: 'grid', gridTemplateColumns: '98px minmax(0, 1fr) 44px', gap: 8, alignItems: 'center' }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {country}
                    </span>
                    <div style={{ height: 8, background: C.sand, borderRadius: 999, overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.max(8, (count / Math.max(1, countries[0]?.[1] ?? 1)) * 100)}%`,
                          height: '100%',
                          background: idx === 0 ? NAVY : idx === 1 ? C.orange : COOL_BLUE,
                          borderRadius: 999,
                        }}
                      />
                    </div>
                    <span style={{ fontSize: 11.5, fontWeight: 800, color: C.body, textAlign: 'right' }}>{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
