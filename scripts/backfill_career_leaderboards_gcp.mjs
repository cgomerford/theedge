// scripts/backfill_career_leaderboards_gcp.mjs
//
// One-time load of Savant's 2015-2023 season leaderboards into public.savant_cache_gcp (Cloud SQL), so the Career tables can show xERA, xwOBA, xBA, xSLG,
// whiff% and barrel% for older seasons (George, 2026-12-22). Same keys and payload shape as scripts/warm_savant_cache_gcp.mjs, which owns the current season.
// This script only ADDS missing rows (ON CONFLICT DO NOTHING): it never changes one that exists.
//
//   node scripts/backfill_career_leaderboards_gcp.mjs            download to a folder, print a 5-row sample, save NOTHING
//   node scripts/backfill_career_leaderboards_gcp.mjs --write    save those same files, after a 10-second window to stop it (Ctrl-C)
//
// Statcast began in 2015; a stat Savant did not measure that year comes back blank and stays blank.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import pg from 'pg'

const WRITE = process.argv.includes('--write')
const DIR = process.env.BACKFILL_DIR || path.join(os.tmpdir(), 'x9-career-leaderboards')
const SEASONS = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023]
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const S = 'https://baseballsavant.mlb.com/leaderboard'

function split(line) {
  const out = []; let cur = '', q = false
  for (const c of line) { if (c === '"') q = !q; else if (c === ',' && !q) { out.push(cur.trim()); cur = '' } else cur += c }
  return [...out, cur.trim()]
}
const lines = t => t.replace(/^\uFEFF/, '').trim().split(/\r?\n/)
const asRows = t => { const l = lines(t); return { headers: split(l[0]).map(h => h.toLowerCase()), rows: l.slice(1).map(split) } }
const asLines = t => { const l = lines(t); return { headers: split(l[0]).map(h => h.toLowerCase()), lines: l } }

const jobs = SEASONS.flatMap(y => {
  const exp = type => `${S}/expected_statistics?type=${type}&year=${y}&position=&team=&min=1&csv=true`
  return [
    [`statcast-full:batter-custom:${y}`, `${S}/custom?year=${y}&type=batter&filter=&min=1&selections=xba,xslg,xwoba,xbabip,k_percent,bb_percent,whiff_percent,chase_percent,groundballs_percent,flyballs_percent,linedrives_percent,popups_percent,pull_percent,straightaway_percent,opposite_percent&chart=false&sort=xwoba&sortDir=desc&csv=true`, asRows],
    [`statcast-full:batter-statcast:${y}`, `${S}/statcast?type=batter&year=${y}&min=1&csv=true`, asRows],
    [`statcast-full:pitcher-custom:${y}`, `${S}/custom?year=${y}&type=pitcher&filter=&min=1&selections=xba,xslg,xwoba,xera,k_percent,bb_percent,whiff_percent,chase_percent,groundballs_percent,flyballs_percent,linedrives_percent,popups_percent&chart=false&sort=xwoba&sortDir=asc&csv=true`, asRows],
    [`statcast-full:pitcher-statcast:${y}`, `${S}/statcast?type=pitcher&year=${y}&min=1&csv=true`, asRows],
    [`stats-data-csv:v1:${exp('batter')}`, exp('batter'), asLines],
    [`stats-data-csv:v1:${exp('pitcher')}`, exp('pitcher'), asLines],
  ].map(([key, url, parse], i) => ({ key, url, parse, y, file: path.join(DIR, `${y}-${i}.json`) }))
})

/** Downloads one leaderboard, or reuses the copy already on disk. A page that is not a player table is an error, never saved. */
async function load(j) {
  if (fs.existsSync(j.file)) return JSON.parse(fs.readFileSync(j.file, 'utf8'))
  const res = await fetch(j.url, { headers: { 'User-Agent': UA, Accept: 'text/csv,*/*' }, signal: AbortSignal.timeout(25000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const v = j.parse(await res.text())
  const n = (v.rows ?? v.lines).length
  if (!v.headers.includes('player_id') || n < 300) throw new Error(`not a player table (${n} rows)`)
  fs.writeFileSync(j.file, JSON.stringify(v))
  return v
}

fs.mkdirSync(DIR, { recursive: true })
const queue = [...jobs], failed = []
await Promise.all([0, 1].map(async () => { for (let j; (j = queue.shift());) { try { j.v = await load(j) } catch (e) { failed.push(`${j.key.slice(0, 90)}: ${e.message}`) } } }))
const ready = jobs.filter(j => j.v)

console.log(`${ready.length} of ${jobs.length} leaderboards ready in ${DIR}`)
failed.forEach(f => console.log('  FAILED', f))
const filled = (j, col) => { const i = j.v.headers.indexOf(col); return i < 0 ? '-' : j.v.rows.filter(r => r[i] !== '' && r[i] != null).length }
console.log('\nPlayers with a number, by season')
for (const y of SEASONS) {
  const of = k => ready.find(j => j.key === `statcast-full:${k}:${y}`), p = of('pitcher-custom'), b = of('batter-custom')
  console.log(' ', y, p ? `pitchers ${p.v.rows.length}: xera ${filled(p, 'xera')}, xwoba ${filled(p, 'xwoba')}, whiff ${filled(p, 'whiff_percent')}` : 'pitchers missing', '|', b ? `hitters ${b.v.rows.length}: xwoba ${filled(b, 'xwoba')}, xslg ${filled(b, 'xslg')}` : 'hitters missing')
}
console.log('\n5-row sample')
for (const [k, y] of [['pitcher-custom', 2015], ['pitcher-custom', 2018], ['pitcher-custom', 2023], ['batter-custom', 2017], ['batter-custom', 2022]]) {
  const j = ready.find(x => x.key === `statcast-full:${k}:${y}`)
  if (j) console.log(' ', y, k, Object.fromEntries(j.v.headers.map((h, i) => [h, j.v.rows[Math.floor(j.v.rows.length / 3)][i]]).slice(0, 11)))
}

if (!WRITE) { console.log('\nDry run: nothing was saved.'); process.exit(0) }
if (failed.length) { console.log('\nStopped: some downloads failed, nothing was saved.'); process.exit(1) }
if (fs.existsSync('.env.local')) for (const l of fs.readFileSync('.env.local', 'utf8').split('\n')) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '') }
const url = process.env.GCP_DATABASE_URL || process.env.GCP_CONTRACTS_DATABASE_URL || process.env.DATABASE_URL
if (!url) { console.error('[backfill_career_leaderboards] no database address set'); process.exit(1) }
console.log(`\nSaving ${ready.length} rows to savant_cache_gcp in 10 seconds. Ctrl-C to stop.`)
await new Promise(r => setTimeout(r, 10000))
const db = new pg.Client({ connectionString: url })
await db.connect()
try {
  await db.query('BEGIN')   // all of them or none
  let added = 0
  for (const j of ready) added += (await db.query('INSERT INTO public.savant_cache_gcp (cache_key, payload_gz, fetched_at) VALUES ($1, $2, now()) ON CONFLICT (cache_key) DO NOTHING', [j.key, gzipSync(Buffer.from(JSON.stringify(j.v)))])).rowCount
  await db.query('COMMIT')
  console.log(`Saved ${added} new rows; ${ready.length - added} were already there and left alone.`)
} catch (e) { await db.query('ROLLBACK'); console.error('[backfill_career_leaderboards] DB error, nothing saved:', e.message); process.exitCode = 1 } finally { await db.end() }
