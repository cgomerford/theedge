'use client'
// src/components/me/v2/SinceFeed.tsx: "Since you were last here", the top of My x9Lab v2. One calm list of everything that changed for your follows: form signals and results-vs-contact flags,
// each player's last game, each club's last result, and roster moves. Filter All / Players / Teams, unread dots (same "seen" store as the bell), and a "Show all" fold. The server builds the
// items (including the avatar node) from real rows only; an empty list says you are caught up. Watch alerts (arm angle, shape) will appear here as another kind once their tables exist.
import { useState } from 'react'
import Link from 'next/link'
import { SANS } from '../ui'
import { useSeen } from './seen'

export type FeedItem = { id: string; kind: 'player' | 'team'; tone: 'good' | 'warn' | 'info'; tag: string; who: string; title: string; detail: string; date: string | null; href: string | null; avatar: React.ReactNode }
const TONE = { good: '#1D9E75', warn: '#3F7CC4', info: '#E0A800' } as const
const days = (d: string) => Math.round((Date.now() - new Date(`${d}T12:00:00Z`).getTime()) / 86400000)
const when = (d: string | null) => (d == null ? 'This season' : days(d) <= 0 ? 'Today' : days(d) === 1 ? 'Yesterday' : `${days(d)} days ago`)
const SEG = [['all', 'All'], ['player', 'Players'], ['team', 'Teams']] as const

export default function SinceFeed({ items }: { items: FeedItem[] }) {
  const { seen, markSeen } = useSeen()
  const [f, setF] = useState<'all' | 'player' | 'team'>('all')
  const [all, setAll] = useState(false)
  const shown = items.filter(i => f === 'all' || i.kind === f)
  const rows = all ? shown : shown.slice(0, 6)
  const fresh = (i: FeedItem) => seen != null && !seen.includes(i.id)
  const unread = items.filter(fresh).length
  const players = items.filter(i => i.kind === 'player').length, teams = items.length - players
  return (
    <section id="since" aria-label="Since you were last here" style={{ scrollMarginTop: 90, background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: '26px 26px 20px', boxShadow: '0 1px 2px rgba(26,26,26,.04), 0 12px 32px rgba(26,26,26,.05)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 'clamp(26px, 3vw, 34px)', fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.08, color: '#1A1A1A', fontFamily: SANS }}>Since you were last here</h2>
          <p style={{ margin: '6px 0 0', fontSize: 14.5, color: '#8a8275' }}>{items.length === 0 ? 'You are all caught up.' : `${items.length} update${items.length === 1 ? '' : 's'} · ${players} on players · ${teams} on clubs${unread ? ` · ${unread} new` : ''}`}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div role="tablist" aria-label="Filter updates" style={{ display: 'flex', gap: 2, padding: 3, borderRadius: 8, background: '#f1eee6' }}>
            {SEG.map(([k, l]) => <button key={k} role="tab" aria-selected={f === k} type="button" onClick={() => { setF(k); setAll(false) }} style={{ padding: '6px 15px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 700, fontFamily: SANS, background: f === k ? '#fff' : 'transparent', color: f === k ? '#1A1A1A' : '#8a8275', boxShadow: f === k ? '0 1px 3px rgba(26,26,26,.12)' : 'none' }}>{l}</button>)}
          </div>
          {unread > 0 && <button type="button" onClick={() => markSeen(items.map(i => i.id))} style={{ background: 'none', border: 'none', color: '#FF5722', fontSize: 13, fontWeight: 800, cursor: 'pointer', fontFamily: SANS }}>Mark all seen</button>}
        </div>
      </div>

      {rows.length === 0 ? <p style={{ margin: '22px 0 6px', fontSize: 15, color: '#8a8275' }}>{items.length === 0 ? 'Nothing new for your follows in the last 30 days.' : `No ${f} updates.`}</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 380px), 1fr))', gap: '2px 28px', marginTop: 20 }}>
          {rows.map(i => {
            const body = (
              <div style={{ display: 'grid', gridTemplateColumns: '46px minmax(0,1fr)', gap: 14, padding: '14px 0', borderTop: '1px solid #f1eee6', alignItems: 'start' }}>
                <span style={{ position: 'relative', width: 46, height: 46, display: 'block' }}>{i.avatar}</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: '#8a8275', fontWeight: 700 }}>
                    {fresh(i) && <span aria-label="New" style={{ width: 8, height: 8, borderRadius: 4, background: '#FF5722', flex: 'none' }} />}
                    <span style={{ color: TONE[i.tone], textTransform: 'uppercase', letterSpacing: '.08em', fontSize: 10.5, fontWeight: 800 }}>{i.tag}</span>
                    <span>· {when(i.date)}</span>
                  </div>
                  <div style={{ fontSize: 15.5, fontWeight: 700, lineHeight: 1.3, color: '#1A1A1A', marginTop: 3, letterSpacing: '-0.005em' }}>{i.title}</div>
                  <div style={{ fontSize: 13, color: '#8a8275', lineHeight: 1.45, marginTop: 3 }}>{i.detail}</div>
                </div>
              </div>
            )
            return i.href ? <Link key={i.id} href={i.href} onClick={() => markSeen([i.id])} style={{ color: 'inherit', textDecoration: 'none' }}>{body}</Link> : <div key={i.id}>{body}</div>
          })}
        </div>
      )}
      {shown.length > 6 && <button type="button" onClick={() => setAll(a => !a)} style={{ marginTop: 6, background: 'none', border: 'none', color: '#FF5722', fontSize: 13.5, fontWeight: 800, cursor: 'pointer', padding: '8px 0', fontFamily: SANS }}>{all ? 'Show fewer' : `Show all ${shown.length}`}</button>}
      <p style={{ margin: '10px 0 0', fontSize: 11.5, color: '#a89e8c' }}>Sources: your active watch rules, MLB transactions and schedule, latest form signals, and Savant results-vs-contact gaps (last 30 days).</p>
    </section>
  )
}
