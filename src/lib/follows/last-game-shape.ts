// src/lib/follows/last-game-shape.ts
//
// "Last game vs season" for a followed pitcher, read from tables we already store (no live Savant or MLB calls): his latest game's pitches from pitch_events, against his own season shape in
// pitch_shape_pitcher (velocity, induced vertical break, horizontal break, arm angle per pitch type) and pitch_shape_monthly (extension). Description only: it says what moved and by how much, with
// the pitch counts behind it; a pitch type with fewer than MIN_GAME pitches in the game is shown as thin and never flagged. Units: mph, inches (ivb = pfx_z*12; hb arm-side positive: -pfx_x*12 for
// right-handers, +pfx_x*12 for left-handers, the same conversion as scripts/build_pitch_shape_pitcher.py), degrees. numeric comes back as a string: Number() everything.
// The season baseline is regular season only; the last game can be a postseason game. A pitch links to Savant's clip page only when pitch_events.play_id is filled (scripts/backfill_play_ids.py); if
// the column does not exist yet the query is retried without it and playId is null, so the page never breaks before the migration.
import { createAdminClient } from '@/lib/supabase'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { withStaleWhileRevalidate } from '@/lib/savant-cache'
import { log } from '@/lib/log'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { FLAG, MIN_GAME } from './shape-story'

/** One slow pitcher must never cost the others their result, so each has his own limit. His query keeps running and fills the cache for the next load. */
const EACH_MS = 4000

export type Pair = { game: number | null; season: number | null; delta: number | null; flagged: boolean }
export type ShapeRow = { pitchType: string; name: string; nGame: number; nSeason: number; thin: boolean; usage: Pair; velo: Pair; ivb: Pair; hb: Pair; slot: Pair }
/** playId: Savant's per-pitch video id (pitch_events.play_id), null until the backfill has run for that game */
export type MovedPitch = { pitchType: string; name: string; inning: number | null; velo: number; delta: number; playId: string | null }
export type LastGameShape = { pitcherId: number; name: string; gameDate: string; pitches: number; rows: ShapeRow[]; extension: Pair | null; moved: MovedPitch[] }

const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const r1 = (n: number | null) => (n == null ? null : Math.round(n * 10) / 10)
const pair = (game: number | null, season: number | null, flagAt: number, thin: boolean): Pair => {
  const delta = game != null && season != null ? r1(game - season) : null
  return { game: r1(game), season: r1(season), delta, flagged: !thin && delta != null && Math.abs(delta) >= flagAt }
}

type EventRow = { play_id?: string | null; pitch_type: string | null; release_speed: unknown; pfx_x: unknown; pfx_z: unknown; arm_angle: unknown; release_extension: unknown; inning: unknown; p_throws: string | null }
type SeasonRow = { pitch_type: string; n_pitches: unknown; velo: unknown; ivb: unknown; hb: unknown; slot: unknown }

async function one(pitcherId: number, name: string, season: number): Promise<LastGameShape | null> {
  // "No pitches on file" is an answer worth remembering (that lookup is the slow one: 21s for a Triple-A pitcher), so it is stored as { shape: null }. A database error throws and is never stored.
  const hit = await withStaleWhileRevalidate(
    `me:last-shape:v2:${pitcherId}:${season}`,
    30 * 60,
    24 * 60 * 60,
    async () => ({ shape: await oneUncached(pitcherId, name, season) }),
  )
  return hit.shape
}

async function oneUncached(pitcherId: number, name: string, season: number): Promise<LastGameShape | null> {
  const supa = createAdminClient()
  const latest = await supa.from('pitch_events').select('game_pk, game_date').eq('pitcher_id', pitcherId).gte('game_date', `${season}-01-01`).order('game_date', { ascending: false }).limit(1)
  if (latest.error) throw new Error(`pitch_events: ${latest.error.message}`)
  const g = (latest.data ?? [])[0] as { game_pk: number; game_date: string } | undefined
  if (!g) return null
  const evCols = 'pitch_type, release_speed, pfx_x, pfx_z, arm_angle, release_extension, inning, p_throws'
  const evQuery = (cols: string) => supa.from('pitch_events').select(cols).eq('pitcher_id', pitcherId).eq('game_pk', g.game_pk).limit(400)
  // pitch_events is still only on the VM Postgres (not in Cloud SQL yet); the two season baselines read from Cloud SQL.
  const pool = getGcpSqlPool()
  const cloud = async (sql: string): Promise<{ data: unknown[]; error: { message: string } | null }> => {
    if (!pool) return { data: [], error: { message: 'Cloud SQL not configured' } }
    try { return { data: (await pool.query(sql, [pitcherId, season])).rows, error: null } } catch (e) { return { data: [], error: { message: (e as Error).message } } }
  }
  let [ev, ss, mo] = await Promise.all([
    evQuery(`${evCols}, play_id`),
    cloud('SELECT pitch_type, n_pitches, velo, ivb, hb, slot FROM pitch_shape_pitcher WHERE pitcher_id = $1 AND season = $2 LIMIT 50'),
    cloud('SELECT release_extension, n_pitches FROM pitch_shape_monthly WHERE pitcher_id = $1 AND season = $2 LIMIT 400'),
  ])
  // play_id exists only after the watch migration: on a missing column, read the same rows without it
  if (ev.error && /play_id/i.test(ev.error.message)) ev = await evQuery(evCols)
  for (const r of [ev, ss, mo]) if (r.error) throw new Error(r.error.message)
  const rows = ((ev.data ?? []) as unknown as EventRow[]).filter(r => r.pitch_type && num(r.release_speed) != null)
  const base = new Map(((ss.data ?? []) as unknown as SeasonRow[]).map(r => [r.pitch_type, r]))
  if (rows.length === 0 || base.size === 0) return null
  const seasonTotal = [...base.values()].reduce((a, r) => a + (num(r.n_pitches) ?? 0), 0)
  const types = Array.from(new Set(rows.map(r => r.pitch_type as string))).filter(t => base.has(t))
  const out: ShapeRow[] = types.map(t => {
    const mine = rows.filter(r => r.pitch_type === t), b = base.get(t)!
    const left = mine[0]?.p_throws === 'L'
    const thin = mine.length < MIN_GAME
    const hb = mine.map(r => num(r.pfx_x)).filter((x): x is number => x != null).map(x => (left ? x : -x) * 12)
    const nSeason = num(b.n_pitches) ?? 0
    return {
      pitchType: t, name: PITCH_NAMES[t] ?? t, nGame: mine.length, nSeason, thin,
      usage: pair((mine.length / rows.length) * 100, seasonTotal ? (nSeason / seasonTotal) * 100 : null, FLAG.usage, thin),
      velo: pair(mean(mine.map(r => num(r.release_speed)).filter((x): x is number => x != null)), num(b.velo), FLAG.velo, thin),
      ivb: pair(mean(mine.map(r => num(r.pfx_z)).filter((x): x is number => x != null).map(x => x * 12)), num(b.ivb), FLAG.ivb, thin),
      hb: pair(mean(hb), num(b.hb), FLAG.hb, thin),
      slot: pair(mean(mine.map(r => num(r.arm_angle)).filter((x): x is number => x != null)), num(b.slot), FLAG.slot, thin),
    }
  }).sort((a, b) => b.nGame - a.nGame)
  if (out.length === 0) return null
  const moWeights = ((mo.data ?? []) as unknown as { release_extension: unknown; n_pitches: unknown }[]).filter(m => num(m.release_extension) != null && num(m.n_pitches))
  const nExt = moWeights.reduce((a, m) => a + Number(m.n_pitches), 0)
  const seasonExt = nExt ? moWeights.reduce((a, m) => a + Number(m.release_extension) * Number(m.n_pitches), 0) / nExt : null
  const gameExt = mean(rows.map(r => num(r.release_extension)).filter((x): x is number => x != null))
  const extension = gameExt != null && seasonExt != null ? pair(gameExt, seasonExt, 0.3, false) : null
  const moved: MovedPitch[] = rows.map(r => ({ r, b: base.get(r.pitch_type as string), v: num(r.release_speed) as number }))
    .filter(x => x.b && num(x.b.velo) != null && types.includes(x.r.pitch_type as string) && (out.find(o => o.pitchType === x.r.pitch_type)?.thin === false))
    .map(x => ({ pitchType: x.r.pitch_type as string, name: PITCH_NAMES[x.r.pitch_type as string] ?? (x.r.pitch_type as string), inning: num(x.r.inning), velo: Math.round(x.v * 10) / 10, delta: Math.round((x.v - (num(x.b!.velo) as number)) * 10) / 10, playId: x.r.play_id ?? null }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 3)
  return { pitcherId, name, gameDate: g.game_date, pitches: rows.length, rows: out, extension, moved }
}

export async function getLastGameShape(pitchers: { id: number; name: string }[], season: number): Promise<LastGameShape[]> {
  const res = await Promise.all(pitchers.slice(0, 6).map(p => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<null>(done => { timer = setTimeout(() => { log.error('getLastGameShape', `no answer in ${EACH_MS}ms for pitcher ${p.id}`); done(null) }, EACH_MS) })
    return Promise.race([one(p.id, p.name, season).catch(e => { log.error('getLastGameShape', 'failed', String(e)); return null }), late]).finally(() => clearTimeout(timer))
  }))
  return res.filter((x): x is LastGameShape => x != null)
}
