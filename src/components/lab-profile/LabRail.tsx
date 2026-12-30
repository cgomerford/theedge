'use client'

// src/components/lab-profile/LabRail.tsx
//
// The Pitching Lab's rebuilt tools down the left rail. Styles come from OverviewBoard's OVERVIEW_CSS.
// Uses canonical URLs (deriving the named slug base from the current pathname when available so clicks
// never incur a redirect hop) and filters tabs cleanly for minor-league-only pitchers and release flags.

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createContext, useContext, type ReactNode } from 'react'
import { PITCHING_LAB_TABS } from '@/components/labs/LabGroupedTabs'
import { HIDDEN_PITCHING_TABS, PRERELEASE_HIDDEN } from '@/lib/release-flags'

type RailScope = { minorsOnly: boolean; hasMilbShape: boolean }
const RailScopeContext = createContext<RailScope>({ minorsOnly: false, hasMilbShape: false })

export function PitchingLabRailProvider({ minorsOnly, hasMilbShape, children }: RailScope & { children: ReactNode }) {
  return <RailScopeContext.Provider value={{ minorsOnly, hasMilbShape }}>{children}</RailScopeContext.Provider>
}

export default function LabRail({ base, active }: { base: string; active: string }) {
  const { minorsOnly, hasMilbShape } = useContext(RailScopeContext)
  const pathname = usePathname()
  const pathBase = pathname?.startsWith('/mlb/lab/pitching-lab/')
    ? pathname.split('/').slice(0, 5).join('/')
    : null
  const resolvedBase = pathBase || base

  const tabs = PITCHING_LAB_TABS.filter(t => {
    if (PRERELEASE_HIDDEN && HIDDEN_PITCHING_TABS.includes(t.seg)) return false
    if (!minorsOnly) return true
    if (t.seg === '' || t.seg === 'career' || t.seg === 'shape') return true
    if (t.seg === 'similar' && hasMilbShape) return true
    return false
  })

  const groups = [...new Set(tabs.map(t => t.group))]
  return (
    <nav className="ov-rail" aria-label="Pitching Lab tools">
      {groups.map(g => (
        <div key={g}>
          <h2>{g}</h2>
          {tabs
            .filter(t => t.group === g)
            .map(t => {
              const href = t.seg ? `${resolvedBase}/${t.seg}` : resolvedBase
              return (
                <Link key={t.seg || 'overview'} href={href} aria-current={t.seg === active ? 'page' : undefined}>
                  {t.label}
                </Link>
              )
            })}
        </div>
      ))}
    </nav>
  )
}
