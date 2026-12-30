'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check } from 'lucide-react'
import { useAccount } from '@/components/header/useAccount'
import { C, SANS } from '@/components/team/ui'
import { MLB_TEAMS } from '@/lib/teams'
import { teamLogoUrl } from '@/lib/mlb'
import { FREE_FOLLOW_LIMITS } from '@/lib/pricing'
import { signupHref } from '@/lib/site'

const SORTED_TEAMS = [...MLB_TEAMS].sort((a, b) => a.name.localeCompare(b.name))

export function AffiliateLogo({
  id,
  name,
  abbrev,
  size = 32,
}: {
  id: number
  name: string
  abbrev: string
  size?: number
}) {
  const [broken, setBroken] = useState(false)
  const src = teamLogoUrl(id)

  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 6,
        background: broken ? C.sand : 'transparent',
        border: broken ? `1px solid ${C.line}` : 'none',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        overflow: 'hidden',
      }}
    >
      {broken ? (
        <span style={{ fontSize: 10, fontWeight: 800, color: C.mute, letterSpacing: '0.04em' }}>
          {abbrev.slice(0, 3)}
        </span>
      ) : (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={src}
          alt={name}
          width={size}
          height={size}
          onError={() => setBroken(true)}
          style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
        />
      )}
    </span>
  )
}

export function TeamSwitcher({ currentSlug }: { currentSlug: string }) {
  const router = useRouter()

  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.body }}>
        Club
      </span>
      <select
        aria-label="Switch MLB club"
        value={currentSlug}
        onChange={e => {
          const next = e.target.value
          if (next && next !== currentSlug) {
            router.push(`/mlb/teams/${next}`)
          }
        }}
        style={{
          minHeight: 44,
          padding: '0 12px',
          borderRadius: 6,
          border: `1px solid ${C.lineStrong}`,
          background: C.card,
          color: C.ink,
          fontFamily: SANS,
          fontSize: 13.5,
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        {SORTED_TEAMS.map(t => (
          <option key={t.slug} value={t.slug}>
            {t.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function TeamRailConversionCard({ teamName, teamShort }: { teamName: string; teamShort: string }) {
  const acct = useAccount()

  if (acct.state === 'free' || acct.state === 'pro') return null

  return (
    <aside
      aria-label={`Follow ${teamName} on My x9Lab`}
      style={{
        background: '#FFFDF9',
        border: `1px solid ${C.orangeBorder}`,
        borderTop: `2px solid ${C.orange}`,
        borderRadius: 6,
        padding: '16px 18px',
        fontFamily: SANS,
      }}
    >
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orangeText }}>
        My x9Lab desk
      </div>

      <h2 style={{ margin: '6px 0 0', fontSize: 17, fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.25, color: C.ink }}>
        Track the {teamShort} after every game.
      </h2>

      <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gap: 7 }}>
        {[
          `Follow up to ${FREE_FOLLOW_LIMITS.teams} clubs & ${FREE_FOLLOW_LIMITS.players} players free`,
          'Post-game velocity dip, new pitch & roster alerts',
          'Opens 6 more Batting Lab tabs right away',
        ].map(line => (
          <li key={line} style={{ display: 'flex', alignItems: 'flex-start', gap: 7, fontSize: 12.5, lineHeight: 1.45, color: C.body }}>
            <Check size={14} color={C.orangeText} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>{line}</span>
          </li>
        ))}
      </ul>

      <div style={{ marginTop: 14, display: 'grid', gap: 6 }}>
        <Link
          href={signupHref('team_rail_cta')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            minHeight: 44,
            padding: '0 16px',
            borderRadius: 6,
            background: C.orange,
            color: '#FFFFFF',
            fontFamily: SANS,
            fontSize: 13.5,
            fontWeight: 700,
            textDecoration: 'none',
          }}
        >
          Create free account
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute, textAlign: 'center' }}>
          Email only: no password, no card.
        </div>
      </div>
    </aside>
  )
}

export function PlayerRailConversionCard({ playerName, isPitcher }: { playerName: string; isPitcher: boolean }) {
  const acct = useAccount()

  if (acct.state === 'free' || acct.state === 'pro') return null

  const shortName = playerName.split(' ').slice(-1)[0] || playerName
  const labNote = isPitcher
    ? 'Opens 1 full Pitching Lab look a day (Stuff, Sequencing, Trends)'
    : 'Opens 6 more Batting Lab tabs right away (Contact, Swing, Spray)'

  return (
    <aside
      aria-label={`Follow ${playerName} on My x9Lab`}
      style={{
        background: '#FFFDF9',
        border: `1px solid ${C.orangeBorder}`,
        borderTop: `2px solid ${C.orange}`,
        borderRadius: 6,
        padding: '16px 18px',
        fontFamily: SANS,
      }}
    >
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orangeText }}>
        My x9Lab desk
      </div>

      <h2 style={{ margin: '6px 0 0', fontSize: 17, fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.25, color: C.ink }}>
        Track {shortName} after every game.
      </h2>

      <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gap: 7 }}>
        {[
          `Follow up to ${FREE_FOLLOW_LIMITS.players} players & ${FREE_FOLLOW_LIMITS.teams} clubs free`,
          isPitcher ? 'Post-game velocity, shape & mix alerts' : 'Post-game exit velo, hot-zone & form alerts',
          labNote,
        ].map(line => (
          <li key={line} style={{ display: 'flex', alignItems: 'flex-start', gap: 7, fontSize: 12.5, lineHeight: 1.45, color: C.body }}>
            <Check size={14} color={C.orangeText} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>{line}</span>
          </li>
        ))}
      </ul>

      <div style={{ marginTop: 14, display: 'grid', gap: 6 }}>
        <Link
          href={signupHref('lab_rail_cta')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            minHeight: 44,
            padding: '0 16px',
            borderRadius: 6,
            background: C.orange,
            color: '#FFFFFF',
            fontFamily: SANS,
            fontSize: 13.5,
            fontWeight: 700,
            textDecoration: 'none',
          }}
        >
          Create free account
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute, textAlign: 'center' }}>
          Email only: no password, no card.
        </div>
      </div>
    </aside>
  )
}

export function TeamBottomConversionCard({ teamName, teamShort }: { teamName: string; teamShort: string }) {
  const acct = useAccount()

  if (acct.state === 'free' || acct.state === 'pro') return null

  return (
    <section
      aria-label={`Follow ${teamName} on x9Lab`}
      style={{
        padding: '18px 20px',
        borderRadius: 6,
        background: '#FFFDF9',
        border: `1px solid ${C.orangeBorder}`,
        borderTop: `2px solid ${C.orange}`,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '14px 24px',
        fontFamily: SANS,
      }}
    >
      <div style={{ maxWidth: 680 }}>
        <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orangeText }}>
          My x9Lab desk
        </div>
        <h2 style={{ margin: '5px 0 0', fontSize: 20, fontWeight: 700, letterSpacing: '-0.015em', color: C.ink }}>
          Follow the {teamShort} and every arm on their staff.
        </h2>
        <p style={{ margin: '6px 0 0', fontSize: 13.5, lineHeight: 1.5, color: C.body }}>
          Create a free account in ten seconds (email only, no password, no card) to pin {teamName} to My x9Lab, run automated Watch Rules, and open 6 extra Batting Lab tabs.
        </p>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Link
          href={signupHref('team_bottom_cta')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            minHeight: 44,
            padding: '0 18px',
            borderRadius: 6,
            background: C.orange,
            color: '#FFFFFF',
            fontFamily: SANS,
            fontSize: 13.5,
            fontWeight: 700,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          Create free account
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
        <Link
          href="/mlb/lab/pitch-shape"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            minHeight: 44,
            padding: '0 16px',
            borderRadius: 6,
            background: C.card,
            border: `1px solid ${C.lineStrong}`,
            color: C.ink,
            fontFamily: SANS,
            fontSize: 13.5,
            fontWeight: 700,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          Open Pitch Shape Lab
        </Link>
      </div>
    </section>
  )
}
