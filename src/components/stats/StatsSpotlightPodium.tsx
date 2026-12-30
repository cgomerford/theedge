'use client'

// src/components/stats/StatsSpotlightPodium.tsx
//
// Top-3 Leaderboard Spotlight Podium + subtle Apple-white hairline conversion strip +
// Apple segmented Batters/Pitchers switcher for Statcast & Advanced boards.

import { useState } from 'react'
import Link from 'next/link'
import { Check, Plus } from 'lucide-react'
import { Headshot } from '@/components/home/Logo'
import TeamChip from '@/components/ui/TeamChip'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import { FOLLOW_LIMIT_MESSAGE } from '@/components/signup/copy'
import { usePlayerFollows } from './usePlayerFollows'
import { playerPath } from '@/lib/player-slug'
import { MLB_TEAMS } from '@/lib/teams'
import { teamLogoUrl } from '@/lib/mlb'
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

export function StatsSpotlightPodium({
  entries,
  qualifiedCount,
  totalCount,
  minText,
  initialFollowedIds = [],
}: {
  entries: PodiumEntry[]
  qualifiedCount: number
  totalCount: number
  minText: string | null
  initialFollowedIds?: number[]
}) {
  const acct = useAccount()
  const signedIn = acct.state === 'free' || acct.state === 'pro'
  const { followed, busyId, limitHit, toggleFollow } = usePlayerFollows(initialFollowedIds, signedIn, 'stats_podium_follow')

  if (entries.length === 0) return null

  return (
    <div style={{ display: 'grid', gap: 12, marginBottom: 16, fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <style>{`
        .sp-podium {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
        }
        .sp-card {
          position: relative;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 14px 16px;
          border-radius: 6px;
          background: ${C.card};
          border: 1px solid ${C.line};
          border-top: 3px solid ${C.blue};
          box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
          text-decoration: none;
          color: ${C.ink};
          transition: border-color 150ms ease, background-color 150ms ease, transform 100ms ease-out;
        }
        .sp-card > * { position: relative; z-index: 1; }
        .sp-card[data-first="true"] {
          background: color-mix(in srgb, ${C.orangeTint} 45%, ${C.card});
          border-color: ${C.orangeBorder};
          border-top: 2px solid ${C.orange};
        }
        .sp-card[data-first="false"] {
          background: color-mix(in srgb, ${C.blueTint} 30%, ${C.card});
        }
        .sp-card:active { transform: scale(0.985); }
        .sp-follow {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 0 8px;
          min-height: 28px;
          border-radius: 6px;
          border: 1px solid ${C.lineStrong};
          background: ${C.card};
          color: ${C.body};
          font-family: ${SANS};
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease, transform 100ms ease-out;
        }
        .sp-follow:hover {
          border-color: ${C.orangeBorder};
          color: ${C.orangeText};
        }
        .sp-follow[data-on="true"] {
          background: ${C.goodTint};
          border-color: color-mix(in srgb, ${C.good} 35%, ${C.line});
          color: ${C.goodText};
        }
        .sp-follow:active { transform: scale(0.96); }
        @media (hover: hover) {
          .sp-card:hover {
            border-color: ${C.orangeBorder};
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .sp-card, .sp-follow { transition: none; transform: none; }
        }
        @media (max-width: 900px) {
          .sp-podium { grid-template-columns: minmax(0, 1fr); }
          .sp-follow { min-height: 36px; }
        }
      `}</style>

      <div className="sp-podium">
        {entries.slice(0, 3).map((e, idx) => {
          const isTracked = signedIn && followed.has(e.id)
          const tm = MLB_TEAMS.find(t => t.abbrev === e.team)
          const clubCol = tm?.primary_color ?? (idx === 0 ? C.orange : C.blue)
          return (
            <Link
              key={e.id}
              href={playerPath(e.id, e.name)}
              className="sp-card"
              data-first={idx === 0}
              style={{
                background: `linear-gradient(135deg, color-mix(in srgb, ${clubCol} ${idx === 0 ? '18%' : '13%'}, ${C.card}) 0%, color-mix(in srgb, ${clubCol} 6%, ${C.card}) 100%)`,
                borderColor: `color-mix(in srgb, ${clubCol} 38%, ${C.line})`,
                borderTop: `3px solid ${clubCol}`,
              }}
            >
              {tm && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={teamLogoUrl(tm.id)}
                  alt=""
                  aria-hidden="true"
                  width={78}
                  height={78}
                  style={{
                    position: 'absolute',
                    right: -6,
                    bottom: -8,
                    width: 78,
                    height: 78,
                    objectFit: 'contain',
                    opacity: 0.09,
                    pointerEvents: 'none',
                    zIndex: 0,
                  }}
                />
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <Headshot id={e.id} name={e.name} size={48} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 800,
                        letterSpacing: '0.08em',
                        color: idx === 0 ? C.orangeText : C.blueText,
                      }}
                    >
                      #{idx + 1}
                    </span>
                    <span style={{ fontSize: 14.5, fontWeight: 700, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {e.name}
                    </span>
                    {tm && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={teamLogoUrl(tm.id)} alt="" width={16} height={16} style={{ width: 16, height: 16, objectFit: 'contain', flexShrink: 0 }} />
                    )}
                    <TeamChip abbr={e.team} />
                  </div>
                  <div style={{ fontSize: 11.5, color: C.mute, marginTop: 2 }}>
                    {e.n} {e.nLabel}
                    {e.secondaryLabel && e.secondaryDisplay ? ` · ${e.secondaryLabel} ${e.secondaryDisplay}` : ''}
                  </div>
                  <div style={{ marginTop: 7 }}>
                    <button
                      type="button"
                      className="sp-follow"
                      data-on={isTracked}
                      disabled={busyId === e.id}
                      onClick={ev => void toggleFollow(e.id, e.name, ev)}
                    >
                      {isTracked ? <Check size={11} aria-hidden="true" /> : <Plus size={11} aria-hidden="true" />}
                      <span>{isTracked ? 'Tracked' : 'Follow'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: idx === 0 ? C.orangeText : C.blueText }}>
                  {e.primaryLabel}
                </div>
                <div
                  style={{
                    fontFamily: DISPLAY,
                    fontSize: 26,
                    fontWeight: 800,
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
          borderRadius: 6,
          background: signedIn ? C.card : `color-mix(in srgb, ${C.orangeTint} 50%, ${C.card})`,
          border: `1px solid ${signedIn ? C.line : C.orangeBorder}`,
        }}
      >
        <div style={{ fontSize: 12.5, color: C.body }}>
          <b style={{ color: C.ink }}>{qualifiedCount}</b> qualified of <b style={{ color: C.ink }}>{totalCount}</b> players
          {minText ? ` · ${minText}` : ''}
          {limitHit ? ` · ${FOLLOW_LIMIT_MESSAGE}` : !signedIn ? ' · Sign in free to unlock full rows, multi-year chart studio & player follows.' : ''}
        </div>
        {!signedIn && (
          <button
            type="button"
            onClick={() => openSignup('stats_page_banner')}
            style={{
              border: 0,
              borderRadius: 6,
              minHeight: 36,
              padding: '0 13px',
              background: C.orange,
              color: '#FFFFFF',
              fontFamily: SANS,
              fontSize: 12,
              fontWeight: 700,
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
          padding: 4,
          borderRadius: 6,
          background: C.sand,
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
            borderRadius: 6,
            padding: '0 14px',
            minHeight: 38,
            fontFamily: SANS,
            fontSize: 12.5,
            fontWeight: 700,
            cursor: 'pointer',
            background: group === 'batters' ? C.card : 'transparent',
            color: group === 'batters' ? C.orangeText : C.body,
            outline: group === 'batters' ? `1px solid ${C.lineStrong}` : 'none',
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
            borderRadius: 6,
            padding: '0 14px',
            minHeight: 38,
            fontFamily: SANS,
            fontSize: 12.5,
            fontWeight: 700,
            cursor: 'pointer',
            background: group === 'pitchers' ? C.card : 'transparent',
            color: group === 'pitchers' ? C.blueText : C.body,
            outline: group === 'pitchers' ? `1px solid ${C.lineStrong}` : 'none',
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
