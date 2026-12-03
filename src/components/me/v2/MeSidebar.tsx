import type { ReactNode } from 'react'
import Link from 'next/link'
import { C, SANS } from '../ui'

export type MeNavId = 'overview' | 'trends' | 'compare' | 'graphs' | 'rules' | 'settings'

const D = { line: '#e7e2d8', soft: '#f4f1ea', text: '#1A1A1A', mute: '#8a8275' }

const ITEMS: { id: MeNavId; label: string; href: string; d: string; pro?: boolean }[] = [
  { id: 'overview', label: 'Overview', href: '/me', d: 'M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { id: 'trends', label: 'Player trends', href: '/me/trends', d: 'M3 18l5-7 4 4 5-9 4 5' },
  { id: 'compare', label: 'Compare follows', href: '/me/compare', d: 'M5 20V10M12 20V4M19 20v-7', pro: true },
  { id: 'graphs', label: 'League & graphs', href: '/me/graphs', d: 'M3 3v18h18M8 14a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM14 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM18 15a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z' },
  { id: 'rules', label: 'Watchlist rules', href: '/me/rules', d: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
  { id: 'settings', label: 'Settings', href: '/me/settings', d: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z' },
]

function Ico({ d }: { d: string }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d={d} />
    </svg>
  )
}

export function MeSidebar({ active, isPro }: { active: MeNavId; isPro: boolean }) {
  return (
    <aside className="x2-side" aria-label="My x9Lab navigation">
      <div className="x2-brand" style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '4px 11px 12px' }}>
        <span style={{ width: 30, height: 30, borderRadius: 6, background: C.orange, color: '#fff', fontWeight: 800, fontSize: 13, display: 'grid', placeItems: 'center' }}>x9</span>
        <b style={{ fontSize: 17, letterSpacing: '-0.01em', color: D.text }}>My x9Lab</b>
      </div>

      {ITEMS.map(item => {
        const on = item.id === active
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={on ? 'page' : undefined}
            className={on ? 'nav nav-on' : 'nav'}
          >
            <Ico d={item.d} />
            <span>{item.label}</span>
            {item.pro && !isPro && (
              <span style={{ marginLeft: 'auto', fontSize: 9.5, fontWeight: 800, letterSpacing: '.08em', padding: '1px 5px', borderRadius: 4, background: D.soft, color: D.mute }}>
                PRO
              </span>
            )}
          </Link>
        )
      })}

      <div className="sidecard" style={{ marginTop: 14, borderRadius: 6, padding: 15, background: isPro ? D.soft : '#fff', border: `1px solid ${D.line}`, color: D.text }}>
        <div style={{ fontSize: 14.5, fontWeight: 800, lineHeight: 1.2 }}>{isPro ? 'x9 Pro is on' : 'Upgrade to Pro'}</div>
        <div style={{ fontSize: 12.5, marginTop: 5, lineHeight: 1.45, color: D.mute }}>
          {isPro
            ? 'Unlimited follows, watch alerts, Compare, League & graphs, and Trend explorer are open.'
            : 'Unlock unlimited follows, post-game pitch-shape alerts, Compare, and full Trend explorer.'}
        </div>
        {!isPro && (
          <Link href="/pricing" style={{ display: 'inline-block', marginTop: 10, background: C.orange, color: '#fff', fontSize: 12.5, fontWeight: 800, borderRadius: 6, padding: '7px 13px', textDecoration: 'none' }}>
            See Pro →
          </Link>
        )}
      </div>
    </aside>
  )
}

export function MeSubpageShell({ active, isPro, children }: { active: MeNavId; isPro: boolean; children: ReactNode }) {
  return (
    <div className="me-sub-wrap">
      <style>{`
        .me-sub-wrap { max-width: 1800px; margin: 0 auto; padding: 20px 16px 76px; font-family: ${SANS}; color: ${D.text}; }
        @media (min-width: 640px) { .me-sub-wrap { padding-left: 24px; padding-right: 24px; } }
        @media (min-width: 1024px) { .me-sub-wrap { padding-left: 32px; padding-right: 32px; } }
        .me-sub-grid { display: grid; grid-template-columns: 216px minmax(0, 1fr); gap: 24px; align-items: start; }
        .x2-side { position: sticky; top: 78px; display: grid; gap: 4px; }
        .x2-side a.nav { display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 9px 11px; border-radius: 6px; border: 1px solid transparent; font-size: 13.5px; font-weight: 700; color: ${D.mute}; text-decoration: none; }
        .x2-side a.nav:hover { background: #fff; color: ${D.text}; }
        .x2-side a.nav.nav-on { background: #fff; border-color: ${D.line}; color: ${D.text}; font-weight: 800; }
        @media (max-width: 1000px) {
          .me-sub-grid { grid-template-columns: minmax(0, 1fr); gap: 16px; }
          .x2-side { position: static; display: flex; overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none; gap: 6px; padding-right: 24px; mask-image: linear-gradient(to right, #000 88%, transparent); -webkit-mask-image: linear-gradient(to right, #000 88%, transparent); }
          .x2-side .x2-brand, .x2-side .sidecard { display: none !important; }
          .x2-side a.nav { white-space: nowrap; border: 1px solid ${D.line}; background: #fff; min-height: 42px; }
        }
      `}</style>
      <div className="me-sub-grid">
        <MeSidebar active={active} isPro={isPro} />
        <div style={{ minWidth: 0 }}>{children}</div>
      </div>
    </div>
  )
}
