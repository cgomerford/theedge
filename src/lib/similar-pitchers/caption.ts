// src/lib/similar-pitchers/caption.ts
//
// The post text that goes with the trade-reaction card: written from the comps on screen, descriptive only (who his pitches are closest to), with a link to the page. No prediction, no grade of the move.
import { pitchLabel } from '@/lib/lab/pitch-meta'
import type { CompsData } from './types'

const last = (n: string | null) => (n ?? '').split(' ').slice(-1)[0]

export function buildCaption(data: CompsData, mults: Record<string, number>, origin = 'https://xlab9.com'): string {
  const t = data.target
  const nm = t.name ?? 'He'
  const overall = data.comps.slice(0, 3).map(c => `${c.name}${c.team ? ` (${c.team})` : ''}`)
  const lines: string[] = [data.comps[0] ? `${nm} throws like ${data.comps[0].name}${data.comps[0].team ? ` (${data.comps[0].team})` : ''}.` : `${nm}: who he throws like (${data.season}).`]
  if (overall.length > 1) lines.push(`Also close: ${overall.slice(1).join(', ')}.`)
  for (const p of t.pitches.slice(0, 3)) {
    const g = p.grid
    if (!g) continue
    const m = mults[p.type] ?? g.mults[0]
    const c = g.comps.find(x => x.pass <= m + 1e-9) ?? g.comps[0]
    if (c) lines.push(`${pitchLabel(p.type)}: closest to ${last(c.name)}'s (${(p.velo ?? 0).toFixed(1)} mph, ${p.ivb != null ? p.ivb.toFixed(0) : '—'} in ride).`)
  }
  lines.push(`Release point, extension, speed, shape, usage and location, pitch by pitch: ${origin}/mlb/lab/pitching-lab/${t.id}/similar`)
  return lines.join('\n')
}
