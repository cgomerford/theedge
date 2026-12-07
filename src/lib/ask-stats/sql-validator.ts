// src/lib/ask-stats/sql-validator.ts
//
// Application-layer read-only SQL validator (defense-in-depth alongside PostgreSQL execute_stat_query RPC).

export type SqlValidationResult =
  | { ok: true; sql: string }
  | { ok: false; reason: string }

const DISALLOWED_KEYWORDS =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|EXECUTE|CALL|DO|SET|LOCK|VACUUM|MERGE|REPLACE|COMMENT|REFRESH|PG_SLEEP|PG_READ_FILE|PG_TERMINATE_BACKEND|PG_CANCEL_BACKEND|DBLINK|INFORMATION_SCHEMA|PG_CATALOG)\b/i

const ALLOWED_TABLES = new Set(['statcast_pitches', 'games', 'players'])

export function validateReadOnlySql(rawSql: string): SqlValidationResult {
  if (!rawSql || !rawSql.trim()) {
    return { ok: false, reason: 'Empty SQL query.' }
  }

  // Strip a single optional trailing semicolon
  const cleaned = rawSql.trim().replace(/;+\s*$/, '')

  if (cleaned.includes(';')) {
    return { ok: false, reason: 'Multiple SQL statements are not allowed.' }
  }

  if (/(--|\/\*|\*\/)/.test(cleaned)) {
    return { ok: false, reason: 'SQL comments are not allowed.' }
  }

  if (!/^(SELECT|WITH)\s/i.test(cleaned)) {
    return { ok: false, reason: 'Query must begin with SELECT or WITH.' }
  }

  if (DISALLOWED_KEYWORDS.test(cleaned)) {
    return { ok: false, reason: 'Query contains a disallowed SQL keyword.' }
  }

  // Collect CTE names so FROM / JOIN <cte_name> passes the table whitelist check
  const cteNames = new Set<string>()
  for (const m of cleaned.matchAll(/(?:\bWITH|,)\s+([a-z_][a-z0-9_]*)\s+AS\s*\(/gi)) {
    cteNames.add(m[1].toLowerCase())
  }

  // Verify every FROM / JOIN table reference is either an allowed table or a declared CTE
  for (const m of cleaned.matchAll(/\b(?:FROM|JOIN)\s+(?:public\.)?([a-z_][a-z0-9_]*)\b/gi)) {
    const tbl = m[1].toLowerCase()
    if (!ALLOWED_TABLES.has(tbl) && !cteNames.has(tbl)) {
      return { ok: false, reason: `Table "${tbl}" is not permitted in stat queries.` }
    }
  }

  return { ok: true, sql: cleaned }
}
