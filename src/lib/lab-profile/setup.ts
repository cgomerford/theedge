// src/lib/lab-profile/setup.ts
//
// AB Setup (George, 2026-12-23): every pitch of his season in at-bat order, with the hitter's name and, for Pro, what each swing did.
// Cloud SQL only: the stored pitch log, pitch_tempo joined to statcast_pitches (for the game type), pitch_swing and league_player_season.

import type { SPitch } from '@/components/lab-profile/setupMath'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import type { RawPitch } from '@/lib/pitcher-pitch-log'
import { getStoredPitches } from './data'

export type SetupData = {
  season: number; through: string; throws: 'L' | 'R'; pitches: SPitch[]
  names: Record<string, string>; hitters: Record<number, string>
  /** Pro: each hitter's middle contact depth this season, inches. Empty otherwise, and empty when the swing table could not be read. */
  depth: Record<number, number>; swings: boolean; swingsFailed: boolean
}

/** Velocity and acceleration as the ball left the hand, worked back from Statcast's flight path (given at y0) to the release distance. */
function released(p: RawPitch): number[] | null {
  if (!p.traj || p.extension == null) return null
  const [vx, vy, vz, ax, ay, az, y0] = p.traj, t = (-vy - Math.sqrt(vy * vy - 2 * ay * (y0 - (60.5 - p.extension)))) / ay
  const f = [vx + ax * t, vy + ay * t, vz + az * t, ax, ay, az]
  return f.every(Number.isFinite) ? f.map(v => Math.round(v * 1000) / 1000) : null
}

const key = (g: number | string, ab: number | string, n: number | string) => `${g}-${ab}-${n}`
const num = (v: unknown) => (v == null ? null : Number(v))

export async function getSetup(id: number, isPro: boolean): Promise<SetupData | null> {
  const pool = getGcpSqlPool()
  if (!pool) { console.error('[getSetup] DB error: no Cloud SQL URL set'); return null }
  const log = await getStoredPitches('pitching', id).catch(e => { console.error('[getSetup] stored log failed:', e); return null })
  if (!log?.raw) return null
  try {
    const [reg, swing] = await Promise.all([
      // statcast_pitches has no index on pitcher, so the games are found through pitch_tempo (indexed by pitcher)
      pool.query(`SELECT s.game_pk, s.at_bat_number, s.pitch_number FROM pitch_tempo t
                    JOIN statcast_pitches s ON s.game_pk = t.game_pk AND s.at_bat_number = t.at_bat_number AND s.pitch_number = t.pitch_number
                   WHERE t.pitcher_id = $1 AND s.pitcher = $1 AND s.game_year = $2 AND s.game_type = 'R' LIMIT 6000`, [id, log.season]),
      isPro ? pool.query(`SELECT game_pk, at_bat_number, pitch_number, bat_speed, attack_angle, attack_direction, contact_x_in, contact_y_in, miss_in
                            FROM pitch_swing WHERE pitcher_id = $1 AND season = $2 LIMIT 4000`, [id, log.season])
        .catch(e => { console.error('[getSetup] pitch_swing failed:', e.message); return null }) : null,
    ])
    const games = new Set(reg.rows.map(r => Number(r.game_pk)))
    const swings = new Map((swing?.rows ?? []).map(r => [key(r.game_pk, r.at_bat_number, r.pitch_number), {
      bs: num(r.bat_speed), aa: num(r.attack_angle), ad: num(r.attack_direction), cx: num(r.contact_x_in), cy: num(r.contact_y_in), miss: num(r.miss_in),
    }]))
    const pitches: SPitch[] = []
    for (const p of log.raw.pitches) {
      if (p.gamePk == null || !games.has(p.gamePk) || p.atBatNumber == null || p.pitchNumber == null || p.batterId == null) continue
      if (!p.pitchType || p.pitchType === 'PO' || p.pitchType === 'UN' || !p.stand || p.balls == null || p.strikes == null) continue
      pitches.push({
        g: p.gamePk, a: p.atBatNumber, n: p.pitchNumber, d: p.date, bid: p.batterId, s: p.stand, b: p.balls, k: p.strikes, t: p.pitchType, inn: p.inning ?? 0,
        velo: p.velo, x: p.plateX, z: p.plateZ, r: p.description ?? '', res: p.result ?? p.description ?? '', ev: p.exitVelo, la: p.launchAngle ?? null,
        sr: p.spinRate, sa: p.spinAxis ?? null, rx: p.releasePosX, rz: p.releasePosZ, ext: p.extension, f: released(p), // the flight, for the replay animation
        ...(isPro ? { sw: swings.get(key(p.gamePk, p.atBatNumber, p.pitchNumber)) ?? null } : {}),
      })
    }
    pitches.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.g - b.g || a.a - b.a || a.n - b.n))
    const ids = [...new Set(pitches.map(p => p.bid))]
    const [names, depth] = await Promise.all([
      pool.query(`SELECT DISTINCT player_id, name FROM league_player_season WHERE season = $1 AND player_id = ANY($2::int[]) LIMIT 3000`, [log.season, ids])
        .catch(e => { console.error('[getSetup] names failed:', e.message); return null }),
      isPro ? pool.query(`SELECT batter_id, percentile_cont(0.5) WITHIN GROUP (ORDER BY contact_y_in) AS y, count(*)::int AS n FROM pitch_swing
                           WHERE season = $1 AND batter_id = ANY($2::int[]) AND contact_y_in IS NOT NULL GROUP BY batter_id HAVING count(*) >= 50 LIMIT 1000`, [log.season, ids])
        .catch(e => { console.error('[getSetup] contact depth failed:', e.message); return null }) : null,
    ])
    return {
      season: log.season, through: log.through, throws: log.raw.throws === 'L' ? 'L' : 'R', pitches, names: log.raw.pitchNames,
      hitters: Object.fromEntries((names?.rows ?? []).map(r => [Number(r.player_id), r.name as string])),
      depth: Object.fromEntries((depth?.rows ?? []).map(r => [Number(r.batter_id), Number(r.y)])),
      swings: swings.size > 0,
      swingsFailed: isPro && (!swing || !depth), // a failed query, so the page can say so rather than count nothing
    }
  } catch (error) {
    console.error('[getSetup] DB error:', error instanceof Error ? error.message : error)
    return null
  }
}
