// src/app/api/mlb/pitcher-box/route.ts
//
// Official box-score lines for one pitcher's season (MLB Stats API gameLog): IP, ER, HR, BB, HBP, SO per game, plus the league FIP constant.
// Feeds the ERA and FIP lines in Pitching Lab → Trends (TrendLab.tsx), which pools them over a rolling window of games.
// ERA and FIP cannot come from the per-pitch log (it has no runs), so they are read from the box score here.
// Pro-only like the rest of the Pitching Lab: enforced here, the UI lock is not the gate. Read-only; writes nothing.
import { NextRequest, NextResponse } from 'next/server'
import { requireDeepLook } from '@/lib/deep-look'
import { getLeagueTables, ipToDecimal } from '@/lib/team-profile/league'
import { getGcpSqlPool } from '@/lib/gcp-sql'

export const dynamic = 'force-dynamic'
const MLB = 'https://statsapi.mlb.com/api/v1'

export type PitcherBoxGame = { date: string; gamePk: number; gs?: number; ip: number; r?: number; er: number; h?: number; bf?: number; hr: number; bb: number; hbp: number; so: number }
// xera: our own straight-line map from xwOBA against to xERA, fitted across every pitcher with 150+ plate appearances that season
// (Savant's expected-statistics file, stored in pitch_shape_pitcher_expected). n is the number of pitchers behind the fit. Null when the table has no usable rows.
export type XeraFit = { slope: number; intercept: number; n: number }
export type PitcherBox = { playerId: number; season: number; cFIP: number | null; xera: XeraFit | null; games: PitcherBoxGame[] }

async function xeraFit(season: number): Promise<XeraFit | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  try {
    const r = await pool.query(
      `SELECT regr_slope(xera::float8, est_woba::float8) AS slope, regr_intercept(xera::float8, est_woba::float8) AS intercept, count(*)::int AS n
         FROM pitch_shape_pitcher_expected WHERE season = $1 AND pa >= 150 AND xera IS NOT NULL AND est_woba IS NOT NULL LIMIT 1`, [season])
    const x = r.rows[0]
    if (!x || x.slope == null || x.intercept == null || Number(x.n) < 30) return null
    return { slope: Number(x.slope), intercept: Number(x.intercept), n: Number(x.n) }
  } catch (e) { console.error('[pitcher-box] xeraFit DB error:', (e as Error).message); return null }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const denied = await requireDeepLook('pitching_lab', searchParams.get('playerId'))
  if (denied) return denied
  const playerId = Number(searchParams.get('playerId'))
  const season = Number(searchParams.get('season') ?? new Date().getFullYear())
  if (!Number.isInteger(playerId) || playerId <= 0 || !Number.isInteger(season) || season < 2015 || season > 2100) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const [log, tables, xera] = await Promise.all([
    fetch(`${MLB}/people/${playerId}/stats?stats=gameLog&group=pitching&season=${season}`, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(12000) })
      .then(r => (r.ok ? r.json() : null)).catch((e: Error) => { console.error('[pitcher-box] gameLog error:', e.message); return null }),
    getLeagueTables(season),
    xeraFit(season),
  ])
  if (!log) return NextResponse.json({ error: 'no data' }, { status: 502 })
  const games: PitcherBoxGame[] = []
  for (const s of log.stats?.[0]?.splits ?? []) {
    const pk = Number(s.game?.gamePk)
    if (!pk || !s.date) continue
    const st = s.stat ?? {}
    games.push({ date: String(s.date), gamePk: pk, gs: Number(st.gamesStarted ?? 0), ip: ipToDecimal(st.inningsPitched), r: Number(st.runs ?? st.earnedRuns ?? 0), er: Number(st.earnedRuns ?? 0), h: Number(st.hits ?? 0), bf: Number(st.battersFaced ?? 0), hr: Number(st.homeRuns ?? 0), bb: Number(st.baseOnBalls ?? 0), hbp: Number(st.hitBatsmen ?? 0), so: Number(st.strikeOuts ?? 0) })
  }
  games.sort((a, b) => a.date.localeCompare(b.date))
  const out: PitcherBox = { playerId, season, cFIP: tables?.cFIP ?? null, xera, games }
  return NextResponse.json(out, { headers: { 'Cache-Control': 'private, max-age=600' } })
}
