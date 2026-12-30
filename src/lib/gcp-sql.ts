// src/lib/gcp-sql.ts
//
// Lazy PostgreSQL pool for GCP Cloud SQL (x9lab-prod:us-central1:x9lab-db).
// Supports both Cloud Run Unix sockets (?host=/cloudsql/...) and standard
// TCP connection strings via GCP_CONTRACTS_DATABASE_URL. Never throws during
// secret-less Docker builds.

import { Pool } from 'pg'

const g = globalThis as typeof globalThis & {
  __x9GcpPool?: Pool
  __x9GcpBackoffUntil?: number
}

export function isGcpSqlBackedOff(): boolean {
  return typeof g.__x9GcpBackoffUntil === 'number' && Date.now() < g.__x9GcpBackoffUntil
}

export function noteGcpSqlFailure(err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err)
  // Never trip connection backoff on SQL query/statement errors, statement timeouts,
  // or normal stale idle-socket drops ("Connection terminated unexpectedly").
  if (/canceling statement|statement timeout|syntax error|column .* does not exist|terminated/i.test(msg)) return
  // Only back off briefly (10s) on genuine unreachable-host errors so local dev
  // recovers immediately without blacking out Cloud SQL data for 45 seconds.
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|connection timeout|connect .*timeout/i.test(msg)) {
    g.__x9GcpBackoffUntil = Date.now() + 10_000
  }
}

export function noteGcpSqlSuccess(): void {
  g.__x9GcpBackoffUntil = 0
}

export function getGcpSqlPool(): Pool | null {
  if (isGcpSqlBackedOff()) return null
  const connectionString =
    process.env.GCP_DATABASE_URL ||
    process.env.GCP_CONTRACTS_DATABASE_URL ||
    process.env.DATABASE_URL
  if (!connectionString) return null
  if (!g.__x9GcpPool) {
    g.__x9GcpPool = new Pool({
      connectionString,
      max: 12,
      idleTimeoutMillis: 15_000,
      connectionTimeoutMillis: 6_000,
      keepAlive: true,
    })
  }
  return g.__x9GcpPool
}
