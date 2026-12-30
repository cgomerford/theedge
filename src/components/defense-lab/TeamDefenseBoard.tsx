'use client'

// src/components/defense-lab/TeamDefenseBoard.tsx
//
// Team Defense Overview (Pitching-Lab architectural hierarchy):
//   Row 1 — OVERALL METRICS (3-column Pitching-Lab grid):
//     1. Club Overall Defensive Metrics + OAA / DRS switcher
//     2. 30-Club OAA / DRS Rankings (warm orange above avg, cool blue below avg — click any club)
//     3. Ballpark 8-Position Alignment Snapshot (traced satellite for outdoor parks, clean tactical diamond for indoor)
//   Row 2 — INDIVIDUAL PLAYER BREAKDOWNS:
//     Full-width table of every individual defender on the selected club with headshots, OAA, DRS,
//     directional splits (In / Back / 3B / 1B), arm strength, sprint speed, percentile chips, and click-to-inspect.

import { useEffect, useMemo, useRef, useState } from 'react'
import { C, SANS, percentileBand } from '@/components/team/ui'
import PARKS from '@/lib/lab-profile/parks.json'
import { playerHeadshotUrl, teamLogoUrl } from '@/lib/mlb'
import {
  applyAnchorNudge,
  buildSatelliteTiles,
  getParkAnchor,
  isIndoorPark,
  subscribeParkAnchors,
} from '@/lib/lab-profile/park-satellite'
import SatelliteAlignerBar, { ZERO_NUDGE, type AnchorNudge } from './SatelliteAlignerBar'
import { useTabShareCard, type TabShareCardSpec } from '@/components/lab-profile/TabShareContext'
import type { DefenseCatcher, DefenseFielder, FielderPosition, TeamDefenseSummary } from '@/lib/defense-lab/metrics'

type TeamMetric = 'oaa' | 'drs'

const SVG_W = 540
const SVG_H = 420
const HX = 270
const HY = 392
const SCALE = 0.85

function toSvg(xFt: number, yFt: number): [number, number] {
  return [HX + xFt * SCALE, HY - yFt * SCALE]
}

const POS_COORDS: Record<FielderPosition, [number, number]> = {
  C: [0, -14],
  '1B': [78, 102],
  '2B': [56, 152],
  SS: [-56, 152],
  '3B': [-78, 102],
  LF: [-144, 255],
  CF: [0, 315],
  RF: [144, 255],
}

const signed = (n: number | null | undefined, digits = 0) => {
  if (n == null || !Number.isFinite(n)) return '-'
  const v = digits > 0 ? n.toFixed(digits) : String(Math.round(n))
  return `${n > 0 ? '+' : ''}${v}`
}

function gradeColor(val: number | null, threshold = 3): string {
  if (val == null) return '#64748B'
  if (val >= threshold) return C.orangeText
  if (val <= -threshold) return C.blueText
  return C.ink
}

function PctChip({ pct }: { pct: number | null }) {
  if (pct == null) return <span style={{ color: C.mute }}>-</span>
  const band = percentileBand(pct)
  return (
    <span
      style={{
        display: 'inline-block',
        minWidth: 28,
        padding: '1px 6px',
        borderRadius: 99,
        fontSize: 11,
        fontWeight: 800,
        textAlign: 'center',
        background: band.bg,
        color: band.fg,
      }}
    >
      {pct}
    </span>
  )
}

export default function TeamDefenseBoard({
  teams,
  fielders,
  catchers,
  selectedTeamId,
  onSelectTeam,
  onOpenSendOrHold,
  onInspectFielder,
  onInspectCatcher,
}: {
  teams: TeamDefenseSummary[]
  fielders: DefenseFielder[]
  catchers: DefenseCatcher[]
  selectedTeamId: number
  onSelectTeam: (teamId: number) => void
  onOpenSendOrHold?: (teamAbbrev: string, teamId: number) => void
  onInspectFielder?: (playerId: number) => void
  onInspectCatcher?: (playerId: number) => void
}) {
  const [metric, setMetric] = useState<TeamMetric>('oaa')
  const [anchorTick, setAnchorTick] = useState(0)
  const [showAligner, setShowAligner] = useState(false)
  const [nudge, setNudge] = useState<{ parkId: number; v: AnchorNudge }>({ parkId: 143, v: ZERO_NUDGE })
  const dragRef = useRef<{ x: number; y: number; start: AnchorNudge } | null>(null)

  useEffect(() => subscribeParkAnchors(() => setAnchorTick(t => t + 1)), [])

  const metricVal = (t: TeamDefenseSummary, m: TeamMetric) => (m === 'oaa' ? t.totalOaa : t.totalDrs)

  const rankedTeams = useMemo(
    () =>
      [...teams].sort((a, b) => {
        const diff = metricVal(b, metric) - metricVal(a, metric)
        if (diff !== 0) return diff
        return metricVal(b, metric === 'oaa' ? 'drs' : 'oaa') - metricVal(a, metric === 'oaa' ? 'drs' : 'oaa')
      }),
    [teams, metric],
  )

  const oaaRankById = useMemo(() => {
    const sorted = [...teams].sort((a, b) => b.totalOaa - a.totalOaa)
    return new Map(sorted.map((t, i) => [t.teamId, i + 1]))
  }, [teams])

  const drsRankById = useMemo(() => {
    const sorted = [...teams].sort((a, b) => b.totalDrs - a.totalDrs)
    return new Map(sorted.map((t, i) => [t.teamId, i + 1]))
  }, [teams])

  const maxAbs = useMemo(
    () => Math.max(15, ...teams.map(t => Math.abs(metricVal(t, metric)))),
    [teams, metric],
  )

  const club = useMemo(() => teams.find(t => t.teamId === selectedTeamId) ?? rankedTeams[0], [teams, selectedTeamId, rankedTeams])
  const park = useMemo(() => PARKS.find(p => p.teamId === club?.teamId) ?? PARKS[0], [club])
  const indoor = isIndoorPark(park.teamId)
  const curNudge = nudge.parkId === park.teamId ? nudge.v : ZERO_NUDGE
  const baseAnchor = useMemo(() => {
    void anchorTick
    return indoor ? null : getParkAnchor(park.teamId)
  }, [park.teamId, anchorTick, indoor])
  const anchor = useMemo(
    () => (baseAnchor ? applyAnchorNudge(baseAnchor, curNudge) : null),
    [baseAnchor, curNudge],
  )
  const sat = useMemo(() => (anchor ? buildSatelliteTiles(anchor, SCALE) : null), [anchor])

  const clubFielders = useMemo(
    () =>
      fielders
        .filter(f => f.teamAbbrev === club?.teamAbbrev)
        .sort((a, b) => (b.innings ?? 0) - (a.innings ?? 0) || Math.abs(b.oaa ?? 0) - Math.abs(a.oaa ?? 0)),
    [fielders, club?.teamAbbrev],
  )

  const clubCatchers = useMemo(
    () =>
      catchers
        .filter(c => c.teamAbbrev === club?.teamAbbrev)
        .sort((a, b) => (b.framingPitches ?? 0) - (a.framingPitches ?? 0)),
    [catchers, club?.teamAbbrev],
  )

  const fencePath = useMemo(() => {
    const pts = park.fence.map(([x, y]) => toSvg(x, y))
    const [x0, y0] = toSvg(0, 0)
    return `M${x0} ${y0} ${pts.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')} Z`
  }, [park])

  const updateNudge = (updater: (prev: AnchorNudge) => AnchorNudge) => {
    setNudge(prev => {
      const base = prev.parkId === park.teamId ? prev.v : ZERO_NUDGE
      return { parkId: park.teamId, v: updater(base) }
    })
  }

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!showAligner || indoor) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { x: e.clientX, y: e.clientY, start: curNudge }
  }

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!showAligner || indoor || !dragRef.current) return
    const rect = e.currentTarget.getBoundingClientRect()
    const pxPerSvg = rect.width / SVG_W || 1
    const dxFt = Math.round((e.clientX - dragRef.current.x) / (pxPerSvg * SCALE))
    const dyFt = Math.round((dragRef.current.y - e.clientY) / (pxPerSvg * SCALE))
    const start = dragRef.current.start
    setNudge({ parkId: park.teamId, v: { ...start, dxFt: start.dxFt + dxFt, dyFt: start.dyFt + dyFt } })
  }

  const handleSvgPointerUp = () => {
    dragRef.current = null
  }

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!club) return null
    const top6 = rankedTeams.slice(0, 6)
    const maxBar = Math.max(10, ...top6.map(t => Math.abs(metricVal(t, metric))))
    return {
      tabKey: 'defense-team',
      tabLabel: 'Team Defense',
      season: 2026,
      headline: `${club.teamName}: ${signed(club.totalOaa)} OAA (#${oaaRankById.get(club.teamId) ?? '-'}) and ${signed(club.totalDrs)} DRS (#${drsRankById.get(club.teamId) ?? '-'})`,
      sampleNote: '2026 MLB Statcast OAA & Fielding Bible DRS',
      subject: {
        name: club.teamName,
        playerId: 0,
        teamId: club.teamId,
        teamName: park.name,
        facts: `Team OAA #${oaaRankById.get(club.teamId) ?? '-'} · Team DRS #${drsRankById.get(club.teamId) ?? '-'}`,
      },
      kpis: [
        { label: 'Team OAA', value: signed(club.totalOaa), sub: `#${oaaRankById.get(club.teamId) ?? '-'} MLB`, accent: club.totalOaa >= 0 ? 'orange' : 'blue' },
        { label: 'Team DRS', value: signed(club.totalDrs), sub: `#${drsRankById.get(club.teamId) ?? '-'} MLB`, accent: club.totalDrs >= 0 ? 'orange' : 'blue' },
        { label: 'OF Arm Avg', value: club.avgOfArmMph ? `${club.avgOfArmMph} mph` : '-', sub: `OF Arm ${signed(club.ofArmRuns)} r`, accent: 'ink' },
        { label: 'Catcher Framing', value: `${signed(club.catcherFramingRuns, 1)} r`, sub: club.avgPop2bSec ? `Pop ${club.avgPop2bSec.toFixed(2)}s` : undefined, accent: club.catcherFramingRuns >= 0 ? 'orange' : 'blue' },
      ],
      visual: {
        kind: 'bars',
        title: `MLB Top Clubs by ${metric === 'oaa' ? 'OAA' : 'DRS'}`,
        subtitle: '2026 season team run prevention',
        rows: top6.map(t => {
          const v = metricVal(t, metric)
          return {
            label: t.teamName,
            sub: t.teamAbbrev,
            valueText: `${signed(v)} ${metric.toUpperCase()}`,
            detail: `${signed(metricVal(t, metric === 'oaa' ? 'drs' : 'oaa'))} ${metric === 'oaa' ? 'DRS' : 'OAA'}`,
            fill: Math.min(1, Math.abs(v) / maxBar),
            color: v >= 0 ? C.orange : C.blue,
          }
        }),
      },
    }
  }, [club, rankedTeams, metric, oaaRankById, drsRankById, park.name])
  useTabShareCard(shareSpec)

  if (!club) return null

  const activeShort = metric === 'oaa' ? 'OAA' : 'DRS'
  const otherShort = metric === 'oaa' ? 'DRS' : 'OAA'
  const infieldOaa = clubFielders.filter(f => ['1B', '2B', '3B', 'SS'].includes(f.position)).reduce((s, f) => s + (f.oaa ?? 0), 0)
  const outfieldOaa = clubFielders.filter(f => ['LF', 'CF', 'RF'].includes(f.position)).reduce((s, f) => s + (f.oaa ?? 0), 0)

  const cardStyle = {
    background: C.card,
    border: `1px solid ${C.line}`,
    borderRadius: 6,
    padding: 16,
    minWidth: 0,
  } as const

  return (
    <div style={{ display: 'grid', gap: 16, fontFamily: SANS, fontVariantNumeric: 'tabular-nums', color: C.ink }}>
      {/* ROW 1: OVERALL METRICS (3-column Pitching-Lab architectural grid) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16, alignItems: 'stretch' }}>
        {/* Card 1: Club Overall Defensive Metrics + Metric Switcher */}
        <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>Overall metrics</h2>
            <div
              role="group"
              aria-label="Switch team defense metric"
              style={{ display: 'inline-flex', gap: 3, padding: 3, background: C.sand, borderRadius: 6 }}
            >
              {([
                ['oaa', 'OAA'],
                ['drs', 'DRS'],
              ] as const).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={metric === k}
                  onClick={() => setMetric(k)}
                  style={{
                    minHeight: 34,
                    padding: '0 12px',
                    borderRadius: 5,
                    border: 0,
                    background: metric === k ? C.card : 'transparent',
                    outline: metric === k ? `1px solid ${C.lineStrong}` : 'none',
                    color: metric === k ? C.orangeText : C.body,
                    fontWeight: metric === k ? 800 : 600,
                    fontSize: 12.5,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.orangeText }}>
            {club.teamName} · 2026 Run Prevention
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <tbody>
              {[
                { label: 'Outs Above Average (OAA)', val: signed(club.totalOaa), note: `#${oaaRankById.get(club.teamId) ?? '-'} of 30 MLB`, color: gradeColor(club.totalOaa, 3) },
                { label: 'Defensive Runs Saved (DRS)', val: signed(club.totalDrs), note: `#${drsRankById.get(club.teamId) ?? '-'} of 30 MLB`, color: gradeColor(club.totalDrs, 3) },
                { label: 'Infield / Outfield OAA', val: `${signed(infieldOaa)} / ${signed(outfieldOaa)}`, note: 'INF vs OF range split', color: C.ink },
                { label: 'Fielding Runs Prevented', val: `${signed(club.totalFrp)} r`, note: 'Statcast run value', color: gradeColor(club.totalFrp, 3) },
                { label: 'Outfield Arm Strength', val: club.avgOfArmMph ? `${club.avgOfArmMph.toFixed(1)} mph` : '-', note: `OF Arm Runs ${signed(club.ofArmRuns)}`, color: C.ink },
                { label: 'Catcher Framing Runs', val: `${signed(club.catcherFramingRuns, 1)} r`, note: club.avgPop2bSec ? `Pop 2B ${club.avgPop2bSec.toFixed(2)}s` : '2026 Savant', color: gradeColor(club.catcherFramingRuns, 2) },
              ].map(row => (
                <tr key={row.label} style={{ borderTop: `1px solid ${C.line}` }}>
                  <td style={{ padding: '9px 0', fontWeight: 700, color: C.body }}>{row.label}</td>
                  <td style={{ padding: '9px 6px', textAlign: 'right', fontWeight: 800, fontSize: 14.5, color: row.color }}>{row.val}</td>
                  <td style={{ padding: '9px 0 9px 6px', textAlign: 'right', fontSize: 11.5, color: C.mute, whiteSpace: 'nowrap' }}>{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {onOpenSendOrHold && (
            <button
              type="button"
              onClick={() => onOpenSendOrHold(club.teamAbbrev, club.teamId)}
              style={{
                marginTop: 'auto',
                minHeight: 42,
                padding: '0 14px',
                borderRadius: 6,
                border: `1px solid ${C.orangeBorder}`,
                background: C.orangeTint,
                color: C.orangeText,
                fontWeight: 800,
                fontSize: 13,
                cursor: 'pointer',
                fontFamily: 'inherit',
                textAlign: 'center',
              }}
            >
              Test {club.teamAbbrev} outfield in Send or Hold →
            </button>
          )}
        </section>

        {/* Card 2: 30-Club OAA / DRS Rankings */}
        <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>30-club {activeShort} rankings</h2>
            <span style={{ fontSize: 11, color: C.mute }}>
              <b style={{ color: C.orangeText }}>Orange</b> + · <b style={{ color: C.blueText }}>Blue</b> -
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '22px 110px minmax(72px, 1fr) 40px 38px',
              gap: 6,
              padding: '0 4px 6px',
              borderBottom: `1px solid ${C.lineStrong}`,
              fontSize: 10.5,
              fontWeight: 800,
              textTransform: 'uppercase',
              color: C.mute,
            }}
          >
            <span>#</span>
            <span>Club</span>
            <span style={{ textAlign: 'center' }}>0 = Avg</span>
            <span style={{ textAlign: 'right', color: C.orangeText }}>{activeShort}</span>
            <span style={{ textAlign: 'right' }}>{otherShort}</span>
          </div>

          <div style={{ maxHeight: 356, overflowY: 'auto', display: 'grid', gap: 2, paddingRight: 2 }}>
            {rankedTeams.map((t, idx) => {
              const val = metricVal(t, metric)
              const otherVal = metricVal(t, metric === 'oaa' ? 'drs' : 'oaa')
              const pct = Math.min(48, (Math.abs(val) / maxAbs) * 48)
              const isSel = t.teamId === club.teamId
              const positive = val >= 0
              return (
                <button
                  key={t.teamId}
                  type="button"
                  onClick={() => onSelectTeam(t.teamId)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '22px 110px minmax(72px, 1fr) 40px 38px',
                    alignItems: 'center',
                    gap: 6,
                    padding: '5px 4px',
                    minHeight: 30,
                    borderRadius: 5,
                    border: isSel ? `1px solid ${C.orangeBorder}` : '1px solid transparent',
                    background: isSel ? C.orangeTint : idx % 2 === 1 ? C.soft : C.card,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    textAlign: 'left',
                    color: C.ink,
                  }}
                >
                  <span style={{ fontSize: 11, fontWeight: 700, color: C.mute }}>{idx + 1}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={teamLogoUrl(t.teamId)} alt="" width={16} height={16} style={{ objectFit: 'contain', flexShrink: 0 }} />
                    <span style={{ fontSize: 12, fontWeight: isSel ? 800 : 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {t.teamAbbrev}{' '}
                      <span style={{ fontWeight: 500, color: C.mute }}>{t.teamName.split(' ').slice(-1)[0]}</span>
                    </span>
                  </span>
                  <div style={{ position: 'relative', height: 11, background: C.sand, borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: '#A8A29E' }} />
                    {val !== 0 && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 1.5,
                          bottom: 1.5,
                          borderRadius: 2,
                          left: positive ? '50%' : `${50 - pct}%`,
                          width: `${Math.max(2, pct)}%`,
                          background: positive ? C.orange : C.blue,
                          opacity: isSel ? 1 : 0.82,
                        }}
                      />
                    )}
                  </div>
                  <span style={{ textAlign: 'right', fontSize: 12.5, fontWeight: 800, color: val > 0 ? C.orangeText : val < 0 ? C.blueText : C.ink }}>
                    {signed(val)}
                  </span>
                  <span style={{ textAlign: 'right', fontSize: 11.5, color: C.mute }}>
                    {signed(otherVal)}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Card 3: Real Ballpark 8-Position Alignment */}
        <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>{park.name}</h2>
              <div style={{ fontSize: 11.5, color: C.mute }}>
                8-man {activeShort} snapshot · <b style={{ color: C.orangeText }}>Orange</b> +3 · <b style={{ color: C.blueText }}>Blue</b> -3
              </div>
            </div>
            {indoor ? (
              <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 9px', borderRadius: 99, background: C.sand, color: C.mute }}>
                Indoor · Clean Field
              </span>
            ) : anchor && (
              <button
                type="button"
                aria-pressed={showAligner}
                onClick={() => setShowAligner(s => !s)}
                style={{
                  minHeight: 32,
                  padding: '0 10px',
                  borderRadius: 6,
                  border: `1px solid ${showAligner ? C.orange : C.lineStrong}`,
                  background: showAligner ? C.orangeTint : C.card,
                  color: showAligner ? C.orangeText : C.ink,
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                {showAligner ? 'Done aligning' : 'Align satellite'}
              </button>
            )}
          </div>

          {showAligner && anchor && (
            <SatelliteAlignerBar
              parkTeamId={park.teamId}
              parkName={park.name}
              resolvedAnchor={anchor}
              nudge={curNudge}
              onChangeNudge={updateNudge}
              onResetNudge={() => setNudge({ parkId: park.teamId, v: ZERO_NUDGE })}
              onSelectPark={tid => onSelectTeam(tid)}
            />
          )}

          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            width="100%"
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            style={{
              borderRadius: 6,
              border: `1px solid ${showAligner && !indoor ? C.orange : C.line}`,
              background: sat ? '#1C2420' : '#F4F7F5',
              maxHeight: 370,
              cursor: showAligner && !indoor ? 'grab' : 'default',
              touchAction: showAligner && !indoor ? 'none' : 'auto',
            }}
            role="img"
            aria-label={`${club.teamName} defensive alignment on ${park.name} showing ${activeShort}`}
          >
            {sat && anchor ? (
              <g>
                <path d={fencePath} fill="#264030" />
                <g transform={`translate(${HX} ${HY}) rotate(${-anchor.heading}) scale(${sat.tileScale})`}>
                  {sat.tiles.map(t => (
                    <image key={t.key} href={t.url} x={t.localX} y={t.localY} width={256.8} height={256.8} preserveAspectRatio="none" />
                  ))}
                </g>
                <rect x={-300} y={-200} width={SVG_W + 600} height={SVG_H + 400} fill="rgba(12, 16, 20, 0.28)" />
              </g>
            ) : (
              <g>
                <path d={fencePath} fill="#DDECE1" />
                <path
                  d={`M${toSvg(0, 0)[0]} ${toSvg(0, 0)[1]} L${toSvg(-108, 108)[0]} ${toSvg(-108, 108)[1]} A${(152 * SCALE).toFixed(1)} ${(152 * SCALE).toFixed(1)} 0 0 1 ${toSvg(108, 108)[0]} ${toSvg(108, 108)[1]} Z`}
                  fill="#E9DEC9"
                />
                <polygon
                  points={`${toSvg(0, 0).join(',')} ${toSvg(63.64, 63.64).join(',')} ${toSvg(0, 127.28).join(',')} ${toSvg(-63.64, 63.64).join(',')}`}
                  fill="#D5E6DA"
                  stroke="#FFFFFF"
                  strokeWidth={1.6}
                />
              </g>
            )}

            <path d={fencePath} fill="none" stroke={sat ? '#FFFFFF' : '#334155'} strokeWidth={2} opacity={0.92} />

            {(['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as FielderPosition[]).map(pos => {
              const [fx, fy] = POS_COORDS[pos]
              const [sx, sy] = toSvg(fx, fy)
              const f = pos === 'C' ? null : club.starters[pos]
              const c = pos === 'C' ? club.topCatcher : null
              const val =
                pos === 'C'
                  ? metric === 'drs'
                    ? c?.drs ?? null
                    : c?.framingRuns ?? null
                  : metric === 'drs'
                    ? f?.drs ?? null
                    : f?.oaa ?? null
              const lastName = (pos === 'C' ? c?.name : f?.name)?.split(' ').slice(-1)[0] ?? pos
              const sub =
                pos === 'C'
                  ? metric === 'drs'
                    ? `${signed(c?.drs)} DRS`
                    : c?.framingRuns != null
                      ? `${signed(c.framingRuns, 1)} Fr`
                      : '-'
                  : `${signed(val)} ${activeShort}`
              const badgeColor = gradeColor(val, 3)

              return (
                <g
                  key={pos}
                  style={{ cursor: (pos === 'C' ? c : f) ? 'pointer' : 'default' }}
                  onClick={() => {
                    if (showAligner) return
                    if (pos === 'C' && c && onInspectCatcher) onInspectCatcher(c.playerId)
                    if (pos !== 'C' && f && onInspectFielder) onInspectFielder(f.playerId)
                  }}
                >
                  <rect x={sx - 44} y={sy - 17} width={88} height={34} rx={5} fill="rgba(255,255,255,0.96)" stroke={badgeColor} strokeWidth={2} />
                  <text x={sx} y={sy - 3} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#1D1D1F">
                    {pos} · {lastName}
                  </text>
                  <text x={sx} y={sy + 11} textAnchor="middle" fontSize={10} fontWeight={800} fill={badgeColor}>
                    {sub}
                  </text>
                </g>
              )
            })}
          </svg>
        </section>
      </div>

      {/* ROW 2: INDIVIDUAL PLAYER BREAKDOWNS (Full-width Pitching-Lab style table) */}
      <section style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 16px', borderBottom: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 data-cue={`${club.teamName} Individual Player Breakdowns`} style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
              {club.teamName} · Individual player breakdowns
            </h3>
            <div style={{ fontSize: 12, color: C.mute, marginTop: 2 }}>
              Click any fielder to open their on-field Range Compass, or any catcher to open their framing &amp; pop-time profile.
            </div>
          </div>
          <span style={{ fontSize: 11.5, color: C.mute }}>
            {clubFielders.length} fielders · {clubCatchers.length} catchers
          </span>
        </div>

        <div className="ov-scroll" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `1.5px solid ${C.lineStrong}`, color: C.mute, fontSize: 11, textTransform: 'uppercase' }}>
                <th style={{ textAlign: 'left', padding: '10px 14px', position: 'sticky', left: 0, background: C.card, zIndex: 2 }}>Player</th>
                <th style={{ textAlign: 'center', padding: '10px 8px' }}>Pos</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>Inn</th>
                <th style={{ textAlign: 'right', padding: '10px 8px', color: metric === 'oaa' ? C.orangeText : C.mute }}>OAA / Fr</th>
                <th style={{ textAlign: 'center', padding: '10px 6px' }}>Pct</th>
                <th style={{ textAlign: 'right', padding: '10px 8px', color: metric === 'drs' ? C.orangeText : C.mute }}>DRS</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>In</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>Back</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>3B Side</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>1B Side</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>Arm / Pop</th>
                <th style={{ textAlign: 'right', padding: '10px 14px' }}>Speed / Exch</th>
              </tr>
            </thead>
            <tbody>
              {clubCatchers.map((c, idx) => (
                <tr
                  key={`c-${c.playerId}`}
                  onClick={() => onInspectCatcher?.(c.playerId)}
                  style={{ borderTop: `1px solid ${C.line}`, background: idx % 2 === 1 ? C.soft : C.card, cursor: onInspectCatcher ? 'pointer' : 'default' }}
                >
                  <td style={{ padding: '9px 14px', position: 'sticky', left: 0, background: idx % 2 === 1 ? C.soft : C.card, whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={playerHeadshotUrl(c.playerId, 60)}
                        alt=""
                        width={28}
                        height={28}
                        style={{ borderRadius: '50%', objectFit: 'cover', objectPosition: 'top', background: C.sand, flexShrink: 0 }}
                      />
                      <span style={{ fontWeight: 800 }}>{c.name}</span>
                    </div>
                  </td>
                  <td style={{ padding: '9px 8px', textAlign: 'center', fontWeight: 800, color: C.orangeText }}>C</td>
                  <td style={{ padding: '9px 8px', textAlign: 'right', color: C.mute }}>{c.innings ?? '-'}</td>
                  <td style={{ padding: '9px 8px', textAlign: 'right', fontWeight: 800, color: gradeColor(c.framingRuns, 2) }}>
                    {signed(c.framingRuns, 1)} Fr
                  </td>
                  <td style={{ padding: '9px 6px', textAlign: 'center' }}><PctChip pct={c.framingPct} /></td>
                  <td style={{ padding: '9px 8px', textAlign: 'right', fontWeight: 700, color: gradeColor(c.drs, 3) }}>{signed(c.drs)}</td>
                  <td style={{ padding: '9px 8px', textAlign: 'right', color: C.mute }} colSpan={4}>
                    {c.shadowStrikePct != null ? `Shadow K% ${c.shadowStrikePct.toFixed(1)}%` : 'Catcher framing'}
                  </td>
                  <td style={{ padding: '9px 8px', textAlign: 'right', fontWeight: 700 }}>
                    {c.pop2bSec ? `${c.pop2bSec.toFixed(2)}s pop` : '-'}
                  </td>
                  <td style={{ padding: '9px 14px', textAlign: 'right', color: C.mute }}>
                    {c.exchangeSec ? `${c.exchangeSec.toFixed(2)}s exch` : '-'}
                  </td>
                </tr>
              ))}

              {clubFielders.map((f, idx) => {
                const bg = (clubCatchers.length + idx) % 2 === 1 ? C.soft : C.card
                return (
                  <tr
                    key={`f-${f.playerId}`}
                    onClick={() => onInspectFielder?.(f.playerId)}
                    style={{ borderTop: `1px solid ${C.line}`, background: bg, cursor: onInspectFielder ? 'pointer' : 'default' }}
                  >
                    <td style={{ padding: '9px 14px', position: 'sticky', left: 0, background: bg, whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={playerHeadshotUrl(f.playerId, 60)}
                          alt=""
                          width={28}
                          height={28}
                          style={{ borderRadius: '50%', objectFit: 'cover', objectPosition: 'top', background: C.sand, flexShrink: 0 }}
                        />
                        <span style={{ fontWeight: 800 }}>{f.name}</span>
                      </div>
                    </td>
                    <td style={{ padding: '9px 8px', textAlign: 'center', fontWeight: 800 }}>{f.position}</td>
                    <td style={{ padding: '9px 8px', textAlign: 'right', color: C.mute }}>{f.innings ?? '-'}</td>
                    <td style={{ padding: '9px 8px', textAlign: 'right', fontWeight: 800, color: gradeColor(f.oaa, 3) }}>
                      {signed(f.oaa)}
                    </td>
                    <td style={{ padding: '9px 6px', textAlign: 'center' }}><PctChip pct={f.oaaPct} /></td>
                    <td style={{ padding: '9px 8px', textAlign: 'right', fontWeight: 700, color: gradeColor(f.drs, 3) }}>{signed(f.drs)}</td>
                    <td style={{ padding: '9px 8px', textAlign: 'right' }}>{signed(f.oaaInFront)}</td>
                    <td style={{ padding: '9px 8px', textAlign: 'right' }}>{signed(f.oaaBehind)}</td>
                    <td style={{ padding: '9px 8px', textAlign: 'right' }}>{signed(f.oaaToward3B)}</td>
                    <td style={{ padding: '9px 8px', textAlign: 'right' }}>{signed(f.oaaToward1B)}</td>
                    <td style={{ padding: '9px 8px', textAlign: 'right' }}>{f.armMph ? `${f.armMph.toFixed(1)} mph` : '-'}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right' }}>{f.sprintFps ? `${f.sprintFps.toFixed(1)} ft/s` : '-'}</td>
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
