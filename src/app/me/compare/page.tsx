// src/app/me/compare/page.tsx
//
// Compare follows & Season changes: dedicated My x9Lab subpage for side-by-side Savant percentile bar charts (Pro)
// and 30-day vs full-season deltas across every followed player.
import Link from 'next/link'
import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import { Compare, type ToolMember } from '@/components/me/v2/ProTools'
import { MeSubpageShell } from '@/components/me/v2/MeSidebar'
import { C, GREY, NUMS, SANS } from '@/components/me/ui'
import { getCurrentSubscriber } from '@/lib/auth'
import { getPlayerFollows } from '@/lib/follows'
import { getFollowedPlayers } from '@/lib/follows/me-data'
import { getPercentileBlocks } from '@/lib/follows/percentiles'
import { buildCockpit } from '@/lib/gm/cockpit'
import { getSeasonState } from '@/lib/mlb-home-dashboard'
import { playerPath } from '@/lib/player-slug'
import { isProViewer } from '@/lib/require-pro'
import { noindex } from '@/lib/seo'
import { signupHref } from '@/lib/site'

export const metadata = { title: 'Compare follows · My x9Lab', ...noindex() }
export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function MeComparePage() {
  const sub = await getCurrentSubscriber()
  if (!sub) redirect(signupHref('me'))

  const [seasonState, follows, isPro] = await Promise.all([
    getSeasonState(),
    getPlayerFollows(sub.id),
    isProViewer(),
  ])
  const inSeason = seasonState.state === 'regular' || seasonState.state === 'postseason'
  const statsSeason = !inSeason && seasonState.nextStart && seasonState.nextStart.slice(0, 4) === String(seasonState.year)
    ? seasonState.year - 1
    : seasonState.year

  const players = await getFollowedPlayers(follows, statsSeason)
  const blocks = players.length > 0 && isPro
    ? await getPercentileBlocks(players.map(p => ({ id: p.id, isPitcher: p.isPitcher, n: p.seasonN })), statsSeason, true)
    : new Map()
  const cockpit = players.length > 0 && isPro
    ? await buildCockpit(players, blocks, [], true)
    : { members: [], flags: [], gauges: { rating: null, rated: 0, heating: 0, cooling: 0, flags: 0 } }

  const tools: ToolMember[] = isPro
    ? cockpit.members.map(m => ({
        id: m.id,
        name: m.name,
        pct: m.pct.map(r => ({ label: r.label, pct: r.pct })),
        signal: m.signal
          ? { metric: m.signal.metric, direction: m.signal.signal, trend: m.signal.trend, games: m.signal.games, date: m.signal.date }
          : null,
      }))
    : []

  const changeRows = players.filter(p => p.change.n > 0 && p.change.rows)

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <MeSubpageShell active="compare" isPro={isPro}>
        <div style={{ display: 'grid', gap: 18 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: GREY }}>
              My x9Lab · {statsSeason}{inSeason ? '' : ' (last season)'}
            </div>
            <h1 style={{ margin: '4px 0 6px', fontSize: 'clamp(28px, 3.6vw, 40px)', fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.05 }}>
              Compare follows
            </h1>
            <p style={{ margin: 0, fontSize: 14.5, color: '#5b5347', maxWidth: 680 }}>
              Put two to four followed players side by side across every Savant percentile, and review 30-day changes against full-season lines.
            </p>
          </div>

          {/* Side-by-side percentile chart */}
          <section aria-label="Compare Savant percentiles" style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em' }}>Savant percentiles, side by side</h2>
              <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.1em', background: '#f4f1ea', border: `1px solid ${C.line}`, borderRadius: 4, padding: '2px 6px' }}>PRO</span>
            </div>
            {!isPro ? (
              <div style={{ border: '1px dashed #d9d3c6', borderRadius: 6, padding: 16 }}>
                <ul style={{ margin: '0 0 12px', paddingLeft: 18, fontSize: 13.5, lineHeight: 1.7, color: C.ink }}>
                  <li>Choose two to four followed players</li>
                  <li>Every Savant percentile plotted side by side</li>
                  <li>Sample size and source on every chart</li>
                </ul>
                <Link href="/pricing" style={{ display: 'inline-block', background: C.orange, color: '#fff', fontSize: 13, fontWeight: 800, borderRadius: 6, padding: '8px 16px', textDecoration: 'none' }}>
                  Unlock with Pro
                </Link>
              </div>
            ) : players.length === 0 ? (
              <p style={{ margin: 0, fontSize: 14, color: GREY }}>
                Follow at least two players from their pages to compare their percentiles here.
              </p>
            ) : (
              <Compare members={tools} />
            )}
          </section>

          {/* 30-day vs season changes */}
          <section aria-label="Season changes" style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em' }}>Season changes</h2>
              <span style={{ fontSize: 12.5, color: GREY }}>{inSeason ? 'last 30 days vs the season' : `${statsSeason}, pending the new season`}</span>
            </div>
            {changeRows.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13.5, color: GREY, lineHeight: 1.5 }}>
                {inSeason
                  ? 'No followed player has enough recent plate appearances or batters faced to compare yet.'
                  : 'The 30-day comparison returns on Opening Day.'}
              </p>
            ) : (
              changeRows.map(p => (
                <div key={p.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 8, padding: '10px 0', borderTop: `1px solid ${C.line}` }}>
                  <div style={{ minWidth: 0 }}>
                    <Link href={playerPath(p.id, p.name)} style={{ fontWeight: 800, fontSize: 14, color: C.ink, textDecoration: 'none' }}>{p.name}</Link>
                    <div style={{ fontSize: 12.5, color: GREY, marginTop: 3, ...NUMS }}>
                      {p.change.rows!.map(r => (
                        <span key={r.label} style={{ marginRight: 12 }}>{r.label} <b style={{ color: C.ink }}>{r.last30}</b> vs {r.season}</span>
                      ))}
                    </div>
                  </div>
                  <span style={{ fontSize: 11.5, color: '#a89e8c', whiteSpace: 'nowrap', ...NUMS }}>n {p.change.n} {p.change.unit}</span>
                </div>
              ))
            )}
            <p style={{ margin: '12px 0 0', fontSize: 11.5, color: '#a89e8c' }}>
              Compares the last 30 days against full-season figures for followed players with enough plate appearances or batters faced.
            </p>
          </section>
        </div>
      </MeSubpageShell>
    </main>
  )
}
