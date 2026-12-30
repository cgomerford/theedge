// src/components/pitch-shape/dossier/fmt.ts
// Pure numeric formatters for the Pitch Shape Dossier (zero prose).

export const f1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(1))
export const f2 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(2))
export const f3 = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? '–' : v.toFixed(3).replace(/^0/, '').replace(/^-0/, '-')
export const pct1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : `${(v * 100).toFixed(1)}%`)
export const pct0 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : `${Math.round(v * 100)}%`)
export const int0 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : Math.round(v).toLocaleString('en-US'))

export const signed = (v: number | null | undefined, d = 1, unit = '') => {
  if (v == null || !Number.isFinite(v)) return '–'
  const sign = v > 0 ? '+' : v < 0 ? '-' : ''
  return `${sign}${Math.abs(v).toFixed(d)}${unit}`
}

export const fmtUnit = (v: number | null | undefined, unit: string) => {
  if (v == null || !Number.isFinite(v)) return '–'
  if (unit === '%') return pct1(v)
  if (unit === 'woba') return f3(v)
  if (unit === 'runs') return signed(v, 2)
  if (unit === '°') return `${Math.round(v)}°`
  if (unit === 'rpm') return int0(v)
  if (unit === 'ft') return f2(v)
  return f1(v)
}

export const fmtMeasureVal = (k: 'whiff' | 'runs' | 'avg' | 'slg' | 'woba' | 'xwoba', v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return '–'
  if (k === 'whiff') return pct1(v)
  if (k === 'runs') return signed(v, 2)
  return f3(v)
}

export const fmtMeasureDelta = (k: 'whiff' | 'runs' | 'avg' | 'slg' | 'woba' | 'xwoba', d: number | null | undefined) => {
  if (d == null || !Number.isFinite(d)) return '–'
  if (k === 'whiff') return `${d >= 0 ? '+' : '-'}${Math.abs(d * 100).toFixed(1)}`
  if (k === 'runs') return signed(d, 2)
  const s = Math.abs(d).toFixed(3).replace(/^0/, '')
  return `${d >= 0 ? '+' : '-'}${s}`
}

export const MONTH_SHORT = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

export const SHAPE_TOLS = [
  { key: '1.0' as const, num: 1.0, label: '±1.0"' },
  { key: '1.5' as const, num: 1.5, label: '±1.5"' },
  { key: '2.0' as const, num: 2.0, label: '±2.0"' },
] as const
