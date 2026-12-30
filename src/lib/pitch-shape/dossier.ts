import 'server-only'
// src/lib/pitch-shape/dossier.ts
//
// Server data loader for the Pitch Shape Lab Pitcher Dossier (new Pitching Lab UI/UX).
// Pure structured data, zero pre-formatted prose sentences. Reads Cloud SQL first via getGcpSqlPool()
// alongside existing cached Pitch Shape Lab readers so every number matches the Shape Map and Leaders board.

import { getGcpSqlPool } from '@/lib/gcp-sql'
import { approachAngle } from '@/lib/lab-profile/approach'
import { getSeasonProfile, getStoredPitches, hourly } from '@/lib/lab-profile/data'
import { readStoredCache } from '@/lib/savant-cache'
import { MLB_TEAMS } from '@/lib/teams'
import { teamOf } from '@/lib/milb-shape/teams'
import { LEVELS, LEVEL_SHORT, isMilb, type Level } from '@/lib/milb-shape/levels'
import { latestMilbSeason } from '@/lib/milb-shape/server'
import { latestMlbSeason } from './season'
import { getPitcherReport, type GapParts, type ReportPitch, type ReportSeason } from './report'
import { getPitcherV2, type FatBin, type CountShiftRow, type Luck, type StripCell } from './v2'
import { getPitcherRepertoire, getPitchViewMonths } from './data'
import { getShapeBoard, levelGrid, type Board, type BoardRow } from './results'
import { measuresOf, runsSaved, windowSums, type Measures, type RGrid } from './results-math'
import { labelChange, pitchChanges, separations, usageChanges, type Axis, type MonthRow, type PitchChange, type Separation, type UsageChange } from './changes'
import { translate, type TranslationStatus } from '@/lib/milb-shape/translate'
import { FREE_SANDBOX_TYPES, PITCH_NAMES, type Hand, type PitchViewMonth, type ShapeBin } from './model'
import { BAND_SOLID, binsNear, contact, locSummary, slotBands, veloBands, type Band, type ContactRow, type LocSummary } from '@/components/pitch-shape/dash/dashCharts'
import { compassOf, readAt, type Compass, type Measure, type Read, type Win } from '@/components/pitch-shape/dash/mapData'
import { STATS } from '@/components/pitch-shape/dash/leadersData'
import type { LocationPayload } from './location'
import { getMechanicsEnvelopePool, getPitcherDeepContext, type DeepPitchContext, type EnvelopeArm } from './deep-context'
import { getLineupMatchup, type LineupMatchupPayload } from './matchups'
import { getShapeSituationalBaselines, type ShapeSituationalBundle } from './shape-pool'

export type DossierClub = {
  abbr: string
  id: number | null
  name: string
  slug: string | null
  color: string
  parentName: string | null
  parentAbbr: string | null
}

export type DossierArsenalRow = {
  type: string
  name: string
  pitches: number
  share: number
  velo: number | null
  ivb: number | null
  hb: number | null
  slot: number | null
  ownSaved: number | null
  ownWhiff: number | null
  swings: number
  ivbVsExp: number | null
  hbVsExp: number | null
  rideRunWeighted: number | null
  matchedWeighted: number | null
  locked: boolean
}

export type MetricCell = {
  key: string
  label: string
  value: number | null
  unit: string
  pct: number | null
  league: number | null
  mlbPct?: number | null
  mlbLeague?: number | null
  n?: number | null
  thin?: boolean
}

export type GapMetricRow = {
  key: Measure
  label: string
  own: number | null
  shape: number | null
  league: number | null
  mlbShape: number | null
  rawGap: number | null
  weightedGap: number | null
  R: number | null
  n: number
  shapeN: number
  nLabel: string
  thin: boolean
  lowerBetter: boolean
}

export type CompassDetailCell = {
  dx: number
  dy: number
  hb: number
  ivb: number
  whiff: number | null
  dWhiff: number | null
  saved: number | null
  dSaved: number | null
  xwoba: number | null
  dXwoba: number | null
  woba: number | null
  dWoba: number | null
  swings: number
  rvN: number
  pa: number
}

export type ReleaseSpotData = {
  code: string
  n: number
  x: number
  z: number
  arm: number | null
  ext: number | null
}

export type NearbyUpgrade = {
  dx: number
  dy: number
  hb: number
  ivb: number
  whiff: number | null
  dWhiff: number | null
  saved: number | null
  dSaved: number | null
  xwoba: number | null
  dXwoba: number | null
  woba: number | null
  swings: number
  rvN: number
  /** different pitchers within 5 degrees of his arm angle who throw this shape */
  slotPitchers: number
  exemplars: { id: number; name: string; team: string; velo: number | null; ownSaved: number | null; ownWhiff: number | null }[]
}

export type ShapeCompRow = {
  id: number
  name: string
  team: string
  level: Level
  pitches: number
  velo: number | null
  ivb: number
  hb: number
  slot: number | null
  dVelo: number | null
  dIvb: number
  dHb: number
  dSlot: number | null
  dist: number
  ownWhiff: number | null
  ownXwoba: number | null
  ownWoba: number | null
  ownSaved: number | null
  shapeSaved: number | null
  weightedGap: number | null
  R: number | null
  swings: number
  pa: number
  small: boolean
}

export type DossierMonthPoint = {
  month: number
  n: number
  velo: number
  spin: number | null
  ivb: number
  hb: number
  ext: number | null
  relX: number
  relZ: number
  whiff: number | null
  swings: number
  csw: number | null
  xwobaCon: number | null
  shapeWhiff: number | null
  shapeSaved: number | null
}

export type InflectionPoint = {
  /** set when the shift may only be a change of label: the pitch type whose share moved */
  labelBy: string | null
  fromMonth: number
  toMonth: number
  axis: Axis
  fromVal: number
  toVal: number
  delta: number
  nFrom: number
  nTo: number
}

export type CompareCandidate = {
  id: number
  name: string
  team: string
  level: Level
  pitches: number
  velo: number | null
  ivb: number
  hb: number
  sdIvb: number | null
  sdHb: number | null
  slot: number | null
  ext: number | null
  distToBase: number | null
  ownWhiff: number | null
  shapeWhiff: number | null
  ownXwoba: number | null
  shapeXwoba: number | null
  ownWoba: number | null
  ownSaved: number | null
  shapeSaved: number | null
  matchedSaved: number | null
  weightedGap: number | null
  R: number | null
  swings: number
  pa: number
  rvN: number
  small: boolean
}

export type CrossLevelRow = {
  level: Level
  levelLabel: string
  season: number
  pitches: number
  velo: number
  ivb: number
  hb: number
  slot: number | null
  whiff: number | null
  swings: number
}

export type TranslationData = {
  status: TranslationStatus
  levelLabel: string
  mlbSeason: number
  mlbRead: Read
  mlbLeague: { whiff: number | null; woba: number | null; xwoba: number | null; avg: number | null; slg: number | null; runs100: number | null }
  veloDiffMlb: number | null
  mlbVeloAtShape: number | null
  atSpeedWhiff: number | null
  allSpeedWhiff: number | null
  atSpeedSwings: number
  mlbPercentiles: { velo: number | null; ivb: number | null; hb: number | null; slot: number | null }
  mlbComps: ShapeCompRow[]
  mlbCompass: Compass
  mlbCompassDetail: CompassDetailCell[]
  crossLevels: CrossLevelRow[]
}

export type PitcherStatcastReality = {
  season: number
  era: number | null
  xera: number | null
  fip: number | null
  whip: number | null
  ip: number | null
  games: number | null
  starts: number | null
  kPct: number | null
  bbPct: number | null
  whiffPct: number | null
  chasePct: number | null
  barrelPct: number | null
  hardHitPct: number | null
  avgEv: number | null
  gbPct: number | null
  wobaAllowed: number | null
  xwobaAllowed: number | null
}

export type ShapeDossierData = {
  pitcherId: number
  name: string
  hand: Hand
  level: Level
  levelShort: string
  season: number
  type: string
  typeName: string
  club: DossierClub
  role: BoardRow['role']
  owned: number | null
  seasonLine: BoardRow['stats']
  arsenal: DossierArsenalRow[]
  shapeMetrics: MetricCell[]
  resultMetrics: MetricCell[]
  spread: { sdIvb: number | null; sdHb: number | null; pitches: number }
  gapTable: GapMetricRow[]
  matchedFit: ReportPitch['matched'] | null
  rideRunFit: ReportPitch['rideRun'] | null
  fitR: number | null
  ownSavedFit: number | null
  compass: Compass
  compassDetail: CompassDetailCell[]
  releaseSpots: ReleaseSpotData[]
  /** vaaVsHeight = his approach angle minus the league's at the same pitch height, degrees (+ = flatter) */
  approach: { vaa: number | null; vaaVsHeight: number | null; haa: number | null; spin: number | null; ext: number | null; relZ: number | null; relX: number | null }
  upgrades: NearbyUpgrade[]
  similarComps: ShapeCompRow[]
  sameLevelComps: ShapeCompRow[]
  months: DossierMonthPoint[]
  trail: ReportSeason[]
  changes: PitchChange[]
  usageShifts: UsageChange[]
  separations: Separation[]
  inflections: InflectionPoint[]
  v2: {
    rideStrip: { cells: StripCell[]; mean: number; sd: number } | null
    veloStrip: { cells: StripCell[]; mean: number; sd: number } | null
    lastOutings: { d: string; n: number; velo: number; ivb: number; z: number }[]
    fatigue: FatBin[] | null
    countShift: { rows: CountShiftRow[]; nBehind: number; nTwo: number } | null
    relBreak: { r: number; lo: number; hi: number; slope: number; n: number; pts: [number, number][] } | null
    useByCount: { behind: number; even: number; ahead: number; two: number } | null
    luck: Luck | null
  }
  expectedMove: { type: string; name: string; pitches: number; ivbVsExp: number | null; hbVsExp: number | null }[]
  gapParts: GapParts | null
  veloBands: Band[]
  slotBands: Band[]
  contact: ContactRow[]
  loc: LocSummary | null
  shapeWhiff: number | null
  veloMark: number | null
  slotMark: number | null
  comparePool: CompareCandidate[]
  boardAvg: { hb: number; ivb: number; velo: number | null; slot: number | null; ext: number | null; distToBase: number | null; whiff: number | null; xwoba: number | null; woba: number | null }
  translation: TranslationData | null
  envelopePool: EnvelopeArm[]
  deepContext: DeepPitchContext | null
  shapeSituations: ShapeSituationalBundle | null
  crossLevels: CrossLevelRow[]
  initialMatchup: LineupMatchupPayload | null
  flightMonths: PitchViewMonth[]
  statcastReality: PitcherStatcastReality | null
}

const pctRank = (vals: number[], v: number | null | undefined, lowerBetter = false): number | null => {
  if (v == null || !vals.length) return null
  let below = 0
  let eq = 0
  for (const x of vals) {
    if (lowerBetter ? x > v : x < v) below++
    else if (Math.abs(x - v) < 1e-9) eq++
  }
  return Math.max(1, Math.min(99, Math.round(((below + eq * 0.5) / vals.length) * 100)))
}

const median = (vals: number[]): number | null => {
  if (!vals.length) return null
  const s = [...vals].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

const mean = (vals: number[]): number | null => (vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null)

const resolveClub = (level: Level, abbr: string): DossierClub => {
  const t = teamOf(level, abbr)
  const mlbTeam =
    level === 'mlb' || level === 'st'
      ? MLB_TEAMS.find(x => x.id === t?.id || x.abbrev === abbr.toUpperCase())
      : t?.parentId
        ? MLB_TEAMS.find(x => x.id === t.parentId)
        : null
  return {
    abbr,
    id: t?.id ?? mlbTeam?.id ?? null,
    name: t?.name ?? mlbTeam?.name ?? abbr,
    slug: mlbTeam?.slug ?? null,
    color: mlbTeam?.primary_color ?? '#FF5722',
    parentName: level !== 'mlb' && mlbTeam ? mlbTeam.name : null,
    parentAbbr: level !== 'mlb' && mlbTeam ? mlbTeam.abbrev : null,
  }
}

const RUBBER_TO_PLATE_FT = 60.5
const distToBaseOf = (ext: number | null | undefined): number | null =>
  ext != null && Number.isFinite(ext) ? Math.round((RUBBER_TO_PLATE_FT - ext) * 100) / 100 : null

const toCandidate = (r: BoardRow, level: Level, ext: number | null = null, fallbackSlot: number | null = null): CompareCandidate => ({
  id: r.pitcherId,
  name: r.name,
  team: r.teamAbbr,
  level,
  pitches: r.pitches,
  velo: r.velo,
  ivb: r.ivb,
  hb: r.hb,
  sdIvb: r.sdIvb,
  sdHb: r.sdHb,
  slot: r.slot ?? fallbackSlot,
  ext,
  distToBase: distToBaseOf(ext),
  ownWhiff: r.own.whiff ?? r.ownRaw.whiff,
  shapeWhiff: r.shape.whiff ?? r.shapeRaw.whiff,
  ownXwoba: r.own.xwoba ?? r.ownRaw.xwoba,
  shapeXwoba: r.shape.xwoba ?? r.shapeRaw.xwoba,
  ownWoba: r.own.woba ?? r.ownRaw.woba,
  ownSaved: r.own.saved ?? r.ownRaw.saved,
  shapeSaved: r.shape.saved ?? r.shapeRaw.saved,
  matchedSaved: r.fit?.matched.groupSaved ?? null,
  weightedGap: r.fit?.matched.weighted ?? r.gap ?? null,
  R: r.fit?.R ?? null,
  swings: r.ownRaw.n.swings,
  pa: r.ownRaw.n.pa,
  rvN: r.ownRaw.n.rv,
  small: r.small,
})

function buildComps(target: BoardRow, rows: BoardRow[], targetLevel: Level, excludeId: number, limit = 8): ShapeCompRow[] {
  return rows
    .filter(r => r.pitcherId !== excludeId)
    .map(r => {
      const dIvb = r.ivb - target.ivb
      const dHb = r.hb - target.hb
      const dVelo = r.velo != null && target.velo != null ? r.velo - target.velo : null
      const dSlot = r.slot != null && target.slot != null ? r.slot - target.slot : null
      const dist = Math.sqrt(
        (dIvb / 2) ** 2 +
          (dHb / 2) ** 2 +
          (dVelo != null ? (dVelo / 2) ** 2 : 0) +
          (dSlot != null ? (dSlot / 8) ** 2 : 0),
      )
      return {
        id: r.pitcherId,
        name: r.name,
        team: r.teamAbbr,
        level: targetLevel,
        pitches: r.pitches,
        velo: r.velo,
        ivb: r.ivb,
        hb: r.hb,
        slot: r.slot,
        dVelo,
        dIvb,
        dHb,
        dSlot,
        dist,
        ownWhiff: r.own.whiff ?? r.ownRaw.whiff,
        ownXwoba: r.own.xwoba ?? r.ownRaw.xwoba,
        ownWoba: r.own.woba ?? r.ownRaw.woba,
        ownSaved: r.own.saved ?? r.ownRaw.saved,
        shapeSaved: r.shape.saved ?? r.shapeRaw.saved,
        weightedGap: r.fit?.matched.weighted ?? r.gap ?? null,
        R: r.fit?.R ?? null,
        swings: r.ownRaw.n.swings,
        pa: r.ownRaw.n.pa,
        small: r.small,
      }
    })
    .sort((a, b) => a.dist - b.dist)
    .slice(0, limit)
}

/** A nearby shape is only suggested when this many different pitchers within 5 degrees of his arm angle throw it. */
export const MIN_SLOT_PITCHERS = 20

function buildUpgrades(
  hb0: number,
  ivb0: number,
  grid: RGrid | null,
  league: Measures | null,
  board: Board | null,
  excludeId: number,
  mySlot: number | null,
  pool: EnvelopeArm[],
): NearbyUpgrade[] {
  if (mySlot == null) return []
  const slotMates = pool.filter(a => a.id !== excludeId && a.slot != null && Math.abs(a.slot - mySlot) <= 5)
  if (!grid || !league) return []
  const base = readAt(grid, league, hb0, ivb0, 1)
  const out: NearbyUpgrade[] = []
  const offsets = [-2, -1, 0, 1, 2]
  for (const dy of offsets) {
    for (const dx of offsets) {
      if (dx === 0 && dy === 0) continue
      const hb = Math.round((hb0 + dx) * 10) / 10
      const ivb = Math.round((ivb0 + dy) * 10) / 10
      const r = readAt(grid, league, hb, ivb, 1)
      if (r.swings < 80 && r.rvN < 300) continue
      const dSaved = r.saved != null && base.saved != null ? r.saved - base.saved : null
      const dWhiff = r.whiff != null && base.whiff != null ? r.whiff - base.whiff : null
      const dXwoba = r.xwoba != null && base.xwoba != null ? r.xwoba - base.xwoba : null
      const improves = (dSaved != null && dSaved > 0.08) || (dWhiff != null && dWhiff > 0.008)
      if (!improves) continue
      // Reachable only if enough different pitchers with his arm angle already throw it.
      const slotPitchers = new Set(slotMates.filter(a => Math.abs(a.hb - hb) <= 1 && Math.abs(a.ivb - ivb) <= 1).map(a => a.id))
      if (slotPitchers.size < MIN_SLOT_PITCHERS) continue
      const exemplars = (board?.rows ?? [])
        .filter(p => slotPitchers.has(p.pitcherId) && Math.hypot(p.hb - hb, p.ivb - ivb) <= 1.25)
        .sort((a, b) => Math.hypot(a.hb - hb, a.ivb - ivb) - Math.hypot(b.hb - hb, b.ivb - ivb))
        .slice(0, 2)
        .map(p => ({
          id: p.pitcherId,
          name: p.name,
          team: p.teamAbbr,
          velo: p.velo,
          ownSaved: p.own.saved ?? p.ownRaw.saved,
          ownWhiff: p.own.whiff ?? p.ownRaw.whiff,
        }))
      out.push({
        dx,
        dy,
        hb,
        ivb,
        whiff: r.whiff,
        dWhiff,
        saved: r.saved,
        dSaved,
        xwoba: r.xwoba,
        dXwoba,
        woba: r.woba,
        swings: r.swings,
        rvN: r.rvN,
        slotPitchers: slotPitchers.size,
        exemplars,
      })
    }
  }
  return out
    .sort((a, b) => {
      const sa = (a.dSaved ?? 0) * 10 + (a.dWhiff ?? 0) * 100
      const sb = (b.dSaved ?? 0) * 10 + (b.dWhiff ?? 0) * 100
      return sb - sa
    })
    .slice(0, 6)
}

async function readMonthlyRowsGcp(pitcherId: number, season: number): Promise<MonthRow[] | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  try {
    const res = await pool.query<{
      pitch_type: string
      month: number
      n_pitches: number
      release_pos_x: string | number
      release_pos_z: string | number
      release_extension: string | number | null
      release_speed: string | number
      release_spin_rate: string | number | null
      ivb: string | number
      hb: string | number
      n_swings?: number | null
      n_whiffs?: number | null
      n_csw?: number | null
      n_bbe?: number | null
      xwoba_con_sum?: string | number | null
    }>(
      `SELECT pitch_type, month, n_pitches, release_pos_x, release_pos_z, release_extension, release_speed, release_spin_rate, ivb, hb
         FROM public.pitch_shape_monthly
        WHERE pitcher_id = $1 AND season = $2
        ORDER BY month ASC`,
      [pitcherId, season],
    )
    return res.rows.map(r => ({
      pitchType: r.pitch_type,
      month: Number(r.month),
      n: Number(r.n_pitches),
      speed: Number(r.release_speed),
      spin: r.release_spin_rate == null ? null : Number(r.release_spin_rate),
      ivb: Number(r.ivb),
      hb: Number(r.hb),
      relX: Number(r.release_pos_x),
      relZ: Number(r.release_pos_z),
      ext: r.release_extension == null ? null : Number(r.release_extension),
    }))
  } catch {
    return null
  }
}

function detectInflections(points: DossierMonthPoint[]): Omit<InflectionPoint, 'labelBy'>[] {
  const solid = points.filter(p => p.n >= 35).sort((a, b) => a.month - b.month)
  const hits: Omit<InflectionPoint, 'labelBy'>[] = []
  const rules: { axis: Axis; get: (p: DossierMonthPoint) => number | null; min: number }[] = [
    { axis: 'velo', get: p => p.velo, min: 0.9 },
    { axis: 'ivb', get: p => p.ivb, min: 0.9 },
    { axis: 'hb', get: p => Math.abs(p.hb), min: 0.9 },
    { axis: 'spin', get: p => p.spin, min: 90 },
    { axis: 'relZ', get: p => p.relZ, min: 0.18 },
    { axis: 'ext', get: p => p.ext, min: 0.2 },
  ]
  for (let i = 1; i < solid.length; i++) {
    const a = solid[i - 1], b = solid[i]
    for (const r of rules) {
      const va = r.get(a), vb = r.get(b)
      if (va == null || vb == null) continue
      const delta = vb - va
      if (Math.abs(delta) >= r.min) {
        hits.push({ fromMonth: a.month, toMonth: b.month, axis: r.axis, fromVal: va, toVal: vb, delta, nFrom: a.n, nTo: b.n })
      }
    }
  }
  return hits.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 8)
}

const SAVANT_SWING = new Set([
  'swinging_strike',
  'swinging_strike_blocked',
  'foul',
  'foul_tip',
  'hit_into_play',
  'foul_bunt',
  'missed_bunt',
  'bunt_foul_tip',
])
const SAVANT_WHIFF = new Set([
  'swinging_strike',
  'swinging_strike_blocked',
  'foul_tip',
  'missed_bunt',
  'bunt_foul_tip',
])

type ArsenalCachePayload = {
  headers?: string[]
  rows?: unknown[][]
}

const readSavantArsenalWhiffs = (season: number, pitchType: string) =>
  hourly(`shape-savant-arsenal-whiff:${season}:${pitchType}`, async (): Promise<Map<number, number>> => {
    const out = new Map<number, number>()
    try {
      const hit = await readStoredCache<ArsenalCachePayload>(`statcast-full:pitcher-arsenal:${season}`)
      const headers = hit?.value?.headers
      const rows = hit?.value?.rows
      if (!headers?.length || !rows?.length) return out
      const iPid = headers.indexOf('player_id')
      const iPt = headers.indexOf('pitch_type')
      const iWh = headers.indexOf('whiff_percent')
      if (iPid < 0 || iPt < 0 || iWh < 0) return out
      for (const row of rows) {
        if (String(row[iPt] ?? '') !== pitchType) continue
        const pid = Number(row[iPid])
        const wh = Number(row[iWh])
        if (Number.isFinite(pid) && Number.isFinite(wh)) out.set(pid, wh / 100)
      }
      return out
    } catch {
      return out
    }
  })

/** His season line, straight from the one season table every tab and the header read (getSeasonProfile). Nothing is worked out or filled in here: a figure the table lacks is null. */
async function readPitcherStatcastReality(pitcherId: number, season: number): Promise<PitcherStatcastReality | null> {
  const p = await getSeasonProfile('pitching', pitcherId)
  if (!p || p.season !== season) return null
  const v = (k: string) => p.stats[k] ?? null
  const pct = (k: string) => { const x = v(k); return x == null ? null : x * 100 }
  return {
    season: p.season, era: v('era'), xera: v('xera'), fip: v('fip'), whip: v('whip'), ip: v('ip'), games: v('g'), starts: v('gs'),
    kPct: pct('kPct'), bbPct: pct('bbPct'), whiffPct: pct('whiff'), chasePct: pct('chase'), barrelPct: pct('brl'), hardHitPct: pct('hh'), avgEv: v('ev'), gbPct: pct('gb'),
    wobaAllowed: v('woba'), xwobaAllowed: v('xwoba'),
  }
}

/** League approach angle by pitch height for one pitch type and hand, from every pitcher-month: a straight line, because a lower pitch always arrives steeper. */
const leagueVaaByHeight = (type: string, hand: Hand, season: number) =>
  hourly(`shape-vaa-height:v1:${season}:${type}:${hand}`, async (): Promise<{ slope: number; intercept: number; pitchers: number } | null> => {
    const pool = getGcpSqlPool()
    if (!pool) return null
    const r = await pool.query(
      `SELECT pitcher_id, n_pitches, vy0, vz0, ay, az, plate_z FROM public.pitch_shape_monthly
        WHERE season = $1 AND pitch_type = $2 AND p_throws = $3 AND n_pitches >= 30 AND plate_z IS NOT NULL AND vy0 IS NOT NULL AND ay IS NOT NULL
        LIMIT 8000`, [season, type, hand])
    let w = 0, sx = 0, sy = 0
    const pts: [number, number, number][] = []
    for (const x of r.rows) {
      const y = approachAngle([0, Number(x.vy0), Number(x.vz0), 0, Number(x.ay), Number(x.az)]), z = Number(x.plate_z), n = Number(x.n_pitches)
      if (y == null || !Number.isFinite(z)) continue
      pts.push([z, y, n]); w += n; sx += z * n; sy += y * n
    }
    const pitchers = new Set(r.rows.map(x => x.pitcher_id)).size
    if (pitchers < 30) return null
    const mx = sx / w, my = sy / w
    const sxx = pts.reduce((t, [z, , n]) => t + n * (z - mx) ** 2, 0), sxy = pts.reduce((t, [z, y, n]) => t + n * (z - mx) * (y - my), 0)
    return sxx > 0 ? { slope: sxy / sxx, intercept: my - (sxy / sxx) * mx, pitchers } : null
  })

export async function buildShapeDossier(params: {
  pick: BoardRow
  board: Board
  gridHit: { grid: RGrid; league: Measures } | null
  bins: ShapeBin[]
  locPayload: LocationPayload | null
  level: Level
  season: number
  type: string
  hand: Hand
  measure: Measure
  w: Win
  isPro: boolean
  existingReport?: Awaited<ReturnType<typeof getPitcherReport>> | null
}): Promise<ShapeDossierData> {
  const { pick, board, gridHit, bins, locPayload, level, type, hand, measure, w, isPro, existingReport } = params
  const milb = isMilb(level)
  const free = FREE_SANDBOX_TYPES as readonly string[]
  const canSee = (t: string) => isPro || free.includes(t)

  const defaultOpp = pick.teamAbbr.toUpperCase() === 'PHI' ? 'LAD' : 'PHI'
  const mlbYr = await latestMlbSeason()

  const [report, v2, monthsByType, gcpMonthly, rep, mlbBoard, mlbGridHit, crossLevelReps, envelopePool, deepContext, statcastReality, storedPitch, savantBoardWhiffs] = await Promise.all([
    !milb ? (existingReport !== undefined ? Promise.resolve(existingReport) : getPitcherReport(pick.pitcherId, board.season)) : Promise.resolve(null),
    !milb ? getPitcherV2(pick.pitcherId, board.season) : Promise.resolve(null),
    !milb ? getPitchViewMonths(pick.pitcherId, board.season) : Promise.resolve({} as Record<string, PitchViewMonth[]>),
    !milb ? readMonthlyRowsGcp(pick.pitcherId, board.season) : Promise.resolve(null),
    getPitcherRepertoire(pick.pitcherId, board.season, isPro, level),
    milb ? getShapeBoard(type, hand) : Promise.resolve(board),
    milb ? levelGrid(type, hand, 'mlb', mlbYr) : Promise.resolve(gridHit),
    Promise.all(
      LEVELS.map(async lv => {
        const s = lv === 'mlb' ? mlbYr : await latestMilbSeason(lv)
        if (s == null) return null
        const r = await getPitcherRepertoire(pick.pitcherId, s, isPro, lv)
        const match = r?.rows.find(x => x.pitchType === type)
        if (!match) return null
        return {
          level: lv,
          levelLabel: LEVEL_SHORT[lv],
          season: s,
          pitches: match.nPitches,
          velo: match.velo,
          ivb: match.ivb,
          hb: match.hb,
          slot: Number.isFinite(match.slot) ? match.slot : null,
          whiff: match.nSwings >= 10 ? match.nWhiffs / match.nSwings : null,
          swings: match.nSwings,
        } satisfies CrossLevelRow
      }),
    ),
    getMechanicsEnvelopePool(type, hand),
    !milb ? getPitcherDeepContext(pick.pitcherId, board.season, type, hand, pick.teamAbbr) : Promise.resolve(null),
    readPitcherStatcastReality(pick.pitcherId, mlbYr),
    !milb ? getStoredPitches('pitching', pick.pitcherId) : Promise.resolve(null),
    !milb ? readSavantArsenalWhiffs(board.season, type) : Promise.resolve(new Map<number, number>()),
  ])
  const mlbSeason = mlbYr

  // Official Baseball Savant Whiff% includes foul_tip & bunt_foul_tip.
  // Align MLB pitcher & league/shape whiff baselines to Savant Whiff% so Shape matches
  // Overview, Arsenal, Location, and Sequencing; self-neutralizes once ETL tables rebuild with foul_tip.
  const savantPitchWhiff = new Map<string, { swings: number; whiffs: number }>()
  const savantMonthWhiff = new Map<number, { swings: number; whiffs: number }>()
  if (!milb && storedPitch?.season === board.season && storedPitch.raw?.pitches?.length) {
    for (const p of storedPitch.raw.pitches) {
      const desc = p.description ?? ''
      const isSw = SAVANT_SWING.has(desc)
      if (!isSw) continue
      const isWh = SAVANT_WHIFF.has(desc)
      const pt = p.pitchType
      if (pt) {
        const cur = savantPitchWhiff.get(pt) ?? { swings: 0, whiffs: 0 }
        cur.swings++
        if (isWh) cur.whiffs++
        savantPitchWhiff.set(pt, cur)
      }
      if (pt === type && p.date && p.date.length >= 7) {
        const mo = Number(p.date.slice(5, 7))
        if (Number.isFinite(mo) && mo >= 1 && mo <= 12) {
          const cur = savantMonthWhiff.get(mo) ?? { swings: 0, whiffs: 0 }
          cur.swings++
          if (isWh) cur.whiffs++
          savantMonthWhiff.set(mo, cur)
        }
      }
    }
  }
  let liftNum = 0
  let liftDen = 0
  if (!milb && savantBoardWhiffs.size > 0) {
    for (const r of board.rows) {
      const svW = savantBoardWhiffs.get(r.pitcherId)
      const bdW = r.ownRaw.whiff
      const sw = r.ownRaw.n.swings
      if (svW != null && bdW != null && sw >= 30) {
        liftNum += (svW - bdW) * sw
        liftDen += sw
      }
    }
  }
  const rawLift = liftDen >= 500 ? liftNum / liftDen : 0
  const whiffLift = rawLift >= 0.005 ? rawLift : 0
  const liftW = (v: number | null): number | null => (v != null ? Math.min(1, v + whiffLift) : null)
  const peerWhiff = (pitcherId: number, fallback: number | null): number | null =>
    !milb ? (savantBoardWhiffs.get(pitcherId) ?? liftW(fallback)) : fallback
  const savantActive = savantPitchWhiff.get(type) ?? null
  if (savantActive && savantActive.swings >= 10) {
    for (const row of crossLevelReps) {
      if (row && row.level === 'mlb' && row.season === board.season) {
        row.whiff = savantActive.whiffs / savantActive.swings
        row.swings = savantActive.swings
      }
    }
  }

  // Load shape-variance pool (uses cached envelopePool -> 0 extra peer SQL) + initial team matchup in parallel
  const [shapeSituations, initialMatchup] = await Promise.all([
    getShapeSituationalBaselines({ pitchType: type, hand, season: mlbYr, ivb: pick.ivb, hb: pick.hb, envelopePool }),
    getLineupMatchup(defaultOpp, type, hand, mlbYr, { ivb: pick.ivb, hb: pick.hb, tol: '1.5', envelopePool }),
  ])

  // Arsenal list (prefer full report for MLB, repertoire for MiLB/fallback)
  const repByType = new Map((rep?.rows ?? []).map(r => [r.pitchType, r]))
  const reportByType = new Map((report?.pitches ?? []).map(p => [p.type, p]))
  const allTypes = new Set<string>([type, ...reportByType.keys(), ...repByType.keys()])
  const totalPitches =
    report?.total && report.total > 0
      ? report.total
      : rep?.totalPitches && rep.totalPitches > 0
        ? rep.totalPitches
        : pick.pitches

  const arsenal: DossierArsenalRow[] = [...allTypes]
    .filter(t => t in PITCH_NAMES)
    .map(t => {
      const rp = reportByType.get(t)
      const rr = repByType.get(t)
      const sv = savantPitchWhiff.get(t)
      const pitches = rp?.pitches ?? rr?.nPitches ?? (t === type ? pick.pitches : 0)
      return {
        type: t,
        name: PITCH_NAMES[t] ?? t,
        pitches,
        share: totalPitches > 0 ? pitches / totalPitches : 0,
        velo: rp?.velo ?? rr?.velo ?? (t === type ? pick.velo : null),
        ivb: rp?.ivb ?? rr?.ivb ?? (t === type ? pick.ivb : null),
        hb: rp?.hb ?? rr?.hb ?? (t === type ? pick.hb : null),
        slot: rp?.slot ?? (rr && Number.isFinite(rr.slot) ? rr.slot : null) ?? (t === type ? pick.slot : null),
        ownSaved: rp?.ownSaved ?? (t === type ? pick.own.saved ?? pick.ownRaw.saved : null),
        ownWhiff:
          sv && sv.swings > 0
            ? sv.whiffs / sv.swings
            : rr && rr.nSwings > 0
              ? rr.nWhiffs / rr.nSwings
              : t === type
                ? pick.own.whiff ?? pick.ownRaw.whiff
                : null,
        swings: sv?.swings ?? rr?.nSwings ?? (t === type ? pick.ownRaw.n.swings : 0),
        ivbVsExp: rp?.ivbVsExp ?? null,
        hbVsExp: rp?.hbVsExp ?? null,
        rideRunWeighted: rp?.rideRun.weighted ?? null,
        matchedWeighted: rp?.matched.weighted ?? null,
        locked: !canSee(t),
      }
    })
    .filter(a => a.pitches > 0)
    .sort((a, b) => b.pitches - a.pitches)

  // Monthly points & spin/extension averages for active pitch
  const activeMonthsRaw = monthsByType[type] ?? []
  const months: DossierMonthPoint[] = activeMonthsRaw.map(m => {
    const mlbPocket = mlbGridHit ? readAt(mlbGridHit.grid, mlbGridHit.league, m.hb, m.ivb, 1) : null
    const svM = savantMonthWhiff.get(m.month)
    return {
      month: m.month,
      n: m.n,
      velo: m.speed,
      spin: m.spin,
      ivb: m.ivb,
      hb: m.hb,
      ext: m.extension,
      relX: m.releaseX,
      relZ: m.releaseZ,
      whiff:
        svM && svM.swings >= 15
          ? svM.whiffs / svM.swings
          : m.nSwings != null && m.nSwings >= 15 && m.nWhiffs != null
            ? m.nWhiffs / m.nSwings
            : null,
      swings: svM?.swings ?? m.nSwings ?? 0,
      csw: m.nCsw != null && m.n > 0 ? m.nCsw / m.n : null,
      xwobaCon: m.nBbe != null && m.nBbe >= 10 && m.xwobaConSum != null ? m.xwobaConSum / m.nBbe : null,
      shapeWhiff: liftW(mlbPocket?.whiff ?? null),
      shapeSaved: mlbPocket?.saved ?? null,
    }
  })

  const weightedAvg = (items: { n: number; v: number | null }[]) => {
    let s = 0, wSum = 0
    for (const x of items) if (x.v != null) { s += x.v * x.n; wSum += x.n }
    return wSum > 0 ? s / wSum : null
  }
  const avgSpin = weightedAvg(months.map(m => ({ n: m.n, v: m.spin })))
  const avgExt = weightedAvg(months.map(m => ({ n: m.n, v: m.ext })))
  const avgRelZ = weightedAvg(months.map(m => ({ n: m.n, v: m.relZ })))
  const avgRelX = weightedAvg(months.map(m => ({ n: m.n, v: m.relX })))

  // Compute Statcast VAA / HAA at front of plate (y = 17/12 ft) from active pitch monthly flight vectors
  const wAvgRaw = (get: (m: PitchViewMonth) => number | null) => {
    let s = 0, wSum = 0
    for (const m of activeMonthsRaw) {
      const v = get(m)
      if (v != null && Number.isFinite(v) && m.n > 0) { s += v * m.n; wSum += m.n }
    }
    return wSum > 0 ? s / wSum : null
  }
  let vaa: number | null = null
  let haa: number | null = null
  const vx0 = wAvgRaw(m => m.vx0), vy0 = wAvgRaw(m => m.vy0), vz0 = wAvgRaw(m => m.vz0)
  const ax = wAvgRaw(m => m.ax), ay = wAvgRaw(m => m.ay), az = wAvgRaw(m => m.az)
  if (vx0 != null && vy0 != null && vz0 != null && ax != null && ay != null && az != null) {
    const dy = 50 - 17 / 12
    const disc = vy0 * vy0 - 2 * ay * dy
    if (disc > 0 && Math.abs(ay) >= 1e-6) {
      const t = (-vy0 - Math.sqrt(disc)) / ay
      const vyf = vy0 + ay * t, vzf = vz0 + az * t, vxf = vx0 + ax * t
      if (vyf < 0) {
        const v1 = (Math.atan2(vzf, -vyf) * 180) / Math.PI
        const h1 = (Math.atan2(vxf, -vyf) * 180) / Math.PI
        if (Number.isFinite(v1)) vaa = v1
        if (Number.isFinite(h1)) haa = h1
      }
    }
  }

  const hisPlateZ = wAvgRaw(m => m.plateZ)
  const vaaLine = !milb && vaa != null ? await leagueVaaByHeight(type, hand, board.season).catch(e => { console.error('[leagueVaaByHeight] DB error:', (e as Error).message); return null }) : null
  const vaaVsHeight = vaa != null && hisPlateZ != null && vaaLine ? vaa - (vaaLine.intercept + vaaLine.slope * hisPlateZ) : null

  // Build ReleaseSpots across pitcher's arsenal (active pitch first) for Pitching Lab's ReleaseFigure
  const releaseSpots: ReleaseSpotData[] = arsenal
    .map(a => {
      const ms = monthsByType[a.type] ?? []
      let nSum = 0, xSum = 0, zSum = 0, eSum = 0, eW = 0
      for (const m of ms) {
        if (m.n > 0 && Number.isFinite(m.releaseX) && Number.isFinite(m.releaseZ)) {
          nSum += m.n; xSum += m.releaseX * m.n; zSum += m.releaseZ * m.n
          if (m.extension != null && Number.isFinite(m.extension)) { eSum += m.extension * m.n; eW += m.n }
        }
      }
      if (nSum === 0) return null
      return {
        code: a.type,
        n: a.pitches,
        x: xSum / nSum,
        z: zSum / nSum,
        arm: a.slot,
        ext: eW > 0 ? eSum / eW : null,
      }
    })
    .filter((r): r is ReleaseSpotData => r != null)
    .sort((a, b) => (a.code === type ? -1 : b.code === type ? 1 : b.n - a.n))

  // Build rich 5x5 compass cells with all 4 metrics + deltas vs center
  const buildCompassDetail = (g: RGrid | null, lg: Measures | null): CompassDetailCell[] => {
    if (!g || !lg) return []
    const base = readAt(g, lg, pick.hb, pick.ivb, 1)
    const cells: CompassDetailCell[] = []
    for (const dy of [2, 1, 0, -1, -2]) {
      for (const dx of [-2, -1, 0, 1, 2]) {
        const hb = Math.round((pick.hb + dx) * 10) / 10
        const ivb = Math.round((pick.ivb + dy) * 10) / 10
        const r = readAt(g, lg, hb, ivb, 1)
        cells.push({
          dx,
          dy,
          hb,
          ivb,
          whiff: liftW(r.whiff),
          dWhiff: r.whiff != null && base.whiff != null ? r.whiff - base.whiff : null,
          saved: r.saved,
          dSaved: r.saved != null && base.saved != null ? r.saved - base.saved : null,
          xwoba: r.xwoba,
          dXwoba: r.xwoba != null && base.xwoba != null ? r.xwoba - base.xwoba : null,
          woba: r.woba,
          dWoba: r.woba != null && base.woba != null ? r.woba - base.woba : null,
          swings: r.swings,
          rvN: r.rvN,
          pa: r.pa,
        })
      }
    }
    return cells
  }

  // Distributions for percentiles (current board + MLB board)
  const boardVelos = board.rows.map(r => r.velo).filter((v): v is number => v != null)
  const boardIvbs = board.rows.map(r => r.ivb)
  const boardHbs = board.rows.map(r => r.hb)
  const boardSlots = board.rows.map(r => r.slot).filter((v): v is number => v != null)
  const ownWhiff =
    savantActive && savantActive.swings > 0
      ? savantActive.whiffs / savantActive.swings
      : (pick.own.whiff ?? pick.ownRaw.whiff)
  const boardWhiffs = board.rows
    .map(r => (r.pitcherId === pick.pitcherId ? ownWhiff : peerWhiff(r.pitcherId, r.own.whiff)))
    .filter((v): v is number => v != null)
  const boardXwobas = board.rows.map(r => r.own.xwoba).filter((v): v is number => v != null)
  const boardSaveds = board.rows.map(r => r.own.saved).filter((v): v is number => v != null)

  const mlbRows = mlbBoard?.rows ?? []
  const mlbVelos = mlbRows.map(r => r.velo).filter((v): v is number => v != null)
  const mlbIvbs = mlbRows.map(r => r.ivb)
  const mlbHbs = mlbRows.map(r => r.hb)
  const mlbSlots = mlbRows.map(r => r.slot).filter((v): v is number => v != null)

  const shapeMetrics: MetricCell[] = [
    {
      key: 'velo',
      label: 'Velocity',
      value: pick.velo,
      unit: 'mph',
      pct: pctRank(boardVelos, pick.velo),
      league: median(boardVelos),
      mlbPct: milb ? pctRank(mlbVelos, pick.velo) : undefined,
      mlbLeague: milb ? median(mlbVelos) : undefined,
    },
    {
      key: 'ivb',
      label: 'Ride (IVB)',
      value: pick.ivb,
      unit: 'in',
      pct: pctRank(boardIvbs, pick.ivb),
      league: median(boardIvbs),
      mlbPct: milb ? pctRank(mlbIvbs, pick.ivb) : undefined,
      mlbLeague: milb ? median(mlbIvbs) : undefined,
    },
    {
      key: 'hb',
      label: 'Run (HB)',
      value: pick.hb,
      unit: 'in',
      pct: pctRank(boardHbs, pick.hb),
      league: median(boardHbs),
      mlbPct: milb ? pctRank(mlbHbs, pick.hb) : undefined,
      mlbLeague: milb ? median(mlbHbs) : undefined,
    },
    {
      key: 'slot',
      label: 'Arm Angle',
      value: pick.slot,
      unit: '°',
      pct: pctRank(boardSlots, pick.slot),
      league: median(boardSlots),
      mlbPct: milb ? pctRank(mlbSlots, pick.slot) : undefined,
      mlbLeague: milb ? median(mlbSlots) : undefined,
    },
    ...(avgSpin != null ? [{ key: 'spin', label: 'Spin', value: Math.round(avgSpin), unit: 'rpm', pct: null, league: null }] : []),
    ...(avgExt != null ? [{ key: 'ext', label: 'Extension', value: avgExt, unit: 'ft', pct: null, league: null }] : []),
    ...(avgRelZ != null ? [{ key: 'relZ', label: 'Rel Height', value: avgRelZ, unit: 'ft', pct: null, league: null }] : []),
  ]

  const ownXwoba = pick.own.xwoba ?? pick.ownRaw.xwoba
  // One own-result figure and one reliability for runs, everywhere on the page: the ones stored with his shape-and-speed grade, so own - group and the gap always agree.
  const fitPitch = reportByType.get(type) ?? null
  const fitRuns = fitPitch?.ownSaved != null && fitPitch.matched.groupSaved != null && fitPitch.R != null ? { own: fitPitch.ownSaved, group: fitPitch.matched.groupSaved, R: fitPitch.R } : null
  const ownSaved = fitRuns?.own ?? pick.own.saved ?? pick.ownRaw.saved
  const mlbRead = mlbGridHit ? readAt(mlbGridHit.grid, mlbGridHit.league, pick.hb, pick.ivb, 1) : null
  const leagueWhiffAligned = liftW(board.league.whiff)

  const resultMetrics: MetricCell[] = [
    {
      key: 'whiff',
      label: 'Whiff%',
      value: ownWhiff,
      unit: '%',
      pct: pctRank(boardWhiffs, ownWhiff),
      league: leagueWhiffAligned,
      mlbLeague: milb ? mlbRead?.whiff ?? null : undefined,
      n: savantActive?.swings ?? pick.ownRaw.n.swings,
      thin: savantActive ? savantActive.swings < 30 : pick.own.whiff == null,
    },
    {
      key: 'xwoba',
      label: 'xwOBA',
      value: ownXwoba,
      unit: 'woba',
      pct: pctRank(boardXwobas, ownXwoba, true),
      league: board.league.xwoba,
      mlbLeague: milb ? mlbRead?.xwoba ?? null : undefined,
      n: pick.ownRaw.n.pa,
      thin: pick.own.xwoba == null,
    },
    {
      key: 'saved',
      label: 'Runs / 100',
      value: ownSaved,
      unit: 'runs',
      pct: pctRank(boardSaveds, ownSaved),
      league: 0,
      mlbLeague: milb ? mlbRead?.saved ?? null : undefined,
      n: pick.ownRaw.n.rv,
      thin: pick.own.saved == null,
    },
    {
      key: 'shapeSaved',
      label: milb ? 'MLB Shape / 100' : 'Shape / 100',
      value: milb ? (mlbRead?.saved ?? null) : (fitRuns?.group ?? pick.shape.saved ?? pick.shapeRaw.saved),
      unit: 'runs',
      pct: pick.score,
      league: 0,
      n: milb ? mlbRead?.rvN ?? 0 : pick.shapeRaw.n.rv,
      thin: milb ? mlbRead?.saved == null : pick.shape.saved == null,
    },
  ]

  // 6-measure gap matrix
  const MEASURES: Measure[] = ['whiff', 'runs', 'xwoba', 'woba', 'avg', 'slg']
  const gapTable: GapMetricRow[] = MEASURES.map(k => {
    const st = STATS[k]
    const lowerBetter = !st.higherBetter
    const readOwn =
      k === 'whiff'
        ? ownWhiff
        : k === 'runs'
          ? ownSaved
          : (pick.own[k] ?? pick.ownRaw[k])
    const readShape =
      k === 'whiff'
        ? liftW(pick.shape.whiff ?? pick.shapeRaw.whiff)
        : k === 'runs'
          ? (fitRuns?.group ?? pick.shape.saved ?? pick.shapeRaw.saved)
          : (pick.shape[k] ?? pick.shapeRaw[k])
    const readLeague = k === 'whiff' ? leagueWhiffAligned : k === 'runs' ? 0 : board.league[k]
    const readMlbShape = mlbRead ? (k === 'runs' ? mlbRead.saved : mlbRead[k]) : null
    const n =
      k === 'whiff'
        ? (savantActive?.swings ?? pick.ownRaw.n.swings)
        : k === 'runs'
          ? pick.ownRaw.n.rv
          : k === 'avg' || k === 'slg'
            ? pick.ownRaw.n.ab
            : pick.ownRaw.n.pa
    const shapeN = k === 'whiff' ? pick.shapeRaw.n.swings : k === 'runs' ? pick.shapeRaw.n.rv : k === 'avg' || k === 'slg' ? pick.shapeRaw.n.ab : pick.shapeRaw.n.pa
    const R = k === 'runs' && fitRuns ? fitRuns.R : n > 0 ? n / (n + st.M) : null
    const rawGap = readOwn != null && readShape != null ? (lowerBetter ? readShape - readOwn : readOwn - readShape) : null
    const weightedGap = rawGap != null && R != null ? rawGap * R : null
    const gatedOwn = k === 'runs' ? pick.own.saved : pick.own[k]
    return {
      key: k,
      label: st.label,
      own: readOwn,
      shape: readShape,
      league: readLeague,
      mlbShape: milb ? readMlbShape : null,
      rawGap,
      weightedGap,
      R,
      n,
      shapeN,
      nLabel: st.nLabel,
      thin: gatedOwn == null || (R != null && R < 0.35),
      lowerBetter,
    }
  })

  // Change detection (from Cloud SQL monthly rows, or fallback to PitchViewMonths)
  const monthRowsForChanges: MonthRow[] =
    gcpMonthly && gcpMonthly.length > 0
      ? gcpMonthly
      : Object.entries(monthsByType).flatMap(([pt, arr]) =>
          arr.map(m => ({
            pitchType: pt,
            month: m.month,
            n: m.n,
            speed: m.speed,
            spin: m.spin,
            ivb: m.ivb,
            hb: m.hb,
            relX: m.releaseX,
            relZ: m.releaseZ,
            ext: m.extension,
          })),
        )
  const changes = monthRowsForChanges.length ? pitchChanges(monthRowsForChanges) : []
  const usageShifts = monthRowsForChanges.length ? usageChanges(monthRowsForChanges) : []
  const sepShifts = monthRowsForChanges.length ? separations(monthRowsForChanges) : []
  const inflections = detectInflections(months).map(i => ({ ...i, labelBy: labelChange(monthRowsForChanges, type, i.fromMonth, i.toMonth) }))

  // Nearby compass & upgrade targets
  const compass = gridHit ? compassOf(gridHit.grid, gridHit.league, pick.hb, pick.ivb, measure) : []
  const compassDetail = buildCompassDetail(gridHit?.grid ?? null, gridHit?.league ?? null)
  const upgrades = buildUpgrades(pick.hb, pick.ivb, gridHit?.grid ?? null, gridHit?.league ?? null, board, pick.pitcherId, pick.slot, envelopePool).map(u => ({
    ...u,
    whiff: liftW(u.whiff),
    exemplars: u.exemplars.map(ex => ({ ...ex, ownWhiff: peerWhiff(ex.id, ex.ownWhiff) })),
  }))

  // Comps
  const similarComps = buildComps(pick, mlbBoard?.rows ?? [], 'mlb', pick.pitcherId, 8).map(c => ({
    ...c,
    ownWhiff: peerWhiff(c.id, c.ownWhiff),
  }))
  const sameLevelComps = milb ? buildComps(pick, board.rows, level, pick.pitcherId, 6) : []

  // Sub-data (bins, bands, contact, location)
  const nearBins = binsNear(bins, pick.hb, pick.ivb, w)
  const vBands = veloBands(nearBins, bins)
  const sBands = slotBands(nearBins, bins)
  const ct = contact(nearBins, bins)
  const loc = locSummary(locPayload?.allWindow)
  const nearSw = nearBins.reduce((s, b) => s + b.swings, 0)
  const nearWh = nearBins.reduce((s, b) => s + b.whiffs, 0)
  const shapeWhiff = liftW(nearSw >= 40 ? nearWh / nearSw : null)

  const activeReportPitch = reportByType.get(type) ?? null
  const activeV2 = v2?.types.find(t => t.type === type) ?? null

  // Latest-season mechanics lookup (extension + fallback arm angle) from cached envelopePool (zero extra SQL)
  const mechByPitcher = new Map<number, { season: number; ext: number | null; slot: number | null }>()
  for (const arm of envelopePool) {
    const prev = mechByPitcher.get(arm.id)
    if (!prev || arm.season > prev.season || (arm.season === prev.season && prev.ext == null && arm.ext != null)) {
      mechByPitcher.set(arm.id, { season: arm.season, ext: arm.ext, slot: arm.slot })
    }
  }
  const candFrom = (r: BoardRow, lv: Level, fallbackExt: number | null = null) => {
    const m = mechByPitcher.get(r.pitcherId)
    const ext = m?.ext ?? fallbackExt
    const c = toCandidate(r, lv, ext, m?.slot ?? null)
    if (lv === 'mlb') {
      c.ownWhiff = r.pitcherId === pick.pitcherId ? ownWhiff : peerWhiff(r.pitcherId, c.ownWhiff)
      c.shapeWhiff = liftW(c.shapeWhiff)
      if (r.pitcherId === pick.pitcherId && savantActive) c.swings = savantActive.swings
      if (r.pitcherId === pick.pitcherId) c.ownSaved = ownSaved
    }
    return c
  }

  // Compare pool: target + all board rows (+ MLB board rows if MiLB so prospects can compare directly against MLB arms!)
  const poolMap = new Map<number, CompareCandidate>()
  poolMap.set(pick.pitcherId, candFrom(pick, level, avgExt))
  for (const r of board.rows) if (!poolMap.has(r.pitcherId)) poolMap.set(r.pitcherId, candFrom(r, level))
  if (milb && mlbBoard) {
    for (const r of mlbBoard.rows) if (!poolMap.has(r.pitcherId)) poolMap.set(r.pitcherId, candFrom(r, 'mlb'))
  }
  const boardExts = board.rows.map(r => mechByPitcher.get(r.pitcherId)?.ext).filter((v): v is number => v != null)
  const avgBoardExt = mean(boardExts)

  // MiLB -> MLB translation block
  let translation: TranslationData | null = null
  if (milb && mlbGridHit && mlbRead) {
    const mlbNearRows = mlbRows.filter(r => Math.hypot(r.hb - pick.hb, r.ivb - pick.ivb) <= 1.5 && r.velo != null)
    const mlbVeloAtShape = mean(mlbNearRows.map(r => r.velo as number))
    const veloDiffMlb = pick.velo != null && mlbVeloAtShape != null ? pick.velo - mlbVeloAtShape : null
    // Speed-band whiff from MLB bins if available (using current bins only if MLB, otherwise read directly from board rows at his speed)
    const mlbSpeedMatches =
      pick.velo != null
        ? mlbNearRows.filter(r => r.velo != null && Math.abs((r.velo as number) - pick.velo!) <= 1.5)
        : []
    const spSw = mlbSpeedMatches.reduce((s, r) => s + r.ownRaw.n.swings, 0)
    const spWh = mlbSpeedMatches.reduce((s, r) => s + (r.ownRaw.whiff != null ? r.ownRaw.whiff * r.ownRaw.n.swings : 0), 0)
    const atSpeedWhiff = spSw >= 40 ? spWh / spSw : null

    const tr =
      pick.translation ??
      translate({
        levelLabel: LEVEL_SHORT[level],
        level: {
          saved: pick.shape.saved ?? pick.shapeRaw.saved,
          whiff: pick.shape.whiff ?? pick.shapeRaw.whiff,
          pitches: pick.shapeRaw.pitches,
        },
        levelAvgWhiff: board.league.whiff,
        mlb: { saved: mlbRead.saved, whiff: mlbRead.whiff, pitches: mlbRead.pitches },
        mlbAvgWhiff: mlbGridHit.league.whiff,
        speed: veloDiffMlb != null ? { veloDiff: veloDiffMlb, atSpeedWhiff, allWhiff: mlbRead.whiff, swings: spSw } : null,
      })

    translation = {
      status: tr.status,
      levelLabel: LEVEL_SHORT[level],
      mlbSeason,
      mlbRead,
      mlbLeague: {
        whiff: mlbGridHit.league.whiff,
        woba: mlbGridHit.league.woba,
        xwoba: mlbGridHit.league.xwoba,
        avg: mlbGridHit.league.avg,
        slg: mlbGridHit.league.slg,
        runs100: mlbGridHit.league.runs100,
      },
      veloDiffMlb,
      mlbVeloAtShape,
      atSpeedWhiff,
      allSpeedWhiff: mlbRead.whiff,
      atSpeedSwings: spSw,
      mlbPercentiles: {
        velo: pctRank(mlbVelos, pick.velo),
        ivb: pctRank(mlbIvbs, pick.ivb),
        hb: pctRank(mlbHbs, pick.hb),
        slot: pctRank(mlbSlots, pick.slot),
      },
      mlbComps: similarComps,
      mlbCompass: compassOf(mlbGridHit.grid, mlbGridHit.league, pick.hb, pick.ivb, measure),
      mlbCompassDetail: buildCompassDetail(mlbGridHit.grid, mlbGridHit.league),
      crossLevels: crossLevelReps.filter((x): x is CrossLevelRow => x != null),
    }
  }

  // Silence unused imports if BAND_SOLID or measuresOf/runsSaved/windowSums needed by helpers
  void BAND_SOLID
  void measuresOf
  void runsSaved
  void windowSums

  return {
    pitcherId: pick.pitcherId,
    name: pick.name,
    hand,
    level,
    levelShort: LEVEL_SHORT[level],
    season: board.season,
    type,
    typeName: PITCH_NAMES[type] ?? type,
    club: resolveClub(level, pick.teamAbbr),
    role: pick.role,
    owned: pick.owned,
    seasonLine: pick.stats,
    arsenal,
    shapeMetrics,
    resultMetrics,
    spread: { sdIvb: pick.sdIvb, sdHb: pick.sdHb, pitches: pick.pitches },
    gapTable,
    matchedFit: activeReportPitch?.matched ?? null,
    rideRunFit: activeReportPitch?.rideRun ?? null,
    fitR: activeReportPitch?.R ?? pick.fit?.R ?? null,
    ownSavedFit: ownSaved,
    compass,
    compassDetail,
    releaseSpots,
    approach: { vaa, vaaVsHeight, haa, spin: avgSpin != null ? Math.round(avgSpin) : null, ext: avgExt, relZ: avgRelZ, relX: avgRelX },
    upgrades,
    similarComps,
    sameLevelComps,
    months,
    trail: report?.trail ?? [],
    changes,
    usageShifts,
    separations: sepShifts,
    inflections,
    v2: {
      rideStrip: activeV2?.ride ?? null,
      veloStrip: activeV2?.velo ?? null,
      lastOutings: activeV2?.lastOutings ?? [],
      fatigue: activeV2?.fatigue ?? null,
      countShift: activeV2?.countShift ?? null,
      relBreak: activeV2?.relBreak ?? null,
      useByCount: activeV2?.useByCount ?? null,
      luck: v2?.luck ?? null,
    },
    expectedMove: (report?.pitches ?? []).map(p => ({
      type: p.type,
      name: PITCH_NAMES[p.type] ?? p.type,
      pitches: p.pitches,
      ivbVsExp: p.ivbVsExp,
      hbVsExp: p.hbVsExp,
    })),
    gapParts: activeReportPitch?.parts ?? null,
    veloBands: vBands,
    slotBands: sBands,
    contact: ct,
    loc,
    shapeWhiff,
    veloMark: pick.velo != null ? Math.floor(pick.velo / 2) * 2 : null,
    slotMark: pick.slot != null ? Math.floor(pick.slot / 10) * 10 : null,
    comparePool: [...poolMap.values()],
    boardAvg: {
      hb: mean(boardHbs) ?? 0,
      ivb: mean(boardIvbs) ?? 0,
      velo: mean(boardVelos),
      slot: mean(boardSlots),
      ext: avgBoardExt,
      distToBase: distToBaseOf(avgBoardExt),
      whiff: leagueWhiffAligned,
      xwoba: board.league.xwoba,
      woba: board.league.woba,
    },
    translation,
    envelopePool,
    deepContext,
    shapeSituations,
    crossLevels: crossLevelReps.filter((x): x is CrossLevelRow => x != null),
    initialMatchup,
    flightMonths: activeMonthsRaw,
    statcastReality,
  }
}
