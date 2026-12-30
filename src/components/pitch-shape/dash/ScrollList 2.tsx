'use client'

// src/components/pitch-shape/dash/ScrollList.tsx
//
// A list that scrolls inside its card (George, 2026-12-11: "make sure there are visual clues on the right that there is more info; users may not know to scroll"). While rows are hidden
// below the visible part, a "↓ N more" pill sits over the bottom edge (tap it to scroll a page down); it goes away at the bottom. Rows are the list's direct children.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

export default function ScrollList({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null)
  const [more, setMore] = useState(0)
  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    const bottom = el.scrollTop + el.clientHeight
    let n = 0
    for (const c of Array.from(el.children) as HTMLElement[]) if (c.offsetTop + c.offsetHeight / 2 > bottom + 1) n++
    setMore(n)
  }, [])
  useEffect(() => {
    measure()
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure, children])
  return (
    <div className="sl">
      <ul ref={ref} className={className} onScroll={measure}>{children}</ul>
      {more > 0 && <button type="button" className="sl-more" onClick={() => ref.current?.scrollBy({ top: ref.current.clientHeight * 0.8, behavior: 'smooth' })}>↓ {more} more</button>}
    </div>
  )
}
