// src/lib/lab-profile/approach.ts
//
// Vertical approach angle: how steeply a pitch is falling as it crosses the front of the plate, from Statcast's own speed and acceleration terms.
// traj = [vx0, vy0, vz0, ax, ay, az, ...] measured 50 ft from the plate, in feet and seconds. Same maths as the pitching Shape tab (pitch-shape/dossier.ts).

const FRONT_OF_PLATE = 17 / 12

/** Degrees, negative = falling. null when the pitch has no flight terms. */
export function approachAngle(traj: number[] | null | undefined): number | null {
  if (!traj || traj.length < 6 || traj.slice(0, 6).some(v => !Number.isFinite(v))) return null
  const [, vy0, vz0, , ay, az] = traj
  const disc = vy0 * vy0 - 2 * ay * (50 - FRONT_OF_PLATE)
  if (disc <= 0 || Math.abs(ay) < 1e-6) return null
  const t = (-vy0 - Math.sqrt(disc)) / ay
  const vy = vy0 + ay * t, vz = vz0 + az * t
  return vy < 0 ? (Math.atan2(vz, -vy) * 180) / Math.PI : null
}
