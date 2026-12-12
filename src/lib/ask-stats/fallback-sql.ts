// src/lib/ask-stats/fallback-sql.ts
//
// Zero-API-key deterministic Baseball NL-to-SQL compiler.
// Guarantees /api/ask-stats works even when no LLM key is configured or an LLM call fails.

import type { ResolvedEntities } from './entities'
import type { SqlGeneration } from './prompt'

const PITCH_MAP: { re: RegExp; codes: string[]; label: string }[] = [
  { re: /\bsliders?\b/i, codes: ['SL'], label: 'Sliders (SL)' },
  { re: /\bsweepers?\b/i, codes: ['ST'], label: 'Sweepers (ST)' },
  { re: /\b(?:four[- ]?seam(?:er)?s?|fastballs?|heaters?)\b/i, codes: ['FF'], label: 'Four-Seam Fastballs (FF)' },
  { re: /\bsinkers?\b/i, codes: ['SI'], label: 'Sinkers (SI)' },
  { re: /\bcutters?\b/i, codes: ['FC'], label: 'Cutters (FC)' },
  { re: /\bcurveballs?\b/i, codes: ['CU', 'KC'], label: 'Curveballs (CU/KC)' },
  { re: /\bchangeups?\b/i, codes: ['CH'], label: 'Changeups (CH)' },
  { re: /\bsplitters?\b/i, codes: ['FS'], label: 'Splitters (FS)' },
]

const PA_SELECT = `
  COUNT(*) AS pitches,
  COUNT(*) FILTER (WHERE s.events IS NOT NULL) AS pa,
  COUNT(*) FILTER (WHERE s.events IN ('single','double','triple','home_run','field_out','force_out','grounded_into_double_play','fielders_choice','fielders_choice_out','double_play','triple_play','field_error','strikeout','strikeout_double_play')) AS ab,
  COUNT(*) FILTER (WHERE s.events IN ('single','double','triple','home_run')) AS h,
  COUNT(*) FILTER (WHERE s.events = 'home_run') AS hr,
  ROUND(
    COUNT(*) FILTER (WHERE s.events IN ('single','double','triple','home_run'))::numeric /
    NULLIF(COUNT(*) FILTER (WHERE s.events IN ('single','double','triple','home_run','field_out','force_out','grounded_into_double_play','fielders_choice','fielders_choice_out','double_play','triple_play','field_error','strikeout','strikeout_double_play')), 0),
    3
  ) AS avg,
  ROUND(
    COUNT(*) FILTER (WHERE s.events IN ('single','double','triple','home_run','walk','intent_walk','hit_by_pitch'))::numeric /
    NULLIF(COUNT(*) FILTER (WHERE s.events IN ('single','double','triple','home_run','field_out','force_out','grounded_into_double_play','fielders_choice','fielders_choice_out','double_play','triple_play','field_error','strikeout','strikeout_double_play','walk','intent_walk','hit_by_pitch','sac_fly','sac_fly_double_play')), 0),
    3
  ) AS obp,
  ROUND(
    SUM(CASE s.events WHEN 'single' THEN 1 WHEN 'double' THEN 2 WHEN 'triple' THEN 3 WHEN 'home_run' THEN 4 ELSE 0 END)::numeric /
    NULLIF(COUNT(*) FILTER (WHERE s.events IN ('single','double','triple','home_run','field_out','force_out','grounded_into_double_play','fielders_choice','fielders_choice_out','double_play','triple_play','field_error','strikeout','strikeout_double_play')), 0),
    3
  ) AS slg,
  ROUND(
    COUNT(*) FILTER (WHERE s.events IN ('single','double','triple','home_run','walk','intent_walk','hit_by_pitch'))::numeric /
    NULLIF(COUNT(*) FILTER (WHERE s.events IN ('single','double','triple','home_run','field_out','force_out','grounded_into_double_play','fielders_choice','fielders_choice_out','double_play','triple_play','field_error','strikeout','strikeout_double_play','walk','intent_walk','hit_by_pitch','sac_fly','sac_fly_double_play')), 0) +
    SUM(CASE s.events WHEN 'single' THEN 1 WHEN 'double' THEN 2 WHEN 'triple' THEN 3 WHEN 'home_run' THEN 4 ELSE 0 END)::numeric /
    NULLIF(COUNT(*) FILTER (WHERE s.events IN ('single','double','triple','home_run','field_out','force_out','grounded_into_double_play','fielders_choice','fielders_choice_out','double_play','triple_play','field_error','strikeout','strikeout_double_play')), 0),
    3
  ) AS ops,
  ROUND(AVG(s.estimated_woba_using_speedangle) FILTER (WHERE s.estimated_woba_using_speedangle IS NOT NULL), 3) AS xwoba,
  ROUND(AVG(s.launch_speed) FILTER (WHERE s.launch_speed IS NOT NULL), 1) AS avg_ev
`.trim()

export function buildDeterministicSql(
  question: string,
  entities: ResolvedEntities,
  currentYear: number,
): SqlGeneration {
  const q = question.trim()
  const lower = q.toLowerCase()
  const where: string[] = []
  const filters: string[] = []

  // 1. Game type (default regular season unless postseason requested)
  if (/\b(postseason|playoffs?|october|world series|nlcs|alcs|nlds|alds|wild card)\b/i.test(lower)) {
    if (/\bworld series\b/i.test(lower)) {
      where.push(`s.game_type = 'W'`)
      filters.push('World Series')
    } else {
      where.push(`s.game_type IN ('F','D','L','W')`)
      filters.push('Postseason')
    }
  } else {
    where.push(`s.game_type = 'R'`)
    filters.push('Regular Season')
  }

  // 2. Year / date range
  const sinceMatch = /\bsince\s+(20\d{2})\b/i.exec(lower)
  const rangeMatch = /\b(20\d{2})\s*(?:-|to|through)\s*(20\d{2})\b/i.exec(lower)
  const inYearMatch = /\b(?:in\s+)?(20\d{2})\b/i.exec(lower)
  if (rangeMatch) {
    const y1 = Number(rangeMatch[1])
    const y2 = Number(rangeMatch[2])
    where.push(`s.game_year BETWEEN ${Math.min(y1, y2)} AND ${Math.max(y1, y2)}`)
    filters.push(`${Math.min(y1, y2)}–${Math.max(y1, y2)}`)
  } else if (sinceMatch) {
    const y = Number(sinceMatch[1])
    where.push(`s.game_year >= ${y}`)
    filters.push(`Since ${y}`)
  } else if (inYearMatch) {
    const y = Number(inYearMatch[1])
    where.push(`s.game_year = ${y}`)
    filters.push(`${y} Season`)
  } else if (/\bthis season|this year\b/i.test(lower)) {
    where.push(`s.game_year = ${currentYear}`)
    filters.push(`${currentYear} Season`)
  }

  // 3. Base states
  if (/\bbases\s+loaded\b/i.test(lower)) {
    where.push(`s.on_1b IS NOT NULL AND s.on_2b IS NOT NULL AND s.on_3b IS NOT NULL`)
    filters.push('Bases Loaded')
  } else if (/\b(?:runners?\s+on\s+)?2nd\s*(?:&|and)\s*3rd\b/i.test(lower)) {
    where.push(`s.on_2b IS NOT NULL AND s.on_3b IS NOT NULL`)
    filters.push('Runners on 2B & 3B')
  } else if (/\b(?:risp|runners?\s+in\s+scoring\s+position)\b/i.test(lower)) {
    where.push(`(s.on_2b IS NOT NULL OR s.on_3b IS NOT NULL)`)
    filters.push('RISP')
  } else if (/\bbases\s+empty\b/i.test(lower)) {
    where.push(`s.on_1b IS NULL AND s.on_2b IS NULL AND s.on_3b IS NULL`)
    filters.push('Bases Empty')
  }

  // 4. Count & outs
  const exactCount = /\b([0-3])-([0-2])\s*(?:count)?\b/.exec(lower)
  if (exactCount) {
    where.push(`s.balls = ${Number(exactCount[1])} AND s.strikes = ${Number(exactCount[2])}`)
    filters.push(`${exactCount[1]}-${exactCount[2]} Count`)
  } else if (/\b(?:2[- ]?strike|two[- ]?strike)\b/i.test(lower)) {
    where.push(`s.strikes = 2`)
    filters.push('2-Strike Counts')
  } else if (/\bfull\s+count\b/i.test(lower)) {
    where.push(`s.balls = 3 AND s.strikes = 2`)
    filters.push('3-2 Full Count')
  }

  const outsMatch = /\b([0-2])\s+outs?\b/i.exec(lower)
  if (outsMatch) {
    where.push(`s.outs_when_up = ${Number(outsMatch[1])}`)
    filters.push(`${outsMatch[1]} Out${outsMatch[1] === '1' ? '' : 's'}`)
  }

  // 4b. Inning & handedness & home/away filters
  const inningLater = /\b([1-9])(?:st|nd|rd|th)\s+inning\s+(?:or\s+later|\+)\b/i.exec(lower)
  const exactInning = /\b(?:in\s+the\s+)?([1-9])(?:st|nd|rd|th)\s+inning\b/i.exec(lower)
  if (inningLater) {
    where.push(`s.inning >= ${Number(inningLater[1])}`)
    filters.push(`Inning ${inningLater[1]}+`)
  } else if (exactInning) {
    where.push(`s.inning = ${Number(exactInning[1])}`)
    filters.push(`Inning ${exactInning[1]}`)
  } else if (/\blate\s+innings?\b/i.test(lower)) {
    where.push(`s.inning >= 7`)
    filters.push('Inning 7+')
  }

  if (/\b(?:vs\.?|against)\s+(?:lefties|lhp|left[- ]handed)\b/i.test(lower)) {
    where.push(`s.p_throws = 'L'`)
    filters.push('vs LHP')
  } else if (/\b(?:vs\.?|against)\s+(?:righties|rhp|right[- ]handed)\b/i.test(lower)) {
    where.push(`s.p_throws = 'R'`)
    filters.push('vs RHP')
  }

  if (/\bat\s+home\b|\bhome\s+games?\b/i.test(lower)) {
    where.push(`s.inning_topbot = 'Bot'`)
    filters.push('Home Games')
  } else if (/\bon\s+the\s+road\b|\baway\s+games?\b/i.test(lower)) {
    where.push(`s.inning_topbot = 'Top'`)
    filters.push('Road Games')
  }

  // 5. Pitch type
  for (const pm of PITCH_MAP) {
    if (pm.re.test(lower)) {
      where.push(`s.pitch_type IN (${pm.codes.map(c => `'${c}'`).join(',')})`)
      filters.push(pm.label)
      break
    }
  }

  // 6. Subject & opponent (Player vs Team, Bullpen, or Team Situational Record)
  const player = entities.players[0] ?? null
  const team = entities.teams[0] ?? null
  const isBullpen = /\b(bullpen|relievers?|relief)\b/i.test(lower)
  const wantsRecord = /\brecord\b/i.test(lower) && Boolean(team)
  const bySeason = /\b(by season|by year|broken down by season)\b/i.test(lower)

  let subject = 'MLB'
  if (player) {
    subject = player.full_name
    const isPitchingQuestion = /\b(era|whip|fip|allowed|pitching|as a pitcher)\b/i.test(lower)
    where.push(isPitchingQuestion ? `s.pitcher = ${player.mlbam_id}` : `s.batter = ${player.mlbam_id}`)
    if (team) {
      where.push(isPitchingQuestion ? `s.batting_team = '${team.code}'` : `s.fielding_team = '${team.code}'`)
      filters.push(`vs ${team.name}`)
    }
  } else if (team) {
    subject = isBullpen ? `${team.name} Bullpen` : team.name
    if (isBullpen) {
      where.push(`s.fielding_team = '${team.code}'`)
      where.push(`s.inning >= 6`)
      filters.push('Bullpen (Inning 6+)')
    } else {
      where.push(`s.batting_team = '${team.code}'`)
    }
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''

  // Always build a companion play/game detail query (up to 50 most recent matching events)
  const teamCodeForWl = team?.code ?? null
  const detailSql = `SELECT
  s.game_date,
  s.away_team || ' @ ' || s.home_team AS matchup,
  ${
    teamCodeForWl
      ? `CASE WHEN g.winning_team = '${teamCodeForWl}' THEN 'W ' || COALESCE(g.away_score::text,'') || '-' || COALESCE(g.home_score::text,'')
              WHEN g.winning_team IS NOT NULL THEN 'L ' || COALESCE(g.away_score::text,'') || '-' || COALESCE(g.home_score::text,'')
              ELSE COALESCE(g.away_score::text,'') || '-' || COALESCE(g.home_score::text,'') END`
      : `COALESCE(g.away_score::text,'') || '-' || COALESCE(g.home_score::text,'')`
  } AS score,
  s.inning_topbot || ' ' || s.inning::text AS inning,
  COALESCE(bp.full_name, s.batter::text) AS batter,
  COALESCE(pp.full_name, s.pitcher::text) AS pitcher,
  COALESCE(s.pitch_type, '—') AS pitch,
  s.release_speed AS mph,
  COALESCE(s.events, s.description, '—') AS outcome,
  s.launch_speed AS ev,
  ROUND(s.estimated_woba_using_speedangle, 3) AS xwoba
FROM public.statcast_pitches s
LEFT JOIN public.games g ON g.game_pk = s.game_pk
LEFT JOIN public.players bp ON bp.mlbam_id = s.batter
LEFT JOIN public.players pp ON pp.mlbam_id = s.pitcher
${whereClause}
ORDER BY s.game_date DESC, s.inning DESC
LIMIT 50`

  if (wantsRecord && team) {
    const sql = `WITH filtered_pitches AS (
  SELECT s.*
  FROM public.statcast_pitches s
  ${whereClause}
),
game_rec AS (
  SELECT
    COUNT(DISTINCT CASE WHEN g.winning_team = '${team.code}' THEN g.game_pk END) AS wins,
    COUNT(DISTINCT CASE WHEN g.winning_team IS NOT NULL AND g.winning_team <> '${team.code}' THEN g.game_pk END) AS losses
  FROM (SELECT DISTINCT game_pk FROM filtered_pitches) sg
  JOIN public.games g ON g.game_pk = sg.game_pk
)
SELECT
  gr.wins,
  gr.losses,
  ROUND(gr.wins::numeric / NULLIF(gr.wins + gr.losses, 0), 3) AS win_pct,
  ${PA_SELECT}
FROM filtered_pitches s
CROSS JOIN game_rec gr
GROUP BY gr.wins, gr.losses`

    return {
      sql,
      detailSql,
      interpretation: {
        subject,
        filters,
        metric_focus: 'Situational Team Record & Batting Line',
      },
      explanation: `Measures ${subject}'s W-L record and situational batting line across games matching ${filters.join(', ')}.`,
    }
  }

  // By season: GROUPING SETS adds one all-seasons total row (season = NULL) so the headline
  // reads the whole range, not just the newest season. route.ts splits it back out.
  const sql = bySeason
    ? `SELECT
  s.game_year AS season,
  ${PA_SELECT}
FROM public.statcast_pitches s
${whereClause}
GROUP BY GROUPING SETS ((s.game_year), ())
ORDER BY s.game_year DESC NULLS FIRST
LIMIT 50`
    : `SELECT
  ${PA_SELECT}
FROM public.statcast_pitches s
${whereClause}`

  return {
    sql,
    detailSql,
    interpretation: {
      subject,
      filters,
      metric_focus: isBullpen ? 'Bullpen Contact Quality Allowed' : 'Situational Statcast Split',
    },
    explanation: `Aggregates pitch-level Statcast results for ${subject} filtered by ${filters.join(', ')}.`,
  }
}
