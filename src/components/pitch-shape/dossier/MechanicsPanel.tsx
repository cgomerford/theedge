'use client'
// src/components/pitch-shape/dossier/MechanicsPanel.tsx
//
// 1-pitch mechanics & sub-data:
//   - Arsenal movement vs expected (IVB & HB vs arm angle + velo model)
//   - Gap decomposition (Velo/Slot, Aim, Scatter, Usage/Count, Platoon, Unexplained)
//   - Velocity & Arm-Angle bands at this shape (BandDots)
//   - Contact quality vs league (DivergeRows) & Plate Location (LocGrid)
//   - Count shift (Behind -> 2 Strikes), Usage by Count, Release Height vs Ride link

import { C } from '@/components/team/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import BandDots, { bandDomain } from '@/components/pitch-shape/dash/BandDots'
import DivergeRows, { relOf, type DivRow } from '@/components/pitch-shape/dash/DivergeRows'
import LocGrid from '@/components/pitch-shape/dash/LocGrid'
import type { ShapeDossierData } from '@/lib/pitch-shape/dossier'
import { f1, f2, f3, int0, pct0, pct1, signed } from './fmt'

const GAP_PART_LABELS: { key: keyof NonNullable<ShapeDossierData['gapParts']>; label: string }[] = [
  { key: 'veloSlot', label: 'Velo + Arm Slot' },
  { key: 'aim', label: 'Plate Location' },
  { key: 'scatter', label: 'Command Scatter' },
  { key: 'usageCount', label: 'Count / Usage' },
  { key: 'platoon', label: 'Platoon Mix' },
  { key: 'unexplained', label: 'Residual' },
]

export default function MechanicsPanel({ data }: { data: ShapeDossierData }) {
  const dom = bandDomain(data.veloBands, data.slotBands)
  const contactRows: DivRow[] = data.contact.map(r => ({
    key: r.key,
    label: ({ csw: 'CSW%', gb: 'Ground Ball%', hh: 'Hard-Hit%', xw: 'xwOBAcon' } as Record<string, string>)[r.key] ?? r.label,
    text: r.shape == null ? '–' : r.unit === 'pct' ? pct1(r.shape) : f3(r.shape),
    league: r.league == null ? '–' : r.unit === 'pct' ? pct1(r.league) : f3(r.league),
    rel: relOf(r.shape, r.league, r.lowerBetter),
    n: `${int0(r.n)} ${r.key === 'csw' ? 'pitches' : 'BIP'}`,
    thin: r.key !== 'csw' && r.n < 100,
    gate: r.key === 'csw' ? '<300 pitches' : '<40 BIP',
  }))

  const activeParts = data.gapParts
    ? GAP_PART_LABELS.map(p => ({ ...p, val: data.gapParts?.[p.key] ?? null })).filter(p => p.val != null)
    : []
  const maxPart = activeParts.length ? Math.max(0.5, ...activeParts.map(p => Math.abs(p.val as number))) : 1

  return (
    <div className="sd-stack">
      {/* 1. Expected Movement + Gap Decomposition */}
      <div className="sd-grid2 eq">
        <section className="sd-card flush">
          <div className="sd-ch pad">
            <h3>Movement vs Arm-Angle Expected</h3>
            <span className="sub">Inches above/below slot + velo model</span>
          </div>
          {data.expectedMove.length > 0 ? (
            <div className="sd-scroll">
              <table className="sd-tbl">
                <thead>
                  <tr>
                    <th>Pitch</th>
                    <th>n</th>
                    <th>Ride vs Exp</th>
                    <th>Run vs Exp</th>
                  </tr>
                </thead>
                <tbody>
                  {data.expectedMove.map(p => (
                    <tr key={p.type} className={p.pitches < 100 ? 'thin' : undefined}>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <i className="sd-swatch" style={{ background: pitchColor(p.type) }} />
                          <b>{p.name}</b>
                        </span>
                      </td>
                      <td>{int0(p.pitches)}</td>
                      <td className={(p.ivbVsExp ?? 0) >= 0 ? 'sd-pos' : 'sd-neg'}>{signed(p.ivbVsExp, 1, '"')}</td>
                      <td className={(p.hbVsExp ?? 0) >= 0 ? 'sd-pos' : 'sd-neg'}>{signed(p.hbVsExp, 1, '"')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: 16, fontSize: 12.5, color: C.mute }}>MLB expected-movement fit unavailable for this level.</div>
          )}
        </section>

        <section className="sd-card flush">
          <div className="sd-ch pad">
            <h3>Shape Gap Decomposition · {data.typeName}</h3>
            <span className="sub">Runs saved / 100 vs ±1" ride &amp; run group</span>
          </div>
          {activeParts.length > 0 ? (
            <div className="sd-scroll">
              <table className="sd-tbl">
                <thead>
                  <tr>
                    <th>Factor</th>
                    <th>Contribution</th>
                    <th>Runs/100</th>
                  </tr>
                </thead>
                <tbody>
                  {activeParts.map(p => {
                    const v = p.val as number
                    const pctW = Math.min(50, (Math.abs(v) / maxPart) * 50)
                    return (
                      <tr key={p.key}>
                        <td><b>{p.label}</b></td>
                        <td>
                          <div className="sd-barwrap">
                            <span className="sd-bartrk">
                              <span className="mid" />
                              <span
                                className="fill"
                                style={{
                                  left: v >= 0 ? '50%' : `${50 - pctW}%`,
                                  width: `${pctW}%`,
                                  background: v >= 0 ? C.orange : C.blue,
                                }}
                              />
                            </span>
                          </div>
                        </td>
                        <td className={v >= 0 ? 'sd-pos' : 'sd-neg'}>{signed(v, 2)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: 16, fontSize: 12.5, color: C.mute }}>Gap decomposition requires MLB fit sample (≥274 pitches).</div>
          )}
        </section>
      </div>

      {/* 2. Velocity & Arm-Angle Bands at This Shape */}
      <div className="sd-grid2 eq">
        <section className="sd-card">
          <div className="sd-ch">
            <h3>Velocity at This Shape</h3>
            <span className="sub">2 mph bands · Whiff% vs league at speed</span>
          </div>
          {data.veloBands.length > 0 && dom ? (
            <BandDots
              bands={data.veloBands}
              unit="mph"
              mark={data.veloMark}
              markLabel="his"
              domain={dom}
              overall={data.shapeWhiff}
              ariaLabel="Whiff rate by velocity band at this shape"
            />
          ) : (
            <div style={{ fontSize: 12.5, color: C.mute }}>Under 40 swings per velocity band.</div>
          )}
        </section>

        <section className="sd-card">
          <div className="sd-ch">
            <h3>Arm Angle at This Shape</h3>
            <span className="sub">10° slot bands · Whiff% vs league at slot</span>
          </div>
          {data.slotBands.length > 0 && dom ? (
            <BandDots
              bands={data.slotBands}
              unit="slot"
              mark={data.slotMark}
              markLabel="his"
              domain={dom}
              overall={data.shapeWhiff}
              ariaLabel="Whiff rate by arm angle band at this shape"
            />
          ) : (
            <div style={{ fontSize: 12.5, color: C.mute }}>Arm-angle bands unavailable at this level.</div>
          )}
        </section>
      </div>

      {/* 3. Contact Profile + Plate Location */}
      <div className="sd-grid2 eq">
        <section className="sd-card">
          <div className="sd-ch">
            <h3>Contact Profile at This Shape</h3>
            <span className="sub">Shape vs league {data.typeName}</span>
          </div>
          {contactRows.length > 0 ? (
            <DivergeRows rows={contactRows} ariaLabel="Contact profile versus league" />
          ) : (
            <div style={{ fontSize: 12.5, color: C.mute }}>No contact bins at this shape.</div>
          )}
        </section>

        <section className="sd-card">
          <div className="sd-ch">
            <h3>Plate Location · Shape Pool</h3>
            <span className="sub">{data.loc ? `Zone ${pct0(data.loc.inZone)} · n=${int0(data.loc.n)}` : 'MLB only'}</span>
          </div>
          {data.loc ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,220px) minmax(0,1fr)', gap: 16, alignItems: 'center' }}>
              <LocGrid hideLine grid={data.loc.grid} max={data.loc.max} zones={data.loc} n={data.loc.n} label="Plate location density, batter view" />
              <table className="sd-tbl">
                <thead>
                  <tr>
                    <th>Region</th>
                    <th>Share</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['In Zone', data.loc.inZone],
                    ['Upper Half', data.loc.upper],
                    ['Lower Half', data.loc.lower],
                    ['Above Zone', data.loc.above],
                    ['Below Zone', data.loc.below],
                    ['Inside', data.loc.inside],
                    ['Away', data.loc.away],
                  ].map(([lbl, val]) => (
                    <tr key={lbl as string}>
                      <td><b>{lbl as string}</b></td>
                      <td>{pct1(val as number)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: C.mute }}>Plate location grid stored for MLB pitches (≥60 tracked).</div>
          )}
        </section>
      </div>

      {/* 4. Count Mechanics + Release Link (MLB pitch_events) */}
      {(data.v2.useByCount || data.v2.countShift || data.v2.relBreak) && (
        <div className="sd-grid3">
          {data.v2.useByCount && (
            <section className="sd-card flush">
              <div className="sd-ch pad">
                <h3>Usage by Count · {data.typeName}</h3>
                <span className="sub">Share of all pitches</span>
              </div>
              <table className="sd-tbl">
                <thead>
                  <tr>
                    <th>Count State</th>
                    <th>Usage</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['Behind (2+B)', data.v2.useByCount.behind],
                    ['Even', data.v2.useByCount.even],
                    ['Ahead', data.v2.useByCount.ahead],
                    ['Two Strikes', data.v2.useByCount.two],
                  ].map(([lbl, v]) => (
                    <tr key={lbl as string}>
                      <td><b>{lbl as string}</b></td>
                      <td><b>{v as number}%</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {data.v2.countShift && (
            <section className="sd-card flush">
              <div className="sd-ch pad">
                <h3>Count Shift (Behind → 2K)</h3>
                <span className="sub">n={data.v2.countShift.nBehind} / {data.v2.countShift.nTwo}</span>
              </div>
              <table className="sd-tbl">
                <thead>
                  <tr>
                    <th>Axis</th>
                    <th>Shift</th>
                    <th>±95% CI</th>
                  </tr>
                </thead>
                <tbody>
                  {data.v2.countShift.rows.map(r => (
                    <tr key={r.label}>
                      <td><b>{r.label}</b></td>
                      <td className={Math.abs(r.d) > r.ci ? (r.d >= 0 ? 'sd-pos' : 'sd-neg') : 'sd-neu'}>{signed(r.d, 1)}</td>
                      <td>±{f1(r.ci)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {data.v2.relBreak && (
            <section className="sd-card flush">
              <div className="sd-ch pad">
                <h3>Release Z vs Ride (IVB)</h3>
                <span className="sub">n={int0(data.v2.relBreak.n)}</span>
              </div>
              <table className="sd-tbl">
                <thead>
                  <tr>
                    <th>Stat</th>
                    <th>Figure</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><b>Correlation (r)</b></td>
                    <td><b>{f2(data.v2.relBreak.r)}</b></td>
                  </tr>
                  <tr>
                    <td><b>95% CI</b></td>
                    <td>{f2(data.v2.relBreak.lo)} to {f2(data.v2.relBreak.hi)}</td>
                  </tr>
                  <tr>
                    <td><b>Slope (in / ft)</b></td>
                    <td>{signed(data.v2.relBreak.slope, 1)}"</td>
                  </tr>
                </tbody>
              </table>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
