// src/components/similar-pitchers/TradeGraphics.tsx
//
// The pictures on the trade-reaction card. Each is a small SVG drawn from plain data (no hooks) so the page and the PNG use the same code, and each draws the thing it measures instead of plotting it as a dot:
//   ArmSlot      a pitcher seen from the catcher with his arm drawn at his arm angle, and a comp's arm dashed beside it
//   ReleaseView  the rubber seen from the catcher: where he lets go (first-base side right, third-base side left) and how high, against his comps
//   ReachView    the mound from the side: how far in front of the rubber he lets go (extension), with each comp's reach marked
//   BreakArrow   the pitch's movement as an arrow from where a spin-free pitch would be: rides up, runs toward the arm side, with the comp's arrow dashed
//   ZoneView     the strike zone with where the pitch averages, a shaded fill for the zone rate, and the comp's average beside it
//   PctBar       one measure as a bar from the 2nd to the 98th percentile of same-hand pitchers, the filled part running to his value, the median ticked, the comp's value ringed
// Colours: his marker is the house orange with an ink edge; a comp is a ring in its own colour. Describes pitches already thrown.

import { pitchColor } from '@/lib/lab/pitch-meta'
import { ENDS, SHORT } from '@/lib/similar-pitchers/grid'
import type { Dist, GridKey } from '@/lib/similar-pitchers/types'

const INK = '#1A1A1A', MUTE = '#5C5A55', PANEL = '#EDE8DC', ORANGE = '#FF5722'

export type Who = { label: string; color: string }

/**
 * The pitcher seen from behind the mound at release, drawn like an ink-and-wash sketch (one cool tone, washed shading, a fine outline), with the throwing arm as a black bar laid exactly along his arm angle,
 * a shaded quarter-circle behind it from the horizontal, and the comp's arm as a translucent blue bar. Seen from behind, a right-hander's arm is on the right (the third-base side) and a left-hander's on the left.
 */
export function ArmSlot({ hand, his, comp, w = 250, h = 200, scale = 1 }: { hand: string | null; his: { arm: number | null }; comp?: { arm: number | null; label: string; color: string } | null; w?: number; h?: number; scale?: number }) {
  if (his.arm == null) return <NoData w={w * scale} h={h * scale} text="Arm angle not tracked" />
  const d = hand === 'L' ? -1 : 1
  const cx = w / 2 - d * 22, top = 40, k = (h - 52) / 150    // the figure is 150 units tall, scaled to the box and moved off-centre away from the arm
  const LEAN = 9                                               // degrees the upper body leans away from the throwing arm at release
  // a smooth closed outline through the points (Catmull-Rom to Bezier), so the body reads as drawn, not built from boxes
  const smooth = (pts: [number, number][]) => {
    const q = pts.map(([a, b2]) => ({ x: cx + d * a * k, y: top + b2 * k })), n = q.length
    let dd = `M ${q[0].x},${q[0].y}`
    for (let i = 0; i < n; i++) {
      const p0 = q[(i - 1 + n) % n], p1 = q[i], p2 = q[(i + 1) % n], p3 = q[(i + 2) % n]
      dd += ` C ${p1.x + (p2.x - p0.x) / 6},${p1.y + (p2.y - p0.y) / 6} ${p2.x - (p3.x - p1.x) / 6},${p2.y - (p3.y - p1.y) / 6} ${p2.x},${p2.y}`
    }
    return dd + ' Z'
  }
  const WASH = '#CFE0DF', SHADE = '#A9C5C4', DEEP = '#8DB0AF', LINE = '#6F9091', LIGHT = '#E4EFEE'
  const hip = { x: cx, y: top + 80 * k }
  const lean = (px: number, py: number) => { const t = (-d * LEAN * Math.PI) / 180, x0 = cx + d * px * k - hip.x, y0 = top + py * k - hip.y; return { x: hip.x + x0 * Math.cos(t) - y0 * Math.sin(t), y: hip.y + x0 * Math.sin(t) + y0 * Math.cos(t) } }
  const S = lean(27, 40)                                      // throwing shoulder, after the lean
  const L = 58
  const rad = (deg: number) => (deg * Math.PI) / 180
  const end = (deg: number, len = L) => ({ x: S.x + d * len * Math.cos(rad(deg)), y: S.y - len * Math.sin(rad(deg)) })
  const a = end(his.arm)
  const R = 46
  const sweep = d === 1 ? 0 : 1
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w * scale} height={h * scale} role="img" aria-label={`Arm angle ${Math.round(his.arm)} degrees, seen from behind the mound`}>
      <rect width={w} height={h} rx={8} fill="#F7F7F5" />
      {/* the angle: a shaded quarter circle from the horizontal up to vertical, and the horizontal itself */}
      <path d={`M ${S.x} ${S.y} L ${S.x + d * R} ${S.y} A ${R} ${R} 0 0 ${sweep} ${S.x} ${S.y - R} Z`} fill="#E3E7E6" />
      <path d={`M ${S.x} ${S.y} L ${S.x + d * R} ${S.y} A ${R} ${R} 0 0 ${sweep} ${S.x + d * R * Math.cos(rad(his.arm))} ${S.y - R * Math.sin(rad(his.arm))} Z`} fill="#CFD6D5" />
      <line x1={S.x} x2={S.x + d * (R + 34)} y1={S.y} y2={S.y} stroke="#6E8C93" strokeWidth={1.8} />
      {/* ground shadow */}
      <ellipse cx={cx + d * 2 * k} cy={top + 149 * k} rx={30 * k} ry={3.5 * k} fill="#000" fillOpacity={0.07} />
      {/* back (drive) leg: bent at the knee, toe dragging behind */}
      <path d={smooth([[2, 88], [17, 90], [14, 106], [8, 120], [19, 133], [29, 142], [24, 148], [12, 140], [-1, 126], [-1, 106]])} fill={WASH} stroke={LINE} strokeWidth={1.1} />
      <path d={smooth([[5, 106], [12, 106], [6, 120], [16, 134], [10, 134], [2, 122]])} fill={SHADE} fillOpacity={0.7} />
      {/* front (stride) leg: planted, nearly straight */}
      <path d={smooth([[-18, 88], [-3, 91], [-11, 116], [-19, 139], [-15, 147], [-31, 148], [-30, 139], [-24, 116]])} fill={WASH} stroke={LINE} strokeWidth={1.1} />
      <path d={smooth([[-15, 98], [-9, 99], [-15, 122], [-22, 140], [-24, 128]])} fill={SHADE} fillOpacity={0.65} />
      <g transform={`rotate(${-d * LEAN} ${hip.x} ${hip.y})`}>
      {/* hips and seat of the pants */}
      <path d={smooth([[-19, 74], [17, 72], [19, 88], [12, 97], [-4, 98], [-18, 92]])} fill={WASH} stroke={LINE} strokeWidth={1.1} />
      <path d={smooth([[-16, 80], [-2, 79], [0, 92], [-14, 90]])} fill={SHADE} fillOpacity={0.55} />
      {/* back and shoulders (jersey), with washed folds */}
      <path d={smooth([[-24, 38], [-9, 33], [9, 33], [27, 37], [30, 47], [22, 62], [18, 76], [-17, 77], [-23, 62], [-28, 48]])} fill={WASH} stroke={LINE} strokeWidth={1.2} />
      <path d={smooth([[-20, 46], [-8, 43], [-6, 60], [-15, 72], [-21, 62]])} fill={SHADE} fillOpacity={0.6} />
      <path d={smooth([[6, 44], [20, 42], [22, 52], [12, 66], [5, 58]])} fill={DEEP} fillOpacity={0.35} />
      <path d={smooth([[-12, 64], [14, 63], [15, 70], [-12, 71]])} fill={LIGHT} fillOpacity={0.8} />
      {/* glove arm, folded in front: only the upper arm shows from behind */}
      <path d={smooth([[-26, 40], [-33, 50], [-34, 64], [-28, 68], [-24, 56]])} fill={WASH} stroke={LINE} strokeWidth={1.1} />
      <path d={smooth([[-30, 52], [-32, 62], [-28, 64], [-27, 55]])} fill={SHADE} fillOpacity={0.7} />
      {/* neck, head and the back of the cap */}
      <path d={smooth([[-5, 26], [5, 26], [6, 35], [-6, 35]])} fill={SHADE} stroke={LINE} strokeWidth={1} />
      <path d={smooth([[-11, 12], [-6, 4], [4, 3], [11, 10], [11, 21], [5, 28], [-6, 28], [-11, 21]])} fill={WASH} stroke={LINE} strokeWidth={1.1} />
      <path d={smooth([[-11, 13], [-7, 4], [4, 2], [12, 10], [11, 15], [0, 13]])} fill={DEEP} fillOpacity={0.55} />
      </g>
      {/* the comp's arm, translucent */}
      {comp?.arm != null && (() => { const c = end(comp.arm); return <g opacity={0.45}><line x1={S.x} y1={S.y} x2={c.x} y2={c.y} stroke={comp.color} strokeWidth={13} strokeLinecap="round" /><circle cx={c.x} cy={c.y} r={7} fill="#fff" stroke={comp.color} strokeWidth={3.5} /></g> })()}
      {/* his arm: the black bar along his arm angle, and the ball */}
      <line x1={S.x} y1={S.y} x2={a.x} y2={a.y} stroke="#111" strokeWidth={14} strokeLinecap="round" />
      <circle cx={a.x} cy={a.y} r={8} fill="#fff" stroke="#5FA35A" strokeWidth={4} />
      <circle cx={a.x} cy={a.y} r={2.4} fill="#C8102E" />
      <text x={his.arm < 32 ? S.x + d * (R + 6) : S.x + d * (R + 12) * Math.cos(rad(his.arm) / 2) + d * 4} y={his.arm < 32 ? S.y + 24 : S.y - (R + 12) * Math.sin(rad(his.arm) / 2) + 7} textAnchor="middle" fontSize={21} fontWeight={800} fill={INK} stroke="#F7F7F5" strokeWidth={4} paintOrder="stroke">{Math.round(his.arm)}°</text>
      {comp?.arm != null && <text x={d === 1 ? 10 : w - 10} y={h - 10} textAnchor={d === 1 ? 'start' : 'end'} fontSize={13} fontWeight={800} fill={comp.color}>{comp.label} {Math.round(comp.arm)}°</text>}
      <text x={d === 1 ? w - 10 : 10} y={h - 10} textAnchor={d === 1 ? 'end' : 'start'} fontSize={10.5} fontWeight={800} fill={MUTE} letterSpacing=".08em">FROM BEHIND</text>
    </svg>
  )
}

export function ReleaseView({ hand, his, comps, w = 330, h = 200, scale = 1 }: { hand: string | null; his: { relx: number | null; relz: number | null }; comps: { relx: number | null; relz: number | null; label: string; color: string }[]; w?: number; h?: number; scale?: number }) {
  if (his.relx == null || his.relz == null) return <NoData w={w * scale} h={h * scale} text="Release point not tracked at this level" />
  const pts = comps.filter(c => c.relx != null && c.relz != null) as { relx: number; relz: number; label: string; color: string }[]
  const xs = [his.relx, ...pts.map(p => p.relx)], zs = [his.relz, ...pts.map(p => p.relz)]
  const half = Math.max(2.4, ...xs.map(Math.abs)) + 0.5
  const z0 = Math.min(...zs) - 0.45, z1 = Math.max(...zs) + 0.45
  const X = (v: number) => 18 + ((v + half) / (2 * half)) * (w - 36), Y = (v: number) => 24 + (1 - (v - z0) / (z1 - z0)) * (h - 66)
  const ticks = [Math.ceil(z0), Math.ceil(z0) + 1, Math.ceil(z0) + 2].filter(t => t > z0 && t < z1)
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w * scale} height={h * scale} role="img" aria-label="Release point on the rubber, seen from the catcher">
      <rect width={w} height={h} rx={8} fill={PANEL} />
      {ticks.map(t => <g key={t}><line x1={18} x2={w - 18} y1={Y(t)} y2={Y(t)} stroke="#fff" strokeWidth={1.5} /><text x={22} y={Y(t) - 4} fontSize={11} fontWeight={800} fill={MUTE}>{t} ft up</text></g>)}
      <line x1={X(0)} x2={X(0)} y1={12} y2={h - 36} stroke="#fff" strokeWidth={2} strokeDasharray="5 4" />
      <rect x={X(-0.9)} y={h - 36} width={X(0.9) - X(-0.9)} height={9} rx={3} fill={INK} />
      <text x={20} y={h - 8} fontSize={12} fontWeight={800} fill={MUTE} letterSpacing=".05em">← THIRD-BASE SIDE</text>
      <text x={w - 20} y={h - 8} textAnchor="end" fontSize={12} fontWeight={800} fill={MUTE} letterSpacing=".05em">FIRST-BASE SIDE →</text>
      {pts.map(p => <g key={p.label}><line x1={X(his.relx!)} y1={Y(his.relz!)} x2={X(p.relx)} y2={Y(p.relz)} stroke={p.color} strokeWidth={2} strokeDasharray="4 3" /><circle cx={X(p.relx)} cy={Y(p.relz)} r={9} fill="none" stroke={p.color} strokeWidth={4} /></g>)}
      <line x1={X(0)} y1={h - 36} x2={X(his.relx)} y2={h - 36} stroke={ORANGE} strokeWidth={4} />
      <circle cx={X(his.relx)} cy={Y(his.relz)} r={12} fill={ORANGE} stroke={INK} strokeWidth={3} />
      <text x={X(his.relx) + (his.relx > 0 ? 10 : -10)} y={Y(his.relz) - 18} textAnchor={his.relx > 0 ? 'end' : 'start'} fontSize={13} fontWeight={800} fill={INK} stroke={PANEL} strokeWidth={4} paintOrder="stroke">{Math.abs(his.relx).toFixed(1)} ft {his.relx < 0 ? '3B' : '1B'}, {his.relz.toFixed(1)} ft up</text>
    </svg>
  )
}

export function ReachView({ his, comps, w = 330, h = 200, scale = 1 }: { his: { ext: number | null }; comps: { ext: number | null; label: string; color: string }[]; w?: number; h?: number; scale?: number }) {
  if (his.ext == null) return <NoData w={w * scale} h={h * scale} text="Extension not tracked at this level" />
  const vals = [his.ext, ...comps.map(c => c.ext).filter((x): x is number => x != null)]
  const max = Math.max(8, Math.ceil(Math.max(...vals) + 0.8))
  const X0 = 34, X1 = w - 24, gy = h - 44
  const X = (ft: number) => X0 + (ft / max) * (X1 - X0)
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w * scale} height={h * scale} role="img" aria-label="Extension: how far in front of the rubber he lets go">
      <rect width={w} height={h} rx={8} fill={PANEL} />
      <path d={`M 10 ${gy} L ${X0 - 6} ${gy - 12} L ${X(1.6)} ${gy - 12} L ${X(3.6)} ${gy} L ${w - 8} ${gy} L ${w - 8} ${h - 14} L 10 ${h - 14} Z`} fill="#fff" fillOpacity={0.7} />
      <rect x={X0 - 3} y={gy - 16} width={26} height={7} rx={2} fill={INK} />
      <text x={X0} y={h - 20} fontSize={12} fontWeight={800} fill={MUTE} letterSpacing=".05em">RUBBER</text>
      <text x={w - 14} y={h - 20} textAnchor="end" fontSize={12} fontWeight={800} fill={MUTE} letterSpacing=".05em">HOME →</text>
      {comps.filter(c => c.ext != null).map((c, i) => <g key={c.label}><line x1={X(c.ext!)} x2={X(c.ext!)} y1={gy - 98 + i * 6} y2={gy - 20} stroke={c.color} strokeWidth={3} strokeDasharray="5 4" /><circle cx={X(c.ext!)} cy={gy - 98 + i * 6} r={8} fill="none" stroke={c.color} strokeWidth={4} /></g>)}
      <line x1={X(0)} y1={gy - 50} x2={X(his.ext)} y2={gy - 50} stroke={ORANGE} strokeWidth={6} strokeLinecap="round" />
      <path d={`M ${X(his.ext)} ${gy - 50} l -11 -8 l 0 16 Z`} fill={ORANGE} />
      <line x1={X(his.ext)} x2={X(his.ext)} y1={gy - 66} y2={gy - 34} stroke={INK} strokeWidth={3} />
      <circle cx={X(his.ext)} cy={gy - 50} r={10} fill="#fff" stroke={INK} strokeWidth={3} />
      <text x={(X(0) + X(his.ext)) / 2} y={gy - 62} textAnchor="middle" fontSize={20} fontWeight={800} fill={INK} stroke={PANEL} strokeWidth={4} paintOrder="stroke">{his.ext.toFixed(1)} ft</text>
    </svg>
  )
}

/** the pitch's break as an arrow; ride is up, run to the right is toward the arm side (the same orientation as the movement map elsewhere) */
export function BreakArrow({ type, his, comp, w = 176, h = 176, scale = 1 }: { type: string; his: { hb: number | null; ivb: number | null }; comp?: { hb: number | null; ivb: number | null; label: string; color: string } | null; w?: number; h?: number; scale?: number }) {
  if (his.hb == null || his.ivb == null) return <NoData w={w * scale} h={h * scale} text="Movement not tracked" />
  const cx = w / 2, cy = h / 2
  const span = Math.max(14, Math.abs(his.hb) + 4, Math.abs(his.ivb) + 4, comp?.hb != null ? Math.abs(comp.hb) + 4 : 0, comp?.ivb != null ? Math.abs(comp.ivb) + 4 : 0)
  const k = (w / 2 - 14) / span
  const ex = cx + his.hb * k, ey = cy - his.ivb * k
  const ang = Math.atan2(ey - cy, ex - cx)
  const head = (x: number, y: number, a: number, c: string) => <path d={`M ${x} ${y} l ${-15 * Math.cos(a - 0.45)} ${-15 * Math.sin(a - 0.45)} l ${15 * (Math.cos(a - 0.45) - Math.cos(a + 0.45))} ${15 * (Math.sin(a - 0.45) - Math.sin(a + 0.45))} Z`} fill={c} />
  const col = pitchColor(type)
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w * scale} height={h * scale} role="img" aria-label="Movement: ride and run in inches">
      <rect width={w} height={h} rx={8} fill={PANEL} />
      <line x1={10} x2={w - 10} y1={cy} y2={cy} stroke="#fff" strokeWidth={2} /><line x1={cx} x2={cx} y1={10} y2={h - 10} stroke="#fff" strokeWidth={2} />
      <text x={10} y={h - 8} fontSize={11} fontWeight={800} fill={MUTE} letterSpacing=".06em">RIDE ↑</text>
      <text x={w - 8} y={h - 8} textAnchor="end" fontSize={11} fontWeight={800} fill={MUTE} letterSpacing=".06em">ARM SIDE →</text>
      <circle cx={cx} cy={cy} r={4} fill={MUTE} />
      {comp?.hb != null && comp.ivb != null && (() => { const x = cx + comp.hb * k, y = cy - comp.ivb * k; return <g><line x1={cx} y1={cy} x2={x} y2={y} stroke={comp.color} strokeWidth={4} strokeDasharray="6 5" /><circle cx={x} cy={y} r={9} fill="none" stroke={comp.color} strokeWidth={4} /></g> })()}
      <line x1={cx} y1={cy} x2={ex - 12 * Math.cos(ang)} y2={ey - 12 * Math.sin(ang)} stroke={col} strokeWidth={9} strokeLinecap="round" />
      {head(ex, ey, ang, col)}
      <circle cx={ex} cy={ey} r={4} fill={INK} />
      <text x={w - 8} y={18} textAnchor="end" fontSize={13} fontWeight={800} fill={INK}>{his.ivb >= 0 ? '+' : '−'}{Math.abs(his.ivb).toFixed(0)} up · {his.hb >= 0 ? '+' : '−'}{Math.abs(his.hb).toFixed(0)} out</text>
    </svg>
  )
}

/** the strike zone seen from the catcher with where the pitch averages and the share of them in the zone; px is positive toward first base */
export function ZoneView({ type, his, zone, comp, w = 150, h = 176, scale = 1 }: { type: string; his: { px: number | null; pz: number | null }; zone: number | null; comp?: { px: number | null; pz: number | null; label: string; color: string } | null; w?: number; h?: number; scale?: number }) {
  if (his.px == null || his.pz == null) return <NoData w={w * scale} h={h * scale} text="Location not tracked" />
  const X = (ft: number) => w / 2 + ft * (w / 3.2), Y = (ft: number) => h - 34 - (ft - 0.6) * ((h - 56) / 3.8)
  const zl = X(-0.708), zr = X(0.708), zt = Y(3.4), zb = Y(1.6)
  const col = pitchColor(type)
  const clampX = (v: number) => Math.max(-1.5, Math.min(1.5, v)), clampZ = (v: number) => Math.max(0.6, Math.min(4.4, v))
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w * scale} height={h * scale} role="img" aria-label="Where the pitch averages against the strike zone">
      <rect width={w} height={h} rx={8} fill={PANEL} />
      <rect x={zl} y={zt} width={zr - zl} height={zb - zt} fill="#fff" fillOpacity={0.75} stroke={INK} strokeWidth={2.5} />
      {[1, 2].map(i => <line key={`v${i}`} x1={zl + ((zr - zl) * i) / 3} x2={zl + ((zr - zl) * i) / 3} y1={zt} y2={zb} stroke="#D6D2C8" strokeWidth={1} />)}
      {[1, 2].map(i => <line key={`h${i}`} x1={zl} x2={zr} y1={zt + ((zb - zt) * i) / 3} y2={zt + ((zb - zt) * i) / 3} stroke="#D6D2C8" strokeWidth={1} />)}
      <path d={`M ${X(-0.708)} ${h - 22} L ${X(0.708)} ${h - 22} L ${X(0.708)} ${h - 15} L ${X(0)} ${h - 8} L ${X(-0.708)} ${h - 15} Z`} fill="#fff" stroke={INK} strokeWidth={1.5} />
      {comp?.px != null && comp.pz != null && <circle cx={X(clampX(comp.px))} cy={Y(clampZ(comp.pz))} r={11} fill="none" stroke={comp.color} strokeWidth={4} />}
      <circle cx={X(clampX(his.px))} cy={Y(clampZ(his.pz))} r={13} fill={col} stroke={INK} strokeWidth={3} />
      <text x={8} y={16} fontSize={11} fontWeight={800} fill={MUTE} letterSpacing=".06em">3B</text>
      <text x={w - 8} y={16} textAnchor="end" fontSize={11} fontWeight={800} fill={MUTE} letterSpacing=".06em">1B</text>
      {zone != null && <text x={w / 2} y={zb + (h - 22 - zb) / 2 + 4} textAnchor="middle" fontSize={13} fontWeight={800} fill={INK}>{Math.round(zone * 100)}% in the zone</text>}
    </svg>
  )
}

/** one measure on its league bar */
export function PctBar({ k, his, comp, dist, color = ORANGE, w = 108 }: { k: GridKey; his: number | null; comp: number | null; dist: Dist | undefined; color?: string; w?: number }) {
  if (his == null || !dist || dist.hi <= dist.lo) return <div style={{ width: w, height: 14, borderRadius: 7, background: '#E7E2D8' }} aria-label="no league range" />
  const pos = (v: number) => Math.max(0, Math.min(1, (v - dist.lo) / (dist.hi - dist.lo))) * (w - 14) + 7
  const hx = pos(his)
  return (
    <svg width={w} height={18} viewBox={`0 0 ${w} 18`} style={{ display: 'block' }} role="img" aria-label={`${SHORT[k](his)}, ${Math.round(dist.pct)}th percentile (${ENDS[k][0]} to ${ENDS[k][1]})`}>
      <rect x={0} y={5} width={w} height={8} rx={4} fill="#E7E2D8" />
      <rect x={0} y={5} width={hx} height={8} rx={4} fill={color} fillOpacity={0.35} />
      <line x1={pos(dist.med)} x2={pos(dist.med)} y1={2} y2={16} stroke={MUTE} strokeWidth={1.5} />
      {comp != null && <circle cx={pos(comp)} cy={9} r={6} fill="none" stroke={INK} strokeWidth={2.5} />}
      <circle cx={hx} cy={9} r={6.5} fill={color} stroke={INK} strokeWidth={2} />
    </svg>
  )
}

function NoData({ w, h, text }: { w: number; h: number; text: string }) {
  return <div style={{ width: w, height: h, borderRadius: 8, background: '#F1EEE6', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 14, boxSizing: 'border-box', fontSize: 14, fontWeight: 700, color: MUTE, lineHeight: 1.3 }}>{text}</div>
}
