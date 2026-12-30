// src/app/mlb/lab/pitching-lab/[playerId]/profile/months/page.tsx: Month by month. Free except the game lines, which follow the pitch-log API's Pro split.
import MonthsView from '@/components/lab-profile/MonthsView'
import { canReadDeepData } from '@/lib/deep-look'
import { getMonths } from '@/lib/lab-profile/data'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  const data = await getMonths('pitching', Number(playerId), await canReadDeepData('pitching_lab', playerId))
  if (!data) return <p style={{ fontSize: 14 }}>No tracked MLB pitches stored for him yet.</p>
  return <MonthsView data={data} playerId={Number(playerId)} />
}
