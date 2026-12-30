'use client'

// src/components/lab-profile/Ball3D.tsx: the site's 3D spinning baseball laid over a flight drawing, placed in the drawing's own units.

import SpinBall from '@/components/home/SpinBall'
import { pitchColor } from '@/lib/mlb'
import type { SPitch } from './setupMath'

type View = [x: number, y: number, w: number, h: number]

export default function Ball3D({ p, view, x, y, d, n }: { p: SPitch; view: View; x: number; y: number; d: number; n?: number }) {
  return (
    <span className="su-ball3d" style={{ left: `${(100 * (x - view[0])) / view[2]}%`, top: `${(100 * (y - view[1])) / view[3]}%`, width: `${(100 * d) / view[2]}%`, borderColor: pitchColor(p.t) }}>
      <SpinBall code={p.t} size={96} spin={{ rpm: p.sr ?? null, spinAxis: p.sa ?? null, ivb: null, hb: null }} />
      {n != null && <b style={{ background: pitchColor(p.t) }}>{n}</b>}
    </span>
  )
}
