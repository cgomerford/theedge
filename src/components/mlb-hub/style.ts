// src/components/mlb-hub/style.ts
//
// The look the hub's section headers share (from the approved mockup): a small orange kicker with the mark, a 28px heading, and a rust underlined link on the right.
import type { CSSProperties } from 'react'

export const RUST = '#B83A0E'
export const PEACH = '#FDEEE6'
export const PEACH_LINE = '#F3D5C6'
export const kicker: CSSProperties = { margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: RUST }
export const h2: CSSProperties = { margin: '2px 0 0', fontSize: 28, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.1 }
export const sideTitle: CSSProperties = { margin: 0, fontSize: 18, fontWeight: 800 }
export const link: CSSProperties = { fontSize: 14, fontWeight: 800, color: RUST, textDecoration: 'underline', textUnderlineOffset: 3, whiteSpace: 'nowrap' }
export const head: CSSProperties = { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, margin: '0 0 10px' }
