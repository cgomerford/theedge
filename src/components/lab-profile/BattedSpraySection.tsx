'use client'

// src/components/lab-profile/BattedSpraySection.tsx
//
// Upgraded "Where the ball goes" interactive spray & batted-ball explorer for the pitcher Statcast tab.
// Lets the reader switch pitches, batted-ball trajectories, hitter handedness, contact quality filters,
// and dot coloring (hit outcome vs pitch type) while inspecting individual balls and lane-level MLB deltas.

import { useMemo, useState, type PointerEvent } from 'react'
import { C } from '@/components/team/ui'
import { PITCH_ORDER, pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import type { Ball, Batted, LeagueRow } from '@/lib/lab-profile/batted'
import InfieldMap, { type MapBall } from './InfieldMap'

type Side = 'all' | 'L' | 'R'
type Kind = 'all' | 'ground_ball' | 'line_drive' | 'fly_ball' | 'popup'
type ContactFilter = 'all' | 'hits' | 'hard' | 'barrels'
type ColorMode = 'hit' | 'pitch'
type Outcome = 'out' | 'single' | 'xbh' | 'hr'

const SIDES: readonly (readonly [Side, string])[] = [
  ['all', 'All hitters'],
  ['L', 'vs LHB'],
  ['R', 'vs RHB'],
]
const KINDS: readonly (readonly [Kind, string, string])[] = [
  ['all', 'All BIP', 'All'],
  ['ground_ball', 'Ground balls', 'GB'],
  ['line_drive', 'Line drives', 'LD'],
  ['fly_ball', 'Fly balls', 'FB'],
  ['popup', 'Pop-ups', 'PU'],
]
const CONTACTS: readonly (readonly [ContactFilter, string])[] = [
  ['all', 'All contact'],
  ['hits', 'Hits only'],
  ['hard', 'Hard-hit 95+'],
  ['barrels', 'Barrels'],
]

const HIT = new Set(['single', 'double', 'triple', 'home_run'])
const GROUND = ['Third base', 'Shortstop', 'Up middle', 'Second base', 'First base']
const AIR = ['Left', 'Left-center', 'Center', 'Right-center', 'Right']
const SHORT = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']
const POS = ['Pitcher', 'Catcher', 'First base', 'Second base', 'Third base', 'Shortstop', 'Left field', 'Center field', 'Right field']

const OUTCOME_RANK: Record<Outcome, number> = { out: 0, single: 1, xbh: 2, hr: 3 }
const BLUE_DEEP = '#1D4ED8'
const BLUE_MID = '#2563EB'
const BLUE_SKY = '#0284C7'
const BLUE_NAVY = '#1E3A5F'
const TRAJ_COLOR: Record<Exclude<Kind, 'all'>, string> = {
  ground_ball: BLUE_NAVY,
  line_drive: BLUE_MID,
  fly_ball: '#60A5FA',
  popup: C.stone,
}

const pc = (v: number | null, d = 0) => (v == null ? '-' : `${(v * 100).toFixed(d)}%`)
const f3 = (v: number | null) => (v == null ? '-' : v.toFixed(3).replace(/^0/, ''))
const f1 = (v: number | null) => (v == null ? '-' : v.toFixed(1))
const over = (a: number, b: number, min = 1) => (b >= min ? a / b : null)
const avgOf = (xs: number[], min = 1) => (xs.length >= min ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const words = (v: string) => {
  const t = v.replace(/_/g, ' ')
  return t[0].toUpperCase() + t.slice(1)
}
const fmtDate = (iso: string | null) => {
  if (!iso || iso.length < 10) return null
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const m = Number(iso.slice(5, 7))
  const d = Number(iso.slice(8, 10))
  return m >= 1 && m <= 12 && d >= 1 ? `${months[m - 1]} ${d}` : iso
}

const outcomeOf = (ev: string | null): Outcome => {
  if (ev === 'home_run') return 'hr'
  if (ev === 'double' || ev === 'triple') return 'xbh'
  if (ev === 'single') return 'single'
  return 'out'
}

const matchesContactFilter = (b: Ball, filter: ContactFilter): boolean => {
  if (filter === 'all') return true
  if (filter === 'hits') return b[4] != null && HIT.has(b[4])
  if (filter === 'hard') return b[11] != null && b[11] >= 95
  if (filter === 'barrels') return b[12] === true
  return true
}

// Same 5-lane 18-degree math as batted.ts
const laneOf = (x: number, y: number) =>
  Math.max(0, Math.min(4, Math.floor(((Math.atan2(x - 125.42, 198.27 - y) * 180) / Math.PI + 45) / 18)))

// Geometry constants for SVG viewBox 0 0 420 376
// Home plate at (210, 344); R_OUTER = 274 maps cleanly to 428 ft (0.6402 px/ft, 1.60 px per Savant unit)
const CX = 210
const CY = 344
const R_OUTER = 274
const PX_PER_FT = R_OUTER / 428
const r2 = (v: number) => Math.round(v * 100) / 100
const pt = (deg: number, distPx: number): [number, number] => [
  r2(CX + Math.sin((deg * Math.PI) / 180) * distPx),
  r2(CY - Math.cos((deg * Math.PI) / 180) * distPx),
]
const wedgePath = (a: number, b: number, radius = R_OUTER) => {
  const [x1, y1] = pt(a, radius)
  const [x2, y2] = pt(b, radius)
  return `M${CX} ${CY}L${x1} ${y1}A${radius} ${radius} 0 0 1 ${x2} ${y2}Z`
}
const arcPath = (feet: number) => {
  const rad = r2(feet * PX_PER_FT)
  const [x1, y1] = pt(-45, rad)
  const [x2, y2] = pt(45, rad)
  return `M${x1} ${y1}A${rad} ${rad} 0 0 1 ${x2} ${y2}`
}

type PlottedBall = {
  id: number
  ball: Ball
  x: number
  y: number
  lane: number
  outcome: Outcome
  matchesContact: boolean
}

export default function BattedSpraySection({ batted }: { batted: Batted }) {
  const [pitch, setPitch] = useState<string>('all')
  const [kind, setKind] = useState<Kind>('all')
  const [side, setSide] = useState<Side>('all')
  const [contact, setContact] = useState<ContactFilter>('all')
  const [colorBy, setColorBy] = useState<ColorMode>('hit')
  const [hoverLane, setHoverLane] = useState<number | null>(null)
  const [heldLane, setHeldLane] = useState<number | null>(null)
  const [hoverBallId, setHoverBallId] = useState<number | null>(null)
  const [heldBallId, setHeldBallId] = useState<number | null>(null)

  const litLane = hoverLane ?? heldLane

  // Available pitch types across the pitcher's balls in play (for the active hitter side)
  const pitchOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const b of batted.balls) {
      if (side !== 'all' && b[0] !== side) continue
      if (b[2] == null || b[3] == null) continue
      const code = b[10]
      if (!code) continue
      counts.set(code, (counts.get(code) ?? 0) + 1)
    }
    const rank = (c: string) => {
      const idx = PITCH_ORDER.indexOf(c)
      return idx < 0 ? 99 : idx
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || rank(a[0]) - rank(b[0]))
  }, [batted.balls, side])

  const activePitch = pitch === 'all' || pitchOptions.some(([c]) => c === pitch) ? pitch : 'all'

  // Balls matching hitter side + pitch (before trajectory or contact filter) for the live GB/LD/FB/PU mix bar
  const sidePitchBalls = useMemo(
    () =>
      batted.balls.filter(
        b =>
          b[2] != null &&
          b[3] != null &&
          (side === 'all' || b[0] === side) &&
          (activePitch === 'all' || b[10] === activePitch),
      ),
    [batted.balls, side, activePitch],
  )

  const trajCounts = useMemo(() => {
    const c = { ground_ball: 0, line_drive: 0, fly_ball: 0, popup: 0 }
    for (const b of sidePitchBalls) {
      if (b[1] === 'ground_ball') c.ground_ball++
      else if (b[1] === 'line_drive') c.line_drive++
      else if (b[1] === 'fly_ball') c.fly_ball++
      else if (b[1] === 'popup') c.popup++
    }
    return c
  }, [sidePitchBalls])

  // Balls matching hitter side + pitch + trajectory (also drives Fielders & InfieldMap below)
  const trajBalls = useMemo(
    () => (kind === 'all' ? sidePitchBalls : sidePitchBalls.filter(b => b[1] === kind)),
    [sidePitchBalls, kind],
  )

  // Balls used for KPI summary and lane breakdown table
  const activeBalls = useMemo(
    () => (contact === 'all' ? trajBalls : trajBalls.filter(b => matchesContactFilter(b, contact))),
    [trajBalls, contact],
  )

  // League comparison is apples-to-apples only when viewing all pitches and all contact
  const showLeague = activePitch === 'all' && contact === 'all'

  // League baseline weighted to his LHB/RHB mix in the active slice
  const league = useMemo(() => {
    const weight = new Map(
      (['L', 'R'] as const).map(s => [
        s,
        activeBalls.length ? activeBalls.filter(b => b[0] === s).length / activeBalls.length : 0,
      ]),
    )
    return (keep: (r: LeagueRow) => boolean) => {
      let share = 0
      let n = 0
      let h = 0
      for (const s of ['L', 'R'] as const) {
        const all = batted.league.filter(
          r => r.stand === s && (side === 'all' || r.stand === side) && (kind === 'all' || r.bb === kind),
        )
        const mine = all.filter(keep)
        const sumN = all.reduce((t, r) => t + r.n, 0)
        const mineN = mine.reduce((t, r) => t + r.n, 0)
        const mineH = mine.reduce((t, r) => t + r.hits, 0)
        const w = weight.get(s) ?? 0
        if (!w || !sumN) continue
        share += w * (mineN / sumN)
        n += w * mineN
        h += w * mineH
      }
      return { share: activeBalls.length ? share : null, avg: over(h, n) }
    }
  }, [activeBalls, batted.league, side, kind])

  const laneNames = kind === 'ground_ball' ? GROUND : AIR
  const lanes = useMemo(() => {
    return laneNames.map((name, i) => {
      const xs = activeBalls.filter(b => laneOf(b[2]!, b[3]!) === i)
      const hs = xs.filter(b => b[4] != null && HIT.has(b[4]))
      const xws = xs.map(b => b[7]).filter((v): v is number => v != null)
      const evs = xs.map(b => b[11]).filter((v): v is number => v != null)
      const base = showLeague ? league(r => r.lane === i) : { share: null, avg: null }
      return {
        name,
        i,
        xs,
        h: hs.length,
        one: hs.filter(b => b[4] === 'single').length,
        extra: hs.filter(b => b[4] === 'double' || b[4] === 'triple').length,
        hr: hs.filter(b => b[4] === 'home_run').length,
        xw: avgOf(xws, 10),
        ev: avgOf(evs, 5),
        base,
      }
    })
  }, [laneNames, activeBalls, showLeague, league])

  const maxLaneCount = Math.max(1, ...lanes.map(l => l.xs.length))

  const allLeagueAvg = useMemo(() => (showLeague ? league(() => true).avg : null), [showLeague, league])

  // KPI strip aggregates for the active filter (or isolated lane if a lane is held)
  const kpiScope = litLane == null ? activeBalls : lanes[litLane].xs
  const kpiHits = kpiScope.filter(b => b[4] != null && HIT.has(b[4])).length
  const kpiAvg = over(kpiHits, kpiScope.length, 10)
  const kpiLgAvg = showLeague ? (litLane == null ? allLeagueAvg : lanes[litLane].base.avg) : null
  const kpiXw = avgOf(
    kpiScope.map(b => b[7]).filter((v): v is number => v != null),
    10,
  )
  const kpiEvs = kpiScope.map(b => b[11]).filter((v): v is number => v != null)
  const kpiAvgEv = avgOf(kpiEvs, 5)
  const kpiHard = kpiEvs.filter(v => v >= 95).length
  const kpiBarrels = kpiScope.filter(b => b[12]).length

  // Pre-compute plotted ball coordinates sorted so HR / XBH sit cleanly above outs
  const plotted: PlottedBall[] = useMemo(() => {
    return trajBalls
      .map((ball, idx) => {
        const ang = (Math.atan2(ball[2]! - 125.42, 198.27 - ball[3]!) * 180) / Math.PI
        const distPx = Math.min(R_OUTER - 5, Math.hypot(ball[2]! - 125.42, 198.27 - ball[3]!) * 1.6)
        const [x, y] = pt(Math.max(-44, Math.min(44, ang)), distPx)
        return {
          id: idx,
          ball,
          x,
          y,
          lane: laneOf(ball[2]!, ball[3]!),
          outcome: outcomeOf(ball[4]),
          matchesContact: matchesContactFilter(ball, contact),
        }
      })
      .sort((a, b) => Number(a.matchesContact) - Number(b.matchesContact) || OUTCOME_RANK[a.outcome] - OUTCOME_RANK[b.outcome])
  }, [trajBalls, contact])

  const inspectedId = hoverBallId ?? heldBallId
  const inspected = inspectedId == null ? null : plotted.find(p => p.id === inspectedId) ?? null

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

  // Downstream "Who fielded it" and "How the infield was set" follow side + pitch + trajectory
  const fielders = useMemo(() => {
    return POS.map((name, i) => {
      const xs = trajBalls.filter(b => b[5] === i + 1)
      const h = xs.filter(b => b[4] != null && HIT.has(b[4])).length
      const who = [...new Set(xs.map(b => b[9]).filter((v): v is string => !!v))]
        .map(p => {
          const y = xs.filter(b => b[9] === p)
          const yh = y.filter(b => b[4] != null && HIT.has(b[4])).length
          return { p, n: y.length, h: yh }
        })
        .sort((a, b) => b.n - a.n)
      return { name, short: SHORT[i], n: xs.length, h, out: xs.length - h, who }
    }).filter(f => f.n > 0)
  }, [trajBalls])

  const sets = useMemo(() => {
    return [...new Set(trajBalls.map(b => b[6]).filter((v): v is string => !!v))]
      .map(set => {
        const xs = trajBalls.filter(b => b[6] === set)
        const hs = xs.filter(b => b[4] != null && HIT.has(b[4])).length
        return {
          set,
          n: xs.length,
          avg: over(hs, xs.length, 10),
          base: activePitch === 'all' ? league(r => r.set === set) : { share: null, avg: null },
        }
      })
      .sort((a, b) => b.n - a.n)
  }, [trajBalls, activePitch, league])

  // Clear stale ball lock when filters shift
  const resetSelection = () => {
    setHeldBallId(null)
    setHoverBallId(null)
  }

  const totalHits = activeBalls.filter(b => b[4] != null && HIT.has(b[4])).length
  const totalOne = lanes.reduce((t, l) => t + l.one, 0)
  const totalExtra = lanes.reduce((t, l) => t + l.extra, 0)
  const totalHr = lanes.reduce((t, l) => t + l.hr, 0)
  const totalXw = avgOf(
    activeBalls.map(b => b[7]).filter((v): v is number => v != null),
    10,
  )
  const totalEv = avgOf(
    activeBalls.map(b => b[11]).filter((v): v is number => v != null),
    5,
  )

  const hitBreakdownText = (one: number, extra: number, hr: number) => {
    const parts: string[] = []
    if (one) parts.push(`${one} 1B`)
    if (extra) parts.push(`${extra} XBH`)
    if (hr) parts.push(`${hr} HR`)
    return parts.length ? parts.join(' · ') : '0 hits'
  }

  // Base coordinates for true-scale 90 ft infield diamond
  const b1 = pt(45, 90 * PX_PER_FT)
  const b2 = pt(0, 127.3 * PX_PER_FT)
  const b3 = pt(-45, 90 * PX_PER_FT)

  return (
    <>
      <style>{SPRAY_CSS}</style>
      <section className="ov-card sp-card">
        <div className="sp-top">
          <p className="ov-q" style={{ margin: 0 }}>
            <b>The question:</b> when hitters put each pitch in play, where does it go, and what damage does it do?
          </p>
          <div className="sp-top-right">
            <div className="ov-seg sp-seg" role="group" aria-label="Hitter side">
              {SIDES.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={side === k}
                  onClick={() => {
                    setSide(k)
                    resetSelection()
                  }}
                >
                  {l}
                </button>
              ))}
            </div>
            {pitchOptions.length >= 2 && (
              <div className="ov-seg sp-seg" role="group" aria-label="Dot color encoding">
                <button type="button" aria-pressed={colorBy === 'hit'} onClick={() => setColorBy('hit')}>
                  Color: Hit type
                </button>
                <button type="button" aria-pressed={colorBy === 'pitch'} onClick={() => setColorBy('pitch')}>
                  Color: Pitch
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Pitch-type underline tab strip (only shown when pitch metadata exists) */}
        {pitchOptions.length >= 2 && (
          <div className="sp-pitches" role="tablist" aria-label="Filter by pitch type">
            <button
              type="button"
              role="tab"
              aria-selected={activePitch === 'all'}
              className={`sp-ptab${activePitch === 'all' ? ' on' : ''}`}
              style={{ borderBottomColor: activePitch === 'all' ? C.ink : 'transparent' }}
              onClick={() => {
                setPitch('all')
                resetSelection()
              }}
            >
              <span>All pitches</span>
              <small>{batted.balls.filter(b => b[2] != null && b[3] != null && (side === 'all' || b[0] === side)).length}</small>
            </button>
            {pitchOptions.map(([code, n]) => {
              const col = pitchColor(code)
              const on = activePitch === code
              return (
                <button
                  key={code}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  className={`sp-ptab${on ? ' on' : ''}`}
                  style={{ borderBottomColor: on ? col : 'transparent' }}
                  onClick={() => {
                    setPitch(code)
                    resetSelection()
                  }}
                >
                  <i
                    className="sp-sw"
                    style={{ background: col, borderColor: code === 'FS' ? C.lineStrong : 'transparent' }}
                  />
                  <span>{pitchLabel(code)}</span>
                  <small>{n}</small>
                </button>
              )
            })}
          </div>
        )}

        {/* Live batted-ball trajectory mix bar + contact quality filter */}
        <div className="sp-mix-row">
          <div className="sp-traj-wrap">
            <div className="sp-traj-tabs" role="group" aria-label="Batted ball trajectory">
              {KINDS.map(([k, label, short]) => {
                const count = k === 'all' ? sidePitchBalls.length : trajCounts[k]
                const share = k === 'all' ? null : over(count, sidePitchBalls.length)
                const on = kind === k
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    className={`sp-ttab${on ? ' on' : ''}`}
                    onClick={() => {
                      setKind(k)
                      resetSelection()
                    }}
                  >
                    {k !== 'all' && <i className="sp-sw" style={{ background: TRAJ_COLOR[k] }} />}
                    <span className="sp-tlong">{label}</span>
                    <span className="sp-tshort">{short}</span>
                    <small>{k === 'all' ? count : pc(share)}</small>
                  </button>
                )
              })}
            </div>
            {/* Proportional stacked trajectory hairline bar that smoothly animates as you switch pitches */}
            <div className="sp-mix-bar" aria-hidden="true">
              {(['ground_ball', 'line_drive', 'fly_ball', 'popup'] as const).map(k => {
                const pct = sidePitchBalls.length ? (trajCounts[k] / sidePitchBalls.length) * 100 : 0
                const dim = kind !== 'all' && kind !== k
                return (
                  <span
                    key={k}
                    style={{
                      width: `${pct}%`,
                      background: TRAJ_COLOR[k],
                      opacity: dim ? 0.2 : 0.9,
                    }}
                  />
                )
              })}
            </div>
          </div>

          <div className="sp-contact" role="group" aria-label="Contact quality filter">
            {CONTACTS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={contact === k}
                className={`sp-ctab${contact === k ? ' on' : ''}`}
                onClick={() => {
                  setContact(k)
                  resetSelection()
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Live KPI summary strip (above the fold on mobile, synced to active filters & held lane) */}
        <div className="sp-kpis">
          <div className="sp-kpi">
            <span className="sp-kl">
              {litLane == null ? 'Balls in play' : laneNames[litLane]}
              {heldLane != null && (
                <button type="button" className="sp-clear" onClick={() => setHeldLane(null)}>
                  Clear
                </button>
              )}
            </span>
            <b>{kpiScope.length}</b>
            <small>
              {contact === 'all'
                ? activePitch === 'all'
                  ? `${kpiHits} hits`
                  : `${pitchLabel(activePitch)} · ${kpiHits} hits`
                : `of ${litLane == null ? trajBalls.length : trajBalls.filter(b => laneOf(b[2]!, b[3]!) === litLane).length} BIP`}
            </small>
          </div>
          <div className="sp-kpi">
            <span className="sp-kl">AVG on BIP</span>
            <b>{f3(kpiAvg)}</b>
            <small>
              {kpiScope.length < 10
                ? 'under 10 BIP'
                : showLeague && kpiLgAvg != null
                  ? `league ${f3(kpiLgAvg)}`
                  : `${kpiHits} for ${kpiScope.length}`}
            </small>
          </div>
          <div className="sp-kpi">
            <span className="sp-kl">xwOBAcon</span>
            <b>{f3(kpiXw)}</b>
            <small>{kpiAvgEv != null ? `avg EV ${f1(kpiAvgEv)} mph` : 'under 10 BIP'}</small>
          </div>
          <div className="sp-kpi">
            <span className="sp-kl">Hard-hit / Barrels</span>
            <b>{kpiEvs.length >= 5 ? pc(kpiHard / kpiEvs.length) : '-'}</b>
            <small>
              {kpiBarrels} barrel{kpiBarrels === 1 ? '' : 's'}
              {kpiEvs.length >= 5 ? ` (${pc(kpiBarrels / kpiEvs.length, 1)})` : ''}
            </small>
          </div>
        </div>

        {/* Main body: Interactive Spray Field (left) + Compact 6-column Direction Table (right) */}
        <div className="sp-grid">
          <div className="sp-field-col">
            <svg
              viewBox="0 0 420 376"
              width="100%"
              className="sp-svg"
              role="img"
              aria-label="Interactive spray chart showing batted balls by lane, hit type, and pitch"
              onClick={() => {
                setHeldBallId(null)
                setHeldLane(null)
              }}
            >
              {/* 5 interactive spray wedges */}
              {lanes.map(l => {
                const isLit = litLane === l.i
                const fillOp = activeBalls.length ? 0.04 + (0.28 * l.xs.length) / maxLaneCount : 0.03
                return (
                  <path
                    key={l.i}
                    d={wedgePath(-45 + l.i * 18, -27 + l.i * 18)}
                    fill={activePitch !== 'all' && colorBy === 'pitch' ? pitchColor(activePitch) : C.blue}
                    fillOpacity={fillOp}
                    stroke={isLit ? C.ink : C.card}
                    strokeWidth={isLit ? 2.5 : 1.75}
                    className="sp-wedge"
                    {...pickLane(l.i)}
                  />
                )
              })}

              {/* Field geometry: 200 / 300 / 400 ft arcs, infield dirt arc (155 ft), foul lines, 90 ft diamond */}
              <g fill="none" pointerEvents="none">
                {[200, 300, 400].map(ft => (
                  <path
                    key={ft}
                    d={arcPath(ft)}
                    stroke={ft === 400 ? C.lineStrong : C.stone}
                    strokeOpacity={ft === 400 ? 0.75 : 0.45}
                    strokeWidth={1}
                    strokeDasharray={ft === 400 ? undefined : '3 4'}
                  />
                ))}
                <path d={arcPath(155)} stroke={C.stone} strokeOpacity={0.6} strokeWidth={1.1} strokeDasharray="4 3" />
                {/* Foul lines */}
                <path
                  d={`M${CX} ${CY}L${pt(-45, R_OUTER).join(' ')}M${CX} ${CY}L${pt(45, R_OUTER).join(' ')}`}
                  stroke={C.lineStrong}
                  strokeWidth={1.25}
                />
                {/* 90 ft infield diamond */}
                <path
                  d={`M${CX} ${CY}L${b1.join(' ')}L${b2.join(' ')}L${b3.join(' ')}Z`}
                  stroke={C.stone}
                  strokeWidth={1.25}
                  fill={C.sand}
                  fillOpacity={0.28}
                />
                {/* Bases */}
                {[b1, b2, b3].map(([bx, by], i) => (
                  <rect
                    key={i}
                    x={bx - 2.5}
                    y={by - 2.5}
                    width={5}
                    height={5}
                    transform={`rotate(45 ${bx} ${by})`}
                    fill={C.card}
                    stroke={C.stone}
                    strokeWidth={1}
                  />
                ))}
                {/* Distance markers along right foul edge */}
                {[200, 300, 400].map(ft => {
                  const [lx, ly] = pt(45, ft * PX_PER_FT)
                  return (
                    <text key={ft} x={lx + 6} y={ly + 4} fontSize={9} fontWeight={600} fill={C.faint}>
                      {ft}
                    </text>
                  )
                })}
              </g>

              {/* Plotted batted balls: shape = outcome, fill = hit outcome OR pitch type */}
              {plotted.map(p => {
                const inLane = litLane == null || p.lane === litLane
                const visible = p.matchesContact && inLane
                const isInspected = inspected?.id === p.id
                const baseCol =
                  colorBy === 'pitch'
                    ? pitchColor(p.ball[10])
                    : p.outcome === 'hr'
                      ? BLUE_DEEP
                      : p.outcome === 'xbh'
                        ? BLUE_SKY
                        : p.outcome === 'single'
                          ? C.ink
                          : C.stone
                const opacity = isInspected ? 1 : visible ? (p.outcome === 'out' ? 0.72 : 0.92) : 0.1
                const isBarrel = p.ball[12]
                const isLightFill = colorBy === 'pitch' && p.ball[10]?.toUpperCase() === 'FS'
                const edgeStroke = isLightFill ? C.body : C.card

                return (
                  <g
                    key={p.id}
                    opacity={opacity}
                    style={{ cursor: visible ? 'pointer' : 'default', outline: 'none' }}
                    pointerEvents={visible ? 'auto' : 'none'}
                    tabIndex={visible ? 0 : -1}
                    role="button"
                    aria-label={`${p.ball[4] ? words(p.ball[4]) : 'Ball in play'}${p.ball[10] ? ` off ${pitchLabel(p.ball[10])}` : ''}${p.ball[11] != null ? `, ${f1(p.ball[11])} mph` : ''}`}
                    onPointerEnter={e => {
                      if (e.pointerType === 'mouse' && visible) setHoverBallId(p.id)
                    }}
                    onPointerLeave={() => setHoverBallId(null)}
                    onFocus={() => visible && setHoverBallId(p.id)}
                    onBlur={() => setHoverBallId(null)}
                    onClick={e => {
                      if (!visible) return
                      e.stopPropagation()
                      setHeldBallId(curr => (curr === p.id ? null : p.id))
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setHeldBallId(curr => (curr === p.id ? null : p.id))
                      } else if (e.key === 'Escape') {
                        setHeldBallId(null)
                      }
                    }}
                  >
                    {/* Generous touch target (44px+ feel on mobile) */}
                    {visible && <circle cx={p.x} cy={p.y} r={9} fill="transparent" />}

                    {/* Barrel halo */}
                    {!isInspected && isBarrel && p.outcome !== 'hr' && visible && (
                      <circle cx={p.x} cy={p.y} r={7.2} fill="none" stroke={BLUE_DEEP} strokeWidth={1.25} strokeDasharray="2 1.5" />
                    )}

                    {p.outcome === 'out' && (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={isInspected ? 4.4 : 3.2}
                        fill={C.card}
                        stroke={colorBy === 'pitch' ? (isLightFill ? C.body : baseCol) : C.body}
                        strokeWidth={1.2}
                      />
                    )}
                    {p.outcome === 'single' && (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={isInspected ? 5.2 : 4}
                        fill={baseCol}
                        stroke={edgeStroke}
                        strokeWidth={0.9}
                      />
                    )}
                    {p.outcome === 'xbh' && (
                      <rect
                        x={p.x - (isInspected ? 4.6 : 3.8)}
                        y={p.y - (isInspected ? 4.6 : 3.8)}
                        width={isInspected ? 9.2 : 7.6}
                        height={isInspected ? 9.2 : 7.6}
                        transform={`rotate(45 ${p.x} ${p.y})`}
                        fill={baseCol}
                        stroke={edgeStroke}
                        strokeWidth={1}
                      />
                    )}
                    {p.outcome === 'hr' && (
                      <>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={isInspected ? 8.5 : 7.4}
                          fill="none"
                          stroke={isLightFill ? C.ink : baseCol}
                          strokeWidth={1.5}
                          strokeOpacity={0.75}
                        />
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={isInspected ? 5.8 : 4.9}
                          fill={baseCol}
                          stroke={edgeStroke}
                          strokeWidth={1.1}
                        />
                      </>
                    )}
                  </g>
                )
              })}

              {/* Top-layer inspection ring so the selected ball is never hidden behind neighbors */}
              {inspected && (
                <circle cx={inspected.x} cy={inspected.y} r={10.5} fill="none" stroke={C.ink} strokeWidth={2} pointerEvents="none" />
              )}

              {/* Lane share labels + signed league delta (or BIP count when pitch/contact filtered) */}
              {lanes.map(l => {
                const [lx, ly] = pt(-36 + l.i * 18, R_OUTER + 22)
                const tx = Math.max(30, Math.min(390, lx))
                const ty = Math.max(18, ly)
                const myShare = over(l.xs.length, activeBalls.length)
                const delta =
                  showLeague && myShare != null && l.base.share != null ? Math.round((myShare - l.base.share) * 100) : null
                const deltaLabel =
                  delta != null
                    ? delta === 0
                      ? '= lg'
                      : `${delta > 0 ? '+' : ''}${delta} vs lg`
                    : `${l.xs.length} BIP`
                const deltaColor =
                  delta == null ? C.mute : delta >= 3 ? C.blueText : delta <= -3 ? C.body : C.mute
                return (
                  <g key={l.i} pointerEvents="none">
                    <text x={tx} y={ty} textAnchor="middle" fontSize={13} fontWeight={800} fill={C.ink}>
                      {pc(myShare)}
                    </text>
                    <text x={tx} y={ty + 12} textAnchor="middle" fontSize={9.5} fontWeight={700} fill={deltaColor}>
                      {deltaLabel}
                    </text>
                  </g>
                )
              })}
            </svg>

            {/* Shape & outcome legend */}
            <div className="sp-legend">
              <span>
                <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true">
                  <circle cx={6} cy={6} r={3.5} fill={C.card} stroke={C.body} strokeWidth={1.3} />
                </svg>
                Out
              </span>
              <span>
                <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true">
                  <circle cx={6} cy={6} r={4} fill={colorBy === 'pitch' ? C.body : C.ink} />
                </svg>
                Single
              </span>
              <span>
                <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true">
                  <rect x={2.5} y={2.5} width={7} height={7} transform="rotate(45 6 6)" fill={colorBy === 'pitch' ? C.body : BLUE_SKY} />
                </svg>
                2B / 3B
              </span>
              <span>
                <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden="true">
                  <circle cx={7} cy={7} r={5.8} fill="none" stroke={colorBy === 'pitch' ? C.body : BLUE_DEEP} strokeWidth={1.3} />
                  <circle cx={7} cy={7} r={3.6} fill={colorBy === 'pitch' ? C.body : BLUE_DEEP} />
                </svg>
                Home run
              </span>
              {colorBy === 'pitch' && <span className="sp-leg-note">Color = pitch type (matches pitch strip above)</span>}
            </div>

            {/* Pinned editorial ball-inspection readout (hover on desktop, tap on mobile, zero layout shift) */}
            <div className="sp-readout" aria-live="polite">
              {inspected ? (
                <>
                  <div className="sp-r1">
                    <b>{inspected.ball[4] ? words(inspected.ball[4]) : 'Ball in play'}</b>
                    {inspected.ball[11] != null && <span>{f1(inspected.ball[11])} mph EV</span>}
                    {inspected.ball[8] != null && <span>{Math.round(inspected.ball[8])} deg LA</span>}
                    {inspected.ball[7] != null && <span>{f3(inspected.ball[7])} xwOBA</span>}
                    {inspected.ball[12] && <em className="sp-brl">Barrel</em>}
                  </div>
                  <div className="sp-r2">
                    {inspected.ball[10] && (
                      <span className="sp-rpitch">
                        <i className="sp-sw" style={{ background: pitchColor(inspected.ball[10]) }} />
                        {pitchLabel(inspected.ball[10])}
                        {inspected.ball[13] != null ? ` (${f1(inspected.ball[13])} mph)` : ''}
                      </span>
                    )}
                    {inspected.ball[14] && <span>vs {inspected.ball[14]} ({inspected.ball[0]}HB)</span>}
                    {inspected.ball[5] != null && (
                      <span>
                        {SHORT[inspected.ball[5] - 1]}
                        {inspected.ball[9] ? ` ${inspected.ball[9]}` : ''}
                      </span>
                    )}
                    {fmtDate(inspected.ball[15]) && <span>{fmtDate(inspected.ball[15])}</span>}
                  </div>
                </>
              ) : (
                <p className="sp-rempty">
                  Hover or tap any ball to inspect pitch, exit velocity, and outcome. Click a wedge or table row to isolate a lane.
                </p>
              )}
            </div>
          </div>

          {/* Compact 6-column non-clipping direction table */}
          <div className="ov-ptw sp-tbl-col">
            <table className="ov-pt sp-tbl">
              <thead>
                <tr>
                  <th scope="col">Direction</th>
                  <th scope="col">BIP</th>
                  <th scope="col">Share</th>
                  <th scope="col">Hits</th>
                  <th scope="col">AVG</th>
                  <th scope="col">xwOBA</th>
                </tr>
              </thead>
              <tbody>
                {lanes.map(l => {
                  const share = over(l.xs.length, activeBalls.length)
                  const avgVal = over(l.h, l.xs.length, 10)
                  return (
                    <tr key={l.i} className={litLane === l.i ? 'on' : undefined} {...pickLane(l.i)}>
                      <th scope="row">{l.name}</th>
                      <td>{l.xs.length}</td>
                      <td>
                        <b>{pc(share)}</b>
                        {showLeague && l.base.share != null && <small>lg {pc(l.base.share)}</small>}
                      </td>
                      <td>
                        <b>{l.h}</b>
                        <small>{hitBreakdownText(l.one, l.extra, l.hr)}</small>
                      </td>
                      <td>
                        <b>{f3(avgVal)}</b>
                        {showLeague && l.base.avg != null && <small>lg {f3(l.base.avg)}</small>}
                      </td>
                      <td>
                        <b>{f3(l.xw)}</b>
                        {l.ev != null && <small>{f1(l.ev)} mph</small>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">All</th>
                  <td>{activeBalls.length}</td>
                  <td>100%</td>
                  <td>
                    <b>{totalHits}</b>
                    <small>{hitBreakdownText(totalOne, totalExtra, totalHr)}</small>
                  </td>
                  <td>
                    <b>{f3(over(totalHits, activeBalls.length, 10))}</b>
                    {allLeagueAvg != null && <small>lg {f3(allLeagueAvg)}</small>}
                  </td>
                  <td>
                    <b>{f3(totalXw)}</b>
                    {totalEv != null && <small>{f1(totalEv)} mph</small>}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <p className="ov-src">
          League = every ball in play off pitchers of his hand, weighted to his mix of left and right handed hitters (shown on All pitches, All contact). Direction is where each ball was fielded or landed. AVG and xwOBA show from 10 balls; average EV shows from 5.
        </p>
      </section>

      <section className="ov-card st-mt">
        <div className="ov-head">
          <h4>Who fielded it</h4>
          {activePitch !== 'all' && <span className="ov-hint">Filtered to {pitchLabel(activePitch)}</span>}
        </div>
        {fielders.length > 0 ? (
          <div className="st-pos">
            {fielders.map(f => (
              <div key={f.short} className="st-p">
                <p className="st-ph">
                  <b>{f.short}</b>
                  <span>{f.name}</span>
                </p>
                <p className="st-pn">
                  <b>{f.n}</b> balls · {f.out} outs or errors · {f.h} hits
                </p>
                <ul>
                  {f.who.slice(0, 3).map(w => (
                    <li key={w.p}>
                      <span>{w.p}</span>
                      <b>{w.n}</b>
                      <small>
                        {w.h} hit{w.h === 1 ? '' : 's'}
                      </small>
                    </li>
                  ))}
                </ul>
                {f.who.length > 3 && (
                  <details>
                    <summary>{f.who.length - 3} more</summary>
                    <ul>
                      {f.who.slice(3).map(w => (
                        <li key={w.p}>
                          <span>{w.p}</span>
                          <b>{w.n}</b>
                          <small>
                            {w.h} hit{w.h === 1 ? '' : 's'}
                          </small>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="ov-empty">No fielded balls in play match this filter.</p>
        )}
        <p className="ov-src">
          The first fielder to handle it, from Baseball Savant. On a hit, that is who picked it up. Counts follow the pitch, trajectory, and hitter side chosen above.
        </p>
      </section>

      <section className="ov-card st-mt">
        <div className="ov-head">
          <h4>How the infield was set</h4>
          {activePitch !== 'all' && <span className="ov-hint">Filtered to {pitchLabel(activePitch)}</span>}
        </div>
        <InfieldMap
          hitter={side}
          sets={sets.map(t => ({
            set: t.set,
            n: t.n,
            share: pc(over(t.n, trajBalls.length)),
            leagueShare: pc(t.base.share),
            avg: f3(t.avg),
            leagueAvg: f3(t.base.avg),
          }))}
          balls={trajBalls.map(
            (b): MapBall => ({
              set: b[6],
              x: (b[2]! - 125.42) * 2.5,
              y: (198.27 - b[3]!) * 2.5,
              hit: b[4] != null && HIT.has(b[4]),
              pos: b[5],
              name: b[9],
              event: b[4],
              type: b[1],
              la: b[8],
              xwoba: b[7],
            }),
          )}
        />
      </section>
    </>
  )
}

const SPRAY_CSS = `
.sp-card{gap:12px}
.sp-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
.sp-top-right{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.sp-seg{padding:3px}
.sp-seg button{min-height:38px;padding:0 10px;font-size:12px}
.sp-pitches{display:flex;gap:4px;overflow-x:auto;-webkit-overflow-scrolling:touch;border-bottom:1px solid ${C.line};padding-bottom:0;margin:0}
.sp-ptab{display:inline-flex;align-items:center;gap:6px;min-height:42px;padding:6px 10px 8px;border:0;border-bottom:2px solid transparent;background:transparent;font:inherit;font-size:12.5px;font-weight:600;color:${C.body};cursor:pointer;white-space:nowrap;transition:color .15s,border-color .15s}
.sp-ptab:hover{color:${C.ink}}
.sp-ptab.on{color:${C.ink};font-weight:800}
.sp-ptab small{font-size:11px;font-weight:600;color:${C.mute}}
.sp-sw{display:inline-block;width:8px;height:8px;border-radius:2px;border:1px solid transparent;flex:none}
.sp-mix-row{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap}
.sp-traj-wrap{flex:1 1 360px;min-width:0}
.sp-traj-tabs{display:flex;flex-wrap:wrap;gap:2px 10px;margin-bottom:6px}
.sp-ttab{display:inline-flex;align-items:center;gap:5px;min-height:36px;padding:4px 2px;border:0;border-bottom:2px solid transparent;background:transparent;font:inherit;font-size:12px;font-weight:600;color:${C.body};cursor:pointer;white-space:nowrap}
.sp-ttab:hover{color:${C.ink}}
.sp-ttab.on{color:${C.ink};font-weight:800;border-bottom-color:${C.ink}}
.sp-ttab small{font-size:11px;font-weight:700;color:${C.mute}}
.sp-tshort{display:none}
.sp-mix-bar{display:flex;height:6px;width:100%;background:${C.sand};overflow:hidden;gap:1px}
.sp-mix-bar>span{display:block;height:100%;transition:width .25s ease,opacity .2s ease}
.sp-contact{display:flex;gap:10px;flex-wrap:wrap;border-bottom:1px solid ${C.line}}
.sp-ctab{min-height:36px;padding:4px 2px 6px;border:0;border-bottom:2px solid transparent;background:transparent;font:inherit;font-size:12px;font-weight:600;color:${C.mute};cursor:pointer;white-space:nowrap}
.sp-ctab:hover{color:${C.ink}}
.sp-ctab.on{color:${C.blueText};font-weight:800;border-bottom-color:${C.blue}}
.sp-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;border-top:1px solid ${C.line};border-bottom:1px solid ${C.line};padding:10px 0}
.sp-kpi{display:flex;flex-direction:column;gap:2px;min-width:0}
.sp-kl{display:flex;align-items:center;gap:6px;font-size:10.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:${C.mute}}
.sp-kpi b{font-size:21px;font-weight:800;line-height:1.15;color:${C.ink}}
.sp-kpi small{font-size:11px;color:${C.mute};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sp-clear{border:0;background:none;padding:0;font:inherit;font-size:10.5px;font-weight:700;letter-spacing:0;text-transform:none;color:${C.blueText};cursor:pointer;text-decoration:underline}
.sp-grid{display:grid;grid-template-columns:minmax(0,1.02fr) minmax(0,1.15fr);gap:18px;align-items:start}
.sp-field-col{display:flex;flex-direction:column;align-items:center;min-width:0}
.sp-svg{display:block;max-width:440px;width:100%;height:auto}
.sp-wedge{cursor:pointer;transition:fill-opacity .2s ease}
.sp-legend{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px 14px;margin-top:4px;font-size:11px;font-weight:600;color:${C.body}}
.sp-legend>span{display:inline-flex;align-items:center;gap:4px}
.sp-leg-note{color:${C.mute};font-weight:500}
.sp-readout{width:100%;min-height:54px;margin-top:10px;padding:9px 12px;border:1px solid ${C.line};border-radius:4px;background:${C.soft};display:flex;flex-direction:column;justify-content:center;gap:3px}
.sp-r1{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;font-size:12.5px;color:${C.ink}}
.sp-r1 b{font-weight:800}
.sp-r1 span{color:${C.body};font-weight:600}
.sp-brl{font-style:normal;font-size:11px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:${C.blueText}}
.sp-r2{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;font-size:11.5px;color:${C.mute}}
.sp-rpitch{display:inline-flex;align-items:center;gap:5px;color:${C.body};font-weight:700}
.sp-rempty{margin:0;font-size:11.5px;color:${C.mute};line-height:1.4}
.sp-tbl-col{width:100%}
.sp-tbl th,.sp-tbl td{padding:9px 6px;vertical-align:middle}
.sp-tbl td b{display:block;font-size:13px;font-weight:800;color:${C.ink};line-height:1.2}
.sp-tbl td small{display:block;font-size:10.5px;font-weight:600;color:${C.mute};line-height:1.25;margin-top:1px}
.sp-tbl tbody tr{cursor:pointer}
.sp-tbl tbody tr.on>*{background:${C.blueTint} !important}
.sp-tbl tfoot td b{font-size:12px;color:${C.body}}
.sp-tbl tfoot td small{font-size:10px;color:${C.faint}}
@media(max-width:1120px){
  .sp-grid{grid-template-columns:minmax(0,1fr)}
}
@media(max-width:640px){
  .sp-seg button,.sp-ptab,.sp-ttab,.sp-ctab{min-height:44px}
  .sp-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
  .sp-tlong{display:none}
  .sp-tshort{display:inline}
  .sp-top-right{width:100%}
  .sp-seg{flex:1 1 auto;justify-content:space-between}
  .sp-seg button{flex:1}
}
@media(prefers-reduced-motion:reduce){
  .sp-mix-bar>span,.sp-wedge,.sp-ptab{transition:none}
}
`
