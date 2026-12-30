// src/lib/follows/shape-story.ts
//
// Turns "last outing vs season" numbers into one plain sentence for the top of My x9Lab. Pure and client-safe: no database, no guesses.
// A sentence exists only when a number moved past its flag line on at least MIN_GAME pitches, and every sentence comes with the row it was read from,
// so "Show the math" can print the same numbers (CLAUDE.md 10.5). Past tense, description only.
import type { LastGameShape, Pair, ShapeRow } from './last-game-shape'

/** Fewer than this many of one pitch type in the outing: shown, never flagged. */
export const MIN_GAME = 12
/** How far a number has to move from the season average to be flagged: mph, inches, inches, degrees, share points. */
export const FLAG = { velo: 1.0, ivb: 1.5, hb: 1.5, slot: 3, usage: 8 } as const
export type ShapeMetric = keyof typeof FLAG
const METRICS: ShapeMetric[] = ['hb', 'ivb', 'velo', 'slot', 'usage']

export type ShapeMove = { pitcherId: number; pitcher: string; gameDate: string; pitchType: string; metric: ShapeMetric; delta: number; score: number; headline: string; short: string; n: number }

export const n1 = (v: number) => (Math.abs(v) < 0.05 ? '0.0' : v.toFixed(1).replace('-', '−'))
export const signed = (v: number) => (Math.abs(v) < 0.05 ? 'same' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`)
const amount = (d: number) => { const a = Math.abs(d).toFixed(1); return a.endsWith('.0') ? a.slice(0, -2) : a }
const inches = (d: number) => `${amount(d)} ${amount(d) === '1' ? 'inch' : 'inches'}`

/** What one pitch did, without the subject: "ran 2 inches further to his arm side". */
function verb(metric: ShapeMetric, p: Pair): string {
  const d = p.delta as number, up = d > 0
  if (metric === 'hb') return `${up ? 'ran' : 'moved'} ${inches(d)} further to his ${up ? 'arm' : 'glove'} side`
  if (metric === 'ivb') return (p.season ?? 0) >= 0 ? `rode ${inches(d)} ${up ? 'higher' : 'lower'}` : `dropped ${inches(d)} ${up ? 'less' : 'more'}`
  if (metric === 'velo') return `was ${amount(d)} mph ${up ? 'faster' : 'slower'}`
  if (metric === 'slot') return `came from an arm slot ${amount(d)} degrees ${up ? 'higher' : 'lower'}`
  return `made up ${amount(d)} points ${up ? 'more' : 'less'} of his pitches`
}

const pitchName = (r: ShapeRow) => r.name.toLowerCase()

/** The flagged metric that moved furthest past its line, or null when nothing in this row was flagged. */
export function topMetric(r: ShapeRow): ShapeMetric | null {
  if (r.thin) return null
  const hits = METRICS.filter(m => r[m].flagged && r[m].delta != null)
  return hits.sort((a, b) => Math.abs(r[b].delta as number) / FLAG[b] - Math.abs(r[a].delta as number) / FLAG[a])[0] ?? null
}

/** The big line for one pitch of one outing. */
export function rowHeadline(r: ShapeRow): string {
  if (r.thin) return `He threw ${r.nGame} ${r.nGame === 1 ? pitchName(r) : `${pitchName(r)}s`}, too few to call it a change.`
  const m = topMetric(r)
  return m ? `His ${pitchName(r)} ${verb(m, r[m])}${m === 'hb' ? '' : ' than his season average'}.` : `His ${pitchName(r)} matched his season.`
}

/** The sentence under it: the numbers, the season next to them and the sample. */
export function rowDetail(r: ShapeRow): string {
  if (r.thin) return `With fewer than ${MIN_GAME} in an outing, the numbers are shown but never flagged.`
  const m = topMetric(r)
  if (!m) return `Speed, movement, arm slot and share all stayed inside their usual range, on ${r.nGame} thrown.`
  const p = r[m], unit = { hb: ' inches of side movement', ivb: ' inches of ride', velo: ' mph', slot: ' degrees of arm angle', usage: '% of his pitches' }[m]
  return `It averaged ${n1(p.game as number)}${unit}, against ${n1(p.season as number)} for the season, on ${r.nGame} thrown.`
}

/** Every flagged pitch across the followed pitchers, one line per pitch, biggest move first; newest outing first on a tie. */
export function shapeMoves(shapes: LastGameShape[]): ShapeMove[] {
  const out: ShapeMove[] = []
  for (const s of shapes) for (const r of s.rows) {
    const m = topMetric(r)
    if (!m) continue
    const last = s.name.split(' ').slice(1).join(' ') || s.name
    const delta = r[m].delta as number
    out.push({ pitcherId: s.pitcherId, pitcher: s.name, gameDate: s.gameDate, pitchType: r.pitchType, metric: m, delta, score: Math.abs(delta) / FLAG[m], headline: rowHeadline(r), short: `${last}’s ${pitchName(r)} ${verb(m, r[m])}`, n: r.nGame })
  }
  return out.sort((a, b) => b.score - a.score || b.gameDate.localeCompare(a.gameDate))
}
