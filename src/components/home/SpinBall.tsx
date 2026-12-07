import { useId } from 'react'
import { pitchColor } from '@/lib/lab/pitch-meta'

// Physically grounded, compositor-only spinning baseball for every MLB pitch type.
// - Purpose (animate skill): Explanation — shows how each pitch spins (backspin, topspin,
//   horizontal sweep, gyro/bullet tilt, low-spin tumble) using real movement vectors when
//   supplied and MLB-average pitch presets otherwise.
// - Performance: pure CSS @keyframes on `transform` only (zero rAF, zero CSS variables
//   inside keyframes, zero layout/paint). Respects `prefers-reduced-motion: reduce` and
//   supports `paused` without restarting the cycle.

const SIZE = 40
const CX = SIZE / 2
const PERIOD = 20

export type SpinInfo = { rpm: number | null; ivb: number | null; hb: number | null }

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
  const uid = useId().replace(/:/g, '')
  const color = pitchColor(code)
  const preset = getPitchSpinMeta(code)

  const ivb = spin?.ivb != null ? spin.ivb : preset.ivb
  const hb = spin?.hb != null ? spin.hb : preset.hb
  const rpm = spin?.rpm != null ? spin.rpm : preset.rpm
  const mode = preset.mode

  // Movement direction on screen (SVG y points down, so +ivb maps to -y).
  const angle = (Math.atan2(-ivb, hb) * 180) / Math.PI
  // Real pitch spin is 20-45 revolutions/sec; slow ~45x so seam pattern and RPM differences are legible.
  const secs = mode === 'gyro'
    ? Math.min(3.6, Math.max(0.75, 2900 / Math.max(rpm, 600)))
    : Math.min(4.6, Math.max(0.65, 2600 / Math.max(rpm, 550)))

  const shadeId = `x9sh-${uid}`
  const animStyle: React.CSSProperties = {
    animationDuration: `${secs.toFixed(2)}s`,
    animationPlayState: paused ? 'paused' : 'running',
  }

  return (
    <span
      aria-hidden="true"
      style={{
        position: 'relative',
        display: 'inline-block',
        width: size,
        height: size,
        minWidth: size,
        borderRadius: '50%',
        overflow: 'hidden',
        flexShrink: 0,
        background: '#FAF8F2',
        boxShadow: `inset 0 0 0 ${size >= 40 ? 2.5 : 2}px ${color}, 0 2px 6px rgba(35, 31, 27, 0.12)`,
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        style={{ display: 'block', width: '100%', height: '100%' }}
      >
        <defs>
          <radialGradient id={shadeId} cx="34%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
            <stop offset="56%" stopColor="#FAF8F2" stopOpacity="0" />
            <stop offset="84%" stopColor="#231F1B" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#231F1B" stopOpacity="0.26" />
          </radialGradient>
        </defs>

        {mode === 'gyro' ? (
          <g className="x9-spin-gyro" style={animStyle}>
            {/* Tight spiral gyro seams visible as a spinning red "dot" off-center */}
            <circle cx={23} cy={18} r={7.5} fill="none" stroke="#C83B0E" strokeWidth={1.6} strokeDasharray="2.2 2" strokeLinecap="round" />
            <path
              d="M 8 10 C 14 14, 15 26, 9 32"
              fill="none"
              stroke="#C83B0E"
              strokeWidth={1.7}
              strokeDasharray="2.4 1.9"
              strokeLinecap="round"
            />
            <path
              d="M 33 7 C 28 15, 29 25, 34 33"
              fill="none"
              stroke="#C83B0E"
              strokeWidth={1.7}
              strokeDasharray="2.4 1.9"
              strokeLinecap="round"
            />
          </g>
        ) : (
          <g transform={`rotate(${angle.toFixed(1)} ${CX} ${CX})`}>
            <g className="x9-spin-roll" style={animStyle}>
              {Array.from({ length: 5 }, (_, k) => {
                const x = (k - 2) * PERIOD + CX
                return (
                  <g
                    key={k}
                    stroke="#C83B0E"
                    strokeWidth={1.65}
                    fill="none"
                    strokeDasharray="2.3 1.8"
                    strokeLinecap="round"
                  >
                    <path d={`M ${x - 4.5} ${CX - 22} C ${x - 10} ${CX - 7}, ${x - 10} ${CX + 7}, ${x - 4.5} ${CX + 22}`} />
                    <path d={`M ${x + 4.5} ${CX - 22} C ${x + 10} ${CX - 7}, ${x + 10} ${CX + 7}, ${x + 4.5} ${CX + 22}`} />
                  </g>
                )
              })}
            </g>
          </g>
        )}

        {/* Spherical 3D lighting overlay */}
        <circle cx={CX} cy={CX} r={CX} fill={`url(#${shadeId})`} />

        {/* Optional subtle directional axis cue (stays legible even under reduced motion) */}
        {showAxis && (
          <g transform={`rotate(${angle.toFixed(1)} ${CX} ${CX})`} opacity={0.42}>
            <line x1={12} y1={CX} x2={27} y2={CX} stroke="#231F1B" strokeWidth={1.4} strokeLinecap="round" />
            <path d="M 23.5 16.5 L 27.5 20 L 23.5 23.5" fill="none" stroke="#231F1B" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
      </svg>
    </span>
  )
}

/** Include once on any page or card rendering SpinBall. */
export function SpinBallStyles() {
  return (
    <style>{`
      @keyframes x9SpinRoll {
        from { transform: translate3d(0, 0, 0); }
        to { transform: translate3d(${PERIOD}px, 0, 0); }
      }
      @keyframes x9SpinGyro {
        from { transform: rotate(0deg); }
        to { transform: rotate(-360deg); }
      }
      .x9-spin-roll {
        animation-name: x9SpinRoll;
        animation-timing-function: linear;
        animation-iteration-count: infinite;
        will-change: transform;
      }
      .x9-spin-gyro {
        transform-origin: ${CX}px ${CX}px;
        animation-name: x9SpinGyro;
        animation-timing-function: linear;
        animation-iteration-count: infinite;
        will-change: transform;
      }
      @media (prefers-reduced-motion: reduce) {
        .x9-spin-roll,
        .x9-spin-gyro {
          animation: none !important;
        }
      }
    `}</style>
  )
}
