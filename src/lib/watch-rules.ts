// src/lib/watch-rules.ts
//
// Watchlist rules for My x9Lab ("Tell me when something changes").
// Primary storage: GCP Cloud SQL `public.me_watch_rules` and `public.me_watch_settings`
// (auto-ensured lazily on first access, zero dependency on unapplied Supabase migrations).
// Server-only. Every write invalidates the subscriber's `me:bundle:v5:{id}:` cache immediately.

import crypto from 'crypto'
import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { invalidateSavantCachePrefix } from '@/lib/savant-cache'
import { log } from '@/lib/log'
import { playerRole } from '@/lib/watch-player-role.server-fetch-allowed'
import {
  PITCH_OPTIONS,
  SIGNAL_BY_ID,
  ruleSentence,
  type EmailFrequency,
  type WatchDelivery,
  type WatchRuleInput,
  type WatchScope,
  type WatchSignal,
} from '@/lib/watch-catalog'

export const MAX_RULES = 50

export type WatchRule = {
  id: string
  scope: WatchScope
  playerId: number | null
  playerName: string | null
  signal: WatchSignal
  pitchType: string | null
  param: number | null
  delivery: WatchDelivery
  source: 'user' | 'starter'
  active: boolean
  createdAt: string
  firedLast30: number
}

type RuleRow = {
  id: string
  scope: WatchScope
  player_id: number | null
  player_name: string | null
  signal: WatchSignal
  pitch_type: string | null
  param: number | string | null
  delivery: WatchDelivery
  source: 'user' | 'starter'
  active: boolean
  created_at: Date | string
}

const SCOPES: WatchScope[] = ['any_follow', 'prospects', 'everyone', 'player']
const DELIVERIES: WatchDelivery[] = ['bell', 'bell_email']
const FREQUENCIES: EmailFrequency[] = ['off', 'daily', 'weekly']

export type RuleResult = { ok: true; rule: WatchRule } | { ok: false; status: number; error: string }

const gRules = globalThis as typeof globalThis & { __x9WatchRulesEnsured?: boolean }

export async function ensureWatchRulesTables(): Promise<boolean> {
  if (gRules.__x9WatchRulesEnsured) return true
  const pool = getGcpSqlPool()
  if (!pool) return false
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.me_watch_rules (
        id            TEXT PRIMARY KEY,
        subscriber_id TEXT NOT NULL,
        scope         TEXT NOT NULL,
        player_id     INTEGER,
        player_name   TEXT,
        signal        TEXT NOT NULL,
        pitch_type    TEXT,
        param         NUMERIC,
        delivery      TEXT NOT NULL DEFAULT 'bell',
        source        TEXT NOT NULL DEFAULT 'user',
        active        BOOLEAN NOT NULL DEFAULT true,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_me_watch_rules_sub
        ON public.me_watch_rules (subscriber_id, created_at ASC);
      CREATE TABLE IF NOT EXISTS public.me_watch_settings (
        subscriber_id   TEXT PRIMARY KEY,
        email_frequency TEXT NOT NULL DEFAULT 'off',
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `)
    noteGcpSqlSuccess()
    gRules.__x9WatchRulesEnsured = true
    return true
  } catch (error) {
    noteGcpSqlFailure(error)
    log.error('watch-rules', 'ensureWatchRulesTables DB error', error instanceof Error ? error.message : String(error))
    return false
  }
}

async function withEnsured<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    if ((e as { code?: string })?.code === '42P01') {
      await ensureWatchRulesTables()
      return await fn()
    }
    throw e
  }
}

/** Fast Cloud SQL role check so rule creation never fails due to external MLB API timeouts. */
async function resolvePlayerRole(playerId: number): Promise<'pitcher' | 'hitter' | 'two-way' | null> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const r = await pool.query(
        `SELECT DISTINCT grp FROM public.league_player_season WHERE player_id = $1 LIMIT 2`,
        [playerId],
      )
      const grps = new Set(r.rows.map(x => String(x.grp)))
      if (grps.has('pitching') && grps.has('hitting')) return 'two-way'
      if (grps.has('pitching')) return 'pitcher'
      if (grps.has('hitting')) return 'hitter'
    } catch {
      // fall back to external lookup
    }
  }
  return playerRole(playerId)
}

function clean(input: WatchRuleInput, isPro: boolean): { ok: true; row: Record<string, unknown> } | { ok: false; status: number; error: string } {
  const def = SIGNAL_BY_ID[input.signal]
  if (!def) return { ok: false, status: 400, error: 'Unknown signal' }
  if (!SCOPES.includes(input.scope)) return { ok: false, status: 400, error: 'Unknown scope' }
  if (!DELIVERIES.includes(input.delivery)) return { ok: false, status: 400, error: 'Unknown delivery' }
  if (!def.scopes.includes(input.scope)) return { ok: false, status: 400, error: 'That signal does not apply to this group' }
  if (def.pro && !isPro) return { ok: false, status: 403, error: 'Pro required' }
  let pitch: string | null = null
  if (input.pitchType) {
    if (!def.pitchable) return { ok: false, status: 400, error: 'That signal is not about one pitch' }
    if (!PITCH_OPTIONS.some(p => p.code === input.pitchType)) return { ok: false, status: 400, error: 'Unknown pitch' }
    pitch = input.pitchType
  }
  let param: number | null = null
  if (def.param) {
    const n = input.param == null ? def.param.def : Number(input.param)
    if (!Number.isFinite(n) || n < def.param.min || n > def.param.max) {
      return { ok: false, status: 400, error: `${def.param.label} must be between ${def.param.min} and ${def.param.max}` }
    }
    param = n
  }
  let playerId: number | null = null
  let playerName: string | null = null
  if (input.scope === 'player') {
    playerId = Number(input.playerId)
    if (!Number.isInteger(playerId) || playerId <= 0) return { ok: false, status: 400, error: 'A player rule needs a player' }
    playerName = (input.playerName ?? '').toString().trim().slice(0, 80) || null
  }
  return {
    ok: true,
    row: { scope: input.scope, player_id: playerId, player_name: playerName, signal: input.signal, pitch_type: pitch, param, delivery: input.delivery },
  }
}

function toRule(r: RuleRow): WatchRule {
  return {
    id: String(r.id),
    scope: r.scope,
    playerId: r.player_id == null ? null : Number(r.player_id),
    playerName: r.player_name ?? null,
    signal: r.signal,
    pitchType: r.pitch_type ?? null,
    param: r.param == null ? null : Number(r.param),
    delivery: r.delivery,
    source: r.source === 'starter' ? 'starter' : 'user',
    active: Boolean(r.active),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
    firedLast30: 0,
  }
}

const COLS = 'id, scope, player_id, player_name, signal, pitch_type, param, delivery, source, active, created_at'

export async function listRules(subscriberId: string): Promise<WatchRule[] | null> {
  const pool = getGcpSqlPool()
  if (!pool) return []
  try {
    const res = await withEnsured(() =>
      pool.query<RuleRow>(
        `SELECT ${COLS} FROM public.me_watch_rules WHERE subscriber_id = $1 ORDER BY created_at ASC LIMIT $2`,
        [subscriberId, MAX_RULES + 10],
      ),
    )
    noteGcpSqlSuccess()
    return res.rows.map(toRule)
  } catch (error) {
    noteGcpSqlFailure(error)
    log.error('watch-rules', 'listRules DB error', error instanceof Error ? error.message : String(error))
    return null
  }
}

export async function createRule(
  subscriberId: string,
  isPro: boolean,
  input: WatchRuleInput,
  source: 'user' | 'starter' = 'user',
): Promise<RuleResult> {
  const c = clean(input, isPro)
  if (!c.ok) return c

  const def = SIGNAL_BY_ID[input.signal]
  if (input.scope === 'player' && def.role !== 'both') {
    const role = await resolvePlayerRole(Number(input.playerId))
    if (role !== null && role !== 'two-way' && role !== def.role) {
      return {
        ok: false,
        status: 400,
        error: role === 'pitcher' ? 'He is a pitcher. Choose a pitcher rule, or roster moves.' : 'He is a hitter. Choose a hitter rule, or roster moves.',
      }
    }
  }

  const pool = getGcpSqlPool()
  if (!pool) return { ok: false, status: 503, error: 'Alerts storage is unavailable right now' }

  try {
    const result = await withEnsured(async (): Promise<RuleResult> => {
      const cnt = await pool.query<{ n: number }>(
        'SELECT count(*)::int AS n FROM public.me_watch_rules WHERE subscriber_id = $1',
        [subscriberId],
      )
      // Check for an identical rule first so tapping twice turns it back on instead of erroring
      const dup = await pool.query<RuleRow>(
        `SELECT ${COLS} FROM public.me_watch_rules
          WHERE subscriber_id = $1
            AND scope = $2
            AND signal = $3
            AND (player_id IS NOT DISTINCT FROM $4)
            AND (pitch_type IS NOT DISTINCT FROM $5)
          LIMIT 1`,
        [subscriberId, c.row.scope, c.row.signal, c.row.player_id, c.row.pitch_type],
      )
      if (dup.rows.length > 0) {
        const upd = await pool.query<RuleRow>(
          `UPDATE public.me_watch_rules
              SET active = true, delivery = $2, param = $3, player_name = COALESCE($4, player_name)
            WHERE id = $1
            RETURNING ${COLS}`,
          [dup.rows[0].id, c.row.delivery, c.row.param, c.row.player_name],
        )
        return { ok: true, rule: toRule(upd.rows[0]) }
      }

      if ((cnt.rows[0]?.n ?? 0) >= MAX_RULES) {
        return { ok: false, status: 400, error: `You can keep up to ${MAX_RULES} rules` }
      }

      const id = crypto.randomUUID()
      const ins = await pool.query<RuleRow>(
        `INSERT INTO public.me_watch_rules
           (id, subscriber_id, scope, player_id, player_name, signal, pitch_type, param, delivery, source, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true)
         RETURNING ${COLS}`,
        [id, subscriberId, c.row.scope, c.row.player_id, c.row.player_name, c.row.signal, c.row.pitch_type, c.row.param, c.row.delivery, source],
      )
      return { ok: true, rule: toRule(ins.rows[0]) }
    })
    noteGcpSqlSuccess()
    if (result.ok) invalidateSavantCachePrefix(`me:bundle:v5:${subscriberId}:`)
    return result
  } catch (error) {
    noteGcpSqlFailure(error)
    log.error('watch-rules', 'createRule DB error', error instanceof Error ? error.message : String(error))
    return { ok: false, status: 500, error: 'Could not save the rule' }
  }
}

export async function updateRule(
  subscriberId: string,
  isPro: boolean,
  id: string,
  patch: { active?: boolean; delivery?: WatchDelivery; pitchType?: string | null; param?: number | null },
): Promise<RuleResult> {
  const pool = getGcpSqlPool()
  if (!pool) return { ok: false, status: 503, error: 'Alerts storage is unavailable right now' }
  try {
    const result = await withEnsured(async (): Promise<RuleResult> => {
      const cur = await pool.query<RuleRow>(
        `SELECT ${COLS} FROM public.me_watch_rules WHERE id = $1 AND subscriber_id = $2 LIMIT 1`,
        [id, subscriberId],
      )
      if (!cur.rows.length) return { ok: false, status: 404, error: 'Rule not found' }
      const r = cur.rows[0]
      const turningOffOnly =
        patch.active === false && patch.delivery === undefined && patch.pitchType === undefined && patch.param === undefined
      if (turningOffOnly) {
        const off = await pool.query<RuleRow>(
          `UPDATE public.me_watch_rules SET active = false WHERE id = $1 AND subscriber_id = $2 RETURNING ${COLS}`,
          [id, subscriberId],
        )
        return { ok: true, rule: toRule(off.rows[0]) }
      }
      const next: WatchRuleInput = {
        scope: r.scope,
        signal: r.signal,
        playerId: r.player_id,
        playerName: r.player_name,
        pitchType: patch.pitchType !== undefined ? patch.pitchType : r.pitch_type,
        param: patch.param !== undefined ? patch.param : r.param == null ? null : Number(r.param),
        delivery: patch.delivery ?? r.delivery,
      }
      const c = clean(next, isPro)
      if (!c.ok) return c
      const nextActive = patch.active !== undefined ? patch.active : r.active
      const upd = await pool.query<RuleRow>(
        `UPDATE public.me_watch_rules
            SET pitch_type = $3, param = $4, delivery = $5, active = $6
          WHERE id = $1 AND subscriber_id = $2
          RETURNING ${COLS}`,
        [id, subscriberId, c.row.pitch_type, c.row.param, c.row.delivery, nextActive],
      )
      return { ok: true, rule: toRule(upd.rows[0]) }
    })
    noteGcpSqlSuccess()
    if (result.ok) invalidateSavantCachePrefix(`me:bundle:v5:${subscriberId}:`)
    return result
  } catch (error) {
    noteGcpSqlFailure(error)
    log.error('watch-rules', 'updateRule DB error', error instanceof Error ? error.message : String(error))
    return { ok: false, status: 500, error: 'Could not save the rule' }
  }
}

export async function deleteRule(subscriberId: string, id: string): Promise<boolean> {
  const pool = getGcpSqlPool()
  if (!pool) return false
  try {
    await withEnsured(() =>
      pool.query('DELETE FROM public.me_watch_rules WHERE id = $1 AND subscriber_id = $2', [id, subscriberId]),
    )
    noteGcpSqlSuccess()
    invalidateSavantCachePrefix(`me:bundle:v5:${subscriberId}:`)
    return true
  } catch (error) {
    noteGcpSqlFailure(error)
    log.error('watch-rules', 'deleteRule DB error', error instanceof Error ? error.message : String(error))
    return false
  }
}

export async function getEmailFrequency(subscriberId: string): Promise<EmailFrequency | null> {
  const pool = getGcpSqlPool()
  if (!pool) return 'off'
  try {
    const res = await withEnsured(() =>
      pool.query<{ email_frequency: string }>(
        'SELECT email_frequency FROM public.me_watch_settings WHERE subscriber_id = $1 LIMIT 1',
        [subscriberId],
      ),
    )
    noteGcpSqlSuccess()
    const f = res.rows[0]?.email_frequency
    return FREQUENCIES.includes(f as EmailFrequency) ? (f as EmailFrequency) : 'off'
  } catch (error) {
    noteGcpSqlFailure(error)
    log.error('watch-rules', 'getEmailFrequency DB error', error instanceof Error ? error.message : String(error))
    return null
  }
}

export async function setEmailFrequency(subscriberId: string, freq: EmailFrequency): Promise<boolean> {
  if (!FREQUENCIES.includes(freq)) return false
  const pool = getGcpSqlPool()
  if (!pool) return false
  try {
    await withEnsured(() =>
      pool.query(
        `INSERT INTO public.me_watch_settings (subscriber_id, email_frequency, updated_at)
         VALUES ($1, $2, now())
         ON CONFLICT (subscriber_id) DO UPDATE SET email_frequency = EXCLUDED.email_frequency, updated_at = now()`,
        [subscriberId, freq],
      ),
    )
    noteGcpSqlSuccess()
    invalidateSavantCachePrefix(`me:bundle:v5:${subscriberId}:`)
    return true
  } catch (error) {
    noteGcpSqlFailure(error)
    log.error('watch-rules', 'setEmailFrequency DB error', error instanceof Error ? error.message : String(error))
    return false
  }
}

export type RulesDigest = { count: number; email: EmailFrequency | null; items: string[] }

export async function rulesDigest(subscriberId: string, limit = 5): Promise<RulesDigest | null> {
  const pool = getGcpSqlPool()
  if (!pool) return { count: 0, email: 'off', items: [] }
  try {
    const [res, email] = await Promise.all([
      withEnsured(() =>
        pool.query<RuleRow>(
          `SELECT ${COLS} FROM public.me_watch_rules
            WHERE subscriber_id = $1 AND active = true
            ORDER BY created_at ASC`,
          [subscriberId],
        ),
      ),
      getEmailFrequency(subscriberId),
    ])
    noteGcpSqlSuccess()
    const items = res.rows.slice(0, limit).map(r => {
      const { who, what } = ruleSentence({
        scope: r.scope,
        playerName: r.player_name,
        signal: r.signal,
        pitchType: r.pitch_type,
        param: r.param == null ? null : Number(r.param),
      })
      return `${who}: ${what}`
    })
    return { count: res.rows.length, email, items }
  } catch (error) {
    noteGcpSqlFailure(error)
    log.error('watch-rules', 'rulesDigest DB error', error instanceof Error ? error.message : String(error))
    return null
  }
}
