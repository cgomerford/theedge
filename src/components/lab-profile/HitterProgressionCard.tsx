'use client'

// src/components/lab-profile/HitterProgressionCard.tsx
//
// Cross-Level Progression Bridge (Rookie -> Single-A -> High-A -> AA -> AAA -> MLB)
// + wRC+ / WAR headline for the Batting Lab Career tab.

import { C, SANS } from '@/components/team/ui'

export type LevelStep = {
  level: string
  seasons: string
  pa: number
  avg: string
  obp: string
  slg: string
  ops: number | null
  iso: number | null
  kPct: number | null
  bbPct: number | null
  hr: number
}

const f3 = (v: number | null) => (v == null ? '-' : v.toFixed(3).replace(/^0/, ''))
const fp = (v: number | null) => (v == null ? '-' : `${(v * 100).toFixed(1)}%`)

export default function HitterProgressionCard({
  steps,
  wrcPlus,
  war,
  wRaa,
  season,
}: {
  steps: LevelStep[]
  wrcPlus: number | null
  war: number | null
  wRaa: number | null
  season: number
}) {
  if (steps.length === 0) return null

  const maxOps = Math.max(1.05, ...steps.map(s => s.ops ?? 0))

  return (
    <section style={{ border: `1px solid ${C.line}`, borderTop: `2px solid ${C.blue}`, borderRadius: 8, padding: 18, background: '#FFFFFF', fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.blueText }}>
            Cross-level development · Minor leagues to MLB
          </div>
          <h2 style={{ margin: '4px 0 2px', fontSize: 20, fontWeight: 800 }}>How his bat translated across levels</h2>
          <p style={{ margin: 0, fontSize: 12.5, color: C.mute }}>
            Aggregated K%, BB%, ISO, and OPS at every professional rung to show plate-discipline and power translation.
          </p>
        </div>

        {wrcPlus != null && (
          <div style={{ display: 'flex', gap: 14, alignItems: 'baseline' }}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>{season} wRC+</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: C.orangeText }}>{Math.round(wrcPlus)}</div>
            </div>
            {war != null && (
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>WAR</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: C.blueText }}>{war.toFixed(1)}</div>
              </div>
            )}
            {wRaa != null && (
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>wRAA</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: C.ink }}>{wRaa >= 0 ? `+${wRaa.toFixed(1)}` : wRaa.toFixed(1)}</div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Visual OPS & Discipline Ladder */}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(6, steps.length)}, minmax(140px, 1fr))`, gap: 10, marginBottom: 14, overflowX: 'auto' }}>
        {steps.map(st => {
          const isMlb = st.level === 'MLB'
          const opsH = st.ops != null ? Math.max(12, Math.round((st.ops / maxOps) * 72)) : 12
          return (
            <div
              key={st.level}
              style={{
                border: `1px solid ${isMlb ? C.orangeBorder : C.line}`,
                background: isMlb ? C.orangeTint : C.soft,
                borderRadius: 8,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <b style={{ fontSize: 13, color: isMlb ? C.orangeText : C.ink }}>{st.level}</b>
                <span style={{ fontSize: 11, color: C.mute }}>{st.pa} PA</span>
              </div>
              <div style={{ height: 76, display: 'flex', alignItems: 'flex-end', gap: 6 }}>
                <div
                  style={{
                    width: '100%',
                    height: opsH,
                    borderRadius: 4,
                    background: isMlb ? C.orange : C.blue,
                    opacity: 0.85,
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'center',
                    paddingBottom: 4,
                    color: '#FFFFFF',
                    fontSize: 12,
                    fontWeight: 800,
                  }}
                >
                  {f3(st.ops)}
                </div>
              </div>
              <div style={{ fontSize: 11.5, color: C.body }}>
                K% <b>{fp(st.kPct)}</b> · BB% <b>{fp(st.bbPct)}</b>
              </div>
              <div style={{ fontSize: 11, color: C.mute }}>
                ISO {f3(st.iso)} · {st.seasons}
              </div>
            </div>
          )
        })}
      </div>

      {/* Dense Progression Table */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
          <thead>
            <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 11 }}>
              <th style={{ textAlign: 'left', padding: '7px 6px' }}>Level</th>
              <th style={{ textAlign: 'left', padding: '7px 6px' }}>Years</th>
              <th style={{ textAlign: 'right', padding: '7px 6px' }}>PA</th>
              <th style={{ textAlign: 'right', padding: '7px 6px' }}>AVG</th>
              <th style={{ textAlign: 'right', padding: '7px 6px' }}>OBP</th>
              <th style={{ textAlign: 'right', padding: '7px 6px' }}>SLG</th>
              <th style={{ textAlign: 'right', padding: '7px 6px' }}>OPS</th>
              <th style={{ textAlign: 'right', padding: '7px 6px' }}>ISO</th>
              <th style={{ textAlign: 'right', padding: '7px 6px' }}>K%</th>
              <th style={{ textAlign: 'right', padding: '7px 6px' }}>BB%</th>
              <th style={{ textAlign: 'right', padding: '7px 6px' }}>HR</th>
            </tr>
          </thead>
          <tbody>
            {steps.map(st => (
              <tr key={st.level} style={{ borderTop: `1px solid ${C.line}`, background: st.level === 'MLB' ? C.orangeTint : '#FFFFFF' }}>
                <td style={{ padding: '7px 6px', fontWeight: 800 }}>{st.level}</td>
                <td style={{ padding: '7px 6px', color: C.mute }}>{st.seasons}</td>
                <td style={{ padding: '7px 6px', textAlign: 'right' }}>{st.pa}</td>
                <td style={{ padding: '7px 6px', textAlign: 'right' }}>{st.avg}</td>
                <td style={{ padding: '7px 6px', textAlign: 'right' }}>{st.obp}</td>
                <td style={{ padding: '7px 6px', textAlign: 'right' }}>{st.slg}</td>
                <td style={{ padding: '7px 6px', textAlign: 'right', fontWeight: 800 }}>{f3(st.ops)}</td>
                <td style={{ padding: '7px 6px', textAlign: 'right' }}>{f3(st.iso)}</td>
                <td style={{ padding: '7px 6px', textAlign: 'right' }}>{fp(st.kPct)}</td>
                <td style={{ padding: '7px 6px', textAlign: 'right' }}>{fp(st.bbPct)}</td>
                <td style={{ padding: '7px 6px', textAlign: 'right', fontWeight: 700 }}>{st.hr}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
