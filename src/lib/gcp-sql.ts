// src/lib/gcp-sql.ts
//
// Lazy PostgreSQL pool for GCP Cloud SQL (x9lab-prod:us-central1:x9lab-db).
// Supports both Cloud Run Unix sockets (?host=/cloudsql/...) and standard
// TCP connection strings via GCP_CONTRACTS_DATABASE_URL. Never throws during
// secret-less Docker builds.

import { Pool } from 'pg'

let pool: Pool | null = null

export function getGcpSqlPool(): Pool | null {
  const connectionString =
    process.env.GCP_DATABASE_URL ||
    process.env.GCP_CONTRACTS_DATABASE_URL ||
    process.env.DATABASE_URL
  if (!connectionString) return null
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 15_000,
      connectionTimeoutMillis: 5_000,
    })
  }
  return pool
}
