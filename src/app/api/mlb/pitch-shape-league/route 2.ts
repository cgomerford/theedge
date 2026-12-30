// src/app/api/mlb/pitch-shape-league/route.ts
//
// League pitch shapes for the Pitching Lab Overview: for each throwing hand and pitch type, the spread of pitchers' season
// averages (a 1-SD ellipse for the movement plot) and sorted pools of speed, rise and sweep (for "how unusual is each pitch?").
//
// Source: Baseball Savant pitch-movement leaderboard CSV (about 0.4 MB; public, identical for every visitor, so CDN-cacheable).
// Verified 2026-12-08 against Skenes (RHP) and Skubal (LHP) pitch logs: `pitcher_break_x` is a size with no sign; the direction is the
// sign of `league_break_x` for that pitch type (negative = arm side, for both hands). The CSV starts with a BOM.
// Interim: this is a live upstream read from an API route (like /api/pitcher-arsenal), never from a page render. It moves to the nightly
// precompute (scripts/sql/DRAFT_pitching_lab_precompute_gcp.sql) once that is approved.

import { NextRequest, NextResponse } from 'next/server'
import { publicJson } from '@/lib/cache-headers'
import type { LeagueShape, ShapePool } from '@/lib/pitching-lab/dashboard'

const MIN_PITCHES = 100

function cells(line: string): string[] {
  const out: string[] = []; let cur = '', q = false
  for (const ch of line) {
    if (ch === '"') q = !q
    else if (ch === ',' && !q) { out.push(cur); cur = '' }
    else cur += ch
  }
  out.push(cur)
  return out
}

export async function GET(req: NextRequest) {
  const season = Number(new URL(req.url).searchParams.get('season') ?? new Date().getFullYear())
  if (!Number.isInteger(season) || season < 2015 || season > 2100) return NextResponse.json({ error: 'bad season' }, { status: 400 })
  const url = `https://baseballsavant.mlb.com/leaderboard/pitch-movement?year=${season}&team=&min=q&pitch_type=ALL&hand=&x=pitcher_break_x_hidden&z=pitcher_break_z_induced&csv=true`
  try {
    const res = await fetch(url, { cache: 'no-store', headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/csv,*/*' } })
    if (!res.ok) { console.error('[pitch-shape-league] Savant status:', res.status); return NextResponse.json({ error: 'upstream' }, { status: 502 }) }
    const lines = (await res.text()).replace(/^﻿/, '').trim().split('\n')
    const head = cells(lines[0]).map(h => h.trim())
    const ix = (k: string) => head.indexOf(k)
    const I = { hand: ix('pitch_hand'), type: ix('pitch_type'), n: ix('pitches_thrown'), velo: ix('avg_speed'), ivb: ix('pitcher_break_z_induced'), bx: ix('pitcher_break_x'), lgx: ix('league_break_x') }
    if (Object.values(I).some(i => i < 0)) { console.error('[pitch-shape-league] missing column', I); return NextResponse.json({ error: 'format' }, { status: 502 }) }

    const pts: Record<string, { velo: number; ivb: number; hb: number }[]> = {}
    for (const line of lines.slice(1)) {
      const c = cells(line)
      const n = Number(c[I.n]), hand = c[I.hand], type = c[I.type]
      if ((hand !== 'L' && hand !== 'R') || !type || !(n >= MIN_PITCHES) || c[I.lgx] === '' || c[I.bx] === '' || c[I.ivb] === '' || c[I.velo] === '') continue
      const hb = (Number(c[I.lgx]) >= 0 ? -1 : 1) * Number(c[I.bx])
      ;(pts[`${hand}|${type}`] ??= []).push({ velo: Number(c[I.velo]), ivb: Number(c[I.ivb]), hb })
    }

    const hands: LeagueShape['hands'] = { L: {}, R: {} }
    for (const [key, P] of Object.entries(pts)) {
      if (P.length < 15) continue
      const [hand, type] = key.split('|') as ['L' | 'R', string]
      const n = P.length
      const mx = P.reduce((s, p) => s + p.hb, 0) / n, my = P.reduce((s, p) => s + p.ivb, 0) / n
      let sxx = 0, syy = 0, sxy = 0
      for (const p of P) { sxx += (p.hb - mx) ** 2; syy += (p.ivb - my) ** 2; sxy += (p.hb - mx) * (p.ivb - my) }
      sxx /= n; syy /= n; sxy /= n
      const tr = sxx + syy, d = Math.sqrt(Math.max(tr * tr / 4 - (sxx * syy - sxy * sxy), 0))
      const l1 = tr / 2 + d, l2 = tr / 2 - d
      const ang = Math.abs(sxy) > 1e-9 ? (Math.atan2(l1 - sxx, sxy) * 180) / Math.PI : sxx >= syy ? 0 : 90
      const sorted = (k: 'velo' | 'ivb' | 'hb') => P.map(p => (k === 'hb' ? Math.abs(p.hb) : p[k])).sort((a, b) => a - b)
      const pool: ShapePool = {
        range: { n, mx: +mx.toFixed(2), my: +my.toFixed(2), a: +Math.sqrt(l1).toFixed(2), b: +Math.sqrt(Math.max(l2, 0)).toFixed(2), ang: +ang.toFixed(1) },
        velo: sorted('velo'), ivb: sorted('ivb'), hb: sorted('hb'),
      }
      hands[hand][type] = pool
    }
    const body: LeagueShape = { season, minPitches: MIN_PITCHES, hands }
    return publicJson(body, 86400)
  } catch (e) {
    console.error('[pitch-shape-league] fetch error:', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'fetch failed' }, { status: 500 })
  }
}
