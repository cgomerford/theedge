'use client'

// src/components/lab-profile/HitterSequenceStudio.tsx
//
// Batting Lab Sequencing, Situational & Scouting Dossier Studio:
//   - True 1:1 physical portrait strike zone rectangle (17 in x 24 in, unified px/ft scale)
//   - Game-by-Game scouting breakdown: how he swung, what he sat on, pitch-by-pitch Swing / Contact /
//     Foul / Foul-Tip / Whiff by location, in-game sequences, and plain Plate Appearance cards
//   - 1-click Season PDF Dossier, Executive Summary PDF, and Single-Game Deep PDF exports

import { useEffect, useMemo, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import {
  downloadHitterGamePdf,
  downloadHitterSeasonPdf,
  downloadHitterSeasonSummaryPdf,
  readableCall,
  readableLocation,
  summarizeGameApproach,
} from '@/lib/lab-profile/hitter-game-pdf'
import type { HitterSequencingData, HitterSeqPitch, SituationalRow } from '@/lib/lab-profile/hitter-sequencing'
import type { HitterBattedPayload } from '@/lib/lab-profile/hitter-batted'
import type { HitterUmpireAudit } from '@/lib/lab-profile/hitter-umpires'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { teamLogoUrl } from '@/lib/mlb'
import { MLB_TEAMS } from '@/lib/teams'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

type Tab = 'situations' | 'games' | 'finder'
type SitGroup = 'counts' | 'bases' | 'outs' | 'leverage'

const BLUE_ACCENT = '#1D4ED8'
const BLUE_TINT = '#EFF6FF'
const BLUE_TEXT = '#1E40AF'
const BLUE_BORDER = 'rgba(29, 78, 216, 0.24)'

function OppClubBadge({ abbr }: { abbr: string }) {
  const clean = abbr.replace(/^@\s*/, '').trim()
  const tm = MLB_TEAMS.find(t => t.abbrev === clean)
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      {tm && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={teamLogoUrl(tm.id)} alt={tm.name} width={18} height={18} style={{ width: 18, height: 18, objectFit: 'contain' }} />
      )}
      <span>{abbr}</span>
    </span>
  )
}

function MiniBaseDiamond({ mask }: { mask: number }) {
  const on1 = (mask & 1) !== 0
  const on2 = (mask & 2) !== 0
  const on3 = (mask & 4) !== 0
  return (
    <svg viewBox="0 0 36 30" width={24} height={20} style={{ verticalAlign: 'middle' }} aria-label={mask === 0 ? 'Bases empty' : 'Runners on base'}>
      <polygon points="18,3 23,8 18,13 13,8" fill={on2 ? BLUE_ACCENT : '#E2E8F0'} stroke={on2 ? BLUE_TEXT : '#94A3B8'} strokeWidth={1.1} />
      <polygon points="27,12 32,17 27,22 22,17" fill={on1 ? BLUE_ACCENT : '#E2E8F0'} stroke={on1 ? BLUE_TEXT : '#94A3B8'} strokeWidth={1.1} />
      <polygon points="9,12 14,17 9,22 4,17" fill={on3 ? BLUE_ACCENT : '#E2E8F0'} stroke={on3 ? BLUE_TEXT : '#94A3B8'} strokeWidth={1.1} />
    </svg>
  )
}

const f3 = (v: number | null) => (v == null ? '-' : (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, ''))
const f1 = (v: number | null) => (v == null ? '-' : v.toFixed(1))
const fp = (v: number | null) => (v == null ? '-' : `${(v * 100).toFixed(0)}%`)

type MapOutcomeFilter = 'all' | 'bip' | 'whiff' | 'foul_tip' | 'called'

const BIP_COLOR = '#1D4ED8'
const FOULTIP_COLOR = '#0284C7'
const WHIFF_COLOR = '#1E3A8A'
const CALLED_COLOR = '#1D1D1F'

function formatBasesText(mask: number): string {
  if (mask === 0) return 'Empty'
  if (mask === 7) return 'Loaded'
  const b: string[] = []
  if (mask & 1) b.push('1B')
  if (mask & 2) b.push('2B')
  if (mask & 4) b.push('3B')
  return b.join('/')
}

function RawPitchReadout({
  pitch,
  locked,
  onUnlock,
  detailed = false,
}: {
  pitch: HitterSeqPitch | null
  locked: boolean
  onUnlock: () => void
  detailed?: boolean
}) {
  if (!pitch) {
    return (
      <div style={{ padding: '9px 11px', borderRadius: 6, border: `1px solid ${C.line}`, background: C.cream, fontSize: 12, color: C.mute }}>
        Hover or tap any pitch dot to inspect its raw Statcast coordinates, velocity, outcome, and bat-tracking data.
      </div>
    )
  }

  const rows: [string, string][] = [
    ['Date / Opp', `${pitch.gameDate} vs ${pitch.opp}`],
    ['Inning / State', `Inn ${pitch.inning} · ${pitch.outs ?? '-'} out · ${formatBasesText(pitch.bases)}`],
    ['Count / Hand', `${pitch.balls}-${pitch.strikes} · vs ${pitch.pThrows}HP`],
    ['Pitch / Velo', `${pitch.pitchName} (${pitch.pitchType}) · ${pitch.velo != null ? `${pitch.velo.toFixed(1)} mph` : '-'}`],
    ['Raw Coords', `plate_x ${pitch.plateX != null ? pitch.plateX.toFixed(2) : '-'} ft · plate_z ${pitch.plateZ != null ? pitch.plateZ.toFixed(2) : '-'} ft`],
    ['Zone / Spot', `${pitch.inZone ? 'In zone' : 'Out of zone'} · ${readableLocation(pitch)}`],
    ['Call / Result', `${readableCall(pitch)}${pitch.result ? ` (${pitch.result.replace(/_/g, ' ')})` : ''}`],
    ...(pitch.ev != null || pitch.la != null || pitch.xwoba != null
      ? [
          [
            'Contact / xwOBA',
            [
              pitch.ev != null ? `EV ${pitch.ev.toFixed(1)} mph` : null,
              pitch.la != null ? `LA ${Math.round(pitch.la)}°` : null,
              pitch.xwoba != null ? `xwOBA ${f3(pitch.xwoba)}` : null,
            ]
              .filter(Boolean)
              .join(' · '),
          ] as [string, string],
        ]
      : []),
    ...(pitch.batSpeed != null || pitch.attackAngle != null || pitch.swingLength != null
      ? [
          [
            'Swing / Hawk-Eye',
            [
              pitch.batSpeed != null ? `Bat ${pitch.batSpeed.toFixed(1)} mph` : null,
              pitch.swingLength != null ? `Len ${pitch.swingLength.toFixed(2)} ft` : null,
              pitch.attackAngle != null ? `AA ${pitch.attackAngle.toFixed(1)}°` : null,
              pitch.contactY != null ? `Depth ${pitch.contactY.toFixed(1)}"` : null,
              pitch.missIn != null ? `Miss ${pitch.missIn.toFixed(1)}"` : null,
            ]
              .filter(Boolean)
              .join(' · '),
          ] as [string, string],
        ]
      : []),
  ]

  if (!detailed) {
    return (
      <div style={{ padding: '9px 11px', borderRadius: 6, border: `1px solid ${BLUE_BORDER}`, background: BLUE_TINT, fontSize: 12, color: C.ink, display: 'grid', gap: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <strong>
            {pitch.pitchName} {pitch.velo != null ? `${pitch.velo.toFixed(1)} mph` : ''} · {pitch.balls}-{pitch.strikes} ({readableCall(pitch)})
          </strong>
          {locked && (
            <button
              type="button"
              onClick={onUnlock}
              style={{ border: 0, background: 'none', color: BLUE_TEXT, fontSize: 11, fontWeight: 800, cursor: 'pointer', padding: 0 }}
            >
              Pinned · Clear
            </button>
          )}
        </div>
        <div style={{ color: C.body, lineHeight: 1.45 }}>
          {pitch.gameDate} vs {pitch.opp} (Inn {pitch.inning}, {pitch.outs ?? '-'} out, {formatBasesText(pitch.bases)}) · x {pitch.plateX?.toFixed(2)} ft, z {pitch.plateZ?.toFixed(2)} ft ({readableLocation(pitch)})
          {pitch.ev != null ? ` · EV ${pitch.ev.toFixed(1)} mph${pitch.la != null ? ` (${Math.round(pitch.la)}°)` : ''}` : ''}
          {pitch.xwoba != null ? ` · xwOBA ${f3(pitch.xwoba)}` : ''}
          {pitch.batSpeed != null ? ` · Bat ${pitch.batSpeed.toFixed(1)} mph${pitch.attackAngle != null ? `, AA ${pitch.attackAngle.toFixed(1)}°` : ''}` : ''}
        </div>
      </div>
    )
  }

  return (
    <div style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: '#FFFFFF', display: 'grid', gap: 8, alignContent: 'start' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `1px solid ${C.line}`, paddingBottom: 8 }}>
        <strong style={{ fontSize: 14, color: C.ink }}>Raw pitch data</strong>
        {locked ? (
          <button
            type="button"
            onClick={onUnlock}
            style={{ border: `1px solid ${BLUE_BORDER}`, background: BLUE_TINT, color: BLUE_TEXT, borderRadius: 6, padding: '4px 10px', fontSize: 11.5, fontWeight: 800, cursor: 'pointer' }}
          >
            Pinned · Unpin
          </button>
        ) : (
          <span style={{ fontSize: 11.5, color: C.mute }}>Click dot to pin</span>
        )}
      </div>
      <dl style={{ margin: 0, display: 'grid', gap: 7 }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'grid', gridTemplateColumns: '112px minmax(0, 1fr)', gap: 8, fontSize: 12.5, paddingBottom: 6, borderBottom: `1px solid ${C.line}` }}>
            <dt style={{ color: C.mute, fontWeight: 700 }}>{k}</dt>
            <dd style={{ margin: 0, color: C.ink, fontWeight: 600 }}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/**
 * True 1:1 physical portrait strike zone (17 in = 1.417 ft wide, 24 in = 2.00 ft tall).
 * Dynamically computes aspect-true bounds around ALL pitches (zero clamping, zero truncation),
 * supports hover/tap raw-data inspection, and expands into a full-screen inspector modal.
 */
type PlottedPitch = HitterSeqPitch & { plateX: number; plateZ: number }

function ZoneScatterPortrait({ pitches, label }: { pitches: HitterSeqPitch[]; label: string }) {
  const [expanded, setExpanded] = useState(false)
  const [outcomeFilter, setOutcomeFilter] = useState<MapOutcomeFilter>('all')
  const [hovered, setHovered] = useState<PlottedPitch | null>(null)
  const [pinned, setPinned] = useState<PlottedPitch | null>(null)

  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [expanded])

  const allValid = useMemo(
    () =>
      pitches.filter(
        (p): p is HitterSeqPitch & { plateX: number; plateZ: number } =>
          p.plateX != null && p.plateZ != null && Number.isFinite(p.plateX) && Number.isFinite(p.plateZ),
      ),
    [pitches],
  )

  const shown = useMemo(() => {
    if (outcomeFilter === 'all') return allValid
    return allValid.filter(p => {
      const isFoulTip = p.description === 'foul_tip' || p.description === 'bunt_foul_tip'
      if (outcomeFilter === 'bip') return p.isBip
      if (outcomeFilter === 'whiff') return p.isWhiff
      if (outcomeFilter === 'foul_tip') return isFoulTip
      return p.isCalledStrike
    })
  }, [allValid, outcomeFilter])

  const bounds = useMemo(() => {
    let halfX = 1.85
    let minZ = 0.35
    let maxZ = 4.25
    for (const p of allValid) {
      const ax = Math.min(4.2, Math.abs(p.plateX))
      if (ax + 0.28 > halfX) halfX = ax + 0.28
      const pz = Math.max(-1.0, Math.min(5.8, p.plateZ))
      if (pz - 0.25 < minZ) minZ = pz - 0.25
      if (pz + 0.25 > maxZ) maxZ = pz + 0.25
    }
    const plateTopZ = Math.min(0.05, minZ - 0.08)
    const viewMinZ = plateTopZ - 0.42
    return { halfX, minZ, maxZ, plateTopZ, viewMinZ, spanX: halfX * 2, spanZ: maxZ - viewMinZ }
  }, [allValid])

  const activePitch = pinned && shown.includes(pinned) ? pinned : hovered && shown.includes(hovered) ? hovered : null

  const renderSvg = (widthPx: number, large: boolean) => {
    const pad = large ? 18 : 12
    const pxPerFt = (widthPx - pad * 2) / bounds.spanX
    const heightPx = Math.round(bounds.spanZ * pxPerFt + pad * 2)
    const sx = (px: number) => widthPx / 2 + px * pxPerFt
    const sy = (pz: number) => pad + (bounds.maxZ - pz) * pxPerFt

    const zx1 = sx(-0.708)
    const zx2 = sx(0.708)
    const zy1 = sy(3.5)
    const zy2 = sy(1.5)
    const plateY = sy(bounds.plateTopZ)
    const baseR = large
      ? shown.length > 600 ? 4.4 : shown.length > 250 ? 5.2 : 6.2
      : shown.length > 600 ? 2.6 : shown.length > 250 ? 3.0 : 3.5

    return (
      <svg
        viewBox={`0 0 ${widthPx} ${heightPx}`}
        width="100%"
        style={{
          maxWidth: large ? '100%' : 340,
          maxHeight: large ? '74vh' : undefined,
          display: 'block',
          margin: '0 auto',
        }}
        role="img"
        aria-label={label}
        onClick={e => {
          if (e.target === e.currentTarget) setPinned(null)
        }}
      >
        <rect x={0} y={0} width={widthPx} height={heightPx} fill="#F9F9FB" rx={6} />
        {bounds.minZ < 0.2 && (
          <line x1={pad} y1={sy(0)} x2={widthPx - pad} y2={sy(0)} stroke={C.lineStrong} strokeWidth={0.9} strokeDasharray="3 3" />
        )}
        <rect x={zx1} y={zy1} width={zx2 - zx1} height={zy2 - zy1} fill="#FFFFFF" stroke={C.ink} strokeWidth={large ? 2.1 : 1.6} />
        {[1, 2].map(i => (
          <g key={i} stroke={C.line} strokeWidth={large ? 1 : 0.75}>
            <line x1={zx1 + ((zx2 - zx1) * i) / 3} y1={zy1} x2={zx1 + ((zx2 - zx1) * i) / 3} y2={zy2} />
            <line x1={zx1} y1={zy1 + ((zy2 - zy1) * i) / 3} x2={zx2} y2={zy1 + ((zy2 - zy1) * i) / 3} />
          </g>
        ))}
        <polygon
          points={`${zx1},${plateY} ${zx2},${plateY} ${zx2},${plateY + (large ? 10 : 7)} ${widthPx / 2},${plateY + (large ? 22 : 15)} ${zx1},${plateY + (large ? 10 : 7)}`}
          fill="#E8E8ED"
          stroke={C.mute}
          strokeWidth={1}
        />
        {shown.map((p, i) => {
          const isFoulTip = p.description === 'foul_tip' || p.description === 'bunt_foul_tip'
          const color = p.isBip ? BIP_COLOR : isFoulTip ? FOULTIP_COLOR : p.isWhiff ? WHIFF_COLOR : p.isCalledStrike ? CALLED_COLOR : pitchColor(p.pitchType)
          const isActive = activePitch === p
          const r = (p.isBip ? baseR + 0.8 : isFoulTip ? baseR + 0.5 : baseR) + (isActive ? (large ? 2.8 : 2.2) : 0)
          return (
            <circle
              key={`${p.gamePk}-${p.atBatNumber}-${p.pitchNumber}-${i}`}
              cx={sx(p.plateX)}
              cy={sy(p.plateZ)}
              r={r}
              fill={color}
              fillOpacity={isActive ? 1 : p.isBip || isFoulTip ? 0.88 : 0.68}
              stroke={isActive ? C.ink : '#FFFFFF'}
              strokeWidth={isActive ? (large ? 2.4 : 1.8) : 0.65}
              style={{ cursor: 'pointer' }}
              onPointerEnter={() => setHovered(p)}
              onPointerLeave={() => setHovered(cur => (cur === p ? null : cur))}
              onClick={e => {
                e.stopPropagation()
                setPinned(cur => (cur === p ? null : p))
              }}
            />
          )
        })}
      </svg>
    )
  }

  return (
    <>
      <div style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: '#FFFFFF', display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <b style={{ fontSize: 13.5, color: C.ink, display: 'block' }}>{label}</b>
            <span style={{ fontSize: 11.5, color: C.mute }}>{shown.length.toLocaleString()} pitches · 1:1 Catcher view</span>
          </div>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label="Expand pitch map full screen"
            style={{
              minHeight: 36,
              padding: '0 10px',
              borderRadius: 6,
              border: `1px solid ${BLUE_BORDER}`,
              background: BLUE_TINT,
              color: BLUE_TEXT,
              fontFamily: 'inherit',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Expand ⤢
          </button>
        </div>

        {renderSvg(320, false)}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', fontSize: 11, color: C.mute }}>
          <span><b style={{ color: BIP_COLOR }}>Cobalt</b> In play</span>
          <span><b style={{ color: FOULTIP_COLOR }}>Sky</b> Foul tip</span>
          <span><b style={{ color: WHIFF_COLOR }}>Navy</b> Whiff</span>
          <span><b style={{ color: CALLED_COLOR }}>Black</b> Called strike</span>
        </div>

        <RawPitchReadout pitch={activePitch} locked={Boolean(pinned)} onUnlock={() => setPinned(null)} />
      </div>

      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${label} full screen view`}
          onClick={e => {
            if (e.target === e.currentTarget) setExpanded(false)
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            background: 'rgba(15, 23, 42, 0.56)',
            WebkitBackdropFilter: 'blur(10px)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              width: 'min(1120px, 100%)',
              maxHeight: '94vh',
              overflowY: 'auto',
              background: '#FFFFFF',
              borderRadius: 12,
              border: `1px solid ${C.lineStrong}`,
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
              padding: 20,
              display: 'grid',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, borderBottom: `1px solid ${C.line}`, paddingBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: C.ink }}>{label}</h3>
                <span style={{ fontSize: 12.5, color: C.mute }}>
                  {shown.length.toLocaleString()} of {allValid.length.toLocaleString()} pitches shown · Hover any dot for raw telemetry, click to pin
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 3, padding: 3, background: C.sand, borderRadius: 8, border: `1px solid ${C.line}` }}>
                  {([
                    ['all', 'All'],
                    ['bip', 'In play'],
                    ['whiff', 'Whiffs'],
                    ['foul_tip', 'Foul tips'],
                    ['called', 'Called K'],
                  ] as const).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={outcomeFilter === k}
                      onClick={() => setOutcomeFilter(k)}
                      style={{
                        minHeight: 34,
                        padding: '0 10px',
                        border: 0,
                        borderRadius: 6,
                        background: outcomeFilter === k ? '#FFFFFF' : 'transparent',
                        outline: outcomeFilter === k ? `1px solid ${C.lineStrong}` : 'none',
                        color: outcomeFilter === k ? BLUE_TEXT : C.body,
                        fontFamily: 'inherit',
                        fontSize: 12,
                        fontWeight: outcomeFilter === k ? 800 : 600,
                        cursor: 'pointer',
                      }}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  style={{
                    minHeight: 40,
                    padding: '0 14px',
                    borderRadius: 8,
                    border: `1px solid ${C.lineStrong}`,
                    background: '#FFFFFF',
                    color: C.ink,
                    fontFamily: 'inherit',
                    fontSize: 13,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Close ✕
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(280px, 380px)', gap: 18, alignItems: 'start' }}>
              <div style={{ display: 'grid', gap: 8 }}>
                {renderSvg(620, true)}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'center', fontSize: 12, color: C.mute }}>
                  <span><b style={{ color: BIP_COLOR }}>Cobalt</b> In play</span>
                  <span><b style={{ color: FOULTIP_COLOR }}>Sky</b> Foul tip</span>
                  <span><b style={{ color: WHIFF_COLOR }}>Navy</b> Whiff</span>
                  <span><b style={{ color: CALLED_COLOR }}>Black</b> Called strike</span>
                </div>
              </div>
              <RawPitchReadout pitch={activePitch} locked={Boolean(pinned)} onUnlock={() => setPinned(null)} detailed />
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default function HitterSequenceStudio({
  data,
  batted,
  umpires,
  isPro,
}: {
  data: HitterSequencingData
  batted: HitterBattedPayload | null
  umpires: HitterUmpireAudit | null
  isPro: boolean
}) {
  const [tab, setTab] = useState<Tab>('games')
  const [sitGroup, setSitGroup] = useState<SitGroup>('counts')
  const [selectedKey, setSelectedKey] = useState<string>('0-0')
  const [handFilter, setHandFilter] = useState<'all' | 'R' | 'L'>('all')
  const [selectedGamePk, setSelectedGamePk] = useState<number>(data.games[0]?.gamePk ?? 0)
  const [gameQuery, setGameQuery] = useState('')
  const [prevPitch, setPrevPitch] = useState<string>('ALL')

  const handPitches = useMemo(
    () => (handFilter === 'all' ? data.pitches : data.pitches.filter(p => p.pThrows === handFilter)),
    [data.pitches, handFilter],
  )

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!data.pitches.length) return null
    const pairs = new Map<string, { prev: string; cur: string; n: number; sw: number; wh: number }>()
    const ordered = [...handPitches].sort((a, b) => a.gamePk - b.gamePk || a.atBatNumber - b.atBatNumber || a.pitchNumber - b.pitchNumber)
    for (let i = 1; i < ordered.length; i++) {
      const prevRow = ordered[i - 1]
      const p = ordered[i]
      if (prevRow.gamePk === p.gamePk && prevRow.atBatNumber === p.atBatNumber && prevRow.pitchType && p.pitchType) {
        const key = `${prevRow.pitchType}->${p.pitchType}`
        const cur = pairs.get(key) ?? { prev: prevRow.pitchType, cur: p.pitchType, n: 0, sw: 0, wh: 0 }
        cur.n++
        if (p.isSwing) cur.sw++
        if (p.isWhiff) cur.wh++
        pairs.set(key, cur)
      }
    }
    const topPairs = [...pairs.values()].sort((a, b) => b.n - a.n).slice(0, 6)
    const maxN = Math.max(1, topPairs[0]?.n ?? 1)
    const totHits = data.games.reduce((a, g) => a + g.hits, 0)
    const totAb = data.games.reduce((a, g) => a + g.ab, 0)
    const totHr = data.games.reduce((a, g) => a + g.hr, 0)
    const totBb = data.games.reduce((a, g) => a + g.bb, 0)
    const top = topPairs[0]
    const bestSit = [...data.byCount].filter(r => r.pa >= 15 && r.xwoba != null).sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0))[0]
    return {
      tabKey: 'sequencing',
      tabLabel: 'Sequencing',
      headline: `${data.season} pitch-to-pitch sequencing seen, count leverage, and game-log summary.`,
      season: data.season,
      sampleNote: `${handPitches.length.toLocaleString('en-US')} pitches across ${data.games.length} games · Baseball Savant`,
      kpis: [
        { label: 'Games Logged', value: String(data.games.length), sub: `${totHits}-for-${totAb} · ${totHr} HR · ${totBb} BB`, accent: 'blue' },
        { label: 'Top Pair Seen', value: top ? `${top.prev} → ${top.cur}` : '–', sub: top ? `${top.n} times` : undefined },
        { label: 'Best Count', value: bestSit ? bestSit.label : '–', sub: bestSit?.xwoba != null ? `xwOBA ${bestSit.xwoba.toFixed(3).replace(/^0/, '')}` : undefined, accent: 'good' },
        { label: 'Pitches Seen', value: handPitches.length.toLocaleString('en-US'), sub: handFilter === 'all' ? 'All pitchers' : `vs ${handFilter}HP` },
      ],
      visual: {
        kind: 'bars',
        title: 'Most common 2-pitch sequences faced',
        subtitle: 'Previous pitch followed by next pitch, with batter whiff rate',
        rows: topPairs.map(pr => ({
          label: `${pitchLabel(pr.prev)} → ${pitchLabel(pr.cur)}`,
          valueText: `${pr.n}×`,
          detail: pr.sw >= 8 ? `${Math.round((pr.wh / pr.sw) * 100)}% whiff` : undefined,
          fill: pr.n / maxN,
          color: pitchColor(pr.cur),
        })),
      },
      highlights: [
        { label: 'Season HR / BB', value: `${totHr} HR · ${totBb} BB`, tone: 'blue' },
        { label: 'Tracked pairs', value: String(pairs.size) },
        { label: 'Recent game', value: data.games[0] ? `${data.games[0].gameDate}: ${data.games[0].hits}-${data.games[0].ab}${data.games[0].hr ? `, ${data.games[0].hr} HR` : ''}` : '–' },
      ],
    }
  }, [data, handPitches, handFilter])
  useTabShareCard(shareSpec)

  const sitRows: SituationalRow[] = useMemo(() => {
    if (sitGroup === 'counts') return data.byCount
    if (sitGroup === 'bases') return data.byBaseState
    if (sitGroup === 'outs') return data.byOuts
    return data.byLeverage
  }, [sitGroup, data])

  const selectedPitches = useMemo(() => {
    if (sitGroup === 'counts') {
      const [b, s] = selectedKey.split('-').map(Number)
      if (Number.isFinite(b) && Number.isFinite(s)) return handPitches.filter(p => p.balls === b && p.strikes === s)
    }
    if (sitGroup === 'bases') {
      if (selectedKey === 'empty') return handPitches.filter(p => p.bases === 0)
      if (selectedKey === 'on1') return handPitches.filter(p => p.bases === 1)
      if (selectedKey === 'risp') return handPitches.filter(p => (p.bases & 6) !== 0)
      const bit = Number(selectedKey.replace('b', ''))
      if (Number.isFinite(bit)) return handPitches.filter(p => p.bases === bit)
    }
    if (sitGroup === 'outs') {
      const o = Number(selectedKey.replace('out', ''))
      if (Number.isFinite(o)) return handPitches.filter(p => p.outs === o)
    }
    if (sitGroup === 'leverage') {
      if (selectedKey === 'tied') return handPitches.filter(p => p.margin === 0)
      if (selectedKey === 'close') return handPitches.filter(p => p.margin != null && Math.abs(p.margin) >= 1 && Math.abs(p.margin) <= 2)
      if (selectedKey === 'late_close') return handPitches.filter(p => p.inning >= 7 && p.margin != null && Math.abs(p.margin) <= 2)
      if (selectedKey === 'ahead3') return handPitches.filter(p => p.margin != null && p.margin >= 3)
      if (selectedKey === 'behind3') return handPitches.filter(p => p.margin != null && p.margin <= -3)
    }
    return handPitches
  }, [sitGroup, selectedKey, handPitches])

  const mixInSlice = useMemo(() => {
    const map = new Map<string, { code: string; name: string; n: number; sw: number; wh: number; xw: number; den: number; bs: number; bsN: number }>()
    for (const p of selectedPitches) {
      const r = map.get(p.pitchType) ?? { code: p.pitchType, name: p.pitchName, n: 0, sw: 0, wh: 0, xw: 0, den: 0, bs: 0, bsN: 0 }
      r.n += 1
      if (p.isSwing) r.sw += 1
      if (p.isWhiff) r.wh += 1
      if (p.wobaDen > 0 && p.xwoba != null) { r.xw += p.xwoba; r.den += p.wobaDen }
      if (p.batSpeed != null) { r.bs += p.batSpeed; r.bsN += 1 }
      map.set(p.pitchType, r)
    }
    return [...map.values()].sort((a, b) => b.n - a.n)
  }, [selectedPitches])

  const pitchTypesSeen = useMemo(() => {
    const counts = new Map<string, { code: string; name: string; n: number }>()
    for (const p of handPitches) {
      const c = counts.get(p.pitchType) ?? { code: p.pitchType, name: p.pitchName, n: 0 }
      c.n += 1
      counts.set(p.pitchType, c)
    }
    return [...counts.values()].sort((a, b) => b.n - a.n)
  }, [handPitches])

  const sequencePairs = useMemo(() => {
    const map = new Map<string, { from: string; to: string; toName: string; n: number; sw: number; wh: number; ft: number; xw: number; den: number; bs: number; bsN: number }>()
    for (let i = 1; i < handPitches.length; i++) {
      const prev = handPitches[i - 1]
      const cur = handPitches[i]
      if (prev.gamePk !== cur.gamePk || prev.atBatNumber !== cur.atBatNumber) continue
      if (prevPitch !== 'ALL' && prev.pitchType !== prevPitch) continue
      const key = `${prev.pitchType}>${cur.pitchType}`
      const acc = map.get(key) ?? { from: prev.pitchName, to: cur.pitchType, toName: cur.pitchName, n: 0, sw: 0, wh: 0, ft: 0, xw: 0, den: 0, bs: 0, bsN: 0 }
      acc.n += 1
      if (cur.isSwing) acc.sw += 1
      if (cur.isWhiff) acc.wh += 1
      if (cur.description === 'foul_tip' || cur.description === 'bunt_foul_tip') acc.ft += 1
      if (cur.wobaDen > 0 && cur.xwoba != null) { acc.xw += cur.xwoba; acc.den += cur.wobaDen }
      if (cur.batSpeed != null) { acc.bs += cur.batSpeed; acc.bsN += 1 }
      map.set(key, acc)
    }
    return [...map.values()].filter(x => x.n >= 5).sort((a, b) => b.n - a.n).slice(0, 18)
  }, [handPitches, prevPitch])

  const filteredGames = useMemo(() => {
    const q = gameQuery.trim().toLowerCase()
    if (!q) return data.games
    return data.games.filter(g => g.opp.toLowerCase().includes(q) || g.gameDate.includes(q))
  }, [data.games, gameQuery])

  const activeGame = data.games.find(g => g.gamePk === selectedGamePk) ?? data.games[0] ?? null
  const activeGamePitches = useMemo(
    () => (activeGame ? data.pitches.filter(p => p.gamePk === activeGame.gamePk) : []),
    [data.pitches, activeGame],
  )
  const activeGameApproach = useMemo(
    () => summarizeGameApproach(activeGamePitches),
    [activeGamePitches],
  )

  // Group active game's pitches by sequential Plate Appearance (PA 1, PA 2, ...)
  const activeGamePas = useMemo(() => {
    const groups: { paNum: number; inning: number; pThrows: 'R' | 'L'; outcome: string | null; pitches: HitterSeqPitch[] }[] = []
    let curAb: number | null = null
    for (const pt of activeGamePitches) {
      if (pt.atBatNumber !== curAb) {
        curAb = pt.atBatNumber
        groups.push({ paNum: groups.length + 1, inning: pt.inning, pThrows: pt.pThrows, outcome: pt.result, pitches: [pt] })
      } else {
        const g = groups[groups.length - 1]
        g.pitches.push(pt)
        if (pt.result) g.outcome = pt.result
      }
    }
    return groups
  }, [activeGamePitches])

  return (
    <div style={{ display: 'grid', gap: 16, fontFamily: SANS, fontVariantNumeric: 'tabular-nums', color: C.ink }}>
      {/* Top Studio Header + PDF Export Controls */}
      <section style={{ border: `1px solid ${C.line}`, borderTop: `2px solid ${BLUE_ACCENT}`, borderRadius: 8, padding: 18, background: '#FFFFFF' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: BLUE_TEXT }}>
              Batting Lab · Game-by-Game Approach, Sequencing &amp; Scouting Dossiers
            </div>
            <h2 className="ov-h" style={{ margin: '4px 0 4px', fontSize: 22, fontWeight: 800, letterSpacing: '-.02em' }}>
              How {data.name} swings, sits on pitches, and handles sequences ({data.season})
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: C.mute }}>
              {data.pitches.length.toLocaleString()} pitches across {data.games.length} games · wRC+ {data.profile.wrcPlus != null ? Math.round(data.profile.wrcPlus) : '-'} · WAR {f1(data.profile.war)} · wOBA {f3(data.profile.woba)} vs xwOBA {f3(data.profile.xwoba)}
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              onClick={() => downloadHitterSeasonPdf(data, batted, umpires)}
              style={{ minHeight: 44, padding: '0 14px', borderRadius: 8, border: `1px solid ${BLUE_ACCENT}`, background: BLUE_ACCENT, color: '#FFFFFF', fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}
            >
              Export Season PDF Dossier
            </button>
            <button
              type="button"
              onClick={() => downloadHitterSeasonSummaryPdf(data, batted, umpires)}
              style={{ minHeight: 44, padding: '0 14px', borderRadius: 8, border: `1px solid ${C.lineStrong}`, background: '#FFFFFF', color: C.ink, fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}
            >
              Executive Summary PDF
            </button>
            {activeGame && (
              <button
                type="button"
                onClick={() => downloadHitterGamePdf(data, activeGame.gamePk)}
                style={{ minHeight: 44, padding: '0 14px', borderRadius: 8, border: `1px solid ${BLUE_BORDER}`, background: BLUE_TINT, color: BLUE_TEXT, fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                Export Game PDF ({activeGame.gameDate})
              </button>
            )}
          </div>
        </div>

        {/* Mode & Pitcher Hand Switcher */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.line}` }}>
          <div style={{ display: 'inline-flex', gap: 4, padding: 3, background: C.sand, borderRadius: 8, border: `1px solid ${C.line}` }}>
            {([
              ['games', `Game-by-Game Reports (${data.games.length})`],
              ['situations', 'Season Counts & Situations'],
              ['finder', '2-Pitch Sequence Finder'],
            ] as const).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                aria-pressed={tab === k}
                onClick={() => setTab(k)}
                style={{
                  minHeight: 40,
                  padding: '0 14px',
                  border: 0,
                  borderRadius: 6,
                  background: tab === k ? '#FFFFFF' : 'transparent',
                  outline: tab === k ? `1px solid ${C.lineStrong}` : 'none',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  fontWeight: tab === k ? 800 : 600,
                  color: tab === k ? C.ink : C.body,
                  cursor: 'pointer',
                }}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div style={{ display: 'inline-flex', gap: 4, padding: 3, background: C.sand, borderRadius: 8, border: `1px solid ${C.line}` }}>
            {([['all', 'vs All'], ['R', 'vs RHP'], ['L', 'vs LHP']] as const).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                aria-pressed={handFilter === k}
                onClick={() => setHandFilter(k)}
                style={{
                  minHeight: 38,
                  padding: '0 12px',
                  border: 0,
                  borderRadius: 6,
                  background: handFilter === k ? '#FFFFFF' : 'transparent',
                  outline: handFilter === k ? `1px solid ${C.lineStrong}` : 'none',
                  fontFamily: 'inherit',
                  fontSize: 12.5,
                  fontWeight: handFilter === k ? 800 : 600,
                  color: handFilter === k ? C.ink : C.body,
                  cursor: 'pointer',
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* TAB 1: GAME-BY-GAME SCOUTING REPORT */}
      {tab === 'games' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 390px) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
          {/* Left: Game Selector List */}
          <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: '#FFFFFF', minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <b style={{ fontSize: 14.5 }}>Select a Game ({filteredGames.length})</b>
              <input
                type="search"
                value={gameQuery}
                onChange={e => setGameQuery(e.target.value)}
                placeholder="Opp or date..."
                style={{ minHeight: 36, width: 130, padding: '0 8px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, fontSize: 12.5, fontFamily: 'inherit' }}
              />
            </div>
            <div style={{ overflowX: 'auto', maxHeight: 680, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 10.5 }}>
                    <th style={{ textAlign: 'left', padding: '6px 4px' }}>Date</th>
                    <th style={{ textAlign: 'left', padding: '6px 4px' }}>Opp</th>
                    <th style={{ textAlign: 'right', padding: '6px 4px' }}>H-AB</th>
                    <th style={{ textAlign: 'right', padding: '6px 4px' }}>xwOBA</th>
                    <th style={{ textAlign: 'right', padding: '6px 4px' }}>PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredGames.map(g => {
                    const active = g.gamePk === activeGame?.gamePk
                    return (
                      <tr
                        key={g.gamePk}
                        onClick={() => setSelectedGamePk(g.gamePk)}
                        style={{ cursor: 'pointer', borderTop: `1px solid ${C.line}`, background: active ? BLUE_TINT : '#FFFFFF' }}
                      >
                        <td style={{ padding: '7px 4px', fontWeight: 700, whiteSpace: 'nowrap' }}>{g.gameDate}</td>
                        <td style={{ padding: '7px 4px', fontWeight: 800 }}>{g.opp}</td>
                        <td style={{ padding: '7px 4px', textAlign: 'right', fontWeight: 700 }}>
                          {g.hits}-{g.ab}{g.hr > 0 ? ` (${g.hr} HR)` : ''}
                        </td>
                        <td style={{ padding: '7px 4px', textAlign: 'right', fontWeight: 700 }}>{f3(g.xwoba)}</td>
                        <td style={{ padding: '7px 4px', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={e => { e.stopPropagation(); downloadHitterGamePdf(data, g.gamePk) }}
                            style={{ background: 'none', border: 0, color: C.blueText, fontWeight: 800, fontSize: 11.5, cursor: 'pointer' }}
                          >
                            PDF
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Right: Full Game Approach & Plate Appearance Breakdown */}
          {activeGame && (
            <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
              {/* Game Approach Summary + What He Sat On */}
              <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 16, background: '#FFFFFF', display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: BLUE_TEXT, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span>Game Report · {activeGame.gameDate} vs</span>
                      <OppClubBadge abbr={activeGame.opp} />
                    </div>
                    <h3 className="ov-h" style={{ margin: '2px 0 0', fontSize: 19, fontWeight: 800 }}>
                      {activeGame.hits}-for-{activeGame.ab} ({activeGame.hr} HR, {activeGame.doubles} 2B, {activeGame.bb} BB, {activeGame.k} K)
                    </h3>
                  </div>
                  <a
                    href={`https://www.mlb.com/gameday/${activeGame.gamePk}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontSize: 12.5, fontWeight: 700, color: C.blueText, textDecoration: 'none' }}
                  >
                    Verify on MLB Gameday →
                  </a>
                </div>

                {/* Real Plate Discipline & Swing Strip */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                  {[
                    { l: 'Swing Rate', v: fp(activeGameApproach.swingPct), sub: `Zone ${fp(activeGameApproach.zSwingPct)} · Chase ${fp(activeGameApproach.chasePct)}`, tone: C.ink },
                    { l: 'Contact vs Whiff', v: fp(activeGameApproach.contactPct), sub: `${activeGameApproach.bips} in play · ${activeGameApproach.whiffs} whiffs`, tone: C.blueText },
                    { l: 'Fouls & Foul Tips', v: `${activeGameApproach.fouls} / ${activeGameApproach.foulTips}`, sub: `${activeGameApproach.calledStrikes} called strikes`, tone: '#B45309' },
                    { l: 'Swing Speed & EV', v: activeGame.batSpeed != null ? `${f1(activeGame.batSpeed)} mph` : '-', sub: `Avg EV ${f1(activeGame.avgEv)} · xwOBA ${f3(activeGame.xwoba)}`, tone: BLUE_TEXT },
                  ].map(k => (
                    <div key={k.l} style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 10px', background: C.soft }}>
                      <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.08em', color: C.mute }}>{k.l}</div>
                      <div style={{ fontSize: 18, fontWeight: 800, color: k.tone, marginTop: 2 }}>{k.v}</div>
                      <div style={{ fontSize: 11.5, color: C.body }}>{k.sub}</div>
                    </div>
                  ))}
                </div>

                {/* What He Appeared to Sit On */}
                <div style={{ padding: '10px 12px', borderRadius: 6, border: `1px solid ${BLUE_BORDER}`, background: BLUE_TINT, fontSize: 13 }}>
                  <b style={{ color: BLUE_TEXT }}>Approach &amp; what he appeared to sit on: </b>
                  <span style={{ color: C.ink }}>{activeGameApproach.sittingOnSummary}</span>
                </div>

                {/* Portrait 1:1 Strike Zone + By-Pitch Decision Table */}
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(250px, 310px) minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
                  <ZoneScatterPortrait pitches={activeGamePitches} label={`${activeGame.gameDate} Pitch Locations`} />

                  <div style={{ overflowX: 'auto' }}>
                    <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>Pitches Seen: Swings, Contact, Foul Tips &amp; Locations</div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 10.5 }}>
                          <th style={{ textAlign: 'left', padding: '6px 4px' }}>Pitch</th>
                          <th style={{ textAlign: 'right', padding: '6px 4px' }}>Seen</th>
                          <th style={{ textAlign: 'right', padding: '6px 4px' }}>Swung</th>
                          <th style={{ textAlign: 'right', padding: '6px 4px' }}>In Play</th>
                          <th style={{ textAlign: 'right', padding: '6px 4px' }}>Foul / Tip</th>
                          <th style={{ textAlign: 'right', padding: '6px 4px' }}>Whiff</th>
                          <th style={{ textAlign: 'right', padding: '6px 4px' }}>EV / Bat</th>
                          <th style={{ textAlign: 'left', padding: '6px 4px' }}>Main Spot</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeGameApproach.byPitch.map(bp => (
                          <tr key={bp.code} style={{ borderTop: `1px solid ${C.line}` }}>
                            <td style={{ padding: '7px 4px', fontWeight: 800, whiteSpace: 'nowrap' }}>
                              <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: 2, background: pitchColor(bp.code), marginRight: 5 }} />
                              {bp.name}
                            </td>
                            <td style={{ padding: '7px 4px', textAlign: 'right' }}>{bp.seen}</td>
                            <td style={{ padding: '7px 4px', textAlign: 'right', fontWeight: 700 }}>{bp.swings}</td>
                            <td style={{ padding: '7px 4px', textAlign: 'right', color: bp.bips > 0 ? BIP_COLOR : C.mute, fontWeight: bp.bips > 0 ? 800 : 500 }}>{bp.bips}</td>
                            <td style={{ padding: '7px 4px', textAlign: 'right', color: bp.foulTips > 0 ? '#B45309' : C.body }}>{bp.fouls} / {bp.foulTips}</td>
                            <td style={{ padding: '7px 4px', textAlign: 'right', color: bp.whiffs > 0 ? C.blueText : C.mute }}>{bp.whiffs}</td>
                            <td style={{ padding: '7px 4px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {bp.avgEv ? f1(bp.avgEv) : '-'} / {bp.batSpeed ? f1(bp.batSpeed) : '-'}
                            </td>
                            <td style={{ padding: '7px 4px', color: C.body, whiteSpace: 'nowrap' }}>{bp.topLoc}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>

              {/* In-Game Sequences (After Pitch A -> Pitch B) */}
              {activeGameApproach.sequences.length > 0 && (
                <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: '#FFFFFF' }}>
                  <b style={{ fontSize: 14, display: 'block', marginBottom: 8 }}>Swings, Contact &amp; Foul Tips After Sequences</b>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 10.5 }}>
                          <th style={{ textAlign: 'left', padding: '6px 4px' }}>Count</th>
                          <th style={{ textAlign: 'left', padding: '6px 4px' }}>Previous Pitch &amp; Location</th>
                          <th style={{ textAlign: 'left', padding: '6px 4px' }}>Next Pitch &amp; Location</th>
                          <th style={{ textAlign: 'left', padding: '6px 4px' }}>Swing / Contact</th>
                          <th style={{ textAlign: 'left', padding: '6px 4px' }}>Outcome</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeGameApproach.sequences.map((s, idx) => (
                          <tr key={idx} style={{ borderTop: `1px solid ${C.line}` }}>
                            <td style={{ padding: '6px 4px', fontWeight: 700 }}>{s.count}</td>
                            <td style={{ padding: '6px 4px', color: C.body }}>{s.prevPitch} ({s.prevLoc})</td>
                            <td style={{ padding: '6px 4px', fontWeight: 800 }}>{s.nextPitch} ({s.nextLoc})</td>
                            <td style={{ padding: '6px 4px', fontWeight: 700, color: s.action.includes('In play') ? BIP_COLOR : s.action.includes('Foul tip') ? FOULTIP_COLOR : s.action.includes('Whiff') ? WHIFF_COLOR : C.ink }}>
                              {s.action}
                            </td>
                            <td style={{ padding: '6px 4px', color: C.body }}>{s.result}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Plate-Appearance-by-Plate-Appearance Cards (Plain Language) */}
              <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: '#FFFFFF' }}>
                <b style={{ fontSize: 14, display: 'block', marginBottom: 10 }}>Plate Appearances ({activeGamePas.length})</b>
                <div style={{ display: 'grid', gap: 10 }}>
                  {activeGamePas.map(pa => (
                    <div key={pa.paNum} style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 10, background: C.soft }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <b style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <MiniBaseDiamond mask={pa.pitches[0]?.bases ?? 0} />
                          <span>
                            Plate Appearance {pa.paNum} · Inning {pa.inning} · {pa.pitches[0]?.outs ?? 0} out · vs {pa.pThrows}HP
                          </span>
                        </b>
                        <b style={{ fontSize: 12.5, color: pa.outcome && /single|double|triple|home_run|walk/.test(pa.outcome) ? BLUE_TEXT : C.body }}>
                          {pa.outcome ? pa.outcome.replace(/_/g, ' ') : 'In progress'}
                        </b>
                      </div>
                      <div style={{ display: 'grid', gap: 4 }}>
                        {pa.pitches.map(pt => (
                          <div key={pt.pitchNumber} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, fontSize: 12, padding: '4px 8px', background: '#FFFFFF', borderRadius: 4, border: `1px solid ${C.line}` }}>
                            <span>
                              <b>Pitch {pt.pitchNumber}</b> ({pt.balls}-{pt.strikes}) · <b>{pt.pitchName}</b> {f1(pt.velo)} mph · <span style={{ color: C.mute }}>{readableLocation(pt)}</span>
                            </span>
                            <span>
                              <b style={{ color: pt.isBip ? BIP_COLOR : pt.description === 'foul_tip' ? FOULTIP_COLOR : pt.isWhiff ? WHIFF_COLOR : C.ink }}>
                                {readableCall(pt)}
                              </b>
                              {pt.batSpeed != null && <span style={{ color: C.mute, marginLeft: 8 }}>{f1(pt.batSpeed)} mph bat{pt.attackAngle != null ? `, ${f1(pt.attackAngle)}° AA` : ''}</span>}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SEASON COUNTS & SITUATIONS */}
      {tab === 'situations' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(290px, 1fr)', gap: 16, alignItems: 'start' }}>
          <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 16, background: '#FFFFFF', minWidth: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <div style={{ fontSize: 14, fontWeight: 800 }}>Tap any row to filter pitch mix &amp; 1:1 zone map</div>
              <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4, padding: 3, background: C.sand, borderRadius: 8 }}>
                {([
                  ['counts', '12 Counts', '0-0'],
                  ['bases', 'Runners & RISP', 'risp'],
                  ['outs', 'Outs (0/1/2)', 'out2'],
                  ['leverage', 'Score Margin', 'late_close'],
                ] as const).map(([g, lbl, defKey]) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={sitGroup === g}
                    onClick={() => { setSitGroup(g); setSelectedKey(defKey) }}
                    style={{
                      minHeight: 38,
                      padding: '0 10px',
                      border: 0,
                      borderRadius: 6,
                      background: sitGroup === g ? '#FFFFFF' : 'transparent',
                      outline: sitGroup === g ? `1px solid ${C.lineStrong}` : 'none',
                      fontFamily: 'inherit',
                      fontSize: 12,
                      fontWeight: sitGroup === g ? 800 : 600,
                      color: sitGroup === g ? C.ink : C.body,
                      cursor: 'pointer',
                    }}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 11 }}>
                    <th style={{ textAlign: 'left', padding: '7px 6px' }}>Situation</th>
                    <th style={{ textAlign: 'right', padding: '7px 6px' }}>Pit</th>
                    <th style={{ textAlign: 'right', padding: '7px 6px' }}>Reached</th>
                    <th style={{ textAlign: 'right', padding: '7px 6px' }}>Ended here</th>
                    <th style={{ textAlign: 'right', padding: '7px 6px' }}>Swing%</th>
                    <th style={{ textAlign: 'right', padding: '7px 6px' }}>Chase%</th>
                    <th style={{ textAlign: 'right', padding: '7px 6px' }}>Whiff%</th>
                    <th style={{ textAlign: 'right', padding: '7px 6px' }}>wOBA</th>
                    <th style={{ textAlign: 'right', padding: '7px 6px' }}>xwOBA</th>
                    <th style={{ textAlign: 'right', padding: '7px 6px' }}>BatSpd</th>
                    <th style={{ textAlign: 'right', padding: '7px 6px' }}>AtkAng</th>
                  </tr>
                </thead>
                <tbody>
                  {sitRows.map(r => {
                    const active = r.key === selectedKey
                    const lg = sitGroup === 'counts' ? data.leagueByCount[r.key] : null
                    const thin = r.pitches < 20
                    return (
                      <tr
                        key={r.key}
                        onClick={() => setSelectedKey(r.key)}
                        style={{ cursor: 'pointer', borderTop: `1px solid ${C.line}`, background: active ? BLUE_TINT : '#FFFFFF', opacity: thin ? 0.6 : 1 }}
                      >
                        <td style={{ padding: '8px 6px', fontWeight: 800, color: active ? BLUE_TEXT : C.ink, whiteSpace: 'nowrap' }}>{r.label}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', color: C.mute }}>{r.pitches}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', color: C.mute }}>{r.reached}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', color: C.mute }}>{r.pa}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right' }}>
                          {fp(r.swingPct)}
                          {lg?.swingPct != null && <span style={{ display: 'block', fontSize: 10, color: C.mute }}>MLB {fp(lg.swingPct)}</span>}
                        </td>
                        <td style={{ padding: '8px 6px', textAlign: 'right' }}>{fp(r.chasePct)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', color: (r.whiffPct ?? 0) >= 0.3 ? C.blueText : C.ink }}>{fp(r.whiffPct)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 700, opacity: r.pa < 25 ? 0.5 : 1 }}>{f3(r.woba)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 800, color: r.pa >= 25 && (r.xwoba ?? 0) >= 0.37 ? BLUE_TEXT : C.ink, opacity: r.pa < 25 ? 0.5 : 1 }}>{f3(r.xwoba)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 700 }}>{f1(r.batSpeed)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', color: C.body }}>{r.attackAngle != null ? `${f1(r.attackAngle)}°` : '-'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div style={{ display: 'grid', gap: 14 }}>
            <ZoneScatterPortrait
              pitches={selectedPitches}
              label={`Pitch Map · ${sitRows.find(r => r.key === selectedKey)?.label ?? selectedKey}`}
            />
            <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 14, background: '#FFFFFF' }}>
              <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 6 }}>How pitchers attack this spot</div>
              {mixInSlice[0] && (
                <p style={{ margin: '0 0 10px', fontSize: 12, color: C.body, lineHeight: 1.45 }}>
                  In <b>{sitRows.find(r => r.key === selectedKey)?.label ?? selectedKey}</b>, pitchers lean on <b>{mixInSlice[0].name}</b> ({selectedPitches.length > 0 ? Math.round((100 * mixInSlice[0].n) / selectedPitches.length) : 0}% of pitches)
                  {mixInSlice[1] ? ` followed by ${mixInSlice[1].name} (${selectedPitches.length > 0 ? Math.round((100 * mixInSlice[1].n) / selectedPitches.length) : 0}%).` : '.'}
                </p>
              )}
              <div style={{ display: 'grid', gap: 7 }}>
                {mixInSlice.slice(0, 6).map(m => {
                  const share = selectedPitches.length > 0 ? (100 * m.n) / selectedPitches.length : 0
                  return (
                    <div key={m.code} style={{ display: 'grid', gap: 3 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                        <span>
                          <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: pitchColor(m.code), marginRight: 6 }} />
                          <b>{m.name}</b> <span style={{ color: C.mute }}>({m.n})</span>
                        </span>
                        <span>
                          <b>{share.toFixed(0)}%</b> · Whf {m.sw > 0 ? `${Math.round((100 * m.wh) / m.sw)}%` : '-'} · xwOBA {m.den > 0 ? f3(m.xw / m.den) : '-'}
                        </span>
                      </div>
                      <div style={{ height: 5, borderRadius: 2, background: C.sand, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${Math.min(100, share)}%`, background: pitchColor(m.code) }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: 2-PITCH SEQUENCE FINDER */}
      {tab === 'finder' && (
        <section style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: 16, background: '#FFFFFF' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <div>
              <b style={{ fontSize: 15 }}>2-Pitch Sequence Reactions (Swing, Foul Tips, Whiffs &amp; Damage)</b>
              <p style={{ margin: '2px 0 0', fontSize: 12.5, color: C.mute }}>
                How {data.name} reacts on Pitch B immediately after Pitch A inside the same plate appearance (min 5 sequences).{!isPro && ' Pro unlocks full exports.'}
              </p>
            </div>
            <select
              value={prevPitch}
              onChange={e => setPrevPitch(e.target.value)}
              aria-label="Filter by previous pitch"
              style={{ minHeight: 42, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.lineStrong}`, background: '#FFFFFF', fontFamily: 'inherit', fontSize: 13, fontWeight: 700 }}
            >
              <option value="ALL">After any pitch</option>
              {pitchTypesSeen.map(pt => (
                <option key={pt.code} value={pt.code}>After {pt.name} ({pt.n})</option>
              ))}
            </select>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 11 }}>
                  <th style={{ textAlign: 'left', padding: '8px 6px' }}>Sequence (Pitch A → Pitch B)</th>
                  <th style={{ textAlign: 'right', padding: '8px 6px' }}>Seen</th>
                  <th style={{ textAlign: 'right', padding: '8px 6px' }}>Swing%</th>
                  <th style={{ textAlign: 'right', padding: '8px 6px' }}>Foul Tips</th>
                  <th style={{ textAlign: 'right', padding: '8px 6px' }}>Whiff%</th>
                  <th style={{ textAlign: 'right', padding: '8px 6px' }}>xwOBA</th>
                  <th style={{ textAlign: 'right', padding: '8px 6px' }}>Avg Bat Speed</th>
                </tr>
              </thead>
              <tbody>
                {sequencePairs.map(s => (
                  <tr key={`${s.from}-${s.to}`} style={{ borderTop: `1px solid ${C.line}` }}>
                    <td style={{ padding: '8px 6px', fontWeight: 800 }}>
                      {s.from} → <span style={{ color: pitchColor(s.to) }}>{s.toName}</span>
                    </td>
                    <td style={{ padding: '8px 6px', textAlign: 'right', color: C.mute }}>{s.n}</td>
                    <td style={{ padding: '8px 6px', textAlign: 'right' }}>{fp(s.sw / s.n)}</td>
                    <td style={{ padding: '8px 6px', textAlign: 'right', color: s.ft > 0 ? '#B45309' : C.mute, fontWeight: s.ft > 0 ? 700 : 500 }}>{s.ft}</td>
                    <td style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 700, color: s.sw > 0 && s.wh / s.sw >= 0.3 ? C.blueText : C.ink }}>
                      {s.sw > 0 ? fp(s.wh / s.sw) : '-'}
                    </td>
                    <td style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 800, color: s.den > 0 && s.xw / s.den >= 0.38 ? BLUE_TEXT : C.ink }}>
                      {s.den > 0 ? f3(s.xw / s.den) : '-'}
                    </td>
                    <td style={{ padding: '8px 6px', textAlign: 'right' }}>{s.bsN > 0 ? `${f1(s.bs / s.bsN)} mph` : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
