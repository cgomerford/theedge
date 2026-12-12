// src/lib/sequencing-lab/builder.ts
//
// The Sequencing Lab's at-bat builder (George, 2026-12-08: "choose the first pitch, where it goes and the result, then see the league's % for
// the next pitch; keep sequencing and watch the at-bat develop, with the matching at-bats and their video"). Server only: reads
// league_pitch_seq (scripts/sql/create_league_pitch_seq_gcp.sql; single writer scripts/build_league_sequences.py) in Cloud SQL.
//
// A chain is pitches 1..k of an at-bat, each a pitch type, optionally a 17-zone and a result. Matching at-bats start with exactly those
// pitches, so the count before pitch k + 1 is the same in every one of them (count is fixed by the chain: the research's main caution, that
// count drives most of "what comes next", is built in). Hand and hitter side are always fixed too. Every number is a count of real pitches.
// Nothing is projected.

import 'server-only'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { resolveBatters } from '@/lib/pitcher-pitch-log'

export type Res = 'B' | 'C' | 'W' | 'F' | 'XH' | 'XO'
export type Step = { type: string; zone: string | null; res: Res | null }
// Hitter groups (league_batter_groups, same writer): OPS .800+ or not; top or bottom third by ground-ball, pull and chase rate.
export type HitterGroup = 'ops.hi' | 'ops.lo' | 'gb.hi' | 'gb.lo' | 'pull.hi' | 'pull.lo' | 'chase.hi' | 'chase.lo'
export const HITTER_GROUPS: HitterGroup[] = ['ops.hi', 'ops.lo', 'gb.hi', 'gb.lo', 'pull.hi', 'pull.lo', 'chase.hi', 'chase.lo']
const GROUP_COL: Record<string, string> = { ops: 'ops_grp', gb: 'gb_grp', pull: 'pull_grp', chase: 'chase_grp' }
export type BuilderQuery = { season: number; throws: 'L' | 'R'; stand: 'L' | 'R'; chain: Step[]; pitcher?: number | null; batter?: number | null; group?: HitterGroup | null }
export type NextCell = { type: string; zone: string | null; n: number; res: Record<Res, number>; den: number; woba: number; xwoba: number }
export type AbPitch = { pn: number; type: string; zone: string | null; res: string; speed: number | null; x: number | null; z: number | null; traj: number[] | null; balls: number; strikes: number }
export type MatchedAb = { gamePk: number; ab: number; date: string; pitcher: number; pitcherName: string | null; batter: number; batterName: string | null; events: string | null; woba: number | null; xwoba: number | null; pitches: AbPitch[] }
export type BuilderResult = {
  matched: number                          // at-bats that began with this chain
  count: { balls: number; strikes: number } | null   // the count before the next pitch (null when the chain ended the at-bat)
  next: NextCell[]                         // what came next, by pitch type and zone (empty when the chain ended the at-bat)
  outcomes: { events: string; n: number }[] // how those at-bats ended
  pa: { den: number; woba: number; xwoba: number }
  abs: MatchedAb[]                         // a sample of the matching at-bats, most recent first
}

const RES: Res[] = ['B', 'C', 'W', 'F', 'XH', 'XO']
export const MAX_CHAIN = 8

/** The count after the chain's pitches, or null if a pitch in it ended the at-bat (in play) or the chain is impossible. */
export function countAfter(chain: Step[]): { balls: number; strikes: number } | null {
  let b = 0, s = 0
  for (const st of chain) {
    if (st.res == null) return null        // an unknown result leaves the count unknown
    if (st.res === 'XH' || st.res === 'XO') return null
    if (st.res === 'B') { b++; if (b >= 4) return null }
    else if (st.res === 'C' || st.res === 'W') { s++; if (s >= 3) return null }
    else if (st.res === 'F' && s < 2) s++
  }
  return { balls: b, strikes: s }
}

export async function runBuilder(q: BuilderQuery): Promise<BuilderResult | null> {
  const pool = getGcpSqlPool()
  if (!pool) { console.error('[runBuilder] DB error: no Cloud SQL URL set'); return null }
  if (q.chain.length > MAX_CHAIN) return null   // an empty chain = the first pitch of every at-bat
  const args: (string | number)[] = [q.season, q.throws, q.stand]
  const arg = (v: string | number) => { args.push(v); return `$${args.length}` }
  const joins: string[] = [], where: string[] = ['p1.season = $1', 'p1.pn = 1', 'p1.p_throws = $2', 'p1.stand = $3']
  q.chain.forEach((st, i) => {
    const a = `p${i + 1}`
    if (i > 0) joins.push(`JOIN league_pitch_seq ${a} ON ${a}.season = p1.season AND ${a}.game_pk = p1.game_pk AND ${a}.ab = p1.ab AND ${a}.pn = ${i + 1}`)
    where.push(`${a}.pitch_type = ${arg(st.type)}`)
    if (st.zone) where.push(`${a}.zone = ${arg(st.zone)}`)
    if (st.res) where.push(`${a}.res = ${arg(st.res)}`)
  })
  if (q.pitcher) where.push(`p1.pitcher = ${arg(q.pitcher)}`)
  if (q.batter) where.push(`p1.batter = ${arg(q.batter)}`)
  if (q.group) { const [g, v] = q.group.split('.'); where.push(`p1.batter IN (SELECT batter FROM league_batter_groups WHERE season = $1 AND ${GROUP_COL[g]} = ${arg(v)})`) }
  const k = q.chain.length
  // The chain's last pitch (or, for an empty chain, pitch 1 itself) carries the next pitch and how the at-bat ended on its own row.
  const pk = k === 0 ? 'p1' : `p${k}`
  const from = `FROM league_pitch_seq p1 ${joins.join(' ')} WHERE ${where.join(' AND ')}`
  const nextCols = k === 0 ? 'p1.pitch_type AS nt, p1.zone AS nz, p1.res AS nr' : `${pk}.next_type AS nt, ${pk}.next_zone AS nz, ${pk}.next_res AS nr`
  try {
    const [agg, sample] = await Promise.all([
      // One pass: GROUPING() tells the sets apart. 1 = by next pitch type and zone, 6 = by how the at-bat ended, 7 = everything.
      pool.query(`SELECT GROUPING(nt, nz, ev)::int AS g, nt, nz, ev, COUNT(*)::int AS n,
          ${RES.map(r => `COUNT(*) FILTER (WHERE nr = '${r}')::int AS "r_${r}"`).join(', ')},
          COALESCE(SUM(den), 0)::int AS den, COALESCE(SUM(woba), 0)::float AS woba, COALESCE(SUM(xw), 0)::float AS xwoba
        FROM (SELECT ${nextCols}, ${pk}.ab_events AS ev, ${pk}.ab_den AS den, ${pk}.ab_woba AS woba, ${pk}.ab_xwoba AS xw ${from} LIMIT 300000) q
        GROUP BY GROUPING SETS ((nt, nz), (ev), ()) LIMIT 800`, args),
      pool.query(`WITH s AS (SELECT p1.game_pk, p1.ab, p1.game_date ${from} ORDER BY p1.game_date DESC, p1.game_pk DESC, p1.ab LIMIT 24)
        SELECT s.game_pk, s.ab, s.game_date::text AS date, x.pn, x.pitcher, x.pitcher_name, x.batter, x.pitch_type, x.zone, x.res, x.events, x.speed, x.plate_x, x.plate_z, x.traj,
          x.balls, x.strikes, x.woba_value, x.woba_denom, x.xwoba
        FROM s JOIN league_pitch_seq x ON x.season = $1 AND x.game_pk = s.game_pk AND x.ab = s.ab
        ORDER BY s.game_date DESC, s.game_pk DESC, s.ab, x.pn LIMIT 400`, args),
    ])
    const rows = agg.rows
    const all = rows.find(r => r.g === 7)
    const cnt = { rows: [{ n: all ? Number(all.n) : 0 }] }
    const next = { rows: rows.filter(r => r.g === 1 && r.nt != null).map(r => ({ ...r, pitch_type: r.nt, zone: r.nz, den: 0, woba: 0, xwoba: 0 })) }
    const outs = { rows: rows.filter(r => r.g === 6 && r.ev != null).sort((x, y) => y.n - x.n).map(r => ({ events: r.ev, n: r.n, den: r.den, woba: r.woba, xwoba: r.xwoba })) }
    const abs = new Map<string, MatchedAb>()
    for (const r of sample.rows) {
      const key = `${r.game_pk}:${r.ab}`
      let a = abs.get(key)
      if (!a) { a = { gamePk: Number(r.game_pk), ab: Number(r.ab), date: r.date, pitcher: Number(r.pitcher), pitcherName: r.pitcher_name, batter: Number(r.batter), batterName: null, events: null, woba: null, xwoba: null, pitches: [] }; abs.set(key, a) }
      a.pitches.push({ pn: Number(r.pn), type: r.pitch_type, zone: r.zone, res: r.res, speed: r.speed, x: r.plate_x, z: r.plate_z, traj: r.traj, balls: Number(r.balls), strikes: Number(r.strikes) })
      if (r.events) { a.events = r.events; if (Number(r.woba_denom) > 0) { a.woba = r.woba_value; a.xwoba = (r.res === 'XH' || r.res === 'XO') && r.xwoba != null ? r.xwoba : r.woba_value } }
    }
    // Hitter names for the sample (Savant's CSV names only the pitcher): one cached MLB people request for at most 24 ids.
    const names = await resolveBatters([...new Set([...abs.values()].map(a => a.batter))]).then(r => r.names).catch(() => ({} as Record<number, string>))
    for (const a of abs.values()) a.batterName = names[a.batter] ?? null
    const pa = outs.rows.reduce((s, r) => ({ den: s.den + Number(r.den), woba: s.woba + Number(r.woba), xwoba: s.xwoba + Number(r.xwoba) }), { den: 0, woba: 0, xwoba: 0 })
    return {
      matched: Number(cnt.rows[0]?.n ?? 0),
      count: countAfter(q.chain),
      next: next.rows.map(r => ({ type: r.pitch_type, zone: r.zone, n: Number(r.n), res: Object.fromEntries(RES.map(x => [x, Number(r[`r_${x}`])])) as Record<Res, number>, den: Number(r.den), woba: Number(r.woba), xwoba: Number(r.xwoba) })),
      outcomes: outs.rows.map(r => ({ events: String(r.events), n: Number(r.n) })),
      pa,
      abs: [...abs.values()],
    }
  } catch (e) {
    console.error('[runBuilder] DB error:', (e as Error).message)
    return null
  }
}
