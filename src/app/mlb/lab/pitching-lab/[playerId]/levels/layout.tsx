// src/app/mlb/lab/pitching-lab/[playerId]/levels/layout.tsx
//
// The Levels tab is held back from the live site (src/lib/release-flags.ts): its address goes to the pitcher's Overview there.
// The page itself is a client component, so the check sits in this server layout.
import { redirect } from 'next/navigation'
import { PRERELEASE_HIDDEN } from '@/lib/release-flags'

export default async function LevelsLayout({ children, params }: { children: React.ReactNode; params: Promise<{ playerId: string }> }) {
  if (PRERELEASE_HIDDEN) {
    const { playerId } = await params
    redirect(`/mlb/lab/pitching-lab/${playerId}`)
  }
  return children
}
