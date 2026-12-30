// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  ALIGNMENT_PRESETS,
  DEFAULT_SEND_HOLD_PARAMS,
  SEND_HOLD_ASSUMPTIONS,
  evaluateCalibrationGate,
  evaluateSendOrHold,
  polarToFieldFt,
  tieDistanceAtAngle,
  type CalibrationClip,
  type OutfieldArms,
} from './send-or-hold'

const AVG_ARMS: OutfieldArms = {
  lfMph: 86.0,
  cfMph: 87.5,
  rfMph: 88.5,
  lfSprintFps: 27.7,
  cfSprintFps: 28.9,
  rfSprintFps: 27.8,
}

describe('Send or Hold (V10)', () => {
  it('lists every timing assumption with explicit values and checkability', () => {
    expect(SEND_HOLD_ASSUMPTIONS.length).toBeGreaterThanOrEqual(12)
    for (const a of SEND_HOLD_ASSUMPTIONS) {
      expect(a.value).toBeGreaterThanOrEqual(a.min)
      expect(a.value).toBeLessThanOrEqual(a.max)
    }
  })

  it('produces monotonic send/hold margin with deeper distance, faster runner, and two outs', () => {
    const shallow = evaluateSendOrHold(0, 210, 27.3, AVG_ARMS, 1, 'liner')
    const deep = evaluateSendOrHold(0, 320, 27.3, AVG_ARMS, 1, 'liner')
    expect(deep.marginSec).toBeGreaterThan(shallow.marginSec)

    const slow = evaluateSendOrHold(0, 270, 24.5, AVG_ARMS, 1, 'liner')
    const fast = evaluateSendOrHold(0, 270, 30.2, AVG_ARMS, 1, 'liner')
    expect(fast.marginSec).toBeGreaterThan(slow.marginSec)

    const twoOut = evaluateSendOrHold(0, 260, 27.3, AVG_ARMS, 2, 'liner')
    const oneOut = evaluateSendOrHold(0, 260, 27.3, AVG_ARMS, 1, 'liner')
    expect(twoOut.marginSec).toBeGreaterThan(oneOut.marginSec)
  })

  it('factors in outfielder starting position and defender sprint speed on balls in the gaps', () => {
    // At the exact same 265 ft distance from home:
    // - Straight at LF (-29 deg) is right in front of LF (minimal chase, charging forward)
    // - Into the LCF gap (-14 deg) requires a long sprint from LF/CF (defender run governs!)
    const atLf = polarToFieldFt(265, -29)
    const inGap = polarToFieldFt(265, -14)
    const straightEval = evaluateSendOrHold(atLf.x, atLf.y, 27.5, AVG_ARMS, 1, 'liner')
    const gapEval = evaluateSendOrHold(inGap.x, inGap.y, 27.5, AVG_ARMS, 1, 'liner')
    expect(gapEval.defenderRunFt).toBeGreaterThan(straightEval.defenderRunFt + 40)
    expect(gapEval.marginSec).toBeGreaterThan(straightEval.marginSec)

    // Faster defender sprint speed shrinks the runner's margin on a gap ball
    const slowOf: OutfieldArms = { ...AVG_ARMS, lfSprintFps: 25.0, cfSprintFps: 25.5 }
    const fastOf: OutfieldArms = { ...AVG_ARMS, lfSprintFps: 30.0, cfSprintFps: 30.2 }
    const vsSlow = evaluateSendOrHold(inGap.x, inGap.y, 27.5, slowOf, 1, 'liner')
    const vsFast = evaluateSendOrHold(inGap.x, inGap.y, 27.5, fastOf, 1, 'liner')
    expect(vsSlow.defenderRunSec).toBeGreaterThan(vsFast.defenderRunSec)
    expect(vsSlow.marginSec).toBeGreaterThan(vsFast.marginSec)

    // Playing deep (no-doubles) gives the runner more margin on a shallow single than playing shallow
    const vsShallow = evaluateSendOrHold(0, 225, 27.5, { ...AVG_ARMS, alignment: ALIGNMENT_PRESETS.shallow.positions }, 1, 'liner')
    const vsDeep = evaluateSendOrHold(0, 225, 27.5, { ...AVG_ARMS, alignment: ALIGNMENT_PRESETS.no_doubles.positions }, 1, 'liner')
    expect(vsDeep.defenderRunFt).toBeGreaterThan(vsShallow.defenderRunFt)
    expect(vsDeep.marginSec).toBeGreaterThan(vsShallow.marginSec)
  })

  it('centers HOLD coverage around and left/right of the outfielder on line drives while opening SEND in gaps and lines', () => {
    const atLf = polarToFieldFt(292, -29)
    const leftOfLf = polarToFieldFt(292, -35)
    const rightOfLf = polarToFieldFt(292, -23)
    const lcfGap = polarToFieldFt(292, -14)
    const lfLine = polarToFieldFt(292, -43)

    const straight = evaluateSendOrHold(atLf.x, atLf.y, 29.0, AVG_ARMS, 1, 'liner')
    const left = evaluateSendOrHold(leftOfLf.x, leftOfLf.y, 29.0, AVG_ARMS, 1, 'liner')
    const right = evaluateSendOrHold(rightOfLf.x, rightOfLf.y, 29.0, AVG_ARMS, 1, 'liner')
    const gap = evaluateSendOrHold(lcfGap.x, lcfGap.y, 29.0, AVG_ARMS, 1, 'liner')
    const line = evaluateSendOrHold(lfLine.x, lfLine.y, 29.0, AVG_ARMS, 1, 'liner')

    expect(straight.marginSec).toBeLessThan(0)
    expect(left.marginSec).toBeLessThan(0)
    expect(right.marginSec).toBeLessThan(0)
    expect(gap.marginSec).toBeGreaterThan(straight.marginSec + 0.5)
    expect(line.marginSec).toBeGreaterThan(straight.marginSec + 0.5)
  })

  it('computes a realistic tie-line distance in center field and captures 1B->3B RF vs LF asymmetry', () => {
    const tie = tieDistanceAtAngle(0, 27.3, AVG_ARMS, 1, 'liner')
    expect(tie).toBeGreaterThan(210)
    expect(tie).toBeLessThan(340)
    // On 1B -> 3B, a ball to RF is a much longer throw to 3B than the exact same distance in LF
    const rf1b3b = evaluateSendOrHold(140, 210, 27.5, AVG_ARMS, 1, 'grounder', DEFAULT_SEND_HOLD_PARAMS, '1b_to_3b')
    const lf1b3b = evaluateSendOrHold(-140, 210, 27.5, AVG_ARMS, 1, 'grounder', DEFAULT_SEND_HOLD_PARAMS, '1b_to_3b')
    expect(rf1b3b.marginSec).toBeGreaterThan(lf1b3b.marginSec)
  })

  it('expands the safe send margin when exit velocity is slower to the exact same outfield spot', () => {
    const lfSpot = polarToFieldFt(245, -26)
    const hardRocket = evaluateSendOrHold(lfSpot.x, lfSpot.y, 27.8, AVG_ARMS, 1, 'liner', DEFAULT_SEND_HOLD_PARAMS, '2b_to_home', 108)
    const softSingle = evaluateSendOrHold(lfSpot.x, lfSpot.y, 27.8, AVG_ARMS, 1, 'liner', DEFAULT_SEND_HOLD_PARAMS, '2b_to_home', 78)
    expect(softSingle.ballTravelSec).toBeGreaterThan(hardRocket.ballTravelSec + 0.5)
    expect(softSingle.marginSec).toBeGreaterThan(hardRocket.marginSec + 0.5)

    const hardGrounder = evaluateSendOrHold(lfSpot.x, lfSpot.y, 27.8, AVG_ARMS, 1, 'grounder', DEFAULT_SEND_HOLD_PARAMS, '2b_to_home', 105)
    const slowGrounder = evaluateSendOrHold(lfSpot.x, lfSpot.y, 27.8, AVG_ARMS, 1, 'grounder', DEFAULT_SEND_HOLD_PARAMS, '2b_to_home', 78)
    expect(slowGrounder.ballTravelSec).toBeGreaterThan(hardGrounder.ballTravelSec + 0.5)
    expect(slowGrounder.marginSec).toBeGreaterThan(hardGrounder.marginSec + 0.5)
  })

  it('enforces the >= 8 of 10 within 0.30s ship gate strictly', () => {
    const clips: CalibrationClip[] = Array.from({ length: 10 }, (_, i) => {
      const m = evaluateSendOrHold(0, 260, 27.5, AVG_ARMS, 1, 'liner', DEFAULT_SEND_HOLD_PARAMS).marginSec
      return {
        id: i + 1,
        label: `Clip ${i + 1}`,
        runnerSprintFps: 27.5,
        armMph: 87.5,
        distFt: 260,
        outs: 1,
        ballType: 'liner',
        // 7 pass (0.10s err), 3 fail (0.50s err) -> should NOT pass gate
        observedMarginSec: i < 7 ? m + 0.1 : m + 0.5,
      }
    })
    const failGate = evaluateCalibrationGate(clips)
    expect(failGate.passedCount).toBe(7)
    expect(failGate.readyToShip).toBe(false)

    // Flip 8th clip to within 0.25s -> should PASS gate
    clips[7].observedMarginSec = evaluateSendOrHold(0, 260, 27.5, AVG_ARMS, 1, 'liner').marginSec + 0.25
    const passGate = evaluateCalibrationGate(clips)
    expect(passGate.passedCount).toBe(8)
    expect(passGate.readyToShip).toBe(true)
  })
})
