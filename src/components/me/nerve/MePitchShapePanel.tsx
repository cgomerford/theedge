'use client'

// src/components/me/nerve/MePitchShapePanel.tsx
//
// Pitcher Heat Map & Shape Deviation Studio inside My x9Lab:
// Reuses the EXACT shared 13-zone `ZoneGrid` + `ZoneColorLegend` from
// `src/components/pitching-lab/ZoneGrid.tsx` (identical to Pitching Lab,
// Location Lab, Hot Zone Overlay, and the Homepage), paired with Cloud SQL
// `pitcher_zone_arsenal` + `pitch_shape_pitcher` + last-outing deviation tracking.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import ZoneGrid, { METRICS as ZONE_METRICS, ZoneColorLegend, type View as ZoneView } from '@/components/pitching-lab/ZoneGrid'
import { C, C_HEX } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { labPath } from '@/lib/player-slug'
import type { PitcherZoneMetric } from '@/lib/hot-zones'
import type { ArsenalPitch, ArsenalZoneCell } from '@/lib/pitcher-arsenal'
import type { LastGameShape, Pair } from '@/lib/follows/last-game-shape'
import type { PitcherStudioBundle } from '@/lib/follows/me-pitcher-studio'

type SplitKey = 'all' | 'vs_lhb' | 'vs_rhb'
const MIN_CELL_N = 15

const fmtSigned = (v: number | null, unit = '') => {
  if (v == null) return '–'
  const sign = v > 0 ? '+' : v < 0 ? '−' : ''
  return `${sign}${Math.abs(v).toFixed(1)}${unit}`
}

function aggregateAllZones(arsenal: Record<string, ArsenalPitch>, totalPitches: number): Record<string, ArsenalZoneCell> {
  const acc: Record<
    string,
    {
      pitches: number; swings: number; whiffs: number; ab: number; bbe: number
      baNum: number; baDen: number; slgNum: number; slgDen: number
      wobaNum: number; wobaDen: number; hhNum: number; hhDen: number; rvNum: number; rvDen: number
    }
  > = {}
  for (const pitch of Object.values(arsenal)) {
    for (const [zk, cell] of Object.entries(pitch.zones ?? {})) {
      const a = (acc[zk] ??= {
        pitches: 0, swings: 0, whiffs: 0, ab: 0, bbe: 0,
        baNum: 0, baDen: 0, slgNum: 0, slgDen: 0,
        wobaNum: 0, wobaDen: 0, hhNum: 0, hhDen: 0, rvNum: 0, rvDen: 0,
      })
      const p = cell.pitches ?? 0
      const ab = cell.ab ?? 0
      const bbe = cell.batted_balls ?? 0
      a.pitches += p
      a.swings += cell.swings ?? 0
      a.whiffs += cell.whiffs ?? 0
      a.ab += ab
      a.bbe += bbe
      if (cell.ba_against != null && ab > 0) { a.baNum += cell.ba_against * ab; a.baDen += ab }
      if (cell.slg_against != null && ab > 0) { a.slgNum += cell.slg_against * ab; a.slgDen += ab }
      if (cell.woba_against != null && bbe > 0) { a.wobaNum += cell.woba_against * bbe; a.wobaDen += bbe }
      if (cell.hard_hit_pct != null && bbe > 0) { a.hhNum += cell.hard_hit_pct * bbe; a.hhDen += bbe }
      if (cell.run_value_per_100 != null && p > 0) { a.rvNum += cell.run_value_per_100 * p; a.rvDen += p }
    }
  }
  const out: Record<string, ArsenalZoneCell> = {}
  for (const [zk, a] of Object.entries(acc)) {
    out[zk] = {
      pitches: a.pitches,
      swings: a.swings,
      whiffs: a.whiffs,
      ab: a.ab,
      batted_balls: a.bbe,
      usage_pct: totalPitches > 0 ? (a.pitches / totalPitches) * 100 : null,
      whiff_pct: a.swings > 0 ? (a.whiffs / a.swings) * 100 : null,
      ba_against: a.baDen > 0 ? a.baNum / a.baDen : null,
      slg_against: a.slgDen > 0 ? a.slgNum / a.slgDen : null,
      woba_against: a.wobaDen > 0 ? a.wobaNum / a.wobaDen : null,
      hard_hit_pct: a.hhDen > 0 ? a.hhNum / a.hhDen : null,
      run_value_per_100: a.rvDen > 0 ? a.rvNum / a.rvDen : null,
      low_sample: a.pitches < MIN_CELL_N,
    }
  }
  return out
}

function DeltaCell({ p, unit = '' }: { p: Pair | null; unit?: string }) {
  if (!p || p.game == null) return <span style={{ color: C.faint }}>–</span>
  const col = p.flagged ? (p.delta != null && p.delta >= 0 ? C.orangeText : C.blueText) : C.mute
  return (
    <div>
      <b style={{ color: C.ink }}>
        {p.game.toFixed(1)}
        {unit}
      </b>
      {p.delta != null && (
        <div style={{ fontSize: 11, fontWeight: p.flagged ? 800 : 600, color: col }}>
          {fmtSigned(p.delta, unit)}
        </div>
      )}
    </div>
  )
}

function MovementPlotSvg({
  points,
  selectedPitch,
  onSelect,
}: {
  points: {
    code: string
    name: string
    seasonHb: number | null
    seasonIvb: number | null
    gameHb: number | null
    gameIvb: number | null
  }[]
  selectedPitch: string
  onSelect: (code: string) => void
}) {
  const size = 280
  const pad = 32
  const span = 24
  const sx = (hb: number) => pad + ((Math.max(-span, Math.min(span, hb)) + span) / (span * 2)) * (size - pad * 2)
  const sy = (ivb: number) => size - pad - ((Math.max(-span, Math.min(span, ivb)) + span) / (span * 2)) * (size - pad * 2)
  const cx = sx(0)
  const cy = sy(0)

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width="100%"
      style={{ display: 'block', maxWidth: 295, margin: '0 auto', background: C_HEX.cream, border: `1px solid ${C_HEX.line}`, borderRadius: 6 }}
      role="img"
      aria-label="Pitch movement plot comparing season baseline and last outing in inches"
    >
      {[10, 20].map(r => (
        <circle key={r} cx={cx} cy={cy} r={(r / (span * 2)) * (size - pad * 2)} fill="none" stroke={C_HEX.lineStrong} strokeDasharray="3 3" />
      ))}
      <line x1={pad} y1={cy} x2={size - pad} y2={cy} stroke={C_HEX.lineStrong} strokeWidth="1" />
      <line x1={cx} y1={pad} x2={cx} y2={size - pad} stroke={C_HEX.lineStrong} strokeWidth="1" />
      <text x={cx} y={14} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={C_HEX.mute}>
        +24&quot; IVB (Rise)
      </text>
      <text x={cx} y={size - 8} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={C_HEX.mute}>
        −24&quot; IVB (Depth)
      </text>
      <text x={size - 6} y={cy - 5} textAnchor="end" fontSize="9" fontWeight="700" fill={C_HEX.mute}>
        Arm +
      </text>
      <text x={6} y={cy - 5} textAnchor="start" fontSize="9" fontWeight="700" fill={C_HEX.mute}>
        Glove
      </text>

      {points.map(p => {
        const hasGame = p.gameHb != null && p.gameIvb != null
        const hasSeason = p.seasonHb != null && p.seasonIvb != null
        if (!hasGame && !hasSeason) return null
        const col = pitchColor(p.code)
        const gx = hasGame ? sx(p.gameHb!) : sx(p.seasonHb!)
        const gy = hasGame ? sy(p.gameIvb!) : sy(p.seasonIvb!)
        const bx = hasSeason ? sx(p.seasonHb!) : gx
        const by = hasSeason ? sy(p.seasonIvb!) : gy
        const isSel = selectedPitch === p.code
        const dimmed = selectedPitch !== 'ALL' && !isSel
        return (
          <g key={p.code} style={{ cursor: 'pointer', opacity: dimmed ? 0.35 : 1 }} onClick={() => onSelect(isSel ? 'ALL' : p.code)}>
            {hasGame && hasSeason && (
              <>
                <line x1={bx} y1={by} x2={gx} y2={gy} stroke={col} strokeWidth={isSel ? 2.4 : 1.5} strokeDasharray="2 2" />
                <circle cx={bx} cy={by} r={4.8} fill={C_HEX.card} stroke={col} strokeWidth="1.8" />
              </>
            )}
            <circle cx={gx} cy={gy} r={isSel ? 12 : 9.5} fill={col} stroke="#FFFFFF" strokeWidth="1.8" />
            <text x={gx} y={gy + 3.2} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#FFFFFF">
              {p.code}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export default function MePitchShapePanel({
  shapes,
  studios,
  lockedRows,
  followingPitchers,
  isPro,
}: {
  shapes: LastGameShape[]
  studios: PitcherStudioBundle[]
  lockedRows: Record<number, number>
  followingPitchers: number
  isPro: boolean
}) {
  const pitcherList = useMemo(() => {
    const map = new Map<number, { id: number; name: string; studio: PitcherStudioBundle | null; shape: LastGameShape | null }>()
    for (const st of studios) {
      map.set(st.pitcherId, { id: st.pitcherId, name: st.name, studio: st, shape: null })
    }
    for (const sh of shapes) {
      const existing = map.get(sh.pitcherId)
      if (existing) existing.shape = sh
      else map.set(sh.pitcherId, { id: sh.pitcherId, name: sh.name, studio: null, shape: sh })
    }
    return Array.from(map.values())
  }, [studios, shapes])

  const [activeId, setActiveId] = useState<number>(pitcherList[0]?.id ?? 0)
  const [split, setSplit] = useState<SplitKey>('all')
  const [metric, setMetric] = useState<PitcherZoneMetric>('usage_pct')
  const [view, setView] = useState<ZoneView>('catcher')
  const [selectedPitch, setSelectedPitch] = useState<string>('ALL')

  const current = pitcherList.find(p => p.id === activeId) ?? pitcherList[0] ?? null
  const splitData = current?.studio?.splits[split] ?? current?.studio?.splits.all ?? null
  const arsenalEntries = useMemo(
    () =>
      Object.entries(splitData?.arsenal ?? {}).sort(
        (a, b) => (b[1].total_pitches ?? 0) - (a[1].total_pitches ?? 0),
      ),
    [splitData],
  )

  const activeZones = useMemo<Record<string, ArsenalZoneCell>>(() => {
    if (!splitData) return {}
    if (selectedPitch !== 'ALL' && splitData.arsenal[selectedPitch]) {
      return splitData.arsenal[selectedPitch].zones ?? {}
    }
    return aggregateAllZones(splitData.arsenal, splitData.totalPitches)
  }, [splitData, selectedPitch])

  const movementPoints = useMemo(() => {
    if (!current) return []
    const byCode = new Map<
      string,
      {
        code: string; name: string; nSeason: number; nGame: number
        seasonVelo: number | null; seasonIvb: number | null; seasonHb: number | null; seasonSlot: number | null
        gameVelo: Pair | null; gameIvb: Pair | null; gameHb: Pair | null; gameSlot: Pair | null; thin: boolean
      }
    >()

    for (const s of current.studio?.seasonShape ?? []) {
      byCode.set(s.pitchType, {
        code: s.pitchType, name: pitchLabel(s.pitchType), nSeason: s.nPitches, nGame: 0,
        seasonVelo: s.velo, seasonIvb: s.ivb, seasonHb: s.hb, seasonSlot: s.slot,
        gameVelo: null, gameIvb: null, gameHb: null, gameSlot: null, thin: false,
      })
    }

    for (const r of current.shape?.rows ?? []) {
      const existing = byCode.get(r.pitchType)
      if (existing) {
        existing.nGame = r.nGame
        existing.gameVelo = r.velo
        existing.gameIvb = r.ivb
        existing.gameHb = r.hb
        existing.gameSlot = r.slot
        existing.thin = r.thin
      } else {
        byCode.set(r.pitchType, {
          code: r.pitchType, name: r.name, nSeason: r.nSeason, nGame: r.nGame,
          seasonVelo: r.velo.season, seasonIvb: r.ivb.season, seasonHb: r.hb.season, seasonSlot: r.slot.season,
          gameVelo: r.velo, gameIvb: r.ivb, gameHb: r.hb, gameSlot: r.slot, thin: r.thin,
        })
      }
    }

    return Array.from(byCode.values()).sort((a, b) => b.nSeason - a.nSeason || b.nGame - a.nGame)
  }, [current])

  const totalSeasonPitches = movementPoints.reduce((s, p) => s + p.nSeason, 0)

  return (
    <section id="pitch-shape" className="mn-card" aria-label="Pitcher hot zones and shape deviation studio">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick">Pitcher hot zones and shape studio</p>
          <h2>13-zone hot zones, pitch movement, and baseline deviations</h2>
          <p className="mn-subtext">
            Uses the shared x9Lab 13-zone hot-zone board across pitch types and handedness splits, paired with HB vs IVB movement and last-outing deltas.
          </p>
        </div>

        {pitcherList.length > 1 && (
          <div className="mn-seg" role="group" aria-label="Select followed pitcher">
            {pitcherList.map(p => (
              <button
                key={p.id}
                type="button"
                aria-pressed={current?.id === p.id}
                onClick={() => {
                  setActiveId(p.id)
                  setSelectedPitch('ALL')
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {!current ? (
        <p className="mn-subtext" style={{ padding: '12px 0' }}>
          {followingPitchers === 0
            ? 'Follow any MLB pitcher to open shared 13-zone hot zones, pitch movement plots, and outing-by-outing deviations here.'
            : 'Hot zones and pitch-shape profiles appear once your followed pitchers log tracked Statcast pitches.'}
        </p>
      ) : (
        <div style={{ display: 'grid', gap: 16 }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              paddingBottom: 12,
              borderBottom: `1px solid ${C.line}`,
            }}
          >
            <div>
              <b style={{ fontSize: 18, color: C.ink }}>{current.name}</b>
              <span style={{ fontSize: 12.5, color: C.mute, marginLeft: 10 }}>
                {splitData ? `${splitData.totalPitches.toLocaleString('en-US')} tracked pitches` : `${totalSeasonPitches.toLocaleString('en-US')} tracked pitches`}
                {current.shape && ` · Last outing: ${current.shape.gameDate} (${current.shape.pitches} pitches)`}
              </span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <Link href={labPath('pitching', current.id, current.name)} className="mn-link" style={{ minHeight: 36 }}>
                Pitching Overview
              </Link>
              <Link href={`${labPath('pitching', current.id, current.name)}/shape`} className="mn-link" style={{ minHeight: 36 }}>
                Pitch Shape
              </Link>
              <Link href={`${labPath('pitching', current.id, current.name)}/location`} className="mn-link" style={{ minHeight: 36 }}>
                Location Lab
              </Link>
              <Link href={`${labPath('pitching', current.id, current.name)}/sequencing`} className="mn-link" style={{ minHeight: 36, color: C.body }}>
                Sequencing
              </Link>
            </div>
          </div>

          {/* Pitch Selector + Handedness Split + View + Metric Controls */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }} role="group" aria-label="Filter pitch type">
              <button
                type="button"
                aria-pressed={selectedPitch === 'ALL'}
                onClick={() => setSelectedPitch('ALL')}
                className="mn-btn"
                style={{
                  minHeight: 36,
                  padding: '0 10px',
                  fontSize: 12,
                  background: selectedPitch === 'ALL' ? C.orangeTint : C.card,
                  borderColor: selectedPitch === 'ALL' ? C.orangeBorder : C.lineStrong,
                  color: selectedPitch === 'ALL' ? C.orangeText : C.ink,
                }}
              >
                All pitches
              </button>
              {(arsenalEntries.length > 0
                ? arsenalEntries.map(([code, p]) => ({ code, label: p.pitch_name, pct: p.usage_pct }))
                : movementPoints.map(p => ({ code: p.code, label: p.name, pct: totalSeasonPitches > 0 ? (p.nSeason / totalSeasonPitches) * 100 : null }))
              ).map(p => {
                const on = selectedPitch === p.code
                return (
                  <button
                    key={p.code}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSelectedPitch(on ? 'ALL' : p.code)}
                    className="mn-btn"
                    style={{
                      minHeight: 36,
                      padding: '0 10px',
                      fontSize: 12,
                      background: on ? C.orangeTint : C.card,
                      borderColor: on ? C.ink : C.lineStrong,
                    }}
                  >
                    <span style={{ width: 9, height: 9, borderRadius: 2, background: pitchColor(p.code), display: 'inline-block' }} />
                    <span>{p.label}</span>
                    {p.pct != null && <span style={{ color: C.mute }}>{Math.round(p.pct)}%</span>}
                  </button>
                )
              })}
            </div>

            {current.studio && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <div className="mn-seg" role="group" aria-label="Batter handedness split">
                  {(
                    [
                      ['all', 'All'],
                      ['vs_lhb', 'vs LHB'],
                      ['vs_rhb', 'vs RHB'],
                    ] as [SplitKey, string][]
                  ).map(([k, lbl]) => (
                    <button key={k} type="button" aria-pressed={split === k} onClick={() => setSplit(k)}>
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="mn-seg" role="group" aria-label="Zone camera view">
                  <button type="button" aria-pressed={view === 'catcher'} onClick={() => setView('catcher')}>
                    Catcher view
                  </button>
                  <button type="button" aria-pressed={view === 'pitcher'} onClick={() => setView('pitcher')}>
                    Pitcher view
                  </button>
                </div>
              </div>
            )}
          </div>

          {current.studio && (
            <div className="mn-seg" role="group" aria-label="Hot zone metric" style={{ alignSelf: 'start' }}>
              {ZONE_METRICS.map(m => (
                <button key={m.key} type="button" aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}>
                  {m.label}
                </button>
              ))}
            </div>
          )}

          {/* Side-by-Side Visual Stage: Shared ZoneGrid + HB/IVB Movement Plot */}
          <div className="mn-two-eq">
            <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 14, background: C.card }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
                <h3 style={{ fontSize: 15 }}>
                  13-Zone hot zones ({ZONE_METRICS.find(m => m.key === metric)?.label})
                </h3>
                <span style={{ fontSize: 11.5, color: C.mute }}>
                  {selectedPitch === 'ALL' ? 'Full arsenal' : pitchLabel(selectedPitch)} · {view === 'catcher' ? 'Catcher' : 'Pitcher'} view
                </span>
              </div>
              {Object.keys(activeZones).length > 0 ? (
                <div style={{ display: 'grid', gap: 12 }}>
                  <ZoneGrid zones={activeZones} metric={metric} view={view} size={56} minSample={MIN_CELL_N} />
                  <ZoneColorLegend metric={metric} minSample={MIN_CELL_N} />
                </div>
              ) : (
                <p className="mn-subtext" style={{ padding: '20px 0' }}>
                  Zone breakdown is not stored for this split yet. Open Location Lab for full pitch-by-pitch coordinates.
                </p>
              )}
            </div>

            <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: 14, background: C.card }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                <h3 style={{ fontSize: 15 }}>Pitch movement and outing deviation</h3>
                <span style={{ fontSize: 11.5, color: C.mute }}>
                  {current.shape ? `Solid = ${current.shape.gameDate} · Ring = season` : 'Season average break'}
                </span>
              </div>
              {movementPoints.length > 0 ? (
                <>
                  <MovementPlotSvg
                    points={movementPoints.map(p => ({
                      code: p.code,
                      name: p.name,
                      seasonHb: p.seasonHb,
                      seasonIvb: p.seasonIvb,
                      gameHb: p.gameHb?.game ?? null,
                      gameIvb: p.gameIvb?.game ?? null,
                    }))}
                    selectedPitch={selectedPitch}
                    onSelect={setSelectedPitch}
                  />
                  {current.shape?.extension?.game != null && (
                    <div style={{ marginTop: 10, fontSize: 12, color: C.body, textAlign: 'center' }}>
                      Last-outing release extension: <b style={{ color: C.ink }}>{current.shape.extension.game.toFixed(1)} ft</b>{' '}
                      ({fmtSigned(current.shape.extension.delta, ' ft')} vs season)
                    </div>
                  )}
                </>
              ) : (
                <p className="mn-subtext" style={{ padding: '20px 0' }}>
                  No Statcast movement profile stored yet for this pitcher.
                </p>
              )}
            </div>
          </div>

          {/* Pitch-by-Pitch Baseline & Deviation Table */}
          {movementPoints.length > 0 && (
            <div className="mn-tw">
              <table className="mn-tbl">
                <thead>
                  <tr>
                    <th>Pitch</th>
                    <th>Season n</th>
                    <th>Season Velo</th>
                    <th>Season IVB</th>
                    <th>Season HB</th>
                    <th>Arm slot</th>
                    <th>Last outing Velo</th>
                    <th>Last outing IVB</th>
                    <th>Last outing HB</th>
                  </tr>
                </thead>
                <tbody>
                  {movementPoints.map(p => {
                    const isSel = selectedPitch === p.code
                    return (
                      <tr
                        key={p.code}
                        onClick={() => setSelectedPitch(isSel ? 'ALL' : p.code)}
                        style={{
                          cursor: 'pointer',
                          outline: isSel ? `2px solid ${C.orange}` : undefined,
                          opacity: p.thin ? 0.72 : 1,
                        }}
                      >
                        <td>
                          <span
                            style={{
                              display: 'inline-block',
                              width: 10,
                              height: 10,
                              borderRadius: 3,
                              background: pitchColor(p.code),
                              marginRight: 8,
                              verticalAlign: '-1px',
                            }}
                          />
                          <b style={{ color: C.ink }}>{p.name}</b>
                          {p.thin && <span style={{ fontSize: 11, color: C.mute, marginLeft: 6 }}>thin</span>}
                        </td>
                        <td style={{ color: C.mute }}>{p.nSeason > 0 ? p.nSeason.toLocaleString('en-US') : '–'}</td>
                        <td style={{ fontWeight: 800 }}>{p.seasonVelo != null ? `${p.seasonVelo.toFixed(1)} mph` : '–'}</td>
                        <td>{p.seasonIvb != null ? `${p.seasonIvb.toFixed(1)}"` : '–'}</td>
                        <td>{p.seasonHb != null ? `${p.seasonHb.toFixed(1)}"` : '–'}</td>
                        <td>{p.seasonSlot != null ? `${p.seasonSlot.toFixed(0)}°` : '–'}</td>
                        <td>
                          <DeltaCell p={p.gameVelo} unit=" mph" />
                        </td>
                        <td>
                          <DeltaCell p={p.gameIvb} unit='"' />
                        </td>
                        <td>
                          <DeltaCell p={p.gameHb} unit='"' />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {!isPro && (lockedRows[current.id] ?? 0) > 0 && (
            <div style={{ padding: '10px 12px', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6, fontSize: 12.5, color: C.body }}>
              +{lockedRows[current.id]} additional pitch types tracked in his latest outing.{' '}
              <Link href="/pricing" style={{ color: C.orangeText, fontWeight: 800, textDecoration: 'none' }}>
                Unlock full arsenal deviation tracking on Founding Pro →
              </Link>
            </div>
          )}
        </div>
      )}

      <p className="mn-src">
        Identical 13-zone hot-zone board shared with Pitching Lab, Location Lab, and Hot Zone Overlay. Measured in mph, inches, and degrees.
      </p>
    </section>
  )
}
