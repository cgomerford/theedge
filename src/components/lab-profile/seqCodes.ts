// src/components/lab-profile/seqCodes.ts: how one pitch of a sequence is coded in league_seq_ab (writer: scripts/build_league_seq_ab.py).

export const TYPES = ['FF', 'SI', 'FC', 'SL', 'ST', 'CU', 'KC', 'CH', 'FS', 'SV', 'KN', 'FO', 'SC', 'EP', 'CS', 'FA'] // code index + 1; 0 = other
export const TYPE_NAMES: Record<string, string> = { FF: '4-Seam Fastball', SI: 'Sinker', FC: 'Cutter', SL: 'Slider', ST: 'Sweeper', CU: 'Curveball', KC: 'Knuckle Curve', CH: 'Changeup', FS: 'Split-Finger', SV: 'Slurve', KN: 'Knuckleball', FO: 'Forkball', SC: 'Screwball', EP: 'Eephus', CS: 'Slow Curve', FA: 'Fastball', UN: 'Other' }
export const ZONES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14] // Statcast's zones, catcher's view: 1-9 strikes, 11-14 the four corners outside
export const SEQ_RESULTS = ['Ball', 'Called strike', 'Swing and miss', 'Foul', 'In play, out', 'In play, hit'] as const
export const MAX_PITCHES = 10

export type Step = { t: string; z: number; r: number }
export const codeOf = (s: Step) => ((TYPES.indexOf(s.t) + 1) * 15 + s.z) * 8 + s.r
export const typeOfCode = (code: number) => TYPES[Math.floor(code / 120) - 1] ?? 'UN'

export type Count = { b: number; k: number; end: '' | 'Walk' | 'Strikeout' | 'In play' }
/** The count after these pitches, and how the at-bat ended if it did. */
export function countAfter(steps: Step[]): Count {
  let b = 0, k = 0, end: Count['end'] = ''
  for (const s of steps) {
    if (s.r === 0) { b++; if (b >= 4) end = 'Walk' }
    else if (s.r === 1 || s.r === 2) { k++; if (k >= 3) end = 'Strikeout' }
    else if (s.r === 3) k = Math.min(2, k + 1)
    else end = 'In play'
  }
  return { b: Math.min(b, 3), k: Math.min(k, 2), end }
}
/** Count before each pitch (balls * 3 + strikes) with the pitch: the states the table is indexed on. */
export const statesOf = (steps: Step[]) => steps.map((s, i) => { const c = countAfter(steps.slice(0, i)); return (c.b * 3 + c.k) * 10000 + codeOf(s) })

export const SITUATIONS = [
  ['all', 'All at-bats'], ['risp', 'Runners in scoring position'], ['empty', 'Bases empty'], ['outs2', 'Two outs'],
  ['inn13', 'Innings 1 to 3'], ['inn46', 'Innings 4 to 6'], ['inn7', '7th inning on'],
  ['ops', 'Hitters with .800+ OPS'], ['hr', 'Home run threats'], ['gb', 'Ground-ball hitters'], ['pull', 'Pull hitters'],
  ['hot', '80°F and up'], ['cold', 'Under 60°F'], ['roof', 'Roof closed'], ['windout', 'Wind blowing out'], ['windin', 'Wind blowing in'],
] as const
export type Situation = (typeof SITUATIONS)[number][0]

/** [plate appearances, wOBA plate appearances, wOBA sum, strikeouts, walks, hits, home runs] */
export type Tally = number[]
export type Group = Partial<Record<Situation, { tally: Tally; next: Record<string, number> }>>
export type Example = { g: number; ab: number; n: number; date: string; pitcher: string; batter: string; outcome: string }
export type SequenceResult = {
  exact: Group; similar: Group | null; usual: Partial<Record<Situation, Tally>>; start: Partial<Record<Situation, Tally>>
  examples: Example[]; mine: { n: number; examples: Example[] } | null
}
