// src/components/lab-profile/SnapshotView.tsx  (server component)
//
// Profile tab 1, Snapshot. Reads everything, then hands plain data to SnapshotBoard (layout D). A pitcher's story pictures (Pro) are at the end, where the header's Story image button lands.
import { innings, shortDate, type Role } from '@/lib/lab-profile/stats'
import { getSeasonProfile, getSnapshotLog } from '@/lib/lab-profile/data'
import { getCareer } from '@/lib/lab-profile/career'
import { POOL_MIN } from '@/lib/lab-profile/metrics'
import { getPitcherKpis } from '@/lib/pitching-lab/kpis'
import { isProViewer } from '@/lib/require-pro'
import { MLB_TEAMS } from '@/lib/teams'
import { StoryCard } from './OldPanels'
import { ProfileStyles } from './parts'
import SnapshotBoard from './SnapshotBoard'

export default async function SnapshotView({ role, playerId, base }: { role: Role; playerId: number; base: string }) {
  const isPro = await isProViewer()
  const [s, log, career, kpis] = await Promise.all([getSeasonProfile(role, playerId), getSnapshotLog(role, playerId), getCareer(role, playerId), role === 'pitching' && isPro ? getPitcherKpis(playerId) : null])
  if (!s) return <div className="lp"><ProfileStyles /><div className="lp-empty">No MLB season line for him yet.</div></div>
  const club = MLB_TEAMS.find(t => t.id === s.teamId)
  const subject = { id: playerId, name: s.name, age: s.stats.age ?? null, teamId: club?.id ?? null, teamName: club?.name ?? null, teamColor: club?.primary_color ?? null, teamText: club?.text_on_primary ?? null }
  return (
    <>
      <SnapshotBoard key={playerId} role={role} s={s} log={log} career={career} base={base} />
      <div className="lp" style={{ marginTop: 32 }}>
        <ProfileStyles />
        {role === 'pitching' && <div id="story" style={{ scrollMarginTop: 80 }}><StoryCard isPro={isPro} shape={isPro ? log?.shape ?? null : null} kpis={kpis} season={s.season} subject={subject} /></div>}
        <p className="lp-src">{s.season} MLB regular season{log ? ` through ${shortDate(log.through)}` : ''}. Season and career lines: MLB Stats API. Expected results, contact, whiff, speed, bat speed and fielding: Baseball Savant. Percentiles are worked out here against {s.poolN} {role === 'pitching' ? 'pitchers' : 'hitters'} with {POOL_MIN[role].text}, a tie counting half{s.inPool ? '' : `; he has ${role === 'pitching' ? `${innings(s.stats.outs ?? 0)} innings` : `${Math.round(s.sample)}`}, so his marks are dashed`}. Recent games, splits, at-bat endings and charts come from tracked pitches{log ? ` (${log.a.pa} plate appearances)` : ''}; intentional walks are not in them.</p>
      </div>
    </>
  )
}
