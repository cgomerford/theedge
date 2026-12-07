'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Pause, Play } from 'lucide-react'
import SpinBall, { SpinBallStyles, getPitchSpinMeta } from '@/components/home/SpinBall'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'

export type StaffMixRow = {
  code: string
  name: string
  pct: number
}

const FONT = 'var(--font-redhat), system-ui, sans-serif'
const CREAM = '#FAF8F3'
const SURFACE = '#FFFFFF'
const SAND = '#F3EFE6'
const LINE = '#E7E2D8'
const INK = '#231F1B'
const BODY = '#5B5347'
const MUTE = '#7B7266'
const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'
const ORANGE_TINT = '#FFF2EC'
const ORANGE_BORDER = '#FFD4C2'

export default function StaffPitchMixCard({
  mix,
  mixPitches,
  season,
}: {
  mix: StaffMixRow[]
  mixPitches: number
  season: number
}) {
  const [selectedCode, setSelectedCode] = useState<string>(mix[0]?.code ?? 'FF')
  const [paused, setPaused] = useState(false)

  const active = mix.find(m => m.code === selectedCode) ?? mix[0] ?? null
  const activeMeta = active ? getPitchSpinMeta(active.code) : null
  const maxMixPct = mix.length > 0 ? Math.max(...mix.map(m => m.pct), 1) : 1

  return (
    <section
      className="tm-panel"
      aria-label="Staff pitch mix and spin preview"
      style={{ fontFamily: FONT, fontVariantNumeric: 'tabular-nums' }}
    >
      <SpinBallStyles />
      <style>{`
        .spm-row {
          appearance: none;
          width: 100%;
          border: 1px solid transparent;
          background: transparent;
          border-radius: 8px;
          padding: 6px 8px;
          display: grid;
          grid-template-columns: 24px 96px minmax(0, 1fr) 44px;
          align-items: center;
          gap: 8px;
          text-align: left;
          cursor: pointer;
          font-family: ${FONT};
          transition: background-color 180ms cubic-bezier(0.23, 1, 0.32, 1), border-color 180ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .spm-row[aria-pressed="true"] {
          background: ${ORANGE_TINT};
          border-color: ${ORANGE_BORDER};
        }
        .spm-pause {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          min-height: 30px;
          padding: 0 9px;
          border-radius: 6px;
          border: 1px solid ${LINE};
          background: ${SURFACE};
          color: ${BODY};
          font-family: ${FONT};
          font-size: 11.5px;
          font-weight: 800;
          cursor: pointer;
          transition: border-color 160ms cubic-bezier(0.23, 1, 0.32, 1), color 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .spm-pause:active {
          transform: scale(0.97);
        }
        .spm-row:focus-visible,
        .spm-pause:focus-visible {
          outline: 2px solid ${ORANGE};
          outline-offset: 1px;
        }
        @media (hover: hover) and (pointer: fine) {
          .spm-row:not([aria-pressed="true"]):hover {
            background: ${CREAM};
            border-color: ${LINE};
          }
          .spm-pause:hover {
            border-color: ${ORANGE};
            color: ${ORANGE_TEXT};
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .spm-row,
          .spm-pause {
            transition: none;
          }
        }
      `}</style>

      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, color: INK }}>Staff pitch mix</h2>
        <span style={{ fontSize: 12, fontWeight: 700, color: MUTE }}>
          {mixPitches > 0 ? `${Math.round(mixPitches).toLocaleString('en-US')} pitches` : `${season}`}
        </span>
      </div>

      {active && activeMeta && (
        <div
          style={{
            marginTop: 14,
            padding: '12px 14px',
            borderRadius: 10,
            background: CREAM,
            border: `1px solid ${LINE}`,
            display: 'flex',
            alignItems: 'center',
            gap: 14,
          }}
        >
          <SpinBall code={active.code} size={56} paused={paused} showAxis />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 15, fontWeight: 800, color: INK }}>
                {pitchLabel(active.code)}
                <span style={{ color: ORANGE_TEXT, marginLeft: 6 }}>{active.pct.toFixed(1)}%</span>
              </span>
              <button
                type="button"
                className="spm-pause"
                aria-pressed={paused}
                onClick={() => setPaused(p => !p)}
              >
                {paused ? <Play size={11} aria-hidden="true" /> : <Pause size={11} aria-hidden="true" />}
                <span>{paused ? 'Play' : 'Pause'}</span>
              </button>
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: BODY, marginTop: 3 }}>
              {activeMeta.spinLabel} · {activeMeta.axisClock}
            </div>
            <div style={{ fontSize: 11.5, color: MUTE, marginTop: 2 }}>
              ~{activeMeta.rpm.toLocaleString('en-US')} rpm MLB avg · click a pitch to inspect
            </div>
          </div>
        </div>
      )}

      {/* Stacked proportional usage bar */}
      <div
        aria-hidden="true"
        style={{ display: 'flex', height: 9, borderRadius: 5, overflow: 'hidden', marginTop: 14, background: SAND }}
      >
        {mix.map(m => (
          <span key={m.code} style={{ width: `${m.pct}%`, background: pitchColor(m.code) || ORANGE }} />
        ))}
      </div>

      {/* Interactive pitch rows with live SpinBalls */}
      <div style={{ display: 'grid', gap: 4, marginTop: 10 }}>
        {mix.map(m => {
          const col = pitchColor(m.code) || ORANGE
          const width = Math.max(8, Math.round((m.pct / maxMixPct) * 100))
          const isSelected = active?.code === m.code
          return (
            <button
              key={m.code}
              type="button"
              className="spm-row"
              aria-pressed={isSelected}
              onClick={() => setSelectedCode(m.code)}
            >
              <SpinBall code={m.code} size={22} paused={paused} />
              <span
                style={{
                  fontSize: 13,
                  fontWeight: isSelected ? 800 : 700,
                  color: isSelected ? ORANGE_TEXT : INK,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {pitchLabel(m.code)}
              </span>
              <span style={{ height: 8, borderRadius: 4, background: SAND, overflow: 'hidden', display: 'block' }}>
                <span style={{ display: 'block', width: `${width}%`, height: '100%', background: col, borderRadius: 4 }} />
              </span>
              <span style={{ fontSize: 13, fontWeight: 800, color: BODY, textAlign: 'right' }}>
                {m.pct.toFixed(1)}%
              </span>
            </button>
          )
        })}
      </div>

      <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${LINE}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Link
          href={`/mlb/lab/pitch-shape${active ? `?type=${active.code}` : ''}`}
          style={{ fontSize: 13.5, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}
        >
          Open {active ? pitchLabel(active.code) : 'Pitch Shape'} map →
        </Link>
        <Link href="/mlb/scout-reports" style={{ fontSize: 13, fontWeight: 700, color: BODY, textDecoration: 'none' }}>
          Scout reports →
        </Link>
      </div>
    </section>
  )
}
