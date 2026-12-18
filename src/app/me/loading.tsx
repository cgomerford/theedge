// src/app/me/loading.tsx
//
// Shown at once while /me builds (the page is force-dynamic and reads follows, form signals and the league table).
// Without it the browser sat on the previous page with no feedback until the whole render finished. Static markup only: no data, no numbers.
import { C, CARD, EYEBROW, SANS } from '@/components/me/ui'

const BLOCK = { background: C.sand, borderRadius: 6 } as const

export default function MeLoading() {
  return (
    <main aria-busy="true" aria-live="polite" style={{ background: C.cream, minHeight: '100vh', fontFamily: SANS }}>
      <style>{`
        .me-load-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
        @media (max-width:900px){.me-load-grid{grid-template-columns:1fr}}
      `}</style>
      <div style={{ maxWidth: 1800, margin: '0 auto', padding: '48px 32px' }}>
        <div style={EYEBROW}>My x9Lab</div>
        <div style={{ fontSize: 30, fontWeight: 800, color: C.ink, letterSpacing: '-0.01em', marginTop: 8 }}>Opening your dashboard…</div>
        <div style={{ fontSize: 13, color: C.mute, marginTop: 8 }}>Pulling your follows, form signals and league ranks.</div>
        <div className="me-load-grid" style={{ marginTop: 32 }}>
          {[0, 1, 2].map(i => (
            <div key={i} style={{ ...CARD, padding: 16, display: 'grid', gap: 12 }}>
              <div style={{ ...BLOCK, height: 16, width: '40%' }} />
              <div style={{ ...BLOCK, height: 48 }} />
              <div style={{ ...BLOCK, height: 12, width: '70%' }} />
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
