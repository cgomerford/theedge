// src/app/api/mlb/pitch-tracking/route.ts
//
// One pitcher's Savant-style "Pitch Tracking" table: a row per season x pitch type (regular season), from pitch_events through the read-only
// database function pitch_tracking_table (supabase/migrations/20261218100000_pitch_tracking_table.sql). Public aggregates of public pitch data,
// the same numbers the Arsenal tab's tiles already show, so it is not Pro-gated. Never calls Savant: it reads the stored pitches.
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

export type TrackingRow = {
  season: number; pitch_type: string; n: number; n_rhb: number; n_lhb: number; pct: number; mph: number | null
  pa: number; ab: number; h: number; b1: number; b2: number; b3: number; hr: number; so: number; bbe: number
  ba: number | null; xba: number | null; slg: number | null; xslg: number | null; woba: number | null; xwoba: number | null
  ev: number | null; la: number | null; spin: number | null; ext: number | null; whiff_pct: number | null; putaway_pct: number | null
}

const num = (v: unknown): number | null => (v == null || Number.isNaN(Number(v)) ? null : Number(v))   // numerics can arrive as strings

export async function GET(req: Request) {
  const id = Number(new URL(req.url).searchParams.get('playerId'))
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'bad request' }, { status: 400 })

  const { data, error } = await createAdminClient().rpc('pitch_tracking_table', { p_pitcher: id })
  if (error) {
    console.error('[pitch-tracking] DB error:', error.message)
    return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  }
  const rows: TrackingRow[] = ((data ?? []) as Record<string, unknown>[]).map(r => ({
    season: Number(r.season), pitch_type: String(r.pitch_type), n: Number(r.n), n_rhb: Number(r.n_rhb), n_lhb: Number(r.n_lhb), pct: Number(r.pct), mph: num(r.mph),
    pa: Number(r.pa), ab: Number(r.ab), h: Number(r.h), b1: Number(r.b1), b2: Number(r.b2), b3: Number(r.b3), hr: Number(r.hr), so: Number(r.so), bbe: Number(r.bbe),
    ba: num(r.ba), xba: num(r.xba), slg: num(r.slg), xslg: num(r.xslg), woba: num(r.woba), xwoba: num(r.xwoba),
    ev: num(r.ev), la: num(r.la), spin: num(r.spin), ext: num(r.ext), whiff_pct: num(r.whiff_pct), putaway_pct: num(r.putaway_pct),
  }))
  return NextResponse.json({ rows }, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' } })
}
