// src/lib/ask/execute.ts
//
// Answers an AskSpec from the MLB Stats API (free, no auth): resolve the player and place, plan which of the two data paths can answer, run it per season, sum the
// counting stats and recompute every rate from the sums (never an average of averages: METRICS.compute from stats-query-catalog.ts), and describe what was done.
//
//   Game-log path     stats=gameLog per season. Handles: seasons, game type (regular season, postseason, one round), and a team as vs / at / with.
//                     "at <ballpark>" = games where that club was the home team (neutral-site games count as the designated home club's).
//   Situation path    stats=statSplits per season with ONE sitCode (RISP, two outs, a count, an inning, home or away, vs lefties or righties, a month),
//                     optionally with a game type. It cannot be combined with a team or ballpark: the API has no such intersection.
// Anything else comes back as an explicit "can't yet" with plain ways to rephrase and one-click rewrites, never a guess. No data matching = an empty answer saying so.
// Read-only. Calls are throttled (max 6 in flight) and cached in-process (past seasons 24h, the current season 30 min), see stats-query.ts memo().

import { memo, pickTotals } from '@/lib/stats-query'
import { throttledMlbFetch } from '@/lib/mlb-fetch-limiter'
import { HEADLINE, MATRIX_COLS, isValidSplit, metricByKey, metricsFor, type Group, type Totals } from '@/lib/stats-query-catalog'
import { findPlace, findPlayers, type Subject } from '@/lib/ask/resolve'
import { LEVEL_LABEL, LEVEL_SPORT_ID, BB_TYPE_LABEL, PITCH_TYPES, DEFAULT_STATS, GAME_TYPE_CODE, GAME_TYPE_LABEL, RESULT_LABEL, groupOfStat, isBattedBall, situationLabel, type AskSpec } from '@/lib/ask/spec'
import { PITCH_TABLE_FIRST_SEASON, battedBalls } from '@/lib/ask/pitchlevel'
import { leaders } from '@/lib/ask/leaders'
import type { Team } from '@/lib/teams'
import { log } from '@/lib/log'

const MLB = 'https://statsapi.mlb.com/api/v1'
const THIS_YEAR = new Date().getFullYear()
const latestSeason = () => THIS_YEAR - (new Date().getMonth() < 2 ? 1 : 0)

export type Suggestion = { label: string; spec: AskSpec }
export type Chip = { id: 'player' | 'role' | 'level' | 'ranking' | 'place' | 'game_type' | 'seasons' | 'situation'; label: string }
export type Row = { label: string; sample: number | null; values: (string | null)[] }
/** A league-wide ranking (no player named): one row per player, best first. Clicking a name asks the same question about that player. */
export type LeadersAnswer = {
  ok: true; mode: 'leaders'; spec: AskSpec; chips: Chip[]; columns: { key: string; label: string; full: string }[]
  rows: (Row & { playerId: number })[]; sampleLabel: string; notes: string[]; addable: { key: string; label: string; full: string }[]
}
export type PlayerAnswer = Extract<Answer, { ok: true; mode?: 'player' }>
export type Answer =
  | LeadersAnswer
  | {
      ok: true; mode?: 'player'; spec: AskSpec; subject: { id: number; name: string; role: 'hitting' | 'pitching' }; chips: Chip[]
      columns: { key: string; label: string; full: string }[]; rows: Row[]; total: Row; sampleLabel: string
      notes: string[]; alternatives: Suggestion[]; addable: { key: string; label: string; full: string }[]; defaultedStats: boolean
    }
  | { ok: false; kind: 'clarify' | 'unsupported' | 'nodata' | 'unavailable'; spec: AskSpec; message: string; howToAsk: string[]; suggestions: Suggestion[]; options?: Suggestion[] }

const HOW_TO_ASK = [
  'Name a player, then say what you want: "Bryce Harper OPS", "Gerrit Cole strikeouts".',
  'Include one place if you like: "at Nationals Park", "vs the Yankees", "with the Phillies".',
  'Give a time: "in 2024", "since 2022", "career", or a stage: "in the World Series", "in the postseason".',
  'Name one situation: "with runners in scoring position", "with two outs", "full count", "7th inning or later", "vs lefties", "in July".',
]

const withSpec = (spec: AskSpec, patch: Partial<AskSpec>): AskSpec => ({ ...spec, ...patch, unsupported: [], clarify: null })

// ── data fetching ───────────────────────────────────────────────────────────

type Blob = Record<string, unknown>
export type LogSplit = { isHome?: boolean; team?: { id: number; name?: string }; opponent?: { id: number; name?: string }; date?: string; stat: Blob }
type SitSplit = { stat: Blob }

async function getJson(url: string): Promise<any> {
  const res = await throttledMlbFetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`MLB ${res.status}`)
  return res.json()
}

export const gameLog = (id: number, group: Group, season: number, gt: string, sport = 1) =>
  memo(`ask-log|${id}|${group}|${season}|${gt}|${sport}`, season, async (): Promise<LogSplit[]> => {
    try { return (await getJson(`${MLB}/people/${id}/stats?stats=gameLog&group=${group}&season=${season}&gameType=${gt}&sportId=${sport}`)).stats?.[0]?.splits ?? [] }
    catch (e) { log.error('gameLog', 'failed', `${id} ${season} ${e instanceof Error ? e.message : e}`); throw e }
  })

const sitSplits = (id: number, group: Group, season: number, gt: string, code: string, sport = 1) =>
  memo(`ask-sit|${id}|${group}|${season}|${gt}|${code}|${sport}`, season, async (): Promise<SitSplit[]> => {
    try { return (await getJson(`${MLB}/people/${id}/stats?stats=statSplits&group=${group}&season=${season}&gameType=${gt}&sitCodes=${code}&sportId=${sport}`)).stats?.[0]?.splits ?? [] }
    catch (e) { log.error('sitSplits', 'failed', `${id} ${season} ${code} ${e instanceof Error ? e.message : e}`); throw e }
  })

/** The seasons a player has a line at one minor-league level (one yearByYear call), so a career there is only the seasons that exist. */
const levelSeasons = (id: number, group: Group, sport: number) =>
  memo(`ask-lvl|${id}|${group}|${sport}`, THIS_YEAR, async (): Promise<number[]> => {
    const j = await getJson(`${MLB}/people/${id}/stats?stats=yearByYear&group=${group}&sportId=${sport}`)
    return [...new Set(((j.stats?.[0]?.splits ?? []) as { season?: string }[]).map(x => Number(x.season)).filter(Number.isFinite))].sort()
  })

function add(acc: Totals, t: Totals) { for (const [k, v] of Object.entries(t)) acc[k] = (acc[k] ?? 0) + (Number.isFinite(v) ? v : 0) }
const sampleKey = (g: Group) => (g === 'hitting' ? 'plateAppearances' : 'battersFaced')

// ── helpers for the answer ──────────────────────────────────────────────────

function chipsOf(spec: AskSpec, subject: Subject, role: string, place: Team | null, relation: AskSpec['relation'], from: number, to: number): Chip[] {
  const chips: Chip[] = [{ id: 'player', label: subject.name }, { id: 'role', label: role === 'hitting' ? 'Batting' : 'Pitching' }]
  if (spec.level) chips.push({ id: 'level', label: LEVEL_LABEL[spec.level] })
  if (place && relation) chips.push({ id: 'place', label: relation === 'at' ? `At ${place.short} home games` : relation === 'with' ? `With the ${place.short}` : `Vs the ${place.short}` })
  chips.push({ id: 'game_type', label: spec.game_type ? `In ${GAME_TYPE_LABEL[spec.game_type]}` : 'Regular season' })
  chips.push({ id: 'seasons', label: spec.from_season == null && spec.to_season == null ? (from === to ? `Career (${from})` : `Career (${from}–${to})`) : from === to ? String(from) : `${from}–${to}` })
  if (spec.situation) chips.push({ id: 'situation', label: situationLabel(spec.situation) })
  return chips
}

function addable(group: 'hitting' | 'pitching', shown: string[]) {
  const order = [...HEADLINE[group], ...MATRIX_COLS[group], ...metricsFor(group).map(m => m.key)]
  return [...new Set(order)].filter(k => !shown.includes(k)).map(k => metricByKey(k)).filter((m): m is NonNullable<typeof m> => !!m).map(m => ({ key: m.key, label: m.label, full: m.full || m.label }))
}

/** One-click rewrites that each drop one filter, so a question that matched nothing (or could not be combined) still leads somewhere. */
function relaxations(spec: AskSpec): Suggestion[] {
  const out: Suggestion[] = []
  if (spec.level) out.push({ label: 'In the majors instead', spec: withSpec(spec, { level: null }) })
  if (spec.situation) out.push({ label: `Without “${situationLabel(spec.situation)}”`, spec: withSpec(spec, { situation: null }) })
  if (spec.place) out.push({ label: `Without the team or ballpark`, spec: withSpec(spec, { place: null, relation: null }) })
  if (spec.game_type) out.push({ label: 'Over the regular season', spec: withSpec(spec, { game_type: null }) })
  if (isBattedBall(spec)) out.push({ label: 'Without the ball-in-play filters', spec: withSpec(spec, { ev_min: null, ev_max: null, la_min: null, la_max: null, bb_type: null, result: null, pitch_type: null, opponent: null, date_from: null, date_to: null, velo_min: null, velo_max: null, zone: null, inning_from: null, inning_to: null, balls: null, strikes: null, outs: null, stand: null, p_throws: null }) })
  if (spec.from_season != null || spec.to_season != null) out.push({ label: 'Over his whole career', spec: withSpec(spec, { from_season: null, to_season: null }) })
  return out
}

// ── the answer ──────────────────────────────────────────────────────────────

export async function answer(spec: AskSpec): Promise<Answer> {
  const fail = (kind: 'clarify' | 'unsupported' | 'nodata' | 'unavailable', message: string, suggestions: Suggestion[] = [], options?: Suggestion[]): Answer =>
    ({ ok: false, kind, spec, message, howToAsk: HOW_TO_ASK, suggestions, options })

  if (!spec.player) {
    // no player but a stat: a league-wide ranking ("HR in a World Series since 2022"); otherwise there is nothing to rank or look up
    if (spec.stats.length) return leaders(spec, latestSeason(), { fail, withSpec, addable })
    return fail('clarify', spec.clarify ?? 'Which player or stat is this about? For example “Bryce Harper vs Washington” or “most home runs in the World Series since 2022”.')
  }
  let found: Subject[]
  try { found = await findPlayers(spec.player, !!spec.level) } catch { return fail('unavailable', 'The MLB player search did not answer. Try again in a moment.') }
  if (found.length === 0) return fail('clarify', `I could not find a player called “${spec.player}”. Check the spelling or use his full name.`)
  const subject = found[0]
  const others = found.slice(1, 4).filter(p => p.name !== subject.name || p.id !== subject.id)

  // role and stats
  const statGroup = spec.stats.map(groupOfStat).find((g): g is Group => g === 'hitting' || g === 'pitching')
  const role: 'hitting' | 'pitching' = spec.role ?? (statGroup === 'pitching' || statGroup === 'hitting' ? statGroup : subject.position === 'P' ? 'pitching' : 'hitting')
  const wanted = spec.stats.filter(k => groupOfStat(k) === role)
  const stats = wanted.length ? wanted : DEFAULT_STATS[role]
  const metrics = stats.map(k => metricByKey(k)).filter((m): m is NonNullable<typeof m> => !!m)

  // place
  let place: Team | null = null
  let relation = spec.relation
  let m0: ReturnType<typeof findPlace> | null = null
  const alternatives: Suggestion[] = []
  if (spec.place) {
    const m = findPlace(spec.place)
    m0 = m
    if (m.teams.length === 0) return fail('clarify', `I do not recognise “${spec.place}” as a team or ballpark. Try a team name like “Nationals” or a ballpark like “Nationals Park”.`, relaxations(spec))
    if (m.teams.length > 1) {
      return fail('clarify', `“${spec.place}” could be more than one club. Which one?`, [], m.teams.map(t => ({ label: t.name, spec: withSpec(spec, { place: t.name }) })))
    }
    place = m.teams[0]
    if (m.ballpark) relation = 'at'
    if (!relation || relation === 'in') {
      // "in Washington": most likely his games at that ballpark; the other two readings are one click away
      relation = 'at'
      alternatives.push(
        { label: `Against the ${place.short}`, spec: withSpec(spec, { place: place.name, relation: 'vs' }) },
        { label: `While with the ${place.short}`, spec: withSpec(spec, { place: place.name, relation: 'with' }) },
      )
    }
  }
  // The spec handed back keeps the person's own relation ("in" or none stays ambiguous), so the "Did you mean" options survive adding a stat; `relation` is the reading used now.
  // A two-way player (Ohtani) has both a batting and a pitching line, so the other side is always offered (the role may have been a guess from the wording).
  if (subject.position === 'TWP') {
    alternatives.push({ label: role === 'hitting' ? 'His pitching numbers' : 'His batting numbers', spec: withSpec(spec, { role: role === 'hitting' ? 'pitching' : 'hitting', stats: [] }) })
  }
  const effective: AskSpec = { ...spec, role, relation: m0?.ballpark ? 'at' : spec.relation, place: place?.name ?? spec.place, stats, unsupported: [], clarify: null }

  // seasons
  // A career runs from his debut to his last season (or the latest season if he is still playing). MLB's game logs and situation splits reach back well before 2000
  // (checked: Koufax 1965 game log, Bonds 1998 RISP split), so the floor is the start of the modern era, and a very long career is capped to its last 30 seasons.
  const debut = subject.debut ?? 1901
  let from = Math.max(spec.from_season ?? debut, 1901)
  let to = Math.min(spec.to_season ?? subject.last ?? latestSeason(), latestSeason())
  if (from > to) [from, to] = [to, from]
  const capped = to - from > 29
  if (capped) from = to - 29
  let seasons = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const gt = spec.game_type ? GAME_TYPE_CODE[spec.game_type] : 'R'
  const sport = spec.level ? LEVEL_SPORT_ID[spec.level] : 1
  if (spec.level) {
    if (isBattedBall(spec)) return fail('unsupported', `Exit velocity, launch angle and pitch-type questions are only available for the majors: our pitch data does not include ${LEVEL_LABEL[spec.level]}.`, relaxations(effective).filter(x => x.label.startsWith('In the majors') || x.label.startsWith('Without the ball')))
    if (place) return fail('unsupported', `A team or ballpark filter is for major-league clubs. Remove it to see ${subject.name} in ${LEVEL_LABEL[spec.level]}.`, relaxations(effective).filter(x => x.label.startsWith('Without the team')))
    // a minor-league career is only the seasons he has a line at that level (the major-league debut year says nothing here)
    let have: number[]
    try { have = await levelSeasons(subject.id, role, sport) } catch { return fail('unavailable', 'The MLB stats service did not answer. Try again in a moment.') }
    const lo = spec.from_season ?? 0, hi = spec.to_season ?? 9999
    seasons = have.filter(y => y >= lo && y <= hi).slice(-30)
    if (!seasons.length) return fail('nodata', `${subject.name} has no ${role === 'hitting' ? 'batting' : 'pitching'} seasons at ${LEVEL_LABEL[spec.level]}${spec.from_season != null || spec.to_season != null ? ' in those years' : ''}.`, relaxations(effective))
    from = seasons[0]; to = seasons[seasons.length - 1]
  }

  // ball-in-play questions (exit velocity, launch angle, batted-ball type): our pitch table, 2022 onward, no team / ballpark / game type
  if (isBattedBall(spec)) {
    if (place || spec.game_type) {
      return fail('unsupported', `Ball-in-play questions (exit velocity, launch angle, pitch type, a named pitcher) can be asked with a situation and seasons, but not yet with ${place ? 'a team or ballpark' : 'a game type like the postseason'}: our pitch table does not record that.`, relaxations(effective).filter(s => s.label.startsWith('Without') || s.label.startsWith('Over the regular')))
    }
    if (to < PITCH_TABLE_FIRST_SEASON) return fail('nodata', `Exit velocity and launch angle are available from ${PITCH_TABLE_FIRST_SEASON} on. Ask about ${PITCH_TABLE_FIRST_SEASON} or later.`, relaxations(effective))
    let oppId: number | null = null
    let oppName = ''
    if (spec.opponent) {
      let opp: Subject[]
      try { opp = await findPlayers(spec.opponent) } catch { return fail('unavailable', 'The MLB player search did not answer. Try again in a moment.') }
      if (!opp.length) return fail('clarify', `I could not find a player called “${spec.opponent}”. Check the spelling or use his full name.`, relaxations(effective))
      oppId = opp[0].id; oppName = opp[0].name
    }
    // exact dates narrow the seasons that are read
    const dFrom = spec.date_from ? Number(spec.date_from.slice(0, 4)) : null, dTo = spec.date_to ? Number(spec.date_to.slice(0, 4)) : null
    const bFrom = Math.max(from, PITCH_TABLE_FIRST_SEASON, dFrom ?? 0)
    const bTo = dTo ? Math.min(to, dTo) : to
    let seasonsBB
    try { seasonsBB = await battedBalls(subject.id, role, spec, bFrom, bTo, oppId) }
    catch { return fail('unavailable', 'The pitch data did not answer. Try again in a moment.') }
    const bits: string[] = []
    if (spec.ev_min != null && spec.ev_max != null) bits.push(`${spec.ev_min}–${spec.ev_max} mph`)
    else if (spec.ev_min != null) bits.push(`${spec.ev_min}+ mph`)
    else if (spec.ev_max != null) bits.push(`up to ${spec.ev_max} mph`)
    if (spec.la_min != null || spec.la_max != null) bits.push(`launch angle ${spec.la_min ?? '−'}–${spec.la_max ?? '+'}°`)
    if (spec.bb_type) bits.push(BB_TYPE_LABEL[spec.bb_type])
    if (spec.result) bits.push(RESULT_LABEL[spec.result])
    if (spec.velo_min != null || spec.velo_max != null) bits.push(`pitches ${spec.velo_min != null && spec.velo_max != null ? `${spec.velo_min}–${spec.velo_max}` : spec.velo_min != null ? `${spec.velo_min}+` : `up to ${spec.velo_max}`} mph`)
    if (spec.zone) bits.push(spec.zone === 'in_zone' ? 'in the zone' : spec.zone === 'out_zone' ? 'out of the zone' : spec.zone === 'heart' ? 'heart of the zone' : `zone ${spec.zone}`)
    if (spec.inning_from != null || spec.inning_to != null) bits.push(`inning ${spec.inning_from ?? 1}${spec.inning_to != null && spec.inning_to !== spec.inning_from ? `–${spec.inning_to}` : spec.inning_from != null && spec.inning_to == null ? '+' : ''}`)
    if (spec.balls != null || spec.strikes != null) bits.push(`count ${spec.balls ?? '?'}-${spec.strikes ?? '?'}`)
    if (spec.outs != null) bits.push(`${spec.outs} out${spec.outs === 1 ? '' : 's'}`)
    if (spec.stand) bits.push(`batter ${spec.stand === 'L' ? 'left' : 'right'}-handed`)
    if (spec.p_throws) bits.push(`${spec.p_throws === 'L' ? 'left' : 'right'}-handed pitcher`)
    if (spec.pitch_type) bits.push(`off ${PITCH_TYPES[spec.pitch_type] ?? spec.pitch_type}s`)
    if (oppName) bits.push(`${role === 'hitting' ? 'against' : 'facing'} ${oppName}`)
    if (spec.date_from || spec.date_to) bits.push(`${spec.date_from ?? 'start'} to ${spec.date_to ?? 'now'}`)
    const bbChips: Chip[] = [{ id: 'player', label: subject.name }, { id: 'role', label: role === 'hitting' ? 'Batting' : 'Pitching' }, { id: 'game_type', label: `Balls in play: ${bits.join(', ') || 'all'}` },
      { id: 'seasons', label: spec.from_season == null && spec.to_season == null ? `Since ${bFrom}` : bFrom === bTo ? String(bTo) : `${bFrom}–${bTo}` }]
    if (spec.situation) bbChips.push({ id: 'situation', label: situationLabel(spec.situation) })
    if (!seasonsBB.length) return fail('nodata', `${subject.name} has no balls in play for: ${bbChips.slice(2).map(c => c.label).join(' · ')}.`, relaxations(effective))
    const f0 = (v: number | null, d = 1) => (v == null ? null : v.toFixed(d))
    const f3 = (v: number | null) => (v == null ? null : v.toFixed(3).replace(/^0/, ''))
    const sum = (k: 'bbe' | 'hits' | 'hr') => seasonsBB.reduce((a, r) => a + r[k], 0)
    const wmean = (k: 'avgEv' | 'avgLa' | 'xwoba') => { const w = seasonsBB.filter(r => r[k] != null); const n = w.reduce((a, r) => a + r.bbe, 0); return n ? w.reduce((a, r) => a + (r[k] as number) * r.bbe, 0) / n : null }
    const dropRate = (a: (string | null)[]) => (spec.result ? a.filter((_, i) => i !== 3) : a)   // hits per ball in play is 1.000 by definition once the result is limited
    const vals = (r: { bbe: number; hits: number; hr: number; avgEv: number | null; maxEv: number | null; avgLa: number | null; xwoba: number | null }) => dropRate([String(r.bbe), String(r.hits), String(r.hr), f3(r.bbe ? r.hits / r.bbe : null), f0(r.avgEv), f0(r.maxEv), f0(r.avgLa), f3(r.xwoba)])
    const tot = { bbe: sum('bbe'), hits: sum('hits'), hr: sum('hr'), avgEv: wmean('avgEv'), maxEv: Math.max(...seasonsBB.map(r => r.maxEv ?? 0)) || null, avgLa: wmean('avgLa'), xwoba: wmean('xwoba') }
    const notes = [`Balls in play only, from our pitch table (${PITCH_TABLE_FIRST_SEASON} to now). “Hit rate” is hits divided by these balls in play.`]
    if (from < PITCH_TABLE_FIRST_SEASON) notes.push(`Earlier seasons are left out: exit velocity is tracked from ${PITCH_TABLE_FIRST_SEASON} in our data.`)
    if (!spec.game_type) notes.push('Regular season and postseason games are both included.')
    return {
      ok: true, spec: effective, subject: { id: subject.id, name: subject.name, role }, chips: bbChips,
      columns: ([{ key: 'bbe', label: 'BBE', full: 'Batted balls in play' }, { key: 'hits', label: 'H', full: 'Hits' }, { key: 'hr', label: 'HR', full: 'Home runs' }, { key: 'hit_rate', label: 'Hit rate', full: 'Hits per ball in play' },
        { key: 'avg_ev', label: 'Avg EV', full: 'Average exit velocity (mph)' }, { key: 'max_ev', label: 'Max EV', full: 'Hardest ball (mph)' }, { key: 'avg_la', label: 'Avg LA', full: 'Average launch angle (degrees)' }, { key: 'xwoba', label: 'xwOBA', full: 'Expected wOBA on these balls' }]).filter(c => !(spec.result && c.key === 'hit_rate')),
      rows: seasonsBB.map(r => ({ label: String(r.season), sample: r.bbe, values: vals(r) })),
      total: { label: seasonsBB.length > 1 ? 'Total' : String(seasonsBB[0].season), sample: tot.bbe, values: vals(tot) },
      sampleLabel: 'balls in play', notes, alternatives, addable: [], defaultedStats: true,
    }
  }

  // plan
  if (spec.unsupported.length && !spec.situation) {
    // part of the question cannot be expressed: say so, but still answer the part we understood below, noting what was left out
  }
  if (spec.situation && place) {
    return fail('unsupported', `I can do “${situationLabel(spec.situation)}” or a team or ballpark filter, but not both together yet: MLB’s situation splits cannot be combined with a team.`, relaxations(effective).filter(s => s.label.startsWith('Without')))
  }
  if (spec.situation && !isValidSplit(spec.situation, role)) {
    return fail('unsupported', `“${situationLabel(spec.situation)}” is not available for ${role === 'hitting' ? 'hitters' : 'pitchers'}.`, relaxations(effective).filter(s => s.label.startsWith('Without')))
  }

  const rows: { season: number; t: Totals }[] = []
  try {
    if (spec.situation) {
      const parts = await Promise.all(seasons.map(async s => ({ s, splits: await sitSplits(subject.id, role, s, gt, spec.situation!, sport) })))
      for (const { s, splits } of parts) {
        const t: Totals = {}
        for (const sp of splits) add(t, pickTotals(role, sp.stat))
        if ((t[sampleKey(role)] ?? 0) > 0) rows.push({ season: s, t })
      }
    } else {
      const parts = await Promise.all(seasons.map(async s => ({ s, splits: await gameLog(subject.id, role, s, gt, sport) })))
      for (const { s, splits } of parts) {
        const keep = place
          ? splits.filter(g => (relation === 'vs' ? g.opponent?.id === place!.id : relation === 'with' ? g.team?.id === place!.id : (g.isHome && g.team?.id === place!.id) || (!g.isHome && g.opponent?.id === place!.id)))
          : splits
        const t: Totals = {}
        for (const g of keep) add(t, pickTotals(role, g.stat))
        if ((t[sampleKey(role)] ?? 0) > 0) rows.push({ season: s, t })
      }
    }
  } catch {
    return fail('unavailable', 'The MLB stats service did not answer. Try again in a moment.')
  }

  const chips = chipsOf(effective, subject, role, place, relation, from, to)
  if (rows.length === 0) {
    return fail('nodata', `${subject.name} has no ${role === 'hitting' ? 'plate appearances' : 'batters faced'} for: ${chips.slice(2).map(c => c.label).join(' · ')}.`, relaxations(effective))
  }

  const total: Totals = {}
  for (const r of rows) add(total, r.t)
  // MLB leaves earned runs out of situation splits, so a sum of "0" would make ERA read 0.00: those stats are shown as a dash, never as a made-up zero.
  const noEarnedRuns = new Set(spec.situation && role === 'pitching' ? ['era', 'p_er'] : [])
  const fmt = (t: Totals) => metrics.map(m => { if (noEarnedRuns.has(m.key)) return null; const v = m.compute(t); return v == null || !Number.isFinite(v) ? null : m.fmt(v) })
  const n = (t: Totals) => Number(t[sampleKey(role)] ?? 0)

  const notes: string[] = []
  if (spec.level) notes.push(`${LEVEL_LABEL[spec.level]} only, across every club he played for at that level.`)
  if (!spec.game_type) notes.push('Regular season only. Say “in the postseason” or “in the World Series” to include playoff games.')
  if (relation === 'at' && place) notes.push(`“At” means games where the ${place.short} were the home team, so neutral-site games count as theirs.`)
  if (spec.situation && role === 'pitching' && metrics.some(m => m.key === 'era')) notes.push('MLB does not publish earned runs for situation splits, so ERA is blank here.')
  if (spec.unsupported.length) notes.push(`Left out because it cannot be combined yet: ${spec.unsupported.join('; ')}.`)
  if (capped) notes.push(`Showing his last 30 seasons (${from}–${to}). Name a range, like “in 1998”, to look further back.`)
  if (others.length) notes.push(`Showing ${subject.name}${subject.debut ? ` (debut ${subject.debut})` : ''}. Other matches: ${others.map(o => o.name).join(', ')}.`)

  return {
    ok: true, spec: effective, subject: { id: subject.id, name: subject.name, role }, chips,
    columns: metrics.map(m => ({ key: m.key, label: m.label, full: m.full || m.label })),
    rows: rows.map(r => ({ label: String(r.season), sample: n(r.t), values: fmt(r.t) })),
    total: { label: rows.length > 1 ? 'Total' : String(rows[0].season), sample: n(total), values: fmt(total) },
    sampleLabel: role === 'hitting' ? 'PA' : 'batters faced', notes, alternatives, addable: addable(role, stats), defaultedStats: wanted.length === 0,
  }
}
