// src/app/api/admin/biomechanics/route.ts
//
// Admin-only lookup for the "Biomechanics lookup" mockup (mockups/biomechanics-lookup.html).
// Paste a Baseball Savant player URL -> we pull that player's measured movement numbers and rank them against the league.
//
// DELIBERATE EXCEPTION to "precompute is the architecture" (CLAUDE.md §3), like the stacked-filter search: this runs on demand from an
// admin-only route, never during page render, with cache: 'no-store' and a small in-memory cache. If this becomes a public page it must
// move to cron -> Python -> Supabase. Writes no tables, so there is no table owner.
//
// Every field name below was read from a live Savant CSV on 2026-12-03 (not from docs):
//   bat-tracking             id,name,swings_competitive,avg_bat_speed,hard_swing_rate,blast_per_swing,swing_length,whiff_per_swing …
//   bat-tracking/swing-path  id,name,side,avg_bat_speed,swing_tilt,attack_angle,attack_direction,ideal_attack_angle_rate,
//                            avg_intercept_y_vs_plate,avg_batter_y_position,competitive_swings …
//   pitcher-arm-angles       pitcher,pitcher_name,pitch_hand,n_pitches,ball_angle,relative_release_ball_x,release_ball_z,
//                            relative_shoulder_x,shoulder_z
//   statcast_search/csv      per pitch: release_speed, release_pos_x/z, release_extension, release_spin_rate, spin_axis, arm_angle, pitch_type
// Nothing is estimated: a number Savant does not publish for this player comes back as null and the page shows an empty state.

import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/admin-auth'
import { log } from '@/lib/log'

export const dynamic = 'force-dynamic'

const SAVANT = 'https://baseballsavant.mlb.com'
const MIN_BAT = 100 // swings needed to be ranked
const MIN_PITCH = 100 // pitches needed to be ranked
const TTL_MS = 6 * 60 * 60 * 1000

type Row = Record<string, string>
const cache = new Map<string, { at: number; value: unknown }>()

/** Small CSV reader (quoted fields, BOM stripped — a BOM silently corrupts the first header). */
function parseCsv(text: string): Row[] {
  const src = text.replace(/^﻿/, '')
  const rows: string[][] = []
  let cur: string[] = [], f = '', q = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (q) {
      if (c === '"') { if (src[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c
    } else if (c === '"') q = true
    else if (c === ',') { cur.push(f); f = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; cur.push(f); f = ''; if (cur.length > 1 || cur[0] !== '') rows.push(cur); cur = [] }
    else f += c
  }
  if (f !== '' || cur.length) { cur.push(f); rows.push(cur) }
  const head = rows.shift() ?? []
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])))
}

async function csv(fn: string, url: string): Promise<Row[] | null> {
  const key = url
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as Row[]
  try {
    const res = await fetch(url, { cache: 'no-store', headers: { 'user-agent': 'Mozilla/5.0 (compatible; x9lab)' } })
    if (!res.ok) { log.error(fn, `Savant HTTP ${res.status}`, url); return null }
    const text = await res.text()
    // Savant labels some exports 'application/download', so judge by the body: a CSV starts with a quoted header, a block page starts with '<'
    if (text.replace(/^\uFEFF/, '').trimStart().startsWith('<')) { log.error(fn, 'Savant returned a web page, not a CSV', url); return null }
    const rows = parseCsv(text)
    cache.set(key, { at: Date.now(), value: rows })
    return rows
  } catch (e) {
    log.error(fn, 'Savant fetch failed', (e as Error).message)
    return null
  }
}

const num = (v: string | undefined): number | null => {
  if (v === undefined || v === '' || v === 'null') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/** Savant player URL, a bare id, or a ?playerId= link -> the MLBAM id. */
function parsePlayerId(input: string): number | null {
  const s = input.trim()
  if (/^\d{4,7}$/.test(s)) return Number(s)
  try {
    const u = new URL(s)
    if (!/(^|\.)mlb\.com$/.test(u.hostname)) return null
    const q = u.searchParams.get('playerId') ?? u.searchParams.get('player_id') ?? u.searchParams.get('player')
    if (q && /^\d{4,7}$/.test(q)) return Number(q)
    const m = u.pathname.match(/(\d{4,7})\/?$/)
    return m ? Number(m[1]) : null
  } catch { return null }
}

/** Where a value sits among the league's ranked players: rank 1 = highest value. Descriptive, not good/bad. */
function rankOf(rows: Row[], idKey: string, col: string, id: number) {
  const vals = rows.map(r => ({ id: Number(r[idKey]), v: num(r[col]) })).filter((x): x is { id: number; v: number } => x.v !== null)
  const me = vals.find(x => x.id === id)
  if (!me) return null
  const sorted = vals.map(x => x.v).sort((a, b) => b - a)
  const rank = sorted.findIndex(v => v <= me.v) + 1
  return { value: me.v, rank, of: sorted.length, min: sorted[sorted.length - 1], max: sorted[0], median: sorted[Math.floor(sorted.length / 2)] }
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Admin only' }, { status: 401 })
  const sp = req.nextUrl.searchParams
  const id = parsePlayerId(sp.get('url') ?? '')
  if (!id) return NextResponse.json({ error: 'That does not look like a Baseball Savant player link. Paste the page address, e.g. baseballsavant.mlb.com/savant-player/shohei-ohtani-660271' }, { status: 400 })
  const season = Math.min(Math.max(Number(sp.get('season')) || new Date().getFullYear(), 2023), new Date().getFullYear())

  // who is this? (MLB Stats API, free, no auth)
  let person: { name: string; pos: string; bats: string; throws: string; team: string | null } | null = null
  try {
    const r = await fetch(`https://statsapi.mlb.com/api/v1/people/${id}?hydrate=currentTeam`, { cache: 'no-store' })
    const p = r.ok ? (await r.json()).people?.[0] : null
    if (p) person = { name: p.fullName, pos: p.primaryPosition?.abbreviation ?? '', bats: p.batSide?.code ?? '', throws: p.pitchHand?.code ?? '', team: p.currentTeam?.name ?? null }
    else log.error('biomechanics', 'MLB Stats API has no such player', String(id))
  } catch (e) { log.error('biomechanics', 'people lookup failed', (e as Error).message) }
  if (!person) return NextResponse.json({ error: `No MLB player found for id ${id}.` }, { status: 404 })

  const gt = 'gameType=R'
  const [bat, path, arm] = await Promise.all([
    csv('biomechanics', `${SAVANT}/leaderboard/bat-tracking?${gt}&minSwings=${MIN_BAT}&seasonStart=${season}&seasonEnd=${season}&type=batter&csv=true`),
    csv('biomechanics', `${SAVANT}/leaderboard/bat-tracking/swing-path-attack-angle?gameType=Regular&minSwings=${MIN_BAT}&seasonStart=${season}&seasonEnd=${season}&type=batter&csv=true`),
    csv('biomechanics', `${SAVANT}/leaderboard/pitcher-arm-angles?dateStart=${season}-02-01&dateEnd=${season}-12-01&${gt}&min=${MIN_PITCH}&minGroupPitches=1&perspective=back&season=${season}&size=small&csv=true`),
  ])

  // batter
  const batRow = bat?.find(r => Number(r.id) === id)
  const pathRow = path?.find(r => Number(r.id) === id)
  const batter = batRow || pathRow ? {
    swings: num(batRow?.swings_competitive) ?? num(pathRow?.competitive_swings),
    side: pathRow?.side ?? null,
    metrics: {
      batSpeed: bat ? rankOf(bat, 'id', 'avg_bat_speed', id) : null,
      swingLength: bat ? rankOf(bat, 'id', 'swing_length', id) : null,
      hardSwingRate: bat ? rankOf(bat, 'id', 'hard_swing_rate', id) : null,
      blastPerSwing: bat ? rankOf(bat, 'id', 'blast_per_swing', id) : null,
      swingTilt: path ? rankOf(path, 'id', 'swing_tilt', id) : null,
      attackAngle: path ? rankOf(path, 'id', 'attack_angle', id) : null,
      attackDirection: path ? rankOf(path, 'id', 'attack_direction', id) : null,
      idealAttackAngleRate: path ? rankOf(path, 'id', 'ideal_attack_angle_rate', id) : null,
      interceptYVsPlate: path ? rankOf(path, 'id', 'avg_intercept_y_vs_plate', id) : null,
      batterYPosition: path ? rankOf(path, 'id', 'avg_batter_y_position', id) : null,
    },
  } : null

  // pitcher: arm slot from the leaderboard, release numbers from his own pitches
  const armRow = arm?.find(r => Number(r.pitcher) === id)
  let pitcher: unknown = null
  if (armRow || person.pos === 'P' || person.pos === 'TWP') {
    const pitches = await csv('biomechanics', `${SAVANT}/statcast_search/csv?all=true&hfGT=R%7C&hfSea=${season}%7C&player_type=pitcher&pitchers_lookup%5B%5D=${id}&min_pitches=0&type=details`)
    const by = new Map<string, Row[]>()
    for (const r of pitches ?? []) if (r.pitch_type) by.set(r.pitch_type, [...(by.get(r.pitch_type) ?? []), r])
    const col = (rs: Row[], c: string) => rs.map(r => num(r[c])).filter((x): x is number => x !== null)
    const byPitch = [...by.entries()].map(([type, rs]) => ({
      type, name: rs[0].pitch_name, n: rs.length,
      velo: mean(col(rs, 'release_speed')), spin: mean(col(rs, 'release_spin_rate')), spinAxis: mean(col(rs, 'spin_axis')),
      extension: mean(col(rs, 'release_extension')), releaseX: mean(col(rs, 'release_pos_x')), releaseZ: mean(col(rs, 'release_pos_z')),
      armAngle: mean(col(rs, 'arm_angle')),
    })).sort((a, b) => b.n - a.n)
    const all = [...by.values()].flat()
    const pitchCount = all.length
    pitcher = armRow || pitchCount ? {
      pitches: num(armRow?.n_pitches) ?? pitchCount,
      armAngle: arm ? rankOf(arm, 'pitcher', 'ball_angle', id) : null,
      release: armRow ? { x: num(armRow.relative_release_ball_x), z: num(armRow.release_ball_z), shoulderX: num(armRow.relative_shoulder_x), shoulderZ: num(armRow.shoulder_z) } : null,
      extension: pitchCount ? mean(col(all, 'release_extension')) : null,
      byPitch,
    } : null
  }

  return NextResponse.json({
    id, season, person, batter, pitcher,
    minimums: { swings: MIN_BAT, pitches: MIN_PITCH },
    source: 'Baseball Savant: bat-tracking and swing-path leaderboards, pitcher arm-angle leaderboard, and this player\'s own pitch-level search export (Statcast, regular season)',
  })
}
