'use client'

// src/components/me/nerve/MeStudioNav.tsx
//
// Focused Dashboard left rail + mobile bottom tab bar with pull-up sheet.
// Organized around the core workflows: Overview, Tracked players, Alerts & rules,
// Minors & injuries, Fantasy team, plus Pitch maps, Games, and GM/Notebook tools.
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { Icon, SPRING, type IconName } from './motionBits'

export type StudioView =
  | 'command'
  | 'roster'
  | 'alerts'
  | 'farm'
  | 'fantasy'
  | 'pitch'
  | 'games'
  | 'gm'
  | 'cards'
  | 'research'
  | 'all'

type Item = { label: string; icon: IconName; count?: number; pro?: boolean } & (
  | { view: StudioView; href?: never }
  | { href: string; view?: never }
)

const PHONE: { view: StudioView; label: string; icon: IconName }[] = [
  { view: 'command', label: 'Overview', icon: 'home' },
  { view: 'roster', label: 'Tracked', icon: 'cards' },
  { view: 'alerts', label: 'Alerts', icon: 'eye' },
  { view: 'fantasy', label: 'Fantasy', icon: 'cup' },
]

export default function MeStudioNav({
  view,
  onView,
  slim,
  onSlim,
  isPro,
  playerCount,
  ruleCount,
  alertCount,
  milbCount,
}: {
  view: StudioView
  onView: (v: StudioView) => void
  slim: boolean
  onSlim: () => void
  isPro: boolean
  playerCount?: number
  ruleCount: number | null
  alertCount?: number
  milbCount?: number
  cardCount?: number
}) {
  const [sheet, setSheet] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLButtonElement>(null)

  const primaryViews: Item[] = [
    { view: 'command', label: 'Overview', icon: 'home' },
    { view: 'roster', label: 'Tracked players', icon: 'cards', count: playerCount },
    { view: 'alerts', label: 'Alerts & rules', icon: 'eye', count: (alertCount ?? 0) > 0 ? alertCount : (ruleCount ?? undefined) },
    { view: 'farm', label: 'Minors & injuries', icon: 'trend', count: milbCount },
    { view: 'fantasy', label: 'Fantasy team', icon: 'cup' },
  ]

  const labViews: Item[] = [
    { view: 'pitch', label: 'Pitch maps & geo', icon: 'map' },
    { view: 'games', label: 'Games & clubs', icon: 'games' },
    { view: 'research', label: 'GM & notebook', icon: 'notes' },
    { view: 'all', label: 'All boards', icon: 'all' },
  ]

  const tools: Item[] = [
    { href: '/me/trends', label: 'Player trends', icon: 'trend' },
    { href: '/me/compare', label: 'Compare follows', icon: 'compare', pro: true },
    { href: '/me/graphs', label: 'League graphs', icon: 'graph' },
    { href: '/me/settings', label: 'Settings', icon: 'settings' },
  ]

  useEffect(() => {
    if (!sheet) return
    const opener = more.current
    box.current?.querySelector<HTMLElement>('button,a')?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheet(false)
      if (e.key !== 'Tab' || !box.current) return
      const all = [...box.current.querySelectorAll<HTMLElement>('button,a')]
      const first = all[0]
      const last = all[all.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      opener?.focus({ preventScroll: true })
    }
  }, [sheet])

  const isActive = (v: StudioView) => {
    if (v === view) return true
    if (v === 'research' && view === 'gm') return true
    if (v === 'farm' && view === 'cards') return true
    return false
  }

  const row = (i: Item, size: number) => {
    const inner = (
      <>
        <Icon name={i.icon} size={size} />
        <span>{i.label}</span>
        {i.pro && !isPro ? <em>Pro</em> : i.count != null ? <em>{i.count}</em> : null}
      </>
    )
    return i.view ? (
      <button
        key={i.label}
        type="button"
        title={i.label}
        aria-current={isActive(i.view) ? 'page' : undefined}
        onClick={() => {
          onView(i.view)
          setSheet(false)
        }}
      >
        {inner}
      </button>
    ) : (
      <Link key={i.label} href={i.href} title={i.label}>
        {inner}
      </Link>
    )
  }

  return (
    <>
      <nav className="mo-rail" aria-label="My x9Lab Dashboard">
        <h2>Tracking desk</h2>
        {primaryViews.map(i => row(i, 17))}
        <h2 className="blu">Labs &amp; boards</h2>
        {labViews.map(i => row(i, 17))}
        <h2 className="blu">Tools</h2>
        {tools.map(i => row(i, 17))}
        <button
          type="button"
          onClick={onSlim}
          aria-pressed={slim}
          title={slim ? 'Widen menu' : 'Collapse menu'}
          style={{ marginTop: 8 }}
        >
          <motion.span animate={{ rotate: slim ? 180 : 0 }} transition={SPRING} style={{ display: 'block', opacity: 1 }}>
            <Icon name="back" />
          </motion.span>
          <span>Collapse</span>
        </button>
      </nav>

      <nav className="mo-tabs" aria-label="My x9Lab Dashboard">
        {PHONE.map(t => (
          <button
            key={t.view}
            type="button"
            className="mo-press"
            aria-current={isActive(t.view) ? 'page' : undefined}
            onClick={() => onView(t.view)}
          >
            <Icon name={t.icon} size={22} />
            {t.label}
          </button>
        ))}
        <button
          ref={more}
          type="button"
          className="mo-press"
          aria-haspopup="dialog"
          aria-expanded={sheet}
          aria-current={PHONE.some(t => isActive(t.view)) ? undefined : 'page'}
          onClick={() => setSheet(true)}
        >
          <Icon name="dots" size={22} />
          More
        </button>
      </nav>

      <AnimatePresence>
        {sheet && (
          <motion.div
            key="scrim"
            className="mo-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setSheet(false)}
          />
        )}
        {sheet && (
          <motion.div
            key="sheet"
            ref={box}
            className="mo-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="More dashboard views"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={SPRING}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.08, bottom: 1 }}
            onDragEnd={(_, d) => {
              if (d.offset.y + d.velocity.y * 0.5 > (box.current?.offsetHeight ?? 500) / 2) setSheet(false)
            }}
          >
            <div className="grab" />
            {primaryViews.filter(i => !PHONE.some(t => t.view === i.view)).map(i => row(i, 20))}
            {labViews.map(i => row(i, 20))}
            {tools.map(i => row(i, 20))}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
