'use client'

import { useParams } from 'next/navigation'
import PitchSetupLab from '@/components/pitching-lab/PitchSetupLab'
import { usePitchingLabData } from '@/lib/pitching-lab-context'
import { playerIdFromParam } from '@/lib/player-slug'

export default function PitcherSetupPage() {
  const { data } = usePitchingLabData()
  const params = useParams()
  const id = data?.id ?? playerIdFromParam(params.playerId)
  if (!Number.isInteger(id) || id <= 0) return null

  return <PitchSetupLab playerId={id} playerName={data?.name ?? undefined} />
}
