// MLB photo host (the mlb-images one) only serves a fixed set of widths — any
// other width, or any extra transform (c_fill, f_auto, q_100…), returns 404. Snap a wanted width
// to the nearest allowed one (rounding up so the picture never looks soft).
// Allowed widths were checked against the live host on 2026-12-02. Dependency-free: safe on client and server.
const ALLOWED = [40, 56, 60, 64, 72, 80, 96, 100, 120, 160, 180, 213, 240, 256, 300, 320, 360, 400, 480, 640]

export function snapHeadshotWidth(w: number): number {
  const want = Number.isFinite(w) && w > 0 ? w : 213
  return ALLOWED.find((a) => a >= want) ?? ALLOWED[ALLOWED.length - 1]
}
