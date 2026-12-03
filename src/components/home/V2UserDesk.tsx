'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { useAccount } from '@/components/header/useAccount'
import { useHubViewer } from '@/components/mlb-hub/HubViewerProvider'
import FollowCards from '@/components/mlb-hub/FollowCards'
import UpdateRow from '@/components/mlb-hub/UpdateRow'
import PlayerSearch from '@/components/PlayerSearch'
import { FREE_LIMITS } from '@/lib/follows/config'
import { signupHref } from '@/lib/site'
import { usePreviewAudience } from './HomeVersionToggle'
import ProUnlockShowcase from './ProUnlockShowcase'
import type { HubViewerFree, HubViewerPro } from '@/lib/mlb-hub/types'

const ORANGE = '#FF5722'
const INK = '#1A1A1A'
const BODY = '#4A4339'
const MUTE = '#78716C'
const LINE = '#E7E2D8'
const SOFT = '#F4F1EA'

export const WHATS_NEW_ITEMS = [
  {
    tag: 'Lab update',
    title: '5-Level Pitch Shape Lab',
    detail: 'MLB, Triple-A, Florida State League, Arizona Fall League, and Spring Training on one arm-side movement scale.',
    href: '/mlb/lab/pitch-shape',
  },
  {
    tag: 'Prospect tool',
    title: 'The MLB Test',
    detail: 'Minor leaguers split by opponents who reached the majors versus those who did not, level by level.',
    href: '/mlb/lab/mlb-test',
  },
  {
    tag: 'Hitter craft',
    title: 'Situational Craft (xSit+ v2)',
    detail: 'Runners-on replay simulator with league-average runners, outfield arms, and tag-up danger zones.',
    href: '/mlb/lab/situational-craft',
  },
  {
    tag: 'Pre-game',
    title: 'Sequencing & Game Plan Cards',
    detail: 'Count-by-count pitch calling, Second Look adjustments, and printable catcher wristbands.',
    href: '/mlb/lab/sequencing/game-plan',
  },
  {
    tag: 'Editorial & video',
    title: 'Latest x9Lab breakdowns & dispatches',
    detail: 'Catch up on recent x9Lab research notes, breakdowns, and new features.',
    href: '/articles',
  },
]

export function useEffectiveAudience(): 'out' | 'free' | 'pro' {
  const acct = useAccount()
  const preview = usePreviewAudience()
  if (preview !== 'auto') return preview
  if (acct.state === 'pro') return 'pro'
  if (acct.state === 'free') return 'free'
  return 'out'
}

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100))
  const atLimit = used >= limit
  return (
    <div style={{ display: 'grid', gap: 5, minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: INK }}>{label}</span>
        <span style={{ fontSize: 13, fontWeight: 800, color: atLimit ? ORANGE : INK, fontVariantNumeric: 'tabular-nums' }}>
          {used} / {limit}
        </span>
      </div>
      <div style={{ height: 7, background: SOFT, borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: ORANGE, borderRadius: 4 }} />
      </div>
      <span style={{ fontSize: 12, color: atLimit ? ORANGE : MUTE, fontWeight: atLimit ? 700 : 500 }}>
        {atLimit ? 'Cap reached on Free — Pro removes all caps.' : `${limit - used} spot${limit - used === 1 ? '' : 's'} remaining on Free`}
      </span>
    </div>
  )
}

function ClubRailCard({ team }: { team: NonNullable<HubViewerFree['team']> }) {
  return (
    <section className="v2d-panel" aria-label="Your club">
      <p className="v2d-kicker">Your club</p>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
        <Link href={`/mlb/teams/${team.slug}`} style={{ fontSize: 19, fontWeight: 800, color: INK, textDecoration: 'none' }}>
          {team.name}
        </Link>
        {team.record && <span style={{ fontSize: 14, fontWeight: 800, color: BODY, fontVariantNumeric: 'tabular-nums' }}>{team.record}</span>}
      </div>
      {team.next && (
        <p style={{ margin: '5px 0 0', fontSize: 13, color: BODY }}>
          Next: {team.next.label} ({team.next.date})
        </p>
      )}
      <div style={{ marginTop: 10 }}>
        {[
          { label: 'Team page', href: `/mlb/teams/${team.slug}` },
          { label: 'Rotation Lab', href: `/mlb/lab/rotation?team=${team.abbrev}` },
          { label: 'Scout reports', href: `/mlb/scout-reports?view=team&team=${team.abbrev}` },
          { label: 'Pitch Shape', href: `/mlb/lab/pitch-shape?team=${team.abbrev}` },
        ].map(link => (
          <Link key={link.href} href={link.href} className="v2d-row-link">
            <span>{link.label}</span>
            <span style={{ color: ORANGE }}>→</span>
          </Link>
        ))}
      </div>
    </section>
  )
}

function FreeMemberMain({ viewer, isPreview, extra }: { viewer: HubViewerFree | HubViewerPro | null; isPreview: boolean; extra?: ReactNode }) {
  const follows = viewer?.follows ?? []
  const playerCount = follows.filter(f => f.kind === 'player').length
  const teamCount = follows.filter(f => f.kind === 'team').length
  const updates = (viewer?.updates ?? []).filter(u => !u.proOnly).slice(0, 4)
  const hasHiddenPro = viewer?.tier === 'free' && viewer.hasProUpdates

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22, minWidth: 0 }}>
      {/* 1. Single flat white Watchlist + Follow Capacity panel (zero nested bordered boxes) */}
      <section className="v2d-panel" aria-label="Your free watchlist">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <p className="v2d-kicker">Your x9Lab · Free account{isPreview ? ' preview' : ''}</p>
            <h1 style={{ margin: '4px 0 4px', fontSize: 'clamp(26px, 3.2vw, 36px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.06, color: INK }}>
              Your follows &amp; watchlist
            </h1>
            <p style={{ margin: 0, fontSize: 14.5, color: BODY }}>
              Follow players and clubs, track roster and velocity alerts, or unlock the full GM desk on Pro.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link href="/me" className="v2d-btn v2d-btn-outline">My x9Lab →</Link>
            <Link href="/me/rules" className="v2d-btn v2d-btn-outline">Watch Rules</Link>
            <Link href="/pricing" className="v2d-btn v2d-btn-orange">Upgrade to Pro →</Link>
          </div>
        </div>

        <div className="v2d-search" style={{ marginTop: 14 }}>
          <PlayerSearch header sport="MLB" labLinks placeholder="Search any MLB or MiLB player to follow or open a lab…" />
        </div>

        {/* Inline Follow Capacity bar row separated by hairline */}
        <div className="v2d-capacity-row">
          <Meter label="Followed players" used={playerCount} limit={FREE_LIMITS.player} />
          <Meter label="Followed clubs" used={teamCount} limit={FREE_LIMITS.team} />
        </div>

        {hasHiddenPro && (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${LINE}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: INK }}>
              A pitcher you follow moved off his usual shape in his last outing. Pro shows which pitch, how much, and where it landed.
            </p>
            <Link href="/pricing" style={{ fontSize: 13.5, fontWeight: 800, color: ORANGE, textDecoration: 'none', whiteSpace: 'nowrap' }}>
              Unlock with Pro →
            </Link>
          </div>
        )}

        {/* Followed Players & Clubs */}
        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${LINE}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 10 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: INK }}>Your players &amp; clubs</h2>
            <Link href="/me" style={{ fontSize: 13, fontWeight: 800, color: ORANGE, textDecoration: 'none' }}>
              Manage all ({follows.length}) →
            </Link>
          </div>
          {follows.length > 0 ? (
            <FollowCards follows={follows} followsTotal={viewer?.followsTotal ?? follows.length} />
          ) : (
            <p style={{ margin: 0, fontSize: 14, color: MUTE, lineHeight: 1.5 }}>
              No players or clubs followed yet. Search any player above to follow up to {FREE_LIMITS.player} players and {FREE_LIMITS.team} clubs on your Free account.
            </p>
          )}
        </div>

        {/* Latest activity */}
        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${LINE}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: INK }}>Latest on your follows</h2>
            <Link href="/me/rules" style={{ fontSize: 13, fontWeight: 800, color: MUTE, textDecoration: 'none' }}>
              Free rule settings →
            </Link>
          </div>
          {updates.length > 0 ? (
            <div>{updates.map(u => <UpdateRow key={u.id} u={u} />)}</div>
          ) : (
            <p style={{ margin: 0, fontSize: 13.5, color: MUTE }}>
              Velocity dips, new pitch usage, and roster moves for your followed players appear here after each game day.
            </p>
          )}
        </div>
      </section>

      {/* 2. Primary Conversion Focus: What Opens the Moment You Go Pro */}
      <ProUnlockShowcase mode="free" />

      {/* 3. Concise games/postgames when active */}
      {extra}
    </div>
  )
}

function ProGmMain({ viewer, isPreview, extra }: { viewer: HubViewerPro | HubViewerFree | null; isPreview: boolean; extra?: ReactNode }) {
  const pro = viewer && viewer.tier === 'pro' ? viewer : null
  const follows = viewer?.follows ?? []
  const updates = (viewer?.updates ?? []).slice(0, 5)
  const pitchersTonight = pro?.pitchersTonight ?? []
  const prospects = pro?.prospects ?? []
  const rules = pro?.rules ?? null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22, minWidth: 0 }}>
      {/* 1. Single flat white GM Desk panel */}
      <section className="v2d-panel" aria-label="Pro GM Desk">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <p className="v2d-kicker">GM Desk · Pro{isPreview ? ' preview' : ''}</p>
            <h1 style={{ margin: '4px 0 4px', fontSize: 'clamp(26px, 3.2vw, 36px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.06, color: INK }}>
              Front-office morning briefing
            </h1>
            <p style={{ margin: 0, fontSize: 14.5, color: BODY }}>
              Your post-game watch alerts, scheduled openers, tracked prospects, and recent x9Lab releases.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link href="/me" className="v2d-btn v2d-btn-orange">Open My x9Lab →</Link>
            <Link href="/me/rules" className="v2d-btn v2d-btn-outline">Watch Rules</Link>
            <Link href="/me/trends" className="v2d-btn v2d-btn-outline">Trend Explorer</Link>
            <Link href="/mlb/scout-reports" className="v2d-btn v2d-btn-outline">Scout Reports</Link>
          </div>
        </div>

        {/* 4 flat borderless My x9Lab telemetry tiles */}
        <div className="v2d-kpi-row" style={{ marginTop: 16 }}>
          <Link href="/me" className="v2d-kpi">
            <span className="v2d-kpi-lbl">Following</span>
            <span className="v2d-kpi-val">{viewer ? viewer.followsTotal : 0}</span>
            <span className="v2d-kpi-sub">Unlimited</span>
          </Link>
          <Link href="/me/rules" className="v2d-kpi">
            <span className="v2d-kpi-lbl">Watch rules</span>
            <span className="v2d-kpi-val">{rules ? rules.count : 0}</span>
            <span className="v2d-kpi-sub">{rules?.email && rules.email !== 'off' ? `Email: ${rules.email}` : 'Bell alerts on'}</span>
          </Link>
          <Link href="/mlb/scout-reports" className="v2d-kpi">
            <span className="v2d-kpi-lbl">Openers tonight</span>
            <span className="v2d-kpi-val">{pitchersTonight.length}</span>
            <span className="v2d-kpi-sub">Scout sheets ready</span>
          </Link>
          <Link href="/mlb/lab/mlb-test" className="v2d-kpi">
            <span className="v2d-kpi-lbl">Tracked prospects</span>
            <span className="v2d-kpi-val">{prospects.length}</span>
            <span className="v2d-kpi-sub">5 tracked levels</span>
          </Link>
        </div>

        <div className="v2d-search" style={{ marginTop: 14 }}>
          <PlayerSearch header sport="MLB" labLinks placeholder="Jump straight to any pitcher, hitter, or prospect lab…" />
        </div>
      </section>

      {/* 2. Since you were last here + Tonight's openers + Follows (single flat white panel, hairline dividers) */}
      <section className="v2d-panel" aria-label="Post-game alerts and watchlist">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 8, flexWrap: 'wrap' }}>
          <div>
            <p className="v2d-kicker">Post-game signals</p>
            <h2 style={{ margin: '2px 0 0', fontSize: 19, fontWeight: 800, color: INK }}>Since you were last here</h2>
          </div>
          <Link href="/me/trends" style={{ fontSize: 13, fontWeight: 800, color: ORANGE, textDecoration: 'none' }}>
            Trend Explorer →
          </Link>
        </div>

        {updates.length > 0 ? (
          <div>{updates.map(u => <UpdateRow key={u.id} u={u} withSample />)}</div>
        ) : (
          <p style={{ margin: 0, fontSize: 14, color: MUTE }}>
            No followed players have crossed a shape, velocity, location, or spray threshold since your last visit.
          </p>
        )}

        {pitchersTonight.length > 0 && (
          <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${LINE}` }}>
            <p className="v2d-kicker">Tonight’s slate</p>
            <h2 style={{ margin: '2px 0 8px', fontSize: 18, fontWeight: 800, color: INK }}>Your pitchers on the mound</h2>
            <div>
              {pitchersTonight.map(p => (
                <div key={p.id} style={{ padding: '10px 0', borderTop: `1px solid ${LINE}`, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0 }}>
                    <Link href={p.href} style={{ color: INK, textDecoration: 'none', fontWeight: 800, fontSize: 15 }}>{p.name}</Link>
                    <span style={{ marginLeft: 8, fontSize: 12.5, color: MUTE }}>{p.opponent} · {p.timeLabel}</span>
                    {p.watch && <p style={{ margin: '3px 0 0', fontSize: 13, color: BODY }}>{p.watch}</p>}
                  </div>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', flexShrink: 0 }}>
                    <Link href={`/mlb/${p.slug}/scout-report`} style={{ fontSize: 13, fontWeight: 800, color: ORANGE, textDecoration: 'none' }}>Scout report →</Link>
                    <Link href={`/mlb/lab/pitch-shape?pitcher=${p.id}`} style={{ fontSize: 13, fontWeight: 700, color: INK, textDecoration: 'none' }}>Pitch Shape</Link>
                    <Link href={`/mlb/lab/sequencing?pitcher=${p.id}`} style={{ fontSize: 13, fontWeight: 700, color: INK, textDecoration: 'none' }}>Sequencing</Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${LINE}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: INK }}>Your follows</h2>
            <Link href="/me" style={{ fontSize: 13, fontWeight: 800, color: ORANGE, textDecoration: 'none' }}>
              Full board →
            </Link>
          </div>
          {follows.length > 0 ? (
            <FollowCards follows={follows} followsTotal={viewer?.followsTotal ?? follows.length} />
          ) : (
            <p style={{ margin: 0, fontSize: 13.5, color: MUTE }}>
              Follow any pitcher, hitter, or minor-league prospect from a player page to populate your GM desk.
            </p>
          )}
        </div>
      </section>

      {/* 3. What's new / What you might have missed — concise returning-member strip */}
      <section className="v2d-panel" aria-label="What you might have missed on x9Lab">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 8, flexWrap: 'wrap' }}>
          <div>
            <p className="v2d-kicker">What you might have missed</p>
            <h2 style={{ margin: '2px 0 0', fontSize: 19, fontWeight: 800, color: INK }}>New tools &amp; recent releases</h2>
          </div>
          <Link href="/articles" style={{ fontSize: 13, fontWeight: 800, color: ORANGE, textDecoration: 'none' }}>
            All articles →
          </Link>
        </div>
        <div>
          {WHATS_NEW_ITEMS.map(item => (
            <Link key={item.href} href={item.href} className="v2d-release-row">
              <div style={{ minWidth: 0 }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: MUTE }}>{item.tag}</span>
                <div style={{ fontSize: 15, fontWeight: 800, color: INK, marginTop: 1 }}>{item.title}</div>
                <div style={{ fontSize: 13, color: BODY, marginTop: 2, lineHeight: 1.4 }}>{item.detail}</div>
              </div>
              <span style={{ color: MUTE, fontWeight: 800, fontSize: 14, flexShrink: 0 }}>→</span>
            </Link>
          ))}
        </div>
      </section>

      {/* 4. Concise games/postgames when active */}
      {extra}
    </div>
  )
}

function ProGmRail({ viewer, base }: { viewer: HubViewerPro | HubViewerFree | null; base: ReactNode }) {
  const pro = viewer && viewer.tier === 'pro' ? viewer : null
  const rules = pro?.rules ?? null
  const prospects = pro?.prospects ?? []
  const jumpBack = viewer?.jumpBack ?? []

  return (
    <>
      <section className="v2d-panel" aria-label="Active watch rules">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span className="v2d-kicker">Watchlist rules</span>
          <Link href="/me/rules" style={{ fontSize: 12.5, fontWeight: 800, color: ORANGE, textDecoration: 'none' }}>Edit →</Link>
        </div>
        <h3 style={{ margin: '4px 0 8px', fontSize: 17, fontWeight: 800, color: INK }}>
          {rules && rules.count > 0 ? `${rules.count} active alert rule${rules.count === 1 ? '' : 's'}` : 'Post-game alert rules'}
        </h3>
        {rules && rules.items.length > 0 ? (
          <ul style={{ margin: 0, paddingLeft: 16, display: 'grid', gap: 6, fontSize: 13, color: BODY, lineHeight: 1.4 }}>
            {rules.items.slice(0, 5).map(line => <li key={line}>{line}</li>)}
          </ul>
        ) : (
          <p style={{ margin: 0, fontSize: 13, color: MUTE, lineHeight: 1.45 }}>
            Set rules for velocity dips, pitch-shape drift, location shifts, or 75+ prospect grades.
          </p>
        )}
      </section>

      {viewer?.team && <ClubRailCard team={viewer.team} />}

      {prospects.length > 0 && (
        <section className="v2d-panel" aria-label="Prospect watch">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
            <span className="v2d-kicker">Prospect watch</span>
            <Link href="/mlb/lab/mlb-test" style={{ fontSize: 12.5, fontWeight: 800, color: ORANGE, textDecoration: 'none' }}>MLB Test →</Link>
          </div>
          {prospects.slice(0, 4).map(pr => (
            <Link key={pr.id} href={pr.href} className="v2d-row-link" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 2 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13.5, fontWeight: 800 }}>
                <span>{pr.name}</span>
                <span style={{ fontSize: 11.5, color: ORANGE }}>{pr.level} · {pr.team}</span>
              </span>
              <span style={{ fontSize: 12.5, color: BODY }}>{pr.line}</span>
            </Link>
          ))}
        </section>
      )}

      {jumpBack.length > 0 && (
        <section className="v2d-panel" aria-label="Jump back in">
          <span className="v2d-kicker">Jump back in</span>
          <div style={{ marginTop: 6 }}>
            {jumpBack.slice(0, 4).map(j => (
              <Link key={`${j.kind}-${j.refId}`} href={j.href} className="v2d-row-link">
                <span>{j.label}</span>
                <span style={{ color: ORANGE }}>→</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {base}
    </>
  )
}

export function SignedOutFunnelBand() {
  return (
    <section className="v2d-panel" aria-label="Free account and Pro options">
      <div className="v2d-funnel-split">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="v2d-kicker">Free account</span>
          <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: INK }}>Save your watchlist in ten seconds</h3>
          <p style={{ margin: 0, fontSize: 13.5, color: BODY, lineHeight: 1.48 }}>
            Follow up to {FREE_LIMITS.player} players and {FREE_LIMITS.team} clubs, run free velocity and roster watch rules, and get 10 Ask the Stats lookups a day. No card.
          </p>
          <div style={{ marginTop: 'auto', paddingTop: 6 }}>
            <Link href={signupHref('v2_closer_free')} className="v2d-btn v2d-btn-orange">
              Create free account →
            </Link>
          </div>
        </div>

        <div className="v2d-funnel-right" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="v2d-kicker">Pro · GM Desk</span>
          <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: INK }}>Or go straight into Pro</h3>
          <p style={{ margin: 0, fontSize: 13.5, color: BODY, lineHeight: 1.48 }}>
            Unlimited follows, automated post-game shape-drift &amp; 75+ prospect alerts, all 8 pitch types + 3D view across 5 levels, and full Scout Reports.
          </p>
          <div style={{ marginTop: 'auto', paddingTop: 6, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link href="/pricing" className="v2d-btn v2d-btn-outline">
              Compare Free &amp; Pro →
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

export function V2AudienceShell({
  signedOutMain,
  signedOutRail,
  freeMainExtra,
  freeRailBase,
  proMainExtra,
  proRailBase,
}: {
  signedOutMain: ReactNode
  signedOutRail: ReactNode
  freeMainExtra?: ReactNode
  freeRailBase: ReactNode
  proMainExtra?: ReactNode
  proRailBase: ReactNode
}) {
  const effective = useEffectiveAudience()
  const preview = usePreviewAudience()
  const hub = useHubViewer()

  return (
    <>
      <style>{`
        .v2d-shell {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 330px;
          gap: 24px 32px;
          align-items: start;
        }
        .v2d-rail {
          display: flex;
          flex-direction: column;
          gap: 18px;
          min-width: 0;
        }
        .v2d-panel {
          background: #FFFFFF;
          border: 1px solid ${LINE};
          border-radius: 6px;
          padding: 18px 20px;
          min-width: 0;
        }
        .v2d-kicker {
          margin: 0;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: .13em;
          text-transform: uppercase;
          color: #8A8275;
        }
        .v2d-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 9px 15px;
          border-radius: 6px;
          font-size: 13.5px;
          font-weight: 800;
          text-decoration: none;
          cursor: pointer;
          white-space: nowrap;
        }
        .v2d-btn-orange {
          background: ${ORANGE};
          color: #FFFFFF;
          border: 1px solid ${ORANGE};
        }
        .v2d-btn-outline {
          background: #FFFFFF;
          color: ${INK};
          border: 1px solid #D6CFC2;
        }
        .v2d-btn-outline:hover { border-color: ${ORANGE}; color: ${ORANGE}; }
        .v2d-search > div { max-width: none !important; margin: 0 !important; }
        .v2d-search input {
          height: 44px !important;
          border: 1px solid #D6CFC2 !important;
          border-radius: 6px !important;
          font-size: 14.5px !important;
          padding-left: 38px !important;
          background: #FAF8F3 !important;
        }
        .v2d-capacity-row {
          margin-top: 16px;
          padding-top: 14px;
          border-top: 1px solid ${LINE};
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px 24px;
        }
        .v2d-kpi-row {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
        }
        .v2d-kpi {
          background: ${SOFT};
          border-radius: 6px;
          padding: 11px 12px;
          text-decoration: none;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .v2d-kpi:hover .v2d-kpi-val { color: ${ORANGE}; }
        .v2d-kpi-lbl { font-size: 10.5px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: ${MUTE}; }
        .v2d-kpi-val { font-size: 24px; font-weight: 800; color: ${INK}; line-height: 1.1; font-variant-numeric: tabular-nums; }
        .v2d-kpi-sub { font-size: 11.5px; color: ${BODY}; }
        .v2d-row-link {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 8px 0;
          border-top: 1px solid ${LINE};
          font-size: 13.5px;
          font-weight: 700;
          color: ${INK};
          text-decoration: none;
        }
        .v2d-row-link:hover { color: ${ORANGE}; }
        .v2d-release-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          padding: 11px 0;
          border-top: 1px solid ${LINE};
          text-decoration: none;
          color: ${INK};
        }
        .v2d-release-row:hover div:nth-child(2) { color: ${ORANGE}; }
        .v2d-funnel-split {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 20px 28px;
        }
        .v2d-funnel-right {
          padding-left: 24px;
          border-left: 1px solid ${LINE};
        }
        @media (max-width: 1060px) {
          .v2d-shell { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 720px) {
          .v2d-capacity-row, .v2d-funnel-split { grid-template-columns: minmax(0, 1fr); }
          .v2d-funnel-right { padding-left: 0; border-left: 0; padding-top: 16px; border-top: 1px solid ${LINE}; }
          .v2d-kpi-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .v2d-panel { padding: 16px; }
        }
      `}</style>

      <div className="v2d-shell">
        <div style={{ minWidth: 0 }}>
          {effective === 'pro' ? (
            <ProGmMain viewer={hub.viewer} isPreview={preview === 'pro'} extra={proMainExtra} />
          ) : effective === 'free' ? (
            <FreeMemberMain viewer={hub.viewer} isPreview={preview === 'free'} extra={freeMainExtra} />
          ) : (
            signedOutMain
          )}
        </div>

        <aside className="v2d-rail" aria-label="Sidebar">
          {effective === 'pro' ? (
            <ProGmRail viewer={hub.viewer} base={proRailBase} />
          ) : effective === 'free' ? (
            <>
              {hub.viewer?.team && <ClubRailCard team={hub.viewer.team} />}
              {freeRailBase}
            </>
          ) : (
            signedOutRail
          )}
        </aside>
      </div>
    </>
  )
}

export function V2ProShowcaseSlot() {
  const effective = useEffectiveAudience()
  if (effective === 'pro') return null
  return <ProUnlockShowcase mode={effective} />
}

export default function V2UserDesk({
  signedOutHero,
  includeShowcase = false,
}: {
  signedOutHero: ReactNode
  includeShowcase?: boolean
}) {
  const effective = useEffectiveAudience()
  const preview = usePreviewAudience()
  const hub = useHubViewer()

  if (effective === 'pro') {
    return <ProGmMain viewer={hub.viewer} isPreview={preview === 'pro'} />
  }
  if (effective === 'free') {
    return <FreeMemberMain viewer={hub.viewer} isPreview={preview === 'free'} />
  }
  return (
    <>
      {signedOutHero}
      {includeShowcase && <ProUnlockShowcase mode="out" />}
    </>
  )
}
