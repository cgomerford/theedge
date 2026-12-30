// src/lib/lab-profile/pitcher-game-pdf.ts
//
// Apple-designed MLB Front-Office Pitcher Scouting Dossier (pure vector jsPDF).
// Aesthetic principles:
//   - Pure white gallery canvas, generous 44pt margins, zero heavy black header slabs.
//   - Borderless alabaster surfaces (#F6F5F2, r=10pt) with airy whitespace instead of boxed grids.
//   - Optical typography hierarchy (30pt display name, 21pt floating hero metrics, 9pt leaded prose).
//   - Spec-sheet tables (no dark header blocks, 0.8pt ink hairline, generous row height, circular dots).
//   - Full MLB pitcher dossier breadth:
//       Chapter 1: Cover, Hero Metrics, Executive Scouting Brief, MLB Percentile Spectrum & Interactive TOC
//       Chapter 2: Pitch Movement Profile (HB vs IVB), Location Clusters & Arsenal Physics Spec Sheet
//       Chapter 3: Counts, Zones, All 8 Base-Runner States, Platoon, TTO & Inning Progression
//       Chapter 4: Dedicated Full-Page Dossier per Pitch (Cluster Map, 17-Zone Heatmap, Setup & Location Transitions)
//       Chapter 5: Sequencing Architecture, Pitch + Location Plane Shifts, Monthly Trend & Linked Outing Index
//       Chapter 6: Full Game-by-Game Deep Reports (Overview, Per-Pitch Cards, Sequences, Location Pairs & Pitch Log)

import type { jsPDF } from 'jspdf'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { INNER, LAYOUT, ZONES17, inStrikeZone, zoneName, zoneOf, type Zone17 } from '@/lib/pitching-lab/zones17'
import { PITCHER_TRACE } from '@/components/pitching-lab/dashboard/pitcherTrace'
import type {
  PitcherSequenceData,
  SeqArsenalShape,
  SeqGameBox,
  SeqHandoffApp,
  SeqLeagueSlice,
  SeqLeagueZoneCell,
  SeqPercentile,
  SeqPitchRow,
} from './pitcher-sequencing'

const PAGE_W = 612
const PAGE_H = 792
const M = 42
const CW = PAGE_W - M * 2 // 528 pt airy gallery canvas

// Apple editorial palette
const INK: [number, number, number] = [29, 29, 31] // #1D1D1F
const BODY: [number, number, number] = [66, 66, 69] // #424245
const MUTE: [number, number, number] = [134, 134, 139] // #86868B
const LINE: [number, number, number] = [232, 230, 225] // #E8E6E1
const HAIR: [number, number, number] = [214, 211, 204]
const SURFACE: [number, number, number] = [246, 245, 242] // #F6F5F2 alabaster
const WASH: [number, number, number] = [250, 249, 247] // ultra-light row tint
const ACCENT: [number, number, number] = [232, 78, 27] // refined signal orange
const BLUE: [number, number, number] = [0, 113, 227] // Apple cerulean
const CORAL_SOFT: [number, number, number] = [251, 217, 206]
const CORAL_MID: [number, number, number] = [253, 236, 230]
const BLUE_SOFT: [number, number, number] = [214, 232, 252]
const BLUE_MID: [number, number, number] = [235, 244, 254]

const ALL_COUNTS = ['0-0', '1-0', '2-0', '3-0', '0-1', '1-1', '2-1', '3-1', '0-2', '1-2', '2-2', '3-2'] as const
const HITTER_COUNTS = new Set(['1-0', '2-0', '3-0', '2-1', '3-1'])
const AHEAD_COUNTS = new Set(['0-1', '0-2', '1-2'])
const MLB_SWING_BY_COUNT: Record<string, number> = {
  '0-0': 0.29, '1-0': 0.43, '2-0': 0.47, '3-0': 0.10,
  '0-1': 0.47, '1-1': 0.51, '2-1': 0.55, '3-1': 0.55,
  '0-2': 0.53, '1-2': 0.57, '2-2': 0.61, '3-2': 0.67,
}

const SWING_DESC = new Set([
  'swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip', 'hit_into_play', 'foul_bunt', 'missed_bunt',
])
const WHIFF_DESC = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip'])
const CSW_DESC = new Set(['called_strike', 'swinging_strike', 'swinging_strike_blocked', 'foul_tip'])
const STRIKE_DESC = new Set([
  'called_strike', 'swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip', 'hit_into_play', 'foul_bunt', 'missed_bunt',
])

const isSwing = (d: string) => SWING_DESC.has(d)
const isWhiff = (d: string) => WHIFF_DESC.has(d)
const isCsw = (d: string) => CSW_DESC.has(d)
const isStrike = (d: string) => STRIKE_DESC.has(d)
const isBip = (d: string) => d === 'hit_into_play'
const isInZone = (z: number | null) => z != null && z >= 1 && z <= 9

const f3 = (v: number | null | undefined) => (v == null ? '-' : v.toFixed(3).replace(/^0/, ''))
const f2 = (v: number | null | undefined) => (v == null ? '-' : v.toFixed(2))
const f1 = (v: number | null | undefined) => (v == null ? '-' : v.toFixed(1))
const pc = (v: number | null | undefined) => (v == null ? '-' : `${Math.round(v * 100)}%`)
const pc1 = (v: number | null | undefined) => (v == null ? '-' : `${(v * 100).toFixed(1)}%`)

function fmtIp(outs: number | null): string {
  if (outs == null) return '-'
  return `${Math.floor(outs / 3)}.${outs % 3}`
}

function baseLabel(ob: number): string {
  if (ob === 0) return 'Empty'
  if (ob === 7) return 'Loaded'
  const p: string[] = []
  if (ob & 1) p.push('1B')
  if (ob & 2) p.push('2B')
  if (ob & 4) p.push('3B')
  return p.join(' & ')
}

function prettyDesc(d: string): string {
  if (d === 'called_strike') return 'Called Strike'
  if (d === 'swinging_strike' || d === 'swinging_strike_blocked') return 'Swing & Whiff'
  if (d === 'foul_tip' || d === 'bunt_foul_tip') return 'Foul Tip'
  if (d === 'hit_into_play') return 'In Play'
  if (d === 'blocked_ball') return 'Blocked Ball'
  return d.replace(/_/g, ' ').replace(/\b\w/g, m => m.toUpperCase())
}

function prettyRes(r: string): string {
  return r ? r.replace(/_/g, ' ').replace(/\b\w/g, m => m.toUpperCase()) : ''
}

function formatPitchEvent(p: SeqPitchRow, compact = false): string {
  if (p.res === 'strikeout' || p.res === 'strikeout_double_play') {
    const base = compact ? 'K' : 'Strikeout'
    if (isWhiff(p.desc)) return `${base} (Whiff)`
    if (p.desc === 'called_strike') return `${base} (${compact ? 'Look' : 'Looking'})`
    if (p.desc === 'foul_tip' || p.desc === 'bunt_foul_tip') return `${base} (Foul Tip)`
    return base
  }
  if (p.res) {
    const raw = prettyRes(p.res)
    if (!compact) return raw
    return raw.replace('Grounded Into Double Play', 'GIDP').replace('Field Out', 'Out')
  }
  return prettyDesc(p.desc)
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ]
  }
  const n = parseInt(clean.slice(0, 6), 16)
  if (!Number.isFinite(n)) return [120, 110, 100]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mixLight(rgb: [number, number, number], alpha = 0.14): [number, number, number] {
  return [
    Math.round(255 * (1 - alpha) + rgb[0] * alpha),
    Math.round(255 * (1 - alpha) + rgb[1] * alpha),
    Math.round(255 * (1 - alpha) + rgb[2] * alpha),
  ]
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

function shortPitchName(code: string, pitchNames: Record<string, string>): string {
  const full = pitchNames[code] ?? pitchLabel(code)
  return full
    .replace('4-Seam Fastball', '4-Seam')
    .replace('Four-Seam Fastball', '4-Seam')
    .replace('Knuckle Curve', 'Knuckle-Curve')
    .replace('Split-Finger', 'Splitter')
}
function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

function fmtPctValue(p: SeqPercentile): string {
  if (p.value == null) return '-'
  if (p.key === 'xera' || p.key === 'era' || p.key === 'fip') return f2(p.value)
  if (p.key === 'xwoba') return f3(p.value)
  if (p.key === 'velo') return `${f1(p.value)} mph`
  return pc1(p.value)
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}

/* ------------------------------------------------------------------ aggregation helpers */
const NON_PA_EVENTS = new Set([
  'caught_stealing_2b', 'caught_stealing_3b', 'caught_stealing_home',
  'pickoff_1b', 'pickoff_2b', 'pickoff_3b', 'pickoff_caught_stealing_2b', 'pickoff_caught_stealing_3b', 'pickoff_caught_stealing_home',
  'stolen_base_2b', 'stolen_base_3b', 'stolen_base_home', 'other_out',
  'wild_pitch', 'passed_ball', 'balk', 'game_advisory', 'ejection', 'runner_double_play',
])

function aggPitches(ps: SeqPitchRow[]) {
  let n = 0, swings = 0, whiffs = 0, csw = 0, inZone = 0, zSwings = 0, outZone = 0, oSwings = 0
  let veloSum = 0, veloN = 0, maxVelo: number | null = null
  let bip = 0, evSum = 0, evN = 0, hard = 0, barrels = 0
  let laN = 0, gb = 0, ld = 0, fb = 0
  let xwSum = 0, wSum = 0, den = 0, bsSum = 0, bsN = 0
  let pa = 0, ab = 0, hits = 0, tb = 0, hr = 0, ks = 0, bb = 0, hbp = 0, sf = 0
  const types = new Map<string, number>()

  for (const p of ps) {
    n++
    types.set(p.t, (types.get(p.t) ?? 0) + 1)
    const sw = isSwing(p.desc)
    if (sw) swings++
    if (isWhiff(p.desc)) whiffs++
    if (isCsw(p.desc)) csw++
    if (isInZone(p.z)) {
      inZone++
      if (sw) zSwings++
    } else if (p.z != null) {
      outZone++
      if (sw) oSwings++
    }
    if (p.v != null) {
      veloSum += p.v
      veloN++
      if (maxVelo == null || p.v > maxVelo) maxVelo = p.v
    }
    if (isBip(p.desc)) {
      bip++
      if (p.ev != null) {
        evSum += p.ev
        evN++
        if (p.ev >= 95) hard++
      }
      if (p.brl) barrels++
      if (p.la != null) {
        laN++
        if (p.la < 10) gb++
        else if (p.la <= 25) ld++
        else fb++
      }
    }
    if (p.den > 0) {
      den += p.den
      if (p.woba != null) wSum += p.woba * p.den
      const xw = p.xwoba ?? p.woba
      if (xw != null) xwSum += xw * p.den
    }
    if (p.bs != null) {
      bsSum += p.bs
      bsN++
    }
    const r = p.res
    if (r && !NON_PA_EVENTS.has(r)) {
      pa++
      if (r === 'single') { ab++; hits++; tb += 1 }
      else if (r === 'double') { ab++; hits++; tb += 2 }
      else if (r === 'triple') { ab++; hits++; tb += 3 }
      else if (r === 'home_run') { ab++; hits++; tb += 4; hr++ }
      else if (r === 'walk' || r === 'intent_walk') { bb++ }
      else if (r === 'hit_by_pitch') { hbp++ }
      else if (r === 'sac_fly' || r === 'sac_fly_double_play') { sf++ }
      else if (r === 'sac_bunt' || r === 'sac_bunt_double_play' || r === 'catcher_interf') {
        // PA only
      } else {
        ab++
        if (r.startsWith('strikeout')) ks++
      }
    }
  }

  const sorted = [...types.entries()].sort((x, y) => y[1] - x[1])
  const top = sorted[0] ?? null
  let entropy = 0
  if (n > 0) {
    for (const [, cnt] of sorted) {
      const share = cnt / n
      if (share > 0) entropy -= share * Math.log(share)
    }
  }
  const effPitches = n > 0 ? Math.exp(entropy) : null
  const ba = ab > 0 ? hits / ab : null
  const obpDen = ab + bb + hbp + sf
  const obp = obpDen > 0 ? (hits + bb + hbp) / obpDen : null
  const slg = ab > 0 ? tb / ab : null
  const ops = obp != null && slg != null ? obp + slg : null
  const iso = slg != null && ba != null ? slg - ba : null
  const babipDen = ab - ks - hr + sf
  const babip = babipDen > 0 ? (hits - hr) / babipDen : null

  return {
    n, swings, sorted, bip, pa, ab, hits, tb, hr, ks, bb, hbp, sf,
    zN: inZone, oN: outZone, zSwings, oSwings, effPitches,
    topCode: top ? top[0] : null,
    topShare: top && n ? top[1] / n : null,
    avgVelo: veloN ? veloSum / veloN : null,
    maxVelo,
    zonePct: n ? inZone / n : null,
    swingPct: n ? swings / n : null,
    zSwPct: inZone ? zSwings / inZone : null,
    oSwPct: outZone ? oSwings / outZone : null,
    whiffPct: swings ? whiffs / swings : null,
    cswPct: n ? csw / n : null,
    ba, obp, slg, ops, iso, babip,
    kPct: pa > 0 ? ks / pa : null,
    bbPct: pa > 0 ? bb / pa : null,
    xwoba: den >= 1 ? xwSum / den : null,
    woba: den >= 1 ? wSum / den : null,
    den,
    avgEv: evN ? evSum / evN : null,
    hardPct: evN ? hard / evN : null,
    barrelPct: bip > 0 ? barrels / bip : null,
    gbPct: laN > 0 ? gb / laN : null,
    ldPct: laN > 0 ? ld / laN : null,
    fbPct: laN > 0 ? fb / laN : null,
    batSpeed: bsN ? bsSum / bsN : null,
  }
}

type AggStats = ReturnType<typeof aggPitches>

/** Pitch-mix predictability (strictly based on selection concentration, never masked by good outcomes). */
function classifyPredictability(topShare: number | null, n: number): 'Predictable' | 'Heavy Lean' | 'Leaning' | 'Mixed' | 'Low n' {
  if (n < 12 || topShare == null) return 'Low n'
  if (topShare >= 0.58) return 'Predictable'
  if (topShare >= 0.48) return 'Heavy Lean'
  if (topShare >= 0.38) return 'Leaning'
  return 'Mixed'
}

/** Hitter attack signal compared against handedness-matched MLB count baselines. */
function classifyAttack(
  s: AggStats,
  mlb: SeqLeagueSlice | undefined,
  fallbackSw: number,
): 'Ambushed' | 'Passive' | 'Controlled' | 'Neutral' | 'Low n' {
  if (s.n < 12) return 'Low n'
  const mlbZSw = mlb?.zSwPct
  const mlbSw = mlb?.swPct ?? fallbackSw
  const mlbXw = mlb?.xwoba ?? 0.315
  const zDiff = s.zSwPct != null && mlbZSw != null ? s.zSwPct - mlbZSw : null
  const swDiff = s.swingPct != null ? s.swingPct - mlbSw : null
  const xwDiff = s.xwoba != null && s.den >= 5 ? s.xwoba - mlbXw : null
  if (xwDiff != null && xwDiff >= 0.065 && ((zDiff ?? 0) >= 0.03 || (swDiff ?? 0) >= 0.03 || s.xwoba! >= 0.42)) {
    return 'Ambushed'
  }
  if (zDiff != null && zDiff <= -0.07) return 'Passive'
  if (swDiff != null && swDiff <= -0.07) return 'Passive'
  if (xwDiff != null && xwDiff <= -0.065) return 'Controlled'
  return 'Neutral'
}

function outsLabel(o: number | null): string {
  if (o == null) return ''
  return o === 1 ? '1 out' : `${o} outs`
}

function marginLabel(m: number | null): string {
  if (m == null) return ''
  if (m === 0) return 'Tied'
  return m > 0 ? `Up ${m}` : `Down ${Math.abs(m)}`
}

type PdfChapterKey =
  | 'cover'
  | 'executive'
  | 'movement'
  | 'counts'
  | 'attack'
  | 'situations'
  | 'leverage'
  | 'handoffs'
  | 'pitches'
  | 'sequences'
  | 'locations'
  | 'hitters'
  | 'trends'
  | 'games'

type DeferredLink = {
  page: number
  x: number
  y: number
  w: number
  h: number
  kind: 'chapter' | 'game' | 'url'
  chapter?: PdfChapterKey
  gamePk?: number
  url?: string
  /** Optional page-number label stamped once internal page targets are finalized. */
  pageTag?: { x: number; y: number; prefix?: string; align?: 'left' | 'right'; fallback?: string }
}

type LinkCtx = {
  chapterPages: Partial<Record<PdfChapterKey, number>>
  gamePages: Map<number, number>
  gameMap: Map<number, SeqGameBox>
  links: DeferredLink[]
  hasGameSections: boolean
}

function createLinkCtx(games: SeqGameBox[], hasGameSections: boolean): LinkCtx {
  const gameMap = new Map<number, SeqGameBox>()
  for (const g of games) gameMap.set(g.g, g)
  return { chapterPages: {}, gamePages: new Map(), gameMap, links: [], hasGameSections }
}

function mlbGamedayUrl(gamePk: number): string {
  return `https://www.mlb.com/gameday/${gamePk}`
}

function addChapterLink(
  doc: jsPDF,
  ctx: LinkCtx,
  x: number,
  y: number,
  w: number,
  h: number,
  chapter: PdfChapterKey,
  pageTag?: DeferredLink['pageTag'],
) {
  ctx.links.push({ page: doc.getNumberOfPages(), x, y, w, h, kind: 'chapter', chapter, pageTag })
}

function addGameLink(
  doc: jsPDF,
  ctx: LinkCtx,
  x: number,
  y: number,
  w: number,
  h: number,
  gamePk: number,
  pageTag?: DeferredLink['pageTag'],
) {
  ctx.links.push({ page: doc.getNumberOfPages(), x, y, w, h, kind: 'game', gamePk, pageTag })
}

function addUrlLink(doc: jsPDF, ctx: LinkCtx, x: number, y: number, w: number, h: number, url: string) {
  ctx.links.push({ page: doc.getNumberOfPages(), x, y, w, h, kind: 'url', url })
}

function applyDeferredLinks(doc: jsPDF, ctx: LinkCtx) {
  for (const l of ctx.links) {
    doc.setPage(l.page)
    if (l.kind === 'url' && l.url) {
      doc.link(l.x, l.y, l.w, l.h, { url: l.url })
      continue
    }
    if (l.kind === 'chapter' && l.chapter) {
      const target = ctx.chapterPages[l.chapter]
      if (target != null) {
        doc.link(l.x, l.y, l.w, l.h, { pageNumber: target })
        if (l.pageTag) {
          doc.setFont('helvetica', 'bold')
          doc.setFontSize(6.5)
          doc.setTextColor(...BLUE)
          doc.text(`${l.pageTag.prefix ?? 'p.'}${target}`, l.pageTag.x, l.pageTag.y, {
            align: l.pageTag.align ?? 'left',
          })
        }
      }
      continue
    }
    if (l.kind === 'game' && l.gamePk != null) {
      const target = ctx.hasGameSections ? ctx.gamePages.get(l.gamePk) : undefined
      if (target != null) {
        doc.link(l.x, l.y, l.w, l.h, { pageNumber: target })
        if (l.pageTag) {
          doc.setFont('helvetica', 'bold')
          doc.setFontSize(6.4)
          doc.setTextColor(...BLUE)
          doc.text(`${l.pageTag.prefix ?? 'p.'}${target}`, l.pageTag.x, l.pageTag.y, {
            align: l.pageTag.align ?? 'left',
          })
        }
      } else {
        doc.link(l.x, l.y, l.w, l.h, { url: mlbGamedayUrl(l.gamePk) })
        if (l.pageTag && l.pageTag.fallback) {
          doc.setFont('helvetica', 'bold')
          doc.setFontSize(6.4)
          doc.setTextColor(...BLUE)
          doc.text(l.pageTag.fallback, l.pageTag.x, l.pageTag.y, {
            align: l.pageTag.align ?? 'left',
          })
        }
      }
    }
  }
}

type LocBucket = 'Up' | 'Down' | 'Arm' | 'Glove' | 'Heart'

/** Maps a pitch coordinate to a 5-region scouting bucket aligned with Statcast 17-zone boundaries. */
function locBucket(p: SeqPitchRow, throws: 'L' | 'R'): LocBucket | null {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.pz)) return null
  if (p.pz > 2.833) return 'Up'
  if (p.pz < 2.167) return 'Down'
  const armX = throws === 'R' ? -p.x : p.x // positive = arm-side, negative = glove-side
  if (armX > 0.277) return 'Arm'
  if (armX < -0.277) return 'Glove'
  return 'Heart'
}

type PairRow = {
  prev: string
  next: string
  n: number
  followShare: number
  swingPct: number | null
  whiffPct: number | null
  ba: number | null
  slg: number | null
  woba: number | null
  xwoba: number | null
  avgEv: number | null
  hardPct: number | null
  den: number
  ks: number
  hits: number
  sampleGamePk: number | null
}

function pickRepresentativePitch(list: SeqPitchRow[], aggXwoba: number | null): SeqPitchRow | null {
  if (!list.length) return null
  // For damage sequences, jump to the hardest-hit example so scouts verify the exact damage PA
  if (aggXwoba != null && aggXwoba >= 0.36) {
    const hardest = [...list].filter(p => p.ev != null).sort((a, b) => (b.ev ?? 0) - (a.ev ?? 0))[0]
    if (hardest) return hardest
  }
  // For pitcher-edge sequences, prefer the most recent strikeout, then most recent whiff/BIP
  if (aggXwoba != null && aggXwoba <= 0.28) {
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].res.startsWith('strikeout')) return list[i]
    }
  }
  // Otherwise pick the most recent decisive PA-ending pitch
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i]
    if (p.res && (p.res.startsWith('strikeout') || p.ev != null)) return p
  }
  return list[list.length - 1]
}

function buildPairs(ps: SeqPitchRow[]): PairRow[] {
  const map = new Map<string, { prev: string; next: string; list: SeqPitchRow[] }>()
  const prevTotals = new Map<string, number>()
  for (let i = 1; i < ps.length; i++) {
    const prev = ps[i - 1]
    const curr = ps[i]
    if (prev.g !== curr.g || prev.a !== curr.a || curr.n !== prev.n + 1) continue
    prevTotals.set(prev.t, (prevTotals.get(prev.t) ?? 0) + 1)
    const k = `${prev.t}->${curr.t}`
    let rec = map.get(k)
    if (!rec) {
      rec = { prev: prev.t, next: curr.t, list: [] }
      map.set(k, rec)
    }
    rec.list.push(curr)
  }
  return [...map.values()]
    .sort((a, b) => b.list.length - a.list.length)
    .map(r => {
      const s = aggPitches(r.list)
      const rep = pickRepresentativePitch(r.list, s.xwoba)
      return {
        prev: r.prev, next: r.next, n: s.n,
        followShare: s.n / (prevTotals.get(r.prev) || s.n),
        swingPct: s.swingPct, whiffPct: s.whiffPct, ba: s.ba, slg: s.slg, woba: s.woba, xwoba: s.xwoba,
        avgEv: s.avgEv, hardPct: s.hardPct, den: s.den, ks: s.ks, hits: s.hits,
        sampleGamePk: rep ? rep.g : null,
      }
    })
}

type PitchLocPairRow = {
  prev: string
  prevLoc: LocBucket
  next: string
  nextLoc: LocBucket
  n: number
  avgDzIn: number
  avgDxIn: number
  swingPct: number | null
  whiffPct: number | null
  ba: number | null
  slg: number | null
  woba: number | null
  xwoba: number | null
  avgEv: number | null
  hardPct: number | null
  den: number
  ks: number
  hits: number
  sample: SeqPitchRow | null
}

function buildPitchLocPairs(ps: SeqPitchRow[], throws: 'L' | 'R'): PitchLocPairRow[] {
  const map = new Map<
    string,
    { prev: string; prevLoc: LocBucket; next: string; nextLoc: LocBucket; list: SeqPitchRow[]; dzSum: number; dxSum: number }
  >()
  for (let i = 1; i < ps.length; i++) {
    const prev = ps[i - 1], curr = ps[i]
    if (prev.g !== curr.g || prev.a !== curr.a || curr.n !== prev.n + 1) continue
    const pLoc = locBucket(prev, throws)
    const cLoc = locBucket(curr, throws)
    if (!pLoc || !cLoc) continue
    const k = `${prev.t}|${pLoc}->${curr.t}|${cLoc}`
    let rec = map.get(k)
    if (!rec) {
      rec = { prev: prev.t, prevLoc: pLoc, next: curr.t, nextLoc: cLoc, list: [], dzSum: 0, dxSum: 0 }
      map.set(k, rec)
    }
    const armSign = throws === 'R' ? -1 : 1
    rec.dzSum += (curr.pz - prev.pz) * 12
    rec.dxSum += (curr.x - prev.x) * armSign * 12
    rec.list.push(curr)
  }
  return [...map.values()]
    .sort((a, b) => b.list.length - a.list.length)
    .map(r => {
      const s = aggPitches(r.list)
      return {
        prev: r.prev,
        prevLoc: r.prevLoc,
        next: r.next,
        nextLoc: r.nextLoc,
        n: s.n,
        avgDzIn: r.dzSum / r.list.length,
        avgDxIn: r.dxSum / r.list.length,
        swingPct: s.swingPct,
        whiffPct: s.whiffPct,
        ba: s.ba,
        slg: s.slg,
        woba: s.woba,
        xwoba: s.xwoba,
        avgEv: s.avgEv,
        hardPct: s.hardPct,
        den: s.den,
        ks: s.ks,
        hits: s.hits,
        sample: pickRepresentativePitch(r.list, s.xwoba),
      }
    })
}

type PlaneShiftBucket = {
  label: string
  rule: string
  n: number
  swingPct: number | null
  whiffPct: number | null
  slg: number | null
  woba: number | null
  xwoba: number | null
  avgEv: number | null
}

function buildPlaneShiftSummary(ps: SeqPitchRow[], throws: 'L' | 'R'): PlaneShiftBucket[] {
  const vertical: SeqPitchRow[] = []
  const horizontal: SeqPitchRow[] = []
  const repeat: SeqPitchRow[] = []
  const intoHeart: SeqPitchRow[] = []

  for (let i = 1; i < ps.length; i++) {
    const prev = ps[i - 1], curr = ps[i]
    if (prev.g !== curr.g || prev.a !== curr.a || curr.n !== prev.n + 1) continue
    if (!Number.isFinite(prev.x) || !Number.isFinite(prev.pz) || !Number.isFinite(curr.x) || !Number.isFinite(curr.pz)) continue
    const dz = Math.abs(curr.pz - prev.pz) * 12
    const dx = Math.abs(curr.x - prev.x) * 12
    const sep = Math.hypot(dx, dz)
    const cLoc = locBucket(curr, throws)
    if (cLoc === 'Heart') intoHeart.push(curr)
    if (dz >= 12) vertical.push(curr)
    else if (dx >= 10) horizontal.push(curr)
    else if (sep < 10) repeat.push(curr)
  }

  const mk = (label: string, rule: string, arr: SeqPitchRow[]): PlaneShiftBucket => {
    const s = aggPitches(arr)
    return { label, rule, n: s.n, swingPct: s.swingPct, whiffPct: s.whiffPct, slg: s.slg, woba: s.woba, xwoba: s.xwoba, avgEv: s.avgEv }
  }
  return [
    mk('Vertical Plane Shift', '|dZ| >= 12 in (eye-level change)', vertical),
    mk('Cross-Plate Shift', '|dX| >= 10 in (horizontal move)', horizontal),
    mk('Same-Region Repeat', '< 10 in separation from prior', repeat),
    mk('Follow-Up to Heart', 'Next pitch leaks middle-middle', intoHeart),
  ]
}

type LocationContrast = {
  prev: string
  next: string
  best: PitchLocPairRow
  worst: PitchLocPairRow
  deltaXwoba: number
}

/** Finds pitch-to-pitch pairs where target location creates the largest xwOBA separation.
 *  Prefers samples with >= 10 pitches and >= 4 PA outcomes so noisy 1-AB spikes don't dominate. */
function buildLocationContrasts(locPairs: PitchLocPairRow[], minN = 10): LocationContrast[] {
  const run = (nFloor: number, denFloor: number) => {
    const byPitchPair = new Map<string, PitchLocPairRow[]>()
    for (const r of locPairs) {
      if (r.n < nFloor || r.xwoba == null || r.den < denFloor) continue
      const k = `${r.prev}->${r.next}`
      let a = byPitchPair.get(k)
      if (!a) { a = []; byPitchPair.set(k, a) }
      a.push(r)
    }
    const out: LocationContrast[] = []
    for (const rows of byPitchPair.values()) {
      if (rows.length < 2) continue
      const sorted = [...rows].sort((a, b) => (a.xwoba ?? 0) - (b.xwoba ?? 0))
      const best = sorted[0]
      const worst = sorted[sorted.length - 1]
      const delta = (worst.xwoba ?? 0) - (best.xwoba ?? 0)
      if (delta >= 0.08) {
        out.push({ prev: best.prev, next: best.next, best, worst, deltaXwoba: delta })
      }
    }
    return out.sort((a, b) => b.deltaXwoba - a.deltaXwoba).slice(0, 3)
  }
  const strict = run(minN, 4)
  return strict.length >= 2 ? strict : run(Math.max(6, minN - 2), 3)
}

function buildTriples(ps: SeqPitchRow[]) {
  const map = new Map<string, { p1: string; p2: string; p3: string; list: SeqPitchRow[] }>()
  for (let i = 2; i < ps.length; i++) {
    const a = ps[i - 2], b = ps[i - 1], c = ps[i]
    if (a.g !== c.g || a.a !== c.a || b.g !== c.g || b.a !== c.a) continue
    if (b.n !== a.n + 1 || c.n !== b.n + 1) continue
    const k = `${a.t}->${b.t}->${c.t}`
    let rec = map.get(k)
    if (!rec) {
      rec = { p1: a.t, p2: b.t, p3: c.t, list: [] }
      map.set(k, rec)
    }
    rec.list.push(c)
  }
  return [...map.values()]
    .sort((x, y) => y.list.length - x.list.length)
    .map(r => {
      const s = aggPitches(r.list)
      return {
        chain: `${r.p1}  >  ${r.p2}  >  ${r.p3}`,
        n: s.n, swingPct: s.swingPct, whiffPct: s.whiffPct, slg: s.slg, woba: s.woba, xwoba: s.xwoba, ks: s.ks, hits: s.hits,
      }
    })
}

type ClusterGeom = {
  code: string
  n: number
  mx: number
  mz: number
  rx: number
  rz: number
  angleRad: number
  spreadIn: number
  zoneLabel: string
}

function computeCluster(code: string, ps: SeqPitchRow[], throws: 'L' | 'R'): ClusterGeom | null {
  const valid = ps.filter(p => Number.isFinite(p.x) && Number.isFinite(p.pz))
  if (valid.length < 3) return null
  let sx = 0, sz = 0
  for (const p of valid) { sx += p.x; sz += p.pz }
  const n = valid.length, mx = sx / n, mz = sz / n
  let vxx = 0, vzz = 0, vxz = 0
  for (const p of valid) {
    const dx = p.x - mx, dz = p.pz - mz
    vxx += dx * dx; vzz += dz * dz; vxz += dx * dz
  }
  vxx /= n; vzz /= n; vxz /= n
  const tr = vxx + vzz
  const det = Math.sqrt(Math.max(0, (vxx - vzz) * (vxx - vzz) + 4 * vxz * vxz))
  const rx = Math.min(1.22, Math.sqrt(Math.max(0.025, (tr + det) / 2)))
  const rz = Math.min(1.22, Math.sqrt(Math.max(0.025, (tr - det) / 2)))
  const angleRad = 0.5 * Math.atan2(2 * vxz, vxx - vzz)
  const spreadIn = Math.sqrt((vxx + vzz) / 2) * 12
  const cz = zoneOf(mx, mz)
  const zoneLabel = cz
    ? zoneName(cz, throws, null)
        .replace(' (outside)', ' (out)')
        .replace('Heart of the zone', 'Heart')
        .replace('Off the plate, ', 'Off ')
    : 'Outside zone'
  return { code, n, mx, mz, rx, rz, angleRad, spreadIn, zoneLabel }
}

/* ------------------------------------------------------------------ Apple editorial primitives */

/** Clean gallery page header (whisper kicker + bold title + subtle rule). */
function drawChapterHeader(doc: jsPDF, kicker: string, title: string, subtitle?: string): number {
  let y = M
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.2)
  doc.setTextColor(...ACCENT)
  doc.text(kicker.toUpperCase(), M, y + 6)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(17)
  doc.setTextColor(...INK)
  doc.text(title, M, y + 24)
  y += 30

  if (subtitle) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.8)
    doc.setTextColor(...MUTE)
    doc.text(subtitle, M, y + 6)
    y += 14
  }

  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.5)
  doc.line(M, y + 4, M + CW, y + 4)
  return y + 16
}

/** Floating Apple Hero Metric Strip (zero boxes, pure typographic contrast + whisper hairlines). */
function drawHeroMetrics(
  doc: jsPDF,
  y: number,
  items: { label: string; value: string; sub: string; tone?: 'accent' | 'blue' | 'ink' }[],
): number {
  const colW = CW / items.length
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.5)
  doc.line(M, y, M + CW, y)

  items.forEach((it, idx) => {
    const x = M + idx * colW + (idx === 0 ? 0 : 12)
    if (idx > 0) {
      doc.setDrawColor(...LINE)
      doc.setLineWidth(0.4)
      doc.line(M + idx * colW, y + 10, M + idx * colW, y + 54)
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.6)
    doc.setTextColor(...MUTE)
    doc.text(it.label.toUpperCase(), x, y + 16)

    doc.setFont('helvetica', 'bold')
    const valSize = it.value.length >= 12 ? 13.5 : it.value.length >= 9 ? 15.5 : 19
    doc.setFontSize(valSize)
    const color = it.tone === 'accent' ? ACCENT : it.tone === 'blue' ? BLUE : INK
    doc.setTextColor(...color)
    doc.text(it.value, x, y + 38)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.4)
    doc.setTextColor(...MUTE)
    doc.text(it.sub, x, y + 51)
  })

  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.5)
  doc.line(M, y + 62, M + CW, y + 62)
  return y + 76
}

/** Soft borderless alabaster narrative card (r=10pt, generous leading). */
function drawEditorialBrief(doc: jsPDF, y: number, kicker: string, paragraphs: string[]): number {
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.6)
  const wrapped = paragraphs.map(p => doc.splitTextToSize(p, CW - 32) as string[])
  const h = wrapped.reduce((s, lines) => s + lines.length * 12.8 + 7, 28)

  doc.setFillColor(...SURFACE)
  doc.roundedRect(M, y, CW, h, 10, 10, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.0)
  doc.setTextColor(...ACCENT)
  doc.text(kicker.toUpperCase(), M + 16, y + 17)

  let py = y + 31
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.6)
  doc.setTextColor(...BODY)
  for (const lines of wrapped) {
    doc.text(lines, M + 16, py, { lineHeightFactor: 1.42 })
    py += lines.length * 12.8 + 6
  }
  return y + h + 16
}

/** Soft circular pitch dot. */
function drawPitchDot(doc: jsPDF, cx: number, cy: number, code: string, r = 2.6) {
  doc.setFillColor(...hexToRgb(pitchColor(code)))
  doc.circle(cx, cy, r, 'F')
}

/** Crisp horizontal Pitch Abbreviation Key so every code (CU, FF, SL, SI, CH, ST, FC...) is immediately clear to a GM/scout. */
function drawPitchKeyStrip(
  doc: jsPDF,
  y: number,
  codes: string[],
  pitchNames: Record<string, string>,
): number {
  const uniq = [...new Set(codes)].slice(0, 7)
  if (!uniq.length) return y
  doc.setFillColor(...SURFACE)
  doc.roundedRect(M, y, CW, 17, 5, 5, 'F')
  doc.setFont('helvetica', 'bold'); doc.setFontSize(6.2); doc.setTextColor(...MUTE)
  doc.text('PITCH KEY', M + 8, y + 10.6)
  let x = M + 52
  for (const code of uniq) {
    const lbl = `${code} = ${shortPitchName(code, pitchNames)}`
    const wNeed = doc.getTextWidth(lbl) + 18
    if (x + wNeed > M + CW - 6) break
    drawPitchDot(doc, x, y + 8.4, code, 2.2)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(...INK)
    doc.text(code, x + 5, y + 10.6)
    const cw = doc.getTextWidth(code)
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(` = ${shortPitchName(code, pitchNames)}`, x + 5 + cw, y + 10.6)
    x += wNeed + 4
  }
  return y + 24
}

/** Compact GM-office Abbreviations & Scouting Metrics Key card (Front Cover + Single-Game Log). */
function drawAbbreviationKeyCard(
  doc: jsPDF,
  y: number,
  arsenalCodes: string[],
  pitchNames: Record<string, string>,
): number {
  const cardH = 122
  doc.setFillColor(...SURFACE)
  doc.roundedRect(M, y, CW, cardH, 10, 10, 'F')

  doc.setFont('helvetica', 'bold'); doc.setFontSize(6.9); doc.setTextColor(...ACCENT)
  doc.text('ABBREVIATIONS & SCOUTING METRICS KEY', M + 16, y + 15)

  // Row 1: Pitch Codes (active arsenal dots + full standard MLB Statcast pitch glossary)
  let ry = y + 27
  doc.setFont('helvetica', 'bold'); doc.setFontSize(6.4); doc.setTextColor(...MUTE)
  doc.text('PITCH CODES', M + 16, ry)
  let px = M + 74
  const active = [...new Set(arsenalCodes)].slice(0, 6)
  for (const code of active) {
    const lbl = `${code} ${shortPitchName(code, pitchNames)}`
    const wNeed = doc.getTextWidth(lbl) + 16
    if (px + wNeed > M + CW - 14) break
    drawPitchDot(doc, px, ry - 2.1, code, 2.1)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.5); doc.setTextColor(...INK)
    doc.text(code, px + 4.8, ry)
    const cw = doc.getTextWidth(code)
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(` ${shortPitchName(code, pitchNames)}`, px + 4.8 + cw, ry)
    px += wNeed + 3
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...MUTE)
  doc.text(
    'MLB Statcast Codes: FF 4-Seam · SI Sinker · FC Cutter · SL Slider · ST Sweeper · SV Slurve · CU Curveball · KC Knuckle Curve · CH Changeup · FS Splitter',
    M + 16,
    ry + 11.5,
  )

  doc.setDrawColor(...LINE); doc.setLineWidth(0.35); doc.line(M + 16, ry + 17.5, M + CW - 16, ry + 17.5)

  // Row 2: Contact, Discipline & Physics Metrics
  ry += 28
  doc.setFont('helvetica', 'bold'); doc.setFontSize(6.4); doc.setTextColor(...MUTE)
  doc.text('METRICS', M + 16, ry)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(...BODY)
  const metricLines = doc.splitTextToSize(
    'EV = Exit Velocity (mph) · Bat Spd = Hitter Bat Speed (mph) · wOBA / xwOBA = Actual / Expected Weighted On-Base Avg · CSW% = Called + Swinging Strike% · Z-Sw% = In-Zone Swing% · Chase% = Out-of-Zone Swing% · Whiff% = Misses / Swings · Hard% = 95+ mph EV · Brl% = Barrel% · IVB / HB = Induced Vertical / Horizontal Break (in) · FIP / xERA = Expected Run Prevention',
    CW - 88,
  ) as string[]
  metricLines.slice(0, 3).forEach((ln, idx) => {
    doc.text(ln, M + 74, ry + idx * 9.6)
  })

  const sepY = ry + 29
  doc.setDrawColor(...LINE); doc.setLineWidth(0.35); doc.line(M + 16, sepY, M + CW - 16, sepY)

  // Row 3: Game Log & Bullpen Deployment Codes
  const by = sepY + 10.5
  doc.setFont('helvetica', 'bold'); doc.setFontSize(6.4); doc.setTextColor(...MUTE)
  doc.text('LOG / PEN', M + 16, by)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(...BODY)
  const penLines = doc.splitTextToSize(
    'Swing & Whiff = Swinging Strike · K (Whiff) / (Look) = Strikeout Swinging / Looking · GS / RP = Start / Relief · IR / IRS = Inherited Runners / Scored · HLD / SV / BS = Hold / Save / Blown Save · TTO = Times Through Order · RISP = Runners in Scoring Pos. · Small n = < 10 PA',
    CW - 88,
  ) as string[]
  penLines.slice(0, 2).forEach((ln, idx) => {
    doc.text(ln, M + 74, by + idx * 9.6)
  })

  return y + cardH + 10
}

/** Smooth rotated 1-sigma covariance ellipse via 36-step closed vector polygon. */
function drawRotatedEllipse(
  doc: jsPDF,
  cx: number,
  cy: number,
  rxPt: number,
  ryPt: number,
  angleRad: number,
  rgb: [number, number, number],
  fillLight = true,
) {
  if (![cx, cy, rxPt, ryPt, angleRad].every(Number.isFinite) || rxPt <= 0 || ryPt <= 0) return
  const steps = 36
  const cos = Math.cos(angleRad)
  const sin = Math.sin(angleRad)
  const pts: [number, number][] = []
  for (let i = 0; i < steps; i++) {
    const th = (i / steps) * Math.PI * 2
    const lx = rxPt * Math.cos(th)
    const ly = ryPt * Math.sin(th)
    pts.push([cx + lx * cos - ly * sin, cy - (lx * sin + ly * cos)])
  }
  const segs: [number, number][] = []
  for (let i = 0; i < steps; i++) {
    const a = pts[i], b = pts[(i + 1) % steps]
    segs.push([b[0] - a[0], b[1] - a[1]])
  }
  doc.setDrawColor(...rgb)
  doc.setLineWidth(1.1)
  if (fillLight) {
    doc.setFillColor(...mixLight(rgb, 0.14))
    doc.lines(segs, pts[0][0], pts[0][1], [1, 1], 'FD', true)
  } else {
    doc.lines(segs, pts[0][0], pts[0][1], [1, 1], 'S', true)
  }
}

/** Crisp Apple-style base-state diamond (soft warm fill). */
function drawBaseDiamond(doc: jsPDF, cx: number, cy: number, ob: number, r = 2.8) {
  const bases: [number, number, boolean][] = [
    [cx, cy - r * 1.15, (ob & 2) !== 0],
    [cx - r * 1.15, cy, (ob & 4) !== 0],
    [cx + r * 1.15, cy, (ob & 1) !== 0],
  ]
  for (const [bx, by, on] of bases) {
    if (on) {
      doc.setFillColor(...ACCENT)
      doc.setDrawColor(...ACCENT)
    } else {
      doc.setFillColor(238, 236, 231)
      doc.setDrawColor(196, 192, 184)
    }
    doc.setLineWidth(0.45)
    doc.lines([[r, r], [-r, r], [-r, -r], [r, -r]], bx, by - r, [1, 1], 'FD', true)
  }
}

/** Apple-style horizontal MLB Percentile Spectrum bars (Page 1). */
function drawPercentileSpectrum(doc: jsPDF, y: number, pcts: SeqPercentile[]): number {
  if (!pcts.length) return y
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.2)
  doc.setTextColor(...MUTE)
  doc.text('MLB PERCENTILE PROFILE (0 TO 99 · QUALIFIED PITCHER POOL)', M, y + 6)
  y += 14

  const cols = 2
  const colGap = 28
  const colW = (CW - colGap) / cols
  const rowsPerCol = Math.ceil(pcts.length / cols)

  pcts.forEach((p, idx) => {
    const col = idx < rowsPerCol ? 0 : 1
    const row = idx < rowsPerCol ? idx : idx - rowsPerCol
    const x = M + col * (colW + colGap)
    const ry = y + row * 24
    const pct = p.pct ?? 50
    const color = pct >= 70 ? ACCENT : pct <= 35 ? BLUE : MUTE

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.2)
    doc.setTextColor(...INK)
    doc.text(p.label, x, ry + 8)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.0)
    doc.setTextColor(...BODY)
    doc.text(fmtPctValue(p), x + colW - 36, ry + 8, { align: 'right' })

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.8)
    doc.setTextColor(...color)
    doc.text(p.pct != null ? ordinal(p.pct) : '-', x + colW, ry + 8, { align: 'right' })

    // Rounded pill track
    const ty = ry + 13
    doc.setFillColor(235, 233, 228)
    doc.roundedRect(x, ty, colW, 4.5, 2.25, 2.25, 'F')

    // Subtle 50th percentile tick
    doc.setDrawColor(195, 192, 185)
    doc.setLineWidth(0.5)
    doc.line(x + colW * 0.5, ty - 1.5, x + colW * 0.5, ty + 6)

    // Filled bar + circular dot
    const fillW = Math.max(5, (pct / 100) * colW)
    doc.setFillColor(...color)
    doc.roundedRect(x, ty, fillW, 4.5, 2.25, 2.25, 'F')
    doc.setDrawColor(255, 255, 255)
    doc.setLineWidth(1.0)
    doc.circle(x + fillW, ty + 2.25, 4.2, 'FD')
  })

  return y + rowsPerCol * 24 + 8
}

/** Apple-style Pitch Movement Profile Chart (Horizontal Break vs Induced Vertical Break, inches). */
function drawMovementPlot(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  shapes: SeqArsenalShape[],
) {
  doc.setFillColor(...SURFACE)
  doc.roundedRect(x, y, w, h, 10, 10, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(...INK)
  doc.text('Pitch Movement Profile', x + 14, y + 18)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.0)
  doc.setTextColor(...MUTE)
  doc.text('Horizontal Break vs Induced Vertical Break (inches)', x + 14, y + 29)

  const px0 = x + 22
  const py0 = y + 38
  const pw = w - 44
  const ph = h - 72
  const cx0 = px0 + pw / 2
  const cy0 = py0 + ph / 2

  // Crisp inner white rounded card
  doc.setFillColor(255, 255, 255)
  doc.roundedRect(px0, py0, pw, ph, 6, 6, 'F')

  const scale = Math.min((pw / 2 - 6) / 24, (ph / 2 - 6) / 24)
  const sx = (hb: number) => cx0 + Math.max(-24, Math.min(24, hb)) * scale
  const sy = (ivb: number) => cy0 - Math.max(-24, Math.min(24, ivb)) * scale

  // Subtle concentric rings (10" and 20") + crosshairs
  doc.setDrawColor(236, 234, 229)
  doc.setLineWidth(0.5)
  doc.circle(cx0, cy0, 10 * scale, 'S')
  doc.circle(cx0, cy0, 20 * scale, 'S')
  doc.setDrawColor(214, 211, 204)
  doc.line(px0 + 4, cy0, px0 + pw - 4, cy0)
  doc.line(cx0, py0 + 4, cx0, py0 + ph - 4)

  // Axis captions
  doc.setFontSize(6.2)
  doc.setTextColor(...MUTE)
  doc.text('Glove Side (-)', px0 + 6, cy0 - 3)
  doc.text('Arm Side (+)', px0 + pw - 6, cy0 - 3, { align: 'right' })
  doc.text('+20" Rise', cx0 + 4, py0 + 10)
  doc.text('-20" Drop', cx0 + 4, py0 + ph - 5)

  // Draw 1-sigma movement ellipses, dots, and centroids with collision-free labels
  const placedLabels: { lx: number; ly: number }[] = []
  for (const sh of shapes.slice(0, 6)) {
    if (sh.hb == null || sh.ivb == null) continue
    const rgb = hexToRgb(pitchColor(sh.code))
    const rx = Math.max(4, (sh.sdHb ?? 2.2) * scale)
    const ry = Math.max(4, (sh.sdIvb ?? 2.2) * scale)
    drawRotatedEllipse(doc, sx(sh.hb), sy(sh.ivb), rx, ry, 0, rgb, true)

    for (const [hb, ivb] of sh.pts.slice(0, 50)) {
      doc.setFillColor(...rgb)
      doc.circle(sx(hb), sy(ivb), 1.4, 'F')
    }
    const cx = sx(sh.hb)
    const cy = sy(sh.ivb)
    doc.setFillColor(...rgb)
    doc.setDrawColor(255, 255, 255)
    doc.setLineWidth(1.0)
    doc.circle(cx, cy, 4.0, 'FD')

    const lx = cx + 5.5
    let ly = cy + 2.2
    for (const prev of placedLabels) {
      if (Math.abs(lx - prev.lx) < 16 && Math.abs(ly - prev.ly) < 9.5) {
        ly = ly >= prev.ly ? prev.ly + 9.5 : prev.ly - 9.5
      }
    }
    placedLabels.push({ lx, ly })

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.0)
    doc.setTextColor(...INK)
    doc.text(sh.code, lx, ly)
  }

  // Bottom legend
  let lx = x + 14
  const ly = y + h - 12
  doc.setFontSize(6.8)
  for (const sh of shapes.slice(0, 5)) {
    drawPitchDot(doc, lx + 2.5, ly - 2.3, sh.code, 2.5)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...BODY)
    const txt = `${sh.code} ${f1(sh.ivb)}"/${f1(sh.hb)}"`
    doc.text(txt, lx + 7.5, ly)
    lx += doc.getTextWidth(txt) + 14
    if (lx > x + w - 40) break
  }
}

/** Apple-style Catcher's-View Strike Zone Cluster Plot (true 1:1 isotropic portrait zone, zero squish). */
function drawClusterZonePlot(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  ps: SeqPitchRow[],
  throws: 'L' | 'R',
  opts: { title: string; subtitle?: string; singlePitchCode?: string; maxDots?: number },
) {
  doc.setFillColor(...SURFACE)
  doc.roundedRect(x, y, w, h, 10, 10, 'F')

  const compact = w < 190
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(compact ? 8.6 : 9.5)
  doc.setTextColor(...INK)
  doc.text(opts.title, x + 12, y + 17)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(compact ? 6.4 : 7.0)
  doc.setTextColor(...MUTE)
  doc.text(
    opts.subtitle ?? `${throws === 'R' ? '3B Arm' : '3B Glove'} · Catcher View · ${throws === 'R' ? '1B Glove' : '1B Arm'}`,
    x + 12,
    y + 27.5,
  )

  const px0 = x + 12
  const py0 = y + 35
  const pw = w - 24
  const ph = h - 64

  doc.setFillColor(255, 255, 255)
  doc.roundedRect(px0, py0, pw, ph, 6, 6, 'F')

  // True 1:1 isotropic scale (MLB strike zone is 1.66 ft wide x 2.00 ft tall -> portrait!)
  const pxPerFt = Math.min((pw - 10) / 3.85, (ph - 10) / 4.45)
  const midX = px0 + pw / 2
  const midY = py0 + ph * 0.49 // z = 2.50 ft (vertical center of [1.5, 3.5])
  const sx = (v: number) => midX + v * pxPerFt
  const sy = (v: number) => midY - (v - 2.5) * pxPerFt
  const inFrame = (cx: number, cy: number, pad = 3.2) =>
    cx >= px0 + pad && cx <= px0 + pw - pad && cy >= py0 + pad && cy <= py0 + ph - pad

  const byType = new Map<string, SeqPitchRow[]>()
  for (const p of ps) {
    let arr = byType.get(p.t)
    if (!arr) { arr = []; byType.set(p.t, arr) }
    arr.push(p)
  }
  const ordered = [...byType.entries()].sort((a, b) => b[1].length - a[1].length)

  const clusterList: ClusterGeom[] = []
  for (const [code, arr] of ordered) {
    const cl = computeCluster(code, arr, throws)
    if (!cl) continue
    clusterList.push(cl)
    const cx = Math.max(px0 + 16, Math.min(px0 + pw - 16, sx(cl.mx)))
    const cy = Math.max(py0 + 16, Math.min(py0 + ph - 16, sy(cl.mz)))
    const maxRx = Math.min(cx - px0 - 3, px0 + pw - cx - 3)
    const maxRy = Math.min(cy - py0 - 3, py0 + ph - cy - 3)
    const rxPt = Math.min(cl.rx * pxPerFt, maxRx)
    const ryPt = Math.min(cl.rz * pxPerFt, maxRy)
    if (rxPt >= 2 && ryPt >= 2) {
      drawRotatedEllipse(
        doc,
        cx,
        cy,
        rxPt,
        ryPt,
        cl.angleRad,
        hexToRgb(pitchColor(code)),
        Boolean(opts.singlePitchCode) || ordered.length <= 5,
      )
    }
  }

  // Strike zone inner thirds + true-proportion portrait strike zone box
  const zx1 = sx(-0.83), zx2 = sx(0.83), zy1 = sy(3.5), zy2 = sy(1.5)
  doc.setDrawColor(225, 222, 216)
  doc.setLineWidth(0.4)
  for (const xv of [-0.277, 0.277]) doc.line(sx(xv), zy1, sx(xv), zy2)
  for (const zv of [2.167, 2.833]) doc.line(zx1, sy(zv), zx2, sy(zv))

  doc.setDrawColor(...INK)
  doc.setLineWidth(1.0)
  doc.roundedRect(zx1, zy1, zx2 - zx1, zy2 - zy1, 2, 2, 'S')

  // Pitch dots (filter wild outliers outside plot box instead of clamping into a fake edge line)
  const cap = opts.maxDots ?? (opts.singlePitchCode ? 240 : 150)
  const stride = ps.length > cap ? Math.ceil(ps.length / cap) : 1
  for (let i = 0; i < ps.length; i += stride) {
    const p = ps[i]
    if (!Number.isFinite(p.x) || !Number.isFinite(p.pz)) continue
    const cx = sx(p.x), cy = sy(p.pz)
    if (!inFrame(cx, cy, 3.0)) continue
    const rgb = hexToRgb(pitchColor(p.t))
    const loud = p.ev != null && p.ev >= 95
    doc.setFillColor(...rgb)
    if (loud) {
      doc.setDrawColor(...INK)
      doc.setLineWidth(0.8)
      doc.circle(cx, cy, compact ? 2.2 : 2.5, 'FD')
    } else {
      doc.setDrawColor(255, 255, 255)
      doc.setLineWidth(0.25)
      doc.circle(cx, cy, opts.singlePitchCode ? (compact ? 1.75 : 2.0) : 1.5, 'FD')
    }
  }

  // Centroids & labels
  for (const cl of clusterList.slice(0, 6)) {
    const cx = sx(cl.mx), cy = sy(cl.mz)
    if (!inFrame(cx, cy, 5)) continue
    const rgb = hexToRgb(pitchColor(cl.code))
    doc.setFillColor(...rgb)
    doc.setDrawColor(255, 255, 255)
    doc.setLineWidth(0.9)
    doc.circle(cx, cy, compact ? 3.2 : 3.6, 'FD')
    if (opts.singlePitchCode) {
      doc.setDrawColor(...INK)
      doc.setLineWidth(0.65)
      doc.line(cx - 5.5, cy, cx + 5.5, cy)
      doc.line(cx, cy - 5.5, cx, cy + 5.5)
    } else {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(6.6)
      doc.setTextColor(...INK)
      doc.text(cl.code, cx + 4.8, cy + 2.2)
    }
  }

  // Minimal home plate silhouette (proportional to strike-zone width)
  const plateW = Math.min(34, (zx2 - zx1) * 0.62)
  const plateY = py0 + ph + 3.5
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(186, 182, 174)
  doc.setLineWidth(0.55)
  doc.lines(
    [[plateW, 0], [0, 2.8], [-plateW / 2, 3.6], [-plateW / 2, -3.6], [0, -2.8]],
    midX - plateW / 2,
    plateY,
    [1, 1],
    'FD',
    true,
  )

  // Bottom caption
  const ly = y + h - 10
  if (opts.singlePitchCode && clusterList[0]) {
    const cl = clusterList[0]
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(compact ? 6.5 : 7.0)
    doc.setTextColor(...BODY)
    doc.text(`${cl.zoneLabel} · 1-Sig ${cl.spreadIn.toFixed(1)}"`, x + 12, ly)
  } else {
    let lx = x + 12
    doc.setFontSize(6.6)
    for (const [code, arr] of ordered.slice(0, 5)) {
      drawPitchDot(doc, lx + 2.3, ly - 2.2, code, 2.2)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(...BODY)
      const txt = `${code} ${arr.length}`
      doc.text(txt, lx + 6.8, ly)
      lx += doc.getTextWidth(txt) + 10
      if (lx > x + w - 28) break
    }
  }
}

/** Vector 5x5 17-Zone Plate Heatmap (portrait proportions). Supports xwOBA+Sw% or Swing% vs MLB mode. */
function draw17ZoneHeatmap(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  ps: SeqPitchRow[],
  throws: 'L' | 'R',
  title: string,
  opts?: {
    mode?: 'xwoba' | 'swing'
    leagueByZone?: Record<string, SeqLeagueZoneCell>
    subtitle?: string
  },
) {
  const mode = opts?.mode ?? 'xwoba'
  doc.setFillColor(...SURFACE)
  doc.roundedRect(x, y, w, h, 10, 10, 'F')

  const compact = w < 200
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(compact ? 8.4 : 9.5)
  doc.setTextColor(...INK)
  doc.text(title, x + 11, y + 17)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(compact ? 6.1 : 7.0)
  doc.setTextColor(...MUTE)
  const sub =
    opts?.subtitle ??
    (mode === 'swing'
      ? `17-Zone Swing% vs MLB ${throws}HP`
      : `xwOBA & Sw% · ${throws === 'R' ? '3B Arm / 1B Glove' : '3B Glove / 1B Arm'}`)
  doc.text(sub, x + 11, y + 27.5)

  const byZ = new Map<Zone17, SeqPitchRow[]>()
  for (const z of ZONES17) byZ.set(z, [])
  for (const p of ps) {
    const z17 = zoneOf(p.x, p.pz)
    if (z17) byZ.get(z17)!.push(p)
  }

  // Portrait aspect ratio (gw <= gh * 0.90) so the inner 3x3 strike zone is naturally taller than wide
  const gh = h - 62
  const gw = Math.min(w - 18, gh * 0.90)
  const gx = x + (w - gw) / 2
  const gy = y + 35

  const colFracs = [0.16, 0.2267, 0.2267, 0.2266, 0.16]
  const rowFracs = [0.16, 0.2267, 0.2267, 0.2266, 0.16]
  const colX = [gx]
  for (let i = 0; i < 5; i++) colX.push(colX[i] + gw * colFracs[i])
  const rowY = [gy]
  for (let i = 0; i < 5; i++) rowY.push(rowY[i] + gh * rowFracs[i])

  const gap = 1.8
  for (const z of ZONES17) {
    const l = LAYOUT[z]
    const cx = colX[l.c] + gap / 2
    const cy = rowY[l.r] + gap / 2
    const cw = colX[l.c + l.w] - colX[l.c] - gap
    const ch = rowY[l.r + l.h] - rowY[l.r] - gap
    const s = aggPitches(byZ.get(z)!)
    const inside = inStrikeZone(z)

    let bg: [number, number, number] = inside ? [255, 255, 255] : [240, 238, 233]
    let fg: [number, number, number] = INK
    let topText = '-'
    let subText = `${s.n}p`

    if (mode === 'swing') {
      const lgSw = opts?.leagueByZone?.[z]?.swPct ?? null
      const diff = s.swingPct != null && lgSw != null ? s.swingPct - lgSw : null
      fg = s.n < 6 ? MUTE : INK
      if (s.n >= 6 && s.swingPct != null) {
        if (diff != null) {
          if (diff >= 0.09) { bg = CORAL_SOFT; fg = ACCENT }
          else if (diff >= 0.05) { bg = CORAL_MID; fg = ACCENT }
          else if (diff <= -0.09) { bg = BLUE_SOFT; fg = BLUE }
          else if (diff <= -0.05) { bg = BLUE_MID; fg = BLUE }
        } else {
          if (s.swingPct >= 0.65) { bg = CORAL_SOFT; fg = ACCENT }
          else if (s.swingPct <= 0.30) { bg = BLUE_SOFT; fg = BLUE }
        }
      }
      topText = s.n >= 3 ? pc(s.swingPct) : '-'
      if (s.n >= 6 && diff != null) {
        const dpp = Math.round(diff * 100)
        subText = `${dpp >= 0 ? '+' : ''}${dpp}`
      } else {
        subText = `${s.n}p`
      }
    } else {
      fg = s.den < 3 ? MUTE : INK
      if (s.xwoba != null && s.den >= 3) {
        if (s.xwoba >= 0.40) { bg = CORAL_SOFT; fg = ACCENT }
        else if (s.xwoba >= 0.34) { bg = CORAL_MID; fg = ACCENT }
        else if (s.xwoba <= 0.23) { bg = BLUE_SOFT; fg = BLUE }
        else if (s.xwoba <= 0.28) { bg = BLUE_MID; fg = BLUE }
      }
      topText = s.den >= 1 ? f3(s.xwoba) : '-'
      subText = s.n >= 4 && s.swingPct != null ? `${pc(s.swingPct)}·${s.n}` : `${s.n}p`
    }

    doc.setFillColor(...bg)
    doc.roundedRect(cx, cy, cw, ch, 3.0, 3.0, 'F')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(inside ? (compact ? 6.9 : 7.9) : (compact ? 5.7 : 6.5))
    doc.setTextColor(...fg)
    doc.text(topText, cx + cw / 2, cy + ch / 2 - 0.8, { align: 'center' })

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(compact ? 4.8 : 5.5)
    doc.setTextColor(...MUTE)
    doc.text(subText, cx + cw / 2, cy + ch / 2 + (compact ? 6.0 : 6.8), { align: 'center' })
  }

  // Crisp inner strike-zone frame
  doc.setDrawColor(...INK)
  doc.setLineWidth(1.1)
  doc.roundedRect(colX[1], rowY[1], colX[4] - colX[1], rowY[4] - rowY[1], 2.0, 2.0, 'S')

  // Compact Legend
  const ly = y + h - 10
  doc.setFillColor(...BLUE_SOFT)
  doc.roundedRect(x + 11, ly - 5, 7, 5.5, 1.5, 1.5, 'F')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(compact ? 5.7 : 6.4)
  doc.setTextColor(...MUTE)
  doc.text(mode === 'swing' ? '<= -5pp MLB' : '<= .280', x + 20, ly)

  doc.setFillColor(...CORAL_SOFT)
  doc.roundedRect(x + w - (mode === 'swing' ? 56 : 48), ly - 5, 7, 5.5, 1.5, 1.5, 'F')
  doc.text(mode === 'swing' ? '>= +5pp MLB' : '>= .340', x + w - (mode === 'swing' ? 47 : 39), ly)
}

/** Renders an SVG path string (M, C, Q, Z) directly into jsPDF as exact vector cubic Bézier curves. */
function drawSvgPathInPdf(
  doc: jsPDF,
  pathD: string,
  mapX: (px: number) => number,
  mapY: (py: number) => number,
  style: 'F' | 'S' | 'FD',
) {
  const tokens = pathD.match(/[MCQZ]|-?\d*\.?\d+/g)
  if (!tokens) return
  let idx = 0
  let cmd = ''
  let startX = 0
  let startY = 0
  let cx = 0
  let cy = 0
  let segs: number[][] = []

  const flush = (closed: boolean) => {
    if (segs.length > 0) {
      doc.lines(segs, startX, startY, [1, 1], style, closed)
      segs = []
    }
  }

  while (idx < tokens.length) {
    const t = tokens[idx]
    if (/^[MCQZ]$/.test(t)) {
      cmd = t
      idx++
      if (cmd === 'Z') {
        flush(true)
        continue
      }
    }
    if (cmd === 'M') {
      flush(false)
      const x = mapX(Number(tokens[idx++]))
      const y = mapY(Number(tokens[idx++]))
      startX = x
      startY = y
      cx = x
      cy = y
    } else if (cmd === 'C') {
      const c1x = mapX(Number(tokens[idx++]))
      const c1y = mapY(Number(tokens[idx++]))
      const c2x = mapX(Number(tokens[idx++]))
      const c2y = mapY(Number(tokens[idx++]))
      const x = mapX(Number(tokens[idx++]))
      const y = mapY(Number(tokens[idx++]))
      segs.push([c1x - cx, c1y - cy, c2x - cx, c2y - cy, x - cx, y - cy])
      cx = x
      cy = y
    } else if (cmd === 'Q') {
      const qx = mapX(Number(tokens[idx++]))
      const qy = mapY(Number(tokens[idx++]))
      const x = mapX(Number(tokens[idx++]))
      const y = mapY(Number(tokens[idx++]))
      const c1x = cx + (2 / 3) * (qx - cx)
      const c1y = cy + (2 / 3) * (qy - cy)
      const c2x = x + (2 / 3) * (qx - x)
      const c2y = y + (2 / 3) * (qy - y)
      segs.push([c1x - cx, c1y - cy, c2x - cx, c2y - cy, x - cx, y - cy])
      cx = x
      cy = y
    } else {
      idx++
    }
  }
  flush(false)
}

/** Draws a crisp true-proportion (17"x24") mini strike zone with a highlighted target region (Up/Down/Heart/Arm/Glove). */
function drawMiniRegionZone(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  region: string,
  throws: 'L' | 'R',
  fillRgb: [number, number, number],
) {
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(...HAIR)
  doc.setLineWidth(0.55)
  doc.rect(x, y, w, h, 'FD')

  // Highlight region box
  const armIsLeft = throws === 'R' // catcher's view: RHP arm side is 3B (left)
  let rx = x + w * 0.25
  let ry = y + h * 0.25
  let rw = w * 0.5
  let rh = h * 0.5

  if (region === 'Up') {
    rx = x; ry = y; rw = w; rh = h * 0.36
  } else if (region === 'Down') {
    rx = x; ry = y + h * 0.64; rw = w; rh = h * 0.36
  } else if (region === 'Heart') {
    rx = x + w * 0.25; ry = y + h * 0.28; rw = w * 0.5; rh = h * 0.44
  } else if (region === 'Arm') {
    rx = armIsLeft ? x : x + w * 0.62
    ry = y + h * 0.22
    rw = w * 0.38
    rh = h * 0.56
  } else if (region === 'Glove') {
    rx = armIsLeft ? x + w * 0.62 : x
    ry = y + h * 0.22
    rw = w * 0.38
    rh = h * 0.56
  }

  doc.setFillColor(...fillRgb)
  doc.rect(rx, ry, rw, rh, 'F')

  // Subtle 3x3 zone hairlines + crisp outer border
  doc.setDrawColor(210, 208, 204)
  doc.setLineWidth(0.3)
  doc.line(x + w / 3, y, x + w / 3, y + h)
  doc.line(x + (w * 2) / 3, y, x + (w * 2) / 3, y + h)
  doc.line(x, y + h / 3, x + w, y + h / 3)
  doc.line(x, y + (h * 2) / 3, x + w, y + (h * 2) / 3)
  doc.setDrawColor(...INK)
  doc.setLineWidth(0.6)
  doc.rect(x, y, w, h, 'S')
}

/** Apple-style Vector Arm Angle & Release Slot Chart using the exact PITCHER_TRACE broadcast silhouette. */
function drawArmAngleCard(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  activeShape: SeqArsenalShape | undefined,
  allShapes: SeqArsenalShape[],
  throws: 'L' | 'R',
) {
  doc.setFillColor(...SURFACE)
  doc.roundedRect(x, y, w, h, 10, 10, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.6)
  doc.setTextColor(...INK)
  doc.text('Arm Angle & Release', x + 12, y + 17)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.4)
  doc.setTextColor(...MUTE)
  doc.text(`${throws}HP · Traced Behind-Mound Slot`, x + 12, y + 27.5)

  const px0 = x + 10
  const py0 = y + 35
  const pw = w - 20
  const ph = h - 64

  doc.setFillColor(255, 255, 255)
  doc.roundedRect(px0, py0, pw, ph, 6, 6, 'F')

  const deg = activeShape?.armAngle ?? null
  if (deg == null || !Number.isFinite(deg)) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTE)
    doc.text('Arm angle not tracked', px0 + pw / 2, py0 + ph / 2, { align: 'center' })
    return
  }

  // Viewed from behind the mound (matching TracedArmSlot.tsx): RHP throws right (+1), LHP mirrors left (-1)
  const dir = throws === 'L' ? -1 : 1
  const rad = (d: number) => (d * Math.PI) / 180

  // Exact PITCHER_TRACE fit inside the panel so feet sit on the mound and throwing arm has clean room
  const footY = py0 + ph - 12
  const traceSpan = PITCHER_TRACE.FOOT.y - PITCHER_TRACE.SHOULDER.y
  const figScale = (ph * 0.56) / traceSpan
  const sx = px0 + pw / 2 - dir * 10
  const sy = footY - traceSpan * figScale
  const mapX = (px: number) => sx + dir * (px - PITCHER_TRACE.SHOULDER.x) * figScale
  const mapY = (py: number) => sy + (py - PITCHER_TRACE.SHOULDER.y) * figScale

  const armLen = Math.min(pw * 0.42, 52)
  const arcR = 32
  const tip = (d: number, len = armLen) => ({
    x: sx + dir * len * Math.cos(rad(d)),
    y: sy - len * Math.sin(rad(d)),
  })

  // 1. Subtle mound slope & pitching rubber
  doc.setFillColor(246, 244, 239)
  doc.rect(px0 + 2, footY, pw - 4, py0 + ph - footY - 2, 'F')
  doc.setDrawColor(214, 211, 204)
  doc.setLineWidth(0.5)
  doc.line(px0 + 4, footY, px0 + pw - 4, footY)
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(175, 170, 162)
  doc.rect(px0 + pw / 2 - 14, footY - 1.8, 28, 3.2, 'FD')

  // 2. 0-90 degree faint reference quadrant arc & 0° / 90° ticks
  const steps90 = 20
  const quadPts: [number, number][] = []
  let prevX = sx + dir * arcR
  let prevY = sy
  for (let i = 1; i <= steps90; i++) {
    const t = tip((i / steps90) * 90, arcR)
    quadPts.push([t.x - prevX, t.y - prevY])
    prevX = t.x; prevY = t.y
  }
  doc.setDrawColor(232, 230, 225)
  doc.setLineWidth(0.55)
  doc.lines(quadPts, sx + dir * arcR, sy, [1, 1], 'S', false)

  // Horizontal 0° dashed baseline & vertical 90° hairline
  doc.setDrawColor(200, 196, 189)
  doc.setLineWidth(0.55)
  for (let d = 0; d < armLen + 8; d += 5) {
    doc.line(sx + dir * d, sy, sx + dir * Math.min(armLen + 8, d + 2.6), sy)
  }
  doc.setDrawColor(232, 230, 225)
  doc.line(sx, sy, sx, sy - arcR - 6)

  doc.setFont('helvetica', 'normal'); doc.setFontSize(5.4); doc.setTextColor(...MUTE)
  doc.text('0°', sx + dir * (arcR + 7), sy + 2, { align: dir === 1 ? 'left' : 'right' })
  doc.text('90°', sx, sy - arcR - 8, { align: 'center' })

  // 3. Shaded angle sector for active pitch (0° to deg°)
  const rgb = hexToRgb(pitchColor(activeShape!.code))
  const sectorFill = mixLight(rgb, 0.16)
  const secSteps = 16
  const clampedDeg = Math.max(-15, Math.min(89, deg))
  const secSegs: [number, number][] = [[dir * arcR, 0]]
  let spx = sx + dir * arcR
  let spy = sy
  for (let i = 1; i <= secSteps; i++) {
    const t = tip((i / secSteps) * clampedDeg, arcR)
    secSegs.push([t.x - spx, t.y - spy])
    spx = t.x; spy = t.y
  }
  secSegs.push([sx - spx, sy - spy])
  doc.setFillColor(...sectorFill)
  doc.lines(secSegs, sx, sy, [1, 1], 'F', true)

  // 4. Exact traced broadcast pitcher silhouette (PITCHER_TRACE: body + shadow + limbs + ink outline)
  doc.setFillColor(243, 238, 230) // #F3EEE6 warm stone matching TracedArmSlot
  drawSvgPathInPdf(doc, PITCHER_TRACE.body, mapX, mapY, 'F')
  doc.setFillColor(220, 215, 206) // directional glove-side shadow
  drawSvgPathInPdf(doc, PITCHER_TRACE.shadow, mapX, mapY, 'F')
  doc.setDrawColor(118, 114, 108)
  doc.setLineWidth(0.45)
  drawSvgPathInPdf(doc, PITCHER_TRACE.limbs, mapX, mapY, 'S')
  doc.setDrawColor(74, 72, 68)
  doc.setLineWidth(0.72)
  drawSvgPathInPdf(doc, PITCHER_TRACE.body, mapX, mapY, 'S')

  // 5. Other arsenal pitches as faint reference rays (shows slot consistency / drop)
  for (const other of allShapes) {
    if (other.code === activeShape!.code || other.armAngle == null || !Number.isFinite(other.armAngle)) continue
    const ot = tip(other.armAngle, armLen * 0.92)
    doc.setDrawColor(198, 194, 187)
    doc.setLineWidth(0.55)
    doc.line(sx, sy, ot.x, ot.y)
    doc.setFillColor(180, 176, 170)
    doc.circle(ot.x, ot.y, 1.4, 'F')
  }

  // 6. Active pitch tapered traced arm beam + shoulder joint + pitch-colored release ball
  const tActive = tip(clampedDeg, armLen)
  const L = Math.hypot(tActive.x - sx, tActive.y - sy) || 1
  const nx = -(tActive.y - sy) / L
  const ny = (tActive.x - sx) / L
  const r1 = 3.2, r2 = 2.2
  const b1x = sx + nx * r1, b1y = sy + ny * r1
  const b2x = tActive.x + nx * r2, b2y = tActive.y + ny * r2
  const b3x = tActive.x - nx * r2, b3y = tActive.y - ny * r2
  const b4x = sx - nx * r1, b4y = sy - ny * r1
  doc.setFillColor(243, 238, 230)
  doc.setDrawColor(...INK)
  doc.setLineWidth(0.7)
  doc.lines(
    [[b2x - b1x, b2y - b1y], [b3x - b2x, b3y - b2y], [b4x - b3x, b4y - b3y]],
    b1x,
    b1y,
    [1, 1],
    'FD',
    true,
  )
  // Colored centerline vector along the traced throwing arm
  doc.setDrawColor(...rgb)
  doc.setLineWidth(1.25)
  doc.line(sx, sy, tActive.x, tActive.y)
  // Shoulder pivot + release ball dot
  doc.setFillColor(243, 238, 230)
  doc.setDrawColor(74, 72, 68)
  doc.setLineWidth(0.7)
  doc.circle(sx, sy, 2.5, 'FD')
  doc.setFillColor(...rgb)
  doc.setDrawColor(255, 255, 255)
  doc.setLineWidth(0.9)
  doc.circle(tActive.x, tActive.y, 3.6, 'FD')

  // Bold degree callout inside upper corner on the non-throwing side so it never collides with the arm beam/ball
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...INK)
  const lblX = dir === 1 ? px0 + 8 : px0 + pw - 8
  const lblAlign: 'left' | 'right' = dir === 1 ? 'left' : 'right'
  doc.text(`${f1(deg)}°`, lblX, py0 + 17, { align: lblAlign })

  // Arsenal average slot comparison
  let wSum = 0, wCnt = 0
  for (const s of allShapes) {
    if (s.armAngle != null && Number.isFinite(s.armAngle)) { wSum += s.armAngle * s.n; wCnt += s.n }
  }
  const avgArm = wCnt ? wSum / wCnt : null
  const deltaArm = avgArm != null ? deg - avgArm : null
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.1)
  doc.setTextColor(...MUTE)
  const deltaTxt =
    deltaArm == null ? '' : Math.abs(deltaArm) < 0.4 ? 'On avg slot' : `${deltaArm >= 0 ? '+' : ''}${deltaArm.toFixed(1)}° vs avg`
  if (deltaTxt) doc.text(deltaTxt, lblX, py0 + 26, { align: lblAlign })

  // Bottom release specs inside card
  const ly = y + h - 10
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.5)
  doc.setTextColor(...BODY)
  const relTxt = [
    activeShape?.relZ != null ? `${f1(activeShape.relZ)}H` : null,
    activeShape?.relX != null ? `${f1(activeShape.relX)}S` : null,
    activeShape?.ext != null ? `Ext ${f1(activeShape.ext)} ft` : null,
  ].filter(Boolean).join(' · ')
  doc.text(relTxt || 'Release metrics', x + 12, ly)
}

/** Tiny isotropic catcher-view mini strike zone for every pitch row in game pitch logs (shows prior -> current jump). */
function drawMiniPitchZone(
  doc: jsPDF,
  x: number,
  y: number,
  curr: SeqPitchRow,
  prev: SeqPitchRow | null,
) {
  const bw = 12.5
  const bh = 13.5
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(224, 221, 215)
  doc.setLineWidth(0.35)
  doc.roundedRect(x, y, bw, bh, 1.5, 1.5, 'FD')

  // True 1:1 isotropic scale inside mini box (strike zone 1.66 x 2.00 ft -> 5.2 x 6.3 pt portrait!)
  const pxPerFt = 3.15
  const midX = x + bw / 2
  const midY = y + bh * 0.50
  const clampX = (v: number) => Math.max(x + 1.4, Math.min(x + bw - 1.4, midX + v * pxPerFt))
  const clampY = (v: number) => Math.max(y + 1.4, Math.min(y + bh - 1.4, midY - (v - 2.5) * pxPerFt))

  // Inner strike-zone rectangle (portrait!)
  const zx1 = midX - 0.83 * pxPerFt
  const zy1 = midY - 1.0 * pxPerFt
  doc.setDrawColor(150, 146, 140)
  doc.setLineWidth(0.45)
  doc.rect(zx1, zy1, 1.66 * pxPerFt, 2.0 * pxPerFt, 'S')

  const currOk = Number.isFinite(curr.x) && Number.isFinite(curr.pz)
  if (!currOk) return
  const cx = clampX(curr.x)
  const cy = clampY(curr.pz)

  // Prior pitch subtle marker + whisper connector line
  if (prev && Number.isFinite(prev.x) && Number.isFinite(prev.pz)) {
    const px = clampX(prev.x)
    const py = clampY(prev.pz)
    doc.setDrawColor(196, 192, 186)
    doc.setLineWidth(0.3)
    doc.line(px, py, cx, cy)
    doc.setFillColor(255, 255, 255)
    doc.setDrawColor(145, 141, 134)
    doc.setLineWidth(0.35)
    doc.circle(px, py, 0.85, 'FD')
  }

  // Current pitch colored dot
  doc.setFillColor(...hexToRgb(pitchColor(curr.t)))
  doc.setDrawColor(255, 255, 255)
  doc.setLineWidth(0.3)
  doc.circle(cx, cy, 1.65, 'FD')
}

/** Apple Spec-Sheet Table Header (no black slab, uppercase muted labels over 0.8pt ink hairline). */
function drawSpecHeader(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  cols: { label: string; x: number; align?: 'left' | 'right' }[],
): number {
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.5)
  doc.setTextColor(...MUTE)
  for (const c of cols) {
    doc.text(c.label.toUpperCase(), c.x, y + 7, { align: c.align ?? 'left' })
  }
  doc.setDrawColor(...INK)
  doc.setLineWidth(0.75)
  doc.line(x, y + 11.5, x + w, y + 11.5)
  return y + 13
}

/** Shared Counts x Base Situations Cross-Matrix in Apple spec-sheet style. */
function drawCountBaseMatrix(doc: jsPDF, x: number, startY: number, w: number, ps: SeqPitchRow[]): number {
  let y = startY
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.setTextColor(...INK)
  doc.text('Counts & Base Situations', x, y + 8)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.4)
  doc.setTextColor(...MUTE)
  doc.text('P · Top · SLG · wOBA · xwOBA · Wh%', x + w, y + 8, { align: 'right' })
  y += 14

  const compact = w < 380
  const c1 = x + w * (compact ? 0.25 : 0.31)
  const c2 = x + w * (compact ? 0.50 : 0.55)
  const c3 = x + w * (compact ? 0.75 : 0.78)
  y = drawSpecHeader(doc, x, y, w, [
    { label: 'Count Group', x: x + 2 },
    { label: 'Bases Empty', x: c1 },
    { label: '1B Only', x: c2 },
    { label: 'RISP (2B/3B)', x: c3 },
  ])

  const mxRows: [string, (p: SeqPitchRow) => boolean][] = [
    [compact ? 'First pitch (0-0)' : 'First pitch (0-0)', p => p.b === 0 && p.k === 0],
    [compact ? 'Ahead' : 'Ahead (0-1, 0-2, 1-2)', p => AHEAD_COUNTS.has(`${p.b}-${p.k}`)],
    [compact ? 'Behind / Hitter' : 'Behind / Hitter counts', p => HITTER_COUNTS.has(`${p.b}-${p.k}`)],
    ['Two strikes', p => p.k === 2],
  ]
  const mxCols: [number, (p: SeqPitchRow) => boolean][] = [
    [c1, p => p.ob === 0],
    [c2, p => p.ob === 1],
    [c3, p => (p.ob & 6) !== 0],
  ]

  const rowH = compact ? 28 : 24
  for (let i = 0; i < mxRows.length; i++) {
    const [label, rTest] = mxRows[i]
    if (i % 2 === 1) {
      doc.setFillColor(...WASH)
      doc.rect(x, y, w, rowH, 'F')
    }
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.35)
    doc.line(x, y + rowH, x + w, y + rowH)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(compact ? 7.3 : 7.8)
    doc.setTextColor(...INK)
    doc.text(label, x + 2, y + (compact ? 15.5 : 14.5))

    for (const [cx, cTest] of mxCols) {
      const s = aggPitches(ps.filter(p => rTest(p) && cTest(p)))
      if (!s.n) {
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(7.5)
        doc.setTextColor(...MUTE)
        doc.text('-', cx, y + (compact ? 15.5 : 14.5))
      } else if (compact) {
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(7.2)
        doc.setTextColor(...INK)
        doc.text(`${s.n}p ${s.topCode ?? ''} ${pc(s.topShare)}`, cx, y + 9.2)
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(6.2)
        const cTone = s.xwoba != null && s.xwoba >= 0.37 ? ACCENT : s.xwoba != null && s.xwoba <= 0.27 ? BLUE : MUTE
        doc.setTextColor(...cTone)
        doc.text(`xw ${f3(s.xwoba)} · Wh ${pc(s.whiffPct)}`, cx, y + 17.2)
        doc.setFontSize(5.8)
        doc.setTextColor(...MUTE)
        doc.text(`SLG ${f3(s.slg)} · wOBA ${f3(s.woba)}`, cx, y + 24.4)
      } else {
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(7.6)
        doc.setTextColor(...INK)
        doc.text(`${s.n}p  ${s.topCode ?? ''} ${pc(s.topShare)}`, cx, y + 10.5)
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(6.7)
        const cTone = s.xwoba != null && s.xwoba >= 0.37 ? ACCENT : s.xwoba != null && s.xwoba <= 0.27 ? BLUE : MUTE
        doc.setTextColor(...cTone)
        doc.text(`xw ${f3(s.xwoba)} · SLG ${f3(s.slg)} · Wh ${pc(s.whiffPct)}`, cx, y + 19.5)
      }
    }
    y += rowH
  }
  return y + 10
}

/* ------------------------------------------------------------------ Dedicated Full-Page Pitch Dossiers (Season) */
function renderSeasonPitchDossiers(
  doc: jsPDF,
  pitcherName: string,
  data: PitcherSequenceData,
  ctx: LinkCtx,
  allLocPairs: PitchLocPairRow[],
) {
  const ps = data.pitches
  const pName = (c: string) => data.pitchNames[c] ?? pitchLabel(c)
  const shapeByCode = new Map(data.arsenalShape.map(s => [s.code, s]))

  const byType = new Map<string, SeqPitchRow[]>()
  for (const p of ps) {
    let arr = byType.get(p.t)
    if (!arr) { arr = []; byType.set(p.t, arr) }
    arr.push(p)
  }
  const pitchTypes = [...byType.entries()]
    .filter(([, arr]) => arr.length >= 10)
    .sort((a, b) => b[1].length - a[1].length)

  if (!pitchTypes.length) return

  // Precompute consecutive setup / off-pitch maps
  const nextAfter = new Map<string, SeqPitchRow[]>()
  const prevBefore = new Map<string, { prev: string; curr: SeqPitchRow }[]>()
  for (let i = 0; i < ps.length; i++) {
    const curr = ps[i]
    const prev = i > 0 && ps[i - 1].g === curr.g && ps[i - 1].a === curr.a && curr.n === ps[i - 1].n + 1 ? ps[i - 1] : null
    if (prev) {
      let a = nextAfter.get(prev.t)
      if (!a) { a = []; nextAfter.set(prev.t, a) }
      a.push(curr)
    }
    let b = prevBefore.get(curr.t)
    if (!b) { b = []; prevBefore.set(curr.t, b) }
    b.push({ prev: prev ? prev.t : '1ST', curr })
  }

  pitchTypes.forEach(([code, list], idx) => {
    doc.addPage()
    if (idx === 0) ctx.chapterPages.pitches = doc.getNumberOfPages()
    const st = aggPitches(list)
    const sh = shapeByCode.get(code)
    const rgb = hexToRgb(pitchColor(code))

    // Airy Apple Pitch Dossier Header
    let y = M
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    doc.setTextColor(...ACCENT)
    doc.text(
      `CHAPTER 05  ·  PITCH DOSSIER ${String(idx + 1).padStart(2, '0')} OF ${String(pitchTypes.length).padStart(2, '0')}  ·  ${pitcherName.toUpperCase()}`,
      M,
      y + 6,
    )

    doc.setFillColor(...rgb)
    doc.circle(M + 6, y + 23, 5.5, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(22)
    doc.setTextColor(...INK)
    doc.text(`${pName(code)}`, M + 17, y + 29)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.0)
    doc.setTextColor(...MUTE)
    const subParts = [
      `${st.n} pitches (${pc1(ps.length ? st.n / ps.length : null)} usage)`,
      sh?.spin ? `${sh.spin} rpm` : null,
      sh?.ext ? `${f1(sh.ext)} ft ext` : null,
      sh?.armAngle ? `${f1(sh.armAngle)}° slot` : null,
    ].filter(Boolean)
    doc.text(subParts.join('  ·  '), M + 17, y + 42)
    y += 52

    // 5-Metric Floating Hero Strip for this pitch
    const afterList = nextAfter.get(code) ?? []
    const afterTotal = aggPitches(afterList)
    const lgP = data.league?.byPitch[code]
    y = drawHeroMetrics(doc, y, [
      { label: 'Velocity', value: st.avgVelo != null ? `${f1(st.avgVelo)}` : '-', sub: `Max ${f1(st.maxVelo)} mph · ${st.ba != null ? `${f3(st.ba)} BA` : ''}` },
      { label: 'Shape (IVB / HB)', value: sh ? `${f1(sh.ivb)}" / ${f1(sh.hb)}"` : '-', sub: sh?.spin ? `${sh.spin} rpm` : 'Induced break' },
      { label: 'Whiff / CSW', value: pc(st.whiffPct), sub: lgP ? `MLB ${pc(lgP.whiffPct)} · CSW ${pc(st.cswPct)}` : `CSW ${pc(st.cswPct)} · Zone ${pc(st.zonePct)}`, tone: (st.whiffPct ?? 0) >= 0.30 ? 'blue' : 'ink' },
      { label: `On ${code} xw / SLG`, value: f3(st.xwoba), sub: lgP ? `MLB ${f3(lgP.xwoba)} · SLG ${f3(st.slg)}` : `wOBA ${f3(st.woba)} · SLG ${f3(st.slg)}`, tone: (st.xwoba ?? 0.31) <= 0.27 ? 'blue' : (st.xwoba ?? 0) >= 0.37 ? 'accent' : 'ink' },
      { label: 'Z-Sw% / Chase%', value: `${pc(st.zSwPct)} / ${pc(st.oSwPct)}`, sub: lgP ? `MLB ${pc(lgP.zSwPct)} / ${pc(lgP.oSwPct)} · Zone ${pc(st.zonePct)}` : `Zone ${pc(st.zonePct)} · After ${f3(afterTotal.xwoba)}`, tone: lgP && st.zSwPct != null && lgP.zSwPct != null && st.zSwPct <= lgP.zSwPct - 0.06 ? 'blue' : 'ink' },
    ])

    // 3-Panel Apple Gallery Row: Location Cluster | 17-Zone Damage + Sw% | Arm Angle & Release
    const wCluster = 172
    const wHeat = 184
    const wArm = CW - wCluster - wHeat - 16 // 156pt
    const figH = 212
    drawClusterZonePlot(doc, M, y, wCluster, figH, list, data.throws, {
      title: `${shortPitchName(code, data.pitchNames)} Cluster`,
      singlePitchCode: code,
    })
    draw17ZoneHeatmap(doc, M + wCluster + 8, y, wHeat, figH, list, data.throws, `${shortPitchName(code, data.pitchNames)} 17-Zone`, { mode: 'xwoba' })
    drawArmAngleCard(doc, M + wCluster + wHeat + 16, y, wArm, figH, sh, data.arsenalShape, data.throws)
    y += figH + 16

    // Middle: Side-by-Side Spec Tables (Left = Follow-Up Results After Pitch, Right = Preceding Pitch Impact)
    const tblW = (CW - 20) / 2
    const leftX = M
    const rightX = M + tblW + 20

    // Left: Follow-Up Results After This Pitch
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.8)
    doc.setTextColor(...ACCENT)
    doc.text(`Follow-Up After ${code} (${code} > Next)`, leftX, y + 6)
    let ly = drawSpecHeader(doc, leftX, y + 12, tblW, [
      { label: 'Follow-Up', x: leftX + 2 },
      { label: 'N', x: leftX + 104, align: 'right' },
      { label: 'Wh%', x: leftX + 134, align: 'right' },
      { label: 'SLG', x: leftX + 168, align: 'right' },
      { label: 'wOBA', x: leftX + 200, align: 'right' },
      { label: 'xwOBA', x: leftX + 230, align: 'right' },
      { label: 'EV', x: leftX + tblW - 2, align: 'right' },
    ])

    const afterByNext = new Map<string, SeqPitchRow[]>()
    for (const np of afterList) {
      let arr = afterByNext.get(np.t)
      if (!arr) { arr = []; afterByNext.set(np.t, arr) }
      arr.push(np)
    }
    const afterRows = [...afterByNext.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 6)
    afterRows.forEach(([nextCode, arr], ri) => {
      const s = aggPitches(arr)
      if (ri % 2 === 1) { doc.setFillColor(...WASH); doc.rect(leftX, ly, tblW, 15.5, 'F') }
      doc.setDrawColor(...LINE); doc.setLineWidth(0.35); doc.line(leftX, ly + 15.5, leftX + tblW, ly + 15.5)
      drawPitchDot(doc, leftX + 5, ly + 8.5, nextCode, 2.4)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.3); doc.setTextColor(...INK)
      doc.text(`${nextCode} ${shortPitchName(nextCode, data.pitchNames)}`, leftX + 11, ly + 10.5)
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
      doc.text(String(s.n), leftX + 104, ly + 10.5, { align: 'right' })
      doc.text(pc(s.whiffPct), leftX + 134, ly + 10.5, { align: 'right' })
      doc.text(f3(s.slg), leftX + 168, ly + 10.5, { align: 'right' })
      doc.text(f3(s.woba), leftX + 200, ly + 10.5, { align: 'right' })
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(...(s.xwoba != null && s.xwoba >= 0.37 ? ACCENT : s.xwoba != null && s.xwoba <= 0.27 ? BLUE : INK))
      doc.text(f3(s.xwoba), leftX + 230, ly + 10.5, { align: 'right' })
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
      doc.text(f1(s.avgEv), leftX + tblW - 2, ly + 10.5, { align: 'right' })
      ly += 15.5
    })
    if (afterTotal.n > 0) {
      doc.setFillColor(...SURFACE); doc.rect(leftX, ly, tblW, 16, 'F')
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.3); doc.setTextColor(...INK)
      doc.text(`Total after ${code}`, leftX + 4, ly + 10.8)
      doc.text(String(afterTotal.n), leftX + 104, ly + 10.8, { align: 'right' })
      doc.text(pc(afterTotal.whiffPct), leftX + 134, ly + 10.8, { align: 'right' })
      doc.text(f3(afterTotal.slg), leftX + 168, ly + 10.8, { align: 'right' })
      doc.text(f3(afterTotal.woba), leftX + 200, ly + 10.8, { align: 'right' })
      doc.text(f3(afterTotal.xwoba), leftX + 230, ly + 10.8, { align: 'right' })
      doc.text(f1(afterTotal.avgEv), leftX + tblW - 2, ly + 10.8, { align: 'right' })
      ly += 16
    }

    // Right: Preceding Pitch Impact
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.8)
    doc.setTextColor(...INK)
    doc.text(`Preceding Pitch Setup (Prior > ${code})`, rightX, y + 6)
    let ry = drawSpecHeader(doc, rightX, y + 12, tblW, [
      { label: 'Preceded By', x: rightX + 2 },
      { label: 'N', x: rightX + 104, align: 'right' },
      { label: 'Wh%', x: rightX + 134, align: 'right' },
      { label: 'SLG', x: rightX + 168, align: 'right' },
      { label: 'wOBA', x: rightX + 200, align: 'right' },
      { label: 'xwOBA', x: rightX + 230, align: 'right' },
      { label: 'EV', x: rightX + tblW - 2, align: 'right' },
    ])

    const beforeMap = new Map<string, SeqPitchRow[]>()
    for (const item of prevBefore.get(code) ?? []) {
      let arr = beforeMap.get(item.prev)
      if (!arr) { arr = []; beforeMap.set(item.prev, arr) }
      arr.push(item.curr)
    }
    const beforeRows = [...beforeMap.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 6)
    beforeRows.forEach(([prevCode, arr], ri) => {
      const s = aggPitches(arr)
      if (ri % 2 === 1) { doc.setFillColor(...WASH); doc.rect(rightX, ry, tblW, 15.5, 'F') }
      doc.setDrawColor(...LINE); doc.setLineWidth(0.35); doc.line(rightX, ry + 15.5, rightX + tblW, ry + 15.5)
      if (prevCode !== '1ST') drawPitchDot(doc, rightX + 5, ry + 8.5, prevCode, 2.4)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.3); doc.setTextColor(...INK)
      doc.text(prevCode === '1ST' ? 'First pitch of AB' : `After ${prevCode} (${shortPitchName(prevCode, data.pitchNames)})`, rightX + (prevCode === '1ST' ? 2 : 11), ry + 10.5)
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
      doc.text(String(s.n), rightX + 104, ry + 10.5, { align: 'right' })
      doc.text(pc(s.whiffPct), rightX + 134, ry + 10.5, { align: 'right' })
      doc.text(f3(s.slg), rightX + 168, ry + 10.5, { align: 'right' })
      doc.text(f3(s.woba), rightX + 200, ry + 10.5, { align: 'right' })
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(...(s.xwoba != null && s.xwoba >= 0.37 ? ACCENT : s.xwoba != null && s.xwoba <= 0.27 ? BLUE : INK))
      doc.text(f3(s.xwoba), rightX + 230, ry + 10.5, { align: 'right' })
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
      doc.text(f1(s.avgEv), rightX + tblW - 2, ry + 10.5, { align: 'right' })
      ry += 15.5
    })

    // Pitch + Location Transition Highlight Strip for this pitch
    let botY = Math.max(ly, ry) + 12
    const pitchLocs = allLocPairs.filter(r => r.prev === code && r.n >= 6 && r.xwoba != null && r.den >= 3)
    if (pitchLocs.length && botY + 26 < PAGE_H - 96) {
      const bestLoc = [...pitchLocs].sort((a, b) => (a.xwoba ?? 9) - (b.xwoba ?? 9))[0]
      const riskLoc = [...pitchLocs].sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0))[0]
      doc.setFillColor(...WASH)
      doc.roundedRect(M, botY, CW, 24, 6, 6, 'F')
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(...ACCENT)
      doc.text('LOCATION TRANSITIONS (SEASON AGGREGATE)', M + 10, botY + 9.5)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.1); doc.setTextColor(...INK)
      const bestStr = `Best: ${bestLoc.prev} (${bestLoc.prevLoc}) > ${bestLoc.next} (${bestLoc.nextLoc})  ${bestLoc.n}p, ${f3(bestLoc.xwoba)} xw, ${pc(bestLoc.whiffPct)} Wh`
      const riskStr =
        riskLoc && (riskLoc.prevLoc !== bestLoc.prevLoc || riskLoc.next !== bestLoc.next || riskLoc.nextLoc !== bestLoc.nextLoc)
          ? `  ·  Risk: ${riskLoc.prev} (${riskLoc.prevLoc}) > ${riskLoc.next} (${riskLoc.nextLoc})  ${riskLoc.n}p, ${f3(riskLoc.xwoba)} xw`
          : ''
      doc.text(`${bestStr}${riskStr}`, M + 10, botY + 19.2)
      botY += 32
    } else {
      botY += 6
    }

    // Bottom Situational Strip (Count, Base, Platoon, TTO)
    if (botY + 54 < PAGE_H - 34) {
      doc.setFillColor(...SURFACE)
      doc.roundedRect(M, botY, CW, 54, 8, 8, 'F')
      const slices: [string, SeqPitchRow[]][] = [
        ['0-0', list.filter(p => p.b === 0 && p.k === 0)],
        ['Ahead', list.filter(p => AHEAD_COUNTS.has(`${p.b}-${p.k}`))],
        ['Behind', list.filter(p => HITTER_COUNTS.has(`${p.b}-${p.k}`))],
        ['2-Strike', list.filter(p => p.k === 2)],
        ['RISP', list.filter(p => (p.ob & 6) !== 0)],
        ['vs RHH', list.filter(p => p.s === 'R')],
        ['vs LHH', list.filter(p => p.s === 'L')],
        ['2nd+ TTO', list.filter(p => (p.tto ?? 0) >= 2)],
      ]
      const sw = CW / slices.length
      slices.forEach(([lbl, arr], si) => {
        const cx = M + si * sw
        if (si > 0) {
          doc.setDrawColor(...LINE)
          doc.setLineWidth(0.4)
          doc.line(cx, botY + 10, cx, botY + 46)
        }
        const s = aggPitches(arr)
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(6.4)
        doc.setTextColor(...MUTE)
        doc.text(lbl.toUpperCase(), cx + 7, botY + 15)
        doc.setFontSize(9.5)
        doc.setTextColor(...(s.xwoba != null && s.xwoba >= 0.37 ? ACCENT : s.xwoba != null && s.xwoba <= 0.27 ? BLUE : INK))
        doc.text(f3(s.xwoba), cx + 7, botY + 31)
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(6.6)
        doc.setTextColor(...BODY)
        doc.text(`${s.n}p · Wh ${pc(s.whiffPct)}`, cx + 7, botY + 44)
      })
    }
  })
}

/* ------------------------------------------------------------------ Compact 2-Per-Page Pitch Cards (Single Game) */
function renderGamePitchCards(
  doc: jsPDF,
  pitcherName: string,
  scopeTitle: string,
  ps: SeqPitchRow[],
  throws: 'L' | 'R',
  pitchNames: Record<string, string>,
) {
  const pName = (c: string) => pitchNames[c] ?? pitchLabel(c)
  const byType = new Map<string, SeqPitchRow[]>()
  for (const p of ps) {
    let arr = byType.get(p.t)
    if (!arr) { arr = []; byType.set(p.t, arr) }
    arr.push(p)
  }
  const pitchTypes = [...byType.entries()]
    .filter(([, arr]) => arr.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)

  if (!pitchTypes.length) return

  const nextAfter = new Map<string, SeqPitchRow[]>()
  const prevBefore = new Map<string, { prev: string; curr: SeqPitchRow }[]>()
  for (let i = 0; i < ps.length; i++) {
    const curr = ps[i]
    const prev = i > 0 && ps[i - 1].g === curr.g && ps[i - 1].a === curr.a && curr.n === ps[i - 1].n + 1 ? ps[i - 1] : null
    if (prev) {
      let a = nextAfter.get(prev.t)
      if (!a) { a = []; nextAfter.set(prev.t, a) }
      a.push(curr)
    }
    let b = prevBefore.get(curr.t)
    if (!b) { b = []; prevBefore.set(curr.t, b) }
    b.push({ prev: prev ? prev.t : '1ST', curr })
  }

  const CARD_H = 304
  for (let idx = 0; idx < pitchTypes.length; idx++) {
    const slot = idx % 2
    if (slot === 0) {
      doc.addPage()
      drawChapterHeader(
        doc,
        `${pitcherName} · ${scopeTitle} · Per-Pitch Breakdown`,
        'Arsenal Execution & Setup Value',
      )
    }

    const [code, list] = pitchTypes[idx]
    const st = aggPitches(list)
    const by = M + 48 + slot * (CARD_H + 18)

    // Soft borderless alabaster surface card
    doc.setFillColor(...SURFACE)
    doc.roundedRect(M, by, CW, CARD_H, 10, 10, 'F')

    // Pitch header
    drawPitchDot(doc, M + 18, by + 20, code, 4.5)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(...INK)
    doc.text(`${pName(code)} (${code})`, M + 28, by + 24)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.6)
    doc.setTextColor(...MUTE)
    doc.text(
      `${st.n}p (${pc(ps.length ? st.n / ps.length : null)})  ·  ${f1(st.avgVelo)} mph (max ${f1(st.maxVelo)})  ·  Zone ${pc(st.zonePct)}  ·  Whiff ${pc(st.whiffPct)}  ·  CSW ${pc(st.cswPct)}  ·  xwOBA ${f3(st.xwoba)}`,
      M + 28,
      by + 36,
    )

    // Left: White rounded cluster mini-plot
    drawClusterZonePlot(doc, M + 12, by + 46, 174, 210, list, throws, {
      title: `${code} Cluster`,
      singlePitchCode: code,
    })

    // Left bottom: Platoon & TTO quick read
    const vsR = aggPitches(list.filter(p => p.s === 'R'))
    const vsL = aggPitches(list.filter(p => p.s === 'L'))
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.8)
    doc.setTextColor(...BODY)
    doc.text(`vs RHH: ${vsR.n}p · Wh ${pc(vsR.whiffPct)} · xw ${f3(vsR.xwoba)}`, M + 14, by + 272)
    doc.text(`vs LHH: ${vsL.n}p · Wh ${pc(vsL.whiffPct)} · xw ${f3(vsL.xwoba)}`, M + 14, by + 284)

    // Right: Off-Pitch & Setup tables
    const rx = M + 198
    const rw = CW - 210
    let ry = by + 50

    const afterList = nextAfter.get(code) ?? []
    const afterTotal = aggPitches(afterList)
    const afterByNext = new Map<string, SeqPitchRow[]>()
    for (const np of afterList) {
      let a = afterByNext.get(np.t)
      if (!a) { a = []; afterByNext.set(np.t, a) }
      a.push(np)
    }
    const afterRows = [...afterByNext.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 4)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.4)
    doc.setTextColor(...ACCENT)
    doc.text(`Follow-Up After ${code} (${code} > Next)`, rx, ry + 6)
    ry = drawSpecHeader(doc, rx, ry + 10, rw, [
      { label: 'Follow-Up', x: rx + 2 },
      { label: 'N', x: rx + 130, align: 'right' },
      { label: 'Sw%', x: rx + 170, align: 'right' },
      { label: 'Wh%', x: rx + 210, align: 'right' },
      { label: 'xwOBA', x: rx + 256, align: 'right' },
      { label: 'EV', x: rx + rw - 2, align: 'right' },
    ])

    if (afterRows.length) {
      for (const [nc, arr] of afterRows) {
        const s = aggPitches(arr)
        doc.setDrawColor(...LINE); doc.line(rx, ry + 13.5, rx + rw, ry + 13.5)
        drawPitchDot(doc, rx + 5, ry + 7.5, nc, 2.2)
        doc.setFont('helvetica', 'bold'); doc.setFontSize(7.3); doc.setTextColor(...INK)
        doc.text(`${nc} ${shortPitchName(nc, pitchNames)}`, rx + 11, ry + 9.5)
        doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
        doc.text(String(s.n), rx + 130, ry + 9.5, { align: 'right' })
        doc.text(pc(s.swingPct), rx + 170, ry + 9.5, { align: 'right' })
        doc.text(pc(s.whiffPct), rx + 210, ry + 9.5, { align: 'right' })
        doc.text(f3(s.xwoba), rx + 256, ry + 9.5, { align: 'right' })
        doc.text(f1(s.avgEv), rx + rw - 2, ry + 9.5, { align: 'right' })
        ry += 13.5
      }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.3); doc.setTextColor(...INK)
      doc.text(`Total after ${code}`, rx + 2, ry + 10)
      doc.text(String(afterTotal.n), rx + 130, ry + 10, { align: 'right' })
      doc.text(pc(afterTotal.swingPct), rx + 170, ry + 10, { align: 'right' })
      doc.text(pc(afterTotal.whiffPct), rx + 210, ry + 10, { align: 'right' })
      doc.text(f3(afterTotal.xwoba), rx + 256, ry + 10, { align: 'right' })
      doc.text(f1(afterTotal.avgEv), rx + rw - 2, ry + 10, { align: 'right' })
      ry += 18
    } else {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor(...MUTE)
      doc.text(`No follow-up pitches after ${code}.`, rx + 2, ry + 10)
      ry += 16
    }

    // Preceding Pitch Setup
    const beforeMap = new Map<string, SeqPitchRow[]>()
    for (const item of prevBefore.get(code) ?? []) {
      let a = beforeMap.get(item.prev)
      if (!a) { a = []; beforeMap.set(item.prev, a) }
      a.push(item.curr)
    }
    const beforeRows = [...beforeMap.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 3)

    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.2); doc.setTextColor(...INK)
    doc.text(`Preceding Pitch Into ${code}`, rx, ry + 6)
    ry = drawSpecHeader(doc, rx, ry + 10, rw, [
      { label: 'Preceded By', x: rx + 2 },
      { label: 'N', x: rx + 130, align: 'right' },
      { label: 'Sw%', x: rx + 170, align: 'right' },
      { label: 'Wh%', x: rx + 210, align: 'right' },
      { label: 'xwOBA', x: rx + 256, align: 'right' },
      { label: 'EV', x: rx + rw - 2, align: 'right' },
    ])
    for (const [pcCode, arr] of beforeRows) {
      const s = aggPitches(arr)
      doc.setDrawColor(...LINE); doc.line(rx, ry + 13, rx + rw, ry + 13)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...INK)
      doc.text(pcCode === '1ST' ? 'First pitch of AB' : `After ${pcCode} (${shortPitchName(pcCode, pitchNames)})`, rx + 2, ry + 9)
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
      doc.text(String(s.n), rx + 130, ry + 9, { align: 'right' })
      doc.text(pc(s.swingPct), rx + 170, ry + 9, { align: 'right' })
      doc.text(pc(s.whiffPct), rx + 210, ry + 9, { align: 'right' })
      doc.text(f3(s.xwoba), rx + 256, ry + 9, { align: 'right' })
      doc.text(f1(s.avgEv), rx + rw - 2, ry + 9, { align: 'right' })
      ry += 13
    }

    // Bottom count/base pills inside card
    const stripY = by + CARD_H - 36
    const miniSlices: [string, SeqPitchRow[]][] = [
      ['0-0', list.filter(p => p.b === 0 && p.k === 0)],
      ['Ahead', list.filter(p => AHEAD_COUNTS.has(`${p.b}-${p.k}`))],
      ['Behind', list.filter(p => HITTER_COUNTS.has(`${p.b}-${p.k}`))],
      ['2-Str', list.filter(p => p.k === 2)],
      ['RISP', list.filter(p => (p.ob & 6) !== 0)],
    ]
    const msw = rw / miniSlices.length
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(rx, stripY, rw, 26, 6, 6, 'F')
    miniSlices.forEach(([lbl, sl], mi) => {
      const mx = rx + mi * msw
      if (mi > 0) { doc.setDrawColor(...LINE); doc.line(mx, stripY + 5, mx, stripY + 21) }
      const s = aggPitches(sl)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(5.9); doc.setTextColor(...MUTE)
      doc.text(lbl.toUpperCase(), mx + 5, stripY + 10)
      doc.setFontSize(7.2); doc.setTextColor(...INK)
      doc.text(`${s.n}p · ${f3(s.xwoba)}`, mx + 5, stripY + 20)
    })
  }
}

/* ------------------------------------------------------------------ Sequences Architecture Section */
function renderSequencesSection(
  doc: jsPDF,
  pitcherName: string,
  scopeTitle: string,
  ps: SeqPitchRow[],
  throws: 'L' | 'R',
  pitchNames: Record<string, string>,
  ctx: LinkCtx,
  isSingleGame = false,
) {
  doc.addPage()
  if (!isSingleGame) ctx.chapterPages.sequences = doc.getNumberOfPages()
  let y = drawChapterHeader(
    doc,
    isSingleGame
      ? `${pitcherName}  ·  ${scopeTitle}  ·  Sequencing Architecture`
      : `Chapter 06A  ·  ${pitcherName}  ·  Sequencing Architecture`,
    'Setup Value & Pitch Tunnels',
    isSingleGame
      ? 'Next-pitch setup value (BA, SLG, wOBA, xwOBA), 2-pitch pairings, and pitch-plus-location transitions.'
      : 'Next-pitch outcomes by setup offering, top 2-pitch pairings, and 3-pitch tunnel chains.',
  )
  const seqCodes = [...new Set(ps.map(p => p.t))]
  y = drawPitchKeyStrip(doc, y, seqCodes, pitchNames)

  // 1. Setup Value Rollup + Visual Dual-Chart Panel (Next-Pitch xwOBA vs .315 MLB Avg & Whiff% by Setup Pitch)
  const offMap = new Map<string, SeqPitchRow[]>()
  for (let i = 1; i < ps.length; i++) {
    const prev = ps[i - 1], curr = ps[i]
    if (prev.g !== curr.g || prev.a !== curr.a || curr.n !== prev.n + 1) continue
    let arr = offMap.get(prev.t)
    if (!arr) { arr = []; offMap.set(prev.t, arr) }
    arr.push(curr)
  }
  const offRollup = [...offMap.entries()]
    .map(([code, arr]) => ({ code, ...aggPitches(arr) }))
    .sort((a, b) => (a.xwoba ?? 9) - (b.xwoba ?? 9))

  const visRows = offRollup.slice(0, 6)
  if (visRows.length) {
    const panelH = Math.max(82, 34 + visRows.length * 14.5)
    const halfW = (CW - 12) / 2
    const leftX = M
    const rightX = M + halfW + 12

    // Left Visual Card: Next-Pitch xwOBA Allowed by Setup Pitch (with .315 MLB avg vertical dashed guide)
    doc.setFillColor(...SURFACE)
    doc.roundedRect(leftX, y, halfW, panelH, 8, 8, 'F')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.0); doc.setTextColor(...INK)
    doc.text('Next-Pitch xwOBA After Setup Offering', leftX + 10, y + 14)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...MUTE)
    doc.text('Lower = stronger setup suppression · dashed = .315 MLB avg', leftX + 10, y + 23)

    const barX0 = leftX + 68
    const barMaxW = halfW - 118
    const mlbX = barX0 + (0.315 / 0.5) * barMaxW
    doc.setDrawColor(...HAIR); doc.setLineWidth(0.6)
    for (let dy = y + 28; dy < y + panelH - 8; dy += 4.5) {
      doc.line(mlbX, dy, mlbX, Math.min(y + panelH - 8, dy + 2.4))
    }

    visRows.forEach((r, idx) => {
      const ry = y + 32 + idx * 14.5
      drawPitchDot(doc, leftX + 14, ry + 3.5, r.code, 2.5)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.1); doc.setTextColor(...INK)
      doc.text(`After ${r.code}`, leftX + 21, ry + 5.8)

      doc.setFillColor(235, 233, 228)
      doc.roundedRect(barX0, ry + 0.5, barMaxW, 7.2, 2, 2, 'F')
      if (r.xwoba != null) {
        const bw = Math.max(4, Math.min(1, r.xwoba / 0.5) * barMaxW)
        const bCol: [number, number, number] = r.xwoba <= 0.275 ? BLUE : r.xwoba >= 0.35 ? ACCENT : [120, 120, 126]
        doc.setFillColor(...bCol)
        doc.roundedRect(barX0, ry + 0.5, bw, 7.2, 2, 2, 'F')
      }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.0)
      doc.setTextColor(...(r.xwoba != null && r.xwoba >= 0.35 ? ACCENT : r.xwoba != null && r.xwoba <= 0.275 ? BLUE : INK))
      doc.text(`${f3(r.xwoba)}`, leftX + halfW - 34, ry + 5.8, { align: 'right' })
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...MUTE)
      doc.text(`(${r.n}p)`, leftX + halfW - 8, ry + 5.8, { align: 'right' })
    })

    // Right Visual Card: Next-Pitch Whiff% & Primary Follow-Up
    doc.setFillColor(...SURFACE)
    doc.roundedRect(rightX, y, halfW, panelH, 8, 8, 'F')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.0); doc.setTextColor(...INK)
    doc.text('Next-Pitch Whiff% & Top Follow-Up', rightX + 10, y + 14)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...MUTE)
    doc.text('Higher whiff = stronger tunnel deception · dashed = 25% MLB avg', rightX + 10, y + 23)

    const wBarX0 = rightX + 68
    const wBarMaxW = halfW - 134
    const mlbWhX = wBarX0 + (0.25 / 0.5) * wBarMaxW
    doc.setDrawColor(...HAIR); doc.setLineWidth(0.6)
    for (let dy = y + 28; dy < y + panelH - 8; dy += 4.5) {
      doc.line(mlbWhX, dy, mlbWhX, Math.min(y + panelH - 8, dy + 2.4))
    }

    visRows.forEach((r, idx) => {
      const ry = y + 32 + idx * 14.5
      drawPitchDot(doc, rightX + 14, ry + 3.5, r.code, 2.5)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.1); doc.setTextColor(...INK)
      doc.text(`After ${r.code}`, rightX + 21, ry + 5.8)

      doc.setFillColor(235, 233, 228)
      doc.roundedRect(wBarX0, ry + 0.5, wBarMaxW, 7.2, 2, 2, 'F')
      if (r.whiffPct != null) {
        const bw = Math.max(3, Math.min(1, r.whiffPct / 0.5) * wBarMaxW)
        const rgb = hexToRgb(pitchColor(r.code))
        doc.setFillColor(...rgb)
        doc.roundedRect(wBarX0, ry + 0.5, bw, 7.2, 2, 2, 'F')
      }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.0); doc.setTextColor(...INK)
      doc.text(pc(r.whiffPct), wBarX0 + wBarMaxW + 22, ry + 5.8, { align: 'right' })
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...MUTE)
      doc.text(r.topCode ? `-> ${r.topCode} ${pc(r.topShare)}` : '-', rightX + halfW - 8, ry + 5.8, { align: 'right' })
    })

    y += panelH + 12
  }

  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.6); doc.setTextColor(...INK)
  doc.text('Setup Effectiveness Spec Table (Next-Pitch Outcomes by Preceding Offering)', M, y + 5)
  y = drawSpecHeader(doc, M, y + 10, CW, [
    { label: 'Setup Pitch', x: M + 2 },
    { label: 'Next P', x: M + 150, align: 'right' },
    { label: 'Top Follow', x: M + 164 },
    { label: 'Wh%', x: M + 258, align: 'right' },
    { label: 'BA', x: M + 296, align: 'right' },
    { label: 'SLG', x: M + 334, align: 'right' },
    { label: 'wOBA', x: M + 374, align: 'right' },
    { label: 'xwOBA', x: M + 416, align: 'right' },
    { label: 'EV', x: M + 462, align: 'right' },
    { label: 'K / H', x: M + CW - 2, align: 'right' },
  ])

  offRollup.forEach((r, ri) => {
    if (ri % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, 14.5, 'F') }
    doc.setDrawColor(...LINE); doc.line(M, y + 14.5, M + CW, y + 14.5)
    drawPitchDot(doc, M + 5, y + 7.6, r.code, 2.5)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.4); doc.setTextColor(...INK)
    doc.text(`After ${shortPitchName(r.code, pitchNames)} (${r.code})`, M + 13, y + 9.8)
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(String(r.n), M + 150, y + 9.8, { align: 'right' })
    doc.text(r.topCode ? `${r.topCode} (${pc(r.topShare)})` : '-', M + 164, y + 9.8)
    doc.text(pc(r.whiffPct), M + 258, y + 9.8, { align: 'right' })
    doc.text(f3(r.ba), M + 296, y + 9.8, { align: 'right' })
    doc.text(f3(r.slg), M + 334, y + 9.8, { align: 'right' })
    doc.text(f3(r.woba), M + 374, y + 9.8, { align: 'right' })
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...(r.xwoba != null && r.xwoba >= 0.36 ? ACCENT : r.xwoba != null && r.xwoba <= 0.27 ? BLUE : INK))
    doc.text(f3(r.xwoba), M + 416, y + 9.8, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(f1(r.avgEv), M + 462, y + 9.8, { align: 'right' })
    doc.text(`${r.ks} / ${r.hits}`, M + CW - 2, y + 9.8, { align: 'right' })
    y += 14.5
  })
  y += 14

  // 2. Top 2-Pitch Sequences (with inline xwOBA visual bar vs .315 MLB avg — no bogus single-game link on season totals)
  const pairs = buildPairs(ps).slice(0, isSingleGame ? 10 : 12)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.8); doc.setTextColor(...INK)
  doc.text('Top 2-Pitch Pairings (Setup > Follow-Up)', M, y + 5)
  y = drawSpecHeader(
    doc,
    M,
    y + 10,
    CW,
    isSingleGame
      ? [
          { label: 'Sequence', x: M + 2 },
          { label: 'N', x: M + 194, align: 'right' },
          { label: 'Sw%', x: M + 230, align: 'right' },
          { label: 'Wh%', x: M + 266, align: 'right' },
          { label: 'SLG', x: M + 306, align: 'right' },
          { label: 'wOBA', x: M + 346, align: 'right' },
          { label: 'xwOBA', x: M + 390, align: 'right' },
          { label: 'EV', x: M + 432, align: 'right' },
          { label: 'Hard%', x: M + 476, align: 'right' },
          { label: 'K/H', x: M + CW - 2, align: 'right' },
        ]
      : [
          { label: 'Sequence', x: M + 2 },
          { label: 'N', x: M + 186, align: 'right' },
          { label: 'Sw%', x: M + 220, align: 'right' },
          { label: 'Wh%', x: M + 254, align: 'right' },
          { label: 'SLG', x: M + 292, align: 'right' },
          { label: 'wOBA', x: M + 330, align: 'right' },
          { label: 'xwOBA', x: M + 370, align: 'right' },
          { label: 'EV', x: M + 404, align: 'right' },
          { label: 'K/H', x: M + 440, align: 'right' },
          { label: 'xwOBA vs .315', x: M + CW - 2, align: 'right' },
        ],
  )

  pairs.forEach((pr, ri) => {
    if (y + 14 > PAGE_H - 36) return
    if (ri % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, 14, 'F') }
    doc.setDrawColor(...LINE); doc.line(M, y + 14, M + CW, y + 14)
    drawPitchDot(doc, M + 5, y + 7.2, pr.prev, 2.3)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.3); doc.setTextColor(...BODY)
    doc.text(`${shortPitchName(pr.prev, pitchNames)}  >`, M + 12, y + 9.5)
    drawPitchDot(doc, M + 96, y + 7.2, pr.next, 2.3)
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK)
    doc.text(shortPitchName(pr.next, pitchNames), M + 103, y + 9.5)
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    if (isSingleGame) {
      doc.text(String(pr.n), M + 194, y + 9.5, { align: 'right' })
      doc.text(pc(pr.swingPct), M + 230, y + 9.5, { align: 'right' })
      doc.text(pc(pr.whiffPct), M + 266, y + 9.5, { align: 'right' })
      doc.text(f3(pr.slg), M + 306, y + 9.5, { align: 'right' })
      doc.text(f3(pr.woba), M + 346, y + 9.5, { align: 'right' })
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(...(pr.xwoba != null && pr.xwoba >= 0.37 ? ACCENT : pr.xwoba != null && pr.xwoba <= 0.27 ? BLUE : INK))
      doc.text(f3(pr.xwoba), M + 390, y + 9.5, { align: 'right' })
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
      doc.text(f1(pr.avgEv), M + 432, y + 9.5, { align: 'right' })
      doc.text(pc(pr.hardPct), M + 476, y + 9.5, { align: 'right' })
      doc.text(`${pr.ks}/${pr.hits}`, M + CW - 2, y + 9.5, { align: 'right' })
    } else {
      doc.text(String(pr.n), M + 186, y + 9.5, { align: 'right' })
      doc.text(pc(pr.swingPct), M + 220, y + 9.5, { align: 'right' })
      doc.text(pc(pr.whiffPct), M + 254, y + 9.5, { align: 'right' })
      doc.text(f3(pr.slg), M + 292, y + 9.5, { align: 'right' })
      doc.text(f3(pr.woba), M + 330, y + 9.5, { align: 'right' })
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(...(pr.xwoba != null && pr.xwoba >= 0.36 ? ACCENT : pr.xwoba != null && pr.xwoba <= 0.27 ? BLUE : INK))
      doc.text(f3(pr.xwoba), M + 370, y + 9.5, { align: 'right' })
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
      doc.text(f1(pr.avgEv), M + 404, y + 9.5, { align: 'right' })
      doc.text(`${pr.ks}/${pr.hits}`, M + 440, y + 9.5, { align: 'right' })
      // Visual diverging xwOBA bar around .315 MLB baseline
      const bx0 = M + 454
      const bwMax = CW - 456
      const midX = bx0 + bwMax / 2
      doc.setFillColor(238, 236, 232)
      doc.roundedRect(bx0, y + 4.3, bwMax, 5.2, 1.5, 1.5, 'F')
      doc.setDrawColor(...HAIR); doc.setLineWidth(0.5); doc.line(midX, y + 3.2, midX, y + 10.6)
      if (pr.xwoba != null) {
        const diff = Math.max(-0.20, Math.min(0.20, pr.xwoba - 0.315))
        const span = (Math.abs(diff) / 0.20) * (bwMax / 2)
        doc.setFillColor(...(diff <= 0 ? BLUE : ACCENT))
        doc.rect(diff <= 0 ? midX - span : midX, y + 4.3, Math.max(1.5, span), 5.2, 'F')
      }
    }
    y += 14
  })
  y += 12

  // 3. Single-Game: Pitch + Location -> Pitch + Location right on this page; Season: Top 3-Pitch Chains
  if (isSingleGame) {
    const locPairs = buildPitchLocPairs(ps, throws).filter(r => r.n >= 2).slice(0, 10)
    if (locPairs.length && y + 48 < PAGE_H - 42) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...INK)
      doc.text('Pitch + Location Transitions (This Outing)', M, y + 6)
      y = drawSpecHeader(doc, M, y + 12, CW, [
        { label: 'Setup (Loc) > Next (Loc)', x: M + 2 },
        { label: 'N', x: M + 196, align: 'right' },
        { label: 'dZ"', x: M + 228, align: 'right' },
        { label: 'Wh%', x: M + 264, align: 'right' },
        { label: 'SLG', x: M + 302, align: 'right' },
        { label: 'wOBA', x: M + 340, align: 'right' },
        { label: 'xwOBA', x: M + 380, align: 'right' },
        { label: 'EV', x: M + 414, align: 'right' },
        { label: 'Sample PA (Pitch Log)', x: M + CW - 2, align: 'right' },
      ])
      for (const lp of locPairs) {
        if (y + 14.5 > PAGE_H - 36) break
        doc.setDrawColor(...LINE); doc.line(M, y + 14.5, M + CW, y + 14.5)
        drawPitchDot(doc, M + 5, y + 7.5, lp.prev, 2.2)
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7.1); doc.setTextColor(...BODY)
        doc.text(`${lp.prev} (${lp.prevLoc})  >`, M + 11, y + 9.8)
        drawPitchDot(doc, M + 92, y + 7.5, lp.next, 2.2)
        doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK)
        doc.text(`${lp.next} (${lp.nextLoc})`, M + 98, y + 9.8)
        doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
        doc.text(String(lp.n), M + 196, y + 9.8, { align: 'right' })
        doc.text(`${lp.avgDzIn >= 0 ? '+' : ''}${lp.avgDzIn.toFixed(0)}"`, M + 228, y + 9.8, { align: 'right' })
        doc.text(pc(lp.whiffPct), M + 264, y + 9.8, { align: 'right' })
        doc.text(f3(lp.slg), M + 302, y + 9.8, { align: 'right' })
        doc.text(f3(lp.woba), M + 340, y + 9.8, { align: 'right' })
        doc.setFont('helvetica', 'bold')
        doc.setTextColor(...(lp.xwoba != null && lp.xwoba >= 0.37 ? ACCENT : lp.xwoba != null && lp.xwoba <= 0.27 ? BLUE : INK))
        doc.text(f3(lp.xwoba), M + 380, y + 9.8, { align: 'right' })
        doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
        doc.text(f1(lp.avgEv), M + 414, y + 9.8, { align: 'right' })
        if (lp.sample) {
          const inn = `${lp.sample.tb === 'T' ? 'T' : 'B'}${lp.sample.inn}`
          const last = lp.sample.bName.split(' ').slice(-1)[0] ?? lp.sample.bName
          doc.setTextColor(...MUTE)
          doc.text(`${inn} ${last} (${lp.sample.b}-${lp.sample.k})`, M + CW - 2, y + 9.8, { align: 'right' })
        }
        y += 14.5
      }
    }
    return
  }

  // Season: Top 3-Pitch Tunnel Chains
  const triples = buildTriples(ps).slice(0, 8)
  if (triples.length && y + 48 < PAGE_H - 42) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...INK)
    doc.text('Top 3-Pitch Tunnel Chains', M, y + 6)
    y = drawSpecHeader(doc, M, y + 12, CW, [
      { label: '3-Pitch Chain', x: M + 2 },
      { label: 'Times', x: M + 206, align: 'right' },
      { label: 'Sw%', x: M + 252, align: 'right' },
      { label: 'Whiff%', x: M + 302, align: 'right' },
      { label: 'SLG', x: M + 352, align: 'right' },
      { label: 'wOBA', x: M + 402, align: 'right' },
      { label: 'xwOBA', x: M + 456, align: 'right' },
      { label: 'K / H', x: M + CW - 2, align: 'right' },
    ])
    for (const tr of triples) {
      if (y + 15 > PAGE_H - 38) break
      doc.setDrawColor(...LINE); doc.line(M, y + 15, M + CW, y + 15)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.6); doc.setTextColor(...INK)
      doc.text(tr.chain, M + 2, y + 10.2)
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
      doc.text(String(tr.n), M + 206, y + 10.2, { align: 'right' })
      doc.text(pc(tr.swingPct), M + 252, y + 10.2, { align: 'right' })
      doc.text(pc(tr.whiffPct), M + 302, y + 10.2, { align: 'right' })
      doc.text(f3(tr.slg), M + 352, y + 10.2, { align: 'right' })
      doc.text(f3(tr.woba), M + 402, y + 10.2, { align: 'right' })
      doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK)
      doc.text(f3(tr.xwoba), M + 456, y + 10.2, { align: 'right' })
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
      doc.text(`${tr.ks} / ${tr.hits}`, M + CW - 2, y + 10.2, { align: 'right' })
      y += 15
    }
  }
}

/* ------------------------------------------------------------------ Chapter 06B: Pitch + Location Transitions Page */
function renderPitchLocationTransitionsPage(
  doc: jsPDF,
  pitcherName: string,
  data: PitcherSequenceData,
  ctx: LinkCtx,
  locPairs: PitchLocPairRow[],
) {
  doc.addPage()
  ctx.chapterPages.locations = doc.getNumberOfPages()
  const ps = data.pitches

  let y = drawChapterHeader(
    doc,
    `Chapter 06B  ·  ${pitcherName}  ·  Spatial Sequencing`,
    'Pitch + Location Transitions & Plane Shifts',
    'How pairing pitch type with vertical or horizontal location shifts changes SLG, wOBA, xwOBA, and whiff rate.',
  )
  y = drawPitchKeyStrip(doc, y, data.arsenal.map(a => a.t), data.pitchNames)

  // 1. 4-Card Plane Shift Impact Strip (with mini xwOBA bar vs .315 MLB baseline)
  const shiftStats = buildPlaneShiftSummary(ps, data.throws)
  const cardW = (CW - 24) / 4
  shiftStats.forEach((st, idx) => {
    const cx = M + idx * (cardW + 8)
    doc.setFillColor(...SURFACE)
    doc.roundedRect(cx, y, cardW, 74, 8, 8, 'F')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.3); doc.setTextColor(...INK)
    doc.text(st.label, cx + 9, y + 13)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.0); doc.setTextColor(...MUTE)
    doc.text(st.rule, cx + 9, y + 21.5)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14.5)
    const col = st.xwoba != null && st.xwoba >= 0.35 ? ACCENT : st.xwoba != null && st.xwoba <= 0.28 ? BLUE : INK
    doc.setTextColor(...col)
    doc.text(f3(st.xwoba), cx + 9, y + 39)
    // Visual mini bar vs .315 MLB avg inside each card
    const mbx = cx + 9
    const mbw = cardW - 18
    const mby = y + 44
    doc.setFillColor(232, 230, 225)
    doc.roundedRect(mbx, mby, mbw, 4.5, 1.5, 1.5, 'F')
    if (st.xwoba != null) {
      doc.setFillColor(...col)
      doc.roundedRect(mbx, mby, Math.max(3, Math.min(1, st.xwoba / 0.5) * mbw), 4.5, 1.5, 1.5, 'F')
    }
    const mlbTick = mbx + (0.315 / 0.5) * mbw
    doc.setDrawColor(...INK); doc.setLineWidth(0.6); doc.line(mlbTick, mby - 1.2, mlbTick, mby + 5.7)

    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...BODY)
    doc.text(`wOBA ${f3(st.woba)} · SLG ${f3(st.slg)}`, cx + 9, y + 57.5)
    doc.text(`${st.n}p · Wh ${pc(st.whiffPct)} · EV ${f1(st.avgEv)}`, cx + 9, y + 66.5)
  })
  y += 86

  // 2. Visual Target-Location Contrast Cards (Same Pitch Pair, Different Target — NO single-game "Verify" on season aggregates)
  const contrasts = buildLocationContrasts(locPairs, 10)
  if (contrasts.length) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.8); doc.setTextColor(...INK)
    doc.text('Where Target Location Changes the Outcome (Same Pitch Pair · Mini 1:1 Strike Zones)', M, y + 5)
    y += 11
    const cCount = contrasts.length
    const gap = 8
    const cW = (CW - gap * (cCount - 1)) / cCount
    const cH = 114

    contrasts.forEach((ct, ci) => {
      const cx = M + ci * (cW + gap)
      doc.setFillColor(...SURFACE)
      doc.roundedRect(cx, y, cW, cH, 8, 8, 'F')

      // Card header: Pitch Pair + xwOBA separation spread
      drawPitchDot(doc, cx + 11, y + 12.5, ct.prev, 2.3)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.2); doc.setTextColor(...INK)
      doc.text(`${ct.prev}  >  ${ct.next}`, cx + 17, y + 15)
      drawPitchDot(doc, cx + 60, y + 12.5, ct.next, 2.3)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...ACCENT)
      doc.text(`+${ct.deltaXwoba.toFixed(3)} xw spread`, cx + cW - 9, y + 15, { align: 'right' })

      // BEST row with 2 mini 1:1 strike zones (14 x 19.8 pt)
      const by = y + 25
      doc.setFillColor(255, 255, 255)
      doc.roundedRect(cx + 8, by, cW - 16, 38, 5, 5, 'F')
      drawMiniRegionZone(doc, cx + 14, by + 9, 14, 19.8, ct.best.prevLoc, data.throws, BLUE_SOFT)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...MUTE)
      doc.text('>', cx + 33.5, by + 21, { align: 'center' })
      drawMiniRegionZone(doc, cx + 38, by + 9, 14, 19.8, ct.best.nextLoc, data.throws, BLUE)

      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(...BLUE)
      doc.text(`BEST · ${ct.best.prevLoc} > ${ct.best.nextLoc}`, cx + 58, by + 13.5)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.6); doc.setTextColor(...INK)
      doc.text(`${f3(ct.best.xwoba)} xw`, cx + 58, by + 24.5)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...BODY)
      doc.text(`SLG ${f3(ct.best.slg)} · Wh ${pc(ct.best.whiffPct)} (${ct.best.n}p)`, cx + 58, by + 33.5)

      // RISK row with 2 mini 1:1 strike zones
      const ry = y + 68
      doc.setFillColor(255, 255, 255)
      doc.roundedRect(cx + 8, ry, cW - 16, 38, 5, 5, 'F')
      drawMiniRegionZone(doc, cx + 14, ry + 9, 14, 19.8, ct.worst.prevLoc, data.throws, CORAL_SOFT)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...MUTE)
      doc.text('>', cx + 33.5, ry + 21, { align: 'center' })
      drawMiniRegionZone(doc, cx + 38, ry + 9, 14, 19.8, ct.worst.nextLoc, data.throws, ACCENT)

      const smallTag = ct.worst.n < 15 ? ' · small n' : ''
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(...ACCENT)
      doc.text(`RISK · ${ct.worst.prevLoc} > ${ct.worst.nextLoc}`, cx + 58, ry + 13.5)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.6); doc.setTextColor(...INK)
      doc.text(`${f3(ct.worst.xwoba)} xw`, cx + 58, ry + 24.5)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...BODY)
      doc.text(`SLG ${f3(ct.worst.slg)} · Wh ${pc(ct.worst.whiffPct)} (${ct.worst.n}p${smallTag})`, cx + 58, ry + 33.5)
    })
    y += cH + 14
  }

  // 3. Top Pitch + Location -> Next Pitch + Location Table (min 10 pairs when available; inline mini zones + xwOBA bar, NO Verify Game)
  const qualified = locPairs.filter(r => r.n >= 10).slice(0, 14)
  const displayRows = qualified.length >= 8 ? qualified : locPairs.filter(r => r.n >= 8).slice(0, 14)

  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.8); doc.setTextColor(...INK)
  doc.text('Top Pitch + Location Transitions (Season Aggregate · Catcher-View Regions)', M, y + 5)
  y = drawSpecHeader(doc, M, y + 10, CW, [
    { label: 'Target Shift & Pair', x: M + 2 },
    { label: 'N', x: M + 206, align: 'right' },
    { label: 'dZ"', x: M + 236, align: 'right' },
    { label: 'Wh%', x: M + 270, align: 'right' },
    { label: 'SLG', x: M + 306, align: 'right' },
    { label: 'wOBA', x: M + 344, align: 'right' },
    { label: 'xwOBA', x: M + 382, align: 'right' },
    { label: 'EV', x: M + 414, align: 'right' },
    { label: 'K/H', x: M + 448, align: 'right' },
    { label: 'xwOBA vs .315', x: M + CW - 2, align: 'right' },
  ])

  displayRows.forEach((r, ri) => {
    if (y + 16 > PAGE_H - 36) return
    if (ri % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, 16, 'F') }
    doc.setDrawColor(...LINE); doc.line(M, y + 16, M + CW, y + 16)

    // Inline mini 2-zone visual showing exact target shift
    const zCol: [number, number, number] =
      r.xwoba != null && r.xwoba <= 0.275 ? BLUE : r.xwoba != null && r.xwoba >= 0.36 ? ACCENT : [120, 120, 126]
    drawMiniRegionZone(doc, M + 2, y + 2, 8.2, 11.6, r.prevLoc, data.throws, mixLight(zCol, 0.38))
    drawMiniRegionZone(doc, M + 13, y + 2, 8.2, 11.6, r.nextLoc, data.throws, zCol)

    drawPitchDot(doc, M + 28, y + 8.2, r.prev, 2.2)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.1); doc.setTextColor(...BODY)
    doc.text(`${r.prev} (${r.prevLoc}) >`, M + 34, y + 10.6)
    drawPitchDot(doc, M + 108, y + 8.2, r.next, 2.2)
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK)
    doc.text(`${r.next} (${r.nextLoc})`, M + 114, y + 10.6)

    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(String(r.n), M + 206, y + 10.6, { align: 'right' })
    doc.setTextColor(...(Math.abs(r.avgDzIn) >= 12 ? INK : MUTE))
    doc.text(`${r.avgDzIn >= 0 ? '+' : ''}${r.avgDzIn.toFixed(0)}"`, M + 236, y + 10.6, { align: 'right' })
    doc.setTextColor(...BODY)
    doc.text(pc(r.whiffPct), M + 270, y + 10.6, { align: 'right' })
    doc.text(f3(r.slg), M + 306, y + 10.6, { align: 'right' })
    doc.text(f3(r.woba), M + 344, y + 10.6, { align: 'right' })
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...(r.xwoba != null && r.xwoba >= 0.36 ? ACCENT : r.xwoba != null && r.xwoba <= 0.275 ? BLUE : INK))
    doc.text(f3(r.xwoba), M + 382, y + 10.6, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(f1(r.avgEv), M + 414, y + 10.6, { align: 'right' })
    doc.text(`${r.ks}/${r.hits}`, M + 448, y + 10.6, { align: 'right' })

    // Visual diverging xwOBA bar around .315 MLB avg
    const bx0 = M + 460
    const bwMax = CW - 462
    const midX = bx0 + bwMax / 2
    doc.setFillColor(238, 236, 232)
    doc.roundedRect(bx0, y + 5.2, bwMax, 5.2, 1.5, 1.5, 'F')
    doc.setDrawColor(...HAIR); doc.setLineWidth(0.5); doc.line(midX, y + 4.0, midX, y + 11.4)
    if (r.xwoba != null) {
      const diff = Math.max(-0.20, Math.min(0.20, r.xwoba - 0.315))
      const span = (Math.abs(diff) / 0.20) * (bwMax / 2)
      doc.setFillColor(...(diff <= 0 ? BLUE : ACCENT))
      doc.rect(diff <= 0 ? midX - span : midX, y + 5.2, Math.max(1.5, span), 5.2, 'F')
    }
    y += 16
  })

  if (y + 18 < PAGE_H - 34) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(...MUTE)
    doc.text(
      'Regions use catcher-view 17-zone boundaries: Up (z > 2.83 ft), Down (z < 2.17 ft), Heart (mid-mid), Arm / Glove (mid-height edges). Season-wide aggregates across all starts.',
      M,
      y + 12,
    )
  }
}

/* ------------------------------------------------------------------ Chapter 04: All 8 Base States, Platoon, TTO & Innings */
function renderSituationalBreakdownPage(
  doc: jsPDF,
  pitcherName: string,
  data: PitcherSequenceData,
  ctx: LinkCtx,
) {
  doc.addPage()
  ctx.chapterPages.situations = doc.getNumberOfPages()
  const ps = data.pitches

  let y = drawChapterHeader(
    doc,
    `Chapter 04A  ·  ${pitcherName}  ·  Situational Splits`,
    'Base-Runner States, Platoon, TTO & Inning Results',
    'BA, SLG, wOBA, xwOBA, whiff rate, and contact quality across all eight base states, platoon matchups, TTO, and inning progression.',
  )
  y = drawPitchKeyStrip(doc, y, data.arsenal.map(a => a.t), data.pitchNames)

  // 1. All 8 Exact Base-Runner States + Summary Rollups
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...INK)
  doc.text('Base-Runner Situations (All 8 States & Traffic Rollups)', M, y + 6)
  y = drawSpecHeader(doc, M, y + 12, CW, [
    { label: 'Base State', x: M + 2 },
    { label: 'P', x: M + 116, align: 'right' },
    { label: 'Top Pitch', x: M + 128 },
    { label: 'Zone%', x: M + 218, align: 'right' },
    { label: 'Wh%', x: M + 254, align: 'right' },
    { label: 'BA', x: M + 292, align: 'right' },
    { label: 'SLG', x: M + 332, align: 'right' },
    { label: 'wOBA', x: M + 374, align: 'right' },
    { label: 'xwOBA', x: M + 418, align: 'right' },
    { label: 'EV', x: M + 458, align: 'right' },
    { label: 'K / H', x: M + CW - 2, align: 'right' },
  ])

  const baseSpecs: { label: string; ob: number | null; list: SeqPitchRow[]; isRollup?: boolean }[] = [
    { label: 'Bases Empty', ob: 0, list: ps.filter(p => p.ob === 0) },
    { label: '1B Only', ob: 1, list: ps.filter(p => p.ob === 1) },
    { label: '2B Only', ob: 2, list: ps.filter(p => p.ob === 2) },
    { label: '3B Only', ob: 4, list: ps.filter(p => p.ob === 4) },
    { label: '1B & 2B', ob: 3, list: ps.filter(p => p.ob === 3) },
    { label: '1B & 3B', ob: 5, list: ps.filter(p => p.ob === 5) },
    { label: '2B & 3B', ob: 6, list: ps.filter(p => p.ob === 6) },
    { label: 'Bases Loaded', ob: 7, list: ps.filter(p => p.ob === 7) },
    { label: 'Runners On (Any)', ob: null, list: ps.filter(p => p.ob !== 0), isRollup: true },
    { label: 'RISP (2B / 3B)', ob: null, list: ps.filter(p => (p.ob & 6) !== 0), isRollup: true },
  ]

  baseSpecs.forEach((row, ri) => {
    const s = aggPitches(row.list)
    if (row.isRollup) {
      doc.setFillColor(...SURFACE); doc.rect(M, y, CW, 16, 'F')
    } else if (ri % 2 === 1) {
      doc.setFillColor(...WASH); doc.rect(M, y, CW, 15.5, 'F')
    }
    const rh = row.isRollup ? 16 : 15.5
    doc.setDrawColor(...LINE); doc.line(M, y + rh, M + CW, y + rh)

    if (row.ob != null) {
      drawBaseDiamond(doc, M + 8, y + 8, row.ob, 2.3)
    }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...INK)
    doc.text(row.label, M + (row.ob != null ? 20 : 4), y + 10.4)

    doc.setFont('helvetica', row.isRollup ? 'bold' : 'normal'); doc.setTextColor(...BODY)
    doc.text(String(s.n), M + 116, y + 10.4, { align: 'right' })
    doc.text(s.topCode ? `${s.topCode} (${pc(s.topShare)})` : '-', M + 128, y + 10.4)
    doc.text(pc(s.zonePct), M + 218, y + 10.4, { align: 'right' })
    doc.text(pc(s.whiffPct), M + 254, y + 10.4, { align: 'right' })
    doc.text(f3(s.ba), M + 292, y + 10.4, { align: 'right' })
    doc.text(f3(s.slg), M + 332, y + 10.4, { align: 'right' })
    doc.text(f3(s.woba), M + 374, y + 10.4, { align: 'right' })
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...(s.xwoba != null && s.den >= 5 && s.xwoba >= 0.37 ? ACCENT : s.xwoba != null && s.den >= 5 && s.xwoba <= 0.27 ? BLUE : INK))
    doc.text(f3(s.xwoba), M + 418, y + 10.4, { align: 'right' })
    doc.setFont('helvetica', row.isRollup ? 'bold' : 'normal'); doc.setTextColor(...BODY)
    doc.text(f1(s.avgEv), M + 458, y + 10.4, { align: 'right' })
    doc.text(`${s.ks} / ${s.hits}`, M + CW - 2, y + 10.4, { align: 'right' })
    y += rh
  })
  y += 18

  // 2. Full Platoon Splits + Times Through Order + Innings
  const renderFullSplitTable = (title: string, rows: [string, SeqPitchRow[]][]) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.0); doc.setTextColor(...INK)
    doc.text(title, M, y + 6)
    y = drawSpecHeader(doc, M, y + 11, CW, [
      { label: 'Split', x: M + 2 },
      { label: 'P', x: M + 126, align: 'right' },
      { label: 'Top', x: M + 138 },
      { label: 'Velo', x: M + 218, align: 'right' },
      { label: 'Wh%', x: M + 254, align: 'right' },
      { label: 'BA', x: M + 292, align: 'right' },
      { label: 'SLG', x: M + 332, align: 'right' },
      { label: 'wOBA', x: M + 374, align: 'right' },
      { label: 'xwOBA', x: M + 418, align: 'right' },
      { label: 'EV', x: M + 456, align: 'right' },
      { label: 'Hard%', x: M + 492, align: 'right' },
      { label: 'K/H', x: M + CW - 2, align: 'right' },
    ])
    rows.forEach(([lbl, sl], ri) => {
      const s = aggPitches(sl)
      if (ri % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, 15.5, 'F') }
      doc.setDrawColor(...LINE); doc.line(M, y + 15.5, M + CW, y + 15.5)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...INK)
      doc.text(lbl, M + 2, y + 10.4)
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
      doc.text(String(s.n), M + 126, y + 10.4, { align: 'right' })
      doc.text(s.topCode ? `${s.topCode} ${pc(s.topShare)}` : '-', M + 138, y + 10.4)
      doc.text(f1(s.avgVelo), M + 218, y + 10.4, { align: 'right' })
      doc.text(pc(s.whiffPct), M + 254, y + 10.4, { align: 'right' })
      doc.text(f3(s.ba), M + 292, y + 10.4, { align: 'right' })
      doc.text(f3(s.slg), M + 332, y + 10.4, { align: 'right' })
      doc.text(f3(s.woba), M + 374, y + 10.4, { align: 'right' })
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(...(s.xwoba != null && s.den >= 5 && s.xwoba >= 0.37 ? ACCENT : s.xwoba != null && s.den >= 5 && s.xwoba <= 0.27 ? BLUE : INK))
      doc.text(f3(s.xwoba), M + 418, y + 10.4, { align: 'right' })
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
      doc.text(f1(s.avgEv), M + 456, y + 10.4, { align: 'right' })
      doc.text(pc(s.hardPct), M + 492, y + 10.4, { align: 'right' })
      doc.text(`${s.ks}/${s.hits}`, M + CW - 2, y + 10.4, { align: 'right' })
      y += 15.5
    })
    y += 16
  }

  renderFullSplitTable('Platoon Matchups', [
    ['vs Right-Handed Hitters', ps.filter(p => p.s === 'R')],
    ['vs Left-Handed Hitters', ps.filter(p => p.s === 'L')],
  ])

  renderFullSplitTable('Times Through Order', [
    ['1st Time Through Order', ps.filter(p => p.tto === 1)],
    ['2nd Time Through Order', ps.filter(p => p.tto === 2)],
    ['3rd+ Time Through Order', ps.filter(p => (p.tto ?? 0) >= 3)],
  ])

  // 3. Inning-by-Inning Progression (with Visual xwOBA vs .315 Fatigue Bars)
  const innBuckets: [string, SeqPitchRow[]][] = [
    ['Inning 1', ps.filter(p => p.inn === 1)],
    ['Inning 2', ps.filter(p => p.inn === 2)],
    ['Inning 3', ps.filter(p => p.inn === 3)],
    ['Inning 4', ps.filter(p => p.inn === 4)],
    ['Inning 5', ps.filter(p => p.inn === 5)],
    ['Inning 6+', ps.filter(p => p.inn >= 6)],
  ].filter(([, arr]) => arr.length > 0) as [string, SeqPitchRow[]][]

  if (innBuckets.length && y + 40 < PAGE_H - 36) {
    // Compact visual strip of inning-by-inning xwOBA & velocity above the table when room allows
    if (y + 52 + innBuckets.length * 15.5 < PAGE_H - 30) {
      const stripH = 44
      doc.setFillColor(...SURFACE)
      doc.roundedRect(M, y, CW, stripH, 7, 7, 'F')
      const colW = CW / innBuckets.length
      innBuckets.forEach(([lbl, arr], idx) => {
        const s = aggPitches(arr)
        const ix = M + idx * colW
        if (idx > 0) { doc.setDrawColor(...LINE); doc.line(ix, y + 6, ix, y + stripH - 6) }
        doc.setFont('helvetica', 'bold'); doc.setFontSize(6.2); doc.setTextColor(...MUTE)
        doc.text(lbl.toUpperCase(), ix + 8, y + 11.5)
        const col = s.xwoba != null && s.den >= 5 && s.xwoba >= 0.35 ? ACCENT : s.xwoba != null && s.den >= 5 && s.xwoba <= 0.28 ? BLUE : INK
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...col)
        doc.text(f3(s.xwoba), ix + 8, y + 23.5)
        doc.setFont('helvetica', 'normal'); doc.setFontSize(5.8); doc.setTextColor(...BODY)
        doc.text(`wO ${f3(s.woba)} · ${f1(s.avgVelo)} mph`, ix + 8, y + 32)
        // Mini bar vs .315 MLB baseline
        const bx = ix + 8
        const bw = colW - 16
        doc.setFillColor(232, 230, 225)
        doc.roundedRect(bx, y + 35.5, bw, 3.6, 1.2, 1.2, 'F')
        if (s.xwoba != null) {
          doc.setFillColor(...col)
          doc.roundedRect(bx, y + 35.5, Math.max(2, Math.min(1, s.xwoba / 0.5) * bw), 3.6, 1.2, 1.2, 'F')
        }
        const mlbX = bx + (0.315 / 0.5) * bw
        doc.setDrawColor(...INK); doc.setLineWidth(0.5); doc.line(mlbX, y + 34.5, mlbX, y + 40)
      })
      y += stripH + 8
    }
    renderFullSplitTable('Inning-by-Inning Progression', innBuckets)
  }
}

/* ------------------------------------------------------------------ Chapter 03B: What Hitters Swing At & Look For */
function buildCountPitchCells(ps: SeqPitchRow[], data: PitcherSequenceData) {
  const groups: { key: string; label: string; counts: string[]; test: (p: SeqPitchRow) => boolean }[] = [
    { key: '0-0', label: 'First pitch (0-0)', counts: ['0-0'], test: p => p.b === 0 && p.k === 0 },
    { key: 'behind', label: 'Behind (1-0,2-0,2-1,3-1)', counts: ['1-0', '2-0', '2-1', '3-1'], test: p => HITTER_COUNTS.has(`${p.b}-${p.k}`) && !(p.b === 3 && p.k === 0) },
    { key: 'ahead', label: 'Ahead (0-1, 0-2, 1-2)', counts: ['0-1', '0-2', '1-2'], test: p => AHEAD_COUNTS.has(`${p.b}-${p.k}`) },
    { key: 'even', label: 'Even (1-1, 2-2)', counts: ['1-1', '2-2'], test: p => (p.b === 1 && p.k === 1) || (p.b === 2 && p.k === 2) },
    { key: '2k', label: 'Two strikes', counts: ['0-2', '1-2', '2-2', '3-2'], test: p => p.k === 2 },
  ]

  const mlbGroupPitch = (counts: string[], code: string): { zSwPct: number | null; swPct: number | null; xwoba: number | null } => {
    const map = data.league?.byCountPitch
    if (!map) return { zSwPct: null, swPct: null, xwoba: null }
    let zSwNum = 0, zSwDen = 0, swNum = 0, swDen = 0, xwNum = 0, xwDen = 0
    for (const ck of counts) {
      const s = map[`${ck}|${code}`]
      if (!s || !s.n) continue
      if (s.zSwPct != null && s.zonePct != null) {
        const zn = s.n * s.zonePct
        zSwNum += s.zSwPct * zn
        zSwDen += zn
      }
      if (s.swPct != null) { swNum += s.swPct * s.n; swDen += s.n }
      if (s.xwoba != null) { xwNum += s.xwoba * s.n; xwDen += s.n }
    }
    return {
      zSwPct: zSwDen > 0 ? zSwNum / zSwDen : null,
      swPct: swDen > 0 ? swNum / swDen : null,
      xwoba: xwDen > 0 ? xwNum / xwDen : null,
    }
  }

  return { groups, mlbGroupPitch }
}

function renderCountPitchAttackPage(
  doc: jsPDF,
  pitcherName: string,
  data: PitcherSequenceData,
  ctx: LinkCtx,
) {
  const ps = data.pitches
  const topPitches = data.arsenalShape.filter(a => a.n >= 20).slice(0, 5)
  if (!topPitches.length) return

  doc.addPage()
  ctx.chapterPages.attack = doc.getNumberOfPages()
  let y = drawChapterHeader(
    doc,
    `Chapter 03B  ·  ${pitcherName}  ·  Hitter Swing & Attack Profile`,
    'What Hitters Swing At & Look For',
    `17-zone swing maps and count-by-pitch in-zone swing rates anchored to ${data.season} MLB ${data.throws}HP baselines.`,
  )

  // 1. Top 3-Panel 17-Zone Swing% vs MLB Gallery (All Pitches | Pitch #1 | Pitch #2)
  const panelW = (CW - 16) / 3
  const panelH = 198
  const p1 = topPitches[0]
  const p2 = topPitches[1]
  const lgZoneForPitch = (code: string): Record<string, SeqLeagueZoneCell> => {
    const out: Record<string, SeqLeagueZoneCell> = {}
    const src = data.league?.byPitchZone
    if (!src) return out
    for (const z of ZONES17) {
      const cell = src[`${code}|${z}`]
      if (cell) out[z] = cell
    }
    return out
  }

  draw17ZoneHeatmap(doc, M, y, panelW, panelH, ps, data.throws, 'All Pitches · Swing%', {
    mode: 'swing',
    leagueByZone: data.league?.byZone,
    subtitle: `Swing% & pp vs MLB ${data.throws}HP`,
  })
  if (p1) {
    draw17ZoneHeatmap(
      doc,
      M + panelW + 8,
      y,
      panelW,
      panelH,
      ps.filter(p => p.t === p1.code),
      data.throws,
      `${shortPitchName(p1.code, data.pitchNames)} · Swing%`,
      { mode: 'swing', leagueByZone: lgZoneForPitch(p1.code), subtitle: `vs MLB ${data.throws}HP ${p1.code}` },
    )
  }
  if (p2) {
    draw17ZoneHeatmap(
      doc,
      M + (panelW + 8) * 2,
      y,
      panelW,
      panelH,
      ps.filter(p => p.t === p2.code),
      data.throws,
      `${shortPitchName(p2.code, data.pitchNames)} · Swing%`,
      { mode: 'swing', leagueByZone: lgZoneForPitch(p2.code), subtitle: `vs MLB ${data.throws}HP ${p2.code}` },
    )
  }
  y += panelH + 16

  // 2. Count Group x Pitch Type In-Zone Swing% vs MLB Matrix
  const { groups, mlbGroupPitch } = buildCountPitchCells(ps, data)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10.0); doc.setTextColor(...INK)
  doc.text('In-Zone Swing% (Z-Sw%) by Count & Pitch Type vs MLB Baseline', M, y + 6)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.0); doc.setTextColor(...MUTE)
  doc.text('Top line: Z-Sw% (pp vs MLB)  ·  Bottom: in-zone pitches & xwOBA', M + CW, y + 6, { align: 'right' })
  y += 12

  const labelColW = 118
  const colW = (CW - labelColW) / topPitches.length
  y = drawSpecHeader(doc, M, y, CW, [
    { label: 'Count Situation', x: M + 2 },
    ...topPitches.map((sh, i) => ({
      label: `${sh.code} ${shortPitchName(sh.code, data.pitchNames).slice(0, 10)}`,
      x: M + labelColW + i * colW + 4,
    })),
  ])

  const rowH = 26
  groups.forEach((grp, gi) => {
    const grpPs = ps.filter(grp.test)
    if (gi % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, rowH, 'F') }
    doc.setDrawColor(...LINE); doc.line(M, y + rowH, M + CW, y + rowH)

    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.3); doc.setTextColor(...INK)
    doc.text(grp.label, M + 2, y + 11.5)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...MUTE)
    doc.text(`${grpPs.length}p total`, M + 2, y + 20.5)

    topPitches.forEach((sh, pi) => {
      const cx = M + labelColW + pi * colW + 4
      const sub = aggPitches(grpPs.filter(p => p.t === sh.code))
      const lg = mlbGroupPitch(grp.counts, sh.code)
      if (sub.zN < 4) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(...MUTE)
        doc.text(sub.n ? `${sub.n}p (${sub.zN}z)` : '-', cx, y + 14.5)
      } else {
        const diff = sub.zSwPct != null && lg.zSwPct != null ? Math.round((sub.zSwPct - lg.zSwPct) * 100) : null
        const col = diff != null && diff >= 6 ? ACCENT : diff != null && diff <= -6 ? BLUE : INK
        doc.setFont('helvetica', 'bold'); doc.setFontSize(7.6); doc.setTextColor(...col)
        const diffTxt = diff == null ? '' : ` (${diff >= 0 ? '+' : ''}${diff})`
        doc.text(`${pc(sub.zSwPct)}${diffTxt}`, cx, y + 11.2)
        doc.setFont('helvetica', 'normal'); doc.setFontSize(6.0); doc.setTextColor(...MUTE)
        doc.text(`${sub.zN}z · xw ${f3(sub.xwoba)}`, cx, y + 20.5)
      }
    })
    y += rowH
  })
  y += 14

  // 3. Exact Count x Pitch Spotlight: Pitches Hitters Let Go vs Pitches Hitters Hunt
  type CellRead = {
    ck: string
    code: string
    name: string
    zN: number
    n: number
    zSwPct: number
    mlbZSw: number
    diffPp: number
    xwoba: number | null
    whiffPct: number | null
  }
  const exactCells: CellRead[] = []
  for (const ck of ALL_COUNTS) {
    for (const sh of topPitches) {
      const sub = aggPitches(ps.filter(p => `${p.b}-${p.k}` === ck && p.t === sh.code))
      const lg = data.league?.byCountPitch[`${ck}|${sh.code}`]
      if (sub.zN >= 10 && sub.zSwPct != null && lg?.zSwPct != null) {
        exactCells.push({
          ck,
          code: sh.code,
          name: shortPitchName(sh.code, data.pitchNames),
          zN: sub.zN,
          n: sub.n,
          zSwPct: sub.zSwPct,
          mlbZSw: lg.zSwPct,
          diffPp: Math.round((sub.zSwPct - lg.zSwPct) * 100),
          xwoba: sub.xwoba,
          whiffPct: sub.whiffPct,
        })
      }
    }
  }

  const letGo = [...exactCells].sort((a, b) => a.diffPp - b.diffPp || a.zSwPct - b.zSwPct).slice(0, 4)
  const hunted = [...exactCells].sort((a, b) => b.diffPp - a.diffPp || (b.xwoba ?? 0) - (a.xwoba ?? 0)).slice(0, 4)

  const boxW = (CW - 12) / 2
  const boxH = 98
  const drawSpotBox = (bx: number, title: string, accentCol: [number, number, number], rows: CellRead[], emptyMsg: string) => {
    doc.setFillColor(...SURFACE)
    doc.roundedRect(bx, y, boxW, boxH, 9, 9, 'F')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...accentCol)
    doc.text(title.toUpperCase(), bx + 12, y + 15)
    if (!rows.length) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor(...MUTE)
      doc.text(emptyMsg, bx + 12, y + 32)
      return
    }
    let ry = y + 29
    for (const r of rows) {
      drawPitchDot(doc, bx + 14, ry - 2.3, r.code, 2.3)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.4); doc.setTextColor(...INK)
      doc.text(`${r.ck} ${r.name}`, bx + 20, ry)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...accentCol)
      doc.text(`${pc(r.zSwPct)} Z-Sw (${r.diffPp >= 0 ? '+' : ''}${r.diffPp}pp)`, bx + boxW - 10, ry, { align: 'right' })
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.1); doc.setTextColor(...MUTE)
      doc.text(`MLB ${pc(r.mlbZSw)} · ${r.zN} in-zone · xw ${f3(r.xwoba)} · Wh ${pc(r.whiffPct)}`, bx + 20, ry + 8.2)
      ry += 17.5
    }
  }

  drawSpotBox(
    M,
    'Pitches Hitters Let Go (Passive In-Zone vs MLB)',
    BLUE,
    letGo,
    'No count-pitch cells with 10+ in-zone pitches.',
  )
  drawSpotBox(
    M + boxW + 12,
    'Pitches Hitters Attack (Hunted In-Zone vs MLB)',
    ACCENT,
    hunted,
    'No count-pitch cells with 10+ in-zone pitches.',
  )
}

/* ------------------------------------------------------------------ Chapter 04B: Outs, Score Margin & High-Leverage */
function renderOutsScoreLeveragePage(
  doc: jsPDF,
  pitcherName: string,
  data: PitcherSequenceData,
  ctx: LinkCtx,
) {
  const ps = data.pitches
  const withOuts = ps.filter(p => p.o != null)
  const withMargin = ps.filter(p => p.m != null)
  if (!withOuts.length && !withMargin.length) return

  doc.addPage()
  ctx.chapterPages.leverage = doc.getNumberOfPages()
  let y = drawChapterHeader(
    doc,
    `Chapter 04B  ·  ${pitcherName}  ·  Outs & Score Leverage`,
    'Outs, Runner-Out States & Score Margin',
    'Separates 0/1/2-out execution, runner-on-third leverage (<2 outs vs 2 outs), actual wOBA vs xwOBA, and scoreboard pressure.',
  )
  y = drawPitchKeyStrip(doc, y, data.arsenal.map(a => a.t), data.pitchNames)

  const renderLevTable = (
    title: string,
    rows: { label: string; sub?: string; list: SeqPitchRow[]; isRollup?: boolean }[],
  ) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.8); doc.setTextColor(...INK)
    doc.text(title, M, y + 5)
    y = drawSpecHeader(doc, M, y + 10, CW, [
      { label: 'Situation', x: M + 2 },
      { label: 'PA', x: M + 140, align: 'right' },
      { label: 'P', x: M + 166, align: 'right' },
      { label: 'Top Pitch', x: M + 176 },
      { label: 'Zone%', x: M + 250, align: 'right' },
      { label: 'Z-Sw%', x: M + 282, align: 'right' },
      { label: 'Wh%', x: M + 314, align: 'right' },
      { label: 'BA', x: M + 346, align: 'right' },
      { label: 'SLG', x: M + 380, align: 'right' },
      { label: 'wOBA', x: M + 416, align: 'right' },
      { label: 'xwOBA', x: M + 454, align: 'right' },
      { label: 'EV', x: M + 488, align: 'right' },
      { label: 'K/H', x: M + CW - 2, align: 'right' },
    ])

    rows.forEach((row, ri) => {
      const s = aggPitches(row.list)
      const rh = 14.8
      if (row.isRollup) { doc.setFillColor(...SURFACE); doc.rect(M, y, CW, rh, 'F') }
      else if (ri % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, rh, 'F') }
      doc.setDrawColor(...LINE); doc.line(M, y + rh, M + CW, y + rh)

      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...INK)
      doc.text(row.label, M + 2, y + 10.0)
      doc.setFont('helvetica', row.isRollup ? 'bold' : 'normal'); doc.setTextColor(...BODY)
      doc.text(String(s.pa), M + 140, y + 10.0, { align: 'right' })
      doc.text(String(s.n), M + 166, y + 10.0, { align: 'right' })
      doc.text(s.topCode ? `${s.topCode} (${pc(s.topShare)})` : '-', M + 176, y + 10.0)
      doc.text(pc(s.zonePct), M + 250, y + 10.0, { align: 'right' })
      doc.text(pc(s.zSwPct), M + 282, y + 10.0, { align: 'right' })
      doc.text(pc(s.whiffPct), M + 314, y + 10.0, { align: 'right' })
      doc.text(f3(s.ba), M + 346, y + 10.0, { align: 'right' })
      doc.text(f3(s.slg), M + 380, y + 10.0, { align: 'right' })
      doc.text(f3(s.woba), M + 416, y + 10.0, { align: 'right' })
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(...(s.xwoba != null && s.den >= 5 && s.xwoba >= 0.37 ? ACCENT : s.xwoba != null && s.den >= 5 && s.xwoba <= 0.27 ? BLUE : INK))
      doc.text(f3(s.xwoba), M + 454, y + 10.0, { align: 'right' })
      doc.setFont('helvetica', row.isRollup ? 'bold' : 'normal'); doc.setTextColor(...BODY)
      doc.text(f1(s.avgEv), M + 488, y + 10.0, { align: 'right' })
      doc.text(`${s.ks}/${s.hits}`, M + CW - 2, y + 10.0, { align: 'right' })
      y += rh
    })
    y += 13
  }

  // 1. Splits by Outs
  if (withOuts.length) {
    renderLevTable('Splits by Outs', [
      { label: '0 Outs (Clean / Leadoff)', list: withOuts.filter(p => p.o === 0) },
      { label: '1 Out', list: withOuts.filter(p => p.o === 1) },
      { label: '2 Outs (Two-Out Execution)', list: withOuts.filter(p => p.o === 2) },
    ])

    // 2. Runner State x Outs Matrix (explicitly separates 3B <2 outs vs 3B 2 outs)
    renderLevTable('Base-Runner State x Outs Leverage', [
      { label: 'Empty · 0 Outs', list: withOuts.filter(p => p.ob === 0 && p.o === 0) },
      { label: 'Empty · 1-2 Outs', list: withOuts.filter(p => p.ob === 0 && (p.o === 1 || p.o === 2)) },
      { label: '1B Only · 0-1 Out (GIDP)', list: withOuts.filter(p => p.ob === 1 && (p.o === 0 || p.o === 1)) },
      { label: '1B Only · 2 Outs', list: withOuts.filter(p => p.ob === 1 && p.o === 2) },
      { label: '2B / 1B&2B · 0-1 Out', list: withOuts.filter(p => (p.ob === 2 || p.ob === 3) && (p.o === 0 || p.o === 1)) },
      { label: '2B / 1B&2B · 2 Outs', list: withOuts.filter(p => (p.ob === 2 || p.ob === 3) && p.o === 2) },
      { label: 'Runner on 3B · 0-1 Out (Sac/In)', list: withOuts.filter(p => (p.ob & 4) !== 0 && p.ob !== 7 && (p.o === 0 || p.o === 1)) },
      { label: 'Runner on 3B · 2 Outs', list: withOuts.filter(p => (p.ob & 4) !== 0 && p.ob !== 7 && p.o === 2) },
      { label: 'Bases Loaded · 0-1 Out', list: withOuts.filter(p => p.ob === 7 && (p.o === 0 || p.o === 1)) },
      { label: 'Bases Loaded · 2 Outs', list: withOuts.filter(p => p.ob === 7 && p.o === 2) },
    ].filter(r => r.list.length > 0))
  }

  // 3. Score Margin & Game-State Leverage
  if (withMargin.length) {
    renderLevTable('Score Margin & Game-State Leverage', [
      { label: 'Trailing by 3+ Runs', list: withMargin.filter(p => (p.m ?? 0) <= -3) },
      { label: 'Trailing by 1-2 Runs', list: withMargin.filter(p => p.m === -2 || p.m === -1) },
      { label: 'Tie Game (Margin 0)', list: withMargin.filter(p => p.m === 0) },
      { label: 'Leading by 1-2 Runs', list: withMargin.filter(p => p.m === 1 || p.m === 2) },
      { label: 'Leading by 3+ Runs', list: withMargin.filter(p => (p.m ?? 0) >= 3) },
      { label: 'High Leverage (Tie/+/-2, RISP)', list: withMargin.filter(p => Math.abs(p.m ?? 99) <= 2 && (p.ob & 6) !== 0), isRollup: true },
      { label: 'Close & Late (Inn 5+, +/-2)', list: withMargin.filter(p => p.inn >= 5 && Math.abs(p.m ?? 99) <= 2), isRollup: true },
    ].filter(r => r.list.length > 0))
  }
}

/* ------------------------------------------------------------------ Chapter 04C: Role Splits (Starter vs Relief) & Bullpen Handoffs */
function renderRoleAndHandoffPage(
  doc: jsPDF,
  pitcherName: string,
  data: PitcherSequenceData,
  ctx: LinkCtx,
) {
  const apps = data.handoffs ?? []
  if (!apps.length) return

  doc.addPage()
  ctx.chapterPages.handoffs = doc.getNumberOfPages()

  const starts = apps.filter(a => a.isStart)
  const reliefs = apps.filter(a => !a.isStart)
  const startPks = new Set(starts.map(a => a.g))
  const reliefPks = new Set(reliefs.map(a => a.g))
  const startPs = data.pitches.filter(p => startPks.has(p.g))
  const reliefPs = data.pitches.filter(p => reliefPks.has(p.g))
  const startA = aggPitches(startPs)
  const reliefA = aggPitches(reliefPs)

  const sumApps = (list: SeqHandoffApp[]) => {
    const outs = list.reduce((s, a) => s + a.outs, 0)
    const er = list.reduce((s, a) => s + a.er, 0)
    const h = list.reduce((s, a) => s + a.h, 0)
    const bb = list.reduce((s, a) => s + a.bb, 0)
    const k = list.reduce((s, a) => s + a.k, 0)
    const ir = list.reduce((s, a) => s + a.ir, 0)
    const irs = list.reduce((s, a) => s + a.irs, 0)
    const hld = list.reduce((s, a) => s + (a.hld ? 1 : 0), 0)
    const sv = list.reduce((s, a) => s + (a.sv ? 1 : 0), 0)
    const era = outs > 0 ? (er * 27) / outs : null
    return { g: list.length, outs, er, h, bb, k, ir, irs, hld, sv, era }
  }
  const sBox = sumApps(starts)
  const rBox = sumApps(reliefs)

  const withNext = apps.filter(a => a.nextId != null)
  const cleanExits = withNext.filter(a => a.nextIr === 0 && (a.nextOutsIn ?? 0) === 0).length
  const midExits = withNext.length - cleanExits
  const finishedGames = apps.filter(a => a.nextId == null).length
  const leftIr = withNext.reduce((s, a) => s + a.nextIr, 0)
  const leftIrs = withNext.reduce((s, a) => s + a.nextIrs, 0)

  let y = drawChapterHeader(
    doc,
    `Chapter 04C  ·  ${pitcherName}  ·  GM Deployment & Bullpen Handoffs`,
    'Role Splits (Starter vs Relief) & Bullpen Handoff Report',
    'Starter vs relief effectiveness, inherited runners, who he relieved, and exact results for every reliever he handed the ball off to.',
  )

  const roleDesc =
    starts.length && reliefs.length
      ? `${starts.length} GS · ${reliefs.length} Relief`
      : starts.length
        ? `${starts.length} Starts (SP)`
        : `${reliefs.length} Relief (RP)`

  y = drawHeroMetrics(doc, y, [
    {
      label: 'Role Profile',
      value: roleDesc,
      sub: `${fmtIp(sBox.outs + rBox.outs)} total IP · ${rBox.hld} HLD / ${rBox.sv} SV`,
    },
    {
      label: starts.length ? 'As Starter' : 'Relief Outings',
      value: starts.length ? `${f2(sBox.era)} ERA` : `${f2(rBox.era)} ERA`,
      sub: starts.length
        ? `${fmtIp(sBox.outs)} IP · ${f3(startA.woba)}/${f3(startA.xwoba)} wO/xw · ${f1(startA.avgVelo)} mph`
        : `${fmtIp(rBox.outs)} IP · ${f3(reliefA.woba)}/${f3(reliefA.xwoba)} wO/xw · ${f1(reliefA.avgVelo)} mph`,
    },
    {
      label: reliefs.length && starts.length ? 'In Relief' : 'Inherited Runners',
      value: reliefs.length && starts.length ? `${f2(rBox.era)} ERA` : `${rBox.irs} / ${rBox.ir} IRS`,
      sub:
        reliefs.length && starts.length
          ? `${fmtIp(rBox.outs)} IP · ${f3(reliefA.woba)}/${f3(reliefA.xwoba)} wO/xw · ${rBox.irs}/${rBox.ir} IRS`
          : rBox.ir > 0
            ? `${Math.round(((rBox.ir - rBox.irs) / rBox.ir) * 100)}% inherited runners stranded`
            : 'All relief entries with bases empty',
      tone: reliefs.length && (rBox.era ?? 4) <= 3.2 ? 'blue' : 'ink',
    },
    {
      label: 'Exits & Handoffs',
      value: `${cleanExits} Clean · ${midExits} Mid`,
      sub: `Left ${leftIr} IR (${leftIrs} scored) · ${finishedGames} game${finishedGames === 1 ? '' : 's'} finished`,
      tone: leftIr > 0 && leftIrs / leftIr >= 0.45 ? 'accent' : 'blue',
    },
  ])

  // Section 1: Starter vs Relief Split Comparison Table (only when both or either exist)
  const roleRows = [
    ...(starts.length ? [{ label: 'As Starter (GS)', box: sBox, agg: startA }] : []),
    ...(reliefs.length ? [{ label: 'In Relief (RP)', box: rBox, agg: reliefA }] : []),
  ]
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.8); doc.setTextColor(...INK)
  doc.text('Deployment Split: Starter vs Relief Effectiveness', M, y + 5)
  y = drawSpecHeader(doc, M, y + 10, CW, [
    { label: 'Role', x: M + 2 },
    { label: 'G', x: M + 114, align: 'right' },
    { label: 'IP', x: M + 148, align: 'right' },
    { label: 'ERA', x: M + 184, align: 'right' },
    { label: 'Velo', x: M + 220, align: 'right' },
    { label: 'Wh%', x: M + 256, align: 'right' },
    { label: 'BA', x: M + 292, align: 'right' },
    { label: 'SLG', x: M + 328, align: 'right' },
    { label: 'wOBA', x: M + 366, align: 'right' },
    { label: 'xwOBA', x: M + 406, align: 'right' },
    { label: 'K / BB', x: M + 458, align: 'right' },
    { label: 'IR / IRS', x: M + CW - 2, align: 'right' },
  ])
  roleRows.forEach((rr, ri) => {
    if (ri % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, 15.5, 'F') }
    doc.setDrawColor(...LINE); doc.line(M, y + 15.5, M + CW, y + 15.5)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.4); doc.setTextColor(...INK)
    doc.text(rr.label, M + 2, y + 10.4)
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(String(rr.box.g), M + 114, y + 10.4, { align: 'right' })
    doc.text(fmtIp(rr.box.outs), M + 148, y + 10.4, { align: 'right' })
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK)
    doc.text(f2(rr.box.era), M + 184, y + 10.4, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(f1(rr.agg.avgVelo), M + 220, y + 10.4, { align: 'right' })
    doc.text(pc(rr.agg.whiffPct), M + 256, y + 10.4, { align: 'right' })
    doc.text(f3(rr.agg.ba), M + 292, y + 10.4, { align: 'right' })
    doc.text(f3(rr.agg.slg), M + 328, y + 10.4, { align: 'right' })
    doc.text(f3(rr.agg.woba), M + 366, y + 10.4, { align: 'right' })
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...(rr.agg.xwoba != null && rr.agg.xwoba >= 0.35 ? ACCENT : rr.agg.xwoba != null && rr.agg.xwoba <= 0.28 ? BLUE : INK))
    doc.text(f3(rr.agg.xwoba), M + 406, y + 10.4, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(`${rr.box.k} / ${rr.box.bb}`, M + 458, y + 10.4, { align: 'right' })
    doc.text(rr.box.ir > 0 ? `${rr.box.ir} / ${rr.box.irs}` : '0 / 0', M + CW - 2, y + 10.4, { align: 'right' })
    y += 15.5
  })
  y += 16

  // Section 2: Who He Handed the Ball Off To (Next-Reliever Rollup & Performance After Handoff)
  type RelayAgg = {
    id: number
    name: string
    hand: string
    n: number
    fromGs: number
    fromRp: number
    clean: number
    mid: number
    irLeft: number
    irsLeft: number
    nextOuts: number
    nextH: number
    nextBb: number
    nextK: number
    nextEr: number
    nextHld: number
    nextSv: number
    nextBs: number
  }
  const nextMap = new Map<number, RelayAgg>()
  for (const a of withNext) {
    const id = a.nextId!
    let rec = nextMap.get(id)
    if (!rec) {
      rec = {
        id,
        name: a.nextName ?? `Pitcher #${id}`,
        hand: a.nextHand ?? '-',
        n: 0, fromGs: 0, fromRp: 0, clean: 0, mid: 0, irLeft: 0, irsLeft: 0,
        nextOuts: 0, nextH: 0, nextBb: 0, nextK: 0, nextEr: 0, nextHld: 0, nextSv: 0, nextBs: 0,
      }
      nextMap.set(id, rec)
    }
    rec.n++
    if (a.isStart) rec.fromGs++
    else rec.fromRp++
    if (a.nextIr === 0 && (a.nextOutsIn ?? 0) === 0) rec.clean++
    else rec.mid++
    rec.irLeft += a.nextIr
    rec.irsLeft += a.nextIrs
    rec.nextOuts += a.nextOuts
    rec.nextH += a.nextH
    rec.nextBb += a.nextBb
    rec.nextK += a.nextK
    rec.nextEr += a.nextEr
    if (a.nextHld) rec.nextHld++
    if (a.nextSv) rec.nextSv++
    if (a.nextBs) rec.nextBs++
  }
  const nextRows = [...nextMap.values()].sort((a, b) => b.n - a.n || b.nextOuts - a.nextOuts).slice(0, 12)

  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.8); doc.setTextColor(...INK)
  doc.text('Who He Handed the Ball Off To (Next-Reliever Numbers Following Exit)', M, y + 5)
  y = drawSpecHeader(doc, M, y + 10, CW, [
    { label: 'Next Reliever (Hand)', x: M + 2 },
    { label: 'Times', x: M + 148, align: 'right' },
    { label: 'GS / RP', x: M + 196, align: 'right' },
    { label: 'Clean/Mid', x: M + 252, align: 'right' },
    { label: 'IR/IRS Left', x: M + 308, align: 'right' },
    { label: 'Reliever IP', x: M + 358, align: 'right' },
    { label: 'H / BB / K', x: M + 422, align: 'right' },
    { label: 'ER (ERA)', x: M + 478, align: 'right' },
    { label: 'HLD/SV/BS', x: M + CW - 2, align: 'right' },
  ])

  nextRows.forEach((nr, ri) => {
    if (y + 15 > PAGE_H - 135) return
    if (ri % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, 14.5, 'F') }
    doc.setDrawColor(...LINE); doc.line(M, y + 14.5, M + CW, y + 14.5)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...INK)
    const nm = `${nr.name.length > 20 ? `${nr.name.slice(0, 19)}.` : nr.name} (${nr.hand}HP)`
    doc.text(nm, M + 2, y + 9.8)
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(String(nr.n), M + 148, y + 9.8, { align: 'right' })
    doc.text(`${nr.fromGs} / ${nr.fromRp}`, M + 196, y + 9.8, { align: 'right' })
    doc.text(`${nr.clean} / ${nr.mid}`, M + 252, y + 9.8, { align: 'right' })
    doc.setFont('helvetica', nr.irsLeft > 0 ? 'bold' : 'normal')
    doc.setTextColor(...(nr.irsLeft > 0 ? ACCENT : nr.irLeft > 0 ? BLUE : MUTE))
    doc.text(`${nr.irLeft} / ${nr.irsLeft}`, M + 308, y + 9.8, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(fmtIp(nr.nextOuts), M + 358, y + 9.8, { align: 'right' })
    doc.text(`${nr.nextH} / ${nr.nextBb} / ${nr.nextK}`, M + 422, y + 9.8, { align: 'right' })
    const nEra = nr.nextOuts > 0 ? (nr.nextEr * 27) / nr.nextOuts : null
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...(nEra != null && nEra >= 4.5 ? ACCENT : nEra != null && nEra <= 2.5 ? BLUE : INK))
    doc.text(`${nr.nextEr} (${f2(nEra)})`, M + 478, y + 9.8, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTE)
    doc.text(`${nr.nextHld}/${nr.nextSv}/${nr.nextBs}`, M + CW - 2, y + 9.8, { align: 'right' })
    y += 14.5
  })

  if (finishedGames > 0) {
    doc.setFillColor(...SURFACE); doc.rect(M, y, CW, 14.5, 'F')
    doc.setDrawColor(...LINE); doc.line(M, y + 14.5, M + CW, y + 14.5)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.1); doc.setTextColor(...BLUE)
    doc.text('Finished Game (No Next Reliever)', M + 2, y + 9.8)
    doc.text(String(finishedGames), M + 148, y + 9.8, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTE)
    doc.text('Completed final inning of outing', M + CW - 2, y + 9.8, { align: 'right' })
    y += 14.5
  }
  y += 16

  // Section 3: Relief Appearances Handoff Chain Log (or Start Exit Log if pure starter)
  const logApps = reliefs.length ? [...reliefs].reverse() : [...starts].slice(0, 12)
  const logTitle = reliefs.length
    ? `Relief Appearances & Handoff Chain (${reliefs.length} Relief Outings · Who He Relieved & Handed Off To)`
    : `Recent Start Exits & Handoff Chain (Latest ${logApps.length} Starts)`

  if (y + 56 > PAGE_H - 36) {
    doc.addPage()
    y = M
  }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.6); doc.setTextColor(...INK)
  doc.text(logTitle, M, y + 5)
  y = drawSpecHeader(doc, M, y + 10, CW, [
    { label: 'Date & Opp', x: M + 2 },
    { label: reliefs.length ? 'Entered For (From)' : 'Role', x: M + 80 },
    { label: 'Entry State', x: M + 174 },
    { label: 'IR/S', x: M + 258, align: 'right' },
    { label: 'His Line', x: M + 266 },
    { label: 'Handed Off To', x: M + 362 },
    { label: 'Next Line (IR/S)', x: M + CW - 2, align: 'right' },
  ])

  logApps.forEach((a, ri) => {
    if (y + 15 > PAGE_H - 36) return
    if (ri % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, 14.5, 'F') }
    doc.setDrawColor(...LINE); doc.line(M, y + 14.5, M + CW, y + 14.5)

    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8); doc.setTextColor(...INK)
    doc.text(`${a.date.slice(5)} ${a.opp}`, M + 2, y + 9.8)

    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    const fromTxt = a.isStart
      ? 'Started game'
      : a.prevName
        ? `${a.prevName.split(' ').slice(-1)[0]} (${a.prevHand ?? '-'})`
        : 'Relief'
    doc.text(fromTxt, M + 80, y + 9.8)

    const mStr = a.margin == null ? '' : a.margin === 0 ? 'Tie' : a.margin > 0 ? `+${a.margin}` : String(a.margin)
    const entryTxt = a.isStart ? 'Inn 1 · 0 out' : `Inn ${a.inn ?? '-'} · ${a.outsIn ?? 0}o · ${mStr}`
    doc.text(entryTxt, M + 174, y + 9.8)

    doc.setTextColor(...(a.irs > 0 ? ACCENT : a.ir > 0 ? BLUE : MUTE))
    doc.text(a.ir > 0 ? `${a.ir}/${a.irs}` : '-', M + 258, y + 9.8, { align: 'right' })

    doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK)
    const tag = a.sv ? ' SV' : a.hld ? ' HLD' : a.bs ? ' BS' : ''
    doc.text(`${fmtIp(a.outs)}IP ${a.er}ER ${a.k}K/${a.bb}BB${tag}`, M + 266, y + 9.8)

    doc.setFont('helvetica', 'normal'); doc.setTextColor(...(a.nextId ? BODY : BLUE))
    const toTxt = a.nextName
      ? `${a.nextName.split(' ').slice(-1)[0]} (${a.nextHand ?? '-'})`
      : 'Finished game'
    doc.text(toTxt, M + 362, y + 9.8)

    doc.setTextColor(...(a.nextIrs > 0 || a.nextEr >= 2 ? ACCENT : MUTE))
    const nextLine = a.nextId
      ? `${fmtIp(a.nextOuts)}IP ${a.nextEr}ER ${a.nextK}K${a.nextIr > 0 ? ` (${a.nextIr}/${a.nextIrs}IR)` : ''}`
      : '-'
    doc.text(nextLine, M + CW - 2, y + 9.8, { align: 'right' })
    y += 14.5
  })
}

/* ------------------------------------------------------------------ Chapter 07: Repeat Matchups & Hitter-by-Hitter */
type RepeatRead =
  | 'Hitters timed plan'
  | 'Hit new plan'
  | 'Hit in rematch'
  | 'Hard-hit outs'
  | 'Plan change worked'
  | 'Pitcher held firm'
  | 'Walked / patient'
  | 'Luck / BABIP gap'
  | 'Even matchup'
  | 'Small sample'

type RepeatHitterRow = {
  bid: number
  name: string
  stand: 'L' | 'R'
  games: number
  pa: number
  n: number
  firstPs: SeqPitchRow[]
  remPs: SeqPitchRow[]
  first: AggStats
  rematch: AggStats
  total: AggStats
  mixShiftPp: number // 0..100 L1 mix change between 1st meeting and rematches
  planEvaluated: boolean // both 1st meeting and rematches have >= 5 pitches
  planChanged: boolean // switched primary pitch or shifted overall mix >= 35%
  deltaXw: number | null
  deltaWoba: number | null
  read: RepeatRead
}

function topPairCodes(ps: SeqPitchRow[]): [string, string] | null {
  const counts = new Map<string, number>()
  for (let i = 1; i < ps.length; i++) {
    const prev = ps[i - 1], curr = ps[i]
    if (prev.g !== curr.g || prev.a !== curr.a || curr.n !== prev.n + 1) continue
    const k = `${prev.t}|${curr.t}`
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
  if (!best) return null
  const [a, b] = best[0].split('|')
  return [a, b]
}

function formatScoutBoxLine(a: AggStats): string {
  if (a.pa === 0) return '-'
  const parts: string[] = []
  if (a.ab > 0) parts.push(`${a.hits}-for-${a.ab}`)
  if (a.hr > 0) parts.push(a.hr > 1 ? `${a.hr} HR` : 'HR')
  if (a.bb > 0) parts.push(a.bb > 1 ? `${a.bb} BB` : 'BB')
  if (a.hbp > 0) parts.push(a.hbp > 1 ? `${a.hbp} HBP` : 'HBP')
  if (a.ks > 0) parts.push(a.ks > 1 ? `${a.ks} K` : 'K')
  return parts.join(', ') || `${a.pa} PA`
}

function mixShiftPercent(a: SeqPitchRow[], b: SeqPitchRow[]): number {
  if (!a.length || !b.length) return 0
  const ca = new Map<string, number>()
  const cb = new Map<string, number>()
  const codes = new Set<string>()
  for (const p of a) { ca.set(p.t, (ca.get(p.t) ?? 0) + 1); codes.add(p.t) }
  for (const p of b) { cb.set(p.t, (cb.get(p.t) ?? 0) + 1); codes.add(p.t) }
  let l1 = 0
  for (const c of codes) {
    l1 += Math.abs((ca.get(c) ?? 0) / a.length - (cb.get(c) ?? 0) / b.length)
  }
  return Math.round(l1 * 50)
}

function buildRepeatHitters(ps: SeqPitchRow[]) {
  const byBatter = new Map<number, SeqPitchRow[]>()
  for (const p of ps) {
    if (!p.bid) continue
    let arr = byBatter.get(p.bid)
    if (!arr) { arr = []; byBatter.set(p.bid, arr) }
    arr.push(p)
  }

  const totalUnique = byBatter.size
  const firstMeetingAll: SeqPitchRow[] = []
  const rematchAll: SeqPitchRow[] = []
  const rows: RepeatHitterRow[] = []

  for (const [bid, bps] of byBatter) {
    const gameDates = new Map<number, string>()
    for (const p of bps) {
      if (!gameDates.has(p.g)) gameDates.set(p.g, p.d)
    }
    if (gameDates.size < 2) continue
    const orderedGames = [...gameDates.entries()]
      .sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[0] - b[0]))
      .map(([g]) => g)
    const firstGamePk = orderedGames[0]
    const firstPs = bps.filter(p => p.g === firstGamePk)
    const remPs = bps.filter(p => p.g !== firstGamePk)
    firstMeetingAll.push(...firstPs)
    rematchAll.push(...remPs)

    const first = aggPitches(firstPs)
    const rematch = aggPitches(remPs)
    const total = aggPitches(bps)
    const mixShiftPp = mixShiftPercent(firstPs, remPs)
    const planEvaluated = first.n >= 5 && rematch.n >= 5
    const planChanged =
      planEvaluated &&
      (mixShiftPp >= 35 || (first.topCode != null && rematch.topCode != null && first.topCode !== rematch.topCode))

    const deltaXw = first.xwoba != null && rematch.xwoba != null && first.den >= 1 && rematch.den >= 1 ? rematch.xwoba - first.xwoba : null
    const deltaWoba = first.woba != null && rematch.woba != null && first.den >= 1 && rematch.den >= 1 ? rematch.woba - first.woba : null

    let read: RepeatRead = 'Small sample'
    if (total.pa >= 4 && rematch.pa >= 2) {
      const remXw = rematch.xwoba ?? 0.31
      const remWo = rematch.woba ?? remXw
      const reachedBase = rematch.hits > 0 || rematch.bb > 0 || rematch.hbp > 0
      if (!reachedBase && remXw >= 0.35) {
        read = 'Hard-hit outs'
      } else if (rematch.hits > 0 && remWo >= 0.35 && remXw >= 0.33) {
        if (!planEvaluated) read = 'Hit in rematch'
        else read = planChanged ? 'Hit new plan' : 'Hitters timed plan'
      } else if (rematch.hits === 0 && (rematch.bb > 0 || rematch.hbp > 0) && remWo >= 0.30) {
        read = 'Walked / patient'
      } else if (remWo <= 0.25 && remXw <= 0.27) {
        read = planChanged ? 'Plan change worked' : 'Pitcher held firm'
      } else if (Math.abs(remWo - remXw) >= 0.18) {
        read = 'Luck / BABIP gap'
      } else {
        read = 'Even matchup'
      }
    }

    rows.push({
      bid,
      name: bps[0].bName,
      stand: bps[0].s,
      games: orderedGames.length,
      pa: total.pa,
      n: total.n,
      firstPs,
      remPs,
      first,
      rematch,
      total,
      mixShiftPp,
      planEvaluated,
      planChanged,
      deltaXw,
      deltaWoba,
      read,
    })
  }

  rows.sort((a, b) => b.games - a.games || b.pa - a.pa || b.n - a.n)
  const first00 = aggPitches(firstMeetingAll.filter(p => p.b === 0 && p.k === 0))
  const rem00 = aggPitches(rematchAll.filter(p => p.b === 0 && p.k === 0))
  const first2k = aggPitches(firstMeetingAll.filter(p => p.k === 2))
  const rem2k = aggPitches(rematchAll.filter(p => p.k === 2))
  return {
    totalUnique,
    rows,
    firstAgg: aggPitches(firstMeetingAll),
    rematchAgg: aggPitches(rematchAll),
    first00,
    rem00,
    first2k,
    rem2k,
    firstTopPair: topPairCodes(firstMeetingAll),
    remTopPair: topPairCodes(rematchAll),
    firstAll: firstMeetingAll,
    remAll: rematchAll,
  }
}

function renderRepeatHittersChapter(
  doc: jsPDF,
  pitcherName: string,
  data: PitcherSequenceData,
  ctx: LinkCtx,
) {
  const rep = buildRepeatHitters(data.pitches)
  if (!rep.rows.length) return

  doc.addPage()
  ctx.chapterPages.hitters = doc.getNumberOfPages()
  let y = drawChapterHeader(
    doc,
    `Chapter 07  ·  ${pitcherName}  ·  Repeat Matchups`,
    'Second & Third Meetings: Plan Changes & Hitter Adjustments',
    `${rep.rows.length} of ${rep.totalUnique} hitters faced him in 2 or more games: how his game plan changed, how hitters adjusted, and actual box-score results.`,
  )

  const pLabel = (c: string | null | undefined) => (c ? shortPitchName(c, data.pitchNames) : '-')
  const fA = rep.firstAgg
  const rA = rep.rematchAgg
  const dXw = fA.xwoba != null && rA.xwoba != null ? rA.xwoba - fA.xwoba : null
  const dWo = fA.woba != null && rA.woba != null ? rA.woba - fA.woba : null
  const evalPlanRows = rep.rows.filter(r => r.planEvaluated)
  const changedPlanCount = evalPlanRows.filter(r => r.planChanged).length
  const changedPlanShare = evalPlanRows.length ? changedPlanCount / evalPlanRows.length : 0

  y = drawHeroMetrics(doc, y, [
    {
      label: 'Repeat Hitters',
      value: `${rep.rows.length} of ${rep.totalUnique}`,
      sub: `${fA.pa} first-game PA · ${rA.pa} rematch PA`,
    },
    {
      label: 'First Meeting',
      value: `${f3(fA.woba)} wOBA`,
      sub: `Expected ${f3(fA.xwoba)} · SLG ${f3(fA.slg)} · Whiff ${pc(fA.whiffPct)}`,
    },
    {
      label: 'Rematches (2nd+)',
      value: `${f3(rA.woba)} wOBA`,
      sub: `Expected ${f3(rA.xwoba)} · SLG ${f3(rA.slg)} · Whiff ${pc(rA.whiffPct)}`,
      tone: (rA.xwoba ?? 0.31) >= 0.35 ? 'accent' : (rA.xwoba ?? 0.31) <= 0.28 ? 'blue' : 'ink',
    },
    {
      label: 'Changed Game Plan',
      value: pc(changedPlanShare),
      sub: `${changedPlanCount} of ${evalPlanRows.length} hitters · wOBA ${dWo == null ? '-' : `${dWo >= 0 ? '+' : ''}${dWo.toFixed(3)}`}`,
      tone: (dXw ?? 0) >= 0.04 ? 'accent' : (dXw ?? 0) <= -0.04 ? 'blue' : 'ink',
    },
  ])

  // 1. Visual Dual Panel: Left = First Meeting vs Rematches Approach & Results | Right = 2x2 Weighted Plan x Outcome Matrix
  const halfW = (CW - 12) / 2
  const panelH = 140
  const leftX = M
  const rightX = M + halfW + 12

  // Left Visual Card: Paired Bars comparing First Meeting vs Rematches across 6 plain-English metrics
  doc.setFillColor(...SURFACE)
  doc.roundedRect(leftX, y, halfW, panelH, 8, 8, 'F')
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.0); doc.setTextColor(...INK)
  doc.text('How Hitters Adjusted (First Meeting vs Rematches)', leftX + 10, y + 14)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.1); doc.setTextColor(...MUTE)
  doc.text(`Gray = first game (${fA.pa} PA)  ·  Color = 2nd+ game rematches (${rA.pa} PA)`, leftX + 10, y + 23)

  const metrics: { label: string; v1: number | null; v2: number | null; max: number; fmt: (v: number | null) => string; goodDir: 'low' | 'high' }[] = [
    { label: 'First-Pitch Swing', v1: rep.first00.swingPct, v2: rep.rem00.swingPct, max: 0.85, fmt: pc, goodDir: 'low' },
    { label: 'In-Zone Swing', v1: fA.zSwPct, v2: rA.zSwPct, max: 0.90, fmt: pc, goodDir: 'low' },
    { label: 'Chase Rate', v1: fA.oSwPct, v2: rA.oSwPct, max: 0.55, fmt: pc, goodDir: 'high' },
    { label: 'Whiff Rate', v1: fA.whiffPct, v2: rA.whiffPct, max: 0.50, fmt: pc, goodDir: 'high' },
    { label: 'Actual wOBA', v1: fA.woba, v2: rA.woba, max: 0.50, fmt: f3, goodDir: 'low' },
    { label: 'Expected xwOBA', v1: fA.xwoba, v2: rA.xwoba, max: 0.50, fmt: f3, goodDir: 'low' },
  ]
  const bx0 = leftX + 76
  const bwMax = halfW - 148
  metrics.forEach((mt, idx) => {
    const ry = y + 33 + idx * 17
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(...INK)
    doc.text(mt.label, leftX + 10, ry + 7.5)

    // First meeting bar (top, warm gray)
    doc.setFillColor(235, 233, 228)
    doc.roundedRect(bx0, ry + 1, bwMax, 4.2, 1.2, 1.2, 'F')
    if (mt.v1 != null) {
      doc.setFillColor(168, 166, 160)
      doc.roundedRect(bx0, ry + 1, Math.max(2, Math.min(1, mt.v1 / mt.max) * bwMax), 4.2, 1.2, 1.2, 'F')
    }
    // Rematch bar (bottom, blue if better for pitcher, orange if worse)
    doc.setFillColor(235, 233, 228)
    doc.roundedRect(bx0, ry + 6.4, bwMax, 4.8, 1.2, 1.2, 'F')
    const delta = mt.v1 != null && mt.v2 != null ? mt.v2 - mt.v1 : 0
    const pitcherWon = mt.goodDir === 'high' ? delta >= 0 : delta <= 0
    const barCol: [number, number, number] = Math.abs(delta) < 0.015 ? [96, 98, 104] : pitcherWon ? BLUE : ACCENT
    if (mt.v2 != null) {
      doc.setFillColor(...barCol)
      doc.roundedRect(bx0, ry + 6.4, Math.max(2, Math.min(1, mt.v2 / mt.max) * bwMax), 4.8, 1.2, 1.2, 'F')
    }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.1); doc.setTextColor(...MUTE)
    doc.text(`${mt.fmt(mt.v1)} to`, leftX + halfW - 32, ry + 7.5, { align: 'right' })
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.7); doc.setTextColor(...barCol)
    doc.text(mt.fmt(mt.v2), leftX + halfW - 8, ry + 7.5, { align: 'right' })
  })

  // Right Visual Card: 2x2 PA-Weighted Matrix (Did Changing the Plan Work?)
  doc.setFillColor(...SURFACE)
  doc.roundedRect(rightX, y, halfW, panelH, 8, 8, 'F')
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.0); doc.setTextColor(...INK)
  doc.text('Did Changing the Game Plan Work?', rightX + 10, y + 14)
  const evalRows = rep.rows.filter(r => r.planEvaluated && r.rematch.pa >= 2)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.0); doc.setTextColor(...MUTE)
  doc.text(`${evalRows.length} hitters with 2+ rematch PA & 5+ pitches each game (PA-weighted)`, rightX + 10, y + 23)

  const qData = [
    {
      title: 'Changed Plan · Pitcher Won',
      sub: 'Held rematches <= .310 xwOBA',
      list: evalRows.filter(r => r.planChanged && (r.rematch.xwoba ?? 1) <= 0.31),
      col: BLUE,
      bg: BLUE_MID,
    },
    {
      title: 'Changed Plan · Hitters Won',
      sub: 'Allowed > .310 xwOBA in rematches',
      list: evalRows.filter(r => r.planChanged && (r.rematch.xwoba ?? 0) > 0.31),
      col: ACCENT,
      bg: CORAL_MID,
    },
    {
      title: 'Same Plan · Pitcher Won',
      sub: 'Kept plan & held <= .310 xwOBA',
      list: evalRows.filter(r => !r.planChanged && (r.rematch.xwoba ?? 1) <= 0.31),
      col: BLUE,
      bg: [242, 246, 252] as [number, number, number],
    },
    {
      title: 'Same Plan · Allowed > .310',
      sub: 'Kept plan & allowed > .310 xwOBA',
      list: evalRows.filter(r => !r.planChanged && (r.rematch.xwoba ?? 0) > 0.31),
      col: ACCENT,
      bg: CORAL_SOFT,
    },
  ]
  const qw = (halfW - 26) / 2
  const qh = 49
  qData.forEach((qd, qi) => {
    const colIdx = qi % 2
    const rowIdx = Math.floor(qi / 2)
    const qx = rightX + 10 + colIdx * (qw + 6)
    const qy = y + 31 + rowIdx * (qh + 6)
    doc.setFillColor(...qd.bg)
    doc.roundedRect(qx, qy, qw, qh, 6, 6, 'F')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.5); doc.setTextColor(...qd.col)
    doc.text(qd.title, qx + 7, qy + 11)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(...INK)
    doc.text(`${qd.list.length}`, qx + 7, qy + 26)
    const bucketAgg = aggPitches(qd.list.flatMap(r => r.remPs))
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.1); doc.setTextColor(...BODY)
    doc.text(`${qd.list.length === 1 ? 'hitter' : 'hitters'} (${bucketAgg.pa} PA)`, qx + 24, qy + 25.5)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.1); doc.setTextColor(...qd.col)
    doc.text(
      qd.list.length ? `wOBA ${f3(bucketAgg.woba)} · xwOBA ${f3(bucketAgg.xwoba)}` : 'No hitters in bucket',
      qx + 7,
      qy + 36.5,
    )
    doc.setFont('helvetica', 'normal'); doc.setFontSize(5.6); doc.setTextColor(...MUTE)
    doc.text(qd.sub, qx + 7, qy + 44.5)
  })
  y += panelH + 10

  // 2. Macro Plan Shift Strip (Plain Pitch Names — Zero Double-Arrow Jargon)
  doc.setFillColor(...SURFACE)
  doc.roundedRect(M, y, CW, 46, 8, 8, 'F')
  const fmtPairWords = (pair: [string, string] | null) => (pair ? `${pLabel(pair[0])} to ${pLabel(pair[1])}` : '-')
  const seqCols = [
    {
      k: 'FIRST-PITCH (0-0) PLAN',
      v: `${pLabel(rep.first00.topCode)} ${pc(rep.first00.topShare)}  to  ${pLabel(rep.rem00.topCode)} ${pc(rep.rem00.topShare)}`,
      s: `0-0 Swing: ${pc(rep.first00.swingPct)} to ${pc(rep.rem00.swingPct)}  ·  xwOBA ${f3(rep.first00.xwoba)} to ${f3(rep.rem00.xwoba)}`,
    },
    {
      k: 'TWO-STRIKE PUT-AWAY PLAN',
      v: `${pLabel(rep.first2k.topCode)} ${pc(rep.first2k.topShare)}  to  ${pLabel(rep.rem2k.topCode)} ${pc(rep.rem2k.topShare)}`,
      s: `Two-strike whiff: ${pc(rep.first2k.whiffPct)} to ${pc(rep.rem2k.whiffPct)}  ·  xwOBA ${f3(rep.first2k.xwoba)} to ${f3(rep.rem2k.xwoba)}`,
    },
    {
      k: 'MOST COMMON 2-PITCH PAIR',
      v: `1st: ${fmtPairWords(rep.firstTopPair)}`,
      s: `Rematch: ${fmtPairWords(rep.remTopPair)}  ·  Mix shift ${mixShiftPercent(rep.firstAll, rep.remAll)}%`,
    },
  ]
  const scW = CW / 3
  seqCols.forEach((sc, idx) => {
    const sx = M + idx * scW
    if (idx > 0) { doc.setDrawColor(...LINE); doc.line(sx, y + 8, sx, y + 38) }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.2); doc.setTextColor(...MUTE)
    doc.text(sc.k, sx + 10, y + 13)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.2); doc.setTextColor(...INK)
    doc.text(sc.v, sx + 10, y + 26)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.0); doc.setTextColor(...BODY)
    doc.text(sc.s, sx + 10, y + 37.5)
  })
  y += 56

  // 3. Spotlight Cards: Hitters Who Beat Him in Rematches vs Pitcher Won the Rematch (Actual Box Lines + Plain Pitch Names)
  const hittersWon = rep.rows
    .filter(r => r.pa >= 4 && r.rematch.pa >= 2 && r.rematch.hits > 0 && (r.rematch.woba ?? 0) >= 0.35 && (r.rematch.xwoba ?? 0) >= 0.33)
    .sort((a, b) => (b.rematch.woba ?? 0) - (a.rematch.woba ?? 0) || (b.rematch.xwoba ?? 0) - (a.rematch.xwoba ?? 0))
    .slice(0, 3)
  const pitcherWon = rep.rows
    .filter(r => r.pa >= 4 && r.rematch.pa >= 2 && (r.rematch.woba ?? 1) <= 0.25 && (r.rematch.xwoba ?? 1) <= 0.27)
    .sort((a, b) => (a.rematch.xwoba ?? 1) - (b.rematch.xwoba ?? 1) || b.rematch.ks - a.rematch.ks)
    .slice(0, 3)

  if (hittersWon.length || pitcherWon.length) {
    const bw = (CW - 12) / 2
    const bh = 88
    const drawMiniSpot = (bx: number, title: string, col: [number, number, number], items: RepeatHitterRow[]) => {
      doc.setFillColor(...SURFACE); doc.roundedRect(bx, y, bw, bh, 8, 8, 'F')
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.9); doc.setTextColor(...col)
      doc.text(title.toUpperCase(), bx + 10, y + 14)
      if (!items.length) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7.0); doc.setTextColor(...MUTE)
        doc.text('No qualifying repeat hitters with 4+ total PA.', bx + 10, y + 32)
        return
      }
      let sy = y + 27
      for (const r of items) {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...INK)
        doc.text(`${r.name} (${r.stand}) · ${r.games} games, ${r.pa} PA`, bx + 10, sy)
        doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(...col)
        doc.text(`${r.read}`, bx + bw - 10, sy, { align: 'right' })
        doc.setFont('helvetica', 'normal'); doc.setFontSize(6.1); doc.setTextColor(...BODY)
        const g1Txt = `Game 1: ${formatScoutBoxLine(r.first)} (${pLabel(r.first.topCode)} ${pc(r.first.topShare)})`
        const remTxt = `Rematch: ${formatScoutBoxLine(r.rematch)} (${pLabel(r.rematch.topCode)} ${pc(r.rematch.topShare)})`
        doc.text(`${g1Txt}  |  ${remTxt}`, bx + 10, sy + 8.8)
        sy += 20
      }
    }
    drawMiniSpot(M, 'Hitters Who Beat Him in Rematches', ACCENT, hittersWon)
    drawMiniSpot(M + bw + 12, 'Pitcher Won the Rematch', BLUE, pitcherWon)
    y += bh + 12
  }

  // 4. Clean Plain-English Hitter-by-Hitter Rematch Table (8 Spacious Columns — Zero Cryptic Double Arrows)
  const drawHittersHeader = () => {
    y = drawSpecHeader(doc, M, y, CW, [
      { label: 'Hitter', x: M + 2 },
      { label: 'G / PA', x: M + 108, align: 'right' },
      { label: 'Game 1 Line', x: M + 118 },
      { label: 'Rematch Line', x: M + 190 },
      { label: 'Game 1 Pitch', x: M + 274 },
      { label: 'Rematch Pitch', x: M + 340 },
      { label: 'wOBA / xw', x: M + 458, align: 'right' },
      { label: 'Scouting Read', x: M + CW - 2, align: 'right' },
    ])
  }

  if (y + 60 > PAGE_H - 40) {
    doc.addPage()
    y = M
  }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.6); doc.setTextColor(...INK)
  doc.text(`Hitter-by-Hitter Rematch Log (${rep.rows.length} Hitters Faced in 2+ Games)`, M, y + 6)
  y += 12
  drawHittersHeader()

  rep.rows.forEach((r, ri) => {
    if (y + 15.5 > PAGE_H - 40) {
      doc.addPage()
      y = M
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.2); doc.setTextColor(...MUTE)
      doc.text(`${pitcherName}  ·  Chapter 07  ·  Repeat Matchups (continued)`, M, y + 6)
      y += 14
      drawHittersHeader()
    }
    if (ri % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, 15, 'F') }
    doc.setDrawColor(...LINE); doc.line(M, y + 15, M + CW, y + 15)

    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8); doc.setTextColor(...INK)
    const nm = `${r.name.length > 15 ? `${r.name.slice(0, 14)}.` : r.name} (${r.stand})`
    doc.text(nm, M + 2, y + 10.2)

    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.6); doc.setTextColor(...BODY)
    doc.text(`${r.games} / ${r.pa}`, M + 108, y + 10.2, { align: 'right' })

    const g1Line = formatScoutBoxLine(r.first)
    const remLine = formatScoutBoxLine(r.rematch)
    doc.setFontSize(g1Line.length > 15 ? 6.1 : 6.6)
    doc.text(g1Line, M + 118, y + 10.2)
    doc.setFont('helvetica', r.rematch.hits > 0 ? 'bold' : 'normal')
    doc.setFontSize(remLine.length > 16 ? 6.1 : 6.6)
    doc.setTextColor(...(r.rematch.hits > 0 && (r.rematch.woba ?? 0) >= 0.4 ? ACCENT : r.rematch.hits === 0 && r.rematch.bb === 0 ? BLUE : INK))
    doc.text(remLine, M + 190, y + 10.2)

    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.4); doc.setTextColor(...BODY)
    const g1Pitch = r.first.topCode ? `${pLabel(r.first.topCode)} ${pc(r.first.topShare)}` : '-'
    const remPitch = r.rematch.topCode ? `${pLabel(r.rematch.topCode)} ${pc(r.rematch.topShare)}` : '-'
    doc.text(g1Pitch, M + 274, y + 10.2)
    doc.setFont('helvetica', r.planChanged ? 'bold' : 'normal')
    doc.setTextColor(...(r.planChanged ? BLUE : BODY))
    doc.text(remPitch, M + 340, y + 10.2)

    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6)
    const remCol =
      r.rematch.pa >= 2 && (r.rematch.xwoba ?? 0) >= 0.35
        ? ACCENT
        : r.rematch.pa >= 2 && (r.rematch.xwoba ?? 1) <= 0.25
          ? BLUE
          : INK
    doc.setTextColor(...remCol)
    doc.text(`${f3(r.rematch.woba)} / ${f3(r.rematch.xwoba)}`, M + 458, y + 10.2, { align: 'right' })

    const isBad = r.read === 'Hitters timed plan' || r.read === 'Hit new plan' || r.read === 'Hit in rematch'
    const isGood = r.read === 'Plan change worked' || r.read === 'Pitcher held firm'
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.3)
    doc.setTextColor(...(isBad ? ACCENT : isGood ? BLUE : MUTE))
    doc.text(r.read, M + CW - 2, y + 10.2, { align: 'right' })
    y += 15
  })
}

/* ------------------------------------------------------------------ Single-Game Narrative */
function buildGameNarrative(
  box: SeqGameBox,
  ps: SeqPitchRow[],
  pairs: PairRow[],
  locPairs: PitchLocPairRow[],
  throws: 'L' | 'R',
  pitchNames: Record<string, string>,
): string[] {
  const pName = (c: string) => pitchNames[c] ?? pitchLabel(c)
  const lines: string[] = []
  const fp = ps.filter(p => p.b === 0 && p.k === 0)
  const hc = ps.filter(p => HITTER_COUNTS.has(`${p.b}-${p.k}`))
  const twoK = ps.filter(p => p.k === 2)
  const fpA = aggPitches(fp), hcA = aggPitches(hc), twoKA = aggPitches(twoK)
  const fpStr = fp.length ? fp.filter(p => isStrike(p.desc)).length / fp.length : null

  lines.push(
    `Opening & Put-Away Plan: Landed ${pc(fpStr)} first-pitch strikes across ${fp.length} plate appearances, opening most often with ${fpA.topCode ? `${pName(fpA.topCode)} (${pc(fpA.topShare)})` : 'mixed pitches'}. In hitter counts he leaned on ${hcA.topCode ? `${pName(hcA.topCode)} (${pc(hcA.topShare)})` : 'varied pitches'} (${f3(hcA.xwoba)} xwOBA), and with two strikes went to ${twoKA.topCode ? `${pName(twoKA.topCode)} (${pc(twoKA.topShare)}, ${pc(twoKA.whiffPct)} whiff)` : 'mixed put-away pitches'}.`,
  )

  const meaningfulPairs = pairs.filter(r => r.n >= 3)
  const topLoc = locPairs.filter(r => r.n >= 3).sort((a, b) => (b.whiffPct ?? 0) - (a.whiffPct ?? 0))[0]
  if (meaningfulPairs.length) {
    const best = [...meaningfulPairs].sort((a, b) => (b.whiffPct ?? 0) - (a.whiffPct ?? 0))[0]
    const hurt = [...meaningfulPairs].filter(r => r.xwoba != null && r.den >= 2).sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0))[0]
    const parts: string[] = []
    if (best) parts.push(`Strongest pairing was ${pName(best.next)} after ${pName(best.prev)} (${best.n} pairs, ${pc(best.whiffPct)} whiff${best.ks ? `, ${best.ks} K` : ''}).`)
    if (topLoc) parts.push(`Most effective location transition: ${topLoc.prev} (${topLoc.prevLoc}) into ${topLoc.next} (${topLoc.nextLoc}) (${topLoc.n} pairs, ${pc(topLoc.whiffPct)} whiff).`)
    if (hurt && (hurt.xwoba ?? 0) >= 0.36 && (hurt.prev !== best?.prev || hurt.next !== best?.next)) {
      parts.push(`Hitters squared up ${pName(hurt.next)} after ${pName(hurt.prev)} (${hurt.n} pairs, ${f3(hurt.xwoba)} xwOBA${hurt.hits ? `, ${hurt.hits} H` : ''}).`)
    }
    if (parts.length) lines.push(`Pitch & Location Transitions: ${parts.join(' ')}`)
  }

  const early = ps.filter(p => (p.b === 0 && p.k === 0) || (p.b === 1 && p.k === 0))
  const earlySw = early.length ? early.filter(p => isSwing(p.desc)).length / early.length : null
  const hardPitches = ps.filter(p => p.ev != null && p.ev >= 95)
  const risp = ps.filter(p => (p.ob & 6) !== 0)
  const rispA = aggPitches(risp)
  const approachRead =
    earlySw != null && earlySw >= 0.4 && (hcA.xwoba ?? 0) >= 0.36
      ? `Hitters attacked early (${pc(earlySw)} swing on 0-0/1-0 vs ~34% MLB) and damaged hitter counts (${f3(hcA.xwoba)} xwOBA).`
      : earlySw != null && earlySw >= 0.42
        ? `Aggressive early approach (${pc(earlySw)} swing vs ~34% MLB), though hitter-count damage stayed contained (${f3(hcA.xwoba)} xwOBA).`
        : `Controlled early approach (${pc(earlySw)} early-count swing vs ~34% MLB, ${f3(hcA.xwoba)} hitter-count xwOBA).`

  if (hardPitches.length) {
    const hardest = [...hardPitches].sort((a, b) => (b.ev ?? 0) - (a.ev ?? 0))[0]
    lines.push(
      `Approach & Contact Quality: ${approachRead} Allowed ${hardPitches.length} hard-hit ball${hardPitches.length === 1 ? '' : 's'} (95+ mph); hardest was ${f1(hardest.ev)} mph on ${hardest.b}-${hardest.k} ${hardest.t} (${shortZoneLabel(hardest, throws)}). RISP: ${risp.length}p, ${f3(rispA.xwoba)} xwOBA.`,
    )
  } else {
    lines.push(
      `Approach & Contact Quality: ${approachRead} Held opponents to zero 95+ mph hard-hit balls across ${box.np ?? ps.length} pitches. RISP: ${risp.length}p, ${f3(rispA.xwoba)} xwOBA.`,
    )
  }
  return lines
}

/* ------------------------------------------------------------------ Single-Game Complete Dossier (Apple Style) */
function renderFullGameReport(
  doc: jsPDF,
  pitcherName: string,
  data: PitcherSequenceData,
  box: SeqGameBox,
  gamePitches: SeqPitchRow[],
  startOnNewPage: boolean,
  ctx: LinkCtx,
) {
  if (startOnNewPage) doc.addPage()

  const gameStartPage = doc.getNumberOfPages()
  ctx.gamePages.set(box.g, gameStartPage)
  if (ctx.chapterPages.games == null) ctx.chapterPages.games = gameStartPage

  const scopeTitle = `${box.date} ${box.opp}`
  const boxLine = [
    box.outs != null ? `${fmtIp(box.outs)} IP` : null,
    box.er != null ? `${box.er} ER` : null,
    box.h != null ? `${box.h} H` : null,
    box.bb != null ? `${box.bb} BB` : null,
    box.k != null ? `${box.k} K` : null,
    `${gamePitches.length} Pitches`,
    box.note || null,
  ].filter(Boolean).join('  ·  ')

  // Airy Apple Game Cover Header with clickable verification & navigation links
  let y = M
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...ACCENT)
  doc.text(`X9LAB GAME DOSSIER  ·  ${pitcherName.toUpperCase()} (${data.throws}HP)`, M, y + 6)

  // Right-side clickable MLB Gameday verification link (+ Back to Index in Full Dossier)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...BLUE)
  doc.text('Verify on MLB Gameday >', M + CW, y + 6, { align: 'right' })
  addUrlLink(doc, ctx, M + CW - 108, y - 2, 108, 12, mlbGamedayUrl(box.g))
  if (startOnNewPage && ctx.chapterPages.trends != null) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.0); doc.setTextColor(...MUTE)
    doc.text('< Back to Outing Index', M + CW, y + 18, { align: 'right' })
    addChapterLink(doc, ctx, M + CW - 92, y + 10, 92, 11, 'trends')
  }

  doc.setFont('helvetica', 'bold'); doc.setFontSize(24); doc.setTextColor(...INK)
  doc.text(scopeTitle, M, y + 32)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...MUTE)
  doc.text(boxLine, M, y + 47)
  y += 58

  const allA = aggPitches(gamePitches)
  const fp = gamePitches.filter(p => p.b === 0 && p.k === 0)
  const fpStrPct = fp.length ? fp.filter(p => isStrike(p.desc)).length / fp.length : null
  const fpSwPct = fp.length ? fp.filter(p => isSwing(p.desc)).length / fp.length : null
  const hcA = aggPitches(gamePitches.filter(p => HITTER_COUNTS.has(`${p.b}-${p.k}`)))
  const rispA = aggPitches(gamePitches.filter(p => (p.ob & 6) !== 0))

  y = drawHeroMetrics(doc, y, [
    { label: '1st-Pitch Str%', value: pc(fpStrPct), sub: `0-0 Sw ${pc(fpSwPct)}` },
    { label: 'Hitter-Ct xwOBA', value: f3(hcA.xwoba), sub: hcA.topCode ? `Top ${hcA.topCode} ${pc(hcA.topShare)}` : '-', tone: (hcA.xwoba ?? 0) >= 0.37 ? 'accent' : (hcA.xwoba ?? 1) <= 0.27 ? 'blue' : 'ink' },
    { label: 'RISP xwOBA', value: f3(rispA.xwoba), sub: `${rispA.n} pitches`, tone: (rispA.xwoba ?? 0) >= 0.37 ? 'accent' : (rispA.xwoba ?? 1) <= 0.27 ? 'blue' : 'ink' },
    { label: 'Whiff / CSW', value: pc(allA.whiffPct), sub: `CSW ${pc(allA.cswPct)} · Zone ${pc(allA.zonePct)}`, tone: (allA.whiffPct ?? 0) >= 0.3 ? 'blue' : 'ink' },
    { label: 'Hard-Hit / EV', value: pc(allA.hardPct), sub: `Avg EV ${f1(allA.avgEv)} mph` },
  ])

  const pairs = buildPairs(gamePitches)
  const gameLocPairs = buildPitchLocPairs(gamePitches, data.throws)
  const narrative = buildGameNarrative(box, gamePitches, pairs, gameLocPairs, data.throws, data.pitchNames)
  y = drawEditorialBrief(doc, y, 'Game Scouting Summary · Sequencing, Counts & Location', narrative)

  // All-Pitches Cluster Map (left) + Counts x Base Matrix (right)
  const mapW = 196
  const mapH = 216
  drawClusterZonePlot(doc, M, y, mapW, mapH, gamePitches, data.throws, {
    title: 'Game Pitch Clusters',
  })

  const rx = M + mapW + 16
  const rw = CW - mapW - 16
  let ty = drawCountBaseMatrix(doc, rx, y + 4, rw, gamePitches)

  // Compact Game Platoon Split right underneath Count x Base
  ty += 6
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.0); doc.setTextColor(...INK)
  doc.text('Platoon Splits (This Outing)', rx, ty + 6)
  ty = drawSpecHeader(doc, rx, ty + 11, rw, [
    { label: 'Batter Hand', x: rx + 2 },
    { label: 'P', x: rx + 126, align: 'right' },
    { label: 'Top', x: rx + 144 },
    { label: 'Wh%', x: rx + 236, align: 'right' },
    { label: 'xwOBA', x: rx + rw - 2, align: 'right' },
  ])
  for (const [lbl, sl] of [
    ['vs Right-Handed', gamePitches.filter(p => p.s === 'R')],
    ['vs Left-Handed', gamePitches.filter(p => p.s === 'L')],
  ] as [string, SeqPitchRow[]][]) {
    const s = aggPitches(sl)
    doc.setDrawColor(...LINE); doc.line(rx, ty + 15, rx + rw, ty + 15)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.6); doc.setTextColor(...INK)
    doc.text(lbl, rx + 2, ty + 10)
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(String(s.n), rx + 126, ty + 10, { align: 'right' })
    doc.text(s.topCode ? `${s.topCode} ${pc(s.topShare)}` : '-', rx + 144, ty + 10)
    doc.text(pc(s.whiffPct), rx + 236, ty + 10, { align: 'right' })
    doc.text(f3(s.xwoba), rx + rw - 2, ty + 10, { align: 'right' })
    ty += 15
  }

  // Outs & Score Leverage Splits (This Outing) right below Platoon Splits
  const hasOutScore = gamePitches.some(p => p.o != null || p.m != null)
  if (hasOutScore && ty + 84 < PAGE_H - 42) {
    ty += 12
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.0); doc.setTextColor(...INK)
    doc.text('Outs & Score State (This Outing)', rx, ty + 6)
    ty = drawSpecHeader(doc, rx, ty + 11, rw, [
      { label: 'State', x: rx + 2 },
      { label: 'P', x: rx + 126, align: 'right' },
      { label: 'Top', x: rx + 144 },
      { label: 'Wh%', x: rx + 236, align: 'right' },
      { label: 'xwOBA', x: rx + rw - 2, align: 'right' },
    ])
    const gStateRows: [string, SeqPitchRow[]][] = [
      ['0 Outs', gamePitches.filter(p => p.o === 0)],
      ['1 Out', gamePitches.filter(p => p.o === 1)],
      ['2 Outs', gamePitches.filter(p => p.o === 2)],
      ['Tied / Within 2', gamePitches.filter(p => p.m != null && Math.abs(p.m) <= 2)],
    ].filter(([, arr]) => arr.length > 0) as [string, SeqPitchRow[]][]
    for (const [lbl, sl] of gStateRows) {
      const s = aggPitches(sl)
      doc.setDrawColor(...LINE); doc.line(rx, ty + 14.5, rx + rw, ty + 14.5)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.4); doc.setTextColor(...INK)
      doc.text(lbl, rx + 2, ty + 9.8)
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
      doc.text(String(s.n), rx + 126, ty + 9.8, { align: 'right' })
      doc.text(s.topCode ? `${s.topCode} ${pc(s.topShare)}` : '-', rx + 144, ty + 9.8)
      doc.text(pc(s.whiffPct), rx + 236, ty + 9.8, { align: 'right' })
      doc.text(f3(s.xwoba), rx + rw - 2, ty + 9.8, { align: 'right' })
      ty += 14.5
    }
  }

  // Section 2: Per-Pitch Game Cards
  renderGamePitchCards(doc, pitcherName, scopeTitle, gamePitches, data.throws, data.pitchNames)

  // Section 3: Game Sequences & Pitch + Location Architecture
  renderSequencesSection(doc, pitcherName, scopeTitle, gamePitches, data.throws, data.pitchNames, ctx, true)

  // Section 4: Clean Editorial Pitch-by-Pitch & At-Bat Log
  doc.addPage()
  y = drawChapterHeader(
    doc,
    `${pitcherName} · ${scopeTitle} · Complete Pitch Log`,
    'Plate Appearances & Pitch Sequences',
    'Every pitch in chronological order with base states, counts, prior pitch and location, 17-zone target, and contact results.',
  )
  const gameCodes = [...new Set(gamePitches.map(p => p.t))]
  y = drawPitchKeyStrip(doc, y, gameCodes, data.pitchNames)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.4); doc.setTextColor(...MUTE)
  doc.text(
    'LOG KEY:  EV = Exit Velo (mph)  ·  Bat Spd = Bat Speed (mph)  ·  Swing & Whiff = Swinging Strike  ·  K (Whiff)/(Look) = Strikeout Swinging/Looking  ·  xw = Expected wOBA',
    M,
    y - 2,
  )
  y += 8

  const logCols = [
    { label: 'P#', x: M + 2 },
    { label: 'Count', x: M + 20 },
    { label: 'Bases', x: M + 48 },
    { label: 'Pitch & Velo', x: M + 100 },
    { label: 'Prior Pitch', x: M + 194 },
    { label: 'Zone & Location', x: M + 296 },
    { label: 'Result / Contact', x: M + 408 },
  ]
  const drawLogHeader = () => { y = drawSpecHeader(doc, M, y, CW, logCols) }

  const ensureSpace = (need: number) => {
    if (y + need <= PAGE_H - 42) return
    doc.addPage()
    y = M
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.2); doc.setTextColor(...MUTE)
    doc.text(`${pitcherName}  ·  ${scopeTitle}  ·  Pitch Log (continued)`, M, y + 6)
    y += 14
    drawLogHeader()
  }

  drawLogHeader()

  const byAb = new Map<number, SeqPitchRow[]>()
  for (const p of gamePitches) {
    let arr = byAb.get(p.a)
    if (!arr) { arr = []; byAb.set(p.a, arr) }
    arr.push(p)
  }

  for (const [, abPitches] of byAb) {
    const first = abPitches[0]
    const last = abPitches[abPitches.length - 1]
    const outcome = formatPitchEvent(last, false)

    ensureSpace(34)
    y += 4

    // Soft rounded alabaster PA header band (includes inning, outs, score margin, hitter, base diamond & outcome)
    doc.setFillColor(...SURFACE)
    doc.roundedRect(M, y, CW, 17, 4, 4, 'F')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...INK)
    const innStr = `${first.tb === 'T' ? 'Top' : first.tb === 'B' ? 'Bot' : 'Inn'} ${first.inn}`
    const oStr = first.o != null ? ` · ${outsLabel(first.o)}` : ''
    const mStr = first.m != null ? ` · ${marginLabel(first.m)}` : ''
    const ttoStr = first.tto ? ` · ${ordinal(first.tto)}` : ''
    doc.text(`${innStr}${oStr}${mStr}  ·  ${first.bName} (${first.s}${ttoStr})`, M + 8, y + 11)

    drawBaseDiamond(doc, M + 292, y + 9, first.ob, 2.4)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.0); doc.setTextColor(...MUTE)
    doc.text(baseLabel(first.ob), M + 301, y + 11)

    doc.setFont('helvetica', 'bold')
    const xwTxt = last.xwoba != null ? ` · xw ${f3(last.xwoba)}` : ''
    const evTxt = last.ev != null ? ` · ${f1(last.ev)} mph` : ''
    const oCol = last.xwoba != null && last.xwoba >= 0.45 ? ACCENT : outcome.toLowerCase().includes('strikeout') ? BLUE : INK
    doc.setTextColor(...oCol)
    doc.text(`${outcome}${evTxt}${xwTxt}`, M + CW - 8, y + 11, { align: 'right' })
    y += 19

    for (let i = 0; i < abPitches.length; i++) {
      ensureSpace(16)
      const p = abPitches[i]
      const prev = i > 0 ? abPitches[i - 1] : null

      doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(M, y + 15.5, M + CW, y + 15.5)

      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor(...MUTE)
      doc.text(String(p.n), M + 2, y + 10.5)

      doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK)
      doc.text(`${p.b}-${p.k}`, M + 20, y + 10.5)

      drawBaseDiamond(doc, M + 52, y + 8.2, p.ob, 2.2)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.7); doc.setTextColor(...BODY)
      doc.text(baseLabel(p.ob), M + 61, y + 10.5)

      drawPitchDot(doc, M + 104, y + 8.2, p.t, 2.2)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...INK)
      doc.text(`${p.t} ${shortPitchName(p.t, data.pitchNames)} ${p.v != null ? p.v.toFixed(1) : ''}`, M + 110, y + 10.5)

      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(...BODY)
      const prevLoc = prev
        ? shortZoneLabel(prev, data.throws)
            .replace(' (out)', '')
            .replace('Up and ', 'Up/')
            .replace('Down and ', 'Down/')
        : ''
      const offTxt = prev ? `${prev.t} (${prevLoc})` : 'First pitch'
      doc.text(offTxt, M + 194, y + 10.5)

      // Inline vector Mini Strike Zone (prior -> current location) + zone label
      drawMiniPitchZone(doc, M + 296, y + 1.0, p, prev)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(...BODY)
      const locLbl = shortZoneLabel(p, data.throws)
        .replace(' (out)', '')
        .replace('Up and ', 'Up/')
        .replace('Down and ', 'Down/')
      doc.text(locLbl.slice(0, 17), M + 312, y + 10.5)

      const compactRes = formatPitchEvent(p, true)
      const rTxt = [
        compactRes,
        p.ev != null ? `${f1(p.ev)} EV` : null,
        p.bs != null ? `${f1(p.bs)} Bat Spd` : null,
      ].filter(Boolean).join(' · ')
      doc.setFontSize(rTxt.length > 26 ? 6.3 : 6.8)
      if (p.ev != null && p.ev >= 95) { doc.setFont('helvetica', 'bold'); doc.setTextColor(...ACCENT) }
      else if (isWhiff(p.desc)) { doc.setFont('helvetica', 'bold'); doc.setTextColor(...BLUE) }
      else { doc.setTextColor(...INK) }
      doc.text(rTxt.slice(0, 38), M + 408, y + 10.5)

      y += 15.5
    }
  }
}

/* ------------------------------------------------------------------ Full Season Apple Dossier Chapters 1-5 */
function renderSeasonDeepSections(
  doc: jsPDF,
  pitcherName: string,
  data: PitcherSequenceData,
  ctx: LinkCtx,
) {
  ctx.chapterPages.cover = doc.getNumberOfPages()
  const ps = data.pitches
  const pName = (c: string) => data.pitchNames[c] ?? pitchLabel(c)
  const prof = data.profile
  const allA = aggPitches(ps)
  const fp = ps.filter(p => p.b === 0 && p.k === 0)
  const fpStrPct = fp.length ? fp.filter(p => isStrike(p.desc)).length / fp.length : null
  const hcA = aggPitches(ps.filter(p => HITTER_COUNTS.has(`${p.b}-${p.k}`)))
  const rispA = aggPitches(ps.filter(p => (p.ob & 6) !== 0))
  const twoKA = aggPitches(ps.filter(p => p.k === 2))

  // Precompute Setup Effect & Pitch+Location Transitions
  const offMap = new Map<string, SeqPitchRow[]>()
  for (let i = 1; i < ps.length; i++) {
    const prev = ps[i - 1], curr = ps[i]
    if (prev.g !== curr.g || prev.a !== curr.a || curr.n !== prev.n + 1) continue
    let a = offMap.get(prev.t)
    if (!a) { a = []; offMap.set(prev.t, a) }
    a.push(curr)
  }
  const offRows = [...offMap.entries()]
    .map(([code, arr]) => ({ code, ...aggPitches(arr) }))
    .filter(r => r.n >= 10)
    .sort((a, b) => (a.xwoba ?? 9) - (b.xwoba ?? 9))
  const bestSetup = offRows[0] ?? null
  const allLocPairs = buildPitchLocPairs(ps, data.throws)
  const bestLocPair = allLocPairs
    .filter(r => r.n >= 10 && r.xwoba != null && r.den >= 4)
    .sort((a, b) => (a.xwoba ?? 9) - (b.xwoba ?? 9))[0] ?? null

  // ========================================================================= FRONT COVER (PAGE 1): APPLE PUBLICATION COVER
  let y = M + 8
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.6); doc.setTextColor(...ACCENT)
  doc.text('X9LAB BASEBALL ANALYTICS  ·  MLB PITCHER SCOUTING DOSSIER', M, y)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(...MUTE)
  doc.text(`${data.season} REGULAR SEASON  ·  THROUGH ${data.through}`, M + CW, y, { align: 'right' })

  doc.setDrawColor(...LINE); doc.setLineWidth(0.5); doc.line(M, y + 10, M + CW, y + 10)

  doc.setFont('helvetica', 'bold'); doc.setFontSize(40); doc.setTextColor(...INK)
  doc.text(pitcherName, M, y + 60)

  doc.setFont('helvetica', 'normal'); doc.setFontSize(11.0); doc.setTextColor(...MUTE)
  const startsN = (data.handoffs ?? []).filter(a => a.isStart).length
  const reliefN = (data.handoffs ?? []).filter(a => !a.isStart).length
  const gamesTag =
    startsN && reliefN
      ? `${data.games.length} Games (${startsN} GS, ${reliefN} Relief)`
      : startsN
        ? `${data.games.length} Starts`
        : reliefN
          ? `${data.games.length} Relief Outings`
          : `${data.games.length} Games`
  const bioLine = [
    data.throws === 'L' ? 'Left-Handed Pitcher' : 'Right-Handed Pitcher',
    gamesTag,
    prof?.ip != null ? `${f1(prof.ip)} IP` : null,
    `${ps.length.toLocaleString('en-US')} Tracked Pitches`,
    `${data.arsenal.length}-Pitch Mix`,
  ].filter(Boolean).join('  ·  ')
  doc.text(bioLine, M, y + 82)
  y += 108

  // 2x3 Floating Apple Cover KPI Grid (ERA/xERA, Slash/OPS, wOBA/xwOBA, K/BB, Whiff/CSW, Contact Quality)
  const kPctVal = prof?.kPct ?? allA.kPct
  const bbPctVal = prof?.bbPct ?? allA.bbPct
  const kMinusBb = kPctVal != null && bbPctVal != null ? kPctVal - bbPctVal : null
  const xwGap = allA.woba != null && allA.xwoba != null ? allA.woba - allA.xwoba : null
  const coverMetrics: { label: string; value: string; sub: string; tone?: 'accent' | 'blue' | 'ink' }[][] = [
    [
      {
        label: prof?.era != null ? 'ERA / xERA / FIP' : 'xwOBA Against',
        value: prof?.era != null ? f2(prof.era) : f3(allA.xwoba),
        sub: prof?.xera != null ? `xERA ${f2(prof.xera)} · FIP ${f2(prof.fip)}` : `wOBA ${f3(allA.woba)}`,
      },
      {
        label: 'Slash Against (BA / OBP / SLG)',
        value: `${f3(allA.ba)} / ${f3(allA.obp)} / ${f3(allA.slg)}`,
        sub: `OPS ${f3(allA.ops)} · ISO ${f3(allA.iso)} · ${allA.hr} HR`,
        tone: (allA.slg ?? 0.4) >= 0.44 ? 'accent' : (allA.slg ?? 1) <= 0.34 ? 'blue' : 'ink',
      },
      {
        label: 'wOBA / xwOBA',
        value: `${f3(allA.woba)} / ${f3(prof?.xwoba ?? allA.xwoba)}`,
        sub: `Gap ${xwGap != null ? `${xwGap >= 0 ? '+' : ''}${xwGap.toFixed(3)}` : '-'} · BABIP ${f3(allA.babip)}`,
        tone: (prof?.xwoba ?? allA.xwoba ?? 0.31) <= 0.29 ? 'blue' : (prof?.xwoba ?? allA.xwoba ?? 0) >= 0.35 ? 'accent' : 'ink',
      },
    ],
    [
      {
        label: 'K% / BB%',
        value: `${pc1(kPctVal)} / ${pc1(bbPctVal)}`,
        sub: `K-BB ${pc1(kMinusBb)} · ${allA.ks} K / ${allA.bb} BB`,
        tone: (kMinusBb ?? 0) >= 0.16 ? 'blue' : 'ink',
      },
      {
        label: 'Whiff / CSW / Zone',
        value: pc1(prof?.whiff ?? allA.whiffPct),
        sub: `CSW ${pc(allA.cswPct)} · Zone ${pc(allA.zonePct)} · 1st-Str ${pc(fpStrPct)}`,
        tone: (prof?.whiff ?? allA.whiffPct ?? 0) >= 0.28 ? 'blue' : 'ink',
      },
      {
        label: 'Contact Quality',
        value: `${f1(allA.avgEv)} EV`,
        sub: `Hard ${pc(prof?.hh ?? allA.hardPct)} · Brl ${pc1(allA.barrelPct)} · GB ${pc(allA.gbPct)}`,
      },
    ],
  ]

  for (const rowItems of coverMetrics) {
    y = drawHeroMetrics(doc, y, rowItems)
    y -= 6
  }
  y += 14

  // Full Editorial Table of Contents Card (Every Chapter Row is a Clickable Jump Link!)
  const repeatCount = buildRepeatHitters(ps).rows.length
  const tocChapters: { num: string; key: PdfChapterKey; title: string; desc: string }[] = [
    { num: '01', key: 'executive', title: 'Executive Profile, MLB Baselines & Game Plan', desc: 'Slash/expected metrics vs MLB average, 4-pillar execution plan & percentiles' },
    { num: '02', key: 'movement', title: 'Arsenal Physics, Movement & MLB Comparison', desc: 'HB vs IVB break profile, 1-sigma plate clusters & pitch specs vs MLB' },
    { num: '03', key: 'counts', title: 'Count Predictability & What Hitters Look For', desc: 'All 12 counts (predictability & attack vs MLB), 17-zone swing maps & Z-Sw% matrix' },
    { num: '04', key: 'situations', title: 'Situations, Innings, Role & Bullpen Handoffs', desc: 'All 8 base states, 0/1/2-out & inning splits, Starter vs Relief & who he handed off to' },
    { num: '05', key: 'pitches', title: `Individual Pitch Dossiers (${data.arsenalShape.filter(a => a.n >= 10).length} Pitches)`, desc: 'Dedicated page per pitch: cluster, 17-zone (xwOBA + Sw%), arm angle & vs MLB' },
    { num: '06', key: 'sequences', title: 'Sequencing Architecture & Pitch + Location', desc: 'Setup effectiveness, 2- & 3-pitch chains, plane-shift impact & location contrasts' },
    ...(repeatCount > 0
      ? [{ num: '07', key: 'hitters' as PdfChapterKey, title: `Repeat Matchups & Hitter Adjustments (${repeatCount} Hitters)`, desc: 'Hitter-by-hitter 1st meeting vs rematch mix, Z-Sw% & xwOBA adjustments' }]
      : []),
    { num: repeatCount > 0 ? '08' : '07', key: 'trends', title: 'Monthly Trajectory & Linked Outing Index', desc: 'Month-by-month splits & clickable game-by-game verification index' },
    ...(ctx.hasGameSections
      ? [{ num: repeatCount > 0 ? '09' : '08', key: 'games' as PdfChapterKey, title: `Individual Game Dossiers (${data.games.length} Games)`, desc: '4-section report, outs & score leverage, per-pitch cards & pitch log with mini zones' }]
      : []),
  ]

  const rowH = tocChapters.length >= 9 ? 25.5 : 27.5
  const tocCardH = 28 + tocChapters.length * rowH + 6
  doc.setFillColor(...SURFACE)
  doc.roundedRect(M, y, CW, tocCardH, 12, 12, 'F')

  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...ACCENT)
  doc.text('TABLE OF CONTENTS  ·  CLICK ANY CHAPTER TO JUMP', M + 18, y + 17)

  let ty = y + 27
  tocChapters.forEach((ch, ci) => {
    if (ci > 0) {
      doc.setDrawColor(...LINE); doc.setLineWidth(0.4); doc.line(M + 18, ty, M + CW - 18, ty)
    }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.8); doc.setTextColor(...ACCENT)
    doc.text(ch.num, M + 18, ty + 11.2)

    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.0); doc.setTextColor(...INK)
    doc.text(ch.title, M + 40, ty + 11.2)

    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(...MUTE)
    doc.text(ch.desc, M + 40, ty + 20.8)

    addChapterLink(doc, ctx, M + 14, ty + 1.0, CW - 28, rowH - 2, ch.key, {
      x: M + CW - 18,
      y: ty + 13.0,
      align: 'right',
      prefix: 'p. ',
    })
    ty += rowH
  })

  // GM-Office Abbreviations & Scouting Metrics Key right beneath Table of Contents
  drawAbbreviationKeyCard(doc, y + tocCardH + 10, data.arsenal.map(a => a.t), data.pitchNames)

  // Cover Edition Colophon
  doc.setDrawColor(...LINE); doc.setLineWidth(0.4); doc.line(M, PAGE_H - 48, M + CW, PAGE_H - 48)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor(...MUTE)
  doc.text(
    `Prepared by x9Lab Pro  ·  ${ctx.hasGameSections ? `Complete Dossier (${data.games.length} Games Included)` : 'Executive Dossier'}  ·  Source: MLB Statcast & Hawk-Eye`,
    M,
    PAGE_H - 33,
  )
  doc.text('Interactive PDF · Verification links embedded', M + CW, PAGE_H - 33, { align: 'right' })

  // ========================================================================= CHAPTER 01 (PAGE 2): EXECUTIVE PROFILE & SLASH BENCHMARKS
  doc.addPage()
  ctx.chapterPages.executive = doc.getNumberOfPages()
  y = drawChapterHeader(
    doc,
    `Chapter 01  ·  ${pitcherName}  ·  Executive Profile`,
    'Slash-Line, Expected Metrics & Percentiles',
    'Complete season production, contact quality, plate discipline, analytical readout, and MLB percentile rankings.',
  )

  // Table 1A: Slash & Plate Discipline (anchored against 2026 MLB LHP/RHP baseline)
  const lgAll = data.league?.overall
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10.0); doc.setTextColor(...INK)
  doc.text('Season Slash & Plate Discipline vs MLB Baseline', M, y + 6)
  y = drawSpecHeader(doc, M, y + 12, CW, [
    { label: 'Line', x: M + 2 },
    { label: 'PA', x: M + 84, align: 'right' },
    { label: 'AB', x: M + 114, align: 'right' },
    { label: 'H', x: M + 140, align: 'right' },
    { label: 'HR', x: M + 164, align: 'right' },
    { label: 'BA', x: M + 198, align: 'right' },
    { label: 'OBP', x: M + 234, align: 'right' },
    { label: 'SLG', x: M + 270, align: 'right' },
    { label: 'OPS', x: M + 308, align: 'right' },
    { label: 'wOBA', x: M + 348, align: 'right' },
    { label: 'xwOBA', x: M + 390, align: 'right' },
    { label: 'K%', x: M + 436, align: 'right' },
    { label: 'BB%', x: M + 478, align: 'right' },
    { label: 'K-BB%', x: M + CW - 2, align: 'right' },
  ])
  doc.setFillColor(...WASH); doc.rect(M, y, CW, 17, 'F')
  doc.setDrawColor(...LINE); doc.line(M, y + 17, M + CW, y + 17)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.8); doc.setTextColor(...INK)
  doc.text(pitcherName.split(' ').slice(-1)[0] ?? 'Pitcher', M + 2, y + 11.4)
  doc.text(String(allA.pa), M + 84, y + 11.4, { align: 'right' })
  doc.text(String(allA.ab), M + 114, y + 11.4, { align: 'right' })
  doc.text(String(allA.hits), M + 140, y + 11.4, { align: 'right' })
  doc.text(String(allA.hr), M + 164, y + 11.4, { align: 'right' })
  doc.text(f3(allA.ba), M + 198, y + 11.4, { align: 'right' })
  doc.text(f3(allA.obp), M + 234, y + 11.4, { align: 'right' })
  doc.text(f3(allA.slg), M + 270, y + 11.4, { align: 'right' })
  doc.text(f3(allA.ops), M + 308, y + 11.4, { align: 'right' })
  doc.text(f3(allA.woba), M + 348, y + 11.4, { align: 'right' })
  doc.setTextColor(...((prof?.xwoba ?? allA.xwoba ?? 0.31) <= 0.29 ? BLUE : (prof?.xwoba ?? allA.xwoba ?? 0) >= 0.35 ? ACCENT : INK))
  doc.text(f3(prof?.xwoba ?? allA.xwoba), M + 390, y + 11.4, { align: 'right' })
  doc.setTextColor(...INK)
  doc.text(pc1(kPctVal), M + 436, y + 11.4, { align: 'right' })
  doc.text(pc1(bbPctVal), M + 478, y + 11.4, { align: 'right' })
  doc.text(pc1(kMinusBb), M + CW - 2, y + 11.4, { align: 'right' })
  y += 17

  if (lgAll) {
    doc.setDrawColor(...LINE); doc.line(M, y + 15, M + CW, y + 15)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor(...MUTE)
    doc.text(`${data.season} MLB ${data.throws}HP`, M + 2, y + 10.4)
    doc.text('-', M + 84, y + 10.4, { align: 'right' })
    doc.text('-', M + 114, y + 10.4, { align: 'right' })
    doc.text('-', M + 140, y + 10.4, { align: 'right' })
    doc.text('-', M + 164, y + 10.4, { align: 'right' })
    doc.text(f3(lgAll.ba), M + 198, y + 10.4, { align: 'right' })
    doc.text('-', M + 234, y + 10.4, { align: 'right' })
    doc.text(f3(lgAll.slg), M + 270, y + 10.4, { align: 'right' })
    doc.text('-', M + 308, y + 10.4, { align: 'right' })
    doc.text(f3(lgAll.woba), M + 348, y + 10.4, { align: 'right' })
    doc.text(f3(lgAll.xwoba), M + 390, y + 10.4, { align: 'right' })
    doc.text('-', M + 436, y + 10.4, { align: 'right' })
    doc.text('-', M + 478, y + 10.4, { align: 'right' })
    doc.text('-', M + CW - 2, y + 10.4, { align: 'right' })
    y += 15
  }
  y += 16

  // Table 1B: Batted Ball, Plate Discipline & Command vs MLB Baseline
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10.0); doc.setTextColor(...INK)
  doc.text('Batted-Ball Profile & Plate Discipline vs MLB Baseline', M, y + 6)
  y = drawSpecHeader(doc, M, y + 12, CW, [
    { label: 'Line', x: M + 2 },
    { label: 'Avg EV', x: M + 96, align: 'right' },
    { label: 'Hard%', x: M + 138, align: 'right' },
    { label: 'Barrel%', x: M + 180, align: 'right' },
    { label: 'GB%', x: M + 216, align: 'right' },
    { label: 'Zone%', x: M + 256, align: 'right' },
    { label: 'Sw%', x: M + 294, align: 'right' },
    { label: 'Z-Sw%', x: M + 336, align: 'right' },
    { label: 'Chase%', x: M + 380, align: 'right' },
    { label: 'Whiff%', x: M + 426, align: 'right' },
    { label: 'CSW%', x: M + 472, align: 'right' },
    { label: 'Bat Spd', x: M + CW - 2, align: 'right' },
  ])
  doc.setFillColor(...WASH); doc.rect(M, y, CW, 17, 'F')
  doc.setDrawColor(...LINE); doc.line(M, y + 17, M + CW, y + 17)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.8); doc.setTextColor(...INK)
  doc.text(pitcherName.split(' ').slice(-1)[0] ?? 'Pitcher', M + 2, y + 11.4)
  doc.text(f1(allA.avgEv), M + 96, y + 11.4, { align: 'right' })
  doc.text(pc1(prof?.hh ?? allA.hardPct), M + 138, y + 11.4, { align: 'right' })
  doc.text(pc1(allA.barrelPct), M + 180, y + 11.4, { align: 'right' })
  doc.text(pc(allA.gbPct), M + 216, y + 11.4, { align: 'right' })
  doc.text(pc(allA.zonePct), M + 256, y + 11.4, { align: 'right' })
  doc.text(pc(allA.swingPct), M + 294, y + 11.4, { align: 'right' })
  doc.text(pc(allA.zSwPct), M + 336, y + 11.4, { align: 'right' })
  doc.text(pc(allA.oSwPct), M + 380, y + 11.4, { align: 'right' })
  doc.text(pc1(prof?.whiff ?? allA.whiffPct), M + 426, y + 11.4, { align: 'right' })
  doc.text(pc(allA.cswPct), M + 472, y + 11.4, { align: 'right' })
  doc.text(f1(allA.batSpeed), M + CW - 2, y + 11.4, { align: 'right' })
  y += 17

  if (lgAll) {
    doc.setDrawColor(...LINE); doc.line(M, y + 15, M + CW, y + 15)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor(...MUTE)
    doc.text(`${data.season} MLB ${data.throws}HP`, M + 2, y + 10.4)
    doc.text(f1(lgAll.avgEv), M + 96, y + 10.4, { align: 'right' })
    doc.text(pc1(lgAll.hardPct), M + 138, y + 10.4, { align: 'right' })
    doc.text('-', M + 180, y + 10.4, { align: 'right' })
    doc.text('-', M + 216, y + 10.4, { align: 'right' })
    doc.text(pc(lgAll.zonePct), M + 256, y + 10.4, { align: 'right' })
    doc.text(pc(lgAll.swPct), M + 294, y + 10.4, { align: 'right' })
    doc.text(pc(lgAll.zSwPct), M + 336, y + 10.4, { align: 'right' })
    doc.text(pc(lgAll.oSwPct), M + 380, y + 10.4, { align: 'right' })
    doc.text(pc1(lgAll.whiffPct), M + 426, y + 10.4, { align: 'right' })
    doc.text(pc(lgAll.cswPct), M + 472, y + 10.4, { align: 'right' })
    doc.text('-', M + CW - 2, y + 10.4, { align: 'right' })
    y += 15
  }
  y += 16

  // Data-Driven 4-Pillar Execution Game Plan (derived strictly from pitcher stats vs MLB baselines)
  const stealCandidates = data.arsenalShape
    .map(sh => {
      const sub = aggPitches(ps.filter(p => p.b === 0 && p.k === 0 && p.t === sh.code))
      const lg00 = data.league?.byCountPitch[`0-0|${sh.code}`]
      return { code: sh.code, name: sh.name, zN: sub.zN, zSw: sub.zSwPct, mlbZSw: lg00?.zSwPct ?? null, xw: sub.xwoba }
    })
    .filter(x => x.zN >= 15 && x.zSw != null && (x.mlbZSw == null || x.zSw <= x.mlbZSw - 0.04))
    .sort((a, b) => a.zSw! - b.zSw!)
  const topSteal = stealCandidates[0]
  const secondSteal = stealCandidates[1]

  const spotCandidates = new Map<string, { ck: string; z: Zone17; list: SeqPitchRow[] }>()
  for (const p of ps) {
    const z17 = zoneOf(p.x, p.pz)
    if (!z17 || !INNER.includes(z17 as (typeof INNER)[number])) continue
    const key = `${p.b}-${p.k}|${z17}`
    let rec = spotCandidates.get(key)
    if (!rec) { rec = { ck: `${p.b}-${p.k}`, z: z17, list: [] }; spotCandidates.set(key, rec) }
    rec.list.push(p)
  }
  const worstZoneSpot = [...spotCandidates.values()]
    .map(b => ({ ck: b.ck, zLabel: zoneName(b.z, data.throws, null).replace('Heart of the zone', 'Heart').replace('Middle height, ', 'Mid, '), ...aggPitches(b.list) }))
    .filter(x => x.n >= 8 && x.den >= 3 && (x.xwoba ?? 0) >= 0.40)
    .sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0))[0]

  const predictableCounts = ALL_COUNTS
    .map(ck => ({ ck, ...aggPitches(ps.filter(p => `${p.b}-${p.k}` === ck)) }))
    .filter(c => c.n >= 20 && (c.topShare ?? 0) >= 0.55)
    .sort((a, b) => (b.topShare ?? 0) - (a.topShare ?? 0))
    .slice(0, 3)

  const tto2 = aggPitches(ps.filter(p => p.tto === 2))
  const tto3 = aggPitches(ps.filter(p => (p.tto ?? 0) >= 3))
  const worstLocPair = [...allLocPairs].filter(r => r.n >= 10 && r.den >= 4).sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0))[0]

  const planParas = [
    topSteal
      ? `1. Exploit & Steal Strikes: Steal strike one with ${topSteal.name} in the zone (${pc(topSteal.zSw)} 0-0 Z-Sw% on ${topSteal.zN} in-zone pitches${topSteal.mlbZSw != null ? ` vs ${pc(topSteal.mlbZSw)} MLB ${data.throws}HP` : ''})${secondSteal ? ` and ${secondSteal.name} (${pc(secondSteal.zSw)} vs ${pc(secondSteal.mlbZSw)} MLB)` : ''}.`
      : `1. Exploit & Steal Strikes: First-pitch strike rate is ${pc(fpStrPct)} (${fp.length} PA). Expand early strikes with ${twoKA.topCode ? pName(twoKA.topCode) : 'primary secondary'} to reach two-strike counts (${f3(twoKA.xwoba)} xwOBA).`,
    worstZoneSpot
      ? `2. Protect & Avoid Damage: Eliminate ${worstZoneSpot.ck} ${worstZoneSpot.zLabel} (${f3(worstZoneSpot.xwoba)} xwOBA, ${f3(worstZoneSpot.slg)} SLG, ${pc(worstZoneSpot.swingPct)} swing on ${worstZoneSpot.n}p). Hitter counts allow ${f3(hcA.xwoba)} xwOBA / ${f3(hcA.slg)} SLG; expand off the heart when behind.`
      : `2. Protect & Avoid Damage: Hitter counts produce ${f3(hcA.xwoba)} xwOBA and ${f3(hcA.slg)} SLG (${f1(hcA.avgEv)} EV); avoid middle-middle leakage (${f3(allA.xwoba)} overall xwOBA).`,
    bestLocPair
      ? `3. Sequence & Plane Playbook: Lean into ${pName(bestLocPair.prev)} (${bestLocPair.prevLoc}) > ${pName(bestLocPair.next)} (${bestLocPair.nextLoc}) (${bestLocPair.n}p, ${f3(bestLocPair.xwoba)} xwOBA, ${pc(bestLocPair.whiffPct)} Wh)${bestSetup ? ` and ${pName(bestSetup.code)} setups (${f3(bestSetup.xwoba)} next-pitch xwOBA)` : ''}.${worstLocPair && (worstLocPair.prev !== bestLocPair.prev || worstLocPair.prevLoc !== bestLocPair.prevLoc || worstLocPair.next !== bestLocPair.next || worstLocPair.nextLoc !== bestLocPair.nextLoc) ? ` Cut ${pName(worstLocPair.prev)} (${worstLocPair.prevLoc}) > ${pName(worstLocPair.next)} (${worstLocPair.nextLoc}) (${f3(worstLocPair.xwoba)} xwOBA).` : ''}`
      : `3. Sequence & Plane Playbook: Top setup offering is ${bestSetup ? `${pName(bestSetup.code)} (${f3(bestSetup.xwoba)} next-pitch xwOBA, ${pc(bestSetup.whiffPct)} Wh)` : 'mixed'}.`,
    `4. Predictability & Leverage Guardrail: ${predictableCounts.length ? `Mix secondary looks in ${predictableCounts.map(c => `${c.ck} (${pc(c.topShare)} ${pName(c.topCode!)})`).join(', ')} to prevent hitters from sitting on one shape.` : 'Count pitch mix stays balanced.'}${tto3.n >= 50 && tto3.xwoba != null && tto2.xwoba != null && tto3.xwoba - tto2.xwoba >= 0.05 ? ` Monitor 3rd+ TTO closely (${f3(tto3.xwoba)} xwOBA, ${f3(tto3.slg)} SLG vs ${f3(tto2.xwoba)} 2nd TTO).` : ` RISP execution holds at ${f3(rispA.xwoba)} xwOBA (${rispA.n}p).`}`,
  ]
  y = drawEditorialBrief(doc, y, 'Actionable Game Plan · Data-Driven Priorities', planParas)

  // MLB Percentile Spectrum
  if (prof?.percentiles.length) {
    y += 4
    y = drawPercentileSpectrum(doc, y, prof.percentiles)
  }

  // GM Executive Scout Verdict & Deployment Prescription (3-column scout card)
  if (y + 108 < PAGE_H - 34) {
    y += 8
    const appsAll = data.handoffs ?? []
    const gsApps = appsAll.filter(a => a.isStart)
    const rpApps = appsAll.filter(a => !a.isStart)
    const gsPks = new Set(gsApps.map(a => a.g))
    const rpPks = new Set(rpApps.map(a => a.g))
    const gsA = aggPitches(ps.filter(p => gsPks.has(p.g)))
    const rpA = aggPitches(ps.filter(p => rpPks.has(p.g)))
    const rhA = aggPitches(ps.filter(p => p.s === 'R'))
    const lhA = aggPitches(ps.filter(p => p.s === 'L'))
    const withNxt = appsAll.filter(a => a.nextId != null)
    const cleanOut = withNxt.filter(a => a.nextIr === 0 && (a.nextOutsIn ?? 0) === 0).length
    const leftIrTot = withNxt.reduce((s, a) => s + a.nextIr, 0)
    const leftIrsTot = withNxt.reduce((s, a) => s + a.nextIrs, 0)
    const rpIr = rpApps.reduce((s, a) => s + a.ir, 0)
    const rpIrs = rpApps.reduce((s, a) => s + a.irs, 0)
    const nextCounts = new Map<string, number>()
    for (const a of withNxt) {
      if (a.nextName) nextCounts.set(a.nextName, (nextCounts.get(a.nextName) ?? 0) + 1)
    }
    const topNext = [...nextCounts.entries()].sort((a, b) => b[1] - a[1])[0]

    const roleHead =
      gsApps.length && rpApps.length
        ? `Swingman (${gsApps.length} GS / ${rpApps.length} RP)`
        : gsApps.length
          ? `Rotation Starter (${gsApps.length} GS)`
          : `Bullpen Arm (${rpApps.length} RP)`
    const roleBody =
      gsApps.length && rpApps.length
        ? `Starts: ${f3(gsA.woba)} wO / ${f3(gsA.xwoba)} xw (${f1(gsA.avgVelo)} mph). Relief: ${f3(rpA.woba)} wO / ${f3(rpA.xwoba)} xw (${f1(rpA.avgVelo)} mph, ${rpIrs}/${rpIr} IRS).`
        : `Platoon: vs RHH ${f3(rhA.woba)} wO / ${f3(rhA.xwoba)} xw vs LHH ${f3(lhA.woba)} wO / ${f3(lhA.xwoba)} xw.`

    const hookHead =
      tto3.n >= 50 && tto3.xwoba != null && tto2.xwoba != null && tto3.xwoba - tto2.xwoba >= 0.05
        ? 'Hook Before 3rd TTO (~18 BF)'
        : `RISP ${f3(rispA.woba)} wO / ${f3(rispA.xwoba)} xw`
    const hookBody =
      tto3.n >= 50
        ? `2nd TTO ${f3(tto2.xwoba)} xw -> 3rd+ TTO ${f3(tto3.xwoba)} xw (${f3(tto3.slg)} SLG). RISP holds at ${f3(rispA.xwoba)} xw (${pc(rispA.whiffPct)} Wh).`
        : `Holds runners in scoring position to ${f3(rispA.woba)} wOBA (${f3(rispA.slg)} SLG, ${pc(rispA.whiffPct)} whiff).`

    const handoffHead = withNxt.length
      ? `${cleanOut} Clean / ${withNxt.length - cleanOut} Mid-Inn Exits`
      : 'Full-Game / Relief Closer'
    const handoffBody = withNxt.length
      ? `Left ${leftIrTot} IR (${leftIrsTot} scored). Most frequent relay handoff: ${topNext ? `${topNext[0]} (${topNext[1]}x)` : 'varied bullpen'}. See Ch. 04C.`
      : 'Completed outings without handing off to another reliever.'

    const gCardH = 86
    doc.setFillColor(...SURFACE)
    doc.roundedRect(M, y, CW, gCardH, 9, 9, 'F')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.1); doc.setTextColor(...BLUE)
    doc.text('GM SCOUTING VERDICT  ·  ROLE, HOOK & BULLPEN HANDOFF PRESCRIPTION', M + 12, y + 14)

    const gCols = [
      { k: 'ROLE & STUFF FIT', h: roleHead, b: roleBody },
      { k: 'OPTIMAL HOOK & LEVERAGE', h: hookHead, b: hookBody },
      { k: 'BULLPEN HANDOFF PROFILE', h: handoffHead, b: handoffBody },
    ]
    const gcw = (CW - 24) / 3
    gCols.forEach((gc, gi) => {
      const gx = M + 12 + gi * gcw
      if (gi > 0) { doc.setDrawColor(...LINE); doc.line(gx - 5, y + 22, gx - 5, y + gCardH - 10) }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.1); doc.setTextColor(...MUTE)
      doc.text(gc.k, gx, y + 27)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.9); doc.setTextColor(...INK)
      doc.text(gc.h, gx, y + 38.5)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(...BODY)
      const wrapped = doc.splitTextToSize(gc.b, gcw - 10)
      doc.text(wrapped.slice(0, 4), gx, y + 49)
    })
    y += gCardH
  }

  // ========================================================================= CHAPTER 02 (PAGE 3): SHAPE, CLUSTERS & ARSENAL SPEC SHEET
  doc.addPage()
  ctx.chapterPages.movement = doc.getNumberOfPages()
  y = drawChapterHeader(
    doc,
    `Chapter 02  ·  ${pitcherName}  ·  Arsenal Physics & Geometry`,
    'Movement Profile & Location Clusters',
    'Induced break separation (arm-side positive) paired with 1-sigma catcher-view plate clusters and full pitch slash/expected specs.',
  )

  const figW = (CW - 16) / 2
  const figH = 246
  drawMovementPlot(doc, M, y, figW, figH, data.arsenalShape)
  drawClusterZonePlot(doc, M + figW + 16, y, figW, figH, ps, data.throws, {
    title: 'Pitch Location Clusters',
    subtitle: '1-Sigma rotated ellipses · Catcher-view plate',
    maxDots: 140,
  })
  y += figH + 20

  // Apple Spec-Sheet Arsenal Table (including Z-Sw%, Chase%, Whiff%, SLG, xwOBA & MLB LHP/RHP benchmark)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...INK)
  doc.text(`Arsenal Specification Sheet (vs ${data.season} MLB ${data.throws}HP)`, M, y + 6)
  y = drawSpecHeader(doc, M, y + 13, CW, [
    { label: 'Pitch', x: M + 2 },
    { label: 'Use', x: M + 96, align: 'right' },
    { label: 'Velo', x: M + 126, align: 'right' },
    { label: 'IVB/HB', x: M + 178, align: 'right' },
    { label: 'Zone%', x: M + 214, align: 'right' },
    { label: 'Z-Sw%', x: M + 250, align: 'right' },
    { label: 'Chase%', x: M + 288, align: 'right' },
    { label: 'Wh%', x: M + 322, align: 'right' },
    { label: 'SLG', x: M + 358, align: 'right' },
    { label: 'xwOBA', x: M + 398, align: 'right' },
    { label: 'MLB xw', x: M + 440, align: 'right' },
    { label: 'MLB Z-Sw', x: M + 492, align: 'right' },
    { label: 'EV', x: M + CW - 2, align: 'right' },
  ])

  const byType = new Map<string, SeqPitchRow[]>()
  for (const p of ps) {
    let a = byType.get(p.t)
    if (!a) { a = []; byType.set(p.t, a) }
    a.push(p)
  }
  data.arsenalShape.forEach((sh, ri) => {
    const s = aggPitches(byType.get(sh.code) ?? [])
    const lgP = data.league?.byPitch[sh.code]
    const share = ps.length ? sh.n / ps.length : 0
    if (ri % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, 19, 'F') }
    doc.setDrawColor(...LINE); doc.line(M, y + 19, M + CW, y + 19)

    drawPitchDot(doc, M + 5, y + 9.5, sh.code, 2.8)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.6); doc.setTextColor(...INK)
    doc.text(shortPitchName(sh.code, data.pitchNames), M + 13, y + 11.8)

    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.1); doc.setTextColor(...BODY)
    doc.text(pc(share), M + 96, y + 11.8, { align: 'right' })
    doc.text(f1(sh.avgVelo), M + 126, y + 11.8, { align: 'right' })
    doc.text(sh.ivb != null && sh.hb != null ? `${f1(sh.ivb)}/${f1(sh.hb)}` : '-', M + 178, y + 11.8, { align: 'right' })
    doc.text(pc(s.zonePct), M + 214, y + 11.8, { align: 'right' })
    const zCol = lgP && s.zSwPct != null && lgP.zSwPct != null && s.zSwPct <= lgP.zSwPct - 0.06 ? BLUE : lgP && s.zSwPct != null && lgP.zSwPct != null && s.zSwPct >= lgP.zSwPct + 0.06 ? ACCENT : BODY
    doc.setTextColor(...zCol)
    doc.text(pc(s.zSwPct), M + 250, y + 11.8, { align: 'right' })
    doc.setTextColor(...BODY)
    doc.text(pc(s.oSwPct), M + 288, y + 11.8, { align: 'right' })
    doc.text(pc(s.whiffPct), M + 322, y + 11.8, { align: 'right' })
    doc.text(f3(s.slg), M + 358, y + 11.8, { align: 'right' })
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...(s.xwoba != null && s.xwoba >= 0.37 ? ACCENT : s.xwoba != null && s.xwoba <= 0.27 ? BLUE : INK))
    doc.text(f3(s.xwoba), M + 398, y + 11.8, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTE)
    doc.text(f3(lgP?.xwoba ?? null), M + 440, y + 11.8, { align: 'right' })
    doc.text(pc(lgP?.zSwPct ?? null), M + 492, y + 11.8, { align: 'right' })
    doc.setTextColor(...BODY)
    doc.text(f1(s.avgEv), M + CW - 2, y + 11.8, { align: 'right' })
    y += 19
  })

  // Release Mechanics Strip at bottom of Chapter 02
  const primaryShape = data.arsenalShape[0]
  if (primaryShape && y + 54 < PAGE_H - 36) {
    y += 18
    doc.setFillColor(...SURFACE)
    doc.roundedRect(M, y, CW, 46, 8, 8, 'F')
    const relItems = [
      { l: 'RELEASE HEIGHT', v: primaryShape.relZ != null ? `${f1(primaryShape.relZ)} ft` : '-' },
      { l: 'RELEASE SIDE', v: primaryShape.relX != null ? `${f1(primaryShape.relX)} ft` : '-' },
      { l: 'EXTENSION', v: primaryShape.ext != null ? `${f1(primaryShape.ext)} ft` : '-' },
      { l: 'ARM ANGLE', v: primaryShape.armAngle != null ? `${f1(primaryShape.armAngle)}°` : '-' },
    ]
    const rw4 = CW / 4
    relItems.forEach((ri, idx) => {
      const rx4 = M + idx * rw4 + 14
      if (idx > 0) { doc.setDrawColor(...LINE); doc.line(M + idx * rw4, y + 10, M + idx * rw4, y + 36) }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.4); doc.setTextColor(...MUTE)
      doc.text(ri.l, rx4, y + 16)
      doc.setFontSize(12); doc.setTextColor(...INK)
      doc.text(ri.v, rx4, y + 34)
    })
  }

  // ========================================================================= CHAPTER 03A (PAGE 4): COUNTS, PREDICTABILITY & MLB BASELINES
  doc.addPage()
  ctx.chapterPages.counts = doc.getNumberOfPages()
  y = drawChapterHeader(
    doc,
    `Chapter 03A  ·  ${pitcherName}  ·  Count Matrix & Predictability`,
    'Counts, Predictability & MLB Baselines',
    `All 12 counts anchored to ${data.season} MLB ${data.throws}HP swing/xwOBA baselines, with independent pitch-mix predictability and hitter attack reads.`,
  )
  y = drawPitchKeyStrip(doc, y, data.arsenal.map(a => a.t), data.pitchNames)

  // All 12 Counts Spec Table (real MLB LHP/RHP baselines + Z-Sw% + independent Predictability & Attack)
  y = drawSpecHeader(doc, M, y, CW, [
    { label: 'Count', x: M + 2 },
    { label: 'P', x: M + 42, align: 'right' },
    { label: 'Mix', x: M + 52 },
    { label: 'Top%', x: M + 138, align: 'right' },
    { label: 'Z-Sw%', x: M + 174, align: 'right' },
    { label: 'vsMLB', x: M + 206, align: 'right' },
    { label: 'Wh%', x: M + 238, align: 'right' },
    { label: 'SLG', x: M + 274, align: 'right' },
    { label: 'xwOBA', x: M + 314, align: 'right' },
    { label: 'MLB xw', x: M + 354, align: 'right' },
    { label: 'EV', x: M + 386, align: 'right' },
    { label: 'Predictability', x: M + 462, align: 'right' },
    { label: 'Attack', x: M + CW - 2, align: 'right' },
  ])

  ALL_COUNTS.forEach((ck, i) => {
    const s = aggPitches(ps.filter(p => `${p.b}-${p.k}` === ck))
    const mlbSlice = data.league?.byCount[ck]
    const fallbackSw = MLB_SWING_BY_COUNT[ck] ?? 0.46
    const zDiff = s.zSwPct != null && mlbSlice?.zSwPct != null ? Math.round((s.zSwPct - mlbSlice.zSwPct) * 100) : null
    const swDiff = zDiff ?? (s.swingPct != null ? Math.round((s.swingPct - (mlbSlice?.swPct ?? fallbackSw)) * 100) : null)
    const pred = classifyPredictability(s.topShare, s.n)
    const atk = classifyAttack(s, mlbSlice, fallbackSw)

    if (i % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, 15.5, 'F') }
    doc.setDrawColor(...LINE); doc.line(M, y + 15.5, M + CW, y + 15.5)

    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.3); doc.setTextColor(...INK)
    doc.text(ck, M + 2, y + 10.5)
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(String(s.n), M + 42, y + 10.5, { align: 'right' })

    if (s.n > 0) {
      let mx = M + 52
      for (const [code, cnt] of s.sorted.slice(0, 4)) {
        const segW = (cnt / s.n) * 44
        doc.setFillColor(...hexToRgb(pitchColor(code)))
        doc.rect(mx, y + 6.2, Math.max(1.5, segW), 4.5, 'F')
        mx += segW
      }
      doc.setFontSize(6.5); doc.setTextColor(...MUTE)
      doc.text(s.topCode ?? '', M + 99, y + 10.4)
    }

    doc.setFontSize(7.1); doc.setTextColor(...(pred === 'Predictable' ? ACCENT : BODY))
    doc.text(pc(s.topShare), M + 138, y + 10.5, { align: 'right' })
    doc.setTextColor(...BODY)
    doc.text(pc(s.zSwPct), M + 174, y + 10.5, { align: 'right' })
    doc.setTextColor(...(swDiff != null && swDiff >= 6 ? ACCENT : swDiff != null && swDiff <= -6 ? BLUE : MUTE))
    doc.text(swDiff == null ? '-' : `${swDiff >= 0 ? '+' : ''}${swDiff}`, M + 206, y + 10.5, { align: 'right' })
    doc.setTextColor(...BODY)
    doc.text(pc(s.whiffPct), M + 238, y + 10.5, { align: 'right' })
    doc.text(f3(s.slg), M + 274, y + 10.5, { align: 'right' })
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...(s.xwoba != null && s.den >= 5 && s.xwoba >= (mlbSlice?.xwoba ?? 0.315) + 0.055 ? ACCENT : s.xwoba != null && s.den >= 5 && s.xwoba <= (mlbSlice?.xwoba ?? 0.315) - 0.055 ? BLUE : INK))
    doc.text(f3(s.xwoba), M + 314, y + 10.5, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTE)
    doc.text(f3(mlbSlice?.xwoba ?? null), M + 354, y + 10.5, { align: 'right' })
    doc.setTextColor(...BODY)
    doc.text(f1(s.avgEv), M + 386, y + 10.5, { align: 'right' })

    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.7)
    doc.setTextColor(...(pred === 'Predictable' ? ACCENT : pred === 'Heavy Lean' ? INK : MUTE))
    doc.text(pred, M + 462, y + 10.5, { align: 'right' })

    doc.setTextColor(...(atk === 'Ambushed' ? ACCENT : atk === 'Passive' || atk === 'Controlled' ? BLUE : MUTE))
    doc.text(atk, M + CW - 2, y + 10.5, { align: 'right' })
    y += 15.5
  })
  y += 14

  // Exact Count x Zone Hotspots (soft alabaster pills)
  const spotMap = new Map<string, { ck: string; z: Zone17; list: SeqPitchRow[] }>()
  for (const p of ps) {
    const z17 = zoneOf(p.x, p.pz)
    if (!z17 || !INNER.includes(z17 as (typeof INNER)[number])) continue
    const ck = `${p.b}-${p.k}`
    const k = `${ck}|${z17}`
    let rec = spotMap.get(k)
    if (!rec) { rec = { ck, z: z17, list: [] }; spotMap.set(k, rec) }
    rec.list.push(p)
  }
  const topSpots = [...spotMap.values()]
    .map(b => {
      const rep = [...b.list].sort((a, c) => (c.ev ?? 0) - (a.ev ?? 0))[0] ?? null
      return {
        ck: b.ck,
        zLabel: zoneName(b.z, data.throws, null)
          .replace('Heart of the zone', 'Heart')
          .replace('Middle height, ', 'Mid, ')
          .replace('glove side', 'glove')
          .replace('arm side', 'arm'),
        sampleGamePk: rep ? rep.g : null,
        ...aggPitches(b.list),
      }
    })
    .filter(x => x.n >= 8 && x.swings >= 5 && x.den >= 3 && (x.xwoba ?? 0) >= 0.365)
    .sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0))
    .slice(0, 4)

  if (topSpots.length) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...ACCENT)
    doc.text('HIGHEST-DAMAGE COUNT x ZONE SPOTS (SEASON AGGREGATE)', M, y + 6)
    y += 11
    const chipW = (CW - (topSpots.length - 1) * 8) / topSpots.length
    topSpots.forEach((sp, si) => {
      const cx = M + si * (chipW + 8)
      doc.setFillColor(...SURFACE)
      doc.roundedRect(cx, y, chipW, 44, 7, 7, 'F')
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.7); doc.setTextColor(...INK)
      doc.text(`${sp.ck} · ${sp.zLabel}`, cx + 8, y + 13)
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.9); doc.setTextColor(...ACCENT)
      doc.text(`xw ${f3(sp.xwoba)} · SLG ${f3(sp.slg)}`, cx + 8, y + 25)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.4); doc.setTextColor(...MUTE)
      const smallTag = sp.n < 15 ? ' · small n' : ''
      doc.text(`${pc(sp.swingPct)} swing · ${sp.n}p${smallTag}`, cx + 8, y + 36)
    })
    y += 56
  }

  // Counts x Base Situations Matrix
  y = drawCountBaseMatrix(doc, M, y, CW, ps)

  // ========================================================================= CHAPTER 03B: WHAT HITTERS SWING AT & LOOK FOR
  renderCountPitchAttackPage(doc, pitcherName, data, ctx)

  // ========================================================================= CHAPTER 04A: ALL 8 BASE STATES, PLATOON, TTO & INNINGS
  renderSituationalBreakdownPage(doc, pitcherName, data, ctx)

  // ========================================================================= CHAPTER 04B: OUTS, BASE x OUTS & SCORE MARGIN LEVERAGE
  renderOutsScoreLeveragePage(doc, pitcherName, data, ctx)

  // ========================================================================= CHAPTER 04C: ROLE SPLITS (STARTER VS RELIEF) & BULLPEN HANDOFFS
  renderRoleAndHandoffPage(doc, pitcherName, data, ctx)

  // ========================================================================= CHAPTER 05: DEDICATED FULL PAGE PER PITCH
  renderSeasonPitchDossiers(doc, pitcherName, data, ctx, allLocPairs)

  // ========================================================================= CHAPTER 06A: PITCH-TO-PITCH SEQUENCING ARCHITECTURE
  renderSequencesSection(doc, pitcherName, `${data.season} Season`, ps, data.throws, data.pitchNames, ctx, false)

  // ========================================================================= CHAPTER 06B: PITCH + LOCATION TRANSITIONS & PLANE SHIFTS
  renderPitchLocationTransitionsPage(doc, pitcherName, data, ctx, allLocPairs)

  // ========================================================================= CHAPTER 07: REPEAT MATCHUPS & HITTER-BY-HITTER ADJUSTMENTS
  renderRepeatHittersChapter(doc, pitcherName, data, ctx)

  // ========================================================================= CHAPTER 08: MONTHLY TREND & INTERACTIVE OUTING INDEX
  doc.addPage()
  ctx.chapterPages.trends = doc.getNumberOfPages()
  y = drawChapterHeader(
    doc,
    `Chapter ${repeatCount > 0 ? '08' : '07'}  ·  ${pitcherName}  ·  Season Trajectory`,
    'Monthly Trends & Linked Outing Index',
    'Month-by-month slash and expected splits paired with clickable game verification links.',
  )

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct']
  const byMonth = new Map<string, SeqPitchRow[]>()
  for (const p of ps) {
    const ym = p.d.slice(0, 7)
    let a = byMonth.get(ym)
    if (!a) { a = []; byMonth.set(ym, a) }
    a.push(p)
  }
  const monthEntries = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0]))

  doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...INK)
  doc.text('Month-by-Month Production & Sequencing', M, y + 6)
  y = drawSpecHeader(doc, M, y + 12, CW, [
    { label: 'Month', x: M + 2 },
    { label: 'G', x: M + 68, align: 'right' },
    { label: 'P', x: M + 102, align: 'right' },
    { label: 'Top Pitch', x: M + 114 },
    { label: '1st Str%', x: M + 216, align: 'right' },
    { label: 'BA', x: M + 258, align: 'right' },
    { label: 'SLG', x: M + 300, align: 'right' },
    { label: 'wOBA', x: M + 344, align: 'right' },
    { label: 'xwOBA', x: M + 390, align: 'right' },
    { label: 'RISP xw', x: M + 436, align: 'right' },
    { label: 'Wh%', x: M + 478, align: 'right' },
    { label: 'EV', x: M + CW - 2, align: 'right' },
  ])
  monthEntries.forEach(([ym, mps], mi) => {
    const mLabel = `${MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym} ${ym.slice(0, 4)}`
    const gCnt = new Set(mps.map(p => p.g)).size
    const mAll = aggPitches(mps)
    const mFp = mps.filter(p => p.b === 0 && p.k === 0)
    const mFpStr = mFp.length ? mFp.filter(p => isStrike(p.desc)).length / mFp.length : null
    const mRisp = aggPitches(mps.filter(p => (p.ob & 6) !== 0))

    if (mi % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, 15, 'F') }
    doc.setDrawColor(...LINE); doc.line(M, y + 15, M + CW, y + 15)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.4); doc.setTextColor(...INK)
    doc.text(mLabel, M + 2, y + 10)
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(String(gCnt), M + 68, y + 10, { align: 'right' })
    doc.text(String(mps.length), M + 102, y + 10, { align: 'right' })
    doc.text(mAll.topCode ? `${mAll.topCode} (${pc(mAll.topShare)})` : '-', M + 114, y + 10)
    doc.text(pc(mFpStr), M + 216, y + 10, { align: 'right' })
    doc.text(f3(mAll.ba), M + 258, y + 10, { align: 'right' })
    doc.text(f3(mAll.slg), M + 300, y + 10, { align: 'right' })
    doc.text(f3(mAll.woba), M + 344, y + 10, { align: 'right' })
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK)
    doc.text(f3(mAll.xwoba), M + 390, y + 10, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    doc.text(f3(mRisp.xwoba), M + 436, y + 10, { align: 'right' })
    doc.text(pc(mAll.whiffPct), M + 478, y + 10, { align: 'right' })
    doc.text(f1(mAll.avgEv), M + CW - 2, y + 10, { align: 'right' })
    y += 15
  })
  y += 20

  // Outing Index with clickable Internal Jump + MLB Gameday Verification Links
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...INK)
  doc.text(`Game-by-Game Outing Index (${data.games.length} Games · Click Row or MLB Link to Verify)`, M, y + 6)
  y += 12

  const indexCols = ctx.hasGameSections
    ? [
        { label: 'Date & Opp', x: M + 2 },
        { label: 'Line', x: M + 118 },
        { label: 'P', x: M + 226, align: 'right' as const },
        { label: '1st Str%', x: M + 266, align: 'right' as const },
        { label: '0-0 Sw%', x: M + 306, align: 'right' as const },
        { label: 'Hit-Ct xw', x: M + 350, align: 'right' as const },
        { label: 'RISP xw', x: M + 392, align: 'right' as const },
        { label: 'Wh%', x: M + 424, align: 'right' as const },
        { label: 'Report', x: M + 474, align: 'right' as const },
        { label: 'Verify', x: M + CW - 2, align: 'right' as const },
      ]
    : [
        { label: 'Date & Opp', x: M + 2 },
        { label: 'Line', x: M + 124 },
        { label: 'P', x: M + 236, align: 'right' as const },
        { label: '1st Str%', x: M + 278, align: 'right' as const },
        { label: '0-0 Sw%', x: M + 320, align: 'right' as const },
        { label: 'Hit-Ct xw', x: M + 366, align: 'right' as const },
        { label: 'RISP xw', x: M + 410, align: 'right' as const },
        { label: 'Wh%', x: M + 448, align: 'right' as const },
        { label: 'Verify', x: M + CW - 2, align: 'right' as const },
      ]
  const drawIndexHeader = () => { y = drawSpecHeader(doc, M, y, CW, indexCols) }
  drawIndexHeader()

  const byGame = new Map<number, SeqPitchRow[]>()
  for (const p of ps) {
    let a = byGame.get(p.g)
    if (!a) { a = []; byGame.set(p.g, a) }
    a.push(p)
  }

  for (let idx = 0; idx < data.games.length; idx++) {
    if (y + 15 > PAGE_H - 42) {
      doc.addPage()
      y = M + 6
      drawIndexHeader()
    }
    const g = data.games[idx]
    const gps = byGame.get(g.g) ?? []
    const gAll = aggPitches(gps)
    const gFp = gps.filter(p => p.b === 0 && p.k === 0)
    const gFpStr = gFp.length ? gFp.filter(p => isStrike(p.desc)).length / gFp.length : null
    const gFpSw = gFp.length ? gFp.filter(p => isSwing(p.desc)).length / gFp.length : null
    const gHc = aggPitches(gps.filter(p => HITTER_COUNTS.has(`${p.b}-${p.k}`)))
    const gRisp = aggPitches(gps.filter(p => (p.ob & 6) !== 0))

    if (idx % 2 === 1) { doc.setFillColor(...WASH); doc.rect(M, y, CW, 14.5, 'F') }
    doc.setDrawColor(...LINE); doc.line(M, y + 14.5, M + CW, y + 14.5)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.1); doc.setTextColor(...BLUE)
    doc.text(`${g.date} ${g.opp}${g.note ? ` (${g.note})` : ''}`, M + 2, y + 10)
    addGameLink(doc, ctx, M, y + 1, 114, 13, g.g)

    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BODY)
    if (ctx.hasGameSections) {
      doc.text(`${fmtIp(g.outs)} IP · ${g.er ?? '-'} ER · ${g.k ?? '-'}K/${g.bb ?? '-'}BB`, M + 118, y + 10)
      doc.text(String(gps.length), M + 226, y + 10, { align: 'right' })
      doc.text(pc(gFpStr), M + 266, y + 10, { align: 'right' })
      doc.text(pc(gFpSw), M + 306, y + 10, { align: 'right' })
      doc.text(f3(gHc.xwoba), M + 350, y + 10, { align: 'right' })
      doc.text(f3(gRisp.xwoba), M + 392, y + 10, { align: 'right' })
      doc.text(pc(gAll.whiffPct), M + 424, y + 10, { align: 'right' })

      // Report jump badge ("p.14" in Full Dossier)
      addGameLink(doc, ctx, M + 436, y + 1, 42, 13, g.g, {
        x: M + 474,
        y: y + 10,
        align: 'right',
        prefix: 'p.',
      })

      // External MLB Gameday direct verification link on every row
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(...BLUE)
      doc.text('MLB >', M + CW - 2, y + 10, { align: 'right' })
      addUrlLink(doc, ctx, M + CW - 36, y + 1, 36, 13, mlbGamedayUrl(g.g))
    } else {
      doc.text(`${fmtIp(g.outs)} IP · ${g.er ?? '-'} ER · ${g.k ?? '-'}K/${g.bb ?? '-'}BB`, M + 124, y + 10)
      doc.text(String(gps.length), M + 236, y + 10, { align: 'right' })
      doc.text(pc(gFpStr), M + 278, y + 10, { align: 'right' })
      doc.text(pc(gFpSw), M + 320, y + 10, { align: 'right' })
      doc.text(f3(gHc.xwoba), M + 366, y + 10, { align: 'right' })
      doc.text(f3(gRisp.xwoba), M + 410, y + 10, { align: 'right' })
      doc.text(pc(gAll.whiffPct), M + 448, y + 10, { align: 'right' })

      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(...BLUE)
      doc.text('MLB Gameday >', M + CW - 2, y + 10, { align: 'right' })
      addUrlLink(doc, ctx, M + CW - 66, y + 1, 66, 13, mlbGamedayUrl(g.g))
    }
    y += 14.5
  }
}

/* ------------------------------------------------------------------ Minimal Apple Footer */
function stampFooters(
  doc: jsPDF,
  pitcherName: string,
  season: number,
  scopeLabel: string,
  skipCoverPage = false,
) {
  const total = doc.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    if (skipCoverPage && i === 1) continue
    doc.setPage(i)
    doc.setDrawColor(...HAIR)
    doc.setLineWidth(0.4)
    doc.line(M, PAGE_H - 28, M + CW, PAGE_H - 28)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.0)
    doc.setTextColor(...MUTE)
    const scope = scopeLabel.startsWith(String(season)) ? scopeLabel : `${season} ${scopeLabel}`
    doc.text(`x9Lab  ·  ${pitcherName}  ·  ${scope}`, M, PAGE_H - 16)
    doc.text(`${i} / ${total}`, M + CW, PAGE_H - 16, { align: 'right' })
  }
}

/* ------------------------------------------------------------------ Public Exports */

/** 1. Single-Game Complete Dossier (Apple editorial design). */
export async function downloadGameSequencingPdf(
  pitcherName: string,
  data: PitcherSequenceData,
  gamePk: number,
): Promise<void> {
  const box = data.games.find(g => g.g === gamePk)
  if (!box) return
  const gamePitches = data.pitches.filter(p => p.g === gamePk)
  if (!gamePitches.length) return

  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter', compress: true })
  const ctx = createLinkCtx(data.games, true)

  renderFullGameReport(doc, pitcherName, data, box, gamePitches, false, ctx)
  applyDeferredLinks(doc, ctx)
  stampFooters(doc, pitcherName, data.season, `${box.date} ${box.opp} Dossier`)
  doc.save(`${slugify(pitcherName)}-${box.date}-${slugify(box.opp)}-scouting-dossier.pdf`)
}

/** 2. Complete Season Pitcher Dossier (Full MLB Season Report + Every Single Game's Full Details). */
export async function downloadSeasonSequencingPdf(
  pitcherName: string,
  data: PitcherSequenceData,
): Promise<void> {
  if (!data.pitches.length) return
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter', compress: true })
  const ctx = createLinkCtx(data.games, true)

  renderSeasonDeepSections(doc, pitcherName, data, ctx)

  const byGame = new Map<number, SeqPitchRow[]>()
  for (const p of data.pitches) {
    let arr = byGame.get(p.g)
    if (!arr) { arr = []; byGame.set(p.g, arr) }
    arr.push(p)
  }

  for (const g of data.games) {
    const gps = byGame.get(g.g) ?? []
    if (!gps.length) continue
    renderFullGameReport(doc, pitcherName, data, g, gps, true, ctx)
  }

  applyDeferredLinks(doc, ctx)
  stampFooters(doc, pitcherName, data.season, `Complete Pitcher Dossier (${data.games.length} Games)`, true)
  doc.save(`${slugify(pitcherName)}-${data.season}-pitcher-dossier.pdf`)
}

/** 3. Executive Season Summary Dossier (Front Cover + Chapters 01-07: Profile, Movement, Counts, Base States, Pitch Dossiers, Sequences, Pitch + Location & Linked Outing Index). */
export async function downloadSeasonSummaryOnlyPdf(
  pitcherName: string,
  data: PitcherSequenceData,
): Promise<void> {
  if (!data.pitches.length) return
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter', compress: true })
  const ctx = createLinkCtx(data.games, false)

  renderSeasonDeepSections(doc, pitcherName, data, ctx)
  applyDeferredLinks(doc, ctx)
  stampFooters(doc, pitcherName, data.season, 'Executive Pitcher Dossier', true)
  doc.save(`${slugify(pitcherName)}-${data.season}-executive-dossier.pdf`)
}
