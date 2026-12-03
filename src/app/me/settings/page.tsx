// src/app/me/settings/page.tsx: Full My x9Lab settings workspace inside the shared sidebar shell.
import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import SettingsPanel from '@/components/me/SettingsPanel'
import { MeSubpageShell } from '@/components/me/v2/MeSidebar'
import { C, GREY, SANS } from '@/components/me/ui'
import { getCurrentSubscriber } from '@/lib/auth'
import { getPlayerFollows } from '@/lib/follows'
import { getEmailFrequency, rulesDigest } from '@/lib/watch-rules'
import { isProViewer } from '@/lib/require-pro'
import { findTeamBySlug } from '@/lib/teams'
import { noindex } from '@/lib/seo'
import { signupHref } from '@/lib/site'

export const metadata = { title: 'Settings · My x9Lab', ...noindex() }
export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function MeSettingsPage() {
  const sub = await getCurrentSubscriber()
  if (!sub) redirect(signupHref('me'))

  const [isPro, emailFreq, digest, follows] = await Promise.all([
    isProViewer(),
    getEmailFrequency(sub.id),
    rulesDigest(sub.id, 1),
    getPlayerFollows(sub.id),
  ])

  const initialTeams = sub.teams
    .map(slug => findTeamBySlug(slug))
    .filter((t): t is NonNullable<typeof t> => Boolean(t))
    .map(t => ({ slug: t.slug, id: t.id, name: t.name, abbrev: t.abbrev }))

  const initialPlayers = follows.map(f => ({ id: f.player_id, name: f.player_name }))

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <MeSubpageShell active="settings" isPro={isPro}>
        <div style={{ maxWidth: 860 }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: GREY }}>My x9Lab</div>
          <h1 style={{ margin: '4px 0 6px', fontSize: 'clamp(28px, 3.6vw, 40px)', fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.05 }}>Settings</h1>
          <p style={{ margin: '0 0 20px', fontSize: 14.5, color: '#5b5347' }}>
            Manage your account, alert emails, followed clubs and players, and local workspace preferences.
          </p>
          <SettingsPanel
            email={sub.email}
            preferencesToken={sub.preferences_token || null}
            isPro={isPro}
            initialEmailFreq={emailFreq ?? 'off'}
            activeRulesCount={digest?.count ?? 0}
            initialTeams={initialTeams}
            primaryTeamSlug={sub.primary_team}
            initialPlayers={initialPlayers}
          />
        </div>
      </MeSubpageShell>
    </main>
  )
}
