// src/lib/lab-profile/conditions.ts: day or night, weather, wind, roof and turf for the games a pitcher appeared in, keyed by date.
// Reads game_conditions (written only by scripts/load_game_conditions.py) on Cloud SQL. Server only.
import { getGcpSqlPool } from '@/lib/gcp-sql'
import type { Cond } from '@/components/lab-profile/trendsData'

export async function getConditions(pitcherId: number): Promise<Record<string, Cond> | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  try {
    const { rows } = await pool.query(
      `SELECT game_date::text AS date, day_night, sky, temp_f, wind_mph, wind_dir, turf_type, roof_type
         FROM game_conditions
        WHERE game_pk IN (SELECT game_pk FROM statcast_pitches WHERE pitcher = $1 AND game_type = 'R')
        ORDER BY game_date LIMIT 1500`, [pitcherId])
    return Object.fromEntries(rows.map(({ date, ...c }) => [date, c as Cond]))
  } catch (error) {
    console.error('[getConditions] DB error:', error instanceof Error ? error.message : error)
    return null
  }
}
