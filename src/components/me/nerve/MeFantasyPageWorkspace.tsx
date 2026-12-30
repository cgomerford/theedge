'use client'

// src/components/me/nerve/MeFantasyPageWorkspace.tsx
//
// Dedicated Fantasy Baseball HQ workspace for /me/fantasy:
//   1. Scoring Format Switcher (ESPN / Yahoo / Sleeper / CBS / DraftKings)
//   2. Full MeFantasyDesk (Points pace, intent tags, skill vs results, MiLB prospects)
//   3. 7-Day Two-Start Pitchers Matrix (highlighting your followed arms first)
//   4. League Process Gaps (Regression Watch) & quick launch links to /fantasy tools
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { C } from '@/components/team/ui'
import MeFantasyDesk from './MeFantasyDesk'
import { labPath, playerPath } from '@/lib/player-slug'
import {
  scoreHitting,
  scorePitching,
  singlesFromHits,
  type ScoringPlatform,
} from '@/lib/fantasy-scoring'
import type { FollowedPlayer } from '@/lib/follows/me-data'
import type { SquadMember } from '@/lib/gm/cockpit'
import type { TrendData } from '@/lib/follows/trend-data'
import type { TwoStartPitcher } from '@/lib/fantasy-two-start'
import type { RegressionWatchData } from '@/lib/regression-watch'

const PLATFORMS: ScoringPlatform[] = ['ESPN', 'Yahoo', 'CBS', 'DraftKings']

function rescoreTrends(trends: TrendData[], platform: ScoringPlatform): TrendData[] {
  if (platform === 'ESPN') return trends
  return trends.map(tr => ({
    ...tr,
    games: tr.games.map(g => {
      const c = g.c
      if (tr.isPitcher) {
        const ip = (c.outs ?? 0) / 3
        const pts = scorePitching(platform, {
          ip,
          k: c.k ?? 0,
          er: c.er ?? 0,
          bb: c.bb ?? 0,
          h: c.h ?? 0,
          w: 0,
          sv: 0,
          hld: 0,
        }).points
        return { ...g, fp: pts }
      }
      const singles = singlesFromHits(c.h ?? 0, 0, 0, c.hr ?? 0)
      const pts = scoreHitting(platform, {
        singles,
        doubles: 0,
        triples: 0,
        hr: c.hr ?? 0,
        r: 0,
        rbi: 0,
        bb: c.bb ?? 0,
        k: c.so ?? 0,
        sb: 0,
        hbp: c.hbp ?? 0,
        cs: 0,
      }).points
      return { ...g, fp: pts }
    }),
  }))
}

export default function MeFantasyPageWorkspace({
  players,
  members,
  trends,
  twoStarts,
  regressionWatch,
  inSeason,
  isPro,
}: {
  players: FollowedPlayer[]
  members: SquadMember[]
  trends: TrendData[]
  twoStarts: TwoStartPitcher[]
  regressionWatch: RegressionWatchData | null
  inSeason: boolean
  isPro: boolean
}) {
  const [platform, setPlatform] = useState<ScoringPlatform>('ESPN')
  const [regSide, setRegSide] = useState<'batters' | 'pitchers'>('batters')

  const followedIds = useMemo(() => new Set(players.map(p => p.id)), [players])
  const scoredTrends = useMemo(() => rescoreTrends(trends, platform), [trends, platform])

  const sortedTwoStarts = useMemo(() => {
    return [...twoStarts].sort(
      (a, b) => Number(followedIds.has(b.playerId)) - Number(followedIds.has(a.playerId)) || b.combinedScore - a.combinedScore,
    )
  }, [twoStarts, followedIds])

  const regRise = regSide === 'batters' ? (regressionWatch?.batters.rise ?? []) : (regressionWatch?.pitchers.rise ?? [])
  const regDrop = regSide === 'batters' ? (regressionWatch?.batters.drop ?? []) : (regressionWatch?.pitchers.drop ?? [])

  return (
    <>
      {/* Scoring Platform Selector + Quick Fantasy Tools */}
      <section className="mn-card" aria-label="Fantasy scoring format and tools">
        <div className="mn-card-head" style={{ marginBottom: 10 }}>
          <div>
            <p className="mn-kick">League format</p>
            <h2>Scoring preset and fantasy tool suite</h2>
          </div>
          <div className="mn-seg" role="group" aria-label="Choose fantasy scoring platform">
            {PLATFORMS.map(p => (
              <button key={p} type="button" aria-pressed={platform === p} onClick={() => setPlatform(p)}>
                {p}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Link href="/fantasy" className="mn-btn">
            Fantasy Hub
          </Link>
          <Link href="/fantasy/two-start" className="mn-btn">
            Two-Start Matrix
          </Link>
          <Link href="/fantasy/trade-desk" className="mn-btn">
            Trade Desk
          </Link>
          <Link href="/fantasy/prospects" className="mn-btn">
            MiLB Prospects
          </Link>
          <Link href="/fantasy/wrap" className="mn-btn">
            Weekly Wrap
          </Link>
        </div>
        <p className="mn-src">
          {platform === 'ESPN'
            ? 'Showing official ESPN box-score points across last game, 7G, 15G, and season pace.'
            : `Rolling curves rescored with ${platform} default point weights (approximate on counting splits not in game logs).`}
        </p>
      </section>

      {/* Core Followed-Player Fantasy Desk */}
      <MeFantasyDesk players={players} members={members} trends={scoredTrends} isPro={isPro} />

      {/* 7-Day Two-Start Pitchers Planner */}
      <section className="mn-card" aria-label="Upcoming two-start pitchers">
        <div className="mn-card-head">
          <div>
            <p className="mn-kick">Rotation planner</p>
            <h2>Upcoming 7-day two-start pitchers</h2>
            <p className="mn-subtext">
              Probable two-start arms ranked by pitcher quality (FIP, K/9) and opposing lineup difficulty (wRC+, L30 runs/game). Your followed arms appear first.
            </p>
          </div>
          <Link href="/fantasy/two-start" className="mn-link" style={{ minHeight: 36 }}>
            Full Two-Start page →
          </Link>
        </div>

        {sortedTwoStarts.length === 0 ? (
          <p className="mn-subtext" style={{ padding: '8px 0' }}>
            {inSeason
              ? 'No confirmed two-start probable pitchers in the next 7 days yet. Updates hourly as clubs announce rotations.'
              : 'Two-start rotation planning activates automatically once regular-season probable pitchers are posted.'}
          </p>
        ) : (
          <div className="mn-tw">
            <table className="mn-tbl">
              <thead>
                <tr>
                  <th>Pitcher</th>
                  <th>ERA / FIP</th>
                  <th>K/9</th>
                  <th style={{ textAlign: 'left' }}>Two-start schedule</th>
                  <th>Quality</th>
                  <th style={{ textAlign: 'right' }}>Lab</th>
                </tr>
              </thead>
              <tbody>
                {sortedTwoStarts.slice(0, 10).map(sp => {
                  const mine = followedIds.has(sp.playerId)
                  return (
                    <tr key={sp.playerId}>
                      <td>
                        <Link
                          href={playerPath(sp.playerId, sp.playerName)}
                          style={{ fontWeight: 800, color: mine ? C.orangeText : C.ink, textDecoration: 'none' }}
                        >
                          {sp.playerName}
                        </Link>
                        <div style={{ fontSize: 11, color: C.mute }}>
                          {sp.teamName}
                          {mine ? ' · Followed' : ''}
                        </div>
                      </td>
                      <td>
                        {sp.era != null ? sp.era.toFixed(2) : '–'} / {sp.fip != null ? sp.fip.toFixed(2) : '–'}
                      </td>
                      <td>{sp.k9 != null ? sp.k9.toFixed(1) : '–'}</td>
                      <td style={{ textAlign: 'left', fontSize: 12 }}>
                        {sp.starts.map((st, idx) => (
                          <span key={st.date} style={{ marginRight: 12 }}>
                            <b>{st.displayDate}</b> {st.isHome ? 'vs' : '@'} {st.opponent}
                            {idx < sp.starts.length - 1 ? ' ·' : ''}
                          </span>
                        ))}
                      </td>
                      <td style={{ fontWeight: 800, color: sp.combinedScore >= 65 ? C.goodText : C.ink }}>
                        {sp.combinedScore}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <Link
                          href={labPath('pitching', sp.playerId, sp.playerName)}
                          className="mn-link"
                          style={{ minHeight: 34, fontSize: 12 }}
                        >
                          Pitching Lab →
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Process vs Results Regression Radar */}
      <section className="mn-card" aria-label="League process vs results regression radar">
        <div className="mn-card-head">
          <div>
            <p className="mn-kick">Skill vs surface luck</p>
            <h2>MLB process-vs-results radar</h2>
            <p className="mn-subtext">
              Isolates qualified hitters and pitchers whose underlying contact quality diverges sharply from surface box-score results.
            </p>
          </div>
          <div className="mn-seg" role="group" aria-label="Regression radar role">
            <button type="button" aria-pressed={regSide === 'batters'} onClick={() => setRegSide('batters')}>
              Hitters (wOBA vs xwOBA)
            </button>
            <button type="button" aria-pressed={regSide === 'pitchers'} onClick={() => setRegSide('pitchers')}>
              Pitchers (ERA vs FIP)
            </button>
          </div>
        </div>

        {!regressionWatch || (regRise.length === 0 && regDrop.length === 0) ? (
          <p className="mn-subtext">Process-vs-results board populates daily once qualified MLB samples are on file.</p>
        ) : (
          <div className="mn-two-eq">
            <div>
              <p className="mn-kick" style={{ color: C.goodText }}>
                Underlying process stronger than results
              </p>
              <div className="mn-tw">
                <table className="mn-tbl">
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th>Surface</th>
                      <th>Expected</th>
                      <th>Gap</th>
                    </tr>
                  </thead>
                  <tbody>
                    {regRise.slice(0, 8).map(r => (
                      <tr key={`rise-${r.player_id ?? r.player_name}`}>
                        <td>
                          {r.player_id ? (
                            <Link href={playerPath(r.player_id, r.player_name)} style={{ fontWeight: 700, color: C.ink, textDecoration: 'none' }}>
                              {r.player_name}
                            </Link>
                          ) : (
                            <b>{r.player_name}</b>
                          )}
                          {r.team_short && <span style={{ color: C.mute, fontSize: 11.5, marginLeft: 6 }}>{r.team_short}</span>}
                        </td>
                        <td>{r.surface_label}</td>
                        <td>{r.true_label}</td>
                        <td style={{ color: C.goodText, fontWeight: 800 }}>
                          {r.gap >= 0 ? '+' : '−'}
                          {regSide === 'batters' ? Math.abs(r.gap).toFixed(3).replace(/^0/, '') : Math.abs(r.gap).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <p className="mn-kick" style={{ color: C.blueText }}>
                Surface results outpacing process
              </p>
              <div className="mn-tw">
                <table className="mn-tbl">
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th>Surface</th>
                      <th>Expected</th>
                      <th>Gap</th>
                    </tr>
                  </thead>
                  <tbody>
                    {regDrop.slice(0, 8).map(r => (
                      <tr key={`drop-${r.player_id ?? r.player_name}`}>
                        <td>
                          {r.player_id ? (
                            <Link href={playerPath(r.player_id, r.player_name)} style={{ fontWeight: 700, color: C.ink, textDecoration: 'none' }}>
                              {r.player_name}
                            </Link>
                          ) : (
                            <b>{r.player_name}</b>
                          )}
                          {r.team_short && <span style={{ color: C.mute, fontSize: 11.5, marginLeft: 6 }}>{r.team_short}</span>}
                        </td>
                        <td>{r.surface_label}</td>
                        <td>{r.true_label}</td>
                        <td style={{ color: C.blueText, fontWeight: 800 }}>
                          {r.gap >= 0 ? '+' : '−'}
                          {regSide === 'batters' ? Math.abs(r.gap).toFixed(3).replace(/^0/, '') : Math.abs(r.gap).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>
    </>
  )
}
