// The browser blend must reproduce the stored xSit+ v2 (pipeline/export_v2.py) with the fitted weights and M. Runs against the local dry-run output when it exists.
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { blend, percentile } from './blend'

const path = join(process.cwd(), 'pipeline/out/tables_v2.json')
type T = { teams: Record<string, unknown>[]; players: Record<string, unknown>[]; meta: Record<string, unknown>[] }

describe('xSit+ v2 blend', () => {
  it('percentile counts the share at or below', () => {
    expect(percentile([1, 2, 3, 4], 2)).toBe(50)
    expect(percentile([], 2)).toBeNull()
  })
  it.skipIf(!existsSync(path))('matches the pipeline for hitters and clubs (within 0.3 on the 100 scale)', () => {
    const j = JSON.parse(readFileSync(path, 'utf8')) as T
    const meta = j.meta.find(m => m.season === 2026)!
    const stab = meta.stability as Record<string, { M: number | null; league_mean: number }>
    const weights = meta.weights as Record<string, number>
    const ps = j.players.filter(p => p.season === 2026)
    const rows = ps.map(p => ({ key: String(p.mlbam_id), pillars: p.pillars as Record<string, [number | null, number]>, inPool: (p.pa_rob as number) >= (meta.pool_pa as number) }))
    const got = blend(rows, weights, stab, { shrink: true, mMult: 1, parkActual: false })
    let worst = 0
    for (const p of ps) if (p.xsit_plus_v2 != null) worst = Math.max(worst, Math.abs(got.get(String(p.mlbam_id))! - (p.xsit_plus_v2 as number)))
    expect(worst).toBeLessThan(0.3)
    const ts = j.teams.filter(t => t.season === 2026)
    const tg = blend(ts.map(t => ({ key: String(t.team_abbr), pillars: t.pillars as Record<string, [number | null, number]>, inPool: true })), weights, stab, { shrink: false, mMult: 1, parkActual: false })
    for (const t of ts) expect(Math.abs(tg.get(String(t.team_abbr))! - (t.xsit_plus_v2 as number))).toBeLessThan(0.3)
  })
})
