'use client'

// src/components/defense-lab/RangeCompassPanel.tsx
//
// On-Field Directional Range Map:
//   - Places the selected defender at their true baseball field coordinate (1B, 2B, 3B, SS, LF, CF, RF)
//   - Radiates the 4 Statcast directional OAA vectors (Going Back, Coming In, Toward 3B, Toward 1B) directly on the field
//   - Translates abstract directions into position-specific baseball language (e.g. CF Toward 3B -> "Into LF Gap")
//   - Pairs player headshot, club logo, Skill vs Expected Success%, 0-99 MLB percentile bars, and searchable player board.

import { useMemo, useState } from 'react'
import { C, SANS, percentileBand } from '@/components/team/ui'
import { playerHeadshotUrl, teamLogoUrl } from '@/lib/mlb'
import { MLB_TEAMS } from '@/lib/teams'
import { useLabShare, useTabShareCard, type TabShareCardSpec } from '@/components/lab-profile/TabShareContext'
import { resolveTeam, type DefenseFielder, type FielderPosition } from '@/lib/defense-lab/metrics'

type PosFilter = 'ALL' | Exclude<FielderPosition, 'C'>
type SortKey = 'oaa' | 'frp' | 'drs' | 'armMph' | 'sprintFps' | 'diffSuccessPct'

const POS_FILTERS: PosFilter[] = ['ALL', 'CF', 'LF', 'RF', 'SS', '2B', '3B', '1B']

const POS_ACCENT = C.orange
const POS_TINT = C.orangeTint
const POS_INK = C.orangeText
const NEG_COLOR = C.blueText

type DirLabels = {
  back: string
  inFront: string
  toward3B: string
  toward1B: string
  summary: string
}

const POSITION_DIR_LABELS: Record<Exclude<FielderPosition, 'C'>, DirLabels> = {
  CF: {
    back: 'Back to CF Wall',
    inFront: 'Charging Shallow CF',
    toward3B: 'Into LF Gap (to his right)',
    toward1B: 'Into RF Gap (to his left)',
    summary: 'Center fielders cover both alleys. Toward 3B means ranging into the left-center gap; toward 1B means ranging into right-center.',
  },
  LF: {
    back: 'Back to LF Wall',
    inFront: 'Charging Shallow LF',
    toward3B: 'Down LF Line (to his right)',
    toward1B: 'Into LCF Gap (to his left)',
    summary: 'For a left fielder, toward 3B tracks plays down the left-field foul line; toward 1B tracks balls cut off in the left-center gap.',
  },
  RF: {
    back: 'Back to RF Wall',
    inFront: 'Charging Shallow RF',
    toward3B: 'Into RCF Gap (to his right)',
    toward1B: 'Down RF Line (to his left)',
    summary: 'For a right fielder, toward 3B covers the right-center gap; toward 1B tracks slicing drives down the right-field line.',
  },
  SS: {
    back: 'Deep SS / Shallow LF',
    inFront: 'Charging Slow Rollers',
    toward3B: 'Into 3B Hole (backhand)',
    toward1B: 'Up the Middle (to 2B)',
    summary: 'For a shortstop, toward 3B measures backhand range deep in the hole; toward 1B measures range up the middle behind second base.',
  },
  '2B': {
    back: 'Back to Shallow RF',
    inFront: 'Charging Slow Rollers',
    toward3B: 'Up the Middle (to 2B)',
    toward1B: 'Into 1B-2B Hole',
    summary: 'For a second baseman, toward 3B means ranging up the middle toward the bag; toward 1B means cutting off grounders into the right-side hole.',
  },
  '3B': {
    back: 'Back / Deep 3B',
    inFront: 'Charging Bunts & Choppers',
    toward3B: 'Guarding 3B Line',
    toward1B: 'Into SS Hole (to his left)',
    summary: 'For a third baseman, toward 3B guards screaming doubles down the foul line; toward 1B measures diving stops into the shortstop hole.',
  },
  '1B': {
    back: 'Deep 1B / Shallow RF',
    inFront: 'Charging Bunts',
    toward3B: 'Into 1B-2B Hole (to his right)',
    toward1B: 'Guarding 1B Line',
    summary: 'For a first baseman, toward 3B means ranging to his right into the 1B-2B hole; toward 1B means knocking down balls along the foul line.',
  },
}

// Canonical field coordinates in feet from home plate (x: +toward 1B, y: +toward CF)
const FIELD_POS_FT: Record<Exclude<FielderPosition, 'C'>, { x: number; y: number }> = {
  '1B': { x: 80, y: 98 },
  '2B': { x: 46, y: 148 },
  SS: { x: -46, y: 148 },
  '3B': { x: -80, y: 98 },
  LF: { x: -138, y: 248 },
  CF: { x: 0, y: 295 },
  RF: { x: 138, y: 248 },
}

function pctBarColor(pct: number | null): string {
  if (pct == null) return '#CBD5E1'
  if (pct >= 75) return C.orange
  if (pct <= 25) return C.blue
  return '#78716C'
}

function signed(n: number | null, suffix = ''): string {
  if (n == null) return '-'
  return `${n > 0 ? '+' : ''}${n}${suffix}`
}

/** True on-field spatial baseball range map placing the fielder at their actual position. */
function FieldRangeMapSvg({ f }: { f: DefenseFielder }) {
  const posKey = (f.position === 'C' ? 'CF' : f.position) as Exclude<FielderPosition, 'C'>
  const posFt = FIELD_POS_FT[posKey]
  const labels = POSITION_DIR_LABELS[posKey]

  const W = 460
  const H = 400
  const HX = 230
  const HY = 362
  const SCALE = 0.84

  const toSvg = (xFt: number, yFt: number): [number, number] => [HX + xFt * SCALE, HY - yFt * SCALE]

  // Fielder SVG center
  const [fx, fy] = toSvg(posFt.x, posFt.y)

  // Unit radial vector pointing AWAY from home plate ("Going Back") in SVG coords
  const rawDx = fx - HX
  const rawDy = fy - HY
  const rawLen = Math.hypot(rawDx, rawDy) || 1
  const backUx = rawDx / rawLen
  const backUy = rawDy / rawLen

  // Coming In = toward home plate (-back)
  const inUx = -backUx
  const inUy = -backUy

  // In SVG (y points down), rotating back vector counter-clockwise (-90 deg) points toward 3B (left side);
  // rotating clockwise (+90 deg) points toward 1B (right side).
  const to3bUx = backUy
  const to3bUy = -backUx
  const to1bUx = -backUy
  const to1bUy = backUx

  const dirs = [
    { key: 'back', short: 'Back', full: labels.back, val: f.oaaBehind ?? 0, ux: backUx, uy: backUy },
    { key: 'in', short: 'In', full: labels.inFront, val: f.oaaInFront ?? 0, ux: inUx, uy: inUy },
    { key: '3b', short: '3B Side', full: labels.toward3B, val: f.oaaToward3B ?? 0, ux: to3bUx, uy: to3bUy },
    { key: '1b', short: '1B Side', full: labels.toward1B, val: f.oaaToward1B ?? 0, ux: to1bUx, uy: to1bUy },
  ]

  const maxAbs = Math.max(5, ...dirs.map(d => Math.abs(d.val)))

  // Outfield wall fan arc (radius ~385 ft)
  const wallLeft = toSvg(-272, 272)
  const wallRight = toSvg(272, 272)
  const wallR = 385 * SCALE
  const warningR = 368 * SCALE
  const warnLeft = toSvg(-260, 260)
  const warnRight = toSvg(260, 260)

  // Infield grass cutout & bases
  const [hx, hy] = toSvg(0, 0)
  const [b1x, b1y] = toSvg(63.64, 63.64)
  const [b2x, b2y] = toSvg(0, 127.28)
  const [b3x, b3y] = toSvg(-63.64, 63.64)
  const dirtLeft = toSvg(-112, 112)
  const dirtRight = toSvg(112, 112)

  // Draw directional wedge + arrow + pill label radiating from fielder spot
  const buildWedge = (ux: number, uy: number, val: number) => {
    const baseAngle = Math.atan2(uy, ux)
    const len = 28 + (Math.abs(val) / maxAbs) * 52
    const spread = (24 * Math.PI) / 180
    const x1 = fx + Math.cos(baseAngle - spread) * len
    const y1 = fy + Math.sin(baseAngle - spread) * len
    const x2 = fx + Math.cos(baseAngle + spread) * len
    const y2 = fy + Math.sin(baseAngle + spread) * len
    const tipX = fx + ux * (len + 6)
    const tipY = fy + uy * (len + 6)
    // Label anchor clamped safely inside SVG viewport
    const lblX = Math.max(46, Math.min(W - 46, fx + ux * (len + 24)))
    const lblY = Math.max(24, Math.min(H - 18, fy + uy * (len + 22)))
    const path = `M${fx.toFixed(1)} ${fy.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)} A${len.toFixed(1)} ${len.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`
    return { path, tipX, tipY, lblX, lblY }
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      style={{ maxWidth: 480, display: 'block', margin: '0 auto', borderRadius: 10, border: `1px solid ${C.line}`, background: '#F8FAFC' }}
      role="img"
      aria-label={`On-field directional OAA map for ${f.name} at ${f.position}`}
    >
      {/* Outfield warning track + grass */}
      <path
        d={`M${hx} ${hy} L${wallLeft[0].toFixed(1)} ${wallLeft[1].toFixed(1)} A${wallR.toFixed(1)} ${wallR.toFixed(1)} 0 0 1 ${wallRight[0].toFixed(1)} ${wallRight[1].toFixed(1)} Z`}
        fill="#E6DFD3"
        stroke="#CBD5E1"
        strokeWidth={1.5}
      />
      <path
        d={`M${hx} ${hy} L${warnLeft[0].toFixed(1)} ${warnLeft[1].toFixed(1)} A${warningR.toFixed(1)} ${warningR.toFixed(1)} 0 0 1 ${warnRight[0].toFixed(1)} ${warnRight[1].toFixed(1)} Z`}
        fill="#E3EFE6"
      />

      {/* Subtle outfield & infield reference arcs */}
      <path
        d={`M${toSvg(-205, 205)[0].toFixed(1)} ${toSvg(-205, 205)[1].toFixed(1)} A${(290 * SCALE).toFixed(1)} ${(290 * SCALE).toFixed(1)} 0 0 1 ${toSvg(205, 205)[0].toFixed(1)} ${toSvg(205, 205)[1].toFixed(1)}`}
        fill="none"
        stroke="#C7D9CC"
        strokeWidth={1}
        strokeDasharray="4 4"
      />

      {/* Infield dirt fan */}
      <path
        d={`M${hx} ${hy} L${dirtLeft[0].toFixed(1)} ${dirtLeft[1].toFixed(1)} A${(158 * SCALE).toFixed(1)} ${(158 * SCALE).toFixed(1)} 0 0 1 ${dirtRight[0].toFixed(1)} ${dirtRight[1].toFixed(1)} Z`}
        fill="#EDE3D5"
      />

      {/* Infield grass diamond */}
      <polygon
        points={`${hx},${hy} ${b1x},${b1y} ${b2x},${b2y} ${b3x},${b3y}`}
        fill="#DFECE2"
        stroke="#FFFFFF"
        strokeWidth={1.5}
      />

      {/* Foul lines */}
      <line x1={hx} y1={hy} x2={wallLeft[0]} y2={wallLeft[1]} stroke="#FFFFFF" strokeWidth={1.6} />
      <line x1={hx} y1={hy} x2={wallRight[0]} y2={wallRight[1]} stroke="#FFFFFF" strokeWidth={1.6} />

      {/* Bases + Home Plate */}
      <rect x={b1x - 4} y={b1y - 4} width={8} height={8} transform={`rotate(45 ${b1x} ${b1y})`} fill="#FFFFFF" stroke="#64748B" strokeWidth={1} />
      <rect x={b2x - 4} y={b2y - 4} width={8} height={8} transform={`rotate(45 ${b2x} ${b2y})`} fill="#FFFFFF" stroke="#64748B" strokeWidth={1} />
      <rect x={b3x - 4} y={b3y - 4} width={8} height={8} transform={`rotate(45 ${b3x} ${b3y})`} fill="#FFFFFF" stroke="#64748B" strokeWidth={1} />
      <circle cx={hx} cy={hy - 48} r={4.5} fill="#DFD2BE" stroke="#94A3B8" strokeWidth={0.8} />
      <polygon points={`${hx - 4},${hy - 3} ${hx + 4},${hy - 3} ${hx + 4},${hy + 1} ${hx},${hy + 5} ${hx - 4},${hy + 1}`} fill="#FFFFFF" stroke="#475569" strokeWidth={1} />

      {/* Field landmark labels */}
      <text x={b3x - 16} y={b3y + 12} textAnchor="end" fontSize={10} fontWeight={800} fill="#64748B">3B</text>
      <text x={b1x + 16} y={b1y + 12} textAnchor="start" fontSize={10} fontWeight={800} fill="#64748B">1B</text>
      <text x={b2x} y={b2y - 10} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#64748B">2B</text>
      <text x={hx} y={hy + 19} textAnchor="middle" fontSize={10} fontWeight={800} fill="#64748B">HOME</text>
      <text x={wallLeft[0] + 10} y={wallLeft[1] - 8} textAnchor="start" fontSize={9.5} fontWeight={700} fill="#64748B">LF LINE</text>
      <text x={wallRight[0] - 10} y={wallRight[1] - 8} textAnchor="end" fontSize={9.5} fontWeight={700} fill="#64748B">RF LINE</text>

      {/* Ghost dots for the other 6 fielding positions for instant spatial context */}
      {(['1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as const).map(other => {
        if (other === posKey) return null
        const [ox, oy] = toSvg(FIELD_POS_FT[other].x, FIELD_POS_FT[other].y)
        return (
          <g key={other} opacity={0.55}>
            <circle cx={ox} cy={oy} r={8.5} fill="#FFFFFF" stroke="#94A3B8" strokeWidth={1} />
            <text x={ox} y={oy + 3} textAnchor="middle" fontSize={8} fontWeight={700} fill="#64748B">{other}</text>
          </g>
        )
      })}

      {/* 4 Directional OAA Wedges radiating from the defender's real field spot */}
      {dirs.map(d => {
        const g = buildWedge(d.ux, d.uy, d.val)
        const fill =
          d.val > 0
            ? 'rgba(232, 98, 44, 0.42)'
            : d.val < 0
              ? 'rgba(43, 108, 176, 0.36)'
              : 'rgba(148, 163, 184, 0.28)'
        const stroke = d.val > 0 ? POS_ACCENT : d.val < 0 ? NEG_COLOR : '#94A3B8'
        return (
          <g key={d.key}>
            <path d={g.path} fill={fill} stroke={stroke} strokeWidth={1.8} />
            <line x1={fx} y1={fy} x2={g.tipX} y2={g.tipY} stroke={stroke} strokeWidth={2} strokeLinecap="round" />
            <rect
              x={g.lblX - 36}
              y={g.lblY - 12}
              width={72}
              height={24}
              rx={5}
              fill="rgba(255,255,255,0.96)"
              stroke={stroke}
              strokeWidth={1.3}
            />
            <text x={g.lblX} y={g.lblY - 1} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#475569">
              {d.short}
            </text>
            <text x={g.lblX} y={g.lblY + 9.5} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={d.val > 0 ? POS_INK : d.val < 0 ? NEG_COLOR : '#1D1D1F'}>
              {signed(d.val)} OAA
            </text>
          </g>
        )
      })}

      {/* Active Defender Badge at true field coordinate */}
      <circle cx={fx} cy={fy} r={18} fill="#FFFFFF" stroke="#0F172A" strokeWidth={2.2} />
      <text x={fx} y={fy - 2} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#475569">{f.position}</text>
      <text x={fx} y={fy + 10} textAnchor="middle" fontSize={11.5} fontWeight={800} fill={(f.oaa ?? 0) > 0 ? POS_INK : (f.oaa ?? 0) < 0 ? NEG_COLOR : '#1D1D1F'}>
        {signed(f.oaa)}
      </text>
    </svg>
  )
}

export default function RangeCompassPanel({
  fielders,
  baselines,
  initialSelectedId,
}: {
  fielders: DefenseFielder[]
  baselines: { avgOfArmMph: number; avgInfArmMph: number; avgSprintFps: number }
  initialSelectedId?: number
}) {
  const [pos, setPos] = useState<PosFilter>('ALL')
  const [query, setQuery] = useState('')
  const [minInnings, setMinInnings] = useState(true)
  const [sortBy, setSortBy] = useState<SortKey>('oaa')
  const [selectedId, setSelectedId] = useState<number>(
    initialSelectedId ?? fielders.find(f => f.oaa != null)?.playerId ?? fielders[0]?.playerId ?? 0,
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return fielders
      .filter(f => {
        if (pos !== 'ALL' && f.position !== pos) return false
        if (minInnings && f.innings != null && f.innings < 300) return false
        if (q && !f.name.toLowerCase().includes(q) && !f.teamAbbrev.toLowerCase().includes(q) && !f.teamName.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => (b[sortBy] ?? -999) - (a[sortBy] ?? -999))
  }, [fielders, pos, query, minInnings, sortBy])

  const active = useMemo(
    () => fielders.find(f => f.playerId === selectedId) ?? filtered[0] ?? fielders[0] ?? null,
    [fielders, selectedId, filtered],
  )

  const activePosKey = (active && active.position !== 'C' ? active.position : 'CF') as Exclude<FielderPosition, 'C'>
  const dirLabels = POSITION_DIR_LABELS[activePosKey]
  const activeTeam = active ? resolveTeam(active.teamAbbrev) : null
  const activeTeamMeta = activeTeam ? MLB_TEAMS.find(t => t.id === activeTeam.id) : undefined
  const labShare = useLabShare()
  const isOf = active ? ['LF', 'CF', 'RF'].includes(active.position) : false
  const armBaseline = isOf ? baselines.avgOfArmMph : baselines.avgInfArmMph

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!active) return null
    const highlights: NonNullable<TabShareCardSpec['highlights']> = []
    if (active.actualSuccessPct != null && active.estSuccessPct != null) {
      highlights.push({
        label: 'Success vs Expected',
        value: `${active.actualSuccessPct}% vs ${active.estSuccessPct}% (${signed(active.diffSuccessPct, '%')})`,
        tone: (active.diffSuccessPct ?? 0) >= 0 ? 'good' : 'bad',
      })
    }
    if (active.frp != null) {
      highlights.push({
        label: 'Fielding Runs Prevented',
        value: `${signed(active.frp)} runs`,
        tone: active.frp >= 0 ? 'good' : 'bad',
      })
    }
    if (active.oaaVsRHH != null || active.oaaVsLHH != null) {
      highlights.push({
        label: 'vs RHH / LHH Split',
        value: `${signed(active.oaaVsRHH)} / ${signed(active.oaaVsLHH)} OAA`,
        tone: 'ink',
      })
    }
    return {
      tabKey: 'defense-range',
      tabLabel: 'Range Compass',
      season: 2026,
      headline: `${active.name} (${active.position}): ${signed(active.oaa)} OAA (${active.oaaPct ?? '-'}th pct) and ${signed(active.drs)} DRS`,
      sampleNote: active.innings ? `${active.innings} innings · 2026 MLB Statcast & Fielding Bible` : '2026 MLB Statcast OAA',
      subject: {
        name: active.name,
        playerId: active.playerId,
        teamId: activeTeam?.id,
        teamName: active.teamName,
        facts: `${active.position}${active.innings ? ` · ${active.innings} inn` : ''}`,
        primaryColor: activeTeamMeta?.primary_color,
      },
      kpis: [
        { label: 'OAA', value: signed(active.oaa), pct: active.oaaPct, accent: (active.oaa ?? 0) >= 0 ? 'orange' : 'blue' },
        { label: 'DRS', value: signed(active.drs), pct: active.drsPct, accent: (active.drs ?? 0) >= 0 ? 'orange' : 'blue' },
        { label: 'Arm Strength', value: active.armMph != null ? `${active.armMph.toFixed(1)} mph` : '-', pct: active.armPct, accent: 'ink' },
        { label: 'Sprint Speed', value: active.sprintFps != null ? `${active.sprintFps.toFixed(1)} ft/s` : '-', pct: active.sprintPct, accent: 'ink' },
      ],
      highlights,
      tweetSummary: `${active.name} (${active.position}, ${active.teamAbbrev}) · Range Compass (2026)\n${signed(active.oaa)} OAA (${active.oaaPct ?? '-'}th pct) · ${signed(active.drs)} DRS · ${active.armMph != null ? `${active.armMph.toFixed(1)} mph Arm` : ''}\n${dirLabels.toward3B.split(' (')[0]}: ${signed(active.oaaToward3B)} | ${dirLabels.toward1B.split(' (')[0]}: ${signed(active.oaaToward1B)} | Back: ${signed(active.oaaBehind)} | In: ${signed(active.oaaInFront)}\n\nFull Defense Lab breakdown on x9Lab:`,
      visual: {
        kind: 'rangeCompass',
        title: `On-Field Directional Range (${active.position})`,
        subtitle: `Warm orange = +OAA · Cool blue = -OAA`,
        position: activePosKey,
        oaa: active.oaa,
        back: { label: dirLabels.back, val: active.oaaBehind ?? 0 },
        inFront: { label: dirLabels.inFront, val: active.oaaInFront ?? 0 },
        toward3B: { label: dirLabels.toward3B.split(' (')[0], val: active.oaaToward3B ?? 0 },
        toward1B: { label: dirLabels.toward1B.split(' (')[0], val: active.oaaToward1B ?? 0 },
      },
    }
  }, [active, activeTeam?.id, activeTeamMeta?.primary_color, activePosKey, dirLabels])
  useTabShareCard(shareSpec)

  return (
    <div style={{ display: 'grid', gap: 18, fontFamily: SANS, fontVariantNumeric: 'tabular-nums', color: C.ink }}>
      {/* Filter & Search Bar */}
      <section style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: 14, background: '#FFFFFF', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {POS_FILTERS.map(p => {
            const isActive = pos === p
            return (
              <button
                key={p}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  setPos(p)
                  const firstMatch = fielders.find(f => (p === 'ALL' || f.position === p) && (!minInnings || f.innings == null || f.innings >= 300))
                  if (firstMatch) setSelectedId(firstMatch.playerId)
                }}
                style={{
                  minHeight: 40,
                  padding: '0 13px',
                  borderRadius: 6,
                  border: `1px solid ${isActive ? POS_ACCENT : C.lineStrong}`,
                  background: isActive ? POS_TINT : '#FFFFFF',
                  color: isActive ? POS_INK : C.ink,
                  fontWeight: 800,
                  fontSize: 12.5,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                {p}
              </button>
            )
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search player or club..."
            style={{
              minHeight: 42,
              padding: '0 12px',
              borderRadius: 7,
              border: `1px solid ${C.lineStrong}`,
              fontSize: 13,
              fontFamily: 'inherit',
              minWidth: 210,
            }}
          />
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', minHeight: 42 }}>
            <input type="checkbox" checked={minInnings} onChange={e => setMinInnings(e.target.checked)} style={{ accentColor: POS_ACCENT }} />
            Qualified (300+ inn)
          </label>
        </div>
      </section>

      {/* Hero Selected Fielder On-Field Range Map + Position-Specific Direction Guide */}
      {active && (
        <section style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: 20, background: '#FFFFFF', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 22, alignItems: 'start' }}>
          <div style={{ display: 'grid', gap: 14 }}>
            {/* Player Header with Headshot + Club Logo */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={playerHeadshotUrl(active.playerId, 120)}
                alt={active.name}
                width={64}
                height={64}
                style={{ borderRadius: '50%', objectFit: 'cover', objectPosition: 'top', border: `2px solid ${C.line}`, background: '#F1F5F9', flexShrink: 0 }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  {activeTeam && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={teamLogoUrl(activeTeam.id)} alt="" width={20} height={20} style={{ objectFit: 'contain' }} />
                  )}
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: POS_INK }}>
                    {active.position} · {active.teamName}
                  </span>
                </div>
                <h2 style={{ margin: '2px 0 2px', fontSize: 25, fontWeight: 800, letterSpacing: '-.02em' }}>
                  {active.name}
                </h2>
                <div style={{ fontSize: 12, color: C.mute }}>
                  {active.innings ? `${active.innings} innings` : '2026 MLB Statcast'}
                  {active.sampleNote ? ` · ${active.sampleNote}` : ''}
                </div>
              </div>
            </div>

            <p style={{ margin: 0, fontSize: 13, color: C.body, lineHeight: 1.5, background: '#F8FAFC', border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
              {dirLabels.summary}
            </p>

            {/* 4 Position-Specific Direction Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {[
                { dir: 'Going Back', meaning: dirLabels.back, val: active.oaaBehind },
                { dir: 'Coming In', meaning: dirLabels.inFront, val: active.oaaInFront },
                { dir: 'Toward 3B', meaning: dirLabels.toward3B, val: active.oaaToward3B },
                { dir: 'Toward 1B', meaning: dirLabels.toward1B, val: active.oaaToward1B },
              ].map(card => {
                const v = card.val ?? 0
                const col = v > 0 ? POS_INK : v < 0 ? NEG_COLOR : C.ink
                return (
                  <div
                    key={card.dir}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 6,
                      border: `1px solid ${v > 0 ? C.orangeBorder : v < 0 ? '#BFDBFE' : C.line}`,
                      background: v > 0 ? C.orangeTint : v < 0 ? '#F0F6FC' : C.soft,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>{card.dir}</span>
                      <span style={{ fontSize: 15, fontWeight: 800, color: col }}>{signed(card.val)} OAA</span>
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: C.ink, marginTop: 3 }}>{card.meaning}</div>
                  </div>
                )
              })}
            </div>

            {/* Skill vs Expected Success Rate strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, padding: '12px 0', borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>Actual Success</div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>{active.actualSuccessPct != null ? `${active.actualSuccessPct}%` : '-'}</div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>Expected Success</div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>{active.estSuccessPct != null ? `${active.estSuccessPct}%` : '-'}</div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>Added Over Exp</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: (active.diffSuccessPct ?? 0) > 0 ? POS_INK : (active.diffSuccessPct ?? 0) < 0 ? NEG_COLOR : C.ink }}>
                  {signed(active.diffSuccessPct, '%')}
                </div>
              </div>
            </div>

            {/* MLB Percentile Horizontal Bars (0-99) */}
            <div style={{ display: 'grid', gap: 10 }}>
              {[
                { label: 'Outs Above Average (OAA)', val: signed(active.oaa), pct: active.oaaPct, sub: `Fielding Runs ${signed(active.frp)} · vs RHH ${signed(active.oaaVsRHH)} / LHH ${signed(active.oaaVsLHH)}` },
                { label: 'Defensive Runs Saved (DRS)', val: signed(active.drs), pct: active.drsPct, sub: active.innings ? `${active.innings} inn · Good Fielding Plays ${signed(active.gfp)}` : 'Fielding Bible 2026' },
                { label: 'Arm Strength (mph)', val: active.armMph != null ? `${active.armMph.toFixed(1)} mph` : '-', pct: active.armPct, sub: `MLB ${isOf ? 'OF' : 'INF'} avg ${armBaseline.toFixed(1)} mph${active.maxArmMph ? ` · max ${active.maxArmMph} mph` : ''}` },
                { label: 'Sprint Speed (ft/s)', val: active.sprintFps != null ? `${active.sprintFps.toFixed(1)} ft/s` : '-', pct: active.sprintPct, sub: `MLB avg ${baselines.avgSprintFps.toFixed(1)} ft/s` },
              ].map(bar => {
                const tone = bar.pct != null ? percentileBand(bar.pct) : null
                return (
                <div key={bar.label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, marginBottom: 4 }}>
                    <span style={{ fontWeight: 800 }}>{bar.label}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <b style={{ fontSize: 13.5 }}>{bar.val}</b>
                      {tone && (
                        <span style={{ fontSize: 11, fontWeight: 800, padding: '1px 7px', borderRadius: 99, background: tone.bg, color: tone.fg }}>
                          {bar.pct}
                        </span>
                      )}
                    </span>
                  </div>
                  <div style={{ height: 7, background: C.sand, borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{ width: `${bar.pct ?? 0}%`, height: '100%', background: pctBarColor(bar.pct), borderRadius: 4 }} />
                  </div>
                  <div style={{ fontSize: 11, color: C.mute, marginTop: 2 }}>{bar.sub}</div>
                </div>
                )
              })}
            </div>
          </div>

          {/* Right: True On-Field Spatial Range Map */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
              <div>
                <b style={{ fontSize: 14 }}>On-Field Range Map ({active.position})</b>
                <div style={{ fontSize: 11.5, color: C.mute }}>
                  <b style={{ color: POS_INK }}>Orange</b> = +OAA · <b style={{ color: NEG_COLOR }}>Blue</b> = -OAA
                </div>
              </div>
              {labShare && (
                <button
                  type="button"
                  onClick={() => labShare.setOpen(true)}
                  style={{
                    minHeight: 36,
                    padding: '0 12px',
                    borderRadius: 6,
                    border: `1px solid ${C.orangeBorder}`,
                    background: C.orangeTint,
                    color: C.orangeText,
                    fontWeight: 800,
                    fontSize: 12,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                  <span>Share Range Card</span>
                </button>
              )}
            </div>
            <FieldRangeMapSvg f={active} />
            <div style={{ textAlign: 'center', fontSize: 11.5, color: C.mute, marginTop: 8 }}>
              Wedge size scales with directional OAA from {active.name}&apos;s alignment at {active.position}. Select any fielder below to compare.
            </div>
          </div>
        </section>
      )}

      {/* Sortable MLB Fielder Range & Arm Leaderboard */}
      <section style={{ border: `1px solid ${C.line}`, borderRadius: 10, background: '#FFFFFF', overflow: 'hidden' }}>
        <div style={{ padding: '14px 16px', borderBottom: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h3 data-cue="MLB Fielder Range & Arm Board" style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>
            MLB Fielder Range &amp; Arm Board ({filtered.length} fielders)
          </h3>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 12 }}>
            <span style={{ color: C.mute, fontWeight: 700 }}>Sort by:</span>
            {([
              ['oaa', 'OAA'],
              ['drs', 'DRS'],
              ['frp', 'Fielding Runs'],
              ['armMph', 'Arm mph'],
              ['sprintFps', 'Speed'],
              ['diffSuccessPct', 'Success +/-'],
            ] as const).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                aria-pressed={sortBy === k}
                onClick={() => setSortBy(k)}
                style={{
                  minHeight: 36,
                  padding: '0 10px',
                  borderRadius: 6,
                  border: `1px solid ${sortBy === k ? POS_ACCENT : C.lineStrong}`,
                  background: sortBy === k ? POS_TINT : '#FFFFFF',
                  color: sortBy === k ? POS_INK : C.ink,
                  fontWeight: 700,
                  fontSize: 12,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="ov-scroll" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 11 }}>
                <th style={{ textAlign: 'left', padding: '10px 12px', position: 'sticky', left: 0, background: '#FFFFFF', zIndex: 2 }}>Fielder</th>
                <th style={{ textAlign: 'center', padding: '10px 8px' }}>Pos</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>OAA</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>In</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>Back</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>3B Side</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>1B Side</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>DRS</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>Arm mph</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>Speed</th>
                <th style={{ textAlign: 'right', padding: '10px 12px' }}>Success +/-</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 60).map(f => {
                const isSel = active?.playerId === f.playerId
                const tm = resolveTeam(f.teamAbbrev)
                return (
                  <tr
                    key={f.playerId}
                    onClick={() => setSelectedId(f.playerId)}
                    style={{
                      borderTop: `1px solid ${C.line}`,
                      background: isSel ? POS_TINT : '#FFFFFF',
                      cursor: 'pointer',
                    }}
                  >
                    <td style={{ padding: '8px 12px', position: 'sticky', left: 0, background: isSel ? POS_TINT : '#FFFFFF', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={playerHeadshotUrl(f.playerId, 60)}
                          alt=""
                          width={26}
                          height={26}
                          style={{ borderRadius: '50%', objectFit: 'cover', objectPosition: 'top', background: '#F1F5F9', flexShrink: 0 }}
                        />
                        {tm && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={teamLogoUrl(tm.id)} alt="" width={16} height={16} style={{ objectFit: 'contain', flexShrink: 0 }} />
                        )}
                        <span style={{ fontWeight: 800 }}>{f.name}</span>
                        <span style={{ fontWeight: 600, color: C.mute, fontSize: 11.5 }}>{f.teamAbbrev}</span>
                      </div>
                    </td>
                    <td style={{ padding: '8px 8px', textAlign: 'center', fontWeight: 700 }}>{f.position}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right', fontWeight: 800, color: (f.oaa ?? 0) > 0 ? POS_INK : (f.oaa ?? 0) < 0 ? NEG_COLOR : C.ink }}>
                      {signed(f.oaa)}
                    </td>
                    <td style={{ padding: '8px 8px', textAlign: 'right' }}>{signed(f.oaaInFront)}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right' }}>{signed(f.oaaBehind)}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right' }}>{signed(f.oaaToward3B)}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right' }}>{signed(f.oaaToward1B)}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right', fontWeight: 700 }}>{signed(f.drs)}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right' }}>{f.armMph != null ? f.armMph.toFixed(1) : '-'}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right' }}>{f.sprintFps != null ? f.sprintFps.toFixed(1) : '-'}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: (f.diffSuccessPct ?? 0) > 0 ? POS_INK : (f.diffSuccessPct ?? 0) < 0 ? NEG_COLOR : C.mute }}>
                      {signed(f.diffSuccessPct, '%')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
