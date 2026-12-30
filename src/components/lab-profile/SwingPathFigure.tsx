'use client'

// src/components/lab-profile/SwingPathFigure.tsx
//
// Hawk-Eye swing-path biomechanics visualizer built on traced cubic-Bezier MLB hitter silhouettes
// (HITTER_TRACE in src/components/batting-lab/hitterTrace.ts):
//   - Side View (Dugout Camera): traced hitter standing alongside a correctly positioned 17-inch
//     home plate (back edge near mid-stance, front edge under the front foot, contact point out front
//     of the plate), the real average pitch angle for the chosen swings, 5°-20° ideal attack band, tapered swing-path ribbon,
//     dynamic bat from traced HANDS, stitched baseball, and Attack Angle readout.
//   - Catcher's View (Behind Plate): home plate, 3x3 strike zone, traced hitter mirrored to the true
//     L/R box, tapered bat tilt plane across the zone from hands to barrel, and Swing Tilt readout.
//   - Explicit geometric captions explain why Side View (Attack Angle, ~10°) and Catcher View
//     (Swing Tilt, ~34°) measure two distinct camera planes.

import { useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import { HITTER_TRACE } from '@/components/batting-lab/hitterTrace'

const FIG_FILL = '#F3EEE6'
const FIG_INK = '#2B2722'
const CREASE_COL = '#B7AEA0'
const PITCH_COL = '#64748B'
const ACCENT = '#1D4ED8'
const ACCENT_TEXT = '#1E40AF'
const ACCENT_SOFT = '#EFF6FF'

export type SwingFigureData = {
  attack: number | null
  tilt: number | null
  speed: number | null
  length: number | null
  /** average approach angle of the pitches he swung at, degrees (negative = falling). Without it no pitch line is drawn. */
  pitchAngle?: number | null
}

function rad(deg: number) {
  return (deg * Math.PI) / 180
}

/** Crisp baseball with stitched seam curves at (cx, cy). */
function Baseball({ cx, cy, r = 6.5 }: { cx: number; cy: number; r?: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#FFFFFF" stroke={C.ink} strokeWidth={1.35} />
      <path
        d={`M ${(cx - r * 0.45).toFixed(1)} ${(cy - r * 0.65).toFixed(1)} Q ${(cx - r * 0.05).toFixed(1)} ${cy.toFixed(1)} ${(cx - r * 0.45).toFixed(1)} ${(cy + r * 0.65).toFixed(1)}`}
        fill="none"
        stroke="#DC2626"
        strokeWidth={1.15}
        strokeLinecap="round"
      />
      <path
        d={`M ${(cx + r * 0.45).toFixed(1)} ${(cy - r * 0.65).toFixed(1)} Q ${(cx + r * 0.05).toFixed(1)} ${cy.toFixed(1)} ${(cx + r * 0.45).toFixed(1)} ${(cy + r * 0.65).toFixed(1)}`}
        fill="none"
        stroke="#DC2626"
        strokeWidth={1.15}
        strokeLinecap="round"
      />
    </g>
  )
}

/** Side View (Dugout camera): batter beside home plate, contact out front, Attack Angle relative to horizontal. */
function SideAttackSvg({
  me,
  refData,
  meLabel,
  refLabel,
  refColor,
}: {
  me: SwingFigureData
  refData: SwingFigureData | null
  meLabel: string
  refLabel: string
  refColor: string
}) {
  const W = 440, H = 282
  const groundY = 232
  const trace = HITTER_TRACE.side

  const figSpan = trace.FOOT.y - trace.bbox.minY
  const sc = 166 / figSpan
  // Hands anchor: places back foot near x=66 and front foot near x=188
  const hx = 180
  const hy = groundY - (trace.FOOT.y - trace.HANDS.y) * sc
  const tf = `translate(${hx.toFixed(2)} ${hy.toFixed(2)}) scale(${sc.toFixed(4)} ${sc.toFixed(4)}) translate(${-trace.HANDS.x} ${-trace.HANDS.y})`

  // Anatomically aligned 17-inch home plate beside the batter's front stance:
  // back apex aligns under mid-body/hips, front edge aligns near front foot, contact sits out front of the plate.
  const plateBackX = 152
  const plateW = 50
  const plateFrontX = plateBackX + plateW
  const cx = plateFrontX + 36 // contact point out front of the plate's front edge
  const cy = hy + 9

  const clampA = (a: number) => Math.max(-18, Math.min(34, a))
  const meAng = clampA(me.attack ?? 10)
  const refAng = refData?.attack != null ? clampA(refData.attack) : null

  const buildArc = (angDeg: number, lenFt: number | null) => {
    const a = rad(angDeg)
    const k = lenFt != null ? Math.max(0.85, Math.min(1.15, lenFt / 7.2)) : 1
    const tx = Math.cos(a), ty = -Math.sin(a)
    const x0 = cx - 94 * k * tx - 8, y0 = cy - 94 * k * ty - 26
    const c1x = cx - 42 * k * tx, c1y = cy - 42 * k * ty + 9
    const c2x = cx + 48 * k * tx, c2y = cy + 48 * k * ty
    const x3 = cx + 92 * k * tx, y3 = cy + 92 * k * ty - 12
    return {
      d: `M${x0.toFixed(1)} ${y0.toFixed(1)} Q${c1x.toFixed(1)} ${c1y.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)} Q${c2x.toFixed(1)} ${c2y.toFixed(1)} ${x3.toFixed(1)} ${y3.toFixed(1)}`,
      tipX: x3,
      tipY: y3,
      tx,
      ty,
    }
  }

  const meArc = buildArc(meAng, me.length)
  const refArc = refAng != null ? buildArc(refAng, refData?.length ?? null) : null

  // Dynamic tapered bat from traced HANDS through contact
  const dx = cx - hx, dy = cy - hy, L = Math.hypot(dx, dy) || 1
  const ux = dx / L, uy = dy / L, nx = -uy, ny = ux
  const bEndX = cx + 14 * ux, bEndY = cy + 14 * uy
  const batPoly = `${(hx + nx * 2).toFixed(1)},${(hy + ny * 2).toFixed(1)} ${(bEndX + nx * 5.2).toFixed(1)},${(bEndY + ny * 5.2).toFixed(1)} ${(bEndX - nx * 5.2).toFixed(1)},${(bEndY - ny * 5.2).toFixed(1)} ${(hx - nx * 2).toFixed(1)},${(hy - ny * 2).toFixed(1)}`

  // Optimal 5°-20° attack-angle wedge
  const wR = 114
  const w5x = cx + wR * Math.cos(rad(5)), w5y = cy - wR * Math.sin(rad(5))
  const w20x = cx + wR * Math.cos(rad(20)), w20y = cy - wR * Math.sin(rad(20))

  // Protractor angle arc
  const aR = 64
  const aEx = cx + aR * Math.cos(rad(meAng)), aEy = cy - aR * Math.sin(rad(meAng))
  const sweepFlag = meAng >= 0 ? 0 : 1

  // Incoming pitch, drawn at the average approach angle of the pitches in these swings
  const pitchAngle = me.pitchAngle ?? null
  const pStartX = W - 16
  const pStartY = cy + Math.tan(rad(pitchAngle ?? 0)) * (pStartX - cx)

  // Leading directional chevron on blue swing arc
  const ptx = meArc.tipX - 9 * meArc.tx, pty = meArc.tipY - 9 * meArc.ty
  const px = -meArc.ty, py = meArc.tx
  const chevron = `${(meArc.tipX + 4 * meArc.tx).toFixed(1)},${(meArc.tipY + 4 * meArc.ty).toFixed(1)} ${(ptx + 4.5 * px).toFixed(1)},${(pty + 4.5 * py).toFixed(1)} ${(ptx - 4.5 * px).toFixed(1)},${(pty - 4.5 * py).toFixed(1)}`

  const isComp = refColor !== C.stone

  return (
    <figure style={{ margin: 0, display: 'grid', gap: 6 }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        style={{ display: 'block', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }}
        role="img"
        aria-label={`Side view attack angle: ${me.attack?.toFixed(1) ?? 'N/A'} degrees`}
      >
        {/* Dirt floor & batter's box ground line */}
        <rect x={0} y={groundY} width={W} height={H - groundY} fill={C.sand} />
        <line x1={0} y1={groundY} x2={W} y2={groundY} stroke={C.lineStrong} strokeWidth={1} />

        {/* Strike zone depth column directly over home plate */}
        <rect x={plateBackX} y={84} width={plateW} height={94} fill={C.card} fillOpacity={0.62} stroke={C.lineStrong} strokeDasharray="3 3" />
        <text x={plateBackX + plateW / 2} y={77} textAnchor="middle" fontSize={9.5} fontWeight={700} fill={C.mute}>
          Strike zone
        </text>

        {/* Ideal 5°-20° attack window */}
        <path
          d={`M${cx} ${cy} L${w5x.toFixed(1)} ${w5y.toFixed(1)} A${wR} ${wR} 0 0 0 ${w20x.toFixed(1)} ${w20y.toFixed(1)} Z`}
          fill={ACCENT}
          fillOpacity={0.10}
        />
        <text x={W - 14} y={66} textAnchor="end" fontSize={10} fontWeight={700} fill={ACCENT_TEXT}>
          5° to 20° ideal upswing
        </text>

        {/* Horizontal 0° reference plane */}
        <line x1={cx - 12} y1={cy} x2={W - 14} y2={cy} stroke={C.lineStrong} strokeWidth={1} strokeDasharray="3 3" />
        <text x={W - 14} y={cy + 13} textAnchor="end" fontSize={9.5} fill={C.faint}>0° level with ground</text>

        {/* Incoming pitch descent */}
        {pitchAngle != null && <>
        <line x1={pStartX} y1={pStartY} x2={cx + 12} y2={cy - 1} stroke={PITCH_COL} strokeWidth={1.4} strokeDasharray="4 3" />
        <polygon points={`${cx + 13},${cy - 1} ${cx + 23},${cy - 5} ${cx + 22},${cy + 2}`} fill={PITCH_COL} />
        <text x={pStartX} y={pStartY - 6} textAnchor="end" fontSize={10} fontWeight={700} fill={PITCH_COL}>
          Pitch ({pitchAngle.toFixed(1)}°)
        </text>
        </>}

        {/* Traced anatomical hitter silhouette */}
        <g transform={tf}>
          <path
            d={trace.body}
            fill={FIG_FILL}
            fillRule="evenodd"
            stroke={FIG_INK}
            strokeWidth={1.8 / sc}
            strokeLinejoin="round"
          />
          <path d={trace.creases} fill={CREASE_COL} fillOpacity={0.55} />
        </g>

        {/* Home plate cross-section seated beside the batter's front stance */}
        <rect x={plateBackX} y={groundY - 2} width={plateW} height={6} rx={1} fill="#FFFFFF" stroke={C.ink} strokeWidth={1.3} />
        <line x1={plateFrontX} y1={groundY + 4} x2={plateFrontX} y2={groundY + 14} stroke={C.ink} strokeWidth={1} />
        <text x={plateFrontX} y={groundY + 19} textAnchor="end" fontSize={10} fontWeight={800} fill={C.ink}>
          Home plate (17&quot;)
        </text>
        <text x={plateFrontX} y={groundY + 32} textAnchor="end" fontSize={9.5} fill={C.mute}>
          Batter stands beside plate
        </text>

        {/* Vertical drop-line from contact ball down to ground showing "Out front" */}
        <line x1={cx} y1={cy + 8} x2={cx} y2={groundY} stroke={ACCENT} strokeWidth={1} strokeDasharray="2 3" strokeOpacity={0.65} />
        <line x1={plateFrontX + 2} y1={groundY + 10} x2={cx} y2={groundY + 10} stroke={ACCENT} strokeWidth={1.3} />
        <text x={plateFrontX + 8} y={groundY + 22} textAnchor="start" fontSize={9.5} fontWeight={700} fill={ACCENT_TEXT}>
          Contact out front
        </text>

        {/* Pitcher direction marker on right ground edge */}
        <text x={W - 14} y={groundY + 32} textAnchor="end" fontSize={9.5} fontWeight={700} fill={C.mute}>
          Toward pitcher →
        </text>

        {/* Reference (MLB avg or Comp) swing arc */}
        {refArc && (
          <path
            d={refArc.d}
            fill="none"
            stroke={refColor}
            strokeWidth={isComp ? 2.8 : 2.2}
            strokeDasharray={isComp ? undefined : '5 4'}
            strokeLinecap="round"
          />
        )}

        {/* 40ms swing-path ribbon */}
        <path d={meArc.d} fill="none" stroke={ACCENT} strokeWidth={13} strokeOpacity={0.16} strokeLinecap="round" />
        <path d={meArc.d} fill="none" stroke={ACCENT} strokeWidth={3.1} strokeLinecap="round" />
        <polygon points={chevron} fill={ACCENT} />

        {/* Tapered bat from traced hands through contact */}
        <polygon points={batPoly} fill={C.ink} fillOpacity={0.9} />

        {/* Protractor angle arc */}
        <path
          d={`M${(cx + aR).toFixed(1)} ${cy} A${aR} ${aR} 0 0 ${sweepFlag} ${aEx.toFixed(1)} ${aEy.toFixed(1)}`}
          fill="none"
          stroke={ACCENT_TEXT}
          strokeWidth={1.8}
        />

        {/* Contact baseball */}
        <Baseball cx={cx} cy={cy} r={6.8} />

        {/* Editorial corner readouts */}
        <text x={14} y={20} fontSize={10} fontWeight={800} letterSpacing="0.06em" fill={C.mute}>
          SIDE VIEW (DUGOUT) · ATTACK ANGLE
        </text>
        <text x={14} y={40} fontSize={18} fontWeight={800} fill={ACCENT_TEXT}>
          {me.attack != null ? `${me.attack.toFixed(1)}°` : '–'}
          <tspan fontSize={11.5} fontWeight={600} fill={C.body}> {meLabel}</tspan>
        </text>
        {refData?.attack != null && (
          <text x={14} y={56} fontSize={11.5} fontWeight={700} fill={isComp ? refColor : C.mute}>
            {refData.attack.toFixed(1)}° {refLabel}
          </text>
        )}
        {(me.speed != null || me.length != null) && (
          <text x={W - 14} y={20} textAnchor="end" fontSize={11} fontWeight={700} fill={C.body}>
            {[me.speed != null ? `${me.speed.toFixed(1)} mph` : null, me.length != null ? `${me.length.toFixed(1)} ft` : null]
              .filter(Boolean)
              .join(' · ')}
          </text>
        )}
      </svg>
      <figcaption style={{ fontSize: 11.5, color: C.body, lineHeight: 1.45 }}>
        <strong style={{ color: C.ink }}>Attack angle ({me.attack != null ? `${me.attack.toFixed(1)}°` : '–'}):</strong> upward or downward path of the barrel toward the pitcher at contact (0° = level).{pitchAngle != null ? ` The pitches he swung at here came in at ${pitchAngle.toFixed(1)}° on average.` : ''}
      </figcaption>
    </figure>
  )
}

/** Catcher's View (Behind plate): traced batter mirrored to true L/R box + 3x3 strike zone + Swing Tilt plane. */
function CatcherTiltSvg({
  me,
  refData,
  bats,
  meLabel,
  refLabel,
  refColor,
}: {
  me: SwingFigureData
  refData: SwingFigureData | null
  bats: 'L' | 'R'
  meLabel: string
  refLabel: string
  refColor: string
}) {
  const W = 440, H = 282
  const groundY = 232
  const trace = HITTER_TRACE.catcher

  const szX = 182, szY = 82, szW = 76, szH = 92
  const cx = szX + szW / 2, cy = szY + szH * 0.54
  const isL = bats === 'L'
  const dir = isL ? 1 : -1

  const figSpan = trace.FOOT.y - trace.bbox.minY
  const sc = 194 / figSpan
  const hx = cx + dir * 48
  const hy = groundY - (trace.FOOT.y - trace.HANDS.y) * sc + 3
  const tf = `translate(${hx.toFixed(2)} ${hy.toFixed(2)}) scale(${(isL ? -sc : sc).toFixed(4)} ${sc.toFixed(4)}) translate(${-trace.HANDS.x} ${-trace.HANDS.y})`

  const clampT = (t: number) => Math.max(8, Math.min(62, t))
  const meTilt = clampT(me.tilt ?? 32)
  const refTilt = refData?.tilt != null ? clampT(refData.tilt) : null

  const tiltRay = (deg: number, upL: number, dnL: number) => {
    const a = rad(deg)
    return {
      x1: cx + dir * upL * Math.cos(a),
      y1: cy - upL * Math.sin(a),
      x2: cx - dir * dnL * Math.cos(a),
      y2: cy + dnL * Math.sin(a),
    }
  }

  const meRay = tiltRay(meTilt, 62, 66)
  const refRay = refTilt != null ? tiltRay(refTilt, 58, 62) : null

  const dx = meRay.x2 - meRay.x1, dy = meRay.y2 - meRay.y1, L = Math.hypot(dx, dy) || 1
  const nx = -dy / L, ny = dx / L
  const batPoly = `${(meRay.x1 + nx * 2).toFixed(1)},${(meRay.y1 + ny * 2).toFixed(1)} ${(meRay.x2 + nx * 4.8).toFixed(1)},${(meRay.y2 + ny * 4.8).toFixed(1)} ${(meRay.x2 - nx * 4.8).toFixed(1)},${(meRay.y2 - ny * 4.8).toFixed(1)} ${(meRay.x1 - nx * 2).toFixed(1)},${(meRay.y1 - ny * 2).toFixed(1)}`

  const aR = 46
  const aSx = cx + dir * aR
  const aEx = cx + dir * aR * Math.cos(rad(meTilt))
  const aEy = cy - aR * Math.sin(rad(meTilt))
  const sweep = dir === 1 ? 0 : 1

  const tx = isL ? 14 : W - 14
  const ta = isL ? 'start' : 'end'
  const isComp = refColor !== C.stone

  return (
    <figure style={{ margin: 0, display: 'grid', gap: 6 }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        style={{ display: 'block', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }}
        role="img"
        aria-label={`Catcher view swing tilt: ${me.tilt?.toFixed(1) ?? 'N/A'} degrees`}
      >
        {/* Dirt floor & home plate pentagon */}
        <rect x={0} y={groundY} width={W} height={H - groundY} fill={C.sand} />
        <line x1={0} y1={groundY} x2={W} y2={groundY} stroke={C.lineStrong} strokeWidth={1} />
        <polygon
          points={`${szX + 4},${groundY - 1} ${szX + szW - 4},${groundY - 1} ${szX + szW},${groundY + 7} ${cx},${groundY + 14} ${szX},${groundY + 7}`}
          fill="#FFFFFF"
          stroke={C.ink}
          strokeWidth={1.3}
        />
        <text x={cx} y={groundY + 30} textAnchor="middle" fontSize={10} fontWeight={800} fill={C.ink}>
          Home plate
        </text>

        {/* 3x3 Strike Zone */}
        <g>
          <rect x={szX} y={szY} width={szW} height={szH} fill={C.card} fillOpacity={0.72} stroke={C.ink} strokeWidth={1.4} />
          <line x1={szX + szW / 3} y1={szY} x2={szX + szW / 3} y2={szY + szH} stroke={C.line} />
          <line x1={szX + (szW * 2) / 3} y1={szY} x2={szX + (szW * 2) / 3} y2={szY + szH} stroke={C.line} />
          <line x1={szX} y1={szY + szH / 3} x2={szX + szW} y2={szY + szH / 3} stroke={C.line} />
          <line x1={szX} y1={szY + (szH * 2) / 3} x2={szX + szW} y2={szY + (szH * 2) / 3} stroke={C.line} />
        </g>

        {/* Traced catcher-view anatomical hitter silhouette */}
        <g transform={tf}>
          <path
            d={trace.body}
            fill={FIG_FILL}
            fillRule="evenodd"
            stroke={FIG_INK}
            strokeWidth={1.8 / sc}
            strokeLinejoin="round"
          />
          <path d={trace.creases} fill={CREASE_COL} fillOpacity={0.55} />
        </g>

        {/* Horizontal reference plane */}
        <line x1={cx - 78} y1={cy} x2={cx + 78} y2={cy} stroke={C.lineStrong} strokeWidth={1} strokeDasharray="3 3" />
        <text x={isL ? cx - 80 : cx + 80} y={cy + 3} textAnchor={isL ? 'end' : 'start'} fontSize={9.5} fill={C.faint}>
          0° flat
        </text>

        {/* Reference (MLB avg or Comp) tilt plane */}
        {refRay && (
          <line
            x1={refRay.x1}
            y1={refRay.y1}
            x2={refRay.x2}
            y2={refRay.y2}
            stroke={refColor}
            strokeWidth={isComp ? 2.8 : 2.2}
            strokeDasharray={isComp ? undefined : '5 4'}
            strokeLinecap="round"
          />
        )}

        {/* Swing tilt ribbon glow + tapered blue bat */}
        <line x1={meRay.x1} y1={meRay.y1} x2={meRay.x2} y2={meRay.y2} stroke={ACCENT} strokeWidth={13} strokeOpacity={0.16} strokeLinecap="round" />
        <polygon points={batPoly} fill={ACCENT} />

        {/* Protractor angle arc */}
        <path
          d={`M${aSx.toFixed(1)} ${cy} A${aR} ${aR} 0 0 ${sweep} ${aEx.toFixed(1)} ${aEy.toFixed(1)}`}
          fill="none"
          stroke={ACCENT_TEXT}
          strokeWidth={1.8}
        />

        {/* Contact baseball */}
        <Baseball cx={cx} cy={cy} r={6.4} />

        {/* Readouts placed cleanly opposite batter */}
        <g>
          <text x={tx} y={20} textAnchor={ta} fontSize={10} fontWeight={800} letterSpacing="0.06em" fill={C.mute}>
            CATCHER VIEW (BEHIND) · SWING TILT
          </text>
          <text x={tx} y={40} textAnchor={ta} fontSize={18} fontWeight={800} fill={ACCENT_TEXT}>
            {me.tilt != null ? `${me.tilt.toFixed(1)}°` : '–'}
            <tspan fontSize={11.5} fontWeight={600} fill={C.body}> {meLabel}</tspan>
          </text>
          {refData?.tilt != null && (
            <text x={tx} y={56} textAnchor={ta} fontSize={11.5} fontWeight={700} fill={isComp ? refColor : C.mute}>
              {refData.tilt.toFixed(1)}° {refLabel}
            </text>
          )}
          <text x={tx} y={groundY - 12} textAnchor={ta} fontSize={10.5} fontWeight={700} fill={C.mute}>
            Bats {isL ? 'Left' : 'Right'}
          </text>
        </g>
      </svg>
      <figcaption style={{ fontSize: 11.5, color: C.body, lineHeight: 1.45 }}>
        <strong style={{ color: C.ink }}>Swing tilt ({me.tilt != null ? `${me.tilt.toFixed(1)}°` : '–'}):</strong> steepness of the bat plane across home plate from hands down to barrel (0° = flat swing; higher = steeper downward drop).
      </figcaption>
    </figure>
  )
}

export default function SwingPathFigure({
  me,
  refData = null,
  bats = 'R',
  meLabel = 'Him',
  refLabel = 'MLB avg',
  refColor = C.stone,
  layout = 'toggle',
}: {
  me: SwingFigureData
  refData?: SwingFigureData | null
  bats?: 'L' | 'R'
  meLabel?: string
  refLabel?: string
  refColor?: string
  layout?: 'toggle' | 'dual'
}) {
  const [view, setView] = useState<'side' | 'catcher'>('side')

  return (
    <div style={{ fontFamily: SANS, display: 'grid', gap: 10 }}>
      {layout === 'toggle' ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="ov-seg" role="group" aria-label="Swing camera view">
            <button type="button" aria-pressed={view === 'side'} onClick={() => setView('side')}>
              Side view (Attack)
            </button>
            <button type="button" aria-pressed={view === 'catcher'} onClick={() => setView('catcher')}>
              Catcher view (Tilt)
            </button>
          </div>
          <div style={{ display: 'flex', gap: 10, fontSize: 11, fontWeight: 600, color: C.body }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 10, height: 3, background: ACCENT, display: 'inline-block' }} />
              {meLabel}
            </span>
            {refData && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 10, height: 3, background: refColor, display: 'inline-block' }} />
                {refLabel}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div style={{ padding: '8px 12px', borderRadius: 6, border: '1px solid rgba(29,78,216,0.16)', background: ACCENT_SOFT, fontSize: 12, color: C.body, lineHeight: 1.45 }}>
          <strong style={{ color: ACCENT_TEXT }}>Why these two angles are different:</strong>{' '}
          Left (Side view) measures <b>Attack Angle</b> ({me.attack != null ? `${me.attack.toFixed(1)}°` : '–'}), the slight upward travel of the barrel toward the pitcher. Right (Catcher view) measures <b>Swing Tilt</b> ({me.tilt != null ? `${me.tilt.toFixed(1)}°` : '–'}), the steeper side-to-side slant from his hands down to the barrel across home plate.
        </div>
      )}

      {layout === 'dual' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
          <SideAttackSvg me={me} refData={refData} meLabel={meLabel} refLabel={refLabel} refColor={refColor} />
          <CatcherTiltSvg me={me} refData={refData} bats={bats} meLabel={meLabel} refLabel={refLabel} refColor={refColor} />
        </div>
      ) : view === 'side' ? (
        <SideAttackSvg me={me} refData={refData} meLabel={meLabel} refLabel={refLabel} refColor={refColor} />
      ) : (
        <CatcherTiltSvg me={me} refData={refData} bats={bats} meLabel={meLabel} refLabel={refLabel} refColor={refColor} />
      )}
    </div>
  )
}
