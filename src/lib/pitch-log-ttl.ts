// src/lib/pitch-log-ttl.ts
//
// How long a stored season pitch log counts as fresh. A log fetched after the season ended can never change, so it stays fresh for good.
// Before this, every stored log expired after 18 hours even in December, and the next visitor waited about 8 seconds for a live Savant pull of identical rows.
// A log fetched DURING the season still expires on the old clock, so the last games are always picked up.

/** Regular-season logs are final by 10 November (UTC): the season is over and late scoring changes are in. */
export function pitchLogTtlSeconds(season: number, baseSeconds: number, now = Date.now()): number {
  const sinceFinal = Math.floor((now - Date.UTC(season, 10, 10)) / 1000)
  return Math.max(baseSeconds, sinceFinal)
}
