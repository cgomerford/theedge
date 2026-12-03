// src/lib/spray-lab/data.ts
//
// Server-only readers for the Spray Lab (/mlb/lab/spray). They read the three tables written by scripts/build_mlb_batted_balls.py (mlb_batted_balls) and scripts/build_sxwoba.py
// (mlb_sxwoba_model, mlb_hitter_spray_season); nothing here fetches Savant. Every reader returns null (or []) on a Supabase error with a prefixed log and never a made-up figure.
//
// Two rules are enforced HERE, on the server, so the numbers never reach the browser when they should not:
//   1. Until the newest model row is published, sxwoba, spray_gap, wall_scraper_gain and net_pull_value are withheld: the page shows what happened and what Statcast says, nothing of ours. A model that
//      did not beat xwOBA can be published only as 'experimental' (scripts/build_sxwoba.py --publish --experimental), and the page then labels it and shows the test.
//   2. The wall-scraper and grounder fields are Pro. For a free reader those columns are not even selected.
// numeric columns come back from PostgREST as strings, so every figure is coerced with Number(); a null stays null (never 0).

import { createAdminClient } from '@/lib/supabase'
import { log } from '@/lib/log'
import type { HexRow, HexFilter, HexStand } from './hex'

export type SprayFlag = 'ok' | 'small_bbe' | 'few_pull_fly_line'

export type SprayRow = {
  season: number; batterId: number; name: string | null; team: string | null; bbe: number; flag: SprayFlag
  woba: number | null; xwoba: number | null
  /** withheld (null) until the model is published */
  sxwoba: number | null; gap: number | null
  pullFlyLineRate: number | null; nPullFlyLine: number | null; ev90: number | null; powerGroup: number | null
  /** Pro only: absent for a free reader */
  pro?: { wallScraperRate: number | null; nWallScraper: number | null; wallScraperGain: number | null; grounderTax: number | null; nPulledGb: number | null; netPull: number | null }
}

export type ModelState = {
  /** passed = beat xwOBA and published; experimental = published although it did NOT beat xwOBA (the page says so); notpassed = withheld; notrun = no model row */
  status: 'passed' | 'experimental' | 'notpassed' | 'notrun'
  version?: string; trainSeasons?: number[]; testSeason?: number; nHitters?: number | null
  rSx?: number | null; rX?: number | null; rmseSx?: number | null; rmseX?: number | null; rControl?: number | null; ci?: [number, number] | null
}

export type SprayData = { rows: SprayRow[]; seasons: number[]; model: ModelState }

const num = (v: unknown): number | null => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)
const BASE = 'season,batter_id,name,team,bbe,sample_flag,woba,xwoba,sxwoba,spray_gap,pull_fly_line_rate,n_pull_fly_line,ev90,power_tier'
const PRO = 'wall_scraper_rate,n_wall_scraper,wall_scraper_gain,grounder_tax,n_pulled_gb,net_pull_value'
const MIN_SHOWN = 150
const FIRST = 2023

export async function loadModelState(): Promise<ModelState | null> {
  const db = createAdminClient()
  const { data, error } = await db.from('mlb_sxwoba_model').select('version,train_seasons,test_season,n_hitters,r_sxwoba_next,r_xwoba_next,rmse_sxwoba,rmse_xwoba,beats_xwoba,published,params,created_at').order('created_at', { ascending: false }).limit(1)
  if (error) { log.error('loadModelState', 'Supabase error:', error.message); return null }
  const r = (data ?? [])[0] as Record<string, unknown> | undefined
  if (!r) return { status: 'notrun' }
  const ci = (r.params as { r_diff_ci90?: number[]; control_r?: number } | null)?.r_diff_ci90
  return {
    status: r.published === true ? (r.beats_xwoba === true ? 'passed' : 'experimental') : 'notpassed',
    version: String(r.version), trainSeasons: (r.train_seasons as number[] | null)?.map(Number), testSeason: num(r.test_season) ?? undefined, nHitters: num(r.n_hitters),
    rSx: num(r.r_sxwoba_next), rX: num(r.r_xwoba_next), rmseSx: num(r.rmse_sxwoba), rmseX: num(r.rmse_xwoba), rControl: num((r.params as { control_r?: number } | null)?.control_r),
    ci: ci && ci.length === 2 ? [Number(ci[0]), Number(ci[1])] : null,
  }
}

/** Every hitter-season with 150+ balls in play, newest season first. null on a read error; rows is [] when the table is empty. */
export async function loadSprayData(isPro: boolean): Promise<SprayData | null> {
  const model = await loadModelState()
  if (!model) return null
  const db = createAdminClient()
  const now = new Date().getFullYear()
  const years = Array.from({ length: now - FIRST + 1 }, (_, i) => now - i)
  // one request per season: a season holds about 400 hitters with 150+ balls, under PostgREST's 1,000-row cap
  const got = await Promise.all(years.map(y => db.from('mlb_hitter_spray_season').select(isPro ? `${BASE},${PRO}` : BASE).eq('season', y).gte('bbe', MIN_SHOWN).limit(1000)))
  const bad = got.find(g => g.error)
  if (bad?.error) { log.error('loadSprayData', 'Supabase error:', bad.error.message); return null }
  const open = model.status === 'passed' || model.status === 'experimental'
  const rows: SprayRow[] = got.flatMap(g => ((g.data ?? []) as unknown as Record<string, unknown>[]).map(r => {
    const row: SprayRow = {
      season: Number(r.season), batterId: Number(r.batter_id), name: (r.name as string | null) ?? null, team: (r.team as string | null) ?? null, bbe: Number(r.bbe), flag: r.sample_flag as SprayFlag,
      woba: num(r.woba), xwoba: num(r.xwoba), sxwoba: open ? num(r.sxwoba) : null, gap: open ? num(r.spray_gap) : null,
      pullFlyLineRate: num(r.pull_fly_line_rate), nPullFlyLine: num(r.n_pull_fly_line), ev90: num(r.ev90), powerGroup: num(r.power_tier),
    }
    if (isPro) row.pro = { wallScraperRate: num(r.wall_scraper_rate), nWallScraper: num(r.n_wall_scraper), wallScraperGain: open ? num(r.wall_scraper_gain) : null, grounderTax: num(r.grounder_tax), nPulledGb: num(r.n_pulled_gb), netPull: open ? num(r.net_pull_value) : null }
    return row
  }))
  return { rows, seasons: [...new Set(rows.map(r => r.season))].sort((a, b) => b - a), model }
}

export type SprayBall = { x: number; y: number; angle: number; type: string; ev: number; la: number; event: string | null; woba: number; stand: string }

/** One hitter's balls in play for one season (Pro, called from the API route only): about 400-700 rows, under the 1,000-row cap. */
export async function loadSprayBalls(batterId: number, season: number): Promise<SprayBall[] | null> {
  const db = createAdminClient()
  const { data, error } = await db.from('mlb_batted_balls').select('hc_x,hc_y,spray_angle_pull,bb_type,launch_speed,launch_angle,events,woba_value,stand').eq('batter_id', batterId).eq('season', season).order('game_date').limit(1000)
  if (error) { log.error('loadSprayBalls', 'Supabase error:', error.message); return null }
  return ((data ?? []) as unknown as Record<string, unknown>[]).map(r => ({ x: Number(r.hc_x), y: Number(r.hc_y), angle: Number(r.spray_angle_pull), type: String(r.bb_type), ev: Number(r.launch_speed), la: Number(r.launch_angle), event: (r.events as string | null) ?? null, woba: Number(r.woba_value), stand: String(r.stand) }))
}

/** The stadium surface: every hexagon of mlb_spray_hex for the four seasons together (season 0), about 4,500 rows read in pages (PostgREST returns at most 1,000 a request). null on a read error; [] when empty. */
export async function loadSprayHex(): Promise<HexRow[] | null> {
  const db = createAdminClient()
  const out: HexRow[] = []
  for (let off = 0; ; off += 1000) {
    const { data, error } = await db.from('mlb_spray_hex').select('filter,stand,cx_ft,cy_ft,n,n_x,sum_woba,sum_xwoba,n_hr').eq('season', 0).order('filter').order('stand').order('q').order('r').range(off, off + 999)
    if (error) { log.error('loadSprayHex', 'Supabase error:', error.message); return null }
    const page = (data ?? []) as unknown as Record<string, unknown>[]
    for (const r of page) out.push({ f: r.filter as HexFilter, s: r.stand as HexStand, cx: Number(r.cx_ft), cy: Number(r.cy_ft), n: Number(r.n), nx: Number(r.n_x), sw: Number(r.sum_woba), sx: Number(r.sum_xwoba), hr: Number(r.n_hr) })
    if (page.length < 1000) break
  }
  return out
}
