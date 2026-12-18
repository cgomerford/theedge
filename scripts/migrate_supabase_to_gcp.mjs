// scripts/migrate_supabase_to_gcp.mjs
//
// Reusable Supabase -> GCP Cloud SQL (x9lab-db) table migrator.
// 1. Optionally applies DDL migration SQL files onto GCP Cloud SQL.
// 2. Pages through each legacy Supabase table (1,000 rows per page, respecting PostgREST's cap)
//    and bulk-inserts every row into GCP Cloud SQL `public.<table>` inside a transaction
//    (TRUNCATE + batch INSERT so re-runs are 100% idempotent and exact).
// 3. Verifies exact row counts (Supabase vs GCP) at the end.
//
// Usage:
//   node scripts/migrate_supabase_to_gcp.mjs --ddl file1.sql,file2.sql --tables t1,t2

import fs from 'node:fs'
import { Pool } from 'pg'
import { createClient } from '@supabase/supabase-js'

if (fs.existsSync('.env.local')) {
  for (const line of fs.readFileSync('.env.local', 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}

const DB_URL = process.env.GCP_DATABASE_URL || process.env.GCP_CONTRACTS_DATABASE_URL || process.env.DATABASE_URL
const SUPA_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
const SUPA_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY

if (!DB_URL || !SUPA_URL || !SUPA_KEY) {
  console.error('Missing GCP_DATABASE_URL or Supabase env vars')
  process.exit(1)
}

function getArg(flag) {
  const i = process.argv.indexOf(flag)
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1].split(',').map(s => s.trim()).filter(Boolean) : []
}

const ddlFiles = getArg('--ddl')
const tables = getArg('--tables')

const pool = new Pool({ connectionString: DB_URL, connectionTimeoutMillis: 15000 })
const supa = createClient(SUPA_URL, SUPA_KEY)

async function applyDdl(file) {
  let sql = fs.readFileSync(file, 'utf8')
  // Strip Supabase-only role grants/policies if any exist
  sql = sql.replace(/^\s*(GRANT|REVOKE|CREATE POLICY|DROP POLICY).*;\s*$/gim, '')
  try {
    await pool.query(sql)
    console.log(`  DDL OK: ${file}`)
  } catch (e) {
    // Allow idempotent re-runs where objects already exist
    if (['42P07', '42701', '42710'].includes(e.code)) {
      console.log(`  DDL already applied (${e.code}): ${file}`)
    } else {
      console.error(`  DDL ERR (${file}):`, e.message)
      throw e
    }
  }
}

async function copyTable(table) {
  // Inspect target columns & types in GCP
  const colRes = await pool.query(
    `SELECT column_name, data_type, udt_name
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1
     ORDER BY ordinal_position`,
    [table],
  )
  if (!colRes.rows.length) throw new Error(`Table public.${table} does not exist in GCP`)
  const colMeta = new Map(colRes.rows.map(r => [r.column_name, r]))

  const { count: supaCount, error: cntErr } = await supa.from(table).select('*', { count: 'exact', head: true })
  if (cntErr) throw new Error(`Supabase count failed for ${table}: ${cntErr.message}`)
  if (!supaCount) {
    console.log(`  ${table}: 0 rows in Supabase (skipped)`)
    return
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(`TRUNCATE TABLE public.${table} CASCADE`)

    const PAGE = 1000
    let fetched = 0
    for (let from = 0; from < supaCount; from += PAGE) {
      const { data, error } = await supa.from(table).select('*').range(from, from + PAGE - 1)
      if (error) throw new Error(`Supabase read ${table}[${from}]: ${error.message}`)
      if (!data || !data.length) break

      const cols = Object.keys(data[0]).filter(c => colMeta.has(c))
      const colList = cols.map(c => `"${c}"`).join(', ')
      // Batch in chunks of 200 rows to stay well under Postgres 65535 parameter limit
      const CHUNK = Math.max(1, Math.min(200, Math.floor(30000 / cols.length)))
      for (let i = 0; i < data.length; i += CHUNK) {
        const slice = data.slice(i, i + CHUNK)
        const vals = []
        const placeholders = slice.map((row, ri) => {
          const ph = cols.map((c, ci) => {
            const meta = colMeta.get(c)
            let v = row[c]
            if (v !== null && v !== undefined && (meta.data_type === 'jsonb' || meta.data_type === 'json')) {
              v = JSON.stringify(v)
            }
            vals.push(v ?? null)
            return `$${ri * cols.length + ci + 1}`
          })
          return `(${ph.join(',')})`
        })
        await client.query(`INSERT INTO public.${table} (${colList}) VALUES ${placeholders.join(',')}`, vals)
      }
      fetched += data.length
    }

    await client.query('COMMIT')
    const gcpRes = await client.query(`SELECT count(*)::int AS n FROM public.${table}`)
    const gcpCount = gcpRes.rows[0].n
    console.log(`  COPIED ${table}: Supabase=${supaCount} -> GCP=${gcpCount} ${gcpCount === supaCount ? 'MATCH' : 'MISMATCH!'}`)
  } catch (e) {
    await client.query('ROLLBACK')
    throw e
  } finally {
    client.release()
  }
}

async function main() {
  for (const f of ddlFiles) await applyDdl(f)
  for (const t of tables) await copyTable(t)
  await pool.end()
}

main().catch(e => { console.error(e); process.exit(1) })
