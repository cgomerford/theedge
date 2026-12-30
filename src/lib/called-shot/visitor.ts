// src/lib/called-shot/visitor.ts
//
// Who is playing, from the x9Lab session, and the cookie that lets a round be picked up again (a random id, nothing about the person).

import 'server-only'
import { randomUUID } from 'crypto'
import { cookies } from 'next/headers'
import { getCurrentSubscriber } from '@/lib/auth'
import { getViewerTier, type ViewerTier } from '@/lib/require-pro'

export const RUN_COOKIE = 'cs_run', HINT_COOKIE = 'cs_hint'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export type Visitor = { id: string | null; tier: ViewerTier; run: string | null; hinted: string | null }
export async function getVisitor(): Promise<Visitor> {
  const [sub, tier, jar] = await Promise.all([getCurrentSubscriber(), getViewerTier(), cookies()])
  const run = jar.get(RUN_COOKIE)?.value ?? null
  return { id: sub?.id ?? null, tier, run: run && UUID.test(run) ? run : null, hinted: jar.get(HINT_COOKIE)?.value ?? null }
}
export const newRunId = () => randomUUID()
/** Strictly needed for play, so it needs no consent. Three days: long enough to sign in by email and have the score follow. */
export const runCookie = (id: string) => ({ name: RUN_COOKIE, value: id, httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 3 * 86400 })
/** Which pitch PitchCom last helped with, so the call for it is marked whatever the browser says */
export const hintKey = (day: string, i: number) => `${day}.${i}`
export const hintCookie = (day: string, i: number) => ({ ...runCookie(''), name: HINT_COOKIE, value: hintKey(day, i) })

/** Only pages of this site may post here */
export function fromHere(req: Request): boolean {
  const site = req.headers.get('sec-fetch-site'); if (site) return site === 'same-origin'
  const origin = req.headers.get('origin'), host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  try { return !!origin && new URL(origin).host === host } catch { return false }
}
/** A light cap per visitor, kept in memory: a person makes ten calls in five minutes */
const hits = new Map<string, { n: number; until: number }>()
export function tooMany(key: string, max: number, ms = 60_000): boolean {
  const now = Date.now(), h = hits.get(key); if (hits.size > 5000) hits.clear()
  if (!h || h.until < now) { hits.set(key, { n: 1, until: now + ms }); return false }
  return ++h.n > max
}
