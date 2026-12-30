// src/lib/lab-profile/journey.ts  (server only)
//
// A player's career as an ordered list of chapters: hometown, draft, every club he actually appeared for (rookie ball to the majors, winter
// and fall ball), injured-list spells and trades. MLB Stats API: the person record (bio, draft, transactions) and yearByYear lines, cached for
// a day. Club locations come from team-venues.json (scripts/build_team_venues.py), so no per-club lookups happen at render time.
// A club is a stop only if he has a stat line for it that season: assignments to an organisation, showcase sides or spring squads are not stops.

import { cache } from 'react'
import venues from './team-venues.json'

const API = 'https://statsapi.mlb.com/api/v1'

export type Place = { name: string; venue: string; city: string; state: string; lat: number; lng: number; approx: boolean }
export type Chapter = {
  kind: 'home' | 'draft' | 'club' | 'injury' | 'trade'
  date: string | null          // ISO; null when only the season is on record
  season: number
  title: string
  detail: string
  teamId: number | null
  level: string | null
  place: Place | null
  stats: [string, string][] | null   // his line there: this stint if he was at the club more than once that season, else the season with them
  statsFor: string | null
  log: { date: string; text: string }[] | null   // injured-list entries, as the transaction log words them
  facts: [string, string][] | null
}
export type Bio = {
  name: string; born: string | null; age: number | null; birthplace: string | null; height: string | null; weight: number | null
  bats: string | null; throws: string | null; school: string | null; debut: string | null; number: string | null
  draft: { year: number; round: string; pick: number; team: string | null; bonus: number | null } | null
}
export type Journey = { bio: Bio; chapters: Chapter[] }

const LEVEL: Record<number, string> = { 1: 'MLB', 11: 'Triple-A', 12: 'Double-A', 13: 'High-A', 14: 'Single-A', 15: 'Short season', 16: 'Rookie', 17: 'Fall / winter' }
const ORDER = [16, 15, 14, 13, 12, 11, 1, 17]   // only used to order clubs with no date
const ARRIVE = new Set(['ASG', 'OPT', 'CU', 'TR', 'SE', 'CLW', 'OUT', 'PUR', 'R5', 'SFA'])

type Row = [number, string, string, string | null, string | null, number, number, number, number]
function placeFor(teamId: number, season: number): (Place & { sport: number }) | null {
  const hist = (venues as unknown as Record<string, Row[]>)[String(teamId)]
  if (!hist?.length) return null
  const r = [...hist].reverse().find(h => h[0] <= season) ?? hist[0]
  return { name: r[1], venue: r[2], city: r[3] ?? '', state: r[4] ?? '', lat: r[5], lng: r[6], sport: r[7], approx: r[8] === 1 }
}

async function get<T>(path: string): Promise<T | null> {
  try {
    const r = await fetch(`${API}${path}`, { next: { revalidate: 86400 } })
    if (!r.ok) { console.error('[getJourney] API error:', r.status, path); return null }
    return await r.json() as T
  } catch (e) { console.error('[getJourney] fetch failed:', (e as Error).message, path); return null }
}

type Tx = { date?: string; typeCode?: string; description?: string; toTeam?: { id: number; name?: string } }
type Person = {
  fullName: string; birthDate?: string; currentAge?: number; birthCity?: string; birthStateProvince?: string; birthCountry?: string
  height?: string; weight?: number; batSide?: { code: string }; pitchHand?: { code: string }; mlbDebutDate?: string; primaryNumber?: string
  education?: { highschools?: { name: string; city?: string; state?: string }[]; colleges?: { name: string; city?: string; state?: string }[] }
  drafts?: { year?: string; pickRound: string; pickNumber: number; signingBonus?: string; team?: { name?: string }; school?: { name?: string } }[]
  draftYear?: number; transactions?: Tx[]
}
type Stat = { gamesPlayed?: number; gamesStarted?: number; wins?: number; losses?: number; saves?: number; inningsPitched?: string; outs?: number; era?: string; whip?: string; earnedRuns?: number; hits?: number; strikeOuts?: number; baseOnBalls?: number; homeRuns?: number }
/** The hitting line; the pitching one is above. The two share some names (hits, home runs) with different meanings, so each group only reads its own. */
type HitStat = { plateAppearances?: number; atBats?: number; totalBases?: number; hitByPitch?: number; sacFlies?: number; rbi?: number; stolenBases?: number; avg?: string; obp?: string; slg?: string; ops?: string }
type Group = 'pitching' | 'hitting'
type Split = { season: string; date?: string; team?: { id: number; name: string }; sport?: { id: number }; stat: Stat & HitStat }

const rows = (x: Stat & HitStat, group: Group): [string, string][] => ((group === 'hitting' ? [
  ['G', x.gamesPlayed], ['PA', x.plateAppearances], ['AVG', x.avg], ['OBP', x.obp], ['SLG', x.slg], ['OPS', x.ops], ['HR', x.homeRuns], ['RBI', x.rbi], ['SB', x.stolenBases], ['K', x.strikeOuts],
] : [
  ['G', x.gamesPlayed], ['GS', x.gamesStarted], ['W–L', x.wins != null ? `${x.wins}–${x.losses}` : null], ['SV', x.saves || null],
  ['IP', x.inningsPitched], ['ERA', x.era], ['WHIP', x.whip], ['K', x.strikeOuts], ['BB', x.baseOnBalls], ['HR', x.homeRuns],
]) as [string, unknown][]).filter(r => r[1] != null).map(r => [r[0], String(r[1])])

/** Game-log lines added up, for one stint. */
function total(games: Split[], group: Group): (Stat & HitStat) | null {
  if (!games.length) return null
  const n = (k: keyof (Stat & HitStat)) => games.reduce((a, g) => a + Number(g.stat[k] ?? 0), 0)
  if (group === 'hitting') {
    const ab = n('atBats'), h = n('hits'), bb = n('baseOnBalls'), hbp = n('hitByPitch'), on = ab + bb + hbp + n('sacFlies'), f = (v: number) => v.toFixed(3).replace(/^0/, '')
    const obp = on ? (h + bb + hbp) / on : null, slg = ab ? n('totalBases') / ab : null
    return { gamesPlayed: games.length, plateAppearances: n('plateAppearances'), avg: ab ? f(h / ab) : undefined, obp: obp == null ? undefined : f(obp), slg: slg == null ? undefined : f(slg), ops: obp == null || slg == null ? undefined : f(obp + slg), homeRuns: n('homeRuns'), rbi: n('rbi'), stolenBases: n('stolenBases'), strikeOuts: n('strikeOuts') }
  }
  const outs = n('outs'), ip = outs / 3
  return { gamesPlayed: games.length, gamesStarted: n('gamesStarted'), wins: n('wins'), losses: n('losses'), saves: n('saves'), inningsPitched: `${Math.floor(ip)}.${outs % 3}`, era: outs ? ((n('earnedRuns') * 9) / ip).toFixed(2) : undefined, whip: outs ? ((n('hits') + n('baseOnBalls')) / ip).toFixed(2) : undefined, strikeOuts: n('strikeOuts'), baseOnBalls: n('baseOnBalls'), homeRuns: n('homeRuns') }
}

export const getJourney = cache(async (playerId: number, group: Group = 'pitching'): Promise<Journey | null> => {
  const stats = (q: string) => get<{ stats?: { splits?: Split[] }[] }>(`/people/${playerId}/stats?stats=yearByYear&group=${group}&${q}`)
  const [people, mlb, milb, winter] = await Promise.all([
    get<{ people?: Person[] }>(`/people/${playerId}?hydrate=draft,education,transactions`),
    stats('sportId=1'), stats('leagueListId=milb_all'), stats('sportId=17'),
  ])
  const p = people?.people?.[0]
  if (!p) return null

  // one entry per club-season he appeared for
  const apps = new Map<string, Split>()
  for (const res of [mlb, milb, winter]) for (const s of res?.stats?.[0]?.splits ?? []) if (s.team && s.stat.gamesPlayed) apps.set(`${s.season}-${s.team.id}`, s)
  const tx = (p.transactions ?? []).filter(t => t.date).sort((a, b) => a.date!.localeCompare(b.date!))

  const visits: { date: string | null; season: number; teamId: number; sport: number }[] = []
  for (const s of apps.values()) {
    const season = Number(s.season), teamId = s.team!.id, sport = s.sport?.id ?? placeFor(teamId, season)?.sport ?? 1
    const arrivals = tx.filter(t => t.toTeam?.id === teamId && t.date!.startsWith(s.season) && ARRIVE.has(t.typeCode ?? '') && !/Organization|Prospects/i.test(t.description ?? ''))
    const dates = arrivals.map(t => t.date!)
    if (teamId && sport === 1 && p.mlbDebutDate?.startsWith(s.season) && !dates.some(d => d <= p.mlbDebutDate!)) dates.unshift(p.mlbDebutDate)
    if (dates.length) dates.forEach(date => visits.push({ date, season, teamId, sport }))
    else visits.push({ date: null, season, teamId, sport })
  }
  // undated clubs sit within their season in level order
  const key = (v: typeof visits[number]) => v.date ?? `${v.season}-${String(Math.max(1, ORDER.indexOf(v.sport) + 1)).padStart(2, '0')}-00`
  visits.sort((a, b) => a.season - b.season || key(a).localeCompare(key(b)))

  // merge back-to-back arrivals at the same club, then find the clubs he had more than one stint with in a season
  const stints = visits.filter((v, i) => !i || v.teamId !== visits[i - 1].teamId)
  const count = new Map<string, number>()
  for (const v of stints) count.set(`${v.season}-${v.teamId}`, (count.get(`${v.season}-${v.teamId}`) ?? 0) + 1)
  // a game log is needed only for those, so their numbers can be split by stint
  const logs = new Map<string, Split[]>()
  for (const v of stints) {
    const k = `${v.season}-${v.sport}`
    if (count.get(`${v.season}-${v.teamId}`)! < 2 || logs.has(k)) continue
    const res = await get<{ stats?: { splits?: Split[] }[] }>(`/people/${playerId}/stats?stats=gameLog&group=${group}&season=${v.season}&sportId=${v.sport}`)
    logs.set(k, res?.stats?.[0]?.splits ?? [])
  }

  const none = { stats: null, statsFor: null, log: null, facts: null }
  const chapters: Chapter[] = stints.map((v, i) => {
    const k = `${v.season}-${v.teamId}`, s = apps.get(k)!, place = placeFor(v.teamId, v.season)
    const split = count.get(k)! > 1
    const until = stints[i + 1]?.season === v.season ? stints[i + 1].date : null
    const games = split ? (logs.get(`${v.season}-${v.sport}`) ?? []).filter(g => g.team?.id === v.teamId && g.date! >= (v.date ?? '') && (!until || g.date! < until)) : []
    const stat = split ? total(games, group) : s.stat
    return { ...none, kind: 'club', date: v.date, season: v.season, teamId: v.teamId, level: LEVEL[v.sport] ?? null, place, stats: stat ? rows(stat, group) : null, statsFor: stat ? (split ? `This stint, ${v.season}` : `${v.season} with the club`) : null, title: s.team!.name, detail: place ? `${place.venue}, ${[place.city, place.state].filter(Boolean).join(', ')}${place.approx ? ' (organisation’s spring park)' : ''}` : 'No location on record' }
  })

  // injured-list spells: from going on to coming off, with every entry in between; the club is the one named in the first
  let spell: { from: string; club: string; log: { date: string; text: string }[] } | null = null
  const close = (to: string | null) => {
    const sp = spell!
    const at = [...chapters].reverse().find(c => c.kind === 'club' && c.title === sp.club)
    const lists = [...new Set(sp.log.flatMap(e => [...e.text.matchAll(/(\d+)-day/g)].map(m => Number(m[1]))))].sort((x, y) => x - y)
    const days = to ? Math.round((Date.parse(to) - Date.parse(sp.from)) / 86400000) : null
    const idle: number[] = []
    for (let y = Number(sp.from.slice(0, 4)); y <= Number((to ?? sp.from).slice(0, 4)); y++) if (![...apps.values()].some(a => Number(a.season) === y && a.sport?.id !== 17)) idle.push(y)
    const facts: [string, string][] = [['Went on', dayText(sp.from)], ['Came off', to ? dayText(to) : 'Not on record']]
    if (days != null) facts.push(['On the list', `${days} days`])
    if (lists.length) facts.push(['List', lists.map(n => `${n}-day`).join(', then ')])
    if (idle.length) facts.push(['No season games', idle.join(', ')])
    chapters.push({ ...none, kind: 'injury', date: sp.from, season: Number(sp.from.slice(0, 4)), teamId: at?.teamId ?? null, level: at?.level ?? null, place: at?.place ?? null, title: 'Injured list', detail: `${sp.club}, ${month(sp.from)}${to ? ` to ${month(to)}` : ''}`, log: sp.log, facts })
    spell = null
  }
  for (const t of tx) {
    const d = t.description ?? ''
    if (!spell && /placed .* injured list/i.test(d)) spell = { from: t.date!, club: d.split(' placed ')[0], log: [{ date: t.date!, text: d }] }
    else if (spell && /injured list|activated|reinstated|returned|roster status/i.test(d)) {
      spell.log.push({ date: t.date!, text: d })
      if (/activated|reinstated|returned/i.test(d)) close(t.date!)
    }
  }
  if (spell) close(null)
  for (const t of tx) if (t.typeCode === 'TR') chapters.push({ ...none, kind: 'trade', date: t.date!, season: Number(t.date!.slice(0, 4)), teamId: t.toTeam?.id ?? null, level: null, place: null, title: 'Traded', detail: t.description ?? '' })

  const when = (c: Chapter) => c.date ?? `${c.season}-00`
  chapters.sort((a, b) => a.season - b.season || (a.date && b.date ? when(a).localeCompare(when(b)) : 0))

  const d = p.drafts?.at(-1)
  const sch = p.education?.colleges?.at(-1) ?? p.education?.highschools?.at(-1)
  const birthplace = [p.birthCity, p.birthStateProvince, p.birthCountry !== 'USA' ? p.birthCountry : null].filter(Boolean).join(', ') || null
  const draftYear = d ? Number(d.year ?? p.draftYear) : 0
  const start: Chapter[] = []
  if (birthplace) start.push({ ...none, kind: 'home', date: p.birthDate ?? null, season: Number(p.birthDate?.slice(0, 4) ?? 0), teamId: null, level: null, place: null, title: birthplace, detail: ['Born here', sch ? `${sch.name}${sch.city ? `, ${sch.city}` : ''}` : ''].filter(Boolean).join(' · ') })
  if (d && draftYear) start.push({ ...none, kind: 'draft', date: null, season: draftYear, teamId: null, level: null, place: null, title: `Drafted, round ${d.pickRound}, No. ${d.pickNumber}`, detail: [d.team?.name, d.school?.name ? `from ${d.school.name}` : ''].filter(Boolean).join(' ') })

  return {
    chapters: [...start, ...chapters],
    bio: {
      name: p.fullName, born: p.birthDate ?? null, age: p.currentAge ?? null, birthplace, height: p.height ?? null, weight: p.weight ?? null,
      bats: p.batSide?.code ?? null, throws: p.pitchHand?.code ?? null, school: sch ? [sch.name, sch.city, sch.state].filter(Boolean).join(', ') : null,
      debut: p.mlbDebutDate ?? null, number: p.primaryNumber ?? null,
      draft: d && draftYear ? { year: draftYear, round: d.pickRound, pick: d.pickNumber, team: d.team?.name ?? null, bonus: d.signingBonus ? Number(d.signingBonus) : null } : null,
    },
  }
})

const dayText = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function month(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
}
