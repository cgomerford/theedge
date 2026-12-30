'use client'

// src/components/me/nerve/MeMorningBrief.tsx
//
// Morning Front-Office Brief for My x9Lab V2:
// Four deterministic overnight intelligence cards built strictly from verified
// data packets (no LLM hallucination), each with an inspectable "Show math" expander
// showing inputs, sample sizes, baseline, and source (CLAUDE.md §10.5).
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { C } from '@/components/team/ui'
import { labPath, playerPath } from '@/lib/player-slug'
import { dateShort } from '@/components/me/ui'
import type { FollowedPlayer, FollowedTeam } from '@/lib/follows/me-data'
import type { Cockpit } from '@/lib/gm/cockpit'
import type { LastGameShape } from '@/lib/follows/last-game-shape'
import type { FeedRow } from '@/lib/follows/feed'

type BriefCard = {
  id: string
  kicker: string
  headline: string
  stat: string
  detail: string
  tone: 'good' | 'orange' | 'blue' | 'ink'
  href: string | null
  math: { label: string; value: string }[]
  source: string
}

export default function MeMorningBrief({
  portfolioName,
  players,
  teams,
  cockpit,
  shapes,
  feed,
}: {
  portfolioName: string
  players: FollowedPlayer[]
  teams: FollowedTeam[]
  cockpit: Cockpit
  shapes: LastGameShape[]
  feed: FeedRow[]
}) {
  const [openMath, setOpenMath] = useState<string | null>(null)

  const cards = useMemo<BriefCard[]>(() => {
    const out: BriefCard[] = []

    // 1. Top Box Output (highest ESPN fantasy points from latest game)
    const topGame = [...players]
      .filter(p => p.lastGame && p.lastGame.fantasy != null)
      .sort((a, b) => (b.lastGame!.fantasy ?? -99) - (a.lastGame!.fantasy ?? -99))[0]

    if (topGame && topGame.lastGame) {
      out.push({
        id: 'top-box',
        kicker: 'Latest box leader',
        headline: topGame.name,
        stat: `${topGame.lastGame.fantasy! > 0 ? '+' : ''}${topGame.lastGame.fantasy!.toFixed(1)} FP`,
        detail: `${topGame.lastGame.line} (${dateShort(topGame.lastGame.date)})`,
        tone: 'good',
        href: topGame.lastGame.slug ? `/mlb/${topGame.lastGame.slug}/postgame` : playerPath(topGame.id, topGame.name),
        math: [
          { label: 'Game date', value: topGame.lastGame.date },
          { label: 'Box line', value: topGame.lastGame.line },
          { label: 'Scoring', value: 'Standard ESPN points formula' },
          { label: 'Season sample', value: `${topGame.seasonN} ${topGame.isPitcher ? 'BF' : 'PA'}` },
        ],
        source: 'MLB Stats API gameLog (cached via Cloud SQL SWR)',
      })
    } else {
      out.push({
        id: 'top-box',
        kicker: 'Latest box leader',
        headline: 'Awaiting game logs',
        stat: `${players.length} tracked`,
        detail: 'Box-score leaders populate automatically after each MLB or MiLB slate.',
        tone: 'ink',
        href: null,
        math: [{ label: 'Followed players', value: String(players.length) }],
        source: 'MLB Stats API',
      })
    }

    // 2. Biggest Pitch-Shape / Velocity Shift
    let topShift: { pitcher: LastGameShape; pitch: string; metric: string; delta: number; game: number; season: number; nGame: number; nSeason: number } | null = null
    for (const sh of shapes) {
      for (const r of sh.rows) {
        if (r.thin) continue
        if (r.velo.delta != null && (!topShift || Math.abs(r.velo.delta) > Math.abs(topShift.delta))) {
          topShift = {
            pitcher: sh,
            pitch: r.name,
            metric: 'mph',
            delta: r.velo.delta,
            game: r.velo.game ?? 0,
            season: r.velo.season ?? 0,
            nGame: r.nGame,
            nSeason: r.nSeason,
          }
        }
      }
    }

    if (topShift) {
      const sign = topShift.delta >= 0 ? '+' : '−'
      out.push({
        id: 'shape-shift',
        kicker: 'Pitch-shape mover',
        headline: topShift.pitcher.name,
        stat: `${sign}${Math.abs(topShift.delta).toFixed(1)} mph`,
        detail: `${topShift.pitch} averaged ${topShift.game.toFixed(1)} vs ${topShift.season.toFixed(1)} season (${topShift.nGame} thrown)`,
        tone: topShift.delta >= 0 ? 'orange' : 'blue',
        href: `${labPath('pitching', topShift.pitcher.pitcherId, topShift.pitcher.name)}/shape`,
        math: [
          { label: 'Outing date', value: topShift.pitcher.gameDate },
          { label: 'Outing mean', value: `${topShift.game.toFixed(1)} mph (n=${topShift.nGame})` },
          { label: 'Season baseline', value: `${topShift.season.toFixed(1)} mph (n=${topShift.nSeason})` },
          { label: 'Raw delta', value: `${sign}${Math.abs(topShift.delta).toFixed(1)} mph` },
        ],
        source: 'pitch_events vs Cloud SQL pitch_shape_pitcher',
      })
    } else {
      out.push({
        id: 'shape-shift',
        kicker: 'Pitch-shape mover',
        headline: 'Velocity baseline steady',
        stat: `${shapes.length} outings`,
        detail: 'No followed pitcher has a non-thin (12+ pitches) velocity shift logged yet.',
        tone: 'ink',
        href: '#pitch-shape',
        math: [{ label: 'Min outing threshold', value: '12 pitches of same pitch type' }],
        source: 'Cloud SQL pitch_shape_pitcher',
      })
    }

    // 3. Strongest Form / Process Signal
    const topSig = [...cockpit.members]
      .filter(m => m.signal)
      .sort((a, b) => (b.signal?.magnitude ?? 0) - (a.signal?.magnitude ?? 0))[0]

    if (topSig && topSig.signal) {
      const up = topSig.signal.signal === 'heating'
      const fmt = (v: number) => (topSig.signal!.metric === 'era' ? v.toFixed(2) : v.toFixed(3).replace(/^0/, ''))
      out.push({
        id: 'top-signal',
        kicker: 'Desk momentum leader',
        headline: topSig.name,
        stat: `${up ? 'Heating' : 'Cooling'} · ${topSig.signal.metric.toUpperCase()}`,
        detail: `${fmt(topSig.signal.current)} (${up ? '+' : '−'}${fmt(topSig.signal.magnitude)} move${topSig.signal.games ? `, ${topSig.signal.games}G` : ''})`,
        tone: up ? 'good' : 'blue',
        href: topSig.isPitcher ? labPath('pitching', topSig.id, topSig.name) : labPath('batting', topSig.id, topSig.name),
        math: [
          { label: 'Signal date', value: topSig.signal.date },
          { label: 'Current metric', value: `${topSig.signal.metric.toUpperCase()} ${fmt(topSig.signal.current)}` },
          { label: 'Recent extreme', value: topSig.signal.extreme != null ? fmt(topSig.signal.extreme) : '–' },
          { label: 'Window', value: topSig.signal.games != null ? `${topSig.signal.games} games` : 'Rolling signal' },
        ],
        source: 'Cloud SQL player_form_signals',
      })
    } else {
      out.push({
        id: 'top-signal',
        kicker: 'Desk momentum leader',
        headline: 'Balanced form across desk',
        stat: `${cockpit.flags.length} flags`,
        detail: 'Form swing signals update nightly as rolling regular-season windows accumulate.',
        tone: 'ink',
        href: '#trading-desk',
        math: [{ label: 'Active desk flags', value: String(cockpit.flags.length) }],
        source: 'Cloud SQL player_form_signals',
      })
    }

    // 4. Next Up / Roster Wire
    const nextGame = teams.find(t => t.next)?.next ?? players.find(p => p.next)?.next ?? null
    const latestWire = feed[0] ?? null
    if (nextGame) {
      out.push({
        id: 'next-slate',
        kicker: 'Next on the schedule',
        headline: nextGame.label,
        stat: dateShort(nextGame.date),
        detail: latestWire ? `Latest wire: ${latestWire.who} (${dateShort(latestWire.date)})` : 'Open full pre-game scout report and matchup notes.',
        tone: 'orange',
        href: `/mlb/${nextGame.slug}/game-preview`,
        math: [
          { label: 'Game date', value: nextGame.date },
          { label: 'Matchup', value: nextGame.label },
          { label: 'Followed clubs', value: String(teams.length) },
        ],
        source: 'MLB Stats API schedule + team_transactions',
      })
    } else if (latestWire) {
      out.push({
        id: 'next-slate',
        kicker: 'Latest transaction wire',
        headline: latestWire.who,
        stat: dateShort(latestWire.date),
        detail: latestWire.text,
        tone: 'ink',
        href: '#alerts-wire',
        math: [
          { label: 'Wire date', value: latestWire.date },
          { label: 'Scope', value: latestWire.kind === 'team' ? 'Followed club' : 'Followed player' },
        ],
        source: 'team_transactions (daily sync)',
      })
    } else {
      out.push({
        id: 'next-slate',
        kicker: 'Schedule & wire',
        headline: `${teams.length} clubs monitored`,
        stat: 'Ready',
        detail: 'Upcoming matchups and MLB roster transactions surface here automatically.',
        tone: 'ink',
        href: '#desk-overview',
        math: [{ label: 'Clubs tracked', value: String(teams.length) }],
        source: 'MLB Stats API',
      })
    }

    return out
  }, [players, teams, cockpit, shapes, feed])

  const toneColor = (t: BriefCard['tone']) => {
    if (t === 'good') return C.goodText
    if (t === 'orange') return C.orangeText
    if (t === 'blue') return C.blueText
    return C.ink
  }

  return (
    <section aria-label="Morning front-office brief" className="mn-card" style={{ padding: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <div>
          <p className="mn-kick">Morning front-office brief · {portfolioName}</p>
          <h2 style={{ fontSize: 17 }}>What changed overnight across your desk</h2>
        </div>
        <span style={{ fontSize: 11.5, color: C.mute }}>Deterministic Cloud SQL evidence packets · tap Show math on any card</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10 }}>
        {cards.map(card => {
          const isOpen = openMath === card.id
          return (
            <article
              key={card.id}
              style={{
                border: `1px solid ${C.line}`,
                borderRadius: 6,
                background: C.cream,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.mute }}>
                  {card.kicker}
                </span>
                <b style={{ fontSize: 14, color: toneColor(card.tone), whiteSpace: 'nowrap' }}>{card.stat}</b>
              </div>

              {card.href ? (
                <Link href={card.href} style={{ fontSize: 15, fontWeight: 800, color: C.ink, textDecoration: 'none', lineHeight: 1.2 }}>
                  {card.headline}
                </Link>
              ) : (
                <b style={{ fontSize: 15, color: C.ink, lineHeight: 1.2 }}>{card.headline}</b>
              )}

              <p style={{ margin: 0, fontSize: 12.5, color: C.body, lineHeight: 1.4 }}>{card.detail}</p>

              <div style={{ marginTop: 'auto', paddingTop: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenMath(isOpen ? null : card.id)}
                  style={{
                    background: 'none',
                    border: 0,
                    padding: '4px 0',
                    minHeight: 32,
                    font: 'inherit',
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: C.orangeText,
                    cursor: 'pointer',
                  }}
                >
                  {isOpen ? 'Hide math ▴' : 'Show math ▾'}
                </button>
                {card.href && (
                  <Link href={card.href} style={{ fontSize: 11.5, fontWeight: 700, color: C.mute, textDecoration: 'none' }}>
                    Inspect →
                  </Link>
                )}
              </div>

              {isOpen && (
                <div
                  style={{
                    marginTop: 4,
                    padding: '8px 10px',
                    borderRadius: 5,
                    background: C.card,
                    border: `1px solid ${C.lineStrong}`,
                    fontSize: 11.5,
                    display: 'grid',
                    gap: 4,
                  }}
                >
                  {card.math.map(row => (
                    <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ color: C.mute }}>{row.label}</span>
                      <b style={{ color: C.ink, textAlign: 'right' }}>{row.value}</b>
                    </div>
                  ))}
                  <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 4, marginTop: 2, fontSize: 10.5, color: C.faint }}>
                    Source: {card.source}
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
