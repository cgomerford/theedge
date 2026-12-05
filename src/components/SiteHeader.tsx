"use client"

// Site header, shaped like a product bar (the NHL EDGE idea: a short named nav, not a directory).
// Mark + "x9Lab", then MLB, Labs, Leaders, Articles, More. Search and Create account stay in the
// bar, and the bar sticks while the page scrolls. Clubs open from MLB. Labs open as one menu.
// The account area resolves on the client from /api/auth/status (useAccount), so pages stay static.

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
import { MLB_TEAMS } from '@/lib/teams'

const INK = '#1A1A1A', LINE = '#E8E4DC', MUTED = '#57534E'
const FONT = 'var(--font-redhat), system-ui, sans-serif'

const MORE_LINKS = [
  { href: '/how-it-works', label: 'How the numbers work' },
  { href: '/mlb/glossary', label: 'Glossary' },
  { href: '/about', label: 'About' },
  { href: '/why-edge', label: 'Why x9Lab' },
  { href: '/pricing', label: 'Pricing' },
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

function MorePanel({ onClose }: { onClose: () => void }) {
  return (
    <div
      style={{ position: 'absolute', top: '100%', left: 0, minWidth: 220, background: '#fff', border: '1px solid #e7e5e0', boxShadow: '0 8px 32px rgba(0,0,0,0.12)', zIndex: 60 }}
      onMouseLeave={onClose}
    >
      <div style={{ padding: '6px 0' }}>
        {MORE_LINKS.map(link => (
          <Link key={link.href} href={link.href} onClick={onClose} style={{ display: 'block', padding: '9px 14px', fontFamily: FONT, fontSize: 14, fontWeight: 600, color: INK, textDecoration: 'none' }}>
            {link.label}
          </Link>
        ))}
      </div>
    </div>
  )
}

function ClubGrid() {
  const all = [...MLB_TEAMS].sort((a, b) => a.short.localeCompare(b.short))
  const perCol = Math.ceil(all.length / 5)
  const columns = Array.from({ length: 5 }, (_, i) => all.slice(i * perCol, (i + 1) * perCol))
  return (
    <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: '#fff', borderBottom: '1px solid #e7e5e0', boxShadow: '0 8px 32px rgba(0,0,0,0.12)', zIndex: 50 }}>
      <div style={{ maxWidth: 1800, margin: '0 auto', padding: '22px 32px 28px', display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '10px 28px' }}>
        {columns.map((col, ci) => (
          <div key={ci} style={{ display: 'grid', gap: 8 }}>
            {col.map(t => (
              <Link key={t.slug} href={`/mlb/teams/${t.slug}`} className="x9h-club" style={{ display: 'flex', alignItems: 'center', gap: 8, color: INK, textDecoration: 'none', fontFamily: FONT, fontSize: 14, fontWeight: 600 }}>
                <TeamMark id={t.id} abbr={t.abbrev} size={18} />
                <span>{t.short}</span>
              </Link>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function AccountArea({ editorial = false }: { editorial?: boolean }) {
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

  const inkColor = editorial ? '#181715' : INK
  const mutedColor = editorial ? '#57534E' : MUTED
  const lineColor = editorial ? '#DFDCD4' : LINE
  const btnBg = editorial ? '#181715' : '#FF5722'
  const proAccent = editorial ? '#FF5722' : '#FF5722'

  if (acct.state === 'loading' || acct.state === 'signed-out') {
    const hide: React.CSSProperties = acct.state === 'loading' ? { visibility: 'hidden' } : {}
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, ...hide }} aria-hidden={acct.state === 'loading' || undefined}>
        <Link href="/login" className="x9h-dsk" style={{ fontFamily: FONT, fontWeight: 700, fontSize: 14, color: inkColor, textDecoration: 'none' }}>Sign in</Link>
        <Link href={signupHref('header')} className="x9h-signup"
          style={{ display: 'inline-flex', alignItems: 'center', fontFamily: FONT, fontWeight: 800, fontSize: 13.5, color: '#FFFFFF', background: btnBg, border: 0, borderRadius: 6, textDecoration: 'none', whiteSpace: 'nowrap' }}>
          {SIGNUP_BUTTON}
        </Link>
      </div>
    )
  }

  return (
    <div ref={ref} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10 }}>
      <Link href="/me" className="x9h-dsk" style={{ fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: mutedColor, textDecoration: 'none' }}>Following</Link>
      {acct.state === 'pro' && <span style={{ fontFamily: FONT, fontWeight: 800, fontSize: 10, letterSpacing: '.1em', color: proAccent, border: `1px solid ${proAccent}`, padding: '1px 5px', borderRadius: 3, lineHeight: 1.3 }}>PRO</span>}
      <HeaderNotificationBell acct={acct} />
      <button type="button" onClick={() => setMenu(m => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label="Account menu"
        className="x9h-avatar"
        style={{ width: 38, height: 38, borderRadius: '50%', background: editorial ? '#181715' : INK, color: '#fff', border: 0, fontFamily: FONT, fontWeight: 700, fontSize: 13, cursor: 'pointer', flexShrink: 0 }}>
        {acct.initials}
      </button>
      {menu && (
        <div role="menu" style={{ position: 'absolute', top: 44, right: 0, minWidth: 180, background: '#fff', border: `1px solid ${lineColor}`, borderRadius: 6, boxShadow: '0 10px 28px rgba(15,23,42,0.12)', zIndex: 60, padding: '4px 0' }}>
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

  return createPortal(
    <>
      <div onClick={onClose} aria-hidden="true" style={{ position: 'fixed', top: 56, left: 0, right: 0, bottom: 0, zIndex: 48, background: 'rgba(0,0,0,0.08)' }} />
      <div role="dialog" aria-modal="true" aria-label="Navigation menu" style={{ position: 'fixed', top: 56, left: 0, right: 0, zIndex: 49, maxHeight: 'calc(100vh - 56px)', overflowY: 'auto', background: '#FAF8F3', borderTop: `1px solid ${LINE}`, boxShadow: '0 12px 40px rgba(0,0,0,0.12)' }}>
        <div style={{ maxWidth: 720, margin: '0 auto', padding: '18px 20px 40px' }}>
          {signedIn ? (
            <Link href="/me" onClick={onClose} style={linkStyle}>My x9Lab</Link>
          ) : (
            <>
              <Link href={signupHref('header')} onClick={onClose} style={{ ...linkStyle, color: '#FF5722' }}>{SIGNUP_BUTTON}</Link>
              <Link href="/login" onClick={onClose} style={{ ...linkStyle, fontWeight: 600, color: MUTED }}>Sign in</Link>
            </>
          )}
          <Link href="/mlb" onClick={onClose} style={linkStyle}>MLB</Link>
          <Link href="/mlb/stats" onClick={onClose} style={linkStyle}>Leaders</Link>
          <Link href="/articles" onClick={onClose} style={linkStyle}>Articles</Link>
          <div style={{ marginTop: 16, fontFamily: FONT, fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722' }}>Labs</div>
          {LAB_GROUPS.map(g => (
            <div key={g.key} style={{ marginTop: 8 }}>
              {live.filter(item => item.group === g.key).map(item => (
                <Link key={item.href} href={item.href} onClick={onClose} style={{ ...linkStyle, fontSize: 15, fontWeight: 600 }}>
                  {item.label}
                  {item.status === 'new' && <span style={{ marginLeft: 8, fontSize: 10, letterSpacing: '.12em', background: '#FDE047', padding: '2px 6px', borderRadius: 4 }}>NEW</span>}
                </Link>
              ))}
            </div>
          ))}
          {soon.length > 0 && (
            <details style={{ marginTop: 8 }}>
              <summary style={{ cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: MUTED, padding: '8px 0' }}>We are working on it</summary>
              {soon.map(item => (
                <Link key={item.href} href={item.href} onClick={onClose} style={{ ...linkStyle, fontSize: 15, fontWeight: 600, color: MUTED }}>
                  {item.label} <span style={{ fontSize: 10, letterSpacing: '.12em' }}>{item.badge ?? STATUS_LABEL[item.status]}</span>
                </Link>
              ))}
            </details>
          )}
          <details style={{ marginTop: 12 }}>
            <summary style={{ cursor: 'pointer', fontFamily: FONT, fontSize: 16, fontWeight: 700, padding: '8px 0' }}>Clubs</summary>
            {clubsByDivision().map(div => (
              <div key={div.label} style={{ margin: '8px 0 12px' }}>
                <div style={{ fontFamily: FONT, fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: MUTED }}>{div.label}</div>
                {div.teams.map(t => (
                  <Link key={t.slug} href={`/mlb/teams/${t.slug}`} className="x9h-club" onClick={onClose} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, padding: '6px 0', color: INK, textDecoration: 'none', fontFamily: FONT, fontSize: 15 }}>
                    <TeamMark id={t.id} abbr={t.abbrev} size={18} />
                    <span>{t.short}</span>
                  </Link>
                ))}
              </div>
            ))}
          </details>
          <div style={{ marginTop: 16, borderTop: `1px solid ${LINE}`, paddingTop: 8 }}>
            {MORE_LINKS.map(link => (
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
  void variant
  const editorial = theme === 'editorial'
  const pathname = usePathname()
  const acct = useAccount()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [mlbOpen, setMlbOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const mlbTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const moreTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const openMlb = () => { if (mlbTimer.current) clearTimeout(mlbTimer.current); if (moreTimer.current) clearTimeout(moreTimer.current); setMoreOpen(false); setMlbOpen(true) }
  const closeMlb = () => { mlbTimer.current = setTimeout(() => setMlbOpen(false), 150) }
  const openMore = () => { if (moreTimer.current) clearTimeout(moreTimer.current); if (mlbTimer.current) clearTimeout(mlbTimer.current); setMlbOpen(false); setMoreOpen(true) }
  const closeMore = () => { moreTimer.current = setTimeout(() => setMoreOpen(false), 150) }
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  useEffect(() => {
    setMlbOpen(false)
    setMoreOpen(false)
    setDrawerOpen(false)
    setSearchOpen(false)
  }, [pathname])

  const labsActive = !!pathname?.startsWith('/mlb/lab')
  const leadersActive = !!pathname?.startsWith('/mlb/stats')
  const articlesActive = pathname === '/articles' || !!pathname?.startsWith('/articles/')
  const mlbActive = !labsActive && !leadersActive && (pathname === '/mlb' || !!pathname?.startsWith('/mlb/'))

  return (
    <>
      <style>{`
        .x9h{position:sticky;top:0;z-index:50;background:#FAF8F3;border-bottom:1px solid ${LINE}}
        .x9h-ed{background:#FFFFFF;border-top:3px solid #FF5722;border-bottom:1px solid #DFDCD4;box-shadow:0 1px 0 rgba(24,23,21,0.03)}
        .x9h-row{display:flex;align-items:center;gap:10px;height:56px;padding:0 16px;max-width:1800px;margin:0 auto}
        .x9h-ed .x9h-row{height:60px}
        .x9h-wm{display:flex;align-items:center;flex-shrink:0;text-decoration:none;color:${INK}}
        .x9h-ed .x9h-wm{color:#181715}
        .x9h-name{display:none;margin-left:8px;font-family:${FONT};font-weight:800;font-size:20px;letter-spacing:-0.03em;line-height:1}
        .x9h-ed .x9h-name{font-size:23px;letter-spacing:-0.04em;color:#181715}
        .x9h-sports,.x9h-search{display:none}
        .x9h-ed .x9h-search input{background:#F7F6F3 !important;border-color:#D4CFC6 !important}
        .x9h-right{margin-left:auto;display:flex;align-items:center;gap:6px}
        .x9h-ico{width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;background:none;border:0;cursor:pointer;padding:0;border-radius:6px}
        .x9h-sub{display:block;padding:0 16px 10px}
        .x9h-link,.x9h-tab{display:inline-flex;align-items:center;height:100%;padding:0;border:0;border-bottom:3px solid transparent;margin-bottom:-1px;background:none;cursor:pointer;font-family:${FONT};font-weight:700;font-size:15px;text-decoration:none;color:${MUTED};transition:color 160ms cubic-bezier(0.22,1,0.36,1),border-color 160ms cubic-bezier(0.22,1,0.36,1)}
        .x9h-ed .x9h-link,.x9h-ed .x9h-tab{color:#45423C}
        .x9h-link:hover,.x9h-tab:hover{color:${INK}}
        .x9h-ed .x9h-link:hover,.x9h-ed .x9h-tab:hover{color:#181715}
        .x9h-link[aria-current="page"],.x9h-tab[aria-current="page"]{color:${INK};border-bottom-color:#FF5722}
        .x9h-ed .x9h-link[aria-current="page"],.x9h-ed .x9h-tab[aria-current="page"]{color:#181715;border-bottom-color:#FF5722}
        .x9h-signup{padding:9px 13px;min-height:40px}
        .x9h-dsk{display:none}
        .x9h-sports{gap:18px;align-items:stretch}
        .x9h-ed .x9h-sports{gap:24px}
        .x9h-item{display:flex;align-items:center;height:100%}
        .x9h-caret{display:inline-block;width:6px;height:6px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg) translateY(-2px);margin-left:7px}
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
          .x9h-row{height:60px;gap:22px;padding:0 32px}
          .x9h-ed .x9h-row{height:66px;gap:28px;padding:0 32px}
          .x9h-sports{display:flex;align-self:stretch}
          .x9h-search{max-width:360px}
          .x9h-right{gap:14px}
          .x9h-ico{display:none}
          .x9h-dsk{display:inline}
          .x9h-signup{padding:9px 16px;font-size:14px;min-height:38px}
        }
      `}</style>
      <header className={editorial ? 'x9h x9h-ed' : 'x9h'}>
        <div className="x9h-row">
          <Link href="/" aria-label="x9Lab home" className="x9h-wm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/x9labs-mark.png" alt="" style={{ height: 34, width: 'auto', display: 'block' }} />
            <span className="x9h-name">x9Lab</span>
          </Link>
          <nav className="x9h-sports" aria-label="Main">
            <div className="x9h-item" onMouseEnter={openMlb} onMouseLeave={closeMlb}>
              <Link href="/mlb" className="x9h-tab" aria-current={mlbActive ? 'page' : undefined} aria-expanded={mlbOpen} onFocus={openMlb}>MLB<span className="x9h-caret" aria-hidden="true" /></Link>
            </div>
            <div className="x9h-item"><LabsMenu label="Labs" active={labsActive} /></div>
            <Link href="/mlb/stats" className="x9h-link" aria-current={leadersActive ? 'page' : undefined}>Leaders</Link>
            <Link href="/articles" className="x9h-link" aria-current={articlesActive ? 'page' : undefined}>Articles</Link>
            <div className="x9h-item" style={{ position: 'relative' }} onMouseEnter={openMore} onMouseLeave={closeMore}>
              <button type="button" className="x9h-link" aria-expanded={moreOpen} onFocus={openMore}>More<span className="x9h-caret" aria-hidden="true" /></button>
              {moreOpen && <MorePanel onClose={() => setMoreOpen(false)} />}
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
        {mlbOpen && (
          <div onMouseEnter={openMlb} onMouseLeave={closeMlb}>
            <ClubGrid />
          </div>
        )}
      </header>
      <MobileDrawer open={drawerOpen} onClose={closeDrawer} signedIn={acct.state === 'free' || acct.state === 'pro'} />
    </>
  )
}
