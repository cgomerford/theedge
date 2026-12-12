'use client'
// src/components/me/v3/CrossFilterCanvas.tsx
//
// The half-width column freed by merging the two feeds. Section 4 puts the interactive visualization here;
// for now it is wired to activeSelection and draws the selected signal's evidence honestly: for each
// packet, the season prior, the outing (observed) and the sample-weighted estimate θ̂ on one scale.

import { useWorkspace } from '@/store/workspaceStore'
import type { InboxItem } from '@/lib/me-workspace/inbox'
import type { SignalEvidencePacket } from '@/lib/me-workspace/evidence'
import { C, SANS, dateShort } from '../ui'

const NUMS = { fontVariantNumeric: 'tabular-nums' as const }

function Strip({ p }: { p: SignalEvidencePacket }) {
  const vals = [p.prior, p.observed, p.thetaHat]
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.35
  const x = (v: number) => `${(((v - (lo - pad)) / (hi - lo + 2 * pad)) * 100).toFixed(1)}%`
  const d = p.metric.digits
  const marks = [
    { v: p.prior, label: 'Season', color: C.stone },
    { v: p.thetaHat, label: 'Weighted', color: C.orange },
    { v: p.observed, label: 'Outing', color: C.ink },
  ]
  return (
    <figure style={{ margin: 0, display: 'grid', gap: 4 }}>
      <figcaption style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, fontWeight: 700, color: C.ink, ...NUMS }}>
        <span>
          {p.pitchName ? `${p.pitchName} · ` : ''}
          {p.metric.label}
        </span>
        <span style={{ color: C.mute, fontWeight: 600 }}>
          n {p.n} · R {p.R.toFixed(2)}
        </span>
      </figcaption>
      <div style={{ position: 'relative', height: 36 }} role="img" aria-label={`${p.metric.label}: season ${p.prior.toFixed(d)}, outing ${p.observed.toFixed(d)}, sample-weighted ${p.thetaHat.toFixed(d)} ${p.metric.unit}`}>
        <span aria-hidden style={{ position: 'absolute', left: 0, right: 0, top: 11, height: 2, background: C.soft }} />
        {marks.map(m => (
          <span key={m.label} aria-hidden style={{ position: 'absolute', left: x(m.v), top: 4, width: 2, height: 16, marginLeft: -1, background: m.color }} />
        ))}
        {marks.map((m, i) => (
          <span
            key={`${m.label}-t`}
            aria-hidden
            style={{ position: 'absolute', left: x(m.v), top: 22, transform: `translateX(${i === 0 ? '-100%' : i === 2 ? '0' : '-50%'})`, fontSize: 10, fontWeight: 700, color: m.color === C.stone ? C.mute : m.color, whiteSpace: 'nowrap', ...NUMS }}
          >
            {m.v.toFixed(d)}
          </span>
        ))}
      </div>
    </figure>
  )
}

export default function CrossFilterCanvas({ items }: { items: InboxItem[] }) {
  const sel = useWorkspace(s => s.activeSelection)
  const clear = useWorkspace(s => s.setActiveSelection)
  const item = sel ? items.find(i => i.id === sel.signalId) ?? null : null
  const related = sel ? items.filter(i => i.entity.id === sel.entityId && i.id !== sel.signalId) : []
  return (
    <section className="x2-panel" aria-labelledby="cf-title" style={{ display: 'grid', gap: 12, alignContent: 'start', fontFamily: SANS }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <h2 id="cf-title" style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: '-0.015em', color: C.ink }}>
          {item ? item.entity.name : 'Inspect a signal'}
        </h2>
        {sel && (
          <button type="button" onClick={() => clear(null)} style={{ minHeight: 44, border: 0, background: 'none', color: C.orangeText, fontWeight: 800, fontSize: 12, cursor: 'pointer', fontFamily: SANS }}>
            Clear selection
          </button>
        )}
      </div>
      {!item ? (
        <div style={{ display: 'grid', gap: 8, placeItems: 'start', padding: '24px 0', color: C.body, fontSize: 14, lineHeight: 1.5 }}>
          <p style={{ margin: 0 }}>Select a card in the inbox. Its evidence appears here, and cards about other players dim so you can focus on one outing.</p>
          <p style={{ margin: 0, fontSize: 12, color: C.faint }}>The full interactive chart for a selection arrives in a later section.</p>
        </div>
      ) : item.kind === 'signal' && item.packets.length ? (
        <>
          <p style={{ margin: 0, fontSize: 13, color: C.body, lineHeight: 1.5 }}>
            {item.outingDate ? `Outing ${dateShort(item.outingDate)}. ` : ''}Grey = season, black = this outing, orange = the outing weighted for its sample (θ̂).
          </p>
          <div style={{ display: 'grid', gap: 16 }}>
            {item.packets.map(p => (
              <Strip key={p.id} p={p} />
            ))}
          </div>
        </>
      ) : (
        <p style={{ margin: 0, fontSize: 13, color: C.body, lineHeight: 1.5 }}>{item.kind === 'signal' ? item.noMath : item.detail}</p>
      )}
      {related.length > 0 && (
        <p style={{ margin: 0, fontSize: 12, color: C.mute }}>
          Also in the inbox for {sel?.label?.split(' · ')[0] ?? 'this player'}: {related.map(r => r.title).join(' · ')}
        </p>
      )}
    </section>
  )
}
