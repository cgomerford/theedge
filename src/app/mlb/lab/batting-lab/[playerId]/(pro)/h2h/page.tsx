'use client'

// src/app/mlb/lab/batting-lab/[playerId]/(pro)/h2h/page.tsx
//
// Canonical Batting Lab H2H tab matching Pitching Lab's H2H Record view + Career Map + Pitchers + Clubs + Ballparks.

import MatchupLab from '@/components/pitching-lab/MatchupLab'
import { C } from '@/components/team/ui'
import { useBattingLabData } from '@/lib/batting-lab-context'

export default function BattingH2HPage() {
  const { data, failed } = useBattingLabData()
  if (failed) return <p style={{ padding: 48, textAlign: 'center', fontSize: 13, color: C.mute }}>Couldn&apos;t load this hitter&apos;s data right now.</p>
  if (data === null) return <p style={{ padding: 48, textAlign: 'center', fontSize: 13, color: C.mute }}>Loading…</p>
  return <MatchupLab id={data.id} name={data.name} role="batter" record />
}
