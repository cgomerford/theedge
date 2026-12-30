// src/components/pitching-lab/h2hPA.ts: one matchup's pitches grouped into plate appearances. Shared by MatchupLab and H2HRecord.
import type { RawPitch } from '@/lib/pitcher-pitch-log'

export type PA = { key: string; date: string; inning: number | null; runners: string; pitches: RawPitch[]; event: string | null; kind: 'hit' | 'hr' | 'k' | 'bb' | 'out' | 'open'; text: string }

export const label = (e: string) => e.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())

export function resCode(d: string | null): string {
  switch (d) {
    case 'ball': case 'blocked_ball': case 'intent_ball': case 'pitchout': case 'automatic_ball': return 'B'
    case 'called_strike': case 'automatic_strike': return 'CS'
    case 'swinging_strike': case 'swinging_strike_blocked': case 'missed_bunt': case 'foul_tip': return 'SS'
    case 'foul': case 'foul_bunt': return 'F'
    case 'hit_into_play': return 'IP'
    case 'hit_by_pitch': return 'HBP'
    default: return ''
  }
}
export const resWord: Record<string, string> = { B: 'Ball', CS: 'Called strike', SS: 'Swinging strike', F: 'Foul', IP: 'In play', HBP: 'Hit by pitch' }

export function buildPAs(pitches: RawPitch[]): PA[] {
  const by = new Map<string, RawPitch[]>()
  for (const p of pitches) {
    if (p.gamePk == null || p.atBatNumber == null) continue
    const k = `${p.gamePk}-${p.atBatNumber}`
    if (!by.has(k)) by.set(k, [])
    by.get(k)!.push(p)
  }
  const out: PA[] = []
  for (const [key, ps] of by) {
    ps.sort((a, b) => (a.pitchNumber ?? 0) - (b.pitchNumber ?? 0))
    const first = ps[0], last = ps[ps.length - 1]
    const ended = last.wobaDen != null && last.wobaDen > 0
    const ev = ended ? last.result ?? '' : ''
    let kind: PA['kind'] = 'open', text = 'No result recorded'
    if (ended) {
      if (ev === 'home_run') { kind = 'hr'; text = 'Home run' }
      else if (last.isHit) { kind = 'hit'; text = label(ev) }
      else if (ev.startsWith('strikeout')) { kind = 'k'; text = `Strikeout ${last.description === 'called_strike' ? 'looking' : 'swinging'}` }
      else if (ev === 'walk' || ev === 'intent_walk' || ev === 'hit_by_pitch') { kind = 'bb'; text = label(ev) }
      else { kind = 'out'; text = label(ev || 'Out') }
    }
    const r = [first.onBase.first ? '1B' : '', first.onBase.second ? '2B' : '', first.onBase.third ? '3B' : ''].filter(Boolean).join(' ')
    out.push({ key, date: first.date, inning: first.inning, runners: r || 'Bases empty', pitches: ps, event: ev || null, kind, text })
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.key < b.key ? 1 : -1))
}
