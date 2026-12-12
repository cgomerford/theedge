'use client'

// src/components/BaseTrot.tsx
//
// The site's one loading cue for anything that fetches data (Suspense fallbacks and loading.tsx files pass `what`): a runner in the lab's orange trots around a small diamond (home, first, second, third, home) while a line of patter changes every few seconds.
// Pure drawing and timers, no data. Held still (and the lines kept) for visitors who prefer reduced motion.
import { useEffect, useState } from 'react'
import { C } from '@/components/team/ui'

const LINES = [
  'We’re just walking to first base…',
  'Taking a wide turn at first. The data is still in the dugout.',
  'Eyeing second. Counting every pitch, one at a time.',
  'Stealing a look at the platoon splits…',
  'Rounding third and heading for home.',
  'Waiting for the umpire to confirm the data crossed the plate.',
]
// home (50, 88), first (88, 50), second (50, 12), third (12, 50), a little rounded
const PATH = 'M50 88 L88 50 L50 12 L12 50 L50 88'

/** `note` replaces the default "This one takes a few seconds." with what the wait is and how long it runs; past 3 seconds a running count of seconds shows, so a long read never looks stuck. */
export default function BaseTrot({ what = 'the breakdown', note }: { what?: string; note?: string }) {
  const [i, setI] = useState(0)
  const [secs, setSecs] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI(v => (v + 1) % LINES.length), 3200)
    const start = Date.now(), s = setInterval(() => setSecs(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => { clearInterval(t); clearInterval(s) }
  }, [])
  return (
    <div role="status" aria-live="polite" style={{ display: 'flex', alignItems: 'center', gap: 16, background: C.soft, borderRadius: 6, padding: '14px 18px', margin: '8px 0' }}>
      <svg viewBox="0 0 100 100" width={84} height={84} aria-hidden style={{ flex: '0 0 auto' }}>
        <path d={PATH} fill="#C9E0AE" stroke="#fff" strokeWidth={2} />
        {[[50, 88], [88, 50], [50, 12], [12, 50]].map(([x, y], k) => <rect key={k} x={x - 5} y={y - 5} width={10} height={10} fill="#fff" stroke="#8a8275" strokeWidth={1.5} transform={`rotate(45 ${x} ${y})`} />)}
        <g>
          <circle r={7} fill={C.orange} stroke="#fff" strokeWidth={2} />
          <path d="M-3 9 L-6 15 M3 9 L6 15" stroke={C.orange} strokeWidth={2.5} strokeLinecap="round" />
          <animateMotion dur="5.5s" repeatCount="indefinite" path={PATH} rotate="0" />
        </g>
      </svg>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>{LINES[i]}</div>
        <div style={{ fontSize: 13, color: C.body, marginTop: 4, lineHeight: 1.5 }}>Reading {what}. {note ?? 'This one takes a few seconds.'}{secs >= 3 && <span style={{ color: C.mute, fontVariantNumeric: 'tabular-nums' }}> · {secs}s</span>}</div>
      </div>
    </div>
  )
}
