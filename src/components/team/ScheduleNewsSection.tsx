// src/components/team/ScheduleNewsSection.tsx
//
// "What's next" (featured next game + 10-day probable starters board) and
// "News" (club headlines + x9Lab TeamArticles) tabs.

import { Headshot } from '@/components/home/Logo'
import { labPath } from '@/lib/player-slug'
import Link from 'next/link'
import type { Team } from '@/lib/teams'
import { MLB_TEAMS } from '@/lib/teams'
import type { MLBNextGame, MLBNewsItem } from '@/lib/mlb-homepage'
import type { ScheduleRow } from '@/lib/team-schedule'
import { Card, Empty, Section, C, DISPLAY } from './ui'

function timeAgo(iso?: string): string {
  if (!iso) return ''
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000)
  if (h < 1) return 'just now'
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function Probable({ p, rotationTurn }: { p: { personId: number; name: string } | null; rotationTurn?: boolean }) {
  if (!p) return <span style={{ fontSize: 12.5, fontWeight: 600, color: C.mute }}>TBD</span>
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
      <Headshot id={p.personId} name={p.name} size={28} />
      <Link href={labPath('pitching', p.personId, p.name)} style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
        {p.name}
      </Link>
      {rotationTurn && (
        <span
          style={{
            fontSize: 10,
            fontWeight: 800,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            color: C.orangeText,
            background: C.orangeTint,
            border: `1px solid ${C.orangeBorder}`,
            padding: '2px 6px',
            borderRadius: 4,
          }}
        >
          Rotation turn
        </span>
      )}
    </span>
  )
}

export function ScheduleSection({ nextGame, schedule }: { nextGame: MLBNextGame | null; schedule: ScheduleRow[] }) {
  return (
    <Section id="schedule" num="07" title="What's next" sub="The next game on the calendar, probable pitching matchups, and the week ahead.">
      <div className="tp-grid-2">
        <Card title="Next game" note="Matchup & scout report">
          {nextGame ? (
            <div
              style={{
                background: C.cream,
                border: `1px solid ${C.line}`,
                borderRadius: 10,
                padding: 20,
              }}
            >
              <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.orangeText }}>
                {nextGame.isHome ? 'Home game' : 'Road game'}
              </div>
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 36, letterSpacing: '-0.02em', lineHeight: 1.05, color: C.ink, marginTop: 6 }}>
                {nextGame.isHome ? 'vs' : '@'} {nextGame.opponent}
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: C.body, marginTop: 8 }}>
                {nextGame.venue} ·{' '}
                {new Date(nextGame.gameTime).toLocaleString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                  timeZone: 'America/New_York',
                })}{' '}
                ET
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
                <Link
                  href={`/mlb/${nextGame.slug}`}
                  className="tp-btn-primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 40,
                    padding: '0 16px',
                    borderRadius: 6,
                    background: C.orange,
                    color: '#FFFFFF',
                    fontSize: 13.5,
                    fontWeight: 800,
                    textDecoration: 'none',
                  }}
                >
                  Open game preview →
                </Link>
                <Link
                  href={`/mlb/${nextGame.slug}/scout-report`}
                  className="tp-btn-secondary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 40,
                    padding: '0 16px',
                    borderRadius: 6,
                    background: C.surface,
                    border: `1px solid ${C.lineStrong}`,
                    color: C.ink,
                    fontSize: 13.5,
                    fontWeight: 800,
                    textDecoration: 'none',
                  }}
                >
                  Scout report →
                </Link>
              </div>
            </div>
          ) : (
            <Empty>No upcoming games found.</Empty>
          )}
        </Card>

        <Card title="Probable starters" note="Next 10 days · click any arm for Pitching Lab">
          {schedule.length === 0 ? (
            <Empty>No scheduled games in the next 10 days.</Empty>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {schedule.slice(0, 8).map(g => {
                const opp = MLB_TEAMS.find(t => t.abbrev === g.opponentAbbrev)
                return (
                  <div
                    key={g.gamePk}
                    style={{
                      background: C.cream,
                      border: `1px solid ${C.line}`,
                      borderRadius: 8,
                      padding: '10px 12px',
                      display: 'grid',
                      gridTemplateColumns: '56px 64px minmax(0, 1fr)',
                      gap: 10,
                      alignItems: 'center',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    <span style={{ fontSize: 12, fontWeight: 700, color: C.mute }}>
                      {new Date(`${g.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                    {opp ? (
                      <Link href={`/mlb/teams/${opp.slug}`} style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                        {g.isHome ? 'vs' : '@'} {g.opponentAbbrev}
                      </Link>
                    ) : (
                      <span style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>
                        {g.isHome ? 'vs' : '@'} {g.opponentAbbrev}
                      </span>
                    )}
                    <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                      <Probable p={g.teamProbable} rotationTurn={g.teamProbableSource === 'rotation_pattern'} />
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: C.mute }}>vs</span>
                      <Probable p={g.opponentProbable} />
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      </div>
    </Section>
  )
}

export function NewsSection({ team, news, articlesSlot }: { team: Team; news: MLBNewsItem[]; articlesSlot: React.ReactNode }) {
  return (
    <Section id="news" num="08" title="Headlines & analysis" sub={`Latest ${team.name} news alongside x9Lab club coverage.`}>
      <div className="tp-grid-2">
        <Card title={`Latest ${team.short} news`} note="Recent club headlines">
          {news.length === 0 ? (
            <Empty>No recent headlines.</Empty>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {news.slice(0, 8).map(item => (
                <a
                  key={item.id}
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tp-lift-card"
                  style={{
                    display: 'block',
                    background: C.cream,
                    border: `1px solid ${C.line}`,
                    borderRadius: 8,
                    padding: '12px 14px',
                    textDecoration: 'none',
                  }}
                >
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: C.ink, lineHeight: 1.38 }}>{item.headline}</div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: C.mute, marginTop: 5 }}>
                    {timeAgo(item.published)} · Read story ↗
                  </div>
                </a>
              ))}
            </div>
          )}
        </Card>
        <div>{articlesSlot}</div>
      </div>
    </Section>
  )
}
