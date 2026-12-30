// src/lib/pitching-lab/kpis.ts  (server only)
//
// The Pitching Lab Overview's headline strip: his season line from league_player_season (writer: scripts/sync_league_players.py)
// with a 0-99 percentile for each number among MLB pitchers with 50+ innings that season. "Lower is better" stats (BB%, xwOBA, FIP)
// are turned around so 99 is always best for the pitcher. Uses his latest MLB season in the table. null when he has none.

import { getGcpSqlPool } from '@/lib/gcp-sql'

export const KPI_POOL_MIN_IP = 50

export type KpiKey = 'kPct' | 'bbPct' | 'kbb' | 'whiff' | 'xwoba' | 'fip'
/** One pitcher in the 50+ IP pool, for the dot rows, the neighbours list and the league map (about 330 rows, about 25 KB). */
export type PoolRow = { id: number; name: string; v: Record<KpiKey, number | null> }
export type PitcherKpis = {
  playerId: number
  name: string
  pool: PoolRow[]
  season: number
  ip: number | null
  bf: number | null
  era: number | null
  fipC: number | null
  poolN: number
  belowPool: boolean                      // he threw under 50 IP: percentiles are against the 50+ pool, and the strip says so
  values: Record<KpiKey, { value: number | null; pct: number | null; share: number | null; beats: number; of: number }>
}

const LOWER_BETTER: Record<KpiKey, boolean> = { kPct: false, bbPct: true, kbb: false, whiff: false, xwoba: true, fip: true }
const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

export async function getPitcherKpis(playerId: number): Promise<PitcherKpis | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  try {
    const me = await pool.query(
      `SELECT season, name, stats FROM public.league_player_season
        WHERE league_key = 'mlb' AND grp = 'pitching' AND player_id = $1
        ORDER BY season DESC LIMIT 1`, [playerId])
    if (!me.rows.length) return null
    const season = Number(me.rows[0].season)
    const s = me.rows[0].stats as Record<string, unknown>
    const lg = await pool.query(
      `SELECT player_id, name, stats FROM public.league_player_season
        WHERE league_key = 'mlb' AND grp = 'pitching' AND season = $1 AND (stats->>'ip')::float >= $2
        LIMIT 3000`, [season, KPI_POOL_MIN_IP])
    const rows = lg.rows.map(r => r.stats as Record<string, unknown>)
    const keys = Object.keys(LOWER_BETTER) as KpiKey[]
    const inPool = lg.rows.some(r => Number(r.player_id) === playerId)
    const values = {} as PitcherKpis['values']
    for (const k of keys) {
      const v = num(s[k])
      const xs = rows.map(r => num(r[k])).filter((x): x is number => x != null)
      let pct: number | null = null, share: number | null = null, beats = 0
      // He is counted in the pool once whether or not he reached 50 IP.
      const of = inPool ? xs.length : xs.length + 1
      if (v != null && xs.length >= 30) {
        beats = LOWER_BETTER[k] ? xs.filter(x => x > v).length : xs.filter(x => x < v).length
        pct = Math.min(99, Math.round((100 * beats) / of))
        share = (beats + 0.5) / of
      }
      values[k] = { value: v, pct, share, beats, of }
    }
    const ip = num(s.ip)
    const poolRows: PoolRow[] = lg.rows.map(r => {
      const st = r.stats as Record<string, unknown>
      return { id: Number(r.player_id), name: String(r.name ?? ''), v: Object.fromEntries(keys.map(k => [k, num(st[k])])) as Record<KpiKey, number | null> }
    })
    return { playerId, name: String(me.rows[0].name ?? ''), pool: poolRows, season, ip, bf: num(s.bf), era: num(s.era), fipC: num(s.fip_c), poolN: rows.length, belowPool: ip == null || ip < KPI_POOL_MIN_IP, values }
  } catch (e) {
    console.error('[getPitcherKpis] DB error:', e instanceof Error ? e.message : e)
    return null
  }
}
