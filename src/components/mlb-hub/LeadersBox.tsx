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
    <section aria-labelledby="hub-leaders-h" style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 12, padding: '16px 18px', boxShadow: '0 6px 22px rgba(92, 68, 42, 0.04)' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <div>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#C83B0E' }}>
            MLB Leaderboards
          </div>
          <h2 id="hub-leaders-h" style={{ ...sideTitle, marginTop: 2 }}>League Leaders</h2>
        </div>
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
