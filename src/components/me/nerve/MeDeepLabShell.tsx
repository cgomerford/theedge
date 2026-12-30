'use client'

// src/components/me/nerve/MeDeepLabShell.tsx
//
// Shared Pitching-Lab-style frame for all My x9Lab Deep Labs (/me/trends, /me/compare,
// /me/graphs, /me/rules, /me/settings):
// - 5px top-bordered Command Stage (primary club color or x9 orange) with ballpark wash
// - Two-group interactive tap-for-definition KPI strip
// - Unified 176px grouped Left Navigation Rail (Desk / Workspace / Deep labs)
// - Mobile-first 390px responsive collapse with 44px+ tap targets
import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { C, SANS } from '@/components/team/ui'
import { teamLogoUrl } from '@/lib/mlb'
import { NERVE_CSS } from './nerveCss'
import type { NerveHeaderKpi } from './MeNerveHeader'

export type DeepLabId = 'fantasy' | 'trends' | 'compare' | 'graphs' | 'rules' | 'settings'

const RAIL_GROUPS: {
  group: string
  items: { id: string; label: string; href: string; pro?: boolean }[]
}[] = [
  {
    group: 'Desk',
    items: [
      { id: 'desk-overview', label: 'Slate and games', href: '/me#desk-overview' },
      { id: 'gm-franchise', label: 'GM franchise', href: '/me#gm-franchise' },
      { id: 'trading-desk', label: 'Trading desk', href: '/me#trading-desk' },
      { id: 'pitch-shape', label: 'Pitcher heatmap', href: '/me#pitch-shape' },
      { id: 'fantasy-desk', label: 'Fantasy desk', href: '/me#fantasy-desk' },
      { id: 'geo-map', label: 'Roster map', href: '/me#geo-map' },
    ],
  },
  {
    group: 'Workspace',
    items: [
      { id: 'tool-suite', label: 'x9Lab tools', href: '/me#tool-suite' },
      { id: 'alerts-wire', label: 'Alerts and wire', href: '/me#alerts-wire' },
      { id: 'notebook', label: 'Analysis notebook', href: '/me#notebook' },
      { id: 'saved-charts', label: 'Saved charts', href: '/me#saved-charts' },
    ],
  },
  {
    group: 'Deep labs',
    items: [
      { id: 'fantasy', label: 'Fantasy HQ', href: '/me/fantasy' },
      { id: 'trends', label: 'Player trends', href: '/me/trends' },
      { id: 'compare', label: 'Compare follows', href: '/me/compare', pro: true },
      { id: 'graphs', label: 'League and graphs', href: '/me/graphs' },
      { id: 'rules', label: 'Watchlist rules', href: '/me/rules' },
      { id: 'settings', label: 'Settings', href: '/me/settings' },
    ],
  },
]

export default function MeDeepLabShell({
  active,
  title,
  kicker,
  subtitle,
  isPro,
  primaryClub,
  groupLabels = ['Desk context', 'Lab scope'],
  kpis,
  actions,
  children,
}: {
  active: DeepLabId
  title: string
  kicker: string
  subtitle: string
  isPro: boolean
  primaryClub: { id: number; slug: string; name: string; primary_color: string } | null
  groupLabels?: [string, string]
  kpis: NerveHeaderKpi[]
  actions?: ReactNode
  children: ReactNode
}) {
  const [openKey, setOpenKey] = useState<string | null>(null)
  const picked = kpis.find(k => k.key === openKey) ?? null

  const toneColor = (tone?: NerveHeaderKpi['tone']) => {
    if (tone === 'orange') return C.orangeText
    if (tone === 'good') return C.goodText
    if (tone === 'blue') return C.blueText
    return C.ink
  }

  return (
    <div className="mn-wrap">
      <style>{NERVE_CSS}</style>

      <header className="mn-ph">
        <div
          className="mn-stage"
          style={primaryClub ? ({ ['--club' as string]: primaryClub.primary_color } as React.CSSProperties) : undefined}
        >
          {primaryClub && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/images/ballparks/${primaryClub.slug}.jpg`}
                alt=""
                aria-hidden="true"
                fetchPriority="low"
                className="mn-park"
              />
              <div className="mn-wash" />
            </>
          )}

          <div className="mn-top" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
            <div className="mn-who">
              <Link
                href="/me"
                className="mn-mark"
                aria-label="Back to My x9Lab Nerve Centre"
                style={{ textDecoration: 'none' }}
              >
                x9
              </Link>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>
                  {kicker}
                </div>
                <h1>{title}</h1>
                <div className="mn-sub">
                  <span>{subtitle}</span>
                  {primaryClub && (
                    <>
                      <span>·</span>
                      <Link href={`/mlb/teams/${primaryClub.slug}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={teamLogoUrl(primaryClub.id)} alt="" />
                        {primaryClub.name}
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {kpis.length > 0 && (
            <div className="mn-strip">
              {([0, 1] as const).map(g => (
                <div key={g} className={`g g${g}`}>
                  <div className="gh">{groupLabels[g]}</div>
                  <div className="cells">
                    {kpis
                      .filter(k => k.group === g)
                      .map(k => (
                        <button
                          key={k.key}
                          type="button"
                          aria-expanded={openKey === k.key}
                          onClick={() => setOpenKey(openKey === k.key ? null : k.key)}
                        >
                          <span className="l">{k.label}</span>
                          <span className="v" style={{ color: toneColor(k.tone) }}>
                            {k.value}
                          </span>
                          <span className="m">{k.sub}</span>
                        </button>
                      ))}
                  </div>
                </div>
              ))}
              <p className="def" aria-live="polite">
                {picked ? (
                  <>
                    <b style={{ color: C.ink }}>{picked.label}:</b> {picked.what}
                  </>
                ) : (
                  'Tap any number for its definition, sample threshold, and source.'
                )}
              </p>
            </div>
          )}
        </div>

        <div className="mn-row">
          <div style={{ fontSize: 12, fontWeight: 700, color: C.mute, fontFamily: SANS }}>
            My x9Lab · Deep lab · {isPro ? 'Founding Pro' : 'Free account'}
          </div>
          <div className="mn-acts">
            <Link href="/me" className="mn-btn">
              ← Nerve centre
            </Link>
            {actions}
          </div>
        </div>
      </header>

      <div className="mn-grid">
        <nav className="mn-rail" aria-label="My x9Lab sections">
          {RAIL_GROUPS.map(grp => (
            <div key={grp.group}>
              <h2>{grp.group}</h2>
              {grp.items.map(item => (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={item.id === active ? 'page' : undefined}
                >
                  <span>{item.label}</span>
                  {item.pro && !isPro && <span className="pro">Pro</span>}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <div className="mn-main">{children}</div>
      </div>
    </div>
  )
}
