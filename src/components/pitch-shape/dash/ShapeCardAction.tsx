'use client'

// src/components/pitch-shape/dash/ShapeCardAction.tsx
//
// The "X card" button in the dashboard's pitcher action row (next to Image, Numbers and Copy link). It opens a panel with the Pitch Shape Lab's X card for this pitcher's pitch:
// the league map with his pitches on it, his velocity, ride and run against the league, his results against pitches shaped like his, and the reasons the data points to.
// Pro only: the server builds this component only for a Pro viewer (isPro is required, never defaulted), and the server action refuses anyone else before reading anything, so the button is not the gate.
// The card is fetched when the panel opens, not on page load. Descriptions of what has happened, not a forecast.
import { useEffect, useRef, useState } from 'react'
import ShapeExportCard, { type ExportData } from '@/components/pitch-shape/ShapeExportCard'
import { renderOtdPng } from '@/lib/graphics/otd-export'
import { shapeCardData } from '@/app/mlb/lab/pitch-shape/actions'
import { log } from '@/lib/log'
import { C, SANS } from '@/components/team/ui'

type Size = 'landscape' | 'portrait'
const W = { landscape: 1200, portrait: 1080 } as const

export default function ShapeCardAction({ isPro, pitcherId, pitchType, fileName }: { isPro: boolean; pitcherId: number; pitchType: string; fileName: string }) {
  const [open, setOpen] = useState(false)
  const [card, setCard] = useState<ExportData | null | 'loading' | 'none' | 'error'>('loading')
  const [size, setSize] = useState<Size>('landscape')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open || !isPro) return
    let live = true
    setCard('loading')
    shapeCardData(pitcherId, pitchType)
      .then(c => { if (live) setCard(c === 'pro' ? 'error' : c ?? 'none') })
      .catch(e => { log.error('ShapeCardAction', 'card fetch failed', e instanceof Error ? e.message : String(e)); if (live) setCard('error') })
    return () => { live = false }
  }, [open, isPro, pitcherId, pitchType])
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open])

  if (!isPro) return null
  const download = async () => {
    const node = ref.current
    if (!node) return
    setBusy(true); setErr('')
    try {
      await new Promise(r => setTimeout(r, 250))   // let the map canvas finish drawing
      const url = await renderOtdPng(node, size)
      const a = document.createElement('a'); a.href = url; a.download = `${fileName}-${size === 'landscape' ? '16x9' : '4x5'}.png`; a.click()
    } catch (e) { log.error('ShapeCardAction', 'export failed', e instanceof Error ? e.message : String(e)); setErr('Could not draw the card') }
    setBusy(false)
  }
  const pill = (on: boolean): React.CSSProperties => ({ minHeight: 40, padding: '0 14px', borderRadius: 6, border: `1px solid ${on ? C.orangeBorder : C.line}`, background: on ? C.orangeTint : C.card, color: on ? C.orangeText : C.ink, fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' })
  const preview = 640
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog">X card</button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="X card" onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}
          style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(35,31,27,.45)', overflow: 'auto', padding: 16, fontFamily: SANS }}>
          <div style={{ maxWidth: preview + 32, margin: '0 auto', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6, padding: 16 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
              <button type="button" style={pill(size === 'landscape')} onClick={() => setSize('landscape')}>16:9 · 2400×1350</button>
              <button type="button" style={pill(size === 'portrait')} onClick={() => setSize('portrait')}>4:5 · 1080×1350</button>
              <button type="button" disabled={busy || typeof card !== 'object' || card === null} onClick={() => void download()} style={{ ...pill(false), background: C.orange, borderColor: C.orange, color: '#fff', opacity: busy ? 0.5 : 1 }}>{busy ? 'Exporting…' : 'Download PNG'}</button>
              <button type="button" style={{ ...pill(false), marginLeft: 'auto' }} onClick={() => setOpen(false)}>Close</button>
            </div>
            {card === 'loading' && <div style={{ fontSize: 13, color: C.mute, padding: '24px 0' }}>Building the card…</div>}
            {card === 'none' && <div style={{ fontSize: 13, color: C.mute, padding: '24px 0' }}>There is no card for this pitch yet: too few pitches, or a piece of the read is missing. Nothing is estimated.</div>}
            {card === 'error' && <div role="alert" style={{ fontSize: 13, color: C.badText, padding: '24px 0' }}>Could not build the card. Try again in a moment.</div>}
            {typeof card === 'object' && card !== null && (
              <div style={{ width: '100%', maxWidth: preview, aspectRatio: size === 'landscape' ? '16 / 9' : '4 / 5', overflow: 'hidden', border: `1px solid ${C.line}`, borderRadius: 6, background: '#fff', position: 'relative' }}>
                <div style={{ transformOrigin: 'top left', transform: `scale(${preview / W[size]})`, position: 'absolute', top: 0, left: 0 }}>
                  <div ref={ref}><ShapeExportCard key={size} d={card} size={size} /></div>
                </div>
              </div>
            )}
            {err && <div role="alert" style={{ fontSize: 12.5, color: C.badText, marginTop: 6 }}>{err}</div>}
            <div style={{ fontSize: 11.5, color: C.faint, marginTop: 8 }}>A picture of this pitcher’s read for a post. It carries the x9Lab footer and handle, and says what has happened, not what comes next.</div>
          </div>
        </div>
      )}
    </>
  )
}
