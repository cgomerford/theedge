'use client'

// src/components/me/nerve/MeCompareWorkspace.tsx
//
// Upgraded Compare Follows Deep Lab (/me/compare):
// - Role filter (All / Pitchers / Hitters)
// - Side-by-side Savant percentile dumbbell plot (Pro)
// - Head-to-head Season & Last-30 Comparison Matrix (available for every followed player)
// - Followed Pitchers Shape Comparison Matrix (velocity, IVB, HB, arm angle, extension)
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { Compare, type ToolMember } from '@/components/me/v2/ProTools'
import { C } from '@/components/team/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { labPath, playerPath } from '@/lib/player-slug'
import type { FollowedPlayer } from '@/lib/follows/me-data'
import type { LastGameShape } from '@/lib/follows/last-game-shape'

type RoleFilter = 'all' | 'pitchers' | 'hitters'

export default function MeCompareWorkspace({
  players,
  tools,
  shapes,
  statsSeason,
  inSeason,
  isPro,
}: {
  players: FollowedPlayer[]
  tools: ToolMember[]
  shapes: LastGameShape[]
  statsSeason: number
  inSeason: boolean
  isPro: boolean
}) {
  const [role, setRole] = useState<RoleFilter>('all')

  const filteredPlayers = useMemo(
    () =>
      players.filter(p => {
        if (role === 'pitchers') return p.isPitcher
        if (role === 'hitters') return !p.isPitcher
        return true
      }),
    [players, role],
  )

  const filteredTools = useMemo(() => {
    const allowed = new Set(filteredPlayers.map(p => p.id))
    return tools.filter(t => allowed.has(t.id))
  }, [tools, filteredPlayers])

  const changeRows = useMemo(
    () => filteredPlayers.filter(p => p.change.n > 0 && p.change.rows),
    [filteredPlayers],
  )

  return (
    <>
      {/* Role filter + Savant Percentile Comparison */}
      <section className="mn-card" aria-label="Compare Savant percentiles">
        <div className="mn-card-head">
          <div>
            <p className="mn-kick">Percentile comparison</p>
            <h2>Savant percentiles side by side</h2>
            <p className="mn-subtext">
              Compare two to four followed players along a league-average 50th-percentile baseline.
            </p>
          </div>
          <div className="mn-seg" role="group" aria-label="Filter role">
            {(
              [
                ['all', `All (${players.length})`],
                ['pitchers', `Pitchers (${players.filter(p => p.isPitcher).length})`],
                ['hitters', `Hitters (${players.filter(p => !p.isPitcher).length})`],
              ] as [RoleFilter, string][]
            ).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={role === k} onClick={() => setRole(k)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {!isPro ? (
          <div style={{ border: `1px dashed ${C.lineStrong}`, borderRadius: 6, padding: 16, background: C.cream }}>
            <ul style={{ margin: '0 0 12px', paddingLeft: 18, fontSize: 13.5, lineHeight: 1.7, color: C.body }}>
              <li>Choose two to four followed players across MLB</li>
              <li>Every Savant percentile plotted side by side against the 50th-percentile baseline</li>
              <li>Sample size and source shown beside every track</li>
            </ul>
            <Link href="/pricing" className="mn-btn pri">
              Unlock with Founding Pro
            </Link>
          </div>
        ) : filteredTools.length < 2 ? (
          <p className="mn-subtext">
            Follow at least two players in this role with qualified Statcast samples to compare their percentile tracks here.
          </p>
        ) : (
          <Compare members={filteredTools} />
        )}
      </section>

      {/* Head-to-Head Season Stat Matrix */}
      <section className="mn-card" aria-label="Season stat comparison table">
        <div className="mn-card-head">
          <div>
            <p className="mn-kick">Head-to-head stat ledger</p>
            <h2>Season lines and sample sizes ({statsSeason})</h2>
          </div>
          <span style={{ fontSize: 12, color: C.mute }}>Includes MLB and minor league follows</span>
        </div>

        {filteredPlayers.length === 0 ? (
          <p className="mn-subtext">No followed players in this view yet.</p>
        ) : (
          <div className="mn-tw">
            <table className="mn-tbl">
              <thead>
                <tr>
                  <th>Player</th>
                  <th style={{ textAlign: 'left' }}>Level</th>
                  <th>Sample</th>
                  <th style={{ textAlign: 'left' }}>Season line</th>
                  <th style={{ textAlign: 'left' }}>Last game</th>
                  <th style={{ textAlign: 'right' }}>Lab</th>
                </tr>
              </thead>
              <tbody>
                {filteredPlayers.map(p => (
                  <tr key={p.id}>
                    <td>
                      <Link
                        href={playerPath(p.id, p.name)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: C.ink, textDecoration: 'none', minHeight: 38 }}
                      >
                        <Headshot id={p.id} name={p.name} size={30} />
                        <span>
                          <b style={{ display: 'block', fontSize: 13.5 }}>{p.name}</b>
                          <span style={{ fontSize: 11.5, color: C.mute }}>{[p.teamAbbrev, p.pos].filter(Boolean).join(' · ')}</span>
                        </span>
                      </Link>
                    </td>
                    <td style={{ textAlign: 'left', fontWeight: 700, color: (p.level ?? 'MLB') === 'MLB' ? C.ink : C.orangeText }}>
                      {p.level ?? 'MLB'}
                    </td>
                    <td style={{ color: C.mute }}>
                      {p.seasonN > 0 ? `${p.seasonN} ${p.isPitcher ? 'BF' : 'PA'}` : '–'}
                    </td>
                    <td style={{ textAlign: 'left', fontSize: 12.5 }}>
                      {p.stats.length > 0
                        ? p.stats.slice(0, 5).map(s => `${s.l} ${s.v}`).join(' · ')
                        : <span style={{ color: C.faint }}>Pending</span>}
                    </td>
                    <td style={{ textAlign: 'left', fontSize: 12, color: C.body }}>
                      {p.lastGame ? `${p.lastGame.date} · ${p.lastGame.line}` : '–'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <Link
                        href={p.isPitcher ? labPath('pitching', p.id, p.name) : labPath('batting', p.id, p.name)}
                        className="mn-link"
                        style={{ minHeight: 34, fontSize: 12 }}
                      >
                        Open Lab →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pitcher Shape Comparison (if pitchers tracked) */}
      {shapes.length > 0 && role !== 'hitters' && (
        <section className="mn-card" aria-label="Pitcher primary pitch shape comparison">
          <div className="mn-card-head">
            <div>
              <p className="mn-kick">Pitch shape comparison</p>
              <h2>Followed pitchers primary pitch shape</h2>
              <p className="mn-subtext">Most-thrown pitch from each pitcher&apos;s latest tracked outing against his season baseline.</p>
            </div>
          </div>

          <div className="mn-tw">
            <table className="mn-tbl">
              <thead>
                <tr>
                  <th>Pitcher</th>
                  <th style={{ textAlign: 'left' }}>Primary pitch</th>
                  <th>Velo</th>
                  <th>IVB</th>
                  <th>HB</th>
                  <th>Arm slot</th>
                  <th>Extension</th>
                  <th>n</th>
                </tr>
              </thead>
              <tbody>
                {shapes.map(s => {
                  const top = s.rows[0]
                  if (!top) return null
                  return (
                    <tr key={s.pitcherId}>
                      <td>
                        <Link
                          href={`${labPath('pitching', s.pitcherId, s.name)}/shape`}
                          style={{ fontWeight: 800, color: C.ink, textDecoration: 'none' }}
                        >
                          {s.name}
                        </Link>
                        <div style={{ fontSize: 11, color: C.mute }}>{s.gameDate}</div>
                      </td>
                      <td style={{ textAlign: 'left' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            width: 10,
                            height: 10,
                            borderRadius: 3,
                            background: pitchColor(top.pitchType),
                            marginRight: 7,
                            verticalAlign: '-1px',
                          }}
                        />
                        <b>{top.name}</b>
                      </td>
                      <td style={{ fontWeight: 800 }}>{top.velo.game != null ? `${top.velo.game.toFixed(1)} mph` : '–'}</td>
                      <td>{top.ivb.game != null ? `${top.ivb.game.toFixed(1)}"` : '–'}</td>
                      <td>{top.hb.game != null ? `${top.hb.game.toFixed(1)}"` : '–'}</td>
                      <td>{top.slot.game != null ? `${top.slot.game.toFixed(0)}°` : '–'}</td>
                      <td>{s.extension?.game != null ? `${s.extension.game.toFixed(1)} ft` : '–'}</td>
                      <td style={{ color: C.mute }}>{top.nGame}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 30-day vs Full Season Changes */}
      <section className="mn-card" aria-label="Season changes">
        <div className="mn-card-head">
          <div>
            <p className="mn-kick">Rolling window</p>
            <h2>Last 30 days vs season baseline</h2>
          </div>
          <span style={{ fontSize: 12, color: C.mute }}>
            {inSeason ? 'Qualified 30-day samples only' : `${statsSeason} completed; returns on Opening Day`}
          </span>
        </div>

        {changeRows.length === 0 ? (
          <p className="mn-subtext">
            {inSeason
              ? 'No followed player in this filter has reached the minimum 30-day PA/BF sample threshold yet.'
              : 'The 30-day comparison returns once regular-season games resume.'}
          </p>
        ) : (
          <div style={{ display: 'grid' }}>
            {changeRows.map(p => (
              <div
                key={p.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0,1fr) auto',
                  gap: 8,
                  padding: '10px 0',
                  borderTop: `1px solid ${C.line}`,
                  alignItems: 'center',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <Link href={playerPath(p.id, p.name)} style={{ fontWeight: 800, fontSize: 14, color: C.ink, textDecoration: 'none' }}>
                    {p.name}
                  </Link>
                  <div style={{ fontSize: 12.5, color: C.mute, marginTop: 3 }}>
                    {p.change.rows!.map(r => (
                      <span key={r.label} style={{ marginRight: 14 }}>
                        {r.label} <b style={{ color: C.ink }}>{r.last30}</b> vs {r.season}
                      </span>
                    ))}
                  </div>
                </div>
                <span style={{ fontSize: 11.5, color: C.faint, whiteSpace: 'nowrap' }}>
                  n = {p.change.n} {p.change.unit}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  )
}
