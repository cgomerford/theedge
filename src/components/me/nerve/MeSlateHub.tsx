'use client'

// src/components/me/nerve/MeSlateHub.tsx
//
// Daily Game & Slate Hub at the top of My x9Lab:
// Shows everything happening around your followed MLB clubs, MLB players, and MiLB prospects:
//   - Just played: latest game lines, ESPN fantasy points, post-game report links, and shape deviation cues
//   - Coming up: upcoming matchups & probable game-preview links across your clubs and players
//   - Followed clubs: live W-L records, last result, next matchup, and Team Desk links
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { C } from '@/components/team/ui'
import { teamLogoUrl } from '@/lib/mlb'
import { labPath, playerPath } from '@/lib/player-slug'
import { dateShort } from '@/components/me/ui'
import type { FollowedPlayer, FollowedTeam } from '@/lib/follows/me-data'
import type { LastGameShape } from '@/lib/follows/last-game-shape'

type SlateTab = 'played' | 'upcoming' | 'clubs'

export default function MeSlateHub({
  players,
  teams,
  shapes,
  inSeason,
  statsSeason,
  pickHref,
}: {
  players: FollowedPlayer[]
  teams: FollowedTeam[]
  shapes: LastGameShape[]
  inSeason: boolean
  statsSeason: number
  pickHref: string | null
}) {
  const [tab, setTab] = useState<SlateTab>(players.some(p => p.lastGame) ? 'played' : 'clubs')

  const shapeByPitcher = useMemo(() => new Map(shapes.map(s => [s.pitcherId, s])), [shapes])

  const recentGames = useMemo(
    () =>
      players
        .filter(p => p.lastGame)
        .map(p => {
          const sh = shapeByPitcher.get(p.id)
          const flagged = sh?.rows.filter(r => !r.thin && (r.velo.flagged || r.ivb.flagged || r.hb.flagged || r.slot.flagged)) ?? []
          return {
            player: p,
            date: p.lastGame!.date,
            line: p.lastGame!.line,
            opp: p.lastGame!.opp,
            kind: p.lastGame!.kind,
            fp: p.lastGame!.fantasy,
            slug: p.lastGame!.slug,
            flaggedCount: flagged.length,
            topFlag: flagged[0] ?? null,
          }
        })
        .sort((a, b) => b.date.localeCompare(a.date)),
    [players, shapeByPitcher],
  )

  const upcomingItems = useMemo(() => {
    const out: {
      key: string
      date: string
      title: string
      sub: string
      label: string
      href: string
      teamId: number | null
      playerId: number | null
      level: string
    }[] = []
    const seenGame = new Set<string>()
    for (const t of teams) {
      if (!t.next) continue
      const k = `${t.next.date}-${t.next.slug}`
      seenGame.add(k)
      out.push({
        key: `t-${t.id}`,
        date: t.next.date,
        title: t.name,
        sub: t.record ? `Club · ${t.record}` : 'Followed club',
        label: t.next.label,
        href: `/mlb/${t.next.slug}/game-preview`,
        teamId: t.id,
        playerId: null,
        level: 'MLB',
      })
    }
    for (const p of players) {
      if (!p.next) continue
      const k = `${p.next.date}-${p.next.slug}-${p.id}`
      if (seenGame.has(k)) continue
      out.push({
        key: `p-${p.id}`,
        date: p.next.date,
        title: p.name,
        sub: [p.teamAbbrev ?? p.level ?? 'MLB', p.pos].filter(Boolean).join(' · '),
        label: p.next.label,
        href: `/mlb/${p.next.slug}/game-preview`,
        teamId: p.teamId,
        playerId: p.id,
        level: p.level ?? 'MLB',
      })
    }
    return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 12)
  }, [teams, players])

  return (
    <section id="desk-overview" className="mn-card" aria-label="Game slate, last results, and followed clubs">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick">Slate and recent games</p>
          <h2>What just happened and what comes next</h2>
          <p className="mn-subtext">
            Latest MLB and minor league box scores, fantasy output, upcoming matchups, and club standings for everyone you follow.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div className="mn-seg" role="group" aria-label="Slate view">
            <button type="button" aria-pressed={tab === 'played'} onClick={() => setTab('played')}>
              Just played ({recentGames.length})
            </button>
            <button type="button" aria-pressed={tab === 'upcoming'} onClick={() => setTab('upcoming')}>
              Coming up ({upcomingItems.length})
            </button>
            <button type="button" aria-pressed={tab === 'clubs'} onClick={() => setTab('clubs')}>
              Clubs ({teams.length})
            </button>
          </div>
          {pickHref && (
            <Link href={pickHref} className="mn-link" style={{ minHeight: 36 }}>
              Edit follows →
            </Link>
          )}
        </div>
      </div>

      {tab === 'played' && (
        recentGames.length === 0 ? (
          <p className="mn-subtext" style={{ padding: '10px 0' }}>
            No completed {statsSeason} games logged for your followed players yet. Follow players from any club or leaderboard to populate last-game box lines and fantasy points here.
          </p>
        ) : (
          <div className="mn-tw">
            <table className="mn-tbl">
              <thead>
                <tr>
                  <th>Player</th>
                  <th style={{ textAlign: 'left' }}>Level</th>
                  <th style={{ textAlign: 'left' }}>Date and opponent</th>
                  <th style={{ textAlign: 'left' }}>Box line</th>
                  <th>Fantasy pts</th>
                  <th style={{ textAlign: 'left' }}>Baseline check</th>
                  <th style={{ textAlign: 'right' }}>Reports</th>
                </tr>
              </thead>
              <tbody>
                {recentGames.slice(0, 12).map(g => {
                  const p = g.player
                  const fpColor = g.fp == null ? C.faint : g.fp >= 10 ? C.goodText : g.fp < 0 ? C.blueText : C.ink
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link
                          href={playerPath(p.id, p.name)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: C.ink, textDecoration: 'none', minHeight: 38 }}
                        >
                          <Headshot id={p.id} name={p.name} size={30} />
                          <span>
                            <b style={{ display: 'block', fontSize: 13.5, lineHeight: 1.15 }}>{p.name}</b>
                            <span style={{ fontSize: 11.5, color: C.mute }}>{[p.teamAbbrev, p.pos].filter(Boolean).join(' · ')}</span>
                          </span>
                        </Link>
                      </td>
                      <td style={{ textAlign: 'left', fontWeight: 700, color: (p.level ?? 'MLB') === 'MLB' ? C.ink : C.orangeText }}>
                        {p.level ?? 'MLB'}
                      </td>
                      <td style={{ textAlign: 'left', color: C.body, fontSize: 12.5 }}>
                        <b>{dateShort(g.date)}</b> {g.opp ? `vs ${g.opp}` : ''}
                      </td>
                      <td style={{ textAlign: 'left', fontWeight: 700, color: C.ink, fontSize: 12.5 }}>
                        {g.line}
                      </td>
                      <td style={{ fontWeight: 800, color: fpColor }}>
                        {g.fp != null ? `${g.fp > 0 ? '+' : ''}${g.fp.toFixed(1)}` : '–'}
                      </td>
                      <td style={{ textAlign: 'left', fontSize: 12 }}>
                        {g.topFlag ? (
                          <span style={{ color: C.orangeText, fontWeight: 700 }}>
                            {g.topFlag.name} moved ({g.flaggedCount} {g.flaggedCount === 1 ? 'flag' : 'flags'})
                          </span>
                        ) : p.change.rows?.[0] ? (
                          <span style={{ color: C.mute }}>
                            30d {p.change.rows[0].label}: <b style={{ color: C.ink }}>{p.change.rows[0].last30}</b>
                          </span>
                        ) : (
                          <span style={{ color: C.mute }}>{!p.isPitcher ? '–' : shapeByPitcher.has(p.id) ? 'Matched his season' : 'No pitch data'}</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 10, alignItems: 'center' }}>
                          {g.slug && (
                            <Link href={`/mlb/${g.slug}/postgame`} className="mn-link" style={{ minHeight: 34, fontSize: 12 }}>
                              Post-game
                            </Link>
                          )}
                          <Link
                            href={p.isPitcher ? labPath('pitching', p.id, p.name) : labPath('batting', p.id, p.name)}
                            className="mn-link"
                            style={{ minHeight: 34, fontSize: 12, color: C.body }}
                          >
                            Lab
                          </Link>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === 'upcoming' && (
        upcomingItems.length === 0 ? (
          <p className="mn-subtext" style={{ padding: '10px 0' }}>
            {inSeason
              ? 'No scheduled games in the upcoming 21-day window for your followed clubs or players.'
              : 'Upcoming MLB schedules and probable matchup previews populate as spring and Opening Day approach.'}
          </p>
        ) : (
          <div className="mn-clubs">
            {upcomingItems.map(item => (
              <Link
                key={item.key}
                href={item.href}
                style={{
                  display: 'grid',
                  gap: 6,
                  padding: 12,
                  borderRadius: 6,
                  border: `1px solid ${C.line}`,
                  background: C.cream,
                  color: C.ink,
                  textDecoration: 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    {item.playerId ? (
                      <Headshot id={item.playerId} name={item.title} size={28} />
                    ) : item.teamId ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={teamLogoUrl(item.teamId)} alt="" width={22} height={22} style={{ objectFit: 'contain' }} />
                    ) : null}
                    <b style={{ fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</b>
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: C.orangeText, flexShrink: 0 }}>
                    {dateShort(item.date)}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: C.body }}>
                  <span>{item.sub}</span>
                  <b style={{ color: C.ink }}>{item.label}</b>
                </div>
              </Link>
            ))}
          </div>
        )
      )}

      {tab === 'clubs' && (
        teams.length === 0 ? (
          <p className="mn-subtext" style={{ padding: '10px 0' }}>
            No clubs followed yet. Follow an MLB organization to pin its record, schedule, bullpen, and dugout desk here.
          </p>
        ) : (
          <div className="mn-clubs">
            {teams.map(t => (
              <Link
                key={t.slug}
                href={`/mlb/teams/${t.slug}`}
                style={{
                  display: 'grid',
                  gap: 8,
                  padding: 12,
                  borderRadius: 6,
                  border: `1px solid ${C.line}`,
                  background: C.cream,
                  color: C.ink,
                  textDecoration: 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14.5 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={teamLogoUrl(t.id)} alt="" width={24} height={24} style={{ objectFit: 'contain' }} />
                    {t.name}
                  </span>
                  <b style={{ fontSize: 14, color: C.orangeText }}>{t.record ?? '–'}</b>
                </div>
                <div style={{ fontSize: 12, color: C.body, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span>{t.last?.result ? `Last: ${t.last.result}` : 'Last game pending'}</span>
                  <span style={{ color: C.mute }}>{t.next ? `Next: ${t.next.label}` : ''}</span>
                </div>
              </Link>
            ))}
          </div>
        )
      )}

      <p className="mn-src">
        Fantasy points use standard ESPN points scoring calculated deterministically from official MLB box scores.
      </p>
    </section>
  )
}
