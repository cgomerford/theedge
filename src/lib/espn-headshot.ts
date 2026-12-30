// src/lib/espn-headshot.ts
//
// The one place an ESPN photo address is built. MLB's photo host serves no headshots during the lockout (checked 2026-12-22); George chose ESPN's with our own
// avatar as backup, knowing they are not licensed to us. To stop using them, return null here and every caller falls back to the avatar.
// The id table is written by scripts/build_espn_headshot_ids.py.
import ids from './espn-headshot-ids.json'

export function espnHeadshotUrl(mlbId: number): string | null {
  const espn = (ids as Record<string, number>)[String(mlbId)]
  return espn ? `https://a.espncdn.com/i/headshots/mlb/players/full/${espn}.png` : null
}
