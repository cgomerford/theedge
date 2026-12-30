import { pitchColor } from '@/lib/lab/pitch-meta'
import SpinBall3DCanvas from './SpinBall3DCanvas'

// Exact 1:1 3D spinning baseball for every MLB pitch type, backed by a single shared
// offscreen Three.js WebGL renderer (SpinBall3DCanvas) so 20+ icons share 1 WebGL context.
// Driven by real Statcast spin_axis when supplied, or movement-inferred axis from (ivb, hb).

export type SpinInfo = { rpm: number | null; ivb: number | null; hb: number | null; spinAxis?: number | null }

export type PitchSpinMeta = {
  rpm: number
  ivb: number
  hb: number
  mode: 'roll' | 'gyro'
  spinLabel: string
  axisClock: string
}

// Representative MLB right-handed movement & spin profiles (catcher's view: +ivb up, +hb arm-side right).
export const PITCH_SPIN_PRESETS: Record<string, PitchSpinMeta> = {
  FF: { rpm: 2350, ivb: 16, hb: 7, mode: 'roll', spinLabel: 'High backspin', axisClock: '12:30 axis' },
  SI: { rpm: 2150, ivb: 8, hb: 15, mode: 'roll', spinLabel: 'Arm-side run spin', axisClock: '2:00 axis' },
  FC: { rpm: 2400, ivb: 8, hb: -3, mode: 'roll', spinLabel: 'Glove-side cut spin', axisClock: '11:00 axis' },
  SL: { rpm: 2450, ivb: 1, hb: -6, mode: 'gyro', spinLabel: 'Tight gyro bullet spin', axisClock: 'Gyro axis' },
  ST: { rpm: 2600, ivb: 1, hb: -15, mode: 'roll', spinLabel: 'Horizontal sweep spin', axisClock: '9:00 axis' },
  SV: { rpm: 2550, ivb: -6, hb: -11, mode: 'gyro', spinLabel: 'Angled slurve gyro', axisClock: '8:00 axis' },
  CU: { rpm: 2550, ivb: -13, hb: -7, mode: 'roll', spinLabel: '12-to-6 topspin', axisClock: '6:30 axis' },
  KC: { rpm: 2500, ivb: -12, hb: -6, mode: 'roll', spinLabel: 'Tight downward topspin', axisClock: '6:30 axis' },
  CS: { rpm: 2300, ivb: -14, hb: -5, mode: 'roll', spinLabel: 'Loopy topspin', axisClock: '6:00 axis' },
  CH: { rpm: 1750, ivb: 6, hb: 14, mode: 'roll', spinLabel: 'Slower arm-side run', axisClock: '2:15 axis' },
  FS: { rpm: 1350, ivb: 3, hb: 11, mode: 'roll', spinLabel: 'Low-spin tumble', axisClock: 'Low rpm' },
  FO: { rpm: 1250, ivb: 1, hb: 9, mode: 'roll', spinLabel: 'Heavy low-spin tumble', axisClock: 'Low rpm' },
  KN: { rpm: 650, ivb: 0, hb: 2, mode: 'roll', spinLabel: 'Near-zero flutter', axisClock: 'Knuckle' },
  SC: { rpm: 2100, ivb: -4, hb: 14, mode: 'roll', spinLabel: 'Reverse arm-side spin', axisClock: '3:30 axis' },
  EP: { rpm: 1400, ivb: -10, hb: 0, mode: 'roll', spinLabel: 'Slow arcing topspin', axisClock: '6:00 axis' },
}

const DEFAULT_PRESET: PitchSpinMeta = {
  rpm: 2200,
  ivb: 10,
  hb: 5,
  mode: 'roll',
  spinLabel: 'Standard pitch spin',
  axisClock: '1:00 axis',
}

export function getPitchSpinMeta(code: string): PitchSpinMeta {
  return PITCH_SPIN_PRESETS[(code ?? '').toUpperCase()] ?? DEFAULT_PRESET
}

export default function SpinBall({
  code,
  spin,
  size = 24,
  paused = false,
  showAxis = false,
}: {
  code: string
  spin?: SpinInfo | null
  size?: number
  paused?: boolean
  showAxis?: boolean
}) {
  const color = pitchColor(code)
  const preset = getPitchSpinMeta(code)

  const ivb = spin?.ivb != null ? spin.ivb : preset.ivb
  const hb = spin?.hb != null ? spin.hb : preset.hb
  const rpm = spin?.rpm != null ? spin.rpm : preset.rpm
  const isGyro = preset.mode === 'gyro'

  // Real Statcast spin_axis if provided, otherwise movement-inferred Statcast axis (180 = 12:00 backspin).
  const spinAxis =
    spin?.spinAxis != null && Number.isFinite(spin.spinAxis)
      ? spin.spinAxis
      : (((Math.atan2(hb, -ivb) * 180) / Math.PI) % 360 + 360) % 360

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        position: 'relative',
        flexShrink: 0,
      }}
      title={`${code} · ${Math.round(rpm)} rpm · ${Math.round(spinAxis)}° axis`}
    >
      <SpinBall3DCanvas
        code={code}
        size={size}
        rpm={rpm}
        spinAxis={spinAxis}
        ivb={ivb}
        hb={hb}
        isGyro={isGyro}
        paused={paused}
        label={`${code} ${preset.spinLabel}, ${Math.round(rpm)} rpm`}
      />
      {showAxis && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: `1.5px solid ${color}`,
            pointerEvents: 'none',
          }}
        />
      )}
    </span>
  )
}

/** Kept as a no-op export for callers that still mount <SpinBallStyles />. */
export function SpinBallStyles() {
  return null
}
