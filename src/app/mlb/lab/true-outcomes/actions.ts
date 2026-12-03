'use server'

// src/app/mlb/lab/true-outcomes/actions.ts
//
// Reads the minor-league view of the Three True Outcomes Lab on demand (tto_lab_hitters_milb, written by scripts/build_tto_lab_milb.py). The page sends only MLB rows; a level is fetched when it is chosen.
// Sign-up gate like the page. Returns null when the table cannot be read or holds nothing for the level, so the page shows an empty state rather than an invented one. numeric columns are coerced;
// a level x season can hold more than PostgREST's 1,000-row cap, so it is read in pages.

import { createAdminClient } from '@/lib/supabase'
import { isSignedIn } from '@/lib/require-signup'
import { log } from '@/lib/log'
import type { LabRow } from '@/lib/tto-lab/model'

export type MilbLevel = 'aaa' | 'aa' | 'higha' | 'a'
const LEVELS: MilbLevel[] = ['aaa', 'aa', 'higha', 'a']
const PAGE = 1000

export type LevelData = { seasons: number[]; rows: LabRow[] } | null

export async function loadTtoLabLevel(level: string): Promise<LevelData> {
  if (!(await isSignedIn())) return null
  if (!LEVELS.includes(level as MilbLevel)) return null
  const db = createAdminClient()
  const out: Record<string, unknown>[] = []
  for (let off = 0; ; off += PAGE) {
    const { data, error } = await db.from('tto_lab_hitters_milb').select('season,batter_id,name,team,pa,k,bb,hr').eq('level', level).order('season').order('batter_id').range(off, off + PAGE - 1)
    if (error) { log.error('loadTtoLabLevel', 'Supabase error:', error.message); return null }
    const page = (data ?? []) as unknown as Record<string, unknown>[]
    out.push(...page)
    if (page.length < PAGE) break
  }
  // the minors carry no batted-ball tracking or wOBA here: those counts are zero, so every measure built on them comes out null (never zero, never a stand-in)
  const rows: LabRow[] = out.map(r => ({
    season: Number(r.season), batter_id: Number(r.batter_id), name: (r.name as string | null) ?? null, team: (r.team as string | null) ?? null,
    pa: Number(r.pa), k: Number(r.k), bb: Number(r.bb), hr: Number(r.hr), gb: 0, ld: 0, fb: 0, pu: 0,
    n_bbe: 0, barrel: 0, air: 0, pull_air: 0, gb_bbe: 0, woba_num: 0, woba_den: 0, ev_sum: 0, ev_n: 0, hh_n: 0,
  }))
  if (!rows.length) return null
  return { seasons: [...new Set(rows.map(r => r.season))].sort((a, b) => b - a), rows }
}
