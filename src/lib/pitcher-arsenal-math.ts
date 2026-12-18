// src/lib/pitcher-arsenal-math.ts
// Pure client-safe zone tilt math shared by HotZoneOverlay and BatterHotZoneOverlay.

export const LG_XWOBA = 0.320
export const LG_BA = 0.245
export const LG_WHIFF_PCT = 25.0

export function netTilt(
  hitterXwoba: number | null | undefined,
  pitcherBaAgainst: number | null | undefined,
  pitcherUsagePct: number | null | undefined,
  pitcherWhiffPct?: number | null,
): number {
  const hx = typeof hitterXwoba === 'number' ? hitterXwoba : LG_XWOBA
  const pb = typeof pitcherBaAgainst === 'number' ? pitcherBaAgainst : LG_BA
  const use = typeof pitcherUsagePct === 'number' ? pitcherUsagePct : 0

  const hitterThreat = (hx - LG_XWOBA) / LG_XWOBA
  const pitcherHoldBa = (LG_BA - pb) / LG_BA
  let pitcherHold = pitcherHoldBa
  if (typeof pitcherWhiffPct === 'number') {
    const pitcherHoldWhiff = (pitcherWhiffPct - LG_WHIFF_PCT) / LG_WHIFF_PCT
    pitcherHold = pitcherHoldBa * 0.6 + pitcherHoldWhiff * 0.4
  }

  const usageWeight = 0.5 + (use / 100) * 1.0
  return (pitcherHold - hitterThreat) * usageWeight
}
