'use client'

import { Fragment, useEffect, useState } from 'react'
import InstancesRow from '@/components/ask/AskInstances'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import type { PlayerAnswer } from '@/lib/ask/execute'
import AskChart from '@/components/ask/AskChart'

// The full-screen view of an answer: a larger table or chart, with the picture export below it. Opens over the page from the "Expand" button; Escape or Close returns.
// The export is Pro only and `isPro` is a required prop, never defaulted. For anyone else the export code is never loaded (it is imported only inside the isPro branch)
// and the locked card lists what Pro adds with no numbers in it. The server also decided isPro (page.tsx), this component only follows it.

const AskExport = dynamic(() => import('@/components/ask/AskExport'), { ssr: false, loading: () => <p style={{ color: '#8a8275', fontSize: 14 }}>Loading export…</p> })
const INK = '#1A1A1A', ORANGE = '#FF5722', LINE = '#e7e2d8', MUTE = '#8a8275'
const chip: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', padding: '6px 12px', border: `1px solid ${LINE}`, borderRadius: 6, background: '#fff', color: INK, fontSize: 13, fontWeight: 700, font: 'inherit', cursor: 'pointer' }
const kicker: React.CSSProperties = { fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE, margin: '0 0 8px' }

export default function AskExpanded({ res, isPro, onClose }: { res: PlayerAnswer; isPro: boolean; onClose: () => void }) {
  const [view, setView] = useState<'table' | 'chart'>(res.rows.length > 1 ? 'chart' : 'table')
  const [openSeason, setOpenSeason] = useState<string | null>(null)
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [onClose])
  const rows = [...res.rows, ...(res.rows.length > 1 ? [res.total] : [])]
  return (
    <div role="dialog" aria-modal="true" aria-label={`${res.subject.name}, expanded`} style={{ position: 'fixed', inset: 0, zIndex: 100, background: '#FAF8F3', overflowY: 'auto' }}>
      <div style={{ maxWidth: 1800, margin: '0 auto', padding: '24px 32px 80px' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div>
            <p style={kicker}>Ask the stats</p>
            <h2 style={{ margin: 0, fontSize: 'clamp(28px, 4vw, 44px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.05 }}>{res.subject.name}</h2>
            <p style={{ margin: '6px 0 0', color: MUTE, fontSize: 15, fontWeight: 600 }}>{res.chips.slice(1).map(c => c.label).join(' · ')}</p>
          </div>
          <button type="button" onClick={onClose} style={{ ...chip, background: INK, color: '#FAF8F3' }}>Close</button>
        </div>

        <div style={{ display: 'grid', gap: 14, marginTop: 18 }}>
          <section style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, padding: 18, minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              {(['table', 'chart'] as const).map(v => <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} style={{ ...chip, background: view === v ? INK : '#fff', color: view === v ? '#FAF8F3' : INK }}>{v === 'table' ? 'Table' : 'Chart'}</button>)}
            </div>
            {view === 'chart' ? <AskChart res={res} height={460} /> : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>
                  <thead><tr style={{ borderBottom: `2px solid ${INK}`, color: MUTE, fontSize: 13 }}>
                    <th style={{ textAlign: 'left', padding: '8px 8px 8px 0' }}>Season</th>{res.columns.map(k => <th key={k.key} style={{ textAlign: 'right', padding: 8 }} title={k.full}>{k.label}</th>)}<th style={{ textAlign: 'right', padding: '8px 0 8px 8px' }}>{res.sampleLabel}</th>
                  </tr></thead>
                  <tbody>{rows.map((r, i) => (
                    <Fragment key={r.label}>
                    <tr style={{ borderTop: `1px solid ${LINE}`, fontWeight: i === rows.length - 1 && res.rows.length > 1 ? 800 : 500 }}>
                      <td style={{ padding: '9px 8px 9px 0', fontWeight: 700 }}>
                        {i < res.rows.length ? <button type="button" onClick={() => setOpenSeason(openSeason === r.label ? null : r.label)} aria-expanded={openSeason === r.label} title="Show every instance in this season" style={{ border: 0, background: 'none', font: 'inherit', fontWeight: 700, cursor: 'pointer', padding: 0, color: INK }}>{openSeason === r.label ? '▾' : '▸'} {r.label}</button> : r.label}
                      </td>{r.values.map((v, j) => <td key={j} style={{ textAlign: 'right', padding: 9 }}>{v ?? '—'}</td>)}<td style={{ textAlign: 'right', padding: '9px 0 9px 9px', color: MUTE }}>{r.sample?.toLocaleString('en-US')}</td>
                    </tr>
                    {i < res.rows.length && openSeason === r.label && <InstancesRow spec={res.spec} playerId={res.subject.id} season={r.label} colSpan={res.columns.length + 2} />}
                    </Fragment>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>

          <section style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, padding: 18, minWidth: 0 }}>
            <p style={kicker}>Export a graphic</p>
            {isPro ? <AskExport res={res} /> : (
              <div>
                <p style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 700 }}>Save this answer as a picture to share.</p>
                <ul style={{ margin: '0 0 12px', paddingLeft: 18, fontSize: 14, color: '#5b5347', lineHeight: 1.6 }}>
                  <li>A branded chart or table, sized for posting</li>
                  <li>Choose the stat, and bars or a line</li>
                  <li>The sample and source printed on the picture</li>
                </ul>
                <Link href="/pricing" style={{ ...chip, textDecoration: 'none' }}>See Pro</Link>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
