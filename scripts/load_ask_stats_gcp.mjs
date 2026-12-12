// scripts/load_ask_stats_gcp.mjs
//
// Populates GCP Cloud SQL (x9lab-db) lookup tables for "Ask the Stats":
//   1. public.players  (MLB Stats API players, one call per season)
//   2. public.games    (MLB Stats API schedule + scores + winning_team, R + postseason)
//
// TABLE OWNERSHIP: sole writer of public.players and public.games.
// public.statcast_pitches is written ONLY by scripts/load_statcast_pitches.py (2026-12-10);
// the old --seed-core demo pull (which TRUNCATEd that table) was removed.
//
// Usage:
//   node scripts/load_ask_stats_gcp.mjs --years 2015-2026
//   node scripts/load_ask_stats_gcp.mjs            (defaults to the current season)

import 'dotenv/config'
import dotenv from 'dotenv'
import { Pool } from 'pg'

dotenv.config({ path: '.env.local' })

const TEAM_ID_TO_STATCAST = {
  108: 'LAA', 109: 'ARI', 110: 'BAL', 111: 'BOS', 112: 'CHC', 113: 'CIN',
  114: 'CLE', 115: 'COL', 116: 'DET', 117: 'HOU', 118: 'KC',  119: 'LAD',
  120: 'WSH', 121: 'NYM', 133: 'ATH', 134: 'PIT', 135: 'SD',  136: 'SEA',
  137: 'SF',  138: 'STL', 139: 'TB',  140: 'TEX', 141: 'TOR', 142: 'MIN',
  143: 'PHI', 144: 'ATL', 145: 'CWS', 146: 'MIA', 147: 'NYY', 158: 'MIL',
}

async function loadPlayers(pool, years) {
  const seen = new Map()
  for (const yr of years) {
    const res = await fetch(`https://statsapi.mlb.com/api/v1/sports/1/players?season=${yr}`)
    if (!res.ok) continue
    const json = await res.json()
    for (const p of json.people ?? []) {
      if (!p.id || !p.fullName) continue
      seen.set(p.id, {
        mlbam_id: Number(p.id),
        full_name: p.fullName,
        bats: p.batSide?.code ?? null,
        throws: p.pitchHand?.code ?? null,
        current_team: TEAM_ID_TO_STATCAST[p.currentTeam?.id] ?? null,
      })
    }
  }
  const rows = [...seen.values()]
  console.log(`Upserting ${rows.length} players into public.players...`)
  const chunk = 500
  for (let i = 0; i < rows.length; i += chunk) {
    const slice = rows.slice(i, i + chunk)
    const vals = []
    const placeholders = slice.map((r, idx) => {
      const b = idx * 5
      vals.push(r.mlbam_id, r.full_name, r.bats, r.throws, r.current_team)
      return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5})`
    })
    await pool.query(
      `INSERT INTO public.players (mlbam_id, full_name, bats, throws, current_team)
       VALUES ${placeholders.join(',')}
       ON CONFLICT (mlbam_id) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         bats = COALESCE(EXCLUDED.bats, public.players.bats),
         throws = COALESCE(EXCLUDED.throws, public.players.throws),
         current_team = COALESCE(EXCLUDED.current_team, public.players.current_team),
         updated_at = now()`,
      vals,
    )
  }
  console.log(`  -> players upserted: ${rows.length}`)
}

async function loadGames(pool, years) {
  const seen = new Map()
  for (const yr of years) {
    const res = await fetch(
      `https://statsapi.mlb.com/api/v1/schedule?sportId=1&season=${yr}&gameTypes=R,F,D,L,W`,
    )
    if (!res.ok) continue
    const json = await res.json()
    for (const d of json.dates ?? []) {
      for (const g of d.games ?? []) {
        const homeCode = TEAM_ID_TO_STATCAST[g.teams?.home?.team?.id]
        const awayCode = TEAM_ID_TO_STATCAST[g.teams?.away?.team?.id]
        if (!g.gamePk || !homeCode || !awayCode) continue
        const hs = typeof g.teams?.home?.score === 'number' ? g.teams.home.score : null
        const as = typeof g.teams?.away?.score === 'number' ? g.teams.away.score : null
        let winner = null
        if (g.status?.abstractGameState === 'Final' && hs != null && as != null && hs !== as) {
          winner = hs > as ? homeCode : awayCode
        }
        seen.set(g.gamePk, {
          game_pk: Number(g.gamePk),
          game_date: g.officialDate || d.date,
          game_year: yr,
          game_type: g.gameType || 'R',
          home_team: homeCode,
          away_team: awayCode,
          home_score: hs,
          away_score: as,
          winning_team: winner,
        })
      }
    }
  }
  const rows = [...seen.values()]
  console.log(`Upserting ${rows.length} games into public.games...`)
  const chunk = 500
  for (let i = 0; i < rows.length; i += chunk) {
    const slice = rows.slice(i, i + chunk)
    const vals = []
    const placeholders = slice.map((r, idx) => {
      const b = idx * 9
      vals.push(r.game_pk, r.game_date, r.game_year, r.game_type, r.home_team, r.away_team, r.home_score, r.away_score, r.winning_team)
      return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7}, $${b + 8}, $${b + 9})`
    })
    await pool.query(
      `INSERT INTO public.games (game_pk, game_date, game_year, game_type, home_team, away_team, home_score, away_score, winning_team)
       VALUES ${placeholders.join(',')}
       ON CONFLICT (game_pk) DO UPDATE SET
         home_score = EXCLUDED.home_score,
         away_score = EXCLUDED.away_score,
         winning_team = EXCLUDED.winning_team`,
      vals,
    )
  }
  console.log(`  -> games upserted: ${rows.length}`)
}

async function main() {
  const connectionString =
    process.env.GCP_DATABASE_URL ||
    process.env.GCP_CONTRACTS_DATABASE_URL ||
    process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('Set GCP_DATABASE_URL or GCP_CONTRACTS_DATABASE_URL')
  }
  const pool = new Pool({ connectionString, max: 5 })

  try {
    const args = process.argv.slice(2)
    const yi = args.indexOf('--years')
    const spec = yi >= 0 ? args[yi + 1] : String(new Date().getUTCFullYear())
    const [lo, hi] = spec.split('-').map(Number)
    const years = []
    for (let y = lo; y <= (hi || lo); y++) years.push(y)
    console.log(`Seasons: ${years.join(', ')}`)
    await loadPlayers(pool, years)
    await loadGames(pool, years)

    const counts = await pool.query(
      'SELECT (SELECT count(*) FROM public.players) AS players, (SELECT count(*) FROM public.games) AS games, (SELECT count(*) FROM public.statcast_pitches) AS pitches',
    )
    console.log('FINAL x9lab-db COUNTS:', counts.rows[0])
  } finally {
    await pool.end()
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
