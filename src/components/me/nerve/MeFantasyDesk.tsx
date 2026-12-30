'use client'

// src/components/me/nerve/MeFantasyDesk.tsx
//
// Pitcher-List-inspired Fantasy Baseball Command Desk inside My x9Lab:
// Built solely around the players you follow across MLB and Minor Leagues:
//   1. Fantasy Points & Rolling Pace: Last game FP, 7G avg, 15G avg, season avg, rolling sparkline
//   2. Skill vs Results (Deviation Radar): Surface stats vs Statcast expected percentiles & process gaps
//   3. MiLB Prospect Stash Board: Dedicated AAA / AA / High-A / Single-A tracker with box lines & call-up flags
//   4. Roster Intent Tags: Tag any follow as Core, Stash, Watch, or Radar (persisted locally in browser)
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { C, SANS } from '@/components/team/ui'
import { labPath, playerPath } from '@/lib/player-slug'
import type { FollowedPlayer } from '@/lib/follows/me-data'
import type { SquadMember } from '@/lib/gm/cockpit'
import type { TrendData } from '@/lib/follows/trend-data'

type FantasyTab = 'points' | 'process' | 'milb'
type IntentTag = 'Core' | 'Card PC' | 'Prospect' | 'Watch' | 'Radar'
const TAGS: IntentTag[] = ['Core', 'Card PC', 'Prospect', 'Watch', 'Radar']
const TAG_STORAGE_KEY = 'x9-me-roster-tags-v1'

function avgFp(vals: (number | null)[]): number | null {
  const valid = vals.filter((v): v is number => v != null && Number.isFinite(v))
  if (valid.length === 0) return null
  return valid.reduce((a, b) => a + b, 0) / valid.length
}

function MiniPointsSpark({ pts }: { pts: number[] }) {
  if (pts.length < 2) return <span style={{ color: C.faint, fontSize: 12 }}>–</span>
  const w = 74
  const h = 22
  const pad = 2
  const min = Math.min(...pts)
  const max = Math.max(...pts)
  const span = max - min || 1
  const coords = pts.map((v, i) => {
    const x = pad + (i / (pts.length - 1)) * (w - pad * 2)
    const y = h - pad - ((v - min) / span) * (h - pad * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const up = pts[pts.length - 1] >= pts[0]
  const stroke = up ? C.goodText : C.blueText
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
      <polyline fill="none" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" points={coords.join(' ')} />
    </svg>
  )
}

export default function MeFantasyDesk({
  players,
  members,
  trends,
  isPro,
}: {
  players: FollowedPlayer[]
  members: SquadMember[]
  trends: TrendData[]
  isPro: boolean
}) {
  const [tab, setTab] = useState<FantasyTab>('points')
  const [tagFilter, setTagFilter] = useState<'all' | IntentTag>('all')
  const [tags, setTags] = useState<Record<number, IntentTag>>({})

  useEffect(() => {
    try {
      const raw = localStorage.getItem(TAG_STORAGE_KEY)
      if (raw) setTags(JSON.parse(raw) as Record<number, IntentTag>)
    } catch {
      // Ignore storage errors in private mode
    }
  }, [])

  const cycleTag = (id: number) => {
    setTags(prev => {
      const cur = prev[id]
      const nextIdx = cur ? (TAGS.indexOf(cur) + 1) % (TAGS.length + 1) : 0
      const updated = { ...prev }
      if (nextIdx >= TAGS.length) delete updated[id]
      else updated[id] = TAGS[nextIdx]
      try {
        localStorage.setItem(TAG_STORAGE_KEY, JSON.stringify(updated))
      } catch {
        // Ignore
      }
      return updated
    })
  }

  const memberById = useMemo(() => new Map(members.map(m => [m.id, m])), [members])
  const trendById = useMemo(() => new Map(trends.map(t => [t.id, t])), [trends])

  const enriched = useMemo(() => {
    return players.map(p => {
      const m = memberById.get(p.id)
      const tr = trendById.get(p.id)
      const fpSeries = (tr?.games ?? []).map(g => g.fp)
      const last7 = avgFp(fpSeries.slice(-7))
      const last15 = avgFp(fpSeries.slice(-15))
      const seasonAvg = avgFp(fpSeries)
      const paceDelta = last7 != null && seasonAvg != null ? last7 - seasonAvg : null
      const spark = fpSeries.slice(-10).filter((v): v is number => v != null)
      const level = p.level ?? 'MLB'
      const tag = tags[p.id] ?? null
      return {
        player: p,
        member: m,
        level,
        tag,
        lastFp: p.lastGame?.fantasy ?? null,
        last7,
        last15,
        seasonAvg,
        paceDelta,
        gamesLogged: tr?.games.length ?? 0,
        spark,
      }
    })
  }, [players, memberById, trendById, tags])

  const visible = useMemo(
    () =>
      enriched
        .filter(r => (tagFilter === 'all' ? true : r.tag === tagFilter))
        .sort((a, b) => (b.last7 ?? b.lastFp ?? -99) - (a.last7 ?? a.lastFp ?? -99)),
    [enriched, tagFilter],
  )

  const milbRows = useMemo(() => enriched.filter(r => r.level !== 'MLB'), [enriched])

  return (
    <section id="fantasy-desk" className="mn-card" aria-label="Fantasy baseball command desk">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick">Fantasy baseball desk</p>
          <h2>Roster points pace, underlying skill, and minor league prospects</h2>
          <p className="mn-subtext">
            Evaluate every followed player like a fantasy front office: rolling points per game, Statcast process baselines, and minor league prospect monitoring.
          </p>
        </div>

        <div className="mn-seg" role="group" aria-label="Fantasy desk view">
          <button type="button" aria-pressed={tab === 'points'} onClick={() => setTab('points')}>
            Points pace ({players.length})
          </button>
          <button type="button" aria-pressed={tab === 'process'} onClick={() => setTab('process')}>
            Skill vs results
          </button>
          <button type="button" aria-pressed={tab === 'milb'} onClick={() => setTab('milb')}>
            MiLB prospects ({milbRows.length})
          </button>
        </div>
      </div>

      {tab === 'points' && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div className="mn-seg" role="group" aria-label="Filter by roster tag">
              <button type="button" aria-pressed={tagFilter === 'all'} onClick={() => setTagFilter('all')}>
                All follows
              </button>
              {TAGS.map(t => (
                <button key={t} type="button" aria-pressed={tagFilter === t} onClick={() => setTagFilter(t)}>
                  {t}
                </button>
              ))}
            </div>
            <span style={{ fontSize: 11.5, color: C.mute }}>Tap any player&apos;s role tag to cycle Core / Card PC / Prospect / Watch / Radar</span>
          </div>

          {visible.length === 0 ? (
            <p className="mn-subtext" style={{ padding: '12px 0' }}>
              {players.length === 0
                ? 'Follow players to track rolling fantasy points per game and tag your Core, Prospect, and Watch players.'
                : 'No followed players carry that roster tag yet. Tap a tag button in the All follows view to label players.'}
            </p>
          ) : (
            <div className="mn-tw">
              <table className="mn-tbl">
                <thead>
                  <tr>
                    <th>Player</th>
                    <th style={{ textAlign: 'left' }}>Tag</th>
                    <th>Last FP</th>
                    <th>7G Avg</th>
                    <th>15G Avg</th>
                    <th>Season Avg</th>
                    <th>Pace vs Base</th>
                    <th>Last 10G</th>
                    <th style={{ textAlign: 'right' }}>Next</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map(r => {
                    const p = r.player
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
                              <span style={{ fontSize: 11.5, color: C.mute }}>
                                {[p.teamAbbrev ?? r.level, p.pos].filter(Boolean).join(' · ')}
                              </span>
                            </span>
                          </Link>
                        </td>
                        <td style={{ textAlign: 'left' }}>
                          <button
                            type="button"
                            onClick={() => cycleTag(p.id)}
                            style={{
                              minHeight: 32,
                              padding: '0 8px',
                              borderRadius: 4,
                              border: `1px solid ${r.tag ? C.orangeBorder : C.lineStrong}`,
                              background: r.tag ? C.orangeTint : C.card,
                              color: r.tag ? C.orangeText : C.mute,
                              fontFamily: SANS,
                              fontSize: 11.5,
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {r.tag ?? 'Tag +'}
                          </button>
                        </td>
                        <td style={{ fontWeight: 800, color: r.lastFp != null && r.lastFp >= 10 ? C.goodText : C.ink }}>
                          {r.lastFp != null ? r.lastFp.toFixed(1) : '–'}
                        </td>
                        <td style={{ fontWeight: 700 }}>{r.last7 != null ? r.last7.toFixed(1) : '–'}</td>
                        <td style={{ color: C.body }}>{r.last15 != null ? r.last15.toFixed(1) : '–'}</td>
                        <td style={{ color: C.mute }}>{r.seasonAvg != null ? r.seasonAvg.toFixed(1) : '–'}</td>
                        <td style={{ fontWeight: 800, color: r.paceDelta == null ? C.faint : r.paceDelta >= 0 ? C.goodText : C.blueText }}>
                          {r.paceDelta != null ? `${r.paceDelta >= 0 ? '+' : '−'}${Math.abs(r.paceDelta).toFixed(1)}` : '–'}
                        </td>
                        <td>
                          <MiniPointsSpark pts={r.spark} />
                        </td>
                        <td style={{ textAlign: 'right', fontSize: 12, color: C.body }}>
                          {p.next ? p.next.label : '–'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'process' && (
        players.length === 0 ? (
          <p className="mn-subtext">Follow players to compare surface fantasy stats against underlying Statcast skill percentiles.</p>
        ) : (
          <div className="mn-tw">
            <table className="mn-tbl">
              <thead>
                <tr>
                  <th>Player</th>
                  <th style={{ textAlign: 'left' }}>Surface line</th>
                  <th style={{ textAlign: 'left' }}>Strongest skill</th>
                  <th>Overall pct</th>
                  <th style={{ textAlign: 'left' }}>Deviation vs baseline</th>
                  <th>Sample</th>
                  <th style={{ textAlign: 'right' }}>Research</th>
                </tr>
              </thead>
              <tbody>
                {enriched.map(r => {
                  const p = r.player
                  const m = r.member
                  const topSkill = m?.pct[0]
                  const secondSkill = m?.pct[1]
                  const change = p.change.rows?.[0]
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link href={playerPath(p.id, p.name)} style={{ fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
                          {p.name}
                        </Link>
                        <div style={{ fontSize: 11, color: C.mute }}>{[p.teamAbbrev ?? r.level, p.pos].filter(Boolean).join(' · ')}</div>
                      </td>
                      <td style={{ textAlign: 'left', fontSize: 12.5 }}>
                        {p.isPitcher
                          ? `${p.raw.era ?? '–'} ERA · ${p.raw.whip ?? '–'} WHIP · ${p.raw.k ?? '–'} K`
                          : `${p.raw.avg ?? '–'} AVG · ${p.raw.ops ?? '–'} OPS · ${p.raw.hr ?? '–'} HR`}
                      </td>
                      <td style={{ textAlign: 'left', fontSize: 12.5 }}>
                        {topSkill ? (
                          <span>
                            <b style={{ color: topSkill.pct >= 75 ? C.orangeText : C.ink }}>{topSkill.label} {topSkill.pct}</b>
                            {secondSkill && <span style={{ color: C.mute }}> · {secondSkill.label} {secondSkill.pct}</span>}
                          </span>
                        ) : (
                          <span style={{ color: C.faint }}>Min sample</span>
                        )}
                      </td>
                      <td style={{ fontWeight: 800, color: m?.rating != null && m.rating >= 70 ? C.orangeText : C.ink }}>
                        {isPro ? (m?.rating != null ? `${m.rating}th` : '–') : 'Pro'}
                      </td>
                      <td style={{ textAlign: 'left', fontSize: 12.5 }}>
                        {change ? (
                          <span>
                            {change.label} <b>{change.last30}</b> <span style={{ color: C.mute }}>vs {change.season}</span>
                          </span>
                        ) : m?.signal ? (
                          <span style={{ color: m.signal.signal === 'heating' ? C.goodText : C.blueText, fontWeight: 700 }}>
                            {m.signal.signal === 'heating' ? 'Above recent range' : 'Below recent range'}
                          </span>
                        ) : (
                          <span style={{ color: C.faint }}>Steady</span>
                        )}
                      </td>
                      <td style={{ fontSize: 12, color: C.mute }}>
                        {p.seasonN > 0 ? `${p.seasonN} ${p.isPitcher ? 'BF' : 'PA'}` : '–'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <Link
                          href={p.isPitcher ? labPath('pitching', p.id, p.name) : labPath('batting', p.id, p.name)}
                          className="mn-link"
                          style={{ minHeight: 34, fontSize: 12 }}
                        >
                          Inspect →
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === 'milb' && (
        milbRows.length === 0 ? (
          <div style={{ padding: '12px 0' }}>
            <p className="mn-subtext">
              No minor league players followed right now. Follow AAA, AA, High-A, or Single-A prospects from the{' '}
              <Link href="/mlb/lab/pitch-shape?level=aaa" style={{ color: C.orangeText, fontWeight: 700, textDecoration: 'none' }}>
                Triple-A Pitch Shape Lab
              </Link>{' '}
              or{' '}
              <Link href="/mlb/stats?level=11" style={{ color: C.orangeText, fontWeight: 700, textDecoration: 'none' }}>
                MiLB leaderboards
              </Link>{' '}
              to track their box lines and call-up status here.
            </p>
          </div>
        ) : (
          <div className="mn-tw">
            <table className="mn-tbl">
              <thead>
                <tr>
                  <th>Prospect</th>
                  <th style={{ textAlign: 'left' }}>Level</th>
                  <th style={{ textAlign: 'left' }}>Season stats</th>
                  <th style={{ textAlign: 'left' }}>Last game</th>
                  <th>Sample</th>
                  <th style={{ textAlign: 'right' }}>Profile</th>
                </tr>
              </thead>
              <tbody>
                {milbRows.map(r => {
                  const p = r.player
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link href={playerPath(p.id, p.name)} style={{ fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
                          {p.name}
                        </Link>
                        <div style={{ fontSize: 11, color: C.mute }}>{p.pos ?? 'Player'}</div>
                      </td>
                      <td style={{ textAlign: 'left', fontWeight: 800, color: C.orangeText }}>{r.level}</td>
                      <td style={{ textAlign: 'left', fontSize: 12.5 }}>
                        {p.stats.slice(0, 4).map(s => `${s.l} ${s.v}`).join(' · ') || 'Pending'}
                      </td>
                      <td style={{ textAlign: 'left', fontSize: 12, color: C.body }}>
                        {p.lastGame ? `${p.lastGame.date} · ${p.lastGame.line}` : '–'}
                      </td>
                      <td style={{ color: C.mute }}>{p.seasonN > 0 ? `${p.seasonN} ${p.isPitcher ? 'BF' : 'PA'}` : '–'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <Link
                          href={p.isPitcher ? `${labPath('pitching', p.id, p.name)}/shape` : playerPath(p.id, p.name)}
                          className="mn-link"
                          style={{ minHeight: 34, fontSize: 12 }}
                        >
                          Open →
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      <p className="mn-src">
        Rolling 7G and 15G averages reflect your top followed game logs cached in My x9Lab; open Player Trends for any player&apos;s full rolling curve.
      </p>
    </section>
  )
}
