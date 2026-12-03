'use client'
// src/components/mlb-hub/ProBand.tsx
//
// The personal band for a Pro viewer (mockup hub-pro): "Since you were last here" (up to three updates of any type, newest first, each with its numbers and sample as the stored signal gives them and a link to the
// lab view it came from) and "Who to watch" (their pitchers who are tonight's probable starters). No selling anywhere. The viewer's data arrives as props from /api/me/hub; nothing is fetched here.
// "N new" counts the updates dated after this browser's last visit to the hub (kept in localStorage; no server-side last-visit time exists), or all of them on a first visit.
// There is no isPro prop to default: the viewer is typed HubViewerPro, so this cannot be given a free viewer.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import FollowCards from './FollowCards'
import UpdateRow from './UpdateRow'
import { h2, head, kicker, link } from './style'
import type { HubViewerPro } from '@/lib/mlb-hub/types'

const MUTE = '#8a8275'
const VISIT = 'x9.hub.lastVisit'

const todayET = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
export default function ProBand({ viewer }: { viewer: HubViewerPro }) {
  const [last, setLast] = useState<string | null | undefined>(undefined)   // undefined until the browser has been asked
  useEffect(() => {
    // the previous visit is read once per tab session (kept in sessionStorage) so a second effect run, or a re-render, cannot read the stamp this visit just wrote
    let prev: string | null = null
    try {
      const seen = sessionStorage.getItem(`${VISIT}.prev`)
      if (seen !== null) prev = seen === 'none' ? null : seen
      else { prev = localStorage.getItem(VISIT); sessionStorage.setItem(`${VISIT}.prev`, prev ?? 'none') }
      localStorage.setItem(VISIT, todayET())
    } catch { /* no storage: every update counts as new */ }
    setLast(prev)
  }, [])
  const updates = viewer.updates.slice(0, 3)
  const fresh = last === undefined ? 0 : viewer.updates.filter(u => !last || u.date > last).length
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/New_York' })
  return (
    <section aria-labelledby="hub-band-h" style={{ display: 'grid', gap: 28, alignContent: 'start' }}>
      <div>
        <div style={head}>
          <div><p style={kicker}>Your MLB · {date}{fresh > 0 ? ` · ${fresh} new` : ''}</p><h2 id="hub-band-h" style={h2}>Since you were last here</h2></div>
          <Link href="/me" style={link}>Open My x9Lab →</Link>
        </div>
        {updates.length > 0 ? updates.map(u => <UpdateRow key={u.id} u={u} withSample />) : <p style={{ margin: 0, padding: '12px 0', borderTop: '1px solid #e7e2d8', fontSize: 15, color: '#5b5347' }}>Nothing has moved past your players&apos; usual ranges since your last visit.</p>}
      </div>
      {viewer.follows.length > 0 && (
        <div>
          <div style={head}>
            <div><p style={kicker}>Your follows</p><h2 style={h2}>Your follows today</h2></div>
            <Link href="/me" style={link}>My x9Lab · {viewer.followsTotal} follow{viewer.followsTotal === 1 ? '' : 's'} →</Link>
          </div>
          <FollowCards follows={viewer.follows} followsTotal={viewer.followsTotal} />
        </div>
      )}
      {viewer.pitchersTonight.length > 0 && (
        <div>
          <div style={head}><div><p style={kicker}>Your pitchers tonight</p><h2 style={h2}>Who to watch</h2></div></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
            {viewer.pitchersTonight.map(p => (
              <div key={p.id} style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: '12px 16px', display: 'grid', gap: 6, alignContent: 'start' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                  <Link href={p.href} style={{ color: '#1A1A1A', textDecoration: 'none', fontWeight: 800, fontSize: 17 }}>{p.name}</Link>
                  <span style={{ fontSize: 12.5, color: MUTE, whiteSpace: 'nowrap' }}>{p.opponent} · {p.timeLabel}</span>
                </div>
                {p.watch && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.4, color: '#3a352c' }}>{p.watch}</p>}
                <Link href={`/mlb/${p.slug}`} style={{ ...link, fontSize: 13.5, justifySelf: 'start' }}>Pre-game read and shape card →</Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
