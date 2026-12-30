// src/lib/lab-profile/park-walls.ts
//
// Outfield wall heights in feet, by stretch of fence: [from degrees, to degrees, height]. 0 is straight center, negative is left field.
// From each park's Wikipedia article (read 2026-12-22), except Kauffman's 2026 height, which is from news of that year's change.
// The articles name a section ("right field"), not angles, so where each stretch starts and ends is approximate.
// Anything not listed here is unconfirmed and drawn at DEFAULT_WALL. By MLB team id.
export const DEFAULT_WALL = 8

export const WALLS: Record<number, [number, number, number][]> = {
  108: [[18, 45, 18]],                                                            // Angels: right field
  110: [[18, 45, 21]],                                                            // Orioles: right field
  111: [[-45, -8, 37]],                                                          // Red Sox: left field
  112: [[-45, -32, 15], [-32, 32, 11.5], [32, 45, 15]],                           // Cubs: corners and bleachers
  114: [[-45, -15, 19], [-15, 45, 9]],                                            // Guardians
  115: [[18, 45, 16.5]],                                                          // Rockies: the right-field scoreboard wall
  116: [[-10, 45, 7]],                                                            // Tigers: center to right
  117: [[-45, -20, 19]],                                                          // Astros: left field
  118: [[-45, 45, 8.5]],                                                          // Royals, 2026
  121: [[-45, -18, 8]],                                                           // Mets: left field
  134: [[-45, -18, 6], [-12, 12, 10], [18, 45, 21]],                              // Pirates
  135: [[18, 45, 8]],                                                             // Padres: right field
  137: [[-45, -15, 8], [-15, 3, 7], [3, 10, 10], [10, 22, 20], [22, 45, 24]],     // Giants
  145: [[-45, 45, 8]],                                                            // White Sox
  147: [[-45, 45, 8]],                                                            // Yankees: about 8 to 8.5
}

export const wallAt = (teamId: number, deg: number) => WALLS[teamId]?.find(([from, to]) => deg >= from && deg <= to)?.[2] ?? DEFAULT_WALL

/** What the page says about how far the drawn heights can be trusted. */
export function wallNote(teamId: number): string {
  const w = WALLS[teamId]
  if (!w) return `Wall heights here are not confirmed: all drawn at ${DEFAULT_WALL} ft.`
  const full = w.reduce((n, [a, b]) => n + b - a, 0) >= 75
  return `Wall heights ${full ? '' : 'for part of the fence '}from public sources: ${[...new Set(w.map(x => x[2]))].join(', ')} ft.${full ? '' : ` The rest is unconfirmed, drawn at ${DEFAULT_WALL} ft.`}`
}
