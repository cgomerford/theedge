// src/components/lab-profile/TracedArmSlot.tsx
//
// Pitcher arm-angle overlay built on the traced broadcast silhouette (PITCHER_TRACE,
// matching ReleaseFigure in ArsenalCharts.tsx). Shows the target pitcher's throwing arm
// as a tapered beam from SHOULDER along his measured arm angle, with the selected MLB
// comp's arm angle overlaid as a translucent cobalt beam from the same shoulder joint.
// Plain SVG (no hooks) so both SimilarBoard and the 1080x1350 PNG Blueprint share it.

import { C } from '@/components/team/ui'
import { PITCHER_TRACE } from '@/components/pitching-lab/dashboard/pitcherTrace'

const FIG_FILL = '#F3EEE6'
const COMP_BLUE = '#2F6DB5'
const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'

export default function TracedArmSlot({
  hand,
  hisArm,
  hisLabel,
  compArm,
  compLabel,
  w = 276,
  h = 204,
}: {
  hand: string | null
  hisArm: number | null
  hisLabel?: string
  compArm?: number | null
  compLabel?: string
  w?: number
  h?: number
}) {
  if (hisArm == null) {
    return (
      <div
        style={{
          width: w,
          height: h,
          borderRadius: 6,
          background: C.soft,
          border: `1px solid ${C.line}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 12.5,
          fontWeight: 700,
          color: C.mute,
        }}
      >
        Arm angle not tracked
      </div>
    )
  }

  // Viewed from behind the mound (matching ReleaseFigure):
  // RHP throws to the right (+1), LHP mirrors to the left (-1).
  const isLeft = hand === 'L'
  const dir = isLeft ? -1 : 1
  const rad = (deg: number) => (deg * Math.PI) / 180

  // Fit PITCHER_TRACE cleanly inside the frame, leaving horizontal room on the throwing side for the arm beam & angle arc.
  const footY = h - 30
  const figH = h - 62
  const traceSpan = PITCHER_TRACE.FOOT.y - PITCHER_TRACE.SHOULDER.y
  const scale = (figH * 0.78) / traceSpan
  // Place shoulder slightly offset away from the throwing side so the arm beam has ample room
  const sx = w / 2 - dir * 18
  const sy = footY - traceSpan * scale

  const figTransform = `translate(${sx.toFixed(2)} ${sy.toFixed(2)}) scale(${(dir * scale).toFixed(4)} ${scale.toFixed(4)}) translate(${-PITCHER_TRACE.SHOULDER.x} ${-PITCHER_TRACE.SHOULDER.y})`

  const armLen = Math.min(w * 0.34, 82)
  const tip = (deg: number, len = armLen) => ({
    x: sx + dir * len * Math.cos(rad(deg)),
    y: sy - len * Math.sin(rad(deg)),
  })

  const beamPoly = (deg: number, r1: number, r2: number, len = armLen) => {
    const t = tip(deg, len)
    const L = Math.hypot(t.x - sx, t.y - sy) || 1
    const nx = -(t.y - sy) / L
    const ny = (t.x - sx) / L
    return `${(sx + nx * r1).toFixed(1)},${(sy + ny * r1).toFixed(1)} ${(t.x + nx * r2).toFixed(1)},${(t.y + ny * r2).toFixed(1)} ${(t.x - nx * r2).toFixed(1)},${(t.y - ny * r2).toFixed(1)} ${(sx - nx * r1).toFixed(1)},${(sy - ny * r1).toFixed(1)}`
  }

  const hisTip = tip(hisArm)
  const compTip = compArm != null ? tip(compArm) : null
  const arcR = 46
  const sweep = dir === 1 ? 0 : 1
  const arcEnd = tip(hisArm, arcR)
  const midDeg = Math.max(10, hisArm / 2)
  const degLabelPos = tip(midDeg, arcR + 18)
  const deltaDeg = compArm != null ? Math.abs(hisArm - compArm) : null

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      style={{ maxWidth: w, display: 'block', borderRadius: 6, background: C.cream, border: `1px solid ${C.line}` }}
      role="img"
      aria-label={`Traced pitcher arm slot: ${Math.round(hisArm)} degrees${compArm != null ? ` versus ${compLabel ?? 'comp'} ${Math.round(compArm)} degrees` : ''}`}
    >
      {/* Mound slope and pitching rubber */}
      <path
        d={`M 0 ${h - 14} Q ${w * 0.25} ${footY - 2} ${w * 0.5} ${footY - 2} Q ${w * 0.75} ${footY - 2} ${w} ${h - 14} L ${w} ${h} L 0 ${h} Z`}
        fill={C.sand}
        stroke={C.lineStrong}
        strokeWidth={1}
      />
      <rect x={w / 2 - 22} y={footY - 2} width={44} height={5} rx={1} fill={C.card} stroke={C.stone} strokeWidth={1} />

      {/* Horizontal reference plane and angle sector */}
      <path
        d={`M ${sx} ${sy} L ${sx + dir * arcR} ${sy} A ${arcR} ${arcR} 0 0 ${sweep} ${sx} ${sy - arcR} Z`}
        fill="#ECE8E0"
        fillOpacity={0.7}
      />
      <path
        d={`M ${sx} ${sy} L ${sx + dir * arcR} ${sy} A ${arcR} ${arcR} 0 0 ${sweep} ${arcEnd.x} ${arcEnd.y} Z`}
        fill={ORANGE}
        fillOpacity={0.14}
      />
      <line x1={sx} x2={sx + dir * (armLen + 14)} y1={sy} y2={sy} stroke={C.stone} strokeWidth={1.2} strokeDasharray="3 3" />

      {/* Traced broadcast pitcher silhouette (PITCHER_TRACE) */}
      <g transform={figTransform}>
        <path d={PITCHER_TRACE.body} fill={FIG_FILL} />
        <path d={PITCHER_TRACE.shadow} fill={C.stone} fillOpacity={0.42} />
        <path
          d={PITCHER_TRACE.limbs}
          fill="none"
          stroke={C.body}
          strokeOpacity={0.55}
          strokeWidth={1}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={PITCHER_TRACE.body}
          fill="none"
          stroke={C.body}
          strokeOpacity={0.85}
          strokeWidth={1.5}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </g>

      {/* Comp arm beam (translucent cobalt overlay) */}
      {compArm != null && compTip && (
        <g>
          <polygon
            points={beamPoly(compArm, 5.5, 4.2)}
            fill={COMP_BLUE}
            fillOpacity={0.28}
            stroke={COMP_BLUE}
            strokeWidth={1.5}
            strokeDasharray="4 2.5"
            strokeLinejoin="round"
          />
          <circle cx={compTip.x} cy={compTip.y} r={5.5} fill={C.card} stroke={COMP_BLUE} strokeWidth={2.5} />
        </g>
      )}

      {/* Target arm beam (traced style with orange measurement accent) */}
      <polygon
        points={beamPoly(hisArm, 6.2, 4.6)}
        fill={FIG_FILL}
        fillOpacity={0.94}
        stroke={C.ink}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <line x1={sx} y1={sy} x2={hisTip.x} y2={hisTip.y} stroke={ORANGE} strokeWidth={2.2} strokeLinecap="round" />
      <circle cx={sx} cy={sy} r={5.5} fill={FIG_FILL} stroke={C.body} strokeWidth={1.5} />
      <circle cx={hisTip.x} cy={hisTip.y} r={6.5} fill={ORANGE} stroke={C.card} strokeWidth={2} />

      {/* Angle readout */}
      <text
        x={Math.max(24, Math.min(w - 24, degLabelPos.x))}
        y={Math.max(20, Math.min(footY - 12, degLabelPos.y + 4))}
        textAnchor="middle"
        fontSize={16}
        fontWeight={800}
        fill={ORANGE_TEXT}
        stroke={C.cream}
        strokeWidth={4}
        paintOrder="stroke"
      >
        {Math.round(hisArm)}°
      </text>

      {/* Bottom caption strip */}
      <text x={10} y={16} fontSize={10} fontWeight={800} letterSpacing="0.08em" fill={C.mute}>
        {isLeft ? 'LHP · FROM BEHIND' : 'RHP · FROM BEHIND'}
      </text>
      {deltaDeg != null && (
        <text x={w - 10} y={16} textAnchor="end" fontSize={10.5} fontWeight={800} fill={deltaDeg <= 3 ? '#0F5B45' : C.body}>
          Δ {deltaDeg.toFixed(1)}°
        </text>
      )}
      <text x={10} y={h - 6} fontSize={11} fontWeight={800} fill={ORANGE_TEXT}>
        {hisLabel ? `${hisLabel} ${Math.round(hisArm)}°` : `${Math.round(hisArm)}°`}
      </text>
      {compArm != null && (
        <text x={w - 10} y={h - 6} textAnchor="end" fontSize={11} fontWeight={800} fill={COMP_BLUE}>
          {compLabel ? `${compLabel} ${Math.round(compArm)}°` : `${Math.round(compArm)}°`}
        </text>
      )}
    </svg>
  )
}
