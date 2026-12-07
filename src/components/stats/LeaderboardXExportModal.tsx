'use client'

// src/components/stats/LeaderboardXExportModal.tsx
//
// Pro-only 1200x675 (2x retina 2400x1350) @x9LabHQ MLB Leaderboard Broadcast
// Graphic studio for /mlb/stats:
//   - Crisp inline SVG Top-10 horizontal bar chart with dashed Board Average
//     reference line and per-player MLB percentile badges
//   - #1 League Leader spotlight with sample size, gap over #2, and gap vs avg
//   - SVG Pool Distribution Spread bar (Min -> Median -> Top-10 Cutoff -> #1)
//   - Dedicated off-screen unscaled 1200x675 capture node + document.fonts.ready
//     so PNG exports are 100% pixel-perfect and never inherit preview scaling

import { useRef, useState } from 'react'
import Link from 'next/link'
import { Check, Copy, Download, Lock, Share2, X } from 'lucide-react'
import { toPng } from 'html-to-image'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import { C, SANS, DISPLAY } from '@/components/team/ui'
import { headshotUrl } from '@/lib/mlb-assets'
import { log } from '@/lib/log'

const avatarSrc = (id: number) => headshotUrl(id, 120)

const CARD_W = 1200
const CARD_H = 675
const NAVY = '#0D3B66'
const COOL_BLUE = '#3F7CC4'

export type ExportLeaderboardRow = {
  id: number
  name: string
  team: string
  n: number
  primaryNum: number
  primaryDisplay: string
  pct: number | null
  secondaryLabel?: string
  secondaryDisplay?: string
}

export type LeaderboardExportPayload = {
  exportName: string
  boardLabel: string
  statLabel: string
  nLabel: string
  nDigits: number
  season: number
  asc: boolean
  minText: string | null
  poolCount: number
  boardAvgDisplay: string
  boardAvgNum: number | null
  poolMinNum: number | null
  poolMinDisplay: string
  poolMedianNum: number | null
  poolMedianDisplay: string
  rows: ExportLeaderboardRow[]
}

function buildTweetCopy(p: LeaderboardExportPayload): string {
  const top3 = p.rows
    .slice(0, 3)
    .map((r, i) => `${i + 1}. ${r.name} (${r.team}) — ${r.primaryDisplay} (${p.nDigits ? r.n.toFixed(p.nDigits) : r.n} ${p.nLabel})`)
  return [
    `MLB ${p.season} ${p.statLabel} Leaders (n = ${p.poolCount}, avg ${p.boardAvgDisplay}):`,
    ...top3,
    `Full sortable leaderboards & percentiles on xlab9.com/mlb/stats`,
    '#MLB',
  ].join('\n')
}

function fmtDelta(diff: number): string {
  const abs = Math.abs(diff)
  if (abs < 1) return abs.toFixed(3).replace(/^0/, '')
  if (abs < 10) return abs.toFixed(2)
  return abs.toFixed(1)
}

function LeaderboardCardCanvas({ p }: { p: LeaderboardExportPayload }) {
  const top10 = p.rows.slice(0, 10)
  const first = top10[0]
  const second = top10[1]
  const third = top10[2]
  const tenth = top10[top10.length - 1]

  const allVals = [
    ...top10.map(r => r.primaryNum),
    ...(p.boardAvgNum != null ? [p.boardAvgNum] : []),
  ]
  const maxVal = Math.max(0.001, ...allVals)
  const minVal = Math.min(...allVals)

  // Map stat to horizontal bar width (0..1) inside the SVG chart
  const barFrac = (v: number): number => {
    if (p.asc) {
      // Lower is better (ERA, WHIP, FIP): invert so lowest (#1) has longest bar
      const hi = Math.max(maxVal * 1.06, (p.boardAvgNum ?? maxVal) * 1.08)
      const lo = Math.max(0, minVal * 0.82)
      const span = Math.max(0.15, hi - lo)
      return Math.max(0.14, Math.min(1, (hi - v) / span))
    }
    const lo = minVal > 0 && maxVal / Math.max(0.001, minVal) < 2.4 ? minVal * 0.68 : 0
    const span = Math.max(0.001, maxVal - lo)
    return Math.max(0.14, Math.min(1, (v - lo) / span))
  }

  const avgFrac = p.boardAvgNum != null ? barFrac(p.boardAvgNum) : null

  const gapOver2 =
    first && second
      ? `${fmtDelta(first.primaryNum - second.primaryNum)} ${p.asc ? 'lower than' : 'ahead of'} #2`
      : null

  const gapVsAvg =
    first && p.boardAvgNum != null
      ? `${p.asc ? '−' : '+'}${fmtDelta(first.primaryNum - p.boardAvgNum)} vs avg`
      : null

  // SVG bar chart geometry
  const svgW = 670
  const rowH = 40
  const topPad = 14
  const svgH = topPad + top10.length * rowH + 14
  const barX0 = 268
  const barMaxW = 295
  const avgX = avgFrac != null ? barX0 + avgFrac * barMaxW : null

  // Distribution spread bar geometry (Min -> Median -> #10 -> #1)
  const spreadVals = [p.poolMinNum, p.poolMedianNum, tenth?.primaryNum, first?.primaryNum].filter((x): x is number => x != null)
  const spMin = spreadVals.length ? Math.min(...spreadVals) : 0
  const spMax = spreadVals.length ? Math.max(...spreadVals) : 1
  const spPos = (v: number | null): number => {
    if (v == null || spMax === spMin) return 50
    const raw = ((v - spMin) / (spMax - spMin)) * 100
    return p.asc ? 100 - raw : raw
  }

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
      {/* Signature Leaderboard Broadcast Header */}
      <div
        style={{
          background: NAVY,
          color: '#FFFFFF',
          padding: '18px 34px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: `4px solid ${C.orange}`,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ padding: '2px 8px', borderRadius: 4, background: C.orange, color: '#FFFFFF', fontSize: 10.5, fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              MLB {p.season}
            </span>
            <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#FFD4C2' }}>
              {p.boardLabel} LEADERBOARD · n = {p.poolCount} PLAYERS
            </span>
          </div>
          <div style={{ fontFamily: DISPLAY, fontSize: 30, fontWeight: 900, letterSpacing: '-0.025em', lineHeight: 1.1, marginTop: 4 }}>
            Top 10 — {p.statLabel} Leaders
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontFamily: DISPLAY, fontSize: 23, fontWeight: 900, letterSpacing: '-0.02em', color: '#FFFFFF' }}>
            x9Lab
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#FFD4C2' }}>@x9LabHQ · xlab9.com</div>
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div style={{ padding: '18px 34px 16px', display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1.52fr 0.88fr', gap: 18, flex: 1 }}>
          {/* Left: Vector-Crisp Inline SVG Top-10 Bar Chart + Board Avg Line */}
          <div
            style={{
              background: C.surface,
              border: `1px solid ${C.line}`,
              borderRadius: 12,
              padding: '14px 18px 10px',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                Ranked Top 10 · Anchored to Board Avg ({p.boardAvgDisplay})
              </span>
              <span style={{ fontSize: 11, fontWeight: 700, color: C.mute }}>
                Right pill = MLB pct
              </span>
            </div>

            <svg viewBox={`0 0 ${svgW} ${svgH}`} width="100%" style={{ display: 'block', flex: 1 }}>
              <defs>
                {top10.map((r, idx) => {
                  const cy = topPad + idx * rowH + 19
                  return (
                    <clipPath key={r.id} id={`lb-av-${idx}`}>
                      <circle cx={42} cy={cy} r={12.5} />
                    </clipPath>
                  )
                })}
              </defs>
              {/* Board Average vertical dashed reference line */}
              {avgX != null && (
                <g>
                  <line x1={avgX} y1={4} x2={avgX} y2={svgH - 8} stroke={C.mute} strokeWidth={1.5} strokeDasharray="4 4" />
                  <text x={avgX} y={10} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={C.mute}>
                    AVG {p.boardAvgDisplay}
                  </text>
                </g>
              )}

              {top10.map((r, idx) => {
                const y = topPad + idx * rowH
                const bw = barFrac(r.primaryNum) * barMaxW
                const fill = idx === 0 ? C.orange : idx < 3 ? NAVY : COOL_BLUE
                const rankBg = idx === 0 ? C.orange : idx < 3 ? NAVY : C.cream
                const rankFg = idx < 3 ? '#FFFFFF' : C.mute
                const shortName = r.name.length > 16 ? `${r.name.slice(0, 15)}…` : r.name
                return (
                  <g key={r.id}>
                    {idx > 0 && <line x1={0} y1={y - 2} x2={svgW} y2={y - 2} stroke="#F2EFE7" strokeWidth={1} />}
                    {/* Rank badge */}
                    <rect x={0} y={y + 8} width={22} height={22} rx={6} fill={rankBg} />
                    <text x={11} y={y + 23} textAnchor="middle" fontSize={11} fontWeight={900} fill={rankFg}>
                      {idx + 1}
                    </text>

                    {/* Circular player avatar */}
                    <circle cx={42} cy={y + 19} r={13} fill={C.cream} stroke={idx === 0 ? C.orange : C.line} strokeWidth={1.2} />
                    <image
                      href={avatarSrc(r.id)}
                      x={29}
                      y={y + 6}
                      width={26}
                      height={26}
                      preserveAspectRatio="xMidYMin slice"
                      clipPath={`url(#lb-av-${idx})`}
                    />

                    {/* Player Name & Club */}
                    <text x={62} y={y + 22} fontSize={13} fontWeight={idx === 0 ? 800 : 700} fill={C.ink}>
                      {shortName}
                    </text>
                    <text x={228} y={y + 22} fontSize={11} fontWeight={800} fill={C.mute}>
                      {r.team}
                    </text>

                    {/* Track + Bar */}
                    <rect x={barX0} y={y + 11} width={barMaxW} height={15} rx={7.5} fill={C.cream} stroke={C.line} strokeWidth={0.8} />
                    <rect x={barX0} y={y + 11} width={bw} height={15} rx={7.5} fill={fill} />

                    {/* Stat value */}
                    <text x={barX0 + barMaxW + 54} y={y + 23} textAnchor="end" fontSize={14.5} fontWeight={900} fill={idx === 0 ? C.orangeText : C.ink}>
                      {r.primaryDisplay}
                    </text>

                    {/* MLB Percentile pill */}
                    {r.pct != null && (
                      <g>
                        <rect x={barX0 + barMaxW + 64} y={y + 9} width={38} height={20} rx={5} fill={r.pct >= 95 ? C.orangeTint : C.cream} stroke={r.pct >= 95 ? C.orangeBorder : C.line} />
                        <text x={barX0 + barMaxW + 83} y={y + 22.5} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={r.pct >= 95 ? C.orangeText : C.body}>
                          {r.pct}th
                        </text>
                      </g>
                    )}
                  </g>
                )
              })}
            </svg>
          </div>

          {/* Right: #1 Leader Hero + Pool Distribution Spread + Runners-Up */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {first && (
              <div
                style={{
                  background: C.surface,
                  border: `2px solid ${C.orangeBorder}`,
                  borderRadius: 12,
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                    #1 League Leader · {first.team}
                  </span>
                  {gapVsAvg && (
                    <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 7px', borderRadius: 4, background: C.cream, color: NAVY }}>
                      {gapVsAvg}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6 }}>
                  <span
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: '50%',
                      overflow: 'hidden',
                      background: C.cream,
                      border: `2.5px solid ${C.orange}`,
                      flexShrink: 0,
                      display: 'inline-block',
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={avatarSrc(first.id)}
                      alt=""
                      width={54}
                      height={54}
                      crossOrigin="anonymous"
                      style={{ width: 54, height: 54, objectFit: 'cover', objectPosition: 'center top', display: 'block' }}
                    />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontFamily: DISPLAY, fontSize: 25, fontWeight: 900, color: C.ink, letterSpacing: '-0.025em', lineHeight: 1.08 }}>
                      {first.name}
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: C.mute, marginTop: 3 }}>
                      {p.nDigits ? first.n.toFixed(p.nDigits) : first.n} {p.nLabel}
                      {first.secondaryLabel && first.secondaryDisplay ? ` · ${first.secondaryLabel}: ${first.secondaryDisplay}` : ''}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTop: `1px solid ${C.line}` }}>
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: C.mute }}>
                      {p.statLabel}
                    </div>
                    <div style={{ fontFamily: DISPLAY, fontSize: 42, fontWeight: 900, color: C.orangeText, lineHeight: 1, letterSpacing: '-0.03em', marginTop: 2 }}>
                      {first.primaryDisplay}
                    </div>
                  </div>
                  {gapOver2 && (
                    <span style={{ padding: '4px 9px', borderRadius: 6, background: C.orangeTint, border: `1px solid ${C.orangeBorder}`, fontSize: 11.5, fontWeight: 800, color: C.orangeText }}>
                      {gapOver2}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Pool Distribution Spread SVG (Min -> Median -> #10 -> #1) */}
            <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: '12px 16px' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY, marginBottom: 6 }}>
                League Distribution ({p.poolCount} Qualified)
              </div>
              <svg viewBox="0 0 360 54" width="100%" style={{ display: 'block' }}>
                <rect x={14} y={22} width={332} height={8} rx={4} fill={C.cream} stroke={C.line} />
                {/* Highlight top-10 zone */}
                {tenth && first && (
                  <rect
                    x={14 + (spPos(tenth.primaryNum) / 100) * 332}
                    y={22}
                    width={Math.max(8, ((spPos(first.primaryNum) - spPos(tenth.primaryNum)) / 100) * 332)}
                    height={8}
                    rx={4}
                    fill={C.orange}
                  />
                )}
                {/* Median tick */}
                {p.poolMedianNum != null && (
                  <g>
                    <line x1={14 + (spPos(p.poolMedianNum) / 100) * 332} y1={16} x2={14 + (spPos(p.poolMedianNum) / 100) * 332} y2={35} stroke={NAVY} strokeWidth={2} />
                    <text x={14 + (spPos(p.poolMedianNum) / 100) * 332} y={48} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={NAVY}>
                      Med {p.poolMedianDisplay}
                    </text>
                  </g>
                )}
                {/* #10 dot */}
                {tenth && (
                  <g>
                    <circle cx={14 + (spPos(tenth.primaryNum) / 100) * 332} cy={26} r={4.5} fill={NAVY} stroke="#FFFFFF" strokeWidth={1.5} />
                    <text x={14 + (spPos(tenth.primaryNum) / 100) * 332} y={12} textAnchor="middle" fontSize={9} fontWeight={800} fill={C.mute}>
                      #10 ({tenth.primaryDisplay})
                    </text>
                  </g>
                )}
                {/* #1 dot */}
                {first && (
                  <g>
                    <circle cx={14 + (spPos(first.primaryNum) / 100) * 332} cy={26} r={6} fill={C.orange} stroke="#FFFFFF" strokeWidth={2} />
                    <text x={346} y={12} textAnchor="end" fontSize={9.5} fontWeight={900} fill={C.orangeText}>
                      #1 {first.primaryDisplay}
                    </text>
                  </g>
                )}
              </svg>
            </div>

            {/* Chasing #2 & #3 */}
            <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: '12px 16px', display: 'grid', gap: 8, flex: 1, alignContent: 'center' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute }}>
                Chasing the Lead
              </div>
              {[second, third].filter((x): x is ExportLeaderboardRow => !!x).map((r, i) => (
                <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13.5, paddingTop: i > 0 ? 7 : 0, borderTop: i > 0 ? `1px solid ${C.line}` : 'none' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        overflow: 'hidden',
                        background: C.cream,
                        border: `1.5px solid ${C.lineStrong}`,
                        flexShrink: 0,
                        display: 'inline-block',
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={avatarSrc(r.id)}
                        alt=""
                        width={32}
                        height={32}
                        crossOrigin="anonymous"
                        style={{ width: 32, height: 32, objectFit: 'cover', objectPosition: 'center top', display: 'block' }}
                      />
                    </span>
                    <div>
                      <b style={{ color: C.ink }}>#{i + 2} {r.name}</b>{' '}
                      <span style={{ fontSize: 11.5, color: C.mute, fontWeight: 700 }}>({r.team})</span>
                      <div style={{ fontSize: 11, color: C.mute }}>
                        {p.nDigits ? r.n.toFixed(p.nDigits) : r.n} {p.nLabel}
                      </div>
                    </div>
                  </div>
                  <b style={{ fontSize: 19, color: NAVY }}>{r.primaryDisplay}</b>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Watermark */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingTop: 6,
            borderTop: `1px solid ${C.line}`,
            fontSize: 11,
            fontWeight: 700,
            color: C.mute,
          }}
        >
          <span>{p.minText ? `${p.minText} · ` : ''}Data: MLB Stats API / Baseball Savant · Independent, not affiliated with MLB.</span>
          <span style={{ color: C.ink, fontWeight: 800 }}>xlab9.com · @x9LabHQ</span>
        </div>
      </div>
    </div>
  )
}

export default function LeaderboardXExportModal({
  payload,
}: {
  payload: LeaderboardExportPayload
}) {
  const acct = useAccount()
  const isPro = acct.state === 'pro'
  const signedIn = acct.state === 'free' || acct.state === 'pro'

  const [open, setOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [copied, setCopied] = useState(false)
  const captureRef = useRef<HTMLDivElement>(null)

  async function handleDownload() {
    if (!captureRef.current || !isPro) return
    setExporting(true)
    try {
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await document.fonts.ready
      }
      const dataUrl = await toPng(captureRef.current, {
        width: CARD_W,
        height: CARD_H,
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: C.cream,
      })
      const a = document.createElement('a')
      a.download = `${payload.exportName}-${payload.statLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-xcard.png`
      a.href = dataUrl
      a.click()
    } catch (e) {
      log.error('LeaderboardXExportModal', 'PNG export failed', e)
    } finally {
      setExporting(false)
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(buildTweetCopy(payload))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (e) {
      log.error('LeaderboardXExportModal', 'copy failed', e)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          appearance: 'none',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          height: 36,
          padding: '0 12px',
          borderRadius: 7,
          border: `1px solid ${isPro ? C.orangeBorder : C.lineStrong}`,
          background: isPro ? C.orangeTint : C.cream,
          color: isPro ? C.orangeText : C.ink,
          fontFamily: SANS,
          fontSize: 12,
          fontWeight: 800,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        {isPro ? <Share2 size={13} aria-hidden="true" /> : <Lock size={12} aria-hidden="true" />}
        <span>Export X card</span>
        {!isPro && (
          <span style={{ fontSize: 9.5, fontWeight: 900, letterSpacing: '0.06em', padding: '1px 5px', borderRadius: 4, background: C.orange, color: '#FFFFFF' }}>
            PRO
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Export MLB leaderboard X card"
          onClick={e => {
            if (e.target === e.currentTarget) setOpen(false)
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: 'rgba(35, 31, 27, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            fontFamily: SANS,
          }}
        >
          {/* Dedicated off-screen unscaled 1200x675 capture node for razor-sharp 2x PNG export */}
          {isPro && (
            <div
              aria-hidden="true"
              style={{
                position: 'fixed',
                left: -9999,
                top: 0,
                width: CARD_W,
                height: CARD_H,
                pointerEvents: 'none',
              }}
            >
              <div ref={captureRef}>
                <LeaderboardCardCanvas p={payload} />
              </div>
            </div>
          )}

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
                  x9Lab Pro Export · 1200×675 (2× Retina PNG)
                </div>
                <h3 style={{ margin: '2px 0 0', fontSize: 19, fontWeight: 800, color: C.ink }}>
                  MLB Top 10 — {payload.statLabel} Broadcast Card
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
                  <div style={{ width: CARD_W, height: CARD_H, transform: 'scale(0.64)', transformOrigin: 'top left' }}>
                    <LeaderboardCardCanvas p={payload} />
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={exporting}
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
                      <span>{exporting ? 'Rendering 2× PNG…' : 'Download PNG (2400×1350)'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCopy}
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
                    Vector-crisp SVG · Watermarked xlab9.com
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
                  Leaderboard X Graphics &amp; Chart PNG Exports are Pro-only
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13.5, color: C.body, lineHeight: 1.45 }}>
                  <li>Publication-ready 2400×1350 retina Top-10 broadcast graphics for any stat column</li>
                  <li>Anchored board-average reference lines, MLB percentiles &amp; league distribution visuals</li>
                  <li>Download custom Chart Mode graphs (horizontal, vertical, line, scatter) as retina PNG</li>
                </ul>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
                  <Link
                    href="/pricing"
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
                        openSignup('leaderboard_x_export_pro_modal')
                      }}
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
