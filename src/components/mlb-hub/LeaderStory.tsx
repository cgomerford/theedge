'use client'

// src/components/mlb-hub/LeaderStory.tsx
//
// Interactive MLB Leaders story board with:
//   - Category pill tabs + auto-advancing 15s progress bar (pauses on hover/focus/touch)
//   - Proportional KPI fill bars behind each row for instant visual scanning
//   - Rank #1 orange spotlight badge + pointer-gated hover lift & press feedback
//   - Hover/tap "+ Follow" button that opens free-account signup for signed-out visitors
//     (and toggles tracked state for signed-in accounts)

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, Plus } from 'lucide-react'
import { Headshot, TeamBadge } from '@/components/front-office/pitching/Avatar'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import { playerPath } from '@/lib/player-slug'
import type { HubLeaderGroup } from '@/lib/mlb-hub/types'

const MUTE = '#7B7266'
const INK = '#231F1B'
const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'
const ORANGE_TINT = '#FFF2EC'
const ORANGE_BORDER = '#FFD4C2'
const NAVY = '#0D3B66'
const LINE = '#E7E2D8'
const CREAM = '#FAF8F3'
const SECONDS = 15

function parseNum(raw: string): number {
  const n = Number(String(raw).replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

function loadFollowed(): Set<number> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = window.localStorage.getItem('x9lab_followed_players')
    const arr = raw ? (JSON.parse(raw) as number[]) : []
    return new Set(arr)
  } catch {
    return new Set()
  }
}

export default function LeaderStory({ groups, note }: { groups: HubLeaderGroup[]; note: string }) {
  const acct = useAccount()
  const signedIn = acct.state === 'free' || acct.state === 'pro'
  const shown = groups.filter(g => g.rows.length > 0)
  const [i, setI] = useState(0)
  const [held, setHeld] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [followed, setFollowed] = useState<Set<number>>(() => loadFollowed())

  useEffect(() => {
    const f = () => setHidden(document.hidden)
    f()
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [])

  if (shown.length === 0) return null
  const at = Math.min(i, shown.length - 1)
  const g = shown[at]
  const paused = held || hidden ? 'paused' : 'running'
  const rows = g.rows.slice(0, 10)

  // Compute proportional bar fill (handle lower-is-better stats like ERA / WHIP)
  const nums = rows.map(r => parseNum(r.value))
  const lowerBetter = /era|whip|fip/i.test(g.label)
  const maxN = Math.max(0.001, ...nums)
  const minN = Math.min(...nums)

  function barPct(idx: number): number {
    const n = nums[idx]
    if (lowerBetter) {
      const span = Math.max(0.1, maxN - minN)
      return Math.max(22, Math.min(100, 100 - ((n - minN) / span) * 65))
    }
    return Math.max(18, Math.min(100, (n / maxN) * 100))
  }

  function handleFollow(playerId: number) {
    if (!signedIn) {
      openSignup('leaderboard_follow_player')
      return
    }
    setFollowed(prev => {
      const next = new Set(prev)
      if (next.has(playerId)) next.delete(playerId)
      else next.add(playerId)
      try {
        window.localStorage.setItem('x9lab_followed_players', JSON.stringify([...next]))
      } catch {
        // ignore storage quota errors
      }
      return next
    })
  }

  return (
    <div
      onPointerEnter={e => {
        if (e.pointerType === 'mouse') setHeld(true)
      }}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      onTouchStart={() => setHeld(true)}
      onTouchEnd={() => setHeld(false)}
      onTouchCancel={() => setHeld(false)}
    >
      <style>{`
        @keyframes hub-fill { from { width: 0 } to { width: 100% } }
        @keyframes hub-fade { from { opacity: 0; transform: translateY(3px) } to { opacity: 1; transform: none } }
        .hub-bar-fill { height: 100%; background: ${ORANGE}; animation: hub-fill ${SECONDS}s linear forwards; }
        .hub-slide { animation: hub-fade 200ms cubic-bezier(0.23, 1, 0.32, 1); }
        .ls-cat-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 4px;
          margin-bottom: 8px;
        }
        .ls-cat-pill {
          border: 1px solid ${LINE};
          background: ${CREAM};
          color: #5B5347;
          font-size: 10.5px;
          font-weight: 800;
          padding: 4px 8px;
          min-height: 26px;
          border-radius: 5px;
          cursor: pointer;
          transition: background-color 140ms cubic-bezier(0.23, 1, 0.32, 1), border-color 140ms cubic-bezier(0.23, 1, 0.32, 1), color 140ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .ls-cat-pill[data-active="true"] {
          background: ${ORANGE_TINT};
          border-color: ${ORANGE_BORDER};
          color: ${ORANGE_TEXT};
        }
        .ls-row {
          position: relative;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 8px;
          border-radius: 7px;
          border: 1px solid transparent;
          overflow: hidden;
          transition: background-color 150ms cubic-bezier(0.23, 1, 0.32, 1), border-color 150ms cubic-bezier(0.23, 1, 0.32, 1), transform 150ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .ls-row-bar {
          position: absolute;
          left: 0;
          top: 0;
          bottom: 0;
          pointer-events: none;
          border-radius: 6px;
          transition: opacity 150ms ease;
        }
        .ls-follow-btn {
          position: relative;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 3px 7px;
          min-height: 24px;
          border-radius: 999px;
          border: 1px solid ${ORANGE_BORDER};
          background: #FFFFFF;
          color: ${ORANGE_TEXT};
          font-size: 10.5px;
          font-weight: 800;
          cursor: pointer;
          flex: none;
          transition: transform 120ms cubic-bezier(0.23, 1, 0.32, 1), background-color 140ms ease, opacity 140ms ease;
        }
        .ls-follow-btn[data-on="true"] {
          background: #E3F4EC;
          border-color: #B4E2CD;
          color: #137959;
        }
        .ls-follow-btn:active {
          transform: scale(0.95);
        }
        @media (hover: hover) {
          .ls-row:hover {
            background: ${CREAM};
            border-color: ${ORANGE_BORDER};
            transform: translateX(2px);
          }
          .ls-follow-btn[data-on="false"] {
            opacity: 0;
          }
          .ls-row:hover .ls-follow-btn,
          .ls-row:focus-within .ls-follow-btn {
            opacity: 1;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .hub-bar-fill { animation: none; width: 100%; }
          .hub-slide { animation: none; }
        }
      `}</style>

      {/* Progress segments */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 8 }} role="tablist" aria-label="Leader boards">
        {shown.map((t, n) => (
          <button
            key={t.label}
            type="button"
            role="tab"
            aria-selected={n === at}
            aria-label={t.label}
            onClick={() => setI(n)}
            style={{ flex: 1, height: 10, padding: 0, border: 0, background: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
          >
            <span style={{ display: 'block', width: '100%', height: 3, borderRadius: 2, background: LINE, overflow: 'hidden' }}>
              {n < at && <span style={{ display: 'block', height: '100%', width: '100%', background: NAVY }} />}
              {n === at && (
                <span
                  key={`${at}`}
                  className="hub-bar-fill"
                  style={{ display: 'block', animationPlayState: paused }}
                  onAnimationEnd={() => setI(v => (v + 1) % shown.length)}
                />
              )}
            </span>
          </button>
        ))}
      </div>

      {/* Clickable Category Pills */}
      <div className="ls-cat-pills">
        {shown.map((t, n) => (
          <button
            key={t.label}
            type="button"
            data-active={n === at}
            className="ls-cat-pill"
            onClick={() => setI(n)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div key={g.label} className="hub-slide" role="tabpanel">
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
          <b style={{ fontSize: 14.5, color: INK }}>{g.label}</b>
          <span style={{ fontSize: 11.5, color: MUTE }}>{note}</span>
        </div>

        <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 3, fontVariantNumeric: 'tabular-nums' }}>
          {rows.map((r, n) => {
            const isFollowing = signedIn && followed.has(r.id)
            const fillW = barPct(n)
            return (
              <li key={r.id} className="ls-row">
                {/* Proportional background fill bar */}
                <span
                  aria-hidden="true"
                  className="ls-row-bar"
                  style={{
                    width: `${fillW}%`,
                    background: n === 0 ? 'rgba(255, 87, 34, 0.11)' : 'rgba(13, 59, 102, 0.045)',
                  }}
                />

                {/* Rank badge */}
                <span
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    width: 20,
                    height: 20,
                    borderRadius: 5,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 11,
                    fontWeight: 800,
                    flex: 'none',
                    background: n === 0 ? ORANGE : n < 3 ? NAVY : 'transparent',
                    color: n < 3 ? '#FFFFFF' : MUTE,
                  }}
                >
                  {n + 1}
                </span>

                <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex' }}>
                  <Headshot id={r.id} size={26} />
                </span>

                <Link
                  href={playerPath(r.id, r.name)}
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    color: INK,
                    fontWeight: n === 0 ? 800 : 700,
                    fontSize: 13.5,
                    textDecoration: 'none',
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {r.name}
                </Link>

                <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, color: MUTE, flex: 'none' }}>
                  {r.teamId ? <TeamBadge id={r.teamId} size={18} disc={false} /> : null}
                </span>

                <button
                  type="button"
                  className="ls-follow-btn"
                  data-on={isFollowing}
                  aria-label={isFollowing ? `Following ${r.name}` : `Follow ${r.name}`}
                  onClick={() => handleFollow(r.id)}
                >
                  {isFollowing ? <Check size={11} aria-hidden="true" /> : <Plus size={11} aria-hidden="true" />}
                  <span>{isFollowing ? 'Tracked' : 'Follow'}</span>
                </button>

                <span
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    marginLeft: 'auto',
                    fontWeight: 800,
                    fontSize: 14.5,
                    color: n === 0 ? ORANGE_TEXT : INK,
                    flex: 'none',
                  }}
                >
                  {r.value}
                  {g.unit ? <span style={{ fontSize: 10.5, color: MUTE, fontWeight: 700 }}> {g.unit}</span> : null}
                </span>
              </li>
            )
          })}
        </ol>

        {/* Subtle conversion footer for signed-out visitors */}
        {!signedIn && (
          <div
            style={{
              marginTop: 10,
              paddingTop: 10,
              borderTop: `1px solid ${LINE}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 11.5, color: MUTE }}>Hover any player to follow &amp; track alerts</span>
            <button
              type="button"
              onClick={() => openSignup('leaderboard_footer_cta')}
              style={{
                border: 0,
                background: 'none',
                padding: 0,
                fontSize: 11.5,
                fontWeight: 800,
                color: ORANGE_TEXT,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Free account →
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
