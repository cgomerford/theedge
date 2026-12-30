import 'server-only'
// src/lib/lab-profile/hitter-data.ts
//
// Cloud SQL data loaders for the rebuilt Batting Lab tabs (Statcast, vs pitch type, Location Lab, Trends).
// Every query reads from GCP Cloud SQL via getGcpSqlPool(). Missing rows stay null (never fabricated).

import { getGcpSqlPool, isGcpSqlBackedOff, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { ZONES17, type Zone17 } from '@/lib/pitching-lab/zones17'
import { competitiveCut, isCompetitive } from './competitive'
import { hourly, getStoredPitches } from './data'
import { agg, MONTH, monthOf, RATE, type P } from './stats'
import type { Trend } from './statcast'

const db = () => {
  const p = getGcpSqlPool()
  if (!p) throw new Error(isGcpSqlBackedOff() ? '[hitter-data] Cloud SQL proxy unreachable (backoff active)' : '[hitter-data] Cloud SQL is not configured')
  return p
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}

/* ------------------------------------------------------------------ 1. Batter Pitch Type Splits (RV/100) */
export type BatterPitchSplit = {
  pitchType: string
  pitchName: string
  pa: number
  usage: number | null
  ba: number | null
  slg: number | null
  woba: number | null
  estBa: number | null
  estSlg: number | null
  estWoba: number | null
  whiffPct: number | null
  kPct: number | null
  putAway: number | null
  hardHitPct: number | null
  rv100: number | null
}

export async function getHitterPitchSplits(batterId: number, season: number): Promise<BatterPitchSplit[]> {
  try {
    const r = await db().query(
      `SELECT pitch_type, pitch_name, pa, pitch_usage, ba, slg, woba, whiff_percent, k_percent,
              put_away, est_ba, est_slg, est_woba, hard_hit_percent, run_value_per_100
         FROM public.batter_pitch_type_splits
        WHERE player_id = $1 AND season = $2
        ORDER BY pa DESC NULLS LAST
        LIMIT 20`,
      [batterId, season],
    )
    noteGcpSqlSuccess()
    return r.rows.map(x => ({
      pitchType: String(x.pitch_type),
      pitchName: String(x.pitch_name ?? x.pitch_type),
      pa: Number(x.pa ?? 0),
      usage: num(x.pitch_usage),
      ba: num(x.ba),
      slg: num(x.slg),
      woba: num(x.woba),
      estBa: num(x.est_ba),
      estSlg: num(x.est_slg),
      estWoba: num(x.est_woba),
      whiffPct: num(x.whiff_percent),
      kPct: num(x.k_percent),
      putAway: num(x.put_away),
      hardHitPct: num(x.hard_hit_percent),
      rv100: num(x.run_value_per_100),
    }))
  } catch (e) {
    noteGcpSqlFailure(e)
    return []
  }
}

/* ------------------------------------------------------------------ 2. Contact Profile + Spray-Adjusted Value */
export type ContactBuckets = {
  nBbe: number
  barrel: number
  solid: number
  flareBurner: number
  under: number
  topped: number
  weak: number
  gb: number
  air: number
  pullGb: number
  straightGb: number
  oppoGb: number
  pullAir: number
  straightAir: number
  oppoAir: number
}

export type SpraySeasonSummary = {
  bbe: number
  sampleFlag: string | null
  woba: number | null
  xwoba: number | null
  sxwoba: number | null
  sprayGap: number | null
  pullFlyLineRate: number | null
  nPullFlyLine: number
  wallScraperRate: number | null
  wallScraperGain: number | null
  grounderTax: number | null
  netPullValue: number | null
  ev90: number | null
  powerTier: string | null
}

export async function getHitterContactAndSpray(
  batterId: number,
  season: number,
): Promise<{ contact: ContactBuckets | null; spray: SpraySeasonSummary | null }> {
  try {
    const [cRes, sRes] = await Promise.all([
      db().query(
        `SELECT n_bbe, weak, topped, under, flare_burner, solid, barrel, gb, air,
                pull_gb, straight_gb, oppo_gb, pull_air, straight_air, oppo_air
           FROM public.batter_contact_profile
          WHERE batter_id = $1 AND season = $2 AND period = 'season'
          LIMIT 1`,
        [batterId, season],
      ),
      db().query(
        `SELECT bbe, sample_flag, woba, xwoba, sxwoba, spray_gap, pull_fly_line_rate, n_pull_fly_line,
                wall_scraper_rate, wall_scraper_gain, grounder_tax, net_pull_value, ev90, power_tier
           FROM public.mlb_hitter_spray_season
          WHERE batter_id = $1 AND season = $2
          LIMIT 1`,
        [batterId, season],
      ),
    ])
    noteGcpSqlSuccess()
    const c = cRes.rows[0]
    const s = sRes.rows[0]
    return {
      contact: c
        ? {
            nBbe: Number(c.n_bbe ?? 0),
            barrel: Number(c.barrel ?? 0),
            solid: Number(c.solid ?? 0),
            flareBurner: Number(c.flare_burner ?? 0),
            under: Number(c.under ?? 0),
            topped: Number(c.topped ?? 0),
            weak: Number(c.weak ?? 0),
            gb: Number(c.gb ?? 0),
            air: Number(c.air ?? 0),
            pullGb: Number(c.pull_gb ?? 0),
            straightGb: Number(c.straight_gb ?? 0),
            oppoGb: Number(c.oppo_gb ?? 0),
            pullAir: Number(c.pull_air ?? 0),
            straightAir: Number(c.straight_air ?? 0),
            oppoAir: Number(c.oppo_air ?? 0),
          }
        : null,
      spray: s
        ? {
            bbe: Number(s.bbe ?? 0),
            sampleFlag: s.sample_flag ? String(s.sample_flag) : null,
            woba: num(s.woba),
            xwoba: num(s.xwoba),
            sxwoba: num(s.sxwoba),
            sprayGap: num(s.spray_gap),
            pullFlyLineRate: num(s.pull_fly_line_rate),
            nPullFlyLine: Number(s.n_pull_fly_line ?? 0),
            wallScraperRate: num(s.wall_scraper_rate),
            wallScraperGain: num(s.wall_scraper_gain),
            grounderTax: num(s.grounder_tax),
            netPullValue: num(s.net_pull_value),
            ev90: num(s.ev90),
            powerTier: s.power_tier ? String(s.power_tier) : null,
          }
        : null,
    }
  } catch (e) {
    noteGcpSqlFailure(e)
    return { contact: null, spray: null }
  }
}

export function hitterMonthlyTrends(ps: P[]): Trend[] {
  const byM = new Map<number, P[]>()
  for (const p of ps) {
    const m = monthOf(p.date)
    if (!m) continue
    const arr = byM.get(m)
    if (arr) arr.push(p)
    else byM.set(m, [p])
  }
  const months = [...byM.keys()].sort((a, b) => a - b)
  const build = (
    key: string,
    label: string,
    fmt: Trend['fmt'],
    unit: string,
    pick: (xs: P[]) => { v: number | null; n: number },
  ): Trend => ({
    key,
    label,
    fmt,
    unit,
    points: months
      .map(m => {
        const { v, n } = pick(byM.get(m)!)
        return v == null || n < 5 ? null : { month: m, label: MONTH[m] ?? `M${m}`, v, n }
      })
      .filter((x): x is NonNullable<typeof x> => x != null),
  })

  return [
    build('xwoba', 'xwOBA', 'f3', 'PA', xs => {
      const a = agg(xs)
      return { v: RATE.xwoba(a), n: a.den }
    }),
    build('ev', 'Exit velocity', 'mph', 'BIP', xs => {
      const evs = xs.filter(p => p.desc === 'hit_into_play' && p.exit != null).map(p => p.exit as number)
      return { v: evs.length ? evs.reduce((s, x) => s + x, 0) / evs.length : null, n: evs.length }
    }),
    build('hard', 'Hard-hit%', 'pct', 'BIP', xs => {
      const a = agg(xs)
      return { v: RATE.hard(a), n: a.bip }
    }),
    build('brl', 'Barrel%', 'pct1', 'BIP', xs => {
      const a = agg(xs)
      return { v: RATE.brl(a), n: a.bbe }
    }),
    build('whiff', 'Whiff%', 'pct', 'swings', xs => {
      const a = agg(xs)
      return { v: RATE.whiff(a), n: a.sw }
    }),
    build('chase', 'Chase%', 'pct', 'out-of-zone', xs => {
      const a = agg(xs)
      return { v: RATE.chase(a), n: a.out }
    }),
    build('kPct', 'K%', 'pct1', 'PA', xs => {
      const a = agg(xs)
      return { v: a.den ? a.k / a.den : null, n: a.den }
    }),
    build('bbPct', 'BB%', 'pct1', 'PA', xs => {
      const a = agg(xs)
      return { v: a.den ? a.bb / a.den : null, n: a.den }
    }),
  ]
}

/* ------------------------------------------------------------------ 3. Hitter Location Lab (17-Zone + Swing Studio + ABS) */
export type HitterZoneRow = {
  pt: string
  hand: 'L' | 'R'
  balls: number
  strikes: number
  zone: Zone17
  n: number
  swings: number
  whiffs: number
  called: number
  cs: number
  ab: number
  hits: number
  bases: number
  woba: number
  xwoba: number
  den: number
  bbe: number
  hard: number
  evSum: number
  barrels: number
  gb: number
}

export type LeagueZone17Agg = {
  n: number
  swings: number
  whiffs: number
  called: number
  woba: number
  xwoba: number
  den: number
  bbe: number
  hard: number
  barrels: number
}

export type SwingZoneCell = {
  zone: number // 1..9 standard strike zone
  n: number
  batSpeed: number | null
  attackAngle: number | null
  swingLength: number | null
  exitVelo: number | null
}

export type AbsChallengeSummary = {
  total: number
  overturned: number
  byBatter: number
  byBatterOverturned: number
  byDefense: number
  byDefenseOverturned: number
  avgEdgeIn: number | null
  recent: { gamePk: number; role: string; overturned: boolean; finalStrike: boolean; edgeIn: number | null }[]
}

export type HitterLocPitch = {
  /** Horizontal plate coordinate in inches (catcher's view). */
  x: number
  /** Vertical coordinate in inches relative to the middle of this pitch's strike zone. */
  v: number
  /** Half-height of this pitch's strike zone in inches. */
  h: number
  /** Pitch type code (FF, SL, CH, etc.). */
  t: string
  /** Pitcher hand. */
  hand: 'L' | 'R'
  /** Balls & strikes. */
  b: number
  k: number
  /** Statcast pitch description. */
  d: string
  /** xwOBA & denominator when PA ended on this pitch. */
  xw: number | null
  den: number
  /** Exit velo when ball in play. */
  ev: number | null
}

export type HitterLocationPayload = {
  season: number
  rows: HitterZoneRow[]
  leagueByZone: Record<Zone17, LeagueZone17Agg>
  swingStudio: SwingZoneCell[] | null
  abs: AbsChallengeSummary | null
  /** Per-pitch coordinates in inches for the thermal heatmap, Out-of-Zone Chase map, and Heart-to-Waste rings. */
  pitches: HitterLocPitch[]
  pitchNames: Record<string, string>
}

const leagueZone17Totals = (season: number) =>
  hourly(`hitter-loc-lg:${season}`, async (): Promise<Record<Zone17, LeagueZone17Agg>> => {
    const r = await db().query(
      `SELECT zone, sum(n)::int AS n, sum(swings)::int AS swings, sum(whiffs)::int AS whiffs,
              sum(called)::int AS called, sum(woba)::float8 AS woba, sum(xwoba)::float8 AS xwoba,
              sum(den)::int AS den, sum(bbe)::int AS bbe, sum(hard)::int AS hard, sum(barrels)::int AS barrels
         FROM public.league_zone17
        WHERE season = $1
        GROUP BY zone`,
      [season],
    )
    noteGcpSqlSuccess()
    const map = new Map<string, LeagueZone17Agg>()
    for (const x of r.rows) {
      map.set(String(x.zone), {
        n: Number(x.n ?? 0),
        swings: Number(x.swings ?? 0),
        whiffs: Number(x.whiffs ?? 0),
        called: Number(x.called ?? 0),
        woba: Number(x.woba ?? 0),
        xwoba: Number(x.xwoba ?? 0),
        den: Number(x.den ?? 0),
        bbe: Number(x.bbe ?? 0),
        hard: Number(x.hard ?? 0),
        barrels: Number(x.barrels ?? 0),
      })
    }
    const empty: LeagueZone17Agg = { n: 0, swings: 0, whiffs: 0, called: 0, woba: 0, xwoba: 0, den: 0, bbe: 0, hard: 0, barrels: 0 }
    return Object.fromEntries(ZONES17.map(z => [z, map.get(z) ?? empty])) as Record<Zone17, LeagueZone17Agg>
  })

async function loadSwingStudio(batterId: number, season: number): Promise<SwingZoneCell[] | null> {
  const [swRes, log] = await Promise.all([
    db().query(
      `SELECT game_pk, at_bat_number, pitch_number, bat_speed, attack_angle, swing_length, exit_velo
         FROM public.pitch_swing
        WHERE season = $1 AND batter_id = $2 AND bat_speed IS NOT NULL
        LIMIT 5000`,
      [season, batterId],
    ),
    getStoredPitches('hitting', batterId),
  ])
  noteGcpSqlSuccess()
  if (!swRes.rows.length || !log?.rawBat?.pitches?.length) return null

  const locMap = new Map<string, { x: number; z: number; szTop: number; szBot: number }>()
  for (const p of log.rawBat.pitches) {
    if (p.gamePk == null || p.atBatNumber == null || p.pitchNumber == null) continue
    if (p.plateX == null || p.plateZ == null) continue
    locMap.set(`${p.gamePk}:${p.atBatNumber}:${p.pitchNumber}`, {
      x: p.plateX,
      z: p.plateZ,
      szTop: 3.45,
      szBot: 1.55,
    })
  }

  const buckets = new Map<number, { n: number; bs: number; aa: number; aaN: number; sl: number; slN: number; ev: number; evN: number }>()
  for (let z = 1; z <= 9; z++) buckets.set(z, { n: 0, bs: 0, aa: 0, aaN: 0, sl: 0, slN: 0, ev: 0, evN: 0 })

  const cut = competitiveCut(swRes.rows.map(r => Number(r.bat_speed)))
  for (const r of swRes.rows) {
    if (!isCompetitive(Number(r.bat_speed), r.exit_velo == null ? null : Number(r.exit_velo), cut)) continue   // full swings only, as on the Swing tab
    const loc = locMap.get(`${r.game_pk}:${r.at_bat_number}:${r.pitch_number}`)
    if (!loc) continue
    if (Math.abs(loc.x) > 0.83 || loc.z < loc.szBot || loc.z > loc.szTop) continue
    const col = loc.x < -0.277 ? 0 : loc.x <= 0.277 ? 1 : 2
    const span = (loc.szTop - loc.szBot) / 3
    const row = loc.z >= loc.szTop - span ? 0 : loc.z >= loc.szBot + span ? 1 : 2
    const z = row * 3 + col + 1
    const b = buckets.get(z)!
    b.n++
    b.bs += Number(r.bat_speed)
    if (r.attack_angle != null) { b.aa += Number(r.attack_angle); b.aaN++ }
    if (r.swing_length != null) { b.sl += Number(r.swing_length); b.slN++ }
    if (r.exit_velo != null) { b.ev += Number(r.exit_velo); b.evN++ }
  }

  const cells = [...buckets.entries()].map(([zone, b]): SwingZoneCell => ({
    zone,
    n: b.n,
    batSpeed: b.n >= 3 ? b.bs / b.n : null,
    attackAngle: b.aaN >= 3 ? b.aa / b.aaN : null,
    swingLength: b.slN >= 3 ? b.sl / b.slN : null,
    exitVelo: b.evN >= 3 ? b.ev / b.evN : null,
  }))
  return cells.some(c => c.n >= 3) ? cells : null
}

async function loadBatterAbs(batterId: number, season: number): Promise<AbsChallengeSummary | null> {
  const r = await db().query(
    `SELECT game_pk, challenger_role, final_strike, overturned, edge_in
       FROM public.abs_challenges
      WHERE batter_id = $1 AND season = $2
      ORDER BY game_pk DESC
      LIMIT 100`,
    [batterId, season],
  )
  noteGcpSqlSuccess()
  if (!r.rows.length) return null
  let overturned = 0, byBatter = 0, byBatterOverturned = 0, byDefense = 0, byDefenseOverturned = 0
  const edges: number[] = []
  const recent = r.rows.slice(0, 12).map(x => {
    const ov = Boolean(x.overturned)
    const role = String(x.challenger_role ?? '')
    const edge = num(x.edge_in)
    return { gamePk: Number(x.game_pk), role, overturned: ov, finalStrike: Boolean(x.final_strike), edgeIn: edge }
  })
  for (const x of r.rows) {
    const ov = Boolean(x.overturned)
    const role = String(x.challenger_role ?? '').toLowerCase()
    if (ov) overturned++
    if (role.includes('batter') || role === 'offense') {
      byBatter++
      if (ov) byBatterOverturned++
    } else {
      byDefense++
      if (ov) byDefenseOverturned++
    }
    const edge = num(x.edge_in)
    if (edge != null) edges.push(Math.abs(edge))
  }
  return {
    total: r.rows.length,
    overturned,
    byBatter,
    byBatterOverturned,
    byDefense,
    byDefenseOverturned,
    avgEdgeIn: edges.length ? edges.reduce((a, b) => a + b, 0) / edges.length : null,
    recent,
  }
}

export async function getHitterLocation(batterId: number, season: number, isPro: boolean): Promise<HitterLocationPayload | null> {
  try {
    const [zRes, leagueByZone, swingStudio, abs, stored] = await Promise.all([
      db().query(
        `SELECT pitch_type, trim(p_throws) AS hand, balls, strikes, zone,
                n, swings, whiffs, called, cs, ab, hits, bases, woba, xwoba, den, bbe, hard, ev_sum, barrels, gb
           FROM public.batter_zone17
          WHERE season = $1 AND batter = $2
          LIMIT 10000`,
        [season, batterId],
      ),
      leagueZone17Totals(season),
      isPro ? loadSwingStudio(batterId, season).catch(() => null) : Promise.resolve(null),
      loadBatterAbs(batterId, season).catch(() => null),
      getStoredPitches('hitting', batterId).catch(() => null),
    ])
    noteGcpSqlSuccess()
    if (!zRes.rows.length) return null
    const rows: HitterZoneRow[] = zRes.rows.map(x => ({
      pt: String(x.pitch_type),
      hand: String(x.hand) === 'L' ? 'L' : 'R',
      balls: Number(x.balls ?? 0),
      strikes: Number(x.strikes ?? 0),
      zone: String(x.zone) as Zone17,
      n: Number(x.n ?? 0),
      swings: Number(x.swings ?? 0),
      whiffs: Number(x.whiffs ?? 0),
      called: Number(x.called ?? 0),
      cs: Number(x.cs ?? 0),
      ab: Number(x.ab ?? 0),
      hits: Number(x.hits ?? 0),
      bases: Number(x.bases ?? 0),
      woba: Number(x.woba ?? 0),
      xwoba: Number(x.xwoba ?? 0),
      den: Number(x.den ?? 0),
      bbe: Number(x.bbe ?? 0),
      hard: Number(x.hard ?? 0),
      evSum: Number(x.ev_sum ?? 0),
      barrels: Number(x.barrels ?? 0),
      gb: Number(x.gb ?? 0),
    }))
    const pitches: HitterLocPitch[] = []
    for (const p of stored?.rawBat?.pitches ?? []) {
      if (!Number.isFinite(p.plateX) || !Number.isFinite(p.plateZ)) continue
      if (!p.pitchType || p.pitchType === 'PO' || p.pitchType === 'UN') continue
      const top = p.szTop ?? 3.45
      const bot = p.szBot ?? 1.55
      const mid = (top + bot) / 2
      const h = Math.max(8, Math.min(16, ((top - bot) / 2) * 12))
      pitches.push({
        x: Math.round(p.plateX * 120) / 10,
        v: Math.round((p.plateZ - mid) * 120) / 10,
        h: Math.round(h * 10) / 10,
        t: p.pitchType,
        hand: p.pitcherThrows === 'L' ? 'L' : 'R',
        b: p.balls ?? 0,
        k: p.strikes ?? 0,
        d: p.description ?? '',
        xw: p.xwoba ?? null,
        den: p.wobaDen ?? 0,
        ev: p.launchSpeed ?? null,
      })
    }
    return {
      season,
      rows,
      leagueByZone,
      swingStudio,
      abs,
      pitches,
      pitchNames: stored?.rawBat?.pitchNames ?? {},
    }
  } catch (e) {
    noteGcpSqlFailure(e)
    return null
  }
}

/* ------------------------------------------------------------------ 4. Hitter Rolling Trends (with Bat Speed from pitch_swing) */
export type HitterGameTrendRow = {
  date: string
  gamePk: number
  pa: number
  wobaSum: number
  xwobaSum: number
  k: number
  bb: number
  pitches: number
  swings: number
  whiffs: number
  ooz: number
  chases: number
  /** balls in play with a measured speed (barrels are divided by this) */
  bbe: number
  /** every ball in play (hard-hit is divided by this) */
  bip: number
  hard: number
  barrels: number
  evSum: number
  evN: number
  batSpeedSum: number
  batSpeedN: number
  attackSum: number
  attackN: number
  swingLenSum: number
  swingLenN: number
}

export async function getHitterGameTrends(batterId: number, season: number, isPro: boolean): Promise<HitterGameTrendRow[]> {
  const [log, swRes] = await Promise.all([
    getStoredPitches('hitting', batterId),
    db()
      .query(
        `WITH s AS (
           SELECT game_pk, bat_speed, attack_angle, swing_length, exit_velo
             FROM public.pitch_swing
            WHERE season = $1 AND batter_id = $2 AND bat_speed IS NOT NULL
         ),
         k AS (SELECT percentile_cont(0.1) WITHIN GROUP (ORDER BY bat_speed) AS cut FROM s)
         SELECT game_pk,
                sum(bat_speed)::float8 AS bs_sum, count(bat_speed)::int AS bs_n,
                sum(attack_angle)::float8 AS aa_sum, count(attack_angle)::int AS aa_n,
                sum(swing_length)::float8 AS sl_sum, count(swing_length)::int AS sl_n
           FROM s CROSS JOIN k
          WHERE bat_speed >= k.cut OR (bat_speed >= 60 AND exit_velo >= 90)
          GROUP BY game_pk
          LIMIT 400`,
        [season, batterId],
      )
      .then(r => {
        noteGcpSqlSuccess()
        return r.rows
      })
      .catch(e => {
        noteGcpSqlFailure(e)
        return []
      }),
  ])
  if (!log?.pitches?.length) return []

  const swByGame = new Map<number, { bsSum: number; bsN: number; aaSum: number; aaN: number; slSum: number; slN: number }>()
  for (const r of swRes) {
    swByGame.set(Number(r.game_pk), {
      bsSum: Number(r.bs_sum ?? 0),
      bsN: Number(r.bs_n ?? 0),
      aaSum: isPro ? Number(r.aa_sum ?? 0) : 0,
      aaN: isPro ? Number(r.aa_n ?? 0) : 0,
      slSum: isPro ? Number(r.sl_sum ?? 0) : 0,
      slN: isPro ? Number(r.sl_n ?? 0) : 0,
    })
  }

  const byGame = new Map<number, { date: string; ps: P[] }>()
  for (const p of log.pitches) {
    if (p.g == null) continue
    const cur = byGame.get(p.g)
    if (cur) cur.ps.push(p)
    else byGame.set(p.g, { date: p.date, ps: [p] })
  }

  return [...byGame.entries()]
    .map(([gamePk, { date, ps }]): HitterGameTrendRow => {
      const a = agg(ps)
      let evSum = 0, evN = 0
      for (const p of ps) {
        if (p.desc === 'hit_into_play' && p.exit != null) {
          evSum += p.exit
          evN++
        }
      }
      const sw = swByGame.get(gamePk)
      return {
        date,
        gamePk,
        pa: a.den,
        wobaSum: a.wo,
        xwobaSum: a.xw,
        k: a.k,
        bb: a.bb,
        pitches: a.n,
        swings: a.sw,
        whiffs: a.wh,
        ooz: a.out,
        chases: a.ch,
        bbe: a.bbe,
        bip: a.bip,
        hard: a.hard,
        barrels: a.brl,
        evSum,
        evN,
        batSpeedSum: sw?.bsSum ?? 0,
        batSpeedN: sw?.bsN ?? 0,
        attackSum: sw?.aaSum ?? 0,
        attackN: sw?.aaN ?? 0,
        swingLenSum: sw?.slSum ?? 0,
        swingLenN: sw?.slN ?? 0,
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.gamePk - b.gamePk)
}
