// MOCKUP (dev only): the Pull-Air Lab on REAL 2026 data, from a snapshot written by scripts/build_pull_air_snapshot.py. Not linked anywhere; the production version would read precomputed tables.
import PullAirMockup from './PullAirMockup'
import league from './league.json'

export const metadata = { title: 'Pull-Air Lab mockup', robots: { index: false, follow: false } }

export default function Page() {
  return <PullAirMockup data={league as never} />
}
