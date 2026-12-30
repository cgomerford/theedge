'use client'

// src/components/lab-profile/HitterUmpireAuditPanel.tsx
//
// Umpires, Walks He Should Have Got & ABS Challenge Audit inside Batting Lab Location Lab.
// Visualizes every missed called strike outside the rulebook zone (especially 3-ball missed walks
// and 2-strike ring-ups), gifted balls inside the zone, and ABS challenge coordinates.

import { useMemo, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import type { HitterUmpireAudit, MissedCallPoint } from '@/lib/lab-profile/hitter-umpires'

type FilterKind = 'all' | 'missed_walk' | 'robbed_k' | 'gifted_ball'

export default function HitterUmpireAuditPanel({
  audit,
  name,
}: {
  audit: HitterUmpireAudit
  name: string
}) {
  const [filter, setFilter] = useState<FilterKind>('all')
  const [picked, setPicked] = useState<MissedCallPoint | null>(audit.missedWalkLog[0] ?? audit.points[0] ?? null)

  const visible = useMemo(() => {
    if (filter === 'all') return audit.points
    return audit.points.filter(p => p.kind === filter)
  }, [audit.points, filter])

  // True 1:1 physical aspect ratio portrait strike zone:
  // Rulebook width = 17 in = 1.417 ft (-0.708..+0.708 ft); height = 2.00 ft (normZ 0..1 mapped to 1.5..3.5 ft).
  // Unified scale pxPerFt = 88 on both X and Z so the zone is a properly proportioned portrait rectangle (125 x 176 px).
  const W = 300
  const H = 340
  const PX_PER_FT = 88
  const CX = W / 2
  const Z_CENTER_FT = 2.5
  const CY = 158
  const sx = (pxFt: number) => CX + Math.max(-1.55, Math.min(1.55, pxFt)) * PX_PER_FT
  const syFt = (zFt: number) => CY - (zFt - Z_CENTER_FT) * PX_PER_FT
  const sy = (nz: number) => syFt(1.5 + Math.max(-0.55, Math.min(1.55, nz)) * 2.0)

  const colorOf = (k: MissedCallPoint['kind']) => {
    if (k === 'missed_walk') return '#E8622C'
    if (k === 'robbed_k') return '#DC2626'
    if (k === 'gifted_ball') return '#2B6CB0'
    return '#D97706'
  }

  return (
    <section style={{ border: `1px solid ${C.line}`, borderTop: `2px solid ${C.orange}`, borderRadius: 8, padding: 18, background: '#FFFFFF', fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>
            Umpire Audit · Walks He Should Have Got &amp; ABS ({audit.season})
          </div>
          <h2 style={{ margin: '4px 0 4px', fontSize: 20, fontWeight: 800, letterSpacing: '-.015em' }}>
            Borderline calls &amp; missed walks against {name}
          </h2>
          <p style={{ margin: 0, fontSize: 12.5, color: C.mute }}>
            Graded across {audit.takenPitches.toLocaleString()} taken pitches against the rulebook strike zone (8.5&quot; half-plate + 1.45&quot; ball radius).
          </p>
        </div>

        <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 3, padding: 3, background: C.sand, border: `1px solid ${C.line}`, borderRadius: 8 }}>
          {([
            ['all', `All (${audit.points.length})`],
            ['missed_walk', `3-Ball Misses (${audit.missedWalksTotal})`],
            ['robbed_k', `Robbed K (${audit.robbedStrikeouts})`],
            ['gifted_ball', `Gifted Balls (${audit.giftedBallsInside})`],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
              style={{
                minHeight: 38,
                padding: '0 10px',
                border: 0,
                borderRadius: 6,
                background: filter === k ? '#FFFFFF' : 'transparent',
                outline: filter === k ? `1px solid ${C.lineStrong}` : 'none',
                fontFamily: 'inherit',
                fontSize: 12,
                fontWeight: filter === k ? 800 : 600,
                color: filter === k ? C.ink : C.body,
                cursor: 'pointer',
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* 5-Tile KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 16 }}>
        {[
          { l: 'Walks he should have got', v: String(audit.missedWalksTotal), sub: `${audit.missedWalksCostOut} turned into outs`, tone: C.orangeText },
          { l: 'Outside called strikes', v: String(audit.outsideCalledStrikes), sub: `${audit.outsideClearMisses} clear (>= 1.0" out)`, tone: C.ink },
          { l: 'Robbed 2-strike ring-ups', v: String(audit.robbedStrikeouts), sub: `Avg miss ${audit.avgMissInches != null ? `${audit.avgMissInches}"` : '-'}`, tone: '#DC2626' },
          { l: 'Gifted balls inside', v: String(audit.giftedBallsInside), sub: `Net favor ${audit.netFavor >= 0 ? '+' : ''}${audit.netFavor}`, tone: C.blueText },
          { l: 'ABS Challenges', v: `${audit.absSummary.overturned}/${audit.absSummary.total}`, sub: `Batter won ${audit.absSummary.batterWon}/${audit.absSummary.batterChallenges}`, tone: C.ink },
        ].map(k => (
          <div key={k.l} style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px', background: C.soft }}>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>{k.l}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: k.tone, lineHeight: 1.15, marginTop: 4 }}>{k.v}</div>
            <div style={{ fontSize: 11.5, color: C.body, marginTop: 2 }}>{k.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 360px) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
        {/* Normalized Catcher's-View Missed Call Zone Plot */}
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: '#FFFFFF' }}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Normalized strike zone missed calls">
            <rect x={0} y={0} width={W} height={H} fill="#F9F9FB" rx={6} />
            {/* Rulebook ball-touch tolerance dashed box (+1.45 in = 0.121 ft all around) */}
            <rect
              x={sx(-0.829)}
              y={syFt(3.621)}
              width={sx(0.829) - sx(-0.829)}
              height={syFt(1.379) - syFt(3.621)}
              fill="none"
              stroke={C.lineStrong}
              strokeDasharray="4 3"
              strokeWidth={1}
            />
            {/* Exact 17 in x 24 in portrait rulebook strike zone rectangle */}
            <rect
              x={sx(-0.708)}
              y={syFt(3.5)}
              width={sx(0.708) - sx(-0.708)}
              height={syFt(1.5) - syFt(3.5)}
              fill="#FFFFFF"
              stroke={C.ink}
              strokeWidth={1.8}
            />
            {/* 3x3 internal grid */}
            {[1, 2].map(i => {
              const x1 = sx(-0.708), x2 = sx(0.708), y1 = syFt(3.5), y2 = syFt(1.5)
              return (
                <g key={i} stroke={C.line} strokeWidth={0.8}>
                  <line x1={x1 + ((x2 - x1) * i) / 3} y1={y1} x2={x1 + ((x2 - x1) * i) / 3} y2={y2} />
                  <line x1={x1} y1={y1 + ((y2 - y1) * i) / 3} x2={x2} y2={y1 + ((y2 - y1) * i) / 3} />
                </g>
              )
            })}
            {/* Aligned 17-inch home plate directly beneath strike zone */}
            <polygon
              points={`${sx(-0.708)},${H - 36} ${sx(0.708)},${H - 36} ${sx(0.708)},${H - 27} ${sx(0)},${H - 16} ${sx(-0.708)},${H - 27}`}
              fill="#E8E8ED"
              stroke={C.mute}
              strokeWidth={1}
            />

            {visible.map((pt, i) => {
              const on = picked === pt
              return (
                <circle
                  key={`${pt.gamePk}-${pt.atBatNumber}-${pt.pitchNumber}-${i}`}
                  cx={sx(pt.plateX)}
                  cy={sy(pt.normZ)}
                  r={on ? 6.5 : pt.kind === 'missed_walk' ? 5 : 4}
                  fill={colorOf(pt.kind)}
                  fillOpacity={on ? 1 : 0.82}
                  stroke={on ? C.ink : '#FFFFFF'}
                  strokeWidth={on ? 1.8 : 0.8}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setPicked(pt)}
                >
                  <title>{`${pt.gameDate ?? ''} · ${pt.balls}-${pt.strikes} ${pt.pitchType ?? ''} · ${pt.edgeIn >= 0 ? `+${pt.edgeIn}" outside` : `${Math.abs(pt.edgeIn)}" inside`}`}</title>
                </circle>
              )
            })}
          </svg>

          {picked && (
            <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 6, border: `1px solid ${C.line}`, background: C.soft, fontSize: 12.5 }}>
              <div style={{ fontWeight: 800, color: colorOf(picked.kind) }}>
                {picked.kind === 'missed_walk'
                  ? 'Missed Walk (3-Ball Called Strike)'
                  : picked.kind === 'robbed_k'
                    ? 'Robbed 2-Strike Call'
                    : picked.kind === 'gifted_ball'
                      ? 'Gifted Ball Inside Zone'
                      : 'Outside Called Strike'}
              </div>
              <div style={{ color: C.ink, marginTop: 2 }}>
                {picked.gameDate ?? ''} · Count <b>{picked.balls}-{picked.strikes}</b> · {picked.pitchType ?? 'Pitch'} {picked.velo ? `${picked.velo.toFixed(1)} mph` : ''}
              </div>
              <div style={{ color: C.body, marginTop: 2 }}>
                {picked.edgeIn >= 0 ? `${picked.edgeIn.toFixed(1)} in outside rulebook edge` : `${Math.abs(picked.edgeIn).toFixed(1)} in inside rulebook zone`} · PA ended in <b>{picked.paOutcome ? picked.paOutcome.replace(/_/g, ' ') : 'ongoing'}</b>
              </div>
            </div>
          )}
        </div>

        {/* Missed-Walk & Robbed-K Ledger */}
        <div style={{ overflowX: 'auto' }}>
          <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
            High-Impact Missed Calls ({audit.missedWalkLog.length} 3-ball &amp; 2-strike calls)
          </div>
          {audit.missedWalkLog.length === 0 ? (
            <p style={{ fontSize: 13, color: C.mute }}>No 3-ball or 2-strike called strikes outside the rulebook zone on file for {audit.season}.</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 11 }}>
                  <th style={{ textAlign: 'left', padding: '7px 6px' }}>Date</th>
                  <th style={{ textAlign: 'left', padding: '7px 6px' }}>Type</th>
                  <th style={{ textAlign: 'right', padding: '7px 6px' }}>Count</th>
                  <th style={{ textAlign: 'left', padding: '7px 6px' }}>Pitch</th>
                  <th style={{ textAlign: 'right', padding: '7px 6px' }}>Miss</th>
                  <th style={{ textAlign: 'left', padding: '7px 6px' }}>PA Outcome</th>
                </tr>
              </thead>
              <tbody>
                {audit.missedWalkLog.slice(0, 18).map((m, i) => (
                  <tr
                    key={`${m.gamePk}-${m.atBatNumber}-${m.pitchNumber}-${i}`}
                    onClick={() => setPicked(m)}
                    style={{ cursor: 'pointer', borderTop: `1px solid ${C.line}`, background: picked === m ? C.orangeTint : '#FFFFFF' }}
                  >
                    <td style={{ padding: '7px 6px', whiteSpace: 'nowrap' }}>{m.gameDate ?? '-'}</td>
                    <td style={{ padding: '7px 6px', fontWeight: 800, color: colorOf(m.kind) }}>
                      {m.kind === 'missed_walk' ? 'Missed walk' : 'Robbed K'}
                    </td>
                    <td style={{ padding: '7px 6px', textAlign: 'right', fontWeight: 700 }}>{m.balls}-{m.strikes}</td>
                    <td style={{ padding: '7px 6px' }}>{m.pitchType ?? '-'} {m.velo ? `${m.velo.toFixed(1)}` : ''}</td>
                    <td style={{ padding: '7px 6px', textAlign: 'right', fontWeight: 800 }}>+{m.edgeIn.toFixed(1)}&quot;</td>
                    <td style={{ padding: '7px 6px', color: C.body }}>{m.paOutcome ? m.paOutcome.replace(/_/g, ' ') : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  )
}
