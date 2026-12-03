// MOCKUP (dev only): the Pro Dashboard page (the chart creator, Power BI style) on REAL 2026 hitter data from the Pull-Air snapshot (scripts/build_pull_air_snapshot.py). Not linked anywhere.
import DashboardMockup from './DashboardMockup'
import league from '../pull-air-mockup/league.json'

export const metadata = { title: 'Dashboard mockup', robots: { index: false, follow: false } }

export default function Page() {
  return <DashboardMockup hitters={league.hitters as never} season={league.season} />
}
