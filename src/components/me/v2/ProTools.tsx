'use client'
// src/components/me/v2/ProTools.tsx
//
// Editorial percentile dot-plot & range comparison for "Compare follows" (/me/compare).
// Replaces generic clustered Recharts bars with a crisp 0–100 Savant-style dumbbell / dot plot
// on a league-average 50th-percentile hairline so 2–4 players compare cleanly at a glance.
import { useMemo, useState } from 'react'
import { Headshot } from '@/components/front-office/pitching/Avatar'
import { NUMS, SANS } from '../ui'
import { ordinal } from '@/lib/formatters'

export type ToolMember = {
  id: number
  name: string
  pct: { label: string; pct: number }[]
  signal: { metric: string; direction: 'heating' | 'cooling'; trend: number[]; games: number | null; date: string } | null
}

const SERIES = ['#1A1A1A', '#FF5722', '#3F7CC4', '#1D9E75']
const TXT = '#1A1A1A'
const MUTE = '#8A8275'
const LINE = '#E7E2D8'

export function Compare({ members }: { members: ToolMember[] }) {
  const [picked, setPicked] = useState<number[]>(members.slice(0, 2).map(m => m.id))
  const toggle = (id: number) =>
    setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : p.length >= 4 ? p : [...p, id]))

  const chosen = members.filter(m => picked.includes(m.id))
  const rows = useMemo(() => {
    const labels = Array.from(new Set(chosen.flatMap(m => m.pct.map(r => r.label))))
    return labels.map(label => {
      const vals = chosen
        .map((m, idx) => {
          const hit = m.pct.find(r => r.label === label)
          return hit ? { id: m.id, name: m.name, pct: hit.pct, color: SERIES[idx % SERIES.length] } : null
        })
        .filter((v): v is { id: number; name: string; pct: number; color: string } => v != null)
      const min = vals.length ? Math.min(...vals.map(v => v.pct)) : 0
      const max = vals.length ? Math.max(...vals.map(v => v.pct)) : 0
      return { label, vals, min, max }
    })
  }, [chosen])

  return (
    <div style={{ fontFamily: SANS }}>
      {/* Clean flat player selector pills */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 18 }}>
        {members.map(m => {
          const idx = picked.indexOf(m.id)
          const on = idx >= 0
          const color = on ? SERIES[idx % SERIES.length] : '#D6CFC2'
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => toggle(m.id)}
              aria-pressed={on}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '5px 12px 5px 6px',
                borderRadius: 6,
                border: on ? `1.5px solid ${TXT}` : `1px solid ${LINE}`,
                background: on ? '#F4F1EA' : '#FFFFFF',
                color: TXT,
                fontSize: 13,
                fontWeight: on ? 800 : 600,
                cursor: 'pointer',
                fontFamily: SANS,
              }}
            >
              <Headshot id={m.id} size={24} ring={color} />
              <span>{m.name}</span>
              {on && <span style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />}
            </button>
          )
        })}
      </div>

      {chosen.length < 2 || rows.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13.5, color: MUTE }}>
          Choose two to four followed players with a Savant percentile block (enough plate appearances or batters faced).
        </p>
      ) : (
        <div>
          <style>{`
            .cmp-head { display: grid; grid-template-columns: 132px minmax(0, 1fr) auto; gap: 14px; align-items: end; padding-bottom: 8px; border-bottom: 1px solid ${LINE}; font-size: 10.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: ${MUTE}; }
            .cmp-row { display: grid; grid-template-columns: 132px minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid #F1EEE6; }
            .cmp-mob-leg { display: none; }
            @media (max-width: 640px) {
              .cmp-head { display: none; }
              .cmp-mob-leg { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding-bottom: 8px; border-bottom: 1px solid ${LINE}; font-size: 11px; font-weight: 800; }
              .cmp-row { grid-template-columns: minmax(0, 1fr) auto; gap: 6px 10px; }
              .cmp-track { grid-column: 1 / -1; grid-row: 2; }
            }
          `}</style>

          {/* Compact legend shown on mobile where the 3-column header hides */}
          <div className="cmp-mob-leg">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {chosen.map((m, idx) => (
                <span key={m.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: TXT }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: SERIES[idx % SERIES.length] }} />
                  {m.name.split(' ').slice(-1)[0]}
                </span>
              ))}
            </div>
            <span style={{ color: MUTE, fontSize: 10, letterSpacing: '.06em', textTransform: 'uppercase' }}>0 · 50 avg · 100</span>
          </div>

          {/* Desktop/Tablet Scale header */}
          <div className="cmp-head">
            <span>Metric</span>
            <div style={{ display: 'flex', justifyContent: 'space-between', ...NUMS }}>
              <span>0</span>
              <span>25</span>
              <span style={{ color: TXT }}>50 avg</span>
              <span>75</span>
              <span>100</span>
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', minWidth: chosen.length * 36 }}>
              {chosen.map((m, idx) => (
                <span key={m.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: TXT }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: SERIES[idx % SERIES.length] }} />
                  {m.name.split(' ').slice(-1)[0]}
                </span>
              ))}
            </div>
          </div>

          {/* Dumbbell percentile rows */}
          <div>
            {rows.map(row => (
              <div key={row.label} className="cmp-row">
                <span style={{ fontSize: 13, fontWeight: 700, color: TXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {row.label}
                </span>

                {/* 0–100 dot-and-range track */}
                <div className="cmp-track" style={{ position: 'relative', height: 22 }}>
                  <div style={{ position: 'absolute', left: 0, right: 0, top: 9.5, height: 1, background: '#E7E2D8' }} />
                  {/* 50th percentile reference hairline */}
                  <div style={{ position: 'absolute', left: '50%', top: 2, bottom: 2, width: 1, borderLeft: '1px dashed #B8B0A2' }} />
                  {/* Range connector between lowest and highest selected player */}
                  {row.vals.length >= 2 && (
                    <div
                      style={{
                        position: 'absolute',
                        left: `${row.min}%`,
                        width: `${Math.max(0, row.max - row.min)}%`,
                        top: 8.5,
                        height: 3,
                        background: '#D6CFC2',
                        borderRadius: 2,
                      }}
                    />
                  )}
                  {row.vals.map(v => (
                    <span
                      key={v.id}
                      title={`${v.name}: ${ordinal(v.pct)} percentile`}
                      style={{
                        position: 'absolute',
                        left: `${v.pct}%`,
                        top: '50%',
                        transform: 'translate(-50%, -50%)',
                        width: 11,
                        height: 11,
                        borderRadius: '50%',
                        background: v.color,
                        border: '2px solid #FFFFFF',
                        boxShadow: '0 0 0 1px rgba(26,26,26,.14)',
                      }}
                    />
                  ))}
                </div>

                {/* Right-aligned tabular values */}
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', minWidth: chosen.length * 36, ...NUMS }}>
                  {chosen.map((m, idx) => {
                    const hit = row.vals.find(v => v.id === m.id)
                    return (
                      <span
                        key={m.id}
                        style={{
                          minWidth: 28,
                          textAlign: 'right',
                          fontSize: 13,
                          fontWeight: 800,
                          color: hit ? SERIES[idx % SERIES.length] : '#C8C2B6',
                        }}
                      >
                        {hit ? hit.pct : '—'}
                      </span>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <p style={{ margin: '12px 0 0', fontSize: 11.5, color: '#A89E8C' }}>
        Source: Baseball Savant season percentiles vs the league. 50 is league average; higher is better.
      </p>
    </div>
  )
}
