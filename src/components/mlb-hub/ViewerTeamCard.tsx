'use client'
// src/components/mlb-hub/ViewerTeamCard.tsx
//
// The signed-in person's team, at the top of the side column: record, next game and last result (the same figures My x9Lab shows for the club). With nothing coming up (the offseason) the last game of the season is
// shown with a link to its post-game report, so the card is never an empty box. Hidden for everyone else and when no team is followed.
import Link from 'next/link'
import { TeamBadge } from '@/components/front-office/pitching/Avatar'
import { sideTitle, link } from './style'
import { useHubViewer } from './HubViewerProvider'

const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export default function ViewerTeamCard() {
  const { viewer } = useHubViewer()
  const t = viewer?.team
  if (!t) return null
  return (
    <section aria-labelledby="hub-team-h" className="hub-si" style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: '16px 18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <TeamBadge id={t.id} size={36} disc={false} />
        <div style={{ minWidth: 0 }}><h2 id="hub-team-h" style={sideTitle}>{t.name.split(' ').slice(-1)[0]}</h2><div style={{ fontSize: 12.5, color: '#8a8275' }}>Your team{t.record ? ` · ${t.record}` : ''}</div></div>
      </div>
      <div style={{ display: 'grid', gap: 4, margin: '10px 0', fontSize: 14, color: '#3a352c' }}>
        {t.next && <div><b>Next:</b> {t.next.label} · {short(t.next.date)}</div>}
        {t.last?.result && <div><b>Last:</b> {t.last.result} · {short(t.last.date)}</div>}
        {!t.next && !t.last && <div style={{ color: '#8a8275' }}>No games on file right now.</div>}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
        {t.next ? <Link href={`/mlb/${t.next.slug}`} style={link}>Pre-game read →</Link> : t.last ? <Link href={`/mlb/${t.last.slug}/postgame`} style={link}>Post-game report →</Link> : null}
        <Link href={`/mlb/teams/${t.slug}`} style={link}>Team page →</Link>
      </div>
    </section>
  )
}
