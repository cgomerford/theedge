'use client'

// src/components/defense-lab/CatcherStudioPanel.tsx
//
// Player-First Catcher Defense Studio:
//   - MLB Headshot + Team Logo for every catcher (no team grouping, no pitcher hold tab)
//   - 4 Core Pillars: Pitch Framing Runs Saved, Pop Time (2B & 3B), Throwing Runners Out (SB Runs + Arm), Glove-to-Release Exchange
//   - Pop Time Efficiency Breakdown: Exchange vs Throw Flight split + CS vs Overall vs SB pop-time comparison against MLB average
//   - True 1:1 Portrait Strike Zone (17" x 24") framed by Savant's 8 Shadow-Zone Border Cells

import { useMemo, useState } from 'react'
import { C, SANS, percentileBand } from '@/components/team/ui'
import { playerHeadshotUrl, teamLogoUrl } from '@/lib/mlb'
import { useTabShareCard, type TabShareCardSpec } from '@/components/lab-profile/TabShareContext'
import { resolveTeam, type DefenseCatcher } from '@/lib/defense-lab/metrics'

type CatcherSort = 'framingRuns' | 'pop2bSec' | 'exchangeSec' | 'armMph' | 'sbRuns' | 'drs'

const POS_ACCENT = C.orange
const POS_TINT = C.orangeTint
const POS_INK = C.orangeText
const NEG_COLOR = C.blueText

const signed = (n: number | null | undefined, digits = 1) => {
  if (n == null || !Number.isFinite(n)) return '-'
  const s = digits > 0 ? n.toFixed(digits) : String(Math.round(n))
  return `${n > 0 ? '+' : ''}${s}`
}

function pctColor(pct: number | null): string {
  if (pct == null) return '#CBD5E1'
  if (pct >= 75) return C.orange
  if (pct <= 25) return C.blue
  return '#78716C'
}

/** True 1:1 Portrait Strike Zone (17" wide x 24" tall) with 8 Shadow-Zone Framing Border Cells around it. */
function ShadowFramingZoneSvg({ catcher }: { catcher: DefenseCatcher }) {
  const byZone = new Map(catcher.shadowCells.map(c => [c.zone, c]))

  const zx = 99
  const zy = 64
  const zw = 102
  const zh = 144
  const pad = 48

  const rects: { zone: 11 | 12 | 13 | 14 | 16 | 17 | 18 | 19; x: number; y: number; w: number; h: number }[] = [
    { zone: 11, x: zx - pad, y: zy - pad, w: pad, h: pad },
    { zone: 12, x: zx, y: zy - pad, w: zw, h: pad },
    { zone: 13, x: zx + zw, y: zy - pad, w: pad, h: pad },
    { zone: 14, x: zx - pad, y: zy, w: pad, h: zh },
    { zone: 16, x: zx + zw, y: zy, w: pad, h: zh },
    { zone: 17, x: zx - pad, y: zy + zh, w: pad, h: pad },
    { zone: 18, x: zx, y: zy + zh, w: zw, h: pad },
    { zone: 19, x: zx + zw, y: zy + zh, w: pad, h: pad },
  ]

  const cellFill = (rv: number) => {
    if (rv > 0) return `rgba(232, 98, 44, ${(0.16 + Math.min(1, rv / 3.5) * 0.48).toFixed(2)})`
    if (rv < 0) return `rgba(43, 108, 176, ${(0.16 + Math.min(1, Math.abs(rv) / 3.5) * 0.48).toFixed(2)})`
    return '#F5F5F7'
  }

  return (
    <svg
      viewBox="0 0 300 304"
      width="100%"
      style={{ maxWidth: 310, display: 'block', margin: '0 auto' }}
      role="img"
      aria-label={`8-zone shadow framing map for ${catcher.name} with true 17 by 24 inch strike zone`}
    >
      {rects.map(r => {
        const cell = byZone.get(r.zone)
        const rv = cell?.rv ?? 0
        const pct = cell?.pct
        const cx = r.x + r.w / 2
        const cy = r.y + r.h / 2
        return (
          <g key={r.zone}>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={cellFill(rv)} stroke="#FFFFFF" strokeWidth={1.6} />
            <text x={cx} y={cy - 3} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#1D1D1F">
              {pct != null ? `${pct.toFixed(0)}%` : '-'}
            </text>
            <text x={cx} y={cy + 10} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={rv > 0 ? '#9A3412' : rv < 0 ? '#1E40AF' : '#6E6E73'}>
              {signed(rv, 1)} r
            </text>
          </g>
        )
      })}

      {/* True 17" x 24" inner strike zone rectangle */}
      <rect x={zx} y={zy} width={zw} height={zh} fill="#FFFFFF" stroke="#0F172A" strokeWidth={2} />
      {[1, 2].map(i => (
        <g key={i}>
          <line x1={zx + (zw / 3) * i} y1={zy} x2={zx + (zw / 3) * i} y2={zy + zh} stroke="#E2E8F0" strokeWidth={1} />
          <line x1={zx} y1={zy + (zh / 3) * i} x2={zx + zw} y2={zy + (zh / 3) * i} stroke="#E2E8F0" strokeWidth={1} />
        </g>
      ))}
      <text x={zx + zw / 2} y={zy + zh / 2 - 4} textAnchor="middle" fontSize={11} fontWeight={800} fill="#64748B">
        STRIKE ZONE
      </text>
      <text x={zx + zw / 2} y={zy + zh / 2 + 12} textAnchor="middle" fontSize={10} fontWeight={700} fill="#64748B">
        17&quot; × 24&quot; (1:1)
      </text>

      {/* Aligned 17-inch home plate directly beneath zone */}
      <polygon
        points={`${zx},${zy + zh + pad + 10} ${zx + zw},${zy + zh + pad + 10} ${zx + zw},${zy + zh + pad + 18} ${zx + zw / 2},${zy + zh + pad + 28} ${zx},${zy + zh + pad + 18}`}
        fill="#FFFFFF"
        stroke="#0F172A"
        strokeWidth={1.5}
      />
      <text x={zx + zw / 2} y={12} textAnchor="middle" fontSize={10} fontWeight={800} fill="#64748B">
        Catcher&apos;s View · Border Strike% &amp; Framing Runs
      </text>
    </svg>
  )
}

/** Visual breakdown of Pop Time: Exchange vs Flight + Caught Stealing vs Stolen Base splits. */
function PopTimeBreakdownCard({
  catcher,
  avgPop2bSec,
  avgExchangeSec,
}: {
  catcher: DefenseCatcher
  avgPop2bSec: number
  avgExchangeSec: number
}) {
  const pop2b = catcher.pop2bSec
  const exch = catcher.exchangeSec
  const flight = pop2b != null && exch != null ? Math.max(0.8, Math.round((pop2b - exch) * 100) / 100) : null
  const avgFlight = Math.round((avgPop2bSec - avgExchangeSec) * 100) / 100
  const csGap = catcher.pop2bCsSec != null && catcher.pop2bSbSec != null
    ? Math.round((catcher.pop2bSbSec - catcher.pop2bCsSec) * 100) / 100
    : null

  // Scale bars between 1.75s (fastest) and 2.18s (slowest) so shorter bar = faster pop time
  const minT = 1.75
  const maxT = 2.18
  const toPct = (sec: number) => Math.max(6, Math.min(100, ((sec - minT) / (maxT - minT)) * 100))
  const avgMarkerPct = toPct(avgPop2bSec)

  const splitRows: { label: string; sec: number | null; note: string; color: string }[] = [
    { label: 'On Caught Stealing (CS)', sec: catcher.pop2bCsSec, note: 'When he nails the runner', color: POS_ACCENT },
    { label: 'Overall Pop to 2B', sec: catcher.pop2bSec, note: `${catcher.pop2bCount ?? 0} attempts`, color: '#1D1D1F' },
    { label: 'On Stolen Bases (SB)', sec: catcher.pop2bSbSec, note: 'When runner beats throw', color: NEG_COLOR },
  ]

  return (
    <div style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: '#FAFAFB', display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 6 }}>
        <b style={{ fontSize: 13.5 }}>Pop Time &amp; Release Efficiency</b>
        <span style={{ fontSize: 11.5, color: C.mute }}>Shorter time = faster throw · MLB avg {avgPop2bSec.toFixed(2)}s</span>
      </div>

      {/* Stacked Exchange + Ball Flight Bar */}
      {pop2b != null && exch != null && flight != null ? (
        <div style={{ display: 'grid', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span>
              <b style={{ color: POS_INK }}>Exchange {exch.toFixed(2)}s</b>{' '}
              <span style={{ color: C.mute }}>(avg {avgExchangeSec.toFixed(2)}s)</span>
            </span>
            <span>
              <b>Throw Flight {flight.toFixed(2)}s</b>{' '}
              <span style={{ color: C.mute }}>(avg {avgFlight.toFixed(2)}s)</span>
            </span>
          </div>
          <div style={{ display: 'flex', height: 14, borderRadius: 6, overflow: 'hidden', background: C.sand }}>
            <div
              style={{
                width: `${(exch / pop2b) * 100}%`,
                background: POS_ACCENT,
                height: '100%',
              }}
              title={`Glove-to-release exchange: ${exch.toFixed(2)}s`}
            />
            <div
              style={{
                width: `${(flight / pop2b) * 100}%`,
                background: '#64748B',
                height: '100%',
              }}
              title={`Ball flight to 2B: ${flight.toFixed(2)}s`}
            />
          </div>
          <div style={{ fontSize: 11.5, color: C.body }}>
            {exch <= avgExchangeSec - 0.02
              ? `Quick transfer (${(avgExchangeSec - exch).toFixed(2)}s faster than MLB avg) drives his pop time.`
              : flight <= avgFlight - 0.02
                ? `Raw arm carry (${catcher.armMph?.toFixed(1) ?? '-'} mph) makes up time in the air.`
                : `Balanced transfer (${exch.toFixed(2)}s) and throw flight (${flight.toFixed(2)}s) to second base.`}
          </div>
        </div>
      ) : (
        <div style={{ fontSize: 12, color: C.mute }}>Pop time and exchange split requires qualifying stolen-base attempts to 2B.</div>
      )}

      {/* CS vs Overall vs SB Pop Split Comparison */}
      <div style={{ display: 'grid', gap: 8, paddingTop: 8, borderTop: `1px solid ${C.line}` }}>
        {splitRows.map(row => (
          <div key={row.label} style={{ display: 'grid', gridTemplateColumns: '150px minmax(0, 1fr) 52px', alignItems: 'center', gap: 8 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.ink }}>{row.label}</div>
              <div style={{ fontSize: 10.5, color: C.mute }}>{row.note}</div>
            </div>
            <div style={{ position: 'relative', height: 12, background: '#E2E8F0', borderRadius: 4 }}>
              {/* MLB Avg vertical tick */}
              <div
                style={{
                  position: 'absolute',
                  left: `${avgMarkerPct}%`,
                  top: -2,
                  bottom: -2,
                  width: 2,
                  background: '#0F172A',
                  zIndex: 2,
                }}
                title={`MLB Avg ${avgPop2bSec.toFixed(2)}s`}
              />
              {row.sec != null && (
                <div
                  style={{
                    width: `${toPct(row.sec)}%`,
                    height: '100%',
                    background: row.color,
                    borderRadius: 4,
                    opacity: 0.85,
                  }}
                />
              )}
            </div>
            <div style={{ textAlign: 'right', fontSize: 12.5, fontWeight: 800, color: row.sec != null ? row.color : C.mute }}>
              {row.sec != null ? `${row.sec.toFixed(2)}s` : '-'}
            </div>
          </div>
        ))}

        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: 11.5, color: C.body, paddingTop: 4 }}>
          <span>
            {csGap != null && csGap > 0
              ? `Throws ${csGap.toFixed(2)}s faster on Caught Stealing than on Stolen Bases.`
              : csGap != null && csGap < 0
                ? `Consistent pop time across CS and SB attempts.`
                : 'Vertical black line marks MLB average pop time.'}
          </span>
          {catcher.pop3bSec != null && (
            <span style={{ fontWeight: 700, color: C.ink }}>
              Pop to 3B: {catcher.pop3bSec.toFixed(2)}s{catcher.pop3bCount ? ` (${catcher.pop3bCount} att)` : ''}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

export default function CatcherStudioPanel({
  catchers,
  baselines,
  initialSelectedId,
}: {
  catchers: DefenseCatcher[]
  baselines: { avgPop2bSec: number; avgExchangeSec: number; avgShadowStrikePct: number; avgPrimaryLeadFt: number; avgSecondaryLeadFt: number }
  initialSelectedId?: number
}) {
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState<CatcherSort>('framingRuns')
  const [selectedId, setSelectedId] = useState<number>(
    initialSelectedId ?? catchers.find(c => c.shadowCells.length > 0 && c.pop2bSec != null)?.playerId ?? catchers[0]?.playerId ?? 0,
  )

  const filteredCatchers = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = catchers.filter(
      c => !q || c.name.toLowerCase().includes(q) || c.teamAbbrev.toLowerCase().includes(q) || c.teamName.toLowerCase().includes(q),
    )
    const lowerIsBetter = sortBy === 'pop2bSec' || sortBy === 'exchangeSec'
    return [...list].sort((a, b) => {
      const av = a[sortBy]
      const bv = b[sortBy]
      if (av == null && bv == null) return 0
      if (av == null) return 1
      if (bv == null) return -1
      return lowerIsBetter ? av - bv : bv - av
    })
  }, [catchers, query, sortBy])

  const active = useMemo(
    () => catchers.find(c => c.playerId === selectedId) ?? filteredCatchers[0] ?? catchers[0] ?? null,
    [catchers, selectedId, filteredCatchers],
  )

  const activeTeam = active ? resolveTeam(active.teamAbbrev) : null
  const bestEdge = useMemo(() => {
    if (!active || active.shadowCells.length === 0) return null
    return [...active.shadowCells].sort((a, b) => b.rv - a.rv)[0]
  }, [active])
  const worstEdge = useMemo(() => {
    if (!active || active.shadowCells.length === 0) return null
    return [...active.shadowCells].sort((a, b) => a.rv - b.rv)[0]
  }, [active])

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!active) return null
    return {
      tabKey: 'defense-catcher',
      tabLabel: 'Catcher Defense',
      season: 2026,
      headline: `${active.name}: ${signed(active.framingRuns, 1)} Framing Runs, ${active.pop2bSec ? `${active.pop2bSec.toFixed(2)}s` : '-'} Pop 2B, ${active.exchangeSec ? `${active.exchangeSec.toFixed(2)}s` : '-'} Exchange`,
      sampleNote: `${active.framingPitches ?? 0} called pitches · ${active.pop2bCount ?? 0} SB attempts`,
      subject: {
        name: active.name,
        playerId: active.playerId,
        teamId: activeTeam?.id,
        teamName: active.teamName,
        facts: active.innings ? `C · ${active.innings} inn` : 'Catcher · 2026 MLB',
      },
      kpis: [
        { label: 'Framing Runs', value: `${signed(active.framingRuns, 1)} r`, pct: active.framingPct, accent: (active.framingRuns ?? 0) >= 0 ? 'blue' : 'bad' },
        { label: 'Pop Time 2B', value: active.pop2bSec != null ? `${active.pop2bSec.toFixed(2)}s` : '-', pct: active.popPct, accent: 'ink' },
        { label: 'Exchange', value: active.exchangeSec != null ? `${active.exchangeSec.toFixed(2)}s` : '-', pct: active.exchangePct, accent: 'ink' },
        { label: 'Arm Strength', value: active.armMph != null ? `${active.armMph.toFixed(1)} mph` : '-', pct: active.armPct, accent: 'ink' },
      ],
      visual: {
        kind: 'percentiles',
        title: 'Catcher Defense Percentiles (0-99 MLB)',
        subtitle: `MLB avg Pop ${baselines.avgPop2bSec.toFixed(2)}s · Exchange ${baselines.avgExchangeSec.toFixed(2)}s · Edge K% ${baselines.avgShadowStrikePct.toFixed(1)}%`,
        items: [
          { label: 'Framing Runs', value: `${signed(active.framingRuns, 1)} r`, pct: active.framingPct, league: '0.0' },
          { label: 'Pop Time 2B', value: active.pop2bSec != null ? `${active.pop2bSec.toFixed(2)}s` : '-', pct: active.popPct, league: `${baselines.avgPop2bSec.toFixed(2)}s` },
          { label: 'Exchange', value: active.exchangeSec != null ? `${active.exchangeSec.toFixed(2)}s` : '-', pct: active.exchangePct, league: `${baselines.avgExchangeSec.toFixed(2)}s` },
          { label: 'Arm Strength', value: active.armMph != null ? `${active.armMph.toFixed(1)} mph` : '-', pct: active.armPct },
        ],
      },
    }
  }, [active, activeTeam?.id, baselines.avgExchangeSec, baselines.avgPop2bSec, baselines.avgShadowStrikePct])
  useTabShareCard(shareSpec)

  return (
    <div style={{ display: 'grid', gap: 18, fontFamily: SANS, fontVariantNumeric: 'tabular-nums', color: C.ink }}>
      {/* Hero Selected Catcher Profile (Player-First) */}
      {active && (
        <section style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: 20, background: '#FFFFFF', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 22, alignItems: 'start' }}>
          <div style={{ display: 'grid', gap: 14 }}>
            {/* Catcher Identity: MLB Headshot + Team Logo */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={playerHeadshotUrl(active.playerId, 120)}
                alt={active.name}
                width={68}
                height={68}
                style={{ borderRadius: '50%', objectFit: 'cover', objectPosition: 'top', border: `2px solid ${C.line}`, background: '#F1F5F9', flexShrink: 0 }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  {activeTeam && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={teamLogoUrl(activeTeam.id)} alt="" width={20} height={20} style={{ objectFit: 'contain' }} />
                  )}
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: POS_INK }}>
                    Catcher Defense · {active.teamName}
                  </span>
                </div>
                <h2 style={{ margin: '2px 0 2px', fontSize: 26, fontWeight: 800, letterSpacing: '-.02em' }}>{active.name}</h2>
                <div style={{ fontSize: 12, color: C.mute }}>
                  {active.innings ? `${active.innings} innings caught` : '2026 MLB Catcher'}
                  {active.drs != null ? ` · ${signed(active.drs, 0)} DRS` : ''}
                  {active.sampleNote ? ` · ${active.sampleNote}` : ''}
                </div>
              </div>
            </div>

            {/* 4 Core Catcher Defense KPIs */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, padding: '12px 0', borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>Framing Saved</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: (active.framingRuns ?? 0) > 0 ? POS_INK : (active.framingRuns ?? 0) < 0 ? NEG_COLOR : C.ink }}>
                  {signed(active.framingRuns, 1)} r
                </div>
                <div style={{ fontSize: 10.5, color: C.mute }}>
                  {active.shadowStrikePct != null ? `${active.shadowStrikePct.toFixed(1)}% edge K` : 'Shadow K%'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>Pop Time 2B</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: active.pop2bSec != null && active.pop2bSec <= baselines.avgPop2bSec ? POS_INK : C.ink }}>
                  {active.pop2bSec != null ? `${active.pop2bSec.toFixed(2)}s` : '-'}
                </div>
                <div style={{ fontSize: 10.5, color: C.mute }}>Avg {baselines.avgPop2bSec.toFixed(2)}s</div>
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>Throw Out / Arm</div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>
                  {active.armMph != null ? `${active.armMph.toFixed(1)}` : '-'}
                  {active.armMph != null && <span style={{ fontSize: 11.5, color: C.mute }}> mph</span>}
                </div>
                <div style={{ fontSize: 10.5, color: C.mute }}>SB Runs {signed(active.sbRuns, 0)}</div>
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>Exchange</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: active.exchangeSec != null && active.exchangeSec <= baselines.avgExchangeSec ? POS_INK : C.ink }}>
                  {active.exchangeSec != null ? `${active.exchangeSec.toFixed(2)}s` : '-'}
                </div>
                <div style={{ fontSize: 10.5, color: C.mute }}>Avg {baselines.avgExchangeSec.toFixed(2)}s</div>
              </div>
            </div>

            {/* Pop Time & Release Efficiency Breakdown */}
            <PopTimeBreakdownCard
              catcher={active}
              avgPop2bSec={baselines.avgPop2bSec}
              avgExchangeSec={baselines.avgExchangeSec}
            />

            {/* Anchored MLB Percentile Bars (0-99) */}
            <div style={{ display: 'grid', gap: 9 }}>
              {[
                { label: 'Pitch Framing Runs Saved', val: `${signed(active.framingRuns, 1)} r`, pct: active.framingPct, sub: `${active.framingPitches ?? 0} called pitches · MLB shadow strike avg ${baselines.avgShadowStrikePct.toFixed(1)}%` },
                { label: 'Pop Time to 2B (faster = higher pct)', val: active.pop2bSec != null ? `${active.pop2bSec.toFixed(2)} s` : '-', pct: active.popPct, sub: `${active.pop2bCount ?? 0} throw attempts to 2B` },
                { label: 'Glove-to-Release Exchange', val: active.exchangeSec != null ? `${active.exchangeSec.toFixed(2)} s` : '-', pct: active.exchangePct, sub: `Time from mitt catch to ball release (MLB avg ${baselines.avgExchangeSec.toFixed(2)} s)` },
                { label: 'Throwing Arm Strength', val: active.armMph != null ? `${active.armMph.toFixed(1)} mph` : '-', pct: active.armPct, sub: `Fielding Bible SB Runs ${signed(active.sbRuns, 0)} · DRS ${signed(active.drs, 0)}` },
              ].map(bar => {
                const tone = bar.pct != null ? percentileBand(bar.pct) : null
                return (
                <div key={bar.label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, marginBottom: 4 }}>
                    <span style={{ fontWeight: 800 }}>{bar.label}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <b>{bar.val}</b>
                      {tone && (
                        <span style={{ fontSize: 11, fontWeight: 800, padding: '1px 7px', borderRadius: 99, background: tone.bg, color: tone.fg }}>
                          {bar.pct}
                        </span>
                      )}
                    </span>
                  </div>
                  <div style={{ height: 7, background: C.sand, borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{ width: `${bar.pct ?? 0}%`, height: '100%', background: pctColor(bar.pct), borderRadius: 4 }} />
                  </div>
                  <div style={{ fontSize: 11, color: C.mute, marginTop: 2 }}>{bar.sub}</div>
                </div>
                )
              })}
            </div>
          </div>

          {/* Right Column: 8-Zone Shadow Framing Map + Best/Worst Edge Readout */}
          <div style={{ background: '#FAFAFB', border: `1px solid ${C.line}`, borderRadius: 10, padding: 16, display: 'grid', gap: 12 }}>
            <ShadowFramingZoneSvg catcher={active} />
            <div style={{ textAlign: 'center', fontSize: 11.5, color: C.mute }}>
              <b style={{ color: POS_INK }}>Orange border</b> = stealing strikes (+runs) · <b style={{ color: NEG_COLOR }}>Blue border</b> = losing borderline calls
            </div>

            {bestEdge && worstEdge && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                <div style={{ padding: '10px 12px', borderRadius: 6, background: '#FFFFFF', border: `1px solid ${C.orangeBorder}` }}>
                  <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: POS_INK }}>Best Framing Edge</div>
                  <div style={{ fontSize: 14, fontWeight: 800, marginTop: 2 }}>{bestEdge.label}</div>
                  <div style={{ fontSize: 11.5, color: C.body }}>
                    {signed(bestEdge.rv, 1)} runs · {bestEdge.pct.toFixed(0)}% strikes
                  </div>
                </div>
                <div style={{ padding: '10px 12px', borderRadius: 6, background: '#FFFFFF', border: '1px solid #BFDBFE' }}>
                  <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: NEG_COLOR }}>Weakest Edge</div>
                  <div style={{ fontSize: 14, fontWeight: 800, marginTop: 2 }}>{worstEdge.label}</div>
                  <div style={{ fontSize: 11.5, color: C.body }}>
                    {signed(worstEdge.rv, 1)} runs · {worstEdge.pct.toFixed(0)}% strikes
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Player-First Searchable & Sortable Catcher Leaderboard */}
      <section style={{ border: `1px solid ${C.line}`, borderRadius: 10, background: '#FFFFFF', overflow: 'hidden' }}>
        <div style={{ padding: '14px 16px', borderBottom: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h3 data-cue="MLB Catchers Leaderboard" style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>
              MLB Catchers ({filteredCatchers.length})
            </h3>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {([
                ['framingRuns', 'Framing Runs'],
                ['pop2bSec', 'Pop 2B'],
                ['exchangeSec', 'Exchange'],
                ['armMph', 'Arm mph'],
                ['sbRuns', 'SB Runs'],
                ['drs', 'DRS'],
              ] as const).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={sortBy === k}
                  onClick={() => setSortBy(k)}
                  style={{
                    minHeight: 36,
                    padding: '0 10px',
                    borderRadius: 6,
                    border: `1px solid ${sortBy === k ? POS_ACCENT : C.lineStrong}`,
                    background: sortBy === k ? POS_TINT : '#FFFFFF',
                    color: sortBy === k ? POS_INK : C.ink,
                    fontWeight: 700,
                    fontSize: 12,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search catcher or club..."
            style={{ minHeight: 40, padding: '0 12px', borderRadius: 7, border: `1px solid ${C.lineStrong}`, fontSize: 13, fontFamily: 'inherit', minWidth: 210 }}
          />
        </div>

        <div className="ov-scroll" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 11 }}>
                <th style={{ textAlign: 'left', padding: '10px 12px', position: 'sticky', left: 0, background: '#FFFFFF', zIndex: 2 }}>Catcher</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>Framing Runs</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>Edge K%</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>Pop 2B (s)</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>CS Pop (s)</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>Exchange (s)</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>Arm (mph)</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>SB Runs</th>
                <th style={{ textAlign: 'right', padding: '10px 12px' }}>DRS</th>
              </tr>
            </thead>
            <tbody>
              {filteredCatchers.slice(0, 75).map(c => {
                const isSel = active?.playerId === c.playerId
                const tm = resolveTeam(c.teamAbbrev)
                return (
                  <tr
                    key={c.playerId}
                    onClick={() => setSelectedId(c.playerId)}
                    style={{ borderTop: `1px solid ${C.line}`, background: isSel ? POS_TINT : '#FFFFFF', cursor: 'pointer' }}
                  >
                    <td style={{ padding: '8px 12px', position: 'sticky', left: 0, background: isSel ? POS_TINT : '#FFFFFF', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={playerHeadshotUrl(c.playerId, 60)}
                          alt=""
                          width={28}
                          height={28}
                          style={{ borderRadius: '50%', objectFit: 'cover', objectPosition: 'top', background: '#F1F5F9', flexShrink: 0 }}
                        />
                        {tm && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={teamLogoUrl(tm.id)} alt="" width={16} height={16} style={{ objectFit: 'contain', flexShrink: 0 }} />
                        )}
                        <span style={{ fontWeight: 800 }}>{c.name}</span>
                        <span style={{ fontWeight: 600, color: C.mute, fontSize: 11.5 }}>{c.teamAbbrev}</span>
                      </div>
                    </td>
                    <td style={{ padding: '8px 8px', textAlign: 'right', fontWeight: 800, color: (c.framingRuns ?? 0) > 0 ? POS_INK : (c.framingRuns ?? 0) < 0 ? NEG_COLOR : C.ink }}>
                      {signed(c.framingRuns, 1)}
                    </td>
                    <td style={{ padding: '8px 8px', textAlign: 'right' }}>{c.shadowStrikePct != null ? `${c.shadowStrikePct.toFixed(1)}%` : '-'}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right', fontWeight: 700, color: c.pop2bSec != null && c.pop2bSec <= baselines.avgPop2bSec ? POS_INK : C.ink }}>
                      {c.pop2bSec != null ? c.pop2bSec.toFixed(2) : '-'}
                    </td>
                    <td style={{ padding: '8px 8px', textAlign: 'right', color: C.mute }}>{c.pop2bCsSec != null ? c.pop2bCsSec.toFixed(2) : '-'}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right' }}>{c.exchangeSec != null ? c.exchangeSec.toFixed(2) : '-'}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right' }}>{c.armMph != null ? c.armMph.toFixed(1) : '-'}</td>
                    <td style={{ padding: '8px 8px', textAlign: 'right', fontWeight: 700, color: (c.sbRuns ?? 0) > 0 ? POS_INK : (c.sbRuns ?? 0) < 0 ? NEG_COLOR : C.mute }}>
                      {signed(c.sbRuns, 0)}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700 }}>{signed(c.drs, 0)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
