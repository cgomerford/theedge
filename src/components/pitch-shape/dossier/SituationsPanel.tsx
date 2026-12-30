'use client'
// src/components/pitch-shape/dossier/SituationsPanel.tsx
//
// Situational & Leverage Shape Behavior:
//   Explicitly separates HIS personal pitch results from the MLB SHAPE POOL baseline (+-1.0", +-1.5", +-2.0")
//   grounded in his actual pitch-to-pitch movement scatter (SD Ride / SD Run).
//   Covers: Lineup Order (Top 1-3 / Mid 4-6 / Bot 7-9), Traffic & Leverage (Empty / Men On / RISP / Late & Close),
//   Platoon (vs LHH / vs RHH), Count State (0-0 / Ahead / Behind / 2K), and TTO / Innings.
//   Works for both MLB pitchers (Personal vs Shape) and MiLB prospects (MLB Shape Situational Profile).

import { useState } from 'react'
import { C } from '@/components/team/ui'
import type { SplitMetrics } from '@/lib/pitch-shape/deep-context'
import type { ShapeDossierData } from '@/lib/pitch-shape/dossier'
import type { ShapeSplitBaseline, ShapeTolKey } from '@/lib/pitch-shape/shape-pool'
import InfoTip from './InfoTip'
import { f1, f3, int0, pct1, SHAPE_TOLS, signed } from './fmt'

type ShiftAxis = 'ivb' | 'hb' | 'velo' | 'whiff' | 'xwoba'

const AXES: { key: ShiftAxis; label: string }[] = [
  { key: 'ivb', label: 'Ride (IVB)' },
  { key: 'hb', label: 'Run (HB)' },
  { key: 'velo', label: 'Velocity' },
  { key: 'whiff', label: 'Whiff%' },
  { key: 'xwoba', label: 'xwOBA' },
]

const toneCls = (v: number | null | undefined, thresh = 0.001) =>
  v == null ? 'sd-neu' : v > thresh ? 'sd-pos' : v < -thresh ? 'sd-neg' : 'sd-neu'

function SplitCard({
  title,
  sub,
  tip,
  rows,
  shapeSplits,
  tolLabel,
}: {
  title: string
  sub: string
  tip: { title: string; what: string; how: string; why: string }
  rows: SplitMetrics[]
  shapeSplits: Record<string, ShapeSplitBaseline> | null
  tolLabel: string
}) {
  if (!rows.length) {
    return (
      <section className="sd-card">
        <div className="sd-ch">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            {title}
            <InfoTip {...tip} />
          </h3>
          <span className="sub">{sub}</span>
        </div>
        <div style={{ fontSize: 12, color: C.mute }}>No tracked splits for this sample.</div>
      </section>
    )
  }
  return (
    <section className="sd-card flush">
      <div className="sd-ch pad">
        <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
          {title}
          <InfoTip {...tip} />
        </h3>
        <span className="sub">{sub}</span>
      </div>
      <div className="sd-scroll">
        <table className="sd-tbl">
          <thead>
            <tr>
              <th>Split</th>
              <th>His n</th>
              <th>His Velo / IVB</th>
              <th>His Whiff%</th>
              <th>His xwOBA</th>
              <th>{tolLabel} Shape (W / xw)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const sh = shapeSplits?.[r.key] ?? null
              const wDiff = r.whiff != null && sh?.whiff != null ? r.whiff - sh.whiff : null
              const xDiff = r.xwoba != null && sh?.xwoba != null ? sh.xwoba - r.xwoba : null
              return (
                <tr key={r.key} className={r.n < 20 ? 'thin' : undefined}>
                  <td><b>{r.label}</b></td>
                  <td>{int0(r.n)}</td>
                  <td>
                    {f1(r.velo)} / {f1(r.ivb)}"
                    <span className="sd-num-sm">
                      {signed(r.dVelo, 1)} mph · {signed(r.dIvb, 1, '"')}
                    </span>
                  </td>
                  <td className={toneCls(wDiff, 0.025)}>
                    <b>{pct1(r.whiff)}</b>
                    <span className="sd-num-sm">{int0(r.swings)} sw</span>
                  </td>
                  <td className={toneCls(xDiff, 0.02)}>
                    <b>{f3(r.xwoba)}</b>
                    <span className="sd-num-sm">{int0(r.pa)} PA</span>
                  </td>
                  <td>
                    <b>{sh ? `${pct1(sh.whiff)} / ${f3(sh.xwoba)}` : '–'}</b>
                    <span className="sd-num-sm">{sh ? `n=${int0(sh.n)} MLB` : 'no pool'}</span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

const MILB_SHAPE_GROUPS: { title: string; keys: { k: string; l: string }[] }[] = [
  {
    title: 'Batting Order (MLB Shape)',
    keys: [
      { k: 'top', l: 'Top (1-3)' },
      { k: 'mid', l: 'Middle (4-6)' },
      { k: 'bot', l: 'Bottom (7-9)' },
    ],
  },
  {
    title: 'Traffic & Leverage (MLB Shape)',
    keys: [
      { k: 'empty', l: 'Bases Empty' },
      { k: 'men', l: 'Runners On' },
      { k: 'risp', l: 'RISP (2B/3B)' },
      { k: 'high', l: 'Late / Close' },
    ],
  },
  {
    title: 'Platoon & Count (MLB Shape)',
    keys: [
      { k: 'L', l: 'vs LHH' },
      { k: 'R', l: 'vs RHH' },
      { k: '00', l: '0-0 First Pitch' },
      { k: 'ahead', l: 'Ahead' },
      { k: 'behind', l: 'Behind' },
      { k: '2k', l: 'Two Strikes' },
    ],
  },
  {
    title: 'Times Through Order (MLB Shape)',
    keys: [
      { k: 'tto1', l: '1st Time Thru' },
      { k: 'tto2', l: '2nd Time Thru' },
      { k: 'tto3', l: '3rd+ Time Thru' },
    ],
  },
]

export default function SituationsPanel({ data }: { data: ShapeDossierData }) {
  const [axis, setAxis] = useState<ShiftAxis>('whiff')
  const [tol, setTol] = useState<ShapeTolKey>('1.5')

  const ctx = data.deepContext
  const shBundle = data.shapeSituations
  const shSet = shBundle?.byTol[tol] ?? null
  const shSplits = shSet?.splits ?? null
  const tolLabel = SHAPE_TOLS.find(t => t.key === tol)?.label ?? '±1.5"'

  const sdIvb = data.spread.sdIvb
  const sdHb = data.spread.sdHb
  const mlbSd = shBundle?.mlbMedianSd

  // MiLB or missing personal pitch-log: show MLB Shape-Pool Situational Profile directly!
  if (!ctx && shSet && shBundle) {
    const sTop = shSet.splits.top
    const sRisp = shSet.splits.risp
    const sHigh = shSet.splits.high
    const sL = shSet.splits.L
    const sR = shSet.splits.R
    return (
      <div className="sd-stack">
        <section className="sd-card">
          <div className="sd-ch">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              MLB Shape Situational Profile · {data.typeName} ({tolLabel} Window)
              <InfoTip
                align="left"
                title="MLB Shape Situational Profile"
                what={`Because ${data.name} is evaluated at ${data.levelShort}, this view pools ${int0(shSet.totalPitches)} real MLB pitches from ${shBundle.peersUsed} MLB arms within ${tolLabel} of his Ride (${f1(shBundle.ivb)}") and Run (${f1(shBundle.hb)}").`}
                how="Every split below shows what MLB pitchers throwing his exact movement window produced in each game situation (Top 1-3, RISP, Late/Close, Platoon, Count, TTO)."
                why="Pitch shape naturally scatters +-1.5 to +-2.5 inches pitch-to-pitch. Pooling MLB pitches within +-1.0 to +-2.0 inches shows how his pitch shape holds up in big-league leverage spots."
              />
            </h3>
            <div className="sd-seg" role="group" aria-label="Shape variance window">
              {SHAPE_TOLS.map(t => (
                <button key={t.key} type="button" aria-pressed={tol === t.key} onClick={() => setTol(t.key)}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div className="sd-readout">
            <span>MLB Shape Pool <b>{int0(shSet.totalPitches)} pitches</b> ({shBundle.peersUsed} MLB arms)</span>
            <span>His Scatter <b>{sdIvb != null ? `±${f1(sdIvb)}"` : '–'} IVB / {sdHb != null ? `±${f1(sdHb)}"` : '–'} HB</b></span>
            <span>MLB {data.type} Median Scatter <b>±{f1(mlbSd?.ivb)}" / ±{f1(mlbSd?.hb)}"</b></span>
          </div>
        </section>

        <div className="sd-verdict-grid">
          <div className="sd-vcard">
            <div className="kh">
              <span className="k">MLB Shape vs Top (1-3)</span>
              <InfoTip align="left" title="MLB Shape vs Top of Order" what={`Results of MLB pitches within ${tolLabel} of his shape against batting order spots 1-3.`} how="Aggregated from MLB pitch logs joined with lineup order." />
            </div>
            <div className="v">{sTop ? `${f3(sTop.xwoba)} xwOBA` : '–'}</div>
            <div className="s">{sTop ? `Whiff ${pct1(sTop.whiff)} · CSW ${pct1(sTop.csw)} · n=${int0(sTop.n)}` : 'No pool'}</div>
          </div>
          <div className="sd-vcard">
            <div className="kh">
              <span className="k">MLB Shape with RISP</span>
              <InfoTip title="MLB Shape with RISP" what={`Results of MLB pitches within ${tolLabel} of his shape with runners on 2nd or 3rd.`} how="Shows how well this shape misses bats when runners are in scoring position." />
            </div>
            <div className="v">{sRisp ? `${pct1(sRisp.whiff)} Whiff` : '–'}</div>
            <div className="s">{sRisp ? `xwOBA ${f3(sRisp.xwoba)} · CSW ${pct1(sRisp.csw)} · n=${int0(sRisp.n)}` : 'No pool'}</div>
          </div>
          <div className="sd-vcard">
            <div className="kh">
              <span className="k">MLB Shape Late / Close</span>
              <InfoTip title="MLB Shape in High Leverage" what={`Results of MLB pitches within ${tolLabel} of his shape in inning 6+ within 2 runs, or inning 7+ with runners on.`} />
            </div>
            <div className="v">{sHigh ? `${pct1(sHigh.whiff)} Whiff` : '–'}</div>
            <div className="s">{sHigh ? `xwOBA ${f3(sHigh.xwoba)} · Velo ${f1(sHigh.velo)} · n=${int0(sHigh.n)}` : 'No pool'}</div>
          </div>
          <div className="sd-vcard">
            <div className="kh">
              <span className="k">MLB Shape Platoon (L / R)</span>
              <InfoTip title="MLB Shape Platoon Split" what={`Left-handed vs right-handed batter xwOBA against MLB pitches within ${tolLabel} of his shape.`} />
            </div>
            <div className="v">{sL && sR ? `${f3(sL.xwoba)} / ${f3(sR.xwoba)}` : '–'}</div>
            <div className="s">{sL && sR ? `LHH Whiff ${pct1(sL.whiff)} · RHH Whiff ${pct1(sR.whiff)}` : 'No pool'}</div>
          </div>
        </div>

        <div className="sd-grid2 eq">
          {MILB_SHAPE_GROUPS.map(g => (
            <section key={g.title} className="sd-card flush">
              <div className="sd-ch pad">
                <h3>{g.title}</h3>
                <span className="sub">{tolLabel} MLB pool</span>
              </div>
              <div className="sd-scroll">
                <table className="sd-tbl">
                  <thead>
                    <tr><th>Split</th><th>n</th><th>Velo</th><th>Whiff%</th><th>CSW%</th><th>xwOBA</th></tr>
                  </thead>
                  <tbody>
                    {g.keys.map(item => {
                      const s = shSet.splits[item.k]
                      return (
                        <tr key={item.k} className={(s?.n ?? 0) < 25 ? 'thin' : undefined}>
                          <td><b>{item.l}</b></td>
                          <td>{int0(s?.n)}</td>
                          <td>{f1(s?.velo)}</td>
                          <td><b>{pct1(s?.whiff)}</b></td>
                          <td>{pct1(s?.csw)}</td>
                          <td><b>{f3(s?.xwoba)}</b></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      </div>
    )
  }

  if (!ctx) {
    return (
      <section className="sd-card">
        <div className="sd-ch">
          <h3>Situations &amp; Leverage · {data.typeName}</h3>
          <span className="sub">MLB pitch-log required</span>
        </div>
        <div style={{ fontSize: 13, color: C.mute }}>
          Pitch-by-pitch situational splits (lineup order, leverage, RISP, TTO) are stored for MLB seasons.
        </div>
      </section>
    )
  }

  const topOrder = ctx.lineupTiers.find(x => x.key === 'top')
  const risp = ctx.leverageSplits.find(x => x.key === 'risp')
  const lateClose = ctx.leverageSplits.find(x => x.key === 'high') ?? ctx.inningSplits.find(x => x.key === 'i7p')
  const vsL = ctx.platoonSplits.find(x => x.key === 'L')
  const vsR = ctx.platoonSplits.find(x => x.key === 'R')

  const shTop = shSplits?.top ?? null
  const shRisp = shSplits?.risp ?? null
  const shHigh = shSplits?.high ?? null
  const shL = shSplits?.L ?? null
  const shR = shSplits?.R ?? null

  const allSplits: SplitMetrics[] = [
    ...ctx.lineupTiers,
    ...ctx.leverageSplits,
    ...ctx.platoonSplits,
    ...ctx.countSplits,
    ...ctx.ttoSplits,
  ].filter(s => s.n >= 12)

  const deltaOf = (s: SplitMetrics): number | null => {
    if (axis === 'ivb') return s.dIvb
    if (axis === 'hb') return s.dHb
    if (axis === 'velo') return s.dVelo
    if (axis === 'whiff') return s.whiff != null && ctx.baseWhiff != null ? (s.whiff - ctx.baseWhiff) * 100 : null
    if (axis === 'xwoba') return s.xwoba != null && ctx.baseXwoba != null ? ctx.baseXwoba - s.xwoba : null
    return null
  }
  const shapeDeltaOf = (s: SplitMetrics): number | null => {
    if (!shSplits || !shSet) return null
    const sh = shSplits[s.key]
    if (!sh) return null
    if (axis === 'whiff' && sh.whiff != null && ctx.baseWhiff != null) return (sh.whiff - ctx.baseWhiff) * 100
    if (axis === 'xwoba' && sh.xwoba != null && ctx.baseXwoba != null) return ctx.baseXwoba - sh.xwoba
    return null
  }
  const absValOf = (s: SplitMetrics): string => {
    if (axis === 'ivb') return `${f1(s.ivb)}"`
    if (axis === 'hb') return `${f1(s.hb)}"`
    if (axis === 'velo') return `${f1(s.velo)}`
    if (axis === 'whiff') return pct1(s.whiff)
    return f3(s.xwoba)
  }
  const maxSpan = Math.max(
    axis === 'whiff' ? 12 : axis === 'xwoba' ? 0.12 : 1.5,
    ...allSplits.map(s => Math.max(Math.abs(deltaOf(s) ?? 0), Math.abs(shapeDeltaOf(s) ?? 0))),
  )
  const baseLabel =
    axis === 'ivb'
      ? `${f1(ctx.baseIvb)}"`
      : axis === 'hb'
        ? `${f1(ctx.baseHb)}"`
        : axis === 'velo'
          ? `${f1(ctx.baseVelo)} mph`
          : axis === 'whiff'
            ? pct1(ctx.baseWhiff)
            : f3(ctx.baseXwoba)

  return (
    <div className="sd-stack">
      {/* 0. Variance Context & Personal vs Shape Window Bar */}
      <section className="sd-card">
        <div className="sd-ch">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            Personal Results vs {tolLabel} MLB Shape Baseline · {data.typeName}
            <InfoTip
              align="left"
              title="Why We Compare His Personal Results Against a +-1.0 to +-2.0 in Shape Window"
              what="Every card below shows TWO distinct numbers: HIS personal results on this pitch in that game situation, right above what all MLB pitches within +-1.0 in, +-1.5 in, or +-2.0 in of his movement produced in the same situation."
              how={`Pitch shape varies pitch-to-pitch. ${data.name}'s ${data.typeName} naturally scatters ${sdIvb != null ? `+-${f1(sdIvb)} in` : '+-1.8 in'} vertically and ${sdHb != null ? `+-${f1(sdHb)} in` : '+-2.0 in'} horizontally (MLB ${data.type} median: +-${f1(mlbSd?.ivb ?? 2.0)} in / +-${f1(mlbSd?.hb ?? 2.0)} in). Selecting +-1.5 in captures his true real-world movement cloud across ${shBundle?.peersUsed ?? 0} MLB peers.`}
              why="Instantly answers: is he getting hit with RISP or against the top of the order because this shape breaks down in big spots, or because of his own command and sequencing?"
            />
          </h3>
          {shBundle && (
            <div className="sd-seg" role="group" aria-label="MLB shape variance window">
              {SHAPE_TOLS.map(t => (
                <button key={t.key} type="button" aria-pressed={tol === t.key} onClick={() => setTol(t.key)}>
                  {t.label} Shape
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="sd-readout">
          <span>His Pitch-to-Pitch Scatter <b>{sdIvb != null ? `±${f1(sdIvb)}"` : '–'} Ride / {sdHb != null ? `±${f1(sdHb)}"` : '–'} Run</b></span>
          {mlbSd && <span>MLB {data.type} Median Scatter <b>±{f1(mlbSd.ivb)}" / ±{f1(mlbSd.hb)}"</b></span>}
          {shSet && shBundle && (
            <span>
              {tolLabel} MLB Shape Pool <b>{int0(shSet.totalPitches)} pitches</b> ({shBundle.peersUsed} MLB arms · avg {f1(shSet.baseVelo)} mph · {pct1(shSet.baseWhiff)} Whiff · {f3(shSet.baseXwoba)} xwOBA)
            </span>
          )}
        </div>
      </section>

      {/* 1. 5-Second Personal vs Shape Situational Strip (every card has its own InfoTip) */}
      <div className="sd-verdict-grid">
        <div className="sd-vcard">
          <div className="kh">
            <span className="k">vs Top of Order (1-3)</span>
            <InfoTip
              align="left"
              title="vs Top of Order (Lineup Spots 1-3)"
              what="Top line = HIS personal xwOBA and movement shifts when facing hitters batting 1st, 2nd, or 3rd. Bottom line = MLB pitches within his shape variance window against spots 1-3."
              how="Lineup spot comes from bullpen_pas joined with starter 1st-inning batting order inference. Lower xwOBA is better for the pitcher."
              why="Shows whether elite top-of-order hitters punish his exact pitch shape across MLB, or if he is specifically underperforming or beating his shape."
            />
          </div>
          <div className="v">{topOrder ? `${f3(topOrder.xwoba)} xwOBA` : '–'}</div>
          <div className="s">
            {topOrder
              ? `His pitch: Whiff ${pct1(topOrder.whiff)} · Velo ${signed(topOrder.dVelo, 1)} · IVB ${signed(topOrder.dIvb, 1, '"')} · n=${topOrder.n}`
              : 'Lineup order unavailable'}
          </div>
          <div className="pair">
            <span>{tolLabel} MLB Shape</span>
            <b>{shTop ? `${f3(shTop.xwoba)} xw · ${pct1(shTop.whiff)} W (n=${int0(shTop.n)})` : '–'}</b>
          </div>
        </div>

        <div className="sd-vcard">
          <div className="kh">
            <span className="k">RISP (Runners 2B / 3B)</span>
            <InfoTip
              title="Runners in Scoring Position (2B / 3B)"
              what="Top line = HIS personal Whiff% and shape changes with a runner on 2nd or 3rd base. Bottom line = MLB pitches within his shape variance window in RISP spots."
              how="Filtered to Statcast pitches with on_2b or on_3b occupied. Compares both his pitch-shape hold (Velo/IVB) and whiff/contact suppression against same-shape MLB peers."
              why="Reveals whether he keeps his best ride/velo from the stretch and whether this shape naturally generates clutch whiffs."
            />
          </div>
          <div className="v">{risp ? `${pct1(risp.whiff)} Whiff` : '–'}</div>
          <div className="s">
            {risp
              ? `His pitch: xwOBA ${f3(risp.xwoba)} · Velo ${signed(risp.dVelo, 1)} · IVB ${signed(risp.dIvb, 1, '"')} · n=${risp.n}`
              : 'No RISP sample'}
          </div>
          <div className="pair">
            <span>{tolLabel} MLB Shape</span>
            <b>{shRisp ? `${pct1(shRisp.whiff)} W · ${f3(shRisp.xwoba)} xw (n=${int0(shRisp.n)})` : '–'}</b>
          </div>
        </div>

        <div className="sd-vcard">
          <div className="kh">
            <span className="k">Late &amp; High Leverage</span>
            <InfoTip
              title="Late & High Leverage Situations"
              what="Top line = HIS personal velocity, break shift, and Whiff% in late/close innings. Bottom line = MLB pitches within his shape window in the same high-leverage spots."
              how="Late & Close = inning 6+ with score within +-2 runs, or inning 7+ with runners on base."
              why="Tests bullpen and late-inning durability: does he dial up extra velo/ride in leverage, and how does this shape hold up late in games?"
            />
          </div>
          <div className="v">{lateClose ? `${f1(lateClose.velo)} mph` : '–'}</div>
          <div className="s">
            {lateClose
              ? `His pitch: ΔVelo ${signed(lateClose.dVelo, 1)} · ΔIVB ${signed(lateClose.dIvb, 1, '"')} · Whiff ${pct1(lateClose.whiff)} · n=${lateClose.n}`
              : 'No late-inning sample'}
          </div>
          <div className="pair">
            <span>{tolLabel} MLB Shape</span>
            <b>{shHigh ? `${pct1(shHigh.whiff)} W · ${f3(shHigh.xwoba)} xw (n=${int0(shHigh.n)})` : '–'}</b>
          </div>
        </div>

        <div className="sd-vcard">
          <div className="kh">
            <span className="k">Platoon Split (vs L / vs R)</span>
            <InfoTip
              title="Platoon Split (Left vs Right Batters)"
              what="Top line = HIS personal xwOBA allowed vs left-handed and right-handed hitters. Bottom line = MLB pitches within his shape variance window vs LHH and RHH."
              how="First figure is vs LHH, second is vs RHH. Large gaps between LHH and RHH in the MLB Shape line show a built-in shape platoon vulnerability."
              why="Tells a manager or scout whether a platoon split is baked into the pitch movement itself or can be fixed by location and sequencing."
            />
          </div>
          <div className="v">
            {vsL && vsR ? `${f3(vsL.xwoba)} / ${f3(vsR.xwoba)}` : '–'}
          </div>
          <div className="s">
            {vsL && vsR
              ? `His Whiff: L ${pct1(vsL.whiff)} (n=${vsL.n}) · R ${pct1(vsR.whiff)} (n=${vsR.n})`
              : 'Single-side sample'}
          </div>
          <div className="pair">
            <span>{tolLabel} MLB Shape</span>
            <b>{shL && shR ? `${f3(shL.xwoba)} / ${f3(shR.xwoba)} (L/R)` : '–'}</b>
          </div>
        </div>
      </div>

      {/* 2. Interactive Visual Situational Shape-Shift Plot */}
      <section className="sd-card">
        <div className="sd-ch">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            His Situational Shifts vs Season Baseline ({baseLabel})
            <InfoTip
              align="left"
              title="Reading the Situational Shift Plot"
              what="Each row plots how HIS personal pitch moved or performed in that split relative to his own full-season baseline (center line)."
              how="Orange/Blue dot = HIS personal split. On Whiff% and xwOBA views, the open black ring marks where the +-1.0/1.5/2.0 in MLB Shape Pool landed in that same split. Splits under 25 pitches are faded."
              why="Lets you scan all 15 situational buckets in 5 seconds and immediately see where his results separate from his shape."
            />
          </h3>
          <div className="sd-mtabs" role="group" aria-label="Situational axis">
            {AXES.map(a => (
              <button key={a.key} type="button" aria-pressed={axis === a.key} onClick={() => setAxis(a.key)}>
                {a.label}
              </button>
            ))}
          </div>
        </div>

        {(axis === 'whiff' || axis === 'xwoba') && shSplits && (
          <div style={{ fontSize: 11.5, color: C.mute, fontWeight: 600 }}>
            Solid dot = His personal split · Open ring = {tolLabel} MLB Shape Pool in that same situation · Right of center = better for pitcher
          </div>
        )}

        <div className="sd-lollilist">
          {allSplits.map(s => {
            const d = deltaOf(s)
            const sd = shapeDeltaOf(s)
            const posPct = d == null ? 50 : 50 + Math.max(-46, Math.min(46, (d / maxSpan) * 46))
            const shPct = sd == null ? null : 50 + Math.max(-46, Math.min(46, (sd / maxSpan) * 46))
            const isPos = (d ?? 0) >= 0
            const thin = s.n < 25
            const col = d == null || thin || Math.abs(d) < (axis === 'xwoba' ? 0.01 : axis === 'whiff' ? 1 : 0.15)
              ? C.stone
              : isPos
                ? C.orange
                : C.blue
            return (
              <div key={`${s.group}-${s.key}`} className={`sd-lolli${thin ? ' thin' : ''}`}>
                <span className="lbl">
                  <b>{s.label}</b>
                  <small>{s.group} · his n={s.n}</small>
                </span>
                <span className="trk">
                  <span className="mid" />
                  {d != null && (
                    <>
                      <span
                        className="bar"
                        style={{
                          left: isPos ? '50%' : `${posPct}%`,
                          width: `${Math.abs(posPct - 50)}%`,
                          background: col,
                        }}
                      />
                      <span className="dot" style={{ left: `${posPct}%`, background: col }} />
                    </>
                  )}
                  {shPct != null && (
                    <span
                      className="ring"
                      style={{ left: `${shPct}%` }}
                      title={`${tolLabel} MLB Shape: ${axis === 'whiff' ? pct1(shSplits?.[s.key]?.whiff) : f3(shSplits?.[s.key]?.xwoba)}`}
                    />
                  )}
                </span>
                <span className="val">
                  <b>{absValOf(s)}</b>
                  <small style={{ color: col === C.stone ? C.faint : isPos ? C.orangeText : C.blueText }}>
                    {d != null
                      ? axis === 'xwoba'
                        ? `${d >= 0 ? '-' : '+'}${Math.abs(d).toFixed(3).replace(/^0/, '')}`
                        : `${signed(d, 1)}${axis === 'whiff' ? ' pts' : axis === 'velo' ? '' : '"'}`
                      : '–'}
                  </small>
                </span>
              </div>
            )
          })}
        </div>
      </section>

      {/* 3. Compact 2x2 Scouting Split Cards (His Pitch vs +-tol" MLB Shape side by side) */}
      <div className="sd-grid2 eq">
        <SplitCard
          title="Batting Order"
          sub={`His pitch vs ${tolLabel} MLB shape`}
          tip={{
            title: 'Batting Order Splits (His Pitch vs Shape)',
            what: 'Compares his velocity, ride, Whiff%, and xwOBA against spots 1-3, 4-6, and 7-9 directly beside MLB pitches inside his shape variance window.',
            how: 'Green/red highlights on His Whiff% and His xwOBA show whether he beats or trails the MLB shape baseline in that lineup section.',
            why: 'Crucial for bullpen deployment and starter matchup planning against heavy top-of-the-order lineups.',
          }}
          rows={ctx.lineupTiers}
          shapeSplits={shSplits}
          tolLabel={tolLabel}
        />
        <SplitCard
          title="Traffic & High Leverage"
          sub={`His pitch vs ${tolLabel} MLB shape`}
          tip={{
            title: 'Traffic & Leverage Splits (His Pitch vs Shape)',
            what: 'Tracks whether pitching from the stretch (runners on / RISP) or late/close innings changes his velocity, ride, or outcomes compared to same-shape MLB pitches.',
            how: 'Late / Close = inning 6+ within +-2 runs or inning 7+ with runners on.',
            why: 'Reveals stretch-mechanics leaks (e.g. losing ride with runners on) vs natural shape performance.',
          }}
          rows={ctx.leverageSplits}
          shapeSplits={shSplits}
          tolLabel={tolLabel}
        />
        <SplitCard
          title="Platoon & Count State"
          sub={`His pitch vs ${tolLabel} MLB shape`}
          tip={{
            title: 'Platoon & Count State (His Pitch vs Shape)',
            what: 'Separates left/right batter performance and count-state leverage (0-0, Ahead, Behind, Two Strikes) against his shape window across MLB.',
            how: 'Count state directly exposes pitch-calling issues: e.g. a shape that dominates with two strikes but gets ambushed on 0-0 or behind in the count.',
            why: 'Shows where better sequencing and count-specific usage can unlock hidden run prevention.',
          }}
          rows={[...ctx.platoonSplits, ...ctx.countSplits]}
          shapeSplits={shSplits}
          tolLabel={tolLabel}
        />
        <SplitCard
          title="Times Through Order & Innings"
          sub={`His pitch vs ${tolLabel} MLB shape`}
          tip={{
            title: 'Outing Depth & Times Through Order',
            what: 'Monitors how his physical velocity and ride hold up 1st, 2nd, and 3rd time through the lineup and into late innings, alongside the MLB shape baseline.',
            how: 'Compares his TTO decay directly against how hitters across MLB adjust to this pitch shape on repeat looks.',
            why: 'Separates physical fatigue (velo/IVB falling) from hitter familiarity with the shape.',
          }}
          rows={[...ctx.ttoSplits, ...ctx.inningSplits]}
          shapeSplits={shSplits}
          tolLabel={tolLabel}
        />
      </div>
    </div>
  )
}
