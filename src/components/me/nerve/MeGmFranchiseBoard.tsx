'use client'

// src/components/me/nerve/MeGmFranchiseBoard.tsx
//
// GM Ultimate Team & Collector Portfolio Board inside My x9Lab:
// Treats your followed MLB & MiLB players like a real front-office franchise or card portfolio:
//   1. Franchise Skill Profile: aggregate MLB percentile bars across 6 baseball pillars
//      (Hitting Results, Power, Plate Discipline, Pitching Stuff, Strikeouts, Run Prevention)
//   2. GM Depth Chart: Rotation, Lineup, and Minor League Farm Pipeline (AAA / AA / A+ / A)
//   3. Portfolio & Card Mix: MLB vs MiLB allocation, role balance, and collector/fantasy tags
//   4. Interactive Roster Skill Scatter Plot: 2D deep-dive chart plotting MLB Percentile Rating
//      against Recent Form Momentum across four front-office quadrants (tap any dot to inspect)
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { C, C_HEX, SANS } from '@/components/team/ui'
import { labPath, playerPath } from '@/lib/player-slug'
import type { FollowedPlayer, FollowedTeam } from '@/lib/follows/me-data'
import type { SquadMember } from '@/lib/gm/cockpit'
import type { TrendData } from '@/lib/follows/trend-data'

type BoardView = 'depth' | 'scatter' | 'portfolio'
type IntentTag = 'Core' | 'Card PC' | 'Prospect' | 'Watch' | 'Radar'
const TAGS: IntentTag[] = ['Core', 'Card PC', 'Prospect', 'Watch', 'Radar']
const TAG_STORAGE_KEY = 'x9-me-roster-tags-v1'

const PILLARS: {
  key: string
  label: string
  role: 'batter' | 'pitcher'
  matchKeys: string[]
}[] = [
  { key: 'hit_res', label: 'Hitting results', role: 'batter', matchKeys: ['xwoba', 'xba', 'xslg'] },
  { key: 'power', label: 'Power & barrels', role: 'batter', matchKeys: ['brl_percent', 'exit_velocity', 'hard_hit_percent', 'max_ev'] },
  { key: 'disc', label: 'Plate discipline', role: 'batter', matchKeys: ['bb_percent', 'chase_percent', 'k_percent', 'whiff_percent'] },
  { key: 'run_prev', label: 'Run prevention', role: 'pitcher', matchKeys: ['xera', 'xwoba', 'xba', 'xslg'] },
  { key: 'k_stuff', label: 'Whiffs & strikeout', role: 'pitcher', matchKeys: ['k_percent', 'whiff_percent', 'chase_percent'] },
  { key: 'velo_stuff', label: 'Velocity & spin', role: 'pitcher', matchKeys: ['fb_velocity', 'fb_spin', 'curve_spin'] },
]

const barColor = (pct: number) => (pct >= 70 ? C.orange : pct <= 35 ? C.blue : C.stone)

export default function MeGmFranchiseBoard({
  players,
  teams,
  members,
  trends,
  isPro,
}: {
  players: FollowedPlayer[]
  teams: FollowedTeam[]
  members: SquadMember[]
  trends: TrendData[]
  isPro: boolean
}) {
  const [view, setView] = useState<BoardView>('depth')
  const [selectedScatterId, setSelectedScatterId] = useState<number | null>(members[0]?.id ?? null)
  const [tags, setTags] = useState<Record<number, IntentTag>>({})

  useEffect(() => {
    try {
      const raw = localStorage.getItem(TAG_STORAGE_KEY)
      if (raw) setTags(JSON.parse(raw) as Record<number, IntentTag>)
    } catch {
      // Ignore storage failures
    }
  }, [])

  const memberById = useMemo(() => new Map(members.map(m => [m.id, m])), [members])
  const trendById = useMemo(() => new Map(trends.map(t => [t.id, t])), [trends])

  // Aggregate Franchise Skill Pillars strictly from real verified percentile rows
  const pillarStats = useMemo(() => {
    return PILLARS.map(pillar => {
      const vals: number[] = []
      let playerCount = 0
      for (const m of members) {
        if ((pillar.role === 'pitcher') !== m.isPitcher) continue
        const hits = m.pct.filter(r => pillar.matchKeys.includes(r.key)).map(r => r.pct)
        if (hits.length > 0) {
          vals.push(hits.reduce((a, b) => a + b, 0) / hits.length)
          playerCount += 1
        }
      }
      const avg = vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null
      return { ...pillar, avg, playerCount }
    })
  }, [members])

  const depthGroups = useMemo(() => {
    const mlbPitchers: { p: FollowedPlayer; m?: SquadMember }[] = []
    const mlbHitters: { p: FollowedPlayer; m?: SquadMember }[] = []
    const farm: { p: FollowedPlayer; m?: SquadMember }[] = []

    for (const p of players) {
      const m = memberById.get(p.id)
      const lvl = p.level ?? 'MLB'
      if (lvl !== 'MLB') {
        farm.push({ p, m })
      } else if (p.isPitcher) {
        mlbPitchers.push({ p, m })
      } else {
        mlbHitters.push({ p, m })
      }
    }

    const byRating = (a: { m?: SquadMember; p: FollowedPlayer }, b: { m?: SquadMember; p: FollowedPlayer }) =>
      (b.m?.rating ?? -1) - (a.m?.rating ?? -1) || a.p.name.localeCompare(b.p.name)

    return {
      mlbPitchers: mlbPitchers.sort(byRating),
      mlbHitters: mlbHitters.sort(byRating),
      farm: farm.sort((a, b) => a.p.name.localeCompare(b.p.name)),
    }
  }, [players, memberById])

  // 2D Scatter points: X = Skill Percentile (avg or best available), Y = Momentum Index (-100..+100)
  const scatterPoints = useMemo(() => {
    return members.map(m => {
      const p = players.find(x => x.id === m.id)
      const tr = trendById.get(m.id)
      const skill =
        m.rating ??
        (m.pct.length > 0 ? Math.round(m.pct.reduce((a, r) => a + r.pct, 0) / m.pct.length) : null)

      // Deterministic momentum from form signal or 7G vs Season fantasy pace
      let momentum = 0
      let momentumSource = 'Baseline'
      if (m.signal) {
        const dir = m.signal.signal === 'heating' ? 1 : -1
        const scaled = m.signal.metric === 'era' ? m.signal.magnitude * 28 : m.signal.magnitude * 280
        momentum = Math.max(-90, Math.min(90, Math.round(dir * Math.max(18, scaled))))
        momentumSource = `${m.signal.signal === 'heating' ? 'Heating' : 'Cooling'} (${m.signal.metric.toUpperCase()})`
      } else if (tr && tr.games.length >= 5) {
        const fps = tr.games.map(g => g.fp).filter((v): v is number => v != null)
        if (fps.length >= 5) {
          const sAvg = fps.reduce((a, b) => a + b, 0) / fps.length
          const l5 = fps.slice(-5).reduce((a, b) => a + b, 0) / 5
          momentum = Math.max(-85, Math.min(85, Math.round((l5 - sAvg) * 8)))
          momentumSource = '5G vs Season FP'
        }
      }

      return {
        id: m.id,
        name: m.name,
        short: m.name.split(' ').slice(-1)[0] ?? m.name,
        team: m.team ?? p?.level ?? 'MLB',
        pos: m.pos ?? (m.isPitcher ? 'P' : 'H'),
        isPitcher: m.isPitcher,
        level: p?.level ?? 'MLB',
        skill,
        momentum,
        momentumSource,
        seasonN: p?.seasonN ?? 0,
        tag: tags[m.id] ?? null,
        headline: m.tiles.slice(0, 3).map(t => `${t.l} ${t.v}`).join(' · '),
      }
    })
  }, [members, players, trendById, tags])

  const plottable = scatterPoints.filter((pt): pt is typeof pt & { skill: number } => pt.skill != null)
  const activePoint = plottable.find(pt => pt.id === selectedScatterId) ?? plottable[0] ?? null

  const portfolioMix = useMemo(() => {
    const levels: Record<string, number> = { MLB: 0, AAA: 0, AA: 0, 'A+': 0, A: 0 }
    const tagCounts: Record<string, number> = {}
    for (const t of TAGS) tagCounts[t] = 0
    let untagged = 0
    for (const p of players) {
      const lv = p.level ?? 'MLB'
      levels[lv] = (levels[lv] ?? 0) + 1
      const tg = tags[p.id]
      if (tg) tagCounts[tg] = (tagCounts[tg] ?? 0) + 1
      else untagged += 1
    }
    const rated = members.filter(m => m.rating != null).map(m => m.rating!)
    const franchiseOvr = rated.length > 0 ? Math.round(rated.reduce((a, b) => a + b, 0) / rated.length) : null
    return { levels, tagCounts, untagged, franchiseOvr, ratedCount: rated.length }
  }, [players, members, tags])

  const renderDepthRow = (item: { p: FollowedPlayer; m?: SquadMember }) => {
    const { p, m } = item
    const sig = m?.signal
    const tag = tags[p.id]
    return (
      <div
        key={p.id}
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0,1fr) auto',
          gap: 8,
          alignItems: 'center',
          padding: '8px 10px',
          borderRadius: 6,
          border: `1px solid ${C.line}`,
          background: C.card,
        }}
      >
        <Link
          href={p.isPitcher ? labPath('pitching', p.id, p.name) : labPath('batting', p.id, p.name)}
          style={{ display: 'flex', alignItems: 'center', gap: 9, color: C.ink, textDecoration: 'none', minWidth: 0 }}
        >
          <Headshot id={p.id} name={p.name} size={32} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {p.name}
            </div>
            <div style={{ fontSize: 11.5, color: C.mute }}>
              {[p.teamAbbrev ?? p.level ?? 'MLB', p.pos, tag].filter(Boolean).join(' · ')}
            </div>
          </div>
        </Link>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          {m?.rating != null ? (
            <b style={{ fontSize: 14, color: m.rating >= 75 ? C.orangeText : C.ink }}>{m.rating}</b>
          ) : (
            <span style={{ fontSize: 12, fontWeight: 700, color: C.body }}>{p.stats[2]?.v ?? p.level ?? '–'}</span>
          )}
          <div style={{ fontSize: 10.5, fontWeight: 700, color: sig?.signal === 'heating' ? C.goodText : sig?.signal === 'cooling' ? C.blueText : C.faint }}>
            {sig ? (sig.signal === 'heating' ? 'Heating' : 'Cooling') : p.isPitcher ? `${p.raw.era ?? '–'} ERA` : `${p.raw.ops ?? '–'} OPS`}
          </div>
        </div>
      </div>
    )
  }

  return (
    <section id="gm-franchise" className="mn-card" aria-label="GM Franchise and Ultimate Team board">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick">GM franchise and portfolio</p>
          <h2>Your followed squad as an Ultimate Team</h2>
          <p className="mn-subtext">
            View your followed players as one front-office roster: depth chart across majors and minors, aggregate MLB skill bars, and a 2D skill-vs-momentum scatter.
          </p>
        </div>

        <div className="mn-seg" role="group" aria-label="Franchise board view">
          <button type="button" aria-pressed={view === 'depth'} onClick={() => setView('depth')}>
            Depth chart
          </button>
          <button type="button" aria-pressed={view === 'scatter'} onClick={() => setView('scatter')}>
            Skill vs momentum
          </button>
          <button type="button" aria-pressed={view === 'portfolio'} onClick={() => setView('portfolio')}>
            Portfolio mix
          </button>
        </div>
      </div>

      {/* Aggregate Franchise Skill Pillars Strip */}
      {members.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: 10,
            padding: 12,
            borderRadius: 6,
            border: `1px solid ${C.line}`,
            background: C.cream,
            marginBottom: 16,
          }}
        >
          {pillarStats.map(pl => (
            <div key={pl.key} style={{ display: 'grid', gap: 5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12 }}>
                <span style={{ fontWeight: 700, color: C.body }}>{pl.label}</span>
                <b style={{ color: pl.avg != null && pl.avg >= 70 ? C.orangeText : C.ink }}>
                  {pl.avg != null ? `${pl.avg}` : '–'}
                </b>
              </div>
              <div style={{ position: 'relative', height: 7, borderRadius: 3, background: C.sand, overflow: 'hidden' }}>
                <span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: C.stone }} />
                {pl.avg != null && (
                  <span style={{ display: 'block', height: '100%', width: `${pl.avg}%`, background: barColor(pl.avg) }} />
                )}
              </div>
              <span style={{ fontSize: 10.5, color: C.mute }}>
                {pl.playerCount > 0 ? `${pl.playerCount} qualified ${pl.role === 'pitcher' ? 'P' : 'H'}` : 'Awaiting sample'}
              </span>
            </div>
          ))}
        </div>
      )}

      {players.length === 0 ? (
        <p className="mn-subtext" style={{ padding: '12px 0' }}>
          Follow MLB stars and minor league prospects to build your GM Depth Chart, Franchise Skill Profile, and Skill-vs-Momentum Scatter Plot here.
        </p>
      ) : view === 'depth' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
          {/* Pitching Staff */}
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 12, background: C.cream }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
              <b style={{ fontSize: 14, color: C.ink }}>MLB Pitching Staff</b>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: C.orangeText }}>{depthGroups.mlbPitchers.length}</span>
            </div>
            {depthGroups.mlbPitchers.length === 0 ? (
              <p className="mn-subtext">No MLB pitchers followed yet.</p>
            ) : (
              <div style={{ display: 'grid', gap: 6 }}>{depthGroups.mlbPitchers.map(renderDepthRow)}</div>
            )}
          </div>

          {/* Position Players */}
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 12, background: C.cream }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
              <b style={{ fontSize: 14, color: C.ink }}>MLB Lineup</b>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: C.orangeText }}>{depthGroups.mlbHitters.length}</span>
            </div>
            {depthGroups.mlbHitters.length === 0 ? (
              <p className="mn-subtext">No MLB hitters followed yet.</p>
            ) : (
              <div style={{ display: 'grid', gap: 6 }}>{depthGroups.mlbHitters.map(renderDepthRow)}</div>
            )}
          </div>

          {/* Minor League Farm System */}
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 12, background: C.cream }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
              <b style={{ fontSize: 14, color: C.ink }}>Farm System (MiLB)</b>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: C.orangeText }}>{depthGroups.farm.length}</span>
            </div>
            {depthGroups.farm.length === 0 ? (
              <p className="mn-subtext">
                No AAA, AA, High-A, or Single-A prospects followed yet. Follow minor league arms from{' '}
                <Link href="/mlb/lab/pitch-shape?level=aaa" style={{ color: C.orangeText, fontWeight: 700, textDecoration: 'none' }}>
                  Triple-A Pitch Shape
                </Link>
                .
              </p>
            ) : (
              <div style={{ display: 'grid', gap: 6 }}>{depthGroups.farm.map(renderDepthRow)}</div>
            )}
          </div>
        </div>
      ) : view === 'scatter' ? (
        <div className="mn-geo-split">
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 12, background: C.card }}>
            {plottable.length === 0 ? (
              <p className="mn-subtext" style={{ padding: '24px 0' }}>
                {isPro
                  ? 'Skill-vs-momentum scatter appears once followed players meet minimum PA/BF thresholds for MLB percentiles.'
                  : 'Upgrade to Founding Pro or follow qualified MLB players to plot full Statcast percentile skill against recent momentum.'}
              </p>
            ) : (
              <>
                <svg
                  viewBox="0 0 560 320"
                  width="100%"
                  style={{ display: 'block', background: C_HEX.cream, border: `1px solid ${C_HEX.line}`, borderRadius: 6 }}
                  role="img"
                  aria-label="Scatter plot of MLB percentile skill against recent form momentum"
                >
                  {/* Quadrant dividers: X=50th percentile, Y=0 momentum */}
                  <line x1="280" y1="24" x2="280" y2="282" stroke={C_HEX.lineStrong} strokeDasharray="4 4" />
                  <line x1="48" y1="153" x2="536" y2="153" stroke={C_HEX.lineStrong} strokeDasharray="4 4" />

                  {/* Quadrant Labels */}
                  <text x="526" y="40" textAnchor="end" fontSize="10" fontWeight="800" fill={C_HEX.goodText}>
                    ELITE + HEATING
                  </text>
                  <text x="526" y="272" textAnchor="end" fontSize="10" fontWeight="800" fill={C_HEX.orangeText}>
                    ELITE + COOLING (SKILL AHEAD OF FORM)
                  </text>
                  <text x="58" y="40" textAnchor="start" fontSize="10" fontWeight="800" fill={C_HEX.mute}>
                    SURGING ABOVE BASELINE
                  </text>
                  <text x="58" y="272" textAnchor="start" fontSize="10" fontWeight="800" fill={C_HEX.blueText}>
                    DEVELOPING / MONITOR
                  </text>

                  {/* Axis captions */}
                  <text x="292" y="306" textAnchor="middle" fontSize="10.5" fontWeight="700" fill={C_HEX.mute}>
                    MLB Skill Percentile (0 → 99)
                  </text>
                  <text x="16" y="153" textAnchor="middle" fontSize="10.5" fontWeight="700" fill={C_HEX.mute} transform="rotate(-90 16 153)">
                    Recent Momentum
                  </text>

                  {plottable.map(pt => {
                    const cx = 48 + (Math.max(0, Math.min(100, pt.skill)) / 100) * 488
                    const cy = 153 - (Math.max(-100, Math.min(100, pt.momentum)) / 100) * 118
                    const isSel = activePoint?.id === pt.id
                    const fill = pt.momentum > 10 ? C_HEX.good : pt.momentum < -10 ? C_HEX.blue : pt.isPitcher ? C_HEX.orange : C_HEX.ink
                    return (
                      <g
                        key={pt.id}
                        transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setSelectedScatterId(pt.id)}
                      >
                        {isSel && <circle r={13} fill="none" stroke={C_HEX.ink} strokeWidth="2" />}
                        <circle r={isSel ? 9 : 7} fill={fill} stroke="#FFFFFF" strokeWidth="1.6" />
                        <text y={-11} textAnchor="middle" fontSize="10" fontWeight={isSel ? '800' : '700'} fill={C_HEX.ink}>
                          {pt.short}
                        </text>
                      </g>
                    )
                  })}
                </svg>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 11.5, color: C.mute }}>
                  <span>X = Average MLB Statcast percentile · Y = Form signal or 5G fantasy pace</span>
                  <span>Tap any player dot to inspect</span>
                </div>
              </>
            )}
          </div>

          <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 14, background: C.cream, display: 'grid', gap: 10, alignContent: 'start' }}>
            {activePoint ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Headshot id={activePoint.id} name={activePoint.name} size={42} />
                  <div>
                    <b style={{ fontSize: 16, color: C.ink, display: 'block' }}>{activePoint.name}</b>
                    <span style={{ fontSize: 12, color: C.mute }}>
                      {[activePoint.team, activePoint.pos, activePoint.tag].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 10px' }}>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: C.mute }}>Skill percentile</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: C.orangeText }}>{activePoint.skill}</div>
                  </div>
                  <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 10px' }}>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: C.mute }}>Momentum</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: activePoint.momentum >= 0 ? C.goodText : C.blueText }}>
                      {activePoint.momentum > 0 ? `+${activePoint.momentum}` : activePoint.momentum}
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: 12.5, color: C.body }}>
                  <b>Season line:</b> {activePoint.headline || 'Pending'}
                  <br />
                  <b>Signal source:</b> {activePoint.momentumSource} · Sample: {activePoint.seasonN} {activePoint.isPitcher ? 'BF' : 'PA'}
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <Link
                    href={activePoint.isPitcher ? labPath('pitching', activePoint.id, activePoint.name) : labPath('batting', activePoint.id, activePoint.name)}
                    className="mn-btn pri"
                    style={{ minHeight: 38, fontSize: 12.5 }}
                  >
                    Open {activePoint.isPitcher ? 'Pitching' : 'Batting'} Lab
                  </Link>
                  <Link href={playerPath(activePoint.id, activePoint.name)} className="mn-btn" style={{ minHeight: 38, fontSize: 12.5 }}>
                    Player sheet
                  </Link>
                </div>
              </>
            ) : (
              <p className="mn-subtext">Select any plotted player to inspect their quadrant breakdown.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="mn-two-eq">
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 14, background: C.cream, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <b style={{ fontSize: 15, color: C.ink }}>MLB vs Minor League Allocation</b>
              {portfolioMix.franchiseOvr != null && (
                <span style={{ fontSize: 13, fontWeight: 800, color: C.orangeText }}>
                  Squad OVR: {portfolioMix.franchiseOvr} ({portfolioMix.ratedCount} rated)
                </span>
              )}
            </div>
            {Object.entries(portfolioMix.levels).map(([lv, count]) => {
              const pct = players.length > 0 ? Math.round((count / players.length) * 100) : 0
              return (
                <div key={lv} style={{ display: 'grid', gridTemplateColumns: '48px minmax(0,1fr) 64px', gap: 10, alignItems: 'center', fontSize: 12.5 }}>
                  <b style={{ color: lv === 'MLB' ? C.ink : C.orangeText }}>{lv}</b>
                  <span style={{ height: 8, borderRadius: 3, background: C.sand, overflow: 'hidden', display: 'block' }}>
                    <span style={{ display: 'block', height: '100%', width: `${pct}%`, background: lv === 'MLB' ? C.ink : C.orange }} />
                  </span>
                  <span style={{ textAlign: 'right', color: C.body, fontFamily: SANS }}>
                    {count} ({pct}%)
                  </span>
                </div>
              )
            })}
          </div>

          <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 14, background: C.cream, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <b style={{ fontSize: 15, color: C.ink }}>Collector &amp; Fantasy Role Mix</b>
              <span style={{ fontSize: 11.5, color: C.mute }}>{teams.length} clubs followed</span>
            </div>
            {TAGS.map(t => {
              const count = portfolioMix.tagCounts[t] ?? 0
              const pct = players.length > 0 ? Math.round((count / players.length) * 100) : 0
              return (
                <div key={t} style={{ display: 'grid', gridTemplateColumns: '74px minmax(0,1fr) 64px', gap: 10, alignItems: 'center', fontSize: 12.5 }}>
                  <b style={{ color: C.ink }}>{t}</b>
                  <span style={{ height: 8, borderRadius: 3, background: C.sand, overflow: 'hidden', display: 'block' }}>
                    <span style={{ display: 'block', height: '100%', width: `${pct}%`, background: C.orange }} />
                  </span>
                  <span style={{ textAlign: 'right', color: C.body }}>
                    {count} ({pct}%)
                  </span>
                </div>
              )
            })}
            <p className="mn-src" style={{ marginTop: 4 }}>
              Tag any player in the Fantasy Desk as Core, Card PC, Prospect, Watch, or Radar to track your portfolio balance.
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
