'use client'
// src/components/mlb-hub/LeaderStory.tsx
//
// The leaders as a story: one board at a time (home runs, batting average, ...), ten names deep with a mini headshot and club logo, a thin progress bar per board across the top, and the next board after 15 seconds.
// Tap a bar to jump to that board. It holds still while the pointer is over it, while it has keyboard focus, while a finger is down, and while the browser tab is hidden. With "reduce motion" on it never
// advances by itself (the bars are full and you move with them). Client only for this timing; everything shown arrives as plain data from the snapshot (HubLeaderGroup[]).
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Headshot, TeamBadge } from '@/components/front-office/pitching/Avatar'
import { playerPath } from '@/lib/player-slug'
import type { HubLeaderGroup } from '@/lib/mlb-hub/types'

const MUTE = '#8a8275'
const SECONDS = 15

export default function LeaderStory({ groups, note }: { groups: HubLeaderGroup[]; note: string }) {
  const shown = groups.filter(g => g.rows.length > 0)
  const [i, setI] = useState(0)
  const [held, setHeld] = useState(false)
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    const f = () => setHidden(document.hidden)
    f(); document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [])
  if (shown.length === 0) return null
  const at = Math.min(i, shown.length - 1)
  const g = shown[at]
  const paused = held || hidden ? 'paused' : 'running'
  return (
    <div onPointerEnter={e => { if (e.pointerType === 'mouse') setHeld(true) }} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
      onTouchStart={() => setHeld(true)} onTouchEnd={() => setHeld(false)} onTouchCancel={() => setHeld(false)}>
      <style>{`
        @keyframes hub-fill{from{width:0}to{width:100%}}
        @keyframes hub-fade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
        .hub-bar-fill{height:100%;background:#1A1A1A;animation:hub-fill ${SECONDS}s linear forwards}
        .hub-slide{animation:hub-fade .25s ease-out}
        @media (prefers-reduced-motion:reduce){.hub-bar-fill{animation:none;width:100%}.hub-slide{animation:none}}
      `}</style>
      <div style={{ display: 'flex', gap: 4, marginBottom: 10 }} role="tablist" aria-label="Leader boards">
        {shown.map((t, n) => (
          <button key={t.label} type="button" role="tab" aria-selected={n === at} aria-label={t.label} onClick={() => setI(n)}
            style={{ flex: 1, height: 14, padding: 0, border: 0, background: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
            <span style={{ display: 'block', width: '100%', height: 4, borderRadius: 2, background: '#e7e2d8', overflow: 'hidden' }}>
              {n < at && <span style={{ display: 'block', height: '100%', width: '100%', background: '#1A1A1A' }} />}
              {n === at && <span key={`${at}`} className="hub-bar-fill" style={{ display: 'block', animationPlayState: paused }} onAnimationEnd={() => setI(v => (v + 1) % shown.length)} />}
            </span>
          </button>
        ))}
      </div>
      <div key={g.label} className="hub-slide" role="tabpanel">
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
          <b style={{ fontSize: 15 }}>{g.label}</b>
          <span style={{ fontSize: 12, color: MUTE }}>{note}</span>
        </div>
        <ol style={{ margin: 0, padding: 0, listStyle: 'none', fontVariantNumeric: 'tabular-nums' }}>
          {g.rows.slice(0, 10).map((r, n) => (
            <li key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', borderTop: '1px solid #f1eee6' }}>
              <span style={{ width: 16, fontSize: 12, color: MUTE, textAlign: 'right' }}>{n + 1}</span>
              <Headshot id={r.id} size={26} />
              <Link href={playerPath(r.id, r.name)} style={{ color: '#1A1A1A', fontWeight: 700, fontSize: 14, textDecoration: 'none', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</Link>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11.5, color: MUTE, flex: 'none' }}>
                {r.teamId ? <TeamBadge id={r.teamId} size={20} disc={false} /> : null}{r.team}
              </span>
              <span style={{ marginLeft: 'auto', fontWeight: 800, fontSize: 15, flex: 'none' }}>{r.value}{g.unit ? <span style={{ fontSize: 11, color: MUTE, fontWeight: 700 }}> {g.unit}</span> : null}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
