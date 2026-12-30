'use client'

// src/components/lab-profile/TabShareContext.tsx
//
// Shared context + declarative hook letting every Pitching Lab and Batting Lab tab
// register its live high-level summary & bespoke SVG visualization for the Pro-only
// "Share for X" card studio mounted in ProfileHeader / LabShell.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type ShareKpi = {
  label: string
  value: string
  sub?: string
  pct?: number | null
  accent?: 'blue' | 'orange' | 'good' | 'bad' | 'ink'
}

export type MovementVisual = {
  kind: 'movement'
  title: string
  subtitle?: string
  throws: 'L' | 'R'
  pitches: {
    code: string
    name: string
    color: string
    ivb: number
    hb: number
    usage: number
    velo: number | null
    whiff?: number | null
    rv100?: number | null
  }[]
}

export type PercentilesVisual = {
  kind: 'percentiles'
  title: string
  subtitle?: string
  items: {
    label: string
    value: string
    pct: number | null
    league?: string
  }[]
  breakdownTitle?: string
  breakdown?: { label: string; share: number; color: string }[]
}

export type ArsenalVisual = {
  kind: 'arsenal'
  title: string
  subtitle?: string
  columns: [string, string, string, string]
  rows: {
    code: string
    name: string
    color: string
    share: number
    c1: string
    c2: string
    c3: string
    c4: string
    c4Tone?: 'good' | 'bad' | 'ink'
  }[]
}

export type ZoneGridVisual = {
  kind: 'zoneGrid'
  title: string
  subtitle?: string
  metricLabel: string
  /** 9 strike-zone cells (1..9, catcher's view top-left to bottom-right) */
  zones: { zone: number; label: string; intensity: number; tone?: 'blue' | 'red' }[]
  /** Optional 4 chase corners (11,12,13,14) */
  corners?: { zone: number; label: string; intensity: number }[]
  ringBars?: { label: string; share: number; detail: string; color: string }[]
}

export type SprayVisual = {
  kind: 'spray'
  title: string
  subtitle?: string
  points: { x: number; y: number; outcome: 'hr' | 'hit' | 'out' }[]
  dirs: { label: string; pct: number; detail?: string; color: string }[]
}

export type BarrelMapVisual = {
  kind: 'barrelMap'
  title: string
  subtitle?: string
  points: { la: number; ev: number; outcome: 'hr' | 'hit' | 'out' }[]
  windows?: { label: string; share: number; detail: string }[]
}

export type DumbbellsVisual = {
  kind: 'dumbbells'
  title: string
  subtitle?: string
  rows: {
    label: string
    ownText: string
    shapeText: string
    leagueText: string
    /** 0..1 normalized positions along the horizontal track */
    ownPos: number
    shapePos: number
    leaguePos: number
    better: boolean
  }[]
}

export type TrendVisual = {
  kind: 'trend'
  title: string
  subtitle?: string
  series: {
    label: string
    color: string
    dashed?: boolean
    points: { x: string; y: number }[]
  }[]
  formatY?: 'era' | 'woba' | 'pct' | 'velo' | 'num'
  invertY?: boolean
}

export type BarsVisual = {
  kind: 'bars'
  title: string
  subtitle?: string
  rows: {
    label: string
    sub?: string
    valueText: string
    detail?: string
    /** 0..1 fill fraction */
    fill: number
    color: string
  }[]
}

export type RangeCompassVisual = {
  kind: 'rangeCompass'
  title: string
  subtitle?: string
  position: '1B' | '2B' | '3B' | 'SS' | 'LF' | 'CF' | 'RF'
  oaa: number | null
  back: { label: string; val: number }
  inFront: { label: string; val: number }
  toward3B: { label: string; val: number }
  toward1B: { label: string; val: number }
}

export type TabShareVisual =
  | MovementVisual
  | PercentilesVisual
  | ArsenalVisual
  | ZoneGridVisual
  | SprayVisual
  | BarrelMapVisual
  | DumbbellsVisual
  | TrendVisual
  | BarsVisual
  | RangeCompassVisual

export type TabShareCardSpec = {
  /** Tab identifier (e.g. 'overview', 'location', 'swing') */
  tabKey: string
  /** Display label for the tab pill & X post header (e.g. 'Location Lab') */
  tabLabel: string
  /** Short analytical headline summarizing the view */
  headline: string
  /** Season year (e.g. 2026) */
  season?: number | null
  /** Sample size & data provenance note shown cleanly on the card */
  sampleNote?: string
  /** 3-4 hero KPI tiles */
  kpis: ShareKpi[]
  /** Primary bespoke data visualization */
  visual: TabShareVisual
  /** Optional compact secondary highlights list (2-4 punchy rows) */
  highlights?: { label: string; value: string; tone?: 'blue' | 'good' | 'bad' | 'ink' }[]
  /** Optional pre-written tweet summary line (falls back to auto-generated summary from KPIs) */
  tweetSummary?: string
  /** Optional subject override (used by multi-player/club labs like Defense Lab) */
  subject?: {
    name: string
    playerId?: number
    teamId?: number
    teamName?: string
    facts?: string
    primaryColor?: string
  }
}

export type SharePlayerMeta = {
  playerId: number
  name: string
  role: 'pitching' | 'hitting' | 'defense'
  facts: string
  canonicalPath: string
  team?: {
    id: number
    name: string
    slug: string
    abbrev?: string
    primary_color: string
  }
}

type LabShareContextValue = {
  player: SharePlayerMeta
  spec: TabShareCardSpec | null
  open: boolean
  setOpen: (open: boolean) => void
  register: (id: string, spec: TabShareCardSpec | null) => void
}

const LabShareContext = createContext<LabShareContextValue | null>(null)

export function LabShareProvider({
  player,
  children,
  studio,
}: {
  player: SharePlayerMeta
  children: ReactNode
  studio: (ctx: { player: SharePlayerMeta; spec: TabShareCardSpec | null; open: boolean; onClose: () => void }) => ReactNode
}) {
  const [entry, setEntry] = useState<{ id: string; spec: TabShareCardSpec } | null>(null)
  const [open, setOpen] = useState(false)

  const register = useCallback((id: string, next: TabShareCardSpec | null) => {
    setEntry(prev => {
      if (next === null) return prev?.id === id ? null : prev
      return { id, spec: next }
    })
  }, [])

  const value = useMemo<LabShareContextValue>(
    () => ({ player, spec: entry?.spec ?? null, open, setOpen, register }),
    [player, entry, open, register],
  )

  return (
    <LabShareContext.Provider value={value}>
      {children}
      {studio({ player, spec: entry?.spec ?? null, open, onClose: () => setOpen(false) })}
    </LabShareContext.Provider>
  )
}

export function useLabShare() {
  return useContext(LabShareContext)
}

/**
 * Register the current tab's X Share Card spec with the surrounding LabShell.
 * Pass a memoized spec (or null while loading); automatically clears on unmount.
 */
export function useTabShareCard(spec: TabShareCardSpec | null) {
  const ctx = useContext(LabShareContext)
  const register = ctx?.register
  const id = spec?.tabKey ?? '__empty__'

  useEffect(() => {
    if (!register || !spec) return
    register(id, spec)
    return () => register(id, null)
  }, [register, id, spec])
}
