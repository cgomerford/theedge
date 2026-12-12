'use client'

// src/components/pitch-shape/dash/MeasureHeat.tsx
//
// One small league map for any measure (AVG, SLG, wOBA, xWOBA, runs saved) in the Every pitch type and Levels views: crisp blocks, one per half-inch sample (sampleMeasure in mapData.ts),
// coloured on the scale it is given (red = better for the pitcher, white = the league rate). Blank where the sample is under that measure's gate. Plain data in, no fetching.
import { useEffect, useRef } from 'react'
import { C } from '@/components/team/ui'
import { paintBlocks } from '@/components/pitch-shape/heatPaint'
import { heatRgbAt } from '@/components/pitch-shape/heatGrid'
import { scalePos, type MapData } from './mapData'

export type Mark = { hb: number; ivb: number; color: string; ring?: boolean }

export default function MeasureHeat({ n, x0, y0, half, val, scale, label, marks = [] }: { n: number; x0: number; y0: number; half: number; val: (number | null)[]; scale: MapData['scale']; label: string; marks?: Mark[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) paintBlocks(ref.current, n, i => (val[i] == null ? null : heatRgbAt(scalePos(scale, val[i] as number))))
  }, [n, val, scale])
  const x = (hb: number) => ((hb - x0) / (2 * half)) * 100, y = (ivb: number) => ((y0 + 2 * half - ivb) / (2 * half)) * 100
  return (
    <div style={{ position: 'relative', border: `1px solid ${C.line}`, borderRadius: 8, overflow: 'hidden' }}>
      <canvas ref={ref} role="img" aria-label={label} style={{ width: '100%', aspectRatio: '1 / 1', display: 'block', imageRendering: 'pixelated' }} />
      {marks.length > 0 && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
          {marks.map((m, i) => m.ring
            ? <g key={i}><line x1={x(m.hb) - 3} x2={x(m.hb) + 3} y1={y(m.ivb)} y2={y(m.ivb)} stroke={m.color} strokeWidth="2" vectorEffect="non-scaling-stroke" /><line y1={y(m.ivb) - 3} y2={y(m.ivb) + 3} x1={x(m.hb)} x2={x(m.hb)} stroke={m.color} strokeWidth="2" vectorEffect="non-scaling-stroke" /></g>
            : <circle key={i} cx={x(m.hb)} cy={y(m.ivb)} r="2" fill={m.color} stroke="var(--x9-ink, #1A1A1A)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}
        </svg>
      )}
    </div>
  )
}
