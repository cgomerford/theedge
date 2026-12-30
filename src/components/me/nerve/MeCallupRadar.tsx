'use client'

// src/components/me/nerve/MeCallupRadar.tsx
//
// MiLB Call-Up Readiness, Promotion Ladder & Injury/IL Transaction Monitor:
//   1. Maps followed minor-league prospects across the 4-stage ladder (A -> A+ -> AA -> AAA -> MLB)
//      with ESPN headshots, affiliate city, sample sizes (PA/BF), and latest box scores.
//   2. Categorized Injury (IL), Call-Up, Option & Roster Wire across followed players & clubs.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { C } from '@/components/team/ui'
import { dateShort } from '@/components/me/ui'
import { labPath, playerPath } from '@/lib/player-slug'
import type { FollowedPlayer } from '@/lib/follows/me-data'
import type { FeedRow } from '@/lib/follows/feed'
import type { GeoClubCluster } from '@/lib/me-geo'

type WireFilter = 'all' | 'il' | 'callup'

const STAGES: { key: 'A' | 'A+' | 'AA' | 'AAA'; label: string; step: number }[] = [
  { key: 'A', label: 'Single-A', step: 1 },
  { key: 'A+', label: 'High-A', step: 2 },
  { key: 'AA', label: 'Double-A', step: 3 },
  { key: 'AAA', label: 'Triple-A (MLB Doorstep)', step: 4 },
]

const isInjury = (text: string) => /\b(il|injured list|injury|rehab|10-day|15-day|60-day|concussion|paternity|bereavement)\b/i.test(text)
const isCallup = (text: string) => /\b(call|promot|recall|select|option|assign|contract|activat)\b/i.test(text)

export default function MeCallupRadar({
  players,
  feed,
  geoClusters,
}: {
  players: FollowedPlayer[]
  feed: FeedRow[]
  geoClusters: GeoClubCluster[]
}) {
  const [wireFilter, setWireFilter] = useState<WireFilter>('all')

  const milbPlayers = useMemo(() => players.filter(p => (p.level ?? 'MLB') !== 'MLB'), [players])

  const cityByPlayer = useMemo(() => {
    const map = new Map<number, string>()
    for (const c of geoClusters) {
      const place = [c.city, c.state].filter(Boolean).join(', ')
      for (const pl of c.players) {
        if (place) map.set(pl.id, `${c.teamName} (${place})`)
      }
    }
    return map
  }, [geoClusters])

  const ilCount = useMemo(() => feed.filter(f => isInjury(f.text)).length, [feed])
  const callupCount = useMemo(() => feed.filter(f => isCallup(f.text)).length, [feed])

  const visibleWire = useMemo(() => {
    if (wireFilter === 'il') return feed.filter(f => isInjury(f.text))
    if (wireFilter === 'callup') return feed.filter(f => isCallup(f.text))
    return feed
  }, [feed, wireFilter])

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section id="callup-radar" className="mn-card" aria-label="MiLB call-up readiness ladder">
        <div className="mn-card-head">
          <div>
            <p className="mn-kick">MiLB call-up readiness</p>
            <h2>Minor league promotion ladder ({milbPlayers.length})</h2>
            <p className="mn-subtext">
              Track followed prospects from Single-A through Triple-A with PA/BF sample counts, latest box lines, and affiliate cities.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Link href="/mlb/lab/pitch-shape?level=aaa" className="mn-btn" style={{ minHeight: 38, fontSize: 12 }}>
              AAA Pitch Shape
            </Link>
            <Link href="/mlb/stats?level=11" className="mn-btn blu" style={{ minHeight: 38, fontSize: 12 }}>
              MiLB Leaderboards
            </Link>
          </div>
        </div>

        {/* 4-Stage Ladder Summary Bar */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 14 }}>
          {STAGES.map(st => {
            const list = milbPlayers.filter(p => p.level === st.key)
            const hot = st.key === 'AAA' && list.length > 0
            return (
              <div
                key={st.key}
                style={{
                  border: `1px solid ${hot ? C.orangeBorder : C.line}`,
                  background: hot ? C.orangeTint : C.soft,
                  borderRadius: 8,
                  padding: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: hot ? C.orangeText : C.mute }}>
                    Stage {st.step} · {st.key}
                  </span>
                  <b style={{ fontSize: 22, color: hot ? C.orangeText : C.ink }}>{list.length}</b>
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: C.body, marginTop: 2 }}>{st.label}</div>
                <div style={{ height: 4, borderRadius: 2, background: C.line, marginTop: 8, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${st.step * 25}%`, background: hot ? C.orange : C.blue }} />
                </div>
              </div>
            )
          })}
        </div>

        {milbPlayers.length === 0 ? (
          <div style={{ padding: '14px 16px', borderRadius: 8, border: `1px solid ${C.line}`, background: C.soft, fontSize: 13, color: C.body }}>
            No minor league players tracked yet. Search any AAA, AA, High-A, or Single-A prospect in the header search bar above to monitor their promotion ladder and call-up alerts here.
          </div>
        ) : (
          <div className="mn-tw">
            <table className="mn-tbl">
              <thead>
                <tr>
                  <th>Prospect</th>
                  <th style={{ textAlign: 'left' }}>Level &amp; Affiliate</th>
                  <th style={{ textAlign: 'left' }}>Season stats</th>
                  <th style={{ textAlign: 'left' }}>Latest box</th>
                  <th>Sample</th>
                  <th style={{ textAlign: 'right' }}>Scout</th>
                </tr>
              </thead>
              <tbody>
                {[...milbPlayers]
                  .sort((a, b) => {
                    const rank = { AAA: 4, AA: 3, 'A+': 2, A: 1 } as Record<string, number>
                    return (rank[b.level ?? ''] ?? 0) - (rank[a.level ?? ''] ?? 0)
                  })
                  .map(p => (
                    <tr key={p.id}>
                      <td>
                        <Link
                          href={playerPath(p.id, p.name)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: C.ink, textDecoration: 'none', minHeight: 40 }}
                        >
                          <Headshot id={p.id} name={p.name} size={32} />
                          <span>
                            <b style={{ display: 'block', fontSize: 13.5 }}>{p.name}</b>
                            <span style={{ fontSize: 11.5, color: C.mute }}>{p.pos ?? (p.isPitcher ? 'P' : 'H')}</span>
                          </span>
                        </Link>
                      </td>
                      <td style={{ textAlign: 'left', fontSize: 12.5 }}>
                        <b style={{ color: p.level === 'AAA' ? C.orangeText : C.ink }}>{p.level}</b>
                        {cityByPlayer.get(p.id) && <div style={{ fontSize: 11.5, color: C.mute }}>{cityByPlayer.get(p.id)}</div>}
                      </td>
                      <td style={{ textAlign: 'left', fontSize: 12.5 }}>
                        {p.stats.slice(0, 4).map(s => `${s.l} ${s.v}`).join(' · ') || 'Pending'}
                      </td>
                      <td style={{ textAlign: 'left', fontSize: 12, color: C.body }}>
                        {p.lastGame ? `${dateShort(p.lastGame.date)} · ${p.lastGame.line}` : '-'}
                      </td>
                      <td style={{ color: C.mute }}>{p.seasonN > 0 ? `${p.seasonN} ${p.isPitcher ? 'BF' : 'PA'}` : '-'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <Link
                          href={p.isPitcher ? `${labPath('pitching', p.id, p.name)}/shape` : playerPath(p.id, p.name)}
                          className="mn-link"
                          style={{ minHeight: 36, fontSize: 12.5 }}
                        >
                          Open →
                        </Link>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Dedicated Injuries (IL), Call-ups & Roster Transactions Wire */}
      <section id="injuries-wire" className="mn-card" aria-label="Injuries, IL stints and call-up transactions">
        <div className="mn-card-head">
          <div>
            <p className="mn-kick blu">Injuries, IL &amp; roster moves (30 days)</p>
            <h2>Transaction &amp; call-up wire ({visibleWire.length})</h2>
            <p className="mn-subtext">
              Real MLB and affiliate transactions affecting your tracked players and followed clubs: IL placements, rehab assignments, activations, recalls, and options.
            </p>
          </div>
          <div className="mn-seg" role="group" aria-label="Filter transactions">
            <button type="button" aria-pressed={wireFilter === 'all'} onClick={() => setWireFilter('all')}>
              All ({feed.length})
            </button>
            <button type="button" aria-pressed={wireFilter === 'il'} onClick={() => setWireFilter('il')}>
              Injuries &amp; IL ({ilCount})
            </button>
            <button type="button" aria-pressed={wireFilter === 'callup'} onClick={() => setWireFilter('callup')}>
              Call-ups &amp; options ({callupCount})
            </button>
          </div>
        </div>

        {visibleWire.length === 0 ? (
          <div style={{ padding: '14px 16px', borderRadius: 8, border: `1px solid ${C.line}`, background: C.soft, fontSize: 13, color: C.body }}>
            No matching transactions in the last 30 days for your tracked players or clubs.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {visibleWire.map((m, i) => {
              const injury = isInjury(m.text)
              const callup = isCallup(m.text)
              return (
                <div
                  key={`${m.date}-${i}`}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 8,
                    border: `1px solid ${injury ? C.orangeBorder : C.line}`,
                    background: injury ? C.orangeTint : '#FFFFFF',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 13, color: C.body, lineHeight: 1.45 }}>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 800,
                        letterSpacing: '.1em',
                        textTransform: 'uppercase',
                        color: injury ? C.orangeText : callup ? C.blueText : C.mute,
                        marginRight: 8,
                      }}
                    >
                      {injury ? 'Injury / IL' : callup ? 'Call-up / Move' : m.kind === 'team' ? 'Club' : 'Player'}
                    </span>
                    <b style={{ color: C.ink }}>{m.who}</b> · {m.text.replace(/^[^:]+:\s*/, '')}
                  </div>
                  <span style={{ fontSize: 12, color: C.mute, flexShrink: 0 }}>{dateShort(m.date)}</span>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
