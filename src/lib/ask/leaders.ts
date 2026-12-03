// src/lib/ask/leaders.ts
//
// League-wide questions with no player named: "HR in a World Series since 2022", "lowest ERA in 2024", "most strikeouts in the postseason". Ranks every player for one stat.
// One call per season to MLB's league stats endpoint (stats=season, playerPool=ALL, the most-used players first, limit 1000), then the seasons are summed per player and
// every rate is recomputed from the sums (METRICS.compute), never averaged. A player who changed clubs in a season is several rows from MLB; the sum by player id joins them.
// Handles seasons, game type, minor-league level and "with <team>". Situations, ballpark / "vs" teams and ball-in-play filters have no league-wide source, so they come back
// as an explicit "not yet" with a one-click rewrite. Rate stats need a minimum sample so a one-at-bat .1000 does not top the list (the note says what it was).
// Read-only, throttled, cached through memo() like the rest of the Ask code. Returns the LeadersAnswer defined in execute.ts.

import { memo, pickTotals } from '@/lib/stats-query'
import { throttledMlbFetch } from '@/lib/mlb-fetch-limiter'
import { metricByKey, type Group, type Totals } from '@/lib/stats-query-catalog'
import { findPlace } from '@/lib/ask/resolve'
import { DEFAULT_STATS, GAME_TYPE_CODE, GAME_TYPE_LABEL, LEVEL_LABEL, LEVEL_SPORT_ID, groupOfStat, isBattedBall, situationLabel, type AskSpec } from '@/lib/ask/spec'
import type { Answer, LeadersAnswer, Suggestion } from '@/lib/ask/execute'
import { log } from '@/lib/log'

const MLB = 'https://statsapi.mlb.com/api/v1'
const TOP = 25
type Split = { player?: { id: number; fullName: string }; stat: Record<string, unknown> }

const seasonRows = (role: Group, season: number, gt: string, sport: number, teamId: number | null) =>
  memo(`ask-lead|${role}|${season}|${gt}|${sport}|${teamId ?? 0}`, season, async (): Promise<Split[]> => {
    const sort = role === 'hitting' ? 'plateAppearances' : 'battersFaced'
    const url = `${MLB}/stats?stats=season&group=${role}&season=${season}&gameType=${gt}&playerPool=ALL&sortStat=${sort}&order=desc&limit=1000&sportId=${sport}${teamId ? `&teamId=${teamId}` : ''}`
    try {
      const res = await throttledMlbFetch(url, { cache: 'no-store', signal: AbortSignal.timeout(25_000) })
      if (!res.ok) throw new Error(`MLB ${res.status}`)
      return ((await res.json()) as { stats?: { splits?: Split[] }[] }).stats?.[0]?.splits ?? []
    } catch (e) { log.error('leaders', 'season failed', `${season} ${e instanceof Error ? e.message : e}`); throw e }
  })

export async function leaders(
  spec: AskSpec, latest: number,
  ctx: { fail: (kind: 'clarify' | 'unsupported' | 'nodata' | 'unavailable', message: string, suggestions?: Suggestion[], options?: Suggestion[]) => Answer; withSpec: (s: AskSpec, p: Partial<AskSpec>) => AskSpec; addable: (g: 'hitting' | 'pitching', shown: string[]) => LeadersAnswer['addable'] },
): Promise<Answer> {
  const { fail, withSpec } = ctx
  const statGroup = spec.stats.map(groupOfStat).find((g): g is Group => g === 'hitting' || g === 'pitching')
  const role: 'hitting' | 'pitching' = spec.role ?? (statGroup === 'pitching' ? 'pitching' : 'hitting')
  const stats = spec.stats.filter(k => groupOfStat(k) === role)
  if (!stats.length) return fail('clarify', 'Which stat should I rank by? For example “most home runs in the World Series since 2022” or “lowest ERA in 2024”.')
  const primary = metricByKey(stats[0])!
  const order = spec.order ?? (primary.sortDesc ? 'desc' : 'asc')

  const drop: Suggestion[] = []
  if (spec.situation) drop.push({ label: `Without “${situationLabel(spec.situation)}”`, spec: withSpec(spec, { situation: null }) })
  if (isBattedBall(spec)) drop.push({ label: 'Without the ball-in-play filters', spec: withSpec(spec, { ev_min: null, ev_max: null, la_min: null, la_max: null, bb_type: null, result: null, pitch_type: null, opponent: null, date_from: null, date_to: null, velo_min: null, velo_max: null, zone: null, inning_from: null, inning_to: null, balls: null, strikes: null, outs: null, stand: null, p_throws: null }) })
  if (spec.situation || isBattedBall(spec)) return fail('unsupported', 'League-wide rankings cannot use a situation or exit-velocity filter yet: MLB publishes those for one player at a time. Name a player, or remove the filter.', drop)
  let teamId: number | null = null, teamName = ''
  if (spec.place) {
    const m = findPlace(spec.place)
    if (m.teams.length !== 1) return fail('clarify', `“${spec.place}” does not point to one club. Which team?`, [], m.teams.map(t => ({ label: t.name, spec: withSpec(spec, { place: t.name, relation: 'with' }) })))
    if (spec.relation && spec.relation !== 'with' && spec.relation !== 'in') return fail('unsupported', 'A league-wide ranking can be limited to one club’s players (“for the Yankees”), but not to games against a team or at a ballpark yet.', [{ label: 'Without the team or ballpark', spec: withSpec(spec, { place: null, relation: null }) }])
    teamId = m.teams[0].id; teamName = m.teams[0].short
  }

  const from = spec.from_season ?? spec.to_season ?? latest
  const to = Math.min(spec.to_season ?? latest, latest)
  const all = Array.from({ length: Math.max(0, to - Math.min(from, to) + 1) }, (_, i) => Math.min(from, to) + i)
  const seasons = all.slice(-20)
  const gt = spec.game_type ? GAME_TYPE_CODE[spec.game_type] : 'R'
  const sport = spec.level ? LEVEL_SPORT_ID[spec.level] : 1

  let perSeason: Split[][]
  try { perSeason = await Promise.all(seasons.map(s => seasonRows(role, s, gt, sport, teamId))) }
  catch { return fail('unavailable', 'The MLB stats service did not answer. Try again in a moment.') }

  const byPlayer = new Map<number, { name: string; t: Totals }>()
  for (const splits of perSeason) for (const sp of splits) {
    if (!sp.player) continue
    const cur = byPlayer.get(sp.player.id) ?? { name: sp.player.fullName, t: {} }
    for (const [k, v] of Object.entries(pickTotals(role, sp.stat as never))) cur.t[k] = (cur.t[k] ?? 0) + (Number.isFinite(v) ? v : 0)
    byPlayer.set(sp.player.id, cur)
  }
  const sampleKey = role === 'hitting' ? 'plateAppearances' : 'battersFaced'
  const sampleLabel = role === 'hitting' ? 'PA' : 'batters faced'
  const minSample = primary.kind === 'rate' ? (gt === 'R' ? 150 : 10) * Math.min(seasons.length, 3) : 0
  const metrics = stats.map(k => metricByKey(k)!)
  const ranked = [...byPlayer.entries()]
    .map(([id, p]) => ({ id, name: p.name, t: p.t, v: primary.compute(p.t) }))
    .filter(r => r.v != null && Number.isFinite(r.v) && (r.t[sampleKey] ?? 0) >= minSample && (primary.kind === 'rate' || r.v !== 0))
    .sort((a, b) => (order === 'desc' ? (b.v! - a.v!) : (a.v! - b.v!)))
    .slice(0, TOP)
  const chips = [
    { id: 'ranking' as const, label: `${primary.kind === 'count' ? (order === 'desc' ? 'Most' : 'Fewest') : (order === 'desc' ? 'Highest' : 'Lowest')} ${primary.full.toLowerCase()}` },
    { id: 'role' as const, label: role === 'hitting' ? 'Batting' : 'Pitching' },
    ...(teamName ? [{ id: 'place' as const, label: `For the ${teamName}` }] : []),
    ...(spec.level ? [{ id: 'level' as const, label: LEVEL_LABEL[spec.level] }] : []),
    { id: 'game_type' as const, label: spec.game_type ? `In ${GAME_TYPE_LABEL[spec.game_type]}` : 'Regular season' },
    { id: 'seasons' as const, label: seasons.length === 1 ? String(seasons[0]) : `${seasons[0]}–${seasons[seasons.length - 1]}` },
  ]
  if (!ranked.length) return fail('nodata', `Nothing matches: ${chips.map(c => c.label).join(' · ')}.`, [
    ...(spec.game_type ? [{ label: 'Over the regular season', spec: withSpec(spec, { game_type: null }) }] : []),
    ...(spec.from_season != null ? [{ label: 'Over the latest season', spec: withSpec(spec, { from_season: null, to_season: null }) }] : []),
  ])
  const notes = ['Source: MLB Stats API. Each player’s seasons are added together and rates are recalculated from the totals.']
  if (spec.from_season == null && spec.to_season == null) notes.push(`Showing ${latest}. Say “since 2022” or “in 2023” for other seasons.`)
  if (minSample) notes.push(`Rate stats need at least ${minSample.toLocaleString('en-US')} ${sampleLabel} so a tiny sample cannot top the list.`)
  if (all.length > seasons.length) notes.push(`Showing the last 20 seasons (${seasons[0]}–${seasons[seasons.length - 1]}).`)
  return {
    ok: true, mode: 'leaders', spec: { ...spec, role, stats, order }, chips, sampleLabel,
    columns: metrics.map(m => ({ key: m.key, label: m.label, full: m.full || m.label })),
    rows: ranked.map(r => ({ label: r.name, playerId: r.id, sample: r.t[sampleKey] ?? 0, values: metrics.map(m => { const v = m.compute(r.t); return v == null || !Number.isFinite(v) ? null : m.fmt(v) }) })),
    notes, addable: ctx.addable(role, stats),
  }
}
