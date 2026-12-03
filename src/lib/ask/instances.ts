// src/lib/ask/instances.ts
//
// "Every instance" behind one season row of an answer: open a season and see each ball in play (pitch-level questions) or each game (everything else) that went into
// its numbers. It applies the same spec as answer() (execute.ts) through the same readers, so the list always adds up to the season row it hangs under.
//   Ball-in-play questions  one row per ball: date, inning, count, outs, the pitch, who it was against, result, exit velocity, launch angle, type, xwOBA (pitchlevel.ts).
//   Everything else         one row per game from MLB's game log: date, opponent, then the same stats as the answer, worked out for that single game.
//   Situation splits        MLB publishes only the season total for these, so there is nothing to list; says so instead of guessing.
// Read-only. Capped at INSTANCE_CAP rows (the note says when it cuts). Opponent names for the pitch list come from one batched MLB people lookup; if that fails the
// rows still show, with a dash for the name.

import { pickTotals, memo } from '@/lib/stats-query'
import { throttledMlbFetch } from '@/lib/mlb-fetch-limiter'
import { metricByKey, type Group } from '@/lib/stats-query-catalog'
import { findPlace, findPlayers } from '@/lib/ask/resolve'
import { gameLog } from '@/lib/ask/execute'
import { ballsInPlayRows } from '@/lib/ask/pitchlevel'
import { LEVEL_SPORT_ID, GAME_TYPE_CODE, DEFAULT_STATS, groupOfStat, isBattedBall, BB_TYPE_LABEL, PITCH_TYPES, type AskSpec } from '@/lib/ask/spec'
import { log } from '@/lib/log'

export const INSTANCE_CAP = 1500
/** One plotted ball, in the same order as the rows. x/y are Savant hit coordinates (null when Savant has none), px/pz where the pitch crossed the plate, top/bot the batter's zone. */
export type Point = { x: number | null; y: number | null; px: number | null; pz: number | null; top: number | null; bot: number | null; ev: number | null; la: number | null; events: string }
export type Instances = { columns: string[]; rows: string[][]; note?: string; points?: Point[]; chartNote?: string }

type Ball = {
  game_date: string; events: string; launch_speed: number | string | null; launch_angle: number | string | null; estimated_woba: number | string | null; on_1b: number | null; on_2b: number | null; on_3b: number | null
  game_pk: number; at_bat_number: number; plate_x: number | string | null; plate_z: number | string | null; sz_top: number | string | null; sz_bot: number | string | null
  inning: number; outs_when_up: number; balls: number; strikes: number; bb_type: string | null; pitch_type: string | null; release_speed: number | string | null; pitcher_id: number; batter_id: number
}
const COLS = 'game_date,events,launch_speed,launch_angle,estimated_woba,on_1b,on_2b,on_3b,inning,outs_when_up,balls,strikes,bb_type,pitch_type,release_speed,pitcher_id,batter_id,game_pk,at_bat_number,plate_x,plate_z,sz_top,sz_bot'
const n = (v: number | string | null) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const fix = (v: number | string | null, d = 1) => { const x = n(v); return x == null ? '—' : x.toFixed(d) }
const nice = (e: string) => e.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
const dateLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// Where each ball landed comes from Baseball Savant's per-player CSV (hc_x / hc_y), joined to our rows on game and at-bat number. One request per player-season, run only
// when someone opens a season (an API route, never page render), uncached because the file is over the 2 MB fetch-cache limit. If Savant does not answer the list still shows
// and the spray chart says it is unavailable.
function csvLine(line: string): string[] {
  const out: string[] = []; let cur = '', q = false
  for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = '' } else cur += ch }
  out.push(cur); return out
}
async function sprayCoords(playerId: number, role: Group, season: number): Promise<Map<string, [number, number]> | null> {
  const who = role === 'hitting' ? `player_type=batter&batters_lookup%5B%5D=${playerId}` : `player_type=pitcher&pitchers_lookup%5B%5D=${playerId}`
  try {
    const res = await fetch(`https://baseballsavant.mlb.com/statcast_search/csv?hfGT=R%7CF%7CD%7CL%7CW%7C&hfSea=${season}%7C&${who}&type=details&all=true`, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TheEdge/1.0)', Accept: 'text/csv,*/*' }, cache: 'no-store', signal: AbortSignal.timeout(40_000) })
    if (!res.ok) throw new Error(`Savant ${res.status}`)
    const lines = (await res.text()).replace(/^\uFEFF/, '').trim().split('\n')
    const head = csvLine(lines[0]).map(h => h.trim().toLowerCase())
    const gi = head.indexOf('game_pk'), ai = head.indexOf('at_bat_number'), xi = head.indexOf('hc_x'), yi = head.indexOf('hc_y')
    if ([gi, ai, xi, yi].some(i => i < 0)) throw new Error('Savant columns missing')
    const m = new Map<string, [number, number]>()
    for (let i = 1; i < lines.length; i++) {
      const c = csvLine(lines[i]); const x = parseFloat(c[xi]), y = parseFloat(c[yi])
      if (Number.isFinite(x) && Number.isFinite(y) && x !== 0) m.set(`${c[gi]}-${c[ai]}`, [x, y])
    }
    return m
  } catch (e) { log.error('instances', 'spray coordinates failed', e instanceof Error ? e.message : e); return null }
}

async function names(ids: number[]): Promise<Map<number, string>> {
  const out = new Map<number, string>()
  const uniq = [...new Set(ids)].filter(Boolean)
  for (let i = 0; i < uniq.length; i += 100) {
    const chunk = uniq.slice(i, i + 100)
    try {
      const people = await memo(`ask-names|${chunk.join(',')}`, new Date().getFullYear(), async () => {
        const res = await throttledMlbFetch(`https://statsapi.mlb.com/api/v1/people?personIds=${chunk.join(',')}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
        if (!res.ok) throw new Error(`MLB people ${res.status}`)
        return ((await res.json()) as { people?: { id: number; fullName: string }[] }).people ?? []
      })
      for (const p of people) out.set(p.id, p.fullName)
    } catch (e) { log.error('instances', 'name lookup failed', e instanceof Error ? e.message : e) }
  }
  return out
}

export async function instancesFor(spec: AskSpec, playerId: number, season: number): Promise<Instances> {
  const role: Group = spec.role === 'pitching' ? 'pitching' : 'hitting'

  if (isBattedBall(spec)) {
    let opponentId: number | null = null
    if (spec.opponent) opponentId = (await findPlayers(spec.opponent))[0]?.id ?? null
    const rows = await ballsInPlayRows<Ball>(playerId, role, spec, season, opponentId, COLS, INSTANCE_CAP)
    const shown = rows.slice(0, INSTANCE_CAP)
    const [who, coords] = await Promise.all([names(shown.map(r => (role === 'hitting' ? r.pitcher_id : r.batter_id))), sprayCoords(playerId, role, season)])
    const points: Point[] = shown.map(r => {
      const c = coords?.get(`${r.game_pk}-${r.at_bat_number}`)
      return { x: c?.[0] ?? null, y: c?.[1] ?? null, px: n(r.plate_x), pz: n(r.plate_z), top: n(r.sz_top), bot: n(r.sz_bot), ev: n(r.launch_speed), la: n(r.launch_angle), events: r.events }
    })
    return {
      points, chartNote: coords ? undefined : 'Hit locations are not available right now, so the spray chart is empty. The other charts still work.',
      columns: ['Date', 'Inning', 'Count', 'Outs', 'Pitch', role === 'hitting' ? 'Pitcher' : 'Batter', 'Result', 'Exit velo', 'Launch angle', 'Type', 'xwOBA'],
      rows: shown.map(r => [
        dateLabel(r.game_date), String(r.inning), `${r.balls}-${r.strikes}`, String(r.outs_when_up),
        `${r.pitch_type ? (PITCH_TYPES[r.pitch_type] ?? r.pitch_type) : '—'}${n(r.release_speed) != null ? ` ${fix(r.release_speed)}` : ''}`,
        who.get(role === 'hitting' ? r.pitcher_id : r.batter_id) ?? '—', nice(r.events), fix(r.launch_speed), `${fix(r.launch_angle)}°`,
        r.bb_type ? (BB_TYPE_LABEL[r.bb_type as keyof typeof BB_TYPE_LABEL]?.replace(/s$/, '') ?? r.bb_type) : '—', n(r.estimated_woba) == null ? '—' : n(r.estimated_woba)!.toFixed(3).replace(/^0/, ''),
      ]),
      note: rows.length >= INSTANCE_CAP ? `Showing the first ${INSTANCE_CAP}.` : undefined,
    }
  }

  if (spec.situation) {
    return { columns: [], rows: [], note: 'MLB publishes situation splits only as a season total, so there are no individual instances to list for this question. Remove the situation to see game by game.' }
  }

  // game by game, applying the same team / ballpark reading as the answer
  const place = spec.place ? findPlace(spec.place).teams[0] ?? null : null
  const relation = place ? (!spec.relation || spec.relation === 'in' ? 'at' : spec.relation) : null
  const gt = spec.game_type ? GAME_TYPE_CODE[spec.game_type] : 'R'
  const splits = await gameLog(playerId, role, season, gt, spec.level ? LEVEL_SPORT_ID[spec.level] : 1)
  const keep = place
    ? splits.filter(g => (relation === 'vs' ? g.opponent?.id === place.id : relation === 'with' ? g.team?.id === place.id : (g.isHome && g.team?.id === place.id) || (!g.isHome && g.opponent?.id === place.id)))
    : splits
  const keys = (spec.stats.filter(k => groupOfStat(k) === role).length ? spec.stats.filter(k => groupOfStat(k) === role) : DEFAULT_STATS[role]).filter(k => k !== 'h_g' && k !== 'g' && k !== 'pa')   // games and PA are already columns of their own below
  const metrics = keys.map(k => metricByKey(k)).filter((m): m is NonNullable<typeof m> => !!m && m.label !== (role === 'hitting' ? 'PA' : 'BF'))
  const sample = role === 'hitting' ? 'plateAppearances' : 'battersFaced'
  const sorted = [...keep].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  return {
    columns: ['Date', 'Opponent', role === 'hitting' ? 'PA' : 'BF', ...metrics.map(m => m.label)],
    rows: sorted.slice(0, INSTANCE_CAP).map(g => {
      const t = pickTotals(role, g.stat)
      return [g.date ? dateLabel(g.date) : '—', `${g.isHome ? 'vs' : '@'} ${g.opponent?.name ?? '—'}`, String(t[sample] ?? 0), ...metrics.map(m => { const v = m.compute(t); return v == null || !Number.isFinite(v) ? '—' : m.fmt(v) })]
    }),
    note: 'One game per row. Rates in a single game (like batting average) are for that game only.',
  }
}
