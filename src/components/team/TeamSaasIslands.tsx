'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Bell, Check } from 'lucide-react'
import { useAccount } from '@/components/header/useAccount'
import { MLB_TEAMS } from '@/lib/teams'
import { teamLogoUrl } from '@/lib/mlb'
import { FREE_FOLLOW_LIMITS } from '@/lib/pricing'
import { signupHref } from '@/lib/site'

const FONT = 'var(--font-redhat), system-ui, sans-serif'
const INK = '#231F1B'
const BODY = '#5B5347'
const MUTE = '#7B7266'
const LINE = '#E7E2D8'
const LINE_STRONG = '#DDD5C7'
const CREAM = '#FAF8F3'
const SURFACE = '#FFFFFF'
const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'
const ORANGE_TINT = '#FFF2EC'
const ORANGE_BORDER = '#FFD4C2'

const SORTED_TEAMS = [...MLB_TEAMS].sort((a, b) => a.name.localeCompare(b.name))

export function AffiliateLogo({
  id,
  name,
  abbrev,
  size = 36,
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
        borderRadius: '50%',
        background: SURFACE,
        border: `1px solid ${LINE}`,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: broken ? 0 : 5,
        flexShrink: 0,
        overflow: 'hidden',
      }}
    >
      {broken ? (
        <span style={{ fontSize: 10, fontWeight: 800, color: MUTE, letterSpacing: '0.04em' }}>
          {abbrev.slice(0, 3)}
        </span>
      ) : (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={src}
          alt={name}
          width={size - 10}
          height={size - 10}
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
      <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: MUTE }}>
        Switch club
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
          minHeight: 38,
          padding: '0 12px',
          borderRadius: 6,
          border: `1px solid ${LINE_STRONG}`,
          background: CREAM,
          color: INK,
          fontFamily: FONT,
          fontSize: 14,
          fontWeight: 800,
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
        background: `linear-gradient(155deg, #FFF3EC 0%, ${SURFACE} 60%, ${CREAM} 100%)`,
        border: `1px solid ${ORANGE_BORDER}`,
        borderRadius: 12,
        padding: 20,
        boxShadow: '0 8px 24px rgba(255, 87, 34, 0.06)',
        fontFamily: FONT,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
        <span
          aria-hidden="true"
          style={{
            width: 30,
            height: 30,
            borderRadius: 6,
            background: ORANGE,
            color: '#FFFFFF',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Bell size={15} />
        </span>
        <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
          My x9Lab personal desk
        </span>
      </div>

      <h2 style={{ margin: '12px 0 0', fontSize: 19, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.2, color: INK }}>
        Track the {teamShort} after every game.
      </h2>

      <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'grid', gap: 8 }}>
        {[
          `Follow up to ${FREE_FOLLOW_LIMITS.teams} clubs & ${FREE_FOLLOW_LIMITS.players} players free`,
          'Post-game velocity dip, new pitch & roster alerts',
          'Opens 6 more Batting Lab tabs right away',
        ].map(line => (
          <li key={line} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13.5, lineHeight: 1.4, color: BODY }}>
            <Check size={15} color={ORANGE} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>{line}</span>
          </li>
        ))}
      </ul>

      <div style={{ marginTop: 16, display: 'grid', gap: 8 }}>
        <Link
          href={signupHref('team_rail_cta')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            minHeight: 44,
            padding: '0 18px',
            borderRadius: 6,
            background: ORANGE,
            color: '#FFFFFF',
            fontFamily: FONT,
            fontSize: 14.5,
            fontWeight: 800,
            textDecoration: 'none',
          }}
        >
          Create free account
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
        <div style={{ fontSize: 12, fontWeight: 600, color: MUTE, textAlign: 'center' }}>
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
        background: `linear-gradient(155deg, #FFF3EC 0%, ${SURFACE} 60%, ${CREAM} 100%)`,
        border: `1px solid ${ORANGE_BORDER}`,
        borderRadius: 12,
        padding: 20,
        boxShadow: '0 8px 24px rgba(255, 87, 34, 0.06)',
        fontFamily: FONT,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
        <span
          aria-hidden="true"
          style={{
            width: 30,
            height: 30,
            borderRadius: 6,
            background: ORANGE,
            color: '#FFFFFF',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Bell size={15} />
        </span>
        <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
          My x9Lab personal desk
        </span>
      </div>

      <h2 style={{ margin: '12px 0 0', fontSize: 19, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.2, color: INK }}>
        Track {shortName} after every game.
      </h2>

      <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'grid', gap: 8 }}>
        {[
          `Follow up to ${FREE_FOLLOW_LIMITS.players} players & ${FREE_FOLLOW_LIMITS.teams} clubs free`,
          isPitcher ? 'Post-game velocity, shape & mix alerts' : 'Post-game exit velo, hot-zone & form alerts',
          labNote,
        ].map(line => (
          <li key={line} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13.5, lineHeight: 1.4, color: BODY }}>
            <Check size={15} color={ORANGE} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>{line}</span>
          </li>
        ))}
      </ul>

      <div style={{ marginTop: 16, display: 'grid', gap: 8 }}>
        <Link
          href={signupHref('lab_rail_cta')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            minHeight: 44,
            padding: '0 18px',
            borderRadius: 6,
            background: ORANGE,
            color: '#FFFFFF',
            fontFamily: FONT,
            fontSize: 14.5,
            fontWeight: 800,
            textDecoration: 'none',
          }}
        >
          Create free account
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
        <div style={{ fontSize: 12, fontWeight: 600, color: MUTE, textAlign: 'center' }}>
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
        marginTop: 24,
        padding: '26px 24px',
        borderRadius: 12,
        background: `linear-gradient(135deg, #FFF3EC 0%, ${SURFACE} 65%, ${CREAM} 100%)`,
        border: `1px solid ${ORANGE_BORDER}`,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px 24px',
        fontFamily: FONT,
      }}
    >
      <div style={{ maxWidth: 680 }}>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
          My x9Lab personal desk
        </div>
        <h2 style={{ margin: '6px 0 0', fontSize: 'clamp(22px, 2.2vw, 28px)', fontWeight: 800, letterSpacing: '-0.02em', color: INK }}>
          Follow the {teamShort} and every arm on their staff.
        </h2>
        <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.5, color: BODY }}>
          Create a free account in ten seconds (email only, no password, no card) to pin {teamName} to My x9Lab, run automated Watch Rules, and open 6 extra Batting Lab tabs.
        </p>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <Link
          href={signupHref('team_bottom_cta')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            minHeight: 46,
            padding: '0 22px',
            borderRadius: 6,
            background: ORANGE,
            color: '#FFFFFF',
            fontFamily: FONT,
            fontSize: 15,
            fontWeight: 800,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          Create free account
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link
          href="/mlb/lab/pitch-shape"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            minHeight: 46,
            padding: '0 18px',
            borderRadius: 6,
            background: SURFACE,
            border: `1px solid ${LINE_STRONG}`,
            color: INK,
            fontFamily: FONT,
            fontSize: 15,
            fontWeight: 800,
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
