import 'server-only'
// src/lib/lab-profile/hitter-contact.ts
//
// Cloud SQL loader for the rebuilt Batting Lab Contact tab (zero Supabase reads).
// Combines:
//   - public.statcast_pitches LEFT JOIN public.pitch_swing (every ball in play: EV, LA, pitch speed, bat speed,
//     true Statcast Squared-Up% & Blast%, attack direction, pitch type, count, pitcher hand, xwOBA)
//   - public.batter_contact_profile (6 official contact tiers + 2x3 Pull/Center/Oppo x Air/GB counts vs MLB league row batter_id=0)
//   - public.mlb_hitter_spray_season (EV90, sxwOBA, spray_gap, wall_scraper_gain, grounder_tax, net_pull_value, 405-hitter MLB peer landscape)

import { getGcpSqlPool, isGcpSqlBackedOff, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { pitchLabel } from '@/lib/lab/pitch-meta'
import { getSeasonProfile, getStoredPitches, hourly } from './data'

const db = () => {
  const p = getGcpSqlPool()
  if (!p) throw new Error(isGcpSqlBackedOff() ? '[hitter-contact] Cloud SQL proxy unreachable (backoff active)' : '[hitter-contact] Cloud SQL is not configured')
  return p
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}

export type ContactTier = 'barrel' | 'solid' | 'flare' | 'under' | 'topped' | 'weak'

export type ContactBipPoint = {
  ev: number
  la: number
  pitchType: string | null
  family: 'fb' | 'brk' | 'off' | 'other'
  pThrows: 'L' | 'R'
  outcome: 'hr' | 'xbh' | 'single' | 'out'
  dir: 'pull' | 'center' | 'oppo'
  tier: ContactTier
  xwoba: number | null
  batSpeed: number | null
  maxPotEv: number | null
  efficiency: number | null
  squaredUp: boolean
  blast: boolean
}

export type ContactTierRow = {
  key: ContactTier
  label: string
  n: number
  rate: number
  lgRate: number | null
}

export type ContactSprayGrid = {
  nBbe: number
  lgBbe: number
  cells: {
    traj: 'Air' | 'Ground'
    dir: 'Pull' | 'Center' | 'Oppo'
    n: number
    rate: number
    lgRate: number | null
  }[]
}

export type SprayValueModel = {
  season: number
  bbe: number
  woba: number | null
  xwoba: number | null
  sxwoba: number | null
  sprayGap: number | null
  wallScraperGain: number | null
  wallScraperN: number
  grounderTax: number | null
  pulledGbN: number
  netPullValue: number | null
  pullFlyLineRate: number | null
  ev90: number | null
  powerTier: number | null
}

export type ContactSplitRow = {
  key: string
  label: string
  pitchCode?: string
  bbe: number
  avgEv: number | null
  ev90: number | null
  maxEv: number | null
  hardPct: number | null
  barrelPct: number | null
  sweetPct: number | null
  squaredPct: number | null
  blastPct: number | null
  gbPct: number | null
  xwoba: number | null
}

export type ContactSeasonRow = {
  season: number
  bbe: number
  barrelPct: number | null
  solidBarrelPct: number | null
  pullAirPct: number | null
  gbPct: number | null
  ev90: number | null
  xwoba: number | null
  sxwoba: number | null
  sprayGap: number | null
}

export type PeerContactPt = {
  id: number
  name: string
  team: string | null
  bbe: number
  ev90: number
  pullAirPct: number
  barrelPct: number
  gbPct: number
  sxwoba: number | null
}

export type HitterContactPayload = {
  season: number
  bbe: number
  summary: {
    avgEv: number | null
    ev90: number | null
    maxEv: number | null
    hardPct: number | null
    hardN: number
    /** every ball in play: what hard-hit% is divided by */
    bip: number
    barrelPct: number | null
    barrelN: number
    sweetPct: number | null
    /** share of balls in play, not of swings: the Statcast tab shows Savant's per-swing rate */
    squaredPct: number | null
    blastPct: number | null
    avgEfficiency: number | null
    smashN: number
    lgBarrelPct: number | null
    lgPullAirPct: number | null
    lgGbPct: number | null
  }
  tiers: ContactTierRow[]
  sprayGrid: ContactSprayGrid | null
  sprayModel: SprayValueModel | null
  points: ContactBipPoint[]
  byPitch: ContactSplitRow[]
  byCount: ContactSplitRow[]
  byMonth: ContactSplitRow[]
  seasons: ContactSeasonRow[]
  peers: PeerContactPt[]
  peerMedians: {
    ev90: number
    pullAirPct: number
    barrelPct: number
    gbPct: number
  } | null
}

const FASTBALLS = new Set(['FF', 'SI', 'FC', 'FA'])
const BREAKING = new Set(['SL', 'ST', 'CU', 'KC', 'SV', 'CS', 'KN'])
const OFFSPEED = new Set(['CH', 'FS', 'FO', 'SC'])
const MONTH_NAME: Record<string, string> = {
  '03': 'Mar', '04': 'Apr', '05': 'May', '06': 'Jun', '07': 'Jul', '08': 'Aug', '09': 'Sep', '10': 'Oct',
}

function isBarrel(ev: number, la: number): boolean {
  return ev >= 98 && la >= Math.max(8, 26 - (ev - 98) * 2) && la <= Math.min(50, 30 + (ev - 98) * 3)
}

/** Classify each batted ball into Statcast's 6 EV x LA tiers when launch_speed_angle isn't stored. */
function classifyTier(ev: number, la: number): ContactTier {
  if (isBarrel(ev, la)) return 'barrel'
  if (ev < 65) return 'weak'
  if (ev >= 95 && la >= 10 && la <= 38) return 'solid'
  if (la < 6) return 'topped'
  if (la > 36) return 'under'
  return 'flare'
}

const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
function pct90(xs: number[]): number | null {
  if (xs.length < 10) return null
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.9))]
}

type RawBip = ContactBipPoint & {
  date: string | null
  balls: number | null
  strikes: number | null
  gb: boolean
  sweet: boolean
  hard: boolean
  barrel: boolean
}

function summarizeSplit(key: string, label: string, rows: RawBip[], pitchCode?: string): ContactSplitRow {
  const n = rows.length
  const evs = rows.map(r => r.ev)
  const xws = rows.map(r => r.xwoba).filter((v): v is number => v != null)
  const smash = rows.filter(r => r.maxPotEv != null)
  const hard = rows.filter(r => r.hard).length
  const brl = rows.filter(r => r.barrel).length
  const sweet = rows.filter(r => r.sweet).length
  const gb = rows.filter(r => r.gb).length
  const sq = smash.filter(r => r.squaredUp).length
  const bl = smash.filter(r => r.blast).length

  return {
    key,
    label,
    pitchCode,
    bbe: n,
    avgEv: n >= 5 ? mean(evs) : null,
    ev90: pct90(evs),
    maxEv: evs.length ? Math.max(...evs) : null,
    hardPct: n >= 8 ? hard / n : null,
    barrelPct: n >= 8 ? brl / n : null,
    sweetPct: n >= 8 ? sweet / n : null,
    squaredPct: smash.length >= 8 ? sq / smash.length : null,
    blastPct: smash.length >= 8 ? bl / smash.length : null,
    gbPct: n >= 8 ? gb / n : null,
    xwoba: xws.length >= 8 ? mean(xws) : null,
  }
}

const loadContactPeers = (season: number) =>
  hourly(`contact-peers:${season}`, async (): Promise<PeerContactPt[]> => {
    const r = await db().query(
      `SELECT cp.batter_id, cp.name, cp.team, cp.n_bbe, cp.barrel, cp.gb, cp.pull_air,
              sp.ev90, sp.sxwoba
         FROM public.batter_contact_profile cp
         JOIN public.mlb_hitter_spray_season sp
           ON sp.batter_id = cp.batter_id AND sp.season = cp.season
        WHERE cp.season = $1 AND cp.period = 'season' AND cp.batter_id > 0 AND cp.n_bbe >= 100
          AND sp.ev90 IS NOT NULL
        LIMIT 800`,
      [season],
    )
    noteGcpSqlSuccess()
    return r.rows.map(x => {
      const n = Math.max(1, Number(x.n_bbe ?? 0))
      return {
        id: Number(x.batter_id),
        name: String(x.name ?? `#${x.batter_id}`),
        team: x.team ? String(x.team) : null,
        bbe: n,
        ev90: Number(x.ev90),
        pullAirPct: Number(x.pull_air ?? 0) / n,
        barrelPct: Number(x.barrel ?? 0) / n,
        gbPct: Number(x.gb ?? 0) / n,
        sxwoba: num(x.sxwoba),
      }
    })
  })

export async function getHitterContact(batterId: number, season: number): Promise<HitterContactPayload | null> {
  try {
    const seasonProf = await getSeasonProfile('hitting', batterId)   // the season line every tab's headline rates are read from
    const [stored, swRes, cpRes, spRes, peers] = await Promise.all([
      getStoredPitches('hitting', batterId),
      db().query(
        `SELECT game_pk, at_bat_number, pitch_number, bat_speed, attack_direction
           FROM public.pitch_swing
          WHERE batter_id = $1 AND season = $2 AND bat_speed IS NOT NULL
          LIMIT 5000`,
        [batterId, season],
      ),
      db().query(
        `SELECT batter_id, season, period, month, n_bbe, weak, topped, under, flare_burner, solid, barrel,
                gb, air, pull_gb, straight_gb, oppo_gb, pull_air, straight_air, oppo_air
           FROM public.batter_contact_profile
          WHERE batter_id IN ($1, 0) AND period = 'season'
          ORDER BY season DESC
          LIMIT 20`,
        [batterId],
      ),
      db().query(
        `SELECT season, bbe, woba, xwoba, sxwoba, spray_gap, pull_fly_line_rate,
                wall_scraper_gain, n_wall_scraper, grounder_tax, n_pulled_gb,
                net_pull_value, ev90, power_tier
           FROM public.mlb_hitter_spray_season
          WHERE batter_id = $1
          ORDER BY season DESC
          LIMIT 5`,
        [batterId],
      ),
      loadContactPeers(season),
    ])
    noteGcpSqlSuccess()

    const swByKey = new Map<string, { bs: number | null; ad: number | null }>()
    for (const r of swRes.rows) {
      swByKey.set(`${r.game_pk}:${r.at_bat_number}:${r.pitch_number}`, {
        bs: num(r.bat_speed),
        ad: num(r.attack_direction),
      })
    }

    const mineCpAll = cpRes.rows.filter(r => Number(r.batter_id) === batterId)
    const lgCpAll = cpRes.rows.filter(r => Number(r.batter_id) === 0)
    const curCp = mineCpAll.find(r => Number(r.season) === season) ?? mineCpAll[0] ?? null
    const lgCp = lgCpAll.find(r => Number(r.season) === (curCp ? Number(curCp.season) : season)) ?? lgCpAll[0] ?? null

    const curSpRow = spRes.rows.find(r => Number(r.season) === season) ?? spRes.rows[0] ?? null
    const sprayModel: SprayValueModel | null = curSpRow
      ? {
          season: Number(curSpRow.season),
          bbe: Number(curSpRow.bbe ?? 0),
          woba: num(curSpRow.woba),
          xwoba: num(curSpRow.xwoba),
          sxwoba: num(curSpRow.sxwoba),
          sprayGap: num(curSpRow.spray_gap),
          wallScraperGain: num(curSpRow.wall_scraper_gain),
          wallScraperN: Number(curSpRow.n_wall_scraper ?? 0),
          grounderTax: num(curSpRow.grounder_tax),
          pulledGbN: Number(curSpRow.n_pulled_gb ?? 0),
          netPullValue: num(curSpRow.net_pull_value),
          pullFlyLineRate: num(curSpRow.pull_fly_line_rate),
          ev90: num(curSpRow.ev90),
          powerTier: num(curSpRow.power_tier),
        }
      : null

    const LSA_MAP: Record<number, ContactTier> = {
      6: 'barrel',
      5: 'solid',
      4: 'flare',
      3: 'under',
      2: 'topped',
      1: 'weak',
    }

    const seenKeys = new Set<string>()
    const all: RawBip[] = []
    let bip = 0   // every ball in play, the few with no measured speed included
    for (const r of stored?.rawBat?.pitches ?? []) {
      if (r.description !== 'hit_into_play') continue
      const k = r.gamePk != null && r.atBatNumber != null && r.pitchNumber != null ? `${r.gamePk}:${r.atBatNumber}:${r.pitchNumber}` : null
      if (k) {
        if (seenKeys.has(k)) continue
        seenKeys.add(k)
      }
      bip++
      const ev = r.launchSpeed
      const la = r.launchAngle
      if (ev == null || la == null) continue
      const pt = r.pitchType || null
      const family: RawBip['family'] =
        pt && FASTBALLS.has(pt) ? 'fb' : pt && BREAKING.has(pt) ? 'brk' : pt && OFFSPEED.has(pt) ? 'off' : 'other'
      const evName = r.result ?? ''
      const outcome: RawBip['outcome'] =
        evName === 'home_run' ? 'hr' : evName === 'double' || evName === 'triple' ? 'xbh' : evName === 'single' ? 'single' : 'out'
      const sw = k ? swByKey.get(k) : undefined
      const hcDir: RawBip['dir'] | null =
        r.hcX != null && r.hcY != null && r.stand != null
          ? (() => {
              const deg = (Math.atan2(r.hcX - 125.42, 198.27 - r.hcY) * 180) / Math.PI
              const toPull = r.stand === 'R' ? -deg : deg
              return toPull > 15 ? 'pull' : toPull < -15 ? 'oppo' : 'center'
            })()
          : null
      const dir: RawBip['dir'] =
        hcDir ?? (sw?.ad == null ? 'center' : sw.ad < -8 ? 'pull' : sw.ad > 8 ? 'oppo' : 'center')
      const bs = sw?.bs ?? r.batSpeed ?? null
      const pv = r.releaseSpeed ?? null
      const maxPotEv = bs != null && pv != null ? 1.23 * bs + 0.2116 * pv : null
      const efficiency = maxPotEv != null && maxPotEv > 40 ? Math.min(1.08, ev / maxPotEv) : null
      const squaredUp = efficiency != null && efficiency >= 0.8
      const blast = squaredUp && bs != null && bs >= 75
      const tier: ContactTier = (r.lsa != null ? LSA_MAP[r.lsa] : undefined) ?? classifyTier(ev, la)

      all.push({
        date: r.date || null,
        balls: r.balls,
        strikes: r.strikes,
        ev,
        la,
        pitchType: pt,
        family,
        pThrows: r.pitcherThrows === 'L' ? 'L' : 'R',
        outcome,
        dir,
        tier,
        xwoba: r.xwoba,
        batSpeed: bs,
        maxPotEv,
        efficiency,
        squaredUp,
        blast,
        gb: r.bbType === 'ground_ball' || la < 10,
        sweet: la >= 8 && la <= 32,
        hard: ev >= 95,
        barrel: tier === 'barrel',
      })
    }

    if (!all.length && !curCp) return null

    const overall = summarizeSplit('all', 'Overall', all)
    const effs = all.map(r => r.efficiency).filter((v): v is number => v != null)

    // 6-tier contact breakdown, counted from the same season log as the map. batter_contact_profile is only used when there is no log: it is a
    // periodic copy, and on 2026-12-30 it still held 364 of one hitter's 367 balls in play.
    const fromLog = all.length > 0
    const tierN = fromLog ? all.length : curCp ? Math.max(1, Number(curCp.n_bbe ?? 0)) : 1
    const cpN = curCp ? Math.max(1, Number(curCp.n_bbe ?? 0)) : Math.max(1, all.length)
    const lgN = lgCp ? Math.max(1, Number(lgCp.n_bbe ?? 0)) : 0
    const tierDefs: { key: ContactTier; label: string; col: string }[] = [
      { key: 'barrel', label: 'Barrel', col: 'barrel' },
      { key: 'solid', label: 'Solid contact', col: 'solid' },
      { key: 'flare', label: 'Flare / burner', col: 'flare_burner' },
      { key: 'under', label: 'Under', col: 'under' },
      { key: 'topped', label: 'Topped', col: 'topped' },
      { key: 'weak', label: 'Weak', col: 'weak' },
    ]
    const tiers: ContactTierRow[] = tierDefs.map(d => {
      const n = fromLog ? all.filter(r => r.tier === d.key).length : Number(curCp?.[d.col] ?? 0)
      const lgRate = lgCp && lgN > 0 ? Number(lgCp[d.col] ?? 0) / lgN : null
      return { key: d.key, label: d.label, n, rate: n / tierN, lgRate }
    })

    const sprayGrid: ContactSprayGrid | null = curCp
      ? {
          nBbe: cpN,
          lgBbe: lgN,
          cells: (
            [
              ['Air', 'Pull', 'pull_air'],
              ['Air', 'Center', 'straight_air'],
              ['Air', 'Oppo', 'oppo_air'],
              ['Ground', 'Pull', 'pull_gb'],
              ['Ground', 'Center', 'straight_gb'],
              ['Ground', 'Oppo', 'oppo_gb'],
            ] as const
          ).map(([traj, dir, col]) => ({
            traj,
            dir,
            n: Number(curCp[col] ?? 0),
            rate: Number(curCp[col] ?? 0) / cpN,
            lgRate: lgCp && lgN > 0 ? Number(lgCp[col] ?? 0) / lgN : null,
          })),
        }
      : null

    // Splits by pitch type
    const pMap = new Map<string, RawBip[]>()
    for (const r of all) {
      if (!r.pitchType || r.pitchType === 'PO' || r.pitchType === 'UN') continue
      const arr = pMap.get(r.pitchType)
      if (arr) arr.push(r)
      else pMap.set(r.pitchType, [r])
    }
    const byPitch = [...pMap.entries()]
      .filter(([, rs]) => rs.length >= 10)
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 10)
      .map(([pt, rs]) => summarizeSplit(pt, pitchLabel(pt), rs, pt))

    // Splits by count & hand
    const byCount = [
      summarizeSplit('0-0', 'First pitch (0-0)', all.filter(r => r.balls === 0 && r.strikes === 0)),
      summarizeSplit('ahead', 'Hitter ahead', all.filter(r => r.balls != null && r.strikes != null && r.balls > r.strikes)),
      summarizeSplit('even', 'Even (1-1, 2-2)', all.filter(r => r.balls != null && r.balls > 0 && r.balls === r.strikes)),
      summarizeSplit('behind', 'Pitcher ahead (0-1, 1-2)', all.filter(r => r.balls != null && r.strikes != null && r.strikes > r.balls && r.strikes < 2)),
      summarizeSplit('two', 'Two strikes', all.filter(r => r.strikes === 2)),
      summarizeSplit('vsR', 'vs Right-handed pitchers', all.filter(r => r.pThrows === 'R')),
      summarizeSplit('vsL', 'vs Left-handed pitchers', all.filter(r => r.pThrows === 'L')),
    ].filter(r => r.bbe >= 10)

    // Splits by month
    const mMap = new Map<string, RawBip[]>()
    for (const r of all) {
      if (!r.date) continue
      const ym = r.date.slice(0, 7)
      const arr = mMap.get(ym)
      if (arr) arr.push(r)
      else mMap.set(ym, [r])
    }
    const byMonth = [...mMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ym, rs]) => summarizeSplit(ym, MONTH_NAME[ym.slice(5, 7)] ?? ym, rs))
      .filter(r => r.bbe >= 12)

    // Headline rates come from the season line, so Contact, Swing, Statcast and Trends print the same number; the counts beside them come from the log.
    const line = seasonProf?.season === season ? seasonProf.stats : null
    const hardN = all.filter(r => r.hard).length, barrelN = all.filter(r => r.barrel).length
    const barrelPct = line?.brl ?? (fromLog ? barrelN / all.length : curCp ? Number(curCp.barrel ?? 0) / cpN : null)
    const hardPct = line?.hh ?? (bip ? hardN / bip : null)

    // Multi-season history (combining batter_contact_profile + mlb_hitter_spray_season)
    const spByYr = new Map(spRes.rows.map(r => [Number(r.season), r]))
    const seasons: ContactSeasonRow[] = mineCpAll.map(r => {
      const yr = Number(r.season)
      const n = Math.max(1, Number(r.n_bbe ?? 0))
      const sp = spByYr.get(yr)
      const live = fromLog && yr === season   // this season's row uses the log, so it matches the tiles above it
      const count = (t: ContactTier) => all.filter(x => x.tier === t).length
      return {
        season: yr,
        bbe: live ? all.length : n,
        barrelPct: live ? barrelPct : Number(r.barrel ?? 0) / n,
        solidBarrelPct: live ? (count('solid') + count('barrel')) / all.length : (Number(r.solid ?? 0) + Number(r.barrel ?? 0)) / n,
        pullAirPct: Number(r.pull_air ?? 0) / n,
        gbPct: Number(r.gb ?? 0) / n,
        ev90: sp ? num(sp.ev90) : null,
        xwoba: sp ? num(sp.xwoba) : null,
        sxwoba: sp ? num(sp.sxwoba) : null,
        sprayGap: sp ? num(sp.spray_gap) : null,
      }
    })

    // Peer medians for crosshairs
    const medOf = (xs: number[]) => {
      const s = [...xs].sort((a, b) => a - b)
      return s[Math.floor(s.length / 2)]
    }
    const peerMedians = peers.length
      ? {
          ev90: medOf(peers.map(p => p.ev90)),
          pullAirPct: medOf(peers.map(p => p.pullAirPct)),
          barrelPct: medOf(peers.map(p => p.barrelPct)),
          gbPct: medOf(peers.map(p => p.gbPct)),
        }
      : null

    // Return every tracked ball in play so launch-angle windows, Barrel Map, and
    // Smash Efficiency match the season BIP total instead of downsampling at 340.
    const points: ContactBipPoint[] = all

    return {
      season,
      bbe: all.length || cpN,
      summary: {
        avgEv: overall.avgEv,
        ev90: sprayModel?.ev90 ?? overall.ev90,
        maxEv: overall.maxEv,
        hardPct,
        hardN,
        bip,
        barrelPct,
        barrelN,
        sweetPct: overall.sweetPct,
        squaredPct: overall.squaredPct,
        blastPct: overall.blastPct,
        avgEfficiency: mean(effs),
        smashN: effs.length,
        lgBarrelPct: lgCp && lgN > 0 ? Number(lgCp.barrel ?? 0) / lgN : null,
        lgPullAirPct: lgCp && lgN > 0 ? Number(lgCp.pull_air ?? 0) / lgN : null,
        lgGbPct: lgCp && lgN > 0 ? Number(lgCp.gb ?? 0) / lgN : null,
      },
      tiers,
      sprayGrid,
      sprayModel,
      points,
      byPitch,
      byCount,
      byMonth,
      seasons,
      peers,
      peerMedians,
    }
  } catch (e) {
    noteGcpSqlFailure(e)
    return null
  }
}
