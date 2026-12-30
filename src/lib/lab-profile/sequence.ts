// src/lib/lab-profile/sequence.ts
//
// Sequencing tab (George, 2026-12-24): how real plate appearances with the built sequence turned out. Cloud SQL league_seq_ab only
// (one row a plate appearance) plus seq-baseline.json (what usually happens from each count), both written by build_league_seq_ab.py.
// "Exact" is the same pitches, zones and results from the first pitch. "Similar" is any plate appearance that reached the same count
// and then saw the same last pitch. Situations and this pitcher's own matches are Pro and are not read for anyone else.

import { getGcpSqlPool } from '@/lib/gcp-sql'
import { SITUATIONS, codeOf, countAfter, statesOf, typeOfCode, type Example, type Group, type SequenceResult, type Situation, type Step, type Tally } from '@/components/lab-profile/seqCodes'
import baseline from './seq-baseline.json'

const SQL_OF: Record<Situation, string> = {
  all: 'true', risp: 'risp', empty: 'bases_empty', outs2: 'outs = 2', inn13: 'inning BETWEEN 1 AND 3', inn46: 'inning BETWEEN 4 AND 6', inn7: 'inning >= 7',
  ops: 'hitter & 4 > 0', hr: 'hitter & 8 > 0', gb: 'hitter & 1 > 0', pull: 'hitter & 2 > 0',
  hot: 'temp_f >= 80 AND NOT roof_closed', cold: 'temp_f < 60 AND NOT roof_closed', roof: 'roof_closed', windout: 'wind = 1', windin: 'wind = -1',
}
const OUTCOME = ['Out', 'Strikeout', 'Walk', 'Hit', 'Home run', 'Other']

export type Ask = { steps: Step[]; stand: 'L' | 'R'; throws: 'L' | 'R'; seasons: number[]; pitcher: number; isPro: boolean }

function usualFrom(ask: Ask, count: number, keys: Situation[]) {
  const table = baseline as unknown as Record<string, Tally>
  const out: Partial<Record<Situation, Tally>> = {}
  for (const k of keys) {
    const sum = [0, 0, 0, 0, 0, 0, 0]
    for (const s of ask.seasons) table[`${s}|${ask.stand}${ask.throws}|${count}|${k}`]?.forEach((v, i) => { sum[i] += v })
    out[k] = sum
  }
  return out
}

export async function getSequence(ask: Ask): Promise<SequenceResult | null> {
  const pool = getGcpSqlPool()
  if (!pool) { console.error('[getSequence] DB error: no Cloud SQL URL set'); return null }
  const keys: Situation[] = ask.isPro ? SITUATIONS.map(s => s[0]) : ['all']
  const lateral = `CROSS JOIN LATERAL (VALUES ${keys.map(k => `('${k}', ${SQL_OF[k]})`).join(', ')}) s(k, hit)`
  const states = statesOf(ask.steps), seq = ask.steps.map(codeOf), n = seq.length
  const last = states[n - 1]
  const after = countAfter(ask.steps)
  // once the at-bat is over there is no new count, so it is compared with the count the last pitch was thrown in
  const usualCount = after.end ? Math.floor(last / 10000) : after.b * 3 + after.k

  const side = 'stand = $1 AND p_throws = $2 AND season = ANY($3::int[])'
  const args = [ask.stand, ask.throws, ask.seasons]
  const exactWhere = `states @> $4::int[] AND seq[1:${n}] = $5::smallint[] AND ${side}`
  const exactArgs = [...args, states, seq]
  const simWhere = `states @> $4::int[] AND ${side}`
  const simArgs = [...args, [last]]

  const group = async (where: string, params: unknown[], nextSql: string): Promise<Group> => {
    const r = await pool.query(
      `SELECT s.k, m.nx / 120 AS t, count(*)::int AS n, sum(m.woba_den)::int AS den, coalesce(sum(m.woba * m.woba_den), 0)::float AS w,
              count(*) FILTER (WHERE m.outcome = 1)::int AS so, count(*) FILTER (WHERE m.outcome = 2)::int AS bb,
              count(*) FILTER (WHERE m.outcome IN (3, 4))::int AS h, count(*) FILTER (WHERE m.outcome = 4)::int AS hr
         FROM (SELECT ${nextSql} AS nx, woba, woba_den, outcome, risp, bases_empty, outs, inning, hitter, temp_f, roof_closed, wind
                 FROM league_seq_ab WHERE ${where}) m ${lateral}
        WHERE s.hit GROUP BY s.k, t LIMIT 600`, params)
    const out: Group = {}
    for (const row of r.rows) {
      const g = (out[row.k as Situation] ??= { tally: [0, 0, 0, 0, 0, 0, 0], next: {} })
      ;[row.n, row.den, row.w, row.so, row.bb, row.h, row.hr].forEach((v, i) => { g.tally[i] += Number(v) })
      if (row.t != null) { const t = typeOfCode(Number(row.t) * 120); g.next[t] = (g.next[t] ?? 0) + Number(row.n) }
    }
    return out
  }
  const examples = async (extra: string, params: unknown[]): Promise<{ total: number; list: Example[] }> => {
    const r = await pool.query(
      `SELECT m.*, (SELECT name FROM league_player_season p WHERE p.player_id = m.pitcher ORDER BY p.season DESC LIMIT 1) AS pn,
                   (SELECT name FROM league_player_season p WHERE p.player_id = m.batter ORDER BY p.season DESC LIMIT 1) AS bn,
                   (SELECT to_char(game_date, 'YYYY-MM-DD') FROM game_conditions g WHERE g.game_pk = m.game_pk) AS d
         FROM (SELECT game_pk, ab, season, pitcher, batter, outcome, count(*) OVER ()::int AS total FROM league_seq_ab
                WHERE ${exactWhere}${extra} ORDER BY season DESC, game_pk DESC, ab DESC LIMIT 6) m`, params)
    return {
      total: Number(r.rows[0]?.total ?? 0),
      list: r.rows.map(x => ({ g: Number(x.game_pk), ab: Number(x.ab), n, date: x.d ?? String(x.season), pitcher: x.pn ?? `Pitcher ${x.pitcher}`, batter: x.bn ?? `Hitter ${x.batter}`, outcome: OUTCOME[Number(x.outcome)] })),
    }
  }
  try {
    const [exact, similar, all, mine] = await Promise.all([
      group(exactWhere, exactArgs, `seq[${n + 1}]`),
      n > 1 ? group(simWhere, simArgs, `seq[array_position(states, ${Number(last)}) + 1]`) : Promise.resolve(null),
      examples('', exactArgs),
      ask.isPro ? examples(' AND pitcher = $6', [...exactArgs, ask.pitcher]) : Promise.resolve(null),
    ])
    return { exact, similar, usual: usualFrom(ask, usualCount, keys), start: usualFrom(ask, 0, keys), examples: all.list, mine: mine ? { n: mine.total, examples: mine.list } : null }
  } catch (error) {
    console.error('[getSequence] DB error:', error instanceof Error ? error.message : error)
    return null
  }
}
