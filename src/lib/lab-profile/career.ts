import 'server-only'
// src/lib/lab-profile/career.ts
//
// Every MLB season of one player, actual beside expected, for the Snapshot, the header of the new Profile tabs and the Career pages.
//   counts (innings, strikeouts, hits, home runs…)   MLB Stats API year by year, the same cached answer the lab layout already asks for
//   xERA, xwOBA, xBA, xSLG, whiff%, barrel%           Savant's season leaderboards stored in Cloud SQL (savant_cache_gcp)
//   the current season                               league_player_season, so this row and the Snapshot can never disagree
// A number not on hand is null and shows as a dash. The career row only holds what can be rebuilt exactly from counts.
import { getStoredPitches } from './data'
import { cache } from 'react'
import { getPlayerPageData, type YearByYearRow } from '@/lib/player-page'
import { LEVELS } from '@/lib/levels'
import { MLB_TEAMS } from '@/lib/teams'
import { log } from '@/lib/log'
import { board, getSeasonProfile, hourly, num } from './data'
import type { Role } from './stats'
import { getHitterWrcPlus } from './wrc-plus'

/**
 * FIP constants worked out here from each season's MLB totals (MLB Stats API team pitching, read 2026-12-22): league ERA - (13 HR + 3 (BB + HBP) - 2 K) / IP.
 * They put FIP on that season's ERA scale. The current season's FIP is stored with its own constant (scripts/sync_league_players.py).
 */
const FIP_C: Record<number, number> = {
  2000: 3.127, 2001: 3.043, 2002: 2.955, 2003: 3.025, 2004: 3.04, 2005: 3.01, 2006: 3.139, 2007: 3.228, 2008: 3.124, 2009: 3.087, 2010: 3.072, 2011: 3.018, 2012: 3.086, 2013: 3.044,
  2014: 3.128, 2015: 3.127, 2016: 3.139, 2017: 3.15, 2018: 3.155, 2019: 3.203, 2020: 3.182, 2021: 3.162, 2022: 3.106, 2023: 3.249, 2024: 3.16, 2025: 3.128, 2026: 3.093,
}
const FIRST_STATCAST = 2015

export type Vals = Record<string, number | null>
export type CareerSeason = { y: number; team: string; short: boolean; v: Vals }
export type Career = { role: Role; seasons: CareerSeason[]; total: Vals | null; minors: string[][] }

type Exp = { xera: number | null; xwoba: number | null; xba: number | null; xslg: number | null; whiff: number | null; brl: number | null; barrels: number | null; bip: number | null }
/** One season's leaderboards cut down to the few numbers used here, kept an hour. */
const expected = (role: Role, y: number) => hourly(`career:${role}:${y}`, async () => {
  const who = role === 'pitching' ? 'pitcher' : 'batter'
  const [custom, contact] = await Promise.all([board(`statcast-full:${who}-custom:${y}`), board(`statcast-full:${who}-statcast:${y}`)])
  const out = new Map<number, Exp>()
  const pc = (v: unknown) => { const n = num(v); return n == null ? null : n / 100 }
  for (const r of custom) out.set(Number(r.player_id), { xera: num(r.xera), xwoba: num(r.xwoba), xba: num(r.xba), xslg: num(r.xslg), whiff: pc(r.whiff_percent), brl: null, barrels: null, bip: null })
  for (const r of contact) { const o = out.get(Number(r.player_id)); if (o) { o.brl = pc(r.brl_percent); o.barrels = num(r.barrels); o.bip = num(r.attempts) } }
  return out
})

const abbr = (id: number | null | undefined) => MLB_TEAMS.find(t => t.id === id)?.abbrev ?? '–'
const div = (a: number | null, b: number | null) => (a == null || !b ? null : a / b)

export const getCareer = cache(async (role: Role, id: number): Promise<Career | null> => {
  const [data, s] = await Promise.all([getPlayerPageData(id), getSeasonProfile(role, id)])
  if (!data) return null
  const rows = role === 'pitching' ? data.yearByYearPitching : data.yearByYearHitting
  const by = new Map<number, YearByYearRow[]>()
  for (const r of rows) { const y = Number(r.season); const a = by.get(y); if (a) a.push(r); else by.set(y, [r]) }
  const years = [...by.keys()].sort((a, b) => b - a)
  const exp = new Map(await Promise.all(years.filter(y => y >= FIRST_STATCAST).map(async y => [y, (await expected(role, y)).get(id)] as const)))
  const raw: Vals[] = []
  const seasons = years.map((y): CareerSeason => {
    const rs = by.get(y)!, clubs = rs.filter(r => r.teamId != null)
    const t = (rs.find(r => r.teamId == null) ?? rs[0]).stat   // a season with two clubs has its own total line
    const n = (k: string) => num(t[k]), e = exp.get(y), now = s?.season === y ? s.stats : null
    const team = [...new Set(clubs.map(c => abbr(c.teamId)))].join(' / ')
    const x: Vals = { xwoba: now?.xwoba ?? e?.xwoba ?? null, brl: now?.brl ?? e?.brl ?? null, barrels: e?.barrels ?? null, bip: e?.bip ?? null }
    if (role === 'pitching') {
      const [ip, part] = String(t.inningsPitched ?? '0.0').split('.'), outs = n('outs') ?? Number(ip) * 3 + Number(part ?? 0)
      const hr = n('homeRuns') ?? 0, bb = n('baseOnBalls') ?? 0, hbp = n('hitBatsmen') ?? 0, k = n('strikeOuts') ?? 0, bf = n('battersFaced')
      const fip = now?.fip ?? (FIP_C[y] != null && outs ? (13 * hr + 3 * (bb + hbp) - 2 * k) / (outs / 3) + FIP_C[y] : null)
      const v: Vals = { ...x, g: n('gamesPlayed'), gs: n('gamesStarted'), w: n('wins'), l: n('losses'), sv: n('saves'), outs, er: n('earnedRuns'), h: n('hits'), so: k, walks: bb, bf, era: outs ? (27 * (n('earnedRuns') ?? 0)) / outs : null, whip: outs ? ((bb + (n('hits') ?? 0)) * 3) / outs : null, k: div(k, bf), bb: div(bb, bf), fip, fipOuts: fip == null ? null : fip * outs, xera: now?.xera ?? e?.xera ?? null, whiff: now?.whiff ?? e?.whiff ?? null }
      raw.push(v)
      return { y, team, short: outs < 60, v }
    }
    const pa = n('plateAppearances'), so = n('strikeOuts'), bb = n('baseOnBalls')
    const v: Vals = { ...x, g: n('gamesPlayed'), pa, ab: n('atBats'), h: n('hits'), tb: n('totalBases'), hbp: n('hitByPitch'), sf: n('sacFlies'), so, walks: bb, hr: n('homeRuns'), rbi: n('rbi'), sb: n('stolenBases'), avg: num(t.avg), obp: num(t.obp), slg: num(t.slg), ops: num(t.ops), k: div(so, pa), bb: div(bb, pa), xba: now?.xba ?? e?.xba ?? null, xslg: now?.xslg ?? e?.xslg ?? null }
    raw.push(v)
    return { y, team, short: (pa ?? 0) < 200, v }
  })
  const sum = (k: string) => (raw.length && raw.every(r => r[k] != null) ? raw.reduce((t, r) => t + r[k]!, 0) : null)
  const brl = div(sum('barrels'), sum('bip'))
  let total: Vals | null = null
  if (role === 'pitching') {
    const outs = sum('outs'), er = sum('er'), f = sum('fipOuts')
    total = { g: sum('g'), gs: sum('gs'), w: sum('w'), l: sum('l'), sv: sum('sv'), outs, era: outs && er != null ? (27 * er) / outs : null, whip: outs ? (((sum('walks') ?? 0) + (sum('h') ?? 0)) * 3) / outs : null, k: div(sum('so'), sum('bf')), bb: div(sum('walks'), sum('bf')), fip: div(f, outs), brl }
  } else {
    const ab = sum('ab'), h = sum('h'), bb = sum('walks'), hbp = sum('hbp'), sf = sum('sf'), pa = sum('pa'), slg = div(sum('tb'), ab)
    const obp = h == null || bb == null || hbp == null || sf == null || ab == null ? null : div(h + bb + hbp, ab + bb + hbp + sf)
    total = { g: sum('g'), pa, hr: sum('hr'), rbi: sum('rbi'), sb: sum('sb'), avg: div(h, ab), obp, slg, ops: obp == null || slg == null ? null : obp + slg, k: div(sum('so'), pa), bb: div(bb, pa), brl }
  }
  const cells = role === 'pitching' ? ['gamesPlayed', 'wins', 'losses', 'era', 'inningsPitched', 'strikeOuts', 'baseOnBalls', 'whip'] : ['gamesPlayed', 'avg', 'obp', 'slg', 'ops', 'homeRuns', 'rbi']
  const at = (k?: string) => LEVELS.findIndex(l => l.key === k)
  const minors = (role === 'pitching' ? data.minorsPitching : data.minorsHitting)
    .filter(r => r.teamId != null && Number(r.stat.gamesPlayed ?? 0) > 0)
    .sort((a, b) => Number(b.season) - Number(a.season) || at(a.level) - at(b.level))
    .map(r => [String(r.season), LEVELS.find(l => l.key === r.level)?.label ?? '', r.team ?? '', ...cells.map(k => (r.stat[k] == null ? '–' : String(r.stat[k])))])
  return { role, seasons, total: seasons.length > 1 ? total : null, minors }
})

/** The top of the new Profile tabs: four big numbers and a three-season line. Null (the plain header) if the season line cannot be read. */
/** MLB home runs per fly ball or pop-up, counted from statcast_pitches, regular season (2026: 5,575 on 42,429 in all 2,429 games; counted 2026-12-22). No season listed here means no xFIP. */
const HR_PER_FB: Record<number, number> = { 2026: 5575 / 42429 }
/** One number in the Overview's top strip: our percentile and the league's middle where we have them. */
export type HeaderStat = { label: string; value: string; pct: number | null; league: string; what: string; group: 0 | 1; todo?: boolean /* not built yet: drawn as a marked gap */ }

/** xFIP is FIP with his home runs swapped for his fly balls and pop-ups at the league's rate. */
async function xfip(id: number, season: number, x: Record<string, number | null>): Promise<{ v: number; fly: number } | null> {
  const rate = HR_PER_FB[season]
  if (rate == null || x.bb == null || x.so == null || x.fip_c == null || !x.outs) return null
  const log = await getStoredPitches('pitching', id)
  if (!log || log.season !== season) return null
  const fly = log.pitches.filter(p => p.desc === 'hit_into_play' && (p.bb === 'fly_ball' || p.bb === 'popup')).length
  return { v: (13 * fly * rate + 3 * (x.bb + (x.hbp ?? 0)) - 2 * x.so) / (x.outs / 3) + x.fip_c, fly }
}

export type Headline = { season: number; big: [string, string][]; overview: HeaderStat[] /* the Overview strip */; years: number[]; rows: { label: string; cells: string[]; league: string }[] }
export async function getHeadline(role: Role, id: number): Promise<Headline | null> {
  try {
    const [s, c] = await Promise.all([getSeasonProfile(role, id), getCareer(role, id)])
    if (!s) return null
    const x = s.stats, f3 = (v: number | null | undefined) => (v == null ? '–' : v.toFixed(3).replace(/^0/, '')), f2 = (v: number | null | undefined) => (v == null ? '–' : v.toFixed(2)), pc = (v: number | null | undefined) => (v == null ? '–' : `${(v * 100).toFixed(1)}%`), int = (v: number | null | undefined) => (v == null ? '–' : String(v))
    const closer = role === 'pitching' && (x.sv ?? 0) >= 10 && !x.gs
    const big: [string, string][] = role === 'pitching'
      ? [['ERA', f2(x.era)], closer ? ['Saves', int(x.sv)] : ['Innings', x.outs == null ? '–' : `${Math.floor(x.outs / 3)}.${x.outs % 3}`], ['Strikeouts', int(x.so)], ['WHIP', f2(x.whip)]]
      : [['AVG', f3(x.avg)], ['Home runs', int(x.hr)], ['RBI', int(x.rbi)], ['OPS', f3(x.ops)]]
    let overview: HeaderStat[] = []
    if (role === 'pitching') {
      const xf = await xfip(id, s.season, x), hr9 = x.outs && x.hr != null ? (27 * x.hr) / x.outs : null
      const stat = (group: 0 | 1, label: string, key: string | null, value: string, f: (v: number) => string, what: string): HeaderStat => {
        const d = key ? s.swarms.find(m => m.key === key) : undefined
        return { group, label, value, pct: key === 'gb' ? null : d?.pct ?? null, league: d ? f(d.median) : '', what }
      }
      overview = [
        stat(0, 'ERA', 'era', f2(x.era), f2, 'Earned runs allowed per nine innings.'),
        stat(0, 'xERA', 'xera', f2(x.xera), f2, 'xwOBA put on the ERA scale (Baseball Savant).'),
        stat(0, 'FIP', 'fip', f2(x.fip), f2, 'Strikeouts, walks, hit batters and home runs only, on the ERA scale.'),
        stat(0, 'xFIP', null, f2(xf?.v), f2, xf ? `FIP with his ${x.hr} home runs swapped for ${xf.fly} fly balls and pop-ups × ${(HR_PER_FB[s.season] * 100).toFixed(1)}%, the MLB rate.` : 'Needs his pitch log and the season’s MLB rate.'),
        stat(1, 'WHIP', 'whip', f2(x.whip), f2, 'Walks and hits allowed per inning.'),
        stat(1, 'K%', 'kPct', pc(x.kPct), v => pc(v), 'Share of batters faced who struck out.'),
        stat(1, 'BB%', 'bbPct', pc(x.bbPct), v => pc(v), 'Share of batters faced who walked.'),
        stat(1, 'K−BB%', 'kbb', pc(x.kbb), v => pc(v), 'Strikeout rate minus walk rate.'),
        stat(1, 'HR/9', null, f2(hr9), f2, 'Home runs allowed per nine innings.'),
        stat(1, 'GB%', 'gb', pc(x.gb), v => pc(v), 'Share of balls in play hit on the ground. Neither end is better.'),
      ]
    }
    if (role === 'hitting') {
      const wrc = await getHitterWrcPlus(id, s.season)
      const stat = (group: 0 | 1, label: string, key: string, f: (v: number | null | undefined) => string, what: string): HeaderStat => {
        const d = s.swarms.find(m => m.key === key)
        return { group, label, value: f(x[key]), pct: d?.pct ?? null, league: d ? f(d.median) : '', what }
      }
      overview = [
        stat(0, 'AVG', 'avg', f3, 'Hits divided by at-bats.'),
        stat(0, 'OBP', 'obp', f3, 'How often he reached base.'),
        stat(0, 'SLG', 'slg', f3, 'Total bases divided by at-bats.'),
        stat(0, 'OPS', 'ops', f3, 'On-base percentage plus slugging.'),
        stat(1, 'wOBA', 'woba', f3, 'Every way of reaching base, each weighted by how many runs it is worth.'),
        stat(1, 'xwOBA', 'xwoba', f3, 'What his contact, strikeouts and walks usually bring (Baseball Savant).'),
        stat(1, 'K%', 'kPct', pc, 'Share of plate appearances that ended in a strikeout.'),
        stat(1, 'BB%', 'bbPct', pc, 'Share of plate appearances that ended in a walk.'),
        stat(1, 'Barrel%', 'brl', pc, 'Share of balls in play hit at the best mix of speed and angle.'),
        {
          group: 1,
          label: 'wRC+',
          value: wrc?.value != null ? String(wrc.value) : '–',
          pct: wrc?.pct ?? null,
          league: wrc?.median != null ? String(wrc.median) : '100',
          what:
            wrc?.value != null
              ? `Park- and league-adjusted run creation (100 = MLB average; ${wrc.value >= 100 ? `${wrc.value - 100}% above` : `${100 - wrc.value}% below`} average). Source: MLB Stats API sabermetrics.`
              : 'Park- and league-adjusted run creation (100 = MLB average).',
        },
      ]
    }
    const before = (c?.seasons ?? []).filter(r => r.y < s.season).slice(0, 2)
    const line: [string, string, string, (v: number | null | undefined) => string][] = role === 'pitching' ? [['ERA', 'era', 'era', f2], ['K%', 'kPct', 'k', pc], ['xwOBA', 'xwoba', 'xwoba', f3]] : [['OPS', 'ops', 'ops', f3], ['xwOBA', 'xwoba', 'xwoba', f3], ['K%', 'kPct', 'k', pc]]
    return { season: s.season, big, overview, years: [s.season, ...before.map(r => r.y)], rows: line.map(([label, key, past, f]) => ({ label, cells: [f(x[key]), ...before.map(r => f(r.v[past]))], league: f(s.swarms.find(m => m.key === key)?.median) })) }
  } catch (e) {
    log.error('getHeadline', 'failed', e)
    return null
  }
}
