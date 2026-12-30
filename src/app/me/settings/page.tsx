// src/app/me/settings/page.tsx
//
// Account & Workspace Settings inside the unified Pitching-Lab-style My x9Lab Nerve Centre shell.
import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import SettingsPanel from '@/components/me/SettingsPanel'
import MeDeepLabShell from '@/components/me/nerve/MeDeepLabShell'
import type { NerveHeaderKpi } from '@/components/me/nerve/MeNerveHeader'
import { C, SANS } from '@/components/me/ui'
import { getCurrentSubscriber, type AuthSubscriber } from '@/lib/auth'
import { getPlayerFollows } from '@/lib/follows'
import { resolvePrimaryClub } from '@/lib/me-primary-club'
import { getEmailFrequency, rulesDigest } from '@/lib/watch-rules'
import { isProViewer } from '@/lib/require-pro'
import { findTeamBySlug } from '@/lib/teams'
import { noindex } from '@/lib/seo'
import { signupHref } from '@/lib/site'

export const metadata = { title: 'Settings · My x9Lab', ...noindex() }
export const dynamic = 'force-dynamic'
export const revalidate = 0

async function SettingsBody({ sub }: { sub: AuthSubscriber }) {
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
  const primaryClub = resolvePrimaryClub(sub)
  const freqLabel = emailFreq === 'daily' ? 'Daily' : emailFreq === 'weekly' ? 'Weekly' : 'Off'

  const kpis: NerveHeaderKpi[] = [
    {
      key: 'tier',
      group: 0,
      label: 'Plan',
      value: isPro ? 'Pro' : 'Free',
      sub: isPro ? 'Unlimited follows' : 'Core workspace',
      tone: isPro ? 'orange' : 'ink',
      what: 'Your current x9Lab plan governing follow limits, Compare follows, and Pro watch signals.',
    },
    {
      key: 'follows',
      group: 0,
      label: 'Follows',
      value: `${initialPlayers.length} / ${initialTeams.length}`,
      sub: 'Players / Clubs',
      what: 'Followed MLB and minor league players and MLB clubs pinned to your Nerve Centre.',
    },
    {
      key: 'rules',
      group: 1,
      label: 'Active rules',
      value: String(digest?.count ?? 0),
      sub: 'Watchlist monitors',
      what: 'Number of active Watch Rules currently scanning post-game data for your account.',
    },
    {
      key: 'email',
      group: 1,
      label: 'Alert emails',
      value: freqLabel,
      sub: sub.email,
      what: 'Email delivery schedule for fired Watch Rules and morning desk digests.',
    },
  ]

  return (
    <MeDeepLabShell
      active="settings"
      kicker="My x9Lab · Account and preferences"
      title="Settings"
      subtitle="Manage your account, alert email cadence, primary club theme, followed roster, and workspace preferences."
      isPro={isPro}
      primaryClub={primaryClub}
      groupLabels={['Membership and roster', 'Notifications']}
      kpis={kpis}
      actions={
        sub.preferences_token ? (
          <Link href={`/preferences/${sub.preferences_token}`} className="mn-btn">
            Quick follow picker
          </Link>
        ) : undefined
      }
    >
      <section className="mn-card" aria-label="Workspace settings">
        <div style={{ maxWidth: 880 }}>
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
      </section>
    </MeDeepLabShell>
  )
}

function SettingsFallback() {
  return (
    <div style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '24px 16px 80px', fontFamily: SANS }}>
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderTop: `5px solid ${C.orange}`, borderRadius: 6, padding: '20px 24px' }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>My x9Lab · Settings</div>
        <h1 style={{ margin: '4px 0 0', fontSize: 28, fontWeight: 800, color: C.ink }}>Settings</h1>
        <div style={{ fontSize: 13, color: C.mute, marginTop: 4 }}>Loading account and notification preferences…</div>
      </div>
    </div>
  )
}

export default async function MeSettingsPage() {
  const sub = await getCurrentSubscriber()
  if (!sub) redirect(signupHref('me'))

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <Suspense fallback={<SettingsFallback />}>
        <SettingsBody sub={sub} />
      </Suspense>
    </main>
  )
}
