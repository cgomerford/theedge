'use client'

// src/components/game-cockpit/EditorialGamePreviewClient.tsx
//
// 8-Section Editorial MLB Game Preview + Footer:
//   1. Header (Teams, records, series state, time, park, roof/weather, status chips)
//   2. The Story in Three Lines (Stakes, last game, rematch/matchup angle)
//   3. Where It Will Be Won or Lost (3 numbered keys with hard numbers + anchor links)
//   4. The Pitchers, Side by Side (Season + postseason lines, top 4 pitches, workload, 3 "how he works" lines)
//   5. The Count Card (Signature 12-cell count grid per pitcher with After Fastball / After Breaking Ball + vs RHB / vs LHB)
//   6. Who's Hot, Who's Not (2 hot & 2 cold per lineup + "Streaks predict little on their own.")
//   7. Key Matchup (Most exposed hitter framed by pitch type & hand, not small H2H)
//   8. Bullpens and Park (Availability chips with 3-day pitch counts + 1-line park factor)
//   Footer (Data cut-off, sources, and 3 links into Scout Report sections)

import { useState } from 'react'
import Link from 'next/link'
import { Headshot, TeamMark } from '@/components/home/Logo'
import FollowButton from '@/components/signup/FollowButton'
import { openSignup } from '@/components/signup/openSignup'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { labPath, playerPath } from '@/lib/player-slug'
import { C, DISPLAY, SANS } from '@/components/team/ui'
import PitchTunnelSimulator, { type TunnelPitcher } from './PitchTunnelSimulator'
import ParkSprayCard, { type ParkProfileData } from './ParkSprayCard'
import { PRERELEASE_HIDDEN } from '@/lib/release-flags'

const NAVY = '#0D3B66'
const BORDER = '#ECE8E0'
const BORDER_STRONG = '#DDD7CC'
const INK_RULE = '#1A1A1A'

const COUNT_ROWS = [
  ['0-0', '0-1', '0-2'],
  ['1-0', '1-1', '1-2'],
  ['2-0', '2-1', '2-2'],
  ['3-0', '3-1', '3-2'],
] as const

export type CountCell = {
  code: string
  pct: number
  n: number
  pitches: { code: string; pct: number; n: number; zoneLabel: string | null }[]
}

export type PitcherCountCardData = {
  id: number | null
  name: string
  abbr: string
  hand: 'L' | 'R' | null
  /** counts[split][count] = top pitch + top 4 pitch breakdown in that count */
  counts: {
    vs_rhb: Record<string, CountCell | null>
    vs_lhb: Record<string, CountCell | null>
  }
  /** transitions[split] = top 3 follow-up pitches after fastball or breaking ball */
  afterFastball: {
    vs_rhb: { code: string; pct: number; n: number }[]
    vs_lhb: { code: string; pct: number; n: number }[]
  }
  afterBreaking: {
    vs_rhb: { code: string; pct: number; n: number }[]
    vs_lhb: { code: string; pct: number; n: number }[]
  }
  callouts: string[]
}

export type PreviewPitcherSide = {
  id: number | null
  name: string
  teamName: string
  abbr: string
  teamId: number
  hand: 'L' | 'R' | null
  seasonLine: string
  postseasonLine: string | null
  xwoba: number | null
  xwobaPct: number | null
  ttoPoints: { label: string; woba: number | null; pa: number | null }[]
  recentPitches: { date: string; ip: string; pitches: number }[]
  topPitches: {
    code: string
    usagePct: number | null
    velo: number | null
    whiffPct: number | null
    pitches: number
  }[]
  recentWorkload: string | null
  howHeWorks: string[]
  ttoSummary: string | null
  following: boolean
  atLimit: boolean
}

export type HotColdChip = {
  id: number
  name: string
  windowLabel: string
  recentLine: string
  seasonLine: string
  hot: boolean
}

export type KeyMatchupItem = {
  hitterId: number
  hitterName: string
  hitterTeamAbbr: string
  hitterHand: string | null
  pitcherId: number | null
  pitcherName: string
  pitcherTeamAbbr: string
  pitchCode: string
  headline: string
  detail: string
  hitterWhiffPct: number | null
  hitterXwoba: number | null
  hitterPa: number
  pitcherUsagePct: number | null
  pitcherWhiffPct: number | null
  pitcherVelo: number | null
}

export type BullpenRelieverChip = {
  id: number
  name: string
  pitches3d: number
  status: 'Rested' | 'Used yesterday' | 'Back-to-back'
}

export type PreviewLineupBatter = {
  id: number
  order: number
  name: string
  pos: string
  hand: 'L' | 'R' | 'S' | null
  ops: number | null
  xwoba: number | null
  vsHandOps: number | null
  vsHandPa: number
  h2h: { pa: number; h: number; hr: number; k: number } | null
}

export type PreviewLineupSide = {
  teamId: number
  teamAbbr: string
  teamName: string
  confirmed: boolean
  oppPitcherName: string
  oppHand: 'L' | 'R' | null
  rows: PreviewLineupBatter[]
}

export type EditorialGamePreviewData = {
  slug: string
  gamePk: number
  homeSlug: string | null
  homePrimaryColor: string
  parkIndexNumber: number | null
  viewer: { signedIn: boolean; isPro: boolean }
  awayFollow: { following: boolean; atLimit: boolean }
  homeFollow: { following: boolean; atLimit: boolean }
  away: { id: number; abbr: string; name: string; record: string | null }
  home: { id: number; abbr: string; name: string; record: string | null }
  seriesLabel: string | null
  seriesState: string | null
  timeLabel: string
  dateLabel: string
  venueName: string
  roofNote: string | null
  lineupsConfirmed: boolean
  probablesConfirmed: boolean
  storyLines: string[]
  sectionStories: {
    pitching: string
    countCard: string
    lineups: string
    bullpens: string
  }
  threeKeys: { num: number; text: string; anchor: string; anchorLabel: string }[]
  awayPitcher: PreviewPitcherSide
  homePitcher: PreviewPitcherSide
  awayTunnel: TunnelPitcher
  homeTunnel: TunnelPitcher
  awayCountCard: PitcherCountCardData
  homeCountCard: PitcherCountCardData
  awayLineup: PreviewLineupSide
  homeLineup: PreviewLineupSide
  awayHotCold: HotColdChip[]
  homeHotCold: HotColdChip[]
  keyMatchups: KeyMatchupItem[]
  awayBullpen: BullpenRelieverChip[]
  homeBullpen: BullpenRelieverChip[]
  parkProfile: ParkProfileData
  parkSummary: string
  dataThrough: string | null
}

type PriorMode = 'all' | 'after_fb' | 'after_br'
type HandSplit = 'vs_rhb' | 'vs_lhb'

function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return `rgba(255, 87, 34, ${alpha})`
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function CountCardPanel({ card }: { card: PitcherCountCardData }) {
  const [split, setSplit] = useState<HandSplit>('vs_rhb')
  const [prior, setPrior] = useState<PriorMode>('all')
  const [selectedCount, setSelectedCount] = useState<string>('1-2')

  const cells = card.counts[split]
  const activeCell = cells[selectedCount] ?? cells['0-0'] ?? null
  const activeCountLabel = cells[selectedCount] ? selectedCount : '0-0'
  const seqList =
    prior === 'after_fb'
      ? card.afterFastball[split]
      : prior === 'after_br'
        ? card.afterBreaking[split]
        : []

  return (
    <div
      style={{
        background: '#FFFFFF',
        border: `1px solid ${BORDER}`,
        borderRadius: 10,
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {card.id ? <Headshot id={card.id} name={card.name} size={34} /> : null}
          <div>
            <div style={{ fontSize: 15, fontWeight: 900, color: C.ink }}>{card.name}</div>
            <div style={{ fontSize: 11.5, color: C.mute }}>
              {card.abbr}{card.hand ? ` · ${card.hand}HP` : ''} · Interactive 12-Count Heat Grid
            </div>
          </div>
        </div>

        {/* Batter Hand Toggle */}
        <div style={{ display: 'inline-flex', border: `1px solid ${BORDER_STRONG}`, borderRadius: 4, overflow: 'hidden' }}>
          {(
            [
              { id: 'vs_rhb', label: 'vs RHB' },
              { id: 'vs_lhb', label: 'vs LHB' },
            ] as const
          ).map(h => (
            <button
              key={h.id}
              type="button"
              onClick={() => setSplit(h.id)}
              style={{
                minHeight: 36,
                padding: '0 12px',
                border: 'none',
                background: split === h.id ? INK_RULE : '#FFFFFF',
                color: split === h.id ? '#FFFFFF' : C.body,
                fontSize: 12,
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: SANS,
              }}
            >
              {h.label}
            </button>
          ))}
        </div>
      </div>

      {/* Prior Pitch Sequence Tabs (Editorial Underline Strip) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, borderBottom: `1px solid ${BORDER}` }}>
        {(
          [
            { id: 'all', label: 'All counts' },
            { id: 'after_fb', label: 'After a fastball' },
            { id: 'after_br', label: 'After a breaking ball' },
          ] as const
        ).map(p => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPrior(p.id)}
            style={{
              minHeight: 40,
              padding: '0 2px',
              marginBottom: -1,
              border: 'none',
              borderBottom: prior === p.id ? `2px solid ${C.orange}` : '2px solid transparent',
              background: 'transparent',
              color: prior === p.id ? C.ink : C.mute,
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
              fontFamily: SANS,
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Conditional Top-3 Follow-Up Visual Bars when toggled */}
      {prior !== 'all' && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 6,
            background: C.cream,
            border: `1px solid ${BORDER}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.orangeText }}>
            {prior === 'after_fb' ? 'Next pitch after a fastball' : 'Next pitch after a breaking ball'} ({split === 'vs_rhb' ? 'vs RHB' : 'vs LHB'})
          </div>
          {seqList.length > 0 ? (
            <div style={{ display: 'grid', gap: 6 }}>
              {seqList.slice(0, 3).map(item => (
                <div key={item.code} style={{ display: 'grid', gridTemplateColumns: '104px minmax(0, 1fr) 78px', alignItems: 'center', gap: 8, fontSize: 12 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800, color: C.ink, overflow: 'hidden', whiteSpace: 'nowrap' }}>
                    <span aria-hidden style={{ width: 8, height: 8, borderRadius: 2, background: pitchColor(item.code), flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{pitchLabel(item.code)}</span>
                  </span>
                  <div style={{ height: 8, background: '#E5DFD3', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, item.pct)}%`, height: '100%', background: pitchColor(item.code) }} />
                  </div>
                  <span style={{ textAlign: 'right', color: C.ink, fontWeight: 800, whiteSpace: 'nowrap' }}>
                    {Math.round(item.pct)}% <span style={{ color: C.mute, fontWeight: 600 }}>(n={item.n})</span>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <span style={{ fontSize: 12.5, color: C.mute }}>Insufficient sequence sample for this split.</span>
          )}
        </div>
      )}

      {/* Interactive 12-Cell Count Heat Grid + Tap-to-Inspect Drawer */}
      <div className="egp-count-split">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
          {COUNT_ROWS.flat().map(ct => {
            const cell = cells[ct]
            const color = cell ? pitchColor(cell.code) : BORDER_STRONG
            const isSelected = ct === activeCountLabel
            const alpha = !cell ? 0 : cell.pct >= 65 ? 0.2 : cell.pct >= 45 ? 0.13 : 0.07
            return (
              <button
                key={ct}
                type="button"
                onClick={() => setSelectedCount(ct)}
                style={{
                  textAlign: 'left',
                  minHeight: 62,
                  background: cell ? hexAlpha(color, alpha) : C.cream,
                  border: `1px solid ${isSelected ? INK_RULE : BORDER}`,
                  borderRadius: 6,
                  padding: '7px 8px',
                  minWidth: 0,
                  cursor: 'pointer',
                  fontFamily: SANS,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 10.5, fontWeight: 800, color: isSelected ? C.ink : C.mute, width: '100%' }}>
                  <span>{ct}</span>
                  <span>{cell ? `n=${cell.n}` : '-'}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 900, color: C.ink, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}>
                  {cell && <span aria-hidden style={{ width: 7, height: 7, borderRadius: 2, background: color, flexShrink: 0 }} />}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{cell ? pitchLabel(cell.code) : 'No sample'}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, width: '100%' }}>
                  <div style={{ flex: 1, height: 3, background: 'rgba(26,26,26,0.1)', borderRadius: 2, overflow: 'hidden' }}>
                    {cell && <div style={{ width: `${Math.min(100, cell.pct)}%`, height: '100%', background: color }} />}
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 800, color: cell && cell.pct >= 55 ? C.orangeText : C.ink }}>
                    {cell ? `${Math.round(cell.pct)}%` : ''}
                  </span>
                </div>
              </button>
            )
          })}
        </div>

        {/* Selected Count Inspector */}
        <div
          style={{
            background: C.cream,
            border: `1px solid ${BORDER}`,
            borderRadius: 8,
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.ink }}>
                {activeCountLabel} Count · {split === 'vs_rhb' ? 'vs RHB' : 'vs LHB'}
              </span>
              <span style={{ fontSize: 11, color: activeCell && activeCell.n < 15 ? C.orangeText : C.mute, fontWeight: 700 }}>
                {activeCell ? `n = ${activeCell.n}${activeCell.n < 15 ? ' (small sample)' : ''}` : 'No sample'}
              </span>
            </div>

            {activeCell && activeCell.pitches.length > 0 ? (
              <div style={{ display: 'grid', gap: 8 }}>
                {activeCell.pitches.slice(0, 4).map(p => (
                  <div key={p.code} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800, color: C.ink }}>
                        <span aria-hidden style={{ width: 8, height: 8, borderRadius: 2, background: pitchColor(p.code) }} />
                        {pitchLabel(p.code)}
                      </span>
                      <span style={{ fontWeight: 800, color: C.ink }}>
                        {Math.round(p.pct)}% <span style={{ color: C.mute, fontWeight: 600 }}>({p.n})</span>
                      </span>
                    </div>
                    <div style={{ height: 6, background: '#E5DFD3', borderRadius: 3, overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(100, p.pct)}%`, height: '100%', background: pitchColor(p.code) }} />
                    </div>
                    {p.zoneLabel && (
                      <div style={{ fontSize: 10.5, color: C.mute }}>Most frequent target: {p.zoneLabel}</div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: C.mute }}>Tap any count cell to inspect the pitch breakdown.</div>
            )}
          </div>

          <div style={{ fontSize: 11, color: C.mute, borderTop: `1px solid ${BORDER}`, paddingTop: 8 }}>
            Tap any cell on the 4x3 grid to inspect pitch mix and target location.
          </div>
        </div>
      </div>

      {/* Plain-English Callouts */}
      {card.callouts.length > 0 && (
        <ul style={{ margin: 0, padding: '8px 0 0 16px', borderTop: `1px solid ${BORDER}`, display: 'grid', gap: 4, fontSize: 12.5, color: C.body, lineHeight: 1.45 }}>
          {card.callouts.slice(0, 3).map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function EditorialGamePreviewClient({ data }: { data: EditorialGamePreviewData }) {
  const relieverTone = (status: BullpenRelieverChip['status']) => {
    if (status === 'Back-to-back') return { bg: C.orangeTint, fg: C.orangeText, bd: C.orangeBorder }
    if (status === 'Used yesterday') return { bg: '#EAF2FB', fg: NAVY, bd: '#C9DDF3' }
    return { bg: '#E6F5EE', fg: '#137959', bd: '#BFE4D3' }
  }

  return (
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums', display: 'flex', flexDirection: 'column', gap: 24, paddingTop: 14, paddingBottom: 32 }}>
      <style>{`
        .egp-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; align-items: start; }
        .egp-keys { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
        .egp-hc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
        .egp-hero-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
        .egp-count-split { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.85fr); gap: 12px; align-items: stretch; }
        .egp-bp-park { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(320px, 0.95fr); gap: 18px; align-items: start; }
        @media (max-width: 1380px) {
          .egp-count-split { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 1240px) {
          .egp-bp-park { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .egp-bp-park > :last-child { grid-column: 1 / -1; }
        }
        .egp-ballpark-bg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center 48%;
          pointer-events: none;
        }
        .egp-ballpark-wash {
          position: absolute;
          inset: 0;
          background: linear-gradient(
            95deg,
            rgba(250, 248, 243, 0.95) 0%,
            rgba(250, 248, 243, 0.86) 48%,
            rgba(250, 248, 243, 0.68) 100%
          );
          pointer-events: none;
        }
        .egp-hero-tile {
          background: rgba(255, 255, 255, 0.90);
          backdrop-filter: blur(6px);
          border: 1px solid rgba(231, 226, 216, 0.95);
          border-radius: 8px;
          padding: 10px 12px;
          min-width: 0;
        }
        .egp-story-lead {
          margin: 0 0 12px;
          font-size: 14.5px;
          line-height: 1.55;
          color: #4A433A;
          max-width: 920px;
        }
        @media (max-width: 960px) {
          .egp-two, .egp-keys, .egp-bp-park { grid-template-columns: minmax(0, 1fr); }
          .egp-bp-park > :last-child { grid-column: auto; }
          .egp-hero-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 560px) {
          .egp-hc-grid { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>

      {/* ══════════════════════════════════════════════════════════════════
          1. STADIUM HERO HEADER — Ballpark Photo + Teams, Records, Context & Story
          ══════════════════════════════════════════════════════════════════ */}
      <section
        aria-label="Game preview header"
        style={{
          background: '#FFFFFF',
          border: `1px solid ${BORDER}`,
          borderRadius: 12,
          overflow: 'hidden',
        }}
      >
        <div style={{ height: 5, background: data.homePrimaryColor || C.orange }} aria-hidden="true" />
        <div style={{ position: 'relative', overflow: 'hidden', padding: '22px 24px' }}>
          {data.homeSlug && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/images/ballparks/${data.homeSlug}.jpg`}
                alt=""
                aria-hidden="true"
                className="egp-ballpark-bg"
              />
              <div className="egp-ballpark-wash" aria-hidden="true" />
            </>
          )}

          <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                  <span style={{ width: 42, height: 42, borderRadius: '50%', background: '#FFFFFF', border: `1px solid ${BORDER}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                    <TeamMark id={data.away.id} abbr={data.away.abbr} size={28} />
                  </span>
                  <span>
                    <b style={{ fontSize: 18, color: C.ink, display: 'block', lineHeight: 1.1 }}>{data.away.name}</b>
                    {data.away.record && <span style={{ fontSize: 12.5, color: C.mute, fontWeight: 700 }}>{data.away.record}</span>}
                  </span>
                </span>
                <span style={{ fontSize: 12, fontWeight: 900, letterSpacing: '0.1em', color: C.mute, textTransform: 'uppercase' }}>at</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                  <span style={{ width: 42, height: 42, borderRadius: '50%', background: '#FFFFFF', border: `1px solid ${BORDER}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                    <TeamMark id={data.home.id} abbr={data.home.abbr} size={28} />
                  </span>
                  <span>
                    <b style={{ fontSize: 18, color: C.ink, display: 'block', lineHeight: 1.1 }}>{data.home.name}</b>
                    {data.home.record && <span style={{ fontSize: 12.5, color: C.mute, fontWeight: 700 }}>{data.home.record}</span>}
                  </span>
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', fontSize: 12, fontWeight: 800 }}>
                <span style={{ color: data.lineupsConfirmed ? '#137959' : C.mute }}>
                  {data.lineupsConfirmed ? 'Lineups posted' : 'Lineups pending'}
                </span>
                <span style={{ color: BORDER_STRONG }}>·</span>
                <span style={{ color: data.probablesConfirmed ? '#137959' : C.mute }}>
                  {data.probablesConfirmed ? 'Probables confirmed' : 'Probables TBA'}
                </span>
              </div>
            </div>

            <div style={{ fontSize: 13.5, color: C.body, display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontWeight: 600 }}>
              {data.seriesLabel && <b style={{ color: C.orangeText }}>{data.seriesLabel}</b>}
              {data.seriesState && <b style={{ color: C.ink }}>{data.seriesState}</b>}
              <span>{data.dateLabel} · {data.timeLabel}</span>
              <span>
                {data.venueName}
                {data.roofNote ? ` (${data.roofNote})` : ''}
              </span>
            </div>

            {/* 4-Tile Matchup Snapshot Strip over Ballpark Photo */}
            <div className="egp-hero-kpis">
              <a href="#pitching-matchup" className="egp-hero-tile" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.mute }}>
                  {data.away.abbr} Probable
                </div>
                <div style={{ fontSize: 15, fontWeight: 900, color: C.ink, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {data.awayPitcher.name}
                </div>
                <div style={{ fontSize: 11.5, color: C.body, marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {data.awayPitcher.seasonLine}
                </div>
              </a>

              <a href="#pitching-matchup" className="egp-hero-tile" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.mute }}>
                  {data.home.abbr} Probable
                </div>
                <div style={{ fontSize: 15, fontWeight: 900, color: C.ink, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {data.homePitcher.name}
                </div>
                <div style={{ fontSize: 11.5, color: C.body, marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {data.homePitcher.seasonLine}
                </div>
              </a>

              <a href="#lineups-h2h" className="egp-hero-tile" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.mute }}>
                  Lineups &amp; H2H
                </div>
                <div style={{ fontSize: 15, fontWeight: 900, color: C.ink, marginTop: 2 }}>
                  {data.awayLineup.rows.length} vs {data.homeLineup.rows.length} Batters
                </div>
                <div style={{ fontSize: 11.5, color: C.orangeText, fontWeight: 700, marginTop: 1 }}>
                  Jump to 1–9 orders ↓
                </div>
              </a>

              <a href="#bullpens" className="egp-hero-tile" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.mute }}>
                  Ballpark Environment
                </div>
                <div style={{ fontSize: 15, fontWeight: 900, color: C.ink, marginTop: 2 }}>
                  {data.parkIndexNumber != null ? `${Math.round(data.parkIndexNumber)} Run Index` : data.venueName}
                </div>
                <div style={{ fontSize: 11.5, color: C.body, marginTop: 1 }}>
                  {data.parkIndexNumber != null ? '100 = MLB average' : data.roofNote ?? 'Ballpark profile'}
                </div>
              </a>
            </div>

            {/* Hero Follow & Account CTA Bar */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                paddingTop: 4,
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <FollowButton
                  kind="team"
                  refId={String(data.away.id)}
                  name={data.away.name}
                  signedIn={data.viewer.signedIn}
                  following={data.awayFollow.following}
                  atLimit={data.awayFollow.atLimit}
                  isPro={data.viewer.isPro}
                />
                <FollowButton
                  kind="team"
                  refId={String(data.home.id)}
                  name={data.home.name}
                  signedIn={data.viewer.signedIn}
                  following={data.homeFollow.following}
                  atLimit={data.homeFollow.atLimit}
                  isPro={data.viewer.isPro}
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                {!data.viewer.signedIn ? (
                  <button
                    type="button"
                    onClick={() => openSignup('game_preview_hero')}
                    style={{
                      minHeight: 38,
                      padding: '0 14px',
                      borderRadius: 6,
                      border: 'none',
                      background: C.orange,
                      color: '#FFFFFF',
                      fontSize: 12.5,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Create free account to follow &amp; unlock zone maps
                  </button>
                ) : !data.viewer.isPro ? (
                  <Link
                    href="/pricing"
                    style={{
                      minHeight: 38,
                      padding: '0 14px',
                      borderRadius: 6,
                      background: C.orange,
                      color: '#FFFFFF',
                      fontSize: 12.5,
                      fontWeight: 800,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                  >
                    Upgrade to Pro · Full zone maps &amp; sequencing →
                  </Link>
                ) : PRERELEASE_HIDDEN ? null : (   // the Game Plan is held back from the live site for now (src/lib/release-flags.ts)
                  <Link
                    href={`/mlb/lab/sequencing/game-plan/${data.gamePk}`}
                    style={{
                      minHeight: 38,
                      padding: '0 14px',
                      borderRadius: 6,
                      background: NAVY,
                      color: '#FFFFFF',
                      fontSize: 12.5,
                      fontWeight: 800,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                  >
                    Open Full Sequencing Game Plan →
                  </Link>
                )}
              </div>
            </div>

            {/* ════════════════════════════════════════════════════════════
                2. THE STORY IN THREE LINES (Structured Facts Only)
                ════════════════════════════════════════════════════════════ */}
            <div style={{ background: 'rgba(255,255,255,0.88)', border: `1px solid ${BORDER}`, borderRadius: 8, padding: '12px 14px' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 5 }}>
                The Story in Three Lines
              </div>
              <div style={{ display: 'grid', gap: 4, fontSize: 14.5, lineHeight: 1.5, color: C.ink, fontWeight: 600 }}>
                {data.storyLines.map((line, i) => (
                  <p key={i} style={{ margin: 0 }}>{line}</p>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════════
          3. WHERE IT WILL BE WON OR LOST (3 Numbered Keys + Anchor Links)
          ══════════════════════════════════════════════════════════════════ */}
      <section aria-label="Where this game will be won or lost">
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 20, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
            Where it will be won or lost
          </h2>
          <span style={{ fontSize: 12, color: C.mute }}>Three deciding matchups</span>
        </div>
        <div className="egp-keys">
          {data.threeKeys.map(k => (
            <div
              key={k.num}
              style={{
                background: '#FFFFFF',
                border: `1px solid ${BORDER}`,
                borderRadius: 10,
                padding: '16px 18px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div>
                <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 6 }}>
                  Key 0{k.num}
                </div>
                <p style={{ margin: 0, fontSize: 14.5, fontWeight: 700, lineHeight: 1.48, color: C.ink }}>
                  {k.text}
                </p>
              </div>
              <a href={k.anchor} style={{ fontSize: 12.5, fontWeight: 800, color: NAVY, textDecoration: 'none' }}>
                {k.anchorLabel} ↓
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════════
          4. THE PITCHERS, SIDE BY SIDE
          ══════════════════════════════════════════════════════════════════ */}
      <section id="pitching-matchup" aria-label="Probable pitchers side by side" style={{ scrollMarginTop: 72 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 20, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
            The probable pitchers, side by side
          </h2>
          <span style={{ fontSize: 12, color: C.mute }}>Top 4 pitches · workload · how he works</span>
        </div>
        <p className="egp-story-lead">{data.sectionStories.pitching}</p>

        <div className="egp-two">
          {[data.awayPitcher, data.homePitcher].map(p => (
            <article
              key={`${p.abbr}-${p.name}`}
              style={{
                background: '#FFFFFF',
                border: `1px solid ${BORDER}`,
                borderRadius: 10,
                padding: '18px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  {p.id ? <Headshot id={p.id} name={p.name} size={52} /> : <TeamMark id={p.teamId} abbr={p.abbr} size={40} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 18, fontWeight: 900, color: C.ink }}>
                      {p.id ? (
                        <Link href={labPath('pitching', p.id, p.name)} style={{ color: 'inherit', textDecoration: 'none' }}>
                          {p.name}
                        </Link>
                      ) : (
                        p.name
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, color: C.mute }}>
                      {p.teamName}{p.hand ? ` · ${p.hand}HP` : ''}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {p.id && (
                    <FollowButton
                      kind="player"
                      refId={String(p.id)}
                      name={p.name}
                      signedIn={data.viewer.signedIn}
                      following={p.following}
                      atLimit={p.atLimit}
                      isPro={data.viewer.isPro}
                    />
                  )}
                  {p.id && (
                    <Link href={labPath('pitching', p.id, p.name)} style={{ fontSize: 12, fontWeight: 800, color: C.orangeText, textDecoration: 'none', whiteSpace: 'nowrap' }}>
                      Pitching Lab →
                    </Link>
                  )}
                </div>
              </div>

              <div style={{ display: 'grid', gap: 4, background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 8, padding: '10px 12px', fontSize: 13 }}>
                <div>
                  <span style={{ color: C.mute, fontWeight: 700 }}>Season: </span>
                  <b style={{ color: C.ink }}>{p.seasonLine}</b>
                </div>
                {p.postseasonLine && (
                  <div>
                    <span style={{ color: C.orangeText, fontWeight: 800 }}>Postseason: </span>
                    <b style={{ color: C.ink }}>{p.postseasonLine}</b>
                  </div>
                )}
              </div>

              {/* Visual Aid 1: Contact Allowed (xwOBA) MLB Percentile Bar */}
              {p.xwoba != null && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 11.5, marginBottom: 4 }}>
                    <span style={{ fontWeight: 800, color: C.ink }}>Contact allowed (xwOBA)</span>
                    <span style={{ fontWeight: 800, color: p.xwobaPct != null && p.xwobaPct >= 70 ? C.orangeText : p.xwobaPct != null && p.xwobaPct <= 35 ? NAVY : C.ink }}>
                      {p.xwoba.toFixed(3).replace(/^0/, '')}
                      {p.xwobaPct != null ? ` · ${p.xwobaPct}th MLB pct` : ''}
                    </span>
                  </div>
                  <div style={{ position: 'relative', height: 10, background: '#EDE9E0', borderRadius: 4, overflow: 'hidden' }}>
                    <div
                      aria-hidden
                      style={{
                        position: 'absolute',
                        left: '50%',
                        top: 0,
                        bottom: 0,
                        width: 1,
                        background: '#8A8275',
                        zIndex: 2,
                      }}
                    />
                    {p.xwobaPct != null && (
                      <div
                        style={{
                          width: `${Math.max(4, Math.min(100, p.xwobaPct))}%`,
                          height: '100%',
                          background: p.xwobaPct >= 70 ? C.orange : p.xwobaPct <= 35 ? NAVY : '#7E766B',
                          borderRadius: 4,
                        }}
                      />
                    )}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: C.mute, marginTop: 2 }}>
                    <span>0th (hard contact)</span>
                    <span>50th MLB avg</span>
                    <span>99th (weakest contact)</span>
                  </div>
                </div>
              )}

              {/* Visual Aid 2: Proportional Pitch-Mix Stacked Bar + Arsenal Bars */}
              {p.topPitches.length > 0 && (
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                    Pitch mix · usage, velocity &amp; whiff rate
                  </div>
                  <div style={{ display: 'flex', height: 10, borderRadius: 4, overflow: 'hidden', gap: 1, marginBottom: 8 }} aria-hidden>
                    {p.topPitches
                      .filter(pt => pt.usagePct != null && pt.usagePct > 0)
                      .map(pt => (
                        <span
                          key={pt.code}
                          title={`${pitchLabel(pt.code)} ${pt.usagePct?.toFixed(0)}%`}
                          style={{ width: `${pt.usagePct}%`, background: pitchColor(pt.code) }}
                        />
                      ))}
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                    <tbody>
                      {p.topPitches.map(pt => (
                        <tr key={pt.code} style={{ borderTop: `1px solid ${BORDER}` }}>
                          <td style={{ padding: '6px 0', fontWeight: 800, color: C.ink, whiteSpace: 'nowrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ width: 8, height: 8, borderRadius: 2, background: pitchColor(pt.code), flexShrink: 0 }} />
                              {pitchLabel(pt.code)}
                            </span>
                          </td>
                          <td style={{ padding: '6px 4px', textAlign: 'right', color: C.body }}>
                            {pt.usagePct != null ? `${pt.usagePct.toFixed(0)}%` : '-'}
                          </td>
                          <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 700, color: C.ink, whiteSpace: 'nowrap' }}>
                            {pt.velo != null ? `${pt.velo.toFixed(1)} mph` : '-'}
                          </td>
                          <td style={{ padding: '6px 0 6px 6px', width: 98 }}>
                            {pt.whiffPct != null ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                                <div style={{ width: 42, height: 6, background: '#EDE9E0', borderRadius: 3, overflow: 'hidden' }}>
                                  <div
                                    style={{
                                      width: `${Math.min(100, (pt.whiffPct / 50) * 100)}%`,
                                      height: '100%',
                                      background: pt.whiffPct >= 30 ? C.orange : NAVY,
                                    }}
                                  />
                                </div>
                                <span style={{ fontWeight: 800, color: pt.whiffPct >= 30 ? C.orangeText : C.ink, minWidth: 34, textAlign: 'right' }}>
                                  {pt.whiffPct.toFixed(0)}%
                                </span>
                              </div>
                            ) : (
                              <div style={{ textAlign: 'right', color: C.mute }}>-</div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Visual Aid 3: Times Through Order & Recent Pitch Workload Mini-Charts */}
              {(p.ttoPoints.some(t => t.woba != null) || p.recentPitches.length > 0) && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12, paddingTop: 6 }}>
                  {p.ttoPoints.some(t => t.woba != null) && (
                    <div style={{ background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 8, padding: '10px 12px' }}>
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>
                        Times through order (wOBA vs .315 avg)
                      </div>
                      <div style={{ display: 'grid', gap: 6 }}>
                        {p.ttoPoints.map(t => {
                          const w = t.woba
                          const pctW = w != null ? Math.min(100, Math.max(8, ((w - 0.18) / 0.27) * 100)) : 0
                          const avgPos = ((0.315 - 0.18) / 0.27) * 100
                          return (
                            <div key={t.label} style={{ display: 'grid', gridTemplateColumns: '32px minmax(0, 1fr) 42px', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
                              <span style={{ fontWeight: 800, color: C.mute }}>{t.label}</span>
                              <div style={{ position: 'relative', height: 8, background: '#E5DFD3', borderRadius: 3 }}>
                                <div aria-hidden style={{ position: 'absolute', left: `${avgPos}%`, top: -2, bottom: -2, width: 1, background: '#6E665C' }} />
                                {w != null && (
                                  <div
                                    style={{
                                      width: `${pctW}%`,
                                      height: '100%',
                                      borderRadius: 3,
                                      background: w >= 0.340 ? C.orange : w <= 0.290 ? '#137959' : NAVY,
                                    }}
                                  />
                                )}
                              </div>
                              <span style={{ textAlign: 'right', fontWeight: 800, color: w != null && w >= 0.340 ? C.orangeText : C.ink }}>
                                {w != null ? w.toFixed(3).replace(/^0/, '') : '-'}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {p.recentPitches.length > 0 && (
                    <div style={{ background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 8, padding: '10px 12px' }}>
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>
                        Recent pitch workload (100p line)
                      </div>
                      <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', gap: 8, height: 54, paddingTop: 12 }}>
                        <div
                          aria-hidden
                          style={{
                            position: 'absolute',
                            left: 0,
                            right: 0,
                            bottom: `${(100 / 115) * 42}px`,
                            borderTop: '1px dashed #9B9285',
                          }}
                        />
                        {p.recentPitches.map((rp, idx) => {
                          const h = Math.max(6, Math.min(42, (rp.pitches / 115) * 42))
                          return (
                            <div key={`${rp.date}-${idx}`} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, minWidth: 0 }}>
                              <span style={{ fontSize: 10, fontWeight: 800, color: C.ink }}>{rp.pitches}</span>
                              <div
                                style={{
                                  width: '100%',
                                  maxWidth: 26,
                                  height: h,
                                  background: rp.pitches >= 95 ? C.orange : NAVY,
                                  borderRadius: '3px 3px 0 0',
                                }}
                              />
                              <span style={{ fontSize: 9.5, color: C.mute, whiteSpace: 'nowrap' }}>{rp.ip} IP</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Recent Workload Text */}
              {p.recentWorkload && (
                <div style={{ fontSize: 12.5, color: C.body }}>
                  <b style={{ color: C.ink }}>Last outing:</b> {p.recentWorkload}
                </div>
              )}

              {/* Three "How He Works" Lines */}
              {p.howHeWorks.length > 0 && (
                <div style={{ paddingTop: 10, borderTop: `1px solid ${BORDER}` }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY, marginBottom: 6 }}>
                    How he works
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 16, display: 'grid', gap: 4, fontSize: 13, color: C.body, lineHeight: 1.45 }}>
                    {p.howHeWorks.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════════
          4B. ANIMATED PITCH TUNNEL & LATE BREAK SIMULATOR
          ══════════════════════════════════════════════════════════════════ */}
      <PitchTunnelSimulator awayPitcher={data.awayTunnel} homePitcher={data.homeTunnel} />

      {/* ══════════════════════════════════════════════════════════════════
          5. THE COUNT CARD (Signature 12-Cell Visual)
          ══════════════════════════════════════════════════════════════════ */}
      <section id="count-card" aria-label="12-cell count sequencing card" style={{ scrollMarginTop: 72 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 20, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
              The count card
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: C.mute }}>
              Most likely pitch in every count, split by batter side. Toggle &ldquo;after a fastball&rdquo; or &ldquo;after a breaking ball&rdquo; for conditional sequencing.
            </p>
          </div>
        </div>
        <div className="egp-two">
          <CountCardPanel card={data.awayCountCard} />
          <CountCardPanel card={data.homeCountCard} />
        </div>

        {/* Mid-Page Context-Aware Conversion & Follow Band */}
        <div
          style={{
            marginTop: 14,
            background: '#FFFFFF',
            border: `1px solid ${BORDER}`,
            borderRadius: 10,
            padding: '14px 18px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ minWidth: 0, maxWidth: 680 }}>
            <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
              {!data.viewer.signedIn ? 'Free x9Lab Account' : !data.viewer.isPro ? 'x9Lab Pro' : 'Pro Matchup Tools'}
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: C.ink, marginTop: 2 }}>
              {!data.viewer.signedIn
                ? 'Want pitch-location heatmaps and live alerts when these pitchers hit 2-strike counts? Create a free account to follow players and open your daily zone look.'
                : !data.viewer.isPro
                  ? 'Unlock full 13-zone attack heatmaps, unlimited count sequencing filters, and custom watch rules for every player in this game.'
                  : 'Pro access active. Jump straight into the full interactive Sequencing Game Plan or Scout Report.'}
            </div>
          </div>
          {!data.viewer.signedIn ? (
            <button
              type="button"
              onClick={() => openSignup('game_preview_mid')}
              style={{
                minHeight: 40,
                padding: '0 16px',
                borderRadius: 6,
                border: 'none',
                background: C.orange,
                color: '#FFFFFF',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Create free account →
            </button>
          ) : !data.viewer.isPro ? (
            <Link
              href="/pricing"
              style={{
                minHeight: 40,
                padding: '0 16px',
                borderRadius: 6,
                background: C.orange,
                color: '#FFFFFF',
                fontSize: 13,
                fontWeight: 800,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                whiteSpace: 'nowrap',
              }}
            >
              Upgrade to Pro →
            </Link>
          ) : (
            <Link
              href={`/mlb/${data.slug}/scout-report`}
              style={{
                minHeight: 40,
                padding: '0 16px',
                borderRadius: 6,
                background: NAVY,
                color: '#FFFFFF',
                fontSize: 13,
                fontWeight: 800,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                whiteSpace: 'nowrap',
              }}
            >
              Open Full Scout Report →
            </Link>
          )}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════════
          5B. BATTER LINEUPS & HEAD-TO-HEAD MATCHUPS
          ══════════════════════════════════════════════════════════════════ */}
      <section id="lineups-h2h" aria-label="Batter lineups and head-to-head matchups" style={{ scrollMarginTop: 72 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 20, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
            Batter lineups &amp; head-to-head
          </h2>
          <span style={{ fontSize: 12, color: C.mute }}>Season OPS · xwOBA · vs opposing hand · career H2H (PA · H · HR · K)</span>
        </div>
        <p className="egp-story-lead">{data.sectionStories.lineups}</p>

        {/* Visual Aid 4: Lineup Avg xwOBA & Handedness Comparison Strip */}
        {(data.awayLineup.rows.length > 0 || data.homeLineup.rows.length > 0) && (() => {
          const avgXw = (rows: PreviewLineupBatter[]) => {
            const vals = rows.map(r => r.xwoba).filter((v): v is number => v != null)
            return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null
          }
          const sides = [
            { label: data.away.abbr, name: data.away.name, xw: avgXw(data.awayLineup.rows), rows: data.awayLineup.rows, color: C.orange },
            { label: data.home.abbr, name: data.home.name, xw: avgXw(data.homeLineup.rows), rows: data.homeLineup.rows, color: NAVY },
          ]
          const avgPos = ((0.315 - 0.25) / 0.15) * 100
          return (
            <div className="egp-two" style={{ marginBottom: 14 }}>
              <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 10, padding: '14px 16px' }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute, marginBottom: 10 }}>
                  Lineup contact quality (avg xwOBA vs .315 MLB avg)
                </div>
                <div style={{ display: 'grid', gap: 8 }}>
                  {sides.map(s => {
                    const pctW = s.xw != null ? Math.min(100, Math.max(8, ((s.xw - 0.25) / 0.15) * 100)) : 0
                    return (
                      <div key={s.label} style={{ display: 'grid', gridTemplateColumns: '42px minmax(0, 1fr) 48px', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                        <b style={{ color: C.ink }}>{s.label}</b>
                        <div style={{ position: 'relative', height: 10, background: '#EDE9E0', borderRadius: 4 }}>
                          <div aria-hidden style={{ position: 'absolute', left: `${avgPos}%`, top: -2, bottom: -2, width: 1, background: '#6E665C' }} />
                          {s.xw != null && <div style={{ width: `${pctW}%`, height: '100%', background: s.color, borderRadius: 4 }} />}
                        </div>
                        <b style={{ textAlign: 'right', color: C.ink }}>{s.xw != null ? s.xw.toFixed(3).replace(/^0/, '') : '-'}</b>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 10, padding: '14px 16px' }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute, marginBottom: 10 }}>
                  Lineup handedness split (LHB / Switch / RHB)
                </div>
                <div style={{ display: 'grid', gap: 8 }}>
                  {sides.map(s => {
                    const tot = Math.max(1, s.rows.length)
                    const lCount = s.rows.filter(r => r.hand === 'L').length
                    const sCount = s.rows.filter(r => r.hand === 'S').length
                    const rCount = s.rows.filter(r => r.hand === 'R').length
                    return (
                      <div key={s.label} style={{ display: 'grid', gridTemplateColumns: '42px minmax(0, 1fr) 92px', alignItems: 'center', gap: 8, fontSize: 12 }}>
                        <b style={{ color: C.ink }}>{s.label}</b>
                        <div style={{ display: 'flex', height: 10, borderRadius: 4, overflow: 'hidden', gap: 1, background: '#EDE9E0' }}>
                          {lCount > 0 && <span style={{ width: `${(lCount / tot) * 100}%`, background: C.orange }} title={`${lCount} LHB`} />}
                          {sCount > 0 && <span style={{ width: `${(sCount / tot) * 100}%`, background: '#137959' }} title={`${sCount} Switch`} />}
                          {rCount > 0 && <span style={{ width: `${(rCount / tot) * 100}%`, background: NAVY }} title={`${rCount} RHB`} />}
                        </div>
                        <span style={{ textAlign: 'right', color: C.mute, fontSize: 11.5, whiteSpace: 'nowrap' }}>
                          {lCount}L · {sCount}S · {rCount}R
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )
        })()}

        <div className="egp-two">
          {[data.awayLineup, data.homeLineup].map(side => {
            const fmt3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
            const handLabel = side.oppHand === 'L' ? 'vs LHP' : side.oppHand === 'R' ? 'vs RHP' : 'vs Hand'
            return (
              <div
                key={side.teamAbbr}
                style={{
                  background: '#FFFFFF',
                  border: `1px solid ${BORDER}`,
                  borderRadius: 10,
                  overflow: 'hidden',
                  minWidth: 0,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '12px 16px',
                    background: C.cream,
                    borderBottom: `1px solid ${BORDER}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <TeamMark id={side.teamId} abbr={side.teamAbbr} size={22} />
                    <div>
                      <b style={{ fontSize: 14.5, color: C.ink }}>{side.teamName}</b>
                      <div style={{ fontSize: 11.5, color: C.mute }}>
                        vs {side.oppPitcherName} · {side.confirmed ? 'Confirmed lineup' : 'Expected lineup'}
                      </div>
                    </div>
                  </div>
                </div>

                {side.rows.length > 0 ? (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${BORDER}`, color: C.mute, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                          <th style={{ padding: '8px 8px 8px 14px', textAlign: 'left', width: 24 }}>#</th>
                          <th style={{ padding: '8px 8px', textAlign: 'left', position: 'sticky', left: 0, background: '#FFFFFF' }}>Batter</th>
                          <th style={{ padding: '8px 6px', textAlign: 'center' }}>B</th>
                          <th style={{ padding: '8px 6px', textAlign: 'right' }}>OPS</th>
                          <th style={{ padding: '8px 6px', textAlign: 'right' }}>xwOBA</th>
                          <th style={{ padding: '8px 6px', textAlign: 'right' }}>{handLabel}</th>
                          <th style={{ padding: '8px 14px 8px 6px', textAlign: 'right', whiteSpace: 'nowrap' }}>H2H</th>
                        </tr>
                      </thead>
                      <tbody>
                        {side.rows.map(b => {
                          const h2hText = !b.h2h
                            ? '—'
                            : b.h2h.pa === 0
                              ? '0 PA'
                              : `${b.h2h.h}-${b.h2h.pa} (${b.h2h.hr} HR, ${b.h2h.k} K)${b.h2h.pa < 10 ? '*' : ''}`
                          return (
                            <tr key={b.id} style={{ borderTop: `1px solid ${BORDER}` }}>
                              <td style={{ padding: '7px 8px 7px 14px', color: C.mute, fontWeight: 700 }}>{b.order}</td>
                              <td style={{ padding: '7px 8px', position: 'sticky', left: 0, background: '#FFFFFF', whiteSpace: 'nowrap' }}>
                                <Link href={playerPath(b.id, b.name)} style={{ color: C.ink, fontWeight: 800, textDecoration: 'none' }}>
                                  {b.name}
                                </Link>
                                <span style={{ marginLeft: 5, fontSize: 11, color: C.mute }}>{b.pos}</span>
                              </td>
                              <td style={{ padding: '7px 6px', textAlign: 'center', color: C.mute, fontWeight: 700 }}>{b.hand ?? '—'}</td>
                              <td style={{ padding: '7px 6px', textAlign: 'right', fontWeight: 800, color: C.ink }}>{fmt3(b.ops)}</td>
                              <td style={{ padding: '7px 6px', textAlign: 'right', color: b.xwoba != null && b.xwoba >= 0.350 ? C.orangeText : C.body, fontWeight: b.xwoba != null && b.xwoba >= 0.350 ? 800 : 600 }}>
                                {fmt3(b.xwoba)}
                              </td>
                              <td style={{ padding: '7px 6px', textAlign: 'right', color: C.body, whiteSpace: 'nowrap' }}>
                                {b.vsHandOps != null ? `${fmt3(b.vsHandOps)}${b.vsHandPa < 25 ? '*' : ''}` : '—'}
                              </td>
                              <td style={{ padding: '7px 14px 7px 6px', textAlign: 'right', color: b.h2h && b.h2h.pa >= 10 ? C.ink : C.mute, fontWeight: b.h2h && b.h2h.pa >= 10 ? 700 : 500, whiteSpace: 'nowrap', fontSize: 11.5 }}>
                                {h2hText}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ padding: '14px 16px', fontSize: 13, color: C.mute }}>
                    Lineup not yet posted for {side.teamName}.
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <p style={{ margin: '8px 0 0', fontSize: 11.5, color: C.mute }}>
          * Small sample size (under 10 career H2H PA or under 25 split PA). Read with caution alongside pitch-type exposure below.
        </p>
      </section>

      {/* ══════════════════════════════════════════════════════════════════
          6. WHO'S HOT, WHO'S NOT
          ══════════════════════════════════════════════════════════════════ */}
      <section id="hot-cold" aria-label="Hot and cold hitters per lineup" style={{ scrollMarginTop: 72 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 20, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
            Who&apos;s hot, who&apos;s not
          </h2>
          <span style={{ fontSize: 12, color: C.mute }}>Two hot and two cold per lineup · vs. season baseline</span>
        </div>

        <div className="egp-two">
          {[
            { team: data.away, chips: data.awayHotCold },
            { team: data.home, chips: data.homeHotCold },
          ].map(({ team, chips }) => (
            <div
              key={team.abbr}
              style={{
                background: '#FFFFFF',
                border: `1px solid ${BORDER}`,
                borderRadius: 10,
                padding: '16px 18px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <TeamMark id={team.id} abbr={team.abbr} size={22} />
                <b style={{ fontSize: 14.5, color: C.ink }}>{team.name}</b>
              </div>
              {chips.length > 0 ? (
                <div className="egp-hc-grid">
                  {chips.map(ch => (
                    <Link
                      key={ch.id}
                      href={playerPath(ch.id, ch.name)}
                      style={{
                        display: 'block',
                        padding: '10px 12px',
                        borderRadius: 8,
                        background: C.cream,
                        border: `1px solid ${ch.hot ? C.orangeBorder : '#C9DDF3'}`,
                        textDecoration: 'none',
                        color: 'inherit',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                        <b style={{ fontSize: 13.5, color: C.ink }}>{ch.name}</b>
                        <span style={{ fontSize: 10, fontWeight: 900, textTransform: 'uppercase', color: ch.hot ? C.orangeText : NAVY }}>
                          {ch.hot ? 'HOT' : 'COLD'}
                        </span>
                      </div>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: ch.hot ? C.orangeText : NAVY, marginTop: 3 }}>
                        {ch.recentLine}
                      </div>
                      <div style={{ fontSize: 11.5, color: C.mute, marginTop: 2 }}>
                        {ch.windowLabel} · Season: {ch.seasonLine}
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 13, color: C.mute }}>Lineup hot/cold splits populate once lineups are posted.</div>
              )}
            </div>
          ))}
        </div>
        <p style={{ margin: '8px 0 0', fontSize: 12.5, fontStyle: 'italic', color: C.mute }}>
          Streaks predict little on their own.
        </p>
      </section>

      {/* ══════════════════════════════════════════════════════════════════
          7. KEY MATCHUP (Framed by Pitch Type & Hand, Not Small H2H)
          ══════════════════════════════════════════════════════════════════ */}
      {data.keyMatchups.length > 0 && (
        <section id="key-matchup" aria-label="Key pitch-type matchup" style={{ scrollMarginTop: 72 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 20, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
              Key matchup
            </h2>
            <span style={{ fontSize: 12, color: C.mute }}>Framed by pitch type &amp; hand, not tiny head-to-head samples</span>
          </div>

          <div className="egp-two">
            {data.keyMatchups.map((km, i) => (
              <article
                key={i}
                style={{
                  background: '#FFFFFF',
                  border: `1px solid ${BORDER}`,
                  borderRadius: 10,
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Headshot id={km.hitterId} name={km.hitterName} size={36} />
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 900, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                        <span aria-hidden style={{ width: 8, height: 8, borderRadius: 2, background: pitchColor(km.pitchCode), flexShrink: 0 }} />
                        <span>{km.hitterTeamAbbr} vs {km.pitcherName} · {pitchLabel(km.pitchCode)}</span>
                      </div>
                      <div style={{ fontSize: 15, fontWeight: 900, color: C.ink, lineHeight: 1.3 }}>
                        {km.headline}
                      </div>
                    </div>
                  </div>
                  {km.pitcherId && <Headshot id={km.pitcherId} name={km.pitcherName} size={36} />}
                </div>

                {/* Dual Diverging Benchmark Scales vs MLB Average */}
                <div style={{ display: 'grid', gap: 8, background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 8, padding: '10px 12px' }}>
                  {km.hitterWhiffPct != null && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 3 }}>
                        <span style={{ fontWeight: 800, color: C.ink }}>{km.hitterName} Whiff% vs {pitchLabel(km.pitchCode)}</span>
                        <span style={{ fontWeight: 900, color: km.hitterWhiffPct >= 30 ? C.orangeText : NAVY }}>
                          {km.hitterWhiffPct.toFixed(0)}% (MLB avg 25%)
                        </span>
                      </div>
                      <div style={{ position: 'relative', height: 8, background: '#E5DFD3', borderRadius: 3 }}>
                        <div aria-hidden style={{ position: 'absolute', left: '50%', top: -2, bottom: -2, width: 1, background: '#6E665C' }} />
                        <div style={{ width: `${Math.min(100, (km.hitterWhiffPct / 50) * 100)}%`, height: '100%', background: km.hitterWhiffPct >= 30 ? C.orange : NAVY, borderRadius: 3 }} />
                      </div>
                    </div>
                  )}
                  {km.hitterXwoba != null && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 3 }}>
                        <span style={{ fontWeight: 800, color: C.ink }}>{km.hitterName} xwOBA vs {pitchLabel(km.pitchCode)}</span>
                        <span style={{ fontWeight: 900, color: km.hitterXwoba <= 0.290 ? NAVY : km.hitterXwoba >= 0.350 ? C.orangeText : C.ink }}>
                          {km.hitterXwoba.toFixed(3).replace(/^0/, '')} (MLB avg .315)
                        </span>
                      </div>
                      <div style={{ position: 'relative', height: 8, background: '#E5DFD3', borderRadius: 3 }}>
                        <div aria-hidden style={{ position: 'absolute', left: `${((0.315 - 0.18) / 0.28) * 100}%`, top: -2, bottom: -2, width: 1, background: '#6E665C' }} />
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(6, ((km.hitterXwoba - 0.18) / 0.28) * 100))}%`,
                            height: '100%',
                            background: km.hitterXwoba <= 0.290 ? NAVY : km.hitterXwoba >= 0.350 ? C.orange : '#7E766B',
                            borderRadius: 3,
                          }}
                        />
                      </div>
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: C.mute }}>
                    Sample: n = {km.hitterPa} PA{km.hitterPa < 25 ? ' (small sample)' : ''}
                    {km.pitcherVelo != null ? ` · Pitcher avg ${km.pitcherVelo.toFixed(1)} mph` : ''}
                    {km.pitcherUsagePct != null ? `, ${km.pitcherUsagePct.toFixed(0)}% usage` : ''}
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: 13.5, color: C.body, lineHeight: 1.5 }}>
                  {km.detail}
                </p>
                <div style={{ display: 'flex', gap: 14, fontSize: 12, fontWeight: 800, paddingTop: 6, borderTop: `1px solid ${BORDER}` }}>
                  <Link href={labPath('batting', km.hitterId, km.hitterName)} style={{ color: C.orangeText, textDecoration: 'none' }}>
                    {km.hitterName} Batting Lab →
                  </Link>
                  {km.pitcherId && (
                    <Link href={labPath('pitching', km.pitcherId, km.pitcherName)} style={{ color: NAVY, textDecoration: 'none' }}>
                      {km.pitcherName} Pitching Lab →
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          8. BULLPENS AND PARK
          ══════════════════════════════════════════════════════════════════ */}
      <section id="bullpens" aria-label="Bullpen availability and park factor" style={{ scrollMarginTop: 72 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 20, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
            Bullpens and park
          </h2>
          <span style={{ fontSize: 12, color: C.mute }}>Availability &amp; pitches thrown over the last three days</span>
        </div>
        <p className="egp-story-lead">{data.sectionStories.bullpens}</p>

        <div className="egp-bp-park">
          {[
            { team: data.away, rows: data.awayBullpen },
            { team: data.home, rows: data.homeBullpen },
          ].map(({ team, rows }) => (
            <div
              key={team.abbr}
              style={{
                background: '#FFFFFF',
                border: `1px solid ${BORDER}`,
                borderRadius: 10,
                padding: '16px 18px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <TeamMark id={team.id} abbr={team.abbr} size={22} />
                <b style={{ fontSize: 14.5, color: C.ink }}>{team.name} Bullpen</b>
              </div>
              {rows.length > 0 ? (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: `1px solid ${BORDER}`, color: C.mute, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                      <th style={{ padding: '6px 0', textAlign: 'left' }}>Reliever</th>
                      <th style={{ padding: '6px 8px', textAlign: 'left' }}>Availability</th>
                      <th style={{ padding: '6px 0', textAlign: 'right' }}>3-Day Pitches</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 8).map(r => {
                      const tone = relieverTone(r.status)
                      return (
                        <tr key={r.id} style={{ borderTop: `1px solid ${BORDER}` }}>
                          <td style={{ padding: '7px 0', fontWeight: 800 }}>
                            <Link href={labPath('pitching', r.id, r.name)} style={{ color: C.ink, textDecoration: 'none' }}>
                              {r.name}
                            </Link>
                          </td>
                          <td style={{ padding: '7px 8px', fontWeight: 800, color: tone.fg, fontSize: 12 }}>
                            {r.status}
                          </td>
                          <td style={{ padding: '7px 0', textAlign: 'right', width: 110 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                              <div style={{ width: 52, height: 6, background: '#EDE9E0', borderRadius: 3, overflow: 'hidden' }}>
                                <div
                                  style={{
                                    width: `${Math.min(100, (r.pitches3d / 60) * 100)}%`,
                                    height: '100%',
                                    background: r.status === 'Back-to-back' ? C.orange : r.status === 'Used yesterday' ? NAVY : '#137959',
                                  }}
                                />
                              </div>
                              <span style={{ fontWeight: 700, color: C.body, minWidth: 26, textAlign: 'right' }}>{r.pitches3d}</span>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              ) : (
                <div style={{ fontSize: 13, color: C.mute }}>No relief pitches recorded in the last three days. Full bullpen rested.</div>
              )}
            </div>
          ))}

          {/* Column 3: Visual Ballpark Outfield Spray & Run Profile */}
          <ParkSprayCard park={data.parkProfile} />
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════════
          FOOTER — Data Cut-Off, Sources, and 3 Scout Report Section Links
          ══════════════════════════════════════════════════════════════════ */}
      <footer
        style={{
          background: '#FFFFFF',
          border: `1px solid ${BORDER}`,
          borderRadius: 10,
          padding: '16px 20px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px 20px',
          fontSize: 12.5,
          color: C.mute,
        }}
      >
        <div>
          <b style={{ color: C.ink }}>Data cut-off:</b> {data.dataThrough ?? data.dateLabel} · Sources: MLB Stats API and Baseball Savant Statcast.
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontWeight: 800 }}>
          <Link href={`/mlb/${data.slug}/scout-report#pitching`} style={{ color: C.orangeText, textDecoration: 'none' }}>
            Scout Report: Key 1 →
          </Link>
          <Link href={`/mlb/${data.slug}/scout-report#lineups`} style={{ color: NAVY, textDecoration: 'none' }}>
            Scout Report: Key 2 →
          </Link>
          <Link href={`/mlb/${data.slug}/scout-report#bullpen`} style={{ color: C.ink, textDecoration: 'none' }}>
            Scout Report: Key 3 →
          </Link>
        </div>
      </footer>
    </div>
  )
}
