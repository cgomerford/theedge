// src/app/api/ask-stats/route.ts
//
// POST /api/ask-stats — Zero-cost deterministic Natural-Language-to-SQL MLB Statcast engine on GCP Cloud SQL (x9lab-db):
//   Step 1: Entity Resolution (team aliases + GCP Cloud SQL pg_trgm lookup -> exact mlbam_id)
//   Step 2: Deterministic Baseball SQL Compiler ($0 LLM cost) -> read-only validator -> GCP Cloud SQL execute_stat_query()

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { mlb } from '@/lib/mlb-cockpit.server-fetch-allowed'
import { resolveEntities, type ResolvedPlayer, type ResolvedTeam } from '@/lib/ask-stats/entities'
import { buildDeterministicSql } from '@/lib/ask-stats/fallback-sql'
import { validateReadOnlySql } from '@/lib/ask-stats/sql-validator'
import { MLB_TEAMS } from '@/lib/teams'
import { log } from '@/lib/log'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const RATE_LIMIT = 40
const WINDOW_MS = 10 * 60_000
const hits = new Map<string, number[]>()

function isAllowed(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter(t => now - t < WINDOW_MS)
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent)
    return false
  }
  hits.set(ip, [...recent, now])
  if (hits.size > 5000) {
    for (const [k, v] of hits) {
      if (v.every(t => now - t >= WINDOW_MS)) hits.delete(k)
    }
  }
  return true
}

const RequestSchema = z.object({
  question: z.string().trim().min(3).max(400),
})

type StatRow = Record<string, unknown>

function toNum(v: unknown): number | null {
  if (v == null || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

function pickKey(row: StatRow, keys: string[]): number | null {
  const lowerMap = new Map<string, unknown>()
  for (const [k, v] of Object.entries(row)) lowerMap.set(k.toLowerCase(), v)
  for (const k of keys) {
    if (lowerMap.has(k)) {
      const n = toNum(lowerMap.get(k))
      if (n != null) return n
    }
  }
  return null
}

function extractSummary(rows: StatRow[]) {
  if (rows.length === 0) return null
  const first = rows[0]
  return {
    wins: pickKey(first, ['wins', 'w']),
    losses: pickKey(first, ['losses', 'l']),
    winPct: pickKey(first, ['win_pct', 'winpct', 'pct']),
    pa: pickKey(first, ['pa', 'plate_appearances']),
    ab: pickKey(first, ['ab', 'at_bats']),
    h: pickKey(first, ['h', 'hits']),
    hr: pickKey(first, ['hr', 'home_runs']),
    avg: pickKey(first, ['avg', 'ba']),
    obp: pickKey(first, ['obp']),
    slg: pickKey(first, ['slg']),
    ops: pickKey(first, ['ops']),
    xwoba: pickKey(first, ['xwoba', 'est_woba', 'estimated_woba']),
    avgEv: pickKey(first, ['avg_ev', 'avg_exit_velo', 'launch_speed', 'ev']),
    pitches: pickKey(first, ['pitches', 'n_pitches', 'pitch_count']),
  }
}

function fmt3(v: number | null): string {
  if (v == null) return '—'
  return v.toFixed(3).replace(/^0/, '')
}

function buildAnswerSentence(
  subject: string,
  _filters: string[],
  summary: ReturnType<typeof extractSummary>,
  isPitchingSide = false,
): string | null {
  void _filters
  if (!summary) return null
  if (summary.wins != null && summary.losses != null) {
    const slash =
      summary.avg != null && summary.obp != null && summary.slg != null
        ? `, batting ${fmt3(summary.avg)} / ${fmt3(summary.obp)} / ${fmt3(summary.slg)}`
        : ''
    const pa = summary.pa != null ? ` across ${summary.pa.toLocaleString('en-US')} plate appearances` : ''
    return `The ${subject} are ${summary.wins}–${summary.losses} (${fmt3(summary.winPct)}) in those games${slash}${pa}.`
  }
  if (summary.avg != null && summary.obp != null && summary.slg != null) {
    const hr = summary.hr != null ? ` with ${summary.hr} HR` : ''
    const xw = summary.xwoba != null ? ` and a ${fmt3(summary.xwoba)} xwOBA` : ''
    if (isPitchingSide) {
      const bf = summary.pa != null ? ` across ${summary.pa.toLocaleString('en-US')} batters faced` : ''
      return `The ${subject} allowed a ${fmt3(summary.avg)} / ${fmt3(summary.obp)} / ${fmt3(summary.slg)} slash line${hr}${xw}${bf}.`
    }
    const pa = summary.pa != null ? ` across ${summary.pa.toLocaleString('en-US')} plate appearances` : ''
    return `${subject} hit ${fmt3(summary.avg)} / ${fmt3(summary.obp)} / ${fmt3(summary.slg)}${hr}${xw}${pa}.`
  }
  if (summary.avgEv != null) {
    const verb = isPitchingSide ? 'allowed an average' : 'averaged'
    return `${subject} ${verb} ${summary.avgEv.toFixed(1)} mph exit velocity${summary.xwoba != null ? ` with a ${fmt3(summary.xwoba)} xwOBA` : ''}.`
  }
  if (summary.xwoba != null) {
    const verb = isPitchingSide ? 'allowed a' : 'recorded a'
    const unit = isPitchingSide ? 'batters faced' : 'plate appearances'
    return `${subject} ${verb} ${fmt3(summary.xwoba)} xwOBA${summary.pa != null ? ` across ${summary.pa.toLocaleString('en-US')} ${unit}` : ''}.`
  }
  return null
}

function buildFollowUps(question: string, subject: string): string[] {
  const lower = question.toLowerCase()
  const out: string[] = []
  if (!lower.includes('by season') && !lower.includes('by year')) {
    out.push(`${question} broken down by season`)
  }
  if (!lower.includes('postseason') && !lower.includes('playoff')) {
    out.push(`${subject} in the postseason`)
  }
  if (!lower.includes('2-strike') && !lower.includes('two-strike')) {
    out.push(`${subject} in 2-strike counts`)
  }
  if (!lower.includes('risp') && !lower.includes('scoring position')) {
    out.push(`${subject} with runners in scoring position`)
  }
  return out.slice(0, 3)
}

function buildEmptyHint(filters: string[]): { message: string; suggestions: string[] } {
  const narrow = filters.length > 0 ? filters.join(', ') : 'the requested combination'
  const suggestions: string[] = []
  if (filters.some(f => /count|2-2|0-2|3-2|strike/i.test(f))) {
    suggestions.push('Remove the exact ball-strike count filter')
  }
  if (filters.some(f => /202\d|season|since/i.test(f))) {
    suggestions.push('Expand the year range (e.g., since 2022)')
  }
  if (filters.some(f => /2nd|3rd|bases loaded|risp|runner/i.test(f))) {
    suggestions.push('Broaden the base state to all RISP')
  }
  if (suggestions.length === 0) {
    suggestions.push('Try a broader season range or fewer simultaneous filters')
  }
  return {
    message: `No matching Statcast events were found for ${narrow}. One or more stacked filters may be too narrow.`,
    suggestions,
  }
}

const NEEDS_PITCH_LEVEL_RE =
  /\b(count|2-2|0-2|1-2|3-2|2-strike|two-strike|full count|slider|sliders|sweeper|sweepers|fastball|fastballs|four-seam|sinker|cutter|curveball|changeup|splitter|exit velo|ev|xwoba|launch angle|2nd\s*(?:&|and)\s*3rd|bases loaded|risp|runners? on|bullpen|relievers?|record)\b/i

type MlbVsTeamResp = {
  stats?: {
    splits?: {
      season?: string
      stat?: {
        gamesPlayed?: number
        plateAppearances?: number
        atBats?: number
        hits?: number
        doubles?: number
        triples?: number
        homeRuns?: number
        rbi?: number
        baseOnBalls?: number
        hitByPitch?: number
        strikeOuts?: number
        sacFlies?: number
        avg?: string
        obp?: string
        slg?: string
        ops?: string
      }
    }[]
  }[]
}

async function tryMlbApiPlayerVsTeam(
  question: string,
  player: ResolvedPlayer,
  team: ResolvedTeam,
  teamId: number,
  currentYear: number,
) {
  const lower = question.toLowerCase()
  const isPostseason = /\b(postseason|playoffs?|october|world series)\b/i.test(lower)
  const gameType = isPostseason ? 'P' : 'R'

  const sinceMatch = /\bsince\s+(20\d{2}|19\d{2})\b/i.exec(lower)
  const rangeMatch = /\b(20\d{2})\s*(?:-|to|through)\s*(20\d{2})\b/i.exec(lower)
  const inYearMatch = /\b(?:in\s+)?(20\d{2})\b/i.exec(lower)

  const fromYear = rangeMatch
    ? Math.min(Number(rangeMatch[1]), Number(rangeMatch[2]))
    : sinceMatch
      ? Number(sinceMatch[1])
      : inYearMatch
        ? Number(inYearMatch[1])
        : 2010
  const toYear = rangeMatch
    ? Math.max(Number(rangeMatch[1]), Number(rangeMatch[2]))
    : sinceMatch
      ? currentYear
      : inYearMatch
        ? Number(inYearMatch[1])
        : currentYear

  const years: number[] = []
  for (let y = Math.max(2010, fromYear); y <= Math.min(currentYear, toYear); y++) years.push(y)

  const seasonResults = await Promise.all(
    years.map(async yr => {
      const data = await mlb<MlbVsTeamResp>(
        `/people/${player.mlbam_id}/stats?stats=vsTeam&opposingTeamId=${teamId}&season=${yr}&group=hitting&gameType=${gameType}`,
        3600,
      )
      const st = data?.stats?.[0]?.splits?.[0]?.stat
      if (!st || !st.plateAppearances) return null
      return {
        season: yr,
        g: st.gamesPlayed ?? 0,
        pa: st.plateAppearances ?? 0,
        ab: st.atBats ?? 0,
        h: st.hits ?? 0,
        doubles: st.doubles ?? 0,
        triples: st.triples ?? 0,
        hr: st.homeRuns ?? 0,
        rbi: st.rbi ?? 0,
        bb: st.baseOnBalls ?? 0,
        hbp: st.hitByPitch ?? 0,
        so: st.strikeOuts ?? 0,
        sf: st.sacFlies ?? 0,
        avg: st.avg ? Number(st.avg) : null,
        obp: st.obp ? Number(st.obp) : null,
        slg: st.slg ? Number(st.slg) : null,
        ops: st.ops ? Number(st.ops) : null,
      }
    }),
  )

  const valid = seasonResults.filter((r): r is NonNullable<typeof r> => r !== null).sort((a, b) => b.season - a.season)
  if (valid.length === 0) return null

  const tot = valid.reduce(
    (acc, r) => ({
      g: acc.g + r.g,
      pa: acc.pa + r.pa,
      ab: acc.ab + r.ab,
      h: acc.h + r.h,
      doubles: acc.doubles + r.doubles,
      triples: acc.triples + r.triples,
      hr: acc.hr + r.hr,
      rbi: acc.rbi + r.rbi,
      bb: acc.bb + r.bb,
      hbp: acc.hbp + r.hbp,
      so: acc.so + r.so,
      sf: acc.sf + r.sf,
    }),
    { g: 0, pa: 0, ab: 0, h: 0, doubles: 0, triples: 0, hr: 0, rbi: 0, bb: 0, hbp: 0, so: 0, sf: 0 },
  )

  const singles = tot.h - tot.doubles - tot.triples - tot.hr
  const tb = singles + 2 * tot.doubles + 3 * tot.triples + 4 * tot.hr
  const avg = tot.ab > 0 ? Number((tot.h / tot.ab).toFixed(3)) : null
  const obpDen = tot.ab + tot.bb + tot.hbp + tot.sf
  const obp = obpDen > 0 ? Number(((tot.h + tot.bb + tot.hbp) / obpDen).toFixed(3)) : null
  const slg = tot.ab > 0 ? Number((tb / tot.ab).toFixed(3)) : null
  const ops = obp != null && slg != null ? Number((obp + slg).toFixed(3)) : null

  const filters = [
    isPostseason ? 'Postseason' : 'Regular Season',
    `vs ${team.name}`,
    fromYear === toYear ? `${fromYear} Season` : `${valid[valid.length - 1].season}–${valid[0].season}`,
  ]

  const rows: StatRow[] = valid.map(r => ({
    season: r.season,
    g: r.g,
    pa: r.pa,
    ab: r.ab,
    h: r.h,
    hr: r.hr,
    rbi: r.rbi,
    bb: r.bb,
    so: r.so,
    avg: r.avg,
    obp: r.obp,
    slg: r.slg,
    ops: r.ops,
  }))

  const summary = {
    wins: null,
    losses: null,
    winPct: null,
    pa: tot.pa,
    ab: tot.ab,
    h: tot.h,
    hr: tot.hr,
    avg,
    obp,
    slg,
    ops,
    xwoba: null,
    avgEv: null,
    pitches: null,
  }

  return {
    ok: true,
    question,
    sql: `-- Answered directly from official MLB Stats API (/people/${player.mlbam_id}/stats?stats=vsTeam&opposingTeamId=${teamId}) across ${valid.length} seasons`,
    interpretation: {
      subject: player.full_name,
      filters,
      metric_focus: `Career vs ${team.name}`,
    },
    explanation: `Official MLB Stats API career & season-by-season batting splits for ${player.full_name} against the ${team.name}.`,
    answerSentence: `${player.full_name} hit ${fmt3(avg)} / ${fmt3(obp)} / ${fmt3(slg)} with ${tot.hr} HR and ${tot.rbi} RBI across ${tot.pa.toLocaleString('en-US')} plate appearances (${tot.g} games) against the ${team.name}.`,
    followUps: buildFollowUps(question, player.full_name),
    heroVisual: { kind: 'player' as const, id: player.mlbam_id, name: player.full_name },
    rows,
    detailRows: rows,
    summary,
    sampleWarning: tot.pa > 0 && tot.pa < 30 ? `Small Sample: ${tot.pa} PA — interpret with caution` : null,
    emptyHint: null,
  }
}

async function tryMlbApiPlayerCareer(
  question: string,
  player: ResolvedPlayer,
  currentYear: number,
) {
  const lower = question.toLowerCase()
  const isPostseason = /\b(postseason|playoffs?|october|world series)\b/i.test(lower)
  const gameType = isPostseason ? 'P' : 'R'
  const sinceMatch = /\bsince\s+(20\d{2}|19\d{2})\b/i.exec(lower)
  const rangeMatch = /\b(20\d{2})\s*(?:-|to|through)\s*(20\d{2})\b/i.exec(lower)
  const inYearMatch = /\b(?:in\s+)?(20\d{2})\b/i.exec(lower)

  const fromYear = rangeMatch
    ? Math.min(Number(rangeMatch[1]), Number(rangeMatch[2]))
    : sinceMatch
      ? Number(sinceMatch[1])
      : inYearMatch
        ? Number(inYearMatch[1])
        : 2000
  const toYear = rangeMatch
    ? Math.max(Number(rangeMatch[1]), Number(rangeMatch[2]))
    : sinceMatch
      ? currentYear
      : inYearMatch
        ? Number(inYearMatch[1])
        : currentYear

  const data = await mlb<MlbVsTeamResp>(
    `/people/${player.mlbam_id}/stats?stats=yearByYear&group=hitting&gameType=${gameType}`,
    3600,
  )
  const splits = data?.stats?.[0]?.splits ?? []
  const valid = splits
    .map(sp => {
      const yr = Number(sp.season)
      const st = sp.stat
      if (!Number.isFinite(yr) || yr < fromYear || yr > toYear || !st?.plateAppearances) return null
      return {
        season: yr,
        g: st.gamesPlayed ?? 0,
        pa: st.plateAppearances ?? 0,
        ab: st.atBats ?? 0,
        h: st.hits ?? 0,
        doubles: st.doubles ?? 0,
        triples: st.triples ?? 0,
        hr: st.homeRuns ?? 0,
        rbi: st.rbi ?? 0,
        bb: st.baseOnBalls ?? 0,
        hbp: st.hitByPitch ?? 0,
        so: st.strikeOuts ?? 0,
        sf: st.sacFlies ?? 0,
        avg: st.avg ? Number(st.avg) : null,
        obp: st.obp ? Number(st.obp) : null,
        slg: st.slg ? Number(st.slg) : null,
        ops: st.ops ? Number(st.ops) : null,
      }
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort((a, b) => b.season - a.season)

  if (valid.length === 0) return null

  const tot = valid.reduce(
    (acc, r) => ({
      g: acc.g + r.g,
      pa: acc.pa + r.pa,
      ab: acc.ab + r.ab,
      h: acc.h + r.h,
      doubles: acc.doubles + r.doubles,
      triples: acc.triples + r.triples,
      hr: acc.hr + r.hr,
      rbi: acc.rbi + r.rbi,
      bb: acc.bb + r.bb,
      hbp: acc.hbp + r.hbp,
      so: acc.so + r.so,
      sf: acc.sf + r.sf,
    }),
    { g: 0, pa: 0, ab: 0, h: 0, doubles: 0, triples: 0, hr: 0, rbi: 0, bb: 0, hbp: 0, so: 0, sf: 0 },
  )

  const singles = tot.h - tot.doubles - tot.triples - tot.hr
  const tb = singles + 2 * tot.doubles + 3 * tot.triples + 4 * tot.hr
  const avg = tot.ab > 0 ? Number((tot.h / tot.ab).toFixed(3)) : null
  const obpDen = tot.ab + tot.bb + tot.hbp + tot.sf
  const obp = obpDen > 0 ? Number(((tot.h + tot.bb + tot.hbp) / obpDen).toFixed(3)) : null
  const slg = tot.ab > 0 ? Number((tb / tot.ab).toFixed(3)) : null
  const ops = obp != null && slg != null ? Number((obp + slg).toFixed(3)) : null

  const rows: StatRow[] = valid.map(r => ({
    season: r.season,
    g: r.g,
    pa: r.pa,
    ab: r.ab,
    h: r.h,
    hr: r.hr,
    rbi: r.rbi,
    bb: r.bb,
    so: r.so,
    avg: r.avg,
    obp: r.obp,
    slg: r.slg,
    ops: r.ops,
  }))

  return {
    ok: true,
    question,
    sql: `-- Answered directly from official MLB Stats API (/people/${player.mlbam_id}/stats?stats=yearByYear&group=hitting&gameType=${gameType}) across ${valid.length} seasons`,
    interpretation: {
      subject: player.full_name,
      filters: [
        isPostseason ? 'Postseason' : 'Regular Season',
        `${valid[valid.length - 1].season}–${valid[0].season}`,
      ],
      metric_focus: isPostseason ? 'Career Postseason Batting' : 'Career Batting',
    },
    explanation: `Official MLB Stats API ${isPostseason ? 'postseason' : 'regular-season'} year-by-year batting stats for ${player.full_name}.`,
    answerSentence: `${player.full_name} hit ${fmt3(avg)} / ${fmt3(obp)} / ${fmt3(slg)} with ${tot.hr} HR and ${tot.rbi} RBI across ${tot.pa.toLocaleString('en-US')} plate appearances (${tot.g} games)${isPostseason ? ' in the postseason' : ''}.`,
    followUps: buildFollowUps(question, player.full_name),
    heroVisual: { kind: 'player' as const, id: player.mlbam_id, name: player.full_name },
    rows,
    detailRows: rows,
    summary: {
      wins: null,
      losses: null,
      winPct: null,
      pa: tot.pa,
      ab: tot.ab,
      h: tot.h,
      hr: tot.hr,
      avg,
      obp,
      slg,
      ops,
      xwoba: null,
      avgEv: null,
      pitches: null,
    },
    sampleWarning: tot.pa > 0 && tot.pa < 30 ? `Small Sample: ${tot.pa} PA — interpret with caution` : null,
    emptyHint: null,
  }
}

export async function POST(req: NextRequest) {
  let body: z.infer<typeof RequestSchema>
  try {
    body = RequestSchema.parse(await req.json())
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Enter a baseball stats question (at least 3 characters).' },
      { status: 400 },
    )
  }

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
  if (!isAllowed(ip)) {
    return NextResponse.json(
      { ok: false, error: 'Rate limit reached. Please wait a couple of minutes before running more queries.' },
      { status: 429 },
    )
  }

  const pool = getGcpSqlPool()
  const currentYear = new Date().getFullYear()

  // Step 1: Entity Resolution (team aliases + GCP Cloud SQL pg_trgm players)
  const resolvedEntities = await resolveEntities(body.question, pool)
  const primaryPlayer = resolvedEntities.players[0] ?? null
  const primaryTeamCode = resolvedEntities.teams[0]?.code ?? null
  const primaryTeamMeta = primaryTeamCode
    ? MLB_TEAMS.find(
        t =>
          t.abbrev.toUpperCase() === primaryTeamCode.toUpperCase() ||
          (primaryTeamCode === 'ARI' && t.abbrev === 'AZ') ||
          (primaryTeamCode === 'CWS' && t.abbrev === 'CWS'),
      ) ?? null
    : null

  // Fast path 1: standard Player vs Team career/season splits -> exact official MLB Stats API
  if (
    primaryPlayer &&
    resolvedEntities.teams[0] &&
    primaryTeamMeta &&
    !NEEDS_PITCH_LEVEL_RE.test(body.question)
  ) {
    const mlbAnswer = await tryMlbApiPlayerVsTeam(
      body.question,
      primaryPlayer,
      resolvedEntities.teams[0],
      primaryTeamMeta.id,
      currentYear,
    )
    if (mlbAnswer) {
      return NextResponse.json(
        { ...mlbAnswer, resolvedEntities },
        { headers: { 'Cache-Control': 'private, no-store' } },
      )
    }
  }

  // Fast path 2: single-player career / postseason / season stats -> exact official MLB Stats API
  if (
    primaryPlayer &&
    !resolvedEntities.teams[0] &&
    !NEEDS_PITCH_LEVEL_RE.test(body.question)
  ) {
    const careerAnswer = await tryMlbApiPlayerCareer(body.question, primaryPlayer, currentYear)
    if (careerAnswer) {
      return NextResponse.json(
        { ...careerAnswer, resolvedEntities },
        { headers: { 'Cache-Control': 'private, no-store' } },
      )
    }
  }

  // Step 2: Zero-cost deterministic Baseball SQL compilation
  const generated = buildDeterministicSql(body.question, resolvedEntities, currentYear)

  // Application-layer SQL safety check (defense-in-depth)
  const validated = validateReadOnlySql(generated.sql)
  if (!validated.ok) {
    log.error('api/ask-stats', `SQL rejected: ${validated.reason}`, generated.sql)
    return NextResponse.json(
      {
        ok: false,
        error: `Generated query blocked by safety guardrail: ${validated.reason}`,
        interpretation: generated.interpretation,
        explanation: generated.explanation,
      },
      { status: 422 },
    )
  }

  if (!pool) {
    return NextResponse.json(
      {
        ok: false,
        error: 'GCP Cloud SQL connection is not configured (set GCP_DATABASE_URL or GCP_CONTRACTS_DATABASE_URL).',
        sql: validated.sql,
        interpretation: generated.interpretation,
        explanation: generated.explanation,
        resolvedEntities,
      },
      { status: 503 },
    )
  }

  // Execute summary + companion detail rows on GCP Cloud SQL (5s timeout, SELECT/WITH only)
  let rows: StatRow[] = []
  let detailRows: StatRow[] = []
  try {
    const detailValidated = generated.detailSql ? validateReadOnlySql(generated.detailSql) : null
    const [summaryRes, detailRes] = await Promise.all([
      pool.query<{ result: StatRow[] | null }>('SELECT public.execute_stat_query($1) AS result', [
        validated.sql,
      ]),
      detailValidated && detailValidated.ok
        ? pool
            .query<{ result: StatRow[] | null }>('SELECT public.execute_stat_query($1) AS result', [
              detailValidated.sql,
            ])
            .catch(() => null)
        : Promise.resolve(null),
    ])
    const raw = summaryRes.rows[0]?.result
    rows = Array.isArray(raw) ? raw : []
    const rawDetail = detailRes?.rows[0]?.result
    detailRows = Array.isArray(rawDetail) ? rawDetail : []
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    log.error('api/ask-stats', 'GCP Cloud SQL execute_stat_query failed', msg)
    return NextResponse.json(
      {
        ok: false,
        error: msg.includes('execute_stat_query') || msg.includes('statcast_pitches')
          ? 'Statcast pitch tables or execute_stat_query() are not yet applied to GCP Cloud SQL (x9lab-db). Run scripts/sql/gcp_ask_stats_nl_sql.sql on x9lab-db first.'
          : `GCP Cloud SQL execution failed: ${msg}`,
        sql: validated.sql,
        interpretation: generated.interpretation,
        explanation: generated.explanation,
        resolvedEntities,
      },
      { status: 500 },
    )
  }

  // A by-season answer carries one all-seasons total row (season = NULL, from GROUPING SETS in
  // fallback-sql.ts). The headline reads that total; the table keeps only the per-season rows.
  const isSeasonSplit = rows.length > 0 && rows.every(r => 'season' in r)
  const totalRow = isSeasonSplit ? rows.find(r => r.season == null) ?? null : null
  if (totalRow) rows = rows.filter(r => r !== totalRow)
  const summary = extractSummary(totalRow ? [totalRow] : rows)
  const totalPa = summary?.pa ?? null
  const isEmpty =
    rows.length === 0 ||
    (rows.length === 1 &&
      (totalPa === 0 || totalPa == null) &&
      (summary?.pitches === 0 || summary?.pitches == null) &&
      summary?.wins == null &&
      summary?.losses == null)

  const sampleWarning =
    !isEmpty && totalPa != null && totalPa > 0 && totalPa < 30
      ? `Small Sample: ${totalPa} PA — interpret with caution`
      : null

  const emptyHint = isEmpty ? buildEmptyHint(generated.interpretation.filters) : null
  const isPitchingSide = /\b(bullpen|relievers?|relief|pitching|allowed|era|fip|whip)\b/i.test(body.question)
  const answerSentence = !isEmpty
    ? buildAnswerSentence(
        generated.interpretation.subject,
        generated.interpretation.filters,
        summary,
        isPitchingSide,
      )
    : null
  const followUps = buildFollowUps(body.question, generated.interpretation.subject)

  return NextResponse.json(
    {
      ok: true,
      question: body.question,
      sql: validated.sql,
      interpretation: generated.interpretation,
      explanation: generated.explanation,
      answerSentence,
      followUps,
      resolvedEntities,
      heroVisual: primaryPlayer
        ? { kind: 'player' as const, id: primaryPlayer.mlbam_id, name: primaryPlayer.full_name }
        : primaryTeamMeta
          ? { kind: 'team' as const, id: primaryTeamMeta.id, abbr: primaryTeamMeta.abbrev, name: primaryTeamMeta.name }
          : null,
      rows,
      detailRows,
      summary,
      sampleWarning,
      emptyHint,
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}
