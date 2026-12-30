// src/app/mlb/lab/bullpen/page.tsx
//
// Bullpen Lab (George, 2026-12-10): any club's relay web (who handed the ball to whom, in which innings, situations, pressure and
// handedness) and the MLB view (handedness matching against how clubs shared the high-pressure innings). Choose a club with ?team=<abbrev>,
// a season with ?season=, and open a tab with ?tab= (overview, relay, roles, workload, matchups, velocity, games, finder, mlb).
// PRO ONLY, gated here on the server: signed-out visitors get the sign-up gate; signed-in non-Pro get a locked card with the feature list and
// no numbers. Bullpen data is only read for Pro (DESIGN_SYSTEM 5).
// Reads stored rows only (bullpen_apps / bullpen_people via src/lib/bullpen/data.ts, written by scripts/build_bullpen.py): no live API in render.
// A static route, so it wins over /mlb/lab/[slug].

import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import SignUpGate from '@/components/SignUpGate'
import { ChartFramePreview } from '@/components/pro/previews'
import { ProGateRow } from '@/components/pro/ProGateView'
import BullpenLab from '@/components/bullpen/BullpenLab'
import type { TabKey } from '@/components/bullpen/tabs/OverviewTab'

const TAB_KEYS: TabKey[] = ['overview', 'relay', 'roles', 'workload', 'matchups', 'velocity', 'games', 'finder', 'mlb']
import type { TeamStyle } from '@/components/bullpen/LeagueView'
import { C } from '@/components/team/ui'
import { isSignedIn } from '@/lib/require-signup'
import { isProViewer } from '@/lib/require-pro'
import { MLB_TEAMS } from '@/lib/teams'
import { getBullpenSeasons, getLeagueBullpen, getTeamBullpen, getTeamPas, getLeagueRelievers, getLeagueClubRelief } from '@/lib/bullpen/data'
import { pageMeta } from '@/lib/seo'
import { BreadcrumbSchema } from '@/components/StructuredData'

export const metadata = pageMeta({
  title: 'Bullpen Lab',
  description: 'How every club chained its pitchers through games: who handed the ball to whom, in which innings and situations, and whether relievers came in for the handedness matchup or the high-pressure spots.',
  path: '/mlb/lab/bullpen',
})
export const dynamic = 'force-dynamic'

const FEATURES = [
  'Every club\'s relay web: who handed the ball to whom, and in which innings',
  'Choose any pitcher to see only the games he pitched in, hop by hop',
  'The situations, pressure and handedness behind each handoff, with the club\'s record and each pitcher\'s line',
  'The MLB view: which clubs chased the platoon matchup and which saved their top arms for the high-pressure spots',
]

export default async function BullpenLabPage({ searchParams }: { searchParams: Promise<{ team?: string; season?: string; tab?: string }> }) {
  const shell = (body: React.ReactNode) => (
    <main style={{ minHeight: '100vh', background: C.cream }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: 'Bullpen Lab', path: '/mlb/lab/bullpen' }]} />
      <SiteHeader variant="page" />
      <MLBSubNav />
      <div style={{ maxWidth: 1800, margin: '0 auto', padding: '24px 32px 96px' }}>{body}</div>
    </main>
  )
  if (!(await isSignedIn())) {
    return <SignUpGate title="Sign up to open the Bullpen Lab" blurb="See how every club chained its pitchers through games, and whether its relievers came in for the matchup or the pressure."
      preview={<ChartFramePreview title="Relay web" x="Inning entered" y="Pitchers" />} features={FEATURES} />
  }
  const isPro = await isProViewer()
  if (!isPro) {
    return shell(
      <section style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 24, maxWidth: 900 }}>
        <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>Bullpen Lab · Pro</div>
        <h1 style={{ margin: '4px 0 8px', fontSize: 30, fontWeight: 800, letterSpacing: '-0.01em' }}>How did each club chain its bullpen?</h1>
        <ul style={{ margin: 0, paddingLeft: 18, color: C.body, fontSize: 14, lineHeight: 1.6 }}>{FEATURES.map(f => <li key={f}>{f}</li>)}</ul>
        <ProGateRow tier="member" source="bullpen_lab" lockedLine="The Bullpen Lab is part of Pro." />
      </section>
    )
  }

  const sp = await searchParams
  const team = MLB_TEAMS.find(t => t.abbrev === (sp.team ?? '').toUpperCase()) ?? MLB_TEAMS.find(t => t.abbrev === 'PHI')!
  const seasons = await getBullpenSeasons()
  const asked = Number(sp.season)
  const season = seasons.includes(asked) ? asked : seasons[0] ?? new Date().getFullYear()
  const [data, league] = await Promise.all([getTeamBullpen(season, team.id), getLeagueBullpen(season)])
  // Separate Promise.all (CLAUDE.md 4: never extend a positional destructure): plate appearances and the league reliever table.
  const [pasRows, relievers] = await Promise.all([getTeamPas(season, team.id), getLeagueRelievers(season)])
  // And a third, separate one: each club's whole relief line, for the ranks among the 30 bullpens.
  const [clubRelief] = await Promise.all([getLeagueClubRelief(season)])
  const teams: TeamStyle[] = [...MLB_TEAMS].sort((a, b) => a.name.localeCompare(b.name))
    .map(t => ({ id: t.id, abbrev: t.abbrev, name: t.name, short: t.short, primary: t.primary_color, text: t.text_on_primary }))
  const style = teams.find(t => t.id === team.id)!
  return shell(
    <BullpenLab key={`${team.id}-${season}`} isPro={isPro} team={style} teams={teams} data={data} pasRows={pasRows} relievers={relievers} clubRelief={clubRelief} league={league}
      seasons={seasons} season={season} initialTab={TAB_KEYS.includes(sp.tab as TabKey) ? (sp.tab as TabKey) : 'overview'} />
  )
}
