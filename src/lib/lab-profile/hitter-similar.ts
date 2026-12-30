import 'server-only'
// src/lib/lab-profile/hitter-similar.ts
//
// Live MLB Hitter Similarity engine powered entirely by GCP Cloud SQL:
//   - league_player_season (grp='hitting', 150+ PA)
//   - pitch_swing (Bat Speed, Swing Length, Attack Angle, Swing Tilt, Contact Depth)
//   - batter_contact_profile (GB%, Pull-Air%, Launch Angle proxy via air/gb)
//   - mlb_hitter_spray_season (sxwOBA, spray_gap, pull_fly_line_rate)
//
// Matches hitters on 4 authentic hitting pillars (weighted z-score distance):
//   1. Swing DNA (30%): Bat Speed, Swing Length, Attack Angle, Swing Tilt
//   2. Contact Quality (30%): Exit Velo, Barrel%, Hard-Hit%, xwOBA
//   3. Plate Discipline (20%): K%, BB%, Whiff%, Chase%
//   4. Batted-Ball Shape (20%): GB%, Pull-Air%, Spray Gap

import { getGcpSqlPool, isGcpSqlBackedOff, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { hourly } from './data'

const db = () => {
  const p = getGcpSqlPool()
  if (!p) throw new Error(isGcpSqlBackedOff() ? '[hitter-similar] Cloud SQL proxy unreachable (backoff active)' : '[hitter-similar] Cloud SQL is not configured')
  return p
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}

export type HitterSpiderKey = 'batSpeed' | 'brl' | 'hh' | 'xwoba' | 'bb' | 'lowK' | 'lowChase' | 'pullAir'

export type HitterCompProfile = {
  id: number
  name: string
  teamId: number | null
  position: string | null
  pa: number
  // Swing DNA
  batSpeed: number | null
  swingLen: number | null
  attackAngle: number | null
  swingTilt: number | null
  contactY: number | null
  // Contact & Results
  woba: number | null
  xwoba: number | null
  sxwoba: number | null
  ev: number | null
  hh: number | null
  brl: number | null
  // Plate Discipline
  kPct: number | null
  bbPct: number | null
  whiff: number | null
  chase: number | null
  // Batted-ball shape
  gbPct: number | null
  pullAirPct: number | null
  sprayGap: number | null
  // 8-axis MLB percentiles (0-99)
  spider: Record<HitterSpiderKey, number | null>
}

export type HitterCompMatch = {
  profile: HitterCompProfile
  matchPct: number
  pillars: {
    swing: number
    contact: number
    discipline: number
    shape: number
  }
  dominantPillar: 'Swing DNA' | 'Contact Quality' | 'Plate Discipline' | 'Batted-Ball Shape'
  closestTraits: { label: string; diffText: string }[]
  diffTraits: { label: string; diffText: string }[]
}

export type HitterSimilarPayload = {
  season: number
  poolN: number
  target: HitterCompProfile
  comps: HitterCompMatch[]
}

type RawPoolRow = Omit<HitterCompProfile, 'spider'>

const loadHitterPool = (season: number) =>
  hourly(`hitter-sim-pool:${season}`, async (): Promise<HitterCompProfile[]> => {
    const [lpsRes, swRes, cpRes, spRes] = await Promise.all([
      db().query(
        `SELECT player_id, name, position, team_id, stats
           FROM public.league_player_season
          WHERE league_key = 'mlb' AND grp = 'hitting' AND season = $1
          LIMIT 2500`,
        [season],
      ),
      db().query(
        `SELECT batter_id,
                count(*)::int AS n,
                avg(bat_speed)::float8 AS bs,
                avg(swing_length)::float8 AS sl,
                avg(attack_angle)::float8 AS aa,
                avg(swing_tilt)::float8 AS st,
                avg(contact_y_in)::float8 AS cy
           FROM public.pitch_swing
          WHERE season = $1 AND bat_speed IS NOT NULL
          GROUP BY batter_id
         HAVING count(*) >= 40
          LIMIT 1500`,
        [season],
      ),
      db().query(
        `SELECT batter_id, n_bbe, gb, pull_air
           FROM public.batter_contact_profile
          WHERE season = $1 AND period = 'season' AND n_bbe >= 30
          LIMIT 1500`,
        [season],
      ),
      db().query(
        `SELECT batter_id, sxwoba, spray_gap, pull_fly_line_rate, woba, xwoba
           FROM public.mlb_hitter_spray_season
          WHERE season = $1 AND bbe >= 30
          LIMIT 1500`,
        [season],
      ),
    ])
    noteGcpSqlSuccess()

    const swMap = new Map<number, { bs: number | null; sl: number | null; aa: number | null; st: number | null; cy: number | null }>()
    for (const r of swRes.rows) {
      swMap.set(Number(r.batter_id), { bs: num(r.bs), sl: num(r.sl), aa: num(r.aa), st: num(r.st), cy: num(r.cy) })
    }
    const cpMap = new Map<number, { gbPct: number | null; pullAirPct: number | null }>()
    for (const r of cpRes.rows) {
      const n = Number(r.n_bbe ?? 0)
      if (n <= 0) continue
      cpMap.set(Number(r.batter_id), {
        gbPct: Number(r.gb ?? 0) / n,
        pullAirPct: Number(r.pull_air ?? 0) / n,
      })
    }
    const spMap = new Map<number, { sxwoba: number | null; sprayGap: number | null; pullAir: number | null; woba: number | null; xwoba: number | null }>()
    for (const r of spRes.rows) {
      spMap.set(Number(r.batter_id), {
        sxwoba: num(r.sxwoba),
        sprayGap: num(r.spray_gap),
        pullAir: num(r.pull_fly_line_rate),
        woba: num(r.woba),
        xwoba: num(r.xwoba),
      })
    }

    const raw: RawPoolRow[] = []
    for (const r of lpsRes.rows) {
      const id = Number(r.player_id)
      const st = (r.stats ?? {}) as Record<string, unknown>
      const pa = Number(st.pa ?? 0)
      if (pa < 80) continue
      const sw = swMap.get(id)
      const cp = cpMap.get(id)
      const sp = spMap.get(id)
      raw.push({
        id,
        name: String(r.name ?? `#${id}`),
        teamId: num(r.team_id),
        position: r.position ? String(r.position) : null,
        pa,
        batSpeed: sw?.bs ?? num(st.batSpeed),
        swingLen: sw?.sl ?? null,
        attackAngle: sw?.aa ?? null,
        swingTilt: sw?.st ?? null,
        contactY: sw?.cy ?? null,
        woba: num(st.woba) ?? sp?.woba ?? null,
        xwoba: num(st.xwoba) ?? sp?.xwoba ?? null,
        sxwoba: sp?.sxwoba ?? null,
        ev: num(st.ev),
        hh: num(st.hh),
        brl: num(st.brl),
        kPct: num(st.kPct),
        bbPct: num(st.bbPct),
        whiff: num(st.whiff),
        chase: num(st.chase),
        gbPct: cp?.gbPct ?? num(st.gb),
        pullAirPct: cp?.pullAirPct ?? sp?.pullAir ?? null,
        sprayGap: sp?.sprayGap ?? null,
      })
    }

    // Build sorted league distributions (qualified >= 150 PA) for MLB 0-99 spider percentiles
    const qual = raw.filter(x => x.pa >= 150)
    const dist = (pick: (x: RawPoolRow) => number | null) =>
      qual.map(pick).filter((v): v is number => v != null).sort((a, b) => a - b)

    const dBat = dist(x => x.batSpeed)
    const dBrl = dist(x => x.brl)
    const dHh = dist(x => x.hh)
    const dXw = dist(x => x.xwoba)
    const dBb = dist(x => x.bbPct)
    const dK = dist(x => x.kPct)
    const dCh = dist(x => x.chase)
    const dPa = dist(x => x.pullAirPct)

    const pct = (arr: number[], v: number | null, invert = false): number | null => {
      if (v == null || !arr.length) return null
      let below = 0, ties = 0
      for (const x of arr) {
        if (x < v) below++
        else if (x === v) ties++
      }
      const s = (below + ties * 0.5) / arr.length
      return Math.max(0, Math.min(99, Math.round((invert ? 1 - s : s) * 99)))
    }

    return raw.map(x => ({
      ...x,
      spider: {
        batSpeed: pct(dBat, x.batSpeed),
        brl: pct(dBrl, x.brl),
        hh: pct(dHh, x.hh),
        xwoba: pct(dXw, x.xwoba),
        bb: pct(dBb, x.bbPct),
        lowK: pct(dK, x.kPct, true),
        lowChase: pct(dCh, x.chase, true),
        pullAir: pct(dPa, x.pullAirPct),
      },
    }))
  })

type FeatSpec = {
  key: keyof RawPoolRow
  label: string
  pillar: 'swing' | 'contact' | 'discipline' | 'shape'
  fmtDiff: (d: number) => string
}

const FEATURES: FeatSpec[] = [
  { key: 'batSpeed', label: 'Bat speed', pillar: 'swing', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d).toFixed(1)} mph` },
  { key: 'swingLen', label: 'Swing length', pillar: 'swing', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d).toFixed(2)} ft` },
  { key: 'attackAngle', label: 'Attack angle', pillar: 'swing', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d).toFixed(1)}°` },
  { key: 'swingTilt', label: 'Swing tilt', pillar: 'swing', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d).toFixed(1)}°` },
  { key: 'ev', label: 'Exit velocity', pillar: 'contact', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d).toFixed(1)} mph` },
  { key: 'brl', label: 'Barrel%', pillar: 'contact', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d * 100).toFixed(1)}pp` },
  { key: 'hh', label: 'Hard-hit%', pillar: 'contact', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d * 100).toFixed(1)}pp` },
  { key: 'xwoba', label: 'xwOBA', pillar: 'contact', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d).toFixed(3).replace(/^0/, '')}` },
  { key: 'kPct', label: 'K%', pillar: 'discipline', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d * 100).toFixed(1)}pp` },
  { key: 'bbPct', label: 'BB%', pillar: 'discipline', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d * 100).toFixed(1)}pp` },
  { key: 'whiff', label: 'Whiff%', pillar: 'discipline', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d * 100).toFixed(1)}pp` },
  { key: 'chase', label: 'Chase%', pillar: 'discipline', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d * 100).toFixed(1)}pp` },
  { key: 'gbPct', label: 'Ground-ball%', pillar: 'shape', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d * 100).toFixed(1)}pp` },
  { key: 'pullAirPct', label: 'Pull-Air%', pillar: 'shape', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d * 100).toFixed(1)}pp` },
  { key: 'sprayGap', label: 'Spray gap', pillar: 'shape', fmtDiff: d => `${d >= 0 ? '+' : '-'}${Math.abs(d).toFixed(3).replace(/^0/, '')}` },
]

export async function getSimilarHitters(batterId: number, season?: number): Promise<HitterSimilarPayload | null> {
  try {
    let yr = season
    if (!yr) {
      const r = await db().query(`SELECT max(season)::int AS s FROM public.league_player_season WHERE league_key = 'mlb' AND grp = 'hitting'`)
      noteGcpSqlSuccess()
      yr = Number(r.rows[0]?.s) || new Date().getUTCFullYear()
    }
    const pool = await loadHitterPool(yr)
    const target = pool.find(p => p.id === batterId)
    if (!target) return null

    const candidates = pool.filter(p => p.id !== batterId && p.pa >= 150)
    if (!candidates.length) return null

    // Compute mean & std per feature across qualified hitters
    const stats = new Map<keyof RawPoolRow, { mean: number; std: number }>()
    for (const f of FEATURES) {
      const vals = candidates.map(c => c[f.key] as number | null).filter((v): v is number => v != null)
      if (vals.length < 20) continue
      const m = vals.reduce((a, b) => a + b, 0) / vals.length
      const variance = vals.reduce((s, v) => s + (v - m) ** 2, 0) / vals.length
      const sd = Math.sqrt(variance) || 1
      stats.set(f.key, { mean: m, std: sd })
    }

    const pillarWeights = { swing: 0.3, contact: 0.3, discipline: 0.2, shape: 0.2 } as const
    const scoreOfDist = (d: number) => Math.max(10, Math.min(99, Math.round(100 * Math.exp(-d / 1.45))))

    const scored: HitterCompMatch[] = []
    for (const cand of candidates) {
      const pSq = { swing: 0, contact: 0, discipline: 0, shape: 0 }
      const pN = { swing: 0, contact: 0, discipline: 0, shape: 0 }
      const traitDiffs: { label: string; z: number; diffText: string }[] = []

      for (const f of FEATURES) {
        const st = stats.get(f.key)
        const tv = target[f.key] as number | null
        const cv = cand[f.key] as number | null
        if (!st || tv == null || cv == null) continue
        const z = Math.abs(tv - cv) / st.std
        pSq[f.pillar] += z * z
        pN[f.pillar]++
        traitDiffs.push({ label: f.label, z, diffText: f.fmtDiff(cv - tv) })
      }

      const totalFeats = pN.swing + pN.contact + pN.discipline + pN.shape
      if (totalFeats < 8) continue

      const rms = (p: keyof typeof pSq) => (pN[p] ? Math.sqrt(pSq[p] / pN[p]) : 1.1)
      const dSwing = rms('swing'), dContact = rms('contact'), dDisc = rms('discipline'), dShape = rms('shape')
      const totalD =
        dSwing * pillarWeights.swing +
        dContact * pillarWeights.contact +
        dDisc * pillarWeights.discipline +
        dShape * pillarWeights.shape

      const pillars = {
        swing: scoreOfDist(dSwing),
        contact: scoreOfDist(dContact),
        discipline: scoreOfDist(dDisc),
        shape: scoreOfDist(dShape),
      }
      const domArr: [HitterCompMatch['dominantPillar'], number][] = [
        ['Swing DNA', pillars.swing],
        ['Contact Quality', pillars.contact],
        ['Plate Discipline', pillars.discipline],
        ['Batted-Ball Shape', pillars.shape],
      ]
      domArr.sort((a, b) => b[1] - a[1])

      traitDiffs.sort((a, b) => a.z - b.z)
      const closestTraits = traitDiffs.slice(0, 3).map(t => ({ label: t.label, diffText: t.diffText }))
      const diffTraits = traitDiffs.slice(-3).reverse().map(t => ({ label: t.label, diffText: t.diffText }))

      scored.push({
        profile: cand,
        matchPct: scoreOfDist(totalD),
        pillars,
        dominantPillar: domArr[0][0],
        closestTraits,
        diffTraits,
      })
    }

    scored.sort((a, b) => b.matchPct - a.matchPct || b.pillars.swing - a.pillars.swing)

    return {
      season: yr,
      poolN: candidates.length,
      target,
      comps: scored.slice(0, 12),
    }
  } catch (e) {
    noteGcpSqlFailure(e)
    return null
  }
}
