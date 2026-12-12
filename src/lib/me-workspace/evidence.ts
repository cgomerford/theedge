// src/lib/me-workspace/evidence.ts
//
// The SignalEvidencePacket: the one structured record every signal card renders from
// (CLAUDE.md §10.5 "calculate before you generate"). The plain-English takeaway is written from the
// packet's numbers, and "Show math" prints the packet itself. Pure and dependency-free (unit-tested).
//
// Reliability (CLAUDE.md §10.4): R(n) = n / (n + M), regressed estimate θ̂ = R·observed + (1 − R)·prior.
// Severity (DESIGN_SYSTEM.md §0.4): critical R ≥ 0.5 · analytical 0.2 ≤ R < 0.5 · routine below.
//
// M (stabilization constants): "published" values are the widely cited split-half points
// (Carleton / Pavlidis & Brooks). "provisional" values are ours, picked so one outing of a pitch type
// carries moderate weight; they are labelled provisional on every card until a reliability study
// (Section 3) replaces them. Never present a provisional M as settled.

export type Severity = 'critical' | 'analytical' | 'routine'
export type Direction = 'up' | 'down' | 'flat'

export type MetricKey = 'velo' | 'ivb' | 'hb' | 'slot' | 'usage' | 'woba_gap' | 'era_gap' | 'k_pct' | 'bb_pct'

export type MetricSpec = {
  key: MetricKey
  label: string
  short: string
  unit: string
  digits: number
  nUnit: 'pitches' | 'PA' | 'IP' | 'BF'
  M: number
  mSource: 'published' | 'provisional'
  /** true when "up" is better for the player the card is about (null = neither) */
  upIsBetter: boolean | null
}

export const METRICS: Record<MetricKey, MetricSpec> = {
  velo: { key: 'velo', label: 'Velocity', short: 'mph', unit: 'mph', digits: 1, nUnit: 'pitches', M: 15, mSource: 'provisional', upIsBetter: true },
  ivb: { key: 'ivb', label: 'Induced vertical break', short: 'IVB', unit: '"', digits: 1, nUnit: 'pitches', M: 20, mSource: 'provisional', upIsBetter: null },
  hb: { key: 'hb', label: 'Horizontal break (arm side +)', short: 'HB', unit: '"', digits: 1, nUnit: 'pitches', M: 20, mSource: 'provisional', upIsBetter: null },
  slot: { key: 'slot', label: 'Arm angle', short: 'arm angle', unit: '°', digits: 0, nUnit: 'pitches', M: 10, mSource: 'provisional', upIsBetter: null },
  usage: { key: 'usage', label: 'Usage', short: 'usage', unit: '%', digits: 0, nUnit: 'pitches', M: 60, mSource: 'provisional', upIsBetter: null },
  woba_gap: { key: 'woba_gap', label: 'wOBA minus xwOBA', short: 'wOBA − xwOBA', unit: '', digits: 3, nUnit: 'PA', M: 500, mSource: 'provisional', upIsBetter: null },
  era_gap: { key: 'era_gap', label: 'ERA minus xERA', short: 'ERA − xERA', unit: '', digits: 2, nUnit: 'IP', M: 120, mSource: 'provisional', upIsBetter: null },
  k_pct: { key: 'k_pct', label: 'Strikeout rate', short: 'K%', unit: '%', digits: 1, nUnit: 'PA', M: 60, mSource: 'published', upIsBetter: null },
  bb_pct: { key: 'bb_pct', label: 'Walk rate', short: 'BB%', unit: '%', digits: 1, nUnit: 'PA', M: 120, mSource: 'published', upIsBetter: null },
}

export type SignalEvidencePacket = {
  id: string
  metric: MetricSpec
  /** e.g. 'FF' when the packet is about one pitch type */
  pitchType: string | null
  pitchName: string | null
  observed: number
  prior: number
  priorLabel: string
  n: number
  M: number
  R: number
  thetaHat: number
  rawDelta: number
  regressedDelta: number
  direction: Direction
  severity: Severity
  /** Pro-dense statistics; null = not computed for this source yet (shown as "—", never invented) */
  stats: { z: number | null; d2: number | null; tvd: number | null }
  timestamp: string
  source: string
  formula: string
}

export const reliability = (n: number, M: number): number => (n <= 0 || M <= 0 ? 0 : n / (n + M))

export function severityOf(R: number): Severity {
  if (R >= 0.5) return 'critical'
  if (R >= 0.2) return 'analytical'
  return 'routine'
}

const round = (v: number, d: number) => Number(v.toFixed(d))

export function buildPacket(p: {
  id: string
  metric: MetricKey
  pitchType?: string | null
  pitchName?: string | null
  observed: number
  prior: number
  priorLabel: string
  n: number
  timestamp: string
  source: string
  stats?: Partial<SignalEvidencePacket['stats']>
  /** Override M (e.g. a fixture); defaults to the metric's constant. */
  M?: number
}): SignalEvidencePacket {
  const spec = METRICS[p.metric]
  const M = p.M ?? spec.M
  const R = reliability(p.n, M)
  const thetaHat = R * p.observed + (1 - R) * p.prior
  const d = spec.digits + 1
  const rawDelta = round(p.observed - p.prior, d)
  const regressedDelta = round(thetaHat - p.prior, d)
  const eps = 0.5 * 10 ** -spec.digits
  return {
    id: p.id,
    metric: spec,
    pitchType: p.pitchType ?? null,
    pitchName: p.pitchName ?? null,
    observed: p.observed,
    prior: p.prior,
    priorLabel: p.priorLabel,
    n: p.n,
    M,
    R: round(R, 3),
    thetaHat: round(thetaHat, d),
    rawDelta,
    regressedDelta,
    direction: Math.abs(rawDelta) < eps ? 'flat' : rawDelta > 0 ? 'up' : 'down',
    severity: severityOf(R),
    stats: { z: p.stats?.z ?? null, d2: p.stats?.d2 ?? null, tvd: p.stats?.tvd ?? null },
    timestamp: p.timestamp,
    source: p.source,
    formula: `R = n/(n+M) = ${p.n}/(${p.n}+${M}) = ${R.toFixed(2)}; θ̂ = R·obs + (1−R)·prior`,
  }
}

/** The highest severity in a group (an Outing Incident takes its worst member). */
export function maxSeverity(xs: Severity[]): Severity {
  return xs.includes('critical') ? 'critical' : xs.includes('analytical') ? 'analytical' : 'routine'
}

/** Packet as plain JSON for the "Show math" view (spec object flattened to its key and M source). */
export function packetJson(p: SignalEvidencePacket): Record<string, unknown> {
  const { metric, ...rest } = p
  return { metric: metric.key, unit: metric.unit, n_unit: metric.nUnit, m_source: metric.mSource, ...rest }
}
