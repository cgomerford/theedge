'use client'
// src/components/pitch-shape/dossier/TranslationPanel.tsx
//
// Minor-League -> MLB Shape Translation deep dive:
//   - Level vs MLB Shape Conversion Matrix (Whiff%, Runs/100, xwOBA, wOBA, AVG, SLG)
//   - MLB Shape Percentiles (Velo, IVB, HB, Arm Angle) + Velocity-Adjusted MLB Split
//   - Closest MLB Shape Comps (with ESPN headshots + direct Compare button)
//   - Cross-Level Shape Progression (every tracked level for this pitcher)

import Link from 'next/link'
import PlayerPhoto from '@/components/lab-profile/PlayerPhoto'
import { C, percentileBand } from '@/components/team/ui'
import { ordinal } from '@/lib/ordinal'
import type { ShapeDossierData } from '@/lib/pitch-shape/dossier'
import InfoTip from './InfoTip'
import { f1, f3, fmtMeasureDelta, fmtMeasureVal, int0, pct1, signed } from './fmt'

const STATUS_TAG: Record<string, { label: string; color: string }> = {
  holds: { label: 'HOLDS IN MLB', color: C.goodText },
  'mlb-better': { label: 'PLAYS UP IN MLB', color: C.goodText },
  'minors-only': { label: 'MINORS ONLY', color: C.badText },
  neither: { label: 'BELOW AVG BOTH', color: C.mute },
  unclear: { label: 'THIN SAMPLE', color: C.mute },
}

const toneCls = (v: number | null | undefined, thresh = 0.0005) =>
  v == null ? 'sd-neu' : v > thresh ? 'sd-pos' : v < -thresh ? 'sd-neg' : 'sd-neu'

export default function TranslationPanel({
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
  const tr = data.translation
  if (!tr) return null
  const st = STATUS_TAG[tr.status] ?? STATUS_TAG.unclear

  const convRows = [
    { key: 'whiff' as const, label: 'Whiff%', mlb: tr.mlbRead.whiff, mlbLg: tr.mlbLeague.whiff, mlbN: tr.mlbRead.swings, lower: false },
    { key: 'runs' as const, label: 'Runs Saved / 100', mlb: tr.mlbRead.saved, mlbLg: 0, mlbN: tr.mlbRead.rvN, lower: false },
    { key: 'xwoba' as const, label: 'xwOBA', mlb: tr.mlbRead.xwoba, mlbLg: tr.mlbLeague.xwoba, mlbN: tr.mlbRead.pa, lower: true },
    { key: 'woba' as const, label: 'wOBA', mlb: tr.mlbRead.woba, mlbLg: tr.mlbLeague.woba, mlbN: tr.mlbRead.pa, lower: true },
    { key: 'avg' as const, label: 'AVG', mlb: tr.mlbRead.avg, mlbLg: tr.mlbLeague.avg, mlbN: tr.mlbRead.ab, lower: true },
    { key: 'slg' as const, label: 'SLG', mlb: tr.mlbRead.slg, mlbLg: tr.mlbLeague.slg, mlbN: tr.mlbRead.ab, lower: true },
  ]

  const pctItems = [
    { label: 'Velocity', val: data.shapeMetrics.find(m => m.key === 'velo')?.value, unit: 'mph', pct: tr.mlbPercentiles.velo },
    { label: 'Ride (IVB)', val: data.shapeMetrics.find(m => m.key === 'ivb')?.value, unit: '"', pct: tr.mlbPercentiles.ivb },
    { label: 'Run (HB)', val: data.shapeMetrics.find(m => m.key === 'hb')?.value, unit: '"', pct: tr.mlbPercentiles.hb },
    { label: 'Arm Angle', val: data.shapeMetrics.find(m => m.key === 'slot')?.value, unit: '°', pct: tr.mlbPercentiles.slot },
  ]

  return (
    <div className="sd-stack">
      {/* 1. Level vs MLB Conversion Matrix */}
      <section className="sd-card flush">
        <div className="sd-ch pad">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            {tr.levelLabel} → MLB Shape Conversion · {data.typeName}
            <InfoTip
              title="How MLB Translation Is Scored"
              what="Compares what pitches shaped like his (+-1 in Ride and Run) produced at his current minor-league level against what MLB pitches with that exact movement produced (2024–2026)."
              how="Works = shape saves >= +0.30 runs/100 or >= +2.0 pts Whiff% above level avg. Fails = <= -0.20 runs/100 or <= -2.0 pts Whiff%. HOLDS = works at both; MINORS ONLY = works in minors but not MLB; PLAYS UP = works better in MLB."
                why="Flags prospects whose dominance comes from minor-league hitters chasing shapes that MLB hitters square up, and flags velocity gaps (>= 1.5 mph slower than MLB peers at the same shape)."
            />
          </h3>
          <b style={{ fontSize: 11, letterSpacing: '.08em', color: st.color }}>{st.label}</b>
        </div>
        <div className="sd-scroll">
          <table className="sd-tbl">
            <thead>
              <tr>
                <th>Metric</th>
                <th>{tr.levelLabel} Own</th>
                <th>{tr.levelLabel} Shape ±1"</th>
                <th>MLB Shape ±1"</th>
                <th>MLB Avg</th>
                <th>MLB vs Avg</th>
                <th>MLB n</th>
              </tr>
            </thead>
            <tbody>
              {convRows.map(r => {
                const g = data.gapTable.find(x => x.key === r.key)
                const diffMlb = r.mlb != null && r.mlbLg != null ? (r.lower ? r.mlbLg - r.mlb : r.mlb - r.mlbLg) : null
                return (
                  <tr key={r.key}>
                    <td><b>{r.label}</b></td>
                    <td>{fmtMeasureVal(r.key, g?.own)}</td>
                    <td>{fmtMeasureVal(r.key, g?.shape)}</td>
                    <td><b>{fmtMeasureVal(r.key, r.mlb)}</b></td>
                    <td className="sd-neu">{fmtMeasureVal(r.key, r.mlbLg)}</td>
                    <td className={toneCls(diffMlb)}>{fmtMeasureDelta(r.key, diffMlb)}</td>
                    <td>{int0(r.mlbN)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. MLB Shape Percentiles + Velocity-Adjusted MLB Split */}
      <div className="sd-grid2 eq">
        <section className="sd-card">
          <div className="sd-ch">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Raw Shape vs MLB {data.hand}HP {data.typeName}
              <InfoTip
                align="left"
                title="MLB Shape Percentiles"
                what="Ranks this prospect's Velocity, Ride (IVB), Run (HB), and Arm Angle directly against the entire MLB distribution for this pitch type and hand."
                how="Percentiles run 1st to 99th against MLB peers throwing the same pitch."
                why="Shows immediately which physical traits already grade as big-league average or better."
              />
            </h3>
            <span className="sub">MLB {tr.mlbSeason} percentiles</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {pctItems.map(item => {
              const tone = item.pct != null ? percentileBand(item.pct) : null
              return (
                <div key={item.label} style={{ display: 'grid', gridTemplateColumns: '96px minmax(0,1fr) 74px 44px', gap: 10, alignItems: 'center' }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: C.body }}>{item.label}</span>
                  <div style={{ height: 8, background: C.sand, borderRadius: 3, overflow: 'hidden' }}>
                    {item.pct != null && (
                      <div style={{ width: `${item.pct}%`, height: '100%', background: tone?.bg ?? C.orange }} />
                    )}
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 800, textAlign: 'right' }}>
                    {item.val == null ? '–' : item.unit === '°' ? `${Math.round(item.val)}°` : `${f1(item.val)}${item.unit}`}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      textAlign: 'center',
                      padding: '2px 4px',
                      borderRadius: 4,
                      background: tone?.bg ?? C.sand,
                      color: tone?.fg ?? C.mute,
                    }}
                  >
                    {item.pct != null ? ordinal(item.pct) : '–'}
                  </span>
                </div>
              )
            })}
          </div>
        </section>

        <section className="sd-card flush">
          <div className="sd-ch pad">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Velocity Adjustment · MLB Shape Pool
              <InfoTip
                title="Velocity-Adjusted MLB Translation"
                what="Checks whether MLB pitchers throwing his exact shape (+-1.5 in) throw harder than he does, and compares MLB Whiff% across all speeds vs only at his exact velocity (+-1.5 mph)."
                how="A pitch shape that works at 96 mph in MLB may fail at 91 mph. This isolates MLB arms matching both his movement AND his velocity."
                why="Prevents overrating a great minor-league movement shape that lacks the big-league velocity required to finish hitters."
              />
            </h3>
            <span className="sub">±1.5" shape · ±1.5 mph speed band</span>
          </div>
          <table className="sd-tbl">
            <thead>
              <tr>
                <th>Benchmark</th>
                <th>Figure</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><b>MLB Avg Velo at Shape</b></td>
                <td>{tr.mlbVeloAtShape != null ? `${f1(tr.mlbVeloAtShape)} mph` : '–'}</td>
              </tr>
              <tr>
                <td><b>Velo Gap vs MLB Shape</b></td>
                <td className={toneCls(tr.veloDiffMlb, 0.2)}>{signed(tr.veloDiffMlb, 1, ' mph')}</td>
              </tr>
              <tr>
                <td><b>MLB Whiff% (All Speeds)</b></td>
                <td>{pct1(tr.allSpeedWhiff)}</td>
              </tr>
              <tr>
                <td><b>MLB Whiff% (At His Speed)</b></td>
                <td>
                  <b>{pct1(tr.atSpeedWhiff)}</b>
                  <span className="sd-num-sm">n={int0(tr.atSpeedSwings)} swings</span>
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      {/* 3. Cross-Level Progression (if thrown at 2+ levels) */}
      {tr.crossLevels.length > 0 && (
        <section className="sd-card flush">
          <div className="sd-ch pad">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Cross-Level Shape Log · {data.typeName}
              <InfoTip
                align="left"
                title="Cross-Level Shape Progression"
                what="Shows how his velocity, ride, run, arm angle, and Whiff% evolved across every tracked pro level (A, A+, AA, AAA, MLB)."
                how="Pulled directly from each level's pitch tracking."
                why="Confirms whether his movement held up as he climbed levels and faced tougher hitters."
              />
            </h3>
            <span className="sub">{tr.crossLevels.length} tracked level{tr.crossLevels.length === 1 ? '' : 's'}</span>
          </div>
          <div className="sd-scroll">
            <table className="sd-tbl">
              <thead>
                <tr>
                  <th>Level</th>
                  <th>Season</th>
                  <th>n</th>
                  <th>Velo</th>
                  <th>Ride (IVB)</th>
                  <th>Run (HB)</th>
                  <th>Slot</th>
                  <th>Whiff%</th>
                </tr>
              </thead>
              <tbody>
                {tr.crossLevels.map(lv => (
                  <tr key={`${lv.level}-${lv.season}`}>
                    <td><b>{lv.levelLabel}</b></td>
                    <td>{lv.season}</td>
                    <td>{int0(lv.pitches)}</td>
                    <td>{f1(lv.velo)}</td>
                    <td>{f1(lv.ivb)}"</td>
                    <td>{f1(lv.hb)}"</td>
                    <td>{lv.slot != null ? `${Math.round(lv.slot)}°` : '–'}</td>
                    <td>
                      {pct1(lv.whiff)}
                      <span className="sd-num-sm">{int0(lv.swings)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 4. Closest MLB Shape Comps */}
      <section className="sd-card flush">
        <div className="sd-ch pad">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            Closest MLB Shape Comps · {data.hand}HP {data.typeName}
            <InfoTip
              align="left"
              title="Closest MLB Shape Comps"
              what="Matches this prospect to the closest big-league pitchers throwing the same pitch type and hand."
              how="Ranked by Euclidean distance where 2 in Ride, 2 in Run, 2 mph Velo, and 8° Arm Angle each count as 1 unit."
              why="Shows concrete MLB ceilings and comps; click + Compare to overlay the prospect directly onto the MLB arm."
            />
          </h3>
          <span className="sub">MLB {tr.mlbSeason} · click + Compare to overlay prospect vs MLB arm</span>
        </div>
        <div className="sd-scroll">
          <table className="sd-tbl">
            <thead>
              <tr>
                <th>MLB Pitcher</th>
                <th>Velo (Δ)</th>
                <th>Ride (Δ)</th>
                <th>Run (Δ)</th>
                <th>Slot (Δ)</th>
                <th>MLB Whiff%</th>
                <th>MLB xwOBA</th>
                <th>MLB Runs/100</th>
                <th>Compare</th>
              </tr>
            </thead>
            <tbody>
              {tr.mlbComps.map(c => {
                const inCmp = compareIds.includes(c.id)
                return (
                  <tr key={c.id}>
                    <td>
                      <Link href={pitcherHref(c.id, 'mlb')} className="sd-person">
                        <PlayerPhoto id={c.id} name={c.name} size={32} />
                        <span>
                          <b>{c.name}</b>
                          <small>{c.team}</small>
                        </span>
                      </Link>
                    </td>
                    <td><b>{f1(c.velo)}</b> <span className="sd-num-sm">{signed(c.dVelo, 1)}</span></td>
                    <td><b>{f1(c.ivb)}"</b> <span className="sd-num-sm">{signed(c.dIvb, 1, '"')}</span></td>
                    <td><b>{f1(c.hb)}"</b> <span className="sd-num-sm">{signed(c.dHb, 1, '"')}</span></td>
                    <td>{c.slot != null ? `${Math.round(c.slot)}°` : '–'} <span className="sd-num-sm">{c.dSlot != null ? signed(c.dSlot, 0, '°') : '–'}</span></td>
                    <td>{pct1(c.ownWhiff)}</td>
                    <td>{f3(c.ownXwoba)}</td>
                    <td className={toneCls(c.ownSaved, 0.05)}>{signed(c.ownSaved, 2)}</td>
                    <td>
                      <button type="button" className="sd-cmpbtn" aria-pressed={inCmp} onClick={() => onToggleCompare(c.id)}>
                        {inCmp ? 'Added' : '+ Compare'}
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
  )
}
