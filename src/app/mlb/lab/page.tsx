// src/app/mlb/lab/page.tsx
//
// The MLB Labs index (/mlb/lab). Lists every live, new and in-development lab from
// src/lib/nav/labsMenu.ts grouped into Pitching Tools, Batting Tools and Team Centric Tools.
// Warm editorial cream canvas, white 1px hairline cards, Red Hat Display only.

import Link from 'next/link'
import type { Metadata } from 'next'
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { LAB_GROUPS, LABS_MENU } from '@/lib/nav/labsMenu'
import { GREYED_OUT_LABS, PRERELEASE_HIDDEN } from '@/lib/release-flags'
import { C, SANS } from '@/components/team/ui'
import { pageMeta } from '@/lib/seo'

export const metadata: Metadata = pageMeta({
  title: 'MLB Labs: Pitching, Batting and Team Tools',
  description:
    'Interactive MLB analytics labs built on public Statcast and game data: Pitching Lab, Batting Lab, Pitch Shape Lab, Sequencing Lab, Spray Lab and Bullpen Lab.',
  path: '/mlb/lab',
})

export default function MlbLabsIndexPage() {
  const live = LABS_MENU.filter(i => i.status !== 'soon')
  const soon = LABS_MENU.filter(i => i.status === 'soon')

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <style>{`
        .labs-idx-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
        .labs-idx-card { background: ${C.card}; border: 1px solid ${C.line}; border-radius: 6px; padding: 20px; display: flex; flex-direction: column; gap: 10px; text-decoration: none; color: inherit; transition: border-color .15s ease; }
        .labs-idx-card:hover { border-color: ${C.orangeBorder}; }
        @media (max-width: 960px) { .labs-idx-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 600px) { .labs-idx-grid { grid-template-columns: 1fr; } }
      `}</style>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: 'Labs', path: '/mlb/lab' }]} />
      <SiteHeader variant="page" />
      <MLBSubNav />
      <div style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '32px 24px 72px' }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>
          MLB Labs
        </div>
        <h1 style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.08, margin: '6px 0 10px', color: C.ink }}>
          Interactive pitch, plate and roster tools
        </h1>
        <p style={{ fontSize: 15, lineHeight: 1.5, color: C.body, maxWidth: 720, margin: '0 0 32px' }}>
          Every lab reads stored Statcast and MLB game data with sample sizes beside each number. Open any tool to explore player profiles, league shapes and matchup context.
        </p>

        {LAB_GROUPS.map(group => {
          const items = live.filter(i => i.group === group.key)
          if (!items.length) return null
          return (
            <section key={group.key} style={{ marginBottom: 36 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', borderBottom: `1px solid ${C.lineStrong}`, paddingBottom: 8, marginBottom: 16 }}>
                <h2 style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.01em', margin: 0, color: C.ink }}>{group.label}</h2>
                <span style={{ fontSize: 12, fontWeight: 600, color: C.mute }}>{items.length} {items.length === 1 ? 'lab' : 'labs'}</span>
              </div>
              <div className="labs-idx-grid">
                {items.map(item => (
                  <Link key={item.href} href={item.href} className="labs-idx-card">
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontSize: 18, fontWeight: 800, color: C.ink }}>{item.label}</span>
                      {(item.badge || item.status === 'new') && (
                        <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.orangeText }}>
                          {item.badge ?? 'New'}
                        </span>
                      )}
                    </div>
                    {item.question && (
                      <div style={{ fontSize: 14, fontWeight: 700, color: C.ink, lineHeight: 1.35 }}>{item.question}</div>
                    )}
                    <p style={{ fontSize: 13, lineHeight: 1.5, color: C.body, margin: 0 }}>
                      {item.opener ?? item.blurb ?? ''}
                    </p>
                    {item.tabs && item.tabs.length > 0 && (
                      <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: `1px solid ${C.line}`, fontSize: 12, color: C.mute, lineHeight: 1.4 }}>
                        {item.tabs.join(' · ')}
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            </section>
          )
        })}

        {soon.length > 0 && (
          <section style={{ marginTop: 40, paddingTop: 24, borderTop: `1px solid ${C.lineStrong}` }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.mute, marginBottom: 12 }}>
              In development
            </div>
            <div className="labs-idx-grid">
              {soon.map(item => {
                const isGreyed = GREYED_OUT_LABS.includes(item.href)
                const inner = (
                  <>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontSize: 16, fontWeight: 800, color: isGreyed ? C.mute : C.ink }}>{item.label}</span>
                      <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>Coming soon</span>
                    </div>
                    {item.blurb && <p style={{ fontSize: 13, lineHeight: 1.45, color: isGreyed ? C.mute : C.body, margin: 0 }}>{item.blurb}</p>}
                  </>
                )
                if (isGreyed && PRERELEASE_HIDDEN) {
                  return (
                    <div
                      key={item.href}
                      aria-disabled="true"
                      className="labs-idx-card"
                      style={{ background: C.sand, opacity: 0.54, cursor: 'not-allowed', userSelect: 'none' }}
                    >
                      {inner}
                    </div>
                  )
                }
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="labs-idx-card"
                    style={{ background: C.sand, opacity: isGreyed ? 0.62 : 1 }}
                  >
                    {inner}
                  </Link>
                )
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
