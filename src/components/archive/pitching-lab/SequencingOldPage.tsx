'use client'

// src/app/mlb/lab/pitching-lab/[playerId]/sequencing/page.tsx
//
// Pitching Lab → Sequencing. Top: the Sequencing Lab's at-bat builder narrowed to him, beside the league (2026-12-08). Below:
// what was thrown after what, by result, location, count and hitter side. Built in SequenceLab from the season's
// per-pitch log. (The older SequenceExplorer.tsx is no longer used here.)

import { useEffect, useState } from 'react'
import SequenceLab from '@/components/pitching-lab/SequenceLab'
import AtBatBuilder from '@/components/sequencing-lab/AtBatBuilder'
import { labJson } from '@/lib/lab-log'
import type { PitcherPitchLog } from '@/lib/pitcher-pitch-log'
import { useParams } from 'next/navigation'
import { playerIdFromParam } from '@/lib/player-slug'
import { usePitchingLabData } from '@/lib/pitching-lab-context'

export default function SequencingPage() {
  const { data } = usePitchingLabData()
  // the pitcher id comes from the address, so a pitcher who has only pitched in the minors opens too (the MLB season data above may not exist for him)
  const params = useParams()
  const id = data?.id ?? playerIdFromParam(params.playerId)
  if (!Number.isInteger(id) || id <= 0) return null

  return (
    <>
      <PitcherAtBat id={id} name={data?.name ?? ''} />
      <div style={{ marginTop: 24 }}><SequenceLab id={id} role="pitcher" /></div>
    </>
  )
}

/** The Sequencing Lab's at-bat builder narrowed to this pitcher, with the league beside him. His hand comes from his (cached) pitch log. */
function PitcherAtBat({ id, name }: { id: number; name: string }) {
  const season = new Date().getFullYear()
  const [throws, setThrows] = useState<'L' | 'R' | null>(null)
  useEffect(() => {
    let off = false
    labJson<PitcherPitchLog & { error?: string }>(`/api/mlb/pitch-log?playerId=${id}&season=${season}`).then(j => { if (!off && j && !j.error && j.throws) setThrows(j.throws) }).catch(() => {})
    return () => { off = true }
  }, [id, season])
  if (!throws) return null
  return <AtBatBuilder season={season} pitcher={{ id, name: name || 'This pitcher', throws }} />
}
