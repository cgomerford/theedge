'use client'

// src/components/lab-profile/InfieldMap.tsx
//
// True-to-scale top-down MLB infield alignment blueprint built around post-2023 Statcast rules:
// - All 4 infielders strictly inside the 95 ft infield dirt arc from the pitching rubber (0, 60.5)
// - 2 infielders on each side of the second-base center line (2B boundary drawn explicitly)
// - Interactive Standard, Infield shade (LHB/RHB legal pull shade), Strategic (DP / Infield in / Guard lines),
//   and historical Infield shift presets, paired with a 5-lane gap/hole breakdown table and tap-friendly ball readout.

import { useId, useMemo, useState, type PointerEvent } from 'react'
import { C } from '@/components/team/ui'

export type SetRow = { set: string; n: number; share: string; leagueShare: string; avg: string; leagueAvg: string }
export type MapBall = {
  set: string | null
  x: number
  y: number
  hit: boolean
  pos: number | null
  name: string | null
  event: string | null
  type: string | null
  la: number | null
  xwoba: number | null
}

type Pos = '3B' | 'SS' | '2B' | '1B'
type StrategicPreset = 'dp' | 'in' | 'lines'
type BallScope = 'all' | 'gb'
type Outcome = 'out' | 'single' | 'xbh' | 'hr'

const BLUE_DEEP = '#1D4ED8'
const BLUE_MID = '#2563EB'
const BLUE_SKY = '#0284C7'
const SLATE = '#475569'

// Polar coordinates: [angle in degrees from straight up the middle (-45 = 3B line, +45 = 1B line), depth in feet from home].
// Every 2023+ legal preset stays strictly inside the 95 ft dirt arc from the pitching rubber (0, 60.5) and keeps 2 per side of 2B.
const STANDARD: Record<Pos, [number, number]> = {
  '3B': [-33, 114],
  SS: [-15, 144],
  '2B': [15, 144],
  '1B': [34, 112],
}
// Post-2023 legal Infield shade vs LHB (shaded toward 1B pull side; 2B at +26.5 deg, 141 ft is 91.5 ft from rubber = strictly on dirt).
const SHADE_LHB: Record<Pos, [number, number]> = {
  '3B': [-25, 120],
  SS: [-3.5, 149],
  '2B': [26.5, 141],
  '1B': [37, 116],
}
// Pre-2023 historical overshift vs LHB (3 infielders on the right side of 2B; shown only for legacy season data).
const SHIFT_LHB: Record<Pos, [number, number]> = {
  '3B': [-18, 128],
  SS: [9, 149],
  '2B': [29, 152],
  '1B': [37, 118],
}
// Canonical MLB Strategic situational alignments grouped under Statcast's "Strategic" label.
const STRATEGIC: Record<StrategicPreset, { label: string; note: string; pos: Record<Pos, [number, number]> }> = {
  dp: {
    label: 'Double-play depth',
    note: 'Middle infielders pinch closer to 2B and play shallower to turn two; 1B holds closer to the bag.',
    pos: { '3B': [-32, 110], SS: [-10, 133], '2B': [10, 133], '1B': [41, 96] },
  },
  in: {
    label: 'Infield in',
    note: 'All four infielders pull up to the grass edge to cut down a runner breaking home from third.',
    pos: { '3B': [-34, 93], SS: [-16, 105], '2B': [16, 105], '1B': [34, 93] },
  },
  lines: {
    label: 'Guarding lines',
    note: 'Corners hug the foul lines to prevent extra-base hits down the line while SS/2B play deep on the dirt.',
    pos: { '3B': [-41, 114], SS: [-18, 146], '2B': [18, 146], '1B': [41, 114] },
  },
}

const NUMBER: Record<Pos, number> = { '1B': 3, '2B': 4, '3B': 5, SS: 6 }
const MIRROR: Record<Pos, Pos> = { '1B': '3B', '3B': '1B', '2B': 'SS', SS: '2B' }
const ORDER: Pos[] = ['3B', 'SS', '2B', '1B']
const LANES = ['3B line', '5-6 hole', 'Up middle', '3-4 hole', '1B line'] as const
const POSITIONS = ['pitcher', 'catcher', 'first base', 'second base', 'third base', 'shortstop', 'left field', 'center field', 'right field']
const OUTCOME_RANK: Record<Outcome, number> = { out: 0, single: 1, xbh: 2, hr: 3 }

// True-to-scale overhead SVG coordinate frame (560 x 404, 1.82 px per foot, Home plate at (280, 366))
const W = 560
const H = 404
const CX = 280
const CY = 366
const SCALE = 1.82
const MAX_R_FT = 198

const r1 = (v: number) => Math.round(v * 10) / 10
const toSvg = (xFt: number, yFt: number): [number, number] => [r1(CX + xFt * SCALE), r1(CY - yFt * SCALE)]
const polarFt = (deg: number, feet: number): [number, number] => [
  Math.sin((deg * Math.PI) / 180) * feet,
  Math.cos((deg * Math.PI) / 180) * feet,
]
const polarSvg = (deg: number, feet: number): [number, number] => {
  const [x, y] = polarFt(deg, feet)
  return toSvg(x, y)
}
const laneFromFt = (x: number, y: number) =>
  Math.max(0, Math.min(4, Math.floor(((Math.atan2(x, Math.max(1, y)) * 180) / Math.PI + 45) / 18)))

const wedgePath = (aDeg: number, bDeg: number, rFt: number) => {
  const rPx = r1(rFt * SCALE)
  const [x1, y1] = polarSvg(aDeg, rFt)
  const [x2, y2] = polarSvg(bDeg, rFt)
  return `M${CX} ${CY}L${x1} ${y1}A${rPx} ${rPx} 0 0 1 ${x2} ${y2}Z`
}

const arcAround = (cxFt: number, cyFt: number, radiusFt: number, fromDeg: number, toDeg: number, steps = 48): [number, number][] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = fromDeg + ((toDeg - fromDeg) * i) / steps
    const [dx, dy] = polarFt(a, radiusFt)
    return [cxFt + dx, cyFt + dy]
  })

const polyPath = (ptsFt: [number, number][]) =>
  `M${ptsFt.map(([x, y]) => toSvg(x, y).join(' ')).join('L')}Z`

const words = (v: string) => {
  const t = v.replace(/_/g, ' ')
  return t[0].toUpperCase() + t.slice(1)
}
const f3 = (v: number | null) => (v == null ? '-' : v.toFixed(3).replace(/^0/, ''))
const over = (a: number, b: number, min = 1) => (b >= min ? a / b : null)
const outcomeOf = (b: MapBall): Outcome => {
  if (b.event === 'home_run') return 'hr'
  if (b.event === 'double' || b.event === 'triple') return 'xbh'
  if (b.event === 'single' || b.hit) return 'single'
  return 'out'
}

export default function InfieldMap({ sets, balls, hitter }: { sets: SetRow[]; balls: MapBall[]; hitter: 'all' | 'L' | 'R' }) {
  const arrowId = useId()
  const [want, setWant] = useState('Standard')
  const [shadeSide, setShadeSide] = useState<'L' | 'R'>(hitter === 'R' ? 'R' : 'L')
  const [stratPreset, setStratPreset] = useState<StrategicPreset>('dp')
  const [scope, setScope] = useState<BallScope>('all')
  const [showReach, setShowReach] = useState(true)
  const [hoverLane, setHoverLane] = useState<number | null>(null)
  const [heldLane, setHeldLane] = useState<number | null>(null)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [heldIdx, setHeldIdx] = useState<number | null>(null)

  const row = sets.find(s => s.set === want) ?? sets[0]
  const litLane = hoverLane ?? heldLane

  const isShade = row?.set === 'Infield shade'
  const isShift = row?.set === 'Infield shift'
  const isStrategic = row?.set === 'Strategic'
  const effectiveSide: 'L' | 'R' = hitter === 'all' ? shadeSide : hitter
  const righty = effectiveSide === 'R'

  // Filter balls to the active alignment set + optional ground-ball focus
  const mineAll = useMemo(() => (row ? balls.filter(b => b.set === row.set) : []), [balls, row])
  const mine = useMemo(
    () => (scope === 'gb' ? mineAll.filter(b => b.type === 'ground_ball') : mineAll),
    [mineAll, scope],
  )
  const gbCount = useMemo(() => mineAll.filter(b => b.type === 'ground_ball').length, [mineAll])

  // Balls that land inside the infield & shallow outfield view (<= 198 ft)
  const plotted = useMemo(() => {
    return mine
      .map((b, idx) => {
        const dist = Math.hypot(b.x, b.y)
        const [sx, sy] = toSvg(b.x, b.y)
        const inBounds = b.y > -4 && dist <= MAX_R_FT && sx >= 14 && sx <= W - 14 && sy >= 14 && sy <= H - 14
        return {
          idx,
          b,
          sx,
          sy,
          inBounds,
          lane: laneFromFt(b.x, b.y),
          outcome: outcomeOf(b),
        }
      })
      .filter(p => p.inBounds)
      .sort((a, b) => OUTCOME_RANK[a.outcome] - OUTCOME_RANK[b.outcome])
  }, [mine])

  // 5-lane hole & gap breakdown across all balls in the active set & scope
  const laneRows = useMemo(() => {
    return LANES.map((name, i) => {
      const xs = mine.filter(b => laneFromFt(b.x, b.y) === i)
      const h = xs.filter(b => b.hit).length
      const xws = xs.map(b => b.xwoba).filter((v): v is number => v != null)
      const xw = xws.length >= 5 ? xws.reduce((a, b) => a + b, 0) / xws.length : null
      return { name, i, n: xs.length, h, avg: over(h, xs.length, 5), xw }
    })
  }, [mine])

  if (!row) return <p className="ov-empty">No infield settings stored for these balls.</p>

  const stdFt = (p: Pos) => polarFt(...STANDARD[p])
  const spotFt = (p: Pos): [number, number] => {
    if (isShade) {
      if (!righty) return polarFt(...SHADE_LHB[p])
      const [deg, feet] = SHADE_LHB[MIRROR[p]]
      return polarFt(-deg, feet)
    }
    if (isShift) {
      if (!righty) return polarFt(...SHIFT_LHB[p])
      const [deg, feet] = SHIFT_LHB[MIRROR[p]]
      return polarFt(-deg, feet)
    }
    if (isStrategic) return polarFt(...STRATEGIC[stratPreset].pos[p])
    return stdFt(p)
  }

  // Primary defender who handled the most balls at each infield position in this alignment
  const primaryFielder = (p: Pos): string | null => {
    const counts = new Map<string, number>()
    for (const b of mineAll) {
      if (b.pos === NUMBER[p] && b.name) counts.set(b.name, (counts.get(b.name) ?? 0) + 1)
    }
    const top = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]
    if (!top) return null
    const parts = top.split(' ')
    return parts.length > 1 ? parts.slice(1).join(' ') : top
  }

  const inspectedIdx = hoverIdx ?? heldIdx
  const inspected = inspectedIdx == null ? null : plotted.find(p => p.idx === inspectedIdx) ?? null

  const pickLane = (i: number) => ({
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') setHoverLane(i)
    },
    onPointerLeave: () => setHoverLane(null),
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation()
      setHeldLane(curr => (curr === i ? null : i))
    },
  })

  // Field geometry paths (exact MLB dimensions: 90 ft bases, 60.5 ft rubber, 95 ft dirt cutout radius from rubber)
  const dirtArcPts = arcAround(0, 60.5, 95, -67, 67)
  const dirtSkinPath = polyPath([[0, -10], ...dirtArcPts])
  const infieldGrassPath = polyPath([
    [0, 14],
    [52, 63.6],
    [0, 113.5],
    [-52, 63.6],
  ])
  const outfieldArcPath = (() => {
    const rPx = r1(MAX_R_FT * SCALE)
    const [x1, y1] = polarSvg(-46, MAX_R_FT)
    const [x2, y2] = polarSvg(46, MAX_R_FT)
    return `M${CX} ${CY}L${x1} ${y1}A${rPx} ${rPx} 0 0 1 ${x2} ${y2}Z`
  })()
  const basesFt: [number, number][] = [
    [63.64, 63.64],
    [0, 127.28],
    [-63.64, 63.64],
  ]
  const [moundX, moundY] = toSvg(0, 60.5)
  const [lineTopX, lineTopY] = toSvg(0, 155.5)
  const [dirtLabelX, dirtLabelY] = toSvg(...arcAround(0, 60.5, 95, 42, 42, 1)[0])

  const alignmentSummary = isShade
    ? righty
      ? 'Legal post-2023 pull shade vs RHB: 2B pinches up to the right edge of 2B, SS slides deep in the 5-6 hole on the dirt, opening the 3-4 gap.'
      : 'Legal post-2023 pull shade vs LHB: SS pinches up to the left edge of 2B, 2B slides deep in the 3-4 hole on the dirt, opening the 5-6 gap.'
    : isShift
      ? 'Pre-2023 historical overshift with three infielders on the pull side of second base (banned starting in 2023).'
      : isStrategic
        ? `Statcast groups situational setups under Strategic. Showing ${STRATEGIC[stratPreset].label.toLowerCase()}: ${STRATEGIC[stratPreset].note}`
        : 'Standard neutral alignment: two infielders per side of second base, balanced depth on the infield dirt.'

  return (
    <div className="im2">
      <style>{IM_CSS}</style>

      {/* Alignment selector cards */}
      <div className="im2-tabs" role="group" aria-label="Infield alignment">
        {sets.map(s => (
          <button
            key={s.set}
            type="button"
            aria-pressed={s.set === row.set}
            onClick={() => {
              setWant(s.set)
              setHeldIdx(null)
              setHoverIdx(null)
            }}
          >
            <div className="im2-th">
              <b>{s.set}</b>
              <span className="im2-share">{s.share}</span>
            </div>
            <span className="im2-sub">
              AVG <em>{s.avg}</em>
              {s.leagueAvg !== '-' && s.leagueAvg !== '–' ? ` (lg ${s.leagueAvg})` : ''} · {s.n} BIP
            </span>
            {s.leagueShare !== '-' && s.leagueShare !== '–' && (
              <span className="im2-lg">MLB share {s.leagueShare}</span>
            )}
          </button>
        ))}
      </div>

      {/* Contextual controls row: shade side preview, strategic sub-preset, ball scope, reach toggle */}
      <div className="im2-bar">
        <div className="im2-bar-l">
          {(isShade || isShift) && hitter === 'all' && (
            <div className="im2-seg" role="group" aria-label="Shade batter handedness preview">
              <button type="button" aria-pressed={shadeSide === 'L'} onClick={() => setShadeSide('L')}>
                Shade vs LHB
              </button>
              <button type="button" aria-pressed={shadeSide === 'R'} onClick={() => setShadeSide('R')}>
                Shade vs RHB
              </button>
            </div>
          )}
          {isStrategic && (
            <div className="im2-seg" role="group" aria-label="Strategic reference preset">
              {(['dp', 'in', 'lines'] as const).map(k => (
                <button key={k} type="button" aria-pressed={stratPreset === k} onClick={() => setStratPreset(k)}>
                  {STRATEGIC[k].label}
                </button>
              ))}
            </div>
          )}
          <div className="im2-seg" role="group" aria-label="Balls shown on infield map">
            <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
              All BIP ({mineAll.length})
            </button>
            <button type="button" aria-pressed={scope === 'gb'} onClick={() => setScope('gb')}>
              Grounders ({gbCount})
            </button>
          </div>
        </div>
        <button
          type="button"
          className={`im2-chk${showReach ? ' on' : ''}`}
          aria-pressed={showReach}
          onClick={() => setShowReach(v => !v)}
        >
          {showReach ? 'Hide range zones' : 'Show range zones'}
        </button>
      </div>

      <p className="im2-note">{alignmentSummary}</p>

      {/* Main 2-column layout: Top-down architectural infield blueprint (left) + 5-lane gap breakdown (right) */}
      <div className="im2-grid">
        <div className="im2-map-col">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            width="100%"
            className="im2-svg"
            role="img"
            aria-label={`${row.set} infield alignment showing ${plotted.length} balls in play`}
            onClick={() => {
              setHeldIdx(null)
              setHeldLane(null)
            }}
          >
            <defs>
              <marker id={arrowId} viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0 1L7 4L0 7Z" fill={BLUE_MID} />
              </marker>
            </defs>

            {/* Clean architectural backdrop + shallow outfield turf wash */}
            <rect width={W} height={H} fill={C.soft} rx={4} />
            <path d={outfieldArcPath} fill="#EAF1F8" />

            {/* Subtle 5-lane interactive sectors */}
            {LANES.map((_, i) => (
              <path
                key={i}
                d={wedgePath(-45 + i * 18, -27 + i * 18, MAX_R_FT)}
                fill={BLUE_MID}
                fillOpacity={litLane === i ? 0.14 : 0}
                stroke={litLane === i ? BLUE_MID : 'transparent'}
                strokeOpacity={0.35}
                strokeWidth={1}
                style={{ cursor: 'pointer', transition: 'fill-opacity .18s ease' }}
                {...pickLane(i)}
              />
            ))}

            {/* 95 ft regulation infield dirt skin from pitching rubber + inner grass diamond */}
            <path d={dirtSkinPath} fill="#F1ECE3" stroke="#C5BBAE" strokeWidth={1.35} pointerEvents="none" />
            <path d={infieldGrassPath} fill="#E4EEF6" stroke="#C9D7E5" strokeWidth={1} pointerEvents="none" />

            {/* Home plate circle & pitching mound */}
            <circle cx={CX} cy={CY} r={r1(13 * SCALE)} fill="#F1ECE3" stroke="#C5BBAE" strokeWidth={1} pointerEvents="none" />
            <circle cx={moundX} cy={moundY} r={r1(9 * SCALE)} fill="#E5DDD1" stroke="#C5BBAE" strokeWidth={1} pointerEvents="none" />
            <rect x={moundX - 4} y={moundY - 1} width={8} height={2} fill={C.card} pointerEvents="none" />

            {/* Foul lines & basepaths */}
            <g fill="none" pointerEvents="none">
              <path
                d={`M${CX} ${CY}L${polarSvg(-45, MAX_R_FT).join(' ')}M${CX} ${CY}L${polarSvg(45, MAX_R_FT).join(' ')}`}
                stroke={C.lineStrong}
                strokeWidth={1.5}
              />
              <path
                d={`M${CX} ${CY}L${toSvg(63.64, 63.64).join(' ')}L${toSvg(0, 127.28).join(' ')}L${toSvg(-63.64, 63.64).join(' ')}Z`}
                stroke="#B8C5D4"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              {/* 2023+ MLB rule: 2B center line (2 infielders required on each side) */}
              <line
                x1={moundX}
                y1={moundY}
                x2={lineTopX}
                y2={lineTopY}
                stroke={BLUE_MID}
                strokeOpacity={0.45}
                strokeWidth={1.25}
                strokeDasharray="4 3"
              />
              <text x={lineTopX} y={lineTopY - 7} textAnchor="middle" fontSize={9.5} fontWeight={700} fill={C.blueText}>
                2B line (2 per side)
              </text>
              <text x={dirtLabelX + 8} y={dirtLabelY - 4} fontSize={9} fontWeight={600} fill={C.mute}>
                95 ft dirt edge
              </text>
            </g>

            {/* Bases & home plate */}
            {basesFt.map(([bxFt, byFt], i) => {
              const [bx, by] = toSvg(bxFt, byFt)
              return (
                <rect
                  key={i}
                  x={bx - 3.5}
                  y={by - 3.5}
                  width={7}
                  height={7}
                  transform={`rotate(45 ${bx} ${by})`}
                  fill={C.card}
                  stroke={SLATE}
                  strokeWidth={1.2}
                  pointerEvents="none"
                />
              )
            })}
            <polygon
              points={`${CX},${CY + 3} ${CX - 3.5},${CY} ${CX - 3.5},${CY - 3.5} ${CX + 3.5},${CY - 3.5} ${CX + 3.5},${CY}`}
              fill={C.card}
              stroke={SLATE}
              strokeWidth={1.2}
              pointerEvents="none"
            />

            {/* Fielder lateral reach zones & Standard -> Active displacement arrows */}
            {ORDER.map(p => {
              const [ux, uy] = stdFt(p)
              const [fx, fy] = spotFt(p)
              const [usx, usy] = toSvg(ux, uy)
              const [fsx, fsy] = toSvg(fx, fy)
              const movedFt = Math.hypot(fx - ux, fy - uy)
              const moved = movedFt > 2.5
              const reachPx = r1(15.5 * SCALE)
              return (
                <g key={`vec-${p}`} pointerEvents="none">
                  {showReach && (
                    <g style={{ transform: `translate(${fsx}px, ${fsy}px)` }} className="im2-fielder">
                      <circle
                        r={reachPx}
                        fill={moved ? BLUE_MID : SLATE}
                        fillOpacity={moved ? 0.1 : 0.06}
                        stroke={moved ? BLUE_MID : SLATE}
                        strokeOpacity={moved ? 0.35 : 0.22}
                        strokeWidth={1}
                        strokeDasharray="3 3"
                      />
                    </g>
                  )}
                  {moved && (
                    <>
                      <circle cx={usx} cy={usy} r={5} fill="none" stroke={SLATE} strokeOpacity={0.45} strokeWidth={1.25} strokeDasharray="2 2" />
                      <line
                        x1={usx}
                        y1={usy}
                        x2={fsx}
                        y2={fsy}
                        stroke={BLUE_MID}
                        strokeWidth={1.75}
                        strokeDasharray="4 3"
                        markerEnd={`url(#${arrowId})`}
                      />
                    </>
                  )}
                </g>
              )
            })}

            {/* Plotted balls in play (unified blue-led outcome encoding) */}
            {plotted.map(p => {
              const inLane = litLane == null || p.lane === litLane
              const isSel = inspected?.idx === p.idx
              const op = isSel ? 1 : inLane ? (p.outcome === 'out' ? 0.72 : 0.92) : 0.12
              return (
                <g
                  key={p.idx}
                  opacity={op}
                  style={{ cursor: 'pointer', outline: 'none' }}
                  tabIndex={0}
                  role="button"
                  aria-label={`${p.b.event ? words(p.b.event) : 'Ball in play'}${p.b.name ? `, ${p.b.name}` : ''}`}
                  onPointerEnter={e => {
                    if (e.pointerType === 'mouse') setHoverIdx(p.idx)
                  }}
                  onPointerLeave={() => setHoverIdx(null)}
                  onFocus={() => setHoverIdx(p.idx)}
                  onBlur={() => setHoverIdx(null)}
                  onClick={e => {
                    e.stopPropagation()
                    setHeldIdx(curr => (curr === p.idx ? null : p.idx))
                  }}
                >
                  <circle cx={p.sx} cy={p.sy} r={9} fill="transparent" />
                  {p.outcome === 'out' && (
                    <circle cx={p.sx} cy={p.sy} r={isSel ? 4.4 : 3.2} fill={C.card} stroke={C.body} strokeWidth={1.2} />
                  )}
                  {p.outcome === 'single' && (
                    <circle cx={p.sx} cy={p.sy} r={isSel ? 5.2 : 4} fill={C.ink} stroke={C.card} strokeWidth={0.9} />
                  )}
                  {p.outcome === 'xbh' && (
                    <rect
                      x={p.sx - (isSel ? 4.6 : 3.8)}
                      y={p.sy - (isSel ? 4.6 : 3.8)}
                      width={isSel ? 9.2 : 7.6}
                      height={isSel ? 9.2 : 7.6}
                      transform={`rotate(45 ${p.sx} ${p.sy})`}
                      fill={BLUE_SKY}
                      stroke={C.card}
                      strokeWidth={1}
                    />
                  )}
                  {p.outcome === 'hr' && (
                    <>
                      <circle cx={p.sx} cy={p.sy} r={isSel ? 8.2 : 7} fill="none" stroke={BLUE_DEEP} strokeWidth={1.4} strokeOpacity={0.75} />
                      <circle cx={p.sx} cy={p.sy} r={isSel ? 5.4 : 4.6} fill={BLUE_DEEP} stroke={C.card} strokeWidth={1} />
                    </>
                  )}
                </g>
              )
            })}

            {/* Top-layer inspection ring */}
            {inspected && (
              <circle cx={inspected.sx} cy={inspected.sy} r={10} fill="none" stroke={C.ink} strokeWidth={2} pointerEvents="none" />
            )}

            {/* Pitcher & Catcher anchors */}
            {([
              ['P', 0, 60.5],
              ['C', 0, -10],
            ] as const).map(([label, xFt, yFt]) => {
              const [px, py] = toSvg(xFt, yFt)
              return (
                <g key={label} transform={`translate(${px} ${py})`} pointerEvents="none">
                  <circle r={8.5} fill={C.card} stroke={SLATE} strokeWidth={1.25} />
                  <text y={3.2} textAnchor="middle" fontSize={8.5} fontWeight={800} fill={SLATE}>
                    {label}
                  </text>
                </g>
              )
            })}

            {/* 4 Infielder markers (smooth animated reposition on alignment or side change) */}
            {ORDER.map(p => {
              const [ux, uy] = stdFt(p)
              const [fx, fy] = spotFt(p)
              const [fsx, fsy] = toSvg(fx, fy)
              const moved = Math.hypot(fx - ux, fy - uy) > 2.5
              const col = moved ? BLUE_DEEP : SLATE
              const who = primaryFielder(p)
              const labelBelow = p === '1B' || p === '3B'
              return (
                <g
                  key={p}
                  style={{ transform: `translate(${fsx}px, ${fsy}px)` }}
                  className="im2-fielder"
                  pointerEvents="none"
                >
                  <circle r={12.5} fill={moved ? BLUE_DEEP : C.card} stroke={col} strokeWidth={2} />
                  <text y={3.8} textAnchor="middle" fontSize={10} fontWeight={800} fill={moved ? '#FFFFFF' : C.ink}>
                    {p}
                  </text>
                  {who && (
                    <text
                      y={labelBelow ? 23 : -17}
                      textAnchor="middle"
                      fontSize={9.5}
                      fontWeight={700}
                      fill={C.ink}
                      stroke={C.card}
                      strokeWidth={3}
                      paintOrder="stroke"
                    >
                      {who}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>

          {/* Compact legend */}
          <div className="im2-legend">
            <span>
              <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true">
                <circle cx={6} cy={6} r={3.5} fill={C.card} stroke={C.body} strokeWidth={1.3} />
              </svg>
              Out
            </span>
            <span>
              <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true">
                <circle cx={6} cy={6} r={4} fill={C.ink} />
              </svg>
              Single
            </span>
            <span>
              <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true">
                <rect x={2.5} y={2.5} width={7} height={7} transform="rotate(45 6 6)" fill={BLUE_SKY} />
              </svg>
              2B / 3B
            </span>
            <span>
              <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden="true">
                <circle cx={7} cy={7} r={5} fill={BLUE_DEEP} />
              </svg>
              Shaded fielder
            </span>
            <span className="im2-count">
              {plotted.length} of {mine.length} balls in infield view
            </span>
          </div>

          {/* Pinned tap-friendly ball readout */}
          <div className="im2-readout" aria-live="polite">
            {inspected ? (
              <>
                <div className="im2-r1">
                  <b>{inspected.b.event ? words(inspected.b.event) : 'Ball in play'}</b>
                  {inspected.b.type && <span>{words(inspected.b.type)}</span>}
                  {inspected.b.la != null && <span>{Math.round(inspected.b.la)} deg LA</span>}
                  {inspected.b.xwoba != null && <span>{f3(inspected.b.xwoba)} xwOBA</span>}
                </div>
                <div className="im2-r2">
                  {inspected.b.pos != null && (
                    <span>
                      Fielded by {inspected.b.name ?? 'defender'} ({POSITIONS[inspected.b.pos - 1]})
                    </span>
                  )}
                  <span>
                    Lane: {LANES[inspected.lane]} · {Math.round(Math.hypot(inspected.b.x, inspected.b.y))} ft from home
                  </span>
                </div>
              </>
            ) : (
              <p className="im2-rempty">
                Hover or tap any ball to inspect the play. Click any gap row on the right to spotlight that lane on the infield.
              </p>
            )}
          </div>
        </div>

        {/* Right column: 5-lane Gap & Hole breakdown for the selected alignment */}
        <div className="im2-tbl-col">
          <div className="im2-tbl-head">
            <span>Gap &amp; hole results ({row.set})</span>
            {heldLane != null && (
              <button type="button" className="im2-clear" onClick={() => setHeldLane(null)}>
                Clear lane
              </button>
            )}
          </div>
          <div className="im2-tw">
            <table className="im2-tbl">
              <thead>
                <tr>
                  <th scope="col">Infield lane</th>
                  <th scope="col">BIP</th>
                  <th scope="col">Hits</th>
                  <th scope="col">AVG</th>
                  <th scope="col">xwOBA</th>
                </tr>
              </thead>
              <tbody>
                {laneRows.map(l => (
                  <tr key={l.i} className={litLane === l.i ? 'on' : undefined} {...pickLane(l.i)}>
                    <th scope="row">{l.name}</th>
                    <td>{l.n}</td>
                    <td>{l.h}</td>
                    <td>
                      <b>{f3(l.avg)}</b>
                    </td>
                    <td>{f3(l.xw)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  <td>{mine.length}</td>
                  <td>{mine.filter(b => b.hit).length}</td>
                  <td>{f3(over(mine.filter(b => b.hit).length, mine.length, 5))}</td>
                  <td>
                    {(() => {
                      const xs = mine.map(b => b.xwoba).filter((v): v is number => v != null)
                      return f3(xs.length >= 5 ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
                    })()}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="ov-src" style={{ paddingTop: 10 }}>
            Fielder markers illustrate Baseball Savant&apos;s post-2023 alignment classes within MLB&apos;s 95 ft dirt boundary and two-per-side rule; exact fielder tracking coordinates are not published in pitch logs. Lane AVG and xwOBA show from 5 balls.
          </p>
        </div>
      </div>
    </div>
  )
}

const IM_CSS = `
.im2{display:flex;flex-direction:column;gap:12px}
.im2-tabs{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px}
.im2-tabs>button{display:flex;flex-direction:column;gap:3px;text-align:left;padding:10px 12px;min-height:44px;border:1px solid ${C.line};border-radius:6px;background:${C.card};font:inherit;color:${C.ink};cursor:pointer;transition:border-color .15s,background .15s}
.im2-tabs>button:hover{border-color:${C.lineStrong}}
.im2-tabs>button[aria-pressed=true]{border-color:${C.blue};background:${C.blueTint}}
.im2-th{display:flex;justify-content:space-between;align-items:baseline;gap:8px;width:100%}
.im2-th b{font-size:14px;font-weight:800;color:${C.ink}}
.im2-share{font-size:13px;font-weight:800;color:${C.blueText}}
.im2-sub{font-size:11.5px;color:${C.body}}
.im2-sub em{font-style:normal;font-weight:800;color:${C.ink}}
.im2-lg{font-size:10.5px;color:${C.mute}}
.im2-bar{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.im2-bar-l{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.im2-seg{display:inline-flex;gap:3px;padding:3px;background:${C.sand};border-radius:6px}
.im2-seg button{min-height:36px;padding:0 10px;border:0;border-radius:5px;background:transparent;font:inherit;font-size:12px;font-weight:700;color:${C.body};cursor:pointer}
.im2-seg button[aria-pressed=true]{background:${C.card};color:${C.ink};outline:1px solid ${C.lineStrong}}
.im2-chk{min-height:36px;padding:0 10px;border:1px solid ${C.line};border-radius:5px;background:${C.card};font:inherit;font-size:11.5px;font-weight:700;color:${C.body};cursor:pointer}
.im2-chk.on{border-color:${C.blue};color:${C.blueText};background:${C.blueTint}}
.im2-note{margin:0;font-size:12px;color:${C.body};line-height:1.45}
.im2-grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:18px;align-items:start}
.im2-map-col{display:flex;flex-direction:column;min-width:0}
.im2-svg{display:block;width:100%;height:auto;border:1px solid ${C.line};border-radius:6px}
.im2-fielder{transition:transform .45s cubic-bezier(0.22,1,0.36,1)}
.im2-legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin-top:8px;font-size:11px;font-weight:600;color:${C.body}}
.im2-legend>span{display:inline-flex;align-items:center;gap:4px}
.im2-count{margin-left:auto;color:${C.mute};font-weight:500}
.im2-readout{width:100%;min-height:50px;margin-top:8px;padding:8px 12px;border:1px solid ${C.line};border-radius:4px;background:${C.soft};display:flex;flex-direction:column;justify-content:center;gap:2px}
.im2-r1{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;font-size:12.5px;color:${C.ink}}
.im2-r1 b{font-weight:800}
.im2-r1 span{color:${C.body};font-weight:600}
.im2-r2{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:11.5px;color:${C.mute}}
.im2-rempty{margin:0;font-size:11.5px;color:${C.mute};line-height:1.4}
.im2-tbl-col{display:flex;flex-direction:column;min-width:0}
.im2-tbl-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:${C.mute}}
.im2-clear{border:0;background:none;padding:0;font:inherit;font-size:11px;font-weight:700;letter-spacing:0;text-transform:none;color:${C.blueText};cursor:pointer;text-decoration:underline}
.im2-tw{overflow-x:auto;-webkit-overflow-scrolling:touch;width:100%}
.im2-tbl{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
.im2-tbl th,.im2-tbl td{padding:9px 6px;text-align:right;white-space:nowrap;border-bottom:1px solid ${C.line}}
.im2-tbl thead th{font-size:11px;font-weight:700;color:${C.mute}}
.im2-tbl tr>:first-child{text-align:left;position:sticky;left:0;background:${C.card};z-index:1}
.im2-tbl tbody th{font-weight:700;color:${C.ink}}
.im2-tbl tbody tr{cursor:pointer}
.im2-tbl tbody tr:hover>*{background:${C.sand}}
.im2-tbl tbody tr.on>*{background:${C.blueTint} !important}
.im2-tbl tfoot th,.im2-tbl tfoot td{font-size:11.5px;font-weight:700;color:${C.mute};border-bottom:0}
@media(max-width:1080px){
  .im2-grid{grid-template-columns:minmax(0,1fr)}
}
@media(max-width:640px){
  .im2-seg button,.im2-chk{min-height:44px}
  .im2-count{margin-left:0}
}
@media(prefers-reduced-motion:reduce){
  .im2-fielder{transition:none}
}
`
