'use client'

// src/components/lab-profile/HitterLocationBoard.tsx
//
// Upgraded Batting Lab Location Lab (mirroring Pitching Location Lab's depth & storytelling):
//   1. Pitch Heatmap & 17-Zone: standard smooth thermal KDE density heatmap sized to hold 100% of pitches
//      (switchable: All pitches seen / Swings / Whiffs / Hard contact 95+ mph) beside the interactive
//      17-Zone Damage & Discipline Map vs MLB baselines.
//   2. Out-of-Zone & Chase: radial distance target (2"/5"/10" rings off the zone) showing takes vs chases,
//      whiffs, fouls, and contact off the plate + distance-band breakdown table.
//   3. Heart to Waste: plain-English narrative + horizontal stacked outcome bars (Ball, Called Strike,
//      Foul, Whiff, In Play) and xwOBA across Heart, Edge/Shadow, Chase, and Waste rings.
//   4. Swing Studio (Pro): 3x3 strike-zone grid of Bat Speed, Attack Angle, Swing Length, Exit Velo.
//   5. ABS Challenges: hitter-filtered challenge summary and log.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { C, SANS } from '@/components/team/ui'
import type { HitterLocPitch, HitterLocationPayload, HitterZoneRow, LeagueZone17Agg, SwingZoneCell } from '@/lib/lab-profile/hitter-data'
import { LAYOUT, ZONES17, inStrikeZone, type Zone17 } from '@/lib/pitching-lab/zones17'
import { HALF_W } from './locationMath'
import { Heat, HeatKey, ZoneFrame, mean, zoneBounds } from './locationUi'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

type Tab = 'zone' | 'chase' | 'areas' | 'swing' | 'abs'
type Hand = 'all' | 'R' | 'L'
type PGroup = 'all' | 'fb' | 'brk' | 'off'
type Cnt = 'all' | 'ahead' | 'even' | 'behind' | 'two'
type ZMetric = 'xwoba' | 'swing' | 'whiff' | 'hard' | 'barrel' | 'n'
type HeatLens = 'all' | 'swings' | 'whiffs' | 'hard'
type SwingMetric = 'batSpeed' | 'attackAngle' | 'swingLength' | 'exitVelo'

const BLUE_ACCENT = '#1D4ED8'
const BLUE_TINT = '#EFF6FF'
const BLUE_TEXT = '#1E40AF'
const BLUE_NAVY = '#1E3A5F'
const BLUE_SKY = '#0284C7'

const FASTBALLS = new Set(['FF', 'SI', 'FC', 'FA'])
const BREAKING = new Set(['SL', 'ST', 'CU', 'KC', 'SV', 'CS', 'KN'])
const OFFSPEED = new Set(['CH', 'FS', 'FO', 'SC'])
const SWING_DESCS = new Set([
  'swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip',
  'hit_into_play', 'foul_bunt', 'missed_bunt', 'bunt_foul_tip',
])
const WHIFF_DESCS = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip', 'missed_bunt'])
const FOUL_DESCS = new Set(['foul', 'foul_bunt'])

const ZONE_LABELS: Record<Zone17, string> = {
  ut: 'Up & 3B (out)', u: 'Above zone', uf: 'Up & 1B (out)',
  t: '3B off-plate', f: '1B off-plate',
  dt: 'Low & 3B (out)', d: 'Below zone', df: 'Low & 1B (out)',
  z1: 'High 3B', z2: 'High middle', z3: 'High 1B',
  z4: 'Mid 3B', z5: 'Heart', z6: 'Mid 1B',
  z7: 'Low 3B', z8: 'Low middle', z9: 'Low 1B',
}

const EDGE_ZONES: Zone17[] = ['z1', 'z2', 'z3', 'z4', 'z6', 'z7', 'z8', 'z9']

type AreaKey = 'heart' | 'edge' | 'chase' | 'waste'
const AREA_META: { key: AreaKey; label: string; color: string; meaning: string }[] = [
  { key: 'heart', label: 'Heart', color: BLUE_NAVY, meaning: 'Inner two-thirds of the strike zone. Mistake pitches he should punish for hard contact.' },
  { key: 'edge', label: 'Edge / Shadow', color: BLUE_ACCENT, meaning: 'Painted corners and border (within 2 in of the black). Tough pitches to battle or drive.' },
  { key: 'chase', label: 'Chase zone', color: BLUE_SKY, meaning: '2 to 6 inches off the strike zone. Disciplined takes turn these into hitter counts.' },
  { key: 'waste', label: 'Waste', color: C.stone, meaning: 'More than 6 inches off the zone. Non-competitive pitches that should almost always be taken.' },
]

function missIn(p: HitterLocPitch): { dx: number; dv: number; d: number } {
  const dx = Math.abs(p.x) > HALF_W ? p.x - Math.sign(p.x) * HALF_W : 0
  const dv = Math.abs(p.v) > p.h ? p.v - Math.sign(p.v) * p.h : 0
  return { dx, dv, d: Math.hypot(dx, dv) }
}

function areaOfPitch(p: HitterLocPitch): AreaKey {
  const inZ = Math.abs(p.x) <= HALF_W && Math.abs(p.v) <= p.h
  if (inZ) {
    return Math.abs(p.x) <= HALF_W * 0.67 && Math.abs(p.v) <= p.h * 0.67 ? 'heart' : 'edge'
  }
  const dist = missIn(p).d
  if (dist <= 2) return 'edge'
  if (dist <= 6) return 'chase'
  return 'waste'
}

type ZAgg = {
  n: number; swings: number; whiffs: number; called: number; cs: number
  ab: number; hits: number; bases: number; woba: number; xwoba: number; den: number
  bbe: number; hard: number; evSum: number; barrels: number; gb: number
}

const emptyZ = (): ZAgg => ({
  n: 0, swings: 0, whiffs: 0, called: 0, cs: 0,
  ab: 0, hits: 0, bases: 0, woba: 0, xwoba: 0, den: 0,
  bbe: 0, hard: 0, evSum: 0, barrels: 0, gb: 0,
})

function addRow(a: ZAgg, r: HitterZoneRow) {
  a.n += r.n; a.swings += r.swings; a.whiffs += r.whiffs; a.called += r.called; a.cs += r.cs
  a.ab += r.ab; a.hits += r.hits; a.bases += r.bases; a.woba += r.woba; a.xwoba += r.xwoba; a.den += r.den
  a.bbe += r.bbe; a.hard += r.hard; a.evSum += r.evSum; a.barrels += r.barrels; a.gb += r.gb
}

function addLg(a: LeagueZone17Agg, b: LeagueZone17Agg) {
  a.n += b.n; a.swings += b.swings; a.whiffs += b.whiffs; a.called += b.called
  a.woba += b.woba; a.xwoba += b.xwoba; a.den += b.den; a.bbe += b.bbe; a.hard += b.hard; a.barrels += b.barrels
}

const f3 = (v: number | null) => (v == null ? '–' : (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, ''))
const pc = (v: number | null, d = 0) => (v == null ? '–' : `${(v * 100).toFixed(d)}%`)
const f1 = (v: number | null) => (v == null ? '–' : v.toFixed(1))

function metricVal(a: ZAgg | LeagueZone17Agg, m: ZMetric): { v: number | null; n: number; min: number } {
  if (m === 'n') return { v: a.n, n: a.n, min: 1 }
  if (m === 'xwoba') return { v: a.den ? a.xwoba / a.den : null, n: a.den, min: 8 }
  if (m === 'swing') return { v: a.n ? a.swings / a.n : null, n: a.n, min: 12 }
  if (m === 'whiff') return { v: a.swings ? a.whiffs / a.swings : null, n: a.swings, min: 8 }
  if (m === 'hard') return { v: a.bbe ? a.hard / a.bbe : null, n: a.bbe, min: 6 }
  return { v: a.bbe ? a.barrels / a.bbe : null, n: a.bbe, min: 6 }
}

function fmtMetric(m: ZMetric, v: number | null): string {
  if (v == null) return '–'
  if (m === 'n') return String(Math.round(v))
  if (m === 'xwoba') return f3(v)
  return pc(v, 0)
}

function fmtDelta(m: ZMetric, d: number | null): string {
  if (d == null || m === 'n') return ''
  if (m === 'xwoba') return `${d >= 0 ? '+' : '-'}${Math.abs(d).toFixed(3).replace(/^0/, '')}`
  return `${d >= 0 ? '+' : '-'}${Math.round(Math.abs(d * 100))}pp`
}

function cellTone(m: ZMetric, v: number | null, lg: number | null, thin: boolean, inside: boolean): string {
  if (thin || v == null) return C.cream
  if (m === 'n') return inside ? C.card : C.soft
  const d = lg != null ? v - lg : 0
  if (m === 'xwoba') {
    if (d >= 0.06) return '#FDE4DC'
    if (d >= 0.02) return '#FFF3EE'
    if (d <= -0.06) return '#DCE9F8'
    if (d <= -0.02) return '#EFF5FC'
    return C.card
  }
  if (m === 'hard' || m === 'barrel') {
    const hi = m === 'barrel' ? 0.04 : 0.08
    if (d >= hi) return '#FDE4DC'
    if (d >= hi / 2) return '#FFF3EE'
    if (d <= -hi) return '#DCE9F8'
    if (d <= -hi / 2) return '#EFF5FC'
    return C.card
  }
  if (m === 'whiff') {
    if (d <= -0.07) return '#FDE4DC'
    if (d <= -0.03) return '#FFF3EE'
    if (d >= 0.07) return '#DCE9F8'
    if (d >= 0.03) return '#EFF5FC'
    return C.card
  }
  if (!inside) {
    if (d >= 0.07) return '#DCE9F8'
    if (d <= -0.06) return '#FDE4DC'
    return C.card
  }
  if (d >= 0.08) return '#FFF3EE'
  if (d <= -0.08) return '#EFF5FC'
  return C.card
}

function Seg<T extends string>({ value, options, set, label }: { value: T; options: readonly (readonly [T, string])[]; set: (v: T) => void; label: string }) {
  return (
    <div className="ov-seg" role="group" aria-label={label}>
      {options.map(([k, l]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)}>{l}</button>
      ))}
    </div>
  )
}

const CSS = `
.hl{display:grid;gap:16px;font-variant-numeric:tabular-nums;color:${C.ink}}
.hl-tabs{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid ${C.line}}
.hl-tabs button{min-height:44px;padding:0 14px;border:0;border-bottom:3px solid transparent;background:none;font:inherit;font-size:13px;font-weight:700;color:${C.mute};cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}
.hl-tabs button[aria-selected=true]{border-bottom-color:${BLUE_ACCENT};color:${BLUE_TEXT}}
.hl-tabs small{font-size:10px;font-weight:800;letter-spacing:.06em;color:${BLUE_TEXT}}
.hl-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}
.hl-kpi{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:12px}
.hl-kpi-l{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute}}
.hl-kpi-v{font-size:22px;font-weight:800;line-height:1.15;margin-top:3px}
.hl-kpi-s{font-size:11px;color:${C.mute};margin-top:3px}
.hl-filters{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.hl-two{display:grid;grid-template-columns:minmax(0,430px) minmax(0,1fr);gap:20px;align-items:start}
.hl-heat-grid{display:grid;grid-template-columns:minmax(0,360px) minmax(0,1fr);gap:20px;align-items:start}
.hl-story{margin:0 0 12px;padding:10px 12px;border:1px solid rgba(29,78,216,0.18);border-radius:6px;background:${BLUE_TINT};font-size:13px;line-height:1.5;color:${C.ink}}
.hl-grid17{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));grid-template-rows:repeat(5,66px);gap:4px;width:100%;max-width:410px;margin:0 auto}
.hl-zbtn{border:1px solid ${C.lineStrong};border-radius:4px;padding:4px;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;font:inherit;color:${C.ink};text-align:center;min-height:44px}
.hl-zbtn.in{border-color:${C.ink};border-width:1.5px}
.hl-zbtn[aria-pressed=true]{outline:2px solid ${BLUE_ACCENT};outline-offset:-1px}
.hl-zbtn b{font-size:14px;font-weight:800;line-height:1.1}
.hl-zbtn span{font-size:10px;color:${C.mute};margin-top:2px;line-height:1.1}
.hl-zbtn small{font-size:9.5px;color:${C.faint};line-height:1.1}
.hl-grid9{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border:2px solid ${C.ink};border-radius:4px;overflow:hidden;max-width:340px;margin:0 auto}
.hl-s9{aspect-ratio:1/0.95;border:1px solid ${C.line};display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px;text-align:center}
.hl-s9 b{font-size:17px;font-weight:800;line-height:1.1}
.hl-s9 span{font-size:10.5px;color:${C.mute};margin-top:3px}
.hl-plate{text-align:center;font-size:11px;color:${C.mute};margin-top:8px;letter-spacing:.04em}
.hl-dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}
.hl-dl>div{border:1px solid ${C.line};border-radius:6px;padding:10px;background:${C.cream}}
.hl-dl dt{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:${C.mute}}
.hl-dl dd{margin:3px 0 0;font-size:18px;font-weight:800}
.hl-dl small{display:block;font-size:11px;color:${C.mute};font-weight:500;margin-top:2px}
.hl-lock{padding:24px 16px;text-align:center;border:1px solid ${C.line};border-radius:6px;background:${C.cream}}
.hl-lock p{margin:0 auto 14px;max-width:480px;font-size:13.5px;color:${C.body};line-height:1.5}
.hl-lock a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:6px;background:${BLUE_ACCENT};color:${C.card};font-size:13px;font-weight:800;text-decoration:none}
.hl-pos{color:${C.goodText};font-weight:800}.hl-neg{color:${C.badText};font-weight:800}
.hl-rings{display:grid;gap:12px}
.hl-ring-card{border:1px solid ${C.line};border-radius:6px;padding:12px;background:${C.card};display:grid;gap:8px}
.hl-ring-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:8px}
.hl-stack{display:flex;height:20px;border-radius:4px;overflow:hidden;background:${C.sand}}
.hl-stack>div{height:100%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;color:#fff;overflow:hidden;white-space:nowrap}
.hl-legend{display:flex;flex-wrap:wrap;gap:12px;font-size:11.5px;font-weight:600;color:${C.body};margin-top:6px}
.hl-legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;vertical-align:middle}
.lo-hkey{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:11px;font-weight:600;color:${C.mute}}
.lo-hkey i{flex:1;height:8px;border-radius:4px;display:block}
@media(max-width:1180px){.hl-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.hl-two,.hl-heat-grid{grid-template-columns:minmax(0,1fr)}}
@media(max-width:599px){.hl-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.hl-grid17{grid-template-rows:repeat(5,58px)}}
`

export default function HitterLocationBoard({
  data,
  name,
  isPro,
}: {
  data: HitterLocationPayload | null
  name: string
  isPro: boolean
}) {
  const [tab, setTab] = useState<Tab>('zone')
  const [hand, setHand] = useState<Hand>('all')
  const [pgroup, setPgroup] = useState<PGroup>('all')
  const [cnt, setCnt] = useState<Cnt>('all')
  const [metric, setMetric] = useState<ZMetric>('xwoba')
  const [heatLens, setHeatLens] = useState<HeatLens>('all')
  const [selected, setSelected] = useState<Zone17>('z5')
  const [swMetric, setSwMetric] = useState<SwingMetric>('batSpeed')

  const filtered = useMemo(() => {
    if (!data) return []
    return data.rows.filter(r => {
      if (hand !== 'all' && r.hand !== hand) return false
      if (pgroup === 'fb' && !FASTBALLS.has(r.pt)) return false
      if (pgroup === 'brk' && !BREAKING.has(r.pt)) return false
      if (pgroup === 'off' && !OFFSPEED.has(r.pt)) return false
      if (cnt === 'ahead' && !(r.balls > r.strikes)) return false
      if (cnt === 'even' && !(r.balls === r.strikes)) return false
      if (cnt === 'behind' && !(r.strikes > r.balls)) return false
      if (cnt === 'two' && r.strikes !== 2) return false
      return true
    })
  }, [data, hand, pgroup, cnt])

  const filteredPitches = useMemo(() => {
    if (!data?.pitches?.length) return []
    return data.pitches.filter(p => {
      if (hand !== 'all' && p.hand !== hand) return false
      if (pgroup === 'fb' && !FASTBALLS.has(p.t)) return false
      if (pgroup === 'brk' && !BREAKING.has(p.t)) return false
      if (pgroup === 'off' && !OFFSPEED.has(p.t)) return false
      if (cnt === 'ahead' && !(p.b > p.k)) return false
      if (cnt === 'even' && !(p.b === p.k)) return false
      if (cnt === 'behind' && !(p.k > p.b)) return false
      if (cnt === 'two' && p.k !== 2) return false
      return true
    })
  }, [data, hand, pgroup, cnt])

  const heatPoints = useMemo(() => {
    if (heatLens === 'all') return filteredPitches
    if (heatLens === 'swings') return filteredPitches.filter(p => SWING_DESCS.has(p.d))
    if (heatLens === 'whiffs') return filteredPitches.filter(p => WHIFF_DESCS.has(p.d))
    return filteredPitches.filter(p => p.d === 'hit_into_play' && p.ev != null && p.ev >= 95)
  }, [filteredPitches, heatLens])

  const { byZone, allIn, allOut, heart, edge, totalPitches } = useMemo(() => {
    const map = Object.fromEntries(ZONES17.map(z => [z, emptyZ()])) as Record<Zone17, ZAgg>
    const inZ = emptyZ(), outZ = emptyZ(), hZ = emptyZ(), eZ = emptyZ()
    let tot = 0
    for (const r of filtered) {
      const target = map[r.zone]
      if (!target) continue
      addRow(target, r)
      tot += r.n
      if (inStrikeZone(r.zone)) {
        addRow(inZ, r)
        if (r.zone === 'z5') addRow(hZ, r)
        else addRow(eZ, r)
      } else {
        addRow(outZ, r)
      }
    }
    return { byZone: map, allIn: inZ, allOut: outZ, heart: hZ, edge: eZ, totalPitches: tot }
  }, [filtered])

  const lgSummary = useMemo(() => {
    const empty = (): LeagueZone17Agg => ({ n: 0, swings: 0, whiffs: 0, called: 0, woba: 0, xwoba: 0, den: 0, bbe: 0, hard: 0, barrels: 0 })
    const inZ = empty(), outZ = empty(), edgeZ = empty()
    if (!data) return { inZ, outZ, heartZ: empty(), edgeZ }
    for (const z of ZONES17) {
      const row = data.leagueByZone[z]
      if (!row) continue
      if (inStrikeZone(z)) {
        addLg(inZ, row)
        if (EDGE_ZONES.includes(z)) addLg(edgeZ, row)
      } else {
        addLg(outZ, row)
      }
    }
    return { inZ, outZ, heartZ: data.leagueByZone.z5 ?? empty(), edgeZ }
  }, [data])

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!data || !totalPitches) return null
    const zSw = allIn.n ? allIn.swings / allIn.n : null
    const chPct = allOut.n ? allOut.swings / allOut.n : null
    const hXw = heart.den ? heart.xwoba / heart.den : null
    const eXw = edge.den ? edge.xwoba / edge.den : null
    const innerZones: { z: number; key: Zone17 }[] = [
      { z: 1, key: 'z1' }, { z: 2, key: 'z2' }, { z: 3, key: 'z3' },
      { z: 4, key: 'z4' }, { z: 5, key: 'z5' }, { z: 6, key: 'z6' },
      { z: 7, key: 'z7' }, { z: 8, key: 'z8' }, { z: 9, key: 'z9' },
    ]
    const xws = innerZones.map(x => (byZone[x.key].den >= 5 ? byZone[x.key].xwoba / byZone[x.key].den : 0))
    const maxXw = Math.max(0.45, ...xws)
    return {
      tabKey: 'location',
      tabLabel: 'Location Lab',
      headline: `${data.season} strike-zone damage map (xwOBA by zone), chase discipline, and ring splits.`,
      season: data.season,
      sampleNote: `${totalPitches.toLocaleString('en-US')} tracked pitches seen · Baseball Savant`,
      kpis: [
        { label: 'Zone Swing %', value: zSw != null ? `${Math.round(zSw * 100)}%` : '–', sub: `${allIn.n} in-zone pitches`, accent: 'blue' },
        { label: 'Chase %', value: chPct != null ? `${Math.round(chPct * 100)}%` : '–', sub: `${allOut.n} out-of-zone` },
        { label: 'Heart xwOBA', value: hXw != null ? hXw.toFixed(3).replace(/^0/, '') : '–', sub: `${heart.den} PA in heart`, accent: 'good' },
        { label: 'Edge xwOBA', value: eXw != null ? eXw.toFixed(3).replace(/^0/, '') : '–', sub: `${edge.den} PA on edge` },
      ],
      visual: {
        kind: 'zoneGrid',
        title: '9-Zone xwOBA damage map',
        subtitle: "Catcher's view · darker blue = higher hitter xwOBA in that zone",
        metricLabel: 'Plate discipline by zone ring',
        zones: innerZones.map(x => {
          const cell = byZone[x.key]
          const v = cell.den >= 5 ? cell.xwoba / cell.den : null
          return {
            zone: x.z,
            label: v != null ? v.toFixed(3).replace(/^0/, '') : `${cell.n}p`,
            intensity: v != null ? Math.min(1, v / maxXw) : 0.08,
            tone: 'blue',
          }
        }),
        ringBars: [
          { label: 'Heart (middle)', share: heart.n / totalPitches, detail: `${Math.round((100 * heart.n) / totalPitches)}% · ${hXw != null ? hXw.toFixed(3).replace(/^0/, '') : '–'} xwOBA`, color: '#1E3A8A' },
          { label: 'Edge / Shadow', share: edge.n / totalPitches, detail: `${Math.round((100 * edge.n) / totalPitches)}% · ${eXw != null ? eXw.toFixed(3).replace(/^0/, '') : '–'} xwOBA`, color: '#1D4ED8' },
          { label: 'Out of Zone', share: allOut.n / totalPitches, detail: `${Math.round((100 * allOut.n) / totalPitches)}% · ${chPct != null ? Math.round(chPct * 100) : 0}% chase`, color: '#0284C7' },
        ],
      },
      highlights: [
        { label: 'In-zone Whiff%', value: allIn.swings ? `${Math.round((100 * allIn.whiffs) / allIn.swings)}%` : '–', tone: 'blue' },
        { label: 'Out-of-zone Whiff%', value: allOut.swings ? `${Math.round((100 * allOut.whiffs) / allOut.swings)}%` : '–' },
        { label: 'Pitches seen', value: totalPitches.toLocaleString('en-US') },
      ],
    }
  }, [data, totalPitches, allIn, allOut, heart, edge, byZone])
  useTabShareCard(shareSpec)

  const chaseData = useMemo(() => {
    const ooz = filteredPitches
      .map(p => ({ p, m: missIn(p) }))
      .filter(({ m }) => m.d > 0)
    const bands = [
      { key: '0-2', label: 'Just off edge (0 to 2 in)', lo: 0, hi: 2 },
      { key: '2-5', label: 'Chase band (2 to 5 in)', lo: 2, hi: 5 },
      { key: '5-10', label: 'Expanded (5 to 10 in)', lo: 5, hi: 10 },
      { key: '10+', label: 'Waste (10+ in)', lo: 10, hi: 99 },
    ].map(b => {
      const items = ooz.filter(({ m }) => m.d > b.lo && m.d <= b.hi)
      const n = items.length
      let sw = 0, wh = 0, fl = 0, bip = 0, xw = 0, den = 0
      for (const { p } of items) {
        if (SWING_DESCS.has(p.d)) sw++
        if (WHIFF_DESCS.has(p.d)) wh++
        if (FOUL_DESCS.has(p.d)) fl++
        if (p.d === 'hit_into_play') bip++
        if (p.den > 0 && p.xw != null) { xw += p.xw; den += p.den }
      }
      return {
        ...b,
        n,
        share: ooz.length ? n / ooz.length : 0,
        chasePct: n ? sw / n : null,
        whiffOnSwing: sw ? wh / sw : null,
        foulOnSwing: sw ? fl / sw : null,
        bipOnSwing: sw ? bip / sw : null,
        xwoba: den >= 5 ? xw / den : null,
      }
    })
    return { ooz, bands }
  }, [filteredPitches])

  const ringStats = useMemo(() => {
    const tot = Math.max(1, filteredPitches.length)
    return AREA_META.map(meta => {
      const ps = filteredPitches.filter(p => areaOfPitch(p) === meta.key)
      const n = ps.length
      let ball = 0, cs = 0, foul = 0, whiff = 0, bip = 0, sw = 0, xw = 0, den = 0
      for (const p of ps) {
        if (SWING_DESCS.has(p.d)) sw++
        if (WHIFF_DESCS.has(p.d)) whiff++
        else if (FOUL_DESCS.has(p.d)) foul++
        else if (p.d === 'hit_into_play') bip++
        else if (p.d === 'called_strike') cs++
        else ball++
        if (p.den > 0 && p.xw != null) { xw += p.xw; den += p.den }
      }
      return {
        ...meta,
        n,
        share: n / tot,
        swingPct: n ? sw / n : null,
        whiffPct: sw >= 8 ? whiff / sw : null,
        xwoba: den >= 6 ? xw / den : null,
        den,
        ball,
        cs,
        foul,
        whiff,
        bip,
      }
    })
  }, [filteredPitches])

  if (!data || !data.rows.length) {
    return (
      <div className="ov-card" style={{ fontFamily: SANS }}>
        <p style={{ margin: 0, fontSize: 14, color: C.mute }}>No 17-zone location records stored for {name} yet.</p>
      </div>
    )
  }

  const sel = byZone[selected]
  const selLg = data.leagueByZone[selected]
  const totalCalled = allIn.called + allOut.called
  const lgTotalPitches = lgSummary.inZ.n + lgSummary.outZ.n
  const lgTotalCalled = lgSummary.inZ.called + lgSummary.outZ.called

  const avgH = mean(filteredPitches.map(p => p.h)) ?? 11.4
  const hBounds = zoneBounds(filteredPitches, avgH, { minX: 26, minDown: 26, minUp: 24, pad: 3.5, cap: 52 })

  const kpis = [
    {
      label: 'Zone Swing%',
      val: allIn.n >= 15 ? pc(allIn.swings / allIn.n, 1) : '–',
      sub: `MLB ${lgSummary.inZ.n ? pc(lgSummary.inZ.swings / lgSummary.inZ.n, 1) : '–'} (${allIn.n} pitches)`,
    },
    {
      label: 'Chase%',
      val: allOut.n >= 15 ? pc(allOut.swings / allOut.n, 1) : '–',
      sub: `MLB ${lgSummary.outZ.n ? pc(lgSummary.outZ.swings / lgSummary.outZ.n, 1) : '–'} (${allOut.n} out)`,
    },
    {
      label: 'Zone Whiff%',
      val: allIn.swings >= 10 ? pc(allIn.whiffs / allIn.swings, 1) : '–',
      sub: `MLB ${lgSummary.inZ.swings ? pc(lgSummary.inZ.whiffs / lgSummary.inZ.swings, 1) : '–'} (${allIn.swings} sw)`,
    },
    {
      label: 'Heart xwOBA',
      val: heart.den >= 8 ? f3(heart.xwoba / heart.den) : '–',
      sub: `MLB ${lgSummary.heartZ.den ? f3(lgSummary.heartZ.xwoba / lgSummary.heartZ.den) : '–'} (${heart.den} PA)`,
    },
    {
      label: 'Edge xwOBA',
      val: edge.den >= 10 ? f3(edge.xwoba / edge.den) : '–',
      sub: `MLB ${lgSummary.edgeZ.den ? f3(lgSummary.edgeZ.xwoba / lgSummary.edgeZ.den) : '–'} (${edge.den} PA)`,
    },
    {
      label: 'Called Strike%',
      val: totalPitches >= 20 ? pc(totalCalled / totalPitches, 1) : '–',
      sub: `MLB ${lgTotalPitches ? pc(lgTotalCalled / lgTotalPitches, 1) : '–'} (${totalPitches.toLocaleString()} p)`,
    },
  ]

  const swingCellVal = (c: SwingZoneCell): number | null => c[swMetric]
  const swingVals = (data.swingStudio ?? []).map(swingCellVal).filter((v): v is number => v != null)
  const swAvg = swingVals.length ? swingVals.reduce((a, b) => a + b, 0) / swingVals.length : null

  return (
    <div className="hl" style={{ fontFamily: SANS }}>
      <style>{CSS}</style>

      <div className="hl-tabs" role="tablist" aria-label="Location views">
        <button type="button" role="tab" aria-selected={tab === 'zone'} onClick={() => setTab('zone')}>
          Heatmap &amp; 17-Zone
        </button>
        <button type="button" role="tab" aria-selected={tab === 'chase'} onClick={() => setTab('chase')}>
          Out-of-Zone &amp; Chase
        </button>
        <button type="button" role="tab" aria-selected={tab === 'areas'} onClick={() => setTab('areas')}>
          Heart to Waste
        </button>
        <button type="button" role="tab" aria-selected={tab === 'swing'} onClick={() => setTab('swing')}>
          Swing Studio <small>PRO</small>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'abs'} onClick={() => setTab('abs')}>
          ABS Challenges {data.abs ? `(${data.abs.total})` : ''}
        </button>
      </div>

      {(tab === 'zone' || tab === 'chase' || tab === 'areas') && (
        <div className="hl-filters">
          <Seg label="Pitcher hand" value={hand} set={setHand} options={[['all', 'All'], ['R', 'vs RHP'], ['L', 'vs LHP']]} />
          <Seg label="Pitch group" value={pgroup} set={setPgroup} options={[['all', 'All pitches'], ['fb', 'Fastballs'], ['brk', 'Breaking'], ['off', 'Offspeed']]} />
          <Seg label="Count" value={cnt} set={setCnt} options={[['all', 'Every count'], ['ahead', 'Ahead'], ['even', 'Even'], ['behind', 'Behind'], ['two', '2-Strike']]} />
        </div>
      )}

      {tab === 'zone' && (
        <>
          <div className="hl-kpis">
            {kpis.map(k => (
              <div key={k.label} className="hl-kpi">
                <div className="hl-kpi-l">{k.label}</div>
                <div className="hl-kpi-v">{k.val}</div>
                <div className="hl-kpi-s">{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Standard Thermal Pitch-Density Heatmap (sized to 100% of pitches) */}
          {filteredPitches.length > 0 && (
            <section className="ov-card">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <div>
                  <h3 className="ov-h" style={{ margin: 0 }}>Where pitchers throw to him &amp; where he swings (catcher&apos;s view)</h3>
                  <p style={{ margin: '3px 0 0', fontSize: 12, color: C.mute }}>
                    Standard thermal density heatmap scaled to hold 100% of tracked pitches ({heatPoints.length.toLocaleString()} shown). Switch layers to compare where pitchers attack him vs where he swings, whiffs, and hits 95+ mph.
                  </p>
                </div>
                <Seg
                  label="Heatmap layer"
                  value={heatLens}
                  set={setHeatLens}
                  options={[['all', 'All seen'], ['swings', 'Swings'], ['whiffs', 'Whiffs'], ['hard', 'Hard 95+']]}
                />
              </div>

              <div className="hl-heat-grid">
                <div>
                  <svg viewBox={hBounds.viewBox} width="100%" style={{ maxWidth: 360, display: 'block', margin: '0 auto', background: C.cream, borderRadius: 6 }} role="img" aria-label="Pitch density heatmap in catcher view">
                    <Heat points={heatPoints} bounds={hBounds} />
                    <ZoneFrame h={avgH} bounds={hBounds} />
                  </svg>
                  <HeatKey />
                  <div className="hl-plate">3B side &lt;--- Home plate (catcher&apos;s view) ---&gt; 1B side</div>
                </div>

                <div style={{ display: 'grid', gap: 12 }}>
                  <p className="hl-story" style={{ margin: 0 }}>
                    <strong>Reading the attack plan:</strong>{' '}
                    {(() => {
                      const inShare = totalPitches ? Math.round((allIn.n / totalPitches) * 100) : 0
                      const hiZ = (byZone.z1.n + byZone.z2.n + byZone.z3.n + byZone.ut.n + byZone.u.n + byZone.uf.n)
                      const loZ = (byZone.z7.n + byZone.z8.n + byZone.z9.n + byZone.dt.n + byZone.d.n + byZone.df.n)
                      const lean = hiZ > loZ * 1.15 ? 'elevated up in the zone' : loZ > hiZ * 1.15 ? 'kept down at or below the knees' : 'spread evenly top-to-bottom'
                      return `Pitchers put ${inShare}% of pitches inside the strike zone against ${name} and keep the ball ${lean}. He swings at ${allIn.n >= 15 ? pc(allIn.swings / allIn.n, 0) : '–'} of strikes and chases ${allOut.n >= 15 ? pc(allOut.swings / allOut.n, 0) : '–'} outside.`
                    })()}
                  </p>
                  <div className="hl-dl" style={{ marginTop: 0 }}>
                    <div>
                      <dt>All pitches in filter</dt>
                      <dd>{filteredPitches.length.toLocaleString()}</dd>
                      <small>{Math.round((filteredPitches.filter(p => Math.abs(p.x) <= HALF_W && Math.abs(p.v) <= p.h).length / Math.max(1, filteredPitches.length)) * 100)}% inside rulebook zone</small>
                    </div>
                    <div>
                      <dt>Tracked swings</dt>
                      <dd>{filteredPitches.filter(p => SWING_DESCS.has(p.d)).length.toLocaleString()}</dd>
                      <small>{pc(filteredPitches.filter(p => SWING_DESCS.has(p.d)).length / Math.max(1, filteredPitches.length), 1)} overall swing rate</small>
                    </div>
                    <div>
                      <dt>Whiffs</dt>
                      <dd>{filteredPitches.filter(p => WHIFF_DESCS.has(p.d)).length.toLocaleString()}</dd>
                      <small>{pc(filteredPitches.filter(p => WHIFF_DESCS.has(p.d)).length / Math.max(1, filteredPitches.filter(p => SWING_DESCS.has(p.d)).length), 1)} whiff per swing</small>
                    </div>
                    <div>
                      <dt>Hard-hit balls (95+)</dt>
                      <dd>{filteredPitches.filter(p => p.d === 'hit_into_play' && p.ev != null && p.ev >= 95).length.toLocaleString()}</dd>
                      <small>Out of {filteredPitches.filter(p => p.d === 'hit_into_play' && p.ev != null).length} tracked BIP</small>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 17-Zone Damage & Discipline Map */}
          <section className="ov-card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div>
                <h3 className="ov-h" style={{ margin: 0 }}>17-Zone damage &amp; swing decisions vs MLB</h3>
                <p style={{ margin: '3px 0 0', fontSize: 12, color: C.mute }}>
                  Warm shading marks hitter advantage vs MLB zone average; cool blue marks pitcher advantage. Tap any box to inspect.
                </p>
              </div>
              <Seg
                label="Zone metric"
                value={metric}
                set={setMetric}
                options={[['xwoba', 'xwOBA'], ['swing', 'Swing%'], ['whiff', 'Whiff%'], ['hard', 'Hard-Hit%'], ['barrel', 'Barrel%'], ['n', 'Pitches']]}
              />
            </div>

            <div className="hl-two">
              <div>
                <div className="hl-grid17" role="group" aria-label="17-zone strike zone map">
                  {ZONES17.map(z => {
                    const pos = LAYOUT[z]
                    const a = byZone[z]
                    const lg = data.leagueByZone[z]
                    const cur = metricVal(a, metric)
                    const base = metricVal(lg, metric)
                    const thin = cur.n < cur.min
                    const inside = inStrikeZone(z)
                    const delta = !thin && cur.v != null && base.v != null ? cur.v - base.v : null
                    return (
                      <button
                        key={z}
                        type="button"
                        aria-pressed={selected === z}
                        onClick={() => setSelected(z)}
                        className={`hl-zbtn${inside ? ' in' : ''}`}
                        style={{
                          gridColumn: `${pos.c + 1} / span ${pos.w}`,
                          gridRow: `${pos.r + 1} / span ${pos.h}`,
                          background: cellTone(metric, cur.v, base.v, thin, inside),
                        }}
                      >
                        <b>{thin && metric !== 'n' ? '–' : fmtMetric(metric, cur.v)}</b>
                        {delta != null && metric !== 'n' && <span>{fmtDelta(metric, delta)}</span>}
                        <small>{a.n} p</small>
                      </button>
                    )
                  })}
                </div>
                <div className="hl-plate">3B side &lt;--- Home plate (catcher&apos;s view) ---&gt; 1B side</div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderBottom: `1px solid ${C.line}`, paddingBottom: 8 }}>
                  <h4 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>{ZONE_LABELS[selected]}</h4>
                  <span style={{ fontSize: 12, color: C.mute }}>{sel.n.toLocaleString()} pitches ({totalPitches ? pc(sel.n / totalPitches, 1) : '–'})</span>
                </div>

                <dl className="hl-dl">
                  <div>
                    <dt>xwOBA vs MLB</dt>
                    <dd>{sel.den >= 8 ? f3(sel.xwoba / sel.den) : '–'}</dd>
                    <small>MLB {selLg.den ? f3(selLg.xwoba / selLg.den) : '–'} | {sel.den} PA</small>
                  </div>
                  <div>
                    <dt>Actual wOBA (Luck gap)</dt>
                    <dd>{sel.den >= 8 ? f3(sel.woba / sel.den) : '–'}</dd>
                    <small>
                      {sel.den >= 8 ? `wOBA - xwOBA: ${fmtDelta('xwoba', (sel.woba - sel.xwoba) / sel.den)}` : 'Min 8 PA'}
                    </small>
                  </div>
                  <div>
                    <dt>{inStrikeZone(selected) ? 'Swing%' : 'Chase%'}</dt>
                    <dd>{sel.n >= 10 ? pc(sel.swings / sel.n, 1) : '–'}</dd>
                    <small>MLB {selLg.n ? pc(selLg.swings / selLg.n, 1) : '–'} | {sel.swings} swings</small>
                  </div>
                  <div>
                    <dt>Whiff%</dt>
                    <dd>{sel.swings >= 8 ? pc(sel.whiffs / sel.swings, 1) : '–'}</dd>
                    <small>MLB {selLg.swings ? pc(selLg.whiffs / selLg.swings, 1) : '–'} | {sel.whiffs} whiffs</small>
                  </div>
                  <div>
                    <dt>Hard-Hit% / Avg EV</dt>
                    <dd>{sel.bbe >= 6 ? pc(sel.hard / sel.bbe, 1) : '–'}</dd>
                    <small>
                      {sel.bbe >= 6 ? `${f1(sel.evSum / sel.bbe)} mph avg EV | ${sel.bbe} BIP` : `${sel.bbe} BIP (min 6)`}
                    </small>
                  </div>
                  <div>
                    <dt>Barrel% / Ground-ball%</dt>
                    <dd>{sel.bbe >= 6 ? pc(sel.barrels / sel.bbe, 1) : '–'}</dd>
                    <small>
                      {sel.bbe >= 6 ? `GB% ${pc(sel.gb / sel.bbe, 0)} | MLB Brl ${selLg.bbe ? pc(selLg.barrels / selLg.bbe, 1) : '–'}` : 'Min 6 BIP'}
                    </small>
                  </div>
                </dl>
              </div>
            </div>
          </section>
        </>
      )}

      {tab === 'chase' && (
        <section className="ov-card">
          <h3 className="ov-h" style={{ marginTop: 0 }}>Out-of-zone discipline &amp; chase map</h3>
          <p style={{ margin: '-4px 0 12px', fontSize: 12.5, color: C.mute }}>
            Every pitch thrown outside the rulebook strike zone, plotted by how many inches off the edge it landed and what {name} did with it.
          </p>

          {chaseData.ooz.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: C.mute }}>No out-of-zone pitches match this filter.</p>
          ) : (
            <>
              {(() => {
                const totalOoz = chaseData.ooz.length
                const chases = chaseData.ooz.filter(({ p }) => SWING_DESCS.has(p.d)).length
                const chaseWhiffs = chaseData.ooz.filter(({ p }) => WHIFF_DESCS.has(p.d)).length
                const band25 = chaseData.bands.find(b => b.key === '2-5')
                return (
                  <p className="hl-story">
                    <strong>Chase discipline summary:</strong> Out of {totalOoz.toLocaleString()} pitches outside the zone, {name} chases <b>{pc(chases / totalOoz, 1)}</b> ({chases} swings) and takes <b>{pc(1 - chases / totalOoz, 1)}</b> for balls.
                    {band25 && band25.n >= 10 ? ` In the toughest 2 to 5 in chase band, he swings at ${pc(band25.chasePct, 0)} of pitches` : ''}
                    {chases >= 10 ? `, with ${pc(chaseWhiffs / chases, 0)} of his chases ending in whiffs.` : '.'}
                  </p>
                )
              })()}

              <div className="hl-two">
                <div>
                  {(() => {
                    const oozPts = chaseData.ooz.map(({ p }) => p)
                    const cBounds = zoneBounds(oozPts, avgH, { minX: 26, minDown: 26, minUp: 24, pad: 4, cap: 54 })
                    const spanX = cBounds.x1 - cBounds.x0
                    const dotR = oozPts.length > 600 ? spanX * 0.011 : spanX * 0.0135
                    return (
                      <svg viewBox={cBounds.viewBox} width="100%" style={{ maxWidth: 360, display: 'block', margin: '0 auto', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }} role="img" aria-label="Out-of-zone chase map in catcher view">
                        {/* Exact mathematical distance contours around the strike zone (+2", +5", +10") */}
                        {[10, 5, 2].map(r => (
                          <g key={r} pointerEvents="none">
                            <rect
                              x={-(HALF_W + r)}
                              y={-(avgH + r)}
                              width={2 * (HALF_W + r)}
                              height={2 * (avgH + r)}
                              rx={r}
                              ry={r}
                              fill="none"
                              stroke={r === 5 ? BLUE_ACCENT : C.lineStrong}
                              strokeWidth={r === 5 ? 0.55 : 0.4}
                              strokeDasharray={r === 5 ? '1.8 1.2' : '1.4 1.2'}
                            />
                            <text x={HALF_W + r - 0.8} y={-(avgH + r) + 2.4} textAnchor="end" fontSize={2.3} fontWeight={700} fill={r === 5 ? BLUE_TEXT : C.mute}>
                              +{r}&quot;
                            </text>
                          </g>
                        ))}
                        {/* Strike zone frame + home plate (in-zone pitches excluded so only misses show) */}
                        <rect x={-HALF_W} y={-avgH} width={2 * HALF_W} height={2 * avgH} fill="#FFFFFF" fillOpacity={0.85} stroke={C.ink} strokeWidth={0.85} />
                        <text x={0} y={0.8} textAnchor="middle" fontSize={2.4} fontWeight={700} fill={C.faint}>
                          STRIKE ZONE
                        </text>
                        <path
                          d={`M${-8.5} ${avgH + 7}H8.5V${avgH + 9.5}L0 ${avgH + 12.5}L-8.5 ${avgH + 9.5}Z`}
                          stroke={C.lineStrong}
                          strokeWidth={0.65}
                          fill={C.card}
                        />
                        {chaseData.ooz.map(({ p, m }, i) => {
                          const isWh = WHIFF_DESCS.has(p.d)
                          const isFl = FOUL_DESCS.has(p.d)
                          const isBip = p.d === 'hit_into_play'
                          const col = isWh ? '#1E3A8A' : isBip ? '#1D9E75' : isFl ? '#0284C7' : '#CBD5E1'
                          return (
                            <circle
                              key={i}
                              cx={p.x}
                              cy={-p.v}
                              r={isWh || isBip ? dotR * 1.25 : dotR}
                              fill={col}
                              fillOpacity={isWh || isBip ? 0.9 : isFl ? 0.72 : 0.48}
                            >
                              <title>{`${data.pitchNames[p.t] ?? p.t} · ${m.d.toFixed(1)}" off zone · ${p.d.replace(/_/g, ' ')}`}</title>
                            </circle>
                          )
                        })}
                      </svg>
                    )
                  })()}
                  <div className="hl-plate">3B side &lt;--- Home plate (catcher&apos;s view) ---&gt; 1B side</div>
                  <div className="hl-legend" style={{ justifyContent: 'center' }}>
                    <span><i style={{ background: '#1E3A8A' }} />Chase whiff</span>
                    <span><i style={{ background: '#0284C7' }} />Chase foul</span>
                    <span><i style={{ background: '#1D9E75' }} />Chase in play</span>
                    <span><i style={{ background: '#CBD5E1' }} />Taken (ball)</span>
                  </div>
                </div>

                <div className="ov-scroll">
                  <table className="ov-tbl">
                    <thead>
                      <tr>
                        <th>Distance off zone</th>
                        <th>Pitches</th>
                        <th>Share</th>
                        <th>Chase%</th>
                        <th>Whiff / Sw</th>
                        <th>In Play / Sw</th>
                        <th>xwOBA</th>
                      </tr>
                    </thead>
                    <tbody>
                      {chaseData.bands.map(b => (
                        <tr key={b.key}>
                          <th>{b.label}</th>
                          <td>{b.n}</td>
                          <td>{pc(b.share, 0)}</td>
                          <td style={{ fontWeight: 800, color: (b.chasePct ?? 0) >= 0.35 ? BLUE_TEXT : C.ink }}>{pc(b.chasePct, 1)}</td>
                          <td>{pc(b.whiffOnSwing, 0)}</td>
                          <td>{pc(b.bipOnSwing, 0)}</td>
                          <td>{f3(b.xwoba)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {tab === 'areas' && (
        <section className="ov-card">
          <h3 className="ov-h" style={{ marginTop: 0 }}>Heart to waste: how he handles each ring</h3>
          <p style={{ margin: '-4px 0 12px', fontSize: 12.5, color: C.mute }}>
            Breaks every pitch seen into four concentric rings from the middle of the plate out to waste pitches, showing what actually happens in each ring.
          </p>

          {(() => {
            const hRing = ringStats.find(r => r.key === 'heart')
            const cRing = ringStats.find(r => r.key === 'chase')
            return hRing && cRing ? (
              <p className="hl-story">
                <strong>Zone-ring story:</strong> {name} sees <b>{pc(hRing.share, 0)}</b> of his pitches over the heart of the plate, swinging at <b>{pc(hRing.swingPct, 0)}</b> for a <b>{f3(hRing.xwoba)} xwOBA</b>. Out in the chase ring (2 to 6 in off the plate), he swings at <b>{pc(cRing.swingPct, 0)}</b> ({cRing.n} pitches).
              </p>
            ) : null
          })()}

          <div className="hl-rings">
            {ringStats.map(r => {
              const segs = [
                { k: 'ball', label: 'Ball', n: r.ball, bg: '#CBD5E1', fg: C.ink },
                { k: 'cs', label: 'Called K', n: r.cs, bg: '#64748B', fg: '#fff' },
                { k: 'foul', label: 'Foul', n: r.foul, bg: '#0284C7', fg: '#fff' },
                { k: 'whiff', label: 'Whiff', n: r.whiff, bg: '#1E3A8A', fg: '#fff' },
                { k: 'bip', label: 'In play', n: r.bip, bg: '#1D9E75', fg: '#fff' },
              ]
              return (
                <div key={r.key} className="hl-ring-card">
                  <div className="hl-ring-top">
                    <div>
                      <strong style={{ fontSize: 14.5 }}>{r.label}</strong>
                      <span style={{ marginLeft: 8, fontSize: 12, color: C.mute }}>
                        {r.n.toLocaleString()} pitches ({pc(r.share, 0)} of total)
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: C.body }}>
                      Swing {pc(r.swingPct, 0)} · Whiff {pc(r.whiffPct, 0)} · xwOBA <strong style={{ color: BLUE_TEXT }}>{f3(r.xwoba)}</strong>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: 12, color: C.mute }}>{r.meaning}</p>
                  <div className="hl-stack">
                    {segs.map(s => {
                      const pct = r.n ? (s.n / r.n) * 100 : 0
                      if (pct <= 0) return null
                      return (
                        <div
                          key={s.k}
                          style={{ width: `${pct}%`, background: s.bg, color: s.fg }}
                          title={`${s.label}: ${s.n} (${Math.round(pct)}%)`}
                        >
                          {pct >= 11 ? `${Math.round(pct)}%` : ''}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="hl-legend" style={{ marginTop: 12 }}>
            <span><i style={{ background: '#CBD5E1' }} />Ball / Take</span>
            <span><i style={{ background: '#64748B' }} />Called strike</span>
            <span><i style={{ background: '#0284C7' }} />Foul</span>
            <span><i style={{ background: '#1E3A8A' }} />Whiff</span>
            <span><i style={{ background: '#1D9E75' }} />In play</span>
          </div>
        </section>
      )}

      {tab === 'swing' && (
        <section className="ov-card">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <div>
              <h3 className="ov-h" style={{ margin: 0 }}>Swing Studio: mechanics by pitch location</h3>
              <p style={{ margin: '3px 0 0', fontSize: 12, color: C.mute }}>
                How bat speed, attack angle, swing length, and exit velocity shift across the 9-zone strike box ({data.season}).
              </p>
            </div>
            {isPro && (
              <Seg
                label="Swing measure"
                value={swMetric}
                set={setSwMetric}
                options={[['batSpeed', 'Bat speed'], ['attackAngle', 'Attack angle'], ['swingLength', 'Swing length'], ['exitVelo', 'Exit velo']]}
              />
            )}
          </div>

          {!isPro ? (
            <div className="hl-lock">
              <p>Unlock Swing Studio to map {name}&apos;s bat speed, attack angle, swing length, and exit velocity across all nine strike-zone boxes.</p>
              <Link href="/pricing">See Pro</Link>
            </div>
          ) : !data.swingStudio ? (
            <p style={{ margin: 0, fontSize: 13, color: C.mute }}>No matched bat-tracking swings in the strike zone for {data.season} yet.</p>
          ) : (
            <div className="hl-two">
              <div>
                <div className="hl-grid9">
                  {data.swingStudio.map(cell => {
                    const v = swingCellVal(cell)
                    const diff = v != null && swAvg != null ? v - swAvg : 0
                    const bg =
                      v == null
                        ? C.cream
                        : diff >= (swMetric === 'swingLength' ? 0.25 : 1.5)
                        ? '#DBEAFE'
                        : diff <= -(swMetric === 'swingLength' ? 0.25 : 1.5)
                        ? '#F1F5F9'
                        : C.card
                    const unit = swMetric === 'attackAngle' ? '°' : swMetric === 'swingLength' ? ' ft' : ' mph'
                    return (
                      <div key={cell.zone} className="hl-s9" style={{ background: bg }}>
                        <b>{v == null ? '–' : `${v.toFixed(1)}${unit}`}</b>
                        <span>{cell.n} swings</span>
                      </div>
                    )
                  })}
                </div>
                <div className="hl-plate">Zone 1 (High 3B) to Zone 9 (Low 1B) | Min 3 swings per box</div>
              </div>

              <div className="ov-scroll">
                <table className="ov-tbl">
                  <thead>
                    <tr>
                      <th>Strike-zone row</th>
                      <th>Swings</th>
                      <th>Bat speed</th>
                      <th>Attack angle</th>
                      <th>Swing length</th>
                      <th>Exit velo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { label: 'Top third (High)', zones: [1, 2, 3] },
                      { label: 'Middle third', zones: [4, 5, 6] },
                      { label: 'Bottom third (Low)', zones: [7, 8, 9] },
                    ].map(row => {
                      const cs = data.swingStudio!.filter(c => row.zones.includes(c.zone) && c.n >= 3)
                      const tot = cs.reduce((s, c) => s + c.n, 0)
                      const wAvg = (fn: (c: SwingZoneCell) => number | null) => {
                        let s = 0, w = 0
                        for (const c of cs) {
                          const x = fn(c)
                          if (x != null) { s += x * c.n; w += c.n }
                        }
                        return w ? s / w : null
                      }
                      const bs = wAvg(c => c.batSpeed), aa = wAvg(c => c.attackAngle), sl = wAvg(c => c.swingLength), ev = wAvg(c => c.exitVelo)
                      return (
                        <tr key={row.label}>
                          <th>{row.label}</th>
                          <td>{tot}</td>
                          <td>{bs != null ? `${bs.toFixed(1)} mph` : '–'}</td>
                          <td>{aa != null ? `${aa.toFixed(1)}°` : '–'}</td>
                          <td>{sl != null ? `${sl.toFixed(2)} ft` : '–'}</td>
                          <td>{ev != null ? `${ev.toFixed(1)} mph` : '–'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === 'abs' && (
        <section className="ov-card">
          <h3 className="ov-h" style={{ marginTop: 0 }}>Called strikes &amp; ABS challenges ({data.season})</h3>
          {!data.abs ? (
            <p style={{ margin: 0, fontSize: 13, color: C.mute }}>No ABS challenge records logged for {name} in {data.season}.</p>
          ) : (
            <>
              <div className="hl-kpis" style={{ marginBottom: 16 }}>
                <div className="hl-kpi">
                  <div className="hl-kpi-l">Total Challenges</div>
                  <div className="hl-kpi-v">{data.abs.total}</div>
                  <div className="hl-kpi-s">Involving {name}</div>
                </div>
                <div className="hl-kpi">
                  <div className="hl-kpi-l">Overturned</div>
                  <div className="hl-kpi-v">{data.abs.overturned}</div>
                  <div className="hl-kpi-s">{pc(data.abs.overturned / data.abs.total, 0)} overturn rate</div>
                </div>
                <div className="hl-kpi">
                  <div className="hl-kpi-l">Batter Challenged</div>
                  <div className="hl-kpi-v">{data.abs.byBatterOverturned}/{data.abs.byBatter}</div>
                  <div className="hl-kpi-s">{data.abs.byBatter ? pc(data.abs.byBatterOverturned / data.abs.byBatter, 0) : '–'} won</div>
                </div>
                <div className="hl-kpi">
                  <div className="hl-kpi-l">Defense Challenged</div>
                  <div className="hl-kpi-v">{data.abs.byDefenseOverturned}/{data.abs.byDefense}</div>
                  <div className="hl-kpi-s">{data.abs.byDefense ? pc(data.abs.byDefenseOverturned / data.abs.byDefense, 0) : '–'} overturned</div>
                </div>
                <div className="hl-kpi">
                  <div className="hl-kpi-l">Avg Edge Dist</div>
                  <div className="hl-kpi-v">{data.abs.avgEdgeIn != null ? `${data.abs.avgEdgeIn.toFixed(2)}"` : '–'}</div>
                  <div className="hl-kpi-s">Distance from zone edge</div>
                </div>
              </div>

              <div className="ov-scroll">
                <table className="ov-tbl">
                  <thead>
                    <tr>
                      <th>Game PK</th>
                      <th>Challenger</th>
                      <th>Outcome</th>
                      <th>Final Call</th>
                      <th>Edge Distance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.abs.recent.map((c, idx) => (
                      <tr key={`${c.gamePk}-${idx}`}>
                        <th>{c.gamePk}</th>
                        <td>{c.role || 'Unknown'}</td>
                        <td className={c.overturned ? 'hl-pos' : ''}>{c.overturned ? 'Overturned' : 'Call stood'}</td>
                        <td>{c.finalStrike ? 'Strike' : 'Ball'}</td>
                        <td>{c.edgeIn != null ? `${c.edgeIn >= 0 ? '+' : ''}${c.edgeIn.toFixed(2)}"` : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      <p style={{ margin: 0, fontSize: 11, color: C.faint, lineHeight: 1.5 }}>
        {data.season} MLB regular season. Thermal heatmap is scaled to hold 100% of filtered pitches; 17-zone splits compare against MLB baselines (league_zone17).
      </p>
    </div>
  )
}
