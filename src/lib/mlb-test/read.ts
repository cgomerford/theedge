// src/lib/mlb-test/read.ts
//
// "The read": a plain-language summary of what a player's record shows, from the numbers on the page, and the evidence behind each sentence. Rule-based and written out: every threshold is in
// config.ts, every sentence quotes the figure and the plate appearances it rests on, and nothing here forecasts: it says what has happened and which known pattern it resembles.
//
// Relative OPS: his OPS (or, for a pitcher, the OPS against him) divided by the league's at the same level and season, weighted by plate appearances. 1.00 is the average player at that level.
// For a hitter above 1.00 is better; for a pitcher below 1.00 is better. `edge` below turns either into "how much better than the average player", so the rules read the same for both.

import { READ } from '@/lib/mlb-test/config'

export type ReadLevel = { level: string; label: string; pa: number; rel: number | null }
export type ReadInput = {
  role: 'bat' | 'pitch'
  /** minor-league levels in climbing order with his relative OPS at each (null when there is no league baseline) */
  levels: ReadLevel[]
  /** his major-league record so far */
  mlb: { sample: number; rel: number | null } | null
  /** his line against major-league-level opponents */
  vsMlb: { pa: number; obp: number | null; overallObp: number | null; verdict: 'held' | 'fell away' | 'better' | null }
  /** strikeout rate at his highest level with a real sample, and in the majors, for the "does it carry" check */
  kPct: { top: number | null; mlb: number | null }
  /** isolated power against the league's, by level in climbing order (null when there is no baseline), and the ground-ball rate with the balls in play behind it (null where batted-ball data is not loaded) */
  power?: { label: string; pa: number; rel: number | null }[]
  groundBalls?: { label: string; bip: number; pct: number | null }[]
}
export type Evidence = { kind: 'for' | 'against' | 'note'; text: string }
export type Read = { key: 'showing' | 'carry' | 'power_drop' | 'brief' | 'untested_strong' | 'untested_solid' | 'level' | 'early'; label: string; headline: string; evidence: Evidence[] }

/** How much better than the average player at his level, as a fraction: +0.18 is 18% better. Flips for pitchers. */
export const edge = (rel: number | null, role: 'bat' | 'pitch'): number | null => (rel == null ? null : role === 'bat' ? rel - 1 : 1 - rel)
const pctTxt = (e: number) => `${Math.abs(Math.round(e * 100))}% ${e >= 0 ? 'better' : 'worse'} than`
const who = (role: 'bat' | 'pitch') => (role === 'bat' ? 'the average hitter' : 'the average pitcher')
const unit = (role: 'bat' | 'pitch') => (role === 'bat' ? 'PA' : 'batters faced')

export function readOf(inp: ReadInput): Read {
  const { role, levels, mlb, vsMlb } = inp
  const R = READ
  const evidence: Evidence[] = []
  const sized = levels.filter(l => l.pa >= R.minLevelPa)
  const top = sized.length ? sized[sized.length - 1] : null
  const topEdge = top ? edge(top.rel, role) : null
  const mlbEdge = mlb ? edge(mlb.rel, role) : null

  if (top && topEdge != null) evidence.push({ kind: topEdge >= R.strongEdge ? 'for' : topEdge < 0 ? 'against' : 'note', text: `At ${top.label} he is ${pctTxt(topEdge)} ${who(role)} at that level on OPS (relative OPS ${top.rel!.toFixed(2)}, ${top.pa.toLocaleString('en-US')} ${unit(role)}).` })
  const climbs = levels.filter(l => l.rel != null && l.pa >= R.minLevelPa)
  if (climbs.length >= 2) {
    const lo = edge(climbs[0].rel, role)!, hi = edge(climbs[climbs.length - 1].rel, role)!
    evidence.push({ kind: hi >= lo - 0.03 ? 'for' : 'against', text: `${hi >= lo - 0.03 ? 'He has held his edge as the level rose' : 'His edge has shrunk as the level rose'}: ${pctTxt(lo)} the average at ${climbs[0].label} (${climbs[0].pa.toLocaleString('en-US')} ${unit(role)}), ${pctTxt(hi)} the average at ${climbs[climbs.length - 1].label} (${climbs[climbs.length - 1].pa.toLocaleString('en-US')} ${unit(role)}).` })
  }
  if (vsMlb.verdict && vsMlb.obp != null && vsMlb.overallObp != null) {
    evidence.push({ kind: vsMlb.verdict === 'fell away' ? 'against' : 'for', text: `Against ${role === 'bat' ? 'pitchers' : 'hitters'} who went on to regular major-league careers his on-base percentage${role === 'pitch' ? ' against' : ''} is ${vsMlb.obp.toFixed(3).replace(/^0/, '')} beside ${vsMlb.overallObp.toFixed(3).replace(/^0/, '')} overall (${vsMlb.pa.toLocaleString('en-US')} ${unit(role)}): ${vsMlb.verdict}.` })
  } else if (vsMlb.pa > 0) evidence.push({ kind: 'note', text: `Only ${vsMlb.pa.toLocaleString('en-US')} ${unit(role)} against major-league-level ${role === 'bat' ? 'pitchers' : 'hitters'} so far, too few to read (it takes ${R.minVsMlbPa}).` })
  if (mlb && mlb.sample > 0 && mlbEdge != null) evidence.push({ kind: mlbEdge >= R.mlbOk ? 'for' : 'against', text: `In the majors he is ${pctTxt(mlbEdge)} ${who(role)} on OPS (relative OPS ${mlb.rel!.toFixed(2)}, ${mlb.sample.toLocaleString('en-US')} ${unit(role)})${mlb.sample < R.mlbEnough ? ', a small sample' : ''}.` })
  if (inp.kPct.top != null && inp.kPct.mlb != null && role === 'bat') {
    const d = inp.kPct.mlb - inp.kPct.top
    if (Math.abs(d) >= R.kJump) evidence.push({ kind: d > 0 ? 'against' : 'for', text: `His strikeout rate went from ${(inp.kPct.top * 100).toFixed(1)}% at his highest minor-league level to ${(inp.kPct.mlb * 100).toFixed(1)}% in the majors.` })
  }

  // power as he climbs: the pattern of a power hitter at one level whose power fades at the next, as the pitching gets harder
  let powerFall: { from: { label: string; rel: number; pa: number }; to: { label: string; rel: number; pa: number } } | null = null
  const pw = (inp.power ?? []).filter(p => p.rel != null && p.pa >= R.minLevelPa) as { label: string; pa: number; rel: number }[]
  for (let i = 1; i < pw.length; i++) if (pw[i - 1].rel - pw[i].rel >= R.powerDrop && !powerFall) powerFall = { from: pw[i - 1], to: pw[i] }
  if (role === 'bat') {
    const pe = (r: number) => `${Math.abs(Math.round((r - 1) * 100))}% ${r >= 1 ? 'above' : 'below'} the league`
    if (powerFall) evidence.push({ kind: 'against', text: `His power faded as the pitching got harder: isolated power is ${pe(powerFall.from.rel)} at ${powerFall.from.label} (${powerFall.from.pa.toLocaleString('en-US')} PA) but ${pe(powerFall.to.rel)} at ${powerFall.to.label} (${powerFall.to.pa.toLocaleString('en-US')} PA).` })
    else if (pw.length >= 2 && pw[pw.length - 1].rel >= 1.15) evidence.push({ kind: 'for', text: `His power has held as the level rose: isolated power is ${pe(pw[pw.length - 1].rel)} at ${pw[pw.length - 1].label} (${pw[pw.length - 1].pa.toLocaleString('en-US')} PA).` })
    const gb = (inp.groundBalls ?? []).filter(g => g.pct != null && g.bip >= R.minBip) as { label: string; bip: number; pct: number }[]
    for (let i = 1; i < gb.length; i++) {
      const d = gb[i].pct - gb[i - 1].pct
      if (d >= R.gbRise) { evidence.push({ kind: 'against', text: `He hit more balls into the ground as the level rose: ${(gb[i - 1].pct * 100).toFixed(0)}% ground balls at ${gb[i - 1].label} (${gb[i - 1].bip.toLocaleString('en-US')} balls in play), ${(gb[i].pct * 100).toFixed(0)}% at ${gb[i].label} (${gb[i].bip.toLocaleString('en-US')}).` }); break }
      if (d <= -R.gbRise) { evidence.push({ kind: 'for', text: `He hit fewer balls into the ground as the level rose: ${(gb[i - 1].pct * 100).toFixed(0)}% ground balls at ${gb[i - 1].label}, ${(gb[i].pct * 100).toFixed(0)}% at ${gb[i].label} (${gb[i].bip.toLocaleString('en-US')} balls in play).` }); break }
    }
  }

  // the headline
  if (mlb && mlb.sample >= R.mlbEnough && mlbEdge != null) {
    if (mlbEdge >= R.mlbOk) return { key: 'showing', label: 'Showing it in the majors', headline: `Over ${mlb.sample.toLocaleString('en-US')} ${unit(role)} in the majors he has been ${pctTxt(mlbEdge)} ${who(role)}: the results there have held up so far.`, evidence }
    if (topEdge != null && topEdge >= R.strongEdge) return { key: 'carry', label: 'Strong in the minors, not carrying over so far', headline: `He stands out in the minors (${pctTxt(topEdge)} ${who(role)} at ${top!.label}) but is ${pctTxt(mlbEdge)} ${who(role)} over ${mlb.sample.toLocaleString('en-US')} major-league ${unit(role)}. This is the pattern baseball people call a "AAAA player": better than the level he plays at, not yet producing at the next.`, evidence }
    return { key: 'level', label: 'Results have stayed at the level he is at', headline: `He has not stood out at ${top ? top.label : 'the minor-league level'} or in the majors (${pctTxt(mlbEdge)} ${who(role)} over ${mlb.sample.toLocaleString('en-US')} ${unit(role)} there).`, evidence }
  }
  if (powerFall && (!mlb || mlb.sample < R.mlbEnough) && !(topEdge != null && topEdge >= R.strongEdge)) return { key: 'power_drop', label: 'Power has faded as the pitching got harder', headline: `His power was ${Math.round((powerFall.from.rel - 1) * 100)}% above the league at ${powerFall.from.label} and is ${Math.round((powerFall.to.rel - 1) * 100)}% ${powerFall.to.rel >= 1 ? 'above' : 'below'} it at ${powerFall.to.label}. A decline like this as the level rises is one of the signs that a hitter is not catching up to better pitching.`, evidence }
  if (mlb && mlb.sample > 0) return { key: 'brief', label: 'A short stay in the majors', headline: `He has only ${mlb.sample.toLocaleString('en-US')} major-league ${unit(role)}, too few to read. ${topEdge != null ? `In the minors he is ${pctTxt(topEdge)} ${who(role)} at ${top!.label}.` : ''}`.trim(), evidence }
  if (top && topEdge != null) {
    const triple = top.level === 'aaa'
    if (topEdge >= R.strongEdge) return { key: 'untested_strong', label: triple ? 'Standing out at Triple-A, not yet tested in the majors' : `Standing out at ${top.label}`, headline: `He is ${pctTxt(topEdge)} ${who(role)} at ${top.label} over ${top.pa.toLocaleString('en-US')} ${unit(role)}${triple ? ' and has not played in the majors yet' : ''}.`, evidence }
    if (topEdge >= 0) return { key: 'untested_solid', label: triple ? 'Solid at Triple-A, not yet tested in the majors' : `Solid at ${top.label}`, headline: `He is ${pctTxt(topEdge)} ${who(role)} at ${top.label} over ${top.pa.toLocaleString('en-US')} ${unit(role)}.`, evidence }
    return { key: 'level', label: `Below the average at ${top.label} so far`, headline: `He is ${pctTxt(topEdge)} ${who(role)} at ${top.label} over ${top.pa.toLocaleString('en-US')} ${unit(role)}.`, evidence }
  }
  return { key: 'early', label: 'Too early to read', headline: `He has fewer than ${R.minLevelPa} ${unit(role)} at any one level in the table, so there is not enough yet to say.`, evidence }
}
