'use client'

// src/components/me/nerve/MeOverview.tsx
//
// The first thing on My x9Lab under the banner: what changed. One lead story (the pitch that moved furthest from its season average in a followed pitcher's latest outing), a short list
// of everything else that is new, then one table of the followed players. Each fact is shown once. Every sentence is built in shape-story.ts from the numbers in "Show the math"
// (CLAUDE.md 10.5); with no numbers there is no sentence. 15-game results are shown as context with their sample, never as an alert (10.4).
// `isPro` is required: a free account gets one pitch per outing and three percentiles, already trimmed on the server (me-bundle.ts).
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { motion, useMotionValueEvent, useReducedMotion, useSpring } from 'framer-motion'
import { C, C_HEX, SANS } from '@/components/team/ui'
import { Headshot } from '@/components/home/Logo'
import { dateShort } from '@/components/me/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { labPath, playerPath } from '@/lib/player-slug'
import { MLB_TEAMS } from '@/lib/teams'
import { clearLocalRecent, mergeRecent, readLocalRecent, type RecentVisit } from '@/lib/recent-local'
import { FLAG, MIN_GAME, n1, rowDetail, rowHeadline, shapeMoves, signed, topMetric, type ShapeMetric } from '@/lib/follows/shape-story'
import { recentForm, type RecentForm } from '@/lib/follows/recent-form'
import { Fold, Icon, Seg } from './motionBits'
import type { StudioView } from './MeStudioNav'
import type { Cockpit, SquadMember } from '@/lib/gm/cockpit'
import type { FollowedPlayer, FollowedTeam } from '@/lib/follows/me-data'
import type { LastGameShape, ShapeRow } from '@/lib/follows/last-game-shape'
import type { TrendData } from '@/lib/follows/trend-data'
import type { MeWatchAlert } from '@/components/me/v2/DashboardV2'
import type { RulesDigest } from '@/lib/watch-rules'
import type { JumpBackItem } from '@/lib/mlb-hub/types'

const STATS: { k: ShapeMetric; label: string; unit: string; math: string }[] = [
  { k: 'velo', label: 'Speed', unit: 'mph', math: 'Speed, mph' },
  { k: 'hb', label: 'Side move', unit: 'in', math: 'Side movement, in' },
  { k: 'ivb', label: 'Ride', unit: 'in', math: 'Ride, in' },
  { k: 'usage', label: 'Share', unit: '%', math: 'Share thrown, %' },
]
const val = (v: number | null) => (v == null ? '–' : n1(v))
const diff = (v: number | null) => (v == null ? '–' : signed(v))
const LEVEL: Record<string, string> = { AAA: 'Triple-A', AA: 'Double-A', 'A+': 'High-A', A: 'Single-A' }
const POS: Record<string, string> = { P: 'pitcher', C: 'catcher', '1B': 'first base', '2B': 'second base', '3B': 'third base', SS: 'shortstop', LF: 'left field', CF: 'center field', RF: 'right field', OF: 'outfield', DH: 'DH', TWP: 'two-way' }
const KIND: Record<RecentVisit['kind'], string> = { player: 'Player', lab: 'Lab', game: 'Game', ask: 'Ask the stats', saved_view: 'Saved view', farm_board: 'Farm board', team: 'Club', article: 'Article', scout: 'Scout report' }
const tone = (p: number) => (p < 10 ? C_HEX.blueText : p < 34 ? C_HEX.blue : p < 67 ? C_HEX.stone : p < 90 ? C_HEX.orange : C_HEX.orangeText)
const lab = (p: { id: number; name: string; isPitcher: boolean }) => labPath(p.isPitcher ? 'pitching' : 'batting', p.id, p.name)

/** The last three different places. Pages are stored under their browser title ("Bryce Harper Stats, Statcast, xwOBA & Hot Zones (2026)"), and each tab of one lab is its own visit: show the name, once per kind. */
function recentPages(server: JumpBackItem[], local: RecentVisit[]): RecentVisit[] {
  const seen = new Set<string>()
  return mergeRecent(server, local, 14)
    .map(r => ({ ...r, label: r.label.replace(/\s+Stats, Statcast.*$/i, '').trim() || r.label }))
    .filter(r => { const k = `${r.kind}:${r.label}`; if (seen.has(k)) return false; seen.add(k); return true })
    .slice(0, 3)
}

// ── Movement plot ────────────────────────────────────────────────────────────
type Box = { x: number; y: number; w: number; h: number }
const hit = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

function MovePlot({ rows, picked, last, onPick }: { rows: ShapeRow[]; picked: string; last: boolean; onPick: (t: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 420, h: 320 })
  const [t, setT] = useState(last ? 1 : 0)
  const still = useReducedMotion()
  const at = useSpring(last ? 1 : 0, { bounce: 0, visualDuration: 0.45 })
  useMotionValueEvent(at, 'change', setT)
  useEffect(() => { if (still) at.jump(last ? 1 : 0); else at.set(last ? 1 : 0) }, [last, still, at])
  useEffect(() => {
    if (!box.current) return
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [])

  const plot = useMemo(() => {
    const pts = rows.filter(r => r.hb.game != null && r.hb.season != null && r.ivb.game != null && r.ivb.season != null)
    const xs = [0, ...pts.flatMap(r => [r.hb.game!, r.hb.season!])], ys = [0, ...pts.flatMap(r => [r.ivb.game!, r.ivb.season!])]
    const x0 = Math.min(...xs) - 6, x1 = Math.max(...xs) + 6, y0 = Math.min(...ys) - 5, y1 = Math.max(...ys) + 5
    const k = Math.min(size.w / (x1 - x0), size.h / (y1 - y0))   // one scale for both directions: an inch is an inch
    const ox = (size.w - (x1 - x0) * k) / 2, oy = (size.h - (y1 - y0) * k) / 2
    const X = (v: number) => ox + (v - x0) * k, Y = (v: number) => size.h - oy - (v - y0) * k
    const marks = pts.map(r => ({ r, s: { x: X(r.hb.season!), y: Y(r.ivb.season!) }, g: { x: X(r.hb.game!), y: Y(r.ivb.game!) } }))
    const taken: Box[] = [
      ...marks.flatMap(m => [m.s, m.g].map(p => ({ x: p.x - 14, y: p.y - 14, w: 28, h: 28 }))),
      { x: size.w - 60, y: Y(0) - 20, w: 60, h: 18 }, { x: 0, y: Y(0) - 20, w: 66, h: 18 }, { x: X(0) + 4, y: 0, w: 44, h: 18 }, { x: X(0) + 4, y: size.h - 18, w: 44, h: 18 },
    ]
    // each name sits on the clearest side of its dot, checked at both ends of the move
    const labels = marks.map(m => {
      const w = m.r.name.length * 8 + 4
      const sides = [[18, -8], [-18 - w, -8], [-w / 2, -34], [-w / 2, 18], [14, -28], [-14 - w, -28], [14, 14], [-14 - w, 14]]
      const best = sides.map(([dx, dy], i) => {
        const boxes = [m.s, m.g].map(p => ({ x: p.x + dx, y: p.y + dy, w, h: 16 }))
        const out = boxes.reduce((a, b) => a + Math.max(0, -b.x) + Math.max(0, b.x + b.w - size.w) + Math.max(0, -b.y) + Math.max(0, b.y + b.h - size.h), 0)
        return { dx, dy, boxes, cost: boxes.reduce((a, b) => a + taken.reduce((s, q) => s + hit(b, q), 0), 0) + out * 40 + i }
      }).sort((a, b) => a.cost - b.cost)[0]
      taken.push(...best.boxes)
      return best
    })
    return { X, Y, marks, labels }
  }, [rows, size])

  const { Y, X, marks, labels } = plot
  return (
    <div className="box" ref={box}>
      <svg viewBox={`0 0 ${size.w} ${size.h}`} role="group" aria-label="Movement by pitch: season average and last outing" style={{ fontFamily: SANS }}>
        <path d={`M0 ${Y(0)}H${size.w}M${X(0)} 0V${size.h}`} stroke={C.lineStrong} fill="none" />
        <g fontSize={12} fontWeight={600} fill={C.mute}>
          <text x={size.w} y={Y(0) - 8} textAnchor="end">Arm side</text><text x={0} y={Y(0) - 8}>Glove side</text><text x={X(0) + 8} y={12}>Rides</text><text x={X(0) + 8} y={size.h - 4}>Drops</text>
        </g>
        {marks.map((m, i) => {
          const on = m.r.pitchType === picked, c = pitchColor(m.r.pitchType), x = m.s.x + (m.g.x - m.s.x) * t, y = m.s.y + (m.g.y - m.s.y) * t
          return (
            <g key={m.r.pitchType} className="p" onClick={() => onPick(m.r.pitchType)}>
              <title>{`${m.r.name}: ${val(m.r.hb.game)} in side, ${val(m.r.ivb.game)} in ride on ${m.r.nGame} thrown. Season ${val(m.r.hb.season)} and ${val(m.r.ivb.season)}.`}</title>
              <g opacity={m.r.thin ? 0.4 : 1}>
                <circle cx={m.s.x} cy={m.s.y} r={12} fill={C.card} stroke={c} strokeWidth={2} />
                <line x1={m.s.x} y1={m.s.y} x2={x} y2={y} stroke={c} strokeWidth={2} strokeLinecap="round" />
                <circle className="dot" cx={x} cy={y} r={on ? 10 : 8} fill={c} stroke={C.card} strokeWidth={2} />
              </g>
              <circle cx={x} cy={y} r={24} fill="transparent" />
              <text x={x + labels[i].dx} y={y + labels[i].dy + 13} fontSize={14} fontWeight={on ? 800 : 600} fill={on ? C.ink : C.mute}>{m.r.name}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

// ── Small charts in the table ────────────────────────────────────────────────
function Spark({ f }: { f: RecentForm }) {
  const W = 112, H = 40, all = [...f.series, f.season], lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1
  const x = (i: number) => 3 + (i * (W - 10)) / Math.max(1, f.series.length - 1), y = (v: number) => H - 5 - ((v - lo) / span) * (H - 10)
  const end = f.series.length - 1
  return (
    <svg width={W} height={H} role="img" aria-label={`${f.metric} through the season, ending at ${f.text.recent}, season ${f.text.season}`}>
      <path d={`M0 ${y(f.season)}H${W}`} stroke={C.stone} strokeWidth={1.5} strokeDasharray="6 4" />
      <path d={`M${f.series.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}`} fill="none" stroke={C.body} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(end)} cy={y(f.series[end])} r={4} fill={C.orange} stroke={C.card} strokeWidth={2} />
    </svg>
  )
}

function PctStrip({ m, isPro }: { m: SquadMember; isPro: boolean }) {
  const s = [...m.pct].sort((a, b) => a.pct - b.pct), used: { lane: number; v: number }[] = []
  const dots = s.map(r => { let lane = 0; while (used.some(u => u.lane === lane && Math.abs(u.v - r.pct) < 2.7)) lane++; used.push({ lane, v: r.pct }); return { r, y: 24 + (lane % 2 ? -1 : 1) * Math.ceil(lane / 2) * 5 } })
  const lo = s[0], hi = s[s.length - 1]
  return (
    <span style={{ display: 'block' }}>
      <svg width="100%" height={48} role="img" aria-label={`${s.length} MLB percentiles: ${s.map(r => `${r.label} ${r.pct}`).join(', ')}`}>
        <line x1="0" x2="100%" y1={24} y2={24} stroke={C.line} /><line x1="50%" x2="50%" y1={14} y2={34} stroke={C.stone} strokeWidth={1.5} />
        {dots.map(d => <circle key={d.r.key} cx={`${1.5 + d.r.pct * 0.97}%`} cy={d.y} r={4} fill={tone(d.r.pct)} stroke={C.card} strokeWidth={1}><title>{`${d.r.label}: ${d.r.pct}`}</title></circle>)}
      </svg>
      <span className="mo-ends">{isPro
        ? <><span>{lo.label} <b className="mo-num">{lo.pct}</b></span><span>{hi.label} <b className="mo-num">{hi.pct}</b></span></>
        : <span>{s.length} of {s.length + m.lockedCount} shown. The rest come with Pro.</span>}
      </span>
    </span>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────
type Item = { key: string; title: string; sub: string; href?: string; go?: () => void }

export default function MeOverview({ isPro, statsSeason, players, teams, cockpit, shapes, lockedRows, trends, watchAlerts, rules, jumpBack, onView }: {
  isPro: boolean; statsSeason: number; players: FollowedPlayer[]; teams: FollowedTeam[]; cockpit: Cockpit; shapes: LastGameShape[]; lockedRows: Record<number, number>
  trends: TrendData[]; watchAlerts: MeWatchAlert[]; rules: RulesDigest | null; jumpBack: JumpBackItem[]; onView: (v: StudioView) => void
}) {
  const moves = useMemo(() => shapeMoves(shapes), [shapes])
  const newest = useMemo(() => [...shapes].sort((a, b) => b.gameDate.localeCompare(a.gameDate))[0] ?? null, [shapes])
  const [choice, setChoice] = useState<{ pitcher: number; pitch: string } | null>(null)
  const [last, setLast] = useState(true)
  const [math, setMath] = useState(false)
  const [role, setRole] = useState<'all' | 'hit' | 'pit'>('all')
  const [open, setOpen] = useState<number | null>(null)
  const [recent, setRecent] = useState<RecentVisit[]>(() => recentPages(jumpBack, []))
  // this browser's own history is only readable after the first paint (the server cannot see it)
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setRecent(recentPages(jumpBack, readLocalRecent())) }, [jumpBack])

  // the chosen pitch, else the biggest move, else the newest outing's most-thrown pitch
  const chosen = choice ? shapes.find(s => s.pitcherId === choice.pitcher) : undefined
  const lead = chosen ?? (moves[0] ? shapes.find(s => s.pitcherId === moves[0].pitcherId) : undefined) ?? newest
  const row = lead ? lead.rows.find(r => r.pitchType === (chosen ? choice!.pitch : moves[0]?.pitchType)) ?? lead.rows[0] : null
  const leadPlayer = lead ? players.find(p => p.id === lead.pitcherId) : undefined
  const top = row ? topMetric(row) : null
  const day = lead ? dateShort(lead.gameDate) : ''
  const locked = lead ? lockedRows[lead.pitcherId] ?? 0 : 0

  const items: Item[] = []
  for (const m of moves.filter(m => m !== moves[0]).slice(0, 2)) items.push({ key: `m-${m.pitcherId}-${m.pitchType}`, title: m.short, sub: `${dateShort(m.gameDate)}, ${m.n} thrown`, go: () => { setChoice({ pitcher: m.pitcherId, pitch: m.pitchType }); setLast(true) } })
  for (const a of watchAlerts.slice(0, 2)) items.push({ key: a.id, title: a.title, sub: `${a.detail}, ${dateShort(a.date)}`, href: a.href })
  for (const f of cockpit.flags.filter(f => f.id.startsWith('tx-')).slice(0, 1)) items.push({ key: f.id, title: f.title, sub: f.date ? `Roster move, ${dateShort(f.date)}` : 'Roster move', go: () => onView('farm') })
  for (const f of cockpit.flags.filter(f => f.evidence).slice(0, 1)) items.push({ key: f.id, title: f.title, sub: `${f.evidence!.metric === 'woba_gap' ? 'wOBA minus xwOBA' : 'ERA minus xERA'} ${f.evidence!.observed > 0 ? '+' : '−'}${Math.abs(f.evidence!.observed).toFixed(f.evidence!.metric === 'woba_gap' ? 3 : 2)} on ${f.evidence!.n} ${f.evidence!.metric === 'woba_gap' ? 'PA' : 'innings'}`, go: () => onView('alerts') })
  for (const c of teams.slice(0, 2)) {
    const short = MLB_TEAMS.find(x => x.id === c.id)?.short ?? c.name
    if (c.next) items.push({ key: `t-${c.id}`, title: `${short} next: ${c.next.label}, ${dateShort(c.next.date)}`, sub: c.record ? `${c.record} in ${statsSeason}` : 'Open the preview', href: `/mlb/${c.next.slug}/game-preview` })
    else if (c.record || c.last) items.push({ key: `t-${c.id}`, title: c.record ? `${short} finished ${c.record}` : short, sub: c.last?.result ? `Last game ${dateShort(c.last.date)}: ${c.last.result}` : `${statsSeason} season`, href: `/mlb/teams/${c.slug}` })
  }
  if (watchAlerts.length === 0 && rules) items.push(rules.count > 0
    ? { key: 'rules', title: 'No watch rules fired in 14 days', sub: `${rules.count} ${rules.count === 1 ? 'rule' : 'rules'} on`, go: () => onView('alerts') }
    : { key: 'rules', title: 'You have no watch rules yet', sub: 'Get told when a pitch or a roster spot changes', go: () => onView('alerts') })
  const short = items.slice(0, 5)

  const member = new Map(cockpit.members.map(m => [m.id, m]))
  const trend = new Map(trends.map(t => [t.id, t]))
  const list = players.filter(p => role === 'all' || (role === 'pit') === p.isPitcher)

  const link = (i: Item) => {
    const inner = <><span><b>{i.title}</b><span className="mo-sub">{i.sub}</span></span><Icon name="go" size={16} /></>
    return i.href ? <Link key={i.key} href={i.href} className="it mo-press">{inner}</Link> : <button key={i.key} type="button" className="it mo-press" onClick={i.go}>{inner}</button>
  }

  return (
    <div className="mo">
      <div className={`mo-top${lead && row ? '' : ' solo'}`}>
        {lead && row && (
          <section className="mo-card mo-lead" aria-label="What changed">
            <div className="mo-story">
              <div>
                <div className="mo-by">
                  <Headshot id={lead.pitcherId} name={lead.name} size={40} />
                  <div><b>{lead.name}</b><span className="mo-sub">{day}{leadPlayer?.lastGame?.date === lead.gameDate && leadPlayer.lastGame.opp ? ` against ${leadPlayer.lastGame.opp}` : ''}, {lead.pitches} pitches, next to his {statsSeason} season</span></div>
                </div>
                <motion.div key={`${lead.pitcherId}-${row.pitchType}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} aria-live="polite">
                  <h2>{rowHeadline(row)}</h2>
                  <p className="mo-say">{rowDetail(row)}</p>
                </motion.div>
              </div>
              {lead.rows.length > 1 && <div><Seg label="Pitch" value={row.pitchType} items={lead.rows.map(r => ({ id: r.pitchType, label: r.name, count: r.nGame }))} onChange={t => setChoice({ pitcher: lead.pitcherId, pitch: t })} /></div>}
              <dl className="mo-stats">
                {STATS.map(s => (
                  <div key={s.k} className={top === s.k ? 'flag' : undefined}>
                    <dt>{s.label}</dt><dd className="v">{val(row[s.k].game)}<small>{s.unit}</small></dd><dd className="d"><b>{diff(row[s.k].delta)}</b>, season {val(row[s.k].season)}</dd>
                  </div>
                ))}
              </dl>
              <div className="mo-foot">
                <button type="button" className="mo-link" aria-expanded={math} aria-controls="mo-math" onClick={() => setMath(v => !v)}>Show the math <Icon name="down" size={14} className="turn" /></button>
                <Link className="mo-link" href={labPath('pitching', lead.pitcherId, lead.name)}>Open his Pitching Lab <Icon name="go" size={14} /></Link>
                {!isPro && locked > 0 && <Link className="mo-link" href="/pricing">{locked} more {locked === 1 ? 'pitch' : 'pitches'} with Pro</Link>}
              </div>
            </div>
            <div className="mo-plot">
              <div className="bar"><h3 className="mo-h">Where his pitches moved</h3><Seg label="Season or last outing" value={last ? 'last' : 'season'} items={[{ id: 'season', label: 'Season' }, { id: 'last', label: 'Last outing' }]} onChange={v => setLast(v === 'last')} /></div>
              <MovePlot rows={lead.rows} picked={row.pitchType} last={last} onPick={t => setChoice({ pitcher: lead.pitcherId, pitch: t })} />
              <p className="mo-sub">Inches of movement, arm side drawn on the right. Rings mark his season average.{lead.rows.some(r => r.thin) ? ` Pale pitches were thrown fewer than ${MIN_GAME} times.` : ''}</p>
            </div>
          </section>
        )}
        {lead && row && (
          <Fold open={math} id="mo-math">
            <div className="mo-card mo-math" tabIndex={0} role="region" aria-label="The math">
              <table>
                <thead><tr><th>{row.name}</th><th>{day}</th><th>{statsSeason} season</th><th>Difference</th><th>Flagged at</th></tr></thead>
                <tbody>
                  <tr><td>Pitches</td><td>{row.nGame}</td><td>{row.nSeason.toLocaleString('en-US')}</td><td /><td>{MIN_GAME} or more</td></tr>
                  {[...STATS, { k: 'slot' as const, math: 'Arm angle, degrees' }].filter(s => row[s.k].game != null).map(s => <tr key={s.k}><td>{s.math}</td><td>{val(row[s.k].game)}</td><td>{val(row[s.k].season)}</td><td>{diff(row[s.k].delta)}</td><td>{FLAG[s.k].toFixed(1)}</td></tr>)}
                </tbody>
              </table>
              <p className="mo-sub" style={{ marginTop: 12 }}>Average of every {row.name.toLowerCase()} he threw on {day}, minus his season average. Positive side movement is toward his arm side. Source: Statcast pitch data.</p>
            </div>
          </Fold>
        )}
        <aside className="mo-card mo-also" aria-label="On your desk">
          <div>
            <h2 className="mo-h">{lead ? 'Also on your desk' : 'On your desk'}</h2>
            {short.length > 0 ? short.map(link) : <p className="mo-sub" style={{ padding: '0 12px' }}>Nothing new for this list.</p>}
          </div>
          <div className="back">
            <div className="row"><h2 className="mo-h">Back to where you were</h2>{recent.length > 0 && <button type="button" className="mo-clear" onClick={() => { clearLocalRecent(); setRecent(recentPages(jumpBack, [])) }}>Clear</button>}</div>
            {recent.length > 0 ? recent.map(r => { const [title, place] = r.label.split(' · '); return link({ key: r.href, title, sub: place ?? KIND[r.kind], href: r.href }) }) : <p className="mo-sub" style={{ padding: '0 12px 12px' }}>Pages you open show up here.</p>}
          </div>
        </aside>
      </div>

      <section className="mo-card" aria-label="Your players">
        <div className="mo-hd">
          <div><h2 className="mo-h">Your players</h2><p className="mo-sub">Tap a player for every percentile, his lab and his last game.</p></div>
          <Seg label="Filter players" value={role} items={[{ id: 'all', label: 'All' }, { id: 'hit', label: 'Hitters' }, { id: 'pit', label: 'Pitchers' }]} onChange={setRole} />
        </div>
        {list.length > 0 && <div className="mo-cols" aria-hidden="true"><span>Player</span><span>Last game</span><span>Recent results next to his season</span><span>MLB percentiles, low to high</span><span /></div>}
        {list.map(p => {
          const m = member.get(p.id), f = recentForm(trend.get(p.id)), level = p.level ?? 'MLB', on = open === p.id
          const club = MLB_TEAMS.find(t => t.id === p.teamId)?.short
          const where = level === 'MLB' ? club : LEVEL[level], pos = p.pos ? POS[p.pos] ?? p.pos : null
          return (
            <div key={p.id}>
              <button type="button" className="mo-r" aria-expanded={on} onClick={() => setOpen(on ? null : p.id)}>
                <span className="mo-nm"><Headshot id={p.id} name={p.name} size={38} /><span><b>{p.name}</b><span className="mo-sub">{[where, pos].filter(Boolean).join(', ')}</span></span></span>
                {p.lastGame ? <span><b className="mo-num" style={{ fontWeight: 700 }}>{p.lastGame.line}</b><br /><span className="mo-sub">{dateShort(p.lastGame.date)}{p.lastGame.opp ? ` against ${p.lastGame.opp}` : ''}</span></span> : <span className="mo-sub">No game on file for {statsSeason}.</span>}
                {f ? <span className="mo-res"><Spark f={f} /><span><b className="mo-num">{f.text.recent}</b> <span className="mo-sub">{f.metric}</span><br /><span className="mo-sub mo-num">{f.window}, {f.n} {f.unit}. Season {f.text.season}</span></span></span> : <span className="mo-sub">Not enough games to show a recent run.</span>}
                {m && m.pct.length > 0 ? <PctStrip m={m} isPro={isPro} /> : <span className="mo-sub">{level === 'MLB' ? 'No MLB percentiles on file.' : `No MLB percentiles. His ${statsSeason} games were in ${LEVEL[level]}.`}</span>}
                <Icon name="down" className="chev" />
              </button>
              <Fold open={on}>
                <div className="mo-det">
                  {m && m.pct.length > 0 && <div className="mo-bars">{m.pct.map(r => <div key={r.key}><span>{r.label}</span><i style={{ ['--w' as string]: `${r.pct}%`, ['--c' as string]: tone(r.pct) }} /><b>{r.pct}</b></div>)}</div>}
                  {m && m.ranks.length > 0 && <p className="mo-sub mo-num" style={{ marginTop: 12 }}>{m.ranks.map(r => `${r.label} ${r.value}, ${r.rank} of ${r.of}`).join(' · ')}</p>}
                  <div className="mo-acts">
                    <Link className="mo-btn mo-press" href={lab(p)}>{p.isPitcher ? 'Pitching' : 'Batting'} Lab</Link>
                    <Link className="mo-btn mo-press" href={playerPath(p.id, p.name)}>Player page</Link>
                    {p.lastGame?.slug && <Link className="mo-btn mo-press" href={`/mlb/${p.lastGame.slug}/postgame`}>Post-game report</Link>}
                    <button type="button" className="mo-btn mo-press" onClick={() => onView('gm')}>Compare</button>
                    <button type="button" className="mo-btn mo-press" onClick={() => onView('research')}>Write a note</button>
                  </div>
                </div>
              </Fold>
            </div>
          )
        })}
        {list.length === 0 && <div className="mo-none"><b>No players in this list</b>Choose who belongs here from Manage follows.</div>}
        {list.length > 0 && <p className="mo-src">Dashed line: season average. Recent results use regular-season games only and are small samples. Percentiles: {statsSeason} Statcast, higher is always better, middle mark is league average.</p>}
      </section>
    </div>
  )
}
