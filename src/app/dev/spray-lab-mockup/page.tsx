// MOCKUP (dev only): the Spray Lab with a strike-zone filter, a 3D flight view and a weather simulator, on REAL 2026 balls in play for ten hitters (public/dev/spray-lab-mockup.json, from scripts/build_spray_lab_mockup_snapshot.py). Not linked anywhere.
import SprayLabMockup from './SprayLabMockup'
import league from '../pull-air-mockup/league.json'

export const metadata = { title: 'Spray Lab mockup', robots: { index: false, follow: false } }

export default function Page() {
  return <SprayLabMockup parks={league.parks as never} />
}
