// src/app/me/trends/page.tsx
//
// Player trends (Trend explorer): a dedicated My x9Lab subpage inside the shared left sidebar.
import Link from 'next/link'
import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import { Headshot } from '@/components/home/Logo'
import TrendExplorer from '@/components/me/v2/TrendExplorer'
import { MeSubpageShell } from '@/components/me/v2/MeSidebar'
import { C, CARD, GREY, SANS } from '@/components/me/ui'
import { getCurrentSubscriber } from '@/lib/auth'
import { getPlayerFollows } from '@/lib/follows'
import { getTrendData } from '@/lib/follows/trend-data'
import { getSeasonState } from '@/lib/mlb-home-dashboard'
import { isProViewer } from '@/lib/require-pro'
import { noindex } from '@/lib/seo'
import { signupHref } from '@/lib/site'

export const metadata = { title: 'Player trends · My x9Lab', ...noindex() }
export const dynamic = 'force-dynamic'
export const revalidate = 0

const LEVEL: Record<string, string> = { MLB: 'MLB', AAA: 'Triple-A', AA: 'Double-A', 'A+': 'High-A', A: 'Single-A' }

export default async function TrendsPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const sub = await getCurrentSubscriber()
  if (!sub) redirect(signupHref('me'))
  const isPro = await isProViewer()
  const [sp, follows, seasonState] = await Promise.all([searchParams, getPlayerFollows(sub.id), getSeasonState()])
  const inSeason = seasonState.state === 'regular' || seasonState.state === 'postseason'
  const statsSeason = !inSeason && seasonState.nextStart && seasonState.nextStart.slice(0, 4) === String(seasonState.year) ? seasonState.year - 1 : seasonState.year
  const picked = follows.find(f => String(f.player_id) === sp.p) ?? follows[0] ?? null
  const data = isPro && picked ? await getTrendData(picked.player_id, picked.player_name, statsSeason) : null

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <MeSubpageShell active="trends" isPro={isPro}>
        <style>{`.tr-pick{display:flex;gap:8px;flex-wrap:wrap}`}</style>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: GREY }}>
          My x9Lab · {statsSeason}{inSeason ? '' : ' (last season)'}
        </div>
        <h1 style={{ margin: '4px 0 16px', fontSize: 'clamp(28px, 3.6vw, 40px)', fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.05 }}>
          Player trends
        </h1>

        {follows.length === 0 ? (
          <div style={{ ...CARD, borderRadius: 6, padding: 24, fontSize: 15, color: GREY }}>
            Follow a player first, then his rolling and monthly shape trends appear here.{' '}
            <Link href="/me" style={{ color: C.orange, fontWeight: 800, textDecoration: 'none' }}>Back to Overview</Link>
          </div>
        ) : (
          <>
            <div className="tr-pick" role="navigation" aria-label="Choose a followed player" style={{ marginBottom: 18 }}>
              {follows.map(f => {
                const on = picked?.player_id === f.player_id
                return (
                  <Link
                    key={f.player_id}
                    href={`/me/trends?p=${f.player_id}`}
                    style={{
                      padding: '7px 14px',
                      borderRadius: 6,
                      border: on ? `1.5px solid ${C.ink}` : `1px solid ${C.line}`,
                      background: on ? '#F4F1EA' : '#fff',
                      color: C.ink,
                      fontSize: 13.5,
                      fontWeight: on ? 800 : 600,
                      textDecoration: 'none',
                    }}
                  >
                    {f.player_name}
                  </Link>
                )
              })}
            </div>

            {!isPro ? (
              <section style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: 24 }} aria-label="Player trends, Pro">
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.01em' }}>Trend explorer is Pro</h2>
                <ul style={{ margin: '12px 0 16px', paddingLeft: 18, fontSize: 14, lineHeight: 1.75 }}>
                  <li>Rolling rates for any follow over the last 5, 10 or 20 games, or the season</li>
                  <li>A pitcher&apos;s monthly pitch shape: velocity, break, release and extension</li>
                  <li>Fantasy points per game with a moving average</li>
                  <li>The sample behind every point</li>
                </ul>
                <Link href="/pricing" style={{ display: 'inline-block', background: C.orange, color: '#fff', fontSize: 14, fontWeight: 800, borderRadius: 6, padding: '9px 18px', textDecoration: 'none' }}>
                  Unlock with Pro
                </Link>
              </section>
            ) : !data || !picked ? (
              <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: 24, fontSize: 15, color: GREY }}>
                No {statsSeason} game log on file for {picked?.player_name ?? 'this player'} yet.
              </div>
            ) : (
              <section style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: 'clamp(16px, 2.2vw, 24px)' }} aria-label={`${data.name} trends`}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
                  <Headshot id={data.id} name={data.name} size={56} />
                  <div>
                    <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.015em', lineHeight: 1.1 }}>{data.name}</div>
                    <div style={{ fontSize: 13.5, color: GREY, marginTop: 3 }}>{data.isPitcher ? 'Pitcher' : 'Hitter'} · {LEVEL[data.level]} · {data.games.length} games in {data.season}</div>
                  </div>
                </div>
                <TrendExplorer games={data.games} isPitcher={data.isPitcher} shape={data.shape} />
              </section>
            )}
          </>
        )}
      </MeSubpageShell>
    </main>
  )
}
