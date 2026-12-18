// scripts/warm_savant_cache_gcp.mjs
//
// Pre-warms `public.savant_cache_gcp` on GCP Cloud SQL (x9lab-db) with the shared
// full-league Baseball Savant CSV leaderboards used by `/mlb/stats`, `/mlb/leaders`,
// and `player-statcast-full.ts`, so page visits hit <20ms gzipped Cloud SQL rows
// instead of cold-fetching Savant CSVs.
//
// Usage:
//   node scripts/warm_savant_cache_gcp.mjs            # current season
//   node scripts/warm_savant_cache_gcp.mjs 2026       # explicit season

import fs from 'node:fs'
import { gzipSync } from 'node:zlib'
import { Pool } from 'pg'

// Dual env loader (local .env.local + GitHub Actions env)
if (fs.existsSync('.env.local')) {
  for (const line of fs.readFileSync('.env.local', 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}

const DB_URL = process.env.GCP_DATABASE_URL || process.env.GCP_CONTRACTS_DATABASE_URL || process.env.DATABASE_URL
if (!DB_URL) {
  console.error('[warm_savant_cache_gcp] Missing GCP_DATABASE_URL')
  process.exit(1)
}

const SEASON = Number(process.argv[2] || new Date().getFullYear())
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

function parseCsvLine(line) {
  const out = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') { inQuotes = !inQuotes; continue }
    if (c === ',' && !inQuotes) { out.push(cur.trim()); cur = ''; continue }
    cur += c
  }
  out.push(cur.trim())
  return out
}

function parseRowsAsObjects(text) {
  const lines = text.replace(/^\uFEFF/, '').trim().split('\n')
  if (lines.length < 2) return []
  const headers = parseCsvLine(lines[0]).map(h => h.trim().toLowerCase())
  return lines.slice(1).map(l => {
    const cells = parseCsvLine(l)
    const obj = {}
    for (let i = 0; i < headers.length; i++) obj[headers[i]] = cells[i] ?? ''
    return obj
  })
}

function parseHeadersAndLines(text) {
  const lines = text.replace(/^\uFEFF/, '').trim().split('\n')
  if (lines.length < 2) return null
  const headers = parseCsvLine(lines[0]).map(h => h.trim().toLowerCase().replace(/"/g, ''))
  return { headers, lines }
}

function parseHeadersAndRows(text) {
  const lines = text.replace(/^\uFEFF/, '').trim().split('\n')
  if (lines.length < 2) return null
  const headers = parseCsvLine(lines[0]).map(h => h.toLowerCase())
  const rows = lines.slice(1).map(parseCsvLine)
  return { headers, rows }
}

const JOBS = [
  // 1. stats-data.ts (3 leaderboards)
  ...[
    `https://baseballsavant.mlb.com/leaderboard/expected_statistics?type=batter&year=${SEASON}&position=&team=&min=1&csv=true`,
    `https://baseballsavant.mlb.com/leaderboard/statcast?type=batter&year=${SEASON}&position=&team=&min=1&csv=true`,
    `https://baseballsavant.mlb.com/leaderboard/sprint_speed?year=${SEASON}&position=&team=&csv=true`,
  ].map(url => ({ key: `stats-data-csv:v1:${url}`, url, parse: parseHeadersAndLines })),

  // 2. stats-search.ts (7 leaderboards)
  ...[
    ['savant-bat-tracking', `https://baseballsavant.mlb.com/leaderboard/bat-tracking?minSwings=q&minGroupSwings=1&seasonStart=${SEASON}&seasonEnd=${SEASON}&type=batter&csv=true`],
    ['savant-expected-batter', `https://baseballsavant.mlb.com/leaderboard/expected_statistics?type=batter&year=${SEASON}&position=&team=&min=q&csv=true`],
    ['savant-expected-pitcher', `https://baseballsavant.mlb.com/leaderboard/expected_statistics?type=pitcher&year=${SEASON}&position=&team=&min=q&csv=true`],
    ['savant-statcast-batter', `https://baseballsavant.mlb.com/leaderboard/statcast?type=batter&year=${SEASON}&position=&team=&min=q&csv=true`],
    ['savant-statcast-pitcher', `https://baseballsavant.mlb.com/leaderboard/statcast?type=pitcher&year=${SEASON}&position=&team=&min=q&csv=true`],
    ['savant-sprint-speed', `https://baseballsavant.mlb.com/leaderboard/sprint_speed?year=${SEASON}&position=&team=&min=30&csv=true`],
    ['savant-oaa', `https://baseballsavant.mlb.com/leaderboard/outs_above_average?type=Fielder&startYear=${SEASON}&endYear=${SEASON}&split=no&team=&range=year&min=10&pos=&roles=&viz=hide&csv=true`],
  ].map(([src, url]) => ({ key: `stats-search-csv:v1:${src}:${SEASON}`, url, parse: parseRowsAsObjects })),

  // 3. player-statcast-full.ts (8 leaderboards)
  ...[
    [`statcast-full:batter-custom:${SEASON}`, `https://baseballsavant.mlb.com/leaderboard/custom?year=${SEASON}&type=batter&filter=&min=1&selections=xba,xslg,xwoba,xbabip,k_percent,bb_percent,whiff_percent,chase_percent,groundballs_percent,flyballs_percent,linedrives_percent,popups_percent,pull_percent,straightaway_percent,opposite_percent&chart=false&sort=xwoba&sortDir=desc&csv=true`],
    [`statcast-full:batter-statcast:${SEASON}`, `https://baseballsavant.mlb.com/leaderboard/statcast?type=batter&year=${SEASON}&min=1&csv=true`],
    [`statcast-full:batter-sprint:${SEASON}`, `https://baseballsavant.mlb.com/sprint_speed_leaderboard?season=${SEASON}&position=&team=&min=10&csv=true`],
    [`statcast-full:batter-ranks:${SEASON}`, `https://baseballsavant.mlb.com/leaderboard/percentile-rankings?type=batter&year=${SEASON}&csv=true`],
    [`statcast-full:pitcher-custom:${SEASON}`, `https://baseballsavant.mlb.com/leaderboard/custom?year=${SEASON}&type=pitcher&filter=&min=1&selections=xba,xslg,xwoba,xera,k_percent,bb_percent,whiff_percent,chase_percent,groundballs_percent,flyballs_percent,linedrives_percent,popups_percent&chart=false&sort=xwoba&sortDir=asc&csv=true`],
    [`statcast-full:pitcher-statcast:${SEASON}`, `https://baseballsavant.mlb.com/leaderboard/statcast?type=pitcher&year=${SEASON}&min=1&csv=true`],
    [`statcast-full:pitcher-arsenal:${SEASON}`, `https://baseballsavant.mlb.com/leaderboard/pitch-arsenal-stats?type=pitcher&pitchType=&year=${SEASON}&min=10&csv=true`],
    [`statcast-full:pitcher-ranks:${SEASON}`, `https://baseballsavant.mlb.com/leaderboard/percentile-rankings?type=pitcher&year=${SEASON}&csv=true`],
  ].map(([key, url]) => ({ key, url, parse: parseHeadersAndRows })),
]

const pool = new Pool({ connectionString: DB_URL, connectionTimeoutMillis: 10000 })

async function run() {
  console.log(`Warming ${JOBS.length} Savant leaderboard caches in GCP Cloud SQL for season ${SEASON}...`)
  let ok = 0, skipped = 0
  for (const job of JOBS) {
    try {
      const res = await fetch(job.url, { headers: { 'User-Agent': UA, Accept: 'text/csv,*/*' }, signal: AbortSignal.timeout(25000) })
      if (!res.ok) {
        console.log(`  SKIP (${res.status}): ${job.key.slice(0, 60)}`)
        skipped++
        continue
      }
      const text = await res.text()
      const parsed = job.parse(text)
      if (!parsed || (Array.isArray(parsed) && parsed.length === 0)) {
        console.log(`  SKIP (empty): ${job.key.slice(0, 60)}`)
        skipped++
        continue
      }
      const gz = gzipSync(Buffer.from(JSON.stringify(parsed), 'utf8'))
      await pool.query(
        `INSERT INTO public.savant_cache_gcp (cache_key, payload_gz, fetched_at)
         VALUES ($1, $2, now())
         ON CONFLICT (cache_key) DO UPDATE SET payload_gz = EXCLUDED.payload_gz, fetched_at = now()`,
        [job.key, gz],
      )
      console.log(`  OK (${(gz.length / 1024).toFixed(1)} KB gz): ${job.key.slice(0, 64)}`)
      ok++
    } catch (e) {
      console.log(`  ERR: ${job.key.slice(0, 60)} -> ${e.message}`)
      skipped++
    }
  }
  console.log(`Done: ${ok} warmed, ${skipped} skipped.`)
  await pool.end()
}

run().catch(e => { console.error(e); process.exit(1) })
