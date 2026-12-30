'use client'

// src/components/lab-profile/HitterContactBoard.tsx
//
// Rebuilt Batting Lab Contact tab (100% GCP Cloud SQL):
//   1. 6-Tile Contact Scorecard (EV90, Barrel%, Squared-Up%, Blast%, Sweet-Spot%, sxwOBA vs xwOBA)
//   2. The Barrel Map (EV x Launch Angle with true Statcast Barrel Curve & Sweet-Spot band) + 6-Tier Contact Bars
//   3. Smash Efficiency (Max Potential EV vs Actual EV) & Good Pull vs Bad Pull (sxwOBA Waterfall + 2x3 Grid)
//   4. Unified Contact Splits Matrix (By Pitch Type, By Count & Hand, Month by Month, Multi-Season 2024-2026)
//   5. MLB Contact Landscape (interactive peer scatter: EV90 vs Pull-Air% or Barrel% vs Ground-Ball%).

import { useMemo, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import type {
  ContactBipPoint,
  ContactSplitRow,
  ContactTier,
  HitterContactPayload,
  PeerContactPt,
} from '@/lib/lab-profile/hitter-contact'
import ScrollCues from './ScrollCues'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

type FamFilter = 'all' | 'fb' | 'brk' | 'off'
type HandFilter = 'all' | 'R' | 'L'
type ColorBy = 'outcome' | 'dir'
type SplitTab = 'pitch' | 'count' | 'month' | 'season'
type PeerLens = 'power_loft' | 'barrel_gb'

const f1 = (v: number | null, s = '') => (v == null ? '–' : `${v.toFixed(1)}${s}`)
const f3 = (v: number | null) => (v == null ? '–' : (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, ''))
const s3 = (v: number | null) => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(3).replace(/^0/, '')}`)
const pc1 = (v: number | null) => (v == null ? '–' : `${(v * 100).toFixed(1)}%`)

const BLUE_ACCENT = '#1D4ED8'
const BLUE_TINT = '#EFF6FF'
const BLUE_TEXT = '#1E40AF'

const TIER_COL: Record<ContactTier, string> = {
  barrel: '#1D4ED8',
  solid: '#0284C7',
  flare: '#1D9E75',
  under: '#7B7266',
  topped: '#64748B',
  weak: '#B8B0A4',
}

const OUTCOME_COL = {
  hr: '#1E3A8A',
  xbh: '#2563EB',
  single: '#1D9E75',
  out: '#9C9488',
}

const DIR_COL = {
  pull: '#1D4ED8',
  center: '#1D9E75',
  oppo: '#0284C7',
}

function Seg<T extends string>({ value, options, set, label }: { value: T; options: readonly (readonly [T, string])[]; set: (v: T) => void; label: string }) {
  return (
    <div className="ov-seg" role="group" aria-label={label}>
      {options.map(([k, l]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)}>{l}</button>
      ))}
    </div>
  )
}

const CSS = `
.hc{display:grid;gap:16px;font-variant-numeric:tabular-nums;color:${C.ink}}
.hc-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}
.hc-kpi{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:12px}
.hc-kpi-l{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute}}
.hc-kpi-v{font-size:22px;font-weight:800;line-height:1.15;margin-top:3px}
.hc-kpi-s{font-size:11px;color:${C.mute};margin-top:3px}
.hc-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:12px}
.hc-bgrid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:20px;align-items:start}
.hc-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:stretch}
.hc-tiers{display:grid;gap:8px}
.hc-tier{width:100%;text-align:left;border:1px solid ${C.line};border-radius:6px;padding:9px 11px;background:${C.card};cursor:pointer;font:inherit;color:${C.ink};display:grid;gap:5px}
.hc-tier[aria-pressed=true]{border-color:${BLUE_ACCENT};background:${BLUE_TINT}}
.hc-coach-note{margin:0 0 12px;padding:10px 12px;border:1px solid rgba(29,78,216,0.18);border-radius:6px;background:${BLUE_TINT};font-size:12.5px;color:${C.ink};line-height:1.5}
.hc-tier-top{display:flex;justify-content:space-between;align-items:baseline;font-size:12.5px}
.hc-track{position:relative;height:7px;background:${C.sand};border-radius:3px;overflow:visible}
.hc-fill{height:100%;border-radius:3px}
.hc-lg-mark{position:absolute;top:-3px;width:2px;height:13px;background:${C.ink}}
.hc-key{display:flex;flex-wrap:wrap;gap:12px;font-size:11.5px;font-weight:600;color:${C.body};margin-top:8px}
.hc-key i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;vertical-align:middle}
.hc-wf{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:14px}
.hc-wf>div{border:1px solid ${C.line};border-radius:6px;padding:10px;background:${C.cream}}
.hc-wf-l{font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:${C.mute}}
.hc-wf-v{font-size:19px;font-weight:800;margin-top:2px}
.hc-wf-s{font-size:10.5px;color:${C.mute};margin-top:2px}
.hc-sgrid{display:grid;grid-template-columns:64px repeat(3,minmax(0,1fr));gap:6px;align-items:stretch}
.hc-scell{border:1px solid ${C.line};border-radius:6px;padding:10px 8px;text-align:center;background:${C.cream}}
.hc-scell b{display:block;font-size:16px;font-weight:800}
.hc-scell span{display:block;font-size:11px;color:${C.mute};margin-top:2px}
.hc-tabs{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid ${C.line};margin-bottom:14px}
.hc-tabs button{min-height:44px;padding:0 14px;border:0;border-bottom:3px solid transparent;background:none;font:inherit;font-size:13px;font-weight:700;color:${C.mute};cursor:pointer;white-space:nowrap}
.hc-tabs button[aria-selected=true]{border-bottom-color:${BLUE_ACCENT};color:${BLUE_TEXT}}
.hc-dot{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:7px;vertical-align:middle}
.hc-pos{color:${C.goodText};font-weight:800}.hc-neg{color:${C.badText};font-weight:800}
@media(max-width:1200px){.hc-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.hc-bgrid,.hc-two{grid-template-columns:minmax(0,1fr)}}
@media(max-width:640px){.hc-kpis,.hc-wf{grid-template-columns:repeat(2,minmax(0,1fr))}}
`

function BarrelMapSvg({
  points,
  colorBy,
  activeTier,
  picked,
  onPick,
}: {
  points: ContactBipPoint[]
  colorBy: ColorBy
  activeTier: ContactTier | null
  picked: ContactBipPoint | null
  onPick: (p: ContactBipPoint) => void
}) {
  const W = 620, H = 340
  const padL = 46, padR = 18, padT = 20, padB = 40
  // Launch angle [-30, +60] deg on X; Exit Velo [55, 118] mph on Y
  const sx = (la: number) => padL + ((Math.max(-30, Math.min(60, la)) + 30) / 90) * (W - padL - padR)
  const sy = (ev: number) => H - padB - ((Math.max(55, Math.min(118, ev)) - 55) / 63) * (H - padT - padB)

  // Statcast Barrel Zone polygon (98 mph: 26-30 deg -> 116+ mph: 8-50 deg)
  const barrelPoly = [
    [sx(26), sy(98)],
    [sx(18), sy(102)],
    [sx(12), sy(105)],
    [sx(8), sy(107)],
    [sx(8), sy(118)],
    [sx(50), sy(118)],
    [sx(50), sy(105)],
    [sx(39), sy(101)],
    [sx(30), sy(98)],
  ]
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ')

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }} role="img" aria-label="Exit velocity versus launch angle Barrel Map">
      {/* Sweet-Spot band (8 to 32 deg) */}
      <rect x={sx(8)} y={padT} width={sx(32) - sx(8)} height={H - padT - padB} fill="#F4F1EA" />
      <text x={(sx(8) + sx(32)) / 2} y={H - padB - 8} textAnchor="middle" fontSize={10} fontWeight={700} fill={C.mute}>
        8°–32° Sweet Spot
      </text>

      {/* Barrel Zone curve */}
      <polygon points={barrelPoly} fill={BLUE_ACCENT} fillOpacity={0.12} stroke={BLUE_ACCENT} strokeWidth={1.3} strokeDasharray="4 3" />
      <text x={sx(28)} y={sy(112)} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={BLUE_TEXT}>
        BARREL ZONE
      </text>

      {/* Grid lines */}
      {[65, 80, 95, 105, 115].map(ev => (
        <g key={ev}>
          <line x1={padL} y1={sy(ev)} x2={W - padR} y2={sy(ev)} stroke={ev === 95 ? BLUE_ACCENT : C.line} strokeDasharray={ev === 95 ? '5 3' : '3 3'} strokeOpacity={ev === 95 ? 0.75 : 1} />
          <text x={padL - 8} y={sy(ev) + 3.5} textAnchor="end" fontSize={10} fontWeight={ev === 95 ? 800 : 500} fill={ev === 95 ? BLUE_TEXT : C.mute}>{ev}</text>
        </g>
      ))}
      {[-20, 0, 10, 20, 30, 45].map(la => (
        <g key={la}>
          <line x1={sx(la)} y1={padT} x2={sx(la)} y2={H - padB} stroke={C.line} strokeDasharray="3 3" />
          <text x={sx(la)} y={H - padB + 15} textAnchor="middle" fontSize={10} fill={C.mute}>{la}°</text>
        </g>
      ))}
      <text x={W - padR - 4} y={sy(95) - 5} textAnchor="end" fontSize={9.5} fontWeight={700} fill={BLUE_TEXT}>95 mph Hard-Hit</text>
      <text x={(padL + W - padR) / 2} y={H - 7} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.body}>
        Launch Angle (degrees) · Left = Topped/Grounders, Right = Pop-ups
      </text>
      <text x={14} y={(padT + H - padB) / 2} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.body} transform={`rotate(-90 14 ${(padT + H - padB) / 2})`}>
        Exit Velocity (mph)
      </text>

      {points.map((p, i) => {
        const col = colorBy === 'outcome' ? OUTCOME_COL[p.outcome] : DIR_COL[p.dir]
        const dim = activeTier != null && p.tier !== activeTier
        const isSel = picked === p
        return (
          <circle
            key={i}
            cx={sx(p.la)}
            cy={sy(p.ev)}
            r={isSel ? 6 : p.outcome === 'hr' ? 4.4 : 3.2}
            fill={col}
            fillOpacity={dim ? 0.14 : isSel ? 1 : p.outcome === 'hr' ? 0.92 : 0.72}
            stroke={isSel ? C.ink : 'none'}
            strokeWidth={1.6}
            style={{ cursor: 'pointer' }}
            onClick={() => onPick(p)}
          />
        )
      })}
    </svg>
  )
}

function SmashEfficiencySvg({ points }: { points: ContactBipPoint[] }) {
  const valid = points.filter(p => p.maxPotEv != null)
  const W = 520, H = 290
  const padL = 46, padR = 18, padT = 18, padB = 38
  // Max potential EV [85, 128] on X; Actual EV [55, 118] on Y
  const sx = (v: number) => padL + ((Math.max(85, Math.min(128, v)) - 85) / 43) * (W - padL - padR)
  const sy = (v: number) => H - padB - ((Math.max(55, Math.min(118, v)) - 55) / 63) * (H - padT - padB)

  if (!valid.length) {
    return <p style={{ margin: 0, fontSize: 13, color: C.mute }}>No matched bat-tracking balls in play for Smash Efficiency yet.</p>
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }} role="img" aria-label="Max potential exit velocity versus actual exit velocity">
      {/* Squared-Up zone (>= 80% of Max Potential EV) */}
      <polygon
        points={`${sx(85)},${sy(85 * 0.8)} ${sx(128)},${sy(128 * 0.8)} ${sx(128)},${sy(118)} ${sx(118)},${sy(118)} ${sx(85)},${sy(85)}`}
        fill={BLUE_ACCENT}
        fillOpacity={0.09}
      />
      {/* 100% ceiling & 80% squared-up reference lines */}
      <line x1={sx(85)} y1={sy(85)} x2={sx(118)} y2={sy(118)} stroke={C.stone} strokeDasharray="3 3" />
      <line x1={sx(85)} y1={sy(85 * 0.8)} x2={sx(128)} y2={sy(128 * 0.8)} stroke={BLUE_ACCENT} strokeWidth={1.5} strokeDasharray="5 3" />
      <text x={sx(124)} y={sy(124 * 0.8) - 6} textAnchor="end" fontSize={10} fontWeight={800} fill={BLUE_TEXT}>80% Squared-Up line</text>
      <text x={sx(108)} y={sy(112)} textAnchor="end" fontSize={9.5} fill={C.mute}>100% max ceiling</text>

      {[65, 80, 95, 110].map(ev => (
        <g key={ev}>
          <line x1={padL} y1={sy(ev)} x2={W - padR} y2={sy(ev)} stroke={C.line} strokeDasharray="3 3" />
          <text x={padL - 8} y={sy(ev) + 3.5} textAnchor="end" fontSize={10} fill={C.mute}>{ev}</text>
        </g>
      ))}
      {[90, 100, 110, 120].map(m => (
        <g key={m}>
          <line x1={sx(m)} y1={padT} x2={sx(m)} y2={H - padB} stroke={C.line} strokeDasharray="3 3" />
          <text x={sx(m)} y={H - padB + 15} textAnchor="middle" fontSize={10} fill={C.mute}>{m}</text>
        </g>
      ))}
      <text x={(padL + W - padR) / 2} y={H - 7} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.body}>
        Max Potential EV from Bat Speed + Pitch Speed (mph)
      </text>
      <text x={14} y={(padT + H - padB) / 2} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.body} transform={`rotate(-90 14 ${(padT + H - padB) / 2})`}>
        Actual EV (mph)
      </text>

      {valid.map((p, i) => {
        const col = p.blast ? '#1E3A8A' : p.squaredUp ? '#0284C7' : '#94A3B8'
        return (
          <circle
            key={i}
            cx={sx(p.maxPotEv!)}
            cy={sy(p.ev)}
            r={p.blast ? 4 : 2.9}
            fill={col}
            fillOpacity={p.blast ? 0.9 : p.squaredUp ? 0.72 : 0.4}
          />
        )
      })}
    </svg>
  )
}

function PeerLandscapeSvg({
  peers,
  medians,
  playerId,
  lens,
  picked,
  onPick,
}: {
  peers: PeerContactPt[]
  medians: NonNullable<HitterContactPayload['peerMedians']>
  playerId: number
  lens: PeerLens
  picked: PeerContactPt | null
  onPick: (p: PeerContactPt) => void
}) {
  const W = 720, H = 310
  const padL = 50, padR = 22, padT = 22, padB = 40
  const isPowerLoft = lens === 'power_loft'

  const getX = (p: PeerContactPt) => (isPowerLoft ? p.ev90 : p.gbPct * 100)
  const getY = (p: PeerContactPt) => (isPowerLoft ? p.pullAirPct * 100 : p.barrelPct * 100)
  const medX = isPowerLoft ? medians.ev90 : medians.gbPct * 100
  const medY = isPowerLoft ? medians.pullAirPct * 100 : medians.barrelPct * 100

  const xs = peers.map(getX), ys = peers.map(getY)
  const loX = Math.min(...xs) - 0.8, hiX = Math.max(...xs) + 0.8
  const loY = Math.max(0, Math.min(...ys) - 1.5), hiY = Math.max(...ys) + 1.5
  const sx = (v: number) => padL + ((v - loX) / (hiX - loX || 1)) * (W - padL - padR)
  const sy = (v: number) => H - padB - ((v - loY) / (hiY - loY || 1)) * (H - padT - padB)

  const me = peers.find(p => p.id === playerId) ?? null
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map(t => loX + t * (hiX - loX))
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => loY + t * (hiY - loY))

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }} role="img" aria-label="MLB Contact Landscape">
      {/* Median crosshairs */}
      <line x1={sx(medX)} y1={padT} x2={sx(medX)} y2={H - padB} stroke={C.stone} strokeDasharray="4 3" />
      <line x1={padL} y1={sy(medY)} x2={W - padR} y2={sy(medY)} stroke={C.stone} strokeDasharray="4 3" />

      {/* Quadrant labels */}
      <text x={W - padR - 8} y={padT + 14} textAnchor="end" fontSize={10} fontWeight={800} fill={BLUE_TEXT}>
        {isPowerLoft ? 'PULLED-AIR SLUGGERS' : 'HIGH-GB POWER'}
      </text>
      <text x={padL + 8} y={padT + 14} textAnchor="start" fontSize={10} fontWeight={700} fill={C.mute}>
        {isPowerLoft ? 'PULLED LIFT / LIGHT EV' : 'AIR-BALL BARREL HITTERS'}
      </text>
      <text x={W - padR - 8} y={H - padB - 8} textAnchor="end" fontSize={10} fontWeight={700} fill={C.mute}>
        {isPowerLoft ? 'ALL-FIELDS IMPACT' : 'GROUND-BALL CONTACT'}
      </text>

      {yTicks.map((v, i) => (
        <g key={`y-${i}`}>
          <line x1={padL} y1={sy(v)} x2={W - padR} y2={sy(v)} stroke={C.line} strokeOpacity={0.5} />
          <text x={padL - 8} y={sy(v) + 3.5} textAnchor="end" fontSize={10} fill={C.mute}>{v.toFixed(0)}%</text>
        </g>
      ))}
      {xTicks.map((v, i) => (
        <g key={`x-${i}`}>
          <text x={sx(v)} y={H - padB + 15} textAnchor="middle" fontSize={10} fill={C.mute}>{isPowerLoft ? v.toFixed(1) : `${v.toFixed(0)}%`}</text>
        </g>
      ))}
      <text x={(padL + W - padR) / 2} y={H - 7} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.body}>
        {isPowerLoft ? '90th-Percentile Exit Velocity (EV90, mph)' : 'Ground-Ball Rate (%)'}
      </text>
      <text x={14} y={(padT + H - padB) / 2} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.body} transform={`rotate(-90 14 ${(padT + H - padB) / 2})`}>
        {isPowerLoft ? 'Pull-Air%' : 'Barrel%'}
      </text>

      {peers.map(p => {
        if (p.id === playerId) return null
        const isSel = picked?.id === p.id
        return (
          <circle
            key={p.id}
            cx={sx(getX(p))}
            cy={sy(getY(p))}
            r={isSel ? 5.5 : 3}
            fill={isSel ? '#2F6DB5' : '#9C9488'}
            fillOpacity={isSel ? 1 : 0.45}
            stroke={isSel ? C.ink : 'none'}
            strokeWidth={1.5}
            style={{ cursor: 'pointer' }}
            onClick={() => onPick(p)}
          />
        )
      })}
      {me && (
        <g>
          <circle cx={sx(getX(me))} cy={sy(getY(me))} r={7} fill={BLUE_ACCENT} stroke={C.ink} strokeWidth={1.8} />
          <text x={sx(getX(me)) + 10} y={sy(getY(me)) + 4} fontSize={11.5} fontWeight={800} fill={C.ink}>
            {me.name.split(' ').slice(-1)[0]}
          </text>
        </g>
      )}
    </svg>
  )
}

function SplitsTable({ rows, firstHeader, showPitchColor = false }: { rows: ContactSplitRow[]; firstHeader: string; showPitchColor?: boolean }) {
  return (
    <div className="ov-scroll">
      <table className="ov-tbl">
        <thead>
          <tr>
            <th>{firstHeader}</th>
            <th>BIP</th>
            <th>Avg EV</th>
            <th>EV90</th>
            <th>Max EV</th>
            <th>Hard-Hit%</th>
            <th>Barrel%</th>
            <th>Sweet-Spot%</th>
            <th>Squared-up / BIP</th>
            <th>Blast%</th>
            <th>GB%</th>
            <th>xwOBA</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.key}>
              <th>
                {showPitchColor && r.pitchCode && <span className="hc-dot" style={{ background: pitchColor(r.pitchCode) }} />}
                {r.label}
              </th>
              <td>{r.bbe}</td>
              <td><strong>{f1(r.avgEv)}</strong></td>
              <td>{f1(r.ev90)}</td>
              <td>{f1(r.maxEv)}</td>
              <td>{pc1(r.hardPct)}</td>
              <td><strong>{pc1(r.barrelPct)}</strong></td>
              <td>{pc1(r.sweetPct)}</td>
              <td>{pc1(r.squaredPct)}</td>
              <td>{pc1(r.blastPct)}</td>
              <td>{pc1(r.gbPct)}</td>
              <td style={{ fontWeight: 800, color: C.ink }}>{f3(r.xwoba)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function HitterContactBoard({
  data,
  playerId,
  name,
  mapOnly,
}: {
  data: HitterContactPayload | null
  playerId: number
  name: string
  /** The Contact tab shows only the Barrel Map from this board, under the three-season charts (2026-12-30). */
  mapOnly: boolean
}) {
  const [fam, setFam] = useState<FamFilter>('all')
  const [hand, setHand] = useState<HandFilter>('all')
  const [colorBy, setColorBy] = useState<ColorBy>('outcome')
  const [activeTier, setActiveTier] = useState<ContactTier | null>(null)
  const [pickedBip, setPickedBip] = useState<ContactBipPoint | null>(null)
  const [splitTab, setSplitTab] = useState<SplitTab>('pitch')
  const [peerLens, setPeerLens] = useState<PeerLens>('power_loft')
  const [pickedPeer, setPickedPeer] = useState<PeerContactPt | null>(null)

  const filteredPoints = useMemo(() => {
    if (!data) return []
    return data.points.filter(p => {
      if (fam !== 'all' && p.family !== fam) return false
      if (hand !== 'all' && p.pThrows !== hand) return false
      return true
    })
  }, [data, fam, hand])

  const launchWindows = useMemo(() => {
    const defs = [
      { key: 'gb', label: 'Topped / Grounders', range: 'Under 0°', test: (la: number) => la < 0 },
      { key: 'low', label: 'Low Hard Liners', range: '0° to 10°', test: (la: number) => la >= 0 && la < 10 },
      { key: 'ld', label: 'Line-Drive Sweet Spot', range: '10° to 22°', test: (la: number) => la >= 10 && la < 22 },
      { key: 'hr', label: 'Home-Run Loft Window', range: '22° to 32°', test: (la: number) => la >= 22 && la <= 32 },
      { key: 'pop', label: 'Under / Pop-Ups', range: 'Above 32°', test: (la: number) => la > 32 },
    ]
    const tot = Math.max(1, filteredPoints.length)
    return defs.map(d => {
      const ps = filteredPoints.filter(p => d.test(p.la))
      const n = ps.length
      const avgEv = n ? ps.reduce((s, p) => s + p.ev, 0) / n : null
      const hardPct = n ? ps.filter(p => p.ev >= 95).length / n : null
      const barrelPct = n ? ps.filter(p => p.tier === 'barrel').length / n : null
      const hitPct = n ? ps.filter(p => p.outcome !== 'out').length / n : null
      const hrs = ps.filter(p => p.outcome === 'hr').length
      const xws = ps.map(p => p.xwoba).filter((v): v is number => v != null)
      const xwoba = xws.length ? xws.reduce((a, b) => a + b, 0) / xws.length : null
      return { ...d, n, share: n / tot, avgEv, hardPct, barrelPct, hitPct, hrs, xwoba }
    })
  }, [filteredPoints])

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!data) return null
    const sm = data.summary
    const bestWin = [...launchWindows]
      .filter(w => w.n >= 10 && w.xwoba != null)
      .sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0))[0]
    return {
      tabKey: 'contact',
      tabLabel: 'Contact Lab',
      headline: mapOnly ? `${data.season} exit speed and launch angle on every tracked ball in play.` : `${data.season} Barrel Map, launch-angle windows, and squared-up contact efficiency.`,
      season: data.season,
      sampleNote: `${data.bbe} tracked balls in play · ${data.season} MLB regular season · Baseball Savant`,
      kpis: [
        { label: 'EV90', value: f1(sm.ev90, ' mph'), sub: `Avg EV ${f1(sm.avgEv, ' mph')}`, accent: 'blue' },
        { label: 'Barrel %', value: pc1(sm.barrelPct), sub: sm.lgBarrelPct != null ? `lg ${pc1(sm.lgBarrelPct)}` : undefined },
        { label: 'Squared-Up %', value: pc1(sm.squaredPct), sub: `Blast ${pc1(sm.blastPct)}` },
        { label: 'Hard-Hit %', value: pc1(sm.hardPct), sub: `Max ${f1(sm.maxEv, ' mph')}` },
      ],
      visual: {
        kind: 'barrelMap',
        title: `Barrel Map (${filteredPoints.length} balls in play)`,
        subtitle: 'Exit velocity vs launch angle with Statcast Barrel Zone & 95 mph Hard-Hit line',
        points: filteredPoints.map(p => ({
          la: p.la,
          ev: p.ev,
          outcome: p.outcome === 'hr' ? 'hr' : p.outcome === 'out' ? 'out' : 'hit',
        })),
        windows: launchWindows
          .filter(w => w.key === 'ld' || w.key === 'hr' || w.key === 'gb')
          .map(w => ({
            label: w.label,
            share: w.share,
            detail: `${w.n} BIP · ${w.xwoba != null ? w.xwoba.toFixed(3).replace(/^0/, '') : '–'} xwOBA`,
          })),
      },
      highlights: mapOnly ? [] : [
        ...(bestWin ? [{ label: 'Top launch window', value: `${bestWin.range} (${bestWin.xwoba?.toFixed(3).replace(/^0/, '')} xwOBA)`, tone: 'good' as const }] : []),
        { label: 'Sweet-Spot % (8-32°)', value: pc1(sm.sweetPct), tone: 'blue' },
        { label: 'Avg smash efficiency', value: sm.avgEfficiency != null ? `${Math.round(sm.avgEfficiency * 100)}%` : '–' },
      ],
    }
  }, [data, filteredPoints, launchWindows, mapOnly])
  useTabShareCard(shareSpec)

  if (!data) {
    return (
      <div className="ov-card" style={{ fontFamily: SANS }}>
        <p style={{ margin: 0, fontSize: 14, color: C.mute }}>No batted-ball contact data stored for {name} yet.</p>
      </div>
    )
  }

  const sm = data.summary
  const sp = data.sprayModel

  return (
    <div className="hc" style={{ fontFamily: SANS }}>
      <style>{CSS}</style>
      <ScrollCues />

      {/* Top 6-Tile Contact Scorecard */}
      {!mapOnly && <div className="hc-kpis">
        <div className="hc-kpi">
          <div className="hc-kpi-l">EV90 (True Power)</div>
          <div className="hc-kpi-v">{f1(sm.ev90, ' mph')}</div>
          <div className="hc-kpi-s">Avg {f1(sm.avgEv)} | Max {f1(sm.maxEv)}</div>
        </div>
        <div className="hc-kpi">
          <div className="hc-kpi-l">Barrel%</div>
          <div className="hc-kpi-v">{pc1(sm.barrelPct)}</div>
          <div className="hc-kpi-s">{sm.barrelN} of {data.bbe} tracked balls in play | MLB {pc1(sm.lgBarrelPct)}</div>
        </div>
        <div className="hc-kpi">
          <div className="hc-kpi-l">Squared-up per ball in play</div>
          <div className="hc-kpi-v">{pc1(sm.squaredPct)}</div>
          <div className="hc-kpi-s">80%+ of the most exit speed possible | {sm.smashN} balls in play</div>
        </div>
        <div className="hc-kpi">
          <div className="hc-kpi-l">Blast%</div>
          <div className="hc-kpi-v">{pc1(sm.blastPct)}</div>
          <div className="hc-kpi-s">75+ mph &amp; squared up</div>
        </div>
        <div className="hc-kpi">
          <div className="hc-kpi-l">Sweet-Spot%</div>
          <div className="hc-kpi-v">{pc1(sm.sweetPct)}</div>
          <div className="hc-kpi-s">8°–32° launch | Hard-hit {pc1(sm.hardPct)} ({sm.hardN} of {sm.bip})</div>
        </div>
        <div className="hc-kpi">
          <div className="hc-kpi-l">sxwOBA (Spray Adj)</div>
          <div className="hc-kpi-v">{f3(sp?.sxwoba ?? null)}</div>
          <div className="hc-kpi-s">xwOBA {f3(sp?.xwoba ?? null)} ({s3(sp?.sprayGap ?? null)})</div>
        </div>
      </div>}

      {/* 1. The Barrel Map + 6-Tier Contact Breakdown */}
      <section className="ov-card">
        <div className="hc-bar">
          <div>
            <h3 className="ov-h">The Barrel Map (Exit Velocity × Launch Angle)</h3>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: C.mute }}>
              Every tracked ball in play ({data.season}). Tap a contact tier on the right to isolate it on the map.
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Seg label="Pitch family" value={fam} set={setFam} options={[['all', 'All'], ['fb', 'Fastballs'], ['brk', 'Breaking'], ['off', 'Offspeed']]} />
            <Seg label="Pitcher hand" value={hand} set={setHand} options={[['all', 'All'], ['R', 'vs RHP'], ['L', 'vs LHP']]} />
            <Seg label="Color by" value={colorBy} set={setColorBy} options={[['outcome', 'Outcome'], ['dir', 'Direction']]} />
          </div>
        </div>

        <div className="hc-bgrid">
          <div>
            <BarrelMapSvg
              points={filteredPoints}
              colorBy={colorBy}
              activeTier={activeTier}
              picked={pickedBip}
              onPick={setPickedBip}
            />
            <div className="hc-key">
              {colorBy === 'outcome' ? (
                <>
                  <span><i style={{ background: OUTCOME_COL.hr }} />Home run</span>
                  <span><i style={{ background: OUTCOME_COL.xbh }} />2B / 3B</span>
                  <span><i style={{ background: OUTCOME_COL.single }} />Single</span>
                  <span><i style={{ background: OUTCOME_COL.out }} />Out</span>
                </>
              ) : (
                <>
                  <span><i style={{ background: DIR_COL.pull }} />Pull</span>
                  <span><i style={{ background: DIR_COL.center }} />Center</span>
                  <span><i style={{ background: DIR_COL.oppo }} />Opposite</span>
                </>
              )}
              <span style={{ marginLeft: 'auto', color: C.mute }}>{filteredPoints.length} shown</span>
            </div>
            {pickedBip && (
              <p style={{ margin: '6px 0 0', fontSize: 12, color: C.body }}>
                Selected BIP: <strong>{pickedBip.ev.toFixed(1)} mph</strong> at <strong>{Math.round(pickedBip.la)}°</strong> ({pickedBip.outcome.toUpperCase()}, {pickedBip.dir}, {pickedBip.pitchType ?? 'Pitch'}
                {pickedBip.xwoba != null ? `, xwOBA ${f3(pickedBip.xwoba)}` : ''}
                {pickedBip.efficiency != null ? `, ${Math.round(pickedBip.efficiency * 100)}% smash eff.` : ''}).
              </p>
            )}
          </div>

          <div className="hc-tiers" role="group" aria-label="6-tier contact quality breakdown">
            {data.tiers.map(t => {
              const delta = t.lgRate != null ? (t.rate - t.lgRate) * 100 : null
              const maxBar = 42
              return (
                <button
                  key={t.key}
                  type="button"
                  className="hc-tier"
                  aria-pressed={activeTier === t.key}
                  onClick={() => setActiveTier(activeTier === t.key ? null : t.key)}
                >
                  <div className="hc-tier-top">
                    <span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: TIER_COL[t.key], marginRight: 6 }} /><strong>{t.label}</strong></span>
                    <span>
                      <strong>{pc1(t.rate)}</strong>
                      <span style={{ color: C.mute, marginLeft: 6, fontSize: 11.5 }}>
                        ({t.n}) | MLB {pc1(t.lgRate)}
                        {delta != null ? ` (${delta >= 0 ? '+' : '-'}${Math.abs(delta).toFixed(1)}pp)` : ''}
                      </span>
                    </span>
                  </div>
                  <div className="hc-track">
                    <div className="hc-fill" style={{ width: `${Math.min(100, (t.rate * 100 / maxBar) * 100)}%`, background: TIER_COL[t.key] }} />
                    {t.lgRate != null && (
                      <span className="hc-lg-mark" style={{ left: `${Math.min(98, (t.lgRate * 100 / maxBar) * 100)}%` }} title={`MLB average ${pc1(t.lgRate)}`} />
                    )}
                  </div>
                </button>
              )
            })}
            <p style={{ margin: '2px 0 0', fontSize: 11, color: C.faint }}>
              Black tick marks MLB {data.season} average (124,038 BIP). Click any tier to highlight it on the Barrel Map.
            </p>
          </div>
        </div>
      </section>

      {/* 1b. Batting Coach Launch-Angle Windows */}
      {!mapOnly && filteredPoints.length > 0 && (
        <section className="ov-card">
          <div className="hc-bar" style={{ marginBottom: 8 }}>
            <div>
              <h3 className="ov-h" style={{ margin: 0 }}>
                Batting coach launch-angle windows ({fam === 'all' ? 'All pitches' : fam === 'fb' ? 'Fastballs' : fam === 'brk' ? 'Breaking' : 'Offspeed'}{hand === 'all' ? '' : ` vs ${hand}HP`})
              </h3>
              <p style={{ margin: '3px 0 0', fontSize: 12.5, color: C.mute }}>
                What actually comes off {name}&apos;s bat in each launch-angle band. Syncs with the pitch-family and pitcher-hand filters above.
              </p>
            </div>
          </div>

          {(() => {
            const usable = launchWindows.filter(w => w.n >= 8 && w.xwoba != null)
            const best = [...usable].sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0))[0] ?? null
            const pop = launchWindows.find(w => w.key === 'pop')
            const gb = launchWindows.find(w => w.key === 'gb')
            return best ? (
              <p className="hc-coach-note">
                <strong>Target production window:</strong> His strongest results arrive in the <b>{best.label}</b> ({best.range}), producing <b>{f3(best.xwoba)} xwOBA</b>, <b>{pc1(best.hitPct)} hits</b>, and <b>{best.hrs} HR</b> on {best.n} balls in play ({Math.round(best.share * 100)}% of contact).
                {gb && gb.n >= 8 ? ` Grounders under 0° drop to ${f3(gb.xwoba)} xwOBA` : ''}
                {pop && pop.n >= 8 ? `, while getting under balls above 32° drops to ${f3(pop.xwoba)} xwOBA.` : '.'}
              </p>
            ) : null
          })()}

          <div className="ov-scroll">
            <table className="ov-tbl">
              <thead>
                <tr>
                  <th>Launch window</th>
                  <th>BIP</th>
                  <th>Share</th>
                  <th>Avg EV</th>
                  <th>Hard-Hit%</th>
                  <th>Barrel%</th>
                  <th>Hit%</th>
                  <th>HR</th>
                  <th>xwOBA</th>
                </tr>
              </thead>
              <tbody>
                {launchWindows.map(w => {
                  const thin = w.n < 8
                  return (
                    <tr key={w.key} style={{ opacity: thin ? 0.55 : 1 }}>
                      <th>
                        <strong style={{ display: 'block', color: C.ink }}>{w.label}</strong>
                        <span style={{ display: 'block', fontSize: 11, fontWeight: 500, color: C.mute }}>{w.range}</span>
                      </th>
                      <td>{w.n}</td>
                      <td>{Math.round(w.share * 100)}%</td>
                      <td><strong>{f1(w.avgEv)}</strong></td>
                      <td>{pc1(w.hardPct)}</td>
                      <td>{pc1(w.barrelPct)}</td>
                      <td>{pc1(w.hitPct)}</td>
                      <td>{w.hrs}</td>
                      <td style={{ fontWeight: 800, color: (w.xwoba ?? 0) >= 0.45 ? BLUE_TEXT : C.ink }}>{f3(w.xwoba)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!mapOnly && <>
      {/* 2. Smash Efficiency & Good Pull vs Bad Pull */}
      <div className="hc-two">
        <section className="ov-card">
          <h3 className="ov-h">Smash Efficiency (Bat Speed -&gt; Exit Velocity)</h3>
          <p style={{ margin: '0 0 10px', fontSize: 12, color: C.mute }}>
            Separates raw bat speed from barrel precision. Above the dashed line = 80%+ of maximum physical exit speed (Squared-Up).
          </p>
          <SmashEfficiencySvg points={data.points} />
          <div className="hc-key">
            <span><i style={{ background: '#1E3A8A' }} />Blast (75+ mph &amp; squared-up)</span>
            <span><i style={{ background: '#0284C7' }} />Squared-up (&gt;=80%)</span>
            <span><i style={{ background: '#94A3B8' }} />Glancing contact</span>
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 12, color: C.body }}>
            Average smash efficiency: <strong>{sm.avgEfficiency != null ? `${(sm.avgEfficiency * 100).toFixed(1)}%` : '–'}</strong> across {sm.smashN} tracked balls in play.
          </p>
        </section>

        <section className="ov-card">
          <h3 className="ov-h">Good Pull vs Bad Pull (Spray-Adjusted Value)</h3>
          <p style={{ margin: '0 0 10px', fontSize: 12, color: C.mute }}>
            How spray direction moves his expected value from xwOBA to spray-adjusted sxwOBA (pulled air lift vs pulled ground-ball tax).
          </p>

          {sp ? (
            <div className="hc-wf">
              <div>
                <div className="hc-wf-l">Base xwOBA</div>
                <div className="hc-wf-v">{f3(sp.xwoba)}</div>
                <div className="hc-wf-s">EV + Launch Angle</div>
              </div>
              <div>
                <div className="hc-wf-l">Wall-Scraper Gain</div>
                <div className={`hc-wf-v ${(sp.wallScraperGain ?? 0) > 0 ? 'hc-pos' : ''}`}>{s3(sp.wallScraperGain)}</div>
                <div className="hc-wf-s">{sp.wallScraperN} pulled HR liners</div>
              </div>
              <div>
                <div className="hc-wf-l">Grounder Tax</div>
                <div className={`hc-wf-v ${(sp.grounderTax ?? 0) < 0 ? 'hc-neg' : ''}`}>{s3(sp.grounderTax)}</div>
                <div className="hc-wf-s">{sp.pulledGbN} pulled grounders</div>
              </div>
              <div>
                <div className="hc-wf-l">Spray sxwOBA</div>
                <div className="hc-wf-v">{f3(sp.sxwoba)}</div>
                <div className="hc-wf-s">Net gap {s3(sp.sprayGap)}</div>
              </div>
            </div>
          ) : (
            <p style={{ margin: '0 0 12px', fontSize: 12.5, color: C.mute }}>Spray-adjusted value model not populated for this season yet.</p>
          )}

          {data.sprayGrid && (
            <>
              <div className="hc-sgrid">
                <div />
                <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 800, color: C.mute, textTransform: 'uppercase' }}>Pull</div>
                <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 800, color: C.mute, textTransform: 'uppercase' }}>Center</div>
                <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 800, color: C.mute, textTransform: 'uppercase' }}>Opposite</div>
                {(['Air', 'Ground'] as const).map(traj => (
                  <div key={traj} style={{ display: 'contents' }}>
                    <div style={{ display: 'flex', alignItems: 'center', fontSize: 12, fontWeight: 800, color: C.body }}>{traj}</div>
                    {(['Pull', 'Center', 'Oppo'] as const).map(dir => {
                      const cell = data.sprayGrid!.cells.find(c => c.traj === traj && c.dir === dir)!
                      const d = cell.lgRate != null ? (cell.rate - cell.lgRate) * 100 : null
                      const hiBg =
                        traj === 'Air' && dir === 'Pull' && d != null && d >= 2
                          ? '#FFF3EE'
                          : traj === 'Ground' && dir === 'Pull' && d != null && d >= 3
                          ? '#EFF5FC'
                          : C.cream
                      return (
                        <div key={`${traj}-${dir}`} className="hc-scell" style={{ background: hiBg }}>
                          <b>{pc1(cell.rate)}</b>
                          <span>{cell.n} BIP {d != null ? `(${d >= 0 ? '+' : '-'}${Math.abs(d).toFixed(1)}pp)` : ''}</span>
                          <span style={{ fontSize: 10, color: C.faint }}>MLB {pc1(cell.lgRate)}</span>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
              <p style={{ margin: '10px 0 0', fontSize: 11, color: C.faint }}>
                Shares of all {data.sprayGrid.nBbe} balls in play compared with MLB {data.season} averages.
              </p>
            </>
          )}
        </section>
      </div>

      {/* 3. Unified Contact Splits Matrix */}
      <section className="ov-card">
        <div className="hc-tabs" role="tablist" aria-label="Contact splits">
          <button type="button" role="tab" aria-selected={splitTab === 'pitch'} onClick={() => setSplitTab('pitch')}>By Pitch Type</button>
          <button type="button" role="tab" aria-selected={splitTab === 'count'} onClick={() => setSplitTab('count')}>By Count &amp; Hand</button>
          <button type="button" role="tab" aria-selected={splitTab === 'month'} onClick={() => setSplitTab('month')}>Month by Month</button>
          <button type="button" role="tab" aria-selected={splitTab === 'season'} onClick={() => setSplitTab('season')}>Multi-Season (2024–2026)</button>
        </div>

        {splitTab === 'pitch' && <SplitsTable rows={data.byPitch} firstHeader="Pitch Type" showPitchColor />}
        {splitTab === 'count' && <SplitsTable rows={data.byCount} firstHeader="Situation / Hand" />}
        {splitTab === 'month' && <SplitsTable rows={data.byMonth} firstHeader="Month" />}
        {splitTab === 'season' && (
          <div className="ov-scroll">
            <table className="ov-tbl">
              <thead>
                <tr>
                  <th>Season</th>
                  <th>BIP</th>
                  <th>EV90</th>
                  <th>Barrel%</th>
                  <th>Solid+Barrel%</th>
                  <th>Pull-Air%</th>
                  <th>GB%</th>
                  <th>xwOBA</th>
                  <th>sxwOBA</th>
                  <th>Spray Gap</th>
                </tr>
              </thead>
              <tbody>
                {data.seasons.map(y => (
                  <tr key={y.season}>
                    <th>{y.season}</th>
                    <td>{y.bbe}</td>
                    <td style={{ fontWeight: 800, color: C.ink }}>{f1(y.ev90, ' mph')}</td>
                    <td><strong>{pc1(y.barrelPct)}</strong></td>
                    <td>{pc1(y.solidBarrelPct)}</td>
                    <td>{pc1(y.pullAirPct)}</td>
                    <td>{pc1(y.gbPct)}</td>
                    <td>{f3(y.xwoba)}</td>
                    <td style={{ fontWeight: 800, color: C.ink }}>{f3(y.sxwoba)}</td>
                    <td className={(y.sprayGap ?? 0) > 0 ? 'hc-pos' : (y.sprayGap ?? 0) < 0 ? 'hc-neg' : ''}>{s3(y.sprayGap)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 4. MLB Contact Landscape */}
      {data.peers.length > 0 && data.peerMedians && (
        <section className="ov-card">
          <div className="hc-bar">
            <div>
              <h3 className="ov-h">MLB Contact Landscape ({data.peers.length} hitters with 100+ BIP)</h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: C.mute }}>
                Where {name} sits among qualified MLB hitters. Dashed crosshairs mark MLB medians. Tap any dot to compare.
              </p>
            </div>
            <Seg
              label="Landscape lens"
              value={peerLens}
              set={setPeerLens}
              options={[['power_loft', 'EV90 vs Pull-Air%'], ['barrel_gb', 'Barrel% vs GB%']]}
            />
          </div>

          <PeerLandscapeSvg
            peers={data.peers}
            medians={data.peerMedians}
            playerId={playerId}
            lens={peerLens}
            picked={pickedPeer}
            onPick={setPickedPeer}
          />

          {pickedPeer && (
            <p style={{ margin: '8px 0 0', fontSize: 12.5, color: C.body }}>
              Selected peer: <strong>{pickedPeer.name}</strong>{pickedPeer.team ? ` (${pickedPeer.team})` : ''} | {pickedPeer.bbe} BIP | EV90 {pickedPeer.ev90.toFixed(1)} mph | Pull-Air {pc1(pickedPeer.pullAirPct)} | Barrel {pc1(pickedPeer.barrelPct)} | GB {pc1(pickedPeer.gbPct)} | sxwOBA {f3(pickedPeer.sxwoba)}
            </p>
          )}
        </section>
      )}

      <p style={{ margin: 0, fontSize: 11, color: C.faint, lineHeight: 1.5 }}>
        {data.season} MLB regular season. Source: Statcast batted balls and bat tracking, and x9Lab&apos;s own model of what a ball in play is worth once its direction is counted. Squared-up here is a share of balls in play; the Statcast tab shows Savant&apos;s share of all swings, so it is lower.
      </p>
      </>}
    </div>
  )
}
