'use client'

// src/app/mlb/lab/pitching-lab/[playerId]/(pro)/h2h/page.tsx
//
// Canonical Pitching Lab H2H tab: record view and matchup network inside ShapeFrame + ProGate.

import MatchupLab from '@/components/pitching-lab/MatchupLab'
import { usePitchingLabData } from '@/lib/pitching-lab-context'
import { C } from '@/components/team/ui'

export default function H2HPage() {
  const { data, failed } = usePitchingLabData()
  if (failed) return <p style={{ padding: 48, textAlign: 'center', fontSize: 13, color: C.mute }}>Couldn&apos;t load this pitcher&apos;s data right now.</p>
  if (data === null) return <p style={{ padding: 48, textAlign: 'center', fontSize: 13, color: C.mute }}>Loading…</p>
  return <MatchupLab id={data.id} name={data.name} role="pitcher" record />
}
