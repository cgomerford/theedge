// Shown by Next.js while this route's data loads (same cue as the in-page Suspense fallbacks).
import BaseTrot from '@/components/BaseTrot'

export default function Loading() {
  return (
    <main style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '48px 32px', minHeight: '60vh' }}>
      <BaseTrot what="the page" />
    </main>
  )
}
