// src/components/spray-lab/format.ts: colours and number formats shared by the Spray Lab pieces. Small orange TEXT uses ORANGE_TEXT (#B83A0E); orange is for fills only.
export const ORANGE = '#FF5722'
export const ORANGE_TEXT = '#B83A0E'
export const INK = '#1A1A1A'
export const BODY = '#5B5347'
export const LINE = '#E7E2D8'
export const GREY = '#B0A898'
export const SOFT = '#F1EEE6'

export const w3 = (v: number | null | undefined): string => (v == null ? '—' : v.toFixed(3).replace(/^0/, '').replace(/^-0/, '-'))
/** points of wOBA: .010 is 10 points */
export const pts = (v: number | null | undefined): string => (v == null ? '—' : `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 1000))} pts`)
export const pct1 = (v: number | null | undefined): string => (v == null ? '—' : `${(v * 100).toFixed(1)}%`)
export const fmtN = (n: number): string => n.toLocaleString('en-US')

// slate (below Statcast) -> neutral -> terracotta (above Statcast), shared by the surface, the dots and the proof bar
const NEG = ['#E5E0D5', '#5C6B73', '#233947'], POS = ['#E5E0D5', '#D95D39', '#B83B1A']
const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
export function ramp(stops: string[], t: number): string {
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), f = x - i
  const a = hexRgb(stops[i]), b = hexRgb(stops[i + 1])
  return `rgb(${[0, 1, 2].map(k => Math.round(a[k] + (b[k] - a[k]) * f)).join(',')})`
}
export const NEG_STOPS = NEG, POS_STOPS = POS
/** wOBA points as a fraction (-0.45 .. +0.55) to a colour */
export const diffColour = (d: number): string => (d < 0 ? ramp(NEG, d / -0.45) : ramp(POS, d / 0.55))
