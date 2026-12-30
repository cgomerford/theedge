// src/app/mlb/lab/pitching-lab/[playerId]/at/[level]/page.tsx
//
// The Pitching Lab overview at one level (aaa, aa, higha, a, rk, winter).
// next.config.ts rewrites <lab address>?level=<key> here; marked noindex so level query variants
// never compete with the canonical Overview in search engines.

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { LEVELS } from '@/lib/levels'
import { noindex } from '@/lib/seo'
import PitchingLabOverviewView from '../../OverviewView'

export const metadata: Metadata = noindex()
export const revalidate = 86400
export async function generateStaticParams() { return [] }

export default async function PitchingLabLevelPage({ params }: { params: Promise<{ playerId: string; level: string }> }) {
  const { playerId, level } = await params
  if (!/^\d{5,7}$/.test(playerId) || !LEVELS.some(l => l.key === level)) {
    notFound()
  }
  return <PitchingLabOverviewView playerId={playerId} level={level} />
}
