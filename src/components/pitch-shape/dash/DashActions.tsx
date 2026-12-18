'use client'

// src/components/pitch-shape/dash/DashActions.tsx
//
// The dashboard's research tools: save this exact view to My x9Lab, download the screen as a PNG, download the numbers behind it as a CSV, and copy the link.
// Saving reuses the existing "Saved view" kind of My x9Lab's "Where you left off" list (POST /api/me/recent, plus the browser copy for instant display), so no new
// table is involved. That list shows saved views to Pro accounts, so the button is Pro; isPro is required, never defaulted. The CSV rows are built on the server
// from the same numbers the cards show (each with its sample), so the export can never disagree with the screen.
import { useState } from 'react'
import Link from 'next/link'
import { toPng } from 'html-to-image'
import { pushLocalRecent } from '@/lib/recent-local'

/** a 1 px transparent GIF */
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

export type ResearchRow = [section: string, measure: string, value: string, sample: string, comparison: string]

export default function DashActions({ isPro, refId, label, href, rows, fileName, targetId, extra }: {
  isPro: boolean; refId: string; label: string; href: string; rows: ResearchRow[]; fileName: string; targetId: string
  /** more buttons for the row (the pitcher view's X card); built by the server only for a Pro viewer */
  extra?: React.ReactNode
}) {
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const flash = (t: string) => { setMsg(t); setTimeout(() => setMsg(null), 2600) }

  const save = async () => {
    pushLocalRecent({ kind: 'saved_view', refId, label, href })
    const r = await fetch('/api/me/recent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'saved_view', refId, label, href }), credentials: 'same-origin' }).catch(() => null)
    flash(r && r.status === 204 ? 'Saved to My x9Lab' : 'Saved in this browser only')
  }
  const png = async () => {
    const el = document.getElementById(targetId)
    if (!el) return
    setBusy(true)
    try {
      // MLB's headshots and logos come from another site; one that cannot be read into the image is drawn as a blank (BLANK) instead of failing the whole export
      const url = await toPng(el, { pixelRatio: 2, backgroundColor: '#FAF8F3', cacheBust: true, imagePlaceholder: BLANK, filter: n => !(n instanceof HTMLElement && n.dataset.noexport === '1') })
      const a = document.createElement('a'); a.href = url; a.download = `${fileName}.png`; a.click()
      flash('Image downloaded')
    } catch (e) { console.error('[DashActions.png] export failed:', e instanceof Error ? e.message : e); flash('Could not draw the image') }
    setBusy(false)
  }
  const csv = () => {
    const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
    const head: ResearchRow = ['Section', 'Measure', 'Figure', 'Sample', 'Comparison']
    const body = [head, ...rows].map(r => r.map(esc).join(',')).join('\n') + `\n\nView,${esc(location.origin + href)}\nSource,Statcast pitch data via Baseball Savant; descriptions of what has happened\n`
    const url = URL.createObjectURL(new Blob([body], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = `${fileName}.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    flash('Numbers downloaded')
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.origin + href); flash('Link copied') } catch { flash('Copy the address bar instead') }
  }

  return (
    <div className="psd-acts" data-noexport="1">
      {isPro
        ? <button type="button" onClick={save}>Save to My x9Lab</button>
        : <Link href="/pricing" className="psd-act-pro">Save to My x9Lab <em>Pro</em></Link>}
      <button type="button" onClick={png} disabled={busy}>{busy ? 'Drawing…' : 'Image'}</button>
      {extra}
      <button type="button" onClick={csv}>Numbers (CSV)</button>
      <button type="button" onClick={copy}>Copy link</button>
      <span className="psd-act-msg" role="status" aria-live="polite">{msg}</span>
    </div>
  )
}
