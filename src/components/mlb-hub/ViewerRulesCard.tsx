'use client'
// src/components/mlb-hub/ViewerRulesCard.tsx
//
// Top of the side column for a Pro viewer: the watchlist rules they have on ("5 rules on", plus the email schedule once a setting exists). The link goes to the watchlist rules page (/me/rules). Nothing shows for anyone else: the tier comes from the /api/me/hub answer, so there is no isPro prop to default to true.
import Link from 'next/link'
import { link, sideTitle } from './style'
import { useHubViewer } from './HubViewerProvider'

export default function ViewerRulesCard() {
  const { viewer } = useHubViewer()
  if (viewer?.tier !== 'pro') return null
  const r = viewer.rules
  return (
    <section aria-labelledby="hub-rules-h" className="hub-si" style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: '16px 18px' }}>
      <h2 id="hub-rules-h" style={sideTitle}>Watchlist rules</h2>
      {r.count > 0 ? (
        <>
          <p style={{ margin: '6px 0 8px', fontSize: 14, color: '#3a352c' }}>{`${r.count} rule${r.count === 1 ? '' : 's'} on${r.email && r.email !== 'off' ? ` · email ${r.email}` : ''}`}</p>
          <ul style={{ margin: '0 0 10px', paddingLeft: 18, listStyle: 'disc', display: 'grid', gap: 5, fontSize: 13.5, lineHeight: 1.4, color: '#3a352c' }}>
            {r.items.slice(0, 5).map(t => <li key={t}>{t}</li>)}
          </ul>
          {r.count > 5 && <p style={{ margin: '0 0 10px', fontSize: 12.5, color: '#8a8275' }}>and {r.count - 5} more</p>}
        </>
      ) : (
        <p style={{ margin: '6px 0 8px', fontSize: 14, color: '#3a352c' }}>No rules yet. A rule tells you when a pitcher’s shape or a hitter’s spray moves past a range you choose.</p>
      )}
      <Link href="/me/rules" style={link}>{r.count > 0 ? 'Edit rules →' : 'Set a rule →'}</Link>
    </section>
  )
}
