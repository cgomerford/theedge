'use client'

// src/components/me/nerve/MeTrackedPlayersBoard.tsx
//
// Full-width Tracked Players & Appearance Diffs desk inside My x9Lab:
//   - Cards: rich club-colored cards with club primary-color washes, club logos, ESPN headshots,
//     MLB/MiLB level, season stat strip, last appearance line, and instant Lab / Alert / Untrack actions.
//   - Table: dense hairline table with sticky first column, role/level filters, and search.
//   - Appearance diffs: side-by-side last outing vs season pitch-shape & velocity deltas for pitchers
//     (with MIN_GAME sample guardrails) and 30-day vs season rate changes for hitters.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Headshot } from '@/components/home/Logo'
import { C } from '@/components/team/ui'
import { dateShort } from '@/components/me/ui'
import { teamLogoUrl } from '@/lib/mlb'
import { MLB_TEAMS } from '@/lib/teams'
import { labPath, playerPath } from '@/lib/player-slug'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { FLAG, MIN_GAME, n1, signed } from '@/lib/follows/shape-story'
import type { FollowedPlayer } from '@/lib/follows/me-data'
import type { SquadMember } from '@/lib/gm/cockpit'
import type { LastGameShape } from '@/lib/follows/last-game-shape'
import type { TrendData } from '@/lib/follows/trend-data'

type ViewMode = 'cards' | 'table' | 'diffs'
type RoleFilter = 'all' | 'pitcher' | 'hitter' | 'milb'

const LEVEL_LABEL: Record<string, string> = {
  MLB: 'MLB',
  AAA: 'Triple-A',
  AA: 'Double-A',
  'A+': 'High-A',
  A: 'Single-A',
}

function clubOf(teamId: number | null, abbrev: string | null) {
  if (teamId) {
    const byId = MLB_TEAMS.find(t => t.id === teamId)
    if (byId) return byId
  }
  if (abbrev) {
    const up = abbrev.toUpperCase()
    const byAb = MLB_TEAMS.find(t => t.abbrev.toUpperCase() === up)
    if (byAb) return byAb
  }
  return null
}

function fmtDelta(v: number | null, unit = ''): string {
  if (v == null || !Number.isFinite(v)) return '-'
  return `${signed(v)}${unit}`
}

export default function MeTrackedPlayersBoard({
  players,
  members,
  shapes,
  trends,
  statsSeason,
  isPro,
  onQuickAlert,
  onOpenFantasy,
}: {
  players: FollowedPlayer[]
  members: SquadMember[]
  shapes: LastGameShape[]
  trends: TrendData[]
  statsSeason: number
  isPro: boolean
  onQuickAlert: (player: { id: number; name: string; isPitcher: boolean }) => void
  onOpenFantasy: () => void
}) {
  const router = useRouter()
  const [view, setView] = useState<ViewMode>('cards')
  const [role, setRole] = useState<RoleFilter>('all')
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [removedIds, setRemovedIds] = useState<Set<number>>(() => new Set())

  const memberById = useMemo(() => new Map(members.map(m => [m.id, m])), [members])
  const shapeById = useMemo(() => new Map(shapes.map(s => [s.pitcherId, s])), [shapes])
  const trendById = useMemo(() => new Map(trends.map(t => [t.id, t])), [trends])

  const activePlayers = useMemo(
    () => players.filter(p => !removedIds.has(p.id)),
    [players, removedIds],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return activePlayers.filter(p => {
      if (role === 'pitcher' && !p.isPitcher) return false
      if (role === 'hitter' && p.isPitcher) return false
      if (role === 'milb' && (p.level ?? 'MLB') === 'MLB') return false
      if (!q) return true
      const club = clubOf(p.teamId, p.teamAbbrev)
      return (
        p.name.toLowerCase().includes(q) ||
        (p.teamAbbrev ?? '').toLowerCase().includes(q) ||
        (club?.name.toLowerCase().includes(q) ?? false) ||
        (p.pos ?? '').toLowerCase().includes(q) ||
        (p.level ?? 'MLB').toLowerCase().includes(q)
      )
    })
  }, [activePlayers, role, query])

  const pitcherDiffs = useMemo(() => {
    return filtered
      .filter(p => p.isPitcher)
      .map(p => ({ player: p, shape: shapeById.get(p.id) ?? null }))
      .sort((a, b) => {
        const aFlags = a.shape ? a.shape.rows.filter(r => r.velo.flagged || r.ivb.flagged || r.hb.flagged || r.usage.flagged).length : -1
        const bFlags = b.shape ? b.shape.rows.filter(r => r.velo.flagged || r.ivb.flagged || r.hb.flagged || r.usage.flagged).length : -1
        return bFlags - aFlags
      })
  }, [filtered, shapeById])

  const hitterDiffs = useMemo(() => {
    return filtered.filter(p => !p.isPitcher)
  }, [filtered])

  async function untrackPlayer(p: FollowedPlayer) {
    setBusyId(p.id)
    try {
      const res = await fetch('/api/follow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'player', ref: String(p.id), name: p.name }),
      })
      const json = (await res.json().catch(() => null)) as { ok?: boolean; following?: boolean } | null
      if (res.ok && json?.ok && json.following === false) {
        setRemovedIds(prev => new Set(prev).add(p.id))
        router.refresh()
      }
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section id="tracked-players" className="mn-card" aria-label="Tracked players and appearance diffs">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick">Tracked players &amp; appearance diffs</p>
          <h2>Your MLB and minor league board ({filtered.length})</h2>
          <p className="mn-subtext">
            Every player you follow, their latest appearance against season baselines, pitch-shape shifts, and direct Lab or Watch Rule links.
          </p>
        </div>

        <div className="mn-seg" role="group" aria-label="Tracked player view">
          <button type="button" aria-pressed={view === 'cards'} onClick={() => setView('cards')}>
            Cards
          </button>
          <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')}>
            Table
          </button>
          <button type="button" aria-pressed={view === 'diffs'} onClick={() => setView('diffs')}>
            Appearance diffs ({shapes.length})
          </button>
        </div>
      </div>

      {/* Filter & search bar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div className="mn-seg" role="group" aria-label="Filter by role or level">
          <button type="button" aria-pressed={role === 'all'} onClick={() => setRole('all')}>
            All ({activePlayers.length})
          </button>
          <button type="button" aria-pressed={role === 'pitcher'} onClick={() => setRole('pitcher')}>
            Pitchers ({activePlayers.filter(p => p.isPitcher).length})
          </button>
          <button type="button" aria-pressed={role === 'hitter'} onClick={() => setRole('hitter')}>
            Hitters ({activePlayers.filter(p => !p.isPitcher).length})
          </button>
          <button type="button" aria-pressed={role === 'milb'} onClick={() => setRole('milb')}>
            Minors ({activePlayers.filter(p => (p.level ?? 'MLB') !== 'MLB').length})
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', flex: '1 1 240px', justifyContent: 'flex-end' }}>
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Filter tracked players or club..."
            aria-label="Filter tracked players"
            style={{
              minHeight: 44,
              padding: '0 12px',
              borderRadius: 8,
              border: `1px solid ${C.lineStrong}`,
              background: '#FFFFFF',
              color: C.ink,
              fontFamily: 'inherit',
              fontSize: 13.5,
              width: 'min(280px, 100%)',
            }}
          />
          <button type="button" className="mn-btn blu" onClick={onOpenFantasy}>
            Import fantasy team
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div style={{ padding: '24px 18px', border: `1px solid ${C.line}`, borderRadius: 8, background: C.soft, color: C.body, fontSize: 13.5 }}>
          <b style={{ display: 'block', color: C.ink, fontSize: 15, marginBottom: 4 }}>No players match this filter</b>
          Use the header search box to track any MLB or MiLB player, or import an entire fantasy roster in one step.
        </div>
      ) : view === 'cards' ? (
        <div className="mn-roster-grid">
          {filtered.map(p => {
            const club = clubOf(p.teamId, p.teamAbbrev)
            const clubColor = club?.primary_color ?? (p.isPitcher ? C.blue : C.orange)
            const member = memberById.get(p.id)
            const shape = shapeById.get(p.id)
            const trend = trendById.get(p.id)
            const level = p.level ?? 'MLB'
            const flaggedRows = shape ? shape.rows.filter(r => r.velo.flagged || r.ivb.flagged || r.hb.flagged || r.usage.flagged) : []
            const hrefLab = labPath(p.isPitcher ? 'pitching' : 'batting', p.id, p.name)
            const last30Row = p.change.rows?.[0] ?? null
            const gamesCount = trend?.games.length ?? 0

            return (
              <article
                key={p.id}
                className="mn-pcard"
                style={{ ['--club' as string]: clubColor } as React.CSSProperties}
              >
                {club && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={teamLogoUrl(club.id)} alt="" aria-hidden="true" className="mn-pcard-wm" />
                )}

                <div className="mn-pcard-top">
                  <div className="mn-pcard-who">
                    <Headshot id={p.id} name={p.name} size={46} />
                    <div style={{ minWidth: 0 }}>
                      <Link
                        href={hrefLab}
                        style={{ display: 'block', fontSize: 16, fontWeight: 800, color: C.ink, textDecoration: 'none', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                      >
                        {p.name}
                      </Link>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, fontSize: 12, color: C.body, fontWeight: 600 }}>
                        {club && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={teamLogoUrl(club.id)} alt="" width={16} height={16} style={{ objectFit: 'contain' }} />
                        )}
                        <span>{club?.abbrev ?? p.teamAbbrev ?? 'FA'}</span>
                        <span>·</span>
                        <span>{p.pos ?? (p.isPitcher ? 'P' : 'H')}</span>
                        <span>·</span>
                        <span style={{ color: level !== 'MLB' ? C.orangeText : C.mute, fontWeight: level !== 'MLB' ? 800 : 600 }}>
                          {LEVEL_LABEL[level] ?? level}
                        </span>
                      </div>
                    </div>
                  </div>

                  {member?.rating != null && (
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>OVR</div>
                      <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1, color: member.rating >= 75 ? C.orangeText : member.rating <= 35 ? C.blueText : C.ink }}>
                        {member.rating}
                      </div>
                    </div>
                  )}
                </div>

                {/* Season key metrics */}
                <div className="mn-pcard-stats">
                  {(p.stats.length > 0 ? p.stats.slice(0, 4) : [{ l: 'Season', v: String(statsSeason) }, { l: 'Sample', v: p.seasonN > 0 ? `${p.seasonN}` : '-' }]).map(st => (
                    <div key={st.l} style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.08em', color: C.mute }}>{st.l}</div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, lineHeight: 1.25 }}>{st.v}</div>
                    </div>
                  ))}
                </div>

                {/* Latest appearance + diff */}
                <div style={{ position: 'relative', zIndex: 1, display: 'grid', gap: 5, fontSize: 12.5 }}>
                  <div>
                    <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.mute }}>
                      Last appearance{p.lastGame ? ` · ${dateShort(p.lastGame.date)}` : ''}
                    </span>
                    <div style={{ color: C.ink, fontWeight: 700, marginTop: 1 }}>
                      {p.lastGame ? p.lastGame.line : `No ${statsSeason} game logged yet`}
                      {p.lastGame?.fantasy != null && (
                        <span style={{ marginLeft: 8, color: p.lastGame.fantasy >= 10 ? C.goodText : C.mute, fontWeight: 800 }}>
                          {p.lastGame.fantasy.toFixed(1)} FP
                        </span>
                      )}
                    </div>
                  </div>

                  {flaggedRows.length > 0 ? (
                    <div style={{ fontSize: 12, color: C.orangeText, fontWeight: 700 }}>
                      Shape diff ({dateShort(shape!.gameDate)}): {flaggedRows[0].name}{' '}
                      {flaggedRows[0].velo.flagged
                        ? `${fmtDelta(flaggedRows[0].velo.delta, ' mph')}`
                        : flaggedRows[0].hb.flagged
                          ? `${fmtDelta(flaggedRows[0].hb.delta, '" HB')}`
                          : flaggedRows[0].ivb.flagged
                            ? `${fmtDelta(flaggedRows[0].ivb.delta, '" IVB')}`
                            : `${fmtDelta(flaggedRows[0].usage.delta, '% use')}`}
                      {flaggedRows.length > 1 ? ` +${flaggedRows.length - 1} more` : ''}
                    </div>
                  ) : last30Row ? (
                    <div style={{ fontSize: 12, color: C.body }}>
                      30-day vs season ({p.change.n} {p.change.unit}): <b style={{ color: C.ink }}>{last30Row.label} {last30Row.last30}</b> vs {last30Row.season}
                    </div>
                  ) : gamesCount >= 2 ? (
                    <div style={{ fontSize: 12, color: C.mute }}>
                      {gamesCount} logged games in {statsSeason} · {p.next ? `Next ${dateShort(p.next.date)} ${p.next.label}` : 'Check trends for splits'}
                    </div>
                  ) : p.next ? (
                    <div style={{ fontSize: 12, color: C.mute }}>
                      Next scheduled: {dateShort(p.next.date)} {p.next.label}
                    </div>
                  ) : null}
                </div>

                {/* Card actions */}
                <div className="mn-pcard-acts">
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <Link href={hrefLab} style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none', minHeight: 36, display: 'inline-flex', alignItems: 'center' }}>
                      {p.isPitcher ? 'Pitching Lab' : 'Batting Lab'} →
                    </Link>
                    <Link href={playerPath(p.id, p.name)} style={{ fontSize: 12.5, fontWeight: 700, color: C.body, textDecoration: 'none', minHeight: 36, display: 'inline-flex', alignItems: 'center' }}>
                      Profile
                    </Link>
                  </div>

                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => onQuickAlert({ id: p.id, name: p.name, isPitcher: p.isPitcher })}
                      style={{
                        minHeight: 36,
                        padding: '0 10px',
                        borderRadius: 6,
                        border: `1px solid ${C.lineStrong}`,
                        background: '#FFFFFF',
                        color: C.blueText,
                        fontFamily: 'inherit',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      + Alert
                    </button>
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => untrackPlayer(p)}
                      style={{
                        minHeight: 36,
                        padding: '0 10px',
                        borderRadius: 6,
                        border: `1px solid ${C.line}`,
                        background: '#FFFFFF',
                        color: C.mute,
                        fontFamily: 'inherit',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        opacity: busyId === p.id ? 0.5 : 1,
                      }}
                    >
                      {busyId === p.id ? '...' : 'Untrack'}
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : view === 'table' ? (
        <div className="mn-tw">
          <table className="mn-tbl">
            <thead>
              <tr>
                <th>Player</th>
                <th style={{ textAlign: 'left' }}>Club &amp; Level</th>
                <th>OVR</th>
                <th style={{ textAlign: 'left' }}>Season line</th>
                <th style={{ textAlign: 'left' }}>Last appearance</th>
                <th>Last FP</th>
                <th>Sample</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(p => {
                const club = clubOf(p.teamId, p.teamAbbrev)
                const member = memberById.get(p.id)
                const level = p.level ?? 'MLB'
                const hrefLab = labPath(p.isPitcher ? 'pitching' : 'batting', p.id, p.name)
                return (
                  <tr key={p.id}>
                    <td>
                      <Link href={hrefLab} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none', color: C.ink, minHeight: 40 }}>
                        <Headshot id={p.id} name={p.name} size={32} />
                        <span>
                          <b style={{ display: 'block', fontSize: 13.5 }}>{p.name}</b>
                          <span style={{ fontSize: 11.5, color: C.mute }}>{p.pos ?? (p.isPitcher ? 'P' : 'H')}</span>
                        </span>
                      </Link>
                    </td>
                    <td style={{ textAlign: 'left' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {club && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={teamLogoUrl(club.id)} alt="" width={16} height={16} style={{ objectFit: 'contain' }} />
                        )}
                        <b>{club?.abbrev ?? p.teamAbbrev ?? 'FA'}</b>
                        <span style={{ color: level !== 'MLB' ? C.orangeText : C.mute, fontSize: 12 }}>{LEVEL_LABEL[level] ?? level}</span>
                      </span>
                    </td>
                    <td style={{ fontWeight: 800, color: member?.rating != null && member.rating >= 75 ? C.orangeText : C.ink }}>
                      {member?.rating ?? '-'}
                    </td>
                    <td style={{ textAlign: 'left', color: C.body }}>
                      {p.stats.slice(0, 4).map(s => `${s.l} ${s.v}`).join(' · ') || 'Pending'}
                    </td>
                    <td style={{ textAlign: 'left', color: C.body }}>
                      {p.lastGame ? `${dateShort(p.lastGame.date)} · ${p.lastGame.line}` : '-'}
                    </td>
                    <td style={{ fontWeight: 700, color: p.lastGame?.fantasy != null && p.lastGame.fantasy >= 10 ? C.goodText : C.ink }}>
                      {p.lastGame?.fantasy != null ? p.lastGame.fantasy.toFixed(1) : '-'}
                    </td>
                    <td style={{ color: C.mute }}>
                      {p.seasonN > 0 ? `${p.seasonN} ${p.isPitcher ? 'BF' : 'PA'}` : '-'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                        <button
                          type="button"
                          onClick={() => onQuickAlert({ id: p.id, name: p.name, isPitcher: p.isPitcher })}
                          style={{ background: 'none', border: 0, color: C.blueText, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', minHeight: 36, padding: '0 4px' }}
                        >
                          + Alert
                        </button>
                        <Link href={hrefLab} style={{ color: C.orangeText, fontWeight: 800, fontSize: 12.5, textDecoration: 'none' }}>
                          Lab →
                        </Link>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* APPEARANCE DIFFS VIEW: Pitchers last outing vs season + Hitters 30-day vs season */
        <div style={{ display: 'grid', gap: 18 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <div>
                <p className="mn-kick">Pitcher appearance diffs</p>
                <h3 style={{ fontSize: 16 }}>Last outing vs {statsSeason} season baseline</h3>
              </div>
              <span style={{ fontSize: 12, color: C.mute }}>
                Flags trigger at ≥ {FLAG.velo} mph, ≥ {FLAG.ivb}&quot; ride, ≥ {FLAG.hb}&quot; side break, or ≥ {FLAG.usage}% usage (min {MIN_GAME} pitches)
              </span>
            </div>

            {pitcherDiffs.length === 0 ? (
              <p className="mn-subtext">No tracked pitchers in this view.</p>
            ) : (
              <div className="mn-diff-grid">
                {pitcherDiffs.map(({ player, shape }) => {
                  const club = clubOf(player.teamId, player.teamAbbrev)
                  const clubColor = club?.primary_color ?? C.blue
                  return (
                    <div
                      key={player.id}
                      style={{
                        border: `1px solid ${C.line}`,
                        borderTop: `3px solid ${clubColor}`,
                        borderRadius: 8,
                        padding: 14,
                        background: '#FFFFFF',
                        display: 'grid',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <Headshot id={player.id} name={player.name} size={38} />
                          <div style={{ minWidth: 0 }}>
                            <Link href={`${labPath('pitching', player.id, player.name)}/shape`} style={{ fontSize: 15, fontWeight: 800, color: C.ink, textDecoration: 'none', display: 'block' }}>
                              {player.name}
                            </Link>
                            <div style={{ fontSize: 12, color: C.mute }}>
                              {shape ? `${dateShort(shape.gameDate)} · ${shape.pitches} pitches` : `No Statcast outing on file (${statsSeason})`}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onQuickAlert({ id: player.id, name: player.name, isPitcher: true })}
                          className="mn-btn"
                          style={{ minHeight: 36, fontSize: 12, padding: '0 10px' }}
                        >
                          + Alert
                        </button>
                      </div>

                      {shape && shape.rows.length > 0 ? (
                        <div className="mn-tw">
                          <table className="mn-tbl" style={{ fontSize: 12 }}>
                            <thead>
                              <tr>
                                <th>Pitch</th>
                                <th>n</th>
                                <th>Velo</th>
                                <th>IVB</th>
                                <th>HB</th>
                                <th>Use</th>
                              </tr>
                            </thead>
                            <tbody>
                              {shape.rows.map(r => (
                                <tr key={r.pitchType} style={{ opacity: r.thin ? 0.55 : 1 }}>
                                  <td>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                                      <span style={{ width: 8, height: 8, borderRadius: 2, background: pitchColor(r.pitchType), display: 'inline-block', flexShrink: 0 }} />
                                      {r.name}
                                    </span>
                                  </td>
                                  <td style={{ color: C.mute }}>{r.nGame}</td>
                                  <td style={{ fontWeight: r.velo.flagged ? 800 : 600, color: r.velo.flagged ? C.orangeText : C.ink }}>
                                    {r.velo.game != null ? n1(r.velo.game) : '-'}{' '}
                                    <span style={{ fontSize: 11, color: r.velo.flagged ? C.orangeText : C.mute }}>({fmtDelta(r.velo.delta)})</span>
                                  </td>
                                  <td style={{ fontWeight: r.ivb.flagged ? 800 : 600, color: r.ivb.flagged ? C.orangeText : C.ink }}>
                                    {r.ivb.game != null ? n1(r.ivb.game) : '-'}{' '}
                                    <span style={{ fontSize: 11, color: r.ivb.flagged ? C.orangeText : C.mute }}>({fmtDelta(r.ivb.delta)})</span>
                                  </td>
                                  <td style={{ fontWeight: r.hb.flagged ? 800 : 600, color: r.hb.flagged ? C.orangeText : C.ink }}>
                                    {r.hb.game != null ? n1(r.hb.game) : '-'}{' '}
                                    <span style={{ fontSize: 11, color: r.hb.flagged ? C.orangeText : C.mute }}>({fmtDelta(r.hb.delta)})</span>
                                  </td>
                                  <td style={{ fontWeight: r.usage.flagged ? 800 : 600, color: r.usage.flagged ? C.blueText : C.ink }}>
                                    {r.usage.game != null ? `${Math.round(r.usage.game)}%` : '-'}{' '}
                                    <span style={{ fontSize: 11, color: r.usage.flagged ? C.blueText : C.mute }}>({fmtDelta(r.usage.delta)})</span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div style={{ fontSize: 12.5, color: C.mute, padding: '8px 0' }}>
                          {player.lastGame ? `Latest box: ${player.lastGame.line}` : 'Waiting for next MLB pitch-tracked appearance.'}
                        </div>
                      )}

                      {shape?.extension?.game != null && (
                        <div style={{ fontSize: 12, color: C.body, borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>
                          Release extension: <b>{n1(shape.extension.game)} ft</b> vs {shape.extension.season != null ? `${n1(shape.extension.season)} ft` : '-'} season ({fmtDelta(shape.extension.delta, ' ft')})
                        </div>
                      )}
                      {!isPro && shape && shape.rows.length === 1 && (
                        <div style={{ fontSize: 11.5, color: C.mute }}>
                          Free accounts show 1 pitch per outing. <Link href="/pricing" style={{ color: C.orangeText, fontWeight: 700, textDecoration: 'none' }}>Unlock full arsenal diffs with Pro →</Link>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Hitter 30-day appearance diffs */}
          {hitterDiffs.length > 0 && (
            <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 16 }}>
              <p className="mn-kick blu">Hitter appearance diffs</p>
              <h3 style={{ fontSize: 16, marginBottom: 10 }}>Last 30 days vs {statsSeason} season (sample-size guarded)</h3>
              <div className="mn-tw">
                <table className="mn-tbl">
                  <thead>
                    <tr>
                      <th>Hitter</th>
                      <th style={{ textAlign: 'left' }}>Latest appearance</th>
                      <th style={{ textAlign: 'left' }}>30-day vs season splits</th>
                      <th>30d sample</th>
                      <th style={{ textAlign: 'right' }}>Lab</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hitterDiffs.map(p => (
                      <tr key={p.id}>
                        <td>
                          <Link href={labPath('batting', p.id, p.name)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none', color: C.ink }}>
                            <Headshot id={p.id} name={p.name} size={30} />
                            <b>{p.name}</b>
                          </Link>
                        </td>
                        <td style={{ textAlign: 'left', color: C.body }}>
                          {p.lastGame ? `${dateShort(p.lastGame.date)} · ${p.lastGame.line}` : '-'}
                        </td>
                        <td style={{ textAlign: 'left', color: C.body }}>
                          {p.change.rows && p.change.rows.length > 0
                            ? p.change.rows.map(r => `${r.label} ${r.last30} (vs ${r.season})`).join(' · ')
                            : `Small sample (${p.change.n} of ${p.change.need} ${p.change.unit} needed)`}
                        </td>
                        <td style={{ color: C.mute }}>
                          {p.change.n} {p.change.unit}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <Link href={labPath('batting', p.id, p.name)} style={{ color: C.orangeText, fontWeight: 800, textDecoration: 'none' }}>
                            Batting Lab →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
