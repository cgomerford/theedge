'use client'

// src/components/me/nerve/MeToolSuiteBar.tsx
//
// x9Lab SaaS Research Workbench Strip inside My x9Lab:
// Surfaces every analytical tool on the platform from login #1, pre-wired to
// the member's top followed pitcher, hitter, and club so research is one tap away.
import Link from 'next/link'
import { C } from '@/components/team/ui'
import { labPath } from '@/lib/player-slug'
import type { FollowedPlayer, FollowedTeam } from '@/lib/follows/me-data'

export default function MeToolSuiteBar({
  players,
  teams,
  isPro,
}: {
  players: FollowedPlayer[]
  teams: FollowedTeam[]
  isPro: boolean
}) {
  const topPitcher = players.find(p => p.isPitcher) ?? null
  const topHitter = players.find(p => !p.isPitcher) ?? null
  const topClub = teams[0] ?? null

  const tools = [
    {
      kicker: 'Pitching',
      title: 'Pitching Lab',
      desc: topPitcher ? `Open ${topPitcher.name} percentiles, splits, and movement` : 'Arsenal, release angle, zones, and career arcs',
      href: topPitcher ? labPath('pitching', topPitcher.id, topPitcher.name) : '/mlb/lab/pitching-lab',
    },
    {
      kicker: 'Hitting',
      title: 'Batting Lab',
      desc: topHitter ? `Open ${topHitter.name} 9-zone xwOBA, spray, and contact` : 'Bat speed, contact quality, platoon, and spray charts',
      href: topHitter ? labPath('batting', topHitter.id, topHitter.name) : '/mlb/lab/batting-lab',
    },
    {
      kicker: '5 Pro Levels',
      title: 'Pitch Shape Map',
      desc: 'Compare IVB, horizontal run, and velocity across MLB, AAA, and MiLB',
      href: '/mlb/lab/pitch-shape',
    },
    {
      kicker: 'Execution',
      title: 'Sequencing Lab',
      desc: topPitcher ? `Inspect ${topPitcher.name} count-by-count pitch mix` : 'Pitch tunnels, count tendencies, and setup sequences',
      href: topPitcher ? `/mlb/lab/sequencing?pitcher=${topPitcher.id}` : '/mlb/lab/sequencing',
    },
    {
      kicker: 'Club Intel',
      title: topClub ? `${topClub.abbrev} Team Desk` : '30-Club Desks',
      desc: topClub ? `Lineup, bullpen workload, and roster moves for ${topClub.name}` : 'Full bullpen workloads, lineups, and park factors',
      href: topClub ? `/mlb/teams/${topClub.slug}` : '/mlb',
    },
    {
      kicker: isPro ? 'Unlimited Pro' : '10/day Free',
      title: 'Ask Statcast',
      desc: 'Query pitch-by-pitch splits and matchups in plain English',
      href: '/mlb/ask',
    },
  ]

  return (
    <section id="tool-suite" className="mn-card" aria-label="x9Lab research workbench">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick">x9Lab research workbench</p>
          <h2>Jump straight into any lab with your roster loaded</h2>
        </div>
        <Link href="/mlb/stats" className="mn-link" style={{ minHeight: 36 }}>
          Full MLB leaderboards →
        </Link>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
        {tools.map(t => (
          <Link
            key={t.title}
            href={t.href}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              padding: '12px 14px',
              borderRadius: 6,
              border: `1px solid ${C.line}`,
              background: C.cream,
              color: C.ink,
              textDecoration: 'none',
              minHeight: 88,
            }}
          >
            <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.orangeText }}>
              {t.kicker}
            </span>
            <b style={{ fontSize: 15, color: C.ink }}>{t.title}</b>
            <span style={{ fontSize: 12, color: C.body, lineHeight: 1.4 }}>{t.desc}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
