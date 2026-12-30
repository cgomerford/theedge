// src/lib/field-running/the-race.ts
//
// Physics & clock math for "The Race" (V11): runner and ball on one clock.
//   1. Single-Play Mode: scales Savant 90-foot 5ft running splits to the user's clip-marked
//      foot-down time, and places batted ball -> fielder exchange -> drag-decelerated throw
//      on the exact same timeline.
//   2. Steal Mode (Season Averages): compares pitcher delivery + pitch flight + catcher pop
//      + tag against runner lead + jump + sprint acceleration. Explicitly labelled as averages.

const FPS_PER_MPH = 1.46667
const AVG_PITCH_FLIGHT_RATIO = 0.93
const THROW_DRAG_K = 0.00189 // aerodynamic drag constant (ft^-1, Cd ~0.35 at sea level)

/** 19 cumulative 5-ft anchors (0..90 ft) for an average MLB runner (~4.35 s home-to-1B). */
export const MLB_AVG_SPLITS_90: number[] = [
  0.00, 0.56, 0.89, 1.18, 1.44, 1.68, 1.91, 2.13, 2.34, 2.55,
  2.75, 2.95, 3.15, 3.35, 3.55, 3.75, 3.95, 4.15, 4.35,
]

/** Trea Turner's 90-ft split shape (~4.10 s base) used for his verified Aug 6, 2026 infield single preset. */
export const TREA_TURNER_SPLITS_90: number[] = [
  0.00, 0.53, 0.84, 1.11, 1.35, 1.58, 1.79, 2.00, 2.20, 2.39,
  2.58, 2.77, 2.96, 3.15, 3.34, 3.53, 3.72, 3.91, 4.10,
]

export const FIRST_BASE_FT = { x: 63.64, y: 63.64 }
export const SECOND_BASE_FT = { x: 0, y: 127.28 }
export const THIRD_BASE_FT = { x: -63.64, y: 63.64 }

export type PlayRaceInput = {
  runnerName: string
  runnerId?: number | null
  playTitle: string
  playDate: string
  fieldedSec: number
  thrownSec: number
  footDownSec: number
  ballThereSec: number
  fielderX: number // feet (+ 1B side, - 3B side)
  fielderY: number // feet (+ toward CF)
  splits90?: number[] | null // optional 19-point Savant 5-ft splits
  sprintSpeedFps?: number | null
}

export type PlayRaceResult = {
  marginSec: number // positive = runner wins (ballThere - footDown)
  winner: 'runner' | 'ball' | 'tie'
  uncertaintyLow: number
  uncertaintyHigh: number
  exchangeSec: number
  throwFlightSec: number
  throwDistanceFt: number
  estThrowMph: number
  runnerDistAtFieldedFt: number
  runnerDistAtThrownFt: number
  totalClockSec: number
  scaledSplits: { distFt: number; sec: number }[]
  precisionNote: string
}

export const TREA_TURNER_AUG_6_2026: PlayRaceInput = {
  runnerName: 'Trea Turner',
  runnerId: 607208,
  playTitle: 'Infield single to deep shortstop (WSH @ PHI, Inn 1)',
  playDate: '2026-08-06',
  fieldedSec: 1.83,
  thrownSec: 2.47,
  footDownSec: 4.14,
  ballThereSec: 4.23,
  fielderX: -52.6,
  fielderY: 117.9,
  splits90: TREA_TURNER_SPLITS_90,
  sprintSpeedFps: 29.9,
}

const r2 = (n: number) => Math.round(n * 100) / 100
const r1 = (n: number) => Math.round(n * 10) / 10

/** Scale a 19-point Savant split array to a play's marked foot-down time. */
export function scaleSplitsToPlay(splits90: number[] | null | undefined, footDownSec: number): { distFt: number; sec: number }[] {
  const base = splits90 && splits90.length === 19 && splits90[18] > 0 ? splits90 : MLB_AVG_SPLITS_90
  const alpha = footDownSec / base[18]
  return base.map((s, i) => ({ distFt: i * 5, sec: s * alpha }))
}

/** Runner distance in feet along the 90-ft baseline at clock time t (seconds). */
export function runnerDistanceAt(scaledSplits: { distFt: number; sec: number }[], t: number): number {
  if (t <= 0) return 0
  const last = scaledSplits[scaledSplits.length - 1]
  if (t >= last.sec) return 90
  for (let i = 0; i < scaledSplits.length - 1; i++) {
    const a = scaledSplits[i]
    const b = scaledSplits[i + 1]
    if (t >= a.sec && t <= b.sec) {
      const span = b.sec - a.sec
      const u = span > 0 ? (t - a.sec) / span : 0
      return a.distFt + (b.distFt - a.distFt) * u
    }
  }
  return 90
}

/** Runner (x, y) in field feet along home -> 1B at clock time t. */
export function runnerPointAt(scaledSplits: { distFt: number; sec: number }[], t: number): { x: number; y: number; distFt: number } {
  const d = runnerDistanceAt(scaledSplits, t)
  const frac = d / 90
  return {
    x: FIRST_BASE_FT.x * frac,
    y: FIRST_BASE_FT.y * frac,
    distFt: d,
  }
}

/** Ball (x, y) in field feet at clock time t (contact -> fielded -> exchange -> drag-decelerated throw to 1B). */
export function ballPointAt(input: PlayRaceInput, t: number): { x: number; y: number; phase: 'batted' | 'exchange' | 'throw' | 'arrived'; pct: number } {
  const { fieldedSec, thrownSec, ballThereSec, fielderX, fielderY } = input
  if (t <= 0) return { x: 0, y: 0, phase: 'batted', pct: 0 }
  if (t < fieldedSec) {
    const u = Math.min(1, t / Math.max(0.01, fieldedSec))
    // Slight ground-ball deceleration curve
    const eased = 1 - Math.pow(1 - u, 1.25)
    return { x: fielderX * eased, y: fielderY * eased, phase: 'batted', pct: (t / ballThereSec) * 100 }
  }
  if (t < thrownSec) {
    return { x: fielderX, y: fielderY, phase: 'exchange', pct: (t / ballThereSec) * 100 }
  }
  if (t < ballThereSec) {
    const dt = t - thrownSec
    const flight = Math.max(0.05, ballThereSec - thrownSec)
    const D = Math.hypot(FIRST_BASE_FT.x - fielderX, FIRST_BASE_FT.y - fielderY)
    const kD = THROW_DRAG_K * Math.max(1, D)
    const u = Math.log(1 + (dt / flight) * (Math.exp(kD) - 1)) / kD
    return {
      x: fielderX + (FIRST_BASE_FT.x - fielderX) * u,
      y: fielderY + (FIRST_BASE_FT.y - fielderY) * u,
      phase: 'throw',
      pct: (t / ballThereSec) * 100,
    }
  }
  return { x: FIRST_BASE_FT.x, y: FIRST_BASE_FT.y, phase: 'arrived', pct: 100 }
}

export function computePlayRace(input: PlayRaceInput): PlayRaceResult {
  const scaled = scaleSplitsToPlay(input.splits90, input.footDownSec)
  const marginSec = r2(input.ballThereSec - input.footDownSec)
  const exchangeSec = r2(Math.max(0, input.thrownSec - input.fieldedSec))
  const throwFlightSec = r2(Math.max(0.05, input.ballThereSec - input.thrownSec))
  const throwDistanceFt = r1(Math.hypot(FIRST_BASE_FT.x - input.fielderX, FIRST_BASE_FT.y - input.fielderY))
  // Invert aerodynamic drag t = (exp(k*D) - 1) / (k * v0) -> v0 = (exp(k*D) - 1) / (k * t)
  const v0Fps = (Math.exp(THROW_DRAG_K * throwDistanceFt) - 1) / (THROW_DRAG_K * throwFlightSec)
  const estThrowMph = r1(v0Fps / FPS_PER_MPH)

  return {
    marginSec,
    winner: Math.abs(marginSec) < 0.005 ? 'tie' : marginSec > 0 ? 'runner' : 'ball',
    uncertaintyLow: r2(marginSec - 0.03),
    uncertaintyHigh: r2(marginSec + 0.03),
    exchangeSec,
    throwFlightSec,
    throwDistanceFt,
    estThrowMph,
    runnerDistAtFieldedFt: r1(runnerDistanceAt(scaled, input.fieldedSec)),
    runnerDistAtThrownFt: r1(runnerDistanceAt(scaled, input.thrownSec)),
    totalClockSec: r2(Math.max(input.footDownSec, input.ballThereSec) + 0.15),
    scaledSplits: scaled,
    precisionNote: 'read by eye, about 0.03 seconds either way',
  }
}

// ─── Steal Version (Season Averages, Not One Play) ───────────────────────────

export type StealRaceInput = {
  runnerName: string
  sprintSpeedFps: number
  primaryLeadFt: number
  jumpSec: number // assumption slider (default 0.10 s)
  pitcherName: string
  deliveryToReleaseSec: number // assumption slider (default 0.88 s; not published by Statcast)
  pitchVeloMph: number
  pitchExtensionFt: number
  catcherName: string
  catcherPop2bSec: number
  catcherExchangeSec: number
  tagSec: number // default 0.12 s
}

export type StealRaceResult = {
  runnerTotalSec: number
  defenseTotalSec: number
  marginSec: number // positive = runner safe
  winner: 'runner' | 'defense' | 'tie'
  effectiveSprintDistFt: number
  runnerSprintSec: number
  pitchFlightSec: number
  catcherThrowSec: number
  totalClockSec: number
  isSeasonAverageModel: true
}

/** Solve Keller/Hill sprint equation d(t) = v * t - v * tau * (1 - exp(-t/tau)) = D for t. */
export function solveSprintTimeSec(distFt: number, sprintSpeedFps: number, tau = 0.62): number {
  const v = Math.max(18, sprintSpeedFps)
  if (distFt <= 0) return 0
  let lo = 0
  let hi = distFt / v + tau * 3
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2
    const d = v * mid - v * tau * (1 - Math.exp(-mid / tau))
    if (d < distFt) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export function stealRunnerDistAt(input: StealRaceInput, t: number): number {
  const effectiveD = Math.max(10, 86.0 - input.primaryLeadFt)
  if (t <= input.jumpSec) return input.primaryLeadFt
  const dt = t - input.jumpSec
  const tau = 0.62
  const ran = input.sprintSpeedFps * dt - input.sprintSpeedFps * tau * (1 - Math.exp(-dt / tau))
  return Math.min(90, input.primaryLeadFt + Math.min(effectiveD, ran) + (ran >= effectiveD ? 4.0 : 0))
}

export function computeStealRace(input: StealRaceInput): StealRaceResult {
  // 90 ft - 1.5 ft base widths - 2.5 ft headfirst reach - primary lead
  const effectiveSprintDistFt = r1(Math.max(10, 86.0 - input.primaryLeadFt))
  const runnerSprintSec = r2(solveSprintTimeSec(effectiveSprintDistFt, input.sprintSpeedFps))
  const runnerTotalSec = r2(input.jumpSec + runnerSprintSec)

  const pitchDistFt = Math.max(45, 60.5 - input.pitchExtensionFt + 1.5)
  const pitchFlightSec = r2(pitchDistFt / (Math.max(60, input.pitchVeloMph) * FPS_PER_MPH * AVG_PITCH_FLIGHT_RATIO))
  const catcherThrowSec = r2(Math.max(0.4, input.catcherPop2bSec - input.catcherExchangeSec))
  const defenseTotalSec = r2(input.deliveryToReleaseSec + pitchFlightSec + input.catcherPop2bSec + input.tagSec)

  const marginSec = r2(defenseTotalSec - runnerTotalSec)
  return {
    runnerTotalSec,
    defenseTotalSec,
    marginSec,
    winner: Math.abs(marginSec) < 0.005 ? 'tie' : marginSec > 0 ? 'runner' : 'defense',
    effectiveSprintDistFt,
    runnerSprintSec,
    pitchFlightSec,
    catcherThrowSec,
    totalClockSec: r2(Math.max(runnerTotalSec, defenseTotalSec) + 0.15),
    isSeasonAverageModel: true,
  }
}
