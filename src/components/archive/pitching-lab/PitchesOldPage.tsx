// src/app/mlb/lab/pitching-lab/[playerId]/profile/pitches/page.tsx. Free except runners, innings and times through the order, which follow the pitch-log API's Pro split.
import PitchesView from '@/components/lab-profile/PitchesView'
import { canReadDeepData } from '@/lib/deep-look'
import { isProViewer } from '@/lib/require-pro'
import { getPitches } from '@/lib/lab-profile/data'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  const isPro = await isProViewer()
  const data = await getPitches('pitching', Number(playerId), await canReadDeepData('pitching_lab', playerId))
  if (!data) return <p style={{ fontSize: 14 }}>No tracked MLB pitches stored for him yet.</p>
  return <PitchesView data={data} playerId={Number(playerId)} isPro={isPro} />
}
