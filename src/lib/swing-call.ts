// src/lib/swing-call.ts
// Pure client-safe Statcast pitch-call classifier shared by BatterSwingHeatmap and batter-pitch-log.

export type SwingCall = 'ball' | 'called_strike' | 'whiff' | 'foul' | 'in_play'

export function classifySwingCall(description: string | null): SwingCall | null {
  switch (description) {
    case 'ball': case 'blocked_ball': case 'pitchout': return 'ball'
    case 'called_strike': return 'called_strike'
    case 'swinging_strike': case 'swinging_strike_blocked': case 'missed_bunt': return 'whiff'
    case 'foul': case 'foul_tip': case 'foul_bunt': return 'foul'
    case 'hit_into_play': return 'in_play'
    default: return null
  }
}

export function isSwingCall(call: SwingCall | null): boolean {
  return call === 'whiff' || call === 'foul' || call === 'in_play'
}
