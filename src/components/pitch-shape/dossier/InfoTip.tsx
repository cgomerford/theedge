'use client'
// src/components/pitch-shape/dossier/InfoTip.tsx
//
// Uniform, accessible info button (i) for every Pitch Shape Lab card & metric.
// Tap/click opens a crisp popover explaining What it shows, How it is calculated, and Why it matters.
// Zero clutter until opened; >=34px tap target; Escape or outside tap closes cleanly.

import { useEffect, useRef, useState } from 'react'
import { C } from '@/components/team/ui'

export default function InfoTip({
  title,
  what,
  how,
  why,
  align = 'right',
}: {
  title: string
  what: string
  how?: string
  why?: string
  align?: 'left' | 'right'
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <span ref={wrapRef} className="sd-info-wrap" onClick={e => e.stopPropagation()}>
      <button
        type="button"
        className="sd-info-btn"
        aria-label={`How ${title} is calculated`}
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
      >
        i
      </button>
      {open && (
        <div className={`sd-info-pop${align === 'left' ? ' left' : ''}`} role="dialog" aria-label={title}>
          <div className="sd-info-head">
            <b>{title}</b>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close">×</button>
          </div>
          <div className="sd-info-row">
            <span className="k">What</span>
            <p>{what}</p>
          </div>
          {how && (
            <div className="sd-info-row">
              <span className="k">Formula</span>
              <p>{how}</p>
            </div>
          )}
          {why && (
            <div className="sd-info-row">
              <span className="k" style={{ color: C.orangeText }}>Shape Link</span>
              <p>{why}</p>
            </div>
          )}
        </div>
      )}
    </span>
  )
}
