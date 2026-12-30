'use client'

// src/components/me/nerve/MeTradingDesk.tsx
//
// Full Trading Desk inside My x9Lab:
//   - Market Movers ticker strip (top heating & cooling players on your desk)
//   - Filterable & sortable followed-player ledger across MLB and MiLB
//   - Inline Multi-Player Compare Dock (check any 2-4 players right in the table to compare
//     their Statcast percentile tracks, 30d vs season lines, and save the comparison to Notebook!)
//   - Inline Deep-Dive Chart Drawer (click "Deep dive" on any player row to expand their
//     rolling game curve, full percentile breakdown, and pitch-shape snapshot inline!)
//   - Toggle tab for League Process Gaps (wOBA vs xwOBA / ERA vs FIP)
import { Fragment, useMemo, useState } from 'react'
import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { C, C_HEX, SANS } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { labPath, playerPath } from '@/lib/player-slug'
import { createAnalysisNote } from '@/lib/me-notes-api.server-fetch-allowed'
import type { SquadMember } from '@/lib/gm/cockpit'
import type { FollowedPlayer } from '@/lib/follows/me-data'
import type { RegressionWatchData } from '@/lib/regression-watch'
import type { TrendData } from '@/lib/follows/trend-data'
import type { PitcherStudioBundle } from '@/lib/follows/me-pitcher-studio'

type DeskTab = 'follows' | 'market'
type FilterKey = 'all' | 'heating' | 'cooling' | 'pitchers' | 'hitters' | 'milb'
type SortKey = 'move' | 'rating' | 'name'

const COMPARE_COLORS = ['#231F1B', '#FF5722', '#3F7CC4', '#1D9E75']

const METRIC_LABEL: Record<string, string> = {
  ops: 'OPS',
  avg: 'AVG',
  slg: 'SLG',
  obp: 'OBP',
  era: 'ERA',
  whip: 'WHIP',
}

const fmtMetric = (m: string, v: number) => (m === 'era' ? v.toFixed(2) : v.toFixed(3).replace(/^0/, ''))
const barCol = (p: number) => (p >= 70 ? C.orange : p <= 35 ? C.blue : C.stone)

function Sparkline({ points, up }: { points: number[]; up: boolean }) {
  if (points.length < 2) return <span style={{ color: C.faint, fontSize: 12 }}>–</span>
  const w = 78
  const h = 24
  const pad = 3
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const coords = points.map((v, i) => {
    const x = pad + (i / (points.length - 1)) * (w - pad * 2)
    const y = h - pad - ((v - min) / span) * (h - pad * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const last = coords[coords.length - 1].split(',')
  const stroke = up ? C.goodText : C.blueText
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
      <polyline fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={coords.join(' ')} />
      <circle cx={last[0]} cy={last[1]} r="2.5" fill={stroke} />
    </svg>
  )
}

function DeepDiveCurve({ trend }: { trend: TrendData }) {
  const pts = trend.games.slice(-15)
  const fps = pts.map(g => g.fp).filter((v): v is number => v != null)
  if (fps.length < 2) return <p className="mn-subtext">Not enough logged games for a rolling curve yet.</p>
  const w = 360
  const h = 92
  const pad = 12
  const min = Math.min(...fps, 0)
  const max = Math.max(...fps, 10)
  const span = max - min || 1
  const avg = fps.reduce((a, b) => a + b, 0) / fps.length
  const avgY = h - pad - ((avg - min) / span) * (h - pad * 2)
  const coords = fps.map((v, i) => {
    const x = pad + (i / (fps.length - 1)) * (w - pad * 2)
    const y = h - pad - ((v - min) / span) * (h - pad * 2)
    return { x, y, v }
  })
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ display: 'block', background: C_HEX.card, border: `1px solid ${C_HEX.line}`, borderRadius: 6 }}>
        <line x1={pad} y1={avgY} x2={w - pad} y2={avgY} stroke={C_HEX.lineStrong} strokeDasharray="3 3" />
        <polyline
          fill="none"
          stroke={C_HEX.orange}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')}
        />
        {coords.map((c, idx) => (
          <circle key={idx} cx={c.x} cy={c.y} r="3" fill={c.v >= avg ? C_HEX.good : C_HEX.blue} />
        ))}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 11, color: C.mute }}>
        <span>Last {fps.length} games fantasy points</span>
        <span>Avg: {avg.toFixed(1)} pts · High: {Math.max(...fps).toFixed(1)}</span>
      </div>
    </div>
  )
}

export default function MeTradingDesk({
  members,
  players,
  regressionWatch,
  trends = [],
  pitcherStudios = [],
  isPro,
}: {
  members: SquadMember[]
  players: FollowedPlayer[]
  regressionWatch: RegressionWatchData | null
  trends?: TrendData[]
  pitcherStudios?: PitcherStudioBundle[]
  isPro: boolean
}) {
  const [deskTab, setDeskTab] = useState<DeskTab>('follows')
  const [filter, setFilter] = useState<FilterKey>('all')
  const [sort, setSort] = useState<SortKey>('move')
  const [query, setQuery] = useState('')
  const [marketSide, setMarketSide] = useState<'hitters' | 'pitchers'>('hitters')

  // Inline Trading Desk Compare Dock (2-4 players) + Inline Deep-Dive Drawer
  const [compareIds, setCompareIds] = useState<number[]>([])
  const [deepDiveId, setDeepDiveId] = useState<number | null>(null)
  const [savingCmp, setSavingCmp] = useState(false)
  const [cmpMsg, setCmpMsg] = useState<string | null>(null)

  const playerById = useMemo(() => new Map(players.map(p => [p.id, p])), [players])
  const trendById = useMemo(() => new Map(trends.map(t => [t.id, t])), [trends])
  const studioById = useMemo(() => new Map(pitcherStudios.map(s => [s.pitcherId, s])), [pitcherStudios])

  const toggleCompare = (id: number) => {
    setCmpMsg(null)
    setCompareIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : prev.length >= 4 ? [...prev.slice(1), id] : [...prev, id]))
  }

  const counts = useMemo(() => {
    let heating = 0
    let cooling = 0
    let milb = 0
    for (const m of members) {
      if (m.signal?.signal === 'heating') heating++
      if (m.signal?.signal === 'cooling') cooling++
      const lvl = playerById.get(m.id)?.level ?? 'MLB'
      if (lvl !== 'MLB') milb++
    }
    return { all: members.length, heating, cooling, milb }
  }, [members, playerById])

  const moversStrip = useMemo(() => {
    return members
      .filter(m => m.signal)
      .sort((a, b) => (b.signal?.magnitude ?? 0) - (a.signal?.magnitude ?? 0))
      .slice(0, 6)
  }, [members])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = members.filter(m => {
      const p = playerById.get(m.id)
      const level = p?.level ?? 'MLB'
      if (filter === 'heating' && m.signal?.signal !== 'heating') return false
      if (filter === 'cooling' && m.signal?.signal !== 'cooling') return false
      if (filter === 'pitchers' && !m.isPitcher) return false
      if (filter === 'hitters' && m.isPitcher) return false
      if (filter === 'milb' && level === 'MLB') return false
      if (q && !m.name.toLowerCase().includes(q) && !(m.team ?? '').toLowerCase().includes(q) && !level.toLowerCase().includes(q)) return false
      return true
    })

    return filtered.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      if (sort === 'rating') return (b.rating ?? -1) - (a.rating ?? -1) || a.name.localeCompare(b.name)
      const am = a.signal ? (a.signal.signal === 'heating' ? 2000 : 1000) + a.signal.magnitude * 100 : 0
      const bm = b.signal ? (b.signal.signal === 'heating' ? 2000 : 1000) + b.signal.magnitude * 100 : 0
      return bm - am || (b.rating ?? -1) - (a.rating ?? -1) || a.name.localeCompare(b.name)
    })
  }, [members, playerById, filter, sort, query])

  const comparedMembers = useMemo(
    () => compareIds.map(id => members.find(m => m.id === id)).filter((m): m is SquadMember => Boolean(m)),
    [compareIds, members],
  )

  const comparePctLabels = useMemo(() => {
    return Array.from(new Set(comparedMembers.flatMap(m => m.pct.map(r => r.label)))).slice(0, 8)
  }, [comparedMembers])

  const quoteCompareToNotebook = async () => {
    if (comparedMembers.length < 2) return
    setSavingCmp(true)
    setCmpMsg(null)
    const names = comparedMembers.map(m => m.name).join(' vs ')
    const lines = comparedMembers.map(m => {
      const top = m.pct.slice(0, 2).map(r => `${r.label} ${r.pct}th`).join(', ')
      return `${m.name} (${m.team ?? 'MLB'}): ${m.tiles.slice(0, 3).map(t => `${t.l} ${t.v}`).join(' · ')}${top ? ` | ${top}` : ''}`
    })
    const res = await createAnalysisNote({
      title: `Desk compare: ${names}`,
      body: lines.join('\n'),
      playerName: comparedMembers[0].name,
      playerId: comparedMembers[0].id,
      quotes: comparedMembers.map(m => ({
        kind: 'x9lab' as const,
        label: `${m.name} · ${m.isPitcher ? 'Pitching Lab' : 'Batting Lab'}`,
        sub: 'x9Lab · Trading desk comparison',
        href: m.isPitcher ? labPath('pitching', m.id, m.name) : labPath('batting', m.id, m.name),
        playerId: m.id,
      })),
    })
    setCmpMsg(res.note ? 'Saved comparison to Analysis Notebook.' : res.error ?? 'Could not save comparison.')
    setSavingCmp(false)
  }

  const marketRise = marketSide === 'hitters' ? (regressionWatch?.batters.rise ?? []) : (regressionWatch?.pitchers.rise ?? [])
  const marketDrop = marketSide === 'hitters' ? (regressionWatch?.batters.drop ?? []) : (regressionWatch?.pitchers.drop ?? [])

  return (
    <section id="trading-desk" className="mn-card" aria-label="Player trading desk">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick">Trading desk</p>
          <h2>Who is heating up and cooling off</h2>
          <p className="mn-subtext">
            Scan movers across majors and minors, check any 2 to 4 players to open the live Compare Dock, or expand Deep dive on any row.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {members.length >= 2 && compareIds.length < 2 && deskTab === 'follows' && (
            <button
              type="button"
              className="mn-btn"
              style={{ minHeight: 40, fontSize: 12.5 }}
              onClick={() => setCompareIds(rows.slice(0, 2).map(m => m.id))}
            >
              Compare top 2
            </button>
          )}
          <div className="mn-seg" role="group" aria-label="Trading desk view">
            <button type="button" aria-pressed={deskTab === 'follows'} onClick={() => setDeskTab('follows')}>
              Your follows ({members.length})
            </button>
            <button type="button" aria-pressed={deskTab === 'market'} onClick={() => setDeskTab('market')}>
              League process gaps
            </button>
          </div>
        </div>
      </div>

      {/* Movers Ticker Tape */}
      {deskTab === 'follows' && moversStrip.length > 0 && (
        <div
          style={{
            display: 'flex',
            gap: 8,
            overflowX: 'auto',
            paddingBottom: 8,
            marginBottom: 12,
            borderBottom: `1px solid ${C.line}`,
          }}
          aria-label="Top desk movers"
        >
          {moversStrip.map(m => {
            const sig = m.signal!
            const up = sig.signal === 'heating'
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setDeepDiveId(deepDiveId === m.id ? null : m.id)}
                style={{
                  flex: '0 0 auto',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '7px 11px',
                  borderRadius: 6,
                  border: `1px solid ${deepDiveId === m.id ? C.ink : C.line}`,
                  background: C.cream,
                  cursor: 'pointer',
                  font: 'inherit',
                  textAlign: 'left',
                  minHeight: 44,
                }}
              >
                <b style={{ fontSize: 12.5, color: C.ink }}>{m.name.split(' ').slice(-1)[0]}</b>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: up ? C.goodText : C.blueText }}>
                  {METRIC_LABEL[sig.metric] ?? sig.metric.toUpperCase()} {up ? '+' : '−'}
                  {fmtMetric(sig.metric, sig.magnitude)}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* Inline Trading Desk Compare Dock (appears whenever 2-4 players are selected) */}
      {deskTab === 'follows' && comparedMembers.length >= 2 && (
        <div
          style={{
            marginBottom: 16,
            padding: 14,
            borderRadius: 6,
            border: `1px solid ${C.orangeBorder}`,
            background: C.cream,
            display: 'grid',
            gap: 12,
          }}
          aria-label="Inline trading desk comparison panel"
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div>
              <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>
                Trading desk compare ({comparedMembers.length} players)
              </span>
              <div style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>
                {comparedMembers.map(m => m.name).join(' vs ')}
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <button type="button" disabled={savingCmp} onClick={quoteCompareToNotebook} className="mn-btn pri" style={{ minHeight: 38, fontSize: 12 }}>
                {savingCmp ? 'Saving…' : 'Quote to notebook'}
              </button>
              <Link href="/me/compare" className="mn-btn" style={{ minHeight: 38, fontSize: 12 }}>
                Full Compare Lab →
              </Link>
              <button type="button" onClick={() => setCompareIds([])} className="mn-btn" style={{ minHeight: 38, fontSize: 12, color: C.mute }}>
                Clear
              </button>
            </div>
          </div>

          {cmpMsg && <div style={{ fontSize: 12, fontWeight: 700, color: C.goodText }}>{cmpMsg}</div>}

          {/* Side-by-side stat strip */}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${comparedMembers.length}, minmax(160px, 1fr))`, gap: 8, overflowX: 'auto' }}>
            {comparedMembers.map((m, idx) => {
              const p = playerById.get(m.id)
              const col = COMPARE_COLORS[idx % COMPARE_COLORS.length]
              return (
                <div key={m.id} style={{ background: C.card, border: `1px solid ${C.line}`, borderTop: `3px solid ${col}`, borderRadius: 6, padding: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <Headshot id={m.id} name={m.name} size={30} />
                    <div style={{ minWidth: 0 }}>
                      <b style={{ fontSize: 13, color: C.ink, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</b>
                      <span style={{ fontSize: 11, color: C.mute }}>{[m.team ?? p?.level ?? 'MLB', m.pos].filter(Boolean).join(' · ')}</span>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4 }}>
                    {m.tiles.slice(0, 4).map((t, i) => (
                      <div key={i} style={{ background: C.cream, padding: '4px 6px', borderRadius: 4, fontSize: 11.5 }}>
                        <span style={{ color: C.mute }}>{t.l} </span>
                        <b style={{ color: C.ink }}>{t.v}</b>
                      </div>
                    ))}
                  </div>
                  <div style={{ fontSize: 11, color: C.mute, marginTop: 6 }}>
                    Sample: {p?.seasonN ?? 0} {m.isPitcher ? 'BF' : 'PA'}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Overlaid 0-100 Percentile Dumbbell Tracks */}
          {comparePctLabels.length > 0 && (
            <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 12, display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
                <b style={{ color: C.ink }}>MLB Percentile Overlay (0–99 · center line = 50th)</b>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {comparedMembers.map((m, idx) => (
                    <span key={m.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, color: C.ink }}>
                      <i style={{ width: 9, height: 9, borderRadius: 2, background: COMPARE_COLORS[idx % COMPARE_COLORS.length], display: 'inline-block' }} />
                      {m.name.split(' ').slice(-1)[0]}
                    </span>
                  ))}
                </div>
              </div>
              {comparePctLabels.map(label => {
                const pts = comparedMembers
                  .map((m, idx) => {
                    const hit = m.pct.find(r => r.label === label)
                    return hit ? { id: m.id, pct: hit.pct, color: COMPARE_COLORS[idx % COMPARE_COLORS.length] } : null
                  })
                  .filter((x): x is { id: number; pct: number; color: string } => x != null)
                if (pts.length === 0) return null
                const minP = Math.min(...pts.map(x => x.pct))
                const maxP = Math.max(...pts.map(x => x.pct))
                return (
                  <div key={label} style={{ display: 'grid', gridTemplateColumns: '112px minmax(0,1fr) 92px', gap: 10, alignItems: 'center', fontSize: 12 }}>
                    <span style={{ color: C.body, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
                    <div style={{ position: 'relative', height: 18 }}>
                      <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: 8, height: 2, background: C.line }} />
                      <span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: 2, bottom: 2, width: 1, background: C.stone }} />
                      <span
                        aria-hidden="true"
                        style={{
                          position: 'absolute',
                          left: `${minP}%`,
                          width: `${Math.max(1, maxP - minP)}%`,
                          top: 7,
                          height: 4,
                          background: C.lineStrong,
                        }}
                      />
                      {pts.map(pt => (
                        <span
                          key={pt.id}
                          style={{
                            position: 'absolute',
                            left: `${pt.pct}%`,
                            top: 3,
                            width: 12,
                            height: 12,
                            borderRadius: 6,
                            background: pt.color,
                            border: '2px solid #FFFFFF',
                            transform: 'translateX(-50%)',
                          }}
                        />
                      ))}
                    </div>
                    <div style={{ textAlign: 'right', fontWeight: 800, color: C.ink }}>
                      {pts.map((pt, i) => (
                        <span key={pt.id} style={{ color: pt.color }}>
                          {i > 0 ? ' / ' : ''}
                          {pt.pct}
                        </span>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {deskTab === 'follows' ? (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div className="mn-seg" role="group" aria-label="Filter followed players">
              {(
                [
                  ['all', `All (${counts.all})`],
                  ['heating', `Up (${counts.heating})`],
                  ['cooling', `Down (${counts.cooling})`],
                  ['pitchers', 'Pitchers'],
                  ['hitters', 'Hitters'],
                  ['milb', `MiLB (${counts.milb})`],
                ] as [FilterKey, string][]
              ).map(([k, label]) => (
                <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>
                  {label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Filter player, club, level…"
                aria-label="Filter followed players"
                style={{
                  minHeight: 40,
                  padding: '0 10px',
                  borderRadius: 6,
                  border: `1px solid ${C.lineStrong}`,
                  background: C.cream,
                  color: C.ink,
                  fontFamily: SANS,
                  fontSize: 13,
                  width: 190,
                }}
              />
              <select
                value={sort}
                onChange={e => setSort(e.target.value as SortKey)}
                aria-label="Sort players"
                style={{
                  minHeight: 40,
                  padding: '0 10px',
                  borderRadius: 6,
                  border: `1px solid ${C.lineStrong}`,
                  background: C.card,
                  color: C.ink,
                  fontFamily: SANS,
                  fontSize: 12.5,
                  fontWeight: 700,
                }}
              >
                <option value="move">Sort: Biggest move</option>
                <option value="rating">Sort: Percentile avg</option>
                <option value="name">Sort: Name</option>
              </select>
            </div>
          </div>

          {rows.length === 0 ? (
            <p className="mn-subtext" style={{ padding: '16px 0' }}>
              {members.length === 0
                ? 'Follow players from any Pitching Lab, Batting Lab, or team page to populate your trading desk.'
                : 'No followed players match that filter right now.'}
            </p>
          ) : (
            <div className="mn-tw">
              <table className="mn-tbl">
                <thead>
                  <tr>
                    <th>Player</th>
                    <th style={{ textAlign: 'left' }}>Level</th>
                    <th style={{ textAlign: 'left' }}>Direction</th>
                    <th>Trend</th>
                    <th style={{ textAlign: 'left' }}>30d vs Season</th>
                    <th>Top percentile</th>
                    <th>Sample</th>
                    <th style={{ textAlign: 'right' }}>Desk actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(m => {
                    const p = playerById.get(m.id)
                    const level = p?.level ?? 'MLB'
                    const sig = m.signal
                    const up = sig?.signal === 'heating'
                    const topPct = m.pct[0]
                    const labHref = m.isPitcher ? labPath('pitching', m.id, m.name) : labPath('batting', m.id, m.name)
                    const changeRow = p?.change.rows?.[0]
                    const smallSample = p ? p.seasonN < 60 : false
                    const isCmp = compareIds.includes(m.id)
                    const isDeep = deepDiveId === m.id
                    const tr = trendById.get(m.id)
                    const st = studioById.get(m.id)

                    return (
                      <Fragment key={m.id}>
                        <tr>
                          <td>
                            <Link
                              href={playerPath(m.id, m.name)}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: C.ink, textDecoration: 'none', minHeight: 40 }}
                            >
                              <Headshot id={m.id} name={m.name} size={34} />
                              <span style={{ minWidth: 0 }}>
                                <b style={{ display: 'block', fontSize: 13.5, fontWeight: 800, lineHeight: 1.15 }}>{m.name}</b>
                                <span style={{ fontSize: 11.5, color: C.mute }}>
                                  {[m.team ?? 'Club pending', m.pos].filter(Boolean).join(' · ')}
                                </span>
                              </span>
                            </Link>
                          </td>
                          <td style={{ textAlign: 'left', fontWeight: 700, color: level === 'MLB' ? C.ink : C.orangeText }}>
                            {level}
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            {sig ? (
                              <div>
                                <b style={{ fontSize: 12.5, color: up ? C.goodText : C.blueText }}>
                                  {up ? 'Heating up' : 'Cooling off'}
                                </b>
                                <div style={{ fontSize: 11.5, color: C.mute }}>
                                  {METRIC_LABEL[sig.metric] ?? sig.metric.toUpperCase()} {fmtMetric(sig.metric, sig.current)} ({up ? '+' : '−'}
                                  {fmtMetric(sig.metric, sig.magnitude)})
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: C.mute, fontSize: 12 }}>Steady</span>
                            )}
                          </td>
                          <td>
                            <Sparkline points={sig?.trend ?? []} up={Boolean(up)} />
                          </td>
                          <td style={{ textAlign: 'left', fontSize: 12.5 }}>
                            {changeRow ? (
                              <span>
                                {changeRow.label} <b style={{ color: C.ink }}>{changeRow.last30}</b>{' '}
                                <span style={{ color: C.mute }}>vs {changeRow.season}</span>
                              </span>
                            ) : p && p.change.n > 0 ? (
                              <span style={{ color: C.mute }}>
                                {p.change.n} {p.isPitcher ? 'BF' : 'PA'} (min {p.change.need})
                              </span>
                            ) : (
                              <span style={{ color: C.faint }}>Awaiting 30d window</span>
                            )}
                          </td>
                          <td>
                            {topPct ? (
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 132, justifyContent: 'flex-end' }}>
                                <span style={{ fontSize: 11.5, color: C.mute }}>{topPct.label}</span>
                                <span style={{ width: 48, height: 7, borderRadius: 3, background: C.sand, overflow: 'hidden', display: 'inline-block' }}>
                                  <span style={{ display: 'block', height: '100%', width: `${topPct.pct}%`, background: barCol(topPct.pct) }} />
                                </span>
                                <b style={{ width: 22, textAlign: 'right', color: C.ink }}>{topPct.pct}</b>
                              </div>
                            ) : (
                              <span style={{ color: C.faint, fontSize: 12 }}>Min sample</span>
                            )}
                          </td>
                          <td style={{ fontSize: 12, color: smallSample ? C.orangeText : C.mute }}>
                            {p && p.seasonN > 0 ? `${p.seasonN} ${m.isPitcher ? 'BF' : 'PA'}` : '–'}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                              <button
                                type="button"
                                aria-pressed={isCmp}
                                onClick={() => toggleCompare(m.id)}
                                style={{
                                  minHeight: 34,
                                  padding: '0 8px',
                                  borderRadius: 5,
                                  border: `1px solid ${isCmp ? C.orangeBorder : C.lineStrong}`,
                                  background: isCmp ? C.orangeTint : C.card,
                                  color: isCmp ? C.orangeText : C.body,
                                  fontFamily: SANS,
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                {isCmp ? 'Selected' : 'Compare'}
                              </button>
                              <button
                                type="button"
                                aria-expanded={isDeep}
                                onClick={() => setDeepDiveId(isDeep ? null : m.id)}
                                style={{
                                  minHeight: 34,
                                  padding: '0 8px',
                                  borderRadius: 5,
                                  border: `1px solid ${isDeep ? C.ink : C.lineStrong}`,
                                  background: isDeep ? C.sand : C.card,
                                  color: C.ink,
                                  fontFamily: SANS,
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                {isDeep ? 'Close' : 'Deep dive'}
                              </button>
                              <Link href={labHref} className="mn-link" style={{ minHeight: 34, fontSize: 12 }}>
                                Lab →
                              </Link>
                            </div>
                          </td>
                        </tr>

                        {/* Inline Deep-Dive Chart Drawer */}
                        {isDeep && (
                          <tr>
                            <td colSpan={8} style={{ background: C.cream, textAlign: 'left', padding: 14, whiteSpace: 'normal' }}>
                              <div className="mn-two-eq">
                                <div style={{ display: 'grid', gap: 8 }}>
                                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.orangeText }}>
                                    {m.name} · Statcast percentile stack
                                  </div>
                                  {m.pct.length > 0 ? (
                                    <div style={{ display: 'grid', gap: 5 }}>
                                      {m.pct.slice(0, 6).map(r => (
                                        <div key={r.key} style={{ display: 'grid', gridTemplateColumns: '112px minmax(0,1fr) 30px', gap: 8, alignItems: 'center', fontSize: 12 }}>
                                          <span style={{ color: C.body }}>{r.label}</span>
                                          <span style={{ position: 'relative', height: 7, borderRadius: 3, background: C.sand, overflow: 'hidden' }}>
                                            <span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: C.stone }} />
                                            <span style={{ display: 'block', height: '100%', width: `${r.pct}%`, background: barCol(r.pct) }} />
                                          </span>
                                          <b style={{ textAlign: 'right', color: C.ink }}>{r.pct}</b>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="mn-subtext">Percentiles populate once minimum PA/BF sample thresholds are met.</p>
                                  )}
                                  {st && st.seasonShape.length > 0 && (
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                                      {st.seasonShape.slice(0, 4).map(ps => (
                                        <span
                                          key={ps.pitchType}
                                          style={{
                                            fontSize: 11.5,
                                            padding: '4px 8px',
                                            borderRadius: 4,
                                            background: C.card,
                                            border: `1px solid ${C.line}`,
                                            color: C.ink,
                                          }}
                                        >
                                          <i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: pitchColor(ps.pitchType), marginRight: 5 }} />
                                          <b>{pitchLabel(ps.pitchType)}</b> {ps.velo != null ? `${ps.velo.toFixed(1)} mph` : ''}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
                                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.orangeText }}>
                                    Rolling game-by-game trajectory
                                  </div>
                                  {tr ? (
                                    <DeepDiveCurve trend={tr} />
                                  ) : (
                                    <p className="mn-subtext">
                                      Open{' '}
                                      <Link href={`/me/trends?p=${m.id}`} style={{ color: C.orangeText, fontWeight: 700, textDecoration: 'none' }}>
                                        Player Trends Deep Lab
                                      </Link>{' '}
                                      for {m.name}&apos;s full rolling curve and monthly shape breakdown.
                                    </p>
                                  )}
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                                    <Link href={labHref} className="mn-btn pri" style={{ minHeight: 36, fontSize: 12 }}>
                                      Open {m.isPitcher ? 'Pitching Lab' : 'Batting Lab'}
                                    </Link>
                                    <Link href={`/me/trends?p=${m.id}`} className="mn-btn" style={{ minHeight: 36, fontSize: 12 }}>
                                      Full Trends
                                    </Link>
                                    {m.isPitcher && (
                                      <Link href={`${labPath('pitching', m.id, m.name)}/location`} className="mn-btn" style={{ minHeight: 36, fontSize: 12 }}>
                                        Location Lab
                                      </Link>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p className="mn-src">
            Rates require {isPro ? 'minimum PA/BF thresholds' : 'minimum PA/BF thresholds; Pro opens all Statcast percentile tracks'}.
            Small-sample windows are flagged rather than treated as true talent.
          </p>
        </>
      ) : (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            <p className="mn-subtext">
              Actual results compared against expected contact quality (wOBA vs xwOBA for hitters, ERA vs FIP for pitchers).
            </p>
            <div className="mn-seg" role="group" aria-label="League movers role">
              <button type="button" aria-pressed={marketSide === 'hitters'} onClick={() => setMarketSide('hitters')}>
                Hitters (wOBA vs xwOBA)
              </button>
              <button type="button" aria-pressed={marketSide === 'pitchers'} onClick={() => setMarketSide('pitchers')}>
                Pitchers (ERA vs FIP)
              </button>
            </div>
          </div>

          {!regressionWatch || (marketRise.length === 0 && marketDrop.length === 0) ? (
            <p className="mn-subtext" style={{ padding: '12px 0' }}>
              Process-gap board updates once qualified regular-season samples are on file.
            </p>
          ) : (
            <div className="mn-two-eq">
              <div>
                <p className="mn-kick" style={{ color: C.goodText }}>
                  Process ahead of results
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
                      {marketRise.slice(0, 6).map(r => (
                        <tr key={`${r.player_id ?? r.player_name}-rise`}>
                          <td>
                            {r.player_id ? (
                              <Link href={playerPath(r.player_id, r.player_name)} style={{ color: C.ink, fontWeight: 700, textDecoration: 'none' }}>
                                {r.player_name}
                              </Link>
                            ) : (
                              <b style={{ color: C.ink }}>{r.player_name}</b>
                            )}
                            {r.team_short && <span style={{ color: C.mute, fontSize: 11.5, marginLeft: 6 }}>{r.team_short}</span>}
                          </td>
                          <td>{r.surface_label}</td>
                          <td>{r.true_label}</td>
                          <td style={{ color: C.goodText, fontWeight: 800 }}>
                            {r.gap >= 0 ? '+' : '−'}
                            {marketSide === 'hitters' ? Math.abs(r.gap).toFixed(3).replace(/^0/, '') : Math.abs(r.gap).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <p className="mn-kick" style={{ color: C.blueText }}>
                  Results ahead of process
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
                      {marketDrop.slice(0, 6).map(r => (
                        <tr key={`${r.player_id ?? r.player_name}-drop`}>
                          <td>
                            {r.player_id ? (
                              <Link href={playerPath(r.player_id, r.player_name)} style={{ color: C.ink, fontWeight: 700, textDecoration: 'none' }}>
                                {r.player_name}
                              </Link>
                            ) : (
                              <b style={{ color: C.ink }}>{r.player_name}</b>
                            )}
                            {r.team_short && <span style={{ color: C.mute, fontSize: 11.5, marginLeft: 6 }}>{r.team_short}</span>}
                          </td>
                          <td>{r.surface_label}</td>
                          <td>{r.true_label}</td>
                          <td style={{ color: C.blueText, fontWeight: 800 }}>
                            {r.gap >= 0 ? '+' : '−'}
                            {marketSide === 'hitters' ? Math.abs(r.gap).toFixed(3).replace(/^0/, '') : Math.abs(r.gap).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
