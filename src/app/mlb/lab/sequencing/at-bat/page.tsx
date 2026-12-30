// src/app/mlb/lab/sequencing/at-bat/page.tsx
//
// Sequencing Lab → Play an at-bat (SequencingGame): Call the game, Guess the pitch and Free build (AtBatBuilder), with the real at-bats on video. Sign-up gate only, like the rest of the Sequencing Lab. The page renders no data
// on the server: the builder reads /api/mlb/seq-builder (precomputed league_pitch_seq in Cloud SQL) in the browser.
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import SignUpGate from '@/components/SignUpGate'
import { ChartFramePreview } from '@/components/pro/previews'
import SeqSectionNav from '@/components/sequencing-lab/SeqSectionNav'
import SequencingGame from '@/components/sequencing-lab/SequencingGame'
import { isSignedIn } from '@/lib/require-signup'
import { pageMeta } from '@/lib/seo'
import LabComingSoon from '@/components/lab/LabComingSoon'
import { PRERELEASE_HIDDEN } from '@/lib/release-flags'

export const metadata = pageMeta({
  title: 'Play an at-bat · Sequencing Lab',
  description: 'Call an at-bat pitch by pitch against real results, guess what real pitchers threw next, or build an at-bat by hand, with the real at-bats on video.',
  path: '/mlb/lab/sequencing/at-bat',
})
export const dynamic = 'force-dynamic'

export default async function AtBatPage() {
  if (PRERELEASE_HIDDEN) return <LabComingSoon href="/mlb/lab/sequencing" />   // held back from the live site (src/lib/release-flags.ts)
  if (!(await isSignedIn())) {
    return <SignUpGate
      title="Sign up to play an at-bat"
      blurb="Choose a pitch, where it went and what happened, and see what the league threw next, pitch by pitch, with the real at-bats on video."
      preview={<ChartFramePreview title="What came next" x="Pitch 1" y="Pitch 2" />}
      features={['What every MLB pitcher threw next in the same count, hand and hitter side', 'How at-bats that went that way ended', 'Every matching at-bat, replayed and on video']}
    />
  }
  const season = new Date().getFullYear()
  return (
    <main style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)' }}>
      <SiteHeader variant="page" />
      <MLBSubNav />
      <div style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '22px 32px 100px' }}>
        <SeqSectionNav />
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722' }}>Sequencing Lab</div>
        <h1 style={{ margin: '4px 0 6px', fontSize: 'clamp(30px, 5vw, 46px)', fontWeight: 800, letterSpacing: '-0.02em' }}>Play an at-bat</h1>
        <p style={{ margin: '0 0 18px', fontSize: 15, color: '#5b5347', maxWidth: 760 }}>A pitcher and catcher call an at-bat from a plan and from what the hitter shows, and each pitch sets up the next. Call one yourself against what really happened to pitches like yours, or guess what a real pitcher threw.</p>
        <SequencingGame season={season} />
      </div>
    </main>
  )
}
