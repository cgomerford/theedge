'use client'

// src/components/game-cockpit/ParkSprayCard.tsx
//
// Minimalist SVG Baseball Outfield Spray & Ballpark Run Environment Card.
// Uses parkHits.direction (left/center/right) + parkHits.kinds (1B/2B/3B/HR ranks)
// + park.index (75-125 diverging run factor scale, 100 = MLB average).
// Zero pills, zero thick colored left-border stripes, Red Hat Display only, 360px mobile-safe.

import { C, SANS } from '@/components/team/ui'

const BORDER = '#ECE8E0'
const NAVY = '#0D3B66'
const INK_RULE = '#1A1A1A'

export type ParkProfileData = {
  venueName: string
  roofNote: string | null
  parkSummary: string
  index: number | null
  seasons: string | null
  games: number | null
  direction: { left: number; center: number; right: number } | null
  kinds: {
    single: { perGame: number; rank: number; of: number }
    double: { perGame: number; rank: number; of: number }
    triple: { perGame: number; rank: number; of: number }
    hr: { perGame: number; rank: number; of: number }
  } | null
}

function sectorFill(pct: number): { fill: string; text: string } {
  if (pct > 34.5) return { fill: 'rgba(255, 87, 34, 0.24)', text: '#C83B0E' }
  if (pct < 32.0) return { fill: 'rgba(13, 59, 102, 0.14)', text: NAVY }
  return { fill: '#EFECE4', text: '#231F1B' }
}

export default function ParkSprayCard({ park }: { park: ParkProfileData }) {
  const dir = park.direction
  const totalHits = dir ? dir.left + dir.center + dir.right : 0
  const hasDir = Boolean(dir && totalHits > 0)

  const leftPct = hasDir && dir ? (dir.left / totalHits) * 100 : 33.3
  const centerPct = hasDir && dir ? (dir.center / totalHits) * 100 : 33.3
  const rightPct = hasDir && dir ? (dir.right / totalHits) * 100 : 33.3

  const lfTone = sectorFill(leftPct)
  const cfTone = sectorFill(centerPct)
  const rfTone = sectorFill(rightPct)

  // SVG Outfield fan centered at home plate (140, 188), radius 156, spanning -135 deg (LF line) to -45 deg (RF line)
  const cx = 140
  const cy = 188
  const r = 156
  const pt = (deg: number, rad = r) => {
    const a = (deg * Math.PI) / 180
    return `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`
  }
  const wedge = (d1: number, d2: number) =>
    `M ${cx},${cy} L ${pt(d1)} A ${r},${r} 0 0,1 ${pt(d2)} Z`

  return (
    <div
      style={{
        background: '#FFFFFF',
        border: `1px solid ${BORDER}`,
        borderRadius: 10,
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
        minWidth: 0,
      }}
    >
      <div>
        <div style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
          Ballpark Spray &amp; Run Profile
        </div>
        <div style={{ fontSize: 15, fontWeight: 900, color: C.ink, marginTop: 2 }}>
          {park.venueName}
        </div>
        {park.roofNote && (
          <div style={{ fontSize: 12, color: C.mute }}>{park.roofNote}</div>
        )}
      </div>

      {/* Minimalist Outfield Spray Fan */}
      {hasDir ? (
        <div style={{ background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 8, padding: '10px 10px 6px' }}>
          <svg
            viewBox="0 0 280 202"
            role="img"
            aria-label={`Hit spray distribution at ${park.venueName}: Left ${leftPct.toFixed(0)}%, Center ${centerPct.toFixed(0)}%, Right ${rightPct.toFixed(0)}%`}
            style={{ width: '100%', maxWidth: 280, height: 'auto', display: 'block', margin: '0 auto' }}
          >
            {/* Three 30-degree outfield sectors: LF (-135..-105), CF (-105..-75), RF (-75..-45) */}
            <path d={wedge(-135, -105)} fill={lfTone.fill} stroke="#FFFFFF" strokeWidth={2} />
            <path d={wedge(-105, -75)} fill={cfTone.fill} stroke="#FFFFFF" strokeWidth={2} />
            <path d={wedge(-75, -45)} fill={rfTone.fill} stroke="#FFFFFF" strokeWidth={2} />

            {/* Outer outfield wall arc */}
            <path d={`M ${pt(-135)} A ${r},${r} 0 0,1 ${pt(-45)}`} fill="none" stroke="#C5BDB0" strokeWidth={1.5} />

            {/* Subtle infield diamond */}
            <polygon
              points={`${cx},${cy} ${pt(-135, 58)} ${pt(-90, 82)} ${pt(-45, 58)}`}
              fill="rgba(255,255,255,0.68)"
              stroke="#CFC8BB"
              strokeWidth={1.2}
            />
            <circle cx={cx} cy={cy - 41} r={3} fill="#C5BDB0" />

            {/* Sector percentages */}
            <text x={78} y={96} textAnchor="middle" fontSize={10} fontWeight={800} fill={lfTone.text}>LEFT</text>
            <text x={78} y={113} textAnchor="middle" fontSize={16} fontWeight={900} fill={lfTone.text}>{leftPct.toFixed(0)}%</text>

            <text x={140} y={66} textAnchor="middle" fontSize={10} fontWeight={800} fill={cfTone.text}>CENTER</text>
            <text x={140} y={83} textAnchor="middle" fontSize={16} fontWeight={900} fill={cfTone.text}>{centerPct.toFixed(0)}%</text>

            <text x={202} y={96} textAnchor="middle" fontSize={10} fontWeight={800} fill={rfTone.text}>RIGHT</text>
            <text x={202} y={113} textAnchor="middle" fontSize={16} fontWeight={900} fill={rfTone.text}>{rightPct.toFixed(0)}%</text>
          </svg>
          <div style={{ fontSize: 11, color: C.mute, textAlign: 'center', marginTop: 2 }}>
            Share of hits by field · n = {totalHits.toLocaleString()} hits{park.games ? ` (${park.games} games)` : ''}
          </div>
        </div>
      ) : null}

      {/* 4-Column Hit-Type Rank Strip */}
      {park.kinds && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', borderTop: `1px solid ${BORDER}`, borderBottom: `1px solid ${BORDER}`, padding: '8px 0', gap: 6 }}>
          {(
            [
              { label: '1B', item: park.kinds.single },
              { label: '2B', item: park.kinds.double },
              { label: '3B', item: park.kinds.triple },
              { label: 'HR', item: park.kinds.hr },
            ] as const
          ).map(({ label, item }) => {
            const rankColor = item.rank <= 10 ? C.orangeText : item.rank >= item.of - 9 ? NAVY : C.ink
            return (
              <div key={label} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: C.mute }}>{label}/G</div>
                <div style={{ fontSize: 14, fontWeight: 900, color: C.ink }}>{item.perGame.toFixed(2)}</div>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: rankColor }}>
                  #{item.rank}/{item.of}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Diverging Park Run Factor Scale (75 to 125, 100 = MLB avg) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontSize: 12.5, color: C.body, lineHeight: 1.45 }}>
          {park.parkSummary}
        </div>
        {park.index != null && (() => {
          const clamped = Math.max(75, Math.min(125, park.index))
          const pos = ((clamped - 75) / 50) * 100
          return (
            <div>
              <div style={{ position: 'relative', height: 10, background: 'linear-gradient(90deg, #D9E6F5 0%, #EDE9E0 50%, #FDE2D7 100%)', borderRadius: 4 }}>
                <div aria-hidden style={{ position: 'absolute', left: '50%', top: -3, bottom: -3, width: 1.5, background: '#6E665C' }} />
                <div
                  aria-hidden
                  style={{
                    position: 'absolute',
                    left: `calc(${pos}% - 6px)`,
                    top: -2,
                    width: 12,
                    height: 14,
                    borderRadius: 3,
                    background: clamped >= 103 ? C.orange : clamped <= 97 ? NAVY : INK_RULE,
                    border: '2px solid #FFFFFF',
                  }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: C.mute, marginTop: 4 }}>
                <span>75 · Pitcher</span>
                <span>100 · Avg</span>
                <span>125 · Hitter</span>
              </div>
            </div>
          )
        })()}
      </div>
    </div>
  )
}
