'use client'

// src/components/labs/LabGroupedTabs.tsx
//
// Clean single-row grouped tab rail for the Pitching Lab (Profile | Execution | Context)
// and Batting Lab (Profile | Discipline & Zones | Matchups & Trends).

import Link from 'next/link'
import { C, SANS } from '@/components/team/ui'

export type GroupedLabTab = {
  seg: string
  label: string
  group: string
}

export const PITCHING_LAB_TABS: GroupedLabTab[] = [
  { seg: '', label: 'Overview', group: 'Profile' },
  { seg: 'arsenal', label: 'Arsenal', group: 'Profile' },
  { seg: 'shape', label: 'Shape', group: 'Profile' },
  { seg: 'stuff', label: 'Stuff', group: 'Profile' },
  { seg: 'location', label: 'Location Lab', group: 'Execution' },
  { seg: 'sequencing', label: 'Sequencing', group: 'Execution' },
  { seg: 'overlay', label: 'Hot Zone Overlay', group: 'Execution' },
  { seg: 'h2h', label: 'H2H', group: 'Context' },
  { seg: 'similar', label: 'Similar pitchers', group: 'Context' },
  { seg: 'trends', label: 'Trends', group: 'Context' },
  { seg: 'levels', label: 'Levels', group: 'Context' },
]

export const BATTING_LAB_TABS: GroupedLabTab[] = [
  { seg: '', label: 'Overview', group: 'Profile' },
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

  return (
    <div className="x9-scroll-x">
      <nav
        aria-label={label}
        style={{
          display: 'flex',
          alignItems: 'center',
          overflowX: 'auto',
          WebkitOverflowScrolling: 'touch',
          scrollbarWidth: 'none',
          padding: '6px 24px 10px 0',
          fontFamily: SANS,
        }}
      >
        {groups.map((grp, gi) => {
          const items = tabs.filter(t => t.group === grp)
          return (
            <div
              key={grp}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                paddingLeft: gi === 0 ? 0 : 14,
                marginLeft: gi === 0 ? 0 : 14,
                borderLeft: gi === 0 ? 'none' : `1px solid ${C.line}`,
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  fontSize: 9.5,
                  fontWeight: 800,
                  letterSpacing: '.12em',
                  textTransform: 'uppercase',
                  color: C.mute,
                  marginRight: 4,
                  whiteSpace: 'nowrap',
                }}
              >
                {grp}
              </span>
              {items.map(t => {
                const on = t.seg === activeSeg
                const href = t.seg ? `${base}/${t.seg}` : base
                return (
                  <Link
                    key={t.seg || 'overview'}
                    href={href}
                    aria-current={on ? 'page' : undefined}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      minHeight: 40,
                      padding: '6px 12px',
                      borderRadius: 6,
                      fontSize: 13.5,
                      fontWeight: on ? 800 : 600,
                      textDecoration: 'none',
                      whiteSpace: 'nowrap',
                      color: on ? '#FAF8F3' : '#3d382f',
                      background: on ? C.ink : 'transparent',
                      border: `1px solid ${on ? C.ink : 'transparent'}`,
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
