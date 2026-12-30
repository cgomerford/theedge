"use client"

// Unified SiteHeader with task-based page grouping and zero duplicate links:
//   Page bar:  Games ▾ | Teams ▾ | Labs ▾ | Leaders | Articles | About ▾   + Search + Account
//   Home bar:  Games ▾ | Teams ▾ | Labs ▾ | Leaders | Pricing              + Account
// One activeMenu state coordinates all dropdowns so moving across items swaps panels
// without flashing the warm frosted-cream backdrop or overlapping two open menus.

import Link from 'next/link'
import { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { usePathname } from 'next/navigation'
import LabsMenu from '@/components/LabsMenu'
import PlayerSearch from '@/components/PlayerSearch'
import { TeamMark } from '@/components/home/Logo'
import { useAccount } from '@/components/header/useAccount'
import HeaderNotificationBell from '@/components/header/HeaderNotificationBell'
import { inferVisit, pushLocalRecent } from '@/lib/recent-local'
import { signupHref } from '@/lib/site'
import { SIGNUP_BUTTON } from '@/components/signup/copy'
import { LABS_MENU, LAB_GROUPS, STATUS_LABEL } from '@/lib/nav/labsMenu'
import { GREYED_OUT_LABS, PRERELEASE_HIDDEN } from '@/lib/release-flags'
import { MLB_TEAMS } from '@/lib/teams'
import { MILB_TEAMS, type MilbLevel } from '@/lib/milb-teams'
import { teamLogoUrl } from '@/lib/mlb'

const INK = 'var(--x9-ink, #231F1B)'
const LINE = 'var(--x9-dk-line2, #E7E2D8)'
const MUTED = 'var(--x9-body, #5B5347)'
const FAINT = 'var(--x9-mute, #7B7266)'
const FONT = 'var(--font-redhat), system-ui, sans-serif'

type MenuId = 'games' | 'teams' | 'labs' | 'about' | null

const GAMES_SLATE_LINKS = [
  { href: '/mlb', label: "Today's slate", desc: 'Daily matchups, probable arms, and club pulse' },
  { href: '/mlb/scores', label: 'Scores', desc: 'Live scoreboards and box scores' },
  { href: '/mlb/scout-reports', label: 'Scout reports', desc: 'Pre-game pitching and lineup breakdowns' },
]

const GAMES_RESEARCH_LINKS = [
  { href: '/mlb/ask', label: 'Ask the stats', desc: 'Plain-English Statcast lookups' },
]

const ABOUT_METHOD_LINKS = [
  { href: '/how-it-works', label: 'How the numbers work', desc: 'Methods, sample rules, and data sources' },
  { href: '/mlb/glossary', label: 'Glossary', desc: 'Every Statcast and lab term explained' },
]

const ABOUT_X9_LINKS = [
  { href: '/why-edge', label: 'Why x9Lab', desc: 'Built for front-office depth without clutter' },
  { href: '/pricing', label: 'Pricing', desc: 'Free account vs Founding Pro plans' },
  { href: '/about', label: 'About', desc: 'Who builds x9Lab and why' },
]

const DIVS = ['East', 'Central', 'West'] as const

function clubsByDivision() {
  return (['AL', 'NL'] as const).flatMap(league =>
    DIVS.map(division => ({
      label: `${league} ${division}`,
      teams: MLB_TEAMS.filter(t => t.league === league && t.division === division),
    })),
  )
}

function GamesPanel({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="x9h-panel-anim"
      style={{
        position: 'absolute',
        top: 'calc(100% + 6px)',
        left: 0,
        width: 340,
        background: 'var(--x9-card, #FFFFFF)',
        border: `1px solid ${LINE}`,
        borderTop: '3px solid var(--x9-orange, #FF5722)',
        borderRadius: 12,
        boxShadow: '0 20px 48px rgba(35,31,27,0.12)',
        zIndex: 60,
        overflow: 'hidden',
      }}
    >
      <div style={{ padding: '12px 12px 10px' }}>
        <div style={{ fontFamily: FONT, fontSize: 11, fontWeight: 800, letterSpacing: '0.11em', textTransform: 'uppercase', color: FAINT, padding: '2px 10px 6px' }}>
          Daily Slate
        </div>
        <div style={{ display: 'grid', gap: 2 }}>
          {GAMES_SLATE_LINKS.map(item => (
            <Link key={item.href} href={item.href} onClick={onClose} className="x9h-menu-card">
              <span style={{ display: 'block', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: INK }}>{item.label}</span>
              <span style={{ display: 'block', fontFamily: FONT, fontSize: 12, fontWeight: 500, color: MUTED, marginTop: 1 }}>{item.desc}</span>
            </Link>
          ))}
        </div>
      </div>

      <div style={{ background: 'var(--x9-sand, #F5F5F7)', borderTop: `1px solid ${LINE}`, padding: '10px 12px 12px' }}>
        <div style={{ fontFamily: FONT, fontSize: 11, fontWeight: 800, letterSpacing: '0.11em', textTransform: 'uppercase', color: FAINT, padding: '2px 10px 6px' }}>
          Query
        </div>
        {GAMES_RESEARCH_LINKS.map(item => (
          <div
            key={item.href}
            aria-disabled="true"
            style={{ padding: '8px 10px', opacity: 0.52, cursor: 'not-allowed', userSelect: 'none' }}
          >
            <span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, fontFamily: FONT, fontSize: 14, fontWeight: 700, color: MUTED }}>
              <span>{item.label}</span>
              <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: FAINT }}>Coming soon</span>
            </span>
            <span style={{ display: 'block', fontFamily: FONT, fontSize: 12, fontWeight: 500, color: FAINT, marginTop: 1 }}>{item.desc}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function AboutPanel({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="x9h-panel-anim"
      style={{
        position: 'absolute',
        top: 'calc(100% + 6px)',
        left: 0,
        width: 340,
        background: 'var(--x9-card, #FFFFFF)',
        border: `1px solid ${LINE}`,
        borderTop: '3px solid var(--x9-orange, #FF5722)',
        borderRadius: 12,
        boxShadow: '0 20px 48px rgba(35,31,27,0.12)',
        zIndex: 60,
        overflow: 'hidden',
      }}
    >
      <div style={{ padding: '12px 12px 10px' }}>
        <div style={{ fontFamily: FONT, fontSize: 11, fontWeight: 800, letterSpacing: '0.11em', textTransform: 'uppercase', color: FAINT, padding: '2px 10px 6px' }}>
          Methodology
        </div>
        <div style={{ display: 'grid', gap: 2 }}>
          {ABOUT_METHOD_LINKS.map(item => (
            <Link key={item.href} href={item.href} onClick={onClose} className="x9h-menu-card">
              <span style={{ display: 'block', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: INK }}>{item.label}</span>
              <span style={{ display: 'block', fontFamily: FONT, fontSize: 12, fontWeight: 500, color: MUTED, marginTop: 1 }}>{item.desc}</span>
            </Link>
          ))}
        </div>
      </div>

      <div style={{ background: 'var(--x9-cream, #FAF8F3)', borderTop: `1px solid ${LINE}`, padding: '10px 12px 12px' }}>
        <div style={{ fontFamily: FONT, fontSize: 11, fontWeight: 800, letterSpacing: '0.11em', textTransform: 'uppercase', color: FAINT, padding: '2px 10px 6px' }}>
          x9Lab
        </div>
        <div style={{ display: 'grid', gap: 2 }}>
          {ABOUT_X9_LINKS.map(item => (
            <Link key={item.href} href={item.href} onClick={onClose} className="x9h-menu-card">
              <span style={{ display: 'block', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: INK }}>{item.label}</span>
              <span style={{ display: 'block', fontFamily: FONT, fontSize: 12, fontWeight: 500, color: MUTED, marginTop: 1 }}>{item.desc}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}

function SmallTeamMark({ id, abbr, name }: { id: number; abbr: string; name: string }) {
  const [broken, setBroken] = useState(false)
  const src = teamLogoUrl(id)
  if (broken) {
    return (
      <span
        style={{
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: 'var(--x9-cream, #FAF8F3)',
          border: `1px solid ${LINE}`,
          fontSize: 8.5,
          fontWeight: 800,
          color: FAINT,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {abbr.slice(0, 3)}
      </span>
    )
  }
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src}
      alt={name}
      width={20}
      height={20}
      onError={() => setBroken(true)}
      style={{ width: 20, height: 20, objectFit: 'contain', flexShrink: 0, display: 'block' }}
    />
  )
}

const PARENT_ABBR_BY_ID = new Map(MLB_TEAMS.map(t => [t.id, t.abbrev]))
const MILB_LEVELS: { key: MilbLevel; label: string }[] = [
  { key: 'AAA', label: 'Triple-A' },
  { key: 'AA', label: 'Double-A' },
  { key: 'High-A', label: 'High-A' },
  { key: 'Low-A', label: 'Low-A' },
]

function TeamsPanel({ onSelect }: { onSelect?: () => void }) {
  const [scope, setScope] = useState<'MLB' | MilbLevel>('MLB')
  const mlbAll = [...MLB_TEAMS].sort((a, b) => a.short.localeCompare(b.short))
  const mlbPerCol = Math.ceil(mlbAll.length / 5)
  const mlbCols = Array.from({ length: 5 }, (_, i) => mlbAll.slice(i * mlbPerCol, (i + 1) * mlbPerCol))

  const milbList =
    scope === 'MLB'
      ? []
      : MILB_TEAMS.filter(t => t.level === scope).sort((a, b) => a.name.localeCompare(b.name))
  const milbPerCol = Math.ceil(milbList.length / 5)
  const milbCols = Array.from({ length: 5 }, (_, i) => milbList.slice(i * milbPerCol, (i + 1) * milbPerCol))

  const tabBtn = (active: boolean): React.CSSProperties => ({
    appearance: 'none',
    minHeight: 34,
    padding: '0 12px',
    borderRadius: 6,
    border: `1px solid ${active ? 'var(--x9-orange, #FF5722)' : LINE}`,
    background: active ? 'var(--x9-dk-orange-tint2, #FFF2EC)' : 'var(--x9-cream, #FAF8F3)',
    color: active ? 'var(--x9-orange-text, #C83B0E)' : MUTED,
    fontFamily: FONT,
    fontSize: 13,
    fontWeight: 800,
    cursor: 'pointer',
    transition: 'background-color 140ms cubic-bezier(0.23, 1, 0.32, 1), border-color 140ms cubic-bezier(0.23, 1, 0.32, 1), color 140ms cubic-bezier(0.23, 1, 0.32, 1)',
  })

  return (
    <div
      className="x9h-panel-anim"
      style={{
        position: 'absolute',
        top: '100%',
        left: 0,
        right: 0,
        background: 'var(--x9-card, #FFFFFF)',
        borderTop: '3px solid var(--x9-orange, #FF5722)',
        borderBottom: `1px solid ${LINE}`,
        boxShadow: '0 22px 48px rgba(35,31,27,0.12)',
        zIndex: 55,
      }}
    >
      <div style={{ maxWidth: 1800, margin: '0 auto', padding: '18px 32px 24px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 14, marginBottom: 16, borderBottom: `1px solid ${LINE}` }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }} role="tablist" aria-label="Club levels">
            <button type="button" role="tab" aria-selected={scope === 'MLB'} style={tabBtn(scope === 'MLB')} onClick={() => setScope('MLB')}>
              MLB (30)
            </button>
            {MILB_LEVELS.map(lvl => (
              <button
                key={lvl.key}
                type="button"
                role="tab"
                aria-selected={scope === lvl.key}
                style={tabBtn(scope === lvl.key)}
                onClick={() => setScope(lvl.key)}
              >
                {lvl.label}
              </button>
            ))}
          </div>
          <span style={{ fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: FAINT }}>
            {scope === 'MLB'
              ? '30 Major League clubs · overview, percentiles, pitch mix & farm affiliates'
              : `30 ${MILB_LEVELS.find(l => l.key === scope)?.label ?? scope} affiliates · full rosters & MLB parent orgs`}
          </span>
        </div>

        {scope === 'MLB' ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '8px 28px' }}>
            {mlbCols.map((col, ci) => (
              <div key={ci} style={{ display: 'grid', gap: 6 }}>
                {col.map(t => (
                  <Link
                    key={t.slug}
                    href={`/mlb/teams/${t.slug}`}
                    onClick={onSelect}
                    className="x9h-club x9h-club-row"
                    style={{ display: 'flex', alignItems: 'center', gap: 8, color: INK, textDecoration: 'none', fontFamily: FONT, fontSize: 14, fontWeight: 600, padding: '4px 7px', borderRadius: 6 }}
                  >
                    <TeamMark id={t.id} abbr={t.abbrev} size={18} />
                    <span>{t.short}</span>
                  </Link>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '8px 22px' }}>
            {milbCols.map((col, ci) => (
              <div key={ci} style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
                {col.map(t => {
                  const org = PARENT_ABBR_BY_ID.get(t.parentOrgId)
                  return (
                    <Link
                      key={t.id}
                      href={`/milb/teams/${t.slug}`}
                      onClick={onSelect}
                      className="x9h-club-row"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, color: INK, textDecoration: 'none', fontFamily: FONT, fontSize: 13.5, fontWeight: 600, padding: '4px 7px', borderRadius: 6 }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <SmallTeamMark id={t.id} abbr={t.abbrev} name={t.name} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</span>
                      </span>
                      {org && (
                        <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 800, color: FAINT, background: 'var(--x9-cream, #FAF8F3)', border: `1px solid ${LINE}`, borderRadius: 4, padding: '1px 5px' }}>
                          {org}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function AccountArea({ editorial = false, showSignedOutImmediately = false }: { editorial?: boolean; showSignedOutImmediately?: boolean }) {
  const acct = useAccount()
  const pathname = usePathname()
  const [menu, setMenu] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const isSignedIn = acct.state === 'free' || acct.state === 'pro'
  useEffect(() => {
    if (!isSignedIn || !pathname) return
    const t = setTimeout(() => {
      const visit = inferVisit(pathname, document.title)
      if (visit) pushLocalRecent(visit)
    }, 350)
    return () => clearTimeout(t)
  }, [isSignedIn, pathname])
  useEffect(() => {
    if (!menu) return
    const off = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('mousedown', off)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc) }
  }, [menu])

  const inkColor = editorial ? 'var(--x9-ink, #231F1B)' : INK
  const mutedColor = editorial ? 'var(--x9-body, #5B5347)' : MUTED
  const lineColor = editorial ? 'var(--x9-dk-line2, #E7E2D8)' : LINE

  if (acct.state === 'loading' || acct.state === 'signed-out') {
    const hide: React.CSSProperties = acct.state === 'loading' && !showSignedOutImmediately ? { visibility: 'hidden' } : {}
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, ...hide }} aria-hidden={(acct.state === 'loading' && !showSignedOutImmediately) || undefined}>
        <Link href="/login" className="x9h-dsk" style={{ fontFamily: FONT, fontWeight: 700, fontSize: 14, color: inkColor, textDecoration: 'none' }}>Sign in</Link>
        <Link href={signupHref('header')} className="x9h-signup"
          style={{ display: 'inline-flex', alignItems: 'center', fontFamily: FONT, fontWeight: 800, fontSize: 13.5, color: 'var(--x9-card, #FFFFFF)', background: 'var(--x9-orange, #FF5722)', border: 0, borderRadius: 6, textDecoration: 'none', whiteSpace: 'nowrap' }}>
          {SIGNUP_BUTTON}
        </Link>
      </div>
    )
  }

  return (
    <div ref={ref} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10 }}>
      <Link href="/me" className="x9h-dsk" style={{ fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: mutedColor, textDecoration: 'none' }}>Following</Link>
      {acct.state === 'pro' && <span style={{ fontFamily: FONT, fontWeight: 800, fontSize: 10, letterSpacing: '.1em', color: 'var(--x9-orange, #FF5722)', border: '1px solid var(--x9-orange, #FF5722)', padding: '1px 5px', borderRadius: 3, lineHeight: 1.3 }}>PRO</span>}
      <HeaderNotificationBell acct={acct} />
      <button type="button" onClick={() => setMenu(m => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label="Account menu"
        className="x9h-avatar"
        style={{ width: 38, height: 38, borderRadius: '50%', background: 'var(--x9-orange, #FF5722)', color: 'var(--x9-card, #fff)', border: 0, fontFamily: FONT, fontWeight: 700, fontSize: 13, cursor: 'pointer', flexShrink: 0 }}>
        {acct.initials}
      </button>
      {menu && (
        <div role="menu" style={{ position: 'absolute', top: 44, right: 0, minWidth: 180, background: 'var(--x9-card, #fff)', border: `1px solid ${lineColor}`, borderRadius: 8, boxShadow: '0 14px 32px rgba(35,31,27,0.12)', zIndex: 60, padding: '4px 0' }}>
          <Link role="menuitem" href="/me" onClick={() => setMenu(false)} style={{ display: 'block', padding: '11px 14px', fontFamily: FONT, fontSize: 14, fontWeight: 600, color: inkColor, textDecoration: 'none' }}>My x9Lab</Link>
          <form action="/api/auth/logout" method="POST">
            <button role="menuitem" type="submit" style={{ display: 'block', width: '100%', textAlign: 'left', padding: '11px 14px', fontFamily: FONT, fontSize: 14, fontWeight: 600, color: inkColor, background: 'none', border: 0, borderTop: `1px solid ${lineColor}`, cursor: 'pointer' }}>Sign out</button>
          </form>
        </div>
      )}
    </div>
  )
}

function MobileDrawer({ open, onClose, signedIn }: { open: boolean; onClose: () => void; signedIn: boolean }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])
  useEffect(() => {
    if (!open) return
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [open, onClose])
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [open])
  if (!mounted || !open) return null

  const live = LABS_MENU.filter(item => item.status !== 'soon')
  const soon = LABS_MENU.filter(item => item.status === 'soon')
  const linkStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', minHeight: 44, padding: '8px 0', fontFamily: FONT, fontSize: 16, fontWeight: 700, color: INK, textDecoration: 'none' }
  const sectionHead: React.CSSProperties = { marginTop: 18, fontFamily: FONT, fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--x9-orange-text, #C83B0E)' }

  return createPortal(
    <>
      <div onClick={onClose} aria-hidden="true" style={{ position: 'fixed', top: 56, left: 0, right: 0, bottom: 0, zIndex: 48, background: 'var(--x9-dk-veil, rgba(250,248,243,0.56))', backdropFilter: 'blur(6px)' }} />
      <div role="dialog" aria-modal="true" aria-label="Navigation menu" style={{ position: 'fixed', top: 56, left: 0, right: 0, zIndex: 49, maxHeight: 'calc(100vh - 56px)', overflowY: 'auto', background: 'var(--x9-cream, #FAF8F3)', borderTop: `1px solid ${LINE}`, boxShadow: '0 12px 40px rgba(35,31,27,0.12)' }}>
        <div style={{ maxWidth: 720, margin: '0 auto', padding: '18px 20px 44px' }}>
          {signedIn ? (
            <Link href="/me" onClick={onClose} style={linkStyle}>My x9Lab</Link>
          ) : (
            <>
              <Link href={signupHref('header')} onClick={onClose} style={{ ...linkStyle, color: 'var(--x9-orange, #FF5722)' }}>{SIGNUP_BUTTON}</Link>
              <Link href="/login" onClick={onClose} style={{ ...linkStyle, fontWeight: 600, color: MUTED }}>Sign in</Link>
            </>
          )}

          <div style={sectionHead}>Games</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0 6px' }}>
            {GAMES_SLATE_LINKS.map(item => (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                style={{ display: 'inline-flex', alignItems: 'center', minHeight: 36, padding: '0 12px', borderRadius: 6, background: 'var(--x9-card, #FFFFFF)', border: `1px solid ${LINE}`, fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: INK, textDecoration: 'none' }}
              >
                {item.label}
              </Link>
            ))}
            {GAMES_RESEARCH_LINKS.map(item => (
              <span
                key={item.href}
                aria-disabled="true"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 12px', borderRadius: 6, background: 'var(--x9-sand, #F5F5F7)', border: `1px solid ${LINE}`, fontFamily: FONT, fontSize: 13.5, fontWeight: 600, color: FAINT, opacity: 0.65, cursor: 'not-allowed' }}
              >
                {item.label}
              </span>
            ))}
          </div>

          <Link href="/mlb/stats" onClick={onClose} style={linkStyle}>Leaders</Link>
          <Link href="/articles" onClick={onClose} style={linkStyle}>Articles</Link>

          <div style={sectionHead}>Labs</div>
          {LAB_GROUPS.map(g => (
            <div key={g.key} style={{ marginTop: 6 }}>
              {live.filter(item => item.group === g.key).map(item => (
                <Link key={item.href} href={item.href} onClick={onClose} style={{ ...linkStyle, fontSize: 15, fontWeight: 600 }}>
                  {item.label}
                  {item.status === 'new' && <span style={{ marginLeft: 8, fontSize: 10, fontWeight: 800, letterSpacing: '.1em', background: 'var(--x9-dk-orange-tint2, #FFF2EC)', color: 'var(--x9-orange-text, #C83B0E)', padding: '2px 6px', borderRadius: 4 }}>NEW</span>}
                </Link>
              ))}
            </div>
          ))}
          {soon.length > 0 && (
            <details style={{ marginTop: 6 }}>
              <summary style={{ cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: MUTED, padding: '8px 0' }}>In development</summary>
              {soon.map(item => {
                const isGreyed = GREYED_OUT_LABS.includes(item.href)
                if (isGreyed && PRERELEASE_HIDDEN) {
                  return (
                    <span
                      key={item.href}
                      aria-disabled="true"
                      style={{ ...linkStyle, fontSize: 15, fontWeight: 600, color: FAINT, opacity: 0.55, cursor: 'not-allowed', userSelect: 'none' }}
                    >
                      {item.label} <span style={{ marginLeft: 8, fontSize: 10, letterSpacing: '.1em' }}>{item.badge ?? STATUS_LABEL[item.status]}</span>
                    </span>
                  )
                }
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    style={{ ...linkStyle, fontSize: 15, fontWeight: 600, color: isGreyed ? FAINT : MUTED, opacity: isGreyed ? 0.62 : 1 }}
                  >
                    {item.label} <span style={{ marginLeft: 8, fontSize: 10, letterSpacing: '.1em' }}>{item.badge ?? STATUS_LABEL[item.status]}</span>
                  </Link>
                )
              })}
            </details>
          )}

          <div style={sectionHead}>Teams</div>
          <details style={{ marginTop: 6 }}>
            <summary style={{ cursor: 'pointer', fontFamily: FONT, fontSize: 16, fontWeight: 700, padding: '8px 0', color: INK }}>MLB Clubs (30)</summary>
            {clubsByDivision().map(div => (
              <div key={div.label} style={{ margin: '8px 0 12px' }}>
                <div style={{ fontFamily: FONT, fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: FAINT }}>{div.label}</div>
                {div.teams.map(t => (
                  <Link key={t.slug} href={`/mlb/teams/${t.slug}`} className="x9h-club" onClick={onClose} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, padding: '6px 0', color: INK, textDecoration: 'none', fontFamily: FONT, fontSize: 15 }}>
                    <TeamMark id={t.id} abbr={t.abbrev} size={18} />
                    <span>{t.short}</span>
                  </Link>
                ))}
              </div>
            ))}
          </details>
          <details style={{ marginTop: 4 }}>
            <summary style={{ cursor: 'pointer', fontFamily: FONT, fontSize: 16, fontWeight: 700, padding: '8px 0', color: INK }}>MiLB Affiliates (120)</summary>
            {MILB_LEVELS.map(lvl => (
              <details key={lvl.key} style={{ margin: '4px 0 6px 8px' }}>
                <summary style={{ cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--x9-orange-text, #C83B0E)', padding: '6px 0' }}>{lvl.label}</summary>
                {MILB_TEAMS.filter(t => t.level === lvl.key).sort((a, b) => a.name.localeCompare(b.name)).map(t => (
                  <Link key={t.id} href={`/milb/teams/${t.slug}`} onClick={onClose} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 38, padding: '4px 0', color: INK, textDecoration: 'none', fontFamily: FONT, fontSize: 14.5 }}>
                    <span>{t.name}</span>
                    <span style={{ fontSize: 11, fontWeight: 800, color: FAINT }}>{PARENT_ABBR_BY_ID.get(t.parentOrgId) ?? ''}</span>
                  </Link>
                ))}
              </details>
            ))}
          </details>

          <div style={{ marginTop: 18, borderTop: `1px solid ${LINE}`, paddingTop: 10 }}>
            <div style={{ ...sectionHead, marginTop: 4, marginBottom: 4 }}>About &amp; Guide</div>
            {[...ABOUT_METHOD_LINKS, ...ABOUT_X9_LINKS].map(link => (
              <Link key={link.href} href={link.href} onClick={onClose} style={{ ...linkStyle, fontSize: 15, fontWeight: 600, color: MUTED }}>{link.label}</Link>
            ))}
          </div>
        </div>
      </div>
    </>,
    document.body,
  )
}

type Props = { variant?: 'home' | 'page'; theme?: 'default' | 'editorial' }

export default function SiteHeader({ variant = 'page', theme = 'default' }: Props) {
  const isHome = variant === 'home'
  const editorial = theme === 'editorial'
  const pathname = usePathname()
  const acct = useAccount()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [activeMenu, setActiveMenu] = useState<MenuId>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimer = useCallback(() => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }, [])

  const openMenu = useCallback((id: Exclude<MenuId, null>) => {
    clearTimer()
    setActiveMenu(id)
  }, [clearTimer])

  const scheduleClose = useCallback(() => {
    clearTimer()
    closeTimer.current = setTimeout(() => setActiveMenu(null), 150)
  }, [clearTimer])

  const closeAllMenus = useCallback(() => {
    clearTimer()
    setActiveMenu(null)
  }, [clearTimer])

  const handleLabsOpenChange = useCallback((isOpen: boolean) => {
    clearTimer()
    setActiveMenu(prev => (isOpen ? 'labs' : prev === 'labs' ? null : prev))
  }, [clearTimer])

  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  useEffect(() => {
    setActiveMenu(null)
    setDrawerOpen(false)
    setSearchOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!activeMenu) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeAllMenus() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeMenu, closeAllMenus])

  // Clear, mutually exclusive active route matching
  const teamsActive =
    !!pathname?.startsWith('/mlb/teams/') ||
    !!pathname?.startsWith('/milb/teams/') ||
    !!pathname?.startsWith('/fantasy/minors/')
  const labsActive = !!pathname?.startsWith('/mlb/lab') || pathname === '/lab'
  const leadersActive = !!pathname?.startsWith('/mlb/stats') || !!pathname?.startsWith('/mlb/leaders')
  const articlesActive = pathname === '/articles' || !!pathname?.startsWith('/articles/')
  const pricingActive = pathname === '/pricing' || !!pathname?.startsWith('/pricing/')
  const aboutActive =
    pathname === '/how-it-works' ||
    pathname === '/mlb/glossary' ||
    pathname === '/why-edge' ||
    pathname === '/about' ||
    pathname === '/faq' ||
    pricingActive
  const gamesActive =
    !teamsActive &&
    !labsActive &&
    !leadersActive &&
    !aboutActive &&
    (pathname === '/mlb' || !!pathname?.startsWith('/mlb/'))

  const sharedStyles = `
    @keyframes x9hBlurIn { from { opacity: 0; } to { opacity: 1; } }
    @keyframes x9hPanelIn {
      from { opacity: 0; transform: translate3d(0, -6px, 0); }
      to { opacity: 1; transform: translate3d(0, 0, 0); }
    }
    .x9h-panel-anim {
      animation: x9hPanelIn 160ms cubic-bezier(0.23, 1, 0.32, 1) both;
    }
    .x9h-backdrop {
      position: fixed;
      top: var(--header-h, 60px);
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 44;
      background: var(--x9-dk-veil, rgba(250, 248, 243, 0.56));
      backdrop-filter: blur(8px) saturate(1.06);
      -webkit-backdrop-filter: blur(8px) saturate(1.06);
      animation: x9hBlurIn 170ms cubic-bezier(0.23, 1, 0.32, 1) both;
    }
    .x9h-menu-card {
      display: block;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid transparent;
      text-decoration: none;
      transition: background-color 140ms cubic-bezier(0.23, 1, 0.32, 1), border-color 140ms cubic-bezier(0.23, 1, 0.32, 1);
    }
    .x9h-club-row {
      transition: background-color 140ms cubic-bezier(0.23, 1, 0.32, 1), color 140ms cubic-bezier(0.23, 1, 0.32, 1);
    }
    @media (hover: hover) and (pointer: fine) {
      .x9h-menu-card:hover {
        background: var(--x9-dk-orange-tint2, #FFF2EC) !important;
        border-color: var(--x9-dk-orange-border2, #FFD4C2) !important;
      }
      .x9h-club-row:hover {
        background: var(--x9-dk-orange-tint2, #FFF2EC) !important;
        color: var(--x9-orange-text, #C83B0E) !important;
      }
    }
    .x9h-link:focus-visible,
    .x9h-tab:focus-visible,
    .x9h-menu-card:focus-visible,
    .x9h-club-row:focus-visible {
      outline: 2px solid var(--x9-orange, #FF5722);
      outline-offset: -2px;
      border-radius: 4px;
    }
    .x9h-caret {
      display: inline-block;
      width: 6px;
      height: 6px;
      border-right: 1.5px solid currentColor;
      border-bottom: 1.5px solid currentColor;
      transform: rotate(45deg) translateY(-2px);
      margin-left: 6px;
      transition: transform 160ms cubic-bezier(0.23, 1, 0.32, 1);
    }
    [aria-expanded="true"] .x9h-caret {
      transform: rotate(225deg) translateY(-1px);
    }
    @media (prefers-reduced-motion: reduce) {
      .x9h-panel-anim,
      .x9h-backdrop { animation: none; }
      .x9h-menu-card,
      .x9h-club-row,
      .x9h-caret { transition: none; }
    }
  `

  if (isHome) {
    return (
      <>
        <style>{`
          ${sharedStyles}
          .x9h-skip {
            position: absolute;
            left: -9999px;
            top: 12px;
            z-index: 80;
            padding: 10px 16px;
            background: var(--x9-orange, #FF5722);
            color: var(--x9-card, #FFFFFF);
            font-family: ${FONT};
            font-size: 14px;
            font-weight: 800;
            border-radius: 6px;
            text-decoration: none;
          }
          .x9h-skip:focus { left: 20px; }
          .x9h-saas {
            position: sticky;
            top: 0;
            z-index: 50;
            background: color-mix(in srgb, var(--x9-card, #FFFFFF) 86%, transparent);
            backdrop-filter: saturate(180%) blur(18px);
            -webkit-backdrop-filter: saturate(180%) blur(18px);
            border-bottom: 1px solid ${LINE};
          }
          @media (prefers-reduced-transparency: reduce) {
            .x9h-saas { background: var(--x9-card, #FFFFFF); backdrop-filter: none; -webkit-backdrop-filter: none; }
          }
          .x9h-saas-row {
            position: relative;
            width: 100%;
            box-sizing: border-box;
            margin: 0 auto;
            height: 60px;
            padding: 0 24px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
          }
          .x9h-saas-wm {
            display: inline-flex;
            align-items: center;
            gap: 9px;
            flex-shrink: 0;
            text-decoration: none;
            color: ${INK};
          }
          .x9h-saas-name {
            font-family: ${FONT};
            font-weight: 800;
            font-size: 21px;
            letter-spacing: -0.03em;
            line-height: 1;
            color: ${INK};
          }
          .x9h-saas-nav {
            display: none;
            align-items: stretch;
            justify-content: center;
            gap: 28px;
            height: 100%;
          }
          .x9h-saas-right {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: 10px;
          }
          .x9h-saas .x9h-link,
          .x9h-saas .x9h-tab {
            display: inline-flex;
            align-items: center;
            height: 100%;
            padding: 0;
            border: 0;
            border-bottom: 2px solid transparent;
            margin-bottom: -1px;
            background: none;
            cursor: pointer;
            font-family: ${FONT};
            font-weight: 700;
            font-size: 15px;
            text-decoration: none;
            color: ${MUTED};
            transition: color 160ms cubic-bezier(0.23, 1, 0.32, 1), border-color 160ms cubic-bezier(0.23, 1, 0.32, 1);
          }
          .x9h-saas .x9h-link:hover,
          .x9h-saas .x9h-tab:hover {
            color: var(--x9-orange, #FF5722);
          }
          .x9h-saas .x9h-link[aria-current="page"],
          .x9h-saas .x9h-tab[aria-current="page"] {
            color: ${INK};
            border-bottom-color: var(--x9-orange, #FF5722);
          }
          .x9h-saas .x9h-item {
            display: flex;
            align-items: center;
            height: 100%;
          }
          .x9h-saas .x9h-signup {
            padding: 0 12px;
            min-height: 40px;
            font-size: 13px !important;
            border-radius: 6px;
            transition: background-color 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
          }
          .x9h-saas .x9h-signup:hover { background: var(--x9-dk-orange-hover, #E04314) !important; transform: translateY(-1px); }
          .x9h-saas .x9h-signup:active { transform: translateY(0); }
          .x9h-saas .x9h-dsk { display: none; }
          .x9h-saas .x9h-ico {
            width: 44px;
            height: 44px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            background: var(--x9-card, #FFFFFF);
            border: 1px solid ${LINE};
            cursor: pointer;
            padding: 0;
            border-radius: 6px;
            color: ${INK};
          }
          .x9h-saas .x9h-club img + span { display: none !important; }
          .x9h-saas .labs-panel-wide { left: 50%; transform: translateX(-50%); }
          @media (min-width: 640px) {
            .x9h-saas-row { padding: 0 32px; }
            .x9h-saas .x9h-signup { padding: 0 18px; min-height: 44px; font-size: 14px !important; }
          }
          @media (min-width: 1024px) {
            .x9h-backdrop { top: 70px; }
            .x9h-saas-row {
              height: 70px;
              padding: 0 40px;
              display: grid;
              grid-template-columns: 1fr auto 1fr;
              align-items: center;
            }
            .x9h-saas-nav { display: flex; }
            .x9h-saas .x9h-ico { display: none; }
            .x9h-saas .x9h-dsk { display: inline-flex; align-items: center; min-height: 44px; padding: 0 6px; }
          }
        `}</style>
        <header className="x9h-saas">
          <div className="x9h-saas-row">
            <a href="#main-content" className="x9h-skip">Skip to content</a>
            <Link
              href={acct.state === 'free' || acct.state === 'pro' ? '/me' : '/'}
              aria-label={acct.state === 'free' || acct.state === 'pro' ? 'My x9Lab' : 'x9Lab home'}
              className="x9h-saas-wm"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/x9labs-mark.png" alt="" style={{ height: 32, width: 'auto', display: 'block' }} />
              <span className="x9h-saas-name">x9Lab</span>
            </Link>

            <nav className="x9h-saas-nav" aria-label="Main">
              <div className="x9h-item" style={{ position: 'relative' }} onMouseEnter={() => openMenu('games')} onMouseLeave={scheduleClose}>
                <Link href="/mlb" className="x9h-tab" aria-current={gamesActive ? 'page' : undefined} aria-expanded={activeMenu === 'games'} onFocus={() => openMenu('games')}>
                  Games<span className="x9h-caret" aria-hidden="true" />
                </Link>
                {activeMenu === 'games' && <GamesPanel onClose={closeAllMenus} />}
              </div>

              <div className="x9h-item" onMouseEnter={() => openMenu('teams')} onMouseLeave={scheduleClose}>
                <button
                  type="button"
                  className="x9h-tab"
                  aria-current={teamsActive ? 'page' : undefined}
                  aria-expanded={activeMenu === 'teams'}
                  onClick={() => setActiveMenu(m => (m === 'teams' ? null : 'teams'))}
                  onFocus={() => openMenu('teams')}
                >
                  Teams<span className="x9h-caret" aria-hidden="true" />
                </button>
              </div>

              <div className="x9h-item">
                <LabsMenu label="Labs" active={labsActive} open={activeMenu === 'labs'} onOpenChange={handleLabsOpenChange} />
              </div>

              <Link href="/mlb/stats" className="x9h-link" aria-current={leadersActive ? 'page' : undefined} onMouseEnter={closeAllMenus}>
                Leaders
              </Link>

              <Link href="/pricing" className="x9h-link" aria-current={pricingActive ? 'page' : undefined} onMouseEnter={closeAllMenus}>
                Pricing
              </Link>
            </nav>

            <div className="x9h-saas-right">
              <AccountArea editorial showSignedOutImmediately />
              <button
                type="button"
                className="x9h-ico"
                aria-label={drawerOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(o => !o)}
              >
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                  {drawerOpen ? (
                    <path d="M4 4l12 12M16 4L4 16" stroke={INK} strokeWidth="2" strokeLinecap="round" />
                  ) : (
                    <path d="M3 5h14M3 10h14M3 15h14" stroke={INK} strokeWidth="2" strokeLinecap="round" />
                  )}
                </svg>
              </button>
            </div>
          </div>
          {activeMenu === 'teams' && (
            <div onMouseEnter={() => openMenu('teams')} onMouseLeave={scheduleClose}>
              <TeamsPanel onSelect={closeAllMenus} />
            </div>
          )}
        </header>
        {activeMenu && <div className="x9h-backdrop" aria-hidden="true" onClick={closeAllMenus} />}
        <MobileDrawer open={drawerOpen} onClose={closeDrawer} signedIn={acct.state === 'free' || acct.state === 'pro'} />
      </>
    )
  }

  return (
    <>
      <style>{`
        ${sharedStyles}
        .x9h{position:sticky;top:0;z-index:50;background:color-mix(in srgb, var(--x9-card, #FFFFFF) 84%, transparent);backdrop-filter:saturate(180%) blur(18px);-webkit-backdrop-filter:saturate(180%) blur(18px);border-bottom:1px solid ${LINE}}
        .x9h-ed{background:color-mix(in srgb, var(--x9-card, #FFFFFF) 88%, transparent);border-top:2px solid var(--x9-orange, #FF5722);border-bottom:1px solid var(--x9-dk-hdr-line, #DFDCD4);box-shadow:0 1px 0 rgba(24,23,21,0.03)}
        @media (prefers-reduced-transparency: reduce){.x9h,.x9h-ed{background:var(--x9-card, #FFFFFF);backdrop-filter:none;-webkit-backdrop-filter:none}}
        .x9h-row{display:flex;align-items:center;gap:10px;height:56px;padding:0 16px;width:100%;box-sizing:border-box;margin:0 auto}
        .x9h-ed .x9h-row{height:60px}
        .x9h-wm{display:flex;align-items:center;flex-shrink:0;text-decoration:none;color:${INK}}
        .x9h-ed .x9h-wm{color:var(--x9-dk-ink2, #181715)}
        .x9h-name{display:none;margin-left:8px;font-family:${FONT};font-weight:800;font-size:20px;letter-spacing:-0.03em;line-height:1}
        .x9h-ed .x9h-name{font-size:23px;letter-spacing:-0.04em;color:var(--x9-dk-ink2, #181715)}
        .x9h-sports,.x9h-search{display:none}
        .x9h-ed .x9h-search input{background:var(--x9-dk-input, #F7F6F3) !important;border-color:var(--x9-dk-input-line, #D4CFC6) !important}
        .x9h-right{margin-left:auto;display:flex;align-items:center;gap:6px}
        .x9h-ico{width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;background:none;border:0;cursor:pointer;padding:0;border-radius:6px}
        .x9h-sub{display:block;padding:0 16px 10px}
        .x9h-link,.x9h-tab{display:inline-flex;align-items:center;height:100%;padding:0;border:0;border-bottom:3px solid transparent;margin-bottom:-1px;background:none;cursor:pointer;font-family:${FONT};font-weight:700;font-size:14.5px;text-decoration:none;color:${MUTED};transition:color 160ms cubic-bezier(0.23,1,0.32,1),border-color 160ms cubic-bezier(0.23,1,0.32,1)}
        .x9h-ed .x9h-link,.x9h-ed .x9h-tab{color:var(--x9-dk-link, #45423C)}
        .x9h-link:hover,.x9h-tab:hover{color:${INK}}
        .x9h-ed .x9h-link:hover,.x9h-ed .x9h-tab:hover{color:var(--x9-dk-ink2, #181715)}
        .x9h-link[aria-current="page"],.x9h-tab[aria-current="page"]{color:${INK};border-bottom-color:var(--x9-orange, #FF5722)}
        .x9h-ed .x9h-link[aria-current="page"],.x9h-ed .x9h-tab[aria-current="page"]{color:var(--x9-dk-ink2, #181715);border-bottom-color:var(--x9-orange, #FF5722)}
        .x9h-signup{padding:9px 13px;min-height:40px}
        .x9h-dsk{display:none}
        .x9h-sports{gap:16px;align-items:stretch}
        .x9h-ed .x9h-sports{gap:22px}
        .x9h-item{display:flex;align-items:center;height:100%}
        .x9h-club img + span{display:none !important}
        @media (min-width:480px){
          .x9h-name{display:inline}
        }
        @media (min-width:640px){
          .x9h-row{padding:0 24px}
          .x9h-sub{padding:0 24px 10px}
        }
        @media (min-width:768px){
          .x9h-search{display:block;margin-left:auto;flex:1 1 200px;min-width:160px;max-width:340px}
          .x9h-right{margin-left:0;gap:10px}
          .x9h-search-ico{display:none}
          .x9h-sub{display:none}
        }
        @media (min-width:1024px){
          .x9h-row{height:60px;gap:20px;padding:0 32px}
          .x9h-ed .x9h-row{height:66px;gap:26px;padding:0 32px}
          .x9h-sports{display:flex;align-self:stretch}
          .x9h-search{max-width:340px}
          .x9h-right{gap:14px}
          .x9h-ico{display:none}
          .x9h-dsk{display:inline}
          .x9h-signup{padding:9px 16px;font-size:14px;min-height:38px}
        }
        @media (min-width:1280px){
          .x9h-sports{gap:22px}
          .x9h-search{max-width:360px}
        }
      `}</style>
      <header className={editorial ? 'x9h x9h-ed' : 'x9h'}>
        <div className="x9h-row">
          <Link
            href={acct.state === 'free' || acct.state === 'pro' ? '/me' : '/'}
            aria-label={acct.state === 'free' || acct.state === 'pro' ? 'My x9Lab' : 'x9Lab home'}
            className="x9h-wm"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/x9labs-mark.png" alt="" style={{ height: 34, width: 'auto', display: 'block' }} />
            <span className="x9h-name">x9Lab</span>
          </Link>

          <nav className="x9h-sports" aria-label="Main">
            <div className="x9h-item" style={{ position: 'relative' }} onMouseEnter={() => openMenu('games')} onMouseLeave={scheduleClose}>
              <Link href="/mlb" className="x9h-tab" aria-current={gamesActive ? 'page' : undefined} aria-expanded={activeMenu === 'games'} onFocus={() => openMenu('games')}>
                Games<span className="x9h-caret" aria-hidden="true" />
              </Link>
              {activeMenu === 'games' && <GamesPanel onClose={closeAllMenus} />}
            </div>

            <div className="x9h-item" onMouseEnter={() => openMenu('teams')} onMouseLeave={scheduleClose}>
              <button
                type="button"
                className="x9h-tab"
                aria-current={teamsActive ? 'page' : undefined}
                aria-expanded={activeMenu === 'teams'}
                onClick={() => setActiveMenu(m => (m === 'teams' ? null : 'teams'))}
                onFocus={() => openMenu('teams')}
              >
                Teams<span className="x9h-caret" aria-hidden="true" />
              </button>
            </div>

            <div className="x9h-item">
              <LabsMenu label="Labs" active={labsActive} open={activeMenu === 'labs'} onOpenChange={handleLabsOpenChange} />
            </div>

            <Link href="/mlb/stats" className="x9h-link" aria-current={leadersActive ? 'page' : undefined} onMouseEnter={closeAllMenus}>
              Leaders
            </Link>

            <Link href="/articles" className="x9h-link" aria-current={articlesActive ? 'page' : undefined} onMouseEnter={closeAllMenus}>
              Articles
            </Link>

            <div className="x9h-item" style={{ position: 'relative' }} onMouseEnter={() => openMenu('about')} onMouseLeave={scheduleClose}>
              <button
                type="button"
                className="x9h-link"
                aria-current={aboutActive ? 'page' : undefined}
                aria-expanded={activeMenu === 'about'}
                onClick={() => setActiveMenu(m => (m === 'about' ? null : 'about'))}
                onFocus={() => openMenu('about')}
              >
                About<span className="x9h-caret" aria-hidden="true" />
              </button>
              {activeMenu === 'about' && <AboutPanel onClose={closeAllMenus} />}
            </div>
          </nav>

          <div className="x9h-search"><PlayerSearch header sport="MLB" placeholder="Search players" /></div>

          <div className="x9h-right">
            <button type="button" className="x9h-ico x9h-search-ico" aria-label="Search" aria-expanded={searchOpen} onClick={() => setSearchOpen(o => !o)}>
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" stroke={INK} strokeWidth="2" /><path d="M13 13l5 5" stroke={INK} strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
            <AccountArea editorial={editorial} />
            <button type="button" className="x9h-ico" aria-label={drawerOpen ? 'Close menu' : 'Open menu'} aria-expanded={drawerOpen} onClick={() => setDrawerOpen(o => !o)}>
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                {drawerOpen ? <path d="M4 4l12 12M16 4L4 16" stroke={INK} strokeWidth="2" strokeLinecap="round" /> : <path d="M3 5h14M3 10h14M3 15h14" stroke={INK} strokeWidth="2" strokeLinecap="round" />}
              </svg>
            </button>
          </div>
        </div>
        {searchOpen && <div className="x9h-sub"><PlayerSearch header autoFocus sport="MLB" placeholder="Search players" /></div>}
        {activeMenu === 'teams' && (
          <div onMouseEnter={() => openMenu('teams')} onMouseLeave={scheduleClose}>
            <TeamsPanel onSelect={closeAllMenus} />
          </div>
        )}
      </header>
      {activeMenu && <div className="x9h-backdrop" aria-hidden="true" onClick={closeAllMenus} />}
      <MobileDrawer open={drawerOpen} onClose={closeDrawer} signedIn={acct.state === 'free' || acct.state === 'pro'} />
    </>
  )
}
