'use client'

// src/components/home/HomeDeviceShowcase.tsx
//
// Real live recordings of x9Lab's My x9Lab dashboard, Team Desk, and MLB League Hub
// playing inside synchronized Tablet (1180x740) and Phone (390x780) hardware frames.
// Zero fake mocks — every pixel is an actual capture of the live site.

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { openSignup } from '@/components/signup/openSignup'
import { C, SANS, DISPLAY } from '@/components/team/ui'
import type { SeasonDoor } from './SeasonDoors'
import type { HubShapeSpotlight } from '@/lib/mlb-hub/types'
import type {
  RedesignBatterPreview,
  RedesignSequencePreview,
} from './HomeRedesignClient'

const BORDER = '#ECE8E0'
const BEZEL = '#1D1A17'
const BEZEL_INNER = '#302B26'

type Mode = 'me' | 'team' | 'hub'

export type HomeDeviceShowcaseProps = {
  year: number
  shapeSpotlight: HubShapeSpotlight | null
  batterPreview: RedesignBatterPreview | null
  sequencePreview: RedesignSequencePreview | null
  doors: SeasonDoor[]
}

const SCENES: {
  key: Mode
  label: string
  sub: string
  tabletVideo: string
  tabletPoster: string
  phoneVideo: string
  phonePoster: string
  href: string
  cta: string
  signupCta?: boolean
}[] = [
  {
    key: 'me',
    label: 'My x9Lab Dashboard',
    sub: 'Real walkthrough of My x9Lab: followed players, form signals, roster transactions, and post-game Watch Rules on tablet and phone.',
    tabletVideo: '/demos/tablet-me.mp4',
    tabletPoster: '/demos/tablet-me.jpg',
    phoneVideo: '/demos/phone-me.mp4',
    phonePoster: '/demos/phone-me.jpg',
    href: '/me',
    cta: 'Sign up for free access here →',
    signupCta: true,
  },
  {
    key: 'team',
    label: '30 MLB Club Desks',
    sub: 'Real walkthrough of the Philadelphia Phillies club desk: stadium header, staff pitch mix, batting/pitching visual labs, and 40-man control.',
    tabletVideo: '/demos/tablet-team.mp4',
    tabletPoster: '/demos/tablet-team.jpg',
    phoneVideo: '/demos/phone-team.mp4',
    phonePoster: '/demos/phone-team.jpg',
    href: '/mlb/teams/phillies',
    cta: 'Explore 30 Club Desks →',
  },
  {
    key: 'hub',
    label: 'MLB League Hub',
    sub: 'Real walkthrough of the MLB Command Center: 30-club standings, pitching & offense visual tabs, CBT payrolls, and 120 MiLB affiliates.',
    tabletVideo: '/demos/tablet-hub.mp4',
    tabletPoster: '/demos/tablet-hub.jpg',
    phoneVideo: '/demos/phone-hub.mp4',
    phonePoster: '/demos/phone-hub.jpg',
    href: '/mlb',
    cta: 'Open MLB League Hub →',
  },
]

export default function HomeDeviceShowcase(_props: HomeDeviceShowcaseProps) {
  void _props
  const [mode, setMode] = useState<Mode>('me')
  const active = SCENES.find(s => s.key === mode) ?? SCENES[0]
  const tabletRef = useRef<HTMLVideoElement | null>(null)
  const phoneRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    for (const el of [tabletRef.current, phoneRef.current]) {
      if (!el) continue
      el.muted = true
      el.currentTime = 0
      el.play().catch(() => {})
    }
  }, [mode])

  return (
    <section
      aria-label="Live recordings of x9Lab on tablet and phone"
      style={{
        background: C.cream,
        borderTop: `1px solid ${BORDER}`,
        borderBottom: `1px solid ${BORDER}`,
        padding: '56px 0 64px',
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <style>{`
        .xds-wrap { max-width: 1200px; margin: 0 auto; padding: 0 24px; }
        .xds-stage {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 244px;
          gap: 24px;
          align-items: end;
        }
        .xds-tablet {
          width: 100%;
          min-width: 0;
          background: ${BEZEL};
          border: 2px solid ${BEZEL_INNER};
          border-radius: 12px !important;
          padding: 10px;
        }
        .xds-tablet-screen {
          position: relative;
          background: #FAF8F3;
          border: 1px solid ${BORDER};
          border-radius: 5px !important;
          overflow: hidden;
          aspect-ratio: 1180 / 740;
          width: 100%;
        }
        .xds-phone {
          width: 100%;
          min-width: 0;
          background: ${BEZEL};
          border: 2px solid ${BEZEL_INNER};
          border-radius: 20px !important;
          padding: 8px;
        }
        .xds-phone-screen {
          position: relative;
          background: #FAF8F3;
          border: 1px solid ${BORDER};
          border-radius: 12px !important;
          overflow: hidden;
          aspect-ratio: 390 / 780;
          width: 100%;
        }
        .xds-poster {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: contain;
          background: #FAF8F3;
          display: block;
          z-index: 1;
        }
        .xds-video {
          position: relative;
          z-index: 2;
          width: 100%;
          height: 100%;
          object-fit: contain;
          background: transparent;
          display: block;
        }
        .xds-tab-btn {
          min-height: 40px;
          padding: 0 16px;
          border-radius: 4px;
          border: 1px solid ${BORDER};
          background: #FFFFFF;
          color: ${C.body};
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
          transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease;
        }
        .xds-tab-btn[data-active="true"] {
          border-color: ${C.orange};
          background: ${C.orangeTint};
          color: ${C.orangeText};
        }
        @media (max-width: 960px) {
          .xds-stage {
            grid-template-columns: minmax(0, 1fr);
            gap: 18px;
          }
          .xds-phone {
            max-width: 290px;
            margin: 0 auto;
          }
        }
        @media (max-width: 600px) {
          .xds-wrap { padding: 0 14px; }
        }
      `}</style>

      <div className="xds-wrap">
        {/* Heading + Scene Switcher */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '14px 24px',
            marginBottom: 24,
          }}
        >
          <div style={{ maxWidth: 620 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 6 }}>
              Real Product Walkthrough · Tablet &amp; Phone
            </div>
            <h2
              style={{
                margin: '0 0 6px',
                fontFamily: DISPLAY,
                fontSize: 'clamp(24px, 3vw, 34px)',
                fontWeight: 900,
                letterSpacing: '-0.025em',
                lineHeight: 1.12,
                color: C.ink,
              }}
            >
              See the real x9Lab workspace in motion.
            </h2>
            <p style={{ margin: 0, fontSize: 14.5, color: C.body, lineHeight: 1.5 }}>
              {active.sub}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Choose live x9Lab recording"
            style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
          >
            {SCENES.map(s => (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={mode === s.key}
                data-active={mode === s.key ? 'true' : 'false'}
                className="xds-tab-btn"
                onClick={() => setMode(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Real Tablet + Phone Video Stage */}
        <div className="xds-stage">
          <div className="xds-tablet" aria-label={`${active.label} on tablet`}>
            <div className="xds-tablet-screen">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={active.tabletPoster} alt={`${active.label} tablet screen`} className="xds-poster" />
              <video
                ref={tabletRef}
                key={active.tabletVideo}
                src={active.tabletVideo}
                poster={active.tabletPoster}
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                className="xds-video"
                aria-label={`Live scrolling recording of ${active.label} on tablet`}
              />
            </div>
          </div>

          <div className="xds-phone" aria-label={`${active.label} on mobile phone`}>
            <div style={{ width: 46, height: 4, background: '#3A352F', borderRadius: 2, margin: '0 auto 7px' }} />
            <div className="xds-phone-screen">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={active.phonePoster} alt={`${active.label} phone screen`} className="xds-poster" />
              <video
                ref={phoneRef}
                key={active.phoneVideo}
                src={active.phoneVideo}
                poster={active.phonePoster}
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                className="xds-video"
                aria-label={`Live scrolling recording of ${active.label} on phone`}
              />
            </div>
          </div>
        </div>

        {/* Clean Action Footer */}
        <div style={{ marginTop: 18, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <span style={{ fontSize: 12.5, color: C.mute }}>
            Recorded directly from live x9Lab pages — no mockups or placeholder numbers.
          </span>
          {active.signupCta ? (
            <button
              type="button"
              onClick={() => openSignup('home_device_showcase')}
              style={{
                border: 'none',
                background: 'transparent',
                padding: 0,
                fontSize: 13.5,
                fontWeight: 800,
                color: C.orangeText,
                cursor: 'pointer',
              }}
            >
              {active.cta}
            </button>
          ) : (
            <Link href={active.href} style={{ fontSize: 13.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
              {active.cta}
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}
