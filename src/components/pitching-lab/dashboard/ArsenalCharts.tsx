// src/components/pitching-lab/dashboard/ArsenalCharts.tsx
//
// Charts shared by the Arsenal dashboard and its 9:16 story card (plain SVG, sized by props, no hooks, so html-to-image captures them as drawn).
//   HeatMap       5 x 5 location grid, catcher's view. Location: one orange ramp (more = darker). Rates: orange = better for him than his
//                 own average on this pitch, blue = worse, grey = too few to read (shown, never hidden). Every cell carries its sample.
//   ReleaseFigure catcher's-view drawing of a pitcher scaled to his real release point and arm angle, with an arm to each pitch's average
//                 release spot and a faint cloud of single releases. The figure is a drawing, not his body: only the hand, the arm's angle
//                 and the spots are measured.
//   ThermalMap    the same area as a smooth thermal-camera surface (George, 2026-12-08: "a FLIR camera like heatmap"): a blue → red
//                 ramp built only from palette tokens; empty where the sample is too thin. Taps read the grid cell beneath.
//   MixBar        one stacked bar of a pitch mix.

import { C } from '@/components/team/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { PITCHER_TRACE } from './pitcherTrace'
import { GRID, HEAT, type HeatGrid, type Mix, type ReleaseSpot, type ThermalField } from '@/lib/pitching-lab/arsenal'

const f3 = (x: number) => x.toFixed(3).replace(/^0/, '')
export const fmtHeat = (g: HeatGrid, v: number | null) => (v == null ? '–' : HEAT[g.metric].unit === 'pct' ? `${Math.round(v * 100)}%` : f3(v))
// How far from his own average a rate has to be to reach full colour.
const SCALE: Record<string, number> = { whiff: 0.2, avg: 0.12, woba: 0.15, xwoba: 0.15 }

export function heatTone(g: HeatGrid, v: number | null, den: number): { fill: string; op: number; ink: string; thin: boolean } {
  const m = HEAT[g.metric]
  if (v == null || (g.metric !== 'loc' && den < m.min)) return { fill: C.sand, op: 1, ink: C.faint, thin: true }
  if (g.metric === 'loc') {
    const max = Math.max(...g.cells.map(c => c.value ?? 0)) || 1
    const op = 0.06 + 0.84 * (v / max)
    return { fill: C.orange, op, ink: op > 0.7 ? C.card : C.ink, thin: false }
  }
  const d = (v - (g.overall.value ?? v)) / SCALE[g.metric]
  const good = m.higherGood ? d > 0 : d < 0
  const op = 0.08 + 0.72 * Math.min(1, Math.abs(d))
  return { fill: good ? C.orange : C.blue, op, ink: op > 0.62 ? C.card : C.ink, thin: false }
}

export function HeatMap({ g, cell = 44, title, showN = true }: { g: HeatGrid; cell?: number; title?: string; showN?: boolean }) {
  const pad = Math.round(cell * 0.12), w = cell * 5 + pad * 2, plateH = cell * 0.7, h = cell * 5 + pad * 2 + plateH
  const m = HEAT[g.metric]
  const fs = Math.max(10, Math.round(cell * 0.27)), fsN = Math.max(8, Math.round(cell * 0.2))
  const zx = pad + cell, zy = pad + cell
  const plW = (17 / 12) / GRID.cw * cell, cx = pad + cell * 2.5
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ maxWidth: w, display: 'block' }} role="img" aria-label={`${title ?? m.label}: 5 by 5 grid, catcher's view`}>
      {g.cells.map(c => {
        const t = heatTone(g, c.value, c.den)
        const x = pad + c.col * cell, y = pad + (4 - c.row) * cell
        const vs = g.metric === 'loc' ? '' : g.overall.value != null && c.value != null && !t.thin ? `\n${fmtHeat(g, g.overall.value)} on this pitch overall` : ''
        const tip = `${m.short}: ${fmtHeat(g, c.value)}\n${g.metric === 'loc' ? `${c.num} pitches` : `${Math.round(c.den)} ${m.den}`}${t.thin ? ` (fewer than ${m.min}: too few to read)` : ''}${vs}`
        return (
          <g key={`${c.col}:${c.row}`} data-tip={tip}>
            <rect x={x + 1} y={y + 1} width={cell - 2} height={cell - 2} rx={3} fill={C.card} />
            <rect x={x + 1} y={y + 1} width={cell - 2} height={cell - 2} rx={3} fill={t.fill} fillOpacity={t.op} />
            <text x={x + cell / 2} y={y + cell / 2 + (showN ? -1 : fs / 3)} textAnchor="middle" fontSize={fs} fontWeight={800} fill={t.ink}>{(c.den === 0 && g.metric !== 'loc') || t.thin ? '' : fmtHeat(g, c.value)}</text>
            {showN && c.den > 0 && <text x={x + cell / 2} y={t.thin ? y + cell / 2 + fsN / 3 : y + cell / 2 + fsN + 2} textAnchor="middle" fontSize={fsN} fill={t.ink} fillOpacity={0.75}>{g.metric === 'loc' ? c.num : Math.round(c.den)}</text>}
          </g>
        )
      })}
      <rect x={zx} y={zy} width={cell * 3} height={cell * 3} fill="none" stroke={C.ink} strokeWidth={2} rx={2} pointerEvents="none" />
      <polygon points={`${cx - plW / 2},${h - plateH + pad} ${cx + plW / 2},${h - plateH + pad} ${cx + plW / 2},${h - plateH * 0.55} ${cx},${h - 2} ${cx - plW / 2},${h - plateH * 0.55}`} fill={C.card} stroke={C.stone} strokeWidth={1.5} />
    </svg>
  )
}

// Thermal ramp, cold blue → hot red (George, 2026-12-08: "blue and reds"), from palette tokens only.
export const THERMAL = [C.blueText, C.blue, C.blueTint, C.orange, C.bad, C.badText]
function thermalAt(t: number): string {
  const u = Math.max(0, Math.min(1, t)) * (THERMAL.length - 1), i = Math.min(THERMAL.length - 2, Math.floor(u)), f = u - i
  return `color-mix(in srgb, ${THERMAL[i + 1]} ${Math.round(f * 100)}%, ${THERMAL[i]})`
}

export function ThermalMap({ f, g, cell = 44, title }: { f: ThermalField; g: HeatGrid; cell?: number; title?: string }) {
  const pad = Math.round(cell * 0.12), side = cell * 5, w = side + pad * 2, plateH = cell * 0.7, h = side + pad * 2 + plateH
  const m = HEAT[f.metric], px = side / f.n
  const fid = `th-${f.metric}-${cell}-${f.n}`
  const plW = (17 / 12) / GRID.cw * cell, cx = pad + cell * 2.5
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ maxWidth: w, display: 'block' }} role="img" aria-label={`${title ?? m.label}: thermal map, catcher's view`}>
      <defs>
        <filter id={fid} x="0" y="0" width="100%" height="100%"><feGaussianBlur stdDeviation={px * 0.6} /></filter>
        <clipPath id={`${fid}-c`}><rect x={pad} y={pad} width={side} height={side} rx={4} /></clipPath>
      </defs>
      <rect x={pad} y={pad} width={side} height={side} rx={4} fill={C.sand} />
      <g clipPath={`url(#${fid}-c)`}><g filter={`url(#${fid})`}>
        {f.values.map((v, i) => {
          if (v == null) return null
          const c = i % f.n, r = Math.floor(i / f.n)
          return <rect key={i} x={pad + c * px - 0.3} y={pad + (f.n - 1 - r) * px - 0.3} width={px + 0.6} height={px + 0.6} fill={thermalAt((v - f.lo) / (f.hi - f.lo))} />
        })}
      </g></g>
      {/* taps and hovers read the grid cell underneath, with its sample */}
      {g.cells.map(c => {
        const thin = c.value == null || (g.metric !== 'loc' && c.den < m.min)
        const tip = `${m.short}: ${fmtHeat(g, c.value)}\n${g.metric === 'loc' ? `${c.num} pitches` : `${Math.round(c.den)} ${m.den}`}${thin ? ` (fewer than ${m.min}: too few to read)` : ''}`
        return <rect key={`${c.col}:${c.row}`} x={pad + c.col * cell} y={pad + (4 - c.row) * cell} width={cell} height={cell} fill="transparent" data-tip={tip} />
      })}
      <rect x={pad + cell} y={pad + cell} width={cell * 3} height={cell * 3} fill="none" stroke={C.ink} strokeOpacity={0.75} strokeWidth={1.5} strokeDasharray="5 3" rx={2} pointerEvents="none" />
      <polygon points={`${cx - plW / 2},${h - plateH + pad} ${cx + plW / 2},${h - plateH + pad} ${cx + plW / 2},${h - plateH * 0.55} ${cx},${h - 2} ${cx - plW / 2},${h - plateH * 0.55}`} fill={C.card} stroke={C.stone} strokeWidth={1.5} />
    </svg>
  )
}

/** Key for the thermal view: the blue → red ramp in five steps, and what hot means for each kind of map. */
export function ThermalKey({ rates }: { rates: boolean }) {
  const sw = (t: number) => <i key={t} style={{ display: 'inline-block', width: 14, height: 14, background: thermalAt(t), verticalAlign: -2 }} />
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 16px', fontSize: 11, color: C.mute }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>Cold <span style={{ display: 'inline-flex', borderRadius: 3, overflow: 'hidden', border: `1px solid ${C.line}` }}>{[0, 0.25, 0.5, 0.75, 1].map(sw)}</span> Hot</span>
      <span>Location: hotter = more of his pitches there</span>
      {rates && <span>Rates: hotter = a higher number (for AVG and wOBA, higher is worse for him)</span>}
      {rates && <span>{<i style={{ display: 'inline-block', width: 14, height: 14, borderRadius: 3, background: C.sand, border: `1px solid ${C.line}`, verticalAlign: -2, marginRight: 4 }} />}Blank: too few to read</span>}
      <span>Each map uses its own scale. Dashed box = a typical strike zone. Catcher’s view.</span>
    </div>
  )
}

/** The colour key under a set of heatmaps: states what the colours mean beside them. */
export function HeatKey({ rates }: { rates: boolean }) {
  const sw = (fill: string, op: number) => <i style={{ display: 'inline-block', width: 14, height: 14, borderRadius: 3, background: `color-mix(in srgb, ${fill} ${Math.round(op * 100)}%, ${C.card})`, border: `1px solid ${C.line}`, verticalAlign: -2, marginRight: 4 }} />
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', fontSize: 11, color: C.mute }}>
      <span>{sw(C.orange, 0.15)}{sw(C.orange, 0.5)}{sw(C.orange, 0.9)}Location: darker = more of his pitches there</span>
      {rates && <span>{sw(C.orange, 0.6)}Better for him than his average on this pitch</span>}
      {rates && <span>{sw(C.blue, 0.6)}Worse for him</span>}
      {rates && <span>{sw(C.sand, 1)}Too few to read (sample shown)</span>}
      <span>Box = a typical strike zone. Catcher’s view.</span>
    </div>
  )
}

/* ------------------------------------------------------------------ release point, catcher's view */
type Pt = { x: number; z: number }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

const FIG_FILL = '#F3EEE6'
const FOOT_Z = 0.95                                         // the rubber line, ft

/**
 * Where the traced pitcher stands. The throwing shoulder is worked back from the data: one arm length (2.1 ft) back from his average
 * release on the main pitch along arm_angle (0° sidearm, 90° over the top). The traced figure is scaled so its shoulder sits that high
 * over the rubber (clamped to a 2.8 to 5 ft shoulder over the rubber, so a submariner's figure still stands on the mound) and slid sideways so its
 * shoulder sits at that x. Its arm beams then run from that shoulder to each pitch's release.
 */
export function figurePlacement(hand: Pt, armDeg: number, throws: 'L' | 'R') {
  // Pitcher's view (from behind the mound): RHP hand is on the right (+x), shoulder sits left of hand (-1);
  // LHP hand is on the left (-x), shoulder sits right of hand (+1).
  const g = throws === 'R' ? -1 : 1
  const a = (armDeg * Math.PI) / 180
  const S = { x: hand.x + g * 2.1 * Math.cos(a), z: hand.z - 2.1 * Math.sin(a) }
  const span = PITCHER_TRACE.FOOT.y - PITCHER_TRACE.SHOULDER.y
  const f = clamp(S.z - FOOT_Z, 2.8, 5) / span           // ft per traced pixel
  return { g, f, S: { x: S.x, z: FOOT_Z + span * f } }
}

export function ReleaseFigure({ spots, throws, sel, width = 360, label = true, names, onHover }: { spots: ReleaseSpot[]; throws: 'L' | 'R'; sel: string | null; width?: number; label?: boolean; names?: Record<string, string>; onHover?: (code: string | null) => void }) {
  if (!spots.length) return null
  const X0 = -4.5, X1 = 4.5, Z1 = 8, mL = 28, mB = 24, mT = 6
  const k = (width - mL - 6) / (X1 - X0), plotH = Z1 * k, height = plotH + mB + mT
  // Flip catcher's-view release_pos_x to pitcher's view (from behind the mound): RHP throws on the right (+), LHP on the left (-).
  const vx = (catcherX: number) => -catcherX
  const px = (viewX: number) => mL + (viewX - X0) * k, pz = (z: number) => mT + (Z1 - z) * k
  const P = spots.find(q => q.code === sel) ?? spots[0]   // the arm is drawn for the pitch being looked at
  // Guard against stale/null throws metadata: in catcher's view, release_pos_x > +0.4 ft is LHP and < -0.4 ft is RHP.
  const effThrows: 'L' | 'R' = Math.abs(P.x) >= 0.4 ? (P.x > 0 ? 'L' : 'R') : throws
  const side = effThrows === 'R' ? 1 : -1
  const armDeg = P.arm ?? 45
  const { g, f, S } = figurePlacement({ x: vx(P.x), z: P.z }, armDeg, effThrows)
  const uid = `rf-${P.code}-${width}-${Math.round(P.x * 100)}`
  // PITCHER_TRACE is traced from behind a right-hander (armOnRight: true): un-mirrored (+1) for RHP, mirrored (-1) for LHP.
  const fig = `translate(${px(S.x).toFixed(2)} ${pz(S.z).toFixed(2)}) scale(${((PITCHER_TRACE.armOnRight ? -g : g) * f * k).toFixed(4)} ${(f * k).toFixed(4)}) translate(${-PITCHER_TRACE.SHOULDER.x} ${-PITCHER_TRACE.SHOULDER.y})`

  // Arm beams: one translucent beam from the shoulder to each pitch's average release.
  const ballR = Math.max(6, 0.17 * k)
  const jointR = Math.max(5, 0.22 * k)
  const sx = px(S.x), sy = pz(S.z)
  const beam = (q: ReleaseSpot) => {
    const bx = px(vx(q.x)), by = pz(q.z)
    const L = Math.hypot(bx - sx, by - sy) || 1, nx = -(by - sy) / L, ny = (bx - sx) / L
    const r1 = jointR * 0.8, r2 = ballR * 0.85
    return `${sx + nx * r1},${sy + ny * r1} ${bx + nx * r2},${by + ny * r2} ${bx - nx * r2},${by - ny * r2} ${sx - nx * r1},${sy - ny * r1}`
  }

  // Arm-slot label: along the dashed shoulder → hand line, on its outer side, reading left to right, its hand end short of the dots.
  const short = (names?.[P.code] ?? P.code).split(' ')[0]
  const slot = `${Math.round(armDeg)}° arm slot · ${short}`
  const hx = px(vx(P.x)), hy = pz(P.z)
  let ang = (Math.atan2(hy - sy, hx - sx) * 180) / Math.PI
  if (ang > 90) ang -= 180; else if (ang < -90) ang += 180
  const ll = Math.hypot(hx - sx, hy - sy) || 1
  let ox = -(hy - sy) / ll, oy = (hx - sx) / ll
  if (oy > 0) { ox = -ox; oy = -oy }
  const tw = slot.length * 5.4, dx = (hx - sx) / ll, dy = (hy - sy) / ll
  const back = Math.max(ll / 2, ballR + 6 + tw / 2)
  const lx = hx - dx * back + ox * (ballR + 4), ly = hy - dy * back + oy * (ballR + 4)

  const order = [...spots].sort((p, q) => (p.code === sel ? 1 : 0) - (q.code === sel ? 1 : 0))
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" style={{ maxWidth: width, display: 'block' }} onMouseLeave={() => onHover?.(null)} role="img" aria-label={`Release points from the catcher's view: ${spots.map(s => `${s.code} ${s.z.toFixed(1)} ft high`).join(', ')}`}>
      {[0, 2, 4, 6, 8].map(z => <g key={z}><line x1={mL} x2={width - 6} y1={pz(z)} y2={pz(z)} stroke={C.line} />{label && <text x={mL - 6} y={pz(z) + 3} fontSize={10} fill={C.mute} textAnchor="end">{z}</text>}</g>)}
      {label && <text x={mL + 4} y={pz(8) + 12} fontSize={9} fill={C.faint}>ft high</text>}
      <defs>
        <clipPath id={`${uid}-plot`}><rect x={mL} y={mT} width={width - 6 - mL} height={plotH} /></clipPath>
      </defs>
      {/* mound and rubber, catcher's view */}
      <path d={`M${px(X0)},${pz(0)} Q${px(-2.6)},${pz(0.85)} ${px(0)},${pz(0.85)} Q${px(2.6)},${pz(0.85)} ${px(X1)},${pz(0)} Z`} fill={C.sand} stroke={C.lineStrong} />
      <rect x={px(-1)} y={pz(FOOT_Z)} width={2 * k} height={0.12 * k + 2} fill={C.card} stroke={C.stone} />
      <g aria-hidden pointerEvents="none" clipPath={`url(#${uid}-plot)`}>
        {/* the drawn pitcher: lit from his arm side, the glove side in shadow with a brushed edge; thin interior lines; one ink outline */}
        <g transform={fig}>
          <path d={PITCHER_TRACE.body} fill={FIG_FILL} />
          <path d={PITCHER_TRACE.shadow} fill={C.stone} fillOpacity={0.42} />
          <path d={PITCHER_TRACE.limbs} fill="none" stroke={C.body} strokeOpacity={0.5} strokeWidth={1} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path d={PITCHER_TRACE.body} fill="none" stroke={C.body} strokeOpacity={0.8} strokeWidth={1.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </g>
        {/* arm beams, then the shoulder joint over their roots */}
        {order.map(q => <polygon key={`beam${q.code}`} points={beam(q)} fill={FIG_FILL} fillOpacity={sel && sel !== q.code ? 0.5 : 0.85} stroke={C.body} strokeOpacity={sel && sel !== q.code ? 0.25 : 0.7} strokeWidth={1.2} strokeLinejoin="round" />)}
        <circle cx={sx} cy={sy} r={jointR} fill={FIG_FILL} stroke={C.body} strokeOpacity={0.8} strokeWidth={1.6} />
        <line x1={sx} y1={sy} x2={hx} y2={hy} stroke={C.ink} strokeWidth={1.2} strokeDasharray="4 3" strokeLinecap="round" />
        <text x={lx} y={ly} transform={`rotate(${ang.toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)})`} fontSize={10} fontWeight={700} fill={C.ink} textAnchor="middle" dominantBaseline="middle" paintOrder="stroke" stroke={C.card} strokeWidth={4} strokeLinejoin="round">{slot}</text>
      </g>
      {/* single releases, faint */}
      {order.map(s => <g key={`c${s.code}`} opacity={sel && sel !== s.code ? 0.15 : 0.35}>{s.pts.map((q, i) => <circle key={i} cx={px(vx(q[0]))} cy={pz(q[1])} r={1.6} fill={pitchColor(s.code)} />)}</g>)}
      {order.map(s => {
        const on = sel === s.code, dim = sel && !on
        return (
          <circle key={`b${s.code}`} cx={px(vx(s.x))} cy={pz(s.z)} r={on ? ballR * 1.25 : ballR} fill={pitchColor(s.code)} stroke={on ? C.ink : C.card} strokeWidth={2} opacity={dim ? 0.45 : 1} onMouseEnter={() => onHover?.(s.code)} onClick={() => onHover?.(s.code)}
            data-tip={`${names?.[s.code] ?? s.code} · ${s.n} pitches\nRelease ${s.z.toFixed(2)} ft high, ${Math.abs(s.x).toFixed(2)} ft ${s.x * side < 0 ? 'to his arm side' : 'across'}\nArm angle ${s.arm?.toFixed(0) ?? '–'}° · extension ${s.ext?.toFixed(1) ?? '–'} ft`} />
        )
      })}
      {label && <><text x={mL} y={height - 6} fontSize={10} fill={C.faint}>← 1B side</text><text x={width - 6} y={height - 6} fontSize={10} fill={C.faint} textAnchor="end">3B side →</text></>}
    </svg>
  )
}

/* ------------------------------------------------------------------ one stacked mix bar */
export function MixBar({ mix, order, sel, h = 10 }: { mix: Mix; order: string[]; sel: string | null; h?: number }) {
  return (
    <div style={{ display: 'flex', gap: 2, height: h }}>
      {order.filter(c => mix.by[c]).map(c => (
        <span key={c} style={{ flexGrow: mix.by[c], flexBasis: 0, minWidth: 2, borderRadius: 2, background: pitchColor(c), opacity: sel && sel !== c ? 0.25 : 1 }} />
      ))}
    </div>
  )
}

