'use client'
// src/components/mlb-hub/UpdateRow.tsx
//
// One row of "Since you were last here", shared by the free and Pro bands: a headshot for a player (with his club's logo beside it) or the club's logo for a team, then the type tag, the line, and how old it is.
// Every row has a picture: when an update cannot be tied to a player or a club, the x9 mark stands in. The line links to the page the update came from. Props are plain data from /api/me/hub.
import Link from 'next/link'
import XMark from '@/components/XMark'
import { Headshot, TeamBadge } from '@/components/front-office/pitching/Avatar'
import type { HubUpdate, HubUpdateType } from '@/lib/mlb-hub/types'

const MUTE = '#8a8275'
const TAG: Record<HubUpdateType, string> = { roster: 'Roster move', form: 'Form', shape: 'Shape', location: 'Location', mix: 'Mix', prospect: 'Prospect', tracked: 'Tracked' }
const tag: React.CSSProperties = { display: 'inline-block', fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', background: '#EDEAE2', color: '#3a352c', padding: '3px 8px', borderRadius: 6 }

const todayET = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
function ageOf(date: string): string {
  const d = Math.round((Date.parse(`${todayET()}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`)) / 86_400_000)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`
}

function Pictures({ s }: { s: HubUpdate['subject'] }) {
  if (!s) return <span style={{ display: 'inline-flex', width: 34, height: 34, alignItems: 'center', justifyContent: 'center', fontSize: 18 }}><XMark size="22px" /></span>
  if (s.kind === 'team') return <TeamBadge id={s.id} size={34} disc={false} />
  return (
    <span style={{ position: 'relative', display: 'inline-flex', width: 44, height: 34 }}>
      <Headshot id={s.id} size={34} />
      {s.teamId ? <span style={{ position: 'absolute', right: 0, bottom: -2 }}><TeamBadge id={s.teamId} size={22} disc /></span> : null}
    </span>
  )
}

export default function UpdateRow({ u, withSample = false }: { u: HubUpdate; withSample?: boolean }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '44px 108px minmax(0,1fr) auto', gap: 12, alignItems: 'center', padding: '9px 0', borderTop: '1px solid #e7e2d8' }}>
      <Pictures s={u.subject} />
      <span style={{ ...tag, justifySelf: 'start' }}>{TAG[u.type]}</span>
      <Link href={u.href} style={{ color: '#1A1A1A', textDecoration: 'none', fontSize: 14.5, lineHeight: 1.4 }}>
        {u.text}{withSample && u.sample && <span style={{ color: MUTE }}> {u.sample}{/[.!?]$/.test(u.sample) ? '' : '.'}</span>}
      </Link>
      <span style={{ fontSize: 12.5, color: MUTE, whiteSpace: 'nowrap' }}>{ageOf(u.date)}</span>
    </div>
  )
}
