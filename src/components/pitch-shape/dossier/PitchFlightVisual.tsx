'use client'
// src/components/pitch-shape/dossier/PitchFlightVisual.tsx
//
// Broadcast-grade dual Three.js WebGL 3D Pitch Physics Studio:
//   Left:  MLB Gameday 3D broadcast stadium flight animation (TV Broadcast / Batter's Box / Catcher / Side / Top)
//          with glowing pitch ribbon, zero-spin ghost trail, 23.8 ft swing-decision ring, and 3D strike zone.
//   Right: Exact 1:1 3D Rawlings Baseball (PitchSpin3D.tsx) with 108 3D stitches spinning live at
//          his exact Statcast spin rate & spin axis, with Spin Axis / Magnus Break / Equator vectors.

import PitchSpin3D, { type PitchSpin3DData } from '@/components/pitching-lab/dashboard/PitchSpin3D'
import type { ShapeDossierData } from '@/lib/pitch-shape/dossier'
import Gameday3DFlight from './Gameday3DFlight'
import InfoTip from './InfoTip'
import { f1, f2, int0 } from './fmt'

function inferStatcastAxis(hb: number, ivb: number, hand: 'L' | 'R'): number {
  const armSign = hand === 'L' ? -1 : 1
  const rad = Math.atan2(hb * armSign, ivb)
  return (((180 + (rad * 180) / Math.PI) % 360) + 360) % 360
}

export default function PitchFlightVisual({ data }: { data: ShapeDossierData }) {
  const ivb = data.shapeMetrics.find(m => m.key === 'ivb')?.value ?? null
  const hb = data.shapeMetrics.find(m => m.key === 'hb')?.value ?? null
  const velo = data.shapeMetrics.find(m => m.key === 'velo')?.value ?? null
  const rpm = data.approach.spin ?? 2200
  const statcastAxis = data.deepContext?.meanSpinAxis ?? null
  const spinAxis = statcastAxis ?? (ivb != null && hb != null ? inferStatcastAxis(hb, ivb, data.hand) : 180)
  const latestMonth = data.flightMonths.length ? data.flightMonths[data.flightMonths.length - 1] : null

  const spinData: PitchSpin3DData = {
    code: data.type,
    name: data.typeName,
    rpm,
    spinAxis,
    axisSource: statcastAxis != null ? 'statcast' : 'movement',
    ivb,
    hb,
    velo,
    n: data.spread.pitches,
  }

  return (
    <section className="sd-card">
      <div className="sd-ch">
        <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
          Broadcast 3D Pitch Flight &amp; Rawlings Spin Studio · {data.typeName}
          <InfoTip
            title="Broadcast 3D Flight & Spin Studio"
            what="Left: 3D stadium view of this pitch flying from mound to home plate (default TV Broadcast angle, plus Batter's Box, Catcher, 3B Side, and Overhead). Right: 1:1 stitched 3D baseball rotating at his exact Statcast spin rate and spin axis."
            how="Flight curve integrates Statcast release velocity and acceleration (vx0..az) against a zero-spin gravity reference. The blue halo marks 23.8 ft from home plate (~150 ms before arrival, when hitters must commit their swing)."
            why="Shows the physical illusion hitters see in real game angles: how much late ride or sweep separates the live pitch from gravity and where seam orientation drives Magnus movement."
          />
        </h3>
        <span className="sub">
          {f1(velo)} mph · IVB {ivb != null ? `${ivb >= 0 ? '+' : ''}${f1(ivb)}"` : '–'} · HB {hb != null ? `${hb >= 0 ? '+' : ''}${f1(hb)}"` : '–'} · Ext {data.approach.ext != null ? `${f2(data.approach.ext)}'` : '–'} · VAA {data.approach.vaa != null ? `${f1(data.approach.vaa)}°` : '–'} · n={int0(data.spread.pitches)}
        </span>
      </div>

      <div className="sd-studio-grid">
        <Gameday3DFlight
          pitchCode={data.type}
          pitchName={data.typeName}
          hand={data.hand}
          velo={velo}
          ivb={ivb}
          hb={hb}
          relX={data.approach.relX}
          relZ={data.approach.relZ}
          ext={data.approach.ext}
          spin={data.approach.spin}
          vaa={data.approach.vaa}
          monthSample={latestMonth}
        />
        <div style={{ minWidth: 0 }}>
          <PitchSpin3D data={spinData} />
        </div>
      </div>
    </section>
  )
}
