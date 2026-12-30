// POST { day, level, i, guess }  one batting guess. Only once it is in does the browser learn what was really thrown, because it has to draw the pitch.
// Nothing is stored yet: batting has no leaderboard, and the browser keeps its own round. A board needs the guess locked in here first.
import { NextResponse, type NextRequest } from 'next/server'
import { getClientIp } from '@/lib/ratelimit'
import { batReveal } from '@/lib/called-shot/bat-daily'
import { BATTING, isKind, isLevel } from '@/lib/called-shot/batting'
import { dayOf, isDay, shift } from '@/lib/called-shot/day'
import { TEN } from '@/lib/called-shot/rules'
import { fromHere, tooMany } from '@/lib/called-shot/visitor'

export const dynamic = 'force-dynamic'
const no = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: NextRequest) {
  if (!BATTING) return no('Not found', 404)
  if (!fromHere(req)) return no('Not allowed', 403)
  if (tooMany('bat' + getClientIp(req), 90)) return no('That was a lot of guesses. Wait a minute.', 429)
  const b = await req.json().catch(() => null) as { day?: unknown; level?: unknown; i?: unknown; guess?: unknown } | null
  const day = b?.day, level = b?.level, i = b?.i
  if (!isDay(day) || !isLevel(level) || !isKind(b?.guess) || typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= TEN) return no('Bad guess', 400)
  // yesterday's round can be finished after midnight
  const today = dayOf(); if (day !== today && day !== shift(today, -1)) return no('That day is over.', 410)
  return NextResponse.json(batReveal(day, level, i), { headers: { 'Cache-Control': 'no-store' } })
}
