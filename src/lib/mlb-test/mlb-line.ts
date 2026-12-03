// src/lib/mlb-test/mlb-line.ts
//
// A player's MAJOR-league line, season by season and in total, for the "since the call-up" part of The MLB test. One small MLB Stats API call per page view through the sanctioned render-path
// wrapper (mlb(), cached an hour, 12-second timeout, null on failure): /api/v1/people/{id}/stats?stats=yearByYear&group=hitting|pitching&sportId=1 (curl-verified 2026-11-14).
// A season he changed clubs in has one split per club and a combined split with no team: the combined one is used, so nothing is counted twice.
// Hitters: every rate is recomputed from his counting stats. Pitchers: the API gives the batting line AGAINST him (avg, obp, slg, ops), combined across seasons weighted by batters faced.
// Returns null when the call fails or he has no major-league line: the page then shows nothing for the call-up, never a made-up zero.

import { mlb } from '@/lib/mlb-cockpit.server-fetch-allowed'

export type MlbSeason = { season: number; sample: number; avg: number | null; obp: number | null; slg: number | null; ops: number | null; kPct: number | null; bbPct: number | null; hr: number; ip: number | null }
export type MlbLine = { seasons: MlbSeason[]; total: Omit<MlbSeason, 'season'> }

type Split = { season?: string; team?: { id: number }; stat: Record<string, string | number | undefined> }
const n = (v: unknown): number => { const x = Number(v); return Number.isFinite(x) ? x : 0 }
const f = (v: unknown): number | null => { const x = parseFloat(String(v ?? '')); return Number.isFinite(x) ? x : null }
const ipOf = (v: unknown): number => { const [w, fr] = String(v ?? '0').split('.'); return n(w) + n(fr) / 3 }

export async function loadMlbLine(id: number, role: 'bat' | 'pitch'): Promise<MlbLine | null> {
  const group = role === 'bat' ? 'hitting' : 'pitching'
  const d = await mlb<{ stats?: { splits?: Split[] }[] }>(`/people/${id}/stats?stats=yearByYear&group=${group}&sportId=1`, 3600)
  const splits = d?.stats?.[0]?.splits ?? []
  const by = new Map<string, Split[]>()
  for (const s of splits) if (s.season) by.set(s.season, [...(by.get(s.season) ?? []), s])
  const seasons: MlbSeason[] = []
  for (const [season, sps] of [...by.entries()].sort()) {
    const combined = sps.filter(x => !x.team)
    const use = combined.length ? combined.slice(0, 1) : sps
    const sample = use.reduce((a, x) => a + n(role === 'bat' ? x.stat.plateAppearances : x.stat.battersFaced), 0)
    if (sample <= 0) continue
    if (role === 'bat') {
      const t = (k: string) => use.reduce((a, x) => a + n(x.stat[k]), 0)
      const ab = t('atBats'), h = t('hits'), bb = t('baseOnBalls'), hbp = t('hitByPitch'), sf = t('sacFlies'), tb = t('totalBases'), k = t('strikeOuts')
      const obpDen = ab + bb + hbp + sf
      const obp = obpDen ? (h + bb + hbp) / obpDen : null, slg = ab ? tb / ab : null
      seasons.push({ season: Number(season), sample, avg: ab ? h / ab : null, obp, slg, ops: obp != null && slg != null ? obp + slg : null, kPct: k / sample, bbPct: bb / sample, hr: t('homeRuns'), ip: null })
    } else {
      const w = (k: string) => { const num = use.reduce((a, x) => a + (f(x.stat[k]) ?? 0) * n(x.stat.battersFaced), 0); return num / sample }
      const so = use.reduce((a, x) => a + n(x.stat.strikeOuts), 0), bb = use.reduce((a, x) => a + n(x.stat.baseOnBalls), 0)
      seasons.push({ season: Number(season), sample, avg: w('avg'), obp: w('obp'), slg: w('slg'), ops: w('ops'), kPct: so / sample, bbPct: bb / sample, hr: use.reduce((a, x) => a + n(x.stat.homeRuns), 0), ip: use.reduce((a, x) => a + ipOf(x.stat.inningsPitched), 0) })
    }
  }
  if (!seasons.length) return null
  const sample = seasons.reduce((a, s) => a + s.sample, 0)
  const wm = (k: 'avg' | 'obp' | 'slg' | 'ops' | 'kPct' | 'bbPct') => { const ok = seasons.filter(s => s[k] != null); const den = ok.reduce((a, s) => a + s.sample, 0); return den ? ok.reduce((a, s) => a + (s[k] as number) * s.sample, 0) / den : null }
  // hitters' totals are rates recomputed above per season then combined by plate appearances, which equals the career rate for avg/obp/slg only approximately; the page labels it "in the majors so far"
  return { seasons, total: { sample, avg: wm('avg'), obp: wm('obp'), slg: wm('slg'), ops: wm('ops'), kPct: wm('kPct'), bbPct: wm('bbPct'), hr: seasons.reduce((a, s) => a + s.hr, 0), ip: role === 'pitch' ? seasons.reduce((a, s) => a + (s.ip ?? 0), 0) : null } }
}
