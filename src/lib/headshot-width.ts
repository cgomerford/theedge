// MLB photo host (the mlb-images one) only serves a fixed set of widths — any
// other width, or any extra transform (c_fill, f_auto, q_100…), returns 404.
// During the lockout, small widths (40–80) are frequently uncached (404) while
// w_120 and w_213 remain cached for nearly all MLB and MiLB players.
// Starting at 120 keeps thumbnails crisp on Retina screens (~6 KB JPEG) and hits
// cache on the first request. Dependency-free: safe on client and server.
const ALLOWED = [120, 160, 180, 213, 240, 256, 300, 320, 360, 400, 426, 480, 640]

export function snapHeadshotWidth(w: number): number {
  const want = Number.isFinite(w) && w > 0 ? w : 213
  return ALLOWED.find((a) => a >= want) ?? ALLOWED[ALLOWED.length - 1]
}

/** Ordered cached widths to try on the MLB photo host when a requested width 404s. */
export const HEADSHOT_FALLBACK_WIDTHS = [120, 213, 180, 240, 96, 360, 640] as const
