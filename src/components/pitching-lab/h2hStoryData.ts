// src/components/pitching-lab/h2hStoryData.ts
//
// What the H2H story shows, shared by the full-screen version and the video made from it, so the two can never say different things.
// A season card's big number is every plate appearance that season; the club met most is named separately with its own count.
import { MLB_TEAMS } from '@/lib/teams'
import { beadsOf, f3, lineOf, mainClub, pc, type Bead, type H2HGame, type H2HOpp } from './h2hShared'

export type Person = { id: number; name: string }
export type Slide = {
  /** The club met most: its plate appearances out of all of the period's. Named apart from the big number, which is every club. */
  most?: { label: string; club: number; pa: number; of: number }
  kicker: string; big: string; unit: string; year: number | null; club: number | null; person: (Person & { line: string }) | null
  stats: [string, string][]; orange: boolean
  /** What bursts out when the camera arrives: a dot per plate appearance, and small branches (the next players, or his seasons). */
  beads: Bead[]; orbit: Orbit[]; orbitNote: string
  /** The branches all belong to `club`: its logo sits in the middle of them. `personLabel` heads the player box on the card. */
  hub?: boolean; personLabel?: string
}
export type Orbit = { key: string; face: Person | null; top: string; sub: string; beads: Bead[] }

export const S = 860, MID = S / 2, R0 = 118, SPAN = 234
const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i
export const initials = (n: string) => n.split(' ').filter(w => !SUFFIX.test(w)).map(w => w[0]).slice(0, 2).join('')
export const club = (id: number | null) => MLB_TEAMS.find(t => t.id === id) ?? null
export const yearOf = (g: H2HGame) => Number(g.d.slice(0, 4))
const slashed = (gs: H2HGame[]) => { const l = lineOf(gs); return `${l.pa} PA · ${l.agg.hits} for ${l.agg.ab} · ${l.hr} HR · ${l.k} K` }

export function buildSlides(opps: H2HOpp[], years: number[], opp: string): Slide[] {
  const all = opps.flatMap(o => o.games), total = lineOf(all)
  const byClub = new Map<number, H2HGame[]>()
  for (const g of all) if (g.team != null && club(g.team)) { if (!byClub.has(g.team)) byClub.set(g.team, []); byClub.get(g.team)!.push(g) }
  const most = () => opps.map(o => ({ o, gs: o.games, pa: lineOf(o.games).pa })).filter(x => x.gs.length).sort((a, b) => b.pa - a.pa)[0]
  const who = (x: ReturnType<typeof most>) => ({ id: x.o.id, name: x.o.name, line: slashed(x.gs) })
  const beadsFor = (gs: H2HGame[]) => [...gs].sort((a, b) => (a.d < b.d ? -1 : 1)).flatMap(beadsOf)
  const ranked = (gs: (o: H2HOpp) => H2HGame[]) => opps.map(o => ({ o, pa: lineOf(gs(o)).pa })).filter(x => x.pa > 0).sort((a, b) => b.pa - a.pa)
  const branch = (x: { o: H2HOpp; pa: number }): Orbit => ({ key: String(x.o.id), face: { id: x.o.id, name: x.o.name }, top: x.o.name.split(' ').slice(1).join(' ') || x.o.name, sub: `${x.pa} PA`, beads: [] })
  const seen = new Set<number>()
  const seasons: Slide[] = years.map((y, i) => {
    const gs = all.filter(g => yearOf(g) === y), l = lineOf(gs)
    const faced = opps.filter(o => o.games.some(g => yearOf(g) === y && g.agg.den > 0))
    const fresh = faced.filter(o => !seen.has(o.id)).length
    faced.forEach(o => seen.add(o.id))
    // the card flies to the club met most that season, so everything that branches out there is that club's
    const perClub = new Map<number, number>()
    for (const g of gs) if (g.team != null && club(g.team)) perClub.set(g.team, (perClub.get(g.team) ?? 0) + g.agg.den)
    const team = [...perClub].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
    const theirs = (o: H2HOpp) => o.games.filter(g => yearOf(g) === y && g.team === team)
    const there = ranked(theirs).slice(0, 6)
    const short = club(team)?.short
    return {
      kicker: `${y} season`, big: String(l.pa), unit: 'plate appearances, all teams', year: y, club: team, orange: i % 2 === 0, hub: true,
      person: there[0] ? { id: there[0].o.id, name: there[0].o.name, line: slashed(theirs(there[0].o)) } : null, personLabel: `Most faced ${short} ${opp.toLowerCase()} in ${y}`,
      most: team != null ? { label: `Most faced team in ${y}`, club: team, pa: perClub.get(team) ?? 0, of: l.pa } : undefined,
      stats: [[`${opp}s met`, String(faced.length)], ['First meetings', String(fresh)], ['xwOBA', f3(l.xw)], ['K%', pc(l.kp)]],
      beads: [], orbit: there.map(x => ({ ...branch(x), beads: beadsFor(theirs(x.o)) })), orbitNote: `Branches: the ${short} ${opp.toLowerCase()}s faced in ${y}.`,
    }
  })
  const clubs = [...byClub].map(([id, gs]) => ({ id, gs, pa: lineOf(gs).pa })).sort((a, b) => b.pa - a.pa)
  const range = years.length > 1 ? `${years[0]} to ${years.at(-1)}` : String(years[0])
  const slides: Slide[] = [{
    beads: [], orbit: [], orbitNote: '',
    kicker: range, big: total.pa.toLocaleString('en-US'), unit: 'plate appearances, all teams', year: null, club: null, person: null, orange: true,
    stats: [[`${opp}s met`, String(opps.length)], ['Clubs', String(byClub.size)], ['Strikeouts', total.k.toLocaleString('en-US')], ['Home runs', total.hr.toLocaleString('en-US')]],
  }, ...seasons]
  if (clubs[0]) {
    const c = clubs[0], l = lineOf(c.gs)
    slides.push({ kicker: `Most faced team, ${range}`, big: String(c.pa), unit: `plate appearances against the ${club(c.id)!.short}`, year: null, club: c.id, person: null, orange: false, hub: true,
      stats: [['Games', String(new Set(c.gs.map(g => g.g)).size)], ['xwOBA', f3(l.xw)], ['K%', pc(l.kp)], ['Home runs', String(l.hr)]],
      beads: [], orbit: ranked(o => o.games.filter(g => g.team === c.id)).slice(0, 6).map(x => ({ ...branch(x), beads: beadsFor(x.o.games.filter(g => g.team === c.id)) })), orbitNote: `Branches: the ${opp.toLowerCase()}s met most on this club.` })
  }
  const top = most()
  if (top) {
    const l = lineOf(top.gs)
    slides.push({ kicker: `Most faced ${opp.toLowerCase()}, ${range}`, big: String(l.pa), unit: 'plate appearances against him', year: null, club: mainClub(top.gs), person: who(top), orange: true,
      stats: [['AVG', f3(l.avg)], ['xwOBA', f3(l.xw)], ['Strikeouts', String(l.k)], ['Home runs', String(l.hr)]],
      beads: [], orbitNote: 'Each branch is a season, ringed by that season’s plate appearances.',
      orbit: years.map(y => ({ y, gs: top.gs.filter(g => yearOf(g) === y) })).map(x => ({ ...x, pa: lineOf(x.gs).pa })).filter(x => x.pa > 0).map(x => ({ key: String(x.y), face: null, top: String(x.y), sub: `${x.pa} PA`, beads: beadsFor(x.gs) })) })
  }
  return slides
}

export function clubsOf(opps: H2HOpp[]) {
  const by = new Map<number, H2HGame[]>()
  for (const o of opps) for (const g of o.games) if (g.team != null && club(g.team)) { if (!by.has(g.team)) by.set(g.team, []); by.get(g.team)!.push(g) }
  return [...by].map(([id, gs]) => ({ id, gs, pa: lineOf(gs).pa })).sort((a, b) => b.pa - a.pa)
}

/** Dot positions in rings round a circle of radius `inner`: each ring takes as many as fit, then the next one out. */
export function rings(n: number, inner: number) {
  const out: { x: number; y: number }[] = []
  let r = inner + 7
  for (let left = n; left > 0; r += 8) {
    const here = Math.min(left, Math.floor((2 * Math.PI * r) / 8))
    for (let k = 0; k < here; k++) { const a = -Math.PI / 2 + (k / here) * Math.PI * 2; out.push({ x: r * Math.cos(a), y: r * Math.sin(a) }) }
    left -= here
  }
  return { at: out, edge: n ? r - 8 + 4 : inner }
}

