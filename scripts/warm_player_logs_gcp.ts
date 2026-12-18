// scripts/warm_player_logs_gcp.ts
//
// Pre-warms `public.savant_cache_gcp` on GCP Cloud SQL (x9lab-db) with every MLB
// pitcher's and batter's season pitch log (Pitching Lab + Batting Lab), calling
// the exact `getPitcherPitchLog` and `getBatterPitchLog` functions so cache keys
// and gzipped JSON shapes match the live app 100%.
//
// Resumable: skips any player already warm in `public.savant_cache_gcp`.
// Usage:
//   npx tsx scripts/warm_player_logs_gcp.ts 2026
//   npx tsx scripts/warm_player_logs_gcp.ts 2026 --limit 100

import fs from 'node:fs'
import { Pool } from 'pg'

// Load .env.local before importing app modules that read process.env
if (fs.existsSync('.env.local')) {
  for (const line of fs.readFileSync('.env.local', 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}

const SEASON = Number(process.argv[2] || new Date().getFullYear())
const limitIdx = process.argv.indexOf('--limit')
const LIMIT = limitIdx !== -1 ? Number(process.argv[limitIdx + 1]) : 0
const CONCURRENCY = 3

async function main() {
  const { getPitcherPitchLog } = await import('../src/lib/pitcher-pitch-log')
  const { getBatterPitchLog } = await import('../src/lib/batter-pitch-log')

  const dbUrl = process.env.GCP_DATABASE_URL || process.env.GCP_CONTRACTS_DATABASE_URL || process.env.DATABASE_URL
  if (!dbUrl) throw new Error('Missing GCP_DATABASE_URL')

  const pool = new Pool({ connectionString: dbUrl, connectionTimeoutMillis: 10000 })

  // Fetch all MLB pitchers & batters for the season, highest workload first
  const [pRes, bRes, existingRes] = await Promise.all([
    pool.query<{ player_id: number }>(
      `SELECT pitcher AS player_id, count(*) AS n
       FROM public.statcast_pitches
       WHERE game_year = $1
       GROUP BY pitcher
       ORDER BY n DESC`,
      [SEASON],
    ),
    pool.query<{ player_id: number }>(
      `SELECT batter AS player_id, count(*) AS n
       FROM public.statcast_pitches
       WHERE game_year = $1
       GROUP BY batter
       ORDER BY n DESC`,
      [SEASON],
    ),
    pool.query<{ cache_key: string }>(`SELECT cache_key FROM public.savant_cache_gcp`),
  ])
  await pool.end()

  const existing = new Set(existingRes.rows.map(r => r.cache_key))
  let pitchers = pRes.rows.map(r => Number(r.player_id)).filter(id => !existing.has(`pitch-log:v2:mlb:season:${SEASON}:${id}`))
  let batters = bRes.rows.map(r => Number(r.player_id)).filter(id => !existing.has(`pitch-log:v4:${id}:${SEASON}`))
  if (LIMIT > 0) {
    pitchers = pitchers.slice(0, LIMIT)
    batters = batters.slice(0, LIMIT)
  }

  console.log(`Season ${SEASON}: ${pitchers.length} pitchers + ${batters.length} batters to warm (${existing.size} keys already in savant_cache_gcp).`)

  type Job = { kind: 'P' | 'B'; id: number }
  const jobs: Job[] = [
    ...pitchers.map(id => ({ kind: 'P' as const, id })),
    ...batters.map(id => ({ kind: 'B' as const, id })),
  ]

  let cursor = 0, done = 0, ok = 0, empty = 0, failed = 0
  const started = Date.now()

  async function worker() {
    while (true) {
      const idx = cursor++
      if (idx >= jobs.length) break
      const job = jobs[idx]
      try {
        const res = job.kind === 'P'
          ? await getPitcherPitchLog(job.id, SEASON, 'season', 'mlb')
          : await getBatterPitchLog(job.id, SEASON, 'mlb')
        if (res && res.pitches.length > 0) ok++
        else empty++
      } catch (e) {
        failed++
        console.error(`  ERR ${job.kind}:${job.id} -> ${e instanceof Error ? e.message : e}`)
      }
      done++
      if (done % 25 === 0 || done === jobs.length) {
        const mins = ((Date.now() - started) / 60000).toFixed(1)
        const pct = Math.round((done / Math.max(jobs.length, 1)) * 100)
        console.log(`[${done}/${jobs.length} · ${pct}%] ok=${ok} empty=${empty} err=${failed} · ${mins} min`)
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
  console.log(`FINISHED warming season ${SEASON}: ok=${ok}, empty=${empty}, err=${failed}`)
  process.exit(0)
}

main().catch(e => { console.error(e); process.exit(1) })
