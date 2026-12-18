'use client'

// src/components/BaseTrot.tsx
//
// The site's one loading cue for anything that fetches data (Suspense fallbacks and loading.tsx files pass `what`).
// The file keeps its old name so the ~20 call sites need no change; it is now a skeleton, not the old diamond animation.
// A white card with a 2px orange indeterminate bar on top, grey placeholder rows shaped like a card/table, and one plain line saying what is being read.
// Only brand tokens (C). Past 3 seconds a running count shows so a long read never looks stuck. Motion stops for visitors who prefer reduced motion.
import { useEffect, useState } from 'react'
import { C, SANS } from '@/components/team/ui'

/** `note` replaces the default "This one takes a few seconds." with what the wait is and how long it runs. */
export default function BaseTrot({ what = 'the breakdown', note, rows = 4 }: { what?: string; note?: string; rows?: number }) {
  const [secs, setSecs] = useState(0)
  useEffect(() => {
    const start = Date.now()
    const s = setInterval(() => setSecs(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(s)
  }, [])
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="bt-card" style={{ position: 'relative', overflow: 'hidden', background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 16, margin: '8px 0', fontFamily: SANS }}>
      <style>{`
        .bt-bar{position:absolute;top:0;left:0;height:2px;width:100%;background:${C.orange};transform-origin:left;animation:btbar 1.4s ease-in-out infinite}
        .bt-sk{background:${C.soft};border-radius:6px;animation:btpulse 1.4s ease-in-out infinite}
        @keyframes btbar{0%{transform:scaleX(.05)}60%{transform:scaleX(.8)}100%{transform:scaleX(.98);opacity:.4}}
        @keyframes btpulse{50%{opacity:.45}}
        @media (prefers-reduced-motion:reduce){.bt-bar,.bt-sk{animation:none}.bt-bar{transform:scaleX(.5)}}
      `}</style>
      <div className="bt-bar" aria-hidden />
      <div style={{ fontSize: 13, fontWeight: 600, color: C.body, lineHeight: 1.5 }}>
        Reading {what}. {note ?? 'This one takes a few seconds.'}
        {secs >= 3 && <span style={{ color: C.mute, fontVariantNumeric: 'tabular-nums' }}> · {secs}s</span>}
      </div>
      <div aria-hidden style={{ marginTop: 12 }}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="bt-sk" style={{ height: 14, margin: '8px 0', width: `${96 - (i % 3) * 12}%`, animationDelay: `${i * 0.1}s` }} />
        ))}
      </div>
    </div>
  )
}
