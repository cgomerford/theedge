// src/lib/follows/trend-data.ts
//
// What the Trend explorer (/me/trends) draws for one followed player: his game log (MLB first; a player with no MLB season is read at the minor-league level that has one: Triple-A 11, Double-A 12,
// High-A 13, Single-A 14) with the counting stats behind every rate, ESPN-scoring fantasy points per game, and, for pitchers, his monthly pitch shape from pitch_shape_monthly (MLB pitch data only).
// Plain JSON for the client: the explorer computes rolling rates in the browser from these counts, so every point can show the sample behind it. Returns null / [] on failure with a logged reason;
// nothing is invented. numeric comes back as a string: Number() it.
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { withStaleWhileRevalidate } from '@/lib/savant-cache'
import { log } from '@/lib/log'
import { mlbGet } from '@/lib/follows/me-data'
import { parseInningsPitched, scoreHitting, scorePitching, singlesFromHits } from '@/lib/fantasy-scoring'

export type TrendGame = { date: string; opp: string; kind: 'R' | 'P'; fp: number | null; c: Record<string, number> }
export type ShapeMonth = { pitchType: string; month: number; n: number; velo: number; ivb: number; hb: number; relZ: number; ext: number | null }
export type TrendData = { id: number; name: string; isPitcher: boolean; level: 'MLB' | 'AAA' | 'AA' | 'A+' | 'A'; season: number; games: TrendGame[]; shape: ShapeMonth[] }

type Split = { date?: string; gameType?: string; opponent?: { name?: string }; stat?: Record<string, string | number> }
type Resp = { stats?: { splits?: Split[] }[] }
const LEVELS: [number, TrendData['level']][] = [[1, 'MLB'], [11, 'AAA'], [12, 'AA'], [13, 'A+'], [14, 'A']]
const n = (s: Record<string, string | number>, k: string) => (s[k] == null || s[k] === '' ? 0 : Number(s[k]))

export async function getTrendData(id: number, name: string, season: number): Promise<TrendData | null> {
  return withStaleWhileRevalidate(
    `me:trend:${id}:${season}`,
    30 * 60,
    24 * 60 * 60,
    () => fetchTrendData(id, name, season),
  )
}

async function fetchTrendData(id: number, name: string, season: number): Promise<TrendData | null> {
  const person = await mlbGet<{ people?: { primaryPosition?: { abbreviation?: string } }[] }>(`/people/${id}`, 'getTrendData')
  const pitcher = person?.people?.[0]?.primaryPosition?.abbreviation === 'P'
  const group = pitcher ? 'pitching' : 'hitting'
  let level: TrendData['level'] = 'MLB', splits: Split[] = []
  for (const [sid, lv] of LEVELS) {
    const sp = sid === 1 ? '' : `&sportId=${sid}`
    const [reg, post] = await Promise.all([
      mlbGet<Resp>(`/people/${id}/stats?stats=gameLog&group=${group}&season=${season}&gameType=R${sp}`, 'getTrendData'),
      sid === 1 ? mlbGet<Resp>(`/people/${id}/stats?stats=gameLog&group=${group}&season=${season}&gameType=P`, 'getTrendData') : Promise.resolve(null),
    ])
    const rows = [...(reg?.stats?.[0]?.splits ?? []), ...(post?.stats?.[0]?.splits ?? [])]
    if (rows.length) { splits = rows; level = lv; break }
  }
  if (splits.length === 0) return null
  const games: TrendGame[] = splits.filter(s => s.date && s.stat).map((s): TrendGame => {
    const st = s.stat as Record<string, string | number>
    if (pitcher) {
      const ip = parseInningsPitched(st.inningsPitched)
      const fp = Number.isFinite(ip) ? scorePitching('ESPN', { ip, k: n(st, 'strikeOuts'), er: n(st, 'earnedRuns'), bb: n(st, 'baseOnBalls'), h: n(st, 'hits'), w: n(st, 'wins'), sv: n(st, 'saves'), hld: n(st, 'holds') }).points : null
      return { date: s.date as string, opp: s.opponent?.name ?? '', kind: (s.gameType === 'R' ? 'R' : 'P') as 'R' | 'P', fp, c: { outs: Number.isFinite(ip) ? Math.round(ip * 3) : 0, er: n(st, 'earnedRuns'), k: n(st, 'strikeOuts'), bb: n(st, 'baseOnBalls'), h: n(st, 'hits'), bf: n(st, 'battersFaced'), hr: n(st, 'homeRuns') } }
    }
    const fp = st.atBats == null ? null : scoreHitting('ESPN', { singles: singlesFromHits(n(st, 'hits'), n(st, 'doubles'), n(st, 'triples'), n(st, 'homeRuns')), doubles: n(st, 'doubles'), triples: n(st, 'triples'), hr: n(st, 'homeRuns'), r: n(st, 'runs'), rbi: n(st, 'rbi'), bb: n(st, 'baseOnBalls'), k: n(st, 'strikeOuts'), sb: n(st, 'stolenBases'), hbp: n(st, 'hitByPitch'), cs: n(st, 'caughtStealing') }).points
    return { date: s.date as string, opp: s.opponent?.name ?? '', kind: (s.gameType === 'R' ? 'R' : 'P') as 'R' | 'P', fp, c: { pa: n(st, 'plateAppearances'), ab: n(st, 'atBats'), h: n(st, 'hits'), tb: n(st, 'totalBases'), hr: n(st, 'homeRuns'), bb: n(st, 'baseOnBalls'), hbp: n(st, 'hitByPitch'), sf: n(st, 'sacFlies'), so: n(st, 'strikeOuts') } }
  }).sort((a, b) => a.date.localeCompare(b.date))

  let shape: ShapeMonth[] = []
  if (pitcher && level === 'MLB') {
    // Cloud SQL (system of record); numeric columns come back as strings, so every field goes through Number() below.
    const pool = getGcpSqlPool()
    let data: unknown[] = [], error: string | null = null
    if (!pool) error = 'Cloud SQL not configured'
    else {
      try {
        data = (await pool.query(
          `SELECT pitch_type, month, n_pitches, release_speed, ivb, hb, release_pos_z, release_extension
             FROM pitch_shape_monthly WHERE pitcher_id = $1 AND season = $2 ORDER BY month ASC LIMIT 400`,
          [id, season],
        )).rows
      } catch (e) { error = (e as Error).message }
    }
    if (error) log.error('getTrendData', 'Cloud SQL error', error)
    else shape = ((data ?? []) as unknown as Record<string, unknown>[]).map(r => ({ pitchType: String(r.pitch_type), month: Number(r.month), n: Number(r.n_pitches), velo: Number(r.release_speed), ivb: Number(r.ivb), hb: Number(r.hb), relZ: Number(r.release_pos_z), ext: r.release_extension == null ? null : Number(r.release_extension) })).filter(r => Number.isFinite(r.velo) && r.n >= 50)
  }
  return { id, name, isPitcher: pitcher, level, season, games, shape }
}
