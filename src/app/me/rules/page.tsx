// src/app/me/rules/page.tsx: Watchlist rules inside the shared My x9Lab sidebar shell.
import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import WatchRulesBoard from '@/components/me/rules/WatchRulesBoard'
import { MeSubpageShell } from '@/components/me/v2/MeSidebar'
import { getCurrentSubscriber } from '@/lib/auth'
import { isProViewer } from '@/lib/require-pro'
import { listRules, getEmailFrequency } from '@/lib/watch-rules'
import { noindex } from '@/lib/seo'
import { signupHref } from '@/lib/site'

export const metadata = { title: 'Watchlist rules · My x9Lab', ...noindex() }
export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function WatchRulesPage() {
  const sub = await getCurrentSubscriber()
  if (!sub) redirect(signupHref('me'))
  const isPro = await isProViewer()
  const [rules, email] = await Promise.all([listRules(sub.id), getEmailFrequency(sub.id)])
  return (
    <main style={{ minHeight: '100vh', background: '#FAF8F3', color: '#1A1A1A', fontFamily: 'var(--font-redhat), system-ui, sans-serif' }}>
      <SiteHeader variant="page" />
      <MeSubpageShell active="rules" isPro={isPro}>
        <WatchRulesBoard isPro={isPro} initialRules={rules} initialEmail={email ?? 'off'} loadFailed={rules === null} />
      </MeSubpageShell>
    </main>
  )
}
