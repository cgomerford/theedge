// src/components/me/v2/DashboardV2.tsx
//
// My x9Lab Overview: the signed-in nerve centre. Left: shared MeSidebar (real pages: Overview, Player trends,
// Compare follows, League & graphs, Watchlist rules, Settings). Centre: Overview header + pulse strip,
// "Since you were last here" (including fired watch alerts), and customisable nerve-centre modules
// (Things to note, Where you left off, Player trends sparklines, Last game vs season, Your follows).
// Deep boards (League & graphs scatter plots, Compare follows percentiles, Trend explorer, Watchlist rules)
// live cleanly on their own /me/* subpages so Overview stays focused and fast.
import Link from 'next/link'
import { Headshot, TeamMark } from '@/components/home/Logo'
import { labPath, playerPath } from '@/lib/player-slug'
import type { Cockpit, SquadMember } from '@/lib/gm/cockpit'
import type { FollowedPlayer, FollowedTeam } from '@/lib/follows/me-data'
import type { FeedRow } from '@/lib/follows/feed'
import type { TeamTransaction } from '@/lib/team-transactions'
import type { JumpBackItem } from '@/lib/mlb-hub/types'
import { FREE_LIMITS } from '@/lib/follows/config'
import ModuleGrid, { type Module } from './ModuleGrid'
import LastGameCards, { type FantasyLine } from './LastGameCards'
import type { LastGameShape } from '@/lib/follows/last-game-shape'
import SinceFeed, { type FeedItem } from './SinceFeed'
import { MeSidebar } from './MeSidebar'
import WhereYouLeftOff from './WhereYouLeftOff'
import { MLB_TEAMS } from '@/lib/teams'
import { teamLogoUrl } from '@/lib/mlb'
import type { RulesDigest } from '@/lib/watch-rules'
import { C, SANS, dateShort } from '../ui'

export type MeWatchAlert = {
  id: string
  playerId: number
  who: string
  tone: 'good' | 'warn' | 'info'
  title: string
  detail: string
  date: string
  href: string
}

const D = { shell: '#FAF8F3', panel: '#fff', line: '#e7e2d8', soft: '#f4f1ea', text: '#1A1A1A', mute: '#8a8275', faint: '#a89e8c', up: '#1D9E75', down: '#3F7CC4' }
const hash = (t: string) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36) }
const NUMS = { fontVariantNumeric: 'tabular-nums' as const, fontFamily: SANS }

const LABS: [string, string, string][] = [
  ['Pitch Shape Lab', '/mlb/lab/pitch-shape', '5 pro levels on one scale'],
  ['Pitching Lab', '/mlb/lab/pitching-lab', 'Arsenal, zones & sequencing'],
  ['Batting Lab', '/mlb/lab/batting-lab', 'Contact, splits & hot zones'],
  ['Spray Lab', '/mlb/lab/spray', 'Pulled air & wall effects'],
  ['Situational Craft', '/mlb/lab/situational-craft', 'Runners-on xSit+ v2'],
  ['Ask the stats', '/mlb/ask', 'Plain-English Statcast'],
]

const KIND_LABEL: Record<JumpBackItem['kind'], string> = {
  player: 'Player',
  lab: 'Lab',
  game: 'Game',
  ask: 'Ask',
  saved_view: 'Saved view',
  farm_board: 'Farm board',
}

const METRIC_LABEL: Record<string, string> = { ops: 'OPS', avg: 'AVG', slg: 'SLG', obp: 'OBP', era: 'ERA', whip: 'WHIP' }
const fmtMetric = (m: string, v: number) => (m === 'era' ? v.toFixed(2) : v.toFixed(3).replace(/^0/, ''))
const barCol = (p: number) => (p >= 60 ? C.orange : p <= 40 ? D.down : '#8a8275')

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(diff) || diff < 0) return 'Recent'
  const hrs = Math.floor(diff / 3_600_000)
  if (hrs < 1) return 'Just now'
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days === 1) return 'Yesterday'
  return `${days}d ago`
}

function Sparkline({ points, up }: { points: number[]; up: boolean }) {
  if (points.length < 2) return null
  const w = 84
  const h = 26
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

function Panel({ id, title, sub, action, children, style }: {
  id?: string
  title: string
  sub?: string
  action?: React.ReactNode
  children: React.ReactNode
  style?: React.CSSProperties
}) {
  return (
    <section id={id} className="x2-panel" aria-label={title} style={{ scrollMarginTop: 84, ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em', color: D.text, fontFamily: SANS }}>{title}</h2>
          {sub && <span style={{ fontSize: 12.5, color: D.mute }}>{sub}</span>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

const Soon = ({ children }: { children: React.ReactNode }) => <p style={{ margin: 0, fontSize: 13.5, color: D.mute, lineHeight: 1.55 }}>{children}</p>
const Foot = ({ children }: { children: React.ReactNode }) => <p style={{ margin: '12px 0 0', fontSize: 11.5, color: D.faint, lineHeight: 1.45 }}>{children}</p>

function FollowTile({ m, p }: { m: SquadMember; p: FollowedPlayer | undefined }) {
  const top = m.pct.slice(0, 3)
  return (
    <article className="x2-panel" style={{ padding: 16 }}>
      <Link href={playerPath(m.id, m.name)} style={{ display: 'flex', alignItems: 'center', gap: 11, color: 'inherit', textDecoration: 'none' }}>
        <Headshot id={m.id} name={m.name} size={46} />
        <span style={{ minWidth: 0, flex: 1 }}>
          <b style={{ display: 'block', fontSize: 17, fontWeight: 800, color: D.text, lineHeight: 1.15 }}>{m.name}</b>
          <span style={{ fontSize: 12.5, color: D.mute }}>{[m.team, m.pos].filter(Boolean).join(' · ') || 'Team pending'}</span>
        </span>
        {m.signal && (
          <span style={{ fontSize: 10.5, fontWeight: 800, color: m.signal.signal === 'heating' ? D.up : D.down, border: `1px solid ${m.signal.signal === 'heating' ? D.up : D.down}`, borderRadius: 4, padding: '2px 7px' }}>
            {m.signal.signal === 'heating' ? 'HEATING' : 'COOLING'}
          </span>
        )}
      </Link>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 6, margin: '14px 0' }}>
        {m.tiles.length === 0 ? <span style={{ gridColumn: '1 / -1', fontSize: 13, color: D.mute }}>Season line pending.</span> : m.tiles.map((t, i) => (
          <div key={i} style={{ background: D.soft, borderRadius: 6, padding: '8px 2px', textAlign: 'center' }}>
            <div style={{ fontSize: t.v.length > 5 ? 13 : 17, fontWeight: 800, color: D.text, ...NUMS }}>{t.v}</div>
            <div style={{ fontSize: 10.5, color: D.mute, marginTop: 2 }}>{t.l}</div>
          </div>
        ))}
      </div>
      {top.map(r => (
        <div key={r.key} style={{ display: 'grid', gridTemplateColumns: '92px minmax(0,1fr) 28px', gap: 8, alignItems: 'center', padding: '4px 0', fontSize: 12.5 }}>
          <span style={{ color: D.mute, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.label}</span>
          <span style={{ height: 8, borderRadius: 4, background: '#efeadf', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${r.pct}%`, background: barCol(r.pct), borderRadius: 4 }} /></span>
          <b style={{ textAlign: 'right', color: D.text, ...NUMS }}>{r.pct}</b>
        </div>
      ))}
      {top.length === 0 && <div style={{ fontSize: 12.5, color: D.mute }}>Percentiles appear once there are enough plate appearances or batters faced.</div>}
      {m.lastGame && <div style={{ fontSize: 12, color: D.mute, marginTop: 10, lineHeight: 1.4 }}>{m.lastGame}</div>}
      {p && p.change.n > 0 && p.change.rows && <div style={{ fontSize: 12, color: D.mute, marginTop: 6, ...NUMS }}>{p.change.rows.map(r => <span key={r.label} style={{ marginRight: 10 }}>{r.label} <b style={{ color: D.text }}>{r.last30}</b> vs {r.season}</span>)}</div>}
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
}: {
  rules?: RulesDigest | null
  jumpBack?: JumpBackItem[]
  watchAlerts?: MeWatchAlert[]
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
  const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
  const tile = (txt: string, bg: string, fg = C.ink) => (
    <span style={{ width: 46, height: 46, borderRadius: 6, background: bg, color: fg, fontWeight: 800, fontSize: 15, display: 'grid', placeItems: 'center' }}>{txt}</span>
  )
  const abbr = (w: string) => w.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase()
  const playerAvatar = (id: number, nm: string) => <Headshot id={id} name={nm} size={46} />
  const logo = (id: number, size = 42) => (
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
    ...watchAlerts.slice(0, 4).map(a => ({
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
              title: `${s.name}: ${moved.map(r => r.name).join(', ')} moved past his season avg line`,
              detail: `${dateShort(s.gameDate)} · ${s.pitches} pitches thrown in the outing.`,
              href: `${labPath('pitching', s.pitcherId, s.name)}/shape`,
            }
          })
      : []),
  ].slice(0, 8)

  const trendingMembers = cockpit.members.filter(m => m.signal != null)
  const games = [
    ...players.filter(p => p.next).map(p => ({ k: `p${p.id}`, who: p.name, g: p.next! })),
    ...teams.filter(t => t.next).map(t => ({ k: `t${t.id}`, who: t.name, g: t.next! })),
  ]
    .sort((a, b) => a.g.date.localeCompare(b.g.date))
    .slice(0, 6)

  const modules: Module[] = [
    {
      id: 'notes',
      title: 'Things to note',
      w: 3,
      node: (
        <Panel
          id="notes"
          title="Things to note"
          sub="signals, contact gaps & shape moves"
          action={<Link href="/me/rules" style={{ fontSize: 12.5, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>Rules →</Link>}
        >
          {noteItems.length === 0 ? (
            <Soon>No form swings, contact-quality gaps, or pitch-shape shifts flagged across your follows right now.</Soon>
          ) : (
            <div>
              {noteItems.map(n => (
                <Link key={n.id} href={n.href} style={{ display: 'block', padding: '10px 0', borderTop: `1px solid ${D.line}`, textDecoration: 'none', color: D.text }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 10.5, fontWeight: 800, letterSpacing: '.09em', textTransform: 'uppercase', color: n.tone === 'good' ? D.up : n.tone === 'warn' ? D.down : D.mute }}>
                    <span>{n.tag}</span>
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: D.text, marginTop: 2, lineHeight: 1.3 }}>{n.title}</div>
                  <div style={{ fontSize: 12.5, color: D.mute, marginTop: 2, lineHeight: 1.42 }}>{n.detail}</div>
                </Link>
              ))}
            </div>
          )}
        </Panel>
      ),
    },
    {
      id: 'jump',
      title: 'Where you were last',
      w: 3,
      node: (
        <Panel id="jump-panel" title="Where you were last" sub="recent pages & labs">
          <WhereYouLeftOff serverItems={jumpBack} variant="panel" />
        </Panel>
      ),
    },
    {
      id: 'trend',
      title: 'Player trends',
      w: 6,
      node: (
        <Panel
          id="trend"
          title="Player trends"
          sub="recent form curves"
          action={
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              <Link href="/me/trends" style={{ fontSize: 13, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>
                Trend explorer →
              </Link>
              <Link href="/me/graphs" style={{ fontSize: 13, fontWeight: 700, color: D.text, textDecoration: 'none' }}>
                League &amp; graphs →
              </Link>
            </div>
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
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '11px 12px', background: D.soft, borderRadius: 6, textDecoration: 'none', color: D.text }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <Headshot id={m.id} name={m.name} size={36} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <b style={{ fontSize: 14, color: D.text }}>{m.name}</b>
                          <span style={{ fontSize: 10, fontWeight: 800, color: up ? D.up : D.down }}>{up ? 'HEATING' : 'COOLING'}</span>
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
      ),
    },
    {
      id: 'lastgame',
      title: 'Last game vs season',
      w: 6,
      node: (
        <Panel id="lastgame" title="Last game vs season" sub="shape and mix, per followed pitcher">
          <LastGameCards shapes={shapes} locked={lockedRows} fantasy={fantasyLines} isPro={isPro} following={followingPitchers} />
        </Panel>
      ),
    },
    {
      id: 'follows',
      title: 'Your follows',
      w: 6,
      node: (
        <Panel
          id="follows"
          title="Your follows"
          sub={`${players.length} players · ${teams.length} clubs`}
          action={
            <Link href="/me/compare" style={{ fontSize: 13, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>
              Compare follows →
            </Link>
          }
        >
          {players.length === 0 ? <Soon>Follow a player from his page to see him here.</Soon> : <div className="x2-cards">{cockpit.members.map(m => <FollowTile key={m.id} m={m} p={players.find(p => p.id === m.id)} />)}</div>}
          {teams.length > 0 && (
            <div className="x2-cards" style={{ marginTop: 14 }}>
              {teams.map((t, i) => (
                <div key={t.slug} className="x2-panel" style={{ background: '#faf8f3' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 800, fontSize: 16 }}><TeamMark id={t.id} abbr={t.abbrev} size={26} />{t.name}</span>
                    <b style={{ fontSize: 18, ...NUMS }}>{t.record ?? 'pending'}</b>
                  </div>
                  {inSeason && t.next && <Link href={`/mlb/${t.next.slug}`} style={{ display: 'block', marginTop: 8, fontSize: 13, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>Next: {dateShort(t.next.date)} {t.next.label}</Link>}
                  {(moves[i] ?? []).slice(0, 3).map(mv => <div key={mv.transaction_id} style={{ display: 'grid', gridTemplateColumns: '50px minmax(0,1fr)', gap: 8, padding: '7px 0', borderTop: `1px solid ${D.line}`, fontSize: 12.5, color: D.mute, lineHeight: 1.4 }}><span style={NUMS}>{dateShort(mv.transaction_date)}</span><span style={{ color: D.text }}>{mv.description}</span></div>)}
                  {(moves[i] ?? []).length === 0 && <div style={{ marginTop: 8, fontSize: 12.5, color: D.mute }}>No roster moves in the last 30 days.</div>}
                </div>
              ))}
            </div>
          )}
          {pickHref && <Link href={pickHref} style={{ display: 'inline-block', marginTop: 14, fontSize: 13, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>+ Follow a team or player</Link>}
        </Panel>
      ),
    },
  ]

  return (
    <div className="x2">
      <style>{`
.x2{display:grid;grid-template-columns:216px minmax(0,1fr) 310px;gap:20px;align-items:start;color:${D.text};font-family:${SANS}}
.x2-panel{background:${D.panel};border:1px solid ${D.line};border-radius:6px;padding:18px;min-width:0}
.x2-side{position:sticky;top:78px;display:grid;gap:4px}
.x2-side a.nav{display:flex;align-items:center;gap:10px;padding:9px 11px;border-radius:6px;border:1px solid transparent;font-size:13.5px;font-weight:700;color:${D.mute};text-decoration:none}
.x2-side a.nav:hover{background:#fff;color:${D.text}}
.x2-side a.nav.nav-on{background:#fff;border-color:${D.line};color:${D.text};font-weight:800}
.x2-main{display:grid;gap:14px;min-width:0}
.x2-top{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
.x2-pills{display:flex;gap:2px;padding:4px;border:1px solid ${D.line};border-radius:8px;background:#fff}
.x2-pills a{padding:7px 14px;border-radius:6px;font-size:13px;font-weight:700;color:${D.mute};text-decoration:none}
.x2-pills a:first-child{background:${C.ink};color:#fff}
.x2-pulse{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.x2-pulse-tile{background:#fff;border:1px solid ${D.line};border-radius:6px;padding:12px 14px;text-decoration:none;color:${D.text};display:flex;flex-direction:column;gap:2px;min-width:0}
.x2-pulse-tile:hover{border-color:#b8b0a2}
.x2-trend-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.x2-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.x2-rail{display:grid;gap:14px;min-width:0}
.x2-labs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.x2-lab{display:block;padding:10px 12px;border:1px solid ${D.line};border-radius:6px;text-decoration:none;color:${D.text};background:#faf8f3}
.x2-lab:hover{border-color:${C.orange}}
html{scroll-behavior:smooth}
@media (max-width:1400px){.x2{grid-template-columns:216px minmax(0,1fr)}.x2-rail{grid-column:1 / -1;grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:1000px){.x2{grid-template-columns:minmax(0,1fr)}.x2-side{position:static;display:flex;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;gap:6px;padding-right:24px;mask-image:linear-gradient(to right,#000 88%,transparent);-webkit-mask-image:linear-gradient(to right,#000 88%,transparent)}.x2-side .x2-brand,.x2-side .sidecard{display:none!important}.x2-side a.nav{white-space:nowrap;border:1px solid ${D.line};background:#fff;min-height:42px}.x2-rail{grid-template-columns:minmax(0,1fr)}.x2-pills{display:none}}
@media (max-width:720px){.x2-pulse{grid-template-columns:repeat(2,minmax(0,1fr))}.x2-trend-grid{grid-template-columns:minmax(0,1fr)}}
@media (max-width:640px){.x2-cards{grid-template-columns:minmax(0,1fr)}}
`}</style>

      <MeSidebar active="overview" isPro={isPro} />

      <div className="x2-main">
        <div className="x2-top">
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.13em', color: D.mute, textTransform: 'uppercase' }}>
              {inSeason ? 'In season · Nerve centre' : `Offseason · ${statsSeason} lines`}
            </div>
            <h1 style={{ margin: '3px 0 0', fontSize: 'clamp(28px, 3.6vw, 38px)', fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.05, color: D.text }}>Overview</h1>
          </div>
          <nav className="x2-pills" aria-label="Jump to section">
            <a href="#since">Updates</a>
            <a href="#notes">Notes</a>
            <a href="#jump">Recent</a>
            <a href="#lastgame">Last game</a>
            <a href="#follows">Follows</a>
          </nav>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Link href="/me/graphs" style={{ border: `1px solid ${D.line}`, borderRadius: 6, padding: '8px 13px', background: '#fff', textDecoration: 'none', color: D.text, fontSize: 13, fontWeight: 700 }}>
              League &amp; graphs
            </Link>
            <Link href="/me/settings" style={{ display: 'flex', alignItems: 'center', gap: 8, border: `1px solid ${D.line}`, borderRadius: 6, padding: '5px 12px 5px 6px', background: '#fff', textDecoration: 'none', color: D.text }}>
              <span style={{ width: 28, height: 28, borderRadius: 6, background: D.soft, color: C.ink, fontWeight: 800, fontSize: 11.5, display: 'grid', placeItems: 'center' }}>{initials}</span>
              <span style={{ fontSize: 13, fontWeight: 700 }}>{name}</span>
            </Link>
          </div>
        </div>

        {!emptyNode && (
          <div className="x2-pulse" aria-label="Nerve centre summary">
            <a href="#follows" className="x2-pulse-tile">
              <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: D.mute }}>Following</span>
              <b style={{ fontSize: 22, lineHeight: 1.15, ...NUMS }}>{players.length}P · {teams.length}C</b>
              <span style={{ fontSize: 11.5, color: D.mute }}>{isPro ? 'Unlimited' : `Cap: ${FREE_LIMITS.player}P · ${FREE_LIMITS.team}C`}</span>
            </a>
            <Link href="/me/trends" className="x2-pulse-tile">
              <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: D.mute }}>Form pulse</span>
              <b style={{ fontSize: 22, lineHeight: 1.15, ...NUMS }}>
                <span style={{ color: D.up }}>{cockpit.gauges.heating}↑</span>
                {' · '}
                <span style={{ color: D.down }}>{cockpit.gauges.cooling}↓</span>
              </b>
              <span style={{ fontSize: 11.5, color: D.mute }}>Player trends →</span>
            </Link>
            <a href="#notes" className="x2-pulse-tile">
              <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: D.mute }}>Things to note</span>
              <b style={{ fontSize: 22, lineHeight: 1.15, ...NUMS }}>{noteItems.length}</b>
              <span style={{ fontSize: 11.5, color: D.mute }}>Signals, gaps &amp; shape</span>
            </a>
            <Link href="/me/rules" className="x2-pulse-tile">
              <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: D.mute }}>Watch rules</span>
              <b style={{ fontSize: 22, lineHeight: 1.15, ...NUMS }}>{rules ? rules.count : 0}</b>
              <span style={{ fontSize: 11.5, color: D.mute }}>{watchAlerts.length > 0 ? `${watchAlerts.length} fired (14d)` : 'Manage alerts →'}</span>
            </Link>
          </div>
        )}

        <WhereYouLeftOff serverItems={jumpBack} variant="bar" />

        {emptyNode ?? <SinceFeed items={feedItems} />}
        <ModuleGrid modules={modules} />
      </div>

      <aside className="x2-rail" aria-label="Profile, rules, schedule and the league">
        <div className="x2-panel" style={{ textAlign: 'center' }}>
          <span style={{ width: 64, height: 64, borderRadius: 32, background: D.soft, color: C.ink, fontWeight: 800, fontSize: 22, display: 'grid', placeItems: 'center', margin: '2px auto 10px' }}>{initials}</span>
          <div style={{ fontSize: 17, fontWeight: 800 }}>{name}</div>
          <div style={{ fontSize: 12.5, color: D.mute, marginTop: 2 }}>{isPro ? 'Pro member' : 'Free plan'} · {players.length} players · {teams.length} clubs</div>
        </div>

        {rules && (
          <Panel title="Watchlist rules" sub={rules.count > 0 ? `${rules.count} active${rules.email && rules.email !== 'off' ? ` · email ${rules.email}` : ''}` : undefined}>
            {rules.count === 0
              ? <Soon>No rules yet. Set a rule to get alerted when velocity dips, a pitch moves past its avg line, or a roster move hits.</Soon>
              : <ul style={{ margin: 0, paddingLeft: 18, listStyle: 'disc', display: 'grid', gap: 6, fontSize: 13, lineHeight: 1.4 }}>{rules.items.slice(0, 5).map(t => <li key={t}>{t}</li>)}</ul>}
            {rules.count > 5 && <Foot>and {rules.count - 5} more</Foot>}
            <Link href="/me/rules" style={{ display: 'block', marginTop: 12, textAlign: 'center', padding: '8px 0', border: `1px solid ${D.line}`, borderRadius: 6, fontSize: 13, fontWeight: 800, color: D.text, textDecoration: 'none' }}>{rules.count > 0 ? 'Edit rules →' : 'Set a rule →'}</Link>
          </Panel>
        )}

        <Panel title="On the schedule" sub={inSeason ? teamLine ?? undefined : 'returns with Opening Day'}>
          {games.length === 0 ? <Soon>{inSeason ? 'No upcoming games on file for your follows.' : 'Offseason: no games to show. Roster moves are listed below.'}</Soon> : games.map(x => {
            const [dd, mm] = dateShort(x.g.date).split(' ')
            return (
              <Link key={x.k} href={`/mlb/${x.g.slug}`} style={{ display: 'grid', gridTemplateColumns: '48px minmax(0,1fr)', gap: 12, alignItems: 'center', padding: '9px 0', borderTop: `1px solid ${D.line}`, color: 'inherit', textDecoration: 'none' }}>
                <span style={{ background: D.soft, borderRadius: 6, padding: '5px 0', textAlign: 'center' }}><b style={{ display: 'block', fontSize: 18, lineHeight: 1.1, ...NUMS }}>{dd}</b><span style={{ fontSize: 10.5, color: D.mute, textTransform: 'uppercase' }}>{mm}</span></span>
                <span style={{ minWidth: 0 }}><b style={{ display: 'block', fontSize: 13.5 }}>{x.who}</b><span style={{ fontSize: 12.5, color: D.mute }}>{x.g.label}</span></span>
              </Link>
            )
          })}
          {nextLine && <Foot>{nextLine}</Foot>}
        </Panel>

        <Panel title="Around the league" sub="MLB moves, last 7 days">
          {around.length === 0 ? <Soon>No league-wide moves on file for the last 7 days.</Soon> : (() => {
            const rank: Record<string, number> = { TRADE: 0, SIGNING: 1, DFA: 2, RELEASE: 3, SUSPENSION: 4, IL: 5 }
            const top = [...around].sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || (rank[a.category] ?? 9) - (rank[b.category] ?? 9)).slice(0, 8)
            return top.map(t => {
              const tid = t.team_id ?? t.to_team_id ?? null
              return (
                <Link key={t.transaction_id} href={playerPath(t.player_id, t.player_name)} style={{ display: 'grid', gridTemplateColumns: '30px minmax(0,1fr)', gap: 11, padding: '10px 0', borderTop: `1px solid ${D.line}`, color: 'inherit', textDecoration: 'none' }}>
                  <span style={{ width: 30, height: 30, display: 'grid', placeItems: 'center' }}>{tid ? logo(tid, 28) : null}</span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 10.5, fontWeight: 800, letterSpacing: '.08em', color: D.mute }}>{t.category} <span style={{ fontWeight: 700, letterSpacing: 0 }}>· {dateShort(t.transaction_date)}</span></span>
                    <span style={{ display: 'block', fontSize: 13, lineHeight: 1.4, marginTop: 2 }}>{t.description}</span>
                  </span>
                </Link>
              )
            })
          })()}
          <Foot>Source: MLB transactions, every club.</Foot>
        </Panel>
      </aside>
    </div>
  )
}
