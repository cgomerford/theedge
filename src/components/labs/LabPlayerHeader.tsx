'use client'

// Shared Command Header Card for Pitching Lab and Batting Lab.
// Matches /mlb/teams/[slug] and /milb/teams/[slug]: 5px club primary accent stripe,
// real MLB ballpark photo backdrop with warm cream wash, circular centered headshot,
// 5-tile frosted-white KPI strip, and integrated bottom tab rail.

import Link from 'next/link'
import type { ReactNode } from 'react'
import { Headshot } from '@/components/home/Logo'
import { teamLogoUrl } from '@/lib/mlb'

const FONT = 'var(--font-redhat), system-ui, sans-serif'
const SURFACE = '#FFFFFF'
const LINE = '#E7E2D8'
const INK = '#231F1B'
const BODY = '#5B5347'
const MUTE = '#7B7266'
const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'
const COOL_BLUE = '#3F7CC4'

export type LabHeaderKpi = {
  label: string
  value: string
  sub?: string
  tone?: 'ink' | 'orange' | 'blue'
}

export default function LabPlayerHeader({
  labLabel,
  id,
  name,
  teamId,
  teamSlug,
  teamColor,
  teamAbbr,
  teamName,
  facts,
  kpis,
  followSlot,
  changeHref,
  changeLabel,
  tabsSlot,
}: {
  labLabel?: string
  id: number
  name: string
  teamId?: number
  teamSlug?: string
  teamColor?: string
  teamAbbr?: string
  teamName?: string
  facts?: string
  kpis?: LabHeaderKpi[]
  followSlot?: ReactNode
  changeHref: string
  changeLabel: string
  tabsSlot?: ReactNode
}) {
  const season = new Date().getFullYear()
  const accent = teamColor || ORANGE
  const markSrc = teamId ? teamLogoUrl(teamId) : null

  return (
    <header className="lb-header-card">
      <style>{`
        .lb-header-card {
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 12px;
          box-shadow: 0 8px 28px rgba(92, 68, 42, 0.06);
          overflow: hidden;
          font-family: ${FONT};
          font-variant-numeric: tabular-nums;
        }
        .lb-header-stage {
          position: relative;
          overflow: hidden;
        }
        .lb-ballpark-bg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center 48%;
          pointer-events: none;
        }
        .lb-ballpark-wash {
          position: absolute;
          inset: 0;
          background: linear-gradient(
            95deg,
            rgba(250, 248, 243, 0.95) 0%,
            rgba(250, 248, 243, 0.86) 48%,
            rgba(250, 248, 243, 0.7) 100%
          );
          pointer-events: none;
        }
        .lb-header-top {
          position: relative;
          z-index: 1;
          padding: 22px 20px 20px;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }
        .lb-id-row {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 16px 24px;
        }
        .lb-kpi-strip {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }
        .lb-kpi-tile {
          background: rgba(255, 255, 255, 0.91);
          backdrop-filter: blur(6px);
          border: 1px solid rgba(231, 226, 216, 0.95);
          border-radius: 8px;
          padding: 11px 14px;
          min-width: 0;
        }
        .lb-header-tabs {
          padding: 0 20px;
          border-top: 1px solid ${LINE};
          background: ${SURFACE};
        }
        .lb-action-btn {
          display: inline-flex;
          align-items: center;
          min-height: 38px;
          padding: 0 13px;
          border-radius: 6px;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          font-family: ${FONT};
          font-size: 13px;
          font-weight: 800;
          color: ${INK};
          text-decoration: none;
          white-space: nowrap;
          transition: border-color 150ms cubic-bezier(0.23, 1, 0.32, 1), color 150ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .lb-club-link {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          color: ${INK};
          font-weight: 800;
          text-decoration: none;
        }
        @media (hover: hover) and (pointer: fine) {
          .lb-action-btn:hover { border-color: ${ORANGE}; color: ${ORANGE_TEXT}; }
          .lb-club-link:hover { color: ${ORANGE_TEXT}; }
        }
        .lb-action-btn:focus-visible,
        .lb-club-link:focus-visible {
          outline: 2px solid ${ORANGE};
          outline-offset: 2px;
          border-radius: 6px;
        }
        @media (min-width: 640px) {
          .lb-header-top { padding: 26px 28px 22px; }
          .lb-header-tabs { padding: 0 28px; }
          .lb-kpi-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
        @media (min-width: 1024px) {
          .lb-kpi-strip { grid-template-columns: repeat(5, minmax(0, 1fr)); }
        }
      `}</style>

      <div style={{ height: 5, background: accent }} aria-hidden="true" />
      <div className="lb-header-stage">
        {teamSlug && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/images/ballparks/${teamSlug}.jpg`}
              alt=""
              aria-hidden="true"
              className="lb-ballpark-bg"
            />
            <div className="lb-ballpark-wash" aria-hidden="true" />
          </>
        )}

        <div className="lb-header-top">
          <div className="lb-id-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
              <Headshot id={id} name={name} size={74} />
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {labLabel && (
                    <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
                      {labLabel} · {season}
                    </span>
                  )}
                  {facts && (
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: BODY }}>
                      {labLabel ? '· ' : ''}{facts}
                    </span>
                  )}
                </div>
                <h1
                  style={{
                    margin: '3px 0 0',
                    fontSize: 'clamp(26px, 3.2vw, 42px)',
                    fontWeight: 800,
                    letterSpacing: '-0.025em',
                    lineHeight: 1.05,
                    color: INK,
                  }}
                >
                  {name}
                </h1>
                {teamName && (
                  <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, color: BODY }}>
                    {teamSlug ? (
                      <Link href={`/mlb/teams/${teamSlug}`} className="lb-club-link">
                        {markSrc ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={markSrc} alt="" width={20} height={20} style={{ width: 20, height: 20, objectFit: 'contain' }} />
                        ) : null}
                        <span>{teamName}</span>
                      </Link>
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: INK }}>
                        {markSrc ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={markSrc} alt="" width={20} height={20} style={{ width: 20, height: 20, objectFit: 'contain' }} />
                        ) : null}
                        <span>{teamName}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {followSlot}
              <Link href={changeHref} className="lb-action-btn">
                {changeLabel}
              </Link>
            </div>
          </div>

          {kpis && kpis.length > 0 && (
            <div className="lb-kpi-strip">
              {kpis.map(k => (
                <div key={k.label} className="lb-kpi-tile">
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE }}>
                    {k.label}
                  </div>
                  <div
                    style={{
                      fontSize: 23,
                      fontWeight: 800,
                      color: k.tone === 'orange' ? ORANGE_TEXT : k.tone === 'blue' ? COOL_BLUE : INK,
                      marginTop: 2,
                    }}
                  >
                    {k.value}
                  </div>
                  {k.sub && (
                    <div style={{ fontSize: 12, color: MUTE, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {k.sub}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {tabsSlot && <div className="lb-header-tabs">{tabsSlot}</div>}
    </header>
  )
}
