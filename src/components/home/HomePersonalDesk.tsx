'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Headshot } from './Logo'
import { TeamBadge } from '@/components/front-office/pitching/Avatar'
import XMark from '@/components/XMark'
import { FREE_LIMITS } from '@/lib/follows/config'
import { MLB_TEAMS } from '@/lib/teams'
import { signupHref } from '@/lib/site'
import type {
  FollowCard,
  HubUpdate,
  HubUpdateType,
  HubViewerFree,
  HubViewerPro,
} from '@/lib/mlb-hub/types'

const SURFACE = '#FFFFFF'
const CANVAS = '#F7F6F3'
const SOFT = '#EFECE6'
const LINE = '#DFDCD4'
const INK = '#181715'
const BODY = '#45423C'
const MUTE = '#69645C'
const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'
const GOOD = '#1D9E75'
const WARN = '#C83B0E'

type FeedFilter = 'all' | 'player' | 'team'

function updateAge(date: string): string {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  const diff = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`)) / 86_400_000)
  if (diff <= 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return `${diff}d ago`
}

function updateLabel(type: HubUpdateType): string {
  switch (type) {
    case 'roster': return 'Roster move'
    case 'form': return 'Form signal'
    case 'shape': return 'Pitch shape'
    case 'location': return 'Location'
    case 'mix': return 'Pitch mix'
    case 'prospect': return 'Prospect'
    case 'tracked': return 'Tracked'
  }
}

function updateToneColor(u: HubUpdate): string {
  if (u.type === 'shape' || u.type === 'location' || u.type === 'mix' || u.type === 'prospect') return ORANGE_TEXT
  if (u.type === 'form') return /heating/i.test(u.text) ? GOOD : WARN
  return MUTE
}

function UpdateAvatar({ subject }: { subject: HubUpdate['subject'] }) {
  if (!subject) {
    return (
      <span style={{ width: 46, height: 46, borderRadius: 6, background: SOFT, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <XMark size="22px" />
      </span>
    )
  }
  if (subject.kind === 'team') {
    return (
      <span style={{ width: 46, height: 46, borderRadius: 6, background: CANVAS, border: `1px solid ${LINE}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <TeamBadge id={subject.id} size={36} disc={false} />
      </span>
    )
  }
  return (
    <span style={{ position: 'relative', width: 46, height: 46, display: 'inline-block', flexShrink: 0 }}>
      <Headshot id={subject.id} name={subject.name} size={46} />
      {subject.teamId ? (
        <span style={{ position: 'absolute', right: -3, bottom: -2, borderRadius: '50%', boxShadow: '0 0 0 1px #DFDCD4' }}>
          <TeamBadge id={subject.teamId} size={20} disc />
        </span>
      ) : null}
    </span>
  )
}

function FollowItemCard({ c }: { c: FollowCard }) {
  const formText = c.form === 'heating' ? 'Heating up' : c.form === 'cooling' ? 'Cooling off' : null
  const formColor = c.form === 'heating' ? GOOD : c.form === 'cooling' ? WARN : MUTE
  const topBorder = c.form === 'heating' ? GOOD : c.form === 'cooling' ? ORANGE : INK

  return (
    <article
      style={{
        background: SURFACE,
        border: `1px solid ${LINE}`,
        borderTop: `3px solid ${topBorder}`,
        borderRadius: 6,
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        minWidth: 0,
      }}
    >
      <Link href={c.href} style={{ display: 'flex', alignItems: 'center', gap: 11, color: INK, textDecoration: 'none', minWidth: 0 }}>
        {c.kind === 'player' ? (
          <Headshot id={c.id} name={c.name} size={44} />
        ) : (
          <span style={{ width: 44, height: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <TeamBadge id={c.id} size={40} disc={false} />
          </span>
        )}
        <span style={{ minWidth: 0, flex: 1 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 800, color: INK, lineHeight: 1.2 }}>{c.name}</span>
          <span style={{ display: 'block', fontSize: 13, color: MUTE, marginTop: 2 }}>
            {c.kind === 'team' ? 'Followed club' : [c.team, c.pos, c.level].filter(Boolean).join(' · ') || 'Player'}
          </span>
        </span>
      </Link>

      {formText && (
        <span style={{ fontSize: 13, fontWeight: 800, color: formColor }}>{formText}</span>
      )}

      {c.today && (
        <p style={{ margin: 0, fontSize: 13, color: BODY, lineHeight: 1.4 }}>{c.today}</p>
      )}

      <div style={{ marginTop: 'auto', paddingTop: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <Link href={c.href} style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
          {c.kind === 'team' ? 'Club page →' : 'Open profile →'}
        </Link>
        {c.gameHref && (
          <Link href={c.gameHref} style={{ fontSize: 13, fontWeight: 700, color: INK, textDecoration: 'underline', textUnderlineOffset: 3 }}>
            {c.gameHref.endsWith('/postgame') ? 'Postgame' : 'Scout sheet'}
          </Link>
        )}
      </div>
    </article>
  )
}

export function SignedInPersonalDesk({
  audience,
  viewer,
}: {
  audience: 'free' | 'pro'
  viewer: HubViewerFree | HubViewerPro | null
}) {
  const [filter, setFilter] = useState<FeedFilter>('all')
  const [showAllUpdates, setShowAllUpdates] = useState(false)

  const isPro = audience === 'pro'
  const proViewer = viewer && viewer.tier === 'pro' ? viewer : null
  const follows = viewer?.follows ?? []
  const followedPlayersCount = follows.filter(f => f.kind === 'player').length
  const followedClubsCount = follows.filter(f => f.kind === 'team').length

  const rawUpdates = (viewer?.updates ?? []).filter(u => isPro || !u.proOnly)
  const playerUpdatesCount = rawUpdates.filter(u => u.subject?.kind !== 'team').length
  const teamUpdatesCount = rawUpdates.length - playerUpdatesCount
  const filteredUpdates = rawUpdates.filter(u => {
    if (filter === 'all') return true
    if (filter === 'team') return u.subject?.kind === 'team'
    return u.subject?.kind !== 'team'
  })
  const shownUpdates = showAllUpdates ? filteredUpdates : filteredUpdates.slice(0, 6)

  const rules = proViewer?.rules ?? null
  const pitchersTonight = proViewer?.pitchersTonight ?? []
  const jumpBack = viewer?.jumpBack ?? []
  const team = viewer?.team ?? null

  return (
    <section className="hpd-root" aria-label="My x9Lab personal scouting desk">
      <style>{`
        .hpd-root {
          background: ${CANVAS};
          border-bottom: 1px solid ${LINE};
          padding: 26px 0 32px;
        }
        .hpd-stack {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .hpd-card {
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 6px;
          padding: 22px 24px;
          box-shadow: 0 1px 2px rgba(24, 23, 21, 0.04), 0 10px 28px -16px rgba(24, 23, 21, 0.08);
        }
        .hpd-since-head {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 14px 20px;
          flex-wrap: wrap;
        }
        .hpd-seg {
          display: inline-grid;
          grid-template-columns: repeat(3, auto);
          gap: 2px;
          padding: 3px;
          background: ${SOFT};
          border: 1px solid ${LINE};
          border-radius: 6px;
        }
        .hpd-seg-btn {
          appearance: none;
          border: 0;
          border-radius: 4px;
          padding: 5px 13px;
          background: transparent;
          font-size: 13px;
          font-weight: 800;
          color: ${MUTE};
          cursor: pointer;
          transition: background-color 160ms cubic-bezier(0.22, 1, 0.36, 1), color 160ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hpd-seg-btn[aria-selected="true"] {
          background: ${SURFACE};
          color: ${INK};
          box-shadow: 0 1px 2px rgba(24, 23, 21, 0.12);
        }
        .hpd-feed-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 4px 28px;
          margin-top: 16px;
        }
        .hpd-feed-row {
          display: grid;
          grid-template-columns: 46px minmax(0, 1fr);
          gap: 14px;
          padding: 13px 0;
          border-top: 1px solid ${LINE};
          color: ${INK};
          text-decoration: none;
          align-items: start;
        }
        .hpd-feed-row:hover .hpd-feed-title {
          color: ${ORANGE_TEXT};
        }
        .hpd-feed-title {
          font-size: 15px;
          font-weight: 700;
          line-height: 1.35;
          color: ${INK};
          margin-top: 2px;
          transition: color 160ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hpd-modules-row {
          display: grid;
          grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr) minmax(0, 1fr);
          gap: 18px;
          align-items: stretch;
        }
        .hpd-module {
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 6px;
          padding: 18px 20px;
          display: flex;
          flex-direction: column;
          gap: 12px;
          min-width: 0;
        }
        .hpd-follows-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
          gap: 14px;
          margin-top: 12px;
        }
        .hpd-row-link {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 9px 0;
          border-top: 1px solid ${LINE};
          font-size: 15px;
          font-weight: 700;
          color: ${INK};
          text-decoration: none;
        }
        .hpd-row-link:hover {
          color: ${ORANGE_TEXT};
        }
        .hpd-meter-track {
          height: 7px;
          background: ${SOFT};
          border-radius: 4px;
          overflow: hidden;
          margin-top: 5px;
        }
        .hpd-meter-fill {
          height: 100%;
          background: ${ORANGE};
          border-radius: 4px;
        }
        @media (max-width: 1120px) {
          .hpd-modules-row {
            grid-template-columns: minmax(0, 1fr);
          }
          .hpd-feed-grid {
            grid-template-columns: minmax(0, 1fr);
          }
        }
        @media (max-width: 720px) {
          .hpd-card, .hpd-module {
            padding: 16px;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .hpd-seg-btn, .hpd-feed-title { transition: none; }
        }
      `}</style>

      <div className="hr2-wrap hpd-stack">
        {/* 1. MY X9LAB "SINCE YOU WERE LAST HERE" VISUAL FEED */}
        <section className="hpd-card" aria-label="Since you were last here">
          <div className="hpd-since-head">
            <div>
              <h2 className="hr2-h2">Since you were last here</h2>
              <p className="hr2-sm" style={{ marginTop: 4 }}>
                {rawUpdates.length === 0
                  ? 'You are all caught up across your followed players and clubs.'
                  : `${rawUpdates.length} update${rawUpdates.length === 1 ? '' : 's'} · ${playerUpdatesCount} on players · ${teamUpdatesCount} on clubs`}
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              {rawUpdates.length > 0 && (
                <div className="hpd-seg" role="tablist" aria-label="Filter updates">
                  {(
                    [
                      ['all', 'All'],
                      ['player', 'Players'],
                      ['team', 'Clubs'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      className="hpd-seg-btn"
                      aria-selected={filter === key}
                      onClick={() => {
                        setFilter(key)
                        setShowAllUpdates(false)
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <Link href="/me/trends" style={{ fontSize: 15, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                Trend Explorer →
              </Link>
            </div>
          </div>

          {viewer?.tier === 'free' && viewer.hasProUpdates && (
            <div style={{ marginTop: 14, padding: '12px 14px', background: CANVAS, borderLeft: `3px solid ${ORANGE}`, borderRadius: '0 6px 6px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <p className="hr2-body" style={{ color: INK, fontWeight: 700, maxWidth: 'none' }}>
                A pitcher you follow moved off his usual shape in his last outing.
              </p>
              <Link href="/pricing" style={{ fontSize: 15, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none', whiteSpace: 'nowrap' }}>
                Unlock on Pro →
              </Link>
            </div>
          )}

          {shownUpdates.length > 0 ? (
            <>
              <div className="hpd-feed-grid">
                {shownUpdates.map(u => (
                  <Link key={u.id} href={u.href} className="hpd-feed-row">
                    <UpdateAvatar subject={u.subject} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: MUTE }}>
                        <span style={{ color: updateToneColor(u), fontWeight: 800 }}>{updateLabel(u.type)}</span>
                        <span>· {updateAge(u.date)}</span>
                      </div>
                      <div className="hpd-feed-title">{u.text}</div>
                      {u.sample && (
                        <div className="hr2-sm" style={{ marginTop: 3 }}>{u.sample}</div>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
              {filteredUpdates.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllUpdates(s => !s)}
                  style={{ marginTop: 10, padding: '6px 0', background: 'none', border: 0, fontSize: 15, fontWeight: 800, color: ORANGE_TEXT, cursor: 'pointer' }}
                >
                  {showAllUpdates ? 'Show fewer' : `Show all ${filteredUpdates.length} updates`}
                </button>
              )}
            </>
          ) : (
            <p className="hr2-body" style={{ marginTop: 14 }}>
              No form swings, pitch-shape shifts, or roster moves flagged for your follows right now.{' '}
              <Link href="/me/rules" style={{ color: ORANGE_TEXT, fontWeight: 800, textDecoration: 'none' }}>
                Review Watch Rules →
              </Link>
            </p>
          )}
        </section>

        {/* 2. YOUR FOLLOWED PLAYERS & CLUBS VISUAL STRIP */}
        <section aria-label="Your followed players and clubs">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h2 className="hr2-h3" style={{ fontSize: 15 }}>
                Your follows ({viewer?.followsTotal ?? follows.length}
                {!isPro ? ` · Free cap: ${FREE_LIMITS.player} players, ${FREE_LIMITS.team} clubs` : ' · Unlimited'})
              </h2>
            </div>
            <Link href="/me" style={{ fontSize: 15, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
              Manage on My x9Lab →
            </Link>
          </div>

          {!isPro && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 18, marginTop: 10, maxWidth: 560 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  <span>Players followed</span>
                  <span>{followedPlayersCount} / {FREE_LIMITS.player}</span>
                </div>
                <div className="hpd-meter-track">
                  <div className="hpd-meter-fill" style={{ width: `${Math.min(100, Math.round((followedPlayersCount / FREE_LIMITS.player) * 100))}%` }} />
                </div>
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  <span>Clubs followed</span>
                  <span>{followedClubsCount} / {FREE_LIMITS.team}</span>
                </div>
                <div className="hpd-meter-track">
                  <div className="hpd-meter-fill" style={{ width: `${Math.min(100, Math.round((followedClubsCount / FREE_LIMITS.team) * 100))}%` }} />
                </div>
              </div>
            </div>
          )}

          {follows.length > 0 ? (
            <div className="hpd-follows-grid">
              {follows.slice(0, 6).map(c => (
                <FollowItemCard key={`${c.kind}-${c.id}`} c={c} />
              ))}
            </div>
          ) : (
            <div className="hpd-module" style={{ marginTop: 10 }}>
              <p className="hr2-body">
                Search any MLB or minor-league player above and follow them to populate your personal scouting cards here.
              </p>
            </div>
          )}
        </section>

        {/* 3. MY X9LAB 3-MODULE PERSONAL BAR: YOUR CLUB + WHERE YOU LEFT OFF + ACTIVE WATCH RULES */}
        <div className="hpd-modules-row">
          {/* Your Club */}
          <section className="hpd-module" aria-label="Your club">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
              <h3 className="hr2-h3">Your club</h3>
              {team && (
                <Link href={`/mlb/teams/${team.slug}`} style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                  Team page →
                </Link>
              )}
            </div>
            {team ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <Link href={`/mlb/teams/${team.slug}`} style={{ display: 'flex', alignItems: 'center', gap: 12, color: INK, textDecoration: 'none', minWidth: 0 }}>
                    <TeamBadge id={team.id} size={46} disc={false} />
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 15, fontWeight: 800, color: INK }}>{team.name}</span>
                      {team.next ? (
                        <span className="hr2-sm" style={{ display: 'block' }}>Next: {team.next.label} ({team.next.date})</span>
                      ) : team.last?.result ? (
                        <span className="hr2-sm" style={{ display: 'block' }}>Last: {team.last.result}</span>
                      ) : null}
                    </span>
                  </Link>
                  {team.record && (
                    <span className="hr2-stat-big" style={{ flexShrink: 0 }}>{team.record}</span>
                  )}
                </div>
                <div style={{ marginTop: 'auto' }}>
                  {[
                    { label: 'Club scout reports', href: `/mlb/scout-reports?view=team&team=${team.abbrev}` },
                    { label: 'Club Pitch Shape Lab', href: `/mlb/lab/pitch-shape?team=${team.abbrev}` },
                    { label: 'Rotation Lab', href: `/mlb/lab/rotation?team=${team.abbrev}` },
                  ].map(item => (
                    <Link key={item.href} href={item.href} className="hpd-row-link">
                      <span>{item.label}</span>
                      <span style={{ color: ORANGE_TEXT }}>→</span>
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              <p className="hr2-sm">
                Follow your club from any team page to pin its logo, record, and scout sheets right here.
              </p>
            )}
          </section>

          {/* Where you left off */}
          <section className="hpd-module" aria-label="Where you left off">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
              <h3 className="hr2-h3">Where you left off</h3>
              <Link href="/me" style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                My x9Lab →
              </Link>
            </div>
            {jumpBack.length > 0 ? (
              <div>
                {jumpBack.slice(0, 4).map(j => (
                  <Link key={`${j.kind}-${j.refId}`} href={j.href} className="hpd-row-link">
                    <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.label}</span>
                    <span style={{ color: ORANGE_TEXT, flexShrink: 0 }}>→</span>
                  </Link>
                ))}
              </div>
            ) : (
              <div>
                {[
                  { label: 'Pitch Shape Lab (5 levels)', href: '/mlb/lab/pitch-shape' },
                  { label: 'Pitching Lab', href: '/mlb/lab/pitching-lab' },
                  { label: 'Batting Lab', href: '/mlb/lab/batting-lab' },
                  { label: 'Ask the Stats', href: '/mlb/ask' },
                ].map(item => (
                  <Link key={item.href} href={item.href} className="hpd-row-link">
                    <span>{item.label}</span>
                    <span style={{ color: ORANGE_TEXT }}>→</span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Active Watch Rules & Tonight's Openers */}
          <section className="hpd-module" aria-label="Watchlist rules and tonight's openers">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
              <h3 className="hr2-h3">
                {pitchersTonight.length > 0
                  ? `Your pitchers tonight (${pitchersTonight.length})`
                  : rules
                    ? `Active Watch Rules (${rules.count})`
                    : 'Post-game Watch Rules'}
              </h3>
              <Link href="/me/rules" style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                Edit rules →
              </Link>
            </div>

            {pitchersTonight.length > 0 ? (
              <div>
                {pitchersTonight.slice(0, 3).map(p => (
                  <Link key={p.id} href={`/mlb/${p.slug}/scout-report`} className="hpd-row-link">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <Headshot id={p.id} name={p.name} size={32} />
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: 'block', fontSize: 15, fontWeight: 800 }}>{p.name}</span>
                        <span className="hr2-sm">{p.opponent} · {p.timeLabel}</span>
                      </span>
                    </span>
                    <span style={{ color: ORANGE_TEXT, flexShrink: 0 }}>Scout →</span>
                  </Link>
                ))}
              </div>
            ) : rules && rules.items.length > 0 ? (
              <div>
                {rules.items.slice(0, 4).map(line => (
                  <div key={line} style={{ padding: '8px 0', borderTop: `1px solid ${LINE}`, fontSize: 13, color: BODY, lineHeight: 1.4 }}>
                    {line}
                  </div>
                ))}
                <p className="hr2-sm" style={{ marginTop: 8 }}>
                  {rules.email && rules.email !== 'off' ? `Email delivery: ${rules.email}` : 'In-app bell notifications active'}
                </p>
              </div>
            ) : (
              <p className="hr2-sm">
                {isPro
                  ? 'Set automated rules for fastball velocity dips, pitch-shape drift, location shifts, and 75+ prospect grades.'
                  : 'Set free post-game alerts for 1.5+ mph fastball dips, new pitch usage, and roster moves.'}
              </p>
            )}
          </section>
        </div>
      </div>
    </section>
  )
}

export function SignedOutClubPersonalizer() {
  const sortedTeams = [...MLB_TEAMS].sort((a, b) => a.name.localeCompare(b.name))
  const [selectedSlug, setSelectedSlug] = useState<string>('phillies')
  const club = sortedTeams.find(t => t.slug === selectedSlug) ?? sortedTeams[0]

  return (
    <div
      style={{
        background: SURFACE,
        border: `1px solid ${LINE}`,
        borderTop: `3px solid ${ORANGE}`,
        borderRadius: 6,
        padding: '16px 18px',
        display: 'grid',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <h3 className="hr2-h3">Preview your club desk</h3>
        <select
          aria-label="Choose your MLB club"
          value={selectedSlug}
          onChange={e => setSelectedSlug(e.target.value)}
          style={{
            background: CANVAS,
            border: `1px solid #CFCAC0`,
            borderRadius: 6,
            padding: '5px 9px',
            fontSize: 13,
            fontWeight: 700,
            color: INK,
            cursor: 'pointer',
          }}
        >
          {sortedTeams.map(t => (
            <option key={t.slug} value={t.slug}>{t.short}</option>
          ))}
        </select>
      </div>

      {club && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <TeamBadge id={club.id} size={42} disc={false} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: INK }}>{club.name}</div>
              <div className="hr2-sm">{club.league} {club.division}</div>
            </div>
          </div>

          <div style={{ display: 'grid' }}>
            {[
              { label: `${club.short} team page`, href: `/mlb/teams/${club.slug}` },
              { label: `${club.short} scout reports`, href: `/mlb/scout-reports?view=team&team=${club.abbrev}` },
              { label: `${club.short} Pitch Shape map`, href: `/mlb/lab/pitch-shape?team=${club.abbrev}` },
            ].map(link => (
              <Link
                key={link.href}
                href={link.href}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '8px 0',
                  borderTop: `1px solid ${LINE}`,
                  fontSize: 13,
                  fontWeight: 700,
                  color: INK,
                  textDecoration: 'none',
                }}
              >
                <span>{link.label}</span>
                <span style={{ color: ORANGE_TEXT }}>→</span>
              </Link>
            ))}
          </div>

          <Link
            href={signupHref('home_v2_club_preview')}
            style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}
          >
            Save {club.short} to My x9Lab free →
          </Link>
        </>
      )}
    </div>
  )
}
