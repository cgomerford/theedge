'use client'

// src/components/lab-profile/PitcherSequenceStudio.tsx
//
// Upgraded Pitching Lab Sequencing Studio (editorial styling matching OverviewBoard):
//   1. Count & Zone Ambush ("Did hitters look zones and counts on him?")
//      - Hairline KPI strip + 3-column scouting verdict + Top Count x Zone Hotspots
//      - Interactive All 12 Counts matrix linked to 17-Zone Grid & Pitch Plot + Heat
//      - By Base Situation (SVG diamonds) + Top 2-Pitch Sequences ("Thrown Off")
//   2. Game-by-Game Log ("Game-by-game list of counts and base situations")
//      - Interactive Game-by-Game Ambush Timeline SVG (early swing% & hitter-count damage over time)
//      - Outing summary table with per-game Looked/Hit Spot, Top Sequence, and 1-click PDF export
//      - Interactive Count x Base Situation Cross-Matrix (tap any cell to filter PAs & pitches)
//      - At-Bat Sequence cards ("off [Prev]" + 17-zone + base diamond + video) & Pitch-by-Pitch table
//   3. Call an At-Bat (existing league-wide sequence simulator via SequenceBoard)

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { C, SANS } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { INNER, zoneName, zoneOf, type Zone17 } from '@/lib/pitching-lab/zones17'
import {
  downloadGameSequencingPdf,
  downloadSeasonSequencingPdf,
  downloadSeasonSummaryOnlyPdf,
} from '@/lib/lab-profile/pitcher-game-pdf'
import type { PitcherSequenceData, SeqGameBox, SeqPitchRow } from '@/lib/lab-profile/pitcher-sequencing'
import PitcherZoneMap, { computePitchCluster } from './PitcherZoneMap'
import SequenceBoard from './SequenceBoard'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

type MainTab = 'ambush' | 'games' | 'simulator'
type HandFilter = 'all' | 'R' | 'L'
type BaseFilter = 'all' | 'empty' | 'on' | 'risp' | 'first' | '23' | 'loaded'
type TtoFilter = 'all' | '1' | '2' | '3'
type CountFilter = 'all' | '0-0' | 'ahead' | 'behind' | '2k' | '3b' | '1-0' | '2-0' | '3-0' | '0-1' | '1-1' | '2-1' | '3-1' | '0-2' | '1-2' | '2-2' | '3-2'

const ALL_COUNTS = ['0-0', '1-0', '2-0', '3-0', '0-1', '1-1', '2-1', '3-1', '0-2', '1-2', '2-2', '3-2'] as const
const HITTER_COUNTS = new Set(['1-0', '2-0', '3-0', '2-1', '3-1'])
const AHEAD_COUNTS = new Set(['0-1', '0-2', '1-2'])

// MLB Statcast swing-rate baselines by count (2024-2026 regular seasons)
const MLB_SWING_BY_COUNT: Record<string, number> = {
  '0-0': 0.29,
  '1-0': 0.43,
  '2-0': 0.47,
  '3-0': 0.10,
  '0-1': 0.47,
  '1-1': 0.51,
  '2-1': 0.55,
  '3-1': 0.55,
  '0-2': 0.53,
  '1-2': 0.57,
  '2-2': 0.61,
  '3-2': 0.67,
}
const MLB_XWOBA = 0.315
const MLB_TOP_PITCH = 0.54

const SWING_DESC = new Set([
  'swinging_strike',
  'swinging_strike_blocked',
  'foul',
  'foul_tip',
  'hit_into_play',
  'foul_bunt',
  'missed_bunt',
])
const WHIFF_DESC = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip'])
const STRIKE_DESC = new Set([
  'called_strike',
  'swinging_strike',
  'swinging_strike_blocked',
  'foul',
  'foul_tip',
  'hit_into_play',
  'foul_bunt',
  'missed_bunt',
])

const isSwing = (d: string) => SWING_DESC.has(d)
const isWhiff = (d: string) => WHIFF_DESC.has(d)
const isStrike = (d: string) => STRIKE_DESC.has(d)
const isInZone = (z: number | null) => z != null && z >= 1 && z <= 9
const isBip = (d: string) => d === 'hit_into_play'
const countKey = (p: { b: number; k: number }) => `${p.b}-${p.k}`

function locBucket(p: SeqPitchRow, throws: 'L' | 'R'): 'Up' | 'Down' | 'Arm' | 'Glove' | 'Heart' | null {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.pz)) return null
  if (p.pz > 2.833) return 'Up'
  if (p.pz < 2.167) return 'Down'
  const armX = throws === 'R' ? -p.x : p.x
  if (armX > 0.277) return 'Arm'
  if (armX < -0.277) return 'Glove'
  return 'Heart'
}

function shortZoneLabel(p: SeqPitchRow, throws: 'L' | 'R'): string {
  const z17 = zoneOf(p.x, p.pz)
  if (!z17) return '-'
  return zoneName(z17, throws, p.s)
    .replace(' (outside)', ' (out)')
    .replace('Heart of the zone', 'Heart')
    .replace('Off the plate, ', 'Off ')
    .replace('Above the zone', 'Above zone')
    .replace('Below the zone', 'Below zone')
    .replace('Middle height, ', 'Mid, ')
}

function matchesBase(ob: number, f: BaseFilter): boolean {
  if (f === 'all') return true
  if (f === 'empty') return ob === 0
  if (f === 'on') return ob > 0
  if (f === 'risp') return (ob & 6) !== 0
  if (f === 'first') return ob === 1
  if (f === '23') return ob === 2 || ob === 4 || ob === 6
  if (f === 'loaded') return ob === 7
  return true
}

function matchesCount(b: number, k: number, f: CountFilter): boolean {
  if (f === 'all') return true
  const ck = `${b}-${k}`
  if (f === 'ahead') return AHEAD_COUNTS.has(ck)
  if (f === 'behind') return HITTER_COUNTS.has(ck)
  if (f === '2k') return k === 2
  if (f === '3b') return b === 3
  return ck === f
}

function baseLabel(ob: number): string {
  if (ob === 0) return 'Empty'
  if (ob === 7) return 'Loaded'
  const parts: string[] = []
  if (ob & 1) parts.push('1B')
  if (ob & 2) parts.push('2B')
  if (ob & 4) parts.push('3B')
  return parts.join(' & ')
}

function fmtIp(outs: number | null): string {
  if (outs == null) return '-'
  return `${Math.floor(outs / 3)}.${outs % 3}`
}

const f3 = (v: number | null) => (v == null ? '-' : v.toFixed(3).replace(/^0/, ''))
const f1 = (v: number | null) => (v == null ? '-' : v.toFixed(1))
const pc = (v: number | null, d = 0) => (v == null ? '-' : `${(v * 100).toFixed(d)}%`)

function prettyDesc(d: string): string {
  if (d === 'called_strike') return 'Called Str'
  if (d === 'swinging_strike' || d === 'swinging_strike_blocked') return 'Swing & Whiff'
  if (d === 'foul_tip' || d === 'bunt_foul_tip') return 'Foul Tip'
  if (d === 'hit_into_play') return 'In Play'
  if (d === 'blocked_ball') return 'Blocked Ball'
  return d.replace(/_/g, ' ').replace(/\b\w/g, m => m.toUpperCase())
}

function prettyRes(r: string): string {
  if (!r) return ''
  return r.replace(/_/g, ' ').replace(/\b\w/g, m => m.toUpperCase())
}

function formatPitchOutcome(p: SeqPitchRow): string {
  if (p.res === 'strikeout' || p.res === 'strikeout_double_play') {
    if (WHIFF_DESC.has(p.desc)) return 'K (Whiff)'
    if (p.desc === 'called_strike') return 'K (Looking)'
    if (p.desc === 'foul_tip' || p.desc === 'bunt_foul_tip') return 'K (Foul Tip)'
    return 'Strikeout'
  }
  return p.res ? prettyRes(p.res) : prettyDesc(p.desc)
}

/** Crisp inline SVG base-state diamond (1B right, 2B top, 3B left). */
function BaseDiamond({ ob, size = 18 }: { ob: number; size?: number }) {
  const f1b = (ob & 1) !== 0
  const f2b = (ob & 2) !== 0
  const f3b = (ob & 4) !== 0
  const fill = (on: boolean) => (on ? C.orange : '#EFECE5')
  const stroke = (on: boolean) => (on ? C.orangeText : '#B7AFA3')
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-label={`Bases: ${baseLabel(ob)}`}
      style={{ flexShrink: 0, display: 'inline-block', verticalAlign: 'middle' }}
    >
      <polygon points="12,2 16,6 12,10 8,6" fill={fill(f2b)} stroke={stroke(f2b)} strokeWidth="1.2" />
      <polygon points="6,8 10,12 6,16 2,12" fill={fill(f3b)} stroke={stroke(f3b)} strokeWidth="1.2" />
      <polygon points="18,8 22,12 18,16 14,12" fill={fill(f1b)} stroke={stroke(f1b)} strokeWidth="1.2" />
    </svg>
  )
}

const NON_PA_EVENTS = new Set([
  'caught_stealing_2b', 'caught_stealing_3b', 'caught_stealing_home',
  'pickoff_1b', 'pickoff_2b', 'pickoff_3b', 'pickoff_caught_stealing_2b', 'pickoff_caught_stealing_3b', 'pickoff_caught_stealing_home',
  'stolen_base_2b', 'stolen_base_3b', 'stolen_base_home', 'other_out',
  'wild_pitch', 'passed_ball', 'balk', 'game_advisory', 'ejection', 'runner_double_play',
])

type SliceAgg = {
  n: number
  swings: number
  whiffs: number
  inZone: number
  zSwings: number
  outZone: number
  oSwings: number
  bip: number
  evSum: number
  evN: number
  hard: number
  brl: number
  ab: number
  hits: number
  tb: number
  bb: number
  hbp: number
  sf: number
  wobaSum: number
  xwobaSum: number
  den: number
  bsSum: number
  bsN: number
  cySum: number
  cyN: number
  byType: Map<string, number>
}

function emptyAgg(): SliceAgg {
  return {
    n: 0,
    swings: 0,
    whiffs: 0,
    inZone: 0,
    zSwings: 0,
    outZone: 0,
    oSwings: 0,
    bip: 0,
    evSum: 0,
    evN: 0,
    hard: 0,
    brl: 0,
    ab: 0,
    hits: 0,
    tb: 0,
    bb: 0,
    hbp: 0,
    sf: 0,
    wobaSum: 0,
    xwobaSum: 0,
    den: 0,
    bsSum: 0,
    bsN: 0,
    cySum: 0,
    cyN: 0,
    byType: new Map(),
  }
}

function pushAgg(a: SliceAgg, p: SeqPitchRow) {
  a.n++
  a.byType.set(p.t, (a.byType.get(p.t) ?? 0) + 1)
  const sw = isSwing(p.desc)
  const iz = isInZone(p.z)
  if (sw) a.swings++
  if (isWhiff(p.desc)) a.whiffs++
  if (iz) {
    a.inZone++
    if (sw) a.zSwings++
  } else if (p.z != null) {
    a.outZone++
    if (sw) a.oSwings++
  }
  if (isBip(p.desc)) {
    a.bip++
    if (p.ev != null) {
      a.evSum += p.ev
      a.evN++
      if (p.ev >= 95) a.hard++
    }
    if (p.brl) a.brl++
  }
  if (p.den > 0) {
    a.den += p.den
    if (p.woba != null) a.wobaSum += p.woba * p.den
    const xw = p.xwoba ?? p.woba
    if (xw != null) a.xwobaSum += xw * p.den
  }
  if (p.bs != null) {
    a.bsSum += p.bs
    a.bsN++
  }
  if (p.cy != null) {
    a.cySum += p.cy
    a.cyN++
  }
  const r = p.res
  if (r && !NON_PA_EVENTS.has(r)) {
    if (r === 'single') { a.ab++; a.hits++; a.tb += 1 }
    else if (r === 'double') { a.ab++; a.hits++; a.tb += 2 }
    else if (r === 'triple') { a.ab++; a.hits++; a.tb += 3 }
    else if (r === 'home_run') { a.ab++; a.hits++; a.tb += 4 }
    else if (r === 'walk' || r === 'intent_walk') { a.bb++ }
    else if (r === 'hit_by_pitch') { a.hbp++ }
    else if (r === 'sac_fly' || r === 'sac_fly_double_play') { a.sf++ }
    else if (r === 'sac_bunt' || r === 'sac_bunt_double_play' || r === 'catcher_interf') {
      // non-AB
    } else {
      a.ab++
    }
  }
}

function summarize(a: SliceAgg) {
  const sorted = [...a.byType.entries()].sort((x, y) => y[1] - x[1])
  const top = sorted[0] ?? null
  const topShare = top && a.n ? top[1] / a.n : null
  const ba = a.ab > 0 ? a.hits / a.ab : null
  const slg = a.ab > 0 ? a.tb / a.ab : null
  const obpDen = a.ab + a.bb + a.hbp + a.sf
  const obp = obpDen > 0 ? (a.hits + a.bb + a.hbp) / obpDen : null
  return {
    n: a.n,
    inZone: a.inZone,
    swings: a.swings,
    sorted,
    topCode: top ? top[0] : null,
    topShare,
    swingPct: a.n ? a.swings / a.n : null,
    zSwingPct: a.inZone ? a.zSwings / a.inZone : null,
    chasePct: a.outZone ? a.oSwings / a.outZone : null,
    whiffPct: a.swings ? a.whiffs / a.swings : null,
    zonePct: a.n ? a.inZone / a.n : null,
    ba,
    obp,
    slg,
    ops: obp != null && slg != null ? obp + slg : null,
    xwoba: a.den >= 1 ? a.xwobaSum / a.den : null,
    woba: a.den >= 1 ? a.wobaSum / a.den : null,
    den: a.den,
    bip: a.bip,
    avgEv: a.evN ? a.evSum / a.evN : null,
    hardPct: a.evN ? a.hard / a.evN : null,
    brlPct: a.bip ? a.brl / a.bip : null,
    batSpeed: a.bsN ? a.bsSum / a.bsN : null,
    contactY: a.cyN ? a.cySum / a.cyN : null,
    bsN: a.bsN,
  }
}

type PaRecord = {
  id: string
  g: number
  date: string
  opp: string
  a: number
  inn: number
  tb: 'T' | 'B' | null
  o: number | null
  m: number | null
  tto: number | null
  bid: number
  bName: string
  s: 'L' | 'R'
  startOb: number
  pitches: SeqPitchRow[]
  outcome: string
  xwoba: number | null
  ev: number | null
}

/** Calm sand-tray segmented control matching OverviewBoard's .ov-seg. */
function Seg<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: readonly (readonly [T, string])[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div className="psq-tray" role="group" aria-label={label}>
      {options.map(([k, text]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>
          {text}
        </button>
      ))}
    </div>
  )
}

export default function PitcherSequenceStudio({
  pitcherId,
  name,
  data,
  isPro,
}: {
  pitcherId: number
  name: string
  data: PitcherSequenceData | null
  isPro: boolean
}) {
  const [tab, setTab] = useState<MainTab>(isPro ? 'ambush' : 'simulator')

  // Shared Ambush filters
  const [hand, setHand] = useState<HandFilter>('all')
  const [baseF, setBaseF] = useState<BaseFilter>('all')
  const [tto, setTto] = useState<TtoFilter>('all')
  const [ambushGame, setAmbushGame] = useState<string>('all')
  const [focusCount, setFocusCount] = useState<string>('all')
  const [zonePitch, setZonePitch] = useState<string>('all')
  const [focusPitch, setFocusPitch] = useState<string>(data?.arsenal[0]?.t ?? '')
  const [pairMode, setPairMode] = useState<'pitch' | 'loc'>('pitch')

  // PDF generation busy indicator ('season' | 'summary' | gamePk | null)
  const [pdfBusy, setPdfBusy] = useState<'season' | 'summary' | number | null>(null)

  // Game-by-Game Log filters
  const [logGame, setLogGame] = useState<string>('all')
  const [logBase, setLogBase] = useState<BaseFilter>('all')
  const [logCount, setLogCount] = useState<CountFilter>('all')
  const [logHand, setLogHand] = useState<HandFilter>('all')
  const [logPitch, setLogPitch] = useState<string>('all')
  const [logMode, setLogMode] = useState<'pa' | 'pitch'>('pa')
  const [logPage, setLogPage] = useState<number>(0)

  const gameByPk = useMemo(() => {
    const m = new Map<number, SeqGameBox>()
    for (const g of data?.games ?? []) m.set(g.g, g)
    return m
  }, [data])

  const pNameOf = (code: string) => data?.pitchNames[code] ?? pitchLabel(code)

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!data || !data.pitches.length) return null
    const pairs = new Map<string, { prev: string; cur: string; n: number; sw: number; wh: number }>()
    let p00Sw = 0, p00N = 0, hcSw = 0, hcN = 0
    const ordered = [...data.pitches].sort((a, b) => a.g - b.g || a.a - b.a || a.n - b.n)
    for (let i = 0; i < ordered.length; i++) {
      const p = ordered[i]
      const ck = countKey(p)
      if (ck === '0-0') { p00N++; if (isSwing(p.d)) p00Sw++ }
      if (HITTER_COUNTS.has(ck)) { hcN++; if (isSwing(p.d)) hcSw++ }
      const prevRow = i > 0 ? ordered[i - 1] : null
      if (prevRow && prevRow.g === p.g && prevRow.a === p.a && prevRow.t && p.t) {
        const key = `${prevRow.t}->${p.t}`
        const cur = pairs.get(key) ?? { prev: prevRow.t, cur: p.t, n: 0, sw: 0, wh: 0 }
        cur.n++
        if (isSwing(p.d)) cur.sw++
        if (isWhiff(p.d)) cur.wh++
        pairs.set(key, cur)
      }
    }
    const topPairs = [...pairs.values()].sort((a, b) => b.n - a.n).slice(0, 6)
    const maxN = Math.max(1, topPairs[0]?.n ?? 1)
    const bestWhiffPair = [...pairs.values()].filter(x => x.sw >= 15).sort((a, b) => b.wh / b.sw - a.wh / a.sw)[0]
    const top = topPairs[0]
    return {
      tabKey: 'sequencing',
      tabLabel: 'Sequencing',
      headline: 'Pitch-to-pitch sequencing patterns, follow-up whiff rates, and ambush discipline.',
      season: data.season,
      sampleNote: `${data.pitches.length.toLocaleString('en-US')} pitches across ${data.games.length} outings · Baseball Savant`,
      kpis: [
        { label: 'Top Sequence', value: top ? `${top.prev} → ${top.cur}` : '–', sub: top ? `${top.n} times` : undefined, accent: 'blue' },
        { label: 'Best Whiff Pair', value: bestWhiffPair ? `${Math.round((bestWhiffPair.wh / bestWhiffPair.sw) * 100)}%` : '–', sub: bestWhiffPair ? `${bestWhiffPair.prev} → ${bestWhiffPair.cur}` : undefined, accent: 'good' },
        { label: '0-0 Swing Allowed', value: p00N ? `${Math.round((p00Sw / p00N) * 100)}%` : '–', sub: `MLB avg ${Math.round(MLB_SWING_BY_COUNT['0-0'] * 100)}%` },
        { label: 'Hitter-Count Swing', value: hcN ? `${Math.round((hcSw / hcN) * 100)}%` : '–', sub: `${hcN} hitter-count pitches` },
      ],
      visual: {
        kind: 'bars',
        title: 'Most frequent 2-pitch sequences',
        subtitle: 'Previous pitch followed by next pitch, with follow-up whiff rate',
        rows: topPairs.map(pr => ({
          label: `${data.pitchNames[pr.prev] ?? pitchLabel(pr.prev)} → ${data.pitchNames[pr.cur] ?? pitchLabel(pr.cur)}`,
          valueText: `${pr.n}×`,
          detail: pr.sw >= 8 ? `${Math.round((pr.wh / pr.sw) * 100)}% whiff` : undefined,
          fill: pr.n / maxN,
          color: pitchColor(pr.cur),
        })),
      },
      highlights: [
        { label: 'Outings tracked', value: String(data.games.length), tone: 'blue' },
        { label: 'Unique pairs', value: String(pairs.size) },
        { label: 'Primary pitch', value: data.arsenal[0] ? (data.pitchNames[data.arsenal[0].t] ?? pitchLabel(data.arsenal[0].t)) : '–' },
      ],
    }
  }, [data])
  useTabShareCard(shareSpec)

  // Filtered pitches for Tab 1 (Count & Zone Ambush)
  const ambushPitches = useMemo(() => {
    if (!data) return []
    const gNum = ambushGame === 'all' ? null : Number(ambushGame)
    return data.pitches.filter(p => {
      if (hand !== 'all' && p.s !== hand) return false
      if (!matchesBase(p.ob, baseF)) return false
      if (tto !== 'all') {
        if (tto === '3' ? (p.tto ?? 0) < 3 : p.tto !== Number(tto)) return false
      }
      if (gNum != null && p.g !== gNum) return false
      return true
    })
  }, [data, hand, baseF, tto, ambushGame])

  const overallSummary = useMemo(() => {
    const a = emptyAgg()
    for (const p of ambushPitches) pushAgg(a, p)
    return summarize(a)
  }, [ambushPitches])

  // All 12 counts aggregation (anchored to live MLB handedness baselines + honest predictability)
  const countRows = useMemo(() => {
    const map = new Map<string, SliceAgg>()
    for (const c of ALL_COUNTS) map.set(c, emptyAgg())
    for (const p of ambushPitches) {
      const ck = countKey(p)
      const a = map.get(ck)
      if (a) pushAgg(a, p)
    }
    return ALL_COUNTS.map(ck => {
      const s = summarize(map.get(ck)!)
      const lg = data?.league?.byCount[ck]
      const mlbSw = lg?.swPct ?? MLB_SWING_BY_COUNT[ck] ?? 0.46
      const mlbZSw = lg?.zSwPct ?? null
      const mlbXw = lg?.xwoba ?? MLB_XWOBA
      const swDelta =
        s.zSwingPct != null && mlbZSw != null
          ? s.zSwingPct - mlbZSw
          : s.swingPct != null
            ? s.swingPct - mlbSw
            : null
      const predictability: 'Predictable' | 'Heavy Lean' | 'Leaning' | 'Mixed' | 'Low n' =
        s.n < 12 || s.topShare == null
          ? 'Low n'
          : s.topShare >= 0.58
            ? 'Predictable'
            : s.topShare >= 0.48
              ? 'Heavy Lean'
              : s.topShare >= 0.38
                ? 'Leaning'
                : 'Mixed'
      const xwDiff = s.xwoba != null && s.den >= 5 ? s.xwoba - mlbXw : null
      let signal: 'Elevated' | 'Predictable' | 'Passive' | 'Controlled' | 'Neutral' | 'Low n' = 'Neutral'
      if (s.n < 12) signal = 'Low n'
      else if (xwDiff != null && xwDiff >= 0.065 && ((swDelta ?? 0) >= 0.03 || (s.xwoba ?? 0) >= 0.42)) signal = 'Elevated'
      else if (predictability === 'Predictable') signal = 'Predictable'
      else if (swDelta != null && swDelta <= -0.07) signal = 'Passive'
      else if (xwDiff != null && xwDiff <= -0.065) signal = 'Controlled'
      return { ck, ...s, mlbSw, mlbZSw, mlbXw, swDelta, predictability, signal }
    })
  }, [ambushPitches, data?.league])

  // Top Count x Zone Ambush Hotspots ("Where hitters sat on him")
  const hotSpots = useMemo(() => {
    if (!data) return []
    const buckets = new Map<string, { ck: string; z: Zone17; a: SliceAgg }>()
    for (const p of ambushPitches) {
      const ck = countKey(p)
      const z = zoneOf(p.x, p.pz)
      if (!z || !INNER.includes(z as (typeof INNER)[number])) continue
      const k = `${ck}|${z}`
      let rec = buckets.get(k)
      if (!rec) {
        rec = { ck, z, a: emptyAgg() }
        buckets.set(k, rec)
      }
      pushAgg(rec.a, p)
    }
    const standParam = hand === 'all' ? null : hand
    return [...buckets.values()]
      .map(b => {
        const s = summarize(b.a)
        const mlbSw = MLB_SWING_BY_COUNT[b.ck] ?? 0.48
        return {
          key: `${b.ck}|${b.z}`,
          ck: b.ck,
          z: b.z,
          zLabel: zoneName(b.z, data.throws, standParam).replace('Heart of the zone', 'Heart'),
          swDelta: s.swingPct != null ? s.swingPct - mlbSw : null,
          ...s,
        }
      })
      .filter(x => x.n >= 8 && x.swings >= 5 && x.den >= 3 && x.xwoba != null && x.xwoba >= 0.365)
      .sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0) || b.n - a.n)
      .slice(0, 5)
  }, [ambushPitches, data, hand])

  // KPI strip computations
  const kpis = useMemo(() => {
    const hcAgg = emptyAgg()
    const earlyAgg = emptyAgg()
    const rispAgg = emptyAgg()
    const emptyBaseAgg = emptyAgg()
    for (const p of ambushPitches) {
      const ck = countKey(p)
      if (HITTER_COUNTS.has(ck)) pushAgg(hcAgg, p)
      if (ck === '0-0' || ck === '1-0') pushAgg(earlyAgg, p)
      if ((p.ob & 6) !== 0) pushAgg(rispAgg, p)
      if (p.ob === 0) pushAgg(emptyBaseAgg, p)
    }
    const hc = summarize(hcAgg)
    const early = summarize(earlyAgg)
    const risp = summarize(rispAgg)
    const emptyB = summarize(emptyBaseAgg)
    let earlyMlbSum = 0
    for (const p of ambushPitches) {
      const ck = countKey(p)
      if (ck === '0-0') earlyMlbSum += MLB_SWING_BY_COUNT['0-0']
      else if (ck === '1-0') earlyMlbSum += MLB_SWING_BY_COUNT['1-0']
    }
    const earlyMlb = early.n ? earlyMlbSum / early.n : 0.34
    return { hc, early, earlyMlb, risp, emptyB }
  }, [ambushPitches])

  const zonePitches = useMemo(() => {
    return ambushPitches.filter(p => {
      if (focusCount !== 'all' && countKey(p) !== focusCount) return false
      if (zonePitch !== 'all' && p.t !== zonePitch) return false
      return true
    })
  }, [ambushPitches, focusCount, zonePitch])

  // Compact Analytical Signal Strip (numbers first, zero journalistic prose)
  const findings = useMemo(() => {
    const list: { tag: string; headline: string; detail: string; hot: boolean }[] = []

    const riskyCounts = countRows
      .filter(r => r.n >= 12 && (r.signal === 'Elevated' || r.signal === 'Predictable'))
      .sort((a, b) => {
        const ra = a.signal === 'Elevated' ? 1 : 0
        const rb = b.signal === 'Elevated' ? 1 : 0
        if (ra !== rb) return rb - ra
        return (b.xwoba ?? 0) - (a.xwoba ?? 0)
      })
    if (riskyCounts.length) {
      const top = riskyCounts[0]
      const pitchTxt = top.topCode ? `${top.topCode} ${pc(top.topShare)}` : '-'
      const swTxt = top.swDelta != null ? `${top.swDelta >= 0 ? '+' : ''}${Math.round(top.swDelta * 100)} vs MLB` : ''
      const bsNote =
        top.batSpeed != null && overallSummary.batSpeed != null && top.bsN >= 6
          ? ` · Bat Spd ${top.batSpeed - overallSummary.batSpeed >= 0 ? '+' : ''}${(top.batSpeed - overallSummary.batSpeed).toFixed(1)}`
          : ''
      list.push({
        tag: `Count ${top.ck} · ${top.signal}`,
        headline: `${pitchTxt} · ${f3(top.xwoba)} xwOBA`,
        detail: `${top.n}p · ${pc(top.swingPct)} sw (${swTxt})${top.avgEv != null ? ` · ${f1(top.avgEv)} EV` : ''}${bsNote}`,
        hot: top.signal === 'Elevated',
      })
    }

    const hcZones = new Map<Zone17, SliceAgg>()
    for (const z of INNER) hcZones.set(z, emptyAgg())
    for (const p of ambushPitches) {
      const ck = countKey(p)
      if (HITTER_COUNTS.has(ck) || ck === '0-0') {
        const z17 = zoneOf(p.x, p.pz)
        if (z17 && hcZones.has(z17)) pushAgg(hcZones.get(z17)!, p)
      }
    }
    const hotZone = [...hcZones.entries()]
      .map(([z, a]) => ({ z, ...summarize(a) }))
      .filter(x => x.n >= 10 && x.den >= 4 && x.xwoba != null)
      .sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0))[0]
    if (hotZone && (hotZone.xwoba ?? 0) >= 0.37 && data) {
      const zLabel = zoneName(hotZone.z, data.throws, hand === 'all' ? null : hand).replace('Heart of the zone', 'Heart')
      list.push({
        tag: 'Early / Hitter-Ct Zone',
        headline: `${zLabel} · ${f3(hotZone.xwoba)} xwOBA`,
        detail: `${hotZone.n}p${hotZone.topCode ? ` · ${hotZone.topCode} ${pc(hotZone.topShare)}` : ''} · ${pc(hotZone.swingPct)} sw · ${pc(hotZone.hardPct)} hard`,
        hot: true,
      })
    }

    if (data?.hasSwings && kpis.hc.contactY != null && overallSummary.contactY != null && kpis.hc.bsN >= 10) {
      const cyDiff = kpis.hc.contactY - overallSummary.contactY
      const bsDiff = (kpis.hc.batSpeed ?? 0) - (overallSummary.batSpeed ?? 0)
      if (cyDiff >= 1.2 || bsDiff >= 1.0) {
        list.push({
          tag: 'Hawk-Eye · Hitter Counts',
          headline: `${f1(kpis.hc.batSpeed)} mph Bat Spd (${bsDiff >= 0 ? '+' : ''}${bsDiff.toFixed(1)})`,
          detail: `Contact depth ${f1(kpis.hc.contactY)} in (${cyDiff >= 0 ? '+' : ''}${cyDiff.toFixed(1)} vs overall) · ${kpis.hc.bsN} swings`,
          hot: true,
        })
      }
    }

    if (kpis.risp.n >= 25 && kpis.emptyB.n >= 25 && kpis.risp.xwoba != null && kpis.emptyB.xwoba != null) {
      const diff = kpis.risp.xwoba - kpis.emptyB.xwoba
      list.push({
        tag: 'RISP vs Empty',
        headline: `${f3(kpis.risp.xwoba)} vs ${f3(kpis.emptyB.xwoba)} xwOBA`,
        detail: `${kpis.risp.n}p · ${kpis.risp.topCode ? `${kpis.risp.topCode} ${pc(kpis.risp.topShare)} · ` : ''}${pc(kpis.risp.whiffPct)} Wh · ${pc(kpis.risp.chasePct)} Chase`,
        hot: diff >= 0.035,
      })
    }

    if (!list.length) {
      list.push({
        tag: 'Count Baseline',
        headline: `${f3(overallSummary.xwoba)} xwOBA · ${pc(overallSummary.whiffPct)} Whiff`,
        detail: `${overallSummary.n}p · within MLB swing & contact baselines`,
        hot: false,
      })
    }

    return list.slice(0, 3)
  }, [countRows, ambushPitches, data, kpis, overallSummary, hand])

  // Complete Base-Runner States Breakdown (All 8 exact states + RISP rollup)
  const baseRows = useMemo(() => {
    const defs: { key: string; label: string; sampleOb: number; match: (ob: number) => boolean; isRollup?: boolean }[] = [
      { key: '0', label: 'Empty', sampleOb: 0, match: ob => ob === 0 },
      { key: '1', label: '1B', sampleOb: 1, match: ob => ob === 1 },
      { key: '2', label: '2B', sampleOb: 2, match: ob => ob === 2 },
      { key: '4', label: '3B', sampleOb: 4, match: ob => ob === 4 },
      { key: '3', label: '1B & 2B', sampleOb: 3, match: ob => ob === 3 },
      { key: '5', label: '1B & 3B', sampleOb: 5, match: ob => ob === 5 },
      { key: '6', label: '2B & 3B', sampleOb: 6, match: ob => ob === 6 },
      { key: '7', label: 'Loaded', sampleOb: 7, match: ob => ob === 7 },
      { key: 'risp', label: 'RISP (2B/3B)', sampleOb: 6, match: ob => (ob & 6) !== 0, isRollup: true },
    ]
    return defs.map(d => {
      const a = emptyAgg()
      for (const p of ambushPitches) {
        if (d.match(p.ob)) pushAgg(a, p)
      }
      return { ...d, ...summarize(a) }
    })
  }, [ambushPitches])

  // Real 2-pitch sequences on the active filter
  const seqPairs = useMemo(() => {
    const pairAgg = new Map<string, { prev: string; next: string; a: SliceAgg }>()
    const prevTotals = new Map<string, number>()
    for (let i = 1; i < ambushPitches.length; i++) {
      const prev = ambushPitches[i - 1]
      const curr = ambushPitches[i]
      if (prev.g !== curr.g || prev.a !== curr.a || curr.n !== prev.n + 1) continue
      const pk = `${prev.t}->${curr.t}`
      prevTotals.set(prev.t, (prevTotals.get(prev.t) ?? 0) + 1)
      let rec = pairAgg.get(pk)
      if (!rec) {
        rec = { prev: prev.t, next: curr.t, a: emptyAgg() }
        pairAgg.set(pk, rec)
      }
      pushAgg(rec.a, curr)
    }
    return [...pairAgg.values()]
      .filter(r => r.a.n >= 5)
      .sort((a, b) => b.a.n - a.a.n)
      .slice(0, 14)
      .map(r => ({
        key: `${r.prev}->${r.next}`,
        prev: r.prev,
        next: r.next,
        followShare: r.a.n / (prevTotals.get(r.prev) || r.a.n),
        ...summarize(r.a),
      }))
  }, [ambushPitches])

  // Pitch + Location -> Pitch + Location transitions on the active filter
  const seqLocPairs = useMemo(() => {
    if (!data) return []
    const map = new Map<
      string,
      { prev: string; prevLoc: string; next: string; nextLoc: string; dzSum: number; a: SliceAgg }
    >()
    for (let i = 1; i < ambushPitches.length; i++) {
      const prev = ambushPitches[i - 1]
      const curr = ambushPitches[i]
      if (prev.g !== curr.g || prev.a !== curr.a || curr.n !== prev.n + 1) continue
      const pLoc = locBucket(prev, data.throws)
      const cLoc = locBucket(curr, data.throws)
      if (!pLoc || !cLoc) continue
      const k = `${prev.t}|${pLoc}->${curr.t}|${cLoc}`
      let rec = map.get(k)
      if (!rec) {
        rec = { prev: prev.t, prevLoc: pLoc, next: curr.t, nextLoc: cLoc, dzSum: 0, a: emptyAgg() }
        map.set(k, rec)
      }
      rec.dzSum += (curr.pz - prev.pz) * 12
      pushAgg(rec.a, curr)
    }
    return [...map.values()]
      .filter(r => r.a.n >= 5)
      .sort((a, b) => b.a.n - a.a.n)
      .slice(0, 14)
      .map(r => ({
        key: `${r.prev}|${r.prevLoc}->${r.next}|${r.nextLoc}`,
        prev: r.prev,
        prevLoc: r.prevLoc,
        next: r.next,
        nextLoc: r.nextLoc,
        avgDzIn: r.dzSum / r.a.n,
        ...summarize(r.a),
      }))
  }, [ambushPitches, data])

  // Tab 2: Outing-by-outing summary (with per-game Ambush Spot & Top Sequence!)
  const gameSummaries = useMemo(() => {
    if (!data) return []
    const byGame = new Map<number, SeqPitchRow[]>()
    for (const p of data.pitches) {
      let arr = byGame.get(p.g)
      if (!arr) {
        arr = []
        byGame.set(p.g, arr)
      }
      arr.push(p)
    }
    return data.games.map(box => {
      const ps = byGame.get(box.g) ?? []
      const allA = emptyAgg()
      const hcA = emptyAgg()
      const rispA = emptyAgg()
      let fpN = 0
      let fpStr = 0
      let fpSw = 0
      let earlyN = 0
      let earlySw = 0
      let aheadN = 0
      let behindN = 0
      const pairs = new Map<string, number>()
      const loudSpots: SeqPitchRow[] = []

      for (let i = 0; i < ps.length; i++) {
        const p = ps[i]
        pushAgg(allA, p)
        const ck = countKey(p)
        if (ck === '0-0') {
          fpN++
          if (isStrike(p.desc)) fpStr++
          if (isSwing(p.desc)) fpSw++
        }
        if (ck === '0-0' || ck === '1-0') {
          earlyN++
          if (isSwing(p.desc)) earlySw++
        }
        if (AHEAD_COUNTS.has(ck)) aheadN++
        if (HITTER_COUNTS.has(ck)) {
          behindN++
          pushAgg(hcA, p)
        }
        if ((p.ob & 6) !== 0) pushAgg(rispA, p)
        if (p.ev != null && p.ev >= 95) loudSpots.push(p)

        if (i > 0) {
          const prev = ps[i - 1]
          if (prev.a === p.a && p.n === prev.n + 1) {
            const pk = `${prev.t}→${p.t}`
            pairs.set(pk, (pairs.get(pk) ?? 0) + 1)
          }
        }
      }

      const topPair = [...pairs.entries()].sort((a, b) => b[1] - a[1])[0] ?? null
      // Highest-EV pitch in the game for quick "Looked / Hit Spot" readout
      const hardest = loudSpots.sort((a, b) => (b.ev ?? 0) - (a.ev ?? 0))[0] ?? null
      const lookedSpot = hardest
        ? `${hardest.b}-${hardest.k} · ${shortZoneLabel(hardest, data.throws)}`
        : 'No 95+ EV'

      return {
        box,
        pitches: ps.length,
        fpStrPct: fpN ? fpStr / fpN : null,
        fpSwPct: fpN ? fpSw / fpN : null,
        earlySwPct: earlyN ? earlySw / earlyN : null,
        aheadPct: ps.length ? aheadN / ps.length : null,
        behindPct: ps.length ? behindN / ps.length : null,
        all: summarize(allA),
        hc: summarize(hcA),
        risp: summarize(rispA),
        topPair: topPair ? `${topPair[0]} (${topPair[1]})` : '-',
        lookedSpot,
        hardCount: loudSpots.length,
      }
    })
  }, [data])

  // Chronological array for the Ambush Timeline SVG
  const chronoGames = useMemo(() => [...gameSummaries].reverse(), [gameSummaries])

  // Tab 2: Count x Base Situation Cross-Matrix (for active logGame + logHand + logPitch)
  const gameBaseScope = useMemo(() => {
    if (!data) return []
    const gNum = logGame === 'all' ? null : Number(logGame)
    return data.pitches.filter(p => {
      if (gNum != null && p.g !== gNum) return false
      if (logHand !== 'all' && p.s !== logHand) return false
      if (logPitch !== 'all' && p.t !== logPitch) return false
      return true
    })
  }, [data, logGame, logHand, logPitch])

  const countBaseMatrix = useMemo(() => {
    const rows: { key: CountFilter; label: string }[] = [
      { key: '0-0', label: 'First pitch (0-0)' },
      { key: 'ahead', label: 'Ahead (0-1, 0-2, 1-2)' },
      { key: 'behind', label: 'Behind / Hitter counts' },
      { key: '2k', label: 'Two strikes' },
    ]
    const cols: { key: BaseFilter; label: string; ob: number }[] = [
      { key: 'empty', label: 'Bases Empty', ob: 0 },
      { key: 'first', label: '1B Only', ob: 1 },
      { key: 'risp', label: 'RISP (2B / 3B)', ob: 6 },
    ]
    return {
      cols,
      rows: rows.map(r => ({
        ...r,
        cells: cols.map(c => {
          const a = emptyAgg()
          for (const p of gameBaseScope) {
            if (matchesCount(p.b, p.k, r.key) && matchesBase(p.ob, c.key)) pushAgg(a, p)
          }
          return { col: c.key, ...summarize(a) }
        }),
      })),
    }
  }, [gameBaseScope])

  // Tab 2: Filtered pitches & grouped At-Bats for Game-by-Game Log
  const logFilteredPitches = useMemo(() => {
    if (!data) return []
    const gNum = logGame === 'all' ? null : Number(logGame)
    return data.pitches.filter(p => {
      if (gNum != null && p.g !== gNum) return false
      if (!matchesBase(p.ob, logBase)) return false
      if (!matchesCount(p.b, p.k, logCount)) return false
      if (logHand !== 'all' && p.s !== logHand) return false
      if (logPitch !== 'all' && p.t !== logPitch) return false
      return true
    })
  }, [data, logGame, logBase, logCount, logHand, logPitch])

  const logPas = useMemo(() => {
    if (!data) return []
    const matchedPaKeys = new Set(logFilteredPitches.map(p => `${p.g}:${p.a}`))
    const gNum = logGame === 'all' ? null : Number(logGame)
    const grouped = new Map<string, SeqPitchRow[]>()
    for (const p of data.pitches) {
      if (gNum != null && p.g !== gNum) continue
      const pk = `${p.g}:${p.a}`
      if (!matchedPaKeys.has(pk)) continue
      let arr = grouped.get(pk)
      if (!arr) {
        arr = []
        grouped.set(pk, arr)
      }
      arr.push(p)
    }
    const out: PaRecord[] = []
    for (const [id, list] of grouped) {
      const first = list[0]
      const last = list[list.length - 1]
      const box = gameByPk.get(first.g)
      out.push({
        id,
        g: first.g,
        date: first.d,
        opp: box?.opp ?? `Game ${first.g}`,
        a: first.a,
        inn: first.inn,
        tb: first.tb,
        o: first.o,
        m: first.m,
        tto: first.tto,
        bid: first.bid,
        bName: first.bName,
        s: first.s,
        startOb: first.ob,
        pitches: list,
        outcome: last.res ? prettyRes(last.res) : prettyDesc(last.desc),
        xwoba: last.xwoba ?? last.woba,
        ev: last.ev,
      })
    }
    out.sort((x, y) => (y.date < x.date ? -1 : y.date > x.date ? 1 : y.g - x.g || x.a - y.a))
    return out
  }, [data, logFilteredPitches, logGame, gameByPk])

  const logSummary = useMemo(() => {
    const a = emptyAgg()
    for (const p of logFilteredPitches) pushAgg(a, p)
    return summarize(a)
  }, [logFilteredPitches])

  const prevPitchMap = useMemo(() => {
    const m = new Map<string, string>()
    if (!data) return m
    for (let i = 1; i < data.pitches.length; i++) {
      const prev = data.pitches[i - 1]
      const curr = data.pitches[i]
      if (prev.g === curr.g && prev.a === curr.a && curr.n === prev.n + 1) {
        m.set(`${curr.g}:${curr.a}:${curr.n}`, prev.t)
      }
    }
    return m
  }, [data])

  const reversedLogPitches = useMemo(() => [...logFilteredPitches].reverse(), [logFilteredPitches])

  // Per-Pitch Sequencing Report ("Results thrown OFF this pitch" + "What set this pitch up" + Location Cluster)
  const activePitchCode = focusPitch || data?.arsenal[0]?.t || ''
  const offPitchReport = useMemo(() => {
    if (!data || !activePitchCode) return null
    const ownList = ambushPitches.filter(p => p.t === activePitchCode)
    const ownAgg = emptyAgg()
    for (const p of ownList) pushAgg(ownAgg, p)
    const cluster = computePitchCluster(activePitchCode, ownList, data.throws, hand === 'all' ? null : hand)

    const afterByNext = new Map<string, SliceAgg>()
    const afterTotal = emptyAgg()
    const beforeByPrev = new Map<string, SliceAgg>()
    for (let i = 0; i < ambushPitches.length; i++) {
      const curr = ambushPitches[i]
      const prev =
        i > 0 &&
        ambushPitches[i - 1].g === curr.g &&
        ambushPitches[i - 1].a === curr.a &&
        curr.n === ambushPitches[i - 1].n + 1
          ? ambushPitches[i - 1]
          : null

      if (prev && prev.t === activePitchCode) {
        pushAgg(afterTotal, curr)
        let a = afterByNext.get(curr.t)
        if (!a) {
          a = emptyAgg()
          afterByNext.set(curr.t, a)
        }
        pushAgg(a, curr)
      }
      if (curr.t === activePitchCode) {
        const pk = prev ? prev.t : '1ST'
        let a = beforeByPrev.get(pk)
        if (!a) {
          a = emptyAgg()
          beforeByPrev.set(pk, a)
        }
        pushAgg(a, curr)
      }
    }

    const afterRows = [...afterByNext.entries()]
      .map(([code, a]) => ({ code, share: afterTotal.n ? a.n / afterTotal.n : 0, ...summarize(a) }))
      .sort((a, b) => b.n - a.n)
    const beforeRows = [...beforeByPrev.entries()]
      .map(([code, a]) => ({ code, share: ownList.length ? a.n / ownList.length : 0, ...summarize(a) }))
      .sort((a, b) => b.n - a.n)

    return {
      code: activePitchCode,
      own: summarize(ownAgg),
      cluster,
      afterTotal: summarize(afterTotal),
      afterRows,
      beforeRows,
    }
  }, [data, activePitchCode, ambushPitches, hand])

  // Count x Pitch Type In-Zone Swing% vs MLB (What Hitters Look For vs Let Go)
  const countPitchAttack = useMemo(() => {
    if (!data) return null
    const pitchesTop = data.arsenal.slice(0, 5)
    const groups = [
      { key: '0-0', label: 'First pitch (0-0)', counts: ['0-0'], test: (p: SeqPitchRow) => p.b === 0 && p.k === 0 },
      { key: 'behind', label: 'Behind (1-0, 2-0, 2-1, 3-1)', counts: ['1-0', '2-0', '2-1', '3-1'], test: (p: SeqPitchRow) => HITTER_COUNTS.has(countKey(p)) && !(p.b === 3 && p.k === 0) },
      { key: 'ahead', label: 'Ahead (0-1, 0-2, 1-2)', counts: ['0-1', '0-2', '1-2'], test: (p: SeqPitchRow) => AHEAD_COUNTS.has(countKey(p)) },
      { key: 'even', label: 'Even (1-1, 2-2)', counts: ['1-1', '2-2'], test: (p: SeqPitchRow) => (p.b === 1 && p.k === 1) || (p.b === 2 && p.k === 2) },
      { key: '2k', label: 'Two strikes', counts: ['0-2', '1-2', '2-2', '3-2'], test: (p: SeqPitchRow) => p.k === 2 },
    ]
    const mlbZSwFor = (counts: string[], code: string): number | null => {
      const m = data.league?.byCountPitch
      if (!m) return null
      let num = 0
      let den = 0
      for (const ck of counts) {
        const s = m[`${ck}|${code}`]
        if (!s || !s.n || s.zSwPct == null || s.zonePct == null) continue
        const zn = s.n * s.zonePct
        num += s.zSwPct * zn
        den += zn
      }
      return den > 0 ? num / den : null
    }
    const rows = groups.map(g => {
      const sub = ambushPitches.filter(g.test)
      const cells = pitchesTop.map(pt => {
        const a = emptyAgg()
        for (const p of sub) if (p.t === pt.t) pushAgg(a, p)
        const s = summarize(a)
        const mlb = mlbZSwFor(g.counts, pt.t)
        const diff = s.zSwingPct != null && mlb != null ? Math.round((s.zSwingPct - mlb) * 100) : null
        return { code: pt.t, ...s, mlbZSw: mlb, diff }
      })
      return { key: g.key, label: g.label, n: sub.length, cells }
    })
    return { pitchesTop, rows }
  }, [data, ambushPitches])

  // Outs & Score Margin Leverage Splits
  const leverageSplits = useMemo(() => {
    const withO = ambushPitches.filter(p => p.o != null)
    const withM = ambushPitches.filter(p => p.m != null)
    const mk = (label: string, list: SeqPitchRow[]) => {
      const a = emptyAgg()
      for (const p of list) pushAgg(a, p)
      return { label, ...summarize(a) }
    }
    return {
      outs: withO.length
        ? [
            mk('0 Outs', withO.filter(p => p.o === 0)),
            mk('1 Out', withO.filter(p => p.o === 1)),
            mk('2 Outs', withO.filter(p => p.o === 2)),
            mk('3B · 0-1 Out (Sac/In)', withO.filter(p => (p.ob & 4) !== 0 && p.ob !== 7 && (p.o === 0 || p.o === 1))),
            mk('3B · 2 Outs', withO.filter(p => (p.ob & 4) !== 0 && p.ob !== 7 && p.o === 2)),
          ].filter(r => r.n > 0)
        : [],
      margins: withM.length
        ? [
            mk('Trailing 1+', withM.filter(p => (p.m ?? 0) < 0)),
            mk('Tie Game (0)', withM.filter(p => p.m === 0)),
            mk('Leading 1-2', withM.filter(p => p.m === 1 || p.m === 2)),
            mk('Leading 3+', withM.filter(p => (p.m ?? 0) >= 3)),
            mk('High Lev (RISP, +/-2)', withM.filter(p => (p.ob & 6) !== 0 && Math.abs(p.m ?? 99) <= 2)),
          ].filter(r => r.n > 0)
        : [],
    }
  }, [ambushPitches])

  // Repeat Hitters (2+ games faced: 1st meeting vs rematch)
  const repeatHitters = useMemo(() => {
    if (!data) return { total: 0, rows: [] as { bid: number; name: string; s: 'L' | 'R'; games: number; first: ReturnType<typeof summarize>; rematch: ReturnType<typeof summarize>; deltaXw: number | null }[] }
    const byB = new Map<number, SeqPitchRow[]>()
    for (const p of data.pitches) {
      if (!p.bid) continue
      let arr = byB.get(p.bid)
      if (!arr) { arr = []; byB.set(p.bid, arr) }
      arr.push(p)
    }
    const rows: { bid: number; name: string; s: 'L' | 'R'; games: number; first: ReturnType<typeof summarize>; rematch: ReturnType<typeof summarize>; deltaXw: number | null }[] = []
    for (const [bid, bps] of byB) {
      const gMap = new Map<number, string>()
      for (const p of bps) if (!gMap.has(p.g)) gMap.set(p.g, p.d)
      if (gMap.size < 2) continue
      const ordered = [...gMap.entries()].sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[0] - b[0]))
      const firstG = ordered[0][0]
      const fa = emptyAgg()
      const ra = emptyAgg()
      for (const p of bps) pushAgg(p.g === firstG ? fa : ra, p)
      const first = summarize(fa)
      const rematch = summarize(ra)
      const deltaXw = first.xwoba != null && rematch.xwoba != null && first.den >= 1 && rematch.den >= 1 ? rematch.xwoba - first.xwoba : null
      rows.push({ bid, name: bps[0].bName, s: bps[0].s, games: gMap.size, first, rematch, deltaXw })
    }
    rows.sort((a, b) => b.games - a.games || (b.first.n + b.rematch.n) - (a.first.n + a.rematch.n))
    return { total: byB.size, rows }
  }, [data])

  if (!data || (!data.arsenal.length && !data.pitches.length)) {
    return (
      <div className="psq" style={{ fontFamily: SANS }}>
        <style>{CSS}</style>
        <div className="psq-card">
          <p className="psq-note">No stored pitch log for {name} yet.</p>
        </div>
      </div>
    )
  }

  const handleSeasonPdf = async () => {
    if (!isPro || pdfBusy != null) return
    setPdfBusy('season')
    try {
      await downloadSeasonSequencingPdf(name, data)
    } finally {
      setPdfBusy(null)
    }
  }

  const handleSummaryPdf = async () => {
    if (!isPro || pdfBusy != null) return
    setPdfBusy('summary')
    try {
      await downloadSeasonSummaryOnlyPdf(name, data)
    } finally {
      setPdfBusy(null)
    }
  }

  const handleGamePdf = async (gamePk: number) => {
    if (!isPro || pdfBusy != null) return
    setPdfBusy(gamePk)
    try {
      await downloadGameSequencingPdf(name, data, gamePk)
    } finally {
      setPdfBusy(null)
    }
  }

  const PA_PAGE = 25
  const PITCH_PAGE = 50
  const logItemsCount = logMode === 'pa' ? logPas.length : logFilteredPitches.length
  const pageSize = logMode === 'pa' ? PA_PAGE : PITCH_PAGE
  const totalPages = Math.max(1, Math.ceil(logItemsCount / pageSize))
  const curPage = Math.min(logPage, totalPages - 1)

  const proLockCard = (title: string) => (
    <section className="psq-card">
      <div className="psq-lock">
        <div className="psq-kick">X9LAB PRO · SEQUENCING</div>
        <h2>{title}</h2>
        <ul className="psq-lock-list">
          <li>12-count matrix vs MLB swing baselines &amp; Hawk-Eye bat speed</li>
          <li>17-zone map, 1-sigma clusters &amp; pitch + location transitions</li>
          <li>Game-by-game count × base matrix &amp; PA sequence logs</li>
          <li>Executive, Full Season &amp; Single-Game PDF dossiers</li>
        </ul>
        <Link href="/pricing" className="psq-pdf-btn pri">
          Unlock with Pro
        </Link>
      </div>
    </section>
  )

  return (
    <div className="psq" style={{ fontFamily: SANS }}>
      <style>{CSS}</style>

      {/* Top Navigation & Pro PDF Export Bar */}
      <div className="psq-top-nav">
        <div className="psq-tabs" role="tablist" aria-label="Pitching sequencing views">
          <button type="button" role="tab" aria-selected={tab === 'ambush'} onClick={() => setTab('ambush')}>
            Counts &amp; Zones <small>PRO</small>
          </button>
          <button type="button" role="tab" aria-selected={tab === 'games'} onClick={() => setTab('games')}>
            Game Log{isPro && data.games.length ? ` (${data.games.length})` : ''} <small>PRO</small>
          </button>
          <button type="button" role="tab" aria-selected={tab === 'simulator'} onClick={() => setTab('simulator')}>
            At-Bat Sim
          </button>
        </div>
        <div className="psq-actions">
          {isPro ? (
            <>
              <button
                type="button"
                className="psq-pdf-btn pri"
                disabled={pdfBusy != null}
                onClick={handleSeasonPdf}
              >
                {pdfBusy === 'season' ? 'Building Dossier...' : `Full Dossier PDF (${data.games.length}G)`}
              </button>
              <button
                type="button"
                className="psq-pdf-btn"
                disabled={pdfBusy != null}
                onClick={handleSummaryPdf}
              >
                {pdfBusy === 'summary' ? 'Building...' : 'Executive PDF'}
              </button>
            </>
          ) : (
            <Link href="/pricing" className="psq-pdf-btn">
              PDF Dossiers · PRO
            </Link>
          )}
        </div>
      </div>

      {/* ================================================================ TAB 1: COUNTS & ZONES (PRO) */}
      {tab === 'ambush' && !isPro && proLockCard(`${name} · Counts, Zones & Sequencing`)}
      {tab === 'ambush' && isPro && (
        <>
          <section className="psq-card">
            <div className="psq-head">
              <div>
                <div className="psq-kick">SEQUENCING · {data.season}</div>
                <h2>Count &amp; Zone Profile</h2>
                <p className="psq-sub">
                  {overallSummary.n.toLocaleString('en-US')} pitches · MLB count swing baselines · xwOBA baseline {MLB_XWOBA.toFixed(3)}
                </p>
              </div>
              {ambushGame !== 'all' && (
                <button
                  type="button"
                  className="psq-pdf-btn"
                  disabled={pdfBusy != null}
                  onClick={() => handleGamePdf(Number(ambushGame))}
                >
                  {pdfBusy === Number(ambushGame) ? 'Building PDF...' : 'Download Game PDF'}
                </button>
              )}
            </div>

            {/* Calm sand-tray filter bar */}
            <div className="psq-filters">
              <Seg
                label="Batter hand"
                value={hand}
                options={[
                  ['all', 'All'],
                  ['R', 'vs RHH'],
                  ['L', 'vs LHH'],
                ]}
                onChange={setHand}
              />
              <Seg
                label="Base situation"
                value={baseF}
                options={[
                  ['all', 'All bases'],
                  ['empty', 'Empty'],
                  ['on', 'Runners on'],
                  ['risp', 'RISP'],
                ]}
                onChange={setBaseF}
              />
              <Seg
                label="Times through order"
                value={tto}
                options={[
                  ['all', 'All TTO'],
                  ['1', '1st'],
                  ['2', '2nd'],
                  ['3', '3rd+'],
                ]}
                onChange={setTto}
              />
              <label className="psq-sel-wrap">
                <select aria-label="Filter by game" className="psq-sel" value={ambushGame} onChange={e => setAmbushGame(e.target.value)}>
                  <option value="all">Full season ({data.games.length} games)</option>
                  {data.games.map(g => (
                    <option key={g.g} value={String(g.g)}>
                      {g.date} {g.opp}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Clean Hairline KPI Strip (no nested boxes) */}
            <div className="psq-kpi-strip">
              <div className="psq-kpi-item">
                <div className="psq-kpi-l">Hitter-Count #1 Pitch</div>
                <div className="psq-kpi-v">
                  {kpis.hc.topCode && <span className="psq-sw lg" style={{ background: pitchColor(kpis.hc.topCode) }} />}
                  {pc(kpis.hc.topShare)}
                </div>
                <div className="psq-kpi-s">
                  {kpis.hc.topCode ? pNameOf(kpis.hc.topCode) : '-'} · MLB ~{Math.round(MLB_TOP_PITCH * 100)}%
                </div>
              </div>
              <div className="psq-kpi-item">
                <div className="psq-kpi-l">Early Swing% (0-0 &amp; 1-0)</div>
                <div
                  className="psq-kpi-v"
                  style={{
                    color:
                      kpis.early.swingPct != null && kpis.early.swingPct - kpis.earlyMlb >= 0.05
                        ? C.orangeText
                        : C.ink,
                  }}
                >
                  {pc(kpis.early.swingPct, 1)}
                </div>
                <div className="psq-kpi-s">
                  MLB {pc(kpis.earlyMlb, 1)} ({kpis.early.n}p)
                </div>
              </div>
              <div className="psq-kpi-item">
                <div className="psq-kpi-l">Hitter-Count xwOBA</div>
                <div
                  className="psq-kpi-v"
                  style={{
                    color:
                      kpis.hc.xwoba != null && kpis.hc.xwoba >= 0.37
                        ? C.orangeText
                        : kpis.hc.xwoba != null && kpis.hc.xwoba <= 0.29
                          ? C.blueText
                          : C.ink,
                  }}
                >
                  {f3(kpis.hc.xwoba)}
                </div>
                <div className="psq-kpi-s">
                  wOBA {f3(kpis.hc.woba)} · EV {f1(kpis.hc.avgEv)} mph
                </div>
              </div>
              <div className="psq-kpi-item">
                <div className="psq-kpi-l">RISP xwOBA</div>
                <div
                  className="psq-kpi-v"
                  style={{
                    color:
                      kpis.risp.xwoba != null && kpis.risp.xwoba >= 0.35
                        ? C.orangeText
                        : kpis.risp.xwoba != null && kpis.risp.xwoba <= 0.28
                          ? C.blueText
                          : C.ink,
                  }}
                >
                  {f3(kpis.risp.xwoba)}
                </div>
                <div className="psq-kpi-s">
                  vs {f3(kpis.emptyB.xwoba)} empty · {kpis.risp.topCode ? `${pc(kpis.risp.topShare)} ${kpis.risp.topCode}` : '-'}
                </div>
              </div>
            </div>

            {/* 3-Column Editorial Scouting Verdict (clean hairline dividers) */}
            <div className="psq-verdict">
              {findings.map((f, i) => (
                <div key={i} className="psq-verdict-col">
                  <div className={`psq-verdict-tag${f.hot ? ' hot' : ''}`}>{f.tag}</div>
                  <div className="psq-verdict-h">{f.headline}</div>
                  <p className="psq-verdict-p">{f.detail}</p>
                </div>
              ))}
            </div>

            {/* Direct Count x Zone Hotspots */}
            {hotSpots.length > 0 && (
              <div className="psq-hotspots">
                <div className="psq-hot-lbl">High-Damage Count × Zone · click to filter map</div>
                <div className="psq-hot-row">
                  {hotSpots.map(h => (
                    <button
                      key={h.key}
                      type="button"
                      className={`psq-hot-btn${focusCount === h.ck ? ' on' : ''}`}
                      onClick={() => setFocusCount(focusCount === h.ck ? 'all' : h.ck)}
                    >
                      <span className="psq-hot-top">
                        <strong>{h.ck}</strong> · {h.zLabel}
                      </span>
                      <span className="psq-hot-val">
                        {f3(h.xwoba)} xwOBA · {pc(h.swingPct)} sw ({h.n}p)
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* All 12 Counts Matrix + 17-Zone Plate Map */}
          <section className="psq-card">
            <div className="psq-head">
              <div>
                <div className="psq-kick">COUNT MATRIX</div>
                <h3>All 12 Counts &amp; 17-Zone Plate Map</h3>
                <p className="psq-sub">Click count to filter map · n &lt; 12 dimmed</p>
              </div>
              {focusCount !== 'all' && (
                <button type="button" className="psq-clear" onClick={() => setFocusCount('all')}>
                  Show all counts
                </button>
              )}
            </div>

            <div className="psq-grid-2">
              <div className="psq-tbl-wrap">
                <table className="psq-tbl">
                  <thead>
                    <tr>
                      <th className="txt">Count</th>
                      <th>P</th>
                      <th className="txt">Mix</th>
                      <th>Top%</th>
                      <th>Z-Sw%</th>
                      <th>vs MLB</th>
                      <th>Whiff%</th>
                      <th>SLG</th>
                      <th>wOBA</th>
                      <th>xwOBA</th>
                      <th>EV</th>
                      {data.hasSwings && <th>Bat Spd</th>}
                      <th className="txt">Predictability</th>
                    </tr>
                  </thead>
                  <tbody>
                    {countRows.map(r => {
                      const active = focusCount === r.ck
                      const swDiffPts = r.swDelta != null ? Math.round(r.swDelta * 100) : null
                      return (
                        <tr
                          key={r.ck}
                          className={`${r.n < 12 ? 'thin' : ''} ${active ? 'sel' : ''} click`}
                          onClick={() => setFocusCount(active ? 'all' : r.ck)}
                        >
                          <td className="txt">
                            <span className="psq-ct">{r.ck}</span>
                          </td>
                          <td>{r.n}</td>
                          <td className="txt">
                            {r.n > 0 ? (
                              <div className="psq-mix-cell">
                                <div className="psq-stack">
                                  {r.sorted.slice(0, 4).map(([code, cnt]) => (
                                    <span
                                      key={code}
                                      style={{
                                        width: `${(100 * cnt) / r.n}%`,
                                        background: pitchColor(code),
                                      }}
                                      title={`${pNameOf(code)}: ${Math.round((100 * cnt) / r.n)}%`}
                                    />
                                  ))}
                                </div>
                                <small>{r.topCode ?? ''}</small>
                              </div>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td style={{ fontWeight: (r.topShare ?? 0) >= 0.55 ? 800 : 500 }}>{pc(r.topShare)}</td>
                          <td>{pc(r.zSwingPct)}</td>
                          <td
                            style={{
                              color:
                                swDiffPts == null
                                  ? C.mute
                                  : swDiffPts >= 6
                                    ? C.orangeText
                                    : swDiffPts <= -6
                                      ? C.blueText
                                      : C.mute,
                              fontWeight: swDiffPts != null && Math.abs(swDiffPts) >= 6 ? 700 : 500,
                            }}
                          >
                            {swDiffPts == null ? '-' : `${swDiffPts >= 0 ? '+' : ''}${swDiffPts}`}
                          </td>
                          <td>{pc(r.whiffPct)}</td>
                          <td>{f3(r.slg)}</td>
                          <td>{f3(r.woba)}</td>
                          <td
                            style={{
                              fontWeight: 700,
                              color:
                                r.xwoba == null || r.den < 5
                                  ? C.mute
                                  : r.xwoba >= 0.37
                                    ? C.orangeText
                                    : r.xwoba <= 0.27
                                      ? C.blueText
                                      : C.ink,
                            }}
                          >
                            {f3(r.xwoba)}
                          </td>
                          <td>{f1(r.avgEv)}</td>
                          {data.hasSwings && <td>{f1(r.batSpeed)}</td>}
                          <td className="txt">
                            <span className={`psq-read ${r.predictability === 'Predictable' || r.signal === 'Elevated' ? 'hot' : r.predictability === 'Heavy Lean' ? 'warn' : ''}`}>
                              {r.predictability}
                              {r.signal === 'Elevated' ? ' · Hit' : r.signal === 'Passive' ? ' · Passive' : ''}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <PitcherZoneMap
                pitches={zonePitches}
                throws={data.throws}
                stand={hand}
                focusCount={focusCount}
                arsenal={data.arsenal}
                pitchNames={data.pitchNames}
                zonePitch={zonePitch}
                onZonePitchChange={setZonePitch}
                prevPitchMap={prevPitchMap}
              />
            </div>
          </section>

          {/* Per-Pitch Setup & Follow-Up Matrix */}
          {offPitchReport && (
            <section className="psq-card">
              <div className="psq-head">
                <div>
                  <div className="psq-kick">ARSENAL SEQUENCING</div>
                  <h3>{pNameOf(offPitchReport.code)} · Follow-Up &amp; Setup</h3>
                </div>
              </div>

              {/* Pitch Picker Bar */}
              <div className="psq-pitch-picks" role="group" aria-label="Select pitch for off-pitch breakdown">
                {data.arsenal.map(a => {
                  const cnt = ambushPitches.filter(p => p.t === a.t).length
                  return (
                    <button
                      key={a.t}
                      type="button"
                      className={`psq-pitch-btn${activePitchCode === a.t ? ' on' : ''}`}
                      onClick={() => setFocusPitch(a.t)}
                    >
                      <i className="psq-sw" style={{ background: pitchColor(a.t) }} />
                      <span>{a.name}</span>
                      <small>{cnt}</small>
                    </button>
                  )
                })}
              </div>

              {/* Selected Pitch Cluster & Summary Hairline Strip */}
              <div className="psq-kpi-strip">
                <div className="psq-kpi-item">
                  <div className="psq-kpi-l">Direct ({offPitchReport.code})</div>
                  <div className="psq-kpi-v">{f3(offPitchReport.own.xwoba)}</div>
                  <div className="psq-kpi-s">
                    {offPitchReport.own.n}p · Whiff {pc(offPitchReport.own.whiffPct)} · EV {f1(offPitchReport.own.avgEv)}
                  </div>
                </div>
                <div className="psq-kpi-item">
                  <div className="psq-kpi-l">Follow-Up (After {offPitchReport.code})</div>
                  <div
                    className="psq-kpi-v"
                    style={{
                      color:
                        offPitchReport.afterTotal.xwoba == null
                          ? C.ink
                          : offPitchReport.afterTotal.xwoba <= 0.285
                            ? C.blueText
                            : offPitchReport.afterTotal.xwoba >= 0.36
                              ? C.orangeText
                              : C.ink,
                    }}
                  >
                    {f3(offPitchReport.afterTotal.xwoba)}
                  </div>
                  <div className="psq-kpi-s">
                    {offPitchReport.afterTotal.n} next p · Whiff {pc(offPitchReport.afterTotal.whiffPct)}
                  </div>
                </div>
                <div className="psq-kpi-item">
                  <div className="psq-kpi-l">Cluster Center</div>
                  <div className="psq-kpi-v" style={{ fontSize: 18 }}>
                    {offPitchReport.cluster ? offPitchReport.cluster.zoneLabel.replace(' (outside)', ' (out)') : '-'}
                  </div>
                  <div className="psq-kpi-s">
                    {offPitchReport.cluster
                      ? `1-sigma ${offPitchReport.cluster.spreadIn.toFixed(1)} in · Zone ${pc(offPitchReport.own.zonePct)}`
                      : 'n < 3'}
                  </div>
                </div>
                <div className="psq-kpi-item">
                  <div className="psq-kpi-l">Primary Follow-Up</div>
                  <div className="psq-kpi-v" style={{ fontSize: 20 }}>
                    {offPitchReport.afterRows[0] ? (
                      <>
                        <span className="psq-sw lg" style={{ background: pitchColor(offPitchReport.afterRows[0].code) }} />
                        {offPitchReport.afterRows[0].code} {pc(offPitchReport.afterRows[0].share)}
                      </>
                    ) : (
                      '-'
                    )}
                  </div>
                  <div className="psq-kpi-s">
                    {offPitchReport.afterRows[0]
                      ? `${f3(offPitchReport.afterRows[0].xwoba)} xwOBA · ${pc(offPitchReport.afterRows[0].whiffPct)} whiff`
                      : 'No follow-ups'}
                  </div>
                </div>
              </div>

              <div className="psq-split-2">
                <div>
                  <div className="psq-sub-h">Follow-Up ({offPitchReport.code} → Next)</div>
                  <div className="psq-tbl-wrap">
                    <table className="psq-tbl">
                      <thead>
                        <tr>
                          <th className="txt">Follow-up pitch</th>
                          <th>Pairs</th>
                          <th>Share</th>
                          <th>Whiff%</th>
                          <th>SLG</th>
                          <th>wOBA</th>
                          <th>xwOBA</th>
                          <th>EV</th>
                        </tr>
                      </thead>
                      <tbody>
                        {offPitchReport.afterRows.length ? (
                          <>
                            {offPitchReport.afterRows.map(r => (
                              <tr key={r.code} className={r.n < 8 ? 'thin' : ''}>
                                <td className="txt">
                                  <span className="psq-seq-pair">
                                    <span className="psq-opp">{offPitchReport.code} →</span>
                                    <i className="psq-sw" style={{ background: pitchColor(r.code) }} />
                                    {pNameOf(r.code)}
                                  </span>
                                </td>
                                <td>{r.n}</td>
                                <td>{pc(r.share)}</td>
                                <td>{pc(r.whiffPct)}</td>
                                <td>{f3(r.slg)}</td>
                                <td>{f3(r.woba)}</td>
                                <td
                                  style={{
                                    fontWeight: 700,
                                    color:
                                      r.xwoba == null || r.den < 4
                                        ? C.mute
                                        : r.xwoba >= 0.37
                                          ? C.orangeText
                                          : r.xwoba <= 0.27
                                            ? C.blueText
                                            : C.ink,
                                  }}
                                >
                                  {f3(r.xwoba)}
                                </td>
                                <td>{f1(r.avgEv)}</td>
                              </tr>
                            ))}
                            <tr className="tot">
                              <td className="txt">
                                <strong>Total after {offPitchReport.code}</strong>
                              </td>
                              <td>
                                <strong>{offPitchReport.afterTotal.n}</strong>
                              </td>
                              <td>100%</td>
                              <td>{pc(offPitchReport.afterTotal.whiffPct)}</td>
                              <td>{f3(offPitchReport.afterTotal.slg)}</td>
                              <td>{f3(offPitchReport.afterTotal.woba)}</td>
                              <td>
                                <strong>{f3(offPitchReport.afterTotal.xwoba)}</strong>
                              </td>
                              <td>{f1(offPitchReport.afterTotal.avgEv)}</td>
                            </tr>
                          </>
                        ) : (
                          <tr>
                            <td colSpan={8} className="txt">
                              No follow-up pairs in this slice.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <div className="psq-sub-h">Preceding Pitch (Prior → {offPitchReport.code})</div>
                  <div className="psq-tbl-wrap">
                    <table className="psq-tbl">
                      <thead>
                        <tr>
                          <th className="txt">Preceded by</th>
                          <th>N</th>
                          <th>Share</th>
                          <th>Whiff%</th>
                          <th>SLG</th>
                          <th>wOBA</th>
                          <th>xwOBA</th>
                          <th>EV</th>
                        </tr>
                      </thead>
                      <tbody>
                        {offPitchReport.beforeRows.map(r => (
                          <tr key={r.code} className={r.n < 8 ? 'thin' : ''}>
                            <td className="txt">
                              {r.code === '1ST' ? (
                                <strong>First pitch of AB</strong>
                              ) : (
                                <span className="psq-seq-pair">
                                  <i className="psq-sw" style={{ background: pitchColor(r.code) }} />
                                  after {pNameOf(r.code)}
                                </span>
                              )}
                            </td>
                            <td>{r.n}</td>
                            <td>{pc(r.share)}</td>
                            <td>{pc(r.whiffPct)}</td>
                            <td>{f3(r.slg)}</td>
                            <td>{f3(r.woba)}</td>
                            <td
                              style={{
                                fontWeight: 700,
                                color:
                                  r.xwoba == null || r.den < 4
                                    ? C.mute
                                    : r.xwoba >= 0.37
                                      ? C.orangeText
                                      : r.xwoba <= 0.27
                                        ? C.blueText
                                        : C.ink,
                              }}
                            >
                              {f3(r.xwoba)}
                            </td>
                            <td>{f1(r.avgEv)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Base States & Pitch / Location Pairings Split */}
          <div className="psq-split-2">
            <section className="psq-card">
              <div>
                <div className="psq-kick">BASE STATES</div>
                <h3>All 8 Runner States &amp; RISP</h3>
              </div>
              <div className="psq-tbl-wrap">
                <table className="psq-tbl">
                  <thead>
                    <tr>
                      <th className="txt">Base state</th>
                      <th>P</th>
                      <th className="txt">Top</th>
                      <th>Zone%</th>
                      <th>Whiff%</th>
                      <th>BA</th>
                      <th>SLG</th>
                      <th>wOBA</th>
                      <th>xwOBA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {baseRows.map(r => (
                      <tr key={r.key} className={r.isRollup ? 'tot' : r.n < 15 ? 'thin' : ''}>
                        <td className="txt">
                          <span className="psq-base-cell">
                            <BaseDiamond ob={r.sampleOb} size={16} />
                            <span>{r.isRollup ? <strong>{r.label}</strong> : r.label}</span>
                          </span>
                        </td>
                        <td>{r.n}</td>
                        <td className="txt">
                          {r.topCode ? (
                            <>
                              <span className="psq-sw" style={{ background: pitchColor(r.topCode) }} />
                              {r.topCode} {pc(r.topShare)}
                            </>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td>{pc(r.zonePct)}</td>
                        <td>{pc(r.whiffPct)}</td>
                        <td>{f3(r.ba)}</td>
                        <td>{f3(r.slg)}</td>
                        <td>{f3(r.woba)}</td>
                        <td
                          style={{
                            fontWeight: 700,
                            color:
                              r.xwoba == null || r.den < 5
                                ? C.mute
                                : r.xwoba >= 0.36
                                  ? C.orangeText
                                  : r.xwoba <= 0.28
                                    ? C.blueText
                                    : C.ink,
                          }}
                        >
                          {f3(r.xwoba)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="psq-card">
              <div className="psq-head">
                <div>
                  <div className="psq-kick">PAIR TRANSITIONS</div>
                  <h3>{pairMode === 'pitch' ? '2-Pitch Pairings' : 'Pitch + Location Transitions'}</h3>
                </div>
                <Seg
                  label="Sequence mode"
                  value={pairMode}
                  options={[
                    ['pitch', 'Pitch → Pitch'],
                    ['loc', 'Pitch + Loc'],
                  ]}
                  onChange={setPairMode}
                />
              </div>
              <div className="psq-tbl-wrap">
                {pairMode === 'pitch' ? (
                  <table className="psq-tbl">
                    <thead>
                      <tr>
                        <th className="txt">Setup → Next</th>
                        <th>N</th>
                        <th>Whiff%</th>
                        <th>SLG</th>
                        <th>wOBA</th>
                        <th>xwOBA</th>
                        <th>EV</th>
                      </tr>
                    </thead>
                    <tbody>
                      {seqPairs.length ? (
                        seqPairs.map(r => (
                          <tr key={r.key} className={r.n < 12 ? 'thin' : ''}>
                            <td className="txt">
                              <span className="psq-seq-pair">
                                <i className="psq-sw" style={{ background: pitchColor(r.prev) }} />
                                {r.prev}
                                <span className="psq-arr">→</span>
                                <i className="psq-sw" style={{ background: pitchColor(r.next) }} />
                                {r.next}
                              </span>
                            </td>
                            <td>{r.n}</td>
                            <td>{pc(r.whiffPct)}</td>
                            <td>{f3(r.slg)}</td>
                            <td>{f3(r.woba)}</td>
                            <td
                              style={{
                                fontWeight: 700,
                                color:
                                  r.xwoba == null || r.den < 5
                                    ? C.mute
                                    : r.xwoba >= 0.37
                                      ? C.orangeText
                                      : r.xwoba <= 0.27
                                        ? C.blueText
                                        : C.ink,
                              }}
                            >
                              {f3(r.xwoba)}
                            </td>
                            <td>{f1(r.avgEv)}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={7} className="txt">
                            No qualifying pairs (n &gt;= 5).
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="psq-tbl">
                    <thead>
                      <tr>
                        <th className="txt">Setup (Loc) → Next (Loc)</th>
                        <th>N</th>
                        <th>dZ&quot;</th>
                        <th>Whiff%</th>
                        <th>SLG</th>
                        <th>wOBA</th>
                        <th>xwOBA</th>
                        <th>EV</th>
                      </tr>
                    </thead>
                    <tbody>
                      {seqLocPairs.length ? (
                        seqLocPairs.map(r => (
                          <tr key={r.key} className={r.n < 10 ? 'thin' : ''}>
                            <td className="txt">
                              <span className="psq-seq-pair">
                                <i className="psq-sw" style={{ background: pitchColor(r.prev) }} />
                                {r.prev} <small className="psq-opp">({r.prevLoc})</small>
                                <span className="psq-arr">→</span>
                                <i className="psq-sw" style={{ background: pitchColor(r.next) }} />
                                {r.next} <small className="psq-opp">({r.nextLoc})</small>
                              </span>
                            </td>
                            <td>{r.n}</td>
                            <td>{`${r.avgDzIn >= 0 ? '+' : ''}${r.avgDzIn.toFixed(0)}"`}</td>
                            <td>{pc(r.whiffPct)}</td>
                            <td>{f3(r.slg)}</td>
                            <td>{f3(r.woba)}</td>
                            <td
                              style={{
                                fontWeight: 700,
                                color:
                                  r.xwoba == null || r.den < 4
                                    ? C.mute
                                    : r.xwoba >= 0.37
                                      ? C.orangeText
                                      : r.xwoba <= 0.27
                                        ? C.blueText
                                        : C.ink,
                              }}
                            >
                              {f3(r.xwoba)}
                            </td>
                            <td>{f1(r.avgEv)}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={8} className="txt">
                            No qualifying pitch + location pairs (n &gt;= 5).
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </div>

          {/* Count x Pitch In-Zone Swing% vs MLB (What Hitters Look For vs Let Go) */}
          {countPitchAttack && (
            <section className="psq-card">
              <div className="psq-head">
                <div>
                  <div className="psq-kick">WHAT HITTERS LOOK FOR · VS {data.season} MLB {data.throws}HP</div>
                  <h3>In-Zone Swing% (Z-Sw%) by Count &amp; Pitch Type</h3>
                  <p className="psq-sub">Blue = passive vs MLB (-6pp+) · Orange = hunted vs MLB (+6pp+) · in-zone pitches shown</p>
                </div>
              </div>
              <div className="psq-tbl-wrap">
                <table className="psq-tbl">
                  <thead>
                    <tr>
                      <th className="txt">Count Group</th>
                      {countPitchAttack.pitchesTop.map(pt => (
                        <th key={pt.t}>
                          <i className="psq-sw" style={{ background: pitchColor(pt.t) }} /> {pt.t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {countPitchAttack.rows.map(row => (
                      <tr key={row.key}>
                        <td className="txt">
                          <strong>{row.label}</strong> <small className="psq-opp">({row.n}p)</small>
                        </td>
                        {row.cells.map(c => (
                          <td key={c.code}>
                            {c.inZone < 4 ? (
                              <span className="psq-opp">{c.n ? `${c.n}p` : '-'}</span>
                            ) : (
                              <div>
                                <span
                                  style={{
                                    fontWeight: 700,
                                    color:
                                      c.diff != null && c.diff >= 6
                                        ? C.orangeText
                                        : c.diff != null && c.diff <= -6
                                          ? C.blueText
                                          : C.ink,
                                  }}
                                >
                                  {pc(c.zSwingPct)}
                                  {c.diff != null ? ` (${c.diff >= 0 ? '+' : ''}${c.diff})` : ''}
                                </span>
                                <div className="psq-opp" style={{ fontSize: 10 }}>
                                  {c.inZone}z · xw {f3(c.xwoba)}
                                </div>
                              </div>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Outs & Score Margin Leverage + Repeat Matchups (2+ Games) */}
          <div className="psq-split-2">
            {(leverageSplits.outs.length > 0 || leverageSplits.margins.length > 0) && (
              <section className="psq-card">
                <div className="psq-kick">OUTS &amp; SCORE LEVERAGE</div>
                <h3>Outs, Runner on 3B &amp; Score Margin</h3>
                <div className="psq-tbl-wrap">
                  <table className="psq-tbl">
                    <thead>
                      <tr>
                        <th className="txt">Situation</th>
                        <th>P</th>
                        <th className="txt">Top</th>
                        <th>Z-Sw%</th>
                        <th>Whiff%</th>
                        <th>SLG</th>
                        <th>xwOBA</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...leverageSplits.outs, ...leverageSplits.margins].map(r => (
                        <tr key={r.label} className={r.n < 15 ? 'thin' : ''}>
                          <td className="txt"><strong>{r.label}</strong></td>
                          <td>{r.n}</td>
                          <td className="txt">{r.topCode ? `${r.topCode} ${pc(r.topShare)}` : '-'}</td>
                          <td>{pc(r.zSwingPct)}</td>
                          <td>{pc(r.whiffPct)}</td>
                          <td>{f3(r.slg)}</td>
                          <td style={{ fontWeight: 700, color: r.xwoba != null && r.den >= 5 && r.xwoba >= 0.37 ? C.orangeText : r.xwoba != null && r.den >= 5 && r.xwoba <= 0.27 ? C.blueText : C.ink }}>
                            {f3(r.xwoba)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {repeatHitters.rows.length > 0 && (
              <section className="psq-card">
                <div className="psq-kick">HITTER BY HITTER · {repeatHitters.rows.length} OF {repeatHitters.total} FACED 2+ GAMES</div>
                <h3>Repeat Matchups (1st Meeting → Rematch)</h3>
                <div className="psq-tbl-wrap">
                  <table className="psq-tbl">
                    <thead>
                      <tr>
                        <th className="txt">Hitter</th>
                        <th>G</th>
                        <th className="txt">Mix Shift</th>
                        <th>1st xw</th>
                        <th>Rem xw</th>
                        <th>Rem Z-Sw</th>
                      </tr>
                    </thead>
                    <tbody>
                      {repeatHitters.rows.slice(0, 14).map(r => (
                        <tr key={r.bid}>
                          <td className="txt">
                            <strong>{r.name}</strong> <small className="psq-opp">({r.s})</small>
                          </td>
                          <td>{r.games}</td>
                          <td className="txt">
                            <span className="psq-opp">
                              {r.first.topCode ?? '-'} → {r.rematch.topCode ?? '-'}
                            </span>
                          </td>
                          <td>{f3(r.first.xwoba)}</td>
                          <td style={{ fontWeight: 700, color: r.rematch.xwoba != null && r.rematch.den >= 2 && r.rematch.xwoba >= 0.37 ? C.orangeText : r.rematch.xwoba != null && r.rematch.den >= 2 && r.rematch.xwoba <= 0.25 ? C.blueText : C.ink }}>
                            {f3(r.rematch.xwoba)}
                          </td>
                          <td>{pc(r.rematch.zSwingPct)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        </>
      )}

      {/* ================================================================ TAB 2: GAME LOG (PRO) */}
      {tab === 'games' && !isPro && proLockCard(`${name} · Game-by-Game Log & PDFs`)}
      {tab === 'games' && isPro && (
        <>
          {/* Outing-by-Outing Timeline + Summary Table */}
          <section className="psq-card">
            <div className="psq-head">
              <div>
                <div className="psq-kick">OUTING LOG · {data.season}</div>
                <h2>Game-by-Game Sequencing ({data.games.length}G)</h2>
              </div>
              {logGame !== 'all' && (
                <button
                  type="button"
                  className="psq-clear"
                  onClick={() => {
                    setLogGame('all')
                    setLogPage(0)
                  }}
                >
                  All games
                </button>
              )}
            </div>

            {/* Game-by-Game Ambush Timeline SVG */}
            {chronoGames.length > 1 && (
              <div className="psq-timeline">
                <svg
                  viewBox={`0 0 ${Math.max(480, chronoGames.length * 24)} 96`}
                  className="psq-tl-svg"
                  role="img"
                  aria-label="Game by game early-count swing aggression timeline"
                >
                  {/* 34% MLB baseline */}
                  <line
                    x1="0"
                    y1={76 - 0.34 * 85}
                    x2={Math.max(480, chronoGames.length * 24)}
                    y2={76 - 0.34 * 85}
                    stroke={C.lineStrong}
                    strokeDasharray="4 3"
                    strokeWidth="1"
                  />
                  {chronoGames.map((g, idx) => {
                    const slot = Math.max(480, chronoGames.length * 24) / chronoGames.length
                    const x = idx * slot + slot * 0.18
                    const bw = Math.max(8, slot * 0.64)
                    const sw = Math.min(0.8, g.earlySwPct ?? 0)
                    const bh = Math.max(4, sw * 85)
                    const hot = (g.hc.xwoba ?? 0) >= 0.37
                    const isSel = logGame === String(g.box.g)
                    return (
                      <g
                        key={g.box.g}
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          setLogGame(isSel ? 'all' : String(g.box.g))
                          setLogPage(0)
                        }}
                      >
                        <rect
                          x={x}
                          y={76 - bh}
                          width={bw}
                          height={bh}
                          rx="2"
                          fill={hot ? C.orange : '#A8B7C9'}
                          fillOpacity={isSel ? 1 : 0.78}
                          stroke={isSel ? C.ink : 'none'}
                          strokeWidth={isSel ? 1.5 : 0}
                        >
                          <title>
                            {g.box.date} {g.box.opp}: Early swing {pc(g.earlySwPct)}, Hit-Ct xwOBA {f3(g.hc.xwoba)}
                          </title>
                        </rect>
                        {(idx === 0 || idx === chronoGames.length - 1 || idx % Math.max(1, Math.floor(chronoGames.length / 6)) === 0) && (
                          <text x={x + bw / 2} y="90" textAnchor="middle" fontSize="9" fill={C.mute}>
                            {g.box.date.slice(5)}
                          </text>
                        )}
                      </g>
                    )
                  })}
                </svg>
                <div className="psq-tl-leg">
                  <span>Dashed: 34% MLB 0-0/1-0 sw%</span>
                  <span>Orange: .370+ hitter-count xwOBA</span>
                </div>
              </div>
            )}

            <div className="psq-tbl-wrap" style={{ maxHeight: 360 }}>
              <table className="psq-tbl">
                <thead>
                  <tr>
                    <th className="txt">Date &amp; Opp</th>
                    <th className="txt">Line</th>
                    <th>P</th>
                    <th>1st Str%</th>
                    <th>0-0 Sw%</th>
                    <th>Hit-Ct xwOBA</th>
                    <th>RISP</th>
                    <th className="txt">Hardest Spot</th>
                    <th className="txt">Top Seq</th>
                    <th>Whiff%</th>
                    <th className="txt">Report</th>
                  </tr>
                </thead>
                <tbody>
                  {gameSummaries.map(g => {
                    const active = logGame === String(g.box.g)
                    return (
                      <tr
                        key={g.box.g}
                        className={`click${active ? ' sel' : ''}`}
                        onClick={() => {
                          setLogGame(active ? 'all' : String(g.box.g))
                          setLogPage(0)
                        }}
                      >
                        <td className="txt">
                          <strong>{g.box.date}</strong> <span className="psq-opp">{g.box.opp}</span>
                          {g.box.note ? <small className="psq-dec"> {g.box.note}</small> : null}
                        </td>
                        <td className="txt">
                          {fmtIp(g.box.outs)} IP · {g.box.er ?? '-'} ER · {g.box.k ?? '-'}/{g.box.bb ?? '-'}
                        </td>
                        <td>{g.pitches}</td>
                        <td>{pc(g.fpStrPct)}</td>
                        <td
                          style={{
                            color: g.fpSwPct != null && g.fpSwPct >= 0.38 ? C.orangeText : C.ink,
                            fontWeight: g.fpSwPct != null && g.fpSwPct >= 0.38 ? 700 : 500,
                          }}
                        >
                          {pc(g.fpSwPct)}
                        </td>
                        <td
                          style={{
                            fontWeight: 700,
                            color:
                              g.hc.xwoba == null
                                ? C.mute
                                : g.hc.xwoba >= 0.38
                                  ? C.orangeText
                                  : g.hc.xwoba <= 0.27
                                    ? C.blueText
                                    : C.ink,
                          }}
                        >
                          {f3(g.hc.xwoba)}
                        </td>
                        <td>
                          {g.risp.n ? (
                            <span
                              style={{
                                fontWeight: 700,
                                color:
                                  g.risp.xwoba == null
                                    ? C.mute
                                    : g.risp.xwoba >= 0.38
                                      ? C.orangeText
                                      : g.risp.xwoba <= 0.27
                                        ? C.blueText
                                        : C.ink,
                              }}
                            >
                              {f3(g.risp.xwoba)} <small className="psq-opp">({g.risp.n}p)</small>
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="txt">
                          <span style={{ color: g.hardCount > 0 ? C.ink : C.mute, fontWeight: g.hardCount > 0 ? 600 : 400 }}>
                            {g.lookedSpot}
                          </span>
                        </td>
                        <td className="txt">{g.topPair}</td>
                        <td>{pc(g.all.whiffPct)}</td>
                        <td className="txt">
                          <button
                            type="button"
                            className="psq-pdf-sm"
                            disabled={pdfBusy != null}
                            onClick={e => {
                              e.stopPropagation()
                              handleGamePdf(g.box.g)
                            }}
                          >
                            {pdfBusy === g.box.g ? '...' : 'PDF ↓'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Count x Base Situation Cross-Matrix (clickable to filter below) */}
          <section className="psq-card">
            <div className="psq-head">
              <div>
                <div className="psq-kick">COUNTS × BASES</div>
                <h3>
                  {logGame === 'all'
                    ? 'Count × Base Matrix'
                    : `${gameByPk.get(Number(logGame))?.date ?? ''} ${gameByPk.get(Number(logGame))?.opp ?? ''} · Count × Base`}
                </h3>
              </div>
              {(logCount !== 'all' || logBase !== 'all') && (
                <button
                  type="button"
                  className="psq-clear"
                  onClick={() => {
                    setLogCount('all')
                    setLogBase('all')
                    setLogPage(0)
                  }}
                >
                  Clear cell filter
                </button>
              )}
            </div>

            <div className="psq-tbl-wrap">
              <table className="psq-tbl psq-matrix">
                <thead>
                  <tr>
                    <th className="txt">Count Group</th>
                    {countBaseMatrix.cols.map(c => (
                      <th key={c.key} className="txt">
                        <span className="psq-base-cell">
                          <BaseDiamond ob={c.ob} size={16} />
                          <span>{c.label}</span>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {countBaseMatrix.rows.map(r => (
                    <tr key={r.key}>
                      <td className="txt">
                        <strong>{r.label}</strong>
                      </td>
                      {r.cells.map(cell => {
                        const isSel = logCount === r.key && logBase === cell.col
                        return (
                          <td
                            key={cell.col}
                            className={`txt click${isSel ? ' sel' : ''}`}
                            onClick={() => {
                              if (isSel) {
                                setLogCount('all')
                                setLogBase('all')
                              } else {
                                setLogCount(r.key)
                                setLogBase(cell.col)
                              }
                              setLogPage(0)
                            }}
                          >
                            {cell.n > 0 ? (
                              <div className="psq-mx-cell">
                                <span className="psq-mx-top">
                                  <strong>{cell.n}p</strong>
                                  {cell.topCode ? (
                                    <span>
                                      <i className="psq-sw" style={{ background: pitchColor(cell.topCode) }} />
                                      {cell.topCode} {pc(cell.topShare)}
                                    </span>
                                  ) : null}
                                </span>
                                <span
                                  className="psq-mx-val"
                                  style={{
                                    color:
                                      cell.xwoba == null
                                        ? C.mute
                                        : cell.xwoba >= 0.37
                                          ? C.orangeText
                                          : cell.xwoba <= 0.27
                                            ? C.blueText
                                            : C.body,
                                  }}
                                >
                                  xwOBA {f3(cell.xwoba)} · Wh {pc(cell.whiffPct)}
                                </span>
                              </div>
                            ) : (
                              <span className="psq-opp">0p</span>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Interactive Counts & Base Situations Drilldown */}
          <section className="psq-card">
            <div className="psq-head">
              <div>
                <div className="psq-kick">PLATE APPEARANCES</div>
                <h3>
                  {logGame === 'all'
                    ? 'Sequence Log'
                    : `${gameByPk.get(Number(logGame))?.date ?? ''} ${gameByPk.get(Number(logGame))?.opp ?? ''} · Sequence Log`}
                </h3>
                <p className="psq-sub">
                  {logPas.length.toLocaleString('en-US')} PA · {logFilteredPitches.length.toLocaleString('en-US')} P · xwOBA {f3(logSummary.xwoba)} · Whiff {pc(logSummary.whiffPct)} · Hard {pc(logSummary.hardPct)}
                </p>
              </div>
              <div className="psq-actions">
                {logGame !== 'all' && (
                  <button
                    type="button"
                    className="psq-pdf-btn"
                    disabled={pdfBusy != null}
                    onClick={() => handleGamePdf(Number(logGame))}
                  >
                    {pdfBusy === Number(logGame) ? 'Building PDF...' : 'Download This Game PDF'}
                  </button>
                )}
                <Seg
                  label="Display mode"
                  value={logMode}
                  options={[
                    ['pa', 'At-Bat Sequences'],
                    ['pitch', 'Pitch-by-Pitch Table'],
                  ]}
                  onChange={v => {
                    setLogMode(v)
                    setLogPage(0)
                  }}
                />
              </div>
            </div>

            {/* Deep Filter Strip */}
            <div className="psq-filters">
              <select
                aria-label="Filter by game"
                className="psq-sel"
                value={logGame}
                onChange={e => {
                  setLogGame(e.target.value)
                  setLogPage(0)
                }}
              >
                <option value="all">All games ({data.games.length})</option>
                {data.games.map(g => (
                  <option key={g.g} value={String(g.g)}>
                    {g.date} {g.opp} ({fmtIp(g.outs)} IP)
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by base state"
                className="psq-sel"
                value={logBase}
                onChange={e => {
                  setLogBase(e.target.value as BaseFilter)
                  setLogPage(0)
                }}
              >
                <option value="all">All base states</option>
                <option value="empty">Bases Empty</option>
                <option value="on">Runners On</option>
                <option value="risp">RISP (2B or 3B)</option>
                <option value="first">1B Only</option>
                <option value="23">2B / 3B Only</option>
                <option value="loaded">Bases Loaded</option>
              </select>

              <select
                aria-label="Filter by count"
                className="psq-sel"
                value={logCount}
                onChange={e => {
                  setLogCount(e.target.value as CountFilter)
                  setLogPage(0)
                }}
              >
                <option value="all">All counts</option>
                <option value="0-0">First pitch (0-0)</option>
                <option value="ahead">Ahead (0-1, 0-2, 1-2)</option>
                <option value="behind">Behind / Hitter counts</option>
                <option value="2k">Two strikes</option>
                <option value="3b">Three-ball counts</option>
                {ALL_COUNTS.map(c => (
                  <option key={c} value={c}>
                    Exact {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by pitch type"
                className="psq-sel"
                value={logPitch}
                onChange={e => {
                  setLogPitch(e.target.value)
                  setLogPage(0)
                }}
              >
                <option value="all">All pitches</option>
                {data.arsenal.map(a => (
                  <option key={a.t} value={a.t}>
                    {a.name}
                  </option>
                ))}
              </select>

              <Seg
                label="Batter hand"
                value={logHand}
                options={[
                  ['all', 'All'],
                  ['R', 'RHH'],
                  ['L', 'LHH'],
                ]}
                onChange={v => {
                  setLogHand(v)
                  setLogPage(0)
                }}
              />
            </div>

            {logMode === 'pa' ? (
              <div className="psq-pa-list">
                {logPas.slice(curPage * PA_PAGE, (curPage + 1) * PA_PAGE).map(pa => {
                  const lastPitch = pa.pitches[pa.pitches.length - 1]
                  return (
                    <article key={pa.id} className="psq-pa">
                      <header className="psq-pa-head">
                        <div className="psq-pa-who">
                          <span className="psq-pa-date">
                            {pa.date} {pa.opp}
                          </span>
                          <span className="psq-pa-inn">
                            {pa.tb === 'T' ? 'Top' : pa.tb === 'B' ? 'Bot' : 'Inn'} {pa.inn}
                            {pa.o != null ? ` · ${pa.o === 1 ? '1 out' : `${pa.o} outs`}` : ''}
                            {pa.m != null ? ` · ${pa.m === 0 ? 'Tied' : pa.m > 0 ? `Up ${pa.m}` : `Down ${Math.abs(pa.m)}`}` : ''}
                          </span>
                          <strong>{pa.bName}</strong>
                          <span className="psq-pa-meta">
                            {pa.s}HH{pa.tto ? ` · ${pa.tto}${pa.tto === 1 ? 'st' : pa.tto === 2 ? 'nd' : 'rd'} TTO` : ''}
                          </span>
                        </div>
                        <div className="psq-pa-right">
                          <span className="psq-base-cell">
                            <BaseDiamond ob={pa.startOb} size={18} />
                            <span>{baseLabel(pa.startOb)}</span>
                          </span>
                          <span
                            className="psq-pa-res"
                            style={{
                              color:
                                pa.xwoba != null && pa.xwoba >= 0.45
                                  ? C.orangeText
                                  : pa.outcome.toLowerCase().includes('strikeout')
                                    ? C.blueText
                                    : C.ink,
                            }}
                          >
                            {pa.outcome}
                            {pa.ev != null ? ` (${f1(pa.ev)} mph)` : ''}
                          </span>
                          <a
                            className="psq-vid"
                            href={`/api/mlb/pitch-video?gamePk=${pa.g}&ab=${pa.a}&pn=${lastPitch.n}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Video ↗
                          </a>
                        </div>
                      </header>

                      <ol className="psq-seq-strip">
                        {pa.pitches.map((p, idx) => {
                          const prev = idx > 0 ? pa.pitches[idx - 1] : null
                          const baseChanged = prev != null && prev.ob !== p.ob
                          const hitFilter =
                            matchesBase(p.ob, logBase) &&
                            matchesCount(p.b, p.k, logCount) &&
                            (logPitch === 'all' || p.t === logPitch)
                          return (
                            <li
                              key={`${p.g}-${p.a}-${p.n}`}
                              className={hitFilter && (logCount !== 'all' || logBase !== 'all' || logPitch !== 'all') ? 'match' : ''}
                              style={{ borderTopColor: pitchColor(p.t) }}
                            >
                              <div className="psq-step-top">
                                <span>
                                  {p.b}-{p.k}
                                  {baseChanged ? ` · ${baseLabel(p.ob)}` : ''}
                                </span>
                                <small>{p.v != null ? `${p.v}` : ''}</small>
                              </div>
                              <b>{pNameOf(p.t)}</b>
                              <div className="psq-step-off">
                                {prev ? `after ${prev.t}` : '1st pitch'} · {shortZoneLabel(p, data.throws)}
                              </div>
                              <div className="psq-step-sub">
                                {prettyDesc(p.desc)}
                                {p.ev != null ? ` · ${f1(p.ev)}` : ''}
                              </div>
                            </li>
                          )
                        })}
                      </ol>
                    </article>
                  )
                })}
                {!logPas.length && <p className="psq-note">No plate appearances match these filters.</p>}
              </div>
            ) : (
              <div className="psq-tbl-wrap">
                <table className="psq-tbl">
                  <thead>
                    <tr>
                      <th className="txt">Date &amp; Opp</th>
                      <th>Inn</th>
                      <th className="txt">Batter</th>
                      <th className="txt">Bases</th>
                      <th>Count</th>
                      <th>P#</th>
                      <th className="txt">Prior → Pitch</th>
                      <th>Velo</th>
                      <th className="txt">Location</th>
                      <th className="txt">Result</th>
                      <th>EV</th>
                      <th>xwOBA</th>
                      {data.hasSwings && <th>Bat Spd</th>}
                      <th className="txt">Clip</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reversedLogPitches.slice(curPage * PITCH_PAGE, (curPage + 1) * PITCH_PAGE).map(p => {
                      const prev = prevPitchMap.get(`${p.g}:${p.a}:${p.n}`)
                      const box = gameByPk.get(p.g)
                      return (
                        <tr key={`${p.g}-${p.a}-${p.n}`}>
                          <td className="txt">
                            <strong>{p.d}</strong> <span className="psq-opp">{box?.opp ?? ''}</span>
                          </td>
                          <td>
                            {p.tb ?? ''}
                            {p.inn}
                          </td>
                          <td className="txt">
                            {p.bName} <small className="psq-opp">({p.s})</small>
                          </td>
                          <td className="txt">
                            <span className="psq-base-cell">
                              <BaseDiamond ob={p.ob} size={16} />
                              <span>{baseLabel(p.ob)}</span>
                            </span>
                          </td>
                          <td>
                            <strong>
                              {p.b}-{p.k}
                            </strong>
                          </td>
                          <td>{p.n}</td>
                          <td className="txt">
                            {prev ? (
                              <span className="psq-seq-pair">
                                <span className="psq-opp">{prev} →</span>
                                <i className="psq-sw" style={{ background: pitchColor(p.t) }} />
                                {p.t}
                              </span>
                            ) : (
                              <span className="psq-seq-pair">
                                <i className="psq-sw" style={{ background: pitchColor(p.t) }} />
                                {p.t}
                              </span>
                            )}
                          </td>
                          <td>{f1(p.v)}</td>
                          <td className="txt">{shortZoneLabel(p, data.throws)}</td>
                          <td className="txt">{formatPitchOutcome(p)}</td>
                          <td>{f1(p.ev)}</td>
                          <td>{f3(p.xwoba)}</td>
                          {data.hasSwings && <td>{f1(p.bs)}</td>}
                          <td className="txt">
                            <a
                              className="psq-vid"
                              href={`/api/mlb/pitch-video?gamePk=${p.g}&ab=${p.a}&pn=${p.n}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Video ↗
                            </a>
                          </td>
                        </tr>
                      )
                    })}
                    {!reversedLogPitches.length && (
                      <tr>
                        <td colSpan={data.hasSwings ? 14 : 13} className="txt">
                          No pitches match these filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {totalPages > 1 && (
              <div className="psq-pager">
                <button type="button" disabled={curPage === 0} onClick={() => setLogPage(p => Math.max(0, p - 1))}>
                  ‹ Previous
                </button>
                <span>
                  Page {curPage + 1} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={curPage >= totalPages - 1}
                  onClick={() => setLogPage(p => Math.min(totalPages - 1, p + 1))}
                >
                  Next ›
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {/* ================================================================ TAB 3: CALL AN AT-BAT */}
      {tab === 'simulator' && (
        <SequenceBoard pitcher={pitcherId} name={name} throws={data.throws} arsenal={data.arsenal} isPro={isPro} />
      )}

      <p className="psq-foot">
        {data.season} through {data.through} · MLB Statcast &amp; Hawk-Eye · 2024-2026 count swing baselines · MLB xwOBA {MLB_XWOBA.toFixed(3)}.
      </p>
    </div>
  )
}

const CSS = `
.psq{display:grid;gap:20px;color:#1D1D1F;font-variant-numeric:tabular-nums;min-width:0;-webkit-font-smoothing:antialiased}
.psq button:active:not(:disabled){transform:scale(.98);transition:transform 100ms ease-out}
.psq-top-nav{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;border-bottom:1px solid rgba(29,29,31,.09)}
.psq-tabs{display:flex;gap:6px;overflow-x:auto;-webkit-overflow-scrolling:touch}
.psq-tabs button{min-height:44px;padding:0 14px;border:0;border-bottom:2.5px solid transparent;background:none;font:inherit;font-size:13.5px;font-weight:700;letter-spacing:-.01em;color:#6E6E73;cursor:pointer;white-space:nowrap;margin-bottom:-1px;display:inline-flex;align-items:center;gap:6px;transition:color .15s}
.psq-tabs button:hover{color:#1D1D1F}
.psq-tabs button small{font-size:9.5px;font-weight:800;letter-spacing:.08em;color:${C.orangeText}}
.psq-tabs button[aria-selected=true]{border-bottom-color:${C.orange};color:#1D1D1F}
.psq-lock{background:#F6F5F2;border-radius:12px;padding:28px;display:grid;gap:12px;justify-items:start}
.psq-lock p{margin:0;font-size:14px;color:#424245;line-height:1.55;max-width:600px}
.psq-lock-list{margin:4px 0 10px;padding-left:18px;display:grid;gap:6px;font-size:13.5px;color:#424245;line-height:1.5}
.psq-lock a{text-decoration:none;display:inline-flex;align-items:center}
.psq-card{background:${C.card};border:1px solid rgba(29,29,31,.08);border-radius:14px;padding:26px;display:grid;gap:18px;min-width:0;box-shadow:0 1px 2px rgba(29,29,31,.03)}
.psq-kick{font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${C.orangeText};margin-bottom:4px}
.psq-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap}
.psq-card h2{margin:0;font-size:22px;font-weight:800;letter-spacing:-.026em;color:#1D1D1F;line-height:1.18}
.psq-card h3{margin:0;font-size:18px;font-weight:800;letter-spacing:-.02em;color:#1D1D1F;line-height:1.22}
.psq-sub{margin:5px 0 0;font-size:13.5px;color:#6E6E73;line-height:1.5;max-width:740px}
.psq-note{margin:0;font-size:13.5px;color:#6E6E73}
.psq-filters{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.psq-tray{display:inline-flex;gap:3px;padding:3px;background:#F2F1ED;border-radius:10px}
.psq-tray button{min-height:38px;padding:0 13px;border:0;border-radius:8px;background:transparent;font:inherit;font-size:12.5px;font-weight:600;color:#424245;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s,box-shadow .15s}
.psq-tray button[aria-pressed=true]{background:${C.card};color:#1D1D1F;font-weight:700;box-shadow:0 1px 3px rgba(29,29,31,.1),0 0 0 .5px rgba(29,29,31,.06)}
.psq-sel-wrap{display:inline-flex;align-items:center}
.psq-sel{min-height:44px;padding:0 12px;border:1px solid rgba(29,29,31,.12);border-radius:10px;background:${C.card};font:inherit;font-size:12.5px;font-weight:600;color:#1D1D1F;max-width:240px}
.psq-clear{min-height:40px;padding:0 14px;border:1px solid rgba(29,29,31,.12);border-radius:10px;background:${C.card};color:${C.orangeText};font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
.psq-kpi-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid rgba(29,29,31,.08);border-bottom:1px solid rgba(29,29,31,.08);padding:16px 0;gap:0}
.psq-kpi-item{padding:0 18px;border-right:1px solid rgba(29,29,31,.08)}
.psq-kpi-item:first-child{padding-left:0}
.psq-kpi-item:last-child{border-right:0;padding-right:0}
.psq-kpi-l{font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#86868B}
.psq-kpi-v{font-size:28px;font-weight:800;line-height:1.1;margin-top:5px;display:flex;align-items:center;gap:8px;letter-spacing:-.03em;color:#1D1D1F}
.psq-kpi-s{font-size:12px;color:#6E6E73;margin-top:4px;line-height:1.4}
.psq-verdict{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.psq-verdict-col{background:#F6F5F2;border-radius:12px;padding:15px 16px}
.psq-verdict-tag{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#86868B}
.psq-verdict-tag.hot{color:${C.orangeText}}
.psq-verdict-h{font-size:14px;font-weight:700;letter-spacing:-.012em;color:#1D1D1F;margin-top:4px;line-height:1.32}
.psq-verdict-p{margin:5px 0 0;font-size:12.5px;color:#424245;line-height:1.5}
.psq-hotspots{border-top:1px solid rgba(29,29,31,.08);padding-top:14px;display:grid;gap:9px}
.psq-hot-lbl{font-size:10.5px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#86868B}
.psq-hot-row{display:flex;flex-wrap:wrap;gap:8px}
.psq-hot-btn{min-height:44px;padding:8px 14px;border:0;border-radius:10px;background:#F6F5F2;text-align:left;cursor:pointer;font:inherit;display:grid;gap:2px;transition:background .15s,box-shadow .15s}
.psq-hot-btn:hover{background:#EFECE6}
.psq-hot-btn.on{background:${C.orangeTint};box-shadow:inset 0 0 0 1.5px ${C.orange}}
.psq-hot-top{font-size:12.5px;color:#1D1D1F}
.psq-hot-val{font-size:11.5px;font-weight:700;color:${C.orangeText}}
.psq-grid-2{display:grid;grid-template-columns:minmax(0,1.32fr) minmax(360px,410px);gap:24px;align-items:start}
.psq-split-2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start}
.psq-tbl-wrap{overflow:auto;-webkit-overflow-scrolling:touch}
.psq-tbl{width:100%;border-collapse:collapse;font-size:12.5px;white-space:nowrap}
.psq-tbl thead th{position:sticky;top:0;z-index:2;background:${C.card};font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#86868B;padding:9px 10px;text-align:right;border-bottom:1.25px solid #1D1D1F}
.psq-tbl tbody td{padding:10px 10px;border-bottom:1px solid rgba(29,29,31,.07);text-align:right;color:#424245;background:${C.card}}
.psq-tbl .txt{text-align:left}
.psq-tbl th:first-child,.psq-tbl td:first-child{position:sticky;left:0;z-index:1;padding-left:2px}
.psq-tbl thead th:first-child{z-index:3}
.psq-tbl tbody tr:nth-child(even) td{background:#FAF9F7}
.psq-tbl tbody tr.thin td{opacity:.46}
.psq-tbl tbody tr.click{cursor:pointer}
.psq-tbl tbody tr.click:hover td{background:#F5F4F0}
.psq-tbl tbody tr.sel td{background:${C.orangeTint}}
.psq-tbl tbody tr.tot td{background:#F6F5F2;border-top:1.25px solid rgba(29,29,31,.14);color:#1D1D1F}
.psq-pitch-picks{display:flex;flex-wrap:wrap;gap:8px}
.psq-pitch-btn{min-height:42px;padding:0 14px;border:0;border-radius:10px;background:#F6F5F2;font:inherit;font-size:12.5px;font-weight:700;color:#1D1D1F;cursor:pointer;display:inline-flex;align-items:center;gap:7px;transition:background .15s,box-shadow .15s}
.psq-pitch-btn small{font-size:11px;font-weight:600;color:#86868B}
.psq-pitch-btn:hover{background:#EEECE6}
.psq-pitch-btn.on{background:${C.card};color:${C.orangeText};box-shadow:0 1px 3px rgba(29,29,31,.1),inset 0 0 0 1.5px ${C.orange}}
.psq-sub-h{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#86868B;margin-bottom:10px}
.psq-matrix tbody td.click{cursor:pointer;border-left:1px solid rgba(29,29,31,.07);padding:11px 14px}
.psq-matrix tbody td.click:hover{background:#F5F4F0}
.psq-matrix tbody td.sel{background:${C.orangeTint};box-shadow:inset 0 0 0 1.5px ${C.orange}}
.psq-mx-cell{display:grid;gap:2px}
.psq-mx-top{display:flex;align-items:center;gap:8px;font-size:12.5px;color:#1D1D1F}
.psq-mx-val{font-size:11.5px;font-weight:700}
.psq-ct{font-weight:800;color:#1D1D1F}
.psq-mix-cell{display:flex;align-items:center;gap:7px;min-width:88px}
.psq-mix-cell small{font-size:11px;font-weight:700;color:#424245}
.psq-stack{display:flex;width:54px;height:6px;border-radius:999px;overflow:hidden;background:#ECEAE4;flex-shrink:0}
.psq-stack span{display:block;height:100%}
.psq-sw{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:middle;flex-shrink:0}
.psq-sw.lg{width:10px;height:10px;margin-right:0}
.psq-read{font-size:11px;font-weight:700;color:#86868B}
.psq-read.hot{color:${C.orangeText}}
.psq-read.warn{color:#9A5B13}
.psq-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.psq-pdf-btn{min-height:40px;padding:0 16px;border:1px solid rgba(29,29,31,.14);border-radius:10px;background:${C.card};color:#1D1D1F;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap;margin-bottom:5px;text-decoration:none;display:inline-flex;align-items:center;transition:background .15s,opacity .15s}
.psq-pdf-btn:hover{background:#F6F5F2}
.psq-pdf-btn.pri{background:#1D1D1F;border-color:#1D1D1F;color:#fff}
.psq-pdf-btn.pri:hover{background:#343438;border-color:#343438}
.psq-pdf-btn:disabled{opacity:.5;cursor:default}
.psq-pdf-sm{min-height:32px;padding:0 10px;border:0;border-radius:8px;background:#F2F1ED;color:#1D1D1F;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s}
.psq-pdf-sm:hover{background:${C.orangeTint};color:${C.orangeText}}
.psq-timeline{background:#F6F5F2;border-radius:12px;padding:14px 16px 10px;display:grid;gap:8px}
.psq-tl-svg{width:100%;height:96px;display:block}
.psq-tl-leg{display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:11.5px;color:#6E6E73}
.psq-base-cell{display:inline-flex;align-items:center;gap:6px}
.psq-seq-pair{display:inline-flex;align-items:center;gap:4px;font-weight:700;color:#1D1D1F}
.psq-arr{color:#86868B;margin:0 2px}
.psq-opp{color:#86868B;font-weight:500}
.psq-dec{font-weight:800;color:${C.orangeText}}
.psq-pa-list{display:grid;gap:0;border-top:1px solid rgba(29,29,31,.08)}
.psq-pa{border-bottom:1px solid rgba(29,29,31,.08);padding:16px 0;display:grid;gap:11px}
.psq-pa-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px}
.psq-pa-who,.psq-pa-right{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.psq-pa-date{font-weight:700;color:#6E6E73}
.psq-pa-inn{font-size:11px;font-weight:700;color:#424245;background:#F2F1ED;padding:3px 8px;border-radius:6px}
.psq-pa-meta{font-size:12px;color:#86868B}
.psq-pa-res{font-weight:800}
.psq-vid{font-size:12px;font-weight:700;color:${C.orangeText};text-decoration:none;min-height:32px;display:inline-flex;align-items:center}
.psq-vid:hover{text-decoration:underline}
.psq-seq-strip{list-style:none;margin:0;padding:0;display:flex;gap:8px;overflow-x:auto;-webkit-overflow-scrolling:touch}
.psq-seq-strip li{flex:0 0 156px;border:0;border-top:3px solid #D6D3CC;border-radius:10px;padding:9px 11px;background:#F6F5F2}
.psq-seq-strip li.match{background:${C.orangeTint}}
.psq-step-top{display:flex;justify-content:space-between;font-size:11px;font-weight:700;color:#86868B}
.psq-seq-strip b{display:block;font-size:12.5px;color:#1D1D1F;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.psq-step-off{font-size:10.5px;font-weight:600;color:#6E6E73;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.psq-step-sub{font-size:11px;color:#424245;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.psq-pager{display:flex;align-items:center;gap:10px;font-size:12.5px;color:#6E6E73}
.psq-pager button{min-height:44px;padding:0 16px;border:1px solid rgba(29,29,31,.12);border-radius:10px;background:${C.card};color:#1D1D1F;font:inherit;font-weight:700;cursor:pointer}
.psq-pager button:disabled{color:#B8B4AC;cursor:default}
.psq-foot{margin:0;font-size:11.5px;color:#86868B;line-height:1.5}
@media(prefers-reduced-motion:reduce){.psq button:active:not(:disabled){transform:none}}
@media(max-width:1180px){.psq-grid-2,.psq-split-2{grid-template-columns:minmax(0,1fr)}.psq-verdict{grid-template-columns:minmax(0,1fr)}}
@media(max-width:840px){.psq-kpi-strip{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 0}.psq-kpi-item:nth-child(2){border-right:0}}
@media(max-width:599px){.psq-card{padding:18px}.psq-kpi-strip{grid-template-columns:minmax(0,1fr)}.psq-kpi-item{padding:10px 0;border-right:0;border-bottom:1px solid rgba(29,29,31,.08)}.psq-kpi-item:last-child{border-bottom:0}.psq-sel{max-width:100%}}
`
