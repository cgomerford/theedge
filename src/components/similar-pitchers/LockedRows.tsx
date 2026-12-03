// src/components/similar-pitchers/LockedRows.tsx
//
// What a free reader sees where the rest of the comps would be: grey rows shaped like the real ones, with NO names, numbers or images. Nothing is blurred: the real rows are never sent to the browser for a free reader
// (src/lib/similar-pitchers/data.ts lockForFree), so there is nothing behind this to read. `count` is how many more a Pro reader sees. Server-renderable: no hooks.

import { C } from '@/components/team/ui'

export default function LockedRows({ count, what = 'pitchers' }: { count: number; what?: string }) {
  const rows = Math.min(4, Math.max(0, count))
  if (count <= 0) return null
  return (
    <div style={{ position: 'relative', marginTop: 6 }} role="note" aria-label={`${count} more ${what} are shown to Pro members`}>
      <div aria-hidden style={{ display: 'grid', gap: 6 }}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '26px 40px 1fr 52px', gap: 10, alignItems: 'center', border: `1px solid ${C.line}`, borderRadius: 6, background: '#fff', padding: '8px 12px', opacity: 1 - i * 0.18 }}>
            <div style={{ height: 12, borderRadius: 3, background: C.soft }} />
            <div style={{ height: 32, borderRadius: 6, background: C.soft }} />
            <div><div style={{ height: 12, width: `${62 - i * 7}%`, borderRadius: 3, background: C.line }} /><div style={{ height: 8, width: '80%', borderRadius: 3, background: C.soft, marginTop: 7 }} /></div>
            <div style={{ height: 22, borderRadius: 4, background: C.soft }} />
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 10 }}>
        <a href="/pricing" style={{ background: '#1A1A1A', color: '#fff', borderRadius: 4, padding: '10px 16px', fontWeight: 800, fontSize: 14, textDecoration: 'none', boxShadow: '0 2px 10px rgba(0,0,0,.18)', textAlign: 'center' }}>See {count} more {what} · Pro</a>
      </div>
    </div>
  )
}
