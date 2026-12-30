'use client'

// src/components/lab-profile/LocationRelease.tsx
//
// Pro Release Studio: complete 2D side-on mound-to-plate profile + catcher's-view landing shift heatmap
// + explicit "deviation from his usual spot" breakdown across extension, release height, arm angle, and release side.

import { useState } from 'react'
import { C } from '@/components/team/ui'
import { ReleaseFigure } from '@/components/pitching-lab/dashboard/ArsenalCharts'
import { pitchColor } from '@/lib/mlb'
import type { LocationData } from '@/lib/lab-profile/location'
import { inZone, isSwing, isWhiff, share, type LocPitch } from './locationMath'
import { Heat, HeatKey, Seg, ShowMath, ZoneFrame, mean, one, spreadOf, zoneBounds } from './locationUi'

type Key = 'ext' | 'relz' | 'relx' | 'arm' | 'vra' | 'hra' | 'velo' | 'spin'
const READS: { key: Key; label: string; unit: string; d: number; explain: string }[] = [
  { key: 'ext', label: 'Extension', unit: ' ft', d: 2, explain: 'Longer extension releases closer to the plate, shortening hitter reaction time and altering vertical approach angle.' },
  { key: 'relz', label: 'Release height', unit: ' ft', d: 2, explain: 'Higher or lower release points shift vertical plane and often reflect posture or fatigue.' },
  { key: 'relx', label: 'Release side', unit: ' ft', d: 2, explain: 'Drifting horizontally across the rubber changes horizontal approach angle and glove/arm-side miss bias.' },
  { key: 'arm', label: 'Arm angle', unit: ' deg', d: 1, explain: 'Higher arm angles create steeper downhill plane; lower slots flatten ride and add sweep.' },
  { key: 'vra', label: 'Vertical release angle', unit: ' deg', d: 1, explain: 'Launch tilt out of the hand tracks directly with up/down command.' },
  { key: 'hra', label: 'Horizontal release angle', unit: ' deg', d: 1, explain: 'Horizontal launch vector out of the hand tracks directly with arm/glove-side command.' },
  { key: 'velo', label: 'Pitch speed', unit: ' mph', d: 1, explain: 'Throwing harder or taking velocity off changes gravity drop and timing.' },
  { key: 'spin', label: 'Spin rate', unit: ' rpm', d: 0, explain: 'Higher spin changes Magnus lift or break on the way to the zone.' },
]

const WINDOW = 0.2
const BLUE_DEEP = '#1D4ED8'

// Complete 2D side-on viewBox: X = distance from pitching rubber (0 -> 60.5 ft), Y = height above ground (0 -> 7.6 ft)
const SW = 640
const SH = 252
const PAD_L = 44
const PAD_R = 46
const PAD_T = 26
const PAD_B = 34
const MAX_Z = 7.6
const PLATE_DIST = 60.5

const sx = (distFt: number) => Math.round((PAD_L + (distFt / PLATE_DIST) * (SW - PAD_L - PAD_R)) * 10) / 10
const sy = (zFt: number) => Math.round((SH - PAD_B - (zFt / MAX_Z) * (SH - PAD_T - PAD_B)) * 10) / 10

function sideTrajectory(p: LocPitch, steps = 16): [number, number][] | null {
  if (!p.f || p.relz == null || p.ext == null) return null
  const [, vy, vz, , ay, az] = p.f
  const yr = PLATE_DIST - p.ext
  const disc = vy * vy - 2 * ay * (yr - 17 / 12)
  if (disc < 0 || !Number.isFinite(disc)) return null
  const flight = (-vy - Math.sqrt(disc)) / ay
  if (!Number.isFinite(flight) || flight <= 0 || flight > 2) return null
  const pts: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const t = (flight * i) / steps
    const yFromPlate = yr + vy * t + 0.5 * ay * t * t
    const distFromRubber = PLATE_DIST - yFromPlate
    const z = p.relz + vz * t + 0.5 * az * t * t
    pts.push([sx(distFromRubber), sy(Math.max(0, Math.min(MAX_Z, z)))])
  }
  return pts
}

const polyD = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')
const signed = (v: number, d = 1, unit = '') => `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(d)}${unit}`

export default function LocationRelease({ ps, data, type }: { ps: LocPitch[]; data: LocationData; type: string }) {
  const [key, setKey] = useState<Key>('ext')
  const [at, setAt] = useState(0.8)

  const read = READS.find(r => r.key === key)!
  const usable = ps
    .filter(p => p[key] != null && p.relx != null && p.relz != null && p.f && p.ext != null)
    .sort((a, b) => a[key]! - b[key]!)

  if (usable.length < 60) {
    return <p className="lo-note">Fewer than 60 pitches with release tracking for these choices.</p>
  }

  const size = Math.max(12, Math.round(usable.length * WINDOW))
  const from = Math.min(usable.length - size, Math.round(at * usable.length))
  const picked = usable.slice(from, from + size)
  const rest = [...usable.slice(0, from), ...usable.slice(from + size)]
  const color = pitchColor(type)
  const pitchName = data.names[type] ?? type

  const avg = (rows: LocPitch[], f: (p: LocPitch) => number) => mean(rows.map(f))!
  const allTraitAvg = avg(usable, p => p[key]!)
  const sliceTraitAvg = avg(picked, p => p[key]!)
  const traitDelta = sliceTraitAvg - allTraitAvg

  const move = {
    up: avg(picked, p => p.v) - avg(usable, p => p.v),
    side: avg(picked, p => p.x) - avg(usable, p => p.x),
  }
  const totalShift = Math.hypot(move.up, move.side)
  const h = avg(usable, p => p.h)
  const armSide = data.throws === 'R' ? -1 : 1
  const sideWord = move.side * armSide >= 0 ? 'arm side' : 'glove side'

  // Zone% & Whiff% impact of this release slice vs all pitches of this pitch type
  const sliceZone = share(picked, inZone)
  const allZone = share(usable, inZone)
  const whiffRate = (rows: LocPitch[]) => {
    const sw = rows.filter(p => isSwing(p.r))
    return sw.length >= 10 ? (100 * sw.filter(p => isWhiff(p.r)).length) / sw.length : null
  }
  const sliceWhiff = whiffRate(picked)
  const allWhiff = whiffRate(usable)

  // Rank every release trait by how far landing location shifts from lowest fifth to highest fifth
  const effects = READS.map(r => {
    const rows = ps.filter(p => p[r.key] != null).sort((a, b) => a[r.key]! - b[r.key]!)
    const n = Math.round(rows.length * WINDOW)
    if (n < 30) return null
    const lo = rows.slice(0, n)
    const hi = rows.slice(-n)
    return { ...r, up: avg(hi, p => p.v) - avg(lo, p => p.v), side: avg(hi, p => p.x) - avg(lo, p => p.x) }
  })
    .filter((e): e is NonNullable<typeof e> => e != null)
    .sort((a, b) => Math.hypot(b.up, b.side) - Math.hypot(a.up, a.side))
  const most = Math.max(1, ...effects.map(e => Math.hypot(e.up, e.side)))

  const relx = avg(picked, p => p.relx!)
  const relz = avg(picked, p => p.relz!)
  const ext = avg(picked, p => p.ext!)
  const allExt = avg(usable, p => p.ext!)
  const arms = picked.filter(p => p.arm != null)
  const sample = (rows: LocPitch[], n: number) => rows.filter((_, i) => i % Math.max(1, Math.floor(rows.length / n)) === 0)

  const ring = spreadOf(picked)
  const all = spreadOf(usable)
  const landBounds = zoneBounds(usable, h, { minX: 26, minDown: Math.max(h + 15, 26), minUp: Math.max(h + 13, 24), pad: 3.5 })

  // Slider histogram bins
  const bins = Array.from({ length: 30 }, () => 0)
  const loV = usable[0][key]!
  const hiV = usable[usable.length - 1][key]!
  for (const p of usable) bins[Math.min(29, Math.floor(((p[key]! - loV) / (hiV - loV || 1)) * 30))]++
  const inWindow = (i: number) => {
    const v = loV + ((i + 0.5) / 30) * (hiV - loV)
    return v >= picked[0][key]! && v <= picked[picked.length - 1][key]!
  }

  // Complete side-on trajectories
  const restPaths = sample(rest, 28)
    .map(p => sideTrajectory(p, 16))
    .filter((pts): pts is [number, number][] => pts != null)
  const pickedPaths = sample(picked, 28)
    .map(p => sideTrajectory(p, 16))
    .filter((pts): pts is [number, number][] => pts != null)

  const avgPath = (paths: [number, number][][]) => {
    if (!paths.length) return null
    const steps = paths[0].length
    return Array.from({ length: steps }, (_, i): [number, number] => [
      Math.round((paths.reduce((s, p) => s + p[i][0], 0) / paths.length) * 10) / 10,
      Math.round((paths.reduce((s, p) => s + p[i][1], 0) / paths.length) * 10) / 10,
    ])
  }
  const meanAllPath = avgPath([...restPaths, ...pickedPaths])
  const meanPickedPath = avgPath(pickedPaths)

  const szTopFt = 2.5 + (h - 1.45) / 12
  const szBotFt = 2.5 - (h - 1.45) / 12
  const sliceLabel = at <= 0.15 ? 'Lowest 20%' : at >= 0.65 ? 'Highest 20%' : 'Middle 20%'

  const tellStory = `When his ${read.label.toLowerCase()} is ${traitDelta >= 0 ? 'higher' : 'lower'} than usual (${sliceTraitAvg.toFixed(read.d)} vs ${allTraitAvg.toFixed(read.d)}${read.unit} avg, ${signed(traitDelta, read.d, read.unit)}), his ${pitchName} deviates ${totalShift.toFixed(1)} in from his usual spot: ${Math.abs(move.up).toFixed(1)} in ${move.up >= 0 ? 'higher' : 'lower'} and ${Math.abs(move.side).toFixed(1)} in ${sideWord}. ${read.explain}`

  return (
    <>
      <Seg label="Release reading" value={key} options={READS.map(r => [r.key, r.label])} onChange={setKey} />

      <p className="lo-story">{tellStory}</p>

      {/* Quick preset buttons + interactive distribution slider */}
      <div className="lo-row" style={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div className="lo-slide" style={{ flex: '1 1 420px' }}>
          <div className="lo-bins" aria-hidden>
            {bins.map((n, i) => (
              <i key={i} className={inWindow(i) ? 'on' : ''} style={{ height: `${(100 * n) / Math.max(1, ...bins)}%` }} />
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={80}
            value={Math.round(at * 100)}
            onChange={e => setAt(Number(e.target.value) / 100)}
            aria-label={`${read.label}: which fifth of his pitches to isolate`}
          />
          <p>
            <b>
              {sliceLabel}: {picked[0][key]!.toFixed(read.d)} to {picked[picked.length - 1][key]!.toFixed(read.d)}
              {read.unit}
            </b>
            <span>
              {picked.length} of {usable.length.toLocaleString()} {pitchName.toLowerCase()}s
            </span>
          </p>
        </div>
        <Seg
          label="Quick slice preset"
          value={at <= 0.15 ? 'low' : at >= 0.65 ? 'high' : 'mid'}
          options={[
            ['low', 'Lowest 20%'],
            ['mid', 'Average'],
            ['high', 'Highest 20%'],
          ]}
          onChange={v => setAt(v === 'low' ? 0 : v === 'mid' ? 0.4 : 0.8)}
        />
      </div>

      {/* Explicit Deviation-from-Usual-Spot 4-KPI strip */}
      <div className="lo-kpis" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        <div>
          <b style={{ color: C.blueText }}>{totalShift.toFixed(1)} in</b>
          <span>Deviation from usual spot</span>
          <small style={{ display: 'block', fontSize: 10.5, color: C.mute, marginTop: 2 }}>
            {Math.abs(move.up).toFixed(1)} in {move.up >= 0 ? 'higher' : 'lower'} · {Math.abs(move.side).toFixed(1)} in {sideWord}
          </small>
        </div>
        <div>
          <b>{signed(traitDelta, read.d, read.unit)}</b>
          <span>{read.label} vs avg</span>
          <small style={{ display: 'block', fontSize: 10.5, color: C.mute, marginTop: 2 }}>
            {sliceTraitAvg.toFixed(read.d)} vs {allTraitAvg.toFixed(read.d)}
            {read.unit}
          </small>
        </div>
        <div>
          <b>{one(sliceZone, '%')}</b>
          <span>In-zone rate (this slice)</span>
          <small style={{ display: 'block', fontSize: 10.5, color: C.mute, marginTop: 2 }}>
            Overall {one(allZone, '%')} ({sliceZone != null && allZone != null ? signed(sliceZone - allZone, 0, ' pts') : '-'})
          </small>
        </div>
        <div>
          <b>{one(sliceWhiff, '%')}</b>
          <span>Whiff% on swings</span>
          <small style={{ display: 'block', fontSize: 10.5, color: C.mute, marginTop: 2 }}>
            Overall {one(allWhiff, '%')} ({sliceWhiff != null && allWhiff != null ? signed(sliceWhiff - allWhiff, 0, ' pts') : '-'})
          </small>
        </div>
      </div>

      {/* Primary 2-column hero: Complete 2D Side-On Profile + Catcher's-View Landing Shift Heatmap */}
      <div className="lo-rel-grid">
        <figure>
          <h3>Complete side-on profile (rubber to home plate)</h3>
          <svg viewBox={`0 0 ${SW} ${SH}`} width="100%" role="img" aria-label="Complete side-on trajectory from pitcher's rubber to home plate">
            <rect width={SW} height={SH} fill={C.soft} rx={4} />
            {/* Calibrated height gridlines (0, 2, 4, 6 ft) */}
            {[0, 2, 4, 6].map(z => (
              <g key={z} pointerEvents="none">
                <line x1={PAD_L} x2={SW - PAD_R} y1={sy(z)} y2={sy(z)} stroke={z === 0 ? C.lineStrong : C.line} strokeWidth={z === 0 ? 1.5 : 1} />
                <text x={PAD_L - 8} y={sy(z) + 3.5} textAnchor="end" fontSize={10} fontWeight={600} fill={C.faint}>
                  {z} ft
                </text>
              </g>
            ))}

            {/* Distance ticks along ground (Rubber, 20 ft, 40 ft, Plate 60.5 ft) */}
            {[
              [0, 'Rubber'],
              [20, '20 ft'],
              [40, '40 ft'],
              [60.5, 'Plate (60.5 ft)'],
            ].map(([d, lbl]) => (
              <g key={String(d)} pointerEvents="none">
                <line x1={sx(Number(d))} x2={sx(Number(d))} y1={sy(0)} y2={sy(0) + 5} stroke={C.lineStrong} strokeWidth={1.2} />
                <text x={sx(Number(d))} y={SH - 10} textAnchor="middle" fontSize={10} fontWeight={700} fill={C.mute}>
                  {lbl}
                </text>
              </g>
            ))}

            {/* Pitcher's mound slope (0 -> 10 ft, 10 in height) & vertical strike zone at home plate */}
            <path d={`M${sx(0)} ${sy(0.83)}L${sx(10)} ${sy(0)}L${sx(0)} ${sy(0)}Z`} fill={C.sand} stroke={C.lineStrong} strokeWidth={1} pointerEvents="none" />
            <rect
              x={sx(PLATE_DIST - 1.42)}
              y={sy(szTopFt)}
              width={Math.max(8, sx(PLATE_DIST) - sx(PLATE_DIST - 1.42))}
              height={sy(szBotFt) - sy(szTopFt)}
              fill={C.card}
              stroke={C.ink}
              strokeWidth={1.5}
              pointerEvents="none"
            />

            {/* Extension guide ruler: Rubber (0 ft) -> slice release point */}
            <g pointerEvents="none">
              <line x1={sx(0)} x2={sx(ext)} y1={PAD_T - 8} y2={PAD_T - 8} stroke={BLUE_DEEP} strokeWidth={1.8} />
              <line x1={sx(0)} x2={sx(0)} y1={PAD_T - 13} y2={PAD_T - 3} stroke={BLUE_DEEP} strokeWidth={1.4} />
              <line x1={sx(ext)} x2={sx(ext)} y1={PAD_T - 13} y2={sy(relz)} stroke={BLUE_DEEP} strokeWidth={1} strokeDasharray="3 3" strokeOpacity={0.65} />
              <text x={sx(ext) + 6} y={PAD_T - 4} fontSize={10.5} fontWeight={800} fill={C.blueText}>
                Ext {ext.toFixed(2)} ft ({signed(ext - allExt, 2)} vs avg)
              </text>
            </g>

            {/* Sample individual side-on arcs */}
            {restPaths.map((pts, i) => (
              <path key={`r${i}`} d={polyD(pts)} fill="none" stroke={C.stone} strokeWidth={0.9} strokeOpacity={0.22} pointerEvents="none" />
            ))}
            {pickedPaths.map((pts, i) => (
              <path key={`p${i}`} d={polyD(pts)} fill="none" stroke={color} strokeWidth={1.15} strokeOpacity={0.32} pointerEvents="none" />
            ))}

            {/* All-pitches average curve (dashed stone) vs Selected slice average curve (bold cobalt blue) */}
            {meanAllPath && (
              <g pointerEvents="none">
                <path d={polyD(meanAllPath)} fill="none" stroke={C.body} strokeWidth={1.8} strokeDasharray="5 4" />
                <circle cx={meanAllPath[0][0]} cy={meanAllPath[0][1]} r={4.2} fill={C.card} stroke={C.body} strokeWidth={1.6} />
                <circle cx={meanAllPath[meanAllPath.length - 1][0]} cy={meanAllPath[meanAllPath.length - 1][1]} r={4.2} fill={C.card} stroke={C.body} strokeWidth={1.6} />
              </g>
            )}
            {meanPickedPath && (
              <g pointerEvents="none">
                <path d={polyD(meanPickedPath)} fill="none" stroke={C.card} strokeWidth={4.5} strokeLinecap="round" />
                <path d={polyD(meanPickedPath)} fill="none" stroke={BLUE_DEEP} strokeWidth={2.6} strokeLinecap="round" />
                <circle cx={meanPickedPath[0][0]} cy={meanPickedPath[0][1]} r={5.2} fill={BLUE_DEEP} stroke={C.card} strokeWidth={1.6} />
                <circle
                  cx={meanPickedPath[meanPickedPath.length - 1][0]}
                  cy={meanPickedPath[meanPickedPath.length - 1][1]}
                  r={5.2}
                  fill={BLUE_DEEP}
                  stroke={C.card}
                  strokeWidth={1.6}
                />
                <text
                  x={meanPickedPath[meanPickedPath.length - 1][0] + 8}
                  y={meanPickedPath[meanPickedPath.length - 1][1] + 4}
                  fontSize={10.5}
                  fontWeight={800}
                  fill={C.blueText}
                >
                  {signed(move.up, 1, ' in')}
                </text>
              </g>
            )}
          </svg>
          <figcaption>
            True side-on view (height vs distance from rubber). Dashed line = average {pitchName.toLowerCase()}; solid blue line = this {read.label.toLowerCase()} slice. Watch the release dot and plate landing dot shift as you drag the slider.
          </figcaption>
        </figure>

        <figure>
          <h3>Landing dot shift (catcher&apos;s view)</h3>
          <svg viewBox={landBounds.viewBox} role="img" aria-label="Where pitches in the selected release slice cross home plate">
            <Heat points={picked} bounds={landBounds} resolution={96} />
            <ZoneFrame h={h} thirds={false} bounds={landBounds} throws={data.throws} />
            {all && <circle cx={all.mx} cy={-all.mv} r={1.45} fill={C.card} stroke={C.ink} strokeWidth={0.6} />}
            {ring && all && (
              <>
                <path d={`M${all.mx} ${-all.mv}L${ring.mx} ${-ring.mv}`} stroke={C.ink} strokeWidth={0.85} />
                <circle cx={ring.mx} cy={-ring.mv} r={1.9} fill={BLUE_DEEP} stroke={C.card} strokeWidth={0.5} />
                <circle cx={ring.mx} cy={-ring.mv} r={ring.r} fill="none" stroke={C.ink} strokeWidth={0.45} strokeDasharray="1.4 1" />
              </>
            )}
          </svg>
          <HeatKey count={picked.length} />
          <figcaption>
            Hollow dot = usual spot for all {pitchName.toLowerCase()}s; solid blue dot = this slice (deviates <b>{totalShift.toFixed(1)} in</b>: {Math.abs(move.up).toFixed(1)} in {move.up >= 0 ? 'higher' : 'lower'}, {Math.abs(move.side).toFixed(1)} in {sideWord}).
          </figcaption>
        </figure>
      </div>

      {/* Bottom row: Release point arm reference + Ranked Mechanical Tells */}
      <div className="lo-rel-bot">
        <figure className="lo-rel-arm">
          <h3>Release window</h3>
          <ReleaseFigure
            width={270}
            throws={data.throws}
            sel={type}
            names={data.names}
            spots={[
              {
                code: type,
                n: picked.length,
                x: relx,
                z: relz,
                arm: mean(arms.map(p => p.arm!)),
                ext,
                pts: sample(picked, 120).map(p => [p.relx!, p.relz!] as [number, number]),
              },
            ]}
          />
          <figcaption>
            Slice avg: {relz.toFixed(2)} ft high, {Math.abs(relx).toFixed(2)} ft side (overall {avg(usable, p => p.relz!).toFixed(2)} ft / {Math.abs(avg(usable, p => p.relx!)).toFixed(2)} ft).
          </figcaption>
        </figure>

        <div className="lo-effects">
          <h3>Mechanical tells: what deviates location most?</h3>
          <p className="lo-note">
            Total shift in landing spot between his lowest 20% and highest 20% on each trait. Tap any row to isolate it above.
          </p>
          {effects.map(e => (
            <button key={e.key} type="button" aria-pressed={key === e.key} onClick={() => setKey(e.key)}>
              <span>{e.label}</span>
              <span className="lo-bar">
                <i style={{ width: `${(100 * Math.hypot(e.up, e.side)) / most}%` }} />
              </span>
              <b>{Math.hypot(e.up, e.side).toFixed(1)} in</b>
              <small>
                {Math.abs(e.up).toFixed(1)} in {e.up >= 0 ? 'higher' : 'lower'}, {Math.abs(e.side).toFixed(1)} in {e.side * armSide >= 0 ? 'arm side' : 'glove side'}
              </small>
            </button>
          ))}
        </div>
      </div>

      <ShowMath>
        <p>
          Analyzed one pitch type at a time so different pitch shapes do not confound release tells. Each slice isolates 20% of his {pitchName.toLowerCase()}s sorted by the chosen trait, compared against his usual spot (median/average of all {usable.length.toLocaleString()} pitches).
        </p>
      </ShowMath>
    </>
  )
}
