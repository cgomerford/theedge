'use client'

// src/components/team/TeamXExportCard.tsx
//
// Pro-only 1200x675 (16:9) X export cards styled after the signature @x9LabHQ
// editorial graphic template: full-bleed orange header banner with x9 mark,
// white hero summary card with green checkmark takeaway pills, warm sand
// recessed data panel, dual-accent (orange/blue) breakdown cards, and
// xlab9.com · @x9LabHQ watermark footer.
//
// Locked for signed-out and free users to drive Pro conversion.

import { useRef, useState } from 'react'
import Link from 'next/link'
import { toPng } from 'html-to-image'
import { Check, Copy, Download, Lock, Share2, X } from 'lucide-react'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import { teamLogoUrl } from '@/lib/mlb'
import { log } from '@/lib/log'
import { C, SANS, DISPLAY } from './ui'

const CARD_W = 1200
const CARD_H = 675
const NAVY = '#0D3B66'
const SAND_WELL = '#EFECE2'

export type OverviewExportData = {
  kind: 'overview'
  teamId: number
  teamName: string
  teamShort: string
  abbrev: string
  season: number
  record: { w: number; l: number; pct: number; games: number; diff: number; divText: string; rsPerG: string; raPerG: string } | null
  offenseAxes: { label: string; pct: number; display: string }[]
  pitchingAxes: { label: string; pct: number; display: string }[]
  defenseAxes: { label: string; pct: number; display: string }[]
  batters: { name: string; ops: string; hr: number; pa: number }[]
  pitchers: { name: string; era: string; kpct: string; ip: string }[]
  mix: { name: string; pct: number }[]
}

export type SeasonExportData = {
  kind: 'season'
  teamId: number
  teamName: string
  teamShort: string
  abbrev: string
  season: number
  w: number
  l: number
  pct: number
  games: number
  diff: number
  rsPerG: string
  raPerG: string
  divText: string
  pythagDelta: number | null
  homeRec: string | null
  roadRec: string | null
  lastTen: string | null
  streak: string | null
  bestTen: string | null
  worstTen: string | null
  longestWin: number | null
  longestLoss: number | null
  timeline: { n: number; date: string; over500: number }[]
  monthly: { label: string; w: number; l: number; diff: number }[]
}

export type IdentityExportData = {
  kind: 'identity'
  teamId: number
  teamName: string
  teamShort: string
  abbrev: string
  season: number
  archetype: string
  weightedHitterAge: number | null
  weightedPitcherAge: number | null
  vet31SharePct: number | null
  young25SharePct: number | null
  committedPayroll: string | null
  cbtStatus: string | null
  ageTiers: { label: string; hitterPct: number; pitcherPct: number; combinedPct: number }[]
  coreRows: { name: string; meta: string; right: string }[]
  coreHeading: string
  twins: { abbr: string; name: string; similarity: number }[]
  strengths: { phase: string; label: string; display: string; rank: number }[]
  vulnerabilities: { phase: string; label: string; display: string; rank: number }[]
  radar: { label: string; pct: number }[]
}

export type PitchingExportData = {
  kind: 'pitching'
  teamId: number
  teamName: string
  teamShort: string
  abbrev: string
  season: number
  rotEra: string
  rotRank: number | null
  bpEra: string
  bpRank: number | null
  spSharePct: number | null
  lcOps: string
  lcBf: number | null
  rotationRanks: { label: string; display: string; rank: number }[]
  bullpenRanks: { label: string; display: string; rank: number }[]
  innings: { label: string; ops: number }[]
  toughestOpps: { abbr: string; raPerG: string; games: number }[]
}

export type ContractsExportData = {
  kind: 'contracts'
  teamId: number
  teamName: string
  teamShort: string
  abbrev: string
  season: number
  currentPayroll: string
  cbtStatus: string
  top5SharePct: number | null
  aging31PayrollPct: number | null
  totalMultiYear: string
  byYear: { season: number; totalM: string; totalUsd: number }[]
  topContracts: { name: string; age: number | null; salary: string; yearsLeft: number }[]
}

export type OffenseExportData = {
  kind: 'offense'
  teamId: number
  teamName: string
  teamShort: string
  abbrev: string
  season: number
  rpg: string
  rpgRank: number | null
  ops: string
  opsRank: number | null
  vsLhp: string
  vsRhp: string
  rispOps: string
  ranks: { label: string; display: string; rank: number }[]
  topHitters: { name: string; pos: string; ops: string; hr: number; pa: number }[]
}

export type DefenseExportData = {
  kind: 'defense'
  teamId: number
  teamName: string
  teamShort: string
  abbrev: string
  season: number
  oaa: string
  oaaRank: number | null
  sb: string
  sbRank: number | null
  sprintSpeed: string
  primaryLead: string
  secondaryLead: string
  oaaAreas: { label: string; team: number | null }[]
  topRunners: { name: string; sb: number; cs: number; lead: string }[]
}

export type RosterExportData = {
  kind: 'roster'
  teamId: number
  teamName: string
  teamShort: string
  abbrev: string
  season: number
  rosterSize: number
  avgAge: string
  hittersMix: string
  pitchersMix: string
  intlPct: string
  multiYearCount: number
  optionCount: number
  topCountries: { label: string; count: number }[]
  ageGroups: { label: string; count: number }[]
}

export type TeamExportPayload =
  | OverviewExportData
  | SeasonExportData
  | IdentityExportData
  | PitchingExportData
  | ContractsExportData
  | OffenseExportData
  | DefenseExportData
  | RosterExportData

const f3 = (v: number) => v.toFixed(3).replace(/^0/, '')
const barTone = (pct: number) => (pct >= 67 ? C.orange : pct >= 34 ? C.stone : C.blue)

function buildTweetCopy(data: TeamExportPayload): string {
  if (data.kind === 'overview') {
    const rec = data.record
      ? `${data.record.w}–${data.record.l} (${data.record.divText}, ${data.record.diff > 0 ? '+' : ''}${data.record.diff} RD in ${data.record.games}G)`
      : `${data.season} club profile`
    const topBat = data.batters[0] ? `Top bat: ${data.batters[0].name} (${data.batters[0].ops} OPS)` : ''
    const topArm = data.pitchers[0] ? `Top arm: ${data.pitchers[0].name} (${data.pitchers[0].era} ERA)` : ''
    return [
      `${data.teamName} ${data.season} Snapshot — ${rec}`,
      [topBat, topArm].filter(Boolean).join(' · '),
      'Full 3-phase MLB percentiles & pitch mix on xlab9.com',
      '#MLB',
    ]
      .filter(Boolean)
      .join('\n')
  }
  if (data.kind === 'identity') {
    const ageLine =
      data.weightedHitterAge != null && data.weightedPitcherAge != null
        ? `Weighted age: ${data.weightedHitterAge.toFixed(1)} hitters / ${data.weightedPitcherAge.toFixed(1)} pitchers`
        : ''
    const payLine = data.committedPayroll ? ` · Payroll: ${data.committedPayroll}` : ''
    return [
      `${data.teamName} ${data.season} Club Identity — ${data.archetype}`,
      `${ageLine}${payLine}`.trim(),
      'Full 12-axis MLB identity & age curve on xlab9.com',
      '#MLB',
    ]
      .filter(Boolean)
      .join('\n')
  }
  if (data.kind === 'pitching') {
    return [
      `${data.teamName} ${data.season} Pitching Staff — SP ${data.rotEra} ERA${data.rotRank ? ` (#${data.rotRank})` : ''} · BP ${data.bpEra} ERA${data.bpRank ? ` (#${data.bpRank})` : ''}`,
      data.lcBf ? `Late & Close OPS allowed: ${data.lcOps} (${data.lcBf} BF)` : '',
      'Full SP/BP leverage & inning splits on xlab9.com',
      '#MLB',
    ]
      .filter(Boolean)
      .join('\n')
  }
  if (data.kind === 'contracts') {
    return [
      `${data.teamName} ${data.season} Payroll & CBT — ${data.currentPayroll} (${data.cbtStatus})`,
      data.aging31PayrollPct != null ? `31+ veteran share: ${data.aging31PayrollPct.toFixed(0)}% · Future committed: ${data.totalMultiYear}` : '',
      'Full multi-year contract ledger on xlab9.com',
      '#MLB',
    ]
      .filter(Boolean)
      .join('\n')
  }
  if (data.kind === 'offense') {
    return [
      `${data.teamName} ${data.season} Offense — ${data.rpg} R/G${data.rpgRank ? ` (#${data.rpgRank})` : ''} · ${data.ops} OPS${data.opsRank ? ` (#${data.opsRank})` : ''}`,
      `vs LHP ${data.vsLhp} · vs RHP ${data.vsRhp} · RISP ${data.rispOps}`,
      'Full lineup & Batting Lab splits on xlab9.com',
      '#MLB',
    ]
      .filter(Boolean)
      .join('\n')
  }
  if (data.kind === 'defense') {
    return [
      `${data.teamName} ${data.season} Defense & Running — ${data.oaa} OAA${data.oaaRank ? ` (#${data.oaaRank})` : ''} · ${data.sb} SB${data.sbRank ? ` (#${data.sbRank})` : ''}`,
      `1B Lead: ${data.primaryLead} / ${data.secondaryLead} · Sprint: ${data.sprintSpeed}`,
      'Full OAA, 1B lead distances & steal-count splits on xlab9.com',
      '#MLB',
    ]
      .filter(Boolean)
      .join('\n')
  }
  if (data.kind === 'roster') {
    return [
      `${data.teamName} ${data.season} 40-Man Roster — ${data.rosterSize} players · Avg age ${data.avgAge}`,
      `Bats: ${data.hittersMix} · Arms: ${data.pitchersMix} · ${data.multiYearCount} multi-year · ${data.optionCount} w/ options`,
      'Full 40-man control matrix, origins & MiLB pipeline on xlab9.com',
      '#MLB',
    ]
      .filter(Boolean)
      .join('\n')
  }
  const pythag =
    data.pythagDelta != null
      ? ` (${data.pythagDelta > 0 ? '+' : ''}${data.pythagDelta.toFixed(1)} W vs run-diff pace)`
      : ''
  return [
    `${data.teamName} ${data.season} Season Story — ${data.w}–${data.l} (${f3(data.pct)}, ${data.diff > 0 ? '+' : ''}${data.diff} RD)${pythag}`,
    data.lastTen ? `Last 10: ${data.lastTen}${data.bestTen ? ` · Hot 10G: ${data.bestTen}` : ''}` : '',
    'Full game-by-game calendar & splits on xlab9.com',
    '#MLB',
  ]
    .filter(Boolean)
    .join('\n')
}

function CardHeaderBanner({
  eyebrow,
  subline,
  headline,
}: {
  eyebrow: string
  subline: string
  headline: string
}) {
  return (
    <div
      style={{
        background: C.orange,
        padding: '18px 34px 20px',
        color: '#FFFFFF',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span
          style={{
            background: '#FFFFFF',
            color: C.orangeText,
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: '0.09em',
            textTransform: 'uppercase',
            padding: '4px 9px',
            borderRadius: 4,
          }}
        >
          {eyebrow}
        </span>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '3px 8px',
            borderRadius: 4,
            background: '#FFFFFF',
            color: C.ink,
            fontSize: 12,
            fontWeight: 800,
          }}
        >
          x<span style={{ color: C.orange }}>9</span>
        </span>
        <span style={{ fontSize: 13.5, fontWeight: 700, opacity: 0.94 }}>{subline}</span>
      </div>
      <div
        style={{
          fontFamily: DISPLAY,
          fontWeight: 800,
          fontSize: 33,
          letterSpacing: '-0.02em',
          lineHeight: 1.08,
          marginTop: 8,
        }}
      >
        {headline}
      </div>
    </div>
  )
}

function TakeawayPill({ text }: { text: string }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '5px 11px',
        borderRadius: 6,
        background: C.goodTint,
        color: C.goodText,
        fontSize: 12,
        fontWeight: 800,
        whiteSpace: 'nowrap',
      }}
    >
      ✓ {text}
    </span>
  )
}

function WatermarkFooter({ note }: { note: string }) {
  return (
    <div
      style={{
        marginTop: 'auto',
        paddingTop: 10,
        borderTop: `1px solid ${C.line}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
      }}
    >
      <div style={{ fontSize: 10.5, fontWeight: 600, color: C.mute, lineHeight: 1.4 }}>{note}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <span style={{ fontSize: 13.5, fontWeight: 800, color: C.orangeText }}>xlab9.com</span>
        <span style={{ fontSize: 13.5, fontWeight: 800, color: C.ink }}>@x9LabHQ</span>
      </div>
    </div>
  )
}

function OverviewCardCanvas({ data, markUri }: { data: OverviewExportData; markUri: string }) {
  const allAxes = [...data.offenseAxes, ...data.pitchingAxes, ...data.defenseAxes]
  const topAxis = [...allAxes].sort((a, b) => b.pct - a.pct)[0]
  const takeaways = [
    data.record ? `${data.record.rsPerG} RS/G vs ${data.record.raPerG} RA/G` : `${data.season} MLB Profile`,
    topAxis ? `Top trait: ${topAxis.label} (${topAxis.pct}th pct)` : '30-club MLB percentiles',
    data.batters[0] ? `Leader: ${data.batters[0].name} (${data.batters[0].ops} OPS)` : 'Active roster leaders',
  ]

  const unitGroups = [
    { title: 'Offense', axes: data.offenseAxes.slice(0, 3) },
    { title: 'Pitching', axes: data.pitchingAxes.slice(0, 3) },
    { title: 'Defense', axes: data.defenseAxes.slice(0, 2) },
  ]

  return (
    <div
      style={{
        width: CARD_W,
        height: CARD_H,
        background: C.cream,
        color: C.ink,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <CardHeaderBanner
        eyebrow="CLUB SNAPSHOT"
        subline={`${data.season} MLB Season · ${data.record ? `${data.record.games} games played` : 'Overview'}`}
        headline={`${data.teamName}: ${data.record ? `${data.record.w}–${data.record.l} (${data.record.divText})` : '3-Phase Club Profile'}`}
      />

      <div style={{ padding: '16px 34px 18px', display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
        {/* White Hero Summary Card with Green Check Takeaway Pills */}
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.line}`,
            borderRadius: 12,
            padding: '13px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 10,
                  background: C.cream,
                  border: `2px solid ${C.orange}`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 6,
                  flexShrink: 0,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={markUri} alt="" width={34} height={34} style={{ width: 34, height: 34, objectFit: 'contain' }} />
              </span>
              <div>
                <div style={{ fontSize: 19, fontWeight: 800, color: C.ink, lineHeight: 1.1 }}>{data.teamName}</div>
                <div style={{ fontSize: 12, fontWeight: 700, color: C.mute, marginTop: 2 }}>
                  {data.record ? `${f3(data.record.pct)} Win % · ${data.record.games}G sample` : `${data.season} MLB`}
                </div>
              </div>
            </div>

            {data.record && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>Record</div>
                  <div style={{ fontFamily: DISPLAY, fontSize: 28, fontWeight: 800, color: C.orangeText, lineHeight: 1.05 }}>{data.record.w}–{data.record.l}</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>Run Diff</div>
                  <div style={{ fontFamily: DISPLAY, fontSize: 28, fontWeight: 800, color: data.record.diff >= 0 ? C.goodText : C.badText, lineHeight: 1.05 }}>
                    {data.record.diff > 0 ? `+${data.record.diff}` : data.record.diff}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {takeaways.map(t => (
              <TakeawayPill key={t} text={t} />
            ))}
          </div>
        </div>

        {/* Bottom 2-column body: Sand Recessed Percentile Well + Dual-Accent Leader Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: 16, flex: 1, minHeight: 0 }}>
          {/* Left: Sand Recessed Percentile Panel */}
          <div style={{ background: SAND_WELL, borderRadius: 10, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                MLB Percentile Rankings (30 Clubs)
              </span>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: C.mute }}>Orange ≥ 67th · Blue ≤ 33rd</span>
            </div>

            <div style={{ display: 'grid', gap: 9 }}>
              {unitGroups.map(group => (
                <div key={group.title} style={{ display: 'grid', gap: 5 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute }}>
                    {group.title}
                  </div>
                  {group.axes.map(axis => {
                    const pct = Math.max(8, Math.min(100, axis.pct))
                    const tone = barTone(axis.pct)
                    return (
                      <div key={axis.label} style={{ display: 'grid', gridTemplateColumns: '132px 1fr 54px', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: C.ink }}>{axis.label}</span>
                        <div style={{ position: 'relative', height: 8, borderRadius: 999, background: '#E2DDD0' }}>
                          <div style={{ position: 'relative', height: '100%', width: `${pct}%`, borderRadius: 999, background: tone }}>
                            <span
                              style={{
                                position: 'absolute',
                                right: -9,
                                top: '50%',
                                transform: 'translateY(-50%)',
                                width: 18,
                                height: 18,
                                borderRadius: '50%',
                                background: tone,
                                border: '2px solid #FFFFFF',
                                color: '#FFFFFF',
                                fontSize: 9,
                                fontWeight: 800,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              {axis.pct}
                            </span>
                          </div>
                        </div>
                        <span style={{ fontSize: 12.5, fontWeight: 800, color: C.ink, textAlign: 'right' }}>{axis.display}</span>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Right: Dual-Accent Top-Bar Cards (Orange = Batting, Navy/Blue = Pitching) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderTop: `4px solid ${C.orange}`, borderRadius: 10, padding: '12px 16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 800, color: C.ink }}>Batting Leaders</span>
                <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: C.orange, color: '#FFFFFF' }}>OPS · HR</span>
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                {data.batters.slice(0, 3).map((b, i) => (
                  <div key={b.name} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, paddingTop: i > 0 ? 5 : 0, borderTop: i > 0 ? `1px solid ${C.soft}` : 'none' }}>
                    <span style={{ fontWeight: 700, color: C.ink }}>{b.name}</span>
                    <span style={{ fontWeight: 800, color: C.orangeText }}>
                      {b.ops} <span style={{ color: C.mute, fontWeight: 600 }}>· {b.hr} HR ({b.pa} PA)</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderTop: `4px solid ${NAVY}`, borderRadius: 10, padding: '12px 16px', flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 800, color: C.ink }}>Pitching Leaders</span>
                <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: NAVY, color: '#FFFFFF' }}>ERA · K%</span>
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                {data.pitchers.slice(0, 3).map((p, i) => (
                  <div key={p.name} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, paddingTop: i > 0 ? 5 : 0, borderTop: i > 0 ? `1px solid ${C.soft}` : 'none' }}>
                    <span style={{ fontWeight: 700, color: C.ink }}>{p.name}</span>
                    <span style={{ fontWeight: 800, color: NAVY }}>
                      {p.era} <span style={{ color: C.mute, fontWeight: 600 }}>· {p.kpct}% K ({p.ip} IP)</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <WatermarkFooter
          note={`Descriptive season-to-date MLB percentiles${data.record ? ` (n = ${data.record.games} games)` : ''}. Built on public game data. Independent, not affiliated with MLB.`}
        />
      </div>
    </div>
  )
}

function SeasonCardCanvas({ data, markUri }: { data: SeasonExportData; markUri: string }) {
  const svgW = 1090
  const svgH = 190
  const padL = 42
  const padR = 18
  const padT = 16
  const padB = 24
  const plotW = svgW - padL - padR
  const plotH = svgH - padT - padB

  const pts = data.timeline
  const vals = pts.map(p => p.over500)
  const rawMin = Math.min(0, ...vals)
  const rawMax = Math.max(0, ...vals)
  const yMin = Math.floor((rawMin - 2) / 5) * 5
  const yMax = Math.ceil((rawMax + 2) / 5) * 5
  const ySpan = Math.max(1, yMax - yMin)

  const xAt = (i: number) => padL + (pts.length > 1 ? (i / (pts.length - 1)) * plotW : plotW / 2)
  const yAt = (v: number) => padT + ((yMax - v) / ySpan) * plotH
  const polyline = pts.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.over500).toFixed(1)}`).join(' ')

  let peakIdx = 0
  let lowIdx = 0
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].over500 > pts[peakIdx].over500) peakIdx = i
    if (pts[i].over500 < pts[lowIdx].over500) lowIdx = i
  }

  const yTicks = [yMin, 0, yMax].filter((v, i, arr) => arr.indexOf(v) === i)
  const takeaways = [
    `Run diff ${data.diff > 0 ? `+${data.diff}` : data.diff} (${data.rsPerG} RS vs ${data.raPerG} RA)`,
    data.pythagDelta != null
      ? `vs Run-Diff Pace: ${data.pythagDelta > 0 ? '+' : ''}${data.pythagDelta.toFixed(1)} W`
      : `${data.games} games played`,
    data.bestTen ? `Hot 10G: ${data.bestTen} · Cold 10G: ${data.worstTen ?? '—'}` : `Last 10: ${data.lastTen ?? '—'}`,
  ]

  return (
    <div
      style={{
        width: CARD_W,
        height: CARD_H,
        background: C.cream,
        color: C.ink,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <CardHeaderBanner
        eyebrow="SEASON STORY"
        subline={`${data.season} MLB Regular Season · n = ${data.games} games`}
        headline={`${data.teamName} at ${data.w}–${data.l} (${data.divText})`}
      />

      <div style={{ padding: '16px 34px 18px', display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
        {/* Hero strip with Club Mark + 3 Green Check Takeaway Pills */}
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.line}`,
            borderRadius: 12,
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: C.cream,
                border: `2px solid ${C.orange}`,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 5,
                flexShrink: 0,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={markUri} alt="" width={30} height={30} style={{ width: 30, height: 30, objectFit: 'contain' }} />
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {takeaways.map(t => (
                <TakeawayPill key={t} text={t} />
              ))}
            </div>
          </div>

          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: 800, color: C.orangeText, lineHeight: 1 }}>
              {f3(data.pct)}
            </div>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: C.mute, textTransform: 'uppercase', marginTop: 2 }}>Win %</div>
          </div>
        </div>

        {/* Open White FT/ONS-style Season Trajectory */}
        <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderTop: `4px solid ${NAVY}`, borderRadius: 10, padding: '12px 18px 8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 2 }}>
            <span style={{ fontSize: 14, fontWeight: 800, color: C.ink }}>Games Above / Below .500</span>
            {pts.length > 0 && (
              <span style={{ fontSize: 12, fontWeight: 700, color: C.body }}>
                Peak <b style={{ color: NAVY }}>{pts[peakIdx].over500 > 0 ? `+${pts[peakIdx].over500}` : pts[peakIdx].over500}</b> (G{pts[peakIdx].n})
                {' · '}
                Low <b style={{ color: C.orangeText }}>{pts[lowIdx].over500 > 0 ? `+${pts[lowIdx].over500}` : pts[lowIdx].over500}</b> (G{pts[lowIdx].n})
              </span>
            )}
          </div>

          <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} style={{ display: 'block', width: '100%', height: 'auto' }}>
            {yTicks.map(t => (
              <g key={t}>
                <line
                  x1={padL}
                  x2={svgW - padR}
                  y1={yAt(t)}
                  y2={yAt(t)}
                  stroke={t === 0 ? C.ink : C.line}
                  strokeOpacity={t === 0 ? 0.4 : 1}
                  strokeWidth={t === 0 ? 1.5 : 1}
                />
                <text x={padL - 10} y={yAt(t) + 4} textAnchor="end" fontSize="12" fontWeight="700" fill={C.ink} fontFamily={SANS}>
                  {t > 0 ? `+${t}` : String(t)}
                </text>
              </g>
            ))}
            {pts.length > 1 && (
              <polyline fill="none" stroke={NAVY} strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" points={polyline} />
            )}
            {pts.length > 0 && (
              <>
                <circle cx={xAt(pts.length - 1)} cy={yAt(pts[pts.length - 1].over500)} r="5" fill={C.orange} stroke="#FFFFFF" strokeWidth="2" />
                <text x={padL} y={svgH - 4} fontSize="11.5" fontWeight="700" fill={C.mute} fontFamily={SANS}>
                  Game 1 ({pts[0].date.slice(5)})
                </text>
                <text x={svgW - padR} y={svgH - 4} textAnchor="end" fontSize="11.5" fontWeight="700" fill={C.mute} fontFamily={SANS}>
                  Game {pts[pts.length - 1].n} ({pts[pts.length - 1].date.slice(5)})
                </text>
              </>
            )}
          </svg>
        </div>

        {/* Sand Recessed Monthly Chapters + Splits */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.45fr 1fr', gap: 14 }}>
          <div style={{ background: SAND_WELL, borderRadius: 10, padding: '12px 16px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 8 }}>
              Monthly Chapters (W–L · RD)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, Math.min(data.monthly.length, 7))}, minmax(0, 1fr))`, gap: 7 }}>
              {data.monthly.slice(0, 7).map(m => (
                <div key={m.label} style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 7, padding: '6px 4px', textAlign: 'center' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: C.mute }}>{m.label}</div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, marginTop: 1 }}>{m.w}–{m.l}</div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: m.diff >= 0 ? C.goodText : C.badText }}>
                    {m.diff > 0 ? `+${m.diff}` : m.diff}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderTop: `4px solid ${C.orange}`, borderRadius: 10, padding: '12px 16px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 8 }}>
              Home / Road &amp; Streaks
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <div style={{ background: C.cream, borderRadius: 7, padding: '7px 8px' }}>
                <div style={{ fontSize: 9.5, fontWeight: 800, color: C.mute, textTransform: 'uppercase' }}>Home</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: C.ink, marginTop: 2 }}>{data.homeRec ?? '—'}</div>
              </div>
              <div style={{ background: C.cream, borderRadius: 7, padding: '7px 8px' }}>
                <div style={{ fontSize: 9.5, fontWeight: 800, color: C.mute, textTransform: 'uppercase' }}>Road</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: C.ink, marginTop: 2 }}>{data.roadRec ?? '—'}</div>
              </div>
              <div style={{ background: C.cream, borderRadius: 7, padding: '7px 8px' }}>
                <div style={{ fontSize: 9.5, fontWeight: 800, color: C.mute, textTransform: 'uppercase' }}>Max Streaks</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: C.ink, marginTop: 2 }}>W{data.longestWin ?? '—'}·L{data.longestLoss ?? '—'}</div>
              </div>
            </div>
          </div>
        </div>

        <WatermarkFooter
          note={`Pythagorean comparison of actual W–L vs runs scored/allowed (n = ${data.games} games). Built on public game data. Independent, not affiliated with MLB.`}
        />
      </div>
    </div>
  )
}

function IdentityCardCanvas({ data, markUri }: { data: IdentityExportData; markUri: string }) {
  const takeaways = [
    data.weightedHitterAge != null && data.weightedPitcherAge != null
      ? `Weighted age: ${data.weightedHitterAge.toFixed(1)} hit / ${data.weightedPitcherAge.toFixed(1)} pit`
      : `${data.season} Roster Build`,
    data.vet31SharePct != null ? `${data.vet31SharePct.toFixed(0)}% workload age 31+` : 'Playing-time age curve',
    data.committedPayroll
      ? `${data.committedPayroll} payroll${data.cbtStatus ? ` (${data.cbtStatus})` : ''}`
      : data.young25SharePct != null
        ? `${data.young25SharePct.toFixed(0)}% workload age ≤25`
        : '30-club MLB percentiles',
  ]

  // Pure inline SVG 12-axis Identity Radar for crisp 2x PNG capture
  const cx = 180
  const cy = 172
  const maxR = 112
  const axes = data.radar.slice(0, 12)
  const n = Math.max(3, axes.length)
  const ptAt = (idx: number, pct: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n
    const r = (Math.max(6, Math.min(100, pct)) / 100) * maxR
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle), angle }
  }
  const ringPoly = (pct: number) =>
    Array.from({ length: n }, (_, i) => {
      const pt = ptAt(i, pct)
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`
    }).join(' ')
  const clubPoly = axes
    .map((a, i) => {
      const pt = ptAt(i, a.pct)
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`
    })
    .join(' ')

  const tiers = data.ageTiers
  const tierColors = [C.orange, NAVY, C.stone]

  return (
    <div
      style={{
        width: CARD_W,
        height: CARD_H,
        background: C.cream,
        color: C.ink,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <CardHeaderBanner
        eyebrow="CLUB IDENTITY"
        subline={`${data.season} Roster Build · ${data.archetype}`}
        headline={`${data.teamName}: ${data.archetype}`}
      />

      <div style={{ padding: '14px 32px 16px', display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0 }}>
        {/* Compact Hero Strip with Club Mark + 3 Green Check Takeaway Pills + Key Age/Payroll Readout */}
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.line}`,
            borderRadius: 12,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: C.cream,
                border: `2px solid ${C.orange}`,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 5,
                flexShrink: 0,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={markUri} alt="" width={30} height={30} style={{ width: 30, height: 30, objectFit: 'contain' }} />
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {takeaways.map(t => (
                <TakeawayPill key={t} text={t} />
              ))}
            </div>
          </div>

          {data.twins.length > 0 && (
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                Closest Style Twin
              </div>
              <div style={{ fontSize: 15, fontWeight: 800, color: NAVY, marginTop: 1 }}>
                {data.twins[0].name} ({data.twins[0].similarity}/100)
              </div>
            </div>
          )}
        </div>

        {/* Rich 3-Column Body: 12-Axis Radar | Age Curve + Core | Strengths & Vulnerabilities */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.08fr 1fr 1fr', gap: 14, flex: 1, minHeight: 0 }}>
          {/* Col 1: Pure Inline SVG 12-Axis Identity Radar */}
          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 10, padding: '12px 12px 8px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '0 4px' }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                12-Axis MLB Radar
              </span>
              <span style={{ fontSize: 10, fontWeight: 700, color: C.mute }}>Dashed = 50th pct</span>
            </div>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="360" height="344" viewBox="0 0 360 344" style={{ display: 'block', width: '100%', height: 'auto', maxHeight: 332 }}>
                {[25, 50, 75, 100].map(r => (
                  <polygon
                    key={r}
                    points={ringPoly(r)}
                    fill="none"
                    stroke={r === 50 ? C.stone : C.line}
                    strokeWidth={r === 50 ? 1.4 : 1}
                    strokeDasharray={r === 50 ? '4 3' : undefined}
                  />
                ))}
                {axes.map((_, i) => {
                  const end = ptAt(i, 100)
                  return <line key={i} x1={cx} y1={cy} x2={end.x} y2={end.y} stroke={C.line} strokeWidth="1" />
                })}
                {axes.length > 0 && (
                  <polygon
                    points={clubPoly}
                    fill={C.orange}
                    fillOpacity={0.22}
                    stroke={C.orange}
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                )}
                {axes.map((a, i) => {
                  const dot = ptAt(i, a.pct)
                  const lbl = ptAt(i, 121)
                  const anchor = Math.abs(Math.cos(lbl.angle)) < 0.2 ? 'middle' : Math.cos(lbl.angle) > 0 ? 'start' : 'end'
                  return (
                    <g key={a.label}>
                      <circle cx={dot.x} cy={dot.y} r="3.6" fill={a.pct >= 67 ? C.orange : a.pct <= 33 ? C.blue : NAVY} stroke="#FFFFFF" strokeWidth="1.4" />
                      <text
                        x={lbl.x}
                        y={lbl.y + 3}
                        textAnchor={anchor}
                        fontSize="10.5"
                        fontWeight="800"
                        fill={C.ink}
                        fontFamily={SANS}
                      >
                        {a.label}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
          </div>

          {/* Col 2: Warm Sand Age Curve + Contracts/Veteran Core */}
          <div style={{ background: SAND_WELL, borderRadius: 10, padding: '12px 15px', display: 'flex', flexDirection: 'column', gap: 11 }}>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 7 }}>
                Playing-Time Age Curve (PA &amp; IP)
              </div>
              {tiers.length > 0 && (
                <>
                  <div style={{ display: 'flex', height: 22, borderRadius: 6, overflow: 'hidden', gap: 1, background: '#E2DDD0' }}>
                    {tiers.map((t, i) => (
                      <div
                        key={t.label}
                        style={{
                          width: `${t.combinedPct}%`,
                          background: tierColors[i] ?? C.stone,
                          color: '#FFFFFF',
                          fontSize: 10.5,
                          fontWeight: 800,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {t.combinedPct >= 14 ? `${t.combinedPct.toFixed(0)}%` : ''}
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'grid', gap: 5, marginTop: 8 }}>
                    {tiers.map((t, i) => (
                      <div key={t.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, background: C.surface, borderRadius: 6, padding: '5px 9px', border: `1px solid ${C.line}` }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800, color: C.ink }}>
                          <span style={{ width: 8, height: 8, borderRadius: 2, background: tierColors[i] ?? C.stone, display: 'inline-block' }} />
                          {t.label}
                        </span>
                        <span style={{ fontWeight: 700, color: C.body }}>
                          PA <b style={{ color: C.orangeText }}>{t.hitterPct.toFixed(0)}%</b> · IP <b style={{ color: NAVY }}>{t.pitcherPct.toFixed(0)}%</b>
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {data.coreRows.length > 0 && (
              <div style={{ marginTop: 'auto' }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                  {data.coreHeading}
                </div>
                <div style={{ display: 'grid', gap: 5 }}>
                  {data.coreRows.slice(0, 4).map(row => (
                    <div key={row.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, background: C.surface, borderRadius: 6, padding: '5px 9px', border: `1px solid ${C.line}` }}>
                      <span style={{ fontWeight: 800, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {row.name} <span style={{ color: C.mute, fontWeight: 600 }}>{row.meta}</span>
                      </span>
                      <span style={{ fontWeight: 800, color: NAVY, flexShrink: 0, marginLeft: 8 }}>{row.right}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Col 3: Dual-Accent Strengths & Vulnerabilities */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderTop: `4px solid ${C.orange}`, borderRadius: 10, padding: '12px 14px', flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 13.5, fontWeight: 800, color: C.ink }}>What They Do Best</span>
                <span style={{ fontSize: 9.5, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: C.orange, color: '#FFFFFF' }}>TOP 10</span>
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                {data.strengths.length > 0 ? (
                  data.strengths.slice(0, 4).map((s, i) => (
                    <div key={`${s.phase}-${s.label}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, paddingTop: i > 0 ? 5 : 0, borderTop: i > 0 ? `1px solid ${C.soft}` : 'none' }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <b style={{ color: C.ink }}>{s.label}</b>
                      </span>
                      <span style={{ fontWeight: 800, color: C.orangeText, flexShrink: 0, marginLeft: 6 }}>
                        {s.display} <span style={{ color: C.mute, fontWeight: 700 }}>#{s.rank}</span>
                      </span>
                    </div>
                  ))
                ) : (
                  <div style={{ fontSize: 12, color: C.mute }}>No top-10 MLB categories yet.</div>
                )}
              </div>
            </div>

            <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderTop: `4px solid ${NAVY}`, borderRadius: 10, padding: '12px 14px', flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 13.5, fontWeight: 800, color: C.ink }}>Where Vulnerable</span>
                <span style={{ fontSize: 9.5, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: NAVY, color: '#FFFFFF' }}>BOT 10</span>
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                {data.vulnerabilities.length > 0 ? (
                  data.vulnerabilities.slice(0, 4).map((s, i) => (
                    <div key={`${s.phase}-${s.label}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, paddingTop: i > 0 ? 5 : 0, borderTop: i > 0 ? `1px solid ${C.soft}` : 'none' }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <b style={{ color: C.ink }}>{s.label}</b>
                      </span>
                      <span style={{ fontWeight: 800, color: NAVY, flexShrink: 0, marginLeft: 6 }}>
                        {s.display} <span style={{ color: C.mute, fontWeight: 700 }}>#{s.rank}</span>
                      </span>
                    </div>
                  ))
                ) : (
                  <div style={{ fontSize: 12, color: C.mute }}>No bottom-10 MLB categories yet.</div>
                )}
              </div>
            </div>
          </div>
        </div>

        <WatermarkFooter
          note={`Workload-weighted roster age & 30-club MLB percentile ranks. Built on public game data. Independent, not affiliated with MLB.`}
        />
      </div>
    </div>
  )
}

function PitchingCardCanvas({ data, markUri }: { data: PitchingExportData; markUri: string }) {
  const takeaways = [
    `Rotation: ${data.rotEra} ERA${data.rotRank ? ` (#${data.rotRank} MLB)` : ''}`,
    `Bullpen: ${data.bpEra} ERA${data.bpRank ? ` (#${data.bpRank} MLB)` : ''}`,
    data.lcBf ? `Late & Close: ${data.lcOps} OPS (${data.lcBf} BF)` : data.spSharePct != null ? `Starters: ${data.spSharePct}% of IP` : '30-club MLB ranks',
  ]

  const innVals = data.innings.map(i => i.ops)
  const minOps = Math.min(0.55, ...innVals)
  const maxOps = Math.max(0.85, ...innVals)
  const span = Math.max(0.15, maxOps - minOps)

  return (
    <div
      style={{
        width: CARD_W,
        height: CARD_H,
        background: C.cream,
        color: C.ink,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <CardHeaderBanner
        eyebrow="PITCHING STAFF"
        subline={`${data.season} SP vs Bullpen & High-Leverage Splits`}
        headline={`${data.teamName}: SP ${data.rotEra} ERA · Bullpen ${data.bpEra} ERA`}
      />

      <div style={{ padding: '14px 32px 16px', display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0 }}>
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.line}`,
            borderRadius: 12,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: C.cream,
                border: `2px solid ${C.orange}`,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 5,
                flexShrink: 0,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={markUri} alt="" width={30} height={30} style={{ width: 30, height: 30, objectFit: 'contain' }} />
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {takeaways.map(t => (
                <TakeawayPill key={t} text={t} />
              ))}
            </div>
          </div>

          {data.spSharePct != null && (
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>Starter IP Share</div>
              <div style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 800, color: NAVY, lineHeight: 1.05 }}>{data.spSharePct}%</div>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr 1fr', gap: 14, flex: 1, minHeight: 0 }}>
          {/* Col 1: Sand Recessed Inning-by-Inning OPS + Toughest Lineups */}
          <div style={{ background: SAND_WELL, borderRadius: 10, padding: '12px 15px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 8 }}>
                OPS Allowed by Inning (1st–9th)
              </div>
              {data.innings.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${data.innings.length}, minmax(0, 1fr))`, gap: 5, alignItems: 'end', height: 155 }}>
                  {data.innings.map(inn => {
                    const hPct = Math.max(16, Math.min(100, ((inn.ops - minOps) / span) * 100))
                    const barCol = inn.ops >= 0.76 ? C.orange : inn.ops <= 0.69 ? C.good : NAVY
                    return (
                      <div key={inn.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%' }}>
                        <span style={{ fontSize: 9.5, fontWeight: 800, color: C.ink, marginBottom: 3 }}>
                          {inn.ops.toFixed(3).replace(/^0/, '')}
                        </span>
                        <div style={{ flex: 1, width: '100%', display: 'flex', alignItems: 'flex-end' }}>
                          <div style={{ width: '100%', height: `${hPct}%`, background: barCol, borderRadius: '4px 4px 0 0' }} />
                        </div>
                        <span style={{ fontSize: 10, fontWeight: 800, color: C.body, marginTop: 4 }}>{inn.label}</span>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div style={{ fontSize: 12, color: C.mute }}>Inning splits unavailable.</div>
              )}
            </div>

            {data.toughestOpps.length > 0 && (
              <div style={{ marginTop: 'auto' }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                  Toughest Lineups Faced (RA/G)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                  {data.toughestOpps.map(o => (
                    <div key={o.abbr} style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 7, padding: '6px 8px', textAlign: 'center' }}>
                      <div style={{ fontSize: 12, fontWeight: 800, color: C.ink }}>{o.abbr}</div>
                      <div style={{ fontSize: 13.5, fontWeight: 800, color: C.badText, marginTop: 1 }}>{o.raPerG}</div>
                      <div style={{ fontSize: 10, fontWeight: 600, color: C.mute }}>{o.games}G</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Col 2: Rotation (SP) Card */}
          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderTop: `4px solid ${C.orange}`, borderRadius: 10, padding: '13px 16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 14.5, fontWeight: 800, color: C.ink }}>Rotation (SP)</span>
              <span style={{ fontSize: 9.5, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: C.orange, color: '#FFFFFF' }}>MLB RANK</span>
            </div>
            <div style={{ display: 'grid', gap: 9 }}>
              {data.rotationRanks.map((m, i) => (
                <div key={m.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, paddingTop: i > 0 ? 7 : 0, borderTop: i > 0 ? `1px solid ${C.soft}` : 'none' }}>
                  <span style={{ fontWeight: 700, color: C.body }}>{m.label}</span>
                  <span style={{ fontWeight: 800, color: C.ink }}>
                    {m.display} <span style={{ color: C.orangeText, marginLeft: 4 }}>#{m.rank}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Col 3: Bullpen (RP) Card */}
          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderTop: `4px solid ${NAVY}`, borderRadius: 10, padding: '13px 16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 14.5, fontWeight: 800, color: C.ink }}>Bullpen (RP)</span>
              <span style={{ fontSize: 9.5, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: NAVY, color: '#FFFFFF' }}>MLB RANK</span>
            </div>
            <div style={{ display: 'grid', gap: 9 }}>
              {data.bullpenRanks.map((m, i) => (
                <div key={m.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, paddingTop: i > 0 ? 7 : 0, borderTop: i > 0 ? `1px solid ${C.soft}` : 'none' }}>
                  <span style={{ fontWeight: 700, color: C.body }}>{m.label}</span>
                  <span style={{ fontWeight: 800, color: C.ink }}>
                    {m.display} <span style={{ color: NAVY, marginLeft: 4 }}>#{m.rank}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <WatermarkFooter
          note={`Starters and relievers ranked separately among 30 MLB clubs. Built on public game data. Independent, not affiliated with MLB.`}
        />
      </div>
    </div>
  )
}

function ContractsCardCanvas({ data, markUri }: { data: ContractsExportData; markUri: string }) {
  const maxUsd = Math.max(244_000_000, ...data.byYear.map(y => y.totalUsd))
  const takeaways = [
    `${data.season} Payroll: ${data.currentPayroll} (${data.cbtStatus})`,
    data.top5SharePct != null ? `Top-5 share: ${data.top5SharePct.toFixed(0)}%` : 'Active contract ledger',
    data.aging31PayrollPct != null ? `31+ veteran share: ${data.aging31PayrollPct.toFixed(0)}%` : `Committed: ${data.totalMultiYear}`,
  ]

  return (
    <div style={{ width: CARD_W, height: CARD_H, background: C.cream, color: C.ink, fontFamily: SANS, fontVariantNumeric: 'tabular-nums', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <CardHeaderBanner
        eyebrow="CONTRACTS & CBT"
        subline={`${data.season}–${data.season + 3} Payroll Obligations · $244M CBT Line`}
        headline={`${data.teamName}: ${data.currentPayroll} (${data.cbtStatus})`}
      />
      <div style={{ padding: '14px 32px 16px', display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0 }}>
        <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: 44, height: 44, borderRadius: 10, background: C.cream, border: `2px solid ${C.orange}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 5, flexShrink: 0 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={markUri} alt="" width={30} height={30} style={{ width: 30, height: 30, objectFit: 'contain' }} />
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {takeaways.map(t => <TakeawayPill key={t} text={t} />)}
            </div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>Multi-Year Total</div>
            <div style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 800, color: NAVY, lineHeight: 1.05 }}>{data.totalMultiYear}</div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.15fr', gap: 16, flex: 1, minHeight: 0 }}>
          <div style={{ background: SAND_WELL, borderRadius: 10, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
              4-Year Committed Obligations
            </div>
            <div style={{ display: 'grid', gap: 14 }}>
              {data.byYear.map(y => {
                const pct = Math.min(100, (y.totalUsd / maxUsd) * 100)
                const over = y.totalUsd >= 244_000_000
                return (
                  <div key={y.season} style={{ display: 'grid', gap: 5 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, fontWeight: 800 }}>
                      <span>{y.season}</span>
                      <span style={{ color: over ? C.orangeText : NAVY }}>{y.totalM}</span>
                    </div>
                    <div style={{ height: 14, borderRadius: 999, background: '#E2DDD0', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.max(pct, 4)}%`, height: '100%', background: over ? C.orange : NAVY, borderRadius: 999 }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderTop: `4px solid ${NAVY}`, borderRadius: 10, padding: '14px 18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>Top {data.season} Contracts</span>
              <span style={{ fontSize: 9.5, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: NAVY, color: '#FFFFFF' }}>SALARY · TERM</span>
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              {data.topContracts.map((c, i) => (
                <div key={c.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13.5, paddingTop: i > 0 ? 8 : 0, borderTop: i > 0 ? `1px solid ${C.soft}` : 'none' }}>
                  <span>
                    <b style={{ color: C.ink }}>{c.name}</b>
                    {c.age != null && <span style={{ color: c.age >= 31 ? C.badText : C.mute, fontWeight: 700, marginLeft: 8 }}>Age {c.age}</span>}
                  </span>
                  <span style={{ fontWeight: 800, color: NAVY }}>
                    {c.salary} <span style={{ color: C.mute, fontWeight: 700 }}>· {c.yearsLeft}y</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <WatermarkFooter note={`Verified FanGraphs RosterResource payroll figures. Independent, not affiliated with MLB.`} />
      </div>
    </div>
  )
}

function OffenseCardCanvas({ data, markUri }: { data: OffenseExportData; markUri: string }) {
  const takeaways = [
    `${data.rpg} R/G${data.rpgRank ? ` (#${data.rpgRank} MLB)` : ''}`,
    `${data.ops} Team OPS${data.opsRank ? ` (#${data.opsRank} MLB)` : ''}`,
    `vs LHP ${data.vsLhp} · vs RHP ${data.vsRhp} · RISP ${data.rispOps}`,
  ]

  return (
    <div style={{ width: CARD_W, height: CARD_H, background: C.cream, color: C.ink, fontFamily: SANS, fontVariantNumeric: 'tabular-nums', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <CardHeaderBanner
        eyebrow="OFFENSE PROFILE"
        subline={`${data.season} Run Creation, Platoons & Top Hitters`}
        headline={`${data.teamName}: ${data.rpg} R/G · ${data.ops} OPS`}
      />
      <div style={{ padding: '14px 32px 16px', display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0 }}>
        <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 44, height: 44, borderRadius: 10, background: C.cream, border: `2px solid ${C.orange}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 5, flexShrink: 0 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={markUri} alt="" width={30} height={30} style={{ width: 30, height: 30, objectFit: 'contain' }} />
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            {takeaways.map(t => <TakeawayPill key={t} text={t} />)}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.15fr', gap: 16, flex: 1, minHeight: 0 }}>
          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderTop: `4px solid ${C.orange}`, borderRadius: 10, padding: '14px 18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>Team Offense Ranks</span>
              <span style={{ fontSize: 9.5, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: C.orange, color: '#FFFFFF' }}>30 CLUBS</span>
            </div>
            <div style={{ display: 'grid', gap: 9 }}>
              {data.ranks.map((m, i) => (
                <div key={m.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13.5, paddingTop: i > 0 ? 7 : 0, borderTop: i > 0 ? `1px solid ${C.soft}` : 'none' }}>
                  <span style={{ fontWeight: 700, color: C.body }}>{m.label}</span>
                  <span style={{ fontWeight: 800, color: C.ink }}>
                    {m.display} <span style={{ color: C.orangeText, marginLeft: 5 }}>#{m.rank}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderTop: `4px solid ${NAVY}`, borderRadius: 10, padding: '14px 18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>Top Hitters (100+ PA)</span>
              <span style={{ fontSize: 9.5, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: NAVY, color: '#FFFFFF' }}>OPS · HR</span>
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              {data.topHitters.map((h, i) => (
                <div key={h.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13.5, paddingTop: i > 0 ? 8 : 0, borderTop: i > 0 ? `1px solid ${C.soft}` : 'none' }}>
                  <span>
                    <b style={{ color: C.ink }}>{h.name}</b>
                    <span style={{ color: C.mute, fontWeight: 700, marginLeft: 7 }}>{h.pos}</span>
                  </span>
                  <span style={{ fontWeight: 800, color: C.orangeText }}>
                    {h.ops} <span style={{ color: C.mute, fontWeight: 600 }}>· {h.hr} HR ({h.pa} PA)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <WatermarkFooter note={`Season-to-date team offense & active-roster hitter leaders (100+ PA). Independent, not affiliated with MLB.`} />
      </div>
    </div>
  )
}

function DefenseCardCanvas({ data, markUri }: { data: DefenseExportData; markUri: string }) {
  return (
    <div
      style={{
        width: CARD_W,
        height: CARD_H,
        background: C.cream,
        color: C.ink,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <CardHeaderBanner
        eyebrow="DEFENSE & RUNNING"
        subline={`${data.season} MLB Regular Season · OAA, 1B Leads & Steals`}
        headline={`${data.teamName} — ${data.oaa} OAA · ${data.sb} SB`}
      />

      <div style={{ padding: '16px 34px 18px', display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.line}`,
            borderRadius: 12,
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: C.cream,
                border: `2px solid ${C.orange}`,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={markUri} alt="" width={32} height={32} style={{ objectFit: 'contain' }} />
            </span>
            <div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.ink }}>{data.teamName}</div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: C.mute }}>
                {data.oaaRank ? `#${data.oaaRank} MLB OAA` : 'Club OAA'} · {data.sbRank ? `#${data.sbRank} MLB SB` : 'Club SB'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            {[
              { k: '1B Primary / Sec', v: `${data.primaryLead} / ${data.secondaryLead}` },
              { k: 'Sprint Speed', v: data.sprintSpeed },
            ].map(item => (
              <div key={item.k} style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '6px 12px' }}>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.mute }}>{item.k}</div>
                <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, marginTop: 1 }}>{item.v}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, flex: 1 }}>
          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: '16px 18px' }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 10 }}>
              Outs Above Average by Area
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              {data.oaaAreas.slice(0, 6).map(a => {
                const v = a.team
                const pos = v != null && v >= 0
                return (
                  <div key={a.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
                    <span style={{ fontWeight: 700, color: C.body }}>{a.label}</span>
                    <span style={{ fontWeight: 800, color: v == null ? C.mute : pos ? C.orangeText : C.blue }}>
                      {v == null ? '—' : `${v > 0 ? '+' : ''}${Math.round(v)}`}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: '16px 18px' }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#0D3B66', marginBottom: 10 }}>
              Top Baserunners &amp; 1B Leads
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              {data.topRunners.slice(0, 5).map(r => (
                <div key={r.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
                  <span style={{ fontWeight: 800, color: C.ink }}>{r.name}</span>
                  <span style={{ fontWeight: 800, color: C.orangeText }}>
                    {r.sb}–{r.cs} SB <span style={{ color: C.mute, fontWeight: 600 }}>· {r.lead}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <WatermarkFooter note="Statcast OAA, 1B primary/secondary leads, and season-to-date stolen bases. Independent, not affiliated with MLB." />
      </div>
    </div>
  )
}

function RosterCardCanvas({ data, markUri }: { data: RosterExportData; markUri: string }) {
  return (
    <div
      style={{
        width: CARD_W,
        height: CARD_H,
        background: C.cream,
        color: C.ink,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <CardHeaderBanner
        eyebrow="40-MAN ROSTER CONSTRUCTION"
        subline={`${data.season} MLB 40-Man · Handedness, Age, Origin & Control`}
        headline={`${data.teamName} — ${data.rosterSize} Players · Avg Age ${data.avgAge}`}
      />

      <div style={{ padding: '16px 34px 18px', display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.line}`,
            borderRadius: 12,
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: C.cream,
                border: `2px solid ${C.orange}`,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={markUri} alt="" width={32} height={32} style={{ objectFit: 'contain' }} />
            </span>
            <div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.ink }}>{data.teamName}</div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: C.mute }}>
                Hitters: {data.hittersMix} · Pitchers: {data.pitchersMix}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            {[
              { k: 'Multi-Year', v: `${data.multiYearCount}` },
              { k: 'Options', v: `${data.optionCount}` },
              { k: 'Intl Share', v: data.intlPct },
            ].map(item => (
              <div key={item.k} style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '6px 12px' }}>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.mute }}>{item.k}</div>
                <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, marginTop: 1 }}>{item.v}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, flex: 1 }}>
          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: '16px 18px' }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 10 }}>
              40-Man Age Distribution
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              {data.ageGroups.map(a => (
                <div key={a.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
                  <span style={{ fontWeight: 700, color: C.body }}>{a.label}</span>
                  <span style={{ fontWeight: 800, color: C.ink }}>{a.count} players</span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: '16px 18px' }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#0D3B66', marginBottom: 10 }}>
              Birth Countries
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              {data.topCountries.slice(0, 5).map(c => (
                <div key={c.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
                  <span style={{ fontWeight: 800, color: C.ink }}>{c.label}</span>
                  <span style={{ fontWeight: 800, color: C.orangeText }}>{c.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <WatermarkFooter note="MLB 40-man roster (excl. 60-day IL) & verified x9lab-db contract control. Independent, not affiliated with MLB." />
      </div>
    </div>
  )
}

export default function TeamXExportCard({
  payload,
  buttonLabel = 'Export as card',
}: {
  payload: TeamExportPayload
  buttonLabel?: string
}) {
  const acct = useAccount()
  const isPro = acct.state === 'pro'
  const signedIn = acct.state === 'free' || acct.state === 'pro'

  const [open, setOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [copied, setCopied] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const markUri = teamLogoUrl(payload.teamId)

  async function handleDownload() {
    if (!cardRef.current || !isPro) return
    setExporting(true)
    try {
      const dataUrl = await toPng(cardRef.current, {
        width: CARD_W,
        height: CARD_H,
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: C.cream,
      })
      const link = document.createElement('a')
      link.download = `xlab9-${payload.abbrev.toLowerCase()}-${payload.kind}-${payload.season}.png`
      link.href = dataUrl
      link.click()
    } catch (e) {
      log.error('TeamXExportCard', 'PNG export failed', e)
    } finally {
      setExporting(false)
    }
  }

  async function handleCopyPost() {
    try {
      await navigator.clipboard.writeText(buildTweetCopy(payload))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (e) {
      log.error('TeamXExportCard', 'copy failed', e)
    }
  }

  return (
    <>
      <style>{`
        .tx-export-btn {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          min-height: 36px;
          padding: 0 13px;
          border-radius: 6px;
          border: 1px solid ${C.orangeBorder};
          background: ${C.orangeTint};
          color: ${C.orangeText};
          font-family: ${SANS};
          font-size: 12.5px;
          font-weight: 800;
          cursor: pointer;
          white-space: nowrap;
          transition: background-color 160ms cubic-bezier(0.23, 1, 0.32, 1), border-color 160ms cubic-bezier(0.23, 1, 0.32, 1), color 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .tx-export-btn[data-locked="true"] {
          background: ${C.surface};
          border-color: ${C.lineStrong};
          color: ${C.ink};
        }
        .tx-export-btn:active { transform: scale(0.97); }
        .tx-export-btn:focus-visible { outline: 2px solid ${C.orange}; outline-offset: 2px; }
        @media (hover: hover) and (pointer: fine) {
          .tx-export-btn:hover {
            background: ${C.orange};
            border-color: ${C.orange};
            color: #FFFFFF;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .tx-export-btn { transition: none; }
          .tx-export-btn:active { transform: none; }
        }
      `}</style>

      <button
        type="button"
        className="tx-export-btn"
        data-locked={!isPro ? 'true' : 'false'}
        onClick={() => setOpen(true)}
      >
        {isPro ? <Share2 size={13} aria-hidden="true" /> : <Lock size={12} aria-hidden="true" />}
        <span>{buttonLabel}</span>
        {!isPro && (
          <span
            style={{
              fontSize: 9.5,
              fontWeight: 800,
              letterSpacing: '0.06em',
              padding: '1px 5px',
              borderRadius: 4,
              background: C.orange,
              color: '#FFFFFF',
            }}
          >
            PRO
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Export ${payload.teamName} ${payload.kind} X card`}
          onClick={e => {
            if (e.target === e.currentTarget) setOpen(false)
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: 'rgba(35, 31, 27, 0.48)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            fontFamily: SANS,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: isPro ? 820 : 480,
              background: C.surface,
              border: `1px solid ${C.lineStrong}`,
              borderRadius: 14,
              padding: 22,
              boxShadow: '0 20px 60px rgba(35, 31, 27, 0.24)',
              display: 'grid',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                  x9Lab Pro Export · 1200×675 (X Ready)
                </div>
                <h3 style={{ margin: '2px 0 0', fontSize: 19, fontWeight: 800, color: C.ink }}>
                  {payload.teamName} — {payload.kind === 'overview' ? 'Club Snapshot' : payload.kind === 'season' ? 'Season Story' : payload.kind === 'identity' ? 'Club Identity' : payload.kind === 'pitching' ? 'Pitching Staff' : payload.kind === 'contracts' ? 'Contracts & CBT' : payload.kind === 'offense' ? 'Offense Profile' : payload.kind === 'defense' ? 'Defense & Running' : '40-Man Roster'} Card
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close export modal"
                onClick={() => setOpen(false)}
                style={{
                  appearance: 'none',
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  border: `1px solid ${C.line}`,
                  background: C.cream,
                  color: C.ink,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>

            {isPro ? (
              <>
                <div
                  style={{
                    width: '100%',
                    aspectRatio: '16 / 9',
                    overflow: 'hidden',
                    borderRadius: 10,
                    border: `1px solid ${C.line}`,
                    background: C.cream,
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      width: CARD_W,
                      height: CARD_H,
                      transform: 'scale(0.64)',
                      transformOrigin: 'top left',
                    }}
                  >
                    <div ref={cardRef}>
                      {payload.kind === 'overview' ? (
                        <OverviewCardCanvas data={payload} markUri={markUri} />
                      ) : payload.kind === 'season' ? (
                        <SeasonCardCanvas data={payload} markUri={markUri} />
                      ) : payload.kind === 'identity' ? (
                        <IdentityCardCanvas data={payload} markUri={markUri} />
                      ) : payload.kind === 'pitching' ? (
                        <PitchingCardCanvas data={payload} markUri={markUri} />
                      ) : payload.kind === 'contracts' ? (
                        <ContractsCardCanvas data={payload} markUri={markUri} />
                      ) : payload.kind === 'offense' ? (
                        <OffenseCardCanvas data={payload} markUri={markUri} />
                      ) : payload.kind === 'defense' ? (
                        <DefenseCardCanvas data={payload} markUri={markUri} />
                      ) : (
                        <RosterCardCanvas data={payload} markUri={markUri} />
                      )}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={exporting}
                      className="tp-btn-primary"
                      style={{
                        appearance: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        minHeight: 40,
                        padding: '0 16px',
                        borderRadius: 6,
                        border: 'none',
                        background: C.orange,
                        color: '#FFFFFF',
                        fontFamily: SANS,
                        fontSize: 13.5,
                        fontWeight: 800,
                        cursor: exporting ? 'wait' : 'pointer',
                      }}
                    >
                      <Download size={15} aria-hidden="true" />
                      <span>{exporting ? 'Rendering PNG…' : 'Download PNG (2×)'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyPost}
                      className="tp-btn-secondary"
                      style={{
                        appearance: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        minHeight: 40,
                        padding: '0 14px',
                        borderRadius: 6,
                        border: `1px solid ${C.lineStrong}`,
                        background: C.surface,
                        color: C.ink,
                        fontFamily: SANS,
                        fontSize: 13.5,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {copied ? <Check size={15} color={C.goodText} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                      <span>{copied ? 'Copied X copy' : 'Copy X post copy'}</span>
                    </button>
                  </div>

                  <span style={{ fontSize: 12, fontWeight: 700, color: C.mute }}>
                    Watermarked xlab9.com · 2400×1350 retina PNG
                  </span>
                </div>
              </>
            ) : (
              <div
                style={{
                  background: C.cream,
                  border: `1px solid ${C.orangeBorder}`,
                  borderRadius: 10,
                  padding: 18,
                  display: 'grid',
                  gap: 12,
                }}
              >
                <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, lineHeight: 1.4 }}>
                  Unlock Pro X-Card Exports for {payload.teamShort} &amp; all 30 MLB clubs
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13.5, color: C.body, lineHeight: 1.45 }}>
                  <li>Publication-ready 1200×675 (2× retina) PNG graphics formatted for X</li>
                  <li>Anchored MLB percentiles, Pythagorean run-diff splits, and season curves</li>
                  <li>One-click X post copy with sample sizes included</li>
                </ul>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
                  <Link
                    href="/pricing"
                    className="tp-btn-primary"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      minHeight: 40,
                      padding: '0 16px',
                      borderRadius: 6,
                      background: C.orange,
                      color: '#FFFFFF',
                      fontSize: 13.5,
                      fontWeight: 800,
                      textDecoration: 'none',
                    }}
                  >
                    Upgrade to Pro →
                  </Link>
                  {!signedIn && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false)
                        openSignup('x_export_card')
                      }}
                      className="tp-btn-secondary"
                      style={{
                        appearance: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        minHeight: 40,
                        padding: '0 14px',
                        borderRadius: 6,
                        border: `1px solid ${C.lineStrong}`,
                        background: C.surface,
                        color: C.ink,
                        fontFamily: SANS,
                        fontSize: 13.5,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Create free account
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
