'use client'

// src/components/mlb-hub/LeaguePulseLab.tsx
//
// League-wide 30-club visual command card for /mlb (MLB Hub).
// Applies the MLB Analyst team-page visual standards at the 30-club league level
// inside ONE compact 5-tab switcher (zero scroll wall):
//   1. Runs For vs Against — 30-club RS/G vs RA/G (inverted) contender quadrant
//   2. SP vs Bullpen       — 30-club Starter ERA vs Bullpen ERA (both inverted)
//   3. Defense & Speed     — 30-club OAA vs Stolen Bases (bubble = Sprint Speed)
//   4. Payroll vs Wins     — 30-club verified 2026 Payroll ($M) vs Win % (+ $244M CBT line)
//   5. 30-Club Board       — Division-filterable multi-phase table linking to /mlb/teams/[slug]

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import type { LeagueClubRow, LeaguePulseData } from '@/lib/mlb-hub/league-pulse'
import { C, SANS, DISPLAY } from '@/components/team/ui'

type ViewKey = 'runs' | 'pitching' | 'margins' | 'payroll' | 'board'

const VIEWS: { key: ViewKey; label: string; blurb: string }[] = [
  {
    key: 'runs',
    label: 'Runs For vs Against',
    blurb: 'All 30 clubs plotted by Runs/G scored vs Runs/G allowed (inverted so top-right = contenders). Click any club dot to open its desk.',
  },
  {
    key: 'pitching',
    label: 'SP vs Bullpen',
    blurb: 'Starter ERA vs Bullpen ERA (both axes inverted so top-right = complete pitching staffs).',
  },
  {
    key: 'margins',
    label: 'Defense & Speed',
    blurb: 'Statcast Outs Above Average (OAA) vs Stolen Bases across all 30 clubs (bubble size = team sprint speed).',
  },
  {
    key: 'payroll',
    label: 'Payroll vs Wins',
    blurb: 'Verified 2026 guaranteed payroll ($M, x9lab-db) vs Win % with the $244M CBT threshold marked.',
  },
  {
    key: 'board',
    label: '30-Club Board',
    blurb: 'Every MLB club across standings, run differential, OPS, ERA, OAA, stolen bases, and verified payroll.',
  },
]

const DIVISIONS = ['All 30', 'AL East', 'AL Central', 'AL West', 'NL East', 'NL Central', 'NL West'] as const
const NAVY = '#0D3B66'
const COOL_BLUE = '#3F7CC4'

const fmt3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
const fmt2 = (v: number | null) => (v == null ? '—' : v.toFixed(2))
const fmtM = (v: number | null) => (v == null ? '—' : `$${Math.round(v)}M`)

const DOT_LABEL_STYLE = {
  fontSize: 10,
  fontWeight: 800,
  fill: C.ink,
  paintOrder: 'stroke' as const,
  stroke: '#FFFFFF',
  strokeWidth: 3,
  strokeLinejoin: 'round' as const,
  pointerEvents: 'none' as const,
}

export default function LeaguePulseLab({ data }: { data: LeaguePulseData }) {
  const router = useRouter()
  const [view, setView] = useState<ViewKey>('runs')
  const [divFilter, setDivFilter] = useState<string>('All 30')

  const activeMeta = VIEWS.find(v => v.key === view) ?? VIEWS[0]
  const clubs = data.clubs

  // View 1: Runs For vs Against
  const runRows = clubs.filter(c => c.rsPerG != null && c.raPerG != null)
  const rsMin = Math.max(2.5, Math.floor((Math.min(...runRows.map(c => c.rsPerG as number)) - 0.3) * 2) / 2)
  const rsMax = Math.ceil((Math.max(...runRows.map(c => c.rsPerG as number)) + 0.3) * 2) / 2
  const raMin = Math.max(2.5, Math.floor((Math.min(...runRows.map(c => c.raPerG as number)) - 0.3) * 2) / 2)
  const raMax = Math.ceil((Math.max(...runRows.map(c => c.raPerG as number)) + 0.3) * 2) / 2

  // View 2: SP vs BP ERA
  const pitRows = clubs.filter(c => c.spEra != null && c.bpEra != null)
  const spMin = Math.max(2.0, Math.floor((Math.min(...pitRows.map(c => c.spEra as number)) - 0.3) * 2) / 2)
  const spMax = Math.ceil((Math.max(...pitRows.map(c => c.spEra as number)) + 0.3) * 2) / 2
  const bpMin = Math.max(2.0, Math.floor((Math.min(...pitRows.map(c => c.bpEra as number)) - 0.3) * 2) / 2)
  const bpMax = Math.ceil((Math.max(...pitRows.map(c => c.bpEra as number)) + 0.3) * 2) / 2

  // View 3: OAA vs SB
  const marginRows = clubs
    .filter(c => c.oaa != null)
    .map(c => ({ ...c, z: c.sprintSpeed != null ? Math.max(1, (c.sprintSpeed - 25.5) * 10) : 10 }))
  const oaaMin = Math.min(-20, ...marginRows.map(c => (c.oaa as number) - 5))
  const oaaMax = Math.max(20, ...marginRows.map(c => (c.oaa as number) + 5))
  const sbMax = Math.max(80, Math.ceil((Math.max(...marginRows.map(c => c.sb)) + 15) / 20) * 20)

  // View 4: Payroll vs Win %
  const payRows = clubs.filter(c => c.payrollM != null && c.games > 0)
  const payMax = Math.max(280, Math.ceil((Math.max(244, ...payRows.map(c => c.payrollM as number)) + 20) / 25) * 25)
  const pctMin = Math.max(0.25, Math.floor((Math.min(...payRows.map(c => c.pct)) - 0.04) * 20) / 20)
  const pctMax = Math.min(0.75, Math.ceil((Math.max(...payRows.map(c => c.pct)) + 0.04) * 20) / 20)

  // View 5: Filtered 30-Club Board
  const boardRows = divFilter === 'All 30' ? clubs : clubs.filter(c => c.division === divFilter)

  const openClub = (payload: unknown) => {
    const row = payload as LeagueClubRow | undefined
    if (row?.slug) router.push(`/mlb/teams/${row.slug}`)
  }

  const th: React.CSSProperties = {
    padding: '8px 8px',
    fontSize: 10.5,
    fontWeight: 800,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: C.mute,
    whiteSpace: 'nowrap',
  }

  return (
    <section
      className="mv2-panel"
      aria-label="MLB 30-club league pulse lab"
      style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums', minWidth: 0, maxWidth: '100%' }}
    >
      <style>{`
        .lp-kpis {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          margin: 12px 0 14px;
        }
        .lp-seg {
          display: inline-flex;
          flex-wrap: wrap;
          gap: 4px;
          padding: 3px;
          border-radius: 9px;
          background: ${C.cream};
          border: 1px solid ${C.line};
          margin-bottom: 10px;
        }
        .lp-tab {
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
        .lp-tab[data-active="true"] {
          background: ${C.surface};
          color: ${C.ink};
          box-shadow: 0 1px 4px rgba(35, 31, 27, 0.08);
        }
        @media (max-width: 720px) {
          .lp-kpis {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '4px 14px' }}>
        <div>
          <p className="mv2-kicker">MLB League Pulse · All 30 Clubs · {data.season}</p>
          <h2 style={{ margin: '3px 0 0', fontFamily: DISPLAY, fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink }}>
            The league landscape at a glance
          </h2>
        </div>
        <Link href="/mlb/teams" style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
          All 30 club desks →
        </Link>
      </div>

      {/* Inline 4-KPI League Baseline Strip */}
      <div className="lp-kpis">
        <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '9px 11px' }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>MLB Avg R / G</div>
          <div style={{ fontSize: 19, fontWeight: 800, color: C.ink, marginTop: 2 }}>{fmt2(data.avgRsPerG)}</div>
          <div style={{ fontSize: 11, color: C.mute }}>OPS {fmt3(data.avgOps)}</div>
        </div>
        <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '9px 11px' }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>MLB Avg ERA</div>
          <div style={{ fontSize: 19, fontWeight: 800, color: NAVY, marginTop: 2 }}>{fmt2(data.avgEra)}</div>
          <div style={{ fontSize: 11, color: C.mute }}>SP {fmt2(data.avgSpEra)} · BP {fmt2(data.avgBpEra)}</div>
        </div>
        <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '9px 11px' }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Avg Stolen Bases</div>
          <div style={{ fontSize: 19, fontWeight: 800, color: C.ink, marginTop: 2 }}>{data.avgSb ?? '—'}</div>
          <div style={{ fontSize: 11, color: C.mute }}>Per club · {data.season}</div>
        </div>
        <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '9px 11px' }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Over $244M CBT</div>
          <div style={{ fontSize: 19, fontWeight: 800, color: C.orangeText, marginTop: 2 }}>
            {payRows.length > 0 ? `${data.cbtOverCount} clubs` : '—'}
          </div>
          <div style={{ fontSize: 11, color: C.mute }}>
            {data.avgPayrollM != null ? `Avg ${fmtM(data.avgPayrollM)} gtd` : 'Verified x9lab-db'}
          </div>
        </div>
      </div>

      {/* 5-Tab Switcher */}
      <div className="lp-seg" role="tablist" aria-label="League pulse views">
        {VIEWS.map(v => (
          <button
            key={v.key}
            type="button"
            role="tab"
            aria-selected={view === v.key}
            data-active={view === v.key}
            className="lp-tab"
            onClick={() => setView(v.key)}
          >
            {v.label}
          </button>
        ))}
      </div>

      <p style={{ margin: '0 0 10px', fontSize: 12.5, color: C.mute, lineHeight: 1.45 }}>
        {activeMeta.blurb}
      </p>

      {/* VIEW 1: Runs For vs Against */}
      {view === 'runs' && (
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11, fontWeight: 700, color: C.mute, marginBottom: 6 }}>
            <span>Top-Right: Contenders</span>
            <span>·</span>
            <span>Top-Left: Pitching-first</span>
            <span>·</span>
            <span>Bottom-Right: Sluggers</span>
          </div>
          <div style={{ width: '100%', height: 290 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 18, right: 18, bottom: 22, left: 0 }}>
                <CartesianGrid stroke={C.line} strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  dataKey="rsPerG"
                  domain={[rsMin, rsMax]}
                  tick={{ fontSize: 11, fill: C.mute }}
                  tickFormatter={(v: number) => v.toFixed(1)}
                  label={{ value: 'Runs Scored / Game (higher →)', position: 'insideBottom', offset: -12, fontSize: 11, fill: C.mute }}
                />
                <YAxis
                  type="number"
                  dataKey="raPerG"
                  reversed
                  domain={[raMin, raMax]}
                  tick={{ fontSize: 11, fill: C.mute }}
                  width={42}
                  tickFormatter={(v: number) => v.toFixed(1)}
                  label={{ value: 'Runs Allowed / G (lower ↑)', angle: -90, position: 'insideLeft', offset: 12, fontSize: 11, fill: C.mute }}
                />
                {data.avgRsPerG != null && <ReferenceLine x={data.avgRsPerG} stroke={C.mute} strokeDasharray="4 4" />}
                {data.avgRsPerG != null && <ReferenceLine y={data.avgRsPerG} stroke={C.mute} strokeDasharray="4 4" />}
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: C.orange }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const c = payload[0].payload as LeagueClubRow
                    return (
                      <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px', fontSize: 12, color: C.ink }}>
                        <div style={{ fontWeight: 800 }}>{c.name} ({c.w}–{c.l})</div>
                        <div style={{ marginTop: 3, fontSize: 11.5 }}>
                          RS/G: <b>{fmt2(c.rsPerG)}</b> · RA/G: <b>{fmt2(c.raPerG)}</b> · RD: <b>{c.runDiff > 0 ? `+${c.runDiff}` : c.runDiff}</b>
                        </div>
                        <div style={{ fontSize: 11, color: C.mute }}>OPS {fmt3(c.ops)} · ERA {fmt2(c.era)} · Click to open</div>
                      </div>
                    )
                  }}
                />
                <Scatter
                  data={runRows}
                  fill={C.orange}
                  fillOpacity={0.86}
                  stroke={NAVY}
                  strokeWidth={1.2}
                  isAnimationActive={false}
                  style={{ cursor: 'pointer' }}
                  onClick={openClub}
                >
                  <LabelList dataKey="abbrev" position="top" offset={5} style={DOT_LABEL_STYLE} />
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* VIEW 2: SP vs Bullpen */}
      {view === 'pitching' && (
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11, fontWeight: 700, color: C.mute, marginBottom: 6 }}>
            <span>Top-Right: Complete staffs</span>
            <span>·</span>
            <span>Top-Left: Elite bullpen</span>
            <span>·</span>
            <span>Bottom-Right: Elite rotation</span>
          </div>
          <div style={{ width: '100%', height: 290 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 18, right: 18, bottom: 22, left: 0 }}>
                <CartesianGrid stroke={C.line} strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  dataKey="spEra"
                  reversed
                  domain={[spMin, spMax]}
                  tick={{ fontSize: 11, fill: C.mute }}
                  tickFormatter={(v: number) => v.toFixed(1)}
                  label={{ value: 'Starter ERA (better →)', position: 'insideBottom', offset: -12, fontSize: 11, fill: C.mute }}
                />
                <YAxis
                  type="number"
                  dataKey="bpEra"
                  reversed
                  domain={[bpMin, bpMax]}
                  tick={{ fontSize: 11, fill: C.mute }}
                  width={42}
                  tickFormatter={(v: number) => v.toFixed(1)}
                  label={{ value: 'Bullpen ERA (better ↑)', angle: -90, position: 'insideLeft', offset: 12, fontSize: 11, fill: C.mute }}
                />
                {data.avgSpEra != null && <ReferenceLine x={data.avgSpEra} stroke={C.mute} strokeDasharray="4 4" />}
                {data.avgBpEra != null && <ReferenceLine y={data.avgBpEra} stroke={C.mute} strokeDasharray="4 4" />}
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const c = payload[0].payload as LeagueClubRow
                    return (
                      <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px', fontSize: 12, color: C.ink }}>
                        <div style={{ fontWeight: 800 }}>{c.name} ({c.w}–{c.l})</div>
                        <div style={{ marginTop: 3, fontSize: 11.5 }}>
                          SP ERA: <b>{fmt2(c.spEra)}</b> · BP ERA: <b>{fmt2(c.bpEra)}</b> · FIP: <b>{fmt2(c.fip)}</b>
                        </div>
                      </div>
                    )
                  }}
                />
                <Scatter
                  data={pitRows}
                  fill={NAVY}
                  fillOpacity={0.86}
                  stroke={C.orange}
                  strokeWidth={1.2}
                  isAnimationActive={false}
                  style={{ cursor: 'pointer' }}
                  onClick={openClub}
                >
                  <LabelList dataKey="abbrev" position="top" offset={5} style={DOT_LABEL_STYLE} />
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* VIEW 3: Defense & Speed */}
      {view === 'margins' && (
        <div>
          <div style={{ width: '100%', height: 290 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 18, right: 18, bottom: 22, left: 0 }}>
                <CartesianGrid stroke={C.line} strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  dataKey="oaa"
                  domain={[oaaMin, oaaMax]}
                  tick={{ fontSize: 11, fill: C.mute }}
                  label={{ value: 'Outs Above Average (OAA)', position: 'insideBottom', offset: -12, fontSize: 11, fill: C.mute }}
                />
                <YAxis
                  type="number"
                  dataKey="sb"
                  domain={[0, sbMax]}
                  tick={{ fontSize: 11, fill: C.mute }}
                  width={42}
                  label={{ value: 'Stolen Bases', angle: -90, position: 'insideLeft', offset: 12, fontSize: 11, fill: C.mute }}
                />
                <ZAxis type="number" dataKey="z" range={[55, 190]} />
                <ReferenceLine x={0} stroke={C.mute} strokeDasharray="4 4" />
                {data.avgSb != null && <ReferenceLine y={data.avgSb} stroke={C.mute} strokeDasharray="4 4" />}
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const c = payload[0].payload as LeagueClubRow
                    return (
                      <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px', fontSize: 12, color: C.ink }}>
                        <div style={{ fontWeight: 800 }}>{c.name}</div>
                        <div style={{ marginTop: 3, fontSize: 11.5 }}>
                          OAA: <b>{c.oaa != null ? (c.oaa > 0 ? `+${c.oaa}` : c.oaa) : '—'}</b> · SB: <b>{c.sb}</b> ({c.sbPct != null ? `${Math.round(c.sbPct)}%` : '—'})
                        </div>
                        <div style={{ fontSize: 11, color: C.mute }}>Sprint speed: {c.sprintSpeed != null ? `${c.sprintSpeed} ft/s` : '—'}</div>
                      </div>
                    )
                  }}
                />
                <Scatter
                  data={marginRows}
                  fill={COOL_BLUE}
                  fillOpacity={0.85}
                  stroke={NAVY}
                  strokeWidth={1.2}
                  isAnimationActive={false}
                  style={{ cursor: 'pointer' }}
                  onClick={openClub}
                >
                  <LabelList dataKey="abbrev" position="top" offset={5} style={DOT_LABEL_STYLE} />
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* VIEW 4: Payroll vs Wins */}
      {view === 'payroll' && (
        <div>
          {payRows.length === 0 ? (
            <div style={{ padding: '18px 14px', borderRadius: 8, background: C.cream, color: C.mute, fontSize: 13 }}>
              Verified payroll rows are not connected in this environment yet.
            </div>
          ) : (
            <div style={{ width: '100%', height: 290 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 18, right: 18, bottom: 22, left: 0 }}>
                  <CartesianGrid stroke={C.line} strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="payrollM"
                    domain={[0, payMax]}
                    tick={{ fontSize: 11, fill: C.mute }}
                    tickFormatter={(v: number) => `$${v}M`}
                    label={{ value: `${data.season} Guaranteed Payroll ($M)`, position: 'insideBottom', offset: -12, fontSize: 11, fill: C.mute }}
                  />
                  <YAxis
                    type="number"
                    dataKey="pct"
                    domain={[pctMin, pctMax]}
                    tick={{ fontSize: 11, fill: C.mute }}
                    width={46}
                    tickFormatter={(v: number) => fmt3(v)}
                    label={{ value: 'Win %', angle: -90, position: 'insideLeft', offset: 12, fontSize: 11, fill: C.mute }}
                  />
                  <ReferenceLine x={244} stroke={C.orangeText} strokeDasharray="4 4" label={{ value: '$244M CBT', position: 'insideTopRight', fontSize: 10, fill: C.orangeText }} />
                  <ReferenceLine y={0.5} stroke={C.mute} strokeDasharray="4 4" />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null
                      const c = payload[0].payload as LeagueClubRow
                      return (
                        <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px', fontSize: 12, color: C.ink }}>
                          <div style={{ fontWeight: 800 }}>{c.name} ({c.w}–{c.l})</div>
                          <div style={{ marginTop: 3, fontSize: 11.5 }}>
                            2026 Gtd Payroll: <b>{fmtM(c.payrollM)}</b> · Win %: <b>{fmt3(c.pct)}</b>
                          </div>
                        </div>
                      )
                    }}
                  />
                  <Scatter
                    data={payRows}
                    fill={C.orange}
                    fillOpacity={0.86}
                    stroke={NAVY}
                    strokeWidth={1.2}
                    isAnimationActive={false}
                    style={{ cursor: 'pointer' }}
                    onClick={openClub}
                  >
                    <LabelList dataKey="abbrev" position="top" offset={5} style={DOT_LABEL_STYLE} />
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* VIEW 5: 30-Club Board */}
      {view === 'board' && (
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
            {DIVISIONS.map(d => (
              <button
                key={d}
                type="button"
                onClick={() => setDivFilter(d)}
                style={{
                  border: `1px solid ${divFilter === d ? C.orangeBorder : C.line}`,
                  background: divFilter === d ? C.orangeTint : C.cream,
                  color: divFilter === d ? C.orangeText : C.body,
                  fontFamily: SANS,
                  fontSize: 11.5,
                  fontWeight: 800,
                  padding: '5px 9px',
                  minHeight: 34,
                  borderRadius: 6,
                  cursor: 'pointer',
                }}
              >
                {d}
              </button>
            ))}
          </div>

          <div style={{ overflowX: 'auto', maxWidth: '100%', maxHeight: 370, overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, minWidth: 640 }}>
              <thead>
                <tr style={{ textAlign: 'right' }}>
                  <th style={{ ...th, textAlign: 'left', paddingLeft: 4 }}>Club</th>
                  <th style={th}>W–L</th>
                  <th style={th}>RD</th>
                  <th style={th}>OPS</th>
                  <th style={th}>ERA</th>
                  <th style={th}>OAA</th>
                  <th style={th}>SB</th>
                  <th style={th}>Payroll</th>
                  <th style={{ ...th, paddingRight: 4 }}>Desk</th>
                </tr>
              </thead>
              <tbody>
                {boardRows.map(c => (
                  <tr key={c.id} style={{ textAlign: 'right', borderTop: `1px solid ${C.line}` }}>
                    <td style={{ textAlign: 'left', padding: '7px 6px 7px 4px', whiteSpace: 'nowrap' }}>
                      <Link href={`/mlb/teams/${c.slug}`} style={{ fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
                        {c.name}
                      </Link>
                      <span style={{ color: C.mute, fontSize: 10.5, marginLeft: 5 }}>{c.division}</span>
                    </td>
                    <td style={{ padding: '7px 8px', fontWeight: 800, color: C.ink }}>{c.w}–{c.l}</td>
                    <td style={{ padding: '7px 8px', fontWeight: 800, color: c.runDiff >= 0 ? C.orangeText : COOL_BLUE }}>
                      {c.runDiff > 0 ? `+${c.runDiff}` : c.runDiff}
                    </td>
                    <td style={{ padding: '7px 8px', color: C.body }}>{fmt3(c.ops)}</td>
                    <td style={{ padding: '7px 8px', color: C.body }}>{fmt2(c.era)}</td>
                    <td style={{ padding: '7px 8px', color: c.oaa != null && c.oaa >= 0 ? C.ink : COOL_BLUE }}>
                      {c.oaa != null ? (c.oaa > 0 ? `+${c.oaa}` : c.oaa) : '—'}
                    </td>
                    <td style={{ padding: '7px 8px', color: C.body }}>{c.sb}</td>
                    <td style={{ padding: '7px 8px', color: c.payrollM != null && c.payrollM > 244 ? C.orangeText : C.body, fontWeight: 700 }}>
                      {fmtM(c.payrollM)}
                    </td>
                    <td style={{ padding: '7px 4px 7px 6px' }}>
                      <Link href={`/mlb/teams/${c.slug}`} style={{ fontSize: 11.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                        Open →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}
