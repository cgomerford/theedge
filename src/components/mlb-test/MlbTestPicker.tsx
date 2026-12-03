'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { TIER_LABEL, type Tier } from '@/lib/mlb-test/config'

// The player search in the right-hand column of The MLB test: type two letters and the players the test has plate appearances for appear (GET /api/mlb-test/search). Choosing one is a plain link
// to ?player=<id>, so the page stays a server page and the address can be shared. Results are not fetched on every keystroke: a short pause first, and an older answer never overwrites a newer one.

type Found = { id: number; name: string; roles: ('bat' | 'pitch')[]; tier: Tier }
const INK = '#1A1A1A', LINE = '#e7e2d8', MUTE = '#8a8275'

export default function MlbTestPicker({ keep }: { keep: string }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Found[] | null>(null)
  const [busy, setBusy] = useState(false)
  const seq = useRef(0)
  useEffect(() => {
    if (q.trim().length < 2) return
    const mine = ++seq.current
    const t = setTimeout(async () => {
      setBusy(true)
      try {
        const r = await fetch(`/api/mlb-test/search?q=${encodeURIComponent(q.trim())}`)
        const j = (await r.json()) as { players?: Found[] }
        if (mine === seq.current) setFound(j.players ?? [])
      } catch { if (mine === seq.current) setFound([]) } finally { if (mine === seq.current) setBusy(false) }
    }, 250)
    return () => clearTimeout(t)
  }, [q])
  const shown = q.trim().length >= 2 ? found : null
  return (
    <div>
      <label style={{ display: 'grid', gap: 4, fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: MUTE }}>Find a player
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Any minor leaguer, Single-A to Triple-A" aria-label="Find a player"
          style={{ height: 42, padding: '0 12px', border: `1.5px solid ${INK}`, borderRadius: 6, background: '#fff', font: 'inherit', fontSize: 15, fontWeight: 600, width: '100%', boxSizing: 'border-box' }} />
      </label>
      <div aria-live="polite" style={{ marginTop: 8 }}>
        {busy && <p style={{ margin: 0, fontSize: 13, color: MUTE }}>Searching…</p>}
        {shown && shown.length === 0 && !busy && <p style={{ margin: 0, fontSize: 13, color: MUTE }}>No player by that name has plate appearances here yet. Single-A to Triple-A are loaded from 2023 onward.</p>}
        {shown && shown.length > 0 && (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, border: `1px solid ${LINE}`, borderRadius: 6, background: '#fff', overflow: 'hidden' }}>
            {shown.map(p => (
              <li key={p.id} style={{ borderTop: `1px solid ${LINE}` }}>
                <Link href={`/mlb/lab/mlb-test?player=${p.id}${keep}`} style={{ display: 'block', padding: '9px 12px', textDecoration: 'none', color: INK }}>
                  <span style={{ fontWeight: 800 }}>{p.name}</span>
                  <span style={{ display: 'block', fontSize: 12, color: MUTE }}>{p.roles.map(r => (r === 'bat' ? 'Batter' : 'Pitcher')).join(' and ')} · {TIER_LABEL[p.tier].toLowerCase()}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
