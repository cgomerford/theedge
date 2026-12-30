'use server'

// src/app/admin/video-analysis/actions.ts
//
// The pitch finder behind the local video-analysis workspace: find a pitcher, list his recent game dates, list one game's pitches with their measured shape and (when filled) the Savant clip id.
// Reads stored tables only (pitch_events). Local use only: every action refuses to run in a production build, and /admin is already behind the basic-auth proxy. Units: ivb inches (pfx_z*12),
// hb inches arm-side positive (-pfx_x*12 for right-handers, +pfx_x*12 for left-handers), feet and mph as Statcast reports them. numeric comes back as a string: Number() it.
import { createAdminClient } from '@/lib/supabase'
import { log } from '@/lib/log'
import type { ActionResult, PitchContext, PitchRow, PitcherHit } from './types'

const blocked = () => process.env.NODE_ENV === 'production'
const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

export async function searchPitchers(q: string): Promise<ActionResult<PitcherHit[]>> {
  if (blocked()) return { ok: false, error: 'Local use only.' }
  const term = q.trim()
  if (term.length < 2) return { ok: true, data: [] }
  try {
    const res = await fetch(`https://statsapi.mlb.com/api/v1/people/search?names=${encodeURIComponent(term)}&sportIds=1`, { cache: 'no-store', signal: AbortSignal.timeout(10000) })
    if (!res.ok) { log.error('searchPitchers', 'MLB API HTTP', String(res.status)); return { ok: false, error: `MLB search failed (${res.status}).` } }
    const j = (await res.json()) as { people?: { id: number; fullName: string; primaryPosition?: { abbreviation?: string } }[] }
    return { ok: true, data: (j.people ?? []).slice(0, 8).map(p => ({ id: p.id, name: p.fullName, pos: p.primaryPosition?.abbreviation ?? null })) }
  } catch (e) {
    log.error('searchPitchers', 'failed', e instanceof Error ? e.message : String(e))
    return { ok: false, error: 'Search failed.' }
  }
}

export async function recentGames(pitcherId: number): Promise<ActionResult<{ date: string; game_pk: number }[]>> {
  if (blocked()) return { ok: false, error: 'Local use only.' }
  const { data, error } = await createAdminClient().from('pitch_events').select('game_date, game_pk').eq('pitcher_id', Number(pitcherId)).order('game_date', { ascending: false }).limit(1000)
  if (error) { log.error('recentGames', 'Supabase error', error.message); return { ok: false, error: error.message } }
  const seen = new Map<number, string>()
  for (const r of (data ?? []) as unknown as { game_date: string; game_pk: number }[]) if (!seen.has(Number(r.game_pk))) seen.set(Number(r.game_pk), r.game_date)
  return { ok: true, data: [...seen.entries()].slice(0, 10).map(([game_pk, date]) => ({ game_pk, date })) }
}

export async function gamePitches(pitcherId: number, gamePk: number): Promise<ActionResult<PitchRow[]>> {
  if (blocked()) return { ok: false, error: 'Local use only.' }
  const cols = 'game_pk, at_bat_number, pitch_number, inning, batter_id, pitch_type, release_speed, release_spin_rate, pfx_x, pfx_z, release_extension, arm_angle, release_pos_x, release_pos_y, release_pos_z, vx0, vy0, vz0, ax, ay, az, plate_x, plate_z, sz_top, sz_bot, zone, balls, strikes, description, stand, p_throws'
  const q = (c: string) => createAdminClient().from('pitch_events').select(c).eq('pitcher_id', Number(pitcherId)).eq('game_pk', Number(gamePk)).order('at_bat_number').order('pitch_number').limit(400)
  let res = await q(`${cols}, play_id`)
  if (res.error && /play_id/i.test(res.error.message)) res = await q(cols)  // before the watch migration the column does not exist
  if (res.error) { log.error('gamePitches', 'Supabase error', res.error.message); return { ok: false, error: res.error.message } }
  const rows = ((res.data ?? []) as unknown as Record<string, unknown>[]).map((r): PitchRow => {
    const left = r.p_throws === 'L', px = num(r.pfx_x), pz = num(r.pfx_z)
    return {
      game_pk: Number(r.game_pk), at_bat_number: Number(r.at_bat_number), pitch_number: Number(r.pitch_number), inning: num(r.inning), batter_id: num(r.batter_id),
      pitch_type: (r.pitch_type as string) ?? null,
      release_speed: num(r.release_speed), release_spin_rate: num(r.release_spin_rate), ivb: pz == null ? null : Math.round(pz * 120) / 10, hb: px == null ? null : Math.round((left ? px : -px) * 120) / 10,
      extension: num(r.release_extension), arm_angle: num(r.arm_angle),
      release_pos_x: num(r.release_pos_x), release_pos_y: num(r.release_pos_y), release_pos_z: num(r.release_pos_z),
      vx0: num(r.vx0), vy0: num(r.vy0), vz0: num(r.vz0), ax: num(r.ax), ay: num(r.ay), az: num(r.az),
      plate_x: num(r.plate_x), plate_z: num(r.plate_z), sz_top: num(r.sz_top), sz_bot: num(r.sz_bot), zone: num(r.zone),
      balls: num(r.balls), strikes: num(r.strikes), description: (r.description as string) ?? null, stand: (r.stand as string) ?? null, p_throws: (r.p_throws as string) ?? null, play_id: (r.play_id as string) ?? null,
    }
  }).filter(r => r.pitch_type)
  return { ok: true, data: rows }
}

/**
 * Turn what you paste (a Savant clip page link, a bare play id, or a sporty-clips .mp4 link) into the clip's video URL. Only baseballsavant.mlb.com and sporty-clips.mlb.com are ever contacted (nothing
 * else is fetched, so this cannot be pointed at another site). The page is read the way a browser reads it; the video itself is then played by YOUR browser straight from MLB's server (verified in Chrome
 * 2026-11-24: loads from localhost, frames readable). Nothing is downloaded, copied or stored by this app.
 */
export async function resolveClip(input: string): Promise<ActionResult<{ mp4: string; label: string }>> {
  if (blocked()) return { ok: false, error: 'Local use only.' }
  const raw = input.trim()
  if (!raw) return { ok: false, error: 'Paste a Savant link, a play id or a clip link.' }
  const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  let page: string | null = null
  if (GUID.test(raw)) page = `https://baseballsavant.mlb.com/sporty-videos?playId=${raw}`
  else {
    let u: URL
    try { u = new URL(raw) } catch { return { ok: false, error: 'That is not a link or a play id.' } }
    if (u.protocol !== 'https:') return { ok: false, error: 'Use an https link.' }
    if (u.hostname === 'sporty-clips.mlb.com' && /\.mp4$/i.test(u.pathname)) return { ok: true, data: { mp4: u.toString(), label: 'MLB clip' } }
    if (u.hostname === 'baseballsavant.mlb.com' && u.pathname.startsWith('/sporty-videos')) {
      const id = u.searchParams.get('playId')
      if (!id || !GUID.test(id)) return { ok: false, error: 'That Savant link has no play id.' }
      page = `https://baseballsavant.mlb.com/sporty-videos?playId=${id}`
    } else return { ok: false, error: 'Only baseballsavant.mlb.com clip links, play ids and sporty-clips.mlb.com links are accepted.' }
  }
  try {
    const res = await fetch(page, { cache: 'no-store', signal: AbortSignal.timeout(15000) })
    if (!res.ok) { log.error('resolveClip', 'Savant page HTTP', String(res.status)); return { ok: false, error: `Savant returned ${res.status}.` } }
    const html = await res.text()
    const m = html.match(/https:\/\/sporty-clips\.mlb\.com\/[^"'\s<>]+?\.mp4/i)
    if (!m) return { ok: false, error: 'No video found on that Savant page (the clip may have been removed).' }
    return { ok: true, data: { mp4: m[0].replace(/&#x3D;/gi, '=').replace(/&amp;/g, '&'), label: `MLB clip ${page.slice(-8)}` } }
  } catch (e) {
    log.error('resolveClip', 'failed', e instanceof Error ? e.message : String(e))
    return { ok: false, error: 'Could not read the Savant page.' }
  }
}

/**
 * Everything the recording's left-hand panel shows for one pitch type, from stored pitch_events only: his season to date up to the chosen game date (paged past the 1,000-row cap),
 * where this pitch type crossed the plate by batter side (catcher's view, at most 220 dots each side), the share of his pitches in each count that were this type, and the chosen game vs that
 * season for velocity, vertical and horizontal break, extension and usage. A measure with no stored values is null (shown as a dash), never filled in.
 */
export async function pitchContext(pitcherId: number, pitchType: string, gameDate: string, gamePk: number): Promise<ActionResult<PitchContext>> {
  if (blocked()) return { ok: false, error: 'Local use only.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(gameDate) || !/^[A-Z0-9]{1,3}$/.test(pitchType)) return { ok: false, error: 'Bad pitch or date.' }
  const season = Number(gameDate.slice(0, 4))
  const cols = 'game_pk, pitch_type, release_speed, pfx_x, pfx_z, release_extension, plate_x, plate_z, sz_top, sz_bot, balls, strikes, stand, p_throws'
  const rows: Record<string, unknown>[] = []
  for (let from = 0; from < 12000; from += 1000) {
    const { data, error } = await createAdminClient().from('pitch_events').select(cols).eq('pitcher_id', Number(pitcherId)).gte('game_date', `${season}-01-01`).lte('game_date', gameDate).order('game_pk').order('at_bat_number').order('pitch_number').range(from, from + 999)
    if (error) { log.error('pitchContext', 'Supabase error', error.message); return { ok: false, error: error.message } }
    rows.push(...((data ?? []) as unknown as Record<string, unknown>[]))
    if ((data ?? []).length < 1000) break
  }
  const all = rows.filter(r => r.pitch_type)
  if (all.length === 0) return { ok: false, error: 'No stored pitches for that season.' }
  const mine = all.filter(r => r.pitch_type === pitchType)
  const mean = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }
  const ivb = (r: Record<string, unknown>) => { const z = num(r.pfx_z); return z == null ? null : z * 12 }
  const hb = (r: Record<string, unknown>) => { const x = num(r.pfx_x); return x == null ? null : (r.p_throws === 'L' ? x : -x) * 12 }
  const thin = (r: Record<string, unknown>) => ({ x: Math.round(Number(r.plate_x) * 100) / 100, z: Math.round(Number(r.plate_z) * 100) / 100 })
  const dots = (side: 'L' | 'R') => { const a = mine.filter(r => r.stand === side && num(r.plate_x) != null && num(r.plate_z) != null); const k = Math.max(1, Math.ceil(a.length / 220)); return { dots: a.filter((_, i) => i % k === 0).map(thin), n: a.length } }
  const l = dots('L'), r = dots('R')
  const counts: PitchContext['counts'] = []
  for (let b = 0; b <= 3; b++) for (let s = 0; s <= 2; s++) {
    const inCount = all.filter(x => num(x.balls) === b && num(x.strikes) === s)
    counts.push({ balls: b, strikes: s, n: inCount.length, pct: inCount.length >= 20 ? inCount.filter(x => x.pitch_type === pitchType).length / inCount.length : null })
  }
  const g = mine.filter(x => Number(x.game_pk) === Number(gamePk)), gAll = all.filter(x => Number(x.game_pk) === Number(gamePk))
  const row = (label: string, f: (x: Record<string, unknown>) => number | null, unit: string, dp: number) => ({ label, game: g.length >= 5 ? mean(g.map(f)) : null, season: mine.length >= 20 ? mean(mine.map(f)) : null, unit, dp })
  const game = g.length === 0 ? null : {
    nGame: g.length,
    rows: [row('Velocity', x => num(x.release_speed), ' mph', 1), row('Vertical break', ivb, ' in', 1), row('Horizontal break', hb, ' in', 1), row('Extension', x => num(x.release_extension), ' ft', 2),
      { label: 'Usage', game: gAll.length >= 15 ? g.length / gAll.length * 100 : null, season: all.length >= 100 ? mine.length / all.length * 100 : null, unit: '%', dp: 0 }],
  }
  const zs = mine.map(x => [num(x.sz_top), num(x.sz_bot)] as const)
  return { ok: true, data: { pitchType, season, date: gameDate, nType: mine.length, nAll: all.length, loc: { L: l.dots, R: r.dots }, nHand: { L: l.n, R: r.n },
    sz: { top: mean(zs.map(z => z[0])) ?? 3.4, bot: mean(zs.map(z => z[1])) ?? 1.6 }, counts, game } }
}
