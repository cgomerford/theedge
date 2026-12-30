// src/components/me/v2/DashboardV2.tsx
//
// My x9Lab Command Dashboard: wide-screen flat-editorial nerve centre showing all
// followed teams, followed players, stats, SVG trend sparklines, MLB percentile
// comparisons, fired watch alerts, and things to notice.
// Zero pills, zero thick colored left-border stripes, Red Hat Display only, 360px mobile-safe.

import Link from 'next/link'
import { Headshot, TeamMark } from '@/components/home/Logo'
import { labPath, playerPath } from '@/lib/player-slug'
import type { Cockpit, SquadMember } from '@/lib/gm/cockpit'
import type { FollowedPlayer, FollowedTeam } from '@/lib/follows/me-data'
import type { FeedRow } from '@/lib/follows/feed'
import type { TeamTransaction } from '@/lib/team-transactions'
import type { JumpBackItem } from '@/lib/mlb-hub/types'
import { FREE_LIMITS } from '@/lib/follows/config'
import LastGameCards, { type FantasyLine } from './LastGameCards'
import type { LastGameShape } from '@/lib/follows/last-game-shape'
import SinceFeed, { type FeedItem } from './SinceFeed'
import { MeSidebar } from './MeSidebar'
import WhereYouLeftOff from './WhereYouLeftOff'
import { MLB_TEAMS } from '@/lib/teams'
import { teamLogoUrl } from '@/lib/mlb'
import type { RulesDigest } from '@/lib/watch-rules'
import type { TrendData } from '@/lib/follows/trend-data'
import type { RegressionWatchData } from '@/lib/regression-watch'
import {
  InteractiveRollingWidget,
  InteractiveRosterDesk,
  ProcessMoversWidget,
  QuickAskBar,
} from './MeCommandWidgets'
import { C, SANS, dateShort } from '../ui'
import { ordinal, plural } from '@/lib/formatters'

export type MeWatchAlert = {
  id: string
  playerId: number
  /** v3 evidence packet inputs (optional so v2 ignores them) */
  signal?: string
  pitchType?: string | null
  baseline?: number | null
  recent?: number | null
  nRecent?: number | null
  who: string
  tone: 'good' | 'warn' | 'info'
  title: string
  detail: string
  date: string
  href: string
}

const D = {
  shell: '#FAF8F3',
  panel: '#FFFFFF',
  line: '#ECE8E0',
  lineStrong: '#DDD7CC',
  soft: '#FAF8F3',
  text: '#1A1A1A',
  body: '#4A433A',
  mute: '#8A8275',
  faint: '#A89E8C',
  up: '#137959',
  down: '#0D3B66',
  navy: '#0D3B66',
}

const hash = (t: string) => {
  let h = 5381
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0
  return h.toString(36)
}
const NUMS = { fontVariantNumeric: 'tabular-nums' as const, fontFamily: SANS }

const METRIC_LABEL: Record<string, string> = {
  ops: 'OPS',
  avg: 'AVG',
  slg: 'SLG',
  obp: 'OBP',
  era: 'ERA',
  whip: 'WHIP',
}
const fmtMetric = (m: string, v: number) => (m === 'era' ? v.toFixed(2) : v.toFixed(3).replace(/^0/, ''))
const barCol = (p: number) => (p >= 70 ? C.orange : p <= 35 ? D.navy : '#7E766B')

function Sparkline({ points, up }: { points: number[]; up: boolean }) {
  if (points.length < 2) return null
  const w = 88
  const h = 28
  const pad = 3
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const coords = points.map((v, i) => {
    const x = pad + (i / (points.length - 1)) * (w - pad * 2)
    const y = h - pad - ((v - min) / span) * (h - pad * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const lastCoord = coords[coords.length - 1].split(',')
  const stroke = up ? D.up : D.down
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
      <polyline fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={coords.join(' ')} />
      <circle cx={lastCoord[0]} cy={lastCoord[1]} r="2.6" fill={stroke} />
    </svg>
  )
}

function Panel({
  id,
  title,
  sub,
  action,
  children,
  style,
}: {
  id?: string
  title: string
  sub?: string
  action?: React.ReactNode
  children: React.ReactNode
  style?: React.CSSProperties
}) {
  return (
    <section id={id} className="x2-panel" aria-label={title} style={{ scrollMarginTop: 84, ...style }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900, letterSpacing: '-0.015em', color: D.text, fontFamily: SANS }}>{title}</h2>
          {sub && <span style={{ fontSize: 12.5, color: D.mute }}>{sub}</span>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

const Soon = ({ children }: { children: React.ReactNode }) => (
  <p style={{ margin: 0, fontSize: 13.5, color: D.mute, lineHeight: 1.55 }}>{children}</p>
)
const Foot = ({ children }: { children: React.ReactNode }) => (
  <p style={{ margin: '12px 0 0', fontSize: 11.5, color: D.faint, lineHeight: 1.45 }}>{children}</p>
)

function FollowTile({ m, p }: { m: SquadMember; p: FollowedPlayer | undefined }) {
  const top = m.pct.slice(0, 3)
  return (
    <article style={{ background: D.panel, border: `1px solid ${D.line}`, borderRadius: 8, padding: 16, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Link href={playerPath(m.id, m.name)} style={{ display: 'flex', alignItems: 'center', gap: 11, color: 'inherit', textDecoration: 'none', minWidth: 0 }}>
          <Headshot id={m.id} name={m.name} size={44} />
          <span style={{ minWidth: 0 }}>
            <b style={{ display: 'block', fontSize: 16, fontWeight: 900, color: D.text, lineHeight: 1.15 }}>{m.name}</b>
            <span style={{ fontSize: 12, color: D.mute }}>{[m.team, m.pos].filter(Boolean).join(' · ') || 'Team pending'}</span>
          </span>
        </Link>
        {m.signal && (
          <span style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.06em', textTransform: 'uppercase', color: m.signal.signal === 'heating' ? D.up : D.down }}>
            {m.signal.signal === 'heating' ? 'Heating' : 'Cooling'}
          </span>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 6, margin: '12px 0' }}>
        {m.tiles.length === 0 ? (
          <span style={{ gridColumn: '1 / -1', fontSize: 13, color: D.mute }}>Season line pending.</span>
        ) : (
          m.tiles.map((t, i) => (
            <div key={i} style={{ background: D.soft, border: `1px solid ${D.line}`, borderRadius: 6, padding: '7px 4px', textAlign: 'center' }}>
              <div style={{ fontSize: t.v.length > 5 ? 13 : 16, fontWeight: 900, color: D.text, ...NUMS }}>{t.v}</div>
              <div style={{ fontSize: 10, fontWeight: 700, color: D.mute, marginTop: 1 }}>{t.l}</div>
            </div>
          ))
        )}
      </div>

      {top.map(r => (
        <div key={r.key} style={{ display: 'grid', gridTemplateColumns: '94px minmax(0,1fr) 30px', gap: 8, alignItems: 'center', padding: '4px 0', fontSize: 12 }}>
          <span style={{ color: D.mute, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.label}</span>
          <span style={{ position: 'relative', height: 8, borderRadius: 3, background: '#EDE9E0', overflow: 'hidden' }}>
            <span aria-hidden style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: '#A89E8C' }} />
            <span style={{ display: 'block', height: '100%', width: `${r.pct}%`, background: barCol(r.pct), borderRadius: 3 }} />
          </span>
          <b style={{ textAlign: 'right', color: D.text, ...NUMS }}>{r.pct}</b>
        </div>
      ))}
      {top.length === 0 && (
        <div style={{ fontSize: 12, color: D.mute }}>Percentiles appear once minimum plate appearances or batters faced are met.</div>
      )}

      {m.lastGame && <div style={{ fontSize: 12, color: D.body, marginTop: 10, paddingTop: 8, borderTop: `1px solid ${D.line}`, lineHeight: 1.4 }}>{m.lastGame}</div>}
      {p && p.change.n > 0 && p.change.rows && (
        <div style={{ fontSize: 11.5, color: D.mute, marginTop: 6, ...NUMS }}>
          {p.change.rows.map(r => (
            <span key={r.label} style={{ marginRight: 10 }}>
              {r.label} <b style={{ color: D.text }}>{r.last30}</b> vs {r.season}
            </span>
          ))}
        </div>
      )}
    </article>
  )
}

export default function DashboardV2({
  cockpit,
  players,
  teams,
  moves,
  feed,
  isPro,
  inSeason,
  statsSeason,
  nextLine,
  teamLine,
  name,
  initials,
  pickHref,
  emptyNode,
  around,
  shapes,
  lockedRows,
  fantasyLines,
  followingPitchers,
  rules,
  jumpBack = [],
  watchAlerts = [],
  cutoffDate = '',
  playerTrends = [],
  regressionWatch = null,
  v3Top = null,
  v3Schedule = null,
  savedNode = null,
  v3Alerts = null,
  v3Rules = null,
}: {
  /** /me?v=3 Section 2: the triage inbox + canvas replace the two alert columns. */
  v3Alerts?: React.ReactNode
  /** /me?v=3 Section 2: the rules rail with overlap guardrails replaces the rules digest. */
  v3Rules?: React.ReactNode
  /** /me?v=3 Nerve Center: replaces the header, KPI strip, Ask bar and jump-back bar. */
  v3Top?: React.ReactNode
  /** /me?v=3: replaces the rail's "On the schedule" card with the seasonal one. */
  v3Schedule?: React.ReactNode
  savedNode?: React.ReactNode
  rules?: RulesDigest | null
  jumpBack?: JumpBackItem[]
  watchAlerts?: MeWatchAlert[]
  cutoffDate?: string
  playerTrends?: TrendData[]
  regressionWatch?: RegressionWatchData | null
  cockpit: Cockpit
  players: FollowedPlayer[]
  teams: FollowedTeam[]
  moves: TeamTransaction[][]
  feed: FeedRow[]
  isPro: boolean
  inSeason: boolean
  statsSeason: number
  nextLine: string | null
  teamLine: string | null
  name: string
  initials: string
  pickHref: string | null
  emptyNode: React.ReactNode
  around: TeamTransaction[]
  shapes: LastGameShape[]
  lockedRows: Record<number, number>
  fantasyLines: FantasyLine[]
  followingPitchers: number
}) {
  const cutoff = cutoffDate
  const tile = (txt: string, bg: string, fg = C.ink) => (
    <span style={{ width: 42, height: 42, borderRadius: 6, background: bg, color: fg, fontWeight: 800, fontSize: 14, display: 'grid', placeItems: 'center' }}>{txt}</span>
  )
  const abbr = (w: string) => w.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase()
  const playerAvatar = (id: number, nm: string) => <Headshot id={id} name={nm} size={42} />
  const logo = (id: number, size = 38) => (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img src={teamLogoUrl(id)} alt="" width={size} height={size} style={{ objectFit: 'contain', display: 'block', margin: '2px auto' }} />
  )
  const teamAvatar = (t: FollowedTeam) => logo(t.id)
  const flagTag = (id: string) => (id.startsWith('sig-') ? 'Form signal' : id.startsWith('luck-') ? 'Results vs contact' : 'Roster move')

  const feedItems: FeedItem[] = [
    ...watchAlerts.map(a => {
      const pl = players.find(x => x.id === a.playerId)
      return {
        id: a.id,
        kind: 'player' as const,
        tone: a.tone,
        tag: 'Watch rule',
        who: a.who,
        title: a.title,
        detail: a.detail,
        date: a.date,
        href: a.href,
        avatar: pl ? playerAvatar(pl.id, pl.name) : tile(abbr(a.who), C.soft),
      }
    }),
    ...cockpit.flags.map(f => {
      const pl = players.find(x => x.id === f.playerId) ?? players.find(x => x.name === f.player)
      return {
        id: f.id,
        kind: 'player' as const,
        tone: f.tone,
        tag: flagTag(f.id),
        who: f.player,
        title: f.title,
        detail: f.detail,
        date: f.date,
        href: pl ? playerPath(pl.id, pl.name) : null,
        avatar: pl ? playerAvatar(pl.id, pl.name) : tile(abbr(f.player), C.soft),
      }
    }),
    ...feed
      .filter(r => !cockpit.flags.some(x => x.id === `tx-${r.date}-${r.who}`))
      .map(r => {
        const t = r.kind === 'team' ? teams.find(x => (MLB_TEAMS.find(m => m.id === x.id)?.short ?? x.name) === r.who) : undefined
        const pl = r.kind === 'player' ? players.find(x => x.name === r.who) : undefined
        return {
          id: `feed-${r.date}-${r.who}-${hash(r.text)}`,
          kind: r.kind,
          tone: 'info' as const,
          tag: 'Roster move',
          who: r.who,
          title: r.text,
          detail: r.kind === 'team' ? `${r.who} · MLB transactions` : 'MLB transactions',
          date: r.date,
          href: pl ? playerPath(pl.id, pl.name) : t ? `/mlb/teams/${t.slug}` : null,
          avatar: t ? teamAvatar(t) : pl ? playerAvatar(pl.id, pl.name) : tile(abbr(r.who), C.soft),
        }
      }),
    ...players
      .filter(p => p.lastGame && p.lastGame.date >= cutoff)
      .map(p => ({
        id: `lg-${p.id}-${p.lastGame!.date}`,
        kind: 'player' as const,
        tone: 'good' as const,
        tag: 'Last game',
        who: p.name,
        title: `${p.name}: ${p.lastGame!.line}`,
        detail: `${p.lastGame!.kind} · ${dateShort(p.lastGame!.date)}`,
        date: p.lastGame!.date,
        href: playerPath(p.id, p.name),
        avatar: playerAvatar(p.id, p.name),
      })),
    ...teams
      .filter(t => t.last && t.last.final && t.last.result && t.last.date >= cutoff)
      .map(t => ({
        id: `tg-${t.id}-${t.last!.date}`,
        kind: 'team' as const,
        tone: 'good' as const,
        tag: 'Last result',
        who: t.name,
        title: `${t.name}: ${t.last!.result}`,
        detail: `${dateShort(t.last!.date)}${t.record ? ` · ${t.record}` : ''}`,
        date: t.last!.date,
        href: `/mlb/${t.last!.slug}`,
        avatar: teamAvatar(t),
      })),
  ].sort((x, y) => (y.date ?? '').localeCompare(x.date ?? ''))

  type NoteRow = { id: string; tag: string; tone: 'good' | 'warn' | 'info'; title: string; detail: string; href: string }
  const noteItems: NoteRow[] = [
    ...watchAlerts.slice(0, 5).map(a => ({
      id: a.id,
      tag: 'Watch rule',
      tone: a.tone,
      title: a.title,
      detail: a.detail,
      href: a.href,
    })),
    ...cockpit.flags
      .filter(f => f.id.startsWith('luck-') || f.id.startsWith('sig-'))
      .map(f => {
        const pl = players.find(x => x.id === f.playerId) ?? players.find(x => x.name === f.player)
        return {
          id: f.id,
          tag: f.id.startsWith('luck-') ? 'Results vs contact' : 'Form swing',
          tone: f.tone,
          title: f.title,
          detail: f.detail,
          href: pl ? playerPath(pl.id, pl.name) : '/me',
        }
      }),
    ...(isPro
      ? shapes
          .filter(s => s.rows.some(r => !r.thin && (r.velo.flagged || r.ivb.flagged || r.hb.flagged || r.slot.flagged || r.usage.flagged)))
          .map(s => {
            const moved = s.rows.filter(r => !r.thin && (r.velo.flagged || r.ivb.flagged || r.hb.flagged || r.slot.flagged || r.usage.flagged))
            return {
              id: `shape-note-${s.pitcherId}-${s.gameDate}`,
              tag: 'Pitch shape',
              tone: 'warn' as const,
              title: `${s.name}: ${moved.map(r => r.name).join(', ')} moved past season avg line`,
              detail: `${dateShort(s.gameDate)} · ${plural(s.pitches, 'pitch', 'pitches')} thrown in the outing.`,
              href: `${labPath('pitching', s.pitcherId, s.name)}/shape`,
            }
          })
      : []),
  ].slice(0, 10)

  const trendingMembers = cockpit.members.filter(m => m.signal != null)
  const games = [
    ...players.filter(p => p.next).map(p => ({ k: `p${p.id}`, who: p.name, g: p.next! })),
    ...teams.filter(t => t.next).map(t => ({ k: `t${t.id}`, who: t.name, g: t.next! })),
  ]
    .sort((a, b) => a.g.date.localeCompare(b.g.date))
    .slice(0, 6)

  const totalMembers = Math.max(1, cockpit.members.length)
  const heatingPct = Math.round((cockpit.gauges.heating / totalMembers) * 100)
  const coolingPct = Math.round((cockpit.gauges.cooling / totalMembers) * 100)
  const playerCapPct = isPro ? 100 : Math.min(100, Math.round((players.length / FREE_LIMITS.player) * 100))

  // Roster headline percentile comparison rows for SVG visual chart
  const ratedRoster = cockpit.members
    .filter(m => m.pct.length > 0)
    .map(m => ({
      id: m.id,
      name: m.name,
      team: m.team ?? '',
      label: m.pct[0].label,
      pct: m.pct[0].pct,
    }))
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 8)

  return (
    <div className="x2">
      <style>{`
.x2{display:grid;grid-template-columns:210px minmax(0,1fr) 310px;gap:20px;align-items:start;color:${D.text};font-family:${SANS}}
.x2-panel{background:${D.panel};border:1px solid ${D.line};border-radius:10px;padding:18px 20px;min-width:0}
.x2-side{position:sticky;top:78px;display:grid;gap:4px}
.x2-side a.nav{display:flex;align-items:center;gap:10px;padding:9px 11px;border-radius:6px;border:1px solid transparent;font-size:13.5px;font-weight:700;color:${D.mute};text-decoration:none}
.x2-side a.nav:hover{background:#fff;color:${D.text}}
.x2-side a.nav.nav-on{background:#fff;border-color:${D.line};color:${D.text};font-weight:800}
.x2-main{display:grid;gap:18px;min-width:0}
.x2-top{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid ${D.line}}
.x2-tabs{display:flex;flex-wrap:wrap;gap:18px;border-bottom:1px solid ${D.line}}
.x2-tabs a{padding:8px 2px;margin-bottom:-1px;border-bottom:2px solid transparent;font-size:13px;font-weight:800;color:${D.mute};text-decoration:none;white-space:nowrap}
.x2-tabs a:first-child{border-bottom-color:${C.orange};color:${D.text}}
.x2-tabs a:hover{color:${D.text}}
.x2-kpi-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.x2-kpi-card{background:#fff;border:1px solid ${D.line};border-radius:10px;padding:14px 16px;text-decoration:none;color:${D.text};display:flex;flex-direction:column;justify-content:space-between;gap:8px;min-width:0}
.x2-kpi-card:hover{border-color:${D.lineStrong}}
.x2-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
.x2-trend-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.x2-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.x2-team-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:14px}
.x2-rail{display:grid;gap:16px;min-width:0}
html{scroll-behavior:smooth}
@media (max-width:1420px){.x2{grid-template-columns:204px minmax(0,1fr)}.x2-rail{grid-column:1 / -1;grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:1040px){.x2-two{grid-template-columns:minmax(0,1fr)}}
@media (max-width:1000px){.x2{grid-template-columns:minmax(0,1fr)}.x2-side{position:static;display:flex;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;gap:6px;padding-right:24px}.x2-side .x2-brand,.x2-side .sidecard{display:none!important}.x2-side a.nav{white-space:nowrap;border:1px solid ${D.line};background:#fff;min-height:44px}.x2-rail{grid-template-columns:minmax(0,1fr)}}
@media (max-width:760px){.x2-kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.x2-trend-grid,.x2-cards{grid-template-columns:minmax(0,1fr)}}
`}</style>

      <MeSidebar active="overview" isPro={isPro} />

      <div className="x2-main">
        {v3Top ?? (<>
        {/* Command Header */}
        <header className="x2-top">
          <div>
            <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: '.12em', color: C.orange, textTransform: 'uppercase' }}>
              {inSeason ? 'My x9Lab · Live Command Desk' : `My x9Lab · ${statsSeason} Offseason Desk`}
            </div>
            <h1 style={{ margin: '4px 0 0', fontSize: 'clamp(26px, 3.2vw, 36px)', fontWeight: 900, letterSpacing: '-0.025em', lineHeight: 1.08, color: D.text }}>
              Your Teams, Players &amp; Signals
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {!isPro && (
              <Link
                href="/pricing"
                style={{
                  minHeight: 40,
                  padding: '0 14px',
                  borderRadius: 6,
                  background: C.orange,
                  color: '#FFFFFF',
                  textDecoration: 'none',
                  fontSize: 13,
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                Upgrade to Pro →
              </Link>
            )}
            {pickHref && (
              <Link
                href={pickHref}
                style={{
                  minHeight: 40,
                  padding: '0 14px',
                  borderRadius: 6,
                  border: `1px solid ${D.lineStrong}`,
                  background: '#FFFFFF',
                  color: D.text,
                  textDecoration: 'none',
                  fontSize: 13,
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                Manage follows
              </Link>
            )}
            <Link
              href="/me/settings"
              style={{
                minHeight: 40,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                border: `1px solid ${D.line}`,
                borderRadius: 6,
                padding: '0 12px 0 6px',
                background: '#FFFFFF',
                textDecoration: 'none',
                color: D.text,
              }}
            >
              <span style={{ width: 28, height: 28, borderRadius: 4, background: D.soft, color: C.ink, fontWeight: 900, fontSize: 11.5, display: 'grid', placeItems: 'center' }}>{initials}</span>
              <span style={{ fontSize: 13, fontWeight: 800 }}>{name}</span>
            </Link>
          </div>
        </header>
        </>)}

        {/* Editorial Underline Jump Navigation (Zero Pills) */}
        {!emptyNode && (
          <nav className="x2-tabs" aria-label="Dashboard sections">
            <a href="#alerts">Alerts &amp; Signals ({noteItems.length})</a>
            <a href="#teams">Followed Teams ({teams.length})</a>
            <a href="#players">Followed Players ({players.length})</a>
            <a href="#trends">Form Trends ({trendingMembers.length})</a>
            <a href="#lastgame">Last Game Shape</a>
          </nav>
        )}

        {!v3Top && (<>
        {/* 4-Card Visual KPI Metric Strip */}
        {!emptyNode && (
          <section className="x2-kpi-grid" aria-label="Dashboard KPIs">
            <a href="#players" className="x2-kpi-card">
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.09em', textTransform: 'uppercase', color: D.mute }}>Followed Roster</div>
                <div style={{ fontSize: 26, fontWeight: 900, lineHeight: 1.1, marginTop: 4, ...NUMS }}>
                  {players.length}P · {teams.length}C
                </div>
              </div>
              <div>
                <div style={{ height: 6, background: '#EDE9E0', borderRadius: 3, overflow: 'hidden', marginBottom: 4 }}>
                  <div style={{ width: `${playerCapPct}%`, height: '100%', background: C.orange }} />
                </div>
                <div style={{ fontSize: 11.5, color: D.mute }}>
                  {isPro ? 'Pro unlimited follows' : `Free cap: ${players.length}/${FREE_LIMITS.player} players · ${teams.length}/${FREE_LIMITS.team} clubs`}
                </div>
              </div>
            </a>

            <a href="#trends" className="x2-kpi-card">
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.09em', textTransform: 'uppercase', color: D.mute }}>Form Pulse</div>
                <div style={{ fontSize: 26, fontWeight: 900, lineHeight: 1.1, marginTop: 4, ...NUMS }}>
                  <span style={{ color: D.up }}>{cockpit.gauges.heating}↑</span>
                  {' · '}
                  <span style={{ color: D.down }}>{cockpit.gauges.cooling}↓</span>
                </div>
              </div>
              <div>
                <div style={{ display: 'flex', height: 6, background: '#EDE9E0', borderRadius: 3, overflow: 'hidden', gap: 1, marginBottom: 4 }}>
                  {heatingPct > 0 && <span style={{ width: `${heatingPct}%`, background: D.up }} />}
                  {coolingPct > 0 && <span style={{ width: `${coolingPct}%`, background: D.down }} />}
                </div>
                <div style={{ fontSize: 11.5, color: D.mute }}>
                  {cockpit.gauges.heating} heating · {cockpit.gauges.cooling} cooling
                </div>
              </div>
            </a>

            <a href="#alerts" className="x2-kpi-card">
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.09em', textTransform: 'uppercase', color: D.mute }}>Alerts &amp; Signals</div>
                <div style={{ fontSize: 26, fontWeight: 900, lineHeight: 1.1, marginTop: 4, color: noteItems.length > 0 ? C.orange : D.text, ...NUMS }}>
                  {noteItems.length}
                </div>
              </div>
              <div style={{ fontSize: 11.5, color: D.mute }}>
                {watchAlerts.length} watch rules fired (14d) · {cockpit.flags.length} stat flags
              </div>
            </a>

            <Link href="/me/compare" className="x2-kpi-card">
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.09em', textTransform: 'uppercase', color: D.mute }}>Avg MLB Percentile</div>
                <div style={{ fontSize: 26, fontWeight: 900, lineHeight: 1.1, marginTop: 4, ...NUMS }}>
                  {cockpit.gauges.rating != null ? ordinal(cockpit.gauges.rating) : '—'}
                </div>
              </div>
              <div>
                <div style={{ position: 'relative', height: 6, background: '#EDE9E0', borderRadius: 3, overflow: 'hidden', marginBottom: 4 }}>
                  <span aria-hidden style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: '#8A8275' }} />
                  {cockpit.gauges.rating != null && (
                    <div style={{ width: `${cockpit.gauges.rating}%`, height: '100%', background: barCol(cockpit.gauges.rating) }} />
                  )}
                </div>
                <div style={{ fontSize: 11.5, color: D.mute }}>
                  Across {cockpit.gauges.rated} qualified follows · Compare →
                </div>
              </div>
            </Link>
          </section>
        )}

        {/* Quick Statcast Ask Launcher */}
        <QuickAskBar />

        <WhereYouLeftOff serverItems={jumpBack} variant="bar" />
        </>)}

        {emptyNode ? (
          emptyNode
        ) : (
          <>
            {/* 0. INTERACTIVE ROLLING CURVE (Followed Players) */}
            <InteractiveRollingWidget trends={playerTrends} />

            {/* 1. ALERTS, THINGS TO NOTICE & LIVE FEED */}
            {v3Alerts ? <div id="alerts" className="x2-two" style={{ scrollMarginTop: 84 }}>{v3Alerts}</div> : (
            <div id="alerts" className="x2-two" style={{ scrollMarginTop: 84 }}>
              <Panel
                title="Things you should notice"
                sub="fired watch rules, contact gaps & shape moves"
                action={
                  <Link href="/me/rules" style={{ fontSize: 12.5, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>
                    Manage rules →
                  </Link>
                }
              >
                {noteItems.length === 0 ? (
                  <Soon>No form swings, contact-quality gaps, or pitch-shape shifts flagged across your follows right now.</Soon>
                ) : (
                  <div>
                    {noteItems.map(n => (
                      <Link
                        key={n.id}
                        href={n.href}
                        style={{
                          display: 'block',
                          padding: '10px 0',
                          borderTop: `1px solid ${D.line}`,
                          textDecoration: 'none',
                          color: D.text,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: '.09em', textTransform: 'uppercase', color: n.tone === 'good' ? D.up : n.tone === 'warn' ? C.orange : D.navy }}>
                            {n.tag}
                          </span>
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: D.text, marginTop: 2, lineHeight: 1.3 }}>{n.title}</div>
                        <div style={{ fontSize: 12.5, color: D.mute, marginTop: 2, lineHeight: 1.42 }}>{n.detail}</div>
                      </Link>
                    ))}
                  </div>
                )}
              </Panel>

              <SinceFeed items={feedItems} />
            </div>
            )}

            {/* 2. FOLLOWED TEAMS COMMAND DECK */}
            <Panel
              id="teams"
              title="Followed teams"
              sub={`${teams.length} ${teams.length === 1 ? 'club' : 'clubs'} · next game & 30-day roster moves`}
              action={
                pickHref ? (
                  <Link href={pickHref} style={{ fontSize: 12.5, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>
                    Follow more clubs →
                  </Link>
                ) : undefined
              }
            >
              {teams.length === 0 ? (
                <Soon>No clubs followed yet. Follow any MLB team from its club page to track its schedule, game previews, and roster transactions here.</Soon>
              ) : (
                <div className="x2-team-grid">
                  {teams.map((t, i) => {
                    const meta = MLB_TEAMS.find(x => x.id === t.id)
                    return (
                      <article
                        key={t.slug}
                        style={{
                          background: D.soft,
                          border: `1px solid ${D.line}`,
                          borderRadius: 8,
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        <div style={{ height: 3, background: meta?.primary_color ?? C.orange }} aria-hidden="true" />
                        <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <Link href={`/mlb/teams/${t.slug}`} style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 900, fontSize: 16, color: D.text, textDecoration: 'none' }}>
                              <TeamMark id={t.id} abbr={t.abbrev} size={28} />
                              <span>{t.name}</span>
                            </Link>
                            <b style={{ fontSize: 17, color: D.text, ...NUMS }}>{t.record ?? 'pending'}</b>
                          </div>

                          {t.next && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 8, borderTop: `1px solid ${D.line}`, fontSize: 12.5 }}>
                              <span style={{ color: D.body, fontWeight: 700 }}>
                                Next: {dateShort(t.next.date)} {t.next.label}
                              </span>
                              <span style={{ display: 'inline-flex', gap: 10, fontWeight: 800 }}>
                                <Link href={`/mlb/${t.next.slug}/game-preview`} style={{ color: C.orange, textDecoration: 'none' }}>
                                  Game Preview →
                                </Link>
                                <Link href={`/mlb/${t.next.slug}/scout-report`} style={{ color: D.navy, textDecoration: 'none' }}>
                                  Scout Report →
                                </Link>
                              </span>
                            </div>
                          )}

                          <div style={{ display: 'grid', gap: 2 }}>
                            {(moves[i] ?? []).slice(0, 3).map(mv => (
                              <div key={mv.transaction_id} style={{ display: 'grid', gridTemplateColumns: '48px minmax(0,1fr)', gap: 8, padding: '6px 0', borderTop: `1px solid ${D.line}`, fontSize: 12, color: D.mute, lineHeight: 1.4 }}>
                                <span style={NUMS}>{dateShort(mv.transaction_date)}</span>
                                <span style={{ color: D.text }}>{mv.description}</span>
                              </div>
                            ))}
                            {(moves[i] ?? []).length === 0 && (
                              <div style={{ fontSize: 12, color: D.mute, paddingTop: 4 }}>No roster moves in the last 30 days.</div>
                            )}
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </Panel>

            {/* 3. FOLLOWED PLAYERS — VISUAL PERCENTILE COMPARISON + ROSTER TABLE + TILES */}
            <Panel
              id="players"
              title="Followed players"
              sub={`${players.length} tracked · MLB percentiles, recent form & labs`}
              action={
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                  <Link href="/me/compare" style={{ fontSize: 12.5, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>
                    Compare follows →
                  </Link>
                  <Link href="/me/graphs" style={{ fontSize: 12.5, fontWeight: 800, color: D.navy, textDecoration: 'none' }}>
                    League &amp; graphs →
                  </Link>
                </div>
              }
            >
              {players.length === 0 ? (
                <Soon>Follow any hitter or pitcher from their player page or Game Preview to see their percentiles, trends, and alerts here.</Soon>
              ) : (
                <div style={{ display: 'grid', gap: 18 }}>
                  {/* Visual Roster Percentile Comparison Bar Chart */}
                  {ratedRoster.length > 0 && (
                    <div style={{ background: D.soft, border: `1px solid ${D.line}`, borderRadius: 8, padding: '14px 16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, flexWrap: 'wrap', gap: 6 }}>
                        <span style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.09em', textTransform: 'uppercase', color: D.mute }}>
                          Followed Roster Benchmark · Top MLB Percentile (50th = League Avg)
                        </span>
                        <span style={{ fontSize: 11, color: D.mute }}>0 to 99 scale</span>
                      </div>
                      <div style={{ display: 'grid', gap: 8 }}>
                        {ratedRoster.map(r => (
                          <Link
                            key={r.id}
                            href={playerPath(r.id, r.name)}
                            style={{ display: 'grid', gridTemplateColumns: '150px minmax(0,1fr) 110px', alignItems: 'center', gap: 10, fontSize: 12.5, textDecoration: 'none', color: D.text }}
                          >
                            <span style={{ fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {r.name} {r.team ? <span style={{ color: D.mute, fontWeight: 600 }}>({r.team})</span> : null}
                            </span>
                            <div style={{ position: 'relative', height: 10, background: '#E5DFD3', borderRadius: 3, overflow: 'hidden' }}>
                              <div aria-hidden style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1.5, background: '#6E665C', zIndex: 2 }} />
                              <div style={{ width: `${Math.max(4, r.pct)}%`, height: '100%', background: barCol(r.pct), borderRadius: 3 }} />
                            </div>
                            <span style={{ textAlign: 'right', fontWeight: 800, color: r.pct >= 70 ? C.orange : r.pct <= 35 ? D.navy : D.text, whiteSpace: 'nowrap', ...NUMS }}>
                              {ordinal(r.pct)} <span style={{ color: D.mute, fontWeight: 600, fontSize: 11 }}>{r.label}</span>
                            </span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Filterable Roster Table with Personal Scouting Notes */}
                  <InteractiveRosterDesk
                    members={cockpit.members}
                    pitcherIds={players.filter(p => p.isPitcher).map(p => p.id)}
                  />

                  {/* Detailed Player Cards Grid */}
                  <div className="x2-cards">
                    {cockpit.members.map(m => (
                      <FollowTile key={m.id} m={m} p={players.find(p => p.id === m.id)} />
                    ))}
                  </div>
                </div>
              )}
            </Panel>

            {/* 4. FORM TRENDS & SPARKLINES */}
            <Panel
              id="trends"
              title="Player form trends"
              sub="active heating & cooling curves"
              action={
                <Link href="/me/trends" style={{ fontSize: 12.5, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>
                  Open Trend explorer →
                </Link>
              }
            >
              {trendingMembers.length > 0 ? (
                <div className="x2-trend-grid">
                  {trendingMembers.map(m => {
                    const s = m.signal!
                    const up = s.signal === 'heating'
                    const metric = METRIC_LABEL[s.metric] ?? s.metric.toUpperCase()
                    return (
                      <Link
                        key={m.id}
                        href={isPro ? `/me/trends?p=${m.id}` : playerPath(m.id, m.name)}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 14px', background: D.soft, border: `1px solid ${D.line}`, borderRadius: 8, textDecoration: 'none', color: D.text }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <Headshot id={m.id} name={m.name} size={38} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <b style={{ fontSize: 14, color: D.text }}>{m.name}</b>
                              <span style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: '0.06em', textTransform: 'uppercase', color: up ? D.up : D.down }}>
                                {up ? 'Heating' : 'Cooling'}
                              </span>
                            </div>
                            <div style={{ fontSize: 12.5, color: D.mute, marginTop: 2, ...NUMS }}>
                              {metric} <b style={{ color: D.text }}>{fmtMetric(s.metric, s.current)}</b>
                              {' · '}
                              {up ? '+' : '−'}
                              {fmtMetric(s.metric, s.magnitude)}
                              {s.games ? ` (${s.games}G)` : ''}
                            </div>
                          </div>
                        </div>
                        <Sparkline points={s.trend} up={up} />
                      </Link>
                    )
                  })}
                </div>
              ) : (
                <Soon>
                  No followed players have an active heating or cooling swing on file yet.{' '}
                  <Link href="/me/trends" style={{ color: C.orange, fontWeight: 800, textDecoration: 'none' }}>Open Trend explorer →</Link>
                </Soon>
              )}
            </Panel>

            {/* 5. LAST GAME VS SEASON SHAPE */}
            <Panel id="lastgame" title="Last game vs season" sub="pitch shape, velocity & movement per followed pitcher">
              <LastGameCards shapes={shapes} locked={lockedRows} fantasy={fantasyLines} isPro={isPro} following={followingPitchers} />
            </Panel>

            {/* 6. MLB PROCESS VS RESULTS DISLOCATION BOARD */}
            <ProcessMoversWidget data={regressionWatch} />
          </>
        )}
      </div>

      {/* Right Rail: Profile, Watch Rules, Upcoming Schedule, Around the League */}
      <aside className="x2-rail" aria-label="Profile, rules, schedule and the league">
        <div className="x2-panel" style={{ textAlign: 'center' }}>
          <span style={{ width: 58, height: 58, borderRadius: 8, background: D.soft, border: `1px solid ${D.line}`, color: C.ink, fontWeight: 900, fontSize: 20, display: 'grid', placeItems: 'center', margin: '2px auto 10px' }}>
            {initials}
          </span>
          <div style={{ fontSize: 17, fontWeight: 900 }}>{name}</div>
          <div style={{ fontSize: 12.5, color: D.mute, marginTop: 2 }}>
            {isPro ? 'Pro member' : 'Free plan'} · {plural(players.length, 'player')} · {plural(teams.length, 'club')}
          </div>
          {!isPro && (
            <Link
              href="/pricing"
              style={{
                display: 'block',
                marginTop: 12,
                padding: '9px 0',
                borderRadius: 6,
                background: C.orange,
                color: '#FFFFFF',
                fontSize: 12.5,
                fontWeight: 800,
                textDecoration: 'none',
              }}
            >
              Upgrade to Pro →
            </Link>
          )}
        </div>

        {v3Rules ?? (rules && (
          <Panel title="Watchlist rules" sub={rules.count > 0 ? `${rules.count} active${rules.email && rules.email !== 'off' ? ` · email ${rules.email}` : ''}` : undefined}>
            {rules.count === 0 ? (
              <Soon>No rules yet. Set a rule to get alerted when velocity dips, a pitch moves past its avg line, or a roster move hits.</Soon>
            ) : (
              <ul style={{ margin: 0, paddingLeft: 18, listStyle: 'disc', display: 'grid', gap: 6, fontSize: 13, lineHeight: 1.4 }}>
                {rules.items.slice(0, 5).map(t => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            )}
            {rules.count > 5 && <Foot>and {rules.count - 5} more</Foot>}
            <Link href="/me/rules" style={{ display: 'block', marginTop: 12, textAlign: 'center', padding: '9px 0', border: `1px solid ${D.lineStrong}`, borderRadius: 6, fontSize: 13, fontWeight: 800, color: D.text, textDecoration: 'none' }}>
              {rules.count > 0 ? 'Edit rules →' : 'Set a rule →'}
            </Link>
          </Panel>
        ))}

        {savedNode}

        {v3Schedule ?? (
        <Panel title="On the schedule" sub={inSeason ? teamLine ?? undefined : 'returns with Opening Day'}>
          {games.length === 0 ? (
            <Soon>{inSeason ? 'No upcoming games on file for your follows.' : 'Offseason: no games to show. Roster moves are listed below.'}</Soon>
          ) : (
            games.map(x => {
              const [dd, mm] = dateShort(x.g.date).split(' ')
              return (
                <Link
                  key={x.k}
                  href={`/mlb/${x.g.slug}/game-preview`}
                  style={{ display: 'grid', gridTemplateColumns: '48px minmax(0,1fr)', gap: 12, alignItems: 'center', padding: '9px 0', borderTop: `1px solid ${D.line}`, color: 'inherit', textDecoration: 'none' }}
                >
                  <span style={{ background: D.soft, border: `1px solid ${D.line}`, borderRadius: 6, padding: '5px 0', textAlign: 'center' }}>
                    <b style={{ display: 'block', fontSize: 17, lineHeight: 1.1, ...NUMS }}>{dd}</b>
                    <span style={{ fontSize: 10, color: D.mute, textTransform: 'uppercase' }}>{mm}</span>
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <b style={{ display: 'block', fontSize: 13.5 }}>{x.who}</b>
                    <span style={{ fontSize: 12, color: D.mute }}>{x.g.label}</span>
                  </span>
                </Link>
              )
            })
          )}
          {nextLine && <Foot>{nextLine}</Foot>}
        </Panel>
        )}

        <Panel title="Around the league" sub="MLB moves, last 7 days">
          {around.length === 0 ? (
            <Soon>No league-wide moves on file for the last 7 days.</Soon>
          ) : (
            (() => {
              const rank: Record<string, number> = { TRADE: 0, SIGNING: 1, DFA: 2, RELEASE: 3, SUSPENSION: 4, IL: 5 }
              const top = [...around]
                .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || (rank[a.category] ?? 9) - (rank[b.category] ?? 9))
                .slice(0, 8)
              return top.map(t => {
                const tid = t.team_id ?? t.to_team_id ?? null
                return (
                  <Link
                    key={t.transaction_id}
                    href={playerPath(t.player_id, t.player_name)}
                    style={{ display: 'grid', gridTemplateColumns: '30px minmax(0,1fr)', gap: 11, padding: '10px 0', borderTop: `1px solid ${D.line}`, color: 'inherit', textDecoration: 'none' }}
                  >
                    <span style={{ width: 30, height: 30, display: 'grid', placeItems: 'center' }}>{tid ? logo(tid, 26) : null}</span>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 10.5, fontWeight: 800, letterSpacing: '.08em', color: D.mute }}>
                        {t.category} <span style={{ fontWeight: 700, letterSpacing: 0 }}>· {dateShort(t.transaction_date)}</span>
                      </span>
                      <span style={{ display: 'block', fontSize: 13, lineHeight: 1.4, marginTop: 2 }}>{t.description}</span>
                    </span>
                  </Link>
                )
              })
            })()
          )}
          <Foot>Source: MLB transactions, every club.</Foot>
        </Panel>
      </aside>
    </div>
  )
}
