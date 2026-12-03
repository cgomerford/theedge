'use client'
// src/components/mlb-hub/ViewerFarm.tsx
//
// The farm strip for whoever is looking. The page passes the farm WITHOUT its pitch list, so the cached page HTML never contains Pro data; a Pro viewer's pitch list arrives from /api/me/hub and is put back
// here, which turns on the Pro column of FarmStrip. Everyone else sees the card with no numbers.
import FarmStrip from './FarmStrip'
import { useHubViewer } from './HubViewerProvider'
import type { HubFarm } from '@/lib/mlb-hub/types'

export default function ViewerFarm({ farm }: { farm: Omit<HubFarm, 'pitches'> }) {
  const { viewer } = useHubViewer()
  const isPro = viewer?.tier === 'pro'
  return <FarmStrip farm={{ ...farm, pitches: isPro ? viewer.farmPitches : [] }} isPro={isPro} />
}
