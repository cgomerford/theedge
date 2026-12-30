'use client'

// src/components/lab-profile/HitterSequenceBoard.tsx
//
// Rebuilt Batting Lab Sequencing tab:
//   1. Opening & Put-Away Plan (Free signed-in): pitch mix fed to him in 0-0, Ahead, Even, Behind, and Two Strikes,
//      with damage (xwOBA), Swing%, Whiff%, and Hard-Hit% by count state.
//   2. Sequence Finder (Pro): build a 2-pitch or 3-pitch sequence (by exact pitch type or pitch family) to see
//      how often pitchers run that tunnel against him, his payoff-pitch results, and real matching at-bats.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { C, SANS } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import type { HitterSetupData, HitterSetupPitch } from '@/lib/lab-profile/hitter-setup'
import ScrollCues from './ScrollCues'

type Tab = 'plan' | 'finder'
type Hand = 'all' | 'R' | 'L'

const SWINGS = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip', 'hit_into_play', 'foul_bunt', 'missed_bunt'])
const WHIFFS = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip'])
const FASTBALLS = new Set(['FF', 'SI', 'FC', 'FA'])
const BREAKING = new Set(['SL', 'ST', 'CU', 'KC', 'SV', 'CS', 'KN'])
const OFFSPEED = new Set(['CH', 'FS', 'FO', 'SC'])

const FAMILY_OPT: [string, string][] = [
  ['ANY', 'Any pitch'],
  ['FAM:FB', 'Any Fastball'],
  ['FAM:BRK', 'Any Breaking'],
  ['FAM:OFF', 'Any Offspeed'],
]

function matchesPitch(t: string, sel: string): boolean {
  if (sel === 'ANY') return true
  if (sel === 'FAM:FB') return FASTBALLS.has(t)
  if (sel === 'FAM:BRK') return BREAKING.has(t)
  if (sel === 'FAM:OFF') return OFFSPEED.has(t)
  return t === sel
}

const f3 = (v: number | null) => (v == null ? '–' : v.toFixed(3).replace(/^0/, ''))
const pc = (v: number | null, d = 0) => (v == null ? '–' : `${(v * 100).toFixed(d)}%`)
const prettyRes = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, m => m.toUpperCase())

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
.hsq{display:grid;gap:16px;font-variant-numeric:tabular-nums;color:${C.ink}}
.hsq-tabs{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid ${C.line}}
.hsq-tabs button{min-height:44px;padding:0 14px;border:0;border-bottom:3px solid transparent;background:none;font:inherit;font-size:13px;font-weight:700;color:${C.mute};cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}
.hsq-tabs button[aria-selected=true]{border-bottom-color:${C.orange};color:${C.orangeText}}
.hsq-tabs small{font-size:10px;font-weight:800;letter-spacing:.06em;color:${C.orangeText}}
.hsq-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px}
.hsq-sel{min-height:44px;border:1px solid ${C.lineStrong};border-radius:6px;padding:0 10px;background:${C.card};font:inherit;font-size:13px;font-weight:700;color:${C.ink}}
.hsq-stack{display:flex;height:26px;border-radius:4px;overflow:hidden;background:${C.sand}}
.hsq-seg{display:flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:800;color:#fff;overflow:hidden;white-space:nowrap}
.hsq-plan-row{display:grid;grid-template-columns:130px minmax(0,1fr) 74px;gap:12px;align-items:center;padding:8px 0;border-bottom:1px solid ${C.line}}
.hsq-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:12px 0 16px}
.hsq-kpi{border:1px solid ${C.line};border-radius:6px;padding:10px 12px;background:${C.cream}}
.hsq-kpi-l{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute}}
.hsq-kpi-v{font-size:21px;font-weight:800;line-height:1.15;margin-top:2px}
.hsq-kpi-s{font-size:11px;color:${C.mute};margin-top:2px}
.hsq-lock{padding:24px 16px;text-align:center;border:1px solid ${C.line};border-radius:6px;background:${C.cream}}
.hsq-lock p{margin:0 auto 14px;max-width:480px;font-size:13.5px;color:${C.body};line-height:1.5}
.hsq-lock a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:6px;background:${C.orange};color:${C.card};font-size:13px;font-weight:800;text-decoration:none}
.hsq-sw{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;vertical-align:middle}
@media(max-width:900px){.hsq-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.hsq-plan-row{grid-template-columns:100px minmax(0,1fr) 56px}}
`

export default function HitterSequenceBoard({
  data,
  name,
  isPro,
}: {
  data: HitterSetupData | null
  name: string
  isPro: boolean
}) {
  const [tab, setTab] = useState<Tab>('plan')
  const [hand, setHand] = useState<Hand>('all')
  const [p1, setP1] = useState<string>('FAM:FB')
  const [p2, setP2] = useState<string>('FAM:BRK')
  const [p3, setP3] = useState<string>('ANY')

  const filtered = useMemo(
    () => (data?.pitches ?? []).filter(p => hand === 'all' || p.pThrows === hand),
    [data, hand],
  )

  const topPitchTypes = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of filtered) counts.set(p.t, (counts.get(p.t) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t)
  }, [filtered])

  const countBuckets = useMemo(() => {
    const defs: { key: string; label: string; test: (p: HitterSetupPitch) => boolean }[] = [
      { key: '0-0', label: 'First pitch (0-0)', test: p => p.b === 0 && p.k === 0 },
      { key: 'ahead', label: 'Hitter ahead', test: p => p.b > p.k },
      { key: 'even', label: 'Even (1-1, 2-2)', test: p => p.b > 0 && p.b === p.k },
      { key: 'behind', label: 'Pitcher ahead', test: p => p.k > p.b && p.k < 2 },
      { key: 'two', label: 'Two strikes', test: p => p.k === 2 },
    ]
    return defs.map(d => {
      const ps = filtered.filter(d.test)
      const n = ps.length
      const fb = ps.filter(p => FASTBALLS.has(p.t)).length
      const brk = ps.filter(p => BREAKING.has(p.t)).length
      const off = ps.filter(p => OFFSPEED.has(p.t)).length
      let sw = 0, wh = 0, xw = 0, den = 0, bbe = 0, hard = 0
      for (const p of ps) {
        if (SWINGS.has(p.desc)) sw++
        if (WHIFFS.has(p.desc)) wh++
        if (p.den > 0 && p.xwoba != null) { xw += p.xwoba; den += p.den }
        if (p.desc === 'hit_into_play' && p.ev != null) { bbe++; if (p.ev >= 95) hard++ }
      }
      return {
        ...d,
        n,
        fbPct: n ? fb / n : 0,
        brkPct: n ? brk / n : 0,
        offPct: n ? off / n : 0,
        swPct: n >= 10 ? sw / n : null,
        whPct: sw >= 10 ? wh / sw : null,
        hardPct: bbe >= 8 ? hard / bbe : null,
        xwoba: den >= 10 ? xw / den : null,
        den,
      }
    })
  }, [filtered])

  const seqMatches = useMemo(() => {
    const byAb = new Map<string, HitterSetupPitch[]>()
    for (const p of filtered) {
      const k = `${p.g}:${p.a}`
      const arr = byAb.get(k)
      if (arr) arr.push(p)
      else byAb.set(k, [p])
    }
    const want3 = p3 !== 'ANY'
    const len = want3 ? 3 : 2
    const hits: { payoff: HitterSetupPitch; seq: HitterSetupPitch[] }[] = []
    for (const ps of byAb.values()) {
      if (ps.length < len) continue
      for (let i = 0; i <= ps.length - len; i++) {
        if (!matchesPitch(ps[i].t, p1)) continue
        if (!matchesPitch(ps[i + 1].t, p2)) continue
        if (want3 && !matchesPitch(ps[i + 2].t, p3)) continue
        const slice = ps.slice(i, i + len)
        hits.push({ payoff: slice[slice.length - 1], seq: slice })
      }
    }
    let sw = 0, wh = 0, xw = 0, den = 0, evSum = 0, evN = 0, ks = 0
    for (const { payoff } of hits) {
      if (SWINGS.has(payoff.desc)) sw++
      if (WHIFFS.has(payoff.desc)) wh++
      if (payoff.den > 0 && payoff.xwoba != null) { xw += payoff.xwoba; den += payoff.den }
      if (payoff.res === 'strikeout' || payoff.res === 'strikeout_double_play') ks++
      if (payoff.desc === 'hit_into_play' && payoff.ev != null) { evSum += payoff.ev; evN++ }
    }
    return {
      total: hits.length,
      swPct: hits.length >= 10 ? sw / hits.length : null,
      whPct: sw >= 8 ? wh / sw : null,
      xwoba: den >= 8 ? xw / den : null,
      den,
      kPct: den >= 8 ? ks / den : null,
      avgEv: evN >= 6 ? evSum / evN : null,
      samples: hits.slice(-25).reverse(),
    }
  }, [filtered, p1, p2, p3])

  if (!data || !data.pitches.length) {
    return (
      <div className="ov-card" style={{ fontFamily: SANS }}>
        <p style={{ margin: 0, fontSize: 14, color: C.mute }}>No pitch sequences stored for {name} yet.</p>
      </div>
    )
  }

  const pName = (t: string) => data.pitchNames[t] ?? pitchLabel(t)
  const pitchOptions: [string, string][] = [...FAMILY_OPT, ...topPitchTypes.map(t => [t, pName(t)] as [string, string])]

  return (
    <div className="hsq" style={{ fontFamily: SANS }}>
      <style>{CSS}</style>
      <ScrollCues />

      <div className="hsq-tabs" role="tablist" aria-label="Sequencing views">
        <button type="button" role="tab" aria-selected={tab === 'plan'} onClick={() => setTab('plan')}>
          Opening &amp; Put-Away Plan
        </button>
        <button type="button" role="tab" aria-selected={tab === 'finder'} onClick={() => setTab('finder')}>
          Sequence Finder <small>PRO</small>
        </button>
      </div>

      {tab === 'plan' && (
        <>
          <section className="ov-card">
            <div className="hsq-bar">
              <div>
                <h3 className="ov-h" style={{ margin: 0 }}>How pitchers attack him across counts ({data.season})</h3>
                <p style={{ margin: '3px 0 0', fontSize: 12, color: C.mute }}>
                  Pitch family mix (Fastballs vs Breaking vs Offspeed) from first pitch to two strikes.
                </p>
              </div>
              <Seg label="Pitcher hand" value={hand} set={setHand} options={[['all', 'All'], ['R', 'vs RHP'], ['L', 'vs LHP']]} />
            </div>

            {countBuckets.map(b => (
              <div key={b.key} className="hsq-plan-row">
                <strong style={{ fontSize: 13 }}>{b.label}</strong>
                <div className="hsq-stack" title={`FB ${pc(b.fbPct)} | BRK ${pc(b.brkPct)} | OFF ${pc(b.offPct)}`}>
                  <div className="hsq-seg" style={{ width: `${b.fbPct * 100}%`, background: '#D9534F' }}>
                    {b.fbPct >= 0.14 ? `FB ${pc(b.fbPct)}` : ''}
                  </div>
                  <div className="hsq-seg" style={{ width: `${b.brkPct * 100}%`, background: '#2F6DB5' }}>
                    {b.brkPct >= 0.14 ? `BRK ${pc(b.brkPct)}` : ''}
                  </div>
                  <div className="hsq-seg" style={{ width: `${b.offPct * 100}%`, background: '#1D9E75' }}>
                    {b.offPct >= 0.12 ? `OFF ${pc(b.offPct)}` : ''}
                  </div>
                </div>
                <span style={{ textAlign: 'right', fontSize: 12, color: C.mute }}>{b.n.toLocaleString()} p</span>
              </div>
            ))}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 11.5, color: C.body, marginTop: 10, fontWeight: 600 }}>
              <span><span className="hsq-sw" style={{ background: '#D9534F' }} />Fastballs (FF, SI, FC)</span>
              <span><span className="hsq-sw" style={{ background: '#2F6DB5' }} />Breaking (SL, ST, CU)</span>
              <span><span className="hsq-sw" style={{ background: '#1D9E75' }} />Offspeed (CH, FS)</span>
            </div>
          </section>

          <section className="ov-card">
            <h3 className="ov-h" style={{ marginTop: 0 }}>Damage &amp; swing decisions by count state</h3>
            <div className="ov-scroll">
              <table className="ov-tbl">
                <thead>
                  <tr>
                    <th>Count state</th>
                    <th>Pitches</th>
                    <th>FB%</th>
                    <th>BRK%</th>
                    <th>OFF%</th>
                    <th>Swing%</th>
                    <th>Whiff%</th>
                    <th>Hard-Hit%</th>
                    <th>xwOBA</th>
                  </tr>
                </thead>
                <tbody>
                  {countBuckets.map(b => (
                    <tr key={b.key}>
                      <th>{b.label}</th>
                      <td>{b.n.toLocaleString()}</td>
                      <td>{pc(b.fbPct, 0)}</td>
                      <td>{pc(b.brkPct, 0)}</td>
                      <td>{pc(b.offPct, 0)}</td>
                      <td>{pc(b.swPct, 1)}</td>
                      <td>{pc(b.whPct, 1)}</td>
                      <td>{pc(b.hardPct, 1)}</td>
                      <td>{f3(b.xwoba)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === 'finder' && (
        <section className="ov-card">
          {!isPro ? (
            <div className="hsq-lock">
              <p>Unlock Pro to query any 2-pitch or 3-pitch tunnel thrown against {name} and see his exact payoff-pitch xwOBA, Whiff%, and real matching plate appearances.</p>
              <Link href="/pricing">See Pro</Link>
            </div>
          ) : (
            <>
              <div className="hsq-bar">
                <Seg label="Pitcher hand" value={hand} set={setHand} options={[['all', 'All'], ['R', 'vs RHP'], ['L', 'vs LHP']]} />
                <select aria-label="Pitch 1" className="hsq-sel" value={p1} onChange={e => setP1(e.target.value)}>
                  {pitchOptions.map(([k, l]) => <option key={k} value={k}>1: {l}</option>)}
                </select>
                <span style={{ color: C.mute, fontWeight: 700 }}>-&gt;</span>
                <select aria-label="Pitch 2" className="hsq-sel" value={p2} onChange={e => setP2(e.target.value)}>
                  {pitchOptions.map(([k, l]) => <option key={k} value={k}>2: {l}</option>)}
                </select>
                <span style={{ color: C.mute, fontWeight: 700 }}>-&gt;</span>
                <select aria-label="Optional Pitch 3" className="hsq-sel" value={p3} onChange={e => setP3(e.target.value)}>
                  {pitchOptions.map(([k, l]) => <option key={k} value={k}>3: {l}</option>)}
                </select>
              </div>

              <div className="hsq-kpis">
                <div className="hsq-kpi">
                  <div className="hsq-kpi-l">Matches</div>
                  <div className="hsq-kpi-v">{seqMatches.total}</div>
                  <div className="hsq-kpi-s">{seqMatches.den} PA ended here</div>
                </div>
                <div className="hsq-kpi">
                  <div className="hsq-kpi-l">Payoff xwOBA</div>
                  <div className="hsq-kpi-v">{f3(seqMatches.xwoba)}</div>
                  <div className="hsq-kpi-s">Min 8 PA ended</div>
                </div>
                <div className="hsq-kpi">
                  <div className="hsq-kpi-l">Payoff Swing%</div>
                  <div className="hsq-kpi-v">{pc(seqMatches.swPct, 1)}</div>
                  <div className="hsq-kpi-s">Min 10 sequences</div>
                </div>
                <div className="hsq-kpi">
                  <div className="hsq-kpi-l">Payoff Whiff%</div>
                  <div className="hsq-kpi-v">{pc(seqMatches.whPct, 1)}</div>
                  <div className="hsq-kpi-s">Min 8 swings</div>
                </div>
                <div className="hsq-kpi">
                  <div className="hsq-kpi-l">Avg Exit Velo</div>
                  <div className="hsq-kpi-v">{seqMatches.avgEv != null ? `${seqMatches.avgEv.toFixed(1)}` : '–'}</div>
                  <div className="hsq-kpi-s">Min 6 BIP</div>
                </div>
              </div>

              {seqMatches.samples.length > 0 ? (
                <div className="ov-scroll">
                  <table className="ov-tbl">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Pitcher</th>
                        <th>Sequence</th>
                        <th>Payoff count</th>
                        <th>Outcome</th>
                        <th>EV</th>
                      </tr>
                    </thead>
                    <tbody>
                      {seqMatches.samples.map((m, idx) => (
                        <tr key={`${m.payoff.g}-${m.payoff.a}-${m.payoff.n}-${idx}`}>
                          <th>{m.payoff.d}</th>
                          <td>{m.payoff.pName} ({m.payoff.pThrows}HP)</td>
                          <td>
                            {m.seq.map((s, i) => (
                              <span key={s.n}>
                                {i > 0 ? ' -> ' : ''}
                                <span className="hsq-sw" style={{ background: pitchColor(s.t) }} />
                                {s.t}
                              </span>
                            ))}
                          </td>
                          <td>{m.payoff.b}-{m.payoff.k}</td>
                          <td>{prettyRes(m.payoff.res)}</td>
                          <td>{m.payoff.ev != null ? `${m.payoff.ev.toFixed(1)}` : '–'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: C.mute }}>No plate appearances matched that exact sequence in {data.season}.</p>
              )}
            </>
          )}
        </section>
      )}

      <p style={{ margin: 0, fontSize: 11, color: C.faint, lineHeight: 1.5 }}>
        {data.season} MLB regular season through {data.through}. Source: Statcast pitch-by-pitch tracking.
      </p>
    </div>
  )
}
