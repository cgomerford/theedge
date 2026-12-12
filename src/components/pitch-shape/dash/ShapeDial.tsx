'use client'

// src/components/pitch-shape/dash/ShapeDial.tsx
//
// The controls for "Dial in an arm angle and a speed" on the dashboard map (maths in dialMap.ts). Each dimension shows where the league's pitches of this type sit
// (a small bar strip, one bar per band, the bars inside the dial in orange), with two sliders for the lowest and highest band. A measure switch (only what the
// arm-angle x speed bins hold) and a view switch: the dialled map itself, or how it differs from every arm angle and speed. Plain props in, changes out.
import { C } from '@/components/team/ui'
import { DIAL_INFO, DIAL_MEASURES, type Dial, type DialMeasure } from './dialMap'

export type DialLimits = { slots: { lo: number; p: number }[]; velos: { lo: number; p: number }[]; total: number }
export type DialView = 'dial' | 'change'

export const slotText = (d: Dial) => `${d.slotLo}–${d.slotHi + 9}°`
export const veloText = (d: Dial) => `${d.veloLo.toFixed(0)}.0–${(d.veloHi + 1.9).toFixed(1)} mph`

function Strip({ bands, lo, hi, unit, label, onLo, onHi, fmt, range }: {
  bands: { lo: number; p: number }[]; lo: number; hi: number; unit: string; label: string
  onLo: (v: number) => void; onHi: (v: number) => void; fmt: (lo: number) => string
  /** the chosen range as the header prints it, e.g. 30–49° */
  range: string
}) {
  const max = Math.max(1, ...bands.map(b => b.p))
  const iLo = Math.max(0, bands.findIndex(b => b.lo === lo)), iHi = Math.max(0, bands.findIndex(b => b.lo === hi))
  return (
    <div className="sd-dim">
      <div className="sd-head"><span>{label}</span><b>{range}</b></div>
      <div className="sd-bars" aria-hidden>
        {bands.map((b, i) => (
          <button type="button" key={b.lo} tabIndex={-1} title={`${fmt(b.lo)}${unit}: ${b.p.toLocaleString('en-US')} pitches`}
            onClick={() => { onLo(b.lo); onHi(b.lo) }}
            style={{ height: `${Math.max(4, (b.p / max) * 100)}%`, background: i >= iLo && i <= iHi ? C.orange : C.lineStrong }} />
        ))}
      </div>
      <div className="sd-ends" aria-hidden><span>{fmt(bands[0]?.lo ?? 0)}</span><span>{fmt(bands[bands.length - 1]?.lo ?? 0)}</span></div>
      <label className="sd-range"><span>lowest</span>
        <input type="range" min={0} max={bands.length - 1} step={1} value={iLo} aria-label={`${label}, lowest band`}
          onChange={e => { const i = Number(e.target.value); onLo(bands[i].lo); if (i > iHi) onHi(bands[i].lo) }} />
      </label>
      <label className="sd-range"><span>highest</span>
        <input type="range" min={0} max={bands.length - 1} step={1} value={iHi} aria-label={`${label}, highest band`}
          onChange={e => { const i = Number(e.target.value); onHi(bands[i].lo); if (i < iLo) onLo(bands[i].lo) }} />
      </label>
    </div>
  )
}

export default function ShapeDial({ limits, dial, measure, view, onDial, onMeasure, onView, onReset, preset }: {
  limits: DialLimits; dial: Dial; measure: DialMeasure; view: DialView
  onDial: (d: Dial) => void; onMeasure: (m: DialMeasure) => void; onView: (v: DialView) => void; onReset: () => void
  /** a chosen pitcher's own arm angle and speed band, offered as a one-tap setting */
  preset: { slot: number; velo: number; label: string } | null
}) {
  return (
    <div className="sd">
      <div className="sd-dims">
        <Strip bands={limits.slots} lo={dial.slotLo} hi={dial.slotHi} unit="°" label="Arm angle" fmt={lo => String(lo)} range={slotText(dial)}
          onLo={v => onDial({ ...dial, slotLo: v })} onHi={v => onDial({ ...dial, slotHi: v })} />
        <Strip bands={limits.velos} lo={dial.veloLo} hi={dial.veloHi} unit=" mph" label="Speed" fmt={lo => String(lo)} range={veloText(dial)}
          onLo={v => onDial({ ...dial, veloLo: v })} onHi={v => onDial({ ...dial, veloHi: v })} />
      </div>
      <div className="sd-row">
        <div className="sd-seg" role="group" aria-label="Measure on the dialled map">
          {DIAL_MEASURES.map(k => <button type="button" key={k} className={k === measure ? 'on' : ''} aria-pressed={k === measure} onClick={() => onMeasure(k)}>{DIAL_INFO[k].tab}</button>)}
        </div>
        <div className="sd-seg" role="group" aria-label="What the map shows">
          <button type="button" className={view === 'dial' ? 'on' : ''} aria-pressed={view === 'dial'} onClick={() => onView('dial')}>This arm angle and speed</button>
          <button type="button" className={view === 'change' ? 'on' : ''} aria-pressed={view === 'change'} onClick={() => onView('change')}>Change vs every arm angle</button>
        </div>
      </div>
      <div className="sd-row">
        {preset && <button type="button" className="sd-link" onClick={() => onDial({ slotLo: preset.slot, slotHi: preset.slot, veloLo: preset.velo, veloHi: preset.velo })}>{preset.label}</button>}
        <button type="button" className="sd-link" onClick={onReset}>Every arm angle and speed</button>
      </div>
    </div>
  )
}
