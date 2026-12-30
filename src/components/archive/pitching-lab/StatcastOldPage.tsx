'use client'

import StatcastTabView from '@/components/labs/StatcastTabView'
import { usePitchingLabData } from '@/lib/pitching-lab-context'

export default function PitcherStatcastPage() {
  const { data, failed } = usePitchingLabData()

  if (failed) return <div style={{ padding: '48px 0', textAlign: 'center', fontSize: 13, color: '#7B7266' }}>Could not load this pitcher&apos;s data right now.</div>
  if (data === null) return <div style={{ padding: '48px 0', textAlign: 'center', fontSize: 13, color: '#7B7266' }}>Loading…</div>

  return <StatcastTabView playerId={data.id} role="pitcher" playerName={data.name} />
}
