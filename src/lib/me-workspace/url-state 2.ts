// src/lib/me-workspace/url-state.ts
//
// Pure parse/serialize between the workspace slicers and the URL query string, so a view can be
// shared or reloaded. Defaults are left out of the URL to keep links short. Unknown values fall
// back to defaults (a hand-edited URL can never put the store in an impossible state).
//
//   scope  = all | pitchers | hitters | milb | teams | club:<id>
//   win    = 3starts_7g | 15g | 30g | season
//   split  = all | vsL | vsR | 2strike | heart
//   view   = scout | pro
//   preview= in_season | trade_deadline | offseason_lockout   (dev/admin only; the server decides whether it is honoured)
//   sel    = <player|team>.<entityId>.<signalId>.<pitchType>.<outingDate>   ("-" for empty parts)

import type { ActiveSelection, EntityScope, ExplainMode, RollingWindow, SeasonalMode, SplitFilter } from './types'
import { SEASONAL_MODES } from './types'

export type UrlSlicers = {
  entityScope: EntityScope
  rollingWindow: RollingWindow
  splitFilter: SplitFilter
  explainMode: ExplainMode
  previewMode: SeasonalMode | null
  activeSelection: ActiveSelection | null
}

export const SLICER_DEFAULTS: UrlSlicers = {
  entityScope: 'all',
  rollingWindow: '15g',
  splitFilter: 'all',
  explainMode: 'scout',
  previewMode: null,
  activeSelection: null,
}

const SCOPES = ['all', 'pitchers', 'hitters', 'milb', 'teams'] as const
const WINDOWS: readonly RollingWindow[] = ['3starts_7g', '15g', '30g', 'season']
const SPLITS: readonly SplitFilter[] = ['all', 'vsL', 'vsR', '2strike', 'heart']

const oneOf = <T extends string>(v: string | null, list: readonly T[]): T | null => (v != null && (list as readonly string[]).includes(v) ? (v as T) : null)

function parseScope(v: string | null): EntityScope | null {
  if (!v) return null
  if ((SCOPES as readonly string[]).includes(v)) return v
  return /^club:[a-z0-9-]{1,40}$/.test(v) ? v : null
}

function parseSelection(v: string | null): ActiveSelection | null {
  if (!v) return null
  const [type, id, signal, pitch, date] = v.split('.')
  if ((type !== 'player' && type !== 'team') || !id || !/^[\w-]{1,40}$/.test(id)) return null
  const part = (x: string | undefined) => (x && x !== '-' ? x : null)
  const outing = part(date)
  return {
    entityType: type,
    entityId: id,
    signalId: part(signal),
    pitchType: part(pitch),
    outingDate: outing && /^\d{4}-\d{2}-\d{2}$/.test(outing) ? outing : null,
  }
}

function serializeSelection(s: ActiveSelection): string {
  return [s.entityType, s.entityId, s.signalId ?? '-', s.pitchType ?? '-', s.outingDate ?? '-'].join('.')
}

export function parseSlicers(params: URLSearchParams): UrlSlicers {
  return {
    entityScope: parseScope(params.get('scope')) ?? SLICER_DEFAULTS.entityScope,
    rollingWindow: oneOf(params.get('win'), WINDOWS) ?? SLICER_DEFAULTS.rollingWindow,
    splitFilter: oneOf(params.get('split'), SPLITS) ?? SLICER_DEFAULTS.splitFilter,
    explainMode: oneOf(params.get('view'), ['scout', 'pro'] as const) ?? SLICER_DEFAULTS.explainMode,
    previewMode: oneOf(params.get('preview'), SEASONAL_MODES),
    activeSelection: parseSelection(params.get('sel')),
  }
}

/** Writes the slicers onto a copy of `base` (other params such as v=3 are kept). */
export function writeSlicers(base: URLSearchParams, s: UrlSlicers): URLSearchParams {
  const out = new URLSearchParams(base)
  const set = (k: string, v: string | null, def: string | null) => (v == null || v === def ? out.delete(k) : out.set(k, v))
  set('scope', s.entityScope, SLICER_DEFAULTS.entityScope)
  set('win', s.rollingWindow, SLICER_DEFAULTS.rollingWindow)
  set('split', s.splitFilter, SLICER_DEFAULTS.splitFilter)
  set('view', s.explainMode, SLICER_DEFAULTS.explainMode)
  set('preview', s.previewMode, null)
  set('sel', s.activeSelection ? serializeSelection(s.activeSelection) : null, null)
  return out
}
