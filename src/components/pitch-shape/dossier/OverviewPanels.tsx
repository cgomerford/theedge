'use client'
// src/components/pitch-shape/dossier/OverviewPanels.tsx
//
// Tight, low-scroll 5-Second Visual Story Summary Tab:
//   1. 4-Card 5-Second Verdict Strip (with uniform InfoTip explainers & honest cohort gates)
//   2. Overall MLB Statcast Reality Strip (ERA, xERA, FIP, K%, BB%, Barrel%, Hard-Hit%, Zone Contact%)
//   3. Balanced Hero: Movement Heat Map (Left) + 5x5 Nearby Matrix & Release Geometry (Right)
//   4. Broadcast 3D Pitch Flight & Rawlings Spin Studio
//   5. Visual Results-vs-Shape Dumbbells + Top Nearby & Comps strip

import { useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import PlayerPhoto from '@/components/lab-profile/PlayerPhoto'
import { ReleaseFigure } from '@/components/pitching-lab/dashboard/ArsenalCharts'
import { C, C_HEX } from '@/components/team/ui'
import { heatRgbAt } from '@/components/pitch-shape/heatGrid'
import { scalePos, type MapData, type Measure } from '@/components/pitch-shape/dash/mapData'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { ordinal } from '@/lib/ordinal'
import type { ReleaseSpot } from '@/lib/pitching-lab/arsenal'
import type { CompassDetailCell, GapMetricRow, ShapeDossierData } from '@/lib/pitch-shape/dossier'
import type { BaselineMode, DossierSection } from './DossierHeader'
import PitchFlightVisual from './PitchFlightVisual'
import InfoTip from './InfoTip'
import { f1, f2, f3, fmtMeasureDelta, fmtMeasureVal, int0, pct1, signed } from './fmt'

const STATUS_TAG: Record<string, { label: string; color: string }> = {
  holds: { label: 'HOLDS IN MLB', color: C.goodText },
  'mlb-better': { label: 'PLAYS UP IN MLB', color: C.goodText },
  'minors-only': { label: 'MINORS ONLY', color: C.badText },
  neither: { label: 'BELOW AVG BOTH', color: C.mute },
  unclear: { label: 'THIN SAMPLE', color: C.mute },
}

const toneCls = (v: number | null | undefined, thresh = 0.0001) =>
  v == null ? 'sd-neu' : v > thresh ? 'sd-pos' : v < -thresh ? 'sd-neg' : 'sd-neu'

function cellDeltaText(c: CompassDetailCell | undefined, measure: Measure): string {
  if (!c) return ''
  if (c.dx === 0 && c.dy === 0) return 'HIS'
  if (measure === 'whiff' && c.dWhiff != null) return `${signed(c.dWhiff * 100, 1)}`
  if (measure === 'runs' && c.dSaved != null) return signed(c.dSaved, 2)
  if (measure === 'xwoba' && c.dXwoba != null) return fmtMeasureDelta('xwoba', -c.dXwoba)
  if (measure === 'woba' && c.dWoba != null) return fmtMeasureDelta('woba', -c.dWoba)
  return ''
}

function VisualDumbbell({ g, speedGrade }: { g: GapMetricRow; speedGrade: boolean }) {
  const a = g.own, b = g.shape, lg = g.league
  const vals = [a, b, lg].filter((x): x is number => x != null)
  const mid = vals.length ? (Math.min(...vals) + Math.max(...vals)) / 2 : 0
  const minHalf = g.key === 'runs' ? 0.9 : g.key === 'whiff' ? 0.06 : 0.045
  const half = Math.max(minHalf, vals.length ? Math.max(...vals.map(v => Math.abs(v - mid))) * 1.35 : minHalf)
  const W = 240
  const x = (v: number) => {
    const t = g.lowerBetter ? (mid + half - v) / (2 * half) : (v - (mid - half)) / (2 * half)
    return 12 + Math.max(0, Math.min(1, t)) * (W - 24)
  }
  const good = (g.weightedGap ?? 0) >= 0
  const col = g.thin ? C.stone : good ? C.goodText : C.badText
  const barCol = g.thin ? C.stone : good ? C.good : C.bad

  return (
    <div className="sd-db" style={{ opacity: g.thin ? 0.58 : 1 }}>
      <div className="sd-db-head">
        <b>{g.label} <small style={{ fontWeight: 500, color: C.mute }}>{g.key === 'runs' && speedGrade ? 'shape and speed' : 'movement only'}</small></b>
        <span style={{ color: col }}>
          {g.weightedGap != null ? `${fmtMeasureDelta(g.key, g.weightedGap)} (R=${f2(g.R)})` : '–'}
        </span>
      </div>
      {a != null && b != null && (
        <svg viewBox={`0 0 ${W} 24`} width="100%" height={24} role="img" aria-label={`${g.label} own versus shape`}>
          <line x1={12} y1={12} x2={W - 12} y2={12} stroke={C.lineStrong} strokeWidth="2" />
          <line x1={x(a)} y1={12} x2={x(b)} y2={12} stroke={barCol} strokeWidth="5" strokeLinecap="round" strokeOpacity={0.55} />
          {lg != null && <line x1={x(lg)} y1={4} x2={x(lg)} y2={20} stroke={C.stone} strokeWidth="2.5" />}
          <circle cx={x(b)} cy={12} r={6} fill={C.card} stroke={C.ink} strokeWidth="2.4" />
          <circle cx={x(a)} cy={12} r={6.5} fill={C.orange} stroke={C.card} strokeWidth="1.8" />
        </svg>
      )}
      <div className="sd-db-nums">
        <span>Him <b>{fmtMeasureVal(g.key, a)}</b></span>
        <span>Shape <b>{fmtMeasureVal(g.key, b)}</b></span>
        <span>n={int0(g.n)}</span>
      </div>
    </div>
  )
}

export default function OverviewPanels({
  data,
  mapSlot,
  mapScale,
  measure,
  baseline,
  compareIds,
  onToggleCompare,
  onNavigate,
  pitcherHref,
  shapeHref,
}: {
  data: ShapeDossierData
  mapSlot: ReactNode
  mapScale: MapData['scale'] | null
  measure: Measure
  baseline: BaselineMode
  compareIds: number[]
  onToggleCompare: (id: number) => void
  onNavigate: (s: DossierSection) => void
  pitcherHref: (id: number, targetLevel?: 'mlb') => string
  shapeHref: (hb: number, ivb: number) => string
}) {
  const isMilb = data.level !== 'mlb'
  const useMlbCompass = isMilb && baseline === 'mlb' && (data.translation?.mlbCompass.length ?? 0) > 0
  const activeCompass = useMlbCompass ? data.translation!.mlbCompass : data.compass
  const activeDetail = useMlbCompass ? data.translation!.mlbCompassDetail : data.compassDetail

  const [selTileIdx, setSelTileIdx] = useState<number>(() => {
    const mid = activeCompass.findIndex(t => t.dx === 0 && t.dy === 0)
    return mid >= 0 ? mid : 12
  })
  const activeTile = activeCompass[selTileIdx] ?? activeCompass[Math.floor(activeCompass.length / 2)] ?? null
  const activeDetailCell = activeTile
    ? activeDetail.find(c => c.dx === activeTile.dx && c.dy === activeTile.dy) ?? null
    : null

  // Honest Mechanics Efficiency: requires 20 different matching pitchers & ranks his SHAPE pocket value (never raw AAA/small-sample)
  const mechSummary = useMemo(() => {
    const mySlot = data.shapeMetrics.find(m => m.key === 'slot')?.value ?? null
    const myExt = data.approach.ext
    const myRelX = data.approach.relX
    const match = data.envelopePool.filter(a => {
      if (a.id === data.pitcherId) return false
      if (mySlot != null && (a.slot == null || Math.abs(a.slot - mySlot) > 3)) return false
      if (myExt != null && (a.ext == null || Math.abs(a.ext - myExt) > 0.5)) return false
      if (myRelX != null && (a.relX == null || Math.abs(a.relX - myRelX) > 0.5)) return false
      return a.saved != null && a.n >= 100
    })
    const arms = new Set(match.map(a => a.id)).size   // different pitchers, not pitcher-seasons
    const runsRow = data.gapTable.find(g => g.key === 'runs')
    const myShapeVal = isMilb ? (runsRow?.mlbShape ?? null) : (runsRow?.shape ?? null)
    if (arms < 20 || myShapeVal == null) {
      return { count: arms, pct: null as number | null, tag: `TOO FEW LIKE HIM (NEEDS 20)` }
    }
    const pct = Math.max(1, Math.min(99, Math.round((match.filter(a => (a.saved as number) < myShapeVal).length / match.length) * 100)))
    return {
      count: arms,
      pct,
      tag: pct >= 75 ? 'NEAR-OPTIMAL SHAPE' : pct >= 45 ? 'MODEST SHAPE UPSIDE' : 'HIGH SHAPE UPSIDE',
    }
  }, [data.envelopePool, data.pitcherId, data.shapeMetrics, data.approach.ext, data.approach.relX, data.gapTable, isMilb])

  const shapeCard = data.resultMetrics.find(m => m.key === 'shapeSaved')
  const shapePct = shapeCard?.pct ?? null
  const shapeCol = shapePct == null ? C.mute : shapePct >= 67 ? C.goodText : shapePct <= 33 ? C.badText : C.orangeText

  const speedGrade = !isMilb && data.matchedFit?.groupSaved != null   // matched on speed and arm angle, not only movement
  const mine = data.arsenal.find(a => a.type === data.type)
  const inches = (label: string, v: number | null | undefined, vs: number | null | undefined) =>
    `${label} ${v == null ? '–' : `${f1(v)} in`}${vs == null ? '' : `, ${signed(vs, 1)} vs his slot`}`
  const rideLine = inches('Ride', data.shapeMetrics.find(m => m.key === 'ivb')?.value, mine?.ivbVsExp)
  const runLine = inches('Run', data.shapeMetrics.find(m => m.key === 'hb')?.value, mine?.hbVsExp)

  const fitW = data.matchedFit?.weighted ?? data.gapTable.find(g => g.key === 'runs')?.weightedGap ?? null
  const fitTag =
    fitW == null
      ? { label: 'THIN SAMPLE', col: C.mute }
      : fitW >= 0.2
        ? { label: 'AHEAD OF SHAPE', col: C.goodText }
        : fitW <= -0.2
          ? { label: 'UNDERPERFORMING SHAPE', col: C.badText }
          : { label: 'IN LINE WITH SHAPE', col: C.body }

  const topOrder = data.deepContext?.lineupTiers.find(x => x.key === 'top')
  const risp = data.deepContext?.leverageSplits.find(x => x.key === 'risp')
  const parks = data.deepContext?.ballparks ?? []
  const biggestPark = parks.length
    ? [...parks].filter(p => p.n >= 12).sort((a, b) => Math.abs(b.dIvb ?? 0) - Math.abs(a.dIvb ?? 0))[0] ?? parks[0]
    : null

  const tr = data.translation
  const stInfo = tr ? STATUS_TAG[tr.status] ?? STATUS_TAG.unclear : null
  const releaseSpots: ReleaseSpot[] = data.releaseSpots.map(r => ({
    code: r.code, n: r.n, x: r.x, z: r.z, arm: r.arm, ext: r.ext, pts: [],
  }))
  const activeArsenalRow = data.arsenal.find(a => a.type === data.type)
  const slotMetric = data.shapeMetrics.find(m => m.key === 'slot')
  const slotDiff =
    slotMetric?.value != null && slotMetric.league != null ? Math.round(slotMetric.value - slotMetric.league) : null

  const coreDumbbells = (['runs', 'whiff', 'xwoba', 'woba'] as const)
    .map(k => data.gapTable.find(g => g.key === k))
    .filter((g): g is GapMetricRow => g != null)

  const sc = data.statcastReality

  return (
    <div className="sd-stack">
      {/* 1. 5-Second Visual Story Verdict Strip (each card includes an i explainer) */}
      <div className="sd-verdict-grid">
        <div className="sd-vcard">
          <div className="k" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>1 · {speedGrade ? 'Shape and speed' : 'Movement only'}</span>
            <InfoTip
              title={speedGrade ? 'Shape and speed' : 'Movement only'}
              what={speedGrade ? 'Runs saved per 100 pitches by other MLB pitchers whose pitch has his ride, run, speed and arm angle.' : 'Runs saved per 100 pitches by every league pitch of this type and hand within 1 in of his ride and run. Speed is not counted.'}
              how={speedGrade ? 'League runs per 100 minus the group’s runs per 100, so plus is better for the pitcher. The group is matched on speed and arm angle too, which is why this differs from the 5×5 grid below: the grid is movement only.' : 'League runs per 100 minus the runs per 100 of pitches with this movement, so plus is better for the pitcher.'}
              why="His own results are left out, so this grades the pitch and not the season he had with it."
            />
          </div>
          <div className="v" style={{ color: shapeCol }}>
            {shapeCard?.value != null ? `${signed(shapeCard.value, 2)} /100` : '–'}
          </div>
          <div className="sd-gauge">
            <div className="fill" style={{ width: `${shapePct ?? 50}%`, background: shapeCol }} />
          </div>
          <div className="s">
            {shapePct != null ? `${ordinal(shapePct)} percentile` : 'Unranked'}
            {data.matchedFit?.pitchers != null ? ` · from ${data.matchedFit.pitchers} pitcher${data.matchedFit.pitchers === 1 ? '' : 's'} like him${data.matchedFit.pitchers < 10 ? ', small group' : ''}` : ''}
          </div>
          <div className="s"><b>{rideLine}</b><br /><b>{runLine}</b></div>
        </div>

        <div className="sd-vcard" onClick={() => onNavigate('mechanics')} style={{ cursor: 'pointer' }}>
          <div className="k" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>2 · Actual vs Shape</span>
            <InfoTip
              title="Actual Results vs Shape (R-Weighted Gap)"
              what="Compares his own season Runs Saved/100 on this pitch against pitchers with the same shape, speed, and arm angle."
              how="Weighted Gap = R * (Own Runs/100 - Group Runs/100), where R = n / (n + M) shrinks small samples toward 0. Beyond +-0.20 flags Ahead or Underperforming."
              why="Highlights undervalued arms (Underperforming Shape) or command/sequencing overachievers (Ahead of Shape)."
            />
          </div>
          <div className="v" style={{ color: fitTag.col }}>
            {fitW != null ? `${signed(fitW, 2)} R×Gap` : '–'}
          </div>
          <div className="s" style={{ color: fitTag.col, fontWeight: 800 }}>{fitTag.label}</div>
          <div className="s">
            Own {signed(data.ownSavedFit, 2)} · {data.fitR != null ? `R=${f2(data.fitR)}` : `n=${int0(data.spread.pitches)}`}
          </div>
        </div>

        <div className="sd-vcard" onClick={() => onNavigate('mechanics')} style={{ cursor: 'pointer' }}>
          <div className="k" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>3 · Mechanics Efficiency</span>
            <InfoTip
              title="Shape Efficiency Inside His Exact Delivery"
              what="Ranks his pitch shape's MLB runs saved against MLB arms sharing his exact arm angle (+-3°), extension (+-0.5 ft), and release side (+-0.5 ft)."
              how="Uses his MLB ±1 in shape runs saved (not AAA or small-sample outcomes) and needs 20 different pitchers, himself left out, before showing a percentile."
              why="Shows whether he is already near the ceiling for his delivery or can gain upside with a small grip/seam adjustment."
            />
          </div>
          <div className="v" style={{ color: mechSummary.pct != null && mechSummary.pct >= 75 ? C.goodText : mechSummary.pct == null ? C.mute : C.orangeText }}>
            {mechSummary.pct != null ? `${ordinal(mechSummary.pct)} pct` : `${mechSummary.count} pitchers`}
          </div>
          <div className="sd-gauge">
            <div className="fill" style={{ width: `${mechSummary.pct ?? 0}%`, background: mechSummary.pct != null && mechSummary.pct >= 75 ? C.goodText : C.orange }} />
          </div>
          <div className="s"><b>{mechSummary.tag}</b> →</div>
        </div>

        {isMilb && tr ? (
          <div className="sd-vcard" onClick={() => onNavigate('translation')} style={{ cursor: 'pointer' }}>
            <div className="k" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>4 · MLB Translation</span>
              <InfoTip
                title="How MLB Translation Is Scored"
                what="Tests whether a minor-league pitch shape that succeeds at its level has also succeeded in MLB."
                how="Works = shape saves >= +0.30 runs/100 or >= +2.0 pts Whiff% above level avg. Fails = <= -0.20 runs/100 or <= -2.0 pts Whiff%. Also checks if velocity lags MLB peers at the same movement by >= 1.5 mph."
                why="Flags 'Minors Only' shapes that get punished by MLB hitters vs shapes that 'Hold' or 'Play Up' in the majors."
              />
            </div>
            <div className="v" style={{ color: stInfo?.color }}>{stInfo?.label}</div>
            <div className="s">
              MLB Whiff {pct1(tr.mlbRead.whiff)} · xwOBA {f3(tr.mlbRead.xwoba)} · Velo {signed(tr.veloDiffMlb, 1)} mph →
            </div>
          </div>
        ) : (
          <div className="sd-vcard" onClick={() => onNavigate(risp || topOrder ? 'situations' : 'ballparks')} style={{ cursor: 'pointer' }}>
            <div className="k" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>4 · Leverage &amp; Park Signal</span>
              <InfoTip
                title="Situational & Ballpark Shape Signal"
                what="Highlights how this pitch performs in high-leverage moments (RISP, Top 1–3 hitters) and its largest ballpark vertical break shift."
                how="Computed directly from his season Statcast pitch log joined with game_conditions (venue, roof, temp) and lineup order."
                why="Shows whether his shape holds up against the top of the order and in road/outdoor environments."
              />
            </div>
            <div className="v">
              {risp
                ? `RISP ${pct1(risp.whiff)}`
                : biggestPark
                  ? `${biggestPark.team || biggestPark.venue.split(' ')[0]} ${signed(biggestPark.dIvb, 1, '"')}`
                  : '–'}
            </div>
            <div className="s">
              {topOrder ? `Top 1–3 ${f3(topOrder.xwoba)} xwOBA · ` : ''}
              {biggestPark ? `${biggestPark.team} ${signed(biggestPark.dIvb, 1, '"')} IVB` : 'Open Situations →'}
            </div>
          </div>
        )}
      </div>

      {/* 2. Overall MLB Statcast Reality Strip (Full-Pitcher Context next to 1-Pitch Shape) */}
      {sc && (
        <section className="sd-card">
          <div className="sd-ch">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Full-Pitcher Statcast Reality ({sc.season} MLB)
              <InfoTip
                title="Full-Pitcher Statcast Reality vs Single-Pitch Shape"
                what="His MLB season across all his pitches: the same season table the page header, Statcast and Career tabs read."
                how="One elite pitch shape does not automatically make an elite pitcher. Compare his 1-pitch shape grade above against his overall FIP, walk rate and barrel rate."
                why="Prevents single-pitch bias: explains immediately why a pitcher with strong raw movement may still have a high FIP or move between AAA and MLB."
              />
            </h3>
            <span className="sub">{sc.ip != null ? `${f1(sc.ip)} IP · ` : ''}{sc.games ?? '–'} G ({sc.starts ?? 0} GS) · All pitches</span>
          </div>
          <div className="sd-sc-grid">
            <div className="sd-sc-cell"><div className="k">ERA / xERA</div><div className="v">{f2(sc.era)} / {f2(sc.xera)}</div><div className="s">FIP {f2(sc.fip)}</div></div>
            <div className="sd-sc-cell"><div className="k">K% / BB%</div><div className="v">{sc.kPct != null ? `${f1(sc.kPct)}%` : '–'} / {sc.bbPct != null ? `${f1(sc.bbPct)}%` : '–'}</div><div className="s">WHIP {f2(sc.whip)}</div></div>
            <div className="sd-sc-cell"><div className="k">Whiff / Chase</div><div className="v">{sc.whiffPct != null ? `${f1(sc.whiffPct)}%` : '–'} / {sc.chasePct != null ? `${f1(sc.chasePct)}%` : '–'}</div><div className="s">swings missed / chased</div></div>
            <div className="sd-sc-cell"><div className="k">Hard-Hit / Barrel</div><div className="v">{sc.hardHitPct != null ? `${f1(sc.hardHitPct)}%` : '–'} / {sc.barrelPct != null ? `${f1(sc.barrelPct)}%` : '–'}</div><div className="s">Avg EV {sc.avgEv != null ? `${f1(sc.avgEv)} mph` : '–'}</div></div>
            <div className="sd-sc-cell"><div className="k">xwOBA Allowed</div><div className="v">{f3(sc.xwobaAllowed)}</div><div className="s">GB% {sc.gbPct != null ? `${f1(sc.gbPct)}%` : '–'}</div></div>
            <div className="sd-sc-cell"><div className="k">wOBA Allowed</div><div className="v">{f3(sc.wobaAllowed)}</div><div className="s">ERA−xERA {sc.era != null && sc.xera != null ? signed(sc.era - sc.xera, 2) : '–'}</div></div>
          </div>
        </section>
      )}

      {/* 3. Single-Fold Hero: Movement Heat Map (Left) + 5x5 Matrix & Release Geometry (Right) */}
      <div className="sd-hero-grid">
        <section className="sd-card">
          <div className="sd-ch">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              {data.typeName} League Shape Map
              <InfoTip
                title="League Shape Heat Map"
                what="2D movement surface showing league outcomes (Whiff%, Runs/100, xwOBA, wOBA, AVG, SLG) across every Ride (IVB) and Run (HB) coordinate."
                how="Each cell pools all 2024–2026 league pitches within +-1 in (configurable in top bar). Red = better for pitcher, Blue = worse, White = league average."
                why="Shows visually where his pitch sits relative to the hottest and coldest movement pockets in baseball."
              />
            </h3>
            <span className="sub">
              IVB {f1(data.shapeMetrics.find(m => m.key === 'ivb')?.value)}" · HB {f1(data.shapeMetrics.find(m => m.key === 'hb')?.value)}"
              {data.spread.sdIvb != null && data.spread.sdHb != null ? ` · SD ±${f1(data.spread.sdIvb)}" / ±${f1(data.spread.sdHb)}"` : ''}
            </span>
          </div>
          {mapSlot}
        </section>

        <div className="sd-stack">
          {/* 5x5 Nearby Shape Matrix */}
          <section className="sd-card">
            <div className="sd-ch">
              <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
                5×5 Shapes Around His (±2") · Movement only
                <InfoTip
                  title="5×5 Surrounding Shape Grid"
                  what="Zooms into the 25 exact movement pockets stepping +-1 in and +-2 in vertically (Ride) and horizontally (Run) around his current pitch."
                  how="Center tile (HIS) is his current shape. Every neighbor shows the league figure, its delta vs his shape, and sample size n. Tap any tile for full 4-metric readout."
                  why="Answers: if he gained +1 in of ride or +2 in of arm-side run, how much would Whiff%, Runs/100, and xwOBA actually change?"
                />
              </h3>
              <span className="sub">
                {useMlbCompass ? 'MLB' : data.levelShort} · {measure.toUpperCase()} · Δ vs his shape
              </span>
            </div>
            {activeCompass.length > 0 ? (
              <>
                <div className="sd-compass" role="grid" aria-label="Surrounding 5 by 5 shape matrix">
                  {activeCompass.map((t, idx) => {
                    const pos = t.val != null && mapScale ? scalePos(mapScale, t.val) : null
                    const rgb = pos != null ? heatRgbAt(pos, false) : null
                    const strong = pos != null && Math.abs(pos - 0.5) > 0.32
                    const isMid = t.dx === 0 && t.dy === 0
                    const isSel = idx === selTileIdx
                    const dCell = activeDetail.find(c => c.dx === t.dx && c.dy === t.dy)
                    const dTxt = cellDeltaText(dCell, measure)
                    return (
                      <button
                        key={`${t.dx},${t.dy}`}
                        type="button"
                        className={`sd-tile${isMid ? ' mid' : ''}${isSel ? ' sel' : ''}${t.val == null ? ' thin' : ''}`}
                        style={rgb ? { background: `rgb(${rgb.join(',')})`, color: strong ? C_HEX.card : C_HEX.ink } : undefined}
                        onClick={() => setSelTileIdx(idx)}
                      >
                        <b>{fmtMeasureVal(measure, t.val)}</b>
                        {dTxt && <span className="td">{dTxt}</span>}
                        <small>n={int0(t.cnt)}</small>
                      </button>
                    )
                  })}
                </div>
                <div className="sd-axis">
                  <span>← Glove (−2")</span>
                  <span>↑ More Ride (+2")</span>
                  <span>Arm (+2") →</span>
                </div>
                {activeTile && (
                  <div className="sd-readout">
                    <span>Shift <b>{signed(activeTile.dy, 0, '"')} / {signed(activeTile.dx, 0, '"')}</b></span>
                    {activeDetailCell && (
                      <>
                        <span>Whiff <b>{pct1(activeDetailCell.whiff)}</b></span>
                        <span>Runs/100 <b>{signed(activeDetailCell.saved, 2)}</b></span>
                        <span>xwOBA <b>{f3(activeDetailCell.xwoba)}</b></span>
                        <span>n=<b>{int0(activeDetailCell.swings)}</b></span>
                      </>
                    )}
                    <Link href={shapeHref(activeTile.hb, activeTile.ivb)} style={{ marginLeft: 'auto', color: C.orangeText, fontWeight: 700, textDecoration: 'none' }}>
                      Map →
                    </Link>
                  </div>
                )}
              </>
            ) : (
              <div style={{ fontSize: 12.5, color: C.mute }}>No nearby cells above sample gate.</div>
            )}
          </section>

          {/* Compact Release & Geometry Card */}
          <section className="sd-card">
            <div className="sd-ch">
              <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
                Release &amp; Delivery Signature
                <InfoTip
                  title="Release Geometry & Slot-Adjusted Break"
                  what="Shows his release point, arm angle, extension, spin rate, approach angle (VAA/HAA), and how much extra movement he gets versus his arm slot."
                  how="Ride vs Slot and Run vs Slot are residuals from an MLB regression predicting expected IVB and HB from arm angle and velocity."
                  why="Two pitchers with identical raw ride play completely differently if one throws from a 33° low slot with 6.8 ft extension and the other from a 55° over-the-top slot."
                />
              </h3>
              <button type="button" className="sd-cmpbtn" onClick={() => onNavigate('mechanics')}>
                Mechanics Map →
              </button>
            </div>
            <div className={releaseSpots.length > 0 ? 'sd-relgrid' : undefined}>
              {releaseSpots.length > 0 && (
                <div className="sd-relbox">
                  <ReleaseFigure spots={releaseSpots} throws={data.hand} sel={data.type} width={210} label names={PITCH_NAMES} />
                </div>
              )}
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: C.body, marginBottom: 6 }}>How the ball gets there</div>
                <div className="sd-specgrid" style={{ marginBottom: 12 }}>
                  <div className="sd-spec">
                    <div className="k">Extension</div>
                    <div className="v">{data.approach.ext != null ? `${f2(data.approach.ext)}'` : '–'}</div>
                    <div className="s">off the rubber</div>
                  </div>
                  <div className="sd-spec">
                    <div className="k">Release height</div>
                    <div className="v">{data.approach.relZ != null ? `${f2(data.approach.relZ)}'` : '–'}</div>
                    <div className="s">{data.approach.relX != null ? `side ${signed(data.approach.relX, 2, "'")}` : '–'}</div>
                  </div>
                  <div className="sd-spec">
                    <div className="k">Approach angle</div>
                    <div className="v">{data.approach.vaa != null ? `${f1(data.approach.vaa)}°` : '–'}</div>
                    <div className="s">{data.approach.vaaVsHeight != null ? `${Math.abs(data.approach.vaaVsHeight).toFixed(1)}° ${data.approach.vaaVsHeight >= 0 ? 'flatter' : 'steeper'} than average at this height` : '–'}</div>
                  </div>
                </div>
                <div style={{ fontSize: 11, fontWeight: 800, color: C.body, marginBottom: 6 }}>Slot and break</div>
                <div className="sd-specgrid">
                  <div className="sd-spec">
                    <div className="k">Arm angle</div>
                    <div className="v">{slotMetric?.value != null ? `${Math.round(slotMetric.value)}°` : '–'}</div>
                    <div className="s">{slotDiff != null ? `${signed(slotDiff, 0, '°')} vs median` : '–'}</div>
                  </div>
                  <div className="sd-spec">
                    <div className="k">Ride vs slot</div>
                    <div className={`v ${toneCls(activeArsenalRow?.ivbVsExp, 0.3)}`}>{signed(activeArsenalRow?.ivbVsExp, 1, '"')}</div>
                    <div className="s">vs angle + speed</div>
                  </div>
                  <div className="sd-spec">
                    <div className="k">Run vs slot</div>
                    <div className={`v ${toneCls(activeArsenalRow?.hbVsExp, 0.3)}`}>{signed(activeArsenalRow?.hbVsExp, 1, '"')}</div>
                    <div className="s">{data.approach.spin != null ? `${int0(data.approach.spin)} rpm` : 'vs angle + speed'}</div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* 4. Broadcast 3D Pitch Flight & Rawlings Spin Studio */}
      <PitchFlightVisual data={data} />

      {/* 5. Visual Results vs Shape Dumbbells */}
      <section className="sd-card">
        <div className="sd-ch">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            Own Results vs Same-Shape Baseline
            <InfoTip
              title="Own Results vs Same-Shape Baseline"
              what="Plots his actual results on this pitch (orange dot) beside what similar league pitches produced (open ring; runs are matched on movement, speed and arm angle, the others on movement within 1 in) and the overall league average (vertical tick) produced."
              how="Right is always better for the pitcher. R = n / (n + M) weights the gap for sample size so small samples never overstate luck."
              why="Instantly shows whether he is getting more or less out of his pitch shape than peers with identical movement."
            />
          </h3>
          <span className="sub">Orange dot = Him · Open ring = His shape · Tick = League avg</span>
        </div>
        <div className="sd-dbgrid">
          {coreDumbbells.map(g => <VisualDumbbell key={g.key} g={g} speedGrade={speedGrade} />)}
        </div>
      </section>

      {/* 6. Compact 2-Column Action Strip: Better Nearby Pockets (Top 4) + Similar Shapes (Top 5) */}
      <div className="sd-grid2 eq">
        <section className="sd-card flush">
          <div className="sd-ch pad">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Nearby shapes from a similar slot
              <InfoTip
                align="left"
                title="Nearby shapes from a similar slot"
                what="Looks 1 and 2 inches either side of his ride and run and lists up to 4 shapes with better league results. Movement only."
                how="A shape is listed only when at least 20 different pitchers within 5° of his arm angle throw it, with at least 80 swings or 300 pitches behind it."
                why="Shows shapes that arms like his already get to, not ones only a different slot reaches."
              />
            </h3>
            <span className="sub">20+ pitchers within 5° of his arm angle</span>
          </div>
          {data.upgrades.length > 0 ? (
            <div className="sd-scroll">
              <table className="sd-tbl">
                <thead>
                  <tr>
                    <th>Shift (IVB / HB)</th>
                    <th>Whiff%</th>
                    <th>Runs/100</th>
                    <th>xwOBA</th>
                    <th>Pitchers</th>
                    <th>Example</th>
                  </tr>
                </thead>
                <tbody>
                  {data.upgrades.slice(0, 4).map(u => (
                    <tr key={`${u.dx},${u.dy}`}>
                      <td>
                        <Link href={shapeHref(u.hb, u.ivb)}>
                          <b>{signed(u.dy, 0, '"')} / {signed(u.dx, 0, '"')}</b>
                        </Link>
                        <span className="sd-num-sm">{f1(u.ivb)}" / {f1(u.hb)}"</span>
                      </td>
                      <td>
                        <b>{pct1(u.whiff)}</b>
                        <span className={`sd-num-sm ${toneCls(u.dWhiff, 0.002)}`}>{u.dWhiff != null ? `${signed(u.dWhiff * 100, 1)}` : '–'}</span>
                      </td>
                      <td>
                        <b>{signed(u.saved, 2)}</b>
                        <span className={`sd-num-sm ${toneCls(u.dSaved, 0.02)}`}>{signed(u.dSaved, 2)}</span>
                      </td>
                      <td>{f3(u.xwoba)}</td>
                      <td>{u.slotPitchers}</td>
                      <td style={{ textAlign: 'left' }}>
                        {u.exemplars[0] ? (
                          <Link href={pitcherHref(u.exemplars[0].id)}>
                            {u.exemplars[0].name} <span style={{ color: C.mute, fontWeight: 500 }}>{u.exemplars[0].team}</span>
                          </Link>
                        ) : '–'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: 14, fontSize: 12.5, color: C.mute }}>No nearby shape has enough pitchers with his slot.</div>
          )}
        </section>

        <section className="sd-card flush">
          <div className="sd-ch pad">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Closest MLB Shape Comps (Top 5)
              <InfoTip
                title="How Similar Shapes Are Ranked"
                what="Finds the 5 closest MLB pitchers throwing the same pitch type and hand."
                how="Euclidean distance where 2 in of Ride, 2 in of Run, 2 mph of Velocity, and 8° of Arm Angle each count as 1 unit."
                why="Gives instant big-league comps for both MLB trade targets and MiLB prospects; click + Cmp to overlay up to 4 pitchers side by side."
              />
            </h3>
            <button type="button" className="sd-cmpbtn" onClick={() => onNavigate('compare')}>
              Open Compare →
            </button>
          </div>
          <div className="sd-scroll">
            <table className="sd-tbl">
              <thead>
                <tr>
                  <th>Pitcher</th>
                  <th>Velo</th>
                  <th>IVB / HB</th>
                  <th>Runs/100</th>
                  <th>Compare</th>
                </tr>
              </thead>
              <tbody>
                {data.similarComps.slice(0, 5).map(c => {
                  const inCmp = compareIds.includes(c.id)
                  return (
                    <tr key={c.id} className={c.small ? 'thin' : undefined}>
                      <td>
                        <Link href={pitcherHref(c.id, 'mlb')} className="sd-person">
                          <PlayerPhoto id={c.id} name={c.name} size={28} />
                          <span>
                            <b>{c.name}</b>
                            <small>{c.team}</small>
                          </span>
                        </Link>
                      </td>
                      <td>{f1(c.velo)}</td>
                      <td>{f1(c.ivb)}" / {f1(c.hb)}"</td>
                      <td className={toneCls(c.ownSaved, 0.05)}>{signed(c.ownSaved, 2)}</td>
                      <td>
                        <button type="button" className="sd-cmpbtn" aria-pressed={inCmp} onClick={() => onToggleCompare(c.id)}>
                          {inCmp ? 'Added' : '+ Cmp'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
