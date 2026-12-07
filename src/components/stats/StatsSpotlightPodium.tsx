'use client'

// src/components/stats/StatsSpotlightPodium.tsx
//
// Top-3 Leaderboard Spotlight Podium + signed-out conversion strip + optional
// Batters/Pitchers segmented switcher (for Statcast & Advanced tabs so they
// never become a double-stacked vertical scroll wall).

import { useState } from 'react'
import Link from 'next/link'
import { Check, Plus } from 'lucide-react'
import { Headshot } from '@/components/home/Logo'
import TeamChip from '@/components/ui/TeamChip'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import { playerPath } from '@/lib/player-slug'
import { C, SANS, DISPLAY } from '@/components/team/ui'

export type PodiumEntry = {
  id: number
  name: string
  team: string
  n: number
  nLabel: string
  primaryLabel: string
  primaryDisplay: string
  secondaryLabel?: string
  secondaryDisplay?: string
}

const NAVY = '#0D3B66'

function loadFollowed(): Set<number> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = window.localStorage.getItem('x9lab_followed_players')
    return new Set(raw ? (JSON.parse(raw) as number[]) : [])
  } catch {
    return new Set()
  }
}

export function StatsSpotlightPodium({
  entries,
  qualifiedCount,
  totalCount,
  minText,
}: {
  entries: PodiumEntry[]
  qualifiedCount: number
  totalCount: number
  minText: string | null
}) {
  const acct = useAccount()
  const signedIn = acct.state === 'free' || acct.state === 'pro'
  const [followed, setFollowed] = useState<Set<number>>(() => loadFollowed())

  function toggleFollow(playerId: number, e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (!signedIn) {
      openSignup('stats_podium_follow')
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

  if (entries.length === 0) return null

  return (
    <div style={{ display: 'grid', gap: 14, marginBottom: 18, fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <style>{`
        .sp-podium {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
        }
        .sp-card {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 14px 16px;
          border-radius: 12px;
          background: ${C.surface};
          border: 1px solid ${C.line};
          box-shadow: 0 6px 20px rgba(92, 68, 42, 0.04);
          text-decoration: none;
          color: ${C.ink};
          transition: transform 160ms cubic-bezier(0.23, 1, 0.32, 1), border-color 160ms cubic-bezier(0.23, 1, 0.32, 1), box-shadow 160ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .sp-card[data-first="true"] {
          background: linear-gradient(110deg, #FFFFFF 0%, #FFF7F3 100%);
          border-color: ${C.orangeBorder};
        }
        .sp-card:active { transform: scale(0.985); }
        .sp-follow {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 3px 8px;
          min-height: 26px;
          border-radius: 999px;
          border: 1px solid ${C.orangeBorder};
          background: #FFFFFF;
          color: ${C.orangeText};
          font-family: ${SANS};
          font-size: 10.5px;
          font-weight: 800;
          cursor: pointer;
          transition: transform 120ms cubic-bezier(0.23, 1, 0.32, 1), background-color 140ms ease;
        }
        .sp-follow[data-on="true"] {
          background: #E3F4EC;
          border-color: #B4E2CD;
          color: #137959;
        }
        .sp-follow:active { transform: scale(0.95); }
        @media (hover: hover) {
          .sp-card:hover {
            border-color: ${C.orangeBorder};
            box-shadow: 0 8px 24px rgba(92, 68, 42, 0.09);
            transform: translateY(-2px);
          }
        }
        @media (max-width: 900px) {
          .sp-podium { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>

      <div className="sp-podium">
        {entries.slice(0, 3).map((e, idx) => {
          const isTracked = signedIn && followed.has(e.id)
          return (
            <Link key={e.id} href={playerPath(e.id, e.name)} className="sp-card" data-first={idx === 0}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <Headshot id={e.id} name={e.name} size={46} />
                  <span
                    style={{
                      position: 'absolute',
                      top: -4,
                      left: -4,
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      background: idx === 0 ? C.orange : NAVY,
                      color: '#FFFFFF',
                      fontSize: 10.5,
                      fontWeight: 900,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: '2px solid #FFFFFF',
                    }}
                  >
                    {idx + 1}
                  </span>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 14.5, fontWeight: 800, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {e.name}
                    </span>
                    <TeamChip abbr={e.team} />
                  </div>
                  <div style={{ fontSize: 11.5, color: C.mute, marginTop: 2 }}>
                    {e.n} {e.nLabel}
                    {e.secondaryLabel && e.secondaryDisplay ? ` · ${e.secondaryLabel} ${e.secondaryDisplay}` : ''}
                  </div>
                  <div style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      className="sp-follow"
                      data-on={isTracked}
                      onClick={ev => toggleFollow(e.id, ev)}
                    >
                      {isTracked ? <Check size={11} aria-hidden="true" /> : <Plus size={11} aria-hidden="true" />}
                      <span>{isTracked ? 'Tracked' : 'Follow'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                  {e.primaryLabel}
                </div>
                <div
                  style={{
                    fontFamily: DISPLAY,
                    fontSize: 26,
                    fontWeight: 900,
                    letterSpacing: '-0.025em',
                    color: idx === 0 ? C.orangeText : C.ink,
                    lineHeight: 1.05,
                    marginTop: 2,
                  }}
                >
                  {e.primaryDisplay}
                </div>
              </div>
            </Link>
          )
        })}
      </div>

      {/* Meta & Free-Account Conversion Strip */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '10px 14px',
          borderRadius: 9,
          background: signedIn ? C.surface : C.orangeTint,
          border: `1px solid ${signedIn ? C.line : C.orangeBorder}`,
        }}
      >
        <div style={{ fontSize: 12.5, color: C.body }}>
          <b style={{ color: C.ink }}>{qualifiedCount}</b> qualified of <b style={{ color: C.ink }}>{totalCount}</b> players
          {minText ? ` · ${minText}` : ''}
          {!signedIn ? ' · Sign in free to export PNG charts, compare multi-year seasons & follow players.' : ''}
        </div>
        {!signedIn && (
          <button
            type="button"
            onClick={() => openSignup('stats_page_banner')}
            style={{
              border: 0,
              borderRadius: 6,
              padding: '7px 13px',
              background: C.orange,
              color: '#FFFFFF',
              fontFamily: SANS,
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Create free account →
          </button>
        )}
      </div>
    </div>
  )
}

export function StatsGroupSwitcher({
  battersSlot,
  pitchersSlot,
  battersCount,
  pitchersCount,
  footnote,
}: {
  battersSlot: React.ReactNode
  pitchersSlot: React.ReactNode
  battersCount: number
  pitchersCount: number
  footnote: string
}) {
  const [group, setGroup] = useState<'batters' | 'pitchers'>('batters')

  return (
    <div>
      <div
        role="tablist"
        aria-label="Batters or Pitchers"
        style={{
          display: 'inline-flex',
          gap: 4,
          padding: 3,
          borderRadius: 9,
          background: C.cream,
          border: `1px solid ${C.line}`,
          marginBottom: 14,
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={group === 'batters'}
          onClick={() => setGroup('batters')}
          style={{
            border: 0,
            borderRadius: 7,
            padding: '7px 14px',
            minHeight: 36,
            fontFamily: SANS,
            fontSize: 12.5,
            fontWeight: 800,
            cursor: 'pointer',
            background: group === 'batters' ? C.surface : 'transparent',
            color: group === 'batters' ? C.ink : C.body,
            boxShadow: group === 'batters' ? '0 1px 4px rgba(35,31,27,0.08)' : 'none',
          }}
        >
          Batters ({battersCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={group === 'pitchers'}
          onClick={() => setGroup('pitchers')}
          style={{
            border: 0,
            borderRadius: 7,
            padding: '7px 14px',
            minHeight: 36,
            fontFamily: SANS,
            fontSize: 12.5,
            fontWeight: 800,
            cursor: 'pointer',
            background: group === 'pitchers' ? C.surface : 'transparent',
            color: group === 'pitchers' ? C.ink : C.body,
            boxShadow: group === 'pitchers' ? '0 1px 4px rgba(35,31,27,0.08)' : 'none',
          }}
        >
          Pitchers ({pitchersCount})
        </button>
      </div>

      {group === 'batters' ? battersSlot : pitchersSlot}

      <p style={{ fontSize: 12, color: C.mute, marginTop: 12 }}>{footnote}</p>
    </div>
  )
}
