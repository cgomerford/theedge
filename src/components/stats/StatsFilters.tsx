'use client'

// src/components/stats/StatsFilters.tsx
//
// Season, level, and game-type pickers for /mlb/stats. Reloads with
// ?season=&level=&type= while preserving the active tab.

import { useRouter, useSearchParams } from 'next/navigation'
import { C, SANS } from '@/components/team/ui'

type Opt = { id: string | number; label: string }

export default function StatsFilters({
  seasons,
  levels,
  types,
}: {
  seasons: number[]
  levels: Opt[]
  types: Opt[]
}) {
  const router = useRouter()
  const sp = useSearchParams()
  const get = (k: string, d: string) => sp.get(k) ?? d

  function set(k: string, v: string) {
    const next = new URLSearchParams(sp.toString())
    next.set(k, v)
    router.push(`/mlb/stats?${next.toString()}`)
  }

  const sel: React.CSSProperties = {
    minHeight: 38,
    border: `1px solid ${C.lineStrong}`,
    borderRadius: 7,
    padding: '0 11px',
    background: C.surface,
    color: C.ink,
    fontFamily: SANS,
    fontSize: 13,
    fontWeight: 800,
    cursor: 'pointer',
  }

  const lab: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 7,
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: '0.07em',
    textTransform: 'uppercase',
    color: C.mute,
    fontFamily: SANS,
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 14px' }}>
      <label style={lab}>
        Season
        <select style={sel} value={get('season', String(seasons[0]))} onChange={e => set('season', e.target.value)}>
          {seasons.map(y => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </label>
      <label style={lab}>
        Level
        <select style={sel} value={get('level', '1')} onChange={e => set('level', e.target.value)}>
          {levels.map(o => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </label>
      <label style={lab}>
        Games
        <select style={sel} value={get('type', 'R')} onChange={e => set('type', e.target.value)}>
          {types.map(o => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </label>
    </div>
  )
}
