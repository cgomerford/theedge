// Batted-ball flight model for the Spray Lab mockup: gravity + air drag + Magnus lift, integrated in small steps, with wind, air temperature and altitude changing the air the ball moves through.
// WHAT IT IS: a physics estimate from launch speed, launch angle and spray angle (all measured by Statcast). WHAT IT IS NOT: a tracked flight path. Statcast does not publish the ball's spin, so a spin is ASSUMED from the launch angle (ASSUMED_SPIN_RPM);
// the weather is whatever the user dials in, not the weather of the real game. The page labels both.
// Frame (feet): x = toward right field (+), y = toward centre field (the field angle 0 line), z = up. Wind and spray angles use field angles: 0 = centre field, + = toward right field.

export type Weather = { windMph: number; windDirDeg: number; tempF: number; altitudeFt: number }
export const NEUTRAL: Weather = { windMph: 0, windDirDeg: 0, tempF: 70, altitudeFt: 0 }
export type Launch = { evMph: number; laDeg: number; sprayDeg: number }
export type Flight = { pts: [number, number, number][]; distFt: number; hangS: number; apexFt: number }

const FT = 0.3048, MPH = 0.44704, G = 9.80665
const MASS = 0.1456, RADIUS = 0.0366, AREA = Math.PI * RADIUS * RADIUS, CD = 0.36
const CONTACT_FT = 3

/** the spin the model gives a ball (backspin, rpm): more loft, more backspin. An assumption, not a measurement. */
export const ASSUMED_SPIN_RPM = (laDeg: number) => Math.max(600, Math.min(3200, 500 + 45 * laDeg))

/** air density (kg per cubic metre) from the temperature and the altitude; dry air */
export function airDensity(tempF: number, altitudeFt: number): number {
  const tK = (tempF - 32) * 5 / 9 + 273.15
  const p = 101325 * Math.pow(1 - 2.25577e-5 * altitudeFt * FT, 5.25588)
  return p / (287.05 * tK)
}

export function simulateTrajectory(l: Launch, w: Weather = NEUTRAL, dt = 0.01): Flight {
  const rho = airDensity(w.tempF, w.altitudeFt)
  const th = (l.sprayDeg * Math.PI) / 180, la = (l.laDeg * Math.PI) / 180, v0 = l.evMph * MPH
  let p = [0, 0, CONTACT_FT * FT]
  let v = [v0 * Math.cos(la) * Math.sin(th), v0 * Math.cos(la) * Math.cos(th), v0 * Math.sin(la)]
  const wd = (w.windDirDeg * Math.PI) / 180, wv = [w.windMph * MPH * Math.sin(wd), w.windMph * MPH * Math.cos(wd), 0]
  const omega = (ASSUMED_SPIN_RPM(l.laDeg) * 2 * Math.PI) / 60
  const pts: [number, number, number][] = [[p[0] / FT, p[1] / FT, p[2] / FT]]
  let t = 0, apex = p[2]
  while (t < 12) {
    const rel = [v[0] - wv[0], v[1] - wv[1], v[2] - wv[2]], sp = Math.hypot(rel[0], rel[1], rel[2])
    const vh = [rel[0] / sp, rel[1] / sp, rel[2] / sp]
    const S = (RADIUS * omega) / sp, cl = 1 / (2.32 + 0.4 / S)
    const up = [-vh[2] * vh[0], -vh[2] * vh[1], 1 - vh[2] * vh[2]], un = Math.hypot(up[0], up[1], up[2]) || 1
    const kd = (0.5 * rho * CD * AREA * sp) / MASS, kl = (0.5 * rho * cl * AREA * sp * sp) / MASS
    const a = [-kd * rel[0] + (kl * up[0]) / un, -kd * rel[1] + (kl * up[1]) / un, -kd * rel[2] + (kl * up[2]) / un - G]
    const np = [p[0] + v[0] * dt, p[1] + v[1] * dt, p[2] + v[2] * dt]
    v = [v[0] + a[0] * dt, v[1] + a[1] * dt, v[2] + a[2] * dt]
    t += dt
    if (np[2] <= 0) { const f = p[2] / (p[2] - np[2]); p = [p[0] + (np[0] - p[0]) * f, p[1] + (np[1] - p[1]) * f, 0]; pts.push([p[0] / FT, p[1] / FT, 0]); t -= dt * (1 - f); break }
    p = np; apex = Math.max(apex, p[2])
    if (pts.length % 4 === 0 || true) pts.push([p[0] / FT, p[1] / FT, p[2] / FT])
  }
  return { pts, distFt: Math.hypot(p[0], p[1]) / FT, hangS: t, apexFt: apex / FT }
}

/** just the carry distance, for the counts: coarser step, no point list kept */
export function carryFt(l: Launch, w: Weather = NEUTRAL): number { return simulateTrajectory(l, w, 0.02).distFt }
