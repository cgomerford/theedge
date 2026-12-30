// src/components/dev/OvernightHighlight.tsx
//
// Localhost-only visual highlight for features built overnight for George's morning review.
// Renders nothing in production builds so review markers never leak to live users.
import type { ReactNode } from 'react'
import Link from 'next/link'

export type OvernightTone = 'new' | 'calibration' | 'upgrade'

const PALETTE: Record<OvernightTone, { border: string; top: string; bg: string; label: string; tag: string }> = {
  new: {
    border: '#10B981',
    top: '#059669',
    bg: 'color-mix(in srgb, #10B981 7%, #FFFFFF)',
    label: '#047857',
    tag: 'BUILT OVERNIGHT · NEW',
  },
  calibration: {
    border: '#F59E0B',
    top: '#D97706',
    bg: 'color-mix(in srgb, #F59E0B 9%, #FFFFFF)',
    label: '#B45309',
    tag: 'BUILT OVERNIGHT · CALIBRATION REQUIRED (DO NOT SHIP)',
  },
  upgrade: {
    border: '#2B6CB0',
    top: '#1E4E8C',
    bg: 'color-mix(in srgb, #2B6CB0 7%, #FFFFFF)',
    label: '#1E4E8C',
    tag: 'BUILT OVERNIGHT · UPGRADED',
  },
}

export default function OvernightHighlight({
  tone = 'new',
  title,
  summary,
  children,
}: {
  tone?: OvernightTone
  title: string
  summary: string
  children?: ReactNode
}) {
  if (process.env.NODE_ENV !== 'development') {
    return children ? <>{children}</> : null
  }
  const p = PALETTE[tone]
  return (
    <div
      style={{
        border: `1px solid ${p.border}`,
        borderTop: `3px solid ${p.top}`,
        borderRadius: 8,
        background: p.bg,
        padding: children ? 14 : '10px 14px',
        marginBottom: 16,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: '6px 14px',
          marginBottom: children ? 12 : 0,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <span
            style={{
              fontSize: 10,
              fontWeight: 800,
              letterSpacing: '.14em',
              textTransform: 'uppercase',
              color: p.label,
              marginRight: 10,
            }}
          >
            {p.tag}
          </span>
          <b style={{ fontSize: 13.5, color: '#1D1D1F' }}>{title}</b>
          <span style={{ fontSize: 12.5, color: '#4A4A4F', marginLeft: 8 }}>{summary}</span>
        </div>
        <Link
          href="/mlb/overnight-review"
          style={{
            fontSize: 12,
            fontWeight: 800,
            color: p.label,
            textDecoration: 'underline',
            textUnderlineOffset: 3,
            whiteSpace: 'nowrap',
          }}
        >
          All overnight builds →
        </Link>
      </div>
      {children}
    </div>
  )
}
