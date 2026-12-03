// src/components/mlb-hub/PitchShapeSnippet.tsx
//
// The hero's lead card: a small copy of the Pitch Shape Lab's league map, to draw people in. For one pitch type and hand, colour is the league's whiffs per swing at each movement (blue = few swings missed,
// red = many; the lab's own scale from heatGrid.ts), smooth and transparent where the league has too few swings. The box is the average pitch of that type, the orange dots are a few pitchers' averages with
// the featured pitcher's the large one. Same axes as the lab: sideways movement across (arm side to the right, left-handers flipped to match), induced vertical break up. Same card shape as the other lab previews.
// Everything comes from HubSnapshot.featured.shapeSpotlight (stored pitch_shape rows). Server component: SVG and one small PNG, no scripts. No spotlight in the snapshot: renders nothing.
// It states what he threw and what hitters did against it, never a prediction.
import Link from 'next/link'
import { Headshot } from '@/components/front-office/pitching/Avatar'
import { HEAT_GRADIENT_CSS, HEAT_HI, HEAT_LO, heatRgb } from '@/components/pitch-shape/heatGrid'
import { playerPath } from '@/lib/player-slug'
import { RUST } from './style'
import type { HubShapeSpotlight } from '@/lib/mlb-hub/types'

const VB_W = 360, VB_H = 340, PX = 38, PY = 8, PS = 312      // the plot is PS pixels square inside the viewBox, with room on the left and bottom for the tick numbers
const INK = '#1A1A1A', MUTE = '#8a8275'
const halo: React.CSSProperties = { paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3, strokeLinejoin: 'round', fill: INK, fontWeight: 800 }

export default function PitchShapeSnippet({ spotlight }: { spotlight: HubShapeSpotlight | null }) {
  if (!spotlight) return null
  const s = spotlight, m = s.map, name = s.pitchName.toLowerCase()
  const px = PS / m.span                                                  // pixels per inch
  const X = (hb: number) => PX + (hb - m.hb0) * px, Y = (ivb: number) => PY + PS - (ivb - m.ivb0) * px
  const ticks = (lo: number) => { const out: number[] = []; for (let v = Math.ceil(lo / 5) * 5; v <= lo + m.span; v += 5) out.push(v); return out }
  // labels are placed greedily (his name first, then the average, then the others) and skipped when they would land on one already placed, so the map never turns into a pile of overlapping words
  const placed: { x0: number; x1: number; y0: number; y1: number }[] = []
  const label = (x: number, y: number, t: string, size: number, key: string) => {
    const w = t.length * size * 0.58, left = x > PX + PS - w - 18, x0 = left ? x - 10 - w : x + 10, box = { x0, x1: x0 + w, y0: y - size, y1: y + 3 }
    if (placed.some(p => box.x0 < p.x1 && box.x1 > p.x0 && box.y0 < p.y1 && box.y1 > p.y0)) return null
    placed.push(box)
    return <text key={key} x={left ? x - 10 : x + 10} y={y + 4} textAnchor={left ? 'end' : 'start'} fontSize={size} style={halo}>{t}</text>
  }
  const hisLabel = label(X(s.hb), Y(s.ivb) - 1, s.name.split(' ').slice(-1)[0], 17, 'me')
  const avgLabel = label(X(s.leagueAvg.hb + 1), Y(s.leagueAvg.ivb + 1) - 8, `Average ${name}`, 14, 'avg')
  const otherLabels = s.others.map(o => label(X(o.hb), Y(o.ivb), o.name, 13.5, o.name))
  const href = `/mlb/lab/pitch-shape?pitcher=${s.pitcherId}`
  // the one league comparison to state: whichever of speed and ride he is further up the league on (both are facts; the larger is the more telling)
  const edge = s.veloPctile != null && s.veloPctile >= (s.ridePctile ?? -1) ? { text: 'Faster than', pct: s.veloPctile } : s.ridePctile != null ? { text: 'More ride than', pct: s.ridePctile } : null
  const miss = s.swings > 0 ? Math.round((100 * s.whiffs) / s.swings) : null
  return (
    <section aria-label="Pitch Shape Lab preview" style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, overflow: 'hidden', minWidth: 0 }}>
      <div aria-hidden="true" style={{ height: 5, background: '#FF5722' }} />
      <div style={{ padding: '12px 16px 14px', display: 'grid', gap: 8 }}>
        <div>
          <p style={{ margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722' }}>{s.season} · Pitch Shape Lab</p>
          <h3 style={{ margin: '2px 0 0', fontSize: 20, fontWeight: 800, letterSpacing: '-0.01em' }}><Link href={href} style={{ color: INK, textDecoration: 'none' }}>Where his {name} sits on the map</Link></h3>
        </div>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: '#5b5347' }}>A pitch&apos;s speed, ride and run decide how often hitters miss it. Dial in any shape in the lab and see what pitches like it have done. Colour here: blue is few swings missed, red is many.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 18px', alignItems: 'stretch' }}>
          <div style={{ flex: '0 0 250px', maxWidth: '100%', minWidth: 0 }}>
            <svg viewBox={`0 0 ${VB_W} ${VB_H}`} width="100%" role="img" aria-label={`League whiffs per swing for the ${name} by movement, with ${s.name}'s average marked: sideways movement across, induced vertical break up`} style={{ display: 'block' }}>
              <rect x={PX} y={PY} width={PS} height={PS} fill="#F1EEE6" rx={3} />
              <image href={m.src} x={PX} y={PY} width={PS} height={PS} preserveAspectRatio="none" />
              {m.hb0 < 0 && m.hb0 + m.span > 0 && <line x1={X(0)} x2={X(0)} y1={PY} y2={PY + PS} stroke={INK} strokeOpacity={0.45} strokeDasharray="4 3" />}
              {ticks(m.ivb0).map(v => <text key={`y${v}`} x={PX - 6} y={Y(v) + 4} textAnchor="end" fontSize="12" fill={INK}>{v}</text>)}
              {ticks(m.hb0).map(v => <text key={`x${v}`} x={X(v)} y={PY + PS + 17} textAnchor="middle" fontSize="12" fill={INK}>{v > 0 ? `+${v}` : v}</text>)}
              <rect x={X(s.leagueAvg.hb - 1)} y={Y(s.leagueAvg.ivb + 1)} width={2 * px} height={2 * px} fill="none" stroke={INK} strokeWidth={2.4} />
              {s.others.map(o => <circle key={o.name} cx={X(o.hb)} cy={Y(o.ivb)} r={5} fill="#FF5722" stroke={INK} strokeWidth={1.6} />)}
              <circle cx={X(s.hb)} cy={Y(s.ivb)} r={8} fill="#FF5722" stroke={INK} strokeWidth={2.2} />
              {hisLabel}{avgLabel}{otherLabels}
            </svg>
            <div aria-hidden="true" style={{ height: 6, marginTop: 4, borderRadius: 3, background: HEAT_GRADIENT_CSS }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: MUTE, marginTop: 2 }}><span>{Math.round(HEAT_LO * 100)}% or less</span><span>whiffs per swing</span><span>{Math.round(HEAT_HI * 100)}% or more</span></div>
          </div>
          <div style={{ flex: '1 1 180px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Link href={playerPath(s.pitcherId, s.name)} style={{ display: 'flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none', minWidth: 0 }}>
              <Headshot id={s.pitcherId} size={44} />
              <span style={{ minWidth: 0 }}><span style={{ display: 'block', fontWeight: 800, fontSize: 15 }}>{s.name}</span><span style={{ display: 'block', fontSize: 12.5, color: MUTE }}>{s.team}</span></span>
            </Link>
            <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 0.95, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>{s.velo.toFixed(1)}<span style={{ fontSize: 16, letterSpacing: 0 }}> mph</span></div>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 700, lineHeight: 1.3 }}>{s.pitchName}: {s.ivb.toFixed(1)} in of ride, {Math.abs(s.hb).toFixed(1)} in of run.</p>
            {edge && <p style={{ margin: 0, fontSize: 12.5, color: MUTE }}>{edge.text} {edge.pct}% of {s.nLeague} pitchers who threw it 100+ times.</p>}
            <p style={{ margin: 0, fontSize: 12.5, color: MUTE, fontVariantNumeric: 'tabular-nums' }}>{s.n.toLocaleString('en-US')} pitches{miss != null ? `; hitters missed ${miss}% of ${s.swings.toLocaleString('en-US')} swings` : ''}</p>
            <Link href={href} style={{ marginTop: 'auto', whiteSpace: 'nowrap', fontWeight: 800, fontSize: 14, color: INK, textDecoration: 'underline', textUnderlineOffset: 3 }}>Open the lab <span style={{ color: RUST }}>→</span></Link>
          </div>
        </div>
      </div>
    </section>
  )
}
