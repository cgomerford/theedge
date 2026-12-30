import 'server-only'
// src/lib/lab-profile/hitter-swing.ts
//
// Cloud SQL loader for the Batting Lab Swing Adaptation & Correlation Lab.
// Joins public.pitch_swing directly to public.games and public.statcast_pitches (100% swing match)
// to compute situational swing adaptations (count, pitch type, height, platoon, runners),
// Timing Fan bands, 4 live Pearson/OLS physics correlations, monthly trends, and 3-season evolution.

import { getGcpSqlPool, isGcpSqlBackedOff, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { pitchLabel } from '@/lib/lab/pitch-meta'
import { approachAngle } from './approach'
import { competitiveCut, isCompetitive } from './competitive'
import { getSeasonProfile, getStoredPitches, hourly } from './data'
import { isWhiff } from './stats'

const db = () => {
  const p = getGcpSqlPool()
  if (!p) throw new Error(isGcpSqlBackedOff() ? '[hitter-swing] Cloud SQL proxy unreachable (backoff active)' : '[hitter-swing] Cloud SQL is not configured')
  return p
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}

export type SwingMetricBar = {
  key: string
  label: string
  val: number | null
  fmt: string
  league: string
  pct: number | null
  note: string
}

export type SwingPoint = {
  batSpeed: number
  swingLen: number | null
  attackAngle: number | null
  attackDir: number | null
  swingTilt: number | null
  contactX: number | null
  contactY: number | null
  missIn: number | null
  exitVelo: number | null
  hard: boolean
  barrel: boolean
  whiff: boolean
  family: 'fb' | 'brk' | 'off' | 'other'
  pitchType: string | null
  twoStrike: boolean
}

export type SwingSplitRow = {
  key: string
  label: string
  pitchCode?: string
  swings: number
  batSpeed: number | null
  fastPct: number | null
  swingLen: number | null
  attackAngle: number | null
  attackDir: number | null
  swingTilt: number | null
  contactY: number | null
  missIn: number | null
  whiffPct: number | null
  hardPct: number | null
  barrelPct: number | null
  avgEv: number | null
  xwoba: number | null
  /** balls in play, and how many were hard-hit: what hard-hit% is made of */
  bip: number
  hardN: number
  /** average approach angle of the pitches he swung at here, degrees; null when none carries flight terms */
  pitchAngle: number | null
}

export type TimingBand = {
  key: 'early' | 'middle' | 'deep'
  label: string
  range: string
  swings: number
  share: number
  attackAngle: number | null
  attackDir: number | null
  avgEv: number | null
  hardPct: number | null
  barrelPct: number | null
  xwoba: number | null
}

export type AttackWindowRow = {
  key: 'flat' | 'ideal' | 'loft' | 'steep'
  label: string
  rangeNote: string
  swings: number
  share: number
  whiffPct: number | null
  avgEv: number | null
  hardPct: number | null
  barrelPct: number | null
  avgLa: number | null
  xwoba: number | null
}

export type PitchFamilyCoachRow = {
  key: 'fb' | 'brk' | 'off'
  label: string
  swings: number
  avgAttack: number | null
  avgBatSpeed: number | null
  avgDepth: number | null
  bestWindowLabel: string | null
  bestWindowXwoba: number | null
  bestWindowHard: number | null
  outsideXwoba: number | null
  summary: string
}

export type SwingCorr = {
  key: 'depth_aa' | 'len_miss' | 'len_bs' | 'bs_ev'
  title: string
  subtitle: string
  plainExplain: string
  lowCompare: string | null
  highCompare: string | null
  highlightLabel: string
  xLabel: string
  yLabel: string
  xUnit: string
  yUnit: string
  r: number | null
  slope: number | null
  intercept: number | null
  n: number
  takeaway: string
  pts: [number, number, boolean][] // [x, y, highlight]
}

export type SwingSeasonRow = {
  season: number
  swings: number
  batSpeed: number | null
  fastPct: number | null
  swingLen: number | null
  attackAngle: number | null
  swingTilt: number | null
  contactY: number | null
  missIn: number | null
}

export type HitterSwingPayload = {
  season: number
  swings: number
  poolN: number
  baseline: SwingSplitRow
  leagueAvg: {
    batSpeed: number | null
    swingLen: number | null
    attackAngle: number | null
    swingTilt: number | null
  }
  bars: SwingMetricBar[]
  contexts: SwingSplitRow[]
  byCount: SwingSplitRow[]
  byPitch: SwingSplitRow[]
  byHeightHand: SwingSplitRow[]
  months: SwingSplitRow[]
  seasons: SwingSeasonRow[]
  timingBands: TimingBand[]
  attackWindows: AttackWindowRow[]
  familyCoaching: PitchFamilyCoachRow[]
  correlations: SwingCorr[]
  fanPoints: SwingPoint[]
}

type LeagueDist = {
  poolN: number
  batSpeed: number[]
  fastPct: number[]
  swingLen: number[]
  attackAngle: number[]
  attackDir: number[]
  swingTilt: number[]
  contactY: number[]
  missIn: number[]
}

const MONTH_NAME: Record<string, string> = {
  '03': 'Mar', '04': 'Apr', '05': 'May', '06': 'Jun', '07': 'Jul', '08': 'Aug', '09': 'Sep', '10': 'Oct',
}
const FASTBALLS = new Set(['FF', 'SI', 'FC', 'FA'])
const BREAKING = new Set(['SL', 'ST', 'CU', 'KC', 'SV', 'CS', 'KN'])
const OFFSPEED = new Set(['CH', 'FS', 'FO', 'SC'])

const leagueSwingDist = (season: number) =>
  hourly(`hitter-swing-dist:v3:${season}`, async (): Promise<LeagueDist> => {
    const r = await db().query(
      `WITH s AS (
         SELECT batter_id, bat_speed, swing_length,
                attack_angle, attack_direction, swing_tilt, contact_y_in, miss_in, exit_velo
           FROM public.pitch_swing
          WHERE season = $1 AND bat_speed IS NOT NULL
       ),
       cut AS (
         SELECT batter_id, percentile_cont(0.1) WITHIN GROUP (ORDER BY bat_speed) AS lo FROM s GROUP BY batter_id
       ),
       comp AS (
         SELECT s.*
           FROM s JOIN cut USING (batter_id)
          WHERE bat_speed >= cut.lo OR (bat_speed >= 60 AND exit_velo >= 90)
       )
       SELECT batter_id,
              count(*)::int AS n,
              avg(bat_speed)::float8 AS bs,
              avg(CASE WHEN bat_speed >= 75 THEN 1.0 ELSE 0.0 END)::float8 AS fast_pct,
              avg(swing_length)::float8 AS sl,
              avg(attack_angle)::float8 AS aa,
              avg(attack_direction)::float8 AS ad,
              avg(swing_tilt)::float8 AS st,
              avg(contact_y_in)::float8 AS cy,
              avg(miss_in)::float8 AS miss
         FROM comp
        GROUP BY batter_id
       HAVING count(*) >= 100
        LIMIT 1200`,
      [season],
    )
    noteGcpSqlSuccess()
    const collect = (k: string) =>
      r.rows.map(x => num(x[k])).filter((v): v is number => v != null).sort((a, b) => a - b)

    return {
      poolN: r.rows.length,
      batSpeed: collect('bs'),
      fastPct: collect('fast_pct'),
      swingLen: collect('sl'),
      attackAngle: collect('aa'),
      attackDir: collect('ad'),
      swingTilt: collect('st'),
      contactY: collect('cy'),
      missIn: collect('miss'),
    }
  })

function pctOf(arr: number[], v: number | null, lowerBetter: boolean | null): number | null {
  if (v == null || !arr.length || lowerBetter === null) return null
  let below = 0, ties = 0
  for (const x of arr) {
    if (x < v) below++
    else if (x === v) ties++
  }
  const share = (below + ties * 0.5) / arr.length
  return Math.max(0, Math.min(99, Math.round((lowerBetter ? 1 - share : share) * 99)))
}

const med = (arr: number[]): number | null => (arr.length ? arr[Math.floor(arr.length / 2)] : null)
const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

type RawSwingRow = {
  date: string | null
  pt: string | null
  family: 'fb' | 'brk' | 'off' | 'other'
  balls: number | null
  strikes: number | null
  pThrows: 'L' | 'R' | null
  plateZ: number | null
  szTop: number | null
  szBot: number | null
  runnersOn: boolean
  bs: number
  fast: boolean
  sl: number | null
  aa: number | null
  ad: number | null
  st: number | null
  cx: number | null
  cy: number | null
  miss: number | null
  ev: number | null
  /** exit speed of any contact, fouls included: only used to tell a full swing from a check swing */
  rawEv: number | null
  la: number | null
  bip: boolean
  comp: boolean
  whiff: boolean
  hard: boolean
  barrel: boolean
  xwoba: number | null
  pa: number | null
}

function summarize(key: string, label: string, rows: RawSwingRow[], pitchCode?: string): SwingSplitRow {
  const bs: number[] = [], sl: number[] = [], aa: number[] = [], ad: number[] = [], st: number[] = [], cy: number[] = [], ms: number[] = [], evs: number[] = [], xws: number[] = [], pas: number[] = []
  let compN = 0, fast = 0, wh = 0, hard = 0, brl = 0, bip = 0
  for (const r of rows) {
    if (r.comp) {
      compN++
      bs.push(r.bs)
      if (r.fast) fast++
      if (r.sl != null) sl.push(r.sl)
      if (r.aa != null) aa.push(r.aa)
      if (r.ad != null) ad.push(r.ad)
      if (r.st != null) st.push(r.st)
      if (r.cy != null) cy.push(r.cy)
      if (r.miss != null) ms.push(r.miss)
    }
    if (r.whiff) wh++
    if (r.pa != null) pas.push(r.pa)
    if (r.bip) bip++
    if (r.bip && r.ev != null) {
      evs.push(r.ev)
      if (r.hard) hard++
      if (r.barrel) brl++
    }
    if (r.xwoba != null) xws.push(r.xwoba)
  }
  const n = rows.length
  return {
    key,
    label,
    pitchCode,
    swings: compN,
    batSpeed: mean(bs),
    fastPct: compN ? fast / compN : null,
    swingLen: mean(sl),
    attackAngle: mean(aa),
    attackDir: mean(ad),
    swingTilt: mean(st),
    contactY: mean(cy),
    missIn: mean(ms),
    whiffPct: n >= 10 ? wh / n : null,
    hardPct: bip >= 8 ? hard / bip : null,
    barrelPct: evs.length >= 8 ? brl / evs.length : null,
    avgEv: evs.length >= 6 ? mean(evs) : null,
    xwoba: xws.length >= 8 ? mean(xws) : null,
    bip,
    hardN: hard,
    pitchAngle: mean(pas),
  }
}

function olsCorr(pairs: [number, number, boolean][]): { r: number | null; slope: number | null; intercept: number | null } {
  const n = pairs.length
  if (n < 20) return { r: null, slope: null, intercept: null }
  let sx = 0, sy = 0
  for (const [x, y] of pairs) { sx += x; sy += y }
  const mx = sx / n, my = sy / n
  let sxx = 0, syy = 0, sxy = 0
  for (const [x, y] of pairs) {
    const dx = x - mx, dy = y - my
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy
  }
  if (sxx <= 1e-9 || syy <= 1e-9) return { r: null, slope: null, intercept: null }
  const r = sxy / Math.sqrt(sxx * syy)
  const slope = sxy / sxx
  const intercept = my - slope * mx
  return { r, slope, intercept }
}

function samplePairs(pairs: [number, number, boolean][], maxN = 220): [number, number, boolean][] {
  if (pairs.length <= maxN) return pairs
  const step = Math.ceil(pairs.length / maxN)
  return pairs.filter((_, i) => i % step === 0).slice(0, maxN)
}

export async function getHitterSwingProfile(batterId: number, season: number): Promise<HitterSwingPayload | null> {
  try {
    const seasonProf = await getSeasonProfile('hitting', batterId)   // the season line every tab's headline rates are read from
    const [swRes, stored, dist, yrRes] = await Promise.all([
      db().query(
        `SELECT ps.game_pk, ps.at_bat_number, ps.pitch_number, g.game_date::text AS game_date,
                ps.description, ps.bat_speed, ps.swing_length,
                ps.attack_angle, ps.attack_direction, ps.swing_tilt,
                ps.contact_x_in, ps.contact_y_in, ps.miss_in,
                ps.exit_velo, ps.launch_angle
           FROM public.pitch_swing ps
           LEFT JOIN public.games g ON g.game_pk = ps.game_pk
          WHERE ps.season = $1 AND ps.batter_id = $2 AND ps.bat_speed IS NOT NULL
          LIMIT 5000`,
        [season, batterId],
      ),
      getStoredPitches('hitting', batterId),
      leagueSwingDist(season),
      db().query(
        `WITH s AS (
           SELECT season, bat_speed, swing_length,
                  attack_angle, swing_tilt, contact_y_in, miss_in, exit_velo
             FROM public.pitch_swing
            WHERE batter_id = $1 AND bat_speed IS NOT NULL
         ),
         cut AS (
           SELECT season, percentile_cont(0.1) WITHIN GROUP (ORDER BY bat_speed) AS lo FROM s GROUP BY season
         ),
         comp AS (
           SELECT s.*
             FROM s JOIN cut USING (season)
            WHERE bat_speed >= cut.lo OR (bat_speed >= 60 AND exit_velo >= 90)
         )
         SELECT season,
                count(*)::int AS n,
                avg(bat_speed)::float8 AS bs,
                avg(CASE WHEN bat_speed >= 75 THEN 1.0 ELSE 0.0 END)::float8 AS fast_pct,
                avg(swing_length)::float8 AS sl,
                avg(attack_angle)::float8 AS aa,
                avg(swing_tilt)::float8 AS st,
                avg(contact_y_in)::float8 AS cy,
                avg(miss_in)::float8 AS miss
           FROM comp
          GROUP BY season
          ORDER BY season DESC
          LIMIT 5`,
        [batterId],
      ),
    ])
    noteGcpSqlSuccess()
    if (!swRes.rows.length) return null

    const pMeta = new Map<string, {
      date: string
      pt: string | null
      balls: number | null
      strikes: number | null
      pThrows: 'L' | 'R' | null
      plateZ: number | null
      szTop: number | null
      szBot: number | null
      runnersOn: boolean
      xwoba: number | null
      barrel: boolean
      pa: number | null
    }>()
    for (const p of stored?.rawBat?.pitches ?? []) {
      if (p.gamePk == null || p.atBatNumber == null || p.pitchNumber == null) continue
      pMeta.set(`${p.gamePk}:${p.atBatNumber}:${p.pitchNumber}`, {
        date: p.date,
        pt: p.pitchType || null,
        balls: p.balls,
        strikes: p.strikes,
        pThrows: p.pitcherThrows === 'L' ? 'L' : p.pitcherThrows === 'R' ? 'R' : null,
        plateZ: Number.isFinite(p.plateZ) ? p.plateZ : null,
        szTop: p.szTop,
        szBot: p.szBot,
        runnersOn: Boolean(p.onBase?.first || p.onBase?.second || p.onBase?.third),
        xwoba: p.xwoba,
        barrel: p.lsa === 6,
        pa: approachAngle(p.traj),
      })
    }

    const tracked: RawSwingRow[] = []
    for (const r of swRes.rows) {
      const bs = num(r.bat_speed)
      if (bs == null) continue
      const m = pMeta.get(`${r.game_pk}:${r.at_bat_number}:${r.pitch_number}`)
      const pt = m?.pt ?? null
      const family: RawSwingRow['family'] =
        pt && FASTBALLS.has(pt) ? 'fb' : pt && BREAKING.has(pt) ? 'brk' : pt && OFFSPEED.has(pt) ? 'off' : 'other'
      const desc = String(r.description ?? '')
      const bip = desc === 'hit_into_play'
      // Only balls in play count toward exit velocity, launch angle, hard-hit%, and barrels.
      // Fouls also carry Hawk-Eye exit_velo in pitch_swing and would drag Hard-Hit% down sharply.
      const ev = bip ? num(r.exit_velo) : null
      const la = bip ? num(r.launch_angle) : null
      const whiff = isWhiff(desc)
      const barrel =
        bip &&
        (m?.barrel ??
          (ev != null &&
            la != null &&
            ev >= 98 &&
            la >= Math.max(8, 26 - (ev - 98) * 2) &&
            la <= Math.min(50, 30 + (ev - 98) * 3)))
      tracked.push({
        date: (r.game_date ? String(r.game_date) : null) ?? m?.date ?? null,
        pt,
        family,
        balls: m?.balls ?? null,
        strikes: m?.strikes ?? null,
        pThrows: m?.pThrows ?? null,
        plateZ: m?.plateZ ?? null,
        szTop: m?.szTop ?? null,
        szBot: m?.szBot ?? null,
        runnersOn: m?.runnersOn ?? false,
        bs,
        fast: bs >= 75,
        sl: num(r.swing_length),
        aa: num(r.attack_angle),
        ad: num(r.attack_direction),
        st: num(r.swing_tilt),
        cx: num(r.contact_x_in),
        cy: num(r.contact_y_in),
        miss: num(r.miss_in),
        ev,
        rawEv: num(r.exit_velo),
        la,
        bip,
        comp: true,
        whiff,
        hard: ev != null && ev >= 95,
        barrel,
        xwoba: m?.xwoba ?? null,
        pa: m?.pa ?? null,
      })
    }

    // Swing shape is averaged over full swings only (competitive.ts). Exit speed, hard-hit and barrels use balls in play only.
    const cut = competitiveCut(tracked.map(r => r.bs))
    for (const r of tracked) r.comp = isCompetitive(r.bs, r.rawEv, cut)
    const all: RawSwingRow[] = tracked
    const compRows: RawSwingRow[] = tracked.filter(r => r.comp)
    if (!compRows.length) return null

    const baseline = summarize('all', 'Season baseline', all)
    // Headline figures are the season line's own, so Swing, Contact, Statcast and Trends print the same number. A few balls in play have no bat speed
    // and so are missing from the rows above; the counts beside hard-hit% come from the full log.
    const line = seasonProf?.season === season ? seasonProf.stats : null
    if (line) {
      baseline.batSpeed = line.batSpeed ?? baseline.batSpeed
      baseline.whiffPct = line.whiff ?? baseline.whiffPct
      baseline.hardPct = line.hh ?? baseline.hardPct
      baseline.barrelPct = line.brl ?? baseline.barrelPct
      baseline.avgEv = line.ev ?? baseline.avgEv
    }
    const inPlay = new Map((stored?.rawBat?.pitches ?? []).filter(p => p.description === 'hit_into_play').map(p => [`${p.gamePk}:${p.atBatNumber}:${p.pitchNumber}`, p]))
    if (inPlay.size) {
      baseline.bip = inPlay.size
      baseline.hardN = [...inPlay.values()].filter(p => p.launchSpeed != null && p.launchSpeed >= 95).length
    }
    const isHigh = (r: RawSwingRow) => r.plateZ != null && r.szTop != null && r.szBot != null && r.plateZ >= r.szTop - (r.szTop - r.szBot) / 3
    const isLow = (r: RawSwingRow) => r.plateZ != null && r.szTop != null && r.szBot != null && r.plateZ <= r.szBot + (r.szTop - r.szBot) / 3
    const isMid = (r: RawSwingRow) => r.plateZ != null && r.szTop != null && r.szBot != null && !isHigh(r) && !isLow(r)

    const contexts = [
      baseline,
      summarize('fb', 'Fastballs', all.filter(r => r.family === 'fb')),
      summarize('brk', 'Breaking', all.filter(r => r.family === 'brk')),
      summarize('off', 'Offspeed', all.filter(r => r.family === 'off')),
      summarize('two', 'Two Strikes', all.filter(r => r.strikes === 2)),
      summarize('ahead', 'Hitter Ahead', all.filter(r => r.balls != null && r.strikes != null && r.balls > r.strikes)),
      summarize('vsR', 'vs RHP', all.filter(r => r.pThrows === 'R')),
      summarize('vsL', 'vs LHP', all.filter(r => r.pThrows === 'L')),
      summarize('high', 'High Zone', all.filter(isHigh)),
      summarize('low', 'Low Zone', all.filter(isLow)),
    ].filter(c => c.key === 'all' || c.swings >= 15)

    const byCount = [
      summarize('0-0', 'First pitch (0-0)', all.filter(r => r.balls === 0 && r.strikes === 0)),
      summarize('ahead', 'Hitter ahead', all.filter(r => r.balls != null && r.strikes != null && r.balls > r.strikes)),
      summarize('even', 'Even (1-1, 2-2)', all.filter(r => r.balls != null && r.balls > 0 && r.balls === r.strikes)),
      summarize('behind', 'Pitcher ahead (0-1, 1-2)', all.filter(r => r.balls != null && r.strikes != null && r.strikes > r.balls && r.strikes < 2)),
      summarize('two', 'Two strikes (protect)', all.filter(r => r.strikes === 2)),
      summarize('risp', 'Runners on base', all.filter(r => r.runnersOn)),
      summarize('empty', 'Bases empty', all.filter(r => !r.runnersOn)),
    ].filter(c => c.swings >= 10)

    const pitchMap = new Map<string, RawSwingRow[]>()
    for (const r of all) {
      if (!r.pt || r.pt === 'PO' || r.pt === 'UN') continue
      const arr = pitchMap.get(r.pt)
      if (arr) arr.push(r)
      else pitchMap.set(r.pt, [r])
    }
    const byPitch = [...pitchMap.entries()]
      .filter(([, rs]) => rs.length >= 12)
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 10)
      .map(([pt, rs]) => summarize(pt, pitchLabel(pt), rs, pt))

    const byHeightHand = [
      summarize('high', 'High third (up in zone)', all.filter(isHigh)),
      summarize('mid', 'Middle third', all.filter(isMid)),
      summarize('low', 'Low third (down in zone)', all.filter(isLow)),
      summarize('vsR', 'vs Right-handed pitchers', all.filter(r => r.pThrows === 'R')),
      summarize('vsL', 'vs Left-handed pitchers', all.filter(r => r.pThrows === 'L')),
    ].filter(c => c.swings >= 15)

    const byM = new Map<string, RawSwingRow[]>()
    for (const r of all) {
      if (!r.date) continue
      const ym = r.date.slice(0, 7)
      const arr = byM.get(ym)
      if (arr) arr.push(r)
      else byM.set(ym, [r])
    }
    const months = [...byM.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ym, rs]) => summarize(ym, MONTH_NAME[ym.slice(5, 7)] ?? ym, rs))
      .filter(m => m.swings >= 15)

    const seasons: SwingSeasonRow[] = yrRes.rows.map(r => ({
      season: Number(r.season),
      swings: Number(r.n ?? 0),
      batSpeed: num(r.bs),
      fastPct: num(r.fast_pct),
      swingLen: num(r.sl),
      attackAngle: num(r.aa),
      swingTilt: num(r.st),
      contactY: num(r.cy),
      missIn: num(r.miss),
    }))

    // Timing Bands (Out Front >= 36", Middle 24"-36", Deep < 24")
    // Full swings only: a check swing has no timing to speak of, and the bands then add up to the swing count at the top of the tab.
    const withCy = compRows.filter(r => r.cy != null)
    const totCy = Math.max(1, withCy.length)
    const mkBand = (key: TimingBand['key'], label: string, range: string, rs: RawSwingRow[]): TimingBand => {
      const s = summarize(key, label, rs)
      return {
        key,
        label,
        range,
        swings: rs.length,
        share: rs.length / totCy,
        attackAngle: s.attackAngle,
        attackDir: s.attackDir,
        avgEv: s.avgEv,
        hardPct: s.hardPct,
        barrelPct: s.barrelPct,
        xwoba: s.xwoba,
      }
    }
    const timingBands: TimingBand[] = [
      mkBand('early', 'Out Front (Early)', '36"+ out front', withCy.filter(r => r.cy! >= 36)),
      mkBand('middle', 'Middle (On Time)', '24" to 36"', withCy.filter(r => r.cy! >= 24 && r.cy! < 36)),
      mkBand('deep', 'Deep (Late)', 'Under 24"', withCy.filter(r => r.cy! < 24)),
    ]

    // Coaching Attack-Angle Windows ("When his path lands in each window, here is what happens")
    const withAa = compRows.filter(r => r.aa != null)
    const totAa = Math.max(1, withAa.length)
    const aaDefs: { key: AttackWindowRow['key']; label: string; rangeNote: string; test: (v: number) => boolean }[] = [
      { key: 'flat', label: 'Flat / Downward', rangeNote: 'Under 5° attack', test: v => v < 5 },
      { key: 'ideal', label: 'Slight Upswing', rangeNote: '5° to 15° attack', test: v => v >= 5 && v < 15 },
      { key: 'loft', label: 'Lofted Path', rangeNote: '15° to 25° attack', test: v => v >= 15 && v < 25 },
      { key: 'steep', label: 'Steep Uppercut', rangeNote: '25°+ attack', test: v => v >= 25 },
    ]
    const attackWindows: AttackWindowRow[] = aaDefs.map(d => {
      const rs = withAa.filter(r => d.test(r.aa!))
      const s = summarize(d.key, d.label, rs)
      const las = rs.map(r => r.la).filter((v): v is number => v != null)
      return {
        key: d.key,
        label: d.label,
        rangeNote: d.rangeNote,
        swings: rs.length,
        share: rs.length / totAa,
        whiffPct: s.whiffPct,
        avgEv: s.avgEv,
        hardPct: s.hardPct,
        barrelPct: s.barrelPct,
        avgLa: las.length >= 5 ? mean(las) : null,
        xwoba: s.xwoba,
      }
    })

    const familyCoaching: PitchFamilyCoachRow[] = (
      [
        ['fb', 'Fastballs'],
        ['brk', 'Breaking'],
        ['off', 'Offspeed'],
      ] as const
    ).map(([famKey, famLabel]) => {
      const famRows = withAa.filter(r => r.family === famKey)
      const famSum = summarize(famKey, famLabel, famRows)
      const winStats = aaDefs
        .map(d => {
          const rs = famRows.filter(r => d.test(r.aa!))
          return { def: d, rs, sum: summarize(d.key, d.label, rs) }
        })
        .filter(w => w.rs.length >= 12 && w.sum.xwoba != null)
      winStats.sort((a, b) => (b.sum.xwoba ?? 0) - (a.sum.xwoba ?? 0))
      const best = winStats[0] ?? null
      const outsideRows = best ? famRows.filter(r => !best.def.test(r.aa!)) : []
      const outsideSum = summarize('out', 'Outside', outsideRows)
      const summary = best
        ? `When his path catches ${famLabel.toLowerCase()} in the ${best.def.rangeNote} window (${best.rs.length} swings), he produces ${best.sum.xwoba?.toFixed(3).replace(/^0/, '')} xwOBA${best.sum.hardPct != null ? ` and ${Math.round(best.sum.hardPct * 100)}% hard contact` : ''}${outsideSum.xwoba != null ? ` vs ${outsideSum.xwoba.toFixed(3).replace(/^0/, '')} outside it` : ''}.`
        : `Building sample across ${famLabel.toLowerCase()} attack-angle windows (${famRows.length} tracked swings).`
      return {
        key: famKey,
        label: famLabel,
        swings: famRows.length,
        avgAttack: famSum.attackAngle,
        avgBatSpeed: famSum.batSpeed,
        avgDepth: famSum.contactY,
        bestWindowLabel: best ? `${best.def.label} (${best.def.rangeNote})` : null,
        bestWindowXwoba: best?.sum.xwoba ?? null,
        bestWindowHard: best?.sum.hardPct ?? null,
        outsideXwoba: outsideSum.xwoba,
        summary,
      }
    })

    // Helper: compare bottom third vs top third of X so every correlation is immediately understandable
    const thirdCompare = (
      pts: [number, number, boolean][],
      xUnit: string,
      yUnit: string,
      lowName: string,
      highName: string,
    ): { lowCompare: string | null; highCompare: string | null } => {
      if (pts.length < 24) return { lowCompare: null, highCompare: null }
      const sorted = [...pts].sort((a, b) => a[0] - b[0])
      const k = Math.max(8, Math.floor(sorted.length / 3))
      const lo = sorted.slice(0, k)
      const hi = sorted.slice(-k)
      const loX = mean(lo.map(p => p[0]))!
      const loY = mean(lo.map(p => p[1]))!
      const hiX = mean(hi.map(p => p[0]))!
      const hiY = mean(hi.map(p => p[1]))!
      return {
        lowCompare: `${lowName} (avg ${loX.toFixed(1)}${xUnit}): avg ${loY.toFixed(1)}${yUnit}`,
        highCompare: `${highName} (avg ${hiX.toFixed(1)}${xUnit}): avg ${hiY.toFixed(1)}${yUnit}`,
      }
    }

    // 4 Real Physics Correlations (use competitive swings so check swings don't skew mechanics slopes)
    const pDepthAa = compRows.filter(r => r.cy != null && r.aa != null).map(r => [r.cy!, r.aa!, r.barrel] as [number, number, boolean])
    const pLenMiss = compRows.filter(r => r.sl != null && r.miss != null).map(r => [r.sl!, r.miss!, r.miss! >= 4] as [number, number, boolean])
    const pLenBs = compRows.filter(r => r.sl != null).map(r => [r.sl!, r.bs, r.fast] as [number, number, boolean])
    const pBsEv = compRows.filter(r => r.bip && r.ev != null).map(r => [r.bs, r.ev!, r.barrel] as [number, number, boolean])

    const cDepthAa = olsCorr(pDepthAa)
    const cLenMiss = olsCorr(pLenMiss)
    const cLenBs = olsCorr(pLenBs)
    const cBsEv = olsCorr(pBsEv)

    const correlations: SwingCorr[] = [
      {
        key: 'depth_aa',
        title: 'Timing and lift',
        subtitle: 'Contact depth vs Attack angle',
        plainExplain: 'Does catching the ball further out in front go with a steeper upward path? Each dot is one swing; the black line shows the average trend.',
        ...thirdCompare(pDepthAa, '"', '°', 'Deepest third', 'Most out-front third'),
        highlightLabel: 'Barrel',
        xLabel: 'Contact depth (in)',
        yLabel: 'Attack angle (°)',
        xUnit: '"',
        yUnit: '°',
        ...cDepthAa,
        n: pDepthAa.length,
        takeaway:
          cDepthAa.slope != null
            ? `Contact 6 in further out front goes with an attack angle ${Math.abs(cDepthAa.slope * 6).toFixed(1)}° ${cDepthAa.slope >= 0 ? 'higher' : 'lower'}.`
            : 'Insufficient sample.',
        pts: samplePairs(pDepthAa),
      },
      {
        key: 'len_miss',
        title: 'Longer swings and bigger misses',
        subtitle: 'Swing length vs Miss distance on whiffs',
        plainExplain: 'On swings that missed: do his longer swings miss by more?',
        ...thirdCompare(pLenMiss, ' ft', '"', 'Shortest swings', 'Longest swings'),
        highlightLabel: '4+ in miss',
        xLabel: 'Swing length (ft)',
        yLabel: 'Miss distance (in)',
        xUnit: ' ft',
        yUnit: '"',
        ...cLenMiss,
        n: pLenMiss.length,
        takeaway:
          cLenMiss.slope != null
            ? `Among swings that missed, one 1 ft longer goes with a miss ${Math.abs(cLenMiss.slope).toFixed(1)} in ${cLenMiss.slope >= 0 ? 'bigger' : 'smaller'} on average.`
            : 'Insufficient whiff sample.',
        pts: samplePairs(pLenMiss),
      },
      {
        key: 'len_bs',
        title: 'Longer swings and bat speed',
        subtitle: 'Swing length vs Bat speed',
        plainExplain: 'Do his longer swings also tend to be his faster ones?',
        ...thirdCompare(pLenBs, ' ft', ' mph', 'Shortest swings', 'Longest swings'),
        highlightLabel: '75+ mph fast swing',
        xLabel: 'Swing length (ft)',
        yLabel: 'Bat speed (mph)',
        xUnit: ' ft',
        yUnit: ' mph',
        ...cLenBs,
        n: pLenBs.length,
        takeaway:
          cLenBs.slope != null
            ? `Swings 1 ft longer average ${Math.abs(cLenBs.slope).toFixed(1)} mph ${cLenBs.slope >= 0 ? 'faster' : 'slower'}.`
            : 'Insufficient sample.',
        pts: samplePairs(pLenBs),
      },
      {
        key: 'bs_ev',
        title: 'Bat speed and exit speed',
        subtitle: 'Bat speed vs Exit velocity',
        plainExplain: 'On balls he put in play: how his bat speed and the ball’s exit speed go together.',
        ...thirdCompare(pBsEv, ' mph', ' mph', 'Slower swings', 'Fastest swings'),
        highlightLabel: 'Barrel',
        xLabel: 'Bat speed (mph)',
        yLabel: 'Exit velocity (mph)',
        xUnit: ' mph',
        yUnit: ' mph',
        ...cBsEv,
        n: pBsEv.length,
        takeaway:
          cBsEv.slope != null
            ? `On balls in play, 5 mph more bat speed goes with ${Math.abs(cBsEv.slope * 5).toFixed(1)} mph ${cBsEv.slope >= 0 ? 'more' : 'less'} exit speed on average.`
            : 'Insufficient contact sample.',
        pts: samplePairs(pBsEv),
      },
    ]

    // Sample up to 280 competitive swings for the Timing Fan (with valid contactY & attackDir)
    const fanPool = compRows.filter(r => r.cy != null && r.ad != null)
    const step = fanPool.length > 280 ? Math.ceil(fanPool.length / 280) : 1
    const fanPoints: SwingPoint[] = fanPool
      .filter((_, i) => i % step === 0)
      .slice(0, 280)
      .map(r => ({
        batSpeed: r.bs,
        swingLen: r.sl,
        attackAngle: r.aa,
        attackDir: r.ad,
        swingTilt: r.st,
        contactX: r.cx,
        contactY: r.cy,
        missIn: r.miss,
        exitVelo: r.ev,
        hard: r.hard,
        barrel: r.barrel,
        whiff: r.whiff,
        family: r.family,
        pitchType: r.pt,
        twoStrike: r.strikes === 2,
      }))

    const f1 = (v: number | null, suf = '') => (v == null ? '–' : `${v.toFixed(1)}${suf}`)
    const f2 = (v: number | null, suf = '') => (v == null ? '–' : `${v.toFixed(2)}${suf}`)
    const pc1 = (v: number | null) => (v == null ? '–' : `${(v * 100).toFixed(1)}%`)

    const bars: SwingMetricBar[] = [
      { key: 'batSpeed', label: 'Bat speed', val: baseline.batSpeed, fmt: f1(baseline.batSpeed, ' mph'), league: f1(med(dist.batSpeed), ' mph'), pct: pctOf(dist.batSpeed, baseline.batSpeed, false), note: 'Average bat speed on competitive swings' },
      { key: 'fastPct', label: 'Fast-swing rate (>=75)', val: baseline.fastPct, fmt: pc1(baseline.fastPct), league: pc1(med(dist.fastPct)), pct: pctOf(dist.fastPct, baseline.fastPct, false), note: 'Share of swings reaching 75+ mph' },
      { key: 'swingLen', label: 'Swing length', val: baseline.swingLen, fmt: f2(baseline.swingLen, ' ft'), league: f2(med(dist.swingLen), ' ft'), pct: null, note: 'How far the bat travels. Pitch height changes it a lot, so it is not ranked' },
      { key: 'attackAngle', label: 'Attack angle', val: baseline.attackAngle, fmt: f1(baseline.attackAngle, '°'), league: f1(med(dist.attackAngle), '°'), pct: null, note: 'Vertical path angle of sweet spot at impact' },
      { key: 'attackDir', label: 'Attack direction', val: baseline.attackDir, fmt: f1(baseline.attackDir, '°'), league: f1(med(dist.attackDir), '°'), pct: null, note: 'Horizontal bat direction (- = pull, + = oppo)' },
      { key: 'swingTilt', label: 'Swing tilt', val: baseline.swingTilt, fmt: f1(baseline.swingTilt, '°'), league: f1(med(dist.swingTilt), '°'), pct: null, note: 'Vertical plane slope of the bat path' },
      { key: 'contactY', label: 'Contact depth', val: baseline.contactY, fmt: f1(baseline.contactY, ' in'), league: f1(med(dist.contactY), ' in'), pct: null, note: 'Inches out front of batter center at contact' },
      { key: 'missIn', label: 'Avg miss distance', val: baseline.missIn, fmt: f2(baseline.missIn, ' in'), league: f2(med(dist.missIn), ' in'), pct: pctOf(dist.missIn, baseline.missIn, true), note: 'Sweet-spot miss distance on whiffs (smaller = closer)' },
    ]

    return {
      season,
      swings: compRows.length,
      poolN: dist.poolN,
      baseline,
      leagueAvg: {
        batSpeed: med(dist.batSpeed),
        swingLen: med(dist.swingLen),
        attackAngle: med(dist.attackAngle),
        swingTilt: med(dist.swingTilt),
      },
      bars,
      contexts,
      byCount,
      byPitch,
      byHeightHand,
      months,
      seasons,
      timingBands,
      attackWindows,
      familyCoaching,
      correlations,
      fanPoints,
    }
  } catch (e) {
    noteGcpSqlFailure(e)
    return null
  }
}
