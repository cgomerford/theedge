import 'server-only'
// src/lib/lab-profile/hitter-overview.ts
//
// What the hitter Overview needs beyond the season line and his pitch log. Cloud SQL only:
//   batter_zone17, league_zone17   his swings and misses by area, and the league's   (writer: scripts/build_league_zone17.py)
//   pitch_swing                    the path of each tracked swing                    (writer: scripts/load_pitch_swing.py)
import { getGcpSqlPool, isGcpSqlBackedOff } from '@/lib/gcp-sql'
import { ZONES17, type Zone17 } from '@/lib/pitching-lab/zones17'
import { hourly } from './data'

const db = () => {
  const p = getGcpSqlPool()
  if (!p) throw new Error(isGcpSqlBackedOff() ? '[hitter-overview] Cloud SQL proxy unreachable (backoff active)' : '[hitter-overview] Cloud SQL is not configured')
  return p
}
export type Side = 'L' | 'R'

/* ------------------------------------------------------------------ swings by area, beside the league */
/** One area: pitches, swings, misses, and what the league does with the same mix of pitch, pitcher hand and batting side (rates; null = no league pitches). */
export type ZoneCell = { n: number; sw: number; miss: number; lgSwing: number | null; lgMiss: number | null }
export type SwingZones = { code: string; n: number; zones: Record<Zone17, ZoneCell> }
/** One entry per side he bats from, his most used first. */
export type SwingZoneSide = { stand: Side; n: number; pitches: SwingZones[] }

type Cut = { pt: string; hand: string; stand: Side; zone: Zone17; n: number; sw: number; miss: number }
const COLS = 'pitch_type, trim(p_throws) AS hand, trim(stand) AS stand, zone, sum(n)::int AS n, sum(swings)::int AS sw, sum(whiffs)::int AS miss'
const cuts = (rows: Record<string, unknown>[]): Cut[] => rows.map(r => ({ pt: String(r.pitch_type), hand: String(r.hand), stand: r.stand as Side, zone: r.zone as Zone17, n: Number(r.n), sw: Number(r.sw), miss: Number(r.miss) }))
const at = (c: Cut) => `${c.pt}|${c.hand}|${c.stand}|${c.zone}`
const leagueCuts = (season: number) => hourly(`hitter-zones:${season}`, async () => {
  const r = await db().query(`SELECT ${COLS} FROM public.league_zone17 WHERE season = $1 GROUP BY 1, 2, 3, 4 LIMIT 5000`, [season])
  return new Map(cuts(r.rows).map(c => [at(c), c]))
})

export async function getSwingZones(id: number, season: number, codes: string[]): Promise<SwingZoneSide[]> {
  const [mine, league] = await Promise.all([
    db().query(`SELECT ${COLS} FROM public.batter_zone17 WHERE season = $1 AND batter = $2 GROUP BY 1, 2, 3, 4 LIMIT 5000`, [season, id]).then(r => cuts(r.rows)),
    leagueCuts(season),
  ])
  const table = (code: string, rows: Cut[]): SwingZones => ({
    code, n: rows.reduce((t, c) => t + c.n, 0),
    zones: Object.fromEntries(ZONES17.map(z => {
      const here = rows.filter(c => c.zone === z)
      let n = 0, sw = 0, miss = 0, expSw = 0, onN = 0, expMiss = 0, onSw = 0
      for (const c of here) {
        const l = league.get(at(c))
        n += c.n; sw += c.sw; miss += c.miss
        if (l?.n) { expSw += (c.n * l.sw) / l.n; onN += c.n }
        if (l?.sw) { expMiss += (c.sw * l.miss) / l.sw; onSw += c.sw }
      }
      return [z, { n, sw, miss, lgSwing: onN ? expSw / onN : null, lgMiss: onSw ? expMiss / onSw : null }]
    })) as SwingZones['zones'],
  })
  return (['L', 'R'] as const).map((stand): SwingZoneSide => {
    const rows = mine.filter(c => c.stand === stand)
    return { stand, n: rows.reduce((t, c) => t + c.n, 0), pitches: [table('ALL', rows), ...codes.map(c => table(c, rows.filter(r => r.pt === c)))].filter(p => p.n > 0) }
  }).filter(s => s.n >= 100).sort((a, b) => b.n - a.n)
}

/* ------------------------------------------------------------------ swing path */
export type SwingNumbers = { n: number; speed: number; length: number; attack: number; tilt: number }
export type SwingPath = { me: SwingNumbers; league: Omit<SwingNumbers, 'n'>; hitters: number }
/**
 * A hitter's competitive swings: his fastest 90%, plus any at 60+ mph that left the bat at 90+ mph. Checked 2026-12-26 against Savant's stored 2026
 * bat speeds: Soto 72.49 here and 72.48 there, Arraez 63.06 and 63.11.
 */
const swings = (where: string) => `
  WITH s AS (SELECT batter_id, bat_speed, swing_length, attack_angle, swing_tilt, exit_velo FROM public.pitch_swing WHERE season = $1 AND bat_speed IS NOT NULL ${where}),
  c AS (SELECT batter_id, percentile_cont(0.1) WITHIN GROUP (ORDER BY bat_speed) AS cut FROM s GROUP BY 1)
  SELECT s.batter_id, count(*)::int AS n, avg(bat_speed) AS speed, avg(swing_length) AS length, avg(attack_angle) AS attack, avg(swing_tilt) AS swing_tilt
  FROM s JOIN c USING (batter_id) WHERE bat_speed >= cut OR (bat_speed >= 60 AND exit_velo >= 90) GROUP BY 1`
const MIN_SWINGS = 200, MIN_HIS = 50
const leagueSwing = (season: number) => hourly(`swing-path:v2:${season}`, async () => {
  const r = await db().query(`WITH p AS (${swings('')})
    SELECT count(*)::int AS hitters, percentile_cont(0.5) WITHIN GROUP (ORDER BY speed) AS speed, percentile_cont(0.5) WITHIN GROUP (ORDER BY length) AS length,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY attack) AS attack, percentile_cont(0.5) WITHIN GROUP (ORDER BY swing_tilt) AS swing_tilt FROM p WHERE n >= ${MIN_SWINGS}`, [season])
  return r.rows[0]
})
export async function getSwingPath(id: number, season: number): Promise<SwingPath | null> {
  const [mine, lg] = await Promise.all([db().query(`${swings('AND batter_id = $2')} LIMIT 1`, [season, id]), leagueSwing(season)])
  const m = mine.rows[0]
  if (!m || Number(m.n) < MIN_HIS || !Number(lg?.hitters) || [m.speed, m.length, m.attack, m.swing_tilt].some(v => v == null)) return null
  const read = (r: Record<string, unknown>) => ({ speed: Number(r.speed), length: Number(r.length), attack: Number(r.attack), tilt: Number(r.swing_tilt) })
  return { me: { n: Number(m.n), ...read(m) }, league: read(lg), hitters: Number(lg.hitters) }
}
