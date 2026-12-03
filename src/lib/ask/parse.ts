// src/lib/ask/parse.ts
//
// Turns what a person typed into an AskSpec with Claude (structured output, so the reply always matches AskSpecSchema). Claude only DESCRIBES the question:
// names as typed, stat keys and split codes from the catalog. Resolving a name to a player or team, deciding what the data can answer, and every number are done
// in code (resolve.ts, execute.ts), so a wrong guess here can change what is asked but never invents a result.
//
// Model: claude-haiku-5-5 at low effort. This is a short extraction on a page where the person is waiting, so speed matters more than depth; the constant below is the one
// place to change it. The long fixed instructions come first and are cached; today's date goes in the user message so it does not break the cache.
// Returns null (and logs with a [parseQuestion] prefix) when the key is missing or the call fails: the page then says the parser is unavailable, never guesses.

import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { ModelSpecSchema, toSpec, GAME_TYPE_VALUES, GAME_TYPE_CODE, groupOfStat, situationList, statList, type AskSpec } from '@/lib/ask/spec'
import { CURRENT_SEASON, DEFAULT_QUERY, parseQuery } from '@/lib/stats-query-catalog'
import { log } from '@/lib/log'

const MODEL = 'claude-haiku-5-5'

const INSTRUCTIONS = `You turn a baseball stats question into a structured description. You do not answer it. Fill the fields from what the person wrote and nothing else.

Rules:
- No player but a stat ("who hit the most home runs in a World Series since 2022", "lowest ERA in 2024", "most strikeouts in the postseason") is a league-wide ranking: player null, role and stats filled, order desc (most/highest) or asc (fewest/lowest), and do not ask for a player in clarify. In a league-wide ranking, "strikeouts", "walks", "ERA" and "saves" mean the pitching stat unless the person says batters or hitters.
- player: the name as typed. Fix obvious typos in the spelling only if you are sure ("Gerrite coles" -> "Gerrit Cole"). If the question names no player, null (and ask in clarify).
- role: "hitting" for batting questions (home runs, average, OPS...), "pitching" for pitching ones (ERA, strikeouts as a pitcher, innings...). If the person says "numbers" or "stats" with no other hint, use null and the answer will use the player's main role.
- stats: only keys from the lists below, matching the role. "HR" for a hitter is "hr"; for a pitcher it is "p_hr". "record" or "numbers" or "stats" means no particular stat: leave stats empty. Several stats may be asked at once.
- place and relation. "at <ballpark or team's park>" -> relation "at". "vs <team>" or "against <team>" -> "vs". "with <team>" or "as a <team name>" -> "with". Only "in <place>" ("stats in Washington") -> "in" because it could mean any of the three. The word "with" before a SITUATION ("with RISP", "with two outs", "with runners on", "with the bases loaded") is NOT a team: put it in situation and leave place and relation null. relation "with" is only for a real team name ("with the Phillies"). place is never the player's own name. A ballpark name stays as typed ("Nationals Park") with relation "at".
- game_type: "World Series" -> world_series; "playoffs", "postseason", "October" -> postseason; "NLCS/ALCS" -> championship_series; "NLDS/ALDS" -> division_series; "wild card" -> wild_card; "regular season" -> regular. Otherwise null.
- from_season / to_season: "since 2022" -> from 2022, to null. "in 2023" -> both 2023. "from 2019 to 2021" -> 2019 and 2021. "last season" is the year before today's year, "this season" is today's year. Career or no time words -> both null. "then" or "since then" right after a year the person already used means that same range.
- situation: one code from the situation list when the question has one of those situations (RISP, two outs, bases loaded, full count, 7th inning or later, home games, vs lefties...). Use exactly one code. If there are two situations (for example RISP and two outs) pick the code that covers both if one exists (risp2), otherwise use the first and put the other in unsupported.
- Batted-ball fields: "95 mph or harder", "95+ exit velocity", "hard hit" (95+) -> ev_min 95. "under 80 mph" -> ev_max 80. Launch angle limits -> la_min / la_max ("barrel-like 25 to 30 degrees"). "ground balls / line drives / fly balls / pop-ups" -> bb_type. "hits", "home runs", "extra-base hits" asked together with one of these -> result. For these questions leave stats empty (the answer shows its own batted-ball numbers).
- pitch_type: "against sliders" -> SL, "sweepers" -> ST, "fastballs / four-seamers" -> FF, "sinkers" -> SI, "cutters" -> FC, "curveballs" -> CU, "changeups" -> CH, "splitters" -> FS. opponent: "vs Gerrit Cole" / "against Skubal" where the name is a PLAYER (not a team) -> opponent, with place and relation null. date_from / date_to only for exact dates; years go in from_season / to_season.
- level: "in AAA", "Triple-A", "for the RailRiders" style minor-league wording -> aaa; "Double-A" -> aa; "High-A" -> high_a; "Single-A" / "Low-A" -> a; "rookie ball" -> rookie. Empty for the majors (the default). "minors" with no level named -> aaa. A minor-league team name goes in place only if the person names it as a team; the level alone does not need a place.
- unsupported: anything the person asked that these fields cannot express (a pitch type, a specific opposing pitcher, "since the All-Star break", a ranking...). Quote their words. Leave it empty if you captured everything.
- clarify: a single short question, only if the question cannot be answered without it. Do not ask about things you can reasonably default.
Examples:
"Gerrit Cole with RISP in the postseason since 2022" -> player "Gerrit Cole", role pitching, situation risp, game_type postseason, from_season 2022, place null, relation null.
"Judge OPS vs the Red Sox in 2024" -> player "Aaron Judge", stats [ops], place "Red Sox", relation vs, from_season 2024, to_season 2024.
"how does Ohtani hit at Coors Field" -> player "Shohei Ohtani", role hitting, place "Coors Field", relation at.
"Freddie Freeman with two outs against lefties" -> player "Freddie Freeman", situation: use the code for two outs, put "against lefties" in unsupported (only one situation fits).
"Skubal strikeouts in the World Series" -> player "Tarik Skubal", role pitching, stats [p_so], game_type world_series.
"Bryce Harper hits with exit velocity of 95 mph or more since 2022" -> player "Bryce Harper", role hitting, ev_min 95, result hit, from_season 2022.
"HR in a World Series since 2022" -> player null, role hitting, stats [hr], game_type world_series, from_season 2022, order desc.
"Otto Kemp in AAA" -> player "Otto Kemp", role hitting, level aaa.
"Judge home runs over 100 mph" -> player "Aaron Judge", role hitting, ev_min 100, result home_run.
Never invent a player, team or number. If you are unsure, leave the field null.

Allowed game_type values: ${GAME_TYPE_VALUES.join(', ')}.

Hitting stat keys: ${statList('hitting')}

Pitching stat keys: ${statList('pitching')}

Situation codes (code - label):
${situationList().map(s => `${s.code} - ${s.label}`).join('\n')}`

let client: Anthropic | null = null
function getClient(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  return client
}

const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '')
const TYPE_BY_CODE = Object.fromEntries(Object.entries(GAME_TYPE_CODE).map(([k, v]) => [v, k])) as Record<string, AskSpec['game_type']>

/**
 * Tidy what Claude returned and fill gaps from the site's rule-based phrase matcher (parseQuery), which knows the closed vocabulary exactly (RISP, innings, counts,
 * postseason rounds, years). Claude's answer always wins; the rules only fill a field Claude left empty, so a missed "RISP" or "World Series" is caught but a
 * reading Claude chose is never overridden. Also drops a place that is empty or just the player's own name, and a relation with no place.
 */
export function reconcile(spec: AskSpec, question: string): AskSpec {
  const out: AskSpec = { ...spec, stats: [...spec.stats], unsupported: [...spec.unsupported] }
  out.player = out.player?.trim() || null
  out.place = out.place?.trim() || null
  if (out.place && out.player && norm(out.place) === norm(out.player)) out.place = null
  if (!out.place) out.relation = null
  const rules = parseQuery(question, DEFAULT_QUERY)
  const st = rules.state as { split?: string; gameType?: string; from?: number; to?: number; group?: 'hitting' | 'pitching' | 'fielding' }
  if (!out.situation && st.split) out.situation = st.split
  if (!out.game_type && st.gameType && TYPE_BY_CODE[st.gameType]) out.game_type = TYPE_BY_CODE[st.gameType]
  if (out.from_season == null && out.to_season == null && st.from != null) {
    out.from_season = st.from
    out.to_season = st.to != null && st.to < CURRENT_SEASON ? st.to : null
  }
  if (out.stats.length === 0 && rules.metrics.length) {
    const g = st.group === 'pitching' ? 'pitching' : 'hitting'
    out.stats = rules.metrics.filter(k => groupOfStat(k) === g)
    if (!out.role) out.role = g
  }
  return out
}

export async function parseQuestion(question: string, today: string): Promise<AskSpec | null> {
  const c = getClient()
  if (!c) {
    log.error('parseQuestion', 'ANTHROPIC_API_KEY is not set')
    return null
  }
  // One retry: a structured reply occasionally fails validation on an enum field (seen once in 28 runs), and a second attempt almost always succeeds.
  let lastErr: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await c.messages.parse({
        model: MODEL,
        max_tokens: 1500,
        cache_control: { type: 'ephemeral' },
        system: INSTRUCTIONS,
        messages: [{ role: 'user', content: `Today is ${today}.\n\nQuestion: ${question.slice(0, 400)}` }],
        output_config: { effort: 'low', format: zodOutputFormat(ModelSpecSchema) },
      })
      if (res.parsed_output) return reconcile(toSpec(res.parsed_output), question)
      lastErr = `no parsed output ${res.stop_reason ?? ''}`
    } catch (e) { lastErr = e instanceof Error ? e.message : e }
  }
  log.error('parseQuestion', 'Claude call failed', lastErr)
  return null
}
