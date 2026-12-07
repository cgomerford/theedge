// src/lib/ask-stats/entities.ts
//
// Step 1 of the NL-to-SQL pipeline:
//   - Resolve MLB team names / cities / nicknames to canonical Statcast 2–3 letter team codes.
//   - Resolve player names to exact MLBAM IDs via Supabase pg_trgm RPC (`resolve_player_name`),
//     with a fallback to MLB Stats API people search when the local `players` table has no match yet.

import type { Pool } from 'pg'
import { mlb } from '@/lib/mlb-cockpit.server-fetch-allowed'

export type ResolvedTeam = {
  code: string
  name: string
  matched: string
}

export type ResolvedPlayer = {
  mlbam_id: number
  full_name: string
  bats: string | null
  throws: string | null
  current_team: string | null
  source: 'gcp_sql' | 'mlb_api'
}

export type ResolvedEntities = {
  teams: ResolvedTeam[]
  players: ResolvedPlayer[]
}

// Canonical Statcast / pybaseball team codes mapped from cities, nicknames, and abbreviations
const TEAM_ALIASES: { code: string; name: string; aliases: string[] }[] = [
  { code: 'ARI', name: 'Arizona Diamondbacks', aliases: ['arizona', 'diamondbacks', 'd-backs', 'dbacks', 'az', 'ari'] },
  { code: 'ATL', name: 'Atlanta Braves', aliases: ['atlanta', 'braves', 'atl'] },
  { code: 'BAL', name: 'Baltimore Orioles', aliases: ['baltimore', 'orioles', 'os', "o's", 'bal'] },
  { code: 'BOS', name: 'Boston Red Sox', aliases: ['boston', 'red sox', 'redsox', 'bos'] },
  { code: 'CHC', name: 'Chicago Cubs', aliases: ['chicago cubs', 'cubs', 'chc'] },
  { code: 'CWS', name: 'Chicago White Sox', aliases: ['chicago white sox', 'white sox', 'whitesox', 'chisox', 'cws', 'chw'] },
  { code: 'CIN', name: 'Cincinnati Reds', aliases: ['cincinnati', 'reds', 'cin'] },
  { code: 'CLE', name: 'Cleveland Guardians', aliases: ['cleveland', 'guardians', 'cle'] },
  { code: 'COL', name: 'Colorado Rockies', aliases: ['colorado', 'rockies', 'col'] },
  { code: 'DET', name: 'Detroit Tigers', aliases: ['detroit', 'tigers', 'det'] },
  { code: 'HOU', name: 'Houston Astros', aliases: ['houston', 'astros', 'hou'] },
  { code: 'KC', name: 'Kansas City Royals', aliases: ['kansas city', 'royals', 'kc', 'kcr'] },
  { code: 'LAA', name: 'Los Angeles Angels', aliases: ['los angeles angels', 'angels', 'halos', 'anaheim', 'laa'] },
  { code: 'LAD', name: 'Los Angeles Dodgers', aliases: ['los angeles dodgers', 'dodgers', 'lad'] },
  { code: 'MIA', name: 'Miami Marlins', aliases: ['miami', 'marlins', 'mia'] },
  { code: 'MIL', name: 'Milwaukee Brewers', aliases: ['milwaukee', 'brewers', 'mil'] },
  { code: 'MIN', name: 'Minnesota Twins', aliases: ['minnesota', 'twins', 'min'] },
  { code: 'NYM', name: 'New York Mets', aliases: ['new york mets', 'mets', 'nym'] },
  { code: 'NYY', name: 'New York Yankees', aliases: ['new york yankees', 'yankees', 'yanks', 'nyy'] },
  { code: 'ATH', name: 'Athletics', aliases: ['oakland', 'athletics', 'sacramento athletics', "a's", 'oak', 'ath'] },
  { code: 'PHI', name: 'Philadelphia Phillies', aliases: ['philadelphia', 'phillies', 'philly', 'phils', 'phi'] },
  { code: 'PIT', name: 'Pittsburgh Pirates', aliases: ['pittsburgh', 'pirates', 'bucs', 'pit'] },
  { code: 'SD', name: 'San Diego Padres', aliases: ['san diego', 'padres', 'sd', 'sdp'] },
  { code: 'SF', name: 'San Francisco Giants', aliases: ['san francisco', 'giants', 'sf', 'sfg'] },
  { code: 'SEA', name: 'Seattle Mariners', aliases: ['seattle', 'mariners', 'sea'] },
  { code: 'STL', name: 'St. Louis Cardinals', aliases: ['st louis', 'st. louis', 'saint louis', 'cardinals', 'cards', 'stl'] },
  { code: 'TB', name: 'Tampa Bay Rays', aliases: ['tampa bay', 'tampa', 'rays', 'tb', 'tbr'] },
  { code: 'TEX', name: 'Texas Rangers', aliases: ['texas', 'rangers', 'tex'] },
  { code: 'TOR', name: 'Toronto Blue Jays', aliases: ['toronto', 'blue jays', 'jays', 'tor'] },
  { code: 'WSH', name: 'Washington Nationals', aliases: ['washington', 'nationals', 'nats', 'wsh', 'was'] },
]

// Non-player words that commonly appear capitalized or in baseball prompts
const STOP_WORDS = new Set([
  'mlb', 'al', 'nl', 'vs', 'versus', 'against', 'with', 'in', 'on', 'at', 'for', 'of', 'the', 'and', 'or', 'since',
  'from', 'to', 'by', 'as', 'a', 'an', 'record', 'stats', 'statcast', 'exit', 'velo', 'velocity', 'xwoba', 'woba',
  'ops', 'avg', 'obp', 'slg', 'era', 'fip', 'whip', 'k', 'bb', 'hr', 'rbi', 'risp', 'bases', 'loaded', 'runners',
  'runner', 'count', 'counts', 'inning', 'innings', 'outs', 'out', 'strike', 'strikes', 'ball', 'balls', 'pitch',
  'pitches', 'fastball', 'fastballs', 'slider', 'sliders', 'sweeper', 'sweepers', 'curveball', 'curveballs',
  'changeup', 'changeups', 'sinker', 'sinkers', 'cutter', 'cutters', 'splitter', 'splitters', 'bullpen', 'rotation',
  'relievers', 'lineup', 'offense', 'defense', 'postseason', 'playoffs', 'world', 'series', 'regular', 'season',
  'home', 'away', 'road', 'lefties', 'righties', 'lhp', 'rhp', 'how', 'what', 'who', 'show', 'me', 'find', 'list',
  'top', 'best', 'worst', 'highest', 'lowest', 'most', 'fewest', 'last', 'this', 'year', 'years', 'career',
])

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function resolveTeamsInQuestion(question: string): ResolvedTeam[] {
  const lower = question.toLowerCase()
  const found: ResolvedTeam[] = []
  const seenCodes = new Set<string>()

  for (const team of TEAM_ALIASES) {
    // Sort longer aliases first so "san diego" matches before "sd"
    const sorted = [...team.aliases].sort((a, b) => b.length - a.length)
    for (const alias of sorted) {
      const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(alias)}(?:$|[^a-z0-9])`, 'i')
      if (re.test(lower) && !seenCodes.has(team.code)) {
        seenCodes.add(team.code)
        found.push({ code: team.code, name: team.name, matched: alias })
        break
      }
    }
  }
  return found
}

/**
 * Extract candidate player name phrases from a natural-language question.
 * Prioritizes 2-word capitalized names ("Bryce Harper", "Shohei Ohtani"), plus
 * any non-stopword 2-word or single-word token that isn't a resolved team alias.
 */
function extractCandidateNames(question: string, matchedTeamTokens: Set<string>): string[] {
  const candidates = new Set<string>()

  // 1. Multi-word capitalized sequences (e.g. "Bryce Harper", "Ronald Acuna Jr", "Bobby Witt Jr")
  const capMatches = question.match(/\b[A-Z][a-zA-Z'’-]+(?:\s+(?:de|la|del|van|von|[A-Z][a-zA-Z'’-]+)){1,2}\b/g) ?? []
  for (const m of capMatches) {
    const clean = m.trim()
    const lower = clean.toLowerCase()
    if (matchedTeamTokens.has(lower)) continue
    const parts = lower.split(/\s+/)
    if (parts.every(p => STOP_WORDS.has(p) || matchedTeamTokens.has(p))) continue
    candidates.add(clean)
  }

  // 2. Fallback: look for lowercase 2-word sequences at the beginning or around "vs"
  if (candidates.size === 0) {
    const tokens = question
      .replace(/[^a-zA-Z0-9\s'’-]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
    for (let i = 0; i < tokens.length - 1; i++) {
      const a = tokens[i].toLowerCase()
      const b = tokens[i + 1].toLowerCase()
      if (
        a.length >= 3 &&
        b.length >= 3 &&
        !STOP_WORDS.has(a) &&
        !STOP_WORDS.has(b) &&
        !matchedTeamTokens.has(a) &&
        !matchedTeamTokens.has(b) &&
        !matchedTeamTokens.has(`${a} ${b}`)
      ) {
        candidates.add(`${tokens[i]} ${tokens[i + 1]}`)
      }
    }
  }

  // 3. Single capitalized last name fallback (e.g. "Harper vs SD", "Ohtani sliders")
  if (candidates.size === 0) {
    const singleCaps = question.match(/\b[A-Z][a-z'’-]{3,}\b/g) ?? []
    for (const tok of singleCaps) {
      const lower = tok.toLowerCase()
      if (!STOP_WORDS.has(lower) && !matchedTeamTokens.has(lower)) {
        candidates.add(tok)
      }
    }
  }

  return [...candidates].slice(0, 4)
}

async function resolvePlayerViaMlbApi(name: string): Promise<ResolvedPlayer | null> {
  try {
    const json = await mlb<{
      people?: {
        id?: number
        fullName?: string
        batSide?: { code?: string }
        pitchHand?: { code?: string }
        currentTeam?: { abbreviation?: string }
      }[]
    }>(`/people/search?names=${encodeURIComponent(name)}&hydrate=currentTeam&sportIds=1&limit=3`, 300)
    const top = json?.people?.[0]
    if (!top?.id || !top.fullName) return null
    return {
      mlbam_id: Number(top.id),
      full_name: top.fullName,
      bats: top.batSide?.code ?? null,
      throws: top.pitchHand?.code ?? null,
      current_team: top.currentTeam?.abbreviation ?? null,
      source: 'mlb_api',
    }
  } catch {
    return null
  }
}

export async function resolveEntities(
  question: string,
  pool: Pool | null,
): Promise<ResolvedEntities> {
  const teams = resolveTeamsInQuestion(question)
  const teamTokens = new Set<string>()
  for (const t of teams) {
    teamTokens.add(t.matched.toLowerCase())
    teamTokens.add(t.code.toLowerCase())
    teamTokens.add(t.name.toLowerCase())
    for (const part of t.name.toLowerCase().split(/\s+/)) teamTokens.add(part)
  }

  const candidateNames = extractCandidateNames(question, teamTokens)
  const players: ResolvedPlayer[] = []
  const seenIds = new Set<number>()

  for (const cand of candidateNames) {
    let matched: ResolvedPlayer | null = null

    // Primary: GCP Cloud SQL pg_trgm fuzzy lookup via resolve_player_name()
    if (pool) {
      try {
        const res = await pool.query<{
          mlbam_id: string | number
          full_name: string
          bats: string | null
          throws: string | null
          current_team: string | null
          sim: number
        }>('SELECT mlbam_id, full_name, bats, throws, current_team, sim FROM public.resolve_player_name($1, $2)', [
          cand,
          3,
        ])
        if (res.rows.length > 0) {
          const top = res.rows[0]
          if (top.mlbam_id && (top.sim >= 0.35 || top.full_name.toLowerCase().includes(cand.toLowerCase()))) {
            matched = {
              mlbam_id: Number(top.mlbam_id),
              full_name: top.full_name,
              bats: top.bats,
              throws: top.throws,
              current_team: top.current_team,
              source: 'gcp_sql',
            }
          }
        }
      } catch {
        // Fall through to MLB API lookup if players table/function is not yet populated
      }
    }

    // Fallback: MLB Stats API search (ensures MLBAM IDs still resolve before players table is backfilled)
    if (!matched) {
      matched = await resolvePlayerViaMlbApi(cand)
    }

    if (matched && !seenIds.has(matched.mlbam_id)) {
      seenIds.add(matched.mlbam_id)
      players.push(matched)
    }
  }

  return { teams, players }
}
