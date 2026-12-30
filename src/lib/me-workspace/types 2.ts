// src/lib/me-workspace/types.ts
//
// Shared types for the My x9Lab Nerve Center workspace (/me?v=3).
// Dependency-free: imported by the server page, the Zustand store and client components.

export type EntityScope = 'all' | 'pitchers' | 'hitters' | 'milb' | 'teams' | (string & {})
export type RollingWindow = '3starts_7g' | '15g' | '30g' | 'season'
export type SplitFilter = 'all' | 'vsL' | 'vsR' | '2strike' | 'heart'
export type ExplainMode = 'scout' | 'pro'
export type SeasonalMode = 'in_season' | 'trade_deadline' | 'offseason_lockout'

/** Foundation for cross-filtering: clicking a signal, pitch or outing selects it everywhere. */
export type ActiveSelection = {
  entityId: string
  entityType: 'player' | 'team'
  signalId: string | null
  pitchType: string | null
  outingDate: string | null
  /** Display name for the "Filtered by" chip; not stored in the URL (filled in by the inbox after a reload). */
  label?: string | null
}

export const SEASONAL_MODES: readonly SeasonalMode[] = ['in_season', 'trade_deadline', 'offseason_lockout']

// Visible names. George (2026-12-08): no "lockout" wording, always plain "offseason".
export const MODE_LABEL: Record<SeasonalMode, string> = {
  in_season: 'In-season desk',
  trade_deadline: 'Trade deadline desk',
  offseason_lockout: 'Offseason desk',
}

export const WINDOW_LABEL: Record<RollingWindow, string> = {
  '3starts_7g': 'Last 3 starts / 7 games',
  '15g': 'Last 15 games',
  '30g': 'Last 30 games',
  season: 'Season',
}
export const WINDOW_SHORT: Record<RollingWindow, string> = { '3starts_7g': '3 GS / 7 G', '15g': '15 G', '30g': '30 G', season: 'Season' }

export const SPLIT_LABEL: Record<SplitFilter, string> = {
  all: 'All PAs',
  vsL: 'vs LHP / LHB',
  vsR: 'vs RHP / RHB',
  '2strike': '2-strike counts',
  heart: 'Heart of the zone',
}

/** One card in the 4-card KPI strip. Everything is display-ready; the component does no maths. */
export type KpiCard = {
  id: string
  label: string
  value: string
  /** One plain sentence for Scout Brief. */
  brief: string
  /** Sample, window and method for Pro Dense ("n", source, how it is counted). */
  method: string
  /** Optional 0–100 bar (already normalized so higher = better). */
  bar?: { pct: number; tone: 'orange' | 'stone' | 'blue' } | null
  href?: string | null
}

export type ScheduleItem = {
  id: string
  /** ISO date (YYYY-MM-DD). */
  date: string
  title: string
  detail: string
  href?: string | null
  kind: 'game' | 'deadline' | 'countdown'
}

export type ScheduleModule = {
  title: string
  sub: string
  items: ScheduleItem[]
  /** Shown when items is empty: says what is coming instead of "no games". */
  emptyNote: string
  foot?: string | null
}

export type ModeContent = {
  kpis: KpiCard[]
  schedule: ScheduleModule
}

/** What the server hands the workspace shell. `preview` is true only for dev/admin fixture review. */
export type WorkspaceBoot = {
  /** ISO date the server rendered for (ET), so countdowns match between server and client. */
  today: string
  detectedMode: SeasonalMode
  preview: boolean
  /** Dev or admin: may open fixture preview. Shows the "Preview modes" link on real data. */
  previewAllowed: boolean
  modes: Partial<Record<SeasonalMode, ModeContent>>
  clubs: { id: string; label: string }[]
}
