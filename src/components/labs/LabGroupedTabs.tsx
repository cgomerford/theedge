'use client'

// src/components/labs/LabGroupedTabs.tsx
//
// Cream-and-orange grouped underline tab rail for Pitching Lab and Batting Lab.
// Matches /mlb/teams/[slug] tabs: a 3px orange underline on the active tab (its own border, so it always lines up),
// optimistic active state during route transitions, subtle group dividers,
// orange :focus-visible ring, and zero black buttons.

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

const FONT = 'var(--font-redhat), system-ui, sans-serif'
const LINE = '#E7E2D8'
const INK = '#231F1B'
const MUTE = '#7B7266'
const FAINT = '#9B9184'
const ORANGE = '#FF5722'

export type GroupedLabTab = {
  seg: string
  label: string
  group: string
}

export const PITCHING_LAB_TABS: GroupedLabTab[] = [
  { seg: '', label: 'Overview', group: 'Profile' },
  { seg: 'statcast', label: 'Statcast', group: 'Profile' },
  { seg: 'arsenal', label: 'Arsenal', group: 'Profile' },
  { seg: 'shape', label: 'Shape', group: 'Profile' },
  { seg: 'career', label: 'Career', group: 'Profile' },
  { seg: 'location', label: 'Location Lab', group: 'Execution' },
  { seg: 'setup', label: 'AB Setup', group: 'Execution' },
  { seg: 'sequencing', label: 'Sequencing', group: 'Execution' },
  { seg: 'h2h', label: 'H2H', group: 'Context' },
  { seg: 'similar', label: 'Similar pitchers', group: 'Context' },
  { seg: 'trends', label: 'Trends', group: 'Context' },
]

export const BATTING_LAB_TABS: GroupedLabTab[] = [
  { seg: '', label: 'Overview', group: 'Profile' },
  { seg: 'statcast', label: 'Statcast', group: 'Profile' },
  { seg: 'arsenal', label: 'vs pitch type', group: 'Profile' },
  { seg: 'contact', label: 'Contact', group: 'Profile' },
  { seg: 'swing', label: 'Swing', group: 'Profile' },
  { seg: 'approach', label: 'Approach', group: 'Discipline & Zones' },
  { seg: 'location', label: 'Location Lab', group: 'Discipline & Zones' },
  { seg: 'hot-zones', label: 'Hot Zone Overlay', group: 'Discipline & Zones' },
  { seg: 'spray', label: 'Spray', group: 'Discipline & Zones' },
  { seg: 'sequencing', label: 'Sequencing', group: 'Matchups & Trends' },
  { seg: 'platoon', label: 'Platoon', group: 'Matchups & Trends' },
  { seg: 'outcomes', label: 'Outcomes', group: 'Matchups & Trends' },
  { seg: 'h2h', label: 'H2H', group: 'Matchups & Trends' },
  { seg: 'trends', label: 'Trends', group: 'Matchups & Trends' },
]

// The new Profile layout: three tabs and Career. Every old Profile tab, the Overview dashboard and Statcast included, stays in a detail group: nothing is removed (George, 2026-12-22).
const NEW_PROFILE = (third: GroupedLabTab): GroupedLabTab[] => [
  { seg: 'profile', label: 'Snapshot', group: 'Profile' },
  { seg: 'profile/months', label: 'Month by month', group: 'Profile' },
  third,
  { seg: 'career', label: 'Career', group: 'Profile' },
]
const regroup = (tabs: GroupedLabTab[], group: string) => tabs.filter(t => t.seg !== 'career').map(t => (t.group === 'Profile' ? { ...t, group, label: t.seg === '' ? 'Dashboard' : t.label } : t))
export const PITCHING_LAB_TABS_NEW: GroupedLabTab[] = [...NEW_PROFILE({ seg: 'profile/pitches', label: 'Pitches', group: 'Profile' }), ...regroup(PITCHING_LAB_TABS, 'Pitch detail')]
// The Batting Lab's new layout has its own list: src/lib/lab-profile/batting-tabs.ts.

export default function LabGroupedTabs({
  label,
  base,
  tabs,
  activeSeg,
}: {
  label: string
  base: string
  tabs: GroupedLabTab[]
  activeSeg: string
}) {
  const groups = Array.from(new Set(tabs.map(t => t.group)))
  const navRef = useRef<HTMLElement | null>(null)
  const itemRefs = useRef<Record<string, HTMLAnchorElement | null>>({})

  // Optimistic clicked segment so the sliding orange underline glides immediately
  // while the Next.js sub-route resolves; automatically clears once activeSeg updates.
  const [optimistic, setOptimistic] = useState<{ seg: string; from: string } | null>(null)
  const displaySeg = optimistic && optimistic.from === activeSeg ? optimistic.seg : activeSeg

  // The underline is the active tab's own bottom border, so it is always exactly as wide as the tab and under it.
  // (It used to be a separate bar positioned by measuring the tab; a measure taken before the font loaded, or mid-navigation,
  // left it misaligned: George, 2026-12-08.)

  useEffect(() => {
    const nav = navRef.current
    const el = itemRefs.current[displaySeg]
    if (!nav || !el) return
    const navRect = nav.getBoundingClientRect()
    const elRect = el.getBoundingClientRect()
    const left = elRect.left - navRect.left + nav.scrollLeft
    const right = left + elRect.width
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const behavior: ScrollBehavior = reduce ? 'auto' : 'smooth'
    if (left < nav.scrollLeft) nav.scrollTo({ left: Math.max(0, left - 16), behavior })
    else if (right > nav.scrollLeft + nav.clientWidth) {
      nav.scrollTo({ left: right - nav.clientWidth + 16, behavior })
    }
  }, [displaySeg])

  return (
    <div className="x9-scroll-x">
      <style>{`
        .lgt-nav {
          position: relative;
          display: flex;
          align-items: stretch;
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
          scrollbar-width: none;
          font-family: ${FONT};
        }
        .lgt-nav::-webkit-scrollbar { display: none; }
        .lgt-group {
          display: flex;
          align-items: center;
          gap: 16px;
          flex-shrink: 0;
        }
        .lgt-group + .lgt-group {
          padding-left: 18px;
          margin-left: 18px;
          position: relative;
        }
        .lgt-group + .lgt-group::before {
          content: '';
          position: absolute;
          left: 0;
          top: 50%;
          transform: translateY(-50%);
          height: 16px;
          width: 1px;
          background: ${LINE};
        }
        .lgt-kicker {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.1em;
          text-transform: uppercase;
          color: ${FAINT};
          white-space: nowrap;
          user-select: none;
        }
        .lgt-link {
          position: relative;
          display: inline-flex;
          align-items: center;
          padding: 13px 2px 11px;
          border-bottom: 3px solid transparent;
          font-size: 14px;
          font-weight: 700;
          text-decoration: none;
          white-space: nowrap;
          color: ${MUTE};
          transition: color 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 100ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .lgt-link:active { transform: scale(0.98); }
        .lgt-link[aria-current="page"] { color: ${INK}; font-weight: 800; }
        .lgt-link[aria-current="page"] { border-bottom-color: ${ORANGE}; }
        .lgt-link:focus-visible {
          outline: 2px solid ${ORANGE};
          outline-offset: -2px;
          border-radius: 4px;
        }
        @media (hover: hover) and (pointer: fine) {
          .lgt-link:not([aria-current="page"]):hover { color: ${INK}; }
        }
        @media (prefers-reduced-motion: reduce) {
          .lgt-link { transition: none !important; }
          .lgt-link:active { transform: none; }
        }
      `}</style>
      <nav
        ref={navRef}
        aria-label={label}
        className="lgt-nav"
      >
        {groups.map(grp => {
          const items = tabs.filter(t => t.group === grp)
          return (
            <div key={grp} className="lgt-group">
              <span className="lgt-kicker">{grp}</span>
              {items.map(t => {
                const on = t.seg === displaySeg
                const href = t.seg ? `${base}/${t.seg}` : base
                return (
                  <Link
                    key={t.seg || 'overview'}
                    href={href}
                    aria-current={on ? 'page' : undefined}
                    className="lgt-link"
                    onClick={() => {
                      if (t.seg !== activeSeg) setOptimistic({ seg: t.seg, from: activeSeg })
                    }}
                    ref={el => {
                      itemRefs.current[t.seg] = el
                    }}
                  >
                    {t.label}
                  </Link>
                )
              })}
            </div>
          )
        })}
      </nav>
    </div>
  )
}
