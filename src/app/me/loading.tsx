// src/app/me/loading.tsx
//
// Instant skeleton matching the new Pitching-Lab-style My x9Lab Nerve Centre
// (5px orange top-border command stage, 176px left rail, white hairline boards)
// so sign-in -> /me renders immediately with zero layout shift.
import { C, SANS } from '@/components/team/ui'

const BLOCK = { background: C.sand, borderRadius: 4 } as const

export default function MeLoading() {
  return (
    <main aria-busy="true" aria-live="polite" style={{ background: C.cream, minHeight: '100vh', fontFamily: SANS }}>
      <style>{`
        .ml-wrap{width: 100%; box-sizing: border-box;margin:0 auto;padding:24px 16px 80px}
        @media(min-width:640px){.ml-wrap{padding:24px 24px 80px}}
        @media(min-width:1024px){.ml-wrap{padding:24px 32px 80px}}
        .ml-stage{background:${C.card};border:1px solid ${C.line};border-top:5px solid ${C.orange};border-radius:6px;padding:22px 24px;margin-bottom:20px}
        .ml-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:18px;padding-top:14px;border-top:1px solid ${C.line}}
        .ml-grid{display:grid;grid-template-columns:176px minmax(0,1fr);gap:16px;align-items:start}
        .ml-rail{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:12px;display:grid;gap:10px}
        .ml-cards{display:grid;gap:16px}
        .ml-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:18px;display:grid;gap:12px}
        @media(max-width:899px){.ml-grid{grid-template-columns:minmax(0,1fr)}.ml-rail{display:none}.ml-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
      `}</style>
      <div className="ml-wrap">
        <div className="ml-stage">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 52, height: 52, borderRadius: 6, background: C.orange, color: '#fff', fontWeight: 800, fontSize: 18, display: 'grid', placeItems: 'center' }}>x9</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 28, fontWeight: 800, color: C.ink, letterSpacing: '-0.02em', lineHeight: 1.1 }}>My x9Lab</div>
              <div style={{ fontSize: 13, color: C.mute, marginTop: 4 }}>Loading your trading desk, roster map, pitch shape logs, and saved analysis…</div>
            </div>
          </div>
          <div className="ml-kpis">
            {[0, 1, 2, 3].map(i => (
              <div key={i} style={{ display: 'grid', gap: 6 }}>
                <div style={{ ...BLOCK, height: 11, width: '48%' }} />
                <div style={{ ...BLOCK, height: 24, width: '36%' }} />
              </div>
            ))}
          </div>
        </div>

        <div className="ml-grid">
          <div className="ml-rail">
            {[0, 1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} style={{ ...BLOCK, height: 24, width: i % 3 === 0 ? '55%' : '85%' }} />
            ))}
          </div>
          <div className="ml-cards">
            {[0, 1, 2].map(i => (
              <div key={i} className="ml-card">
                <div style={{ ...BLOCK, height: 12, width: '18%' }} />
                <div style={{ ...BLOCK, height: 20, width: '38%' }} />
                <div style={{ ...BLOCK, height: 96, width: '100%' }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  )
}
