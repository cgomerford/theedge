// src/lib/ask/spec.ts
//
// The shape of a question on the new "Ask the stats" page, and the lists the parser is allowed to choose from.
// A typed phrase becomes an AskSpec (src/lib/ask/parse.ts), the spec is resolved to real ids (resolve.ts), planned against what the data can do (execute.ts),
// and answered. The spec is also what the page keeps on screen, so "add a stat" or "swap the ballpark" edits the spec and re-runs it with no new parse.
// The parser only DESCRIBES the question (names as typed, catalog keys, catalog split codes). It never produces ids or numbers: those come from code.

import { z } from 'zod'
import { METRICS, SPLIT_FAMILIES, metricByKey, type Group } from '@/lib/stats-query-catalog'

export const GAME_TYPE_VALUES = ['regular', 'postseason', 'wild_card', 'division_series', 'championship_series', 'world_series'] as const
/** The MLB Stats API gameType code for each. */
export const GAME_TYPE_CODE: Record<(typeof GAME_TYPE_VALUES)[number], string> = {
  regular: 'R', postseason: 'P', wild_card: 'F', division_series: 'D', championship_series: 'L', world_series: 'W',
}
export const GAME_TYPE_LABEL: Record<(typeof GAME_TYPE_VALUES)[number], string> = {
  regular: 'regular season', postseason: 'the postseason', wild_card: 'the Wild Card round', division_series: 'the Division Series',
  championship_series: 'the League Championship Series', world_series: 'the World Series',
}

export const BB_TYPE_VALUES = ['ground_ball', 'line_drive', 'fly_ball', 'popup'] as const
export const RESULT_VALUES = ['hit', 'single', 'double', 'triple', 'home_run', 'extra_base_hit', 'out'] as const
export const PITCH_TYPES: Record<string, string> = { FF: 'Four-seam fastball', SI: 'Sinker', FC: 'Cutter', SL: 'Slider', ST: 'Sweeper', SV: 'Slurve', CU: 'Curveball', KC: 'Knuckle curve', CH: 'Changeup', FS: 'Splitter' }
export const BB_TYPE_LABEL: Record<(typeof BB_TYPE_VALUES)[number], string> = { ground_ball: 'ground balls', line_drive: 'line drives', fly_ball: 'fly balls', popup: 'pop-ups' }
export const RESULT_LABEL: Record<(typeof RESULT_VALUES)[number], string> = { hit: 'hits', single: 'singles', double: 'doubles', triple: 'triples', home_run: 'home runs', extra_base_hit: 'extra-base hits', out: 'outs' }

export const LEVEL_VALUES = ['aaa', 'aa', 'high_a', 'a', 'rookie'] as const
/** MLB Stats API sportId for each minor-league level (the majors are sportId 1 and are the default, so a null level means MLB). */
export const LEVEL_SPORT_ID: Record<(typeof LEVEL_VALUES)[number], number> = { aaa: 11, aa: 12, high_a: 13, a: 14, rookie: 16 }
export const LEVEL_LABEL: Record<(typeof LEVEL_VALUES)[number], string> = { aaa: 'Triple-A', aa: 'Double-A', high_a: 'High-A', a: 'Single-A', rookie: 'Rookie ball' }

export const AskSpecSchema = z.object({
  player: z.string().nullable().describe('The player exactly as typed, e.g. "Bryce Harper". null if no player is named.'),
  role: z.enum(['hitting', 'pitching']).nullable().describe('Whether the question is about his hitting or his pitching. null if it is not clear.'),
  stats: z.array(z.string()).describe('Stat keys from the lists in the instructions. Empty if the person did not ask for particular stats.'),
  place: z.string().nullable().describe('A team, city or ballpark as typed, e.g. "Washington", "Nationals Park", "the Yankees". null if none.'),
  relation: z.enum(['at', 'vs', 'with', 'in']).nullable().describe('How the place relates: at = in that ballpark; vs = against that team; with = while playing for that team; in = the person said only "in <place>" and it could be any of the three.'),
  game_type: z.enum(GAME_TYPE_VALUES).nullable().describe('regular, postseason (any playoff round), or one named round. null if not limited.'),
  from_season: z.number().int().nullable().describe('First season, inclusive. "since 2022" = 2022. null for career.'),
  to_season: z.number().int().nullable().describe('Last season, inclusive. "in 2023" = 2023 for both from and to. null means through the latest season.'),
  situation: z.string().nullable().describe('One situation code from the list in the instructions (runners in scoring position, two outs, a count, an inning, home or away, vs lefties or righties, a month). null if none.'),
  ev_min: z.number().nullable().describe('Minimum exit velocity in mph for batted balls, e.g. 95 for "95 mph or harder". null if not asked.'),
  ev_max: z.number().nullable().describe('Maximum exit velocity in mph. null if not asked.'),
  la_min: z.number().nullable().describe('Minimum launch angle in degrees. null if not asked.'),
  la_max: z.number().nullable().describe('Maximum launch angle in degrees. null if not asked.'),
  bb_type: z.enum(BB_TYPE_VALUES).nullable().describe('Batted-ball type if asked: ground_ball, line_drive, fly_ball or popup. null if not asked.'),
  result: z.enum(RESULT_VALUES).nullable().describe('Only when the question is about batted balls: hit = any hit, single, double, triple, home_run, extra_base_hit = doubles, triples and home runs, out = balls in play that were outs. null if not asked.'),
  pitch_type: z.string().nullable().describe('Pitch type code when asked about one pitch: FF four-seam, SI sinker, FC cutter, SL slider, ST sweeper, SV slurve, CU curveball, KC knuckle curve, CH changeup, FS splitter. null if not asked.'),
  opponent: z.string().nullable().describe('A specific opposing PLAYER as typed (the pitcher a hitter faced, or the batter a pitcher faced). null if none. A team goes in place, not here.'),
  date_from: z.string().nullable().describe('First date, as YYYY-MM-DD, when the person gave exact dates ("since June 1 2025"). null otherwise.'),
  date_to: z.string().nullable().describe('End date YYYY-MM-DD. null otherwise.'),
  level: z.enum(LEVEL_VALUES).nullable().describe('Minor-league level when asked: aaa (Triple-A), aa (Double-A), high_a, a (Single-A), rookie. null means the majors.'),
  order: z.enum(['desc', 'asc']).nullable().describe('For a league-wide ranking with no player: desc = most / highest / best; asc = fewest / lowest. null lets the stat decide (lowest ERA leads).'),
  // Pitch-data filters set from the Filters card (Savant-style detail). The question reader never fills these (ModelSpecSchema leaves them out).
  velo_min: z.number().nullable().describe('Minimum pitch velocity, mph.'),
  velo_max: z.number().nullable().describe('Maximum pitch velocity, mph.'),
  zone: z.string().nullable().describe('Where the pitch crossed the plate: a Savant zone 1-9 (strike zone) or 11-14 (outside), or "heart" (5), "in_zone" (1-9), "out_zone" (11-14).'),
  inning_from: z.number().int().nullable().describe('First inning.'),
  inning_to: z.number().int().nullable().describe('Last inning.'),
  balls: z.number().int().nullable().describe('Balls in the count when the plate appearance ended.'),
  strikes: z.number().int().nullable().describe('Strikes in the count when the plate appearance ended.'),
  outs: z.number().int().nullable().describe('Outs in the inning.'),
  stand: z.enum(['L', 'R']).nullable().describe('Batter side.'),
  p_throws: z.enum(['L', 'R']).nullable().describe('Pitcher hand.'),
  unsupported: z.array(z.string()).describe('Each part of the question that none of the fields above can express, in the person\'s own words. Empty if everything was expressed.'),
  clarify: z.string().nullable().describe('One short question to ask the person ONLY when the question cannot be answered without it (for example no player at all). null otherwise.'),
})
export type AskSpec = z.infer<typeof AskSpecSchema>

// What Claude is asked to fill. The structured-output format allows at most 16 optional (nullable) fields, and the spec has more, so four of the text fields use an
// empty string for "not asked" here; toSpec() turns them back into nulls so the rest of the app only ever sees AskSpec.
const looseEnum = (values: readonly string[], describe: string) => z.string().nullable().describe(`${describe} One of: ${values.join(', ')}. null if none applies.`)
const pick1 = <T extends string>(v: string | null, values: readonly T[]): T | null => (v && (values as readonly string[]).includes(v.trim().toLowerCase()) ? (v.trim().toLowerCase() as T) : null)
const UI_ONLY = { velo_min: true, velo_max: true, zone: true, inning_from: true, inning_to: true, balls: true, strikes: true, outs: true, stand: true, p_throws: true } as const
export const ModelSpecSchema = AskSpecSchema.omit(UI_ONLY).extend({
  // enum-like fields are read as plain text and checked in toSpec(): a stray word (the model once answered "away" for "on the road") then becomes "not set" instead of failing the whole reply
  relation: looseEnum(['at', 'vs', 'with', 'in'], 'How the place relates: at = in that ballpark; vs = against that team; with = while playing for that team; in = only "in <place>" was said.'),
  game_type: looseEnum(GAME_TYPE_VALUES, 'regular, postseason (any playoff round), or one named round.'),
  role: looseEnum(['hitting', 'pitching'], 'Whether the question is about his hitting or his pitching.'),
  bb_type: looseEnum(BB_TYPE_VALUES, 'Batted-ball type if asked.'),
  result: looseEnum(RESULT_VALUES, 'Result of a ball in play if asked.'),
  pitch_type: z.string().describe('Pitch type code when asked about one pitch: FF four-seam, SI sinker, FC cutter, SL slider, ST sweeper, SV slurve, CU curveball, KC knuckle curve, CH changeup, FS splitter. Empty string if not asked.'),
  opponent: z.string().describe('A specific opposing PLAYER as typed (the pitcher a hitter faced, or the batter a pitcher faced). Empty string if none. A team goes in place, not here.'),
  order: z.string().describe('For a league-wide ranking with no player named: "desc" for most / highest / best / leaders, "asc" for fewest / lowest. Empty string otherwise.'),
  level: z.string().describe('Minor-league level when asked: aaa (Triple-A / AAA), aa (Double-A), high_a (High-A), a (Single-A / Low-A), rookie. Empty string for the majors or when not said.'),
  date_from: z.string().describe('First date, as YYYY-MM-DD, when the person gave exact dates ("since June 1 2025"). Empty string otherwise.'),
  date_to: z.string().describe('Last date, as YYYY-MM-DD. Empty string otherwise.'),
})
export const toSpec = (m: z.infer<typeof ModelSpecSchema>): AskSpec => ({
  ...m, velo_min: null, velo_max: null, zone: null, inning_from: null, inning_to: null, balls: null, strikes: null, outs: null, stand: null, p_throws: null, relation: pick1(m.relation, ['at', 'vs', 'with', 'in'] as const), game_type: pick1(m.game_type, GAME_TYPE_VALUES), role: pick1(m.role, ['hitting', 'pitching'] as const), bb_type: pick1(m.bb_type, BB_TYPE_VALUES), result: pick1(m.result, RESULT_VALUES),
  pitch_type: m.pitch_type.trim().toUpperCase() || null, opponent: m.opponent.trim() || null, order: m.order.trim().toLowerCase() === 'asc' ? 'asc' : m.order.trim().toLowerCase() === 'desc' ? 'desc' : null, level: (LEVEL_VALUES as readonly string[]).includes(m.level.trim().toLowerCase()) ? (m.level.trim().toLowerCase() as AskSpec['level']) : null, date_from: m.date_from.trim() || null, date_to: m.date_to.trim() || null,
})

export const EMPTY_SPEC: AskSpec = {
  player: null, role: null, stats: [], place: null, relation: null, game_type: null, from_season: null, to_season: null, situation: null, ev_min: null, ev_max: null, la_min: null, la_max: null, bb_type: null, result: null, pitch_type: null, opponent: null, date_from: null, date_to: null, level: null, order: null, velo_min: null, velo_max: null, zone: null, inning_from: null, inning_to: null, balls: null, strikes: null, outs: null, stand: null, p_throws: null, unsupported: [], clarify: null,
}

/** Split codes the parser may use, with their labels, straight from the catalog so the two never drift apart. */
export function situationList(): { code: string; label: string }[] {
  return SPLIT_FAMILIES.flatMap(f => f.splits.map(s => ({ code: s.code, label: `${f.label}: ${s.label}` })))
}
export const situationLabel = (code: string): string => situationList().find(s => s.code === code)?.label.replace(/^[^:]+: /, '') ?? code

/** The stat keys per group, as "key=label" lists for the parser's instructions. */
export function statList(group: Group): string {
  return METRICS.filter(m => m.group === group).map(m => `${m.key}=${m.full || m.label}`).join('; ')
}

/** Which group a stat key belongs to (hitting and pitching keys are different, e.g. hr vs p_hr). */
export const groupOfStat = (key: string): Group | null => metricByKey(key)?.group ?? null

/** What the answer shows when the person did not ask for particular stats. All keys exist in METRICS. */
export const DEFAULT_STATS: Record<'hitting' | 'pitching', string[]> = {
  hitting: ['h_g', 'pa', 'avg', 'obp', 'slg', 'ops', 'hr', 'rbi'],
  pitching: ['g', 'ip', 'era', 'whip', 'p_so', 'p_bb', 'opp_avg'],
}

/** True when the question needs our pitch table (exit velocity, launch angle, batted-ball type, a result of a ball in play, a pitch type, a named opposing player, exact dates): MLB's stat API cannot answer it, the pitch table can. */
export const isBattedBall = (s: AskSpec): boolean => s.ev_min != null || s.ev_max != null || s.la_min != null || s.la_max != null || !!s.bb_type || !!s.result || !!s.pitch_type || !!s.opponent || s.velo_min != null || s.velo_max != null || !!s.zone || s.inning_from != null || s.inning_to != null || s.balls != null || s.strikes != null || s.outs != null || !!s.stand || !!s.p_throws || !!s.date_from || !!s.date_to
