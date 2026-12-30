'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Pause, Play } from 'lucide-react'
import SpinBall, { SpinBallStyles, getPitchSpinMeta } from '@/components/home/SpinBall'
import { C, SANS } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'

export type StaffMixRow = {
  code: string
  name: string
  pct: number
}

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
      style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}
    >
      <SpinBallStyles />
      <style>{`
        .spm-row {
          appearance: none;
          width: 100%;
          border: 1px solid transparent;
          background: transparent;
          border-radius: 6px;
          padding: 6px 8px;
          min-height: 36px;
          display: grid;
          grid-template-columns: 22px 88px minmax(0, 1fr) 42px;
          align-items: center;
          gap: 8px;
          text-align: left;
          cursor: pointer;
          font-family: ${SANS};
          transition: background-color 150ms ease, border-color 150ms ease;
        }
        .spm-row[aria-pressed="true"] {
          background: ${C.orangeTint};
          border-color: ${C.orangeBorder};
        }
        .spm-pause {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          min-height: 32px;
          padding: 0 9px;
          border-radius: 6px;
          border: 1px solid ${C.lineStrong};
          background: ${C.card};
          color: ${C.body};
          font-family: ${SANS};
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          transition: border-color 150ms ease, color 150ms ease;
        }
        .spm-row:focus-visible,
        .spm-pause:focus-visible {
          outline: 2px solid ${C.orange};
          outline-offset: 1px;
        }
        @media (hover: hover) and (pointer: fine) {
          .spm-row:not([aria-pressed="true"]):hover {
            background: ${C.sand};
          }
          .spm-pause:hover {
            border-color: ${C.orangeBorder};
            color: ${C.orangeText};
          }
        }
        @media (max-width: 899px) {
          .spm-row { min-height: 44px; }
          .spm-pause { min-height: 36px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .spm-row,
          .spm-pause {
            transition: none;
          }
        }
      `}</style>

      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orangeText }}>
            Arsenal mix
          </div>
          <h2 style={{ margin: '3px 0 0', fontSize: 16, fontWeight: 700, color: C.ink }}>Staff pitch mix</h2>
        </div>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
          {mixPitches > 0 ? `${Math.round(mixPitches).toLocaleString('en-US')} pitches` : `${season}`}
        </span>
      </div>

      {active && activeMeta && (
        <div
          style={{
            marginTop: 12,
            padding: '10px 12px',
            borderRadius: 6,
            background: C.cream,
            border: `1px solid ${C.line}`,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <SpinBall code={active.code} size={50} paused={paused} showAxis />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: C.ink }}>
                {pitchLabel(active.code)}
                <span style={{ color: C.orangeText, marginLeft: 6, fontWeight: 800 }}>{active.pct.toFixed(1)}%</span>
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
            <div style={{ fontSize: 12, fontWeight: 600, color: C.body, marginTop: 2 }}>
              {activeMeta.spinLabel} · {activeMeta.axisClock}
            </div>
            <div style={{ fontSize: 11, color: C.mute, marginTop: 2 }}>
              ~{activeMeta.rpm.toLocaleString('en-US')} rpm MLB avg · select pitch below
            </div>
          </div>
        </div>
      )}

      {/* Stacked proportional usage bar */}
      <div
        aria-hidden="true"
        style={{ display: 'flex', height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 12, background: C.sand }}
      >
        {mix.map(m => (
          <span key={m.code} style={{ width: `${m.pct}%`, background: pitchColor(m.code) || C.orange }} />
        ))}
      </div>

      {/* Interactive pitch rows with live SpinBalls */}
      <div style={{ display: 'grid', gap: 2, marginTop: 10 }}>
        {mix.map(m => {
          const col = pitchColor(m.code) || C.orange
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
              <SpinBall code={m.code} size={20} paused={paused} />
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: isSelected ? 800 : 600,
                  color: isSelected ? C.orangeText : C.ink,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {pitchLabel(m.code)}
              </span>
              <span style={{ height: 6, borderRadius: 3, background: C.sand, overflow: 'hidden', display: 'block' }}>
                <span style={{ display: 'block', width: `${width}%`, height: '100%', background: col, borderRadius: 3 }} />
              </span>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: C.body, textAlign: 'right' }}>
                {m.pct.toFixed(1)}%
              </span>
            </button>
          )
        })}
      </div>

      <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Link
          href={`/mlb/lab/pitch-shape${active ? `?type=${active.code}` : ''}`}
          style={{ fontSize: 12.5, fontWeight: 700, color: C.orangeText, textDecoration: 'none' }}
        >
          Open {active ? pitchLabel(active.code) : 'Pitch Shape'} map →
        </Link>
        <Link href="/mlb/scout-reports" style={{ fontSize: 12.5, fontWeight: 600, color: C.body, textDecoration: 'none' }}>
          Scout reports →
        </Link>
      </div>
    </section>
  )
}
