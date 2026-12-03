// src/lib/similar-pitchers/trade.ts
//
// The words on the trade-reaction card: the three plainest reasons he matches his closest comp, chosen from the measures they share (the smallest differences, each measured against its tolerance), so a reader sees WHY
// before any chart. Pure functions; describes pitches already thrown.
import { pitchLabel } from '@/lib/lab/pitch-meta'
import type { Comp, CompsData } from './types'

const TOL = { arm: 4, velo: 1, ivb: 2, hb: 2 } as const
type Reason = { text: string; score: number }

/** up to `n` short reasons, closest first: "Arm angle 55° vs 54°", "Four-seam 94.8 vs 94.1 mph", "Same pitch mix: four-seam, changeup, cutter, curveball" */
export function reasons(data: CompsData, comp: Comp, n = 3): string[] {
  const t = data.target
  const out: Reason[] = []
  if (t.delivery.arm != null && comp.delivery.arm != null) out.push({ text: `Arm angle ${Math.round(t.delivery.arm)}° vs ${Math.round(comp.delivery.arm)}°`, score: Math.abs(t.delivery.arm - comp.delivery.arm) / TOL.arm })
  for (const l of comp.lines) {
    const a = l.mine, b = l.theirs
    if (!b) continue
    const name = pitchLabel(l.type)
    if (a.velo != null && b.velo != null) out.push({ text: `${name} ${a.velo.toFixed(1)} vs ${b.velo.toFixed(1)} mph`, score: Math.abs(a.velo - b.velo) / TOL.velo + (1 - l.usage) })
    if (a.ivb != null && b.ivb != null && a.hb != null && b.hb != null) {
      const d = Math.max(Math.abs(a.ivb - b.ivb) / TOL.ivb, Math.abs(a.hb - b.hb) / TOL.hb)
      out.push({ text: `${name} moves the same way (${a.ivb.toFixed(0)} in ride, ${Math.abs(a.hb).toFixed(0)} in run vs ${b.ivb.toFixed(0)} and ${Math.abs(b.hb).toFixed(0)})`, score: d + (1 - l.usage) })
    }
  }
  const mine = Object.keys(t.mix), theirs = Object.keys(comp.mix)
  const shared = mine.filter(k => theirs.includes(k))
  if (shared.length >= 3 && shared.length === mine.length) out.push({ text: `Same ${shared.length}-pitch mix: ${shared.map(k => pitchLabel(k).toLowerCase()).join(', ')}`, score: 0.6 })
  out.sort((x, y) => x.score - y.score)
  // one reason per pitch type at most, so the three say different things
  const seen = new Set<string>(), pick: string[] = []
  for (const r of out) {
    const key = r.text.split(' ')[0]
    if (seen.has(key)) continue
    seen.add(key); pick.push(r.text)
    if (pick.length === n) break
  }
  return pick
}
