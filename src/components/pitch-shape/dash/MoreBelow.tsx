'use client'

// src/components/pitch-shape/dash/MoreBelow.tsx
//
// A "More below" pill for the dashboard's right-hand column (George, 2026-12-11). The column runs past the bottom of the screen, and nothing on a phone or a laptop says so.
// Put at the END of the column: a marker sits at the column's end, and while that end is still below the visible part of the page the pill stays pinned to the bottom of the screen
// (position: sticky). When the end scrolls into view, or the page is already past it, the pill goes away. Tap it to scroll most of a screen down.
import { useEffect, useRef, useState } from 'react'

export default function MoreBelow() {
  const end = useRef<HTMLDivElement>(null)
  const [below, setBelow] = useState(false)
  useEffect(() => {
    const el = end.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setBelow(!e.isIntersecting && e.boundingClientRect.top > 0), { threshold: 0 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <>
      <div ref={end} aria-hidden style={{ height: 1, marginTop: -16 }} />
      <div className="mb-wrap" hidden={!below}>
        <button type="button" className="mb-pill" onClick={() => window.scrollBy({ top: Math.round(window.innerHeight * 0.7), behavior: 'smooth' })}>More charts below <span aria-hidden className="mb-arrow">↓</span></button>
      </div>
    </>
  )
}
