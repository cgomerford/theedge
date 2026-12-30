'use client'

// src/components/me/SavedCharts.tsx: trend charts saved from the Pitching / Batting Lab, listed on My x9Lab.
import { useState } from 'react'
import Link from 'next/link'
import { C, SANS } from '@/components/team/ui'
import type { SavedChart } from '@/lib/saved-charts'

export default function SavedCharts({ initial }: { initial: SavedChart[] }) {
  const [charts, setCharts] = useState(initial)
  const remove = async (id: string) => {
    const res = await fetch(`/api/me/saved-charts?id=${id}`, { method: 'DELETE' }).catch(() => null)
    if (res?.ok) setCharts(c => c.filter(x => x.id !== id))
  }
  return (
    <section
      aria-label="Saved trend charts"
      style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 16, fontFamily: SANS }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: C.ink }}>Saved trend charts</h2>
        <span style={{ fontSize: 11.5, color: C.mute, fontWeight: 600 }}>{charts.length} saved</span>
      </div>
      {!charts.length && (
        <p style={{ margin: 0, fontSize: 13, color: C.mute }}>
          None yet. Click &ldquo;Save chart to My x9Lab&rdquo; on any player&apos;s Trends tab to pin a graph here.
        </p>
      )}
      {charts.map(c => (
        <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 12, borderTop: `1px solid ${C.line}`, padding: '6px 0' }}>
          <Link
            href={c.href}
            style={{
              flex: 1,
              minHeight: 44,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              textDecoration: 'none',
              gap: 2,
            }}
          >
            <b style={{ fontSize: 13.5, color: C.ink }}>{c.playerName}</b>
            <span style={{ fontSize: 12.5, color: C.blueText, fontWeight: 600 }}>{c.title}</span>
            {c.summary && <span style={{ fontSize: 11, color: C.mute }}>{c.summary}</span>}
          </Link>
          <button
            type="button"
            onClick={() => remove(c.id)}
            aria-label={`Remove ${c.playerName}: ${c.title}`}
            style={{
              minHeight: 40,
              padding: '0 12px',
              font: 'inherit',
              fontSize: 12,
              fontWeight: 700,
              color: C.mute,
              background: C.card,
              border: `1px solid ${C.lineStrong}`,
              borderRadius: 6,
              cursor: 'pointer',
            }}
          >
            Remove
          </button>
        </div>
      ))}
    </section>
  )
}
