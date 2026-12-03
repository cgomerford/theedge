// src/lib/tto-lab/data.ts
//
// Reads tto_lab_hitters (written by scripts/build_tto_lab.py): the Three True Outcomes Lab's one table. Server only. Returns null when the table cannot be read or holds nothing,
// so the page shows an empty state rather than an invented one. numeric columns come back from PostgREST as strings, so every number is coerced; a season has ~600 rows, under the 1,000 cap.

import { createAdminClient } from '@/lib/supabase'
import { log } from '@/lib/log'
import type { LabRow } from './model'

const COLS = 'season,batter_id,name,team,pa,k,bb,hr,gb,ld,fb,pu,n_bbe,barrel,air,pull_air,gb_bbe,woba_num,woba_den,ev_sum,ev_n,hh_n'
const MIN_STORED_PA = 100

const FIRST_SEASON = 2024 // batter_tto starts here

export async function loadTtoLab(): Promise<{ seasons: number[]; rows: LabRow[] } | null> {
  const db = createAdminClient()
  const now = new Date().getFullYear()
  const years = Array.from({ length: now - FIRST_SEASON + 1 }, (_, i) => now - i)
  // one request per season: PostgREST returns at most 1,000 rows a request and a season stored at 100+ PA is about 450
  const got = await Promise.all(years.map(y => db.from('tto_lab_hitters').select(COLS).eq('season', y).gte('pa', MIN_STORED_PA).limit(1000)))
  const bad = got.find(g => g.error)
  if (bad?.error) { log.error('loadTtoLab', 'Supabase error:', bad.error.message); return null }
  const rows = got.flatMap(g => ((g.data ?? []) as unknown as Record<string, unknown>[]).map(r => ({
    season: Number(r.season), batter_id: Number(r.batter_id), name: (r.name as string | null) ?? null, team: (r.team as string | null) ?? null,
    pa: Number(r.pa), k: Number(r.k), bb: Number(r.bb), hr: Number(r.hr), gb: Number(r.gb), ld: Number(r.ld), fb: Number(r.fb), pu: Number(r.pu),
    n_bbe: Number(r.n_bbe), barrel: Number(r.barrel), air: Number(r.air), pull_air: Number(r.pull_air), gb_bbe: Number(r.gb_bbe),
    woba_num: Number(r.woba_num), woba_den: Number(r.woba_den), ev_sum: Number(r.ev_sum), ev_n: Number(r.ev_n), hh_n: Number(r.hh_n),
  })))
  if (!rows.length) return null
  return { seasons: [...new Set(rows.map(r => r.season))].sort((a, b) => b - a), rows }
}
