'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import ManageSubscriptionButton from '@/components/pro/ManageSubscriptionButton'
import { TeamMark } from '@/components/home/Logo'
import { clearLocalRecent } from '@/lib/recent-local'
import { FREE_LIMITS } from '@/lib/follows/config'
import { playerPath } from '@/lib/player-slug'
import { MLB_TEAMS } from '@/lib/teams'
import { PUBLIC_CONTACT_EMAIL } from '@/lib/site'
import type { EmailFrequency } from '@/lib/watch-catalog'
import {
  setPrimaryClubAction,
  toggleClubFollowAction,
  togglePlayerFollowAction,
  updateEmailCadenceAction,
} from '@/app/me/settings/actions'
import { C, GREY, NUMS, SANS } from './ui'

export type SettingsTeam = { slug: string; id: number; name: string; abbrev: string }
export type SettingsPlayer = { id: number; name: string }

const PANEL: React.CSSProperties = {
  background: '#FFFFFF',
  border: `1px solid ${C.line}`,
  borderRadius: 6,
  padding: '20px 22px',
}

const KICKER: React.CSSProperties = {
  margin: 0,
  fontSize: 11,
  fontWeight: 800,
  letterSpacing: '.13em',
  textTransform: 'uppercase',
  color: GREY,
}

const BTN: React.CSSProperties = {
  padding: '8px 13px',
  borderRadius: 6,
  border: `1px solid ${C.line}`,
  background: '#FFFFFF',
  color: C.ink,
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: SANS,
  textDecoration: 'none',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
}

const FREQS: { id: EmailFrequency; label: string; note: string }[] = [
  { id: 'off', label: 'Off', note: 'Bell & My x9Lab only' },
  { id: 'daily', label: 'Daily', note: 'Morning digest after games' },
  { id: 'weekly', label: 'Weekly', note: 'One weekly round-up' },
]

export default function SettingsPanel({
  email,
  preferencesToken,
  isPro,
  initialEmailFreq = 'off',
  activeRulesCount = 0,
  initialTeams = [],
  primaryTeamSlug = null,
  initialPlayers = [],
}: {
  email: string
  preferencesToken: string | null
  isPro: boolean
  initialEmailFreq?: EmailFrequency
  activeRulesCount?: number
  initialTeams?: SettingsTeam[]
  primaryTeamSlug?: string | null
  initialPlayers?: SettingsPlayer[]
}) {
  const [emailFreq, setEmailFreq] = useState<EmailFrequency>(initialEmailFreq)
  const [teams, setTeams] = useState<SettingsTeam[]>(initialTeams)
  const [primary, setPrimary] = useState<string | null>(primaryTeamSlug ?? initialTeams[0]?.slug ?? null)
  const [players, setPlayers] = useState<SettingsPlayer[]>(initialPlayers)
  const [newClub, setNewClub] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const flash = (msg: string) => {
    setErr(null)
    setNotice(msg)
  }

  const onEmailChange = (next: EmailFrequency) => {
    setEmailFreq(next)
    startTransition(async () => {
      const res = await updateEmailCadenceAction(next)
      if (!res.ok) setErr(res.error ?? 'Could not save setting')
      else flash(`Email alerts set to ${next}.`)
    })
  }

  const onRemovePlayer = (p: SettingsPlayer) => {
    startTransition(async () => {
      const res = await togglePlayerFollowAction(p.id, p.name)
      if (!res.ok) {
        setErr(res.error ?? 'Could not unfollow player')
        return
      }
      setPlayers(prev => prev.filter(x => x.id !== p.id))
      flash(`Unfollowed ${p.name}.`)
    })
  }

  const onRemoveClub = (t: SettingsTeam) => {
    startTransition(async () => {
      const res = await toggleClubFollowAction(t.slug)
      if (!res.ok) {
        setErr(res.error ?? 'Could not unfollow club')
        return
      }
      setTeams(prev => {
        const next = prev.filter(x => x.slug !== t.slug)
        if (primary === t.slug) setPrimary(next[0]?.slug ?? null)
        return next
      })
      flash(`Unfollowed ${t.name}.`)
    })
  }

  const onFollowClub = () => {
    if (!newClub) return
    const found = MLB_TEAMS.find(t => t.slug === newClub)
    if (!found) return
    startTransition(async () => {
      const res = await toggleClubFollowAction(found.slug)
      if (!res.ok) {
        setErr(res.error ?? 'Could not follow club')
        return
      }
      setTeams(prev => [...prev, { slug: found.slug, id: found.id, name: found.name, abbrev: found.abbrev }])
      if (!primary) setPrimary(found.slug)
      setNewClub('')
      flash(`Now following ${found.name}.`)
    })
  }

  const onSetPrimary = (slug: string, name: string) => {
    startTransition(async () => {
      const res = await setPrimaryClubAction(slug)
      if (!res.ok) {
        setErr(res.error ?? 'Could not update primary club')
        return
      }
      setPrimary(slug)
      flash(`${name} set as your primary club.`)
    })
  }

  const resetOverviewLayout = () => {
    try { localStorage.removeItem('x9.me.v2.layout') } catch { /* ignore */ }
    flash('My x9Lab Overview module layout reset to default.')
  }

  const clearRecent = () => {
    clearLocalRecent()
    flash('Cleared "Where you were last" browser history.')
  }

  const resetSeen = () => {
    try {
      localStorage.removeItem('x9.me.seen')
      window.dispatchEvent(new Event('x9-seen-changed'))
    } catch { /* ignore */ }
    flash('Reset notification seen markers on this device.')
  }

  const unfollowedClubs = MLB_TEAMS
    .filter(t => !teams.some(x => x.slug === t.slug))
    .sort((a, b) => a.name.localeCompare(b.name))
  const atTeamCap = !isPro && teams.length >= FREE_LIMITS.team

  return (
    <div style={{ display: 'grid', gap: 18, fontFamily: SANS }}>
      {(notice || err) && (
        <div
          role="status"
          style={{
            padding: '11px 14px',
            borderRadius: 6,
            background: '#FFFFFF',
            border: `1px solid ${err ? '#B42318' : C.ink}`,
            fontSize: 13.5,
            fontWeight: 700,
            color: err ? '#B42318' : C.ink,
          }}
        >
          {err ?? notice}
        </div>
      )}

      {/* 1. Account & Subscription */}
      <section style={PANEL} aria-labelledby="set-acct-h">
        <p style={KICKER}>Account &amp; plan</p>
        <h2 id="set-acct-h" style={{ margin: '3px 0 12px', fontSize: 19, fontWeight: 800, color: C.ink }}>
          Profile &amp; billing
        </h2>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '12px 0', borderTop: `1px solid ${C.line}` }}>
          <div>
            <div style={{ fontSize: 12, color: GREY, fontWeight: 700 }}>Email address</div>
            <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, wordBreak: 'break-all' }}>{email}</div>
          </div>
          <span style={{ fontSize: 12, color: GREY }}>Magic-link sign-in (no password)</span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '12px 0', borderTop: `1px solid ${C.line}` }}>
          <div>
            <div style={{ fontSize: 12, color: GREY, fontWeight: 700 }}>Current plan</div>
            <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>{isPro ? 'x9Lab Pro' : 'Free account'}</span>
              <span style={{ fontSize: 11, fontWeight: 700, color: GREY, ...NUMS }}>
                {isPro ? 'Unlimited follows · All labs & alerts' : `${players.length}/${FREE_LIMITS.player} players · ${teams.length}/${FREE_LIMITS.team} clubs`}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {isPro ? (
              <ManageSubscriptionButton style={{ ...BTN, fontWeight: 800 }} />
            ) : (
              <Link href="/pricing" style={{ ...BTN, background: C.orange, borderColor: C.orange, color: '#FFFFFF', fontWeight: 800 }}>
                Upgrade to Pro →
              </Link>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '12px 0 0', borderTop: `1px solid ${C.line}` }}>
          <span style={{ fontSize: 13.5, color: GREY }}>Sign out of x9Lab on this browser.</span>
          <form action="/api/auth/logout" method="POST">
            <button type="submit" style={BTN}>Sign out</button>
          </form>
        </div>
      </section>

      {/* 2. Alerts & Email Schedule */}
      <section style={PANEL} aria-labelledby="set-alerts-h">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <p style={KICKER}>Notifications</p>
            <h2 id="set-alerts-h" style={{ margin: '3px 0 4px', fontSize: 19, fontWeight: 800, color: C.ink }}>
              Watchlist email cadence
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: 13.5, color: GREY }}>
              Choose how often fired Watch Rules are sent to your inbox. Bell notifications on the site stay on regardless.
            </p>
          </div>
          <Link href="/me/rules" style={{ fontSize: 13, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>
            Manage {activeRulesCount} rule{activeRulesCount === 1 ? '' : 's'} →
          </Link>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
          {FREQS.map(f => {
            const on = emailFreq === f.id
            return (
              <button
                key={f.id}
                type="button"
                disabled={pending}
                aria-pressed={on}
                onClick={() => onEmailChange(f.id)}
                style={{
                  textAlign: 'left',
                  padding: '11px 13px',
                  borderRadius: 6,
                  border: on ? `1.5px solid ${C.ink}` : `1px solid ${C.line}`,
                  background: on ? '#F4F1EA' : '#FFFFFF',
                  cursor: 'pointer',
                  fontFamily: SANS,
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 800, color: C.ink }}>{f.label}</div>
                <div style={{ fontSize: 12, color: GREY, marginTop: 2 }}>{f.note}</div>
              </button>
            )
          })}
        </div>
      </section>

      {/* 3. Followed Clubs */}
      <section style={PANEL} aria-labelledby="set-clubs-h">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
          <div>
            <p style={KICKER}>Clubs</p>
            <h2 id="set-clubs-h" style={{ margin: '3px 0 0', fontSize: 19, fontWeight: 800, color: C.ink }}>
              Followed clubs <span style={{ fontSize: 13, fontWeight: 600, color: GREY, ...NUMS }}>({teams.length}{isPro ? '' : ` / ${FREE_LIMITS.team}`})</span>
            </h2>
          </div>
          {preferencesToken && (
            <Link href={`/preferences/${preferencesToken}`} style={{ fontSize: 13, fontWeight: 700, color: GREY, textDecoration: 'underline', textUnderlineOffset: 3 }}>
              Full team picker →
            </Link>
          )}
        </div>

        {teams.length === 0 ? (
          <p style={{ margin: '0 0 12px', fontSize: 13.5, color: GREY }}>No clubs followed yet. Choose one below.</p>
        ) : (
          <div style={{ marginBottom: 14 }}>
            {teams.map(t => {
              const isPrimary = primary === t.slug
              return (
                <div key={t.slug} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '10px 0', borderTop: `1px solid ${C.line}` }}>
                  <Link href={`/mlb/teams/${t.slug}`} style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none', color: C.ink }}>
                    <TeamMark id={t.id} abbr={t.abbrev} size={24} />
                    <b style={{ fontSize: 14.5 }}>{t.name}</b>
                    {isPrimary && (
                      <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', padding: '2px 6px', borderRadius: 4, background: '#F4F1EA', color: C.ink }}>
                        Primary
                      </span>
                    )}
                  </Link>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {!isPrimary && (
                      <button type="button" disabled={pending} onClick={() => onSetPrimary(t.slug, t.name)} style={{ ...BTN, padding: '6px 10px', fontSize: 12 }}>
                        Make primary
                      </button>
                    )}
                    <button type="button" disabled={pending} onClick={() => onRemoveClub(t)} style={{ ...BTN, padding: '6px 10px', fontSize: 12, color: GREY }}>
                      Unfollow
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 12, borderTop: `1px solid ${C.line}`, alignItems: 'center' }}>
          <select
            aria-label="Choose a club to follow"
            value={newClub}
            disabled={atTeamCap || pending}
            onChange={e => setNewClub(e.target.value)}
            style={{ minHeight: 36, padding: '0 10px', border: `1px solid ${C.line}`, borderRadius: 6, background: '#FAF8F3', fontSize: 13.5, color: C.ink, fontFamily: SANS, flex: '1 1 200px', maxWidth: 280 }}
          >
            <option value="">{atTeamCap ? 'Club cap reached on Free (3/3)' : 'Choose an MLB club…'}</option>
            {unfollowedClubs.map(t => <option key={t.slug} value={t.slug}>{t.name}</option>)}
          </select>
          <button
            type="button"
            disabled={!newClub || atTeamCap || pending}
            onClick={onFollowClub}
            style={{ ...BTN, background: newClub && !atTeamCap ? C.ink : '#F4F1EA', color: newClub && !atTeamCap ? '#FFFFFF' : GREY, borderColor: newClub && !atTeamCap ? C.ink : C.line }}
          >
            Follow club
          </button>
          {atTeamCap && (
            <Link href="/pricing" style={{ fontSize: 12.5, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>
              Unlock unlimited clubs →
            </Link>
          )}
        </div>
      </section>

      {/* 4. Followed Players */}
      <section style={PANEL} aria-labelledby="set-players-h">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
          <div>
            <p style={KICKER}>Watchlist</p>
            <h2 id="set-players-h" style={{ margin: '3px 0 0', fontSize: 19, fontWeight: 800, color: C.ink }}>
              Followed players <span style={{ fontSize: 13, fontWeight: 600, color: GREY, ...NUMS }}>({players.length}{isPro ? '' : ` / ${FREE_LIMITS.player}`})</span>
            </h2>
          </div>
          <Link href="/me" style={{ fontSize: 13, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>
            View on Overview →
          </Link>
        </div>

        {players.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13.5, color: GREY }}>
            No players followed yet. Use the search bar in the header to open any MLB or minor-league player page and follow them.
          </p>
        ) : (
          <div>
            {players.map(p => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '9px 0', borderTop: `1px solid ${C.line}` }}>
                <Link href={playerPath(p.id, p.name)} style={{ fontSize: 14.5, fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
                  {p.name}
                </Link>
                <button type="button" disabled={pending} onClick={() => onRemovePlayer(p)} style={{ ...BTN, padding: '5px 10px', fontSize: 12, color: GREY }}>
                  Unfollow
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. Workspace & Browser Preferences */}
      <section style={PANEL} aria-labelledby="set-local-h">
        <p style={KICKER}>This device</p>
        <h2 id="set-local-h" style={{ margin: '3px 0 4px', fontSize: 19, fontWeight: 800, color: C.ink }}>
          Workspace &amp; local data
        </h2>
        <p style={{ margin: '0 0 12px', fontSize: 13.5, color: GREY }}>
          Reset personal layout preferences or history stored on this browser without affecting your account.
        </p>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 10, borderTop: `1px solid ${C.line}` }}>
          <button type="button" onClick={resetOverviewLayout} style={BTN}>Reset Overview module layout</button>
          <button type="button" onClick={clearRecent} style={BTN}>Clear recent history</button>
          <button type="button" onClick={resetSeen} style={BTN}>Reset seen notifications</button>
        </div>
      </section>

      {/* 6. Support & Policies */}
      <section style={PANEL} aria-labelledby="set-help-h">
        <p style={KICKER}>Help</p>
        <h2 id="set-help-h" style={{ margin: '3px 0 8px', fontSize: 18, fontWeight: 800, color: C.ink }}>
          Support &amp; methodology
        </h2>
        <p style={{ margin: '0 0 12px', fontSize: 13.5, color: GREY, lineHeight: 1.5 }}>
          Questions about your account, billing, or a number on the site? Email{' '}
          <a href={`mailto:${PUBLIC_CONTACT_EMAIL}`} style={{ color: C.ink, fontWeight: 800 }}>{PUBLIC_CONTACT_EMAIL}</a>.
        </p>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13, fontWeight: 700 }}>
          <Link href="/how-it-works" style={{ color: C.ink }}>How the numbers work</Link>
          <Link href="/mlb/glossary" style={{ color: C.ink }}>Glossary</Link>
          <Link href="/pricing" style={{ color: C.ink }}>Compare Free &amp; Pro</Link>
          <Link href="/privacy" style={{ color: GREY }}>Privacy</Link>
          <Link href="/terms" style={{ color: GREY }}>Terms</Link>
        </div>
      </section>
    </div>
  )
}
