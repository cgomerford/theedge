// src/lib/mlb-test/league.ts
//
// League baselines for The MLB test: the average hitter's line at each minor-league level and season, so a player's line can be read as "X% better or worse than the average hitter at that
// level". Source: MLB Stats API /api/v1/teams/stats?stats=season&group=hitting&season=Y&sportIds=S[&leagueIds=123]&gameType=R (curl-verified 2026-11-14: 30 clubs per level, ~20 KB; the Florida State
// League is leagueIds=123 inside sport 14). The clubs' totals are summed, so the baseline is every plate appearance at the level. Read through the sanctioned render-path wrapper (mlb(), cached a day,
// null on failure): one tiny call per level-season, and a level-season with no answer simply has no baseline (the page then shows no relative figure for it, never a guess).
// Batting totals are used for pitchers too: the league's line against pitchers is the same plate appearances.

import { mlb } from '@/lib/mlb-cockpit.server-fetch-allowed'

export type LeagueLine = { pa: number; obp: number; slg: number; ops: number; kPct: number; bbPct: number; avg: number; iso: number }
const SPORT: Record<string, { sport: number; league?: number }> = { aaa: { sport: 11 }, aa: { sport: 12 }, higha: { sport: 13 }, a: { sport: 14 }, fsl: { sport: 14, league: 123 } }

type Teams = { stats?: { splits?: { stat: Record<string, string | number | undefined> }[] }[] }

async function one(level: string, season: number): Promise<LeagueLine | null> {
  const s = SPORT[level]
  if (!s) return null
  const d = await mlb<Teams>(`/teams/stats?stats=season&group=hitting&season=${season}&sportIds=${s.sport}${s.league ? `&leagueIds=${s.league}` : ''}&gameType=R`, 86400)
  const sp = d?.stats?.[0]?.splits ?? []
  if (!sp.length) return null
  const t = (k: string) => sp.reduce((a, x) => a + (Number(x.stat[k]) || 0), 0)
  const pa = t('plateAppearances'), ab = t('atBats'), h = t('hits'), bb = t('baseOnBalls'), hbp = t('hitByPitch'), sf = t('sacFlies'), tb = t('totalBases'), k = t('strikeOuts')
  const den = ab + bb + hbp + sf
  if (!pa || !ab || !den) return null
  const obp = (h + bb + hbp) / den, slg = tb / ab
  const avg = h / ab
  return { pa, obp, slg, ops: obp + slg, kPct: k / pa, bbPct: bb / pa, avg, iso: slg - avg }
}

/** Baselines for the level-seasons in view, keyed "level|season". A missing answer is absent from the map. */
export async function leagueLines(pairs: { level: string; season: number }[]): Promise<Map<string, LeagueLine>> {
  const uniq = [...new Map(pairs.map(p => [`${p.level}|${p.season}`, p])).values()]
  const out = new Map<string, LeagueLine>()
  await Promise.all(uniq.map(async p => { const l = await one(p.level, p.season); if (l) out.set(`${p.level}|${p.season}`, l) }))
  return out
}
