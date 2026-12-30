'use client'
// src/components/pitch-shape/dossier/MechanicsMapPanel.tsx
//
// Interactive Mechanics-Constrained Shape Map:
//   - Filters 2024-2026 MLB pitcher-seasons by HIS exact delivery envelope (+-slot, +-ext, +-relX, +-relZ).
//   - Enforces a minimum cohort gate (20 different pitchers) before reporting a percentile (no misleading 99th out of 4 pitchers).
//   - Separates Shape Pocket Efficiency (distance & MLB shape value inside his mechanics) from Own Execution
//     and displays his overall Statcast Reality (ERA, xERA, FIP, K%, BB%, Barrel%, Hard-Hit%, Zone Contact%).
//   - Overlays his Month-by-Month Point-by-Point Shape Trail (Mar -> Sep) directly on the Mechanics Map.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import PlayerPhoto from '@/components/lab-profile/PlayerPhoto'
import { C } from '@/components/team/ui'
import { heatRgbAt } from '@/components/pitch-shape/heatGrid'
import type { EnvelopeArm } from '@/lib/pitch-shape/deep-context'
import type { ShapeDossierData } from '@/lib/pitch-shape/dossier'
import MechanicsPanel from './MechanicsPanel'
import InfoTip from './InfoTip'
import { f1, f2, f3, int0, MONTH_SHORT, pct1, signed } from './fmt'
import { ordinal } from '@/lib/ordinal'

type EvalMetric = 'saved' | 'whiff' | 'xwoba'

const SLOT_OPTS = [2, 3, 5, 8, 99] as const
const EXT_OPTS = [0.3, 0.5, 0.8, 99] as const
const RELX_OPTS = [0.3, 0.5, 0.8, 99] as const
const RELZ_OPTS = [0.3, 0.5, 0.8, 99] as const
const MIN_COHORT = 20   // different pitchers, himself left out, before a rank, target or upside is shown

const valOf = (a: EnvelopeArm, m: EvalMetric) => (m === 'saved' ? a.saved : m === 'whiff' ? a.whiff : a.xwoba)
const betterVal = (v: number, m: EvalMetric) => (m === 'xwoba' ? -v : v)
const fmtM = (v: number | null | undefined, m: EvalMetric) =>
  v == null ? '–' : m === 'saved' ? signed(v, 2) : m === 'whiff' ? pct1(v) : f3(v)

export default function MechanicsMapPanel({
  data,
  compareIds,
  onToggleCompare,
  pitcherHref,
}: {
  data: ShapeDossierData
  compareIds: number[]
  onToggleCompare: (id: number) => void
  pitcherHref: (id: number, targetLevel?: 'mlb') => string
}) {
  const isMilb = data.level !== 'mlb'
  const mySlot = data.shapeMetrics.find(m => m.key === 'slot')?.value ?? null
  const myExt = data.approach.ext
  const myRelX = data.approach.relX
  const myRelZ = data.approach.relZ
  const myIvb = data.shapeMetrics.find(m => m.key === 'ivb')?.value ?? 0
  const myHb = data.shapeMetrics.find(m => m.key === 'hb')?.value ?? 0
  const myVelo = data.shapeMetrics.find(m => m.key === 'velo')?.value ?? null

  const [slotTol, setSlotTol] = useState<number>(mySlot != null ? 3 : 99)
  const [extTol, setExtTol] = useState<number>(myExt != null ? 0.5 : 99)
  const [relXTol, setRelXTol] = useState<number>(myRelX != null ? 0.5 : 99)
  const [relZTol, setRelZTol] = useState<number>(myRelZ != null ? 0.5 : 99)
  const [metric, setMetric] = useState<EvalMetric>('saved')
  const [picked, setPicked] = useState<EnvelopeArm | null>(null)
  const [showTrail, setShowTrail] = useState(true)
  const [showSubData, setShowSubData] = useState(false)

  const pool = data.envelopePool

  const poolPitchers = useMemo(() => new Set(pool.filter(a => a.id !== data.pitcherId).map(a => a.id)).size, [pool, data.pitcherId])

  const matched = useMemo(() => {
    return pool.filter(a => {
      if (slotTol < 90 && mySlot != null && (a.slot == null || Math.abs(a.slot - mySlot) > slotTol)) return false
      if (extTol < 90 && myExt != null && (a.ext == null || Math.abs(a.ext - myExt) > extTol)) return false
      if (relXTol < 90 && myRelX != null && (a.relX == null || Math.abs(a.relX - myRelX) > relXTol)) return false
      if (relZTol < 90 && myRelZ != null && (a.relZ == null || Math.abs(a.relZ - myRelZ) > relZTol)) return false
      return true
    })
  }, [pool, slotTol, extTol, relXTol, relZTol, mySlot, myExt, myRelX, myRelZ])

  // Honest shape efficiency: compare his SHAPE's MLB value (not AAA results or tiny sample) against MLB peers in his delivery envelope
  const stats = useMemo(() => {
    // One row per pitcher (his latest season), and never the pitcher himself.
    const latest = new Map<number, EnvelopeArm>()
    for (const a of matched) {
      if (a.id === data.pitcherId || valOf(a, metric) == null || a.n < 100) continue
      const had = latest.get(a.id)
      if (!had || a.season > had.season) latest.set(a.id, a)
    }
    const scored = [...latest.values()]
      .sort((a, b) => betterVal(valOf(b, metric)!, metric) - betterVal(valOf(a, metric)!, metric))

    // Use his MLB shape pocket value so MiLB pitchers aren't falsely compared against MLB with MiLB outcomes,
    // and MLB pitchers aren't given a fake 99th pct when sitting outside the optimal shape pocket
    const shapeRow = data.gapTable.find(g => g.key === (metric === 'saved' ? 'runs' : metric))
    const myShapeVal = isMilb ? (shapeRow?.mlbShape ?? null) : (shapeRow?.shape ?? null)
    const myOwnVal = isMilb ? null : (shapeRow?.own ?? null)

    const hasCohort = scored.length >= MIN_COHORT
    const shapeRankPct =
      myShapeVal != null && hasCohort
        ? Math.max(
            1,
            Math.min(
              99,
              Math.round(
                (scored.filter(a => betterVal(valOf(a, metric)!, metric) < betterVal(myShapeVal, metric)).length /
                  scored.length) *
                  100,
              ),
            ),
          )
        : null

    const topK = !hasCohort ? [] : scored.slice(0, Math.max(3, Math.min(8, Math.ceil(scored.length * 0.25))))
    const optIvb = topK.length ? topK.reduce((s, a) => s + a.ivb, 0) / topK.length : null
    const optHb = topK.length ? topK.reduce((s, a) => s + a.hb, 0) / topK.length : null
    const optVal = topK.length ? topK.reduce((s, a) => s + valOf(a, metric)!, 0) / topK.length : null
    const distToOpt = optIvb != null && optHb != null ? Math.hypot(optIvb - myIvb, optHb - myHb) : null

    const gain =
      optVal != null && myShapeVal != null
        ? metric === 'xwoba'
          ? myShapeVal - optVal
          : optVal - myShapeVal
        : null

    const vals = scored.map(a => valOf(a, metric)!)
    const mid = vals.length ? vals[Math.floor(vals.length / 2)] : 0
    const spread = Math.max(
      metric === 'saved' ? 0.8 : metric === 'whiff' ? 0.05 : 0.03,
      vals.length ? (Math.max(...vals) - Math.min(...vals)) / 2 : 1,
    )

    return { scored, hasCohort, myShapeVal, myOwnVal, shapeRankPct, optIvb, optHb, optVal, distToOpt, gain, mid, spread }
  }, [matched, metric, data.pitcherId, data.gapTable, isMilb, myIvb, myHb])

  // Monthly trail points for point-by-point overlay
  const trailPts = useMemo(() => data.months.filter(m => m.n >= 20).sort((a, b) => a.month - b.month), [data.months])

  // SVG plot bounds
  const plotPts = matched.length >= 4 ? matched : pool.slice(0, 120)
  const allHb = [myHb, ...plotPts.map(a => a.hb), ...trailPts.map(m => m.hb)]
  const allIvb = [myIvb, ...plotPts.map(a => a.ivb), ...trailPts.map(m => m.ivb)]
  const cx = (Math.min(...allHb) + Math.max(...allHb)) / 2
  const cy = (Math.min(...allIvb) + Math.max(...allIvb)) / 2
  const half = Math.max(5.5, Math.max(Math.max(...allHb) - Math.min(...allHb), Math.max(...allIvb) - Math.min(...allIvb)) / 2 + 2)
  const xMin = cx - half, xMax = cx + half, yMin = cy - half, yMax = cy + half
  const S = 440, ml = 44, mr = 16, mt = 16, mb = 36
  const X = (v: number) => ml + ((v - xMin) / (xMax - xMin)) * (S - ml - mr)
  const Y = (v: number) => mt + ((yMax - v) / (yMax - yMin)) * (S - mt - mb)
  const ticks = (lo: number, hi: number) => {
    const step = half > 9 ? 4 : 2
    const out: number[] = []
    for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) out.push(t)
    return out
  }

  const dotColor = (a: EnvelopeArm) => {
    const v = valOf(a, metric)
    if (v == null) return '#B5AC9D'
    const dir = metric === 'xwoba' ? -1 : 1
    const pos = Math.max(0, Math.min(1, 0.5 + (dir * (v - stats.mid)) / (2 * stats.spread)))
    const rgb = heatRgbAt(pos, false)
    return `rgb(${rgb.join(',')})`
  }

  const verdict = !stats.hasCohort
    ? { tag: `TOO FEW LIKE HIM (${stats.scored.length} OF ${MIN_COHORT} · WIDEN FILTER)`, color: C.mute }
    : stats.distToOpt != null && stats.distToOpt <= 1.5 && (stats.shapeRankPct ?? 0) >= 70
      ? { tag: 'INSIDE OPTIMAL POCKET', color: C.goodText }
      : (stats.shapeRankPct ?? 0) >= 50
        ? { tag: `${f1(stats.distToOpt)}" FROM OPTIMAL · MODEST UPSIDE`, color: C.orangeText }
        : { tag: `${f1(stats.distToOpt)}" FROM OPTIMAL · SHAPE UPSIDE`, color: C.badText }

  const activeArm = picked ?? stats.scored[0] ?? null
  const sc = data.statcastReality

  return (
    <div className="sd-stack">
      {/* 1. Interactive Biomech Envelope Filter Bar */}
      <section className="sd-card">
        <div className="sd-ch">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            Delivery Envelope Filter · {data.hand}HP {data.typeName}
            <InfoTip
              title="Delivery Envelope & Shape Efficiency"
              what="Filters all 2024–2026 MLB pitcher-seasons of this pitch type to only those who share his exact delivery mechanics (arm angle, extension, release side toward 3B/1B, and release height)."
              how="Shape Efficiency compares his shape's MLB ±1 in pocket runs saved (not a noisy small-sample ERA or MiLB line) against the distribution of MLB arms inside his delivery envelope. Requires 20 different pitchers, himself left out, before showing a percentile; otherwise flags as Unique Delivery."
              why="Separates 'good pitch shape for his arm slot' from 'good overall pitcher.' If he sits outside the green optimal pocket, his shape rank reflects the real gap to better shapes achievable without changing his delivery."
            />
          </h3>
          <span className="sub">
            Slot {mySlot != null ? `${Math.round(mySlot)}°` : '–'} · Ext {myExt != null ? `${f2(myExt)}'` : '–'} · Side {myRelX != null ? `${signed(myRelX, 2, "'")}` : '–'} · Ht {myRelZ != null ? `${f2(myRelZ)}'` : '–'}
          </span>
        </div>

        <div className="sd-envbar">
          <div className="sd-envgrp">
            <label>Arm Angle</label>
            <div className="sd-seg">
              {SLOT_OPTS.map(v => (
                <button key={v} type="button" aria-pressed={slotTol === v} onClick={() => setSlotTol(v)}>
                  {v >= 90 ? 'Any' : `±${v}°`}
                </button>
              ))}
            </div>
          </div>

          <div className="sd-envgrp">
            <label>Extension</label>
            <div className="sd-seg">
              {EXT_OPTS.map(v => (
                <button key={v} type="button" aria-pressed={extTol === v} onClick={() => setExtTol(v)}>
                  {v >= 90 ? 'Any' : `±${v}'`}
                </button>
              ))}
            </div>
          </div>

          <div className="sd-envgrp">
            <label>Rel Side (3B/1B)</label>
            <div className="sd-seg">
              {RELX_OPTS.map(v => (
                <button key={v} type="button" aria-pressed={relXTol === v} onClick={() => setRelXTol(v)}>
                  {v >= 90 ? 'Any' : `±${v}'`}
                </button>
              ))}
            </div>
          </div>

          <div className="sd-envgrp">
            <label>Rel Height</label>
            <div className="sd-seg">
              {RELZ_OPTS.map(v => (
                <button key={v} type="button" aria-pressed={relZTol === v} onClick={() => setRelZTol(v)}>
                  {v >= 90 ? 'Any' : `±${v}'`}
                </button>
              ))}
            </div>
          </div>

          <div className="sd-envgrp" style={{ marginLeft: 'auto' }}>
            <label>Color Scale</label>
            <div className="sd-seg">
              {([['saved', 'Runs/100'], ['whiff', 'Whiff%'], ['xwoba', 'xwOBA']] as const).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 5-Second Plain-English Delivery Verdict Strip (every card has its own InfoTip) */}
        <div className="sd-verdict-grid">
          <div className="sd-vcard">
            <div className="kh">
              <span className="k">Same-Delivery Peers</span>
              <InfoTip
                align="left"
                title="Same-Delivery Peers"
                what="Number of different MLB pitchers since 2024 (100+ of this pitch, himself left out) who throw this pitch from nearly the exact same arm angle, extension, release side, and release height."
                how="Controlled directly by the four tolerance filters above. A pitcher with two seasons counts once. Needs 20 before ranking his shape or naming a target."
                why="Comparing a 55° over-the-top arm against a 28° sidearmer is misleading. This isolates only pitchers with matching mechanics."
              />
            </div>
            <div className="v">{stats.scored.length} <span className="u">of {poolPitchers} pitchers</span></div>
            <div className="s">
              {!stats.hasCohort ? (
                <button
                  type="button"
                  className="sd-cmpbtn"
                  style={{ minHeight: 28, marginTop: 4 }}
                  onClick={() => { setSlotTol(8); setExtTol(0.8); setRelXTol(0.8); setRelZTol(0.8) }}
                >
                  Widen to ±8° / ±0.8&apos;
                </button>
              ) : (
                'different pitchers, 2024–2026'
              )}
            </div>
          </div>

          <div className="sd-vcard">
            <div className="kh">
              <span className="k">How His Shape Ranks (Same Delivery)</span>
              <InfoTip
                title="How His Shape Ranks Inside His Delivery"
                what="Ranks his pitch movement (MLB +-1 in shape runs saved, Whiff%, or xwOBA) ONLY against pitchers who share his exact delivery mechanics."
                how="Uses his MLB +-1 in shape runs saved rather than noisy small-sample personal ERA or minor-league numbers. Hidden until 20 different same-delivery pitchers exist."
                why="Tells a coach whether his current movement is already maximizing his arm slot, or if peers with the same mechanics get much better results from a slight grip tweak."
              />
            </div>
            <div className="v" style={{ color: verdict.color }}>
              {stats.shapeRankPct != null ? ordinal(stats.shapeRankPct) : `${stats.scored.length} pitchers`}
            </div>
            <div className="sd-gauge">
              <div className="fill" style={{ width: `${stats.shapeRankPct ?? 0}%`, background: verdict.color }} />
            </div>
            <div className="s" style={{ color: verdict.color, fontWeight: 800 }}>{verdict.tag}</div>
          </div>

          <div className="sd-vcard">
            <div className="kh">
              <span className="k">Best Movement Target (Same Delivery)</span>
              <InfoTip
                title="Best Movement Target Inside His Delivery"
                what="The average Ride (IVB) and Run (HB) of the top 25% performing MLB pitchers who throw from his exact arm slot and release point (shown by the green dashed circle on the map)."
                how="Shift numbers below tell you exactly how many inches of Ride and Run separate his current pitch from that top-performing cluster."
                why="Gives a realistic pitching-lab target that does not require rebuilding his arm slot or delivery."
              />
            </div>
            <div className="v">
              {stats.optIvb != null && stats.optHb != null ? `${f1(stats.optIvb)}" / ${f1(stats.optHb)}"` : '–'}
            </div>
            <div className="s">
              {stats.optIvb != null && stats.optHb != null
                ? `Shift ${signed(stats.optIvb - myIvb, 1, '"')} IVB · ${signed(stats.optHb - myHb, 1, '"')} HB`
                : 'Needs 20 pitchers like him'}
            </div>
          </div>

          <div className="sd-vcard">
            <div className="kh">
              <span className="k">Upside to Sweet Spot</span>
              <InfoTip
                title="Upside to Same-Delivery Sweet Spot"
                what="The average result (Runs/100, Whiff%, or xwOBA) produced by the top 25% of same-delivery peers, compared against his current pitch shape."
                how="Upside = Sweet-Spot Average minus His Current Shape. Larger positive upside means meaningful room to improve via seam/grip adjustments."
                why="Quantifies the real payoff of moving his pitch toward the green target ring."
              />
            </div>
            <div className="v">{fmtM(stats.optVal, metric)}</div>
            <div className="s">
              His shape {fmtM(stats.myShapeVal, metric)}
              {stats.myOwnVal != null ? ` · own ${fmtM(stats.myOwnVal, metric)}` : ''}
              {stats.gain != null && (
                <>
                  {' · upside '}
                  <b style={{ color: stats.gain > 0.01 ? C.orangeText : C.goodText }}>
                    {metric === 'whiff' ? `${signed(stats.gain * 100, 1)} pts` : metric === 'saved' ? signed(stats.gain, 2) : signed(stats.gain, 3)}
                  </b>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Overall Pitcher Statcast Reality (Why 1 pitch's shape != whole pitcher) */}
      {sc && (
        <section className="sd-card">
          <div className="sd-ch">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Overall MLB Statcast Reality ({sc.season}) · Context Behind the Shape
              <InfoTip
                title="Why Overall Statcast Context Matters"
                what="Full-season MLB pitching line across ALL pitches (ERA, xERA, FIP, K%, BB%, Barrel%, Hard-Hit%) right next to this single pitch's shape."
                how="Pulled from canonical season pitching stats (matching the player header and Statcast tab). Separates single-pitch movement traits from overall command, contact damage, and batted-ball luck (ERA vs xERA / FIP / BABIP)."
                why="A pitcher can have an elite single-pitch shape (like high ride or heavy arm-side run) and still bounce between AAA and MLB if low velocity, walks, or barrel damage undermine the full profile."
              />
            </h3>
            <span className="sub">{sc.ip != null ? `${f1(sc.ip)} IP · ` : ''}{sc.games ?? '–'} G ({sc.starts ?? 0} GS)</span>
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

      {/* 3. Interactive Biomech-Filtered Movement Map (with Month-by-Month Trail) + Top Arms Sharing His Delivery */}
      <div className="sd-hero-grid">
        <section className="sd-card">
          <div className="sd-ch">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Shape Map Inside His Delivery
              <InfoTip
                title="Mechanics-Constrained Shape Map & Monthly Trail"
                what="Every colored dot is an MLB pitcher-season matching your active Arm Angle, Extension, and Release filters. The green dashed ring marks the top-quartile optimal pocket inside his delivery."
                how="Toggle 'Monthly Trail' to plot his own Mar->Sep point-by-point movement progression directly over his delivery envelope."
                why="Reveals whether his pitch drifted toward or away from the highest-value pocket month by month during the season."
              />
            </h3>
            {trailPts.length >= 2 && (
              <button
                type="button"
                className="sd-cmpbtn"
                aria-pressed={showTrail}
                onClick={() => setShowTrail(t => !t)}
              >
                {showTrail ? 'Monthly Trail: ON' : 'Monthly Trail: OFF'}
              </button>
            )}
          </div>

          <svg viewBox={`0 0 ${S} ${S}`} style={{ width: '100%', maxWidth: 500, margin: '0 auto', display: 'block' }} role="img" aria-label="Biomechanically constrained pitch shape map">
            {ticks(xMin, xMax).map(t => (
              <g key={`x-${t}`}>
                <line x1={X(t)} x2={X(t)} y1={mt} y2={S - mb} stroke={C.line} />
                <text x={X(t)} y={S - mb + 14} textAnchor="middle" fontSize="10" fill={C.mute}>{t}"</text>
              </g>
            ))}
            {ticks(yMin, yMax).map(t => (
              <g key={`y-${t}`}>
                <line x1={ml} x2={S - mr} y1={Y(t)} y2={Y(t)} stroke={C.line} />
                <text x={ml - 6} y={Y(t) + 3.5} textAnchor="end" fontSize="10" fill={C.mute}>{t}"</text>
              </g>
            ))}

            {/* Background faded league cloud */}
            {pool
              .filter(a => a.hb >= xMin && a.hb <= xMax && a.ivb >= yMin && a.ivb <= yMax)
              .map((a, i) => (
                <circle key={`bg-${a.id}-${a.season}-${i}`} cx={X(a.hb)} cy={Y(a.ivb)} r={2.2} fill="#C8C0B4" opacity={0.25} />
              ))}

            {/* Optimal pocket ring inside his exact mechanics */}
            {stats.optHb != null && stats.optIvb != null && (
              <g>
                <circle cx={X(stats.optHb)} cy={Y(stats.optIvb)} r={22} fill="rgba(19,121,89,0.10)" stroke={C.goodText} strokeWidth="2" strokeDasharray="4 3" />
                <text x={X(stats.optHb)} y={Y(stats.optIvb) - 26} textAnchor="middle" fontSize="10" fontWeight="800" fill={C.goodText}>
                  OPTIMAL POCKET
                </text>
              </g>
            )}

            {/* Matched delivery envelope dots */}
            {matched.map(a => {
              const isMe = a.id === data.pitcherId && a.season === data.season
              const isSel = activeArm?.id === a.id && activeArm?.season === a.season
              const r = Math.max(4.5, Math.min(10, 3.2 + Math.sqrt(a.n) / 6))
              return (
                <circle
                  key={`${a.id}-${a.season}`}
                  cx={X(a.hb)}
                  cy={Y(a.ivb)}
                  r={isMe ? 8 : r}
                  fill={dotColor(a)}
                  stroke={isSel ? C.orange : isMe ? C.ink : '#fff'}
                  strokeWidth={isSel || isMe ? 2.5 : 1}
                  opacity={0.9}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setPicked(a)}
                />
              )
            })}

            {/* Month-by-Month Point-by-Point Trail Overlay */}
            {showTrail && trailPts.length >= 2 && (
              <g>
                <polyline
                  fill="none"
                  stroke={C.ink}
                  strokeWidth="2.2"
                  strokeDasharray="4 2"
                  points={trailPts.map(m => `${X(m.hb)},${Y(m.ivb)}`).join(' ')}
                />
                {trailPts.map((m, idx) => {
                  const isEnd = idx === trailPts.length - 1
                  return (
                    <g key={`tr-${m.month}`}>
                      <circle cx={X(m.hb)} cy={Y(m.ivb)} r={isEnd ? 5.5 : 4} fill={isEnd ? C.orange : '#FFFFFF'} stroke={C.ink} strokeWidth="1.8" />
                      <text x={X(m.hb) + 7} y={Y(m.ivb) + 3} fontSize="9.5" fontWeight="800" fill={C.ink}>
                        {MONTH_SHORT[m.month]}
                      </text>
                    </g>
                  )
                })}
              </g>
            )}

            {/* His season average crosshair + +-1 SD ellipse */}
            {data.spread.sdHb != null && data.spread.sdIvb != null && (
              <ellipse
                cx={X(myHb)}
                cy={Y(myIvb)}
                rx={Math.abs(X(myHb + data.spread.sdHb) - X(myHb))}
                ry={Math.abs(Y(myIvb + data.spread.sdIvb) - Y(myIvb))}
                fill="none"
                stroke={C.ink}
                strokeWidth="1.4"
                strokeDasharray="3 3"
              />
            )}
            <g pointerEvents="none">
              <line x1={X(myHb) - 10} x2={X(myHb) + 10} y1={Y(myIvb)} y2={Y(myIvb)} stroke={C.ink} strokeWidth="2.2" />
              <line x1={X(myHb)} x2={X(myHb)} y1={Y(myIvb) - 10} y2={Y(myIvb) + 10} stroke={C.ink} strokeWidth="2.2" />
            </g>

            <text x={(ml + S - mr) / 2} y={S - 6} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={C.mute}>
              Run / HB (in, arm side →)
            </text>
            <text transform={`translate(12 ${(mt + S - mb) / 2}) rotate(-90)`} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={C.mute}>
              Ride / IVB (in ↑)
            </text>
          </svg>

          {activeArm && (
            <div className="sd-readout">
              <span><b>{activeArm.name}</b> ({activeArm.team} · {activeArm.season})</span>
              <span>Velo <b>{f1(activeArm.velo)}</b></span>
              <span>IVB <b>{f1(activeArm.ivb)}"</b> ({signed(activeArm.ivb - myIvb, 1)})</span>
              <span>HB <b>{f1(activeArm.hb)}"</b> ({signed(activeArm.hb - myHb, 1)})</span>
              <span>Slot <b>{activeArm.slot != null ? `${Math.round(activeArm.slot)}°` : '–'}</b></span>
              <span>Ext <b>{activeArm.ext != null ? `${f2(activeArm.ext)}'` : '–'}</b></span>
              <span>Runs/100 <b>{signed(activeArm.saved, 2)}</b></span>
              <span>Whiff <b>{pct1(activeArm.whiff)}</b></span>
            </div>
          )}
        </section>

        <div className="sd-stack">
          {/* Top Arms Sharing His Delivery */}
          <section className="sd-card flush">
            <div className="sd-ch pad">
              <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
                Top Shapes Inside His Delivery
                <InfoTip
                  title="Top Shapes Inside His Delivery"
                  what="Lists the highest-performing MLB pitchers (n >= 100) who share his active Arm Angle, Extension, and Release filters."
                  how="Delta numbers under Velo, IVB, and HB show how each model pitcher differs from him. Tap any row to highlight on the map or click + Cmp to overlay side by side."
                  why="Provides concrete MLB role-model pitches achievable from his exact mechanics."
                />
              </h3>
              <span className="sub">Sorted by {metric === 'saved' ? 'Runs/100' : metric === 'whiff' ? 'Whiff%' : 'xwOBA'} · n≥100</span>
            </div>
            {stats.scored.length > 0 ? (
              <div className="sd-scroll">
                <table className="sd-tbl">
                  <thead>
                    <tr>
                      <th>Pitcher</th>
                      <th>Velo</th>
                      <th>IVB (Δ)</th>
                      <th>HB (Δ)</th>
                      <th>Slot / Ext</th>
                      <th>Runs/100</th>
                      <th>Whiff%</th>
                      <th>Compare</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.scored.slice(0, 8).map(a => {
                      const isMe = a.id === data.pitcherId && a.season === data.season
                      const inCmp = compareIds.includes(a.id)
                      return (
                        <tr key={`${a.id}-${a.season}`} className={isMe ? 'active' : undefined} onClick={() => setPicked(a)} style={{ cursor: 'pointer' }}>
                          <td>
                            <Link href={pitcherHref(a.id, 'mlb')} className="sd-person" onClick={e => e.stopPropagation()}>
                              <PlayerPhoto id={a.id} name={a.name} size={28} />
                              <span>
                                <b>{a.name}</b>
                                <small>{a.team} · {a.season}</small>
                              </span>
                            </Link>
                          </td>
                          <td>
                            {f1(a.velo)}
                            {myVelo != null && <span className="sd-num-sm">{signed(a.velo - myVelo, 1)}</span>}
                          </td>
                          <td>
                            <b>{f1(a.ivb)}"</b>
                            <span className="sd-num-sm">{signed(a.ivb - myIvb, 1, '"')}</span>
                          </td>
                          <td>
                            <b>{f1(a.hb)}"</b>
                            <span className="sd-num-sm">{signed(a.hb - myHb, 1, '"')}</span>
                          </td>
                          <td>
                            {a.slot != null ? `${Math.round(a.slot)}°` : '–'}
                            <span className="sd-num-sm">{a.ext != null ? `${f2(a.ext)}'` : '–'}</span>
                          </td>
                          <td className={(a.saved ?? 0) >= 0 ? 'sd-pos' : 'sd-neg'}>{signed(a.saved, 2)}</td>
                          <td>{pct1(a.whiff)}</td>
                          <td>
                            {a.id !== data.pitcherId ? (
                              <button
                                type="button"
                                className="sd-cmpbtn"
                                aria-pressed={inCmp}
                                onClick={e => {
                                  e.stopPropagation()
                                  onToggleCompare(a.id)
                                }}
                              >
                                {inCmp ? 'Added' : '+ Cmp'}
                              </button>
                            ) : (
                              <span className="sd-neu">Target</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ padding: 16, fontSize: 12.5, color: C.mute }}>
                No matching MLB deliveries at this tolerance. Widen Arm Angle, Extension, or Release filters above.
              </div>
            )}
          </section>

          {/* Month-on-Month Point-by-Point Shape & Release Drift */}
          {trailPts.length >= 2 && (
            <section className="sd-card flush">
              <div className="sd-ch pad">
                <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
                  Month-on-Month Shape &amp; Release Drift
                  <InfoTip
                    title="Month-on-Month Shape & Release Drift"
                    what="Exact month-over-month deltas (Δ vs previous month) in Velocity, Ride (IVB), Run (HB), Release Height (Rel Z), and Extension."
                    how="Each row compares that month's mean (n >= 20 pitches) against the prior tracked month so you can spot exactly when a mechanical or grip adjustment occurred."
                    why="Links release mechanics directly to movement shifts on the map."
                  />
                </h3>
                <span className="sub">Δ vs prior month</span>
              </div>
              <div className="sd-scroll">
                <table className="sd-tbl">
                  <thead>
                    <tr>
                      <th>Mo</th>
                      <th>n</th>
                      <th>Velo (Δ)</th>
                      <th>Ride (Δ)</th>
                      <th>Run (Δ)</th>
                      <th>Rel Z (Δ)</th>
                      <th>Ext</th>
                      <th>Whiff%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trailPts.map((m, idx) => {
                      const prev = idx > 0 ? trailPts[idx - 1] : null
                      return (
                        <tr key={m.month}>
                          <td><b>{MONTH_SHORT[m.month]}</b></td>
                          <td>{int0(m.n)}</td>
                          <td>{f1(m.velo)} {prev && <span className="sd-num-sm">{signed(m.velo - prev.velo, 1)}</span>}</td>
                          <td>{f1(m.ivb)}" {prev && <span className="sd-num-sm">{signed(m.ivb - prev.ivb, 1, '"')}</span>}</td>
                          <td>{f1(m.hb)}" {prev && <span className="sd-num-sm">{signed(m.hb - prev.hb, 1, '"')}</span>}</td>
                          <td>{f2(m.relZ)}' {prev && <span className="sd-num-sm">{signed(m.relZ - prev.relZ, 2, "'")}</span>}</td>
                          <td>{m.ext != null ? `${f2(m.ext)}'` : '–'}</td>
                          <td>{pct1(m.whiff)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* 4. Expandable Detailed Pitch Mechanics & Sub-Data */}
      <section className="sd-card">
        <div className="sd-ch">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            Pitch Sub-Data: Velocity Bands, Arm-Angle Bands, Contact, Location &amp; Gap Breakdown
            <InfoTip
              align="left"
              title="Pitch Sub-Data Breakdown"
              what="Expands deeper tables showing how his shape performs across velocity bands, arm-angle bands, contact quality, strike-zone regions, and what explains his actual-vs-shape gap."
              how="Every league pitch of this type, grouped by 2 inches of movement, plus where he throws it."
              why="Gives coaches and analysts raw diagnostic splits behind the top-line verdict."
            />
          </h3>
          <button type="button" className="sd-cmpbtn" aria-expanded={showSubData} onClick={() => setShowSubData(!showSubData)}>
            {showSubData ? 'Hide Sub-Data ▴' : 'Expand Sub-Data ▾'}
          </button>
        </div>
        {showSubData && <MechanicsPanel data={data} />}
      </section>
    </div>
  )
}
