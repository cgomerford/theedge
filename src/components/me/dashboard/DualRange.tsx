'use client'
// Bespoke dual-thumb range slicer in the editorial x9Lab palette (thin hairline track, crisp ink active span, white-centered thumbs).

import { C, GREY, NUMS } from '../ui'

export default function DualRange({
  min,
  max,
  lo,
  hi,
  step = 1,
  onChange,
  label,
}: {
  min: number
  max: number
  lo: number | null
  hi: number | null
  step?: number
  onChange: (lo: number | null, hi: number | null) => void
  label: string
}) {
  const a = lo ?? min
  const b = hi ?? max
  const span = Math.max(1e-9, max - min)
  const set = (nl: number, nh: number) => onChange(nl <= min ? null : nl, nh >= max ? null : nh)

  const box: React.CSSProperties = {
    width: '44%',
    height: 30,
    border: `1px solid ${C.line}`,
    borderRadius: 4,
    background: '#FFFFFF',
    padding: '0 8px',
    fontSize: 13,
    fontWeight: 700,
    ...NUMS,
    color: C.ink,
    outline: 'none',
  }

  return (
    <div style={{ minWidth: 185 }}>
      <style>{`
        .x9-rs { -webkit-appearance: none; appearance: none; background: transparent; pointer-events: none; position: absolute; left: 0; top: 0; width: 100%; height: 24px; margin: 0; }
        .x9-rs::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; pointer-events: auto; cursor: pointer; width: 14px; height: 14px; border-radius: 50%; background: #FFFFFF; border: 2px solid #1A1A1A; box-shadow: 0 1px 2px rgba(26,26,26,.16); }
        .x9-rs::-webkit-slider-thumb:hover { border-color: #FF5722; }
        .x9-rs::-moz-range-thumb { pointer-events: auto; cursor: pointer; width: 14px; height: 14px; border-radius: 50%; background: #FFFFFF; border: 2px solid #1A1A1A; box-shadow: 0 1px 2px rgba(26,26,26,.16); }
        .x9-rs::-moz-range-thumb:hover { border-color: #FF5722; }
      `}</style>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <input
          type="number"
          aria-label={`${label}, lowest`}
          value={a}
          min={min}
          max={b}
          step={step}
          onChange={e => {
            const v = Number(e.target.value)
            if (Number.isFinite(v)) set(Math.min(Math.max(v, min), b), b)
          }}
          style={box}
        />
        <span style={{ fontSize: 12, color: GREY }}>–</span>
        <input
          type="number"
          aria-label={`${label}, highest`}
          value={b}
          min={a}
          max={max}
          step={step}
          onChange={e => {
            const v = Number(e.target.value)
            if (Number.isFinite(v)) set(a, Math.max(Math.min(v, max), a))
          }}
          style={box}
        />
      </div>
      <div style={{ position: 'relative', height: 24, marginTop: 6 }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 11, height: 2, background: '#DDD6C9', borderRadius: 1 }} />
        <div
          style={{
            position: 'absolute',
            left: `${((a - min) / span) * 100}%`,
            right: `${100 - ((b - min) / span) * 100}%`,
            top: 11,
            height: 2,
            background: '#1A1A1A',
            borderRadius: 1,
          }}
        />
        <input className="x9-rs" type="range" min={min} max={max} step={step} value={a} aria-label={`${label}, low end`} onChange={e => set(Math.min(Number(e.target.value), b), b)} />
        <input className="x9-rs" type="range" min={min} max={max} step={step} value={b} aria-label={`${label}, high end`} onChange={e => set(a, Math.max(Number(e.target.value), a))} />
      </div>
      <div style={{ fontSize: 10.5, color: GREY, display: 'flex', justifyContent: 'space-between', ...NUMS }}>
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  )
}
