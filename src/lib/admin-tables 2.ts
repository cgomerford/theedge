// src/lib/admin-tables.ts
//
// Read-only look at the Cloud SQL tables for /admin/tables (George, 2026-12-11).
// Rules: every statement runs in a READ ONLY transaction with a 5 s timeout; table and column names never come straight from the address,
// they are looked up in information_schema first and only then quoted; every read has a LIMIT; columns that look like secrets are masked.
import { getGcpSqlPool } from '@/lib/gcp-sql'

export type TableInfo = { schema: string; name: string; rows: number; bytes: number }
export type ColumnInfo = { name: string; type: string; nullable: boolean }
export type TablePage = { columns: ColumnInfo[]; rows: Record<string, unknown>[]; total: number | null; masked: string[] }

export const PAGE_SIZE = 50
const SECRET_COLUMN = /pass(word)?|token|secret|hash|api_?key|session|salt|cookie|credential/i
const q = (id: string) => `"${id.replace(/"/g, '""')}"`

async function readOnly<T>(fn: (c: import('pg').PoolClient) => Promise<T>): Promise<T | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  const c = await pool.connect()
  try {
    await c.query('BEGIN READ ONLY')
    await c.query("SET LOCAL statement_timeout = '5000'")
    const out = await fn(c)
    await c.query('ROLLBACK')
    return out
  } catch (e) {
    try { await c.query('ROLLBACK') } catch { /* connection already gone */ }
    console.error('[admin-tables] DB error:', e instanceof Error ? e.message : e)
    return null
  } finally {
    c.release()
  }
}

/** every user table with its estimated row count (from the planner's statistics, so it is instant) and size on disk */
export async function listTables(): Promise<TableInfo[] | null> {
  return readOnly(async c => {
    const r = await c.query(
      `SELECT n.nspname AS schema, c.relname AS name, GREATEST(c.reltuples, 0)::bigint AS rows, pg_total_relation_size(c.oid)::bigint AS bytes
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind IN ('r','p','m') AND n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%'
        ORDER BY n.nspname, c.relname LIMIT 2000`)
    return r.rows.map(x => ({ schema: String(x.schema), name: String(x.name), rows: Number(x.rows), bytes: Number(x.bytes) }))
  })
}

/** one page of a table; null if the table is unknown or the read failed. sort must be one of the table's own columns. */
export async function readTable(schema: string, name: string, page: number, sort: string | null, dir: 'asc' | 'desc'): Promise<TablePage | null> {
  return readOnly(async c => {
    const cols = await c.query(
      `SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 ORDER BY ordinal_position LIMIT 500`, [schema, name])
    if (!cols.rows.length) return null
    const columns: ColumnInfo[] = cols.rows.map(x => ({ name: String(x.column_name), type: String(x.data_type), nullable: x.is_nullable === 'YES' }))
    const masked = columns.filter(x => SECRET_COLUMN.test(x.name)).map(x => x.name)
    const shown = columns.filter(x => !masked.includes(x.name))
    const order = sort && columns.some(x => x.name === sort) ? ` ORDER BY ${q(sort)} ${dir === 'desc' ? 'DESC' : 'ASC'} NULLS LAST` : ''
    const select = shown.length ? shown.map(x => q(x.name)).join(', ') : '1 AS "(nothing to show)"'
    const off = Math.max(0, Math.floor(page)) * PAGE_SIZE
    const data = await c.query(`SELECT ${select} FROM ${q(schema)}.${q(name)}${order} LIMIT ${PAGE_SIZE} OFFSET ${off}`)
    const est = await c.query(`SELECT GREATEST(c.reltuples, 0)::bigint AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relname = $2`, [schema, name])
    return { columns, rows: data.rows as Record<string, unknown>[], total: est.rows[0] ? Number(est.rows[0].n) : null, masked }
  })
}
