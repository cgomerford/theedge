// GET  the games behind Surprise me, Practice and Pass the phone. Pro members only, checked here on the server.
import { NextResponse } from 'next/server'
import { requirePro } from '@/lib/require-pro'
import { dayOf } from '@/lib/called-shot/day'
import { deckOf } from '@/lib/called-shot/bat-daily'
import { BATTING } from '@/lib/called-shot/batting'
import { proPack } from '@/lib/called-shot/daily'

export const dynamic = 'force-dynamic'
export async function GET() {
  const stop = await requirePro(); if (stop) return stop
  const day = dayOf(), batting = new Set((BATTING ? ['easy', 'medium', 'hard'] as const : []).flatMap(l => deckOf(day, l).map(r => r.join())))
  return NextResponse.json(proPack(day, batting), { headers: { 'Cache-Control': 'private, max-age=600' } })
}
