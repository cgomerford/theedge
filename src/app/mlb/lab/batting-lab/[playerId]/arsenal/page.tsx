// src/app/mlb/lab/batting-lab/[playerId]/arsenal/page.tsx
//
// Canonical Batting Lab "vs pitch type" tab: 3D spinning baseballs, animated 2D pitch flight & 3D spin axis,
// and complete batting details (production, expected, discipline, contact quality, and Hawk-Eye swing mechanics).

import HitterArsenalBoard from '@/components/lab-profile/HitterArsenalBoard'
import { getHitterArsenal } from '@/lib/lab-profile/hitter-arsenal'
import { playerIdFromParam } from '@/lib/player-slug'
import { isProViewer } from '@/lib/require-pro'

export const dynamic = 'force-dynamic'

export default async function VsArsenalPage({ params }: { params: Promise<{ playerId: string }> }) {
  const id = playerIdFromParam((await params).playerId)
  const [data, isPro] = await Promise.all([getHitterArsenal(id), isProViewer()])
  if (!data) return <p style={{ fontSize: 14, color: '#6E6E73' }}>No tracked MLB pitches stored for him yet.</p>
  return <HitterArsenalBoard data={data} isPro={isPro} />
}
