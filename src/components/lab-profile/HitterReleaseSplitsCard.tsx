'use client'

// src/components/lab-profile/HitterReleaseSplitsCard.tsx
//
// Shows how a hitter's swing mechanics (bat speed, attack angle, contact depth out front,
// swing length) and outcomes (whiff%, contact%, EV, xwOBA) adapt to opposing pitchers'
// Release Point (Arm Angle / Slot) and Release Extension.

import { useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import type { HitterReleaseSplits, ReleaseGroup, ReleaseHand } from '@/lib/lab-profile/hitter-release-splits'

type Axis = 'slot' | 'extension'

const f3 = (v: number | null) => (v == null ? '-' : v.toFixed(3).replace(/^0/, ''))
const f1 = (v: number | null) => (v == null ? '-' : v.toFixed(1))
const fp = (v: number | null) => (v == null ? '-' : `${(v * 100).toFixed(0)}%`)

export default function HitterReleaseSplitsCard({
  splits,
  name,
}: {
  splits: HitterReleaseSplits
  name: string
}) {
  const [axis, setAxis] = useState<Axis>('slot')
  const [group, setGroup] = useState<ReleaseGroup>('ff')
  const [hand, setHand] = useState<ReleaseHand>(splits.mainHand)

  const rows = (axis === 'slot' ? splits.bySlot : splits.byExtension)[hand][group]

  return (
    <section style={{ border: `1px solid ${C.line}`, borderTop: `2px solid ${C.blue}`, borderRadius: 8, padding: 18, background: '#FFFFFF', fontFamily: SANS, fontVariantNumeric: 'tabular-nums', color: C.ink }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.blueText }}>
            Swing Mechanics vs Opposing Delivery ({splits.season})
          </div>
          <h2 style={{ margin: '4px 0 3px', fontSize: 19, fontWeight: 800 }}>
            How {name}{' '}handles release points (arm slot) &amp; extension
          </h2>
          <p style={{ margin: 0, fontSize: 12.5, color: C.mute }}>
            From {splits.totalMatchedPitches.toLocaleString()} pitches he saw. It opens on four-seamers from one pitcher hand, so each row compares the same pitch.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'inline-flex', gap: 3, padding: 3, background: C.sand, border: `1px solid ${C.line}`, borderRadius: 8 }}>
            <button
              type="button"
              aria-pressed={axis === 'slot'}
              onClick={() => setAxis('slot')}
              style={{
                minHeight: 38,
                padding: '0 12px',
                border: 0,
                borderRadius: 6,
                background: axis === 'slot' ? '#FFFFFF' : 'transparent',
                outline: axis === 'slot' ? `1px solid ${C.lineStrong}` : 'none',
                fontFamily: 'inherit',
                fontSize: 12.5,
                fontWeight: axis === 'slot' ? 800 : 600,
                cursor: 'pointer',
              }}
            >
              Arm Slot / Release Angle
            </button>
            <button
              type="button"
              aria-pressed={axis === 'extension'}
              onClick={() => setAxis('extension')}
              style={{
                minHeight: 38,
                padding: '0 12px',
                border: 0,
                borderRadius: 6,
                background: axis === 'extension' ? '#FFFFFF' : 'transparent',
                outline: axis === 'extension' ? `1px solid ${C.lineStrong}` : 'none',
                fontFamily: 'inherit',
                fontSize: 12.5,
                fontWeight: axis === 'extension' ? 800 : 600,
                cursor: 'pointer',
              }}
            >
              Release Extension
            </button>
          </div>

          <div role="group" aria-label="Pitcher hand" style={{ display: 'inline-flex', gap: 3, padding: 3, background: C.sand, border: `1px solid ${C.line}`, borderRadius: 8 }}>
            {([['R', 'vs RHP'], ['L', 'vs LHP'], ['all', 'Both']] as const).map(([k, l]) => (
              <button
                key={k}
                type="button"
                aria-pressed={hand === k}
                onClick={() => setHand(k)}
                style={{
                  minHeight: 38,
                  padding: '0 10px',
                  border: 0,
                  borderRadius: 6,
                  background: hand === k ? '#FFFFFF' : 'transparent',
                  outline: hand === k ? `1px solid ${C.lineStrong}` : 'none',
                  fontFamily: 'inherit',
                  fontSize: 12,
                  fontWeight: hand === k ? 800 : 600,
                  cursor: 'pointer',
                }}
              >
                {l}
              </button>
            ))}
          </div>

          <div style={{ display: 'inline-flex', gap: 3, padding: 3, background: C.sand, border: `1px solid ${C.line}`, borderRadius: 8, maxWidth: '100%', overflowX: 'auto' }}>
            {([['ff', 'Four-seam'], ['all', 'All'], ['fb', 'Fastballs'], ['brk', 'Breaking'], ['off', 'Offspeed']] as const).map(([k, l]) => (
              <button
                key={k}
                type="button"
                aria-pressed={group === k}
                onClick={() => setGroup(k)}
                style={{
                  minHeight: 38,
                  padding: '0 10px',
                  border: 0,
                  borderRadius: 6,
                  background: group === k ? '#FFFFFF' : 'transparent',
                  outline: group === k ? `1px solid ${C.lineStrong}` : 'none',
                  fontFamily: 'inherit',
                  fontSize: 12,
                  fontWeight: group === k ? 800 : 600,
                  cursor: 'pointer',
                }}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 11 }}>
              <th style={{ textAlign: 'left', padding: '8px 6px' }}>{axis === 'slot' ? 'Pitcher Arm Slot' : 'Pitcher Extension'}</th>
              <th style={{ textAlign: 'right', padding: '8px 6px' }}>Pitches</th>
              <th style={{ textAlign: 'right', padding: '8px 6px' }}>Whiff%</th>
              <th style={{ textAlign: 'right', padding: '8px 6px' }}>Contact%</th>
              <th style={{ textAlign: 'right', padding: '8px 6px' }}>Results (PA)</th>
              <th style={{ textAlign: 'right', padding: '8px 6px' }}>xwOBA</th>
              <th style={{ textAlign: 'right', padding: '8px 6px' }}>wOBA</th>
              <th style={{ textAlign: 'right', padding: '8px 6px' }}>Avg EV</th>
              <th style={{ textAlign: 'right', padding: '8px 6px' }}>Bat Speed</th>
              <th style={{ textAlign: 'right', padding: '8px 6px' }}>Attack Ang</th>
              <th style={{ textAlign: 'right', padding: '8px 6px' }}>Contact Depth</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const thin = r.pitches < 25
              return (
                <tr key={r.key} style={{ borderTop: `1px solid ${C.line}`, opacity: thin ? 0.55 : 1 }}>
                  <td style={{ padding: '9px 6px', whiteSpace: 'nowrap' }}>
                    <b style={{ display: 'block' }}>{r.label}</b>
                    <span style={{ fontSize: 11, color: C.mute }}>{r.rangeNote}{thin ? ' · small sample' : ''}</span>
                  </td>
                  <td style={{ padding: '9px 6px', textAlign: 'right', color: C.mute }}>{r.pitches}</td>
                  <td style={{ padding: '9px 6px', textAlign: 'right', fontWeight: 700, color: (r.whiffPct ?? 0) >= 0.3 ? C.blueText : C.ink }}>{fp(r.whiffPct)}</td>
                  <td style={{ padding: '9px 6px', textAlign: 'right' }}>{fp(r.contactPct)}</td>
                  <td style={{ padding: '9px 6px', textAlign: 'right', color: C.mute }}>{r.results}</td>
                  <td style={{ padding: '9px 6px', textAlign: 'right', fontWeight: 800, opacity: r.results < 25 ? 0.55 : 1, color: r.results >= 25 && (r.xwoba ?? 0) >= 0.36 ? C.orangeText : C.ink }}>{f3(r.xwoba)}</td>
                  <td style={{ padding: '9px 6px', textAlign: 'right', fontWeight: 700, opacity: r.results < 25 ? 0.55 : 1 }}>{f3(r.woba)}</td>
                  <td style={{ padding: '9px 6px', textAlign: 'right' }}>{r.avgEv != null ? `${f1(r.avgEv)} mph` : '-'}</td>
                  <td style={{ padding: '9px 6px', textAlign: 'right', fontWeight: 700 }}>{r.batSpeed != null ? `${f1(r.batSpeed)} mph` : '-'}</td>
                  <td style={{ padding: '9px 6px', textAlign: 'right' }}>{r.attackAngle != null ? `${f1(r.attackAngle)}°` : '-'}</td>
                  <td style={{ padding: '9px 6px', textAlign: 'right', color: C.body }}>{r.contactDepthIn != null ? `${f1(r.contactDepthIn)}"` : '-'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p style={{ margin: '10px 0 0', fontSize: 11.5, color: C.mute }}>
        Contact depth measures inches in front of the hitter&apos;s body (higher = caught further out front). Results are plate appearances that ended on one of these pitches. Under 25 pitches or 25 results is greyed as a small sample. Contact% is 100 minus whiff%: a foul tip counts as a miss.
      </p>
    </section>
  )
}
