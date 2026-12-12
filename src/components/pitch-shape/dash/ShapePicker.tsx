'use client'

// src/components/pitch-shape/dash/ShapePicker.tsx
//
// The ride / run boxes on the Shape charts view (George, 2026-12-11): typing a shape updates the page by itself, with no "Show this shape" button.
// After a short pause (or Enter) the address changes with router.replace inside a transition, so the old charts stay on screen, dimmed, with a spinner beside the boxes
// until the new ones arrive. The state of the page lives in the address as before, so the link still copies and the Back button is not filled with every keystroke.
import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

export default function ShapePicker({ base, fixed, ivb, hb }: { base: string; /** the other settings in the address (view, type, hand, w, m), already filtered to the non-default ones */ fixed: Record<string, string>; ivb: number; hb: number }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [ride, setRide] = useState(String(ivb)), [run, setRun] = useState(String(hb))
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // a new shape from a tile, a link or Back: show it in the boxes
  useEffect(() => { setRide(String(ivb)); setRun(String(hb)) }, [ivb, hb])
  // the page dims while the new charts load (the rule is in dashCss)
  useEffect(() => {
    const el = document.documentElement
    if (pending) el.setAttribute('data-shape-pending', '1'); else el.removeAttribute('data-shape-pending')
    return () => el.removeAttribute('data-shape-pending')
  }, [pending])
  const go = (r: string, u: string) => {
    const a = Number(r), b = Number(u)
    if (r.trim() === '' || u.trim() === '' || !Number.isFinite(a) || !Number.isFinite(b)) return
    if (a === ivb && b === hb) return
    const q = new URLSearchParams(fixed)
    q.set('ivb', String(Math.round(a * 10) / 10)); q.set('hb', String(Math.round(b * 10) / 10))
    start(() => router.replace(`${base}?${q.toString()}`, { scroll: false }))
  }
  const later = (r: string, u: string) => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => go(r, u), 450) }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  return (
    <div className="psd-dial sp-row" role="group" aria-label="Choose a shape">
      <label>Ride (in)<input type="number" step="0.1" inputMode="decimal" value={ride} onChange={e => { setRide(e.target.value); later(e.target.value, run) }} onKeyDown={e => { if (e.key === 'Enter') { if (timer.current) clearTimeout(timer.current); go(ride, run) } }} /></label>
      <label>Run, arm side (in)<input type="number" step="0.1" inputMode="decimal" value={run} onChange={e => { setRun(e.target.value); later(ride, e.target.value) }} onKeyDown={e => { if (e.key === 'Enter') { if (timer.current) clearTimeout(timer.current); go(ride, run) } }} /></label>
      <span className="sp-status" role="status" aria-live="polite">{pending ? <><i className="sp-spin" aria-hidden />Updating the charts…</> : 'Updates as you type'}</span>
    </div>
  )
}
