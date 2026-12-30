// src/lib/field-running/send-or-hold.ts
//
// Physics model & 30-Ballpark Coach's Heat Map for "Send or Hold" (V10):
//   Supports ALL THREE base-coach scenarios on real MLB ballpark outlines (parks.json):
//     1. Runner on 2B -> Score Home (3B Coach Send / Hold on a single through IF or drop in OF)
//     2. Runner on 1B -> Go 1st-to-3rd (1B / 3B Coach Go / Stop at 2B on a single past IF or drop in OF)
//     3. Runner on 3B -> Tag Up & Score (3B Coach Send / Hold on a fly ball / pop-up caught in OF)
//   Factors in:
//     - Expected starting positions (depth ft & angle deg) of LF, CF, RF (Statcast Fielder Positioning)
//     - Outfielder sprint speed & first-step jump to chase down balls in gaps / down lines
//     - Charging-in momentum bonus vs chasing-back turn/plant penalty
//     - Outfielder arm strength (mph) with aerodynamic drag deceleration
//     - Runner sprint speed, lead, read delay, base-rounding curve
//   Credit line: "Send-or-hold idea: Windmill by Jacob Gearity".
//   No code copied; independent first-principles kinematics with explicit assumptions.
//   IMPORTANT: Uncalibrated until >= 8 of 10 real timed clips land within 0.30 seconds.

const FPS_PER_MPH = 1.46667

export type BaseScenario = '2b_to_home' | '1b_to_3b' | '3b_tag_home'
export type OutfieldBallType = 'grounder' | 'liner' | 'drop_ball'
export type OutfieldPos = 'LF' | 'CF' | 'RF'
export type AlignmentPresetKey = 'standard' | 'shallow' | 'no_doubles' | 'pull_rhh' | 'pull_lhh'

export const DEFAULT_EV_BY_BALL_TYPE: Record<OutfieldBallType, number> = {
  liner: 98,
  grounder: 92,
  drop_ball: 76,
}

export type OutfielderSpec = {
  pos: OutfieldPos
  name: string
  armMph: number
  sprintFps: number
  depthFt: number
  angleDeg: number
}

export type OutfieldAlignment = Record<OutfieldPos, { depthFt: number; angleDeg: number }>

// MLB Statcast Fielder Positioning baselines (Baseball Savant MLB averages)
export const ALIGNMENT_PRESETS: Record<AlignmentPresetKey, { label: string; note: string; positions: OutfieldAlignment }> = {
  standard: {
    label: 'Standard (Savant Avg)',
    note: 'MLB average outfield depth: LF 292 ft (-29 deg), CF 320 ft (0 deg), RF 295 ft (+29 deg).',
    positions: {
      LF: { depthFt: 292, angleDeg: -29 },
      CF: { depthFt: 320, angleDeg: 0 },
      RF: { depthFt: 295, angleDeg: 29 },
    },
  },
  shallow: {
    label: 'Shallow / Hold Runner',
    note: 'Outfield pulled in ~24 ft to cut down the go-ahead run at the plate.',
    positions: {
      LF: { depthFt: 268, angleDeg: -28 },
      CF: { depthFt: 295, angleDeg: 0 },
      RF: { depthFt: 270, angleDeg: 28 },
    },
  },
  no_doubles: {
    label: 'No-Doubles / Deep',
    note: 'Outfield shaded deep toward the alleys and lines to prevent extra bases.',
    positions: {
      LF: { depthFt: 312, angleDeg: -31 },
      CF: { depthFt: 340, angleDeg: 0 },
      RF: { depthFt: 315, angleDeg: 31 },
    },
  },
  pull_rhh: {
    label: 'Shaded Pull (vs RHH)',
    note: 'Shifted toward left field for a pull-heavy right-handed hitter; opens up RCF alley.',
    positions: {
      LF: { depthFt: 300, angleDeg: -33 },
      CF: { depthFt: 322, angleDeg: -9 },
      RF: { depthFt: 292, angleDeg: 22 },
    },
  },
  pull_lhh: {
    label: 'Shaded Pull (vs LHH)',
    note: 'Shifted toward right field for a pull-heavy left-handed hitter; opens up LCF alley.',
    positions: {
      LF: { depthFt: 290, angleDeg: -22 },
      CF: { depthFt: 322, angleDeg: 9 },
      RF: { depthFt: 302, angleDeg: 33 },
    },
  },
}

export type SendHoldParams = {
  lead2b01OutFt: number
  lead2b2OutFt: number
  lead1bFt: number
  readLiner01Sec: number
  readGrounder01Sec: number
  readBloop01Sec: number
  read2OutSec: number
  pathDistFt: number // curved 2-base path distance (1B->3B or 2B->Home, vs 180 ft straight)
  accelAndTurnSec: number
  ofJumpSec: number // outfielder first-step reaction + burst ramp before reaching sprint speed
  ofTurnPenaltySec: number // momentum adjustment: chasing back/laterally vs charging straight toward target
  fieldGatherSec: number
  exchangeSec: number
  throwDragK: number
  oneHopPenaltySec: number
  tagSec: number
}

export const DEFAULT_SEND_HOLD_PARAMS: SendHoldParams = {
  lead2b01OutFt: 18.0,
  lead2b2OutFt: 20.0,
  lead1bFt: 15.0,
  readLiner01Sec: 0.75,
  readGrounder01Sec: 0.45,
  readBloop01Sec: 1.15,
  read2OutSec: 0.15,
  pathDistFt: 192.0,
  accelAndTurnSec: 0.60,
  ofJumpSec: 0.55,
  ofTurnPenaltySec: 0.24,
  fieldGatherSec: 0.20,
  exchangeSec: 0.85,
  throwDragK: 0.00189,
  oneHopPenaltySec: 0.08,
  tagSec: 0.25,
}

export const SCENARIO_META: Record<BaseScenario, { label: string; coach: string; targetLabel: string; targetFt: { x: number; y: number }; question: string }> = {
  '2b_to_home': {
    label: 'Runner on 2B → Home',
    coach: '3B Coach',
    targetLabel: 'Home plate',
    targetFt: { x: 0, y: 0 },
    question: 'He is on second and the ball gets past the infield or drops in the outfield. Factoring in outfielder positioning, defender speed to the ball, and arm strength, do you send him home or hold at third?',
  },
  '1b_to_3b': {
    label: 'Runner on 1B → 3rd Base',
    coach: '1B / 3B Coach',
    targetLabel: 'Third base',
    targetFt: { x: -63.64, y: 63.64 },
    question: 'He is on first and the ball gets through the infield or drops in the outfield. Factoring in defender chase time and arm strength to third, do you send him first-to-third or stop at second?',
  },
  '3b_tag_home': {
    label: 'Runner on 3B → Tag Up',
    coach: '3B Coach',
    targetLabel: 'Home plate',
    targetFt: { x: 0, y: 0 },
    question: 'He is on third and a fly ball is caught in the outfield. Factoring in defender momentum (charging in vs drifting back) and arm strength, do you send him on the tag or hold at third?',
  },
}

export type AssumptionSpec = {
  key: keyof SendHoldParams
  name: string
  unit: string
  value: number
  min: number
  max: number
  step: number
  plausibleRange: string
  checkable: 'Statcast + Clips' | 'Clips Only' | 'Physics + Clips'
  note: string
}

export const SEND_HOLD_ASSUMPTIONS: AssumptionSpec[] = [
  {
    key: 'lead2b01OutFt',
    name: 'Secondary lead off 2B (0-1 outs)',
    unit: 'ft',
    value: DEFAULT_SEND_HOLD_PARAMS.lead2b01OutFt,
    min: 12,
    max: 24,
    step: 0.5,
    plausibleRange: '14.0 to 22.0 ft',
    checkable: 'Clips Only',
    note: 'Savant only publishes 1B leads; 2B secondary lead must be verified on broadcast clips.',
  },
  {
    key: 'lead2b2OutFt',
    name: 'Secondary lead off 2B (2 outs)',
    unit: 'ft',
    value: DEFAULT_SEND_HOLD_PARAMS.lead2b2OutFt,
    min: 14,
    max: 26,
    step: 0.5,
    plausibleRange: '16.0 to 24.0 ft',
    checkable: 'Clips Only',
    note: 'Runners creep further off 2B with two outs and break immediately on contact.',
  },
  {
    key: 'lead1bFt',
    name: 'Secondary lead off 1B (1st-to-3rd)',
    unit: 'ft',
    value: DEFAULT_SEND_HOLD_PARAMS.lead1bFt,
    min: 10,
    max: 22,
    step: 0.5,
    plausibleRange: '12.0 to 19.0 ft',
    checkable: 'Statcast + Clips',
    note: 'Savant publishes 1B secondary leads (r_secondary_lead), checkable per runner.',
  },
  {
    key: 'readLiner01Sec',
    name: 'Read / reaction delay (0-1 out liner)',
    unit: 's',
    value: DEFAULT_SEND_HOLD_PARAMS.readLiner01Sec,
    min: 0.1,
    max: 1.5,
    step: 0.05,
    plausibleRange: '0.45 to 1.10 s',
    checkable: 'Clips Only',
    note: 'Main driver of the 0-1 out vs 2-out scoring gap (46-60% vs 93% MLB). Not in Savant.',
  },
  {
    key: 'readGrounder01Sec',
    name: 'Read / reaction delay (ground ball past IF)',
    unit: 's',
    value: DEFAULT_SEND_HOLD_PARAMS.readGrounder01Sec,
    min: 0.1,
    max: 1.2,
    step: 0.05,
    plausibleRange: '0.25 to 0.75 s',
    checkable: 'Clips Only',
    note: 'Faster read once a ground ball gets past 3B / SS / 2B / 1B.',
  },
  {
    key: 'read2OutSec',
    name: 'Break-on-contact delay (2 outs)',
    unit: 's',
    value: DEFAULT_SEND_HOLD_PARAMS.read2OutSec,
    min: 0.0,
    max: 0.45,
    step: 0.05,
    plausibleRange: '0.00 to 0.30 s',
    checkable: 'Clips Only',
    note: 'Runner is already moving on pitch release / contact with two outs.',
  },
  {
    key: 'pathDistFt',
    name: 'Curved 2-base path distance (vs 180 ft straight)',
    unit: 'ft',
    value: DEFAULT_SEND_HOLD_PARAMS.pathDistFt,
    min: 184,
    max: 202,
    step: 1,
    plausibleRange: '188 to 198 ft',
    checkable: 'Clips Only',
    note: 'Rounding 2B or 3B adds ~10 to 16 ft of arc beyond 180 ft straight.',
  },
  {
    key: 'accelAndTurnSec',
    name: 'Runner sprint ramp + base-rounding penalty',
    unit: 's',
    value: DEFAULT_SEND_HOLD_PARAMS.accelAndTurnSec,
    min: 0.25,
    max: 1.1,
    step: 0.05,
    plausibleRange: '0.45 to 0.85 s',
    checkable: 'Statcast + Clips',
    note: 'Top speed comes directly from Savant sprint_speed; ramp + corner loss require clip timing.',
  },
  {
    key: 'ofJumpSec',
    name: 'Outfielder jump / first-step burst delay',
    unit: 's',
    value: DEFAULT_SEND_HOLD_PARAMS.ofJumpSec,
    min: 0.2,
    max: 1.1,
    step: 0.05,
    plausibleRange: '0.40 to 0.80 s',
    checkable: 'Statcast + Clips',
    note: 'Time for outfielder to read contact and accelerate toward top sprint speed (Savant Outfielder Jump).',
  },
  {
    key: 'ofTurnPenaltySec',
    name: 'Outfielder redirect penalty (chasing back vs charging)',
    unit: 's',
    value: DEFAULT_SEND_HOLD_PARAMS.ofTurnPenaltySec,
    min: 0.0,
    max: 0.55,
    step: 0.02,
    plausibleRange: '0.15 to 0.40 s',
    checkable: 'Clips Only',
    note: 'Extra plant-and-turn time when chasing a gapper/deep ball vs charging straight into the throw.',
  },
  {
    key: 'fieldGatherSec',
    name: 'Fielder gather / securing ball',
    unit: 's',
    value: DEFAULT_SEND_HOLD_PARAMS.fieldGatherSec,
    min: 0.05,
    max: 0.75,
    step: 0.05,
    plausibleRange: '0.10 to 0.55 s',
    checkable: 'Clips Only',
    note: 'Glove-securing overhead before the crow-hop begins.',
  },
  {
    key: 'exchangeSec',
    name: 'Outfielder crow-hop & exchange time',
    unit: 's',
    value: DEFAULT_SEND_HOLD_PARAMS.exchangeSec,
    min: 0.5,
    max: 1.4,
    step: 0.05,
    plausibleRange: '0.65 to 1.20 s',
    checkable: 'Clips Only',
    note: 'Savant publishes catcher exchange only, never outfielder glove-to-release.',
  },
  {
    key: 'throwDragK',
    name: 'Throw air-drag deceleration constant (k)',
    unit: 'ft^-1',
    value: DEFAULT_SEND_HOLD_PARAMS.throwDragK,
    min: 0.0014,
    max: 0.0024,
    step: 0.00005,
    plausibleRange: '0.00175 to 0.00215 ft^-1',
    checkable: 'Physics + Clips',
    note: 'Aerodynamic Cd ~0.35 gives 0.00189 ft^-1; verify actual game-throw effort on clips.',
  },
  {
    key: 'tagSec',
    name: 'Catcher / 3B receive & apply tag',
    unit: 's',
    value: DEFAULT_SEND_HOLD_PARAMS.tagSec,
    min: 0.1,
    max: 0.55,
    step: 0.05,
    plausibleRange: '0.15 to 0.50 s',
    checkable: 'Clips Only',
    note: 'Time from mitt catch to tag applied on sliding runner.',
  },
]

export type OutfieldArms = {
  lfMph: number
  cfMph: number
  rfMph: number
  lfName?: string
  cfName?: string
  rfName?: string
  lfSprintFps?: number
  cfSprintFps?: number
  rfSprintFps?: number
  alignment?: OutfieldAlignment
}

export type SendHoldEval = {
  marginSec: number // positive = SEND (runner beats throw), negative = HOLD (throw beats runner)
  call: 'SEND' | 'HOLD' | 'TIE'
  runnerSec: number
  defenseSec: number
  ballTravelSec: number
  defenderRunSec: number
  defenderRunFt: number
  defenderGoverns: boolean // true when outfielder chase takes longer than ball travel
  momentumAdjustSec: number
  fieldedAtSec: number
  throwFlightSec: number
  throwDistFt: number
  sector: OutfieldPos
  fielderName: string
  fielderSprintFps: number
  defenderStartFt: { x: number; y: number }
  holeLabel: string
  armMph: number
  exitVeloMph: number
}

const r2 = (n: number) => Math.round(n * 100) / 100

/** Convert polar ballpark coordinates (depth ft from home, angle deg from CF) to Cartesian (x, y) ft. */
export function polarToFieldFt(depthFt: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180
  return { x: Math.sin(rad) * depthFt, y: Math.cos(rad) * depthFt }
}

/** Build resolved 3-outfielder specs (starting spot, sprint speed, arm strength). */
export function resolveOutfielders(arms: OutfieldArms): OutfielderSpec[] {
  const align = arms.alignment ?? ALIGNMENT_PRESETS.standard.positions
  return [
    {
      pos: 'LF',
      name: arms.lfName ?? 'LF',
      armMph: arms.lfMph,
      sprintFps: arms.lfSprintFps ?? 27.7,
      depthFt: align.LF.depthFt,
      angleDeg: align.LF.angleDeg,
    },
    {
      pos: 'CF',
      name: arms.cfName ?? 'CF',
      armMph: arms.cfMph,
      sprintFps: arms.cfSprintFps ?? 28.9,
      depthFt: align.CF.depthFt,
      angleDeg: align.CF.angleDeg,
    },
    {
      pos: 'RF',
      name: arms.rfName ?? 'RF',
      armMph: arms.rfMph,
      sprintFps: arms.rfSprintFps ?? 27.8,
      depthFt: align.RF.depthFt,
      angleDeg: align.RF.angleDeg,
    },
  ]
}

/** Estimate batted-ball travel time (seconds from contact to fielding spot at distance D ft).
 *  When exitVeloMph is supplied, uses aerodynamic drag / grass deceleration physics so a 78 mph
 *  soft single takes significantly longer to reach the outfield than a 108 mph bullet to the same spot. */
export function estimateBallTravelSec(distFt: number, ballType: OutfieldBallType, exitVeloMph?: number): number {
  const d = Math.max(105, distFt)
  if (exitVeloMph != null && Number.isFinite(exitVeloMph)) {
    const ev = Math.max(62, Math.min(118, exitVeloMph))
    if (ballType === 'liner') {
      const v0 = ev * FPS_PER_MPH * 0.96
      const k = 0.0021
      return 0.14 + (Math.exp(k * d) - 1) / (k * v0)
    }
    if (ballType === 'grounder') {
      const v0 = ev * FPS_PER_MPH * 0.86
      const k = 0.0040
      return 0.16 + (Math.exp(k * d) - 1) / (k * v0)
    }
    // Pop-up / bloop drop ball: hang time increases as exit velocity drops
    const hangBase = Math.max(1.1, 2.25 - (ev - 72) * 0.024)
    return hangBase + d / (ev * 1.62)
  }
  if (ballType === 'liner') return 0.22 + d / 136
  if (ballType === 'grounder') return 0.25 + d / 100
  // Drop ball / shallow pop-up that falls in front of outfielder: high hang time
  return 1.45 + d / 120
}

/** Estimate time for an outfielder to sprint from their starting position to (xFt, yFt). */
export function estimateDefenderRunSec(runDistFt: number, sprintFps: number, ofJumpSec: number): number {
  if (runDistFt <= 2) return 0
  const ramp = ofJumpSec * (1 - Math.exp(-runDistFt / 12))
  return ramp + runDistFt / Math.max(21, sprintFps)
}

/**
 * Momentum adjustment based on whether the outfielder is charging straight toward the target base
 * (saves up to ~0.12s) or running laterally/away toward the wall (adds up to ofTurnPenaltySec).
 */
function defenderMomentumAdjustSec(
  ofX: number,
  ofY: number,
  ballX: number,
  ballY: number,
  targetX: number,
  targetY: number,
  ofTurnPenaltySec: number,
): number {
  const runDx = ballX - ofX
  const runDy = ballY - ofY
  const runDist = Math.hypot(runDx, runDy)
  if (runDist < 10) return 0
  const toTargetDx = targetX - ballX
  const toTargetDy = targetY - ballY
  const toTargetDist = Math.hypot(toTargetDx, toTargetDy) || 1
  // cosAlign = +1 charging directly toward target; -1 running directly away from target
  const cosAlign = (runDx * toTargetDx + runDy * toTargetDy) / (runDist * toTargetDist)
  const scale = Math.min(1, (runDist - 10) / 45)
  if (cosAlign >= 0) {
    // Charging in: slight momentum carry into crow-hop (up to -0.12 s)
    return -0.12 * cosAlign * scale
  }
  // Running laterally or back toward wall: must brake, plant, and redirect hips
  return ofTurnPenaltySec * (-cosAlign) * scale
}

/** Throw flight time with aerodynamic drag: t = (exp(k*D) - 1) / (k * v0). */
export function throwFlightTimeSec(distFt: number, armMph: number, dragK: number, oneHopPenaltySec = 0): number {
  const v0 = Math.max(60, armMph) * FPS_PER_MPH
  const k = Math.max(0.0005, dragK)
  const air = (Math.exp(k * distFt) - 1) / (k * v0)
  return air + (distFt >= 225 ? oneHopPenaltySec : 0)
}

export function sectorOfPoint(xFt: number, yFt: number): OutfieldPos {
  const deg = (Math.atan2(xFt, Math.max(1, yFt)) * 180) / Math.PI
  if (deg < -15) return 'LF'
  if (deg > 15) return 'RF'
  return 'CF'
}

export function holeLabelOf(xFt: number, yFt: number): string {
  const deg = (Math.atan2(xFt, Math.max(1, yFt)) * 180) / Math.PI
  if (deg < -30) return 'past 3B down LF line'
  if (deg < -15) return 'through the 3B-SS hole into LF'
  if (deg < -4) return 'past SS into left-center gap'
  if (deg <= 4) return 'up the middle into CF'
  if (deg <= 15) return 'past 2B into right-center gap'
  if (deg <= 30) return 'through the 1B-2B hole into RF'
  return 'past 1B down RF line'
}

export function evaluateSendOrHold(
  xFt: number,
  yFt: number,
  runnerSprintFps: number,
  arms: OutfieldArms,
  outs: 0 | 1 | 2,
  ballType: OutfieldBallType,
  params: SendHoldParams = DEFAULT_SEND_HOLD_PARAMS,
  scenario: BaseScenario = '2b_to_home',
  exitVeloMph?: number,
): SendHoldEval {
  const resolvedEv = exitVeloMph != null && Number.isFinite(exitVeloMph) ? exitVeloMph : DEFAULT_EV_BY_BALL_TYPE[ballType]
  const target = SCENARIO_META[scenario].targetFt
  const throwDistFt = Math.hypot(xFt - target.x, yFt - target.y)
  const ballDistFromHome = Math.hypot(xFt, yFt)
  const outfielders = resolveOutfielders(arms)
  // Slower batted balls die earlier in front of the outfielder, requiring more inward charge distance
  const inwardChargeFactor =
    exitVeloMph != null && Number.isFinite(exitVeloMph)
      ? 0.45 + (1 - Math.min(1, Math.max(0, (exitVeloMph - 72) / 36))) * 0.30
      : 0.45

  // Pick the outfielder who reaches (xFt, yFt) fastest from their expected starting spot
  const candidates = outfielders.map(of => {
    const start = polarToFieldFt(of.depthFt, of.angleDeg)
    const dx = xFt - start.x
    const dy = yFt - start.y
    const rawRunFt = Math.hypot(dx, dy)

    // Decompose defender movement relative to their radial ray from home plate:
    //   - Lateral movement (left/right into gaps or lines) ALWAYS requires full sprint distance.
    //   - Going back (deeper than starting spot) ALWAYS requires full sprint distance.
    //   - Coming straight in on a rolling grounder/liner meets the ball rolling toward the fielder,
    //     whereas a bloop/drop ball or dying low-EV single requires more inward sprint.
    const rayLen = Math.hypot(start.x, start.y) || 1
    const radUx = start.x / rayLen
    const radUy = start.y / rayLen
    const radialDelta = dx * radUx + dy * radUy // positive = going back, negative = charging in
    const latUx = -radUy
    const latUy = radUx
    const lateralDelta = dx * latUx + dy * latUy

    const effectiveRadial =
      radialDelta < 0 && ballType !== 'drop_ball' && scenario !== '3b_tag_home'
        ? radialDelta * inwardChargeFactor
        : radialDelta
    const effectiveRunFt = Math.hypot(lateralDelta, effectiveRadial)
    const runSec = estimateDefenderRunSec(effectiveRunFt, of.sprintFps, params.ofJumpSec)
    const momAdj = defenderMomentumAdjustSec(start.x, start.y, xFt, yFt, target.x, target.y, params.ofTurnPenaltySec)
    const throwSec = throwFlightTimeSec(throwDistFt, of.armMph, params.throwDragK, params.oneHopPenaltySec)
    return { of, start, runFt: rawRunFt, effectiveRunFt, runSec, momAdj, throwSec }
  })

  // Primary assignment: fastest defender to the ball (tie-break by quicker overall throw)
  candidates.sort((a, b) => a.runSec - b.runSec || a.throwSec - b.throwSec)
  const fielder = candidates[0]

  if (scenario === '3b_tag_home') {
    // Both clocks start at CATCH (t = 0). Runner tags from 3B (90 ft straight, 0 ft lead)
    const tagDistFt = 88.5
    const runnerSec = 0.12 + tagDistFt / Math.max(20, runnerSprintFps) + 0.52
    // Catching charging in vs drifting back adjusts exchange/setup time
    const defenseSec = Math.max(0.35, params.exchangeSec + fielder.momAdj) + fielder.throwSec + params.tagSec
    const marginSec = r2(defenseSec - runnerSec)
    return {
      marginSec,
      call: Math.abs(marginSec) < 0.08 ? 'TIE' : marginSec > 0 ? 'SEND' : 'HOLD',
      runnerSec: r2(runnerSec),
      defenseSec: r2(defenseSec),
      ballTravelSec: 0,
      defenderRunSec: r2(fielder.runSec),
      defenderRunFt: Math.round(fielder.runFt),
      defenderGoverns: false,
      momentumAdjustSec: r2(fielder.momAdj),
      fieldedAtSec: 0,
      throwFlightSec: r2(fielder.throwSec),
      throwDistFt: Math.round(throwDistFt),
      sector: fielder.of.pos,
      fielderName: fielder.of.name,
      fielderSprintFps: fielder.of.sprintFps,
      defenderStartFt: { x: Math.round(fielder.start.x), y: Math.round(fielder.start.y) },
      holeLabel: holeLabelOf(xFt, yFt),
      armMph: fielder.of.armMph,
      exitVeloMph: resolvedEv,
    }
  }

  const lead =
    scenario === '1b_to_3b'
      ? (outs === 2 ? params.lead1bFt + 2.0 : params.lead1bFt)
      : (outs === 2 ? params.lead2b2OutFt : params.lead2b01OutFt)

  const read =
    outs === 2
      ? params.read2OutSec
      : ballType === 'grounder'
        ? params.readGrounder01Sec
        : ballType === 'drop_ball'
          ? params.readBloop01Sec
          : params.readLiner01Sec

  const runnerSec = read + (params.pathDistFt - lead) / Math.max(20, runnerSprintFps) + params.accelAndTurnSec
  const ballTravelSec = estimateBallTravelSec(ballDistFromHome, ballType, exitVeloMph)
  // Whichever takes longer governs when the ball is actually picked up:
  // ball hit right at fielder -> ballTravelSec governs; ball into gap/line -> defenderRunSec governs!
  const defenderGoverns = fielder.runSec > ballTravelSec
  const fieldedAtSec = Math.max(ballTravelSec, fielder.runSec)
  const defenseSec =
    fieldedAtSec +
    params.fieldGatherSec +
    Math.max(0.45, params.exchangeSec + fielder.momAdj) +
    fielder.throwSec +
    params.tagSec

  const marginSec = r2(defenseSec - runnerSec)
  return {
    marginSec,
    call: Math.abs(marginSec) < 0.08 ? 'TIE' : marginSec > 0 ? 'SEND' : 'HOLD',
    runnerSec: r2(runnerSec),
    defenseSec: r2(defenseSec),
    ballTravelSec: r2(ballTravelSec),
    defenderRunSec: r2(fielder.runSec),
    defenderRunFt: Math.round(fielder.runFt),
    defenderGoverns,
    momentumAdjustSec: r2(fielder.momAdj),
    fieldedAtSec: r2(fieldedAtSec),
    throwFlightSec: r2(fielder.throwSec),
    throwDistFt: Math.round(throwDistFt),
    sector: fielder.of.pos,
    fielderName: fielder.of.name,
    fielderSprintFps: fielder.of.sprintFps,
    defenderStartFt: { x: Math.round(fielder.start.x), y: Math.round(fielder.start.y) },
    holeLabel: holeLabelOf(xFt, yFt),
    armMph: fielder.of.armMph,
    exitVeloMph: resolvedEv,
  }
}

/** Find the primary outward tie distance (0.00 s margin) from home along a spray angle (degrees from CF). */
export function tieDistanceAtAngle(
  deg: number,
  runnerSprintFps: number,
  arms: OutfieldArms,
  outs: 0 | 1 | 2,
  ballType: OutfieldBallType,
  params: SendHoldParams = DEFAULT_SEND_HOLD_PARAMS,
  scenario: BaseScenario = '2b_to_home',
  exitVeloMph?: number,
): number {
  const rad = (deg * Math.PI) / 180
  // Scan outward in 10-ft steps for the main HOLD -> SEND boundary (prevM < 0 && m >= 0)
  let prevR = 145
  let prevM = evaluateSendOrHold(Math.sin(rad) * prevR, Math.cos(rad) * prevR, runnerSprintFps, arms, outs, ballType, params, scenario, exitVeloMph).marginSec
  for (let r = 155; r <= 415; r += 10) {
    const m = evaluateSendOrHold(Math.sin(rad) * r, Math.cos(rad) * r, runnerSprintFps, arms, outs, ballType, params, scenario, exitVeloMph).marginSec
    if (prevM < 0 && m >= 0) {
      let lo = prevR
      let hi = r
      for (let i = 0; i < 16; i++) {
        const mid = (lo + hi) / 2
        const mv = evaluateSendOrHold(Math.sin(rad) * mid, Math.cos(rad) * mid, runnerSprintFps, arms, outs, ballType, params, scenario, exitVeloMph).marginSec
        if (mv < 0) lo = mid
        else hi = mid
      }
      return Math.round((lo + hi) / 2)
    }
    prevR = r
    prevM = m
  }
  return prevM >= 0 ? 145 : 415
}

// ─── 10-Clip Calibration Gate Checker ────────────────────────────────────────

export type CalibrationClip = {
  id: number
  label: string
  runnerSprintFps: number
  armMph: number
  distFt: number
  outs: 0 | 1 | 2
  ballType: OutfieldBallType
  observedMarginSec: number | null
}

export const CALIBRATION_TOLERANCE_SEC = 0.30
export const CALIBRATION_REQUIRED_PASSES = 8
export const CALIBRATION_REQUIRED_CLIPS = 10

export function evaluateCalibrationGate(clips: CalibrationClip[], params: SendHoldParams = DEFAULT_SEND_HOLD_PARAMS) {
  const rows = clips.map(c => {
    const arms: OutfieldArms = { lfMph: c.armMph, cfMph: c.armMph, rfMph: c.armMph }
    const model = evaluateSendOrHold(0, c.distFt, c.runnerSprintFps, arms, c.outs, c.ballType, params, '2b_to_home')
    const err = c.observedMarginSec == null ? null : r2(model.marginSec - c.observedMarginSec)
    const absErr = err == null ? null : r2(Math.abs(err))
    const pass = absErr != null && absErr <= CALIBRATION_TOLERANCE_SEC
    return { clip: c, modelMarginSec: model.marginSec, errSec: err, absErrSec: absErr, pass }
  })
  const timed = rows.filter(r => r.absErrSec != null)
  const passed = timed.filter(r => r.pass).length
  const mae = timed.length > 0 ? r2(timed.reduce((s, r) => s + r.absErrSec!, 0) / timed.length) : null
  const readyToShip = timed.length >= CALIBRATION_REQUIRED_CLIPS && passed >= CALIBRATION_REQUIRED_PASSES
  return { rows, timedCount: timed.length, passedCount: passed, maeSec: mae, readyToShip }
}
