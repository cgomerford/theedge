// src/components/mlb-hub/LeadersBox.tsx
//
// One leaders box for the side column, from HubSnapshot.leaders. It says which board it is (the regular season or the postseason, as the snapshot recorded) in a note under the list, so the numbers
// are never mistaken for the other one, and hands the groups to LeaderStory (the only client piece: the 15-second story timing). Server component, no data of its own.
// No leaders in the snapshot (job not run, MLB API down): an empty state, never old or invented numbers.
import Link from 'next/link'
import LeaderStory from './LeaderStory'
import { link, sideTitle } from './style'
import type { HubLeaders } from '@/lib/mlb-hub/types'

export default function LeadersBox({ leaders }: { leaders: HubLeaders }) {
  const has = !!leaders && leaders.groups.some(g => g.rows.length > 0)
  return (
    <section aria-labelledby="hub-leaders-h" style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: '16px 18px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <h2 id="hub-leaders-h" style={sideTitle}>Leaders</h2>
        <Link href="/mlb/stats" style={link}>Full boards →</Link>
      </div>
      {has && leaders ? (
        <>
          <LeaderStory groups={leaders.groups} note={`${leaders.season} ${leaders.board === 'postseason' ? 'postseason' : 'regular season'}`} />
        </>
      ) : (
        <p style={{ margin: 0, fontSize: 14, color: '#5b5347' }}>Leaders are not available right now.</p>
      )}
    </section>
  )
}
