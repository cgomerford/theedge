// scripts/load_ask_stats_gcp.mjs
//
// Populates GCP Cloud SQL (x9lab-db) tables for "Ask the Stats":
//   1. public.players          (MLB Stats API all players for 2024-2026)
//   2. public.games            (MLB Stats API full schedule + scores + winning_team for 2024-2026)
//   3. public.statcast_pitches (Baseball Savant pitch-level CSVs)
//
// Usage:
//   node scripts/load_ask_stats_gcp.mjs --seed-demo
//   node scripts/load_ask_stats_gcp.mjs --from 2024-03-20 --to 2026-11-05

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

function parseCsvLine(line) {
  const out = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur)
  return out
}

const numOrNull = v => {
  if (v == null || v === '' || v === 'null' || v === 'NA') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const intOrNull = v => {
  const n = numOrNull(v)
  return n == null ? null : Math.trunc(n)
}
const strOrNull = v => (v == null || v === '' || v === 'null' || v === 'NA' ? null : v.trim())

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

async function fetchAndInsertSavantCsv(pool, label, queryParams) {
  const url = `https://baseballsavant.mlb.com/statcast_search/csv?all=true&type=details&${queryParams}`
  console.log(`Fetching Savant CSV: ${label}...`)
  const res = await fetch(url, {
    headers: { 'User-Agent': 'x9Lab-Statcast-Loader/1.0' },
    signal: AbortSignal.timeout(45_000),
  })
  if (!res.ok) {
    console.warn(`  ! Savant HTTP ${res.status} for ${label}`)
    return 0
  }
  const text = await res.text()
  const lines = text.split(/\r?\n/).filter(Boolean)
  if (lines.length < 2) {
    console.log(`  -> 0 rows for ${label}`)
    return 0
  }

  const header = parseCsvLine(lines[0]).map(h => h.replace(/^\uFEFF/, '').trim())
  const idx = name => header.indexOf(name)

  const col = {
    game_pk: idx('game_pk'),
    game_date: idx('game_date'),
    game_year: idx('game_year'),
    game_type: idx('game_type'),
    home_team: idx('home_team'),
    away_team: idx('away_team'),
    inning: idx('inning'),
    inning_topbot: idx('inning_topbot'),
    batter: idx('batter'),
    pitcher: idx('pitcher'),
    stand: idx('stand'),
    p_throws: idx('p_throws'),
    balls: idx('balls'),
    strikes: idx('strikes'),
    outs_when_up: idx('outs_when_up'),
    on_1b: idx('on_1b'),
    on_2b: idx('on_2b'),
    on_3b: idx('on_3b'),
    pitch_type: idx('pitch_type'),
    release_speed: idx('release_speed'),
    events: idx('events'),
    description: idx('description'),
    launch_speed: idx('launch_speed'),
    launch_angle: idx('launch_angle'),
    est_woba: idx('estimated_woba_using_speedangle'),
    woba_val: idx('woba_value'),
    woba_den: idx('woba_denom'),
    delta_re: idx('delta_run_exp'),
  }

  const parsed = []
  for (let i = 1; i < lines.length; i++) {
    const f = parseCsvLine(lines[i])
    const game_pk = intOrNull(f[col.game_pk])
    const game_date = strOrNull(f[col.game_date])
    const game_year = intOrNull(f[col.game_year])
    const batter = intOrNull(f[col.batter])
    const pitcher = intOrNull(f[col.pitcher])
    const home_team = strOrNull(f[col.home_team])
    const away_team = strOrNull(f[col.away_team])
    const inning = intOrNull(f[col.inning])
    const inning_topbot = strOrNull(f[col.inning_topbot])
    if (!game_pk || !game_date || !game_year || !batter || !pitcher || !home_team || !away_team || !inning || !inning_topbot) {
      continue
    }
    parsed.push([
      game_pk,
      game_date,
      game_year,
      strOrNull(f[col.game_type]) || 'R',
      home_team,
      away_team,
      inning,
      inning_topbot,
      batter,
      pitcher,
      strOrNull(f[col.stand]),
      strOrNull(f[col.p_throws]),
      intOrNull(f[col.balls]),
      intOrNull(f[col.strikes]),
      intOrNull(f[col.outs_when_up]),
      intOrNull(f[col.on_1b]),
      intOrNull(f[col.on_2b]),
      intOrNull(f[col.on_3b]),
      strOrNull(f[col.pitch_type]),
      numOrNull(f[col.release_speed]),
      strOrNull(f[col.events]),
      strOrNull(f[col.description]),
      numOrNull(f[col.launch_speed]),
      numOrNull(f[col.launch_angle]),
      numOrNull(f[col.est_woba]),
      numOrNull(f[col.woba_val]),
      intOrNull(f[col.woba_den]),
      numOrNull(f[col.delta_re]),
    ])
  }

  const COLS = 28
  const batchSize = 400
  for (let i = 0; i < parsed.length; i += batchSize) {
    const slice = parsed.slice(i, i + batchSize)
    const vals = []
    const ph = slice.map((row, rIdx) => {
      const base = rIdx * COLS
      for (const v of row) vals.push(v)
      return `(${Array.from({ length: COLS }, (_, k) => `$${base + k + 1}`).join(',')})`
    })
    await pool.query(
      `INSERT INTO public.statcast_pitches (
        game_pk, game_date, game_year, game_type, home_team, away_team, inning, inning_topbot,
        batter, pitcher, stand, p_throws, balls, strikes, outs_when_up, on_1b, on_2b, on_3b,
        pitch_type, release_speed, events, description, launch_speed, launch_angle,
        estimated_woba_using_speedangle, woba_value, woba_denom, delta_run_exp
      ) VALUES ${ph.join(',')}`,
      vals,
    )
  }

  console.log(`  -> inserted ${parsed.length} pitches for ${label}`)
  return parsed.length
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
    await loadPlayers(pool, [2024, 2025, 2026])
    await loadGames(pool, [2024, 2025, 2026])

    const args = process.argv.slice(2)
    if (args.includes('--seed-core')) {
      // Clear existing seed pitches to avoid duplicates on re-run
      await pool.query('TRUNCATE TABLE public.statcast_pitches')
      // Targeted real Statcast pulls covering all 4 starter queries + key MLB clubs
      await fetchAndInsertSavantCsv(pool, 'PHI batting 2024-2026 (2-2 count)', 'hfSea=2026|2025|2024|&hfGT=R|&player_type=batter&hfTeam=PHI|&hfC=22|&min_pitches=0')
      await fetchAndInsertSavantCsv(pool, 'Bryce Harper vs SD (career)', 'hfSea=2026|2025|2024|2023|2022|2021|2020|2019|&hfGT=R|&player_type=batter&batters_lookup[]=547180&hfOpponent=SD|&min_pitches=0')
      await fetchAndInsertSavantCsv(pool, 'Shohei Ohtani sliders 2-strike (2024-2026)', 'hfSea=2026|2025|2024|&hfGT=R|&player_type=batter&batters_lookup[]=660271&hfPT=SL|&hfC=02|12|22|32|&min_pitches=0')
      await fetchAndInsertSavantCsv(pool, 'LAD pitching bases loaded 2025', 'hfSea=2025|&hfGT=R|&player_type=pitcher&hfTeam=LAD|&hfRO=1|2|3|&min_pitches=0')
    }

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
