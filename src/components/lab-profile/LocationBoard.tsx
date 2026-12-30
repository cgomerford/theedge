'use client'

// src/components/lab-profile/LocationBoard.tsx
//
// Canonical Pitching Lab Location tab:
//   1. The zone: standard thermal heatmap sized to all pitches + full 13-zone percentage distribution + pitch cluster cards
//   2. Miss & chase: out-of-zone distance rings colored by outcome (whiff / foul / in play / ball) + chase dominance breakdown
//   3. Heart to waste: plain-English zone-ring story + horizontal stacked outcome bars
//   4. Release studio (Pro): mound-to-plate 3D flight + mechanical tell finder
//   5. Outing replay (Pro): numbered at-bat game story replay + separate season situational splits

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { C, SANS } from '@/components/team/ui'
import { pitchColor } from '@/lib/mlb'
import type { LocationData } from '@/lib/lab-profile/location'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'
import LocationRelease from './LocationRelease'
import LocationReplay from './LocationReplay'
import {
  AREAS,
  BANDS,
  HALF_W,
  absResult,
  areaOf,
  countGroup,
  inZone,
  isStrike,
  isSwing,
  isWhiff,
  median,
  miss,
  outside,
  share,
  type Area,
  type Challenge,
  type LocPitch,
} from './locationMath'
import { Heat, HeatKey, Seg, ShowMath, ZoneFrame, clusterOf, mean, one, zoneBounds } from './locationUi'

type View = 'zone' | 'map' | 'areas' | 'release' | 'game'
const VIEWS: { key: View; label: string; question: string; pro: boolean }[] = [
  { key: 'zone', label: 'The zone', question: 'Where does he throw pitches, percentage-wise, and how tightly does each pitch cluster?', pro: false },
  { key: 'map', label: 'Out-of-zone & chase', question: 'When he leaves the zone, does he earn chases and whiffs or give away balls?', pro: false },
  { key: 'areas', label: 'Heart to waste', question: 'How much stays over the heart vs painted on the edge or expanded for chases, and what happens?', pro: false },
  { key: 'release', label: 'Release studio', question: 'How do small changes in release height, side, arm angle, or extension shift pitch location?', pro: true },
  { key: 'game', label: 'Outing replay', question: 'How did his pitch locations unfold at-bat by at-bat, and how do game situations shift them?', pro: true },
]

const BLUE_DEEP = '#1D4ED8'
const BLUE_MID = '#2563EB'
const BLUE_SKY = '#0284C7'
const BLUE_NAVY = '#1E3A5F'

const AREA_COLOR: Record<Area, string> = { heart: BLUE_NAVY, edge: BLUE_DEEP, chase: BLUE_SKY, waste: C.stone }
const AREA_MEANING: Record<Area, string> = {
  heart: 'Middle of the plate. Highest hitter damage risk when he misses here.',
  edge: 'Painted corners and shadow. Drives called strikes and weak contact.',
  chase: 'Just off the plate. Primary swing-and-miss territory for putaway pitches.',
  waste: 'Well outside the zone. Rarely chased; mostly non-competitive or setup pitches.',
}

const ALL = 'all'
const RESULT: Record<string, string> = {
  called_strike: 'Called strike',
  ball: 'Ball',
  blocked_ball: 'Ball in the dirt',
  foul: 'Foul',
  swinging_strike: 'Swing and miss',
  swinging_strike_blocked: 'Swing and miss',
  foul_tip: 'Foul tip',
  hit_into_play: 'Put in play',
  hit_by_pitch: 'Hit the batter',
}

const f3 = (v: number | null) => (v == null ? '-' : v.toFixed(3).replace(/^0/, ''))
const pctInt = (num: number, den: number) => (den ? Math.round((100 * num) / den) : 0)

export default function LocationBoard({ data, isPro }: { data: LocationData | null; isPro: boolean }) {
  const [view, setView] = useState<View>('zone')
  const [type, setType] = useState(ALL)
  const [side, setSide] = useState<'all' | 'L' | 'R'>('all')
  const [count, setCount] = useState<'all' | 'ahead' | 'even' | 'behind'>('all')
  const style = <style>{CSS}</style>

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!data || !data.pitches.length) return null
    const ps = data.pitches.filter(
      p => (type === ALL || p.t === type) && (side === 'all' || p.s === side) && (count === 'all' || countGroup(p.b, p.k) === count),
    )
    if (!ps.length) return null
    const tot = ps.length
    const zoneCnt = new Map<number, number>()
    const areaCnt: Record<Area, number> = { heart: 0, edge: 0, chase: 0, waste: 0 }
    let inZ = 0, outZ = 0, outSw = 0, sw = 0, wh = 0
    for (const p of ps) {
      let zNum: number
      if (inZone(p)) {
        const col = p.x < -HALF_W / 3 ? 0 : p.x > HALF_W / 3 ? 2 : 1
        const row = p.v > p.h / 3 ? 0 : p.v < -p.h / 3 ? 2 : 1
        zNum = row * 3 + col + 1
      } else {
        zNum = p.v >= 0 ? (p.x < 0 ? 11 : 12) : (p.x < 0 ? 13 : 14)
      }
      zoneCnt.set(zNum, (zoneCnt.get(zNum) ?? 0) + 1)
      areaCnt[areaOf(p)]++
      const s = isSwing(p.r)
      if (s) sw++
      if (isWhiff(p.r)) wh++
      if (inZone(p)) inZ++
      else { outZ++; if (s) outSw++ }
    }
    const maxInner = Math.max(1, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(z => zoneCnt.get(z) ?? 0))
    const maxOuter = Math.max(1, ...[11, 12, 13, 14].map(z => zoneCnt.get(z) ?? 0))
    const pitchTitle = type === ALL ? 'All pitches' : (data.names[type] ?? type)
    return {
      tabKey: 'location',
      tabLabel: 'Location Lab',
      headline: `${pitchTitle} strike-zone command, 13-zone distribution, and chase profile.`,
      season: data.season,
      sampleNote: `${tot.toLocaleString('en-US')} tracked pitches (${pitchTitle}) · Baseball Savant`,
      kpis: [
        { label: 'Zone %', value: `${pctInt(inZ, tot)}%`, sub: `${inZ} in zone`, accent: 'blue' },
        { label: 'Chase %', value: outZ ? `${pctInt(outSw, outZ)}%` : '–', sub: `${outSw} of ${outZ} out` },
        { label: 'Whiff %', value: sw ? `${pctInt(wh, sw)}%` : '–', sub: `${wh} of ${sw} swings` },
        { label: 'Edge + Chase', value: `${pctInt(areaCnt.edge + areaCnt.chase, tot)}%`, sub: `Heart ${pctInt(areaCnt.heart, tot)}%` },
      ],
      visual: {
        kind: 'zoneGrid',
        title: `13-Zone pitch map (${pitchTitle})`,
        subtitle: "Catcher's view · percentage of pitches thrown to each zone",
        metricLabel: 'Heart to Waste breakdown',
        zones: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(z => {
          const c = zoneCnt.get(z) ?? 0
          return { zone: z, label: `${((100 * c) / tot).toFixed(0)}%`, intensity: c / maxInner, tone: 'blue' }
        }),
        corners: [11, 12, 13, 14].map(z => {
          const c = zoneCnt.get(z) ?? 0
          return { zone: z, label: `${((100 * c) / tot).toFixed(0)}%`, intensity: (c / maxOuter) * 0.7 }
        }),
        ringBars: AREAS.map(a => ({
          label: a.label,
          share: areaCnt[a.key] / tot,
          detail: `${pctInt(areaCnt[a.key], tot)}% (${areaCnt[a.key]})`,
          color: AREA_COLOR[a.key],
        })),
      },
      highlights: [
        { label: 'Heart of plate', value: `${pctInt(areaCnt.heart, tot)}%`, tone: areaCnt.heart / tot <= 0.25 ? 'good' : 'ink' },
        { label: 'Painted edge', value: `${pctInt(areaCnt.edge, tot)}%`, tone: 'blue' },
        { label: 'Waste pitches', value: `${pctInt(areaCnt.waste, tot)}%` },
      ],
    }
  }, [data, type, side, count])
  useTabShareCard(shareSpec)

  if (!data || !data.pitches.length) {
    return (
      <div className="lo lo-empty" style={{ fontFamily: SANS }}>
        {style}No stored pitches to draw location from yet.
      </div>
    )
  }

  const n = new Map<string, number>()
  for (const p of data.pitches) n.set(p.t, (n.get(p.t) ?? 0) + 1)
  const types = [...n].sort((a, b) => b[1] - a[1]).map(([t]) => t)
  const name = (t: string) => data.names[t] ?? t
  const def = VIEWS.find(v => v.key === view)!
  const locked = def.pro && !isPro
  // Release studio is read one pitch at a time so distinct pitch shapes do not confound release tells
  const picked = view === 'release' && type === ALL ? types[0] : type
  const shown = data.pitches.filter(
    p => (picked === ALL || p.t === picked) && (side === 'all' || p.s === side) && (count === 'all' || countGroup(p.b, p.k) === count),
  )

  const filters = (
    <>
      <div className="lo-chips" role="group" aria-label="Pitch">
        {view !== 'release' && (
          <button type="button" aria-pressed={picked === ALL} onClick={() => setType(ALL)}>
            All pitches
          </button>
        )}
        {types.map(t => (
          <button key={t} type="button" aria-pressed={picked === t} onClick={() => setType(t)}>
            <i style={{ background: pitchColor(t) }} />
            {name(t)}
          </button>
        ))}
      </div>
      <div className="lo-row">
        <Seg
          label="Batter side"
          value={side}
          options={[
            ['all', 'Both sides'],
            ['L', 'vs LHB'],
            ['R', 'vs RHB'],
          ]}
          onChange={setSide}
        />
        <Seg
          label="Count"
          value={count}
          options={[
            ['all', 'Every count'],
            ['ahead', 'Ahead'],
            ['even', 'Even'],
            ['behind', 'Behind'],
          ]}
          onChange={setCount}
        />
        <span className="lo-n">{shown.length.toLocaleString()} pitches</span>
      </div>
    </>
  )

  return (
    <div className="lo" style={{ fontFamily: SANS }}>
      {style}
      <div className="lo-tabs" role="tablist">
        {VIEWS.map(v => (
          <button key={v.key} type="button" role="tab" aria-selected={view === v.key} onClick={() => setView(v.key)}>
            {v.label}
            {v.pro && <small>PRO</small>}
          </button>
        ))}
      </div>
      <section className="lo-card">
        <h2>{def.question}</h2>
        {locked ? (
          <div className="lo-lock">
            <p>
              {view === 'release'
                ? 'Mound-to-plate 3D flight paths and mechanical tell finder across release height, side, arm angle, and extension.'
                : 'Step through any outing pitch by pitch as an at-bat story, plus season splits by catcher, pace, runners, and pitch count.'}
            </p>
            <Link href="/pricing">See Pro</Link>
          </div>
        ) : (
          <>
            {filters}
            {view === 'zone' ? (
              <Zone ps={shown} data={data} filtered={picked !== ALL || side !== 'all' || count !== 'all'} type={picked} side={side} count={count} />
            ) : view === 'map' ? (
              <MissMap ps={shown} type={picked} throws={data.throws} name={name} />
            ) : view === 'areas' ? (
              <Areas ps={shown} />
            ) : view === 'release' ? (
              <LocationRelease ps={shown} data={data} type={picked} />
            ) : shown.length ? (
              <LocationReplay ps={shown} data={data} />
            ) : (
              <p className="lo-note">No pitches for these choices.</p>
            )}
          </>
        )}
      </section>
      {view === 'zone' && (
        <ClusterCards data={data} types={types} name={name} picked={picked} onPick={t => setType(t === picked ? ALL : t)} />
      )}
      <p className="lo-foot">
        {data.season} regular season, through {data.through}. Source: MLB Statcast pitch data; ABS challenges, time between pitches and catcher from MLB game feeds.
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ 1. THE ZONE: full percentage map + standard heatmap */
type Layer = 'where' | 'abs'
type WhereDisplay = 'heat' | 'both' | 'dots'
const ABS_COLOR = { gained: C.good, lost: C.bad, stood: C.stone }
const ABS_WORD = { gained: 'Ball became a strike', lost: 'Strike became a ball', stood: 'Call stood' }

function Zone({
  ps,
  data,
  filtered,
  type,
  side,
  count,
}: {
  ps: LocPitch[]
  data: LocationData
  filtered: boolean
  type: string
  side: string
  count: string
}) {
  const [layer, setLayer] = useState<Layer>('where')
  const [display, setDisplay] = useState<WhereDisplay>('heat')
  const [at, setAt] = useState<number | null>(null)

  const abs =
    data.abs?.filter(
      c => (type === ALL || c.t === type) && (count === 'all' || (c.b != null && c.k != null && countGroup(c.b, c.k) === count)),
    ) ?? null
  const h = mean(data.pitches.map(p => p.h))!
  const extentPts = layer === 'abs' && abs?.length ? [...ps, ...abs.map(c => ({ x: c.x, v: (c.v / c.h) * h }))] : ps
  const bounds = zoneBounds(extentPts, h, { minX: 28, minDown: Math.max(h + 16, 28), minUp: Math.max(h + 14, 26), pad: 4 })
  const clampX = (x: number) => Math.max(bounds.x0 + 1, Math.min(bounds.x1 - 1, x))
  const clampY = (v: number) => -Math.max(bounds.v0 + 1, Math.min(bounds.v1 - 1, v))
  const chosen = at != null ? abs?.[at] : null

  const cl = clusterOf(ps, data.throws)
  const inZ = ps.filter(inZone)
  const outZ = ps.filter(p => !inZone(p))
  const chaseSwings = outZ.filter(p => isSwing(p.r))
  const chaseWhiffs = chaseSwings.filter(p => isWhiff(p.r))
  const inPct = share(ps, inZone)
  const chasePct = outZ.length ? (100 * chaseSwings.length) / outZ.length : null
  const chaseWhiffPct = chaseSwings.length ? (100 * chaseWhiffs.length) / chaseSwings.length : null

  const storyText =
    ps.length < 10
      ? 'Small sample for these filters. Select All pitches or widen the count filter to see stable zone percentages.'
      : `${type === ALL ? 'Overall' : data.names[type] ?? type}: ${cl ? `${cl.tightness.toLowerCase()} centered ${cl.spotLabel.toLowerCase()} (50% within ${cl.radius.toFixed(1)} in)` : `${ps.length} pitches`}. ${inPct?.toFixed(0)}% land in the zone and ${(100 - (inPct ?? 0)).toFixed(0)}% finish outside${chasePct != null ? `, drawing swings on ${chasePct.toFixed(0)}% of out-of-zone pitches` : ''}${chaseWhiffPct != null && chaseSwings.length >= 10 ? ` (${chaseWhiffPct.toFixed(0)}% whiff rate on chases)` : ''}.`

  return (
    <>
      <div className="lo-row">
        <Seg
          label="Layer"
          value={layer}
          options={[
            ['where', 'Zone distribution'],
            ['abs', 'ABS challenges'],
          ]}
          onChange={l => {
            setLayer(l)
            setAt(null)
          }}
        />
        {layer === 'where' && (
          <Seg
            label="Heatmap display"
            value={display}
            options={[
              ['heat', 'Heatmap'],
              ['both', 'Heatmap + pitches'],
              ['dots', 'Pitches only'],
            ]}
            onChange={setDisplay}
          />
        )}
      </div>

      {layer === 'where' && <p className="lo-story">{storyText}</p>}

      <div className="lo-hero">
        <figure>
          <svg viewBox={bounds.viewBox} role="img" aria-label="Pitch location density heatmap from the catcher's view">
            {layer === 'where' && display !== 'dots' && <Heat points={ps} bounds={bounds} />}
            {layer === 'where' &&
              display !== 'heat' &&
              ps.map((p, i) => (
                <circle
                  key={i}
                  cx={clampX(p.x)}
                  cy={clampY(p.v)}
                  r={display === 'dots' ? 0.8 : 0.6}
                  fill={type === ALL ? pitchColor(p.t) : C.ink}
                  fillOpacity={display === 'dots' ? (ps.length > 900 ? 0.42 : 0.65) : ps.length > 900 ? 0.2 : 0.34}
                  pointerEvents="none"
                />
              ))}
            <ZoneFrame h={h} bounds={bounds} throws={data.throws} />
            {layer === 'abs' &&
              (abs ?? []).map((c, i) => {
                const color = ABS_COLOR[absResult(c)]
                const y = clampY((c.v / c.h) * h)
                return (
                  <g key={i} onPointerEnter={() => setAt(i)} onClick={() => setAt(i)} style={{ cursor: 'pointer' }}>
                    <circle
                      cx={clampX(c.x)}
                      cy={y}
                      r={at === i ? 2.4 : 1.45}
                      fill={c.overturned ? color : C.card}
                      stroke={at === i ? C.ink : color}
                      strokeWidth={0.6}
                    />
                  </g>
                )
              })}
          </svg>
          {layer === 'where' && display !== 'dots' && <HeatKey count={ps.length} />}
          <figcaption>
            Catcher&apos;s view, sized to include all {ps.length.toLocaleString()} pitches.{' '}
            {layer === 'where'
              ? 'Blue is sparse, yellow is moderate, red is the highest pitch density.'
              : 'One circle per challenged call, filled when overturned. Hover or tap a circle.'}
          </figcaption>
        </figure>

        <div className="lo-side">
          {layer === 'where' ? (
            <>
              <div className="lo-kpis two">
                <div>
                  <b>{one(inPct, '%')}</b>
                  <span>In the zone ({inZ.length})</span>
                </div>
                <div>
                  <b>{one(inPct == null ? null : 100 - inPct, '%')}</b>
                  <span>Out of zone ({outZ.length})</span>
                </div>
                <div>
                  <b>{one(chasePct, '%')}</b>
                  <span>Chase rate (swings when outside)</span>
                </div>
                <div>
                  <b>{one(share(ps, p => isStrike(p.r)), '%')}</b>
                  <span>Total strike rate</span>
                </div>
              </div>
              <ZoneShareGrid ps={ps} throws={data.throws} />
            </>
          ) : (
            <Abs abs={abs} data={data} chosen={chosen ?? null} filtered={filtered && side !== 'all'} />
          )}
        </div>
      </div>

      <ShowMath>
        <p>
          The strike zone uses each hitter&apos;s actual top and bottom, drawn at season average height; any ball whose edge touches the box counts as in the zone. Every percentage in the 13-region grid is a share of all {ps.length.toLocaleString()} pitches shown (inside + outside = 100%).
        </p>
      </ShowMath>
    </>
  )
}

/** Complete 13-region percentage breakdown: 9 inside-zone boxes + 4 outer perimeter regions (% of ALL pitches). */
function ZoneShareGrid({ ps, throws }: { ps: LocPitch[]; throws: 'L' | 'R' }) {
  const total = ps.length
  const inside = Array.from({ length: 9 }, () => 0)
  const outer = { up: 0, down: 0, left: 0, right: 0 }

  for (const p of ps) {
    if (inZone(p)) {
      const col = Math.max(0, Math.min(2, Math.floor(((p.x / HALF_W + 1) / 2) * 3)))
      const row = Math.max(0, Math.min(2, Math.floor(((1 - p.v / p.h) / 2) * 3)))
      inside[row * 3 + col]++
    } else {
      const nx = p.x / HALF_W
      const nv = p.v / p.h
      if (Math.abs(nv) >= Math.abs(nx)) {
        if (nv > 0) outer.up++
        else outer.down++
      } else if (nx < 0) {
        outer.left++
      } else {
        outer.right++
      }
    }
  }

  const allVals = [...inside, outer.up, outer.down, outer.left, outer.right]
  const peak = Math.max(1, ...allVals)
  const cellBg = (n: number, isOut: boolean) => {
    const t = Math.round(6 + (n / peak) * (isOut ? 34 : 52))
    return `color-mix(in srgb, ${isOut ? BLUE_SKY : BLUE_MID} ${t}%, ${C.card})`
  }
  const leftLabel = throws === 'R' ? 'Arm side' : 'Glove side'
  const rightLabel = throws === 'R' ? 'Glove side' : 'Arm side'

  return (
    <div className="lo-grow">
      <h3>Where every pitch goes (% of all pitches)</h3>
      <div className="lo-z13">
        <div className="lo-z13-top" style={{ background: cellBg(outer.up, true) }}>
          <span>Up (out)</span>
          <b>{pctInt(outer.up, total)}%</b>
          <small>{outer.up}</small>
        </div>
        <div className="lo-z13-left" style={{ background: cellBg(outer.left, true) }}>
          <span>{leftLabel}</span>
          <b>{pctInt(outer.left, total)}%</b>
          <small>{outer.left}</small>
        </div>
        <div className="lo-z13-in">
          {inside.map((c, i) => (
            <div key={i} style={{ background: cellBg(c, false) }}>
              <b>{pctInt(c, total)}%</b>
              <small>{c}</small>
            </div>
          ))}
        </div>
        <div className="lo-z13-right" style={{ background: cellBg(outer.right, true) }}>
          <span>{rightLabel}</span>
          <b>{pctInt(outer.right, total)}%</b>
          <small>{outer.right}</small>
        </div>
        <div className="lo-z13-bot" style={{ background: cellBg(outer.down, true) }}>
          <span>Low / dirt</span>
          <b>{pctInt(outer.down, total)}%</b>
          <small>{outer.down}</small>
        </div>
      </div>
    </div>
  )
}

function Abs({ abs, data, chosen, filtered }: { abs: Challenge[] | null; data: LocationData; chosen: Challenge | null; filtered: boolean }) {
  if (abs == null) return <p className="lo-note">The challenge record could not be read just now.</p>
  if (!abs.length) return <p className="lo-note">No challenged calls on these pitches this season.</p>
  const results = abs.map(absResult)
  const tally = (r: 'gained' | 'lost' | 'stood') => results.filter(x => x === r).length
  const roles = (['catcher', 'batter', 'pitcher'] as const)
    .map(role => {
      const own = abs.filter(c => c.role === role)
      const lg = data.absLeague.find(l => l.role === role)
      return { role, n: own.length, won: own.filter(c => c.overturned).length, rate: lg && lg.n ? Math.round((100 * lg.won) / lg.n) : null }
    })
    .filter(r => r.n)
  const reach = 3
  return (
    <>
      <div className="lo-kpis three">
        <div>
          <b style={{ color: C.goodText }}>{tally('gained')}</b>
          <span>Balls turned into strikes</span>
        </div>
        <div>
          <b style={{ color: C.badText }}>{tally('lost')}</b>
          <span>Strikes turned into balls</span>
        </div>
        <div>
          <b>{tally('stood')}</b>
          <span>Calls that stood</span>
        </div>
      </div>
      <div>
        <h3>How close they were</h3>
        <svg className="lo-ruler" viewBox="-33 -9 66 19" role="img" aria-label="Distance of each challenged pitch from the zone edge">
          <rect x={-30} y={-7} width={30} height={12} fill={C.blueTint} />
          <path d="M0 -8V6" stroke={C.ink} strokeWidth={0.4} />
          {abs.map((c, i) => (
            <circle
              key={i}
              cx={Math.max(-reach, Math.min(reach, c.edge)) * 10}
              cy={-5 + ((i * 37) % 80) / 10}
              r={0.9}
              fill={c.overturned ? ABS_COLOR[absResult(c)] : C.card}
              stroke={ABS_COLOR[absResult(c)]}
              strokeWidth={0.4}
            />
          ))}
          {[-3, -2, -1, 0, 1, 2, 3].map(t => (
            <text key={t} x={t * 10} y={8.2} fontSize={1.7} textAnchor="middle" fill={C.mute}>
              {t === 0 ? 'edge' : `${Math.abs(t)} in`}
            </text>
          ))}
        </svg>
        <p className="lo-note">
          Left of the line is inside the zone, right is outside. Half of these pitches were within {one(median(abs.map(c => Math.abs(c.edge))), ' in')} of the edge.
        </p>
      </div>
      <div className="lo-roles">
        <h3>Who challenged, and how often it was overturned</h3>
        {roles.map(r => (
          <div key={r.role}>
            <span>{r.role === 'catcher' ? 'His catchers' : r.role === 'batter' ? 'Hitters' : 'The pitcher'}</span>
            <span className="lo-bar">
              <i style={{ width: `${(100 * r.won) / r.n}%` }} />
              {r.rate != null && <em style={{ left: `${r.rate}%` }} />}
            </span>
            <b>
              {r.won} of {r.n}
            </b>
          </div>
        ))}
        <p className="lo-note">The dark tick is the league overturn rate for that challenger.</p>
      </div>
      <p className="lo-pick">
        {chosen ? (
          <>
            <b>{data.names[chosen.t] ?? chosen.t}</b>, {chosen.d}
            {chosen.b != null && `, ${chosen.b}-${chosen.k}`}: {Math.abs(chosen.edge).toFixed(1)} in {chosen.edge > 0 ? 'outside' : 'inside'} the zone. Challenged by {chosen.who ?? `the ${chosen.role ?? 'player'}`}. {ABS_WORD[absResult(chosen)]}.
          </>
        ) : (
          'Hover or tap a circle on the zone to see the challenge.'
        )}
        {filtered && ' The batter side choice does not apply to challenges.'}
      </p>
    </>
  )
}

/* ------------------------------------------------------------------ 1B. PITCH CLUSTER CARDS (replaces Tightness Rank gauge) */
function ClusterCards({
  data,
  types,
  name,
  picked,
  onPick,
}: {
  data: LocationData
  types: string[]
  name: (t: string) => string
  picked: string
  onPick: (t: string) => void
}) {
  return (
    <section className="lo-card">
      <h2>Tight cluster or wide spray by pitch?</h2>
      <p className="lo-note">
        The dark oval marks where 50% of each pitch lands over its full-pitch thermal heatmap. A small oval means he repeats one specific spot; a wide oval means he spreads it across both sides or misses widely. Tap a card to filter above.
      </p>
      <div className="lo-cards">
        {types.map(t => {
          const ps = data.pitches.filter(p => p.t === t)
          const lg = data.league?.types[t]
          const h = mean(ps.map(p => p.h))!
          const cl = clusterOf(ps, data.throws)
          const cardBounds = zoneBounds(ps, h, { minX: 24, minDown: Math.max(h + 14, 24), minUp: Math.max(h + 12, 22), pad: 3.5 })
          const outZ = ps.filter(p => !inZone(p))
          const chasePct = outZ.length >= 10 ? (100 * outZ.filter(p => isSwing(p.r)).length) / outZ.length : null
          const swings = ps.filter(p => isSwing(p.r))
          const whiffPct = swings.length >= 10 ? (100 * swings.filter(p => isWhiff(p.r)).length) / swings.length : null

          return (
            <button key={t} type="button" aria-pressed={picked === t} onClick={() => onPick(t)}>
              <header>
                <i style={{ background: pitchColor(t) }} />
                <b>{name(t)}</b>
                <small>{ps.length} pitches</small>
              </header>
              <svg className="lo-mini" viewBox={cardBounds.viewBox} aria-hidden>
                <Heat points={ps} bounds={cardBounds} resolution={72} />
                <ZoneFrame h={h} thirds={false} bounds={cardBounds} />
                {cl && (
                  <g transform={`translate(${cl.mx} ${-cl.mv}) rotate(${-cl.angle})`} pointerEvents="none">
                    <ellipse rx={cl.rx} ry={cl.ry} fill="none" stroke={C.card} strokeWidth={1.6} />
                    <ellipse rx={cl.rx} ry={cl.ry} fill="none" stroke={C.ink} strokeWidth={0.85} />
                    <circle r={1.1} fill={C.ink} stroke={C.card} strokeWidth={0.4} />
                  </g>
                )}
              </svg>
              {cl && (
                <div className="lo-cl-meta">
                  <b>{cl.tightness}</b>
                  <span>
                    Lives: {cl.spotLabel} · 50% core within {cl.radius.toFixed(1)} in{lg ? ` (MLB ${lg.miss[50].toFixed(1)} in)` : ''}
                  </span>
                </div>
              )}
              <span className="lo-split">
                {AREAS.map(a => {
                  const v = share(ps, p => areaOf(p) === a.key) ?? 0
                  return <i key={a.key} style={{ width: `${v}%`, background: AREA_COLOR[a.key] }} title={`${a.label} ${v.toFixed(0)}%`} />
                })}
              </span>
              <span className="lo-three-num">
                <span>
                  <b>{one(share(ps, inZone), '%')}</b>In zone
                </span>
                <span>
                  <b>{one(chasePct, '%')}</b>Chase%
                </span>
                <span>
                  <b>{one(whiffPct, '%')}</b>Whiff%
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 2. OUT-OF-ZONE & CHASE MAP */
type ChaseOutcome = 'whiff' | 'foul' | 'bip' | 'ball'
const CHASE_META: Record<ChaseOutcome, { label: string; color: string }> = {
  whiff: { label: 'Chase whiff', color: BLUE_DEEP },
  foul: { label: 'Chase foul', color: BLUE_SKY },
  bip: { label: 'Chase in play', color: C.ink },
  ball: { label: 'Taken ball', color: C.stone },
}
const chaseOutcomeOf = (r: string): ChaseOutcome => {
  if (isWhiff(r)) return 'whiff'
  if (r === 'hit_into_play') return 'bip'
  if (isSwing(r)) return 'foul'
  return 'ball'
}

const DIRS = ['Up', 'Up, arm side', 'Arm side', 'Down, arm side', 'Down', 'Down, glove side', 'Glove side', 'Up, glove side']

function MissMap({ ps, type, throws, name }: { ps: LocPitch[]; type: string; throws: 'L' | 'R'; name: (t: string) => string }) {
  const [mode, setMode] = useState<'chase' | 'spot'>('chase')
  const [at, setAt] = useState<number | null>(null)
  if (!ps.length) return <p className="lo-note">No pitches for these choices.</p>

  const h = ps.reduce((a, p) => a + p.h, 0) / ps.length
  const arm = throws === 'R' ? -1 : 1
  const out = ps.filter(p => outside(p.x, p.v, p.h) > 0).map(p => ({ p, d: outside(p.x, p.v, p.h), out: chaseOutcomeOf(p.r) }))
  const bandIdx = (d: number) => BANDS.findIndex(b => d <= b.max)

  // Summary metrics for the plain-English story banner
  const outPct = (100 * out.length) / ps.length
  const chases = out.filter(o => o.out !== 'ball')
  const chaseWhiffs = out.filter(o => o.out === 'whiff')
  const chaseRate = out.length ? (100 * chases.length) / out.length : null
  const chaseWhiffRate = chases.length ? (100 * chaseWhiffs.length) / chases.length : null
  const chaseBand2to5 = out.filter(o => o.d > 2 && o.d <= 5)
  const band2to5Chase = chaseBand2to5.length ? (100 * chaseBand2to5.filter(o => o.out !== 'ball').length) / chaseBand2to5.length : null

  const storyText =
    out.length < 10
      ? 'Too few out-of-zone pitches under these filters to judge chase dominance.'
      : `${outPct.toFixed(0)}% of pitches finish outside the zone (${out.length} of ${ps.length}). Throwing outside is working when hitters chase: he draws swings on ${chaseRate?.toFixed(0)}% of misses${chaseWhiffRate != null && chases.length >= 10 ? ` with a ${chaseWhiffRate.toFixed(0)}% whiff rate on those chases` : ''}${band2to5Chase != null && chaseBand2to5.length >= 10 ? ` (${band2to5Chase.toFixed(0)}% chase rate in the 2-5 in shadow band)` : ''}.`

  const chaseBounds = zoneBounds(ps, h, { minX: 28, minDown: Math.max(h + 16, 28), minUp: Math.max(h + 14, 26), pad: 4 })
  const clampX = (x: number) => Math.max(chaseBounds.x0 + 1, Math.min(chaseBounds.x1 - 1, x))
  const clampY = (v: number) => -Math.max(chaseBounds.v0 + 1, Math.min(chaseBounds.v1 - 1, v))

  // Secondary mode: spread relative to each pitch's usual spot
  const spotDots = ps.map(p => ({ p, x: p.x - p.sx, v: p.v - p.sv }))
  const maxDot = spotDots.reduce((m, d) => Math.max(m, Math.abs(d.x), Math.abs(d.v)), 0)
  const spotReach = Math.max(24, Math.min(54, Math.ceil(maxDot + 3)))

  const petals = DIRS.map((label, i) => {
    const own = ps.filter(p => {
      const dx = (p.x - p.sx) * arm
      const dv = p.v - p.sv
      return Math.round(((Math.atan2(dx, dv) * 180) / Math.PI + 360) / 45) % 8 === i
    })
    return { label, n: own.length, pct: (100 * own.length) / ps.length, far: median(own.map(miss)) }
  })
  const widest = Math.max(1, ...petals.map(d => d.pct))

  const byPitch = [...new Set(ps.map(p => p.t))]
    .map(t => {
      const all = ps.filter(p => p.t === t)
      const o = out.filter(x => x.p.t === t)
      const sw = o.filter(x => x.out !== 'ball')
      const wh = o.filter(x => x.out === 'whiff')
      return {
        t,
        all: all.length,
        outN: o.length,
        outPct: (100 * o.length) / all.length,
        chasePct: o.length >= 10 ? (100 * sw.length) / o.length : null,
        whiffPct: sw.length >= 8 ? (100 * wh.length) / sw.length : null,
        medD: median(o.map(x => x.d)),
      }
    })
    .sort((a, b) => b.all - a.all)

  const pickedOut = mode === 'chase' && at != null ? out[at] : null
  const pickedSpot = mode === 'spot' && at != null ? spotDots[at] : null

  return (
    <>
      <Seg
        label="View"
        value={mode}
        options={[
          ['chase', 'Out-of-zone outcomes'],
          ['spot', 'Scatter around usual spot'],
        ]}
        onChange={m => {
          setMode(m)
          setAt(null)
        }}
      />
      <p className="lo-story">{storyText}</p>

      {mode === 'chase' ? (
        <div className="lo-hero">
          <figure>
            <svg viewBox={chaseBounds.viewBox} role="img" aria-label="Out-of-zone pitches colored by chase outcome">
              {/* Distance rings measured cleanly outward from the strike zone edge: 2 in, 5 in, 10 in */}
              {[10, 5, 2].map((d, i) => (
                <rect
                  key={d}
                  x={-HALF_W - d}
                  y={-h - d}
                  width={2 * (HALF_W + d)}
                  height={2 * (h + d)}
                  rx={d}
                  fill={[C.soft, C.blueTint, C.card][i]}
                  stroke={C.lineStrong}
                  strokeWidth={0.35}
                  strokeDasharray={d === 2 ? undefined : '1.4 1.2'}
                  pointerEvents="none"
                />
              ))}
              {[2, 5, 10].map(d => (
                <text key={d} x={HALF_W + d - 0.6} y={-h - d + 2.2} textAnchor="end" fontSize={1.9} fontWeight={700} fill={C.faint} pointerEvents="none">
                  {d} in
                </text>
              ))}
              {/* Plot taken balls beneath swings so chase whiffs and chase contact pop visually */}
              {[...out]
                .map((o, idx) => ({ o, idx }))
                .sort((a, b) => Number(a.o.out !== 'ball') - Number(b.o.out !== 'ball'))
                .map(({ o, idx }) => {
                  const isSel = at === idx
                  const col = CHASE_META[o.out].color
                  return (
                    <circle
                      key={idx}
                      cx={clampX(o.p.x)}
                      cy={clampY(o.p.v)}
                      r={isSel ? 1.8 : o.out === 'whiff' ? 1.05 : o.out === 'ball' ? 0.72 : 0.9}
                      fill={o.out === 'ball' ? C.card : col}
                      stroke={isSel ? C.ink : o.out === 'ball' ? col : C.card}
                      strokeWidth={isSel ? 0.5 : 0.3}
                      opacity={isSel ? 1 : o.out === 'ball' ? 0.58 : 0.9}
                      style={{ cursor: 'pointer' }}
                      onPointerEnter={() => setAt(idx)}
                      onClick={() => setAt(idx)}
                    />
                  )
                })}
              <ZoneFrame h={h} bounds={chaseBounds} throws={throws} />
            </svg>
            <div className="lo-legend" style={{ justifyContent: 'center', marginTop: 8 }}>
              {(['whiff', 'foul', 'bip', 'ball'] as const).map(k => (
                <span key={k}>
                  <i
                    style={{
                      background: k === 'ball' ? C.card : CHASE_META[k].color,
                      border: k === 'ball' ? `1.5px solid ${CHASE_META[k].color}` : 'none',
                    }}
                  />
                  {CHASE_META[k].label}
                </span>
              ))}
            </div>
            <p className="lo-pick">
              {pickedOut ? (
                <>
                  <b>{name(pickedOut.p.t)}</b>, {pickedOut.p.d}, {pickedOut.p.b}-{pickedOut.p.k} vs {pickedOut.p.s}HB:{' '}
                  <b>{RESULT[pickedOut.p.r] ?? pickedOut.p.r.replace(/_/g, ' ')}</b>, {pickedOut.d.toFixed(1)} in outside the zone.
                </>
              ) : (
                'Hover or tap any out-of-zone pitch to inspect pitch type, count, distance outside, and result.'
              )}
            </p>
          </figure>

          <div className="lo-side">
            <div className="lo-kpis three">
              <div>
                <b>{outPct.toFixed(0)}%</b>
                <span>Outside zone</span>
              </div>
              <div>
                <b>{one(chaseRate, '%')}</b>
                <span>Chase rate</span>
              </div>
              <div>
                <b>{one(chaseWhiffRate, '%')}</b>
                <span>Whiff% on chases</span>
              </div>
            </div>

            <div>
              <h3>Results by distance outside the zone</h3>
              <div className="lo-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Distance band</th>
                      <th scope="col">Pitches</th>
                      <th scope="col">Chase%</th>
                      <th scope="col">Chase Whiff%</th>
                      <th scope="col">xwOBAcon</th>
                    </tr>
                  </thead>
                  <tbody>
                    {BANDS.map((b, i) => {
                      const own = out.filter(o => bandIdx(o.d) === i)
                      const sw = own.filter(o => o.out !== 'ball')
                      const wh = own.filter(o => o.out === 'whiff')
                      const bips = own.map(o => o.p.xw).filter((v): v is number => v != null)
                      const xw = bips.length >= 5 ? bips.reduce((a, x) => a + x, 0) / bips.length : null
                      const desc = i === 0 ? 'Shadow' : i === 1 ? 'Chase' : i === 2 ? 'Expand' : 'Waste'
                      return (
                        <tr key={b.label}>
                          <th scope="row">
                            {b.label} <small style={{ fontWeight: 500, color: C.mute }}>{desc}</small>
                          </th>
                          <td>
                            {own.length}
                            <small>{pctInt(own.length, ps.length)}% of all</small>
                          </td>
                          <td>
                            <b>{own.length >= 5 ? `${pctInt(sw.length, own.length)}%` : '-'}</b>
                          </td>
                          <td>
                            <b>{sw.length >= 5 ? `${pctInt(wh.length, sw.length)}%` : '-'}</b>
                          </td>
                          <td>{f3(xw)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {byPitch.length > 1 && (
              <div>
                <h3>Which pitches earn chases outside the zone?</h3>
                <div className="lo-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Pitch</th>
                        <th scope="col">Out%</th>
                        <th scope="col">Chase%</th>
                        <th scope="col">Chase Whiff%</th>
                        <th scope="col">Med. dist</th>
                      </tr>
                    </thead>
                    <tbody>
                      {byPitch.map(g => (
                        <tr key={g.t}>
                          <th scope="row">
                            <i style={{ background: pitchColor(g.t) }} />
                            {name(g.t)}
                          </th>
                          <td>{g.outPct.toFixed(0)}%</td>
                          <td>
                            <b>{g.chasePct == null ? '-' : `${g.chasePct.toFixed(0)}%`}</b>
                          </td>
                          <td>
                            <b>{g.whiffPct == null ? '-' : `${g.whiffPct.toFixed(0)}%`}</b>
                          </td>
                          <td>{one(g.medD, ' in')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="lo-two">
          <figure>
            <svg viewBox={`${-spotReach - 2} ${-spotReach - 2} ${2 * spotReach + 4} ${2 * spotReach + 4}`} role="img" aria-label="Pitch scatter around usual spot">
              {spotDots.map((d, i) => (
                <circle
                  key={i}
                  cx={Math.max(-spotReach, Math.min(spotReach, d.x))}
                  cy={-Math.max(-spotReach, Math.min(spotReach, d.v))}
                  r={at === i ? 1.5 : 0.75}
                  fill={pitchColor(d.p.t)}
                  opacity={at === i ? 1 : ps.length > 900 ? 0.35 : 0.6}
                  stroke={at === i ? C.ink : 'none'}
                  strokeWidth={0.4}
                  onPointerEnter={() => setAt(i)}
                  onClick={() => setAt(i)}
                />
              ))}
              <g pointerEvents="none">
                {[6, 12, 18, 24].filter(r => r < spotReach).map(r => (
                  <g key={r}>
                    <circle r={r} fill="none" stroke={C.card} strokeWidth={1} />
                    <circle r={r} fill="none" stroke={C.ink} strokeWidth={0.3} strokeDasharray="1.2 1" />
                    <text x={0.8} y={-r + 2.6} fontSize={2.2} fontWeight={800} fill={C.ink} stroke={C.card} strokeWidth={0.8} paintOrder="stroke">
                      {r} in
                    </text>
                  </g>
                ))}
                <path d="M-3 0H3M0 -3V3" stroke={C.card} strokeWidth={2} />
                <path d="M-3 0H3M0 -3V3" stroke={C.ink} strokeWidth={0.9} />
              </g>
            </svg>
            <figcaption>
              Catcher&apos;s view. {throws === 'R' ? 'Arm side is left, glove side right.' : 'Glove side is left, arm side right.'} Cross = usual spot for each pitch; frame scales to fit all pitches.
            </figcaption>
            <p className="lo-pick">
              {pickedSpot ? (
                <>
                  <b>{name(pickedSpot.p.t)}</b>, {pickedSpot.p.d}, {pickedSpot.p.b}-{pickedSpot.p.k} vs {pickedSpot.p.s}HB:{' '}
                  {RESULT[pickedSpot.p.r] ?? pickedSpot.p.r.replace(/_/g, ' ')}, {miss(pickedSpot.p).toFixed(1)} in from usual spot.
                </>
              ) : (
                'Tap or hover a dot to see the pitch.'
              )}
            </p>
          </figure>
          <div>
            <h3>Miss direction bias{type === ALL ? '' : `: ${name(type)}`}</h3>
            <table className="lo-dirs">
              <thead>
                <tr>
                  <th scope="col">Direction</th>
                  <th scope="col">Share</th>
                  <th scope="col">Med. miss</th>
                </tr>
              </thead>
              <tbody>
                {petals.map(d => (
                  <tr key={d.label}>
                    <th scope="row">{d.label}</th>
                    <td>
                      <span className="lo-bar">
                        <i style={{ width: `${(100 * d.pct) / widest}%` }} />
                      </span>
                      <b>{d.pct.toFixed(0)}%</b>
                      <small>{d.n}</small>
                    </td>
                    <td>{one(d.far, ' in')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="lo-note">
              Median distance from usual spot: <b>{one(median(ps.map(miss)), ' in')}</b>. Evenly balanced misses would sit near 12-13% per direction.
            </p>
          </div>
        </div>
      )}

      <ShowMath>
        <p>
          Distance outside the zone is measured from the edge of the baseball to the nearest edge of that hitter&apos;s strike zone. Chase% = swings divided by out-of-zone pitches; Chase Whiff% = whiffs divided by out-of-zone swings.
        </p>
      </ShowMath>
    </>
  )
}

/* ------------------------------------------------------------------ 3. HEART TO WASTE: plain-English story + horizontal outcome bars */
const OUTCOMES: { label: string; color: string; is: (r: string) => boolean }[] = [
  { label: 'Swing & miss', color: BLUE_DEEP, is: isWhiff },
  { label: 'Called strike', color: BLUE_SKY, is: r => r === 'called_strike' },
  { label: 'Foul', color: '#93C5FD', is: r => r.startsWith('foul') && !isWhiff(r) },
  { label: 'In play', color: BLUE_NAVY, is: r => r === 'hit_into_play' },
  { label: 'Ball', color: C.lineStrong, is: r => !isStrike(r) },
]

function Areas({ ps }: { ps: LocPitch[] }) {
  const [on, setOn] = useState<Area | null>(null)
  if (!ps.length) return <p className="lo-note">No pitches for these choices.</p>

  const h = mean(ps.map(p => p.h))!
  const W = HALF_W
  const by = AREAS.map(a => {
    const own = ps.filter(p => areaOf(p) === a.key)
    const balls = own.filter(p => p.xw != null)
    const sw = own.filter(p => isSwing(p.r))
    const wh = own.filter(p => isWhiff(p.r))
    const cs = own.filter(p => p.r === 'called_strike')
    const xw = balls.length >= 10 ? balls.reduce((s, p) => s + p.xw!, 0) / balls.length : null
    const whiffPerSwing = sw.length >= 10 ? (100 * wh.length) / sw.length : null
    const swingRate = own.length >= 10 ? (100 * sw.length) / own.length : null
    const csRate = own.length >= 10 ? (100 * cs.length) / own.length : null
    const verdict =
      a.key === 'heart'
        ? xw != null
          ? `Hitters average ${f3(xw)} xwOBA on contact here${whiffPerSwing != null ? ` (${whiffPerSwing.toFixed(0)}% whiff on swings)` : ''}.`
          : 'Too few balls in play over the heart yet.'
        : a.key === 'edge'
          ? `${csRate != null ? `${csRate.toFixed(0)}% called strikes` : 'Zone border'}${xw != null ? ` and ${f3(xw)} xwOBA on contact` : ''}.`
          : a.key === 'chase'
            ? swingRate != null
              ? `Draws ${swingRate.toFixed(0)}% swings off the plate${whiffPerSwing != null ? ` (${whiffPerSwing.toFixed(0)}% whiff on chases)` : ''}.`
              : 'Small sample in the chase ring.'
            : `${swingRate != null ? `Only ${swingRate.toFixed(0)}% chased` : 'Well outside the zone'}; mostly taken for balls.`
    return { ...a, own, n: own.length, pct: (100 * own.length) / ps.length, xw, balls: balls.length, verdict }
  })

  const heart = by.find(b => b.key === 'heart')!
  const edge = by.find(b => b.key === 'edge')!
  const chase = by.find(b => b.key === 'chase')!
  const waste = by.find(b => b.key === 'waste')!

  const storyText = `He paints the Edge ${edge.pct.toFixed(0)}% of the time and leaves ${heart.pct.toFixed(0)}% over the Heart${heart.xw != null && edge.xw != null ? ` (hitters jump from ${f3(edge.xw)} xwOBA on the edge to ${f3(heart.xw)} in the heart)` : ''}. Outside the box, ${chase.pct.toFixed(0)}% land in the Chase ring and ${waste.pct.toFixed(0)}% miss into Waste.`

  const SCALE: Record<Area, number> = { heart: 2 / 3, edge: 4 / 3, chase: 2, waste: 2.5 }
  const areaBounds = zoneBounds(ps, h, { minX: W * 2.55, minDown: Math.max(h * 2.55, h + 15), minUp: h * 2.55, pad: 3 })
  const clampX = (x: number) => Math.max(areaBounds.x0 + 1, Math.min(areaBounds.x1 - 1, x))
  const clampY = (v: number) => -Math.max(areaBounds.v0 + 1, Math.min(areaBounds.v1 - 1, v))

  return (
    <>
      <p className="lo-story">{storyText}</p>
      <div className="lo-hero">
        <figure>
          <svg viewBox={areaBounds.viewBox} role="img" aria-label="Pitches grouped into Heart, Edge, Chase, and Waste rings">
            {[...by].reverse().map(a => (
              <rect
                key={a.key}
                x={-W * SCALE[a.key]}
                y={-h * SCALE[a.key]}
                width={2 * W * SCALE[a.key]}
                height={2 * h * SCALE[a.key]}
                rx={2.5}
                fill={`color-mix(in srgb, ${AREA_COLOR[a.key]} ${Math.round(8 + a.pct * 0.65)}%, ${C.card})`}
                stroke={on === a.key ? C.ink : C.card}
                strokeWidth={on === a.key ? 0.9 : 0.6}
                style={{ cursor: 'pointer' }}
                onPointerEnter={() => setOn(a.key)}
                onPointerLeave={() => setOn(null)}
                onClick={() => setOn(on === a.key ? null : a.key)}
              />
            ))}
            {ps.map((p, i) => {
              const k = areaOf(p)
              return (
                <circle
                  key={i}
                  cx={clampX(p.x)}
                  cy={clampY(p.v)}
                  r={0.55}
                  fill={AREA_COLOR[k]}
                  opacity={on == null || on === k ? 0.78 : 0.08}
                  pointerEvents="none"
                />
              )
            })}
            <ZoneFrame h={h} thirds={false} bounds={areaBounds} />
          </svg>
          <figcaption>Catcher&apos;s view. Tap or hover any ring (or card on the right) to isolate those pitches.</figcaption>
        </figure>

        <div className="lo-side">
          {by.map(a => (
            <button
              key={a.key}
              type="button"
              className="lo-area"
              aria-pressed={on === a.key}
              onClick={() => setOn(on === a.key ? null : a.key)}
              onPointerEnter={() => setOn(a.key)}
              onPointerLeave={() => setOn(null)}
            >
              <span className="lo-big" style={{ color: AREA_COLOR[a.key] }}>
                {a.pct.toFixed(0)}
                <small>%</small>
              </span>
              <span>
                <b>{a.label}</b>
                <em>{AREA_MEANING[a.key]}</em>
                <em className="lo-area-v">{a.verdict}</em>
              </span>
              <span className="lo-right">
                <b>{f3(a.xw)}</b>
                <em>
                  xwOBAcon
                  <br />
                  {a.balls} BIP
                </em>
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Clear horizontal outcome breakdown per ring (replaces confusing vertical mosaic blocks) */}
      <div>
        <h3>How pitches end in each ring</h3>
        <div className="lo-hbars">
          {by.filter(a => a.n > 0).map(a => (
            <div key={a.key} className={`lo-hbar-row${on === a.key ? ' on' : ''}`} style={{ opacity: on == null || on === a.key ? 1 : 0.35 }}>
              <div className="lo-hbar-l">
                <b>{a.label}</b>
                <small>
                  {a.pct.toFixed(0)}% ({a.n})
                </small>
              </div>
              <div className="lo-hbar-track">
                {OUTCOMES.map(o => {
                  const v = share(a.own, p => o.is(p.r)) ?? 0
                  if (v <= 0) return null
                  const darkBg = o.color === BLUE_DEEP || o.color === BLUE_NAVY || o.color === BLUE_SKY
                  return (
                    <span
                      key={o.label}
                      style={{ width: `${v}%`, background: o.color, color: darkBg ? '#FFFFFF' : C.ink }}
                      title={`${a.label}: ${o.label} ${v.toFixed(1)}%`}
                    >
                      {v >= 10 ? `${Math.round(v)}%` : ''}
                    </span>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="lo-legend" style={{ marginTop: 8 }}>
          {OUTCOMES.map(o => (
            <span key={o.label}>
              <i style={{ background: o.color }} />
              {o.label}
            </span>
          ))}
        </div>
      </div>

      <ShowMath>
        <p>
          Each pitch is measured against that hitter&apos;s own strike zone (baseball radius included). {AREAS.map(a => `${a.label}: ${a.note}`).join('; ')}. xwOBAcon shows from 10 balls in play.
        </p>
      </ShowMath>
    </>
  )
}

export const CSS = `
.lo{display:flex;flex-direction:column;gap:12px;color:${C.ink};font-variant-numeric:tabular-nums}
.lo-empty{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:24px;color:${C.mute};font-size:14px}
.lo button{font-family:inherit;cursor:pointer}
.lo-tabs{display:flex;gap:4px;overflow-x:auto}
.lo-tabs button{flex:none;min-height:44px;padding:0 14px;background:${C.card};border:1px solid ${C.line};border-radius:6px;font-size:13px;font-weight:700;color:${C.body}}
.lo-tabs button[aria-selected=true]{background:${C.blueTint};border-color:${C.blue};color:${C.blueText}}
.lo-tabs small{margin-left:6px;font-size:9px;font-weight:800;letter-spacing:.1em;color:${C.blueText}}
.lo-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;display:flex;flex-direction:column;gap:12px;min-width:0}
.lo h2{margin:0;font-size:18px;font-weight:700}
.lo h3{margin:0 0 8px;font-size:14px;font-weight:700}
.lo-story{margin:0;padding:10px 12px;background:${C.soft};border:1px solid ${C.line};border-radius:6px;font-size:13px;color:${C.ink};line-height:1.5}
.lo-chips{display:flex;gap:6px;flex-wrap:wrap}
.lo-chips button{min-height:36px;padding:0 10px;background:${C.card};border:1px solid ${C.line};border-radius:6px;font-size:12px;font-weight:600;color:${C.body};display:flex;align-items:center;gap:6px}
.lo-chips button[aria-pressed=true]{border-color:${C.ink};background:${C.sand};color:${C.ink}}
.lo i{display:inline-block;width:8px;height:8px;border-radius:2px;flex:none}
.lo th i{margin-right:6px}
.lo-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;min-width:0}
.lo-seg{display:flex;max-width:100%;overflow-x:auto;background:${C.sand};border-radius:6px;padding:2px;align-self:flex-start}
.lo-seg button{flex:none;min-height:36px;padding:0 10px;border:0;background:none;border-radius:4px;font-size:12px;font-weight:600;color:${C.mute};white-space:nowrap}
.lo-seg button[aria-pressed=true]{background:${C.card};color:${C.ink}}
.lo-n{font-size:12px;color:${C.mute}}
.lo-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
.lo-kpis div{background:${C.soft};border:1px solid ${C.line};border-radius:6px;padding:10px 12px}
.lo-kpis b{display:block;font-size:24px;font-weight:800;line-height:1.15}
.lo-kpis span{font-size:11.5px;color:${C.mute};font-weight:600}
.lo-scroll{overflow-x:auto;min-width:0}
.lo table{width:100%;border-collapse:collapse;font-size:12px}
.lo th,.lo td{padding:8px 6px;text-align:right;border-bottom:1px solid ${C.line};vertical-align:middle;white-space:nowrap}
.lo thead th{background:${C.sand};color:${C.mute};font-weight:700;white-space:normal}
.lo tbody th,.lo thead th:first-child{text-align:left;font-weight:700;position:sticky;left:0}
.lo tbody th{background:${C.card}}
.lo tbody tr:nth-child(even) td,.lo tbody tr:nth-child(even) th{background:${C.soft}}
.lo td small{display:block;font-size:10px;color:${C.faint}}
.lo tr.thin td{color:${C.faint}}
.lo-pct{display:inline-block;min-width:28px;text-align:center;padding:2px 6px;border-radius:6px;font-weight:800}
.lo-zonefig svg{max-width:380px}
.lo-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}
.lo figure{margin:0;min-width:0}
.lo figure svg{width:100%;max-width:520px;height:auto;display:block;margin:0 auto;touch-action:manipulation}
.lo figcaption,.lo-note,.lo-pick{font-size:12px;color:${C.body};line-height:1.5;margin:8px 0 0}
.lo-pick{background:${C.soft};border:1px solid ${C.line};border-radius:6px;padding:8px 12px;min-height:36px}
.lo-dirs td:nth-child(2){display:flex;align-items:center;gap:8px;justify-content:flex-end}
.lo-dirs td small{display:inline;min-width:26px}
.lo-bar{flex:1;min-width:40px;height:8px;background:${C.sand};border-radius:2px;overflow:hidden}
.lo-bar i{display:block;height:8px;background:${C.blue};border-radius:0}
.lo-math summary{font-size:12px;font-weight:700;color:${C.blueText};cursor:pointer;min-height:32px;display:flex;align-items:center}
.lo-math div{font-size:12px;color:${C.body};line-height:1.6;background:${C.soft};border-radius:6px;padding:6px 12px}
.lo-hkey{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:11px;font-weight:600;color:${C.mute}}
.lo-hkey i{display:inline-block;width:120px;height:8px;border-radius:2px}
.lo-hkey small{font-size:11px;color:${C.faint};font-weight:500}
.lo-lock{background:${C.soft};border-radius:6px;padding:24px;display:flex;flex-direction:column;gap:12px;align-items:flex-start;font-size:13px;color:${C.body}}
.lo-lock p{margin:0}
.lo-lock a{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:6px;background:${C.blue};color:#fff;font-weight:700;text-decoration:none}
.lo-foot{margin:0;font-size:11px;color:${C.faint}}
@media(max-width:1099px){.lo-two{grid-template-columns:minmax(0,1fr)}}
.lo-hero{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(0,1fr);gap:22px;align-items:start}
.lo-hero figure svg{max-width:520px;margin:0 auto;display:block}
.lo-grow{flex:1;display:flex;flex-direction:column}
.lo-side{display:flex;flex-direction:column;gap:14px;min-width:0}
.lo-kpis.two{grid-template-columns:repeat(2,minmax(0,1fr))}
.lo-kpis.three{grid-template-columns:repeat(3,minmax(0,1fr))}
/* 13-region percentage zone grid (9 inside + 4 outer perimeter) */
.lo-z13{display:grid;grid-template-columns:68px minmax(0,1fr) 68px;grid-template-rows:auto auto auto;gap:4px;max-width:440px}
.lo-z13-top,.lo-z13-bot{grid-column:1/4;display:flex;align-items:center;justify-content:center;gap:8px;padding:7px 10px;border:1px solid ${C.line};border-radius:4px}
.lo-z13-left,.lo-z13-right{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:6px 4px;border:1px solid ${C.line};border-radius:4px;text-align:center}
.lo-z13-top span,.lo-z13-bot span,.lo-z13-left span,.lo-z13-right span{font-size:10px;font-weight:700;color:${C.mute}}
.lo-z13-top b,.lo-z13-bot b,.lo-z13-left b,.lo-z13-right b{font-size:15px;font-weight:800;color:${C.ink}}
.lo-z13-top small,.lo-z13-bot small,.lo-z13-left small,.lo-z13-right small{font-size:10px;color:${C.faint}}
.lo-z13-in{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;padding:3px;border:1.5px solid ${C.ink};border-radius:4px;background:${C.card}}
.lo-z13-in div{min-height:54px;border-radius:3px;border:1px solid ${C.line};display:flex;flex-direction:column;align-items:center;justify-content:center}
.lo-z13-in b{font-size:16px;font-weight:800;color:${C.ink}}
.lo-z13-in small{font-size:10px;color:${C.body}}
.lo-roles>div{display:grid;grid-template-columns:96px minmax(0,1fr) 64px;gap:8px;align-items:center;font-size:12px;min-height:32px}
.lo-roles .lo-bar{position:relative;overflow:visible}.lo-roles em{position:absolute;top:-3px;width:2px;height:14px;background:${C.ink}}
.lo-ruler{width:100%;height:auto}
.lo-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.lo .lo-cards>button{display:flex;flex-direction:column;gap:8px;align-items:stretch;text-align:left;padding:12px;background:${C.card};border:1px solid ${C.line};border-radius:6px;color:${C.ink};transition:border-color .15s}
.lo .lo-cards>button:hover{border-color:${C.lineStrong}}
.lo .lo-cards>button[aria-pressed=true]{border-color:${C.blue};background:${C.blueTint}}
.lo-cards header{display:flex;align-items:center;gap:6px;font-size:14px}.lo-cards header small{margin-left:auto;color:${C.mute};font-size:11px}
.lo-mini{width:100%;height:185px}
.lo-cl-meta{display:flex;flex-direction:column;gap:2px}
.lo-cl-meta b{font-size:13px;font-weight:800;color:${C.blueText}}
.lo-cl-meta span{font-size:11px;color:${C.body};line-height:1.35}
.lo-split{display:flex;height:7px;border-radius:2px;overflow:hidden;background:${C.sand}}.lo-split i{width:auto;height:7px;border-radius:0}
.lo-legend{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11px;color:${C.body}}.lo-legend i{margin-right:4px}
.lo-three-num{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;font-size:10.5px;color:${C.mute};border-top:1px solid ${C.line};padding-top:8px}
.lo-three-num b{display:block;font-size:16px;color:${C.ink};font-weight:800}
.lo .lo-area{display:grid;grid-template-columns:64px minmax(0,1fr) 74px;gap:10px;align-items:center;text-align:left;padding:10px 12px;background:${C.card};border:1px solid ${C.line};border-radius:6px;color:${C.ink}}
.lo .lo-area[aria-pressed=true]{border-color:${C.blue};background:${C.blueTint}}
.lo-big{font-size:26px;font-weight:800}.lo-big small{font-size:13px}
.lo-area b{display:block;font-size:13.5px}.lo-area em{display:block;font-style:normal;font-size:11px;color:${C.mute};line-height:1.35}.lo-area-v{color:${C.ink} !important;font-weight:600;margin-top:2px}.lo-right{text-align:right}
/* Horizontal stacked outcome bars for Heart to waste */
.lo-hbars{display:flex;flex-direction:column;gap:8px}
.lo-hbar-row{display:grid;grid-template-columns:108px minmax(0,1fr);gap:10px;align-items:center;transition:opacity .15s}
.lo-hbar-l b{display:block;font-size:12.5px;font-weight:800;color:${C.ink}}.lo-hbar-l small{font-size:11px;color:${C.mute}}
.lo-hbar-track{display:flex;height:26px;border-radius:4px;overflow:hidden;background:${C.sand};gap:1px}
.lo-hbar-track span{display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden}
/* Release studio & Replay styles */
.lo-slide{max-width:760px}
.lo-bins{display:flex;align-items:flex-end;gap:2px;height:40px;padding:0 4px}.lo .lo-bins i{flex:1;width:auto;min-height:1px;background:${C.lineStrong};border-radius:1px}.lo .lo-bins i.on{background:${C.blue}}
.lo input[type=range]{width:100%;accent-color:${C.blue};min-height:32px}
.lo-slide p{margin:0;display:flex;gap:12px;flex-wrap:wrap;align-items:baseline}.lo-slide p b{font-size:17px;font-weight:800}.lo-slide p span{font-size:12px;color:${C.mute}}
.lo-rel-grid{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:18px;align-items:start}
.lo-rel-grid figure{border:1px solid ${C.line};border-radius:6px;padding:12px;background:${C.card}}
.lo-rel-bot{display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:18px;align-items:start}
.lo-rel-arm{border:1px solid ${C.line};border-radius:6px;padding:12px;background:${C.card}}
.lo-effects button,.lo .lo-effects button{display:grid;grid-template-columns:130px minmax(0,1fr) 62px 190px;gap:10px;align-items:center;width:100%;min-height:44px;padding:0 10px;background:${C.card};border:0;border-bottom:1px solid ${C.line};text-align:left;font-size:12px;color:${C.ink}}
.lo .lo-effects button[aria-pressed=true]{background:${C.blueTint}}
.lo-effects small{color:${C.mute};font-size:11px}
.lo-pickgame{font-size:12px;font-weight:600;color:${C.mute};display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.lo select{font:inherit;font-size:13px;min-height:44px;padding:0 10px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};color:${C.ink}}
.lo .lo-play{min-height:44px;padding:0 16px;border:0;border-radius:6px;background:${C.blue};color:#fff;font-weight:800;font-size:13px}
.lo .lo-step{min-height:44px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};color:${C.ink};font-weight:700;font-size:12.5px}
.lo-reel svg{width:100%;height:72px;display:block;background:${C.soft};border:1px solid ${C.line};border-radius:6px}
.lo-replay{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:20px;align-items:start}
.lo-replay figure svg{max-width:440px;margin:0 auto;display:block}
.lo-ab-card{border:1px solid ${C.line};border-radius:6px;padding:12px 14px;background:${C.card};display:flex;flex-direction:column;gap:8px}
.lo-ab-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;border-bottom:1px solid ${C.line};padding-bottom:8px}
.lo-ab-head b{font-size:15px;font-weight:800}.lo-ab-head span{font-size:11.5px;color:${C.mute};font-weight:600}
.lo-ab-seq{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
.lo-ab-seq li{display:grid;grid-template-columns:24px 34px minmax(0,1fr) auto;gap:8px;align-items:center;padding:6px 8px;border-radius:4px;font-size:12px;color:${C.body}}
.lo-ab-seq li.cur{background:${C.blueTint};color:${C.ink};font-weight:700}
.lo-ab-num{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;font-size:10.5px;font-weight:800;color:#fff}
.lo-ab-cnt{font-size:11px;color:${C.mute};font-weight:700}
.lo-ab-res{font-weight:700;color:${C.ink};text-align:right}
.lo-ab-end{margin:2px 0 0;padding-top:8px;border-top:1px solid ${C.line};font-size:12.5px;font-weight:700;color:${C.blueText}}
.lo-fat{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.lo-fat>div{border:1px solid ${C.line};border-radius:6px;padding:10px 12px;background:${C.soft}}
.lo-fat b{display:block;font-size:19px;font-weight:800;color:${C.ink}}
.lo-fat span{display:block;font-size:11px;font-weight:700;color:${C.body};margin-top:1px}
.lo-fat small{display:block;font-size:10.5px;color:${C.mute};margin-top:2px}
.lo-split-sec{margin-top:16px;padding-top:16px;border-top:2px solid ${C.line};display:flex;flex-direction:column;gap:12px}
.lo-strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px}
.lo-strip figure{border:1px solid ${C.line};border-radius:6px;padding:10px;text-align:center;background:${C.card}}
.lo-strip h4{margin:0 0 6px;font-size:13px;font-weight:700}.lo-strip svg{height:185px;width:100%}
.lo-strip dl{display:flex;justify-content:center;gap:16px;margin:6px 0 2px}.lo-strip dt{font-size:10px;color:${C.mute}}.lo-strip dd{margin:0;font-size:15px;font-weight:800}
.lo-strip small{font-size:10.5px;color:${C.mute};display:block;margin-top:2px}
@media(max-width:1099px){.lo-hero,.lo-rel-grid,.lo-rel-bot,.lo-replay{grid-template-columns:minmax(0,1fr)}}
@media(max-width:640px){.lo-z13{grid-template-columns:56px minmax(0,1fr) 56px}.lo .lo-effects button{grid-template-columns:108px minmax(0,1fr) 54px}.lo-effects small{grid-column:1/-1}.lo .lo-area{grid-template-columns:54px minmax(0,1fr)}.lo-right{grid-column:2;text-align:left}.lo-kpis.three{grid-template-columns:repeat(2,minmax(0,1fr))}.lo-hbar-row{grid-template-columns:minmax(0,1fr);gap:4px}}
`
