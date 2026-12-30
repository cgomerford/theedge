'use client'

// src/components/lab-profile/SequenceBoard.tsx
//
// Sequencing tab (George, 2026-12-24): tap a pitch, a spot and what happened, pitch after pitch. Each time, how real plate
// appearances with that sequence ended and whether that was better for the pitcher or the hitter than the count usually is.

import { useEffect, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import { labJson } from '@/lib/lab-log'
import { pitchColor } from '@/lib/mlb'
import { CSS as LO_CSS } from './LocationBoard'
import { Seg, ShowMath } from './locationUi'
import { MAX_PITCHES, SEQ_RESULTS, SITUATIONS, TYPE_NAMES, countAfter, type Example, type SequenceResult, type Situation, type Step, type Tally } from './seqCodes'

const SCALE = 1.2, STEADY = 100, FEW = 30
const ZONE_BOX: Record<number, [number, number, number, number]> = {
  11: [0, 0, 50, 50], 12: [50, 0, 50, 50], 13: [0, 50, 50, 50], 14: [50, 50, 50, 50],
  1: [20, 20, 20, 20], 2: [40, 20, 20, 20], 3: [60, 20, 20, 20], 4: [20, 40, 20, 20], 5: [40, 40, 20, 20], 6: [60, 40, 20, 20], 7: [20, 60, 20, 20], 8: [40, 60, 20, 20], 9: [60, 60, 20, 20],
}
const ZONE_NAME: Record<number, string> = { 1: 'high left', 2: 'high middle', 3: 'high right', 4: 'middle left', 5: 'middle', 6: 'middle right', 7: 'low left', 8: 'low middle', 9: 'low right', 11: 'outside, up and left', 12: 'outside, up and right', 13: 'outside, down and left', 14: 'outside, down and right' }

const woba = (t: Tally) => (t[1] ? t[2] / t[1] : null)
/** Runs a plate appearance better for the pitcher than usual, pulled toward usual while the sample is small. */
function edgeRuns(t: Tally | undefined, usual: Tally | undefined) {
  const w = t ? woba(t) : null, u = usual ? woba(usual) : null
  if (w == null || u == null || !t) return null
  const r = t[1] / (t[1] + STEADY), steadied = r * w + (1 - r) * u
  return { runs: (u - steadied) / SCALE, raw: (u - w) / SCALE, r, w, u, steadied, n: t[1] }
}
const rate = (t: Tally, i: number) => (t[0] ? (100 * t[i]) / t[0] : 0)
const ENDS: [number, string][] = [[3, 'Strikeout'], [4, 'Walk'], [5, 'Hit'], [6, 'Home run']]

function Meter({ label, tally, usual }: { label: string; tally: Tally; usual?: Tally }) {
  const e = edgeRuns(tally, usual)
  if (!e) return <p className="lo-note">{label}: not enough finished at-bats to compare.</p>
  const at = 50 + Math.max(-50, Math.min(50, (e.runs / 0.15) * 50))
  return (
    <div className="sq-meter">
      <div className="sq-ends"><span>Better for hitter</span><span>Better for pitcher</span></div>
      <div className="sq-track"><em /><i style={{ left: `${at}%`, background: e.runs >= 0 ? C.orange : C.blue }} /></div>
      <p><b>{e.runs >= 0 ? '+' : '−'}{Math.abs(e.runs).toFixed(3)}</b> runs an at-bat for the {e.runs >= 0 ? 'pitcher' : 'hitter'}, against what usually happens here. {label}, {tally[0].toLocaleString('en-US')} at-bats.</p>
    </div>
  )
}

function Ends({ tally, usual }: { tally: Tally; usual?: Tally }) {
  const few = tally[0] < FEW
  return (
    <div className="sq-outs">
      {ENDS.map(([i, name]) => (
        <div key={name}>
          <span>{name}</span>
          <b>{few ? `${tally[i]} of ${tally[0]}` : `${rate(tally, i).toFixed(1)}%`}</b>
          <small>usual {usual ? `${rate(usual, i).toFixed(1)}%` : '—'}</small>
        </div>
      ))}
    </div>
  )
}

function Examples({ list }: { list: Example[] }) {
  return (
    <ul className="sq-list">
      {list.map(x => (
        <li key={`${x.g}-${x.ab}`}>
          <span><b>{x.pitcher}</b> to {x.batter}</span><small>{x.date} · {x.outcome}</small>
          <a href={`/api/mlb/pitch-video?gamePk=${x.g}&ab=${x.ab}&pn=${x.n}`} target="_blank" rel="noreferrer">Video ↗</a>
        </li>
      ))}
    </ul>
  )
}

export default function SequenceBoard({ pitcher, name, throws, arsenal, isPro }: { pitcher: number; name: string; throws: 'L' | 'R'; arsenal: { t: string; name: string }[]; isPro: boolean }) {
  const [steps, setSteps] = useState<Step[]>([])
  const [type, setType] = useState(arsenal[0]?.t ?? '')
  const [zone, setZone] = useState<number | null>(null)
  const [stand, setStand] = useState<'R' | 'L'>('R')
  const [from, setFrom] = useState<2024 | 2026>(2024)
  const [sit, setSit] = useState<Situation>('all')
  const [res, setRes] = useState<{ key: string; data: SequenceResult | null } | null>(null)
  const count = countAfter(steps)
  const key = steps.length ? `seq=${steps.map(s => `${s.t}.${s.z}.${s.r}`).join(',')}&stand=${stand}&throws=${throws}&pitcher=${pitcher}&from=${from}` : ''

  useEffect(() => {
    if (!key) return
    let on = true
    labJson<SequenceResult & { error?: string }>(`/api/lab/sequence?${key}`)
      .then(j => { if (on) setRes({ key, data: j.error ? null : j }) })
      .catch(e => { console.error('[SequenceBoard] failed:', e); if (on) setRes({ key, data: null }) })
    return () => { on = false }
  }, [key])

  const nameOf = (t: string) => arsenal.find(a => a.t === t)?.name ?? TYPE_NAMES[t] ?? t
  const add = (r: number) => { if (zone == null) return; setSteps(s => [...s, { t: type, z: zone, r }]); setZone(null) }
  const done = !!count.end || steps.length >= MAX_PITCHES
  const data = key && res?.key === key ? res.data : undefined
  const exact = data?.exact[sit], similar = data?.similar?.[sit], usual = data?.usual[sit], start = data?.start[sit]
  const lead = exact && (exact.tally[0] >= FEW || !similar) ? exact : similar ?? exact
  const isExact = !!lead && lead === exact
  const mix = lead ? Object.entries(lead.next).sort((a, b) => b[1] - a[1]) : []
  const mixN = mix.reduce((s, [, v]) => s + v, 0)
  const sitName = SITUATIONS.find(s => s[0] === sit)![1]

  const mini = lead && lead.tally[0] ? edgeRuns(lead.tally, usual) : null

  if (!arsenal.length) return <div className="lo lo-empty" style={{ fontFamily: SANS }}><style>{LO_CSS}</style>No stored pitches for {name} yet.</div>
  return (
    <div className="lo sq" style={{ fontFamily: SANS }}>
      <style>{LO_CSS + CSS}</style>
      <section className="lo-card">
        <h2>Call the at-bat: how have at-bats like it ended?</h2>
        <div className="lo-row">
          <Seg label="Batter side" value={stand} options={[['R', 'vs right-handed hitter'], ['L', 'vs left-handed hitter']]} onChange={setStand} />
          <Seg label="Seasons" value={from} options={[[2024, '2024–2026'], [2026, '2026']]} onChange={setFrom} />
        </div>
        <ol className="sq-chips">
          {steps.map((s, i) => { const c = countAfter(steps.slice(0, i)); return <li key={i} style={{ borderTopColor: pitchColor(s.t) }}><small>{c.b}-{c.k}</small><b>{nameOf(s.t)}</b><span>{SEQ_RESULTS[s.r]}, {ZONE_NAME[s.z]}</span></li> })}
          <li className="now"><small>{count.end ? 'Over' : `${count.b}-${count.k}`}</small><b>{count.end || (done ? 'Full' : `Pitch ${steps.length + 1}`)}</b></li>
        </ol>
        <div className="lo-row">
          <button type="button" className="sq-btn" disabled={!steps.length} onClick={() => { setSteps(s => s.slice(0, -1)); setZone(null) }}>Undo</button>
          <button type="button" className="sq-btn" disabled={!steps.length} onClick={() => { setSteps([]); setZone(null) }}>Clear</button>
        </div>
        <div className="sq-cols">
          <div className="sq-pad">
            {!!steps.length && (
              <a className="sq-mini" href="#sq-answer">
                {data === undefined ? 'Counting…' : <><b>{(exact?.tally[0] ?? 0).toLocaleString('en-US')}</b> exact{similar && <> · <b>{similar.tally[0].toLocaleString('en-US')}</b> similar</>}{mini && <> · <b style={{ color: mini.runs >= 0 ? C.orangeText : C.blueText }}>{mini.runs >= 0 ? '+' : '−'}{Math.abs(mini.runs).toFixed(3)}</b> runs, {mini.runs >= 0 ? 'pitcher' : 'hitter'}</>} <span>See all ↓</span></>}
              </a>
            )}
            {done ? <p className="lo-note">The at-bat is over. Undo to try another finish, or Clear.</p> : (
              <>
                <h3>1. Pitch</h3>
                <div className="sq-types">{arsenal.map(a => <button key={a.t} type="button" aria-pressed={type === a.t} onClick={() => setType(a.t)} style={{ borderTopColor: pitchColor(a.t) }}>{a.name}</button>)}</div>
                <h3>2. Where <small>(catcher&apos;s view)</small></h3>
                <div className="sq-zone">
                  {Object.entries(ZONE_BOX).map(([id, [x, y, w, h]]) => <button key={id} type="button" className={Number(id) > 9 ? `out o${id}` : ''} aria-pressed={zone === Number(id)} aria-label={ZONE_NAME[Number(id)]} onClick={() => setZone(Number(id))} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }} />)}
                </div>
                <h3>3. What happened {zone == null && <small>(tap a spot first)</small>}</h3>
                <div className="sq-results">{SEQ_RESULTS.map((r, i) => <button key={r} type="button" disabled={zone == null} onClick={() => add(i)}>{r}</button>)}</div>
              </>
            )}
          </div>
          <div className="sq-answer" id="sq-answer" aria-live="polite">
            {!steps.length ? <p className="lo-note">Tap a pitch, a spot and a result. The league&apos;s matching at-bats appear here after every pitch.</p>
              : data === undefined ? <p className="lo-note">Counting at-bats…</p>
                : data === null ? <p className="lo-note">The at-bats could not be read. Try again.</p>
                  : (
                    <>
                      <div className="sq-nums">
                        <div><b>{(exact?.tally[0] ?? 0).toLocaleString('en-US')}</b><span>at-bats went exactly this way</span><small>{start?.[0] ? `${((100 * (exact?.tally[0] ?? 0)) / start[0]).toFixed((100 * (exact?.tally[0] ?? 0)) / start[0] < 1 ? 3 : 1)}% of ${start[0].toLocaleString('en-US')}` : ''}</small></div>
                        {similar && <div><b>{similar.tally[0].toLocaleString('en-US')}</b><span>similar ones</span><small>same count, same last pitch</small></div>}
                        <div>{isPro ? <><b>{data.mine?.n ?? 0}</b><span>times by {name}</span><small>exactly this way</small></> : <><b>Pro</b><span>has {name} done it?</span><small><a href="/pricing">See Pro</a></small></>}</div>
                      </div>
                      {isPro ? <label className="sq-sit">Situation <select value={sit} onChange={e => setSit(e.target.value as Situation)}>{SITUATIONS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
                        : <p className="lo-note">Runners, innings, weather and hitter types are <a href="/pricing">Pro</a>.</p>}
                      {!lead || !lead.tally[0] ? <p className="lo-note">No at-bats match here.</p> : (
                        <>
                          <p className="sq-from"><b>{isExact ? 'From the exact matches' : 'From the similar at-bats'}</b>{!isExact && exact?.tally[0] ? `, because only ${exact.tally[0]} went exactly this way` : !isExact ? ', because none went exactly this way' : ''}{lead.tally[0] < FEW ? '. Small sample, so counts are shown, not rates' : ''}.</p>
                          <Meter label={sitName} tally={lead.tally} usual={usual} />
                          <Ends tally={lead.tally} usual={usual} />
                          {!count.end && mixN > 0 && (
                            <div className="sq-mix">
                              <h3>What was thrown next</h3>
                              {mix.slice(0, 6).map(([t, v]) => <div key={t}><span>{nameOf(t)}</span><span className="lo-bar"><i style={{ width: `${(100 * v) / mixN}%`, background: pitchColor(t) }} /></span><b>{Math.round((100 * v) / mixN)}%</b><small>{v.toLocaleString('en-US')}</small></div>)}
                            </div>
                          )}
                        </>
                      )}
                      {isPro && data.mine && data.mine.n > 0 && <><h3>{name}, exactly this way</h3><Examples list={data.mine.examples} /></>}
                      {data.examples.length > 0 && <><h3>Latest in the league</h3><Examples list={data.examples} /></>}
                    </>
                  )}
          </div>
        </div>
        <ShowMath>
          <p><b>Exact</b>: the same pitch types, zones and results from the first pitch, against this batter side from {throws === 'R' ? 'right' : 'left'}-handed pitchers. <b>Similar</b>: any at-bat that reached the same count and then got the same last pitch. Under {FEW} exact matches, the numbers come from the similar ones.</p>
          {data && lead && (() => { const e = edgeRuns(lead.tally, usual); return e && <p>Matched wOBA {e.w.toFixed(3)} on {e.n.toLocaleString('en-US')} at-bats; usual {e.u.toFixed(3)}. With R = n / (n + {STEADY}) = {e.r.toFixed(2)}, the steadied figure is {e.steadied.toFixed(3)}. Runs = (usual − steadied) / {SCALE} = {e.runs.toFixed(3)} (unsteadied {e.raw.toFixed(3)}).</p> })()}
          <p><b>Usual</b> is every at-bat that reached this count{count.end ? ' (the count the last pitch was thrown in)' : ''}, same sides, same situation. wOBA uses Statcast&apos;s own weights. Hitter types use each hitter&apos;s whole season (100+ PA): ground-ball, pull and home run are the top third; high OPS is .800 or more.</p>
          <p>This is what happened, not proof the order caused it: who throws a sequence, and to whom, differs.</p>
        </ShowMath>
      </section>
      <p className="lo-foot">Regular seasons {from === 2024 ? '2024–2026' : '2026'}. Source: MLB Statcast pitch data and game conditions.</p>
    </div>
  )
}

const CSS = `
.sq h3{margin:8px 0 0;font-size:13px;font-weight:800}.sq h3 small{font-weight:500;color:${C.mute}}
.sq-chips{list-style:none;margin:0;padding:0;display:flex;gap:6px;overflow-x:auto;scroll-snap-type:x proximity}
.sq-chips li{flex:0 0 132px;scroll-snap-align:start;border:1px solid ${C.line};border-top:4px solid ${C.lineStrong};border-radius:6px;padding:8px;font-size:11px;color:${C.mute}}
.sq-chips b{display:block;font-size:13px;color:${C.ink}}.sq-chips small,.sq-chips span{display:block}.sq-chips li.now{border-style:dashed;border-color:${C.orange}}
.lo .sq-btn{min-height:44px;padding:0 16px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};color:${C.ink};font-weight:700}.lo .sq-btn:disabled{color:${C.faint}}
.sq-cols{display:grid;grid-template-columns:minmax(0,360px) minmax(0,1fr);gap:32px;align-items:start}
.sq-pad{display:flex;flex-direction:column;gap:8px;position:sticky;top:72px}
.sq-types,.sq-results{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.lo .sq-types button,.lo .sq-results button{min-height:48px;padding:6px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};color:${C.ink};font-size:12px;font-weight:700}
.lo .sq-types button{border-top:4px solid}.lo .sq-types button[aria-pressed=true]{background:${C.sand};border-color:${C.ink}}
.lo .sq-results button:disabled{color:${C.faint};background:${C.sand}}
.sq-zone{position:relative;width:100%;max-width:300px;aspect-ratio:1;margin:0 auto}
.lo .sq-zone button{position:absolute;padding:0;border:1px solid ${C.lineStrong};background:${C.card};border-radius:2px;z-index:1}
.lo .sq-zone button.out{background:${C.sand};z-index:0;border:2px solid ${C.card}}
.lo .sq-zone button[aria-pressed=true]{background:${C.orange}}
.sq-mini{display:none}
.sq-answer{scroll-margin-top:80px;display:flex;flex-direction:column;gap:12px;min-width:0}
.sq-nums{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px}
.sq-nums div{background:${C.cream};border-radius:6px;padding:12px}.sq-nums b{display:block;font-size:26px;font-weight:800}.sq-nums span{display:block;font-size:12px;font-weight:700}.sq-nums small{font-size:11px;color:${C.mute}}
.sq-sit{display:flex;gap:8px;align-items:center;font-size:12px;font-weight:700;color:${C.mute}}.sq-sit select{min-height:44px;max-width:100%}
.sq-from{margin:0;font-size:13px;color:${C.body}}
.sq-meter p{margin:8px 0 0;font-size:13px;color:${C.body}}.sq-meter p b{font-size:22px;color:${C.ink}}
.sq-ends{display:flex;justify-content:space-between;font-size:11px;font-weight:700;color:${C.mute};margin-bottom:4px}
.sq-track{position:relative;height:16px;background:linear-gradient(90deg,${C.blueTint} 0 50%,${C.orangeTint} 50% 100%);border-radius:6px}
.sq-track em{position:absolute;left:50%;top:-3px;width:2px;height:22px;background:${C.ink}}
.lo .sq-track i{position:absolute;top:-2px;width:20px;height:20px;margin-left:-10px;border-radius:50%;border:2px solid ${C.card};transition:left .35s ease}
.sq-outs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.sq-outs div{border:1px solid ${C.line};border-radius:6px;padding:8px}.sq-outs span,.sq-outs small{display:block;font-size:11px;color:${C.mute}}.sq-outs b{font-size:18px}
.sq-mix div{display:grid;grid-template-columns:110px minmax(0,1fr) 40px 56px;gap:8px;align-items:center;font-size:12px;min-height:28px}.sq-mix small{color:${C.mute};text-align:right}
.sq .lo-bar{display:block;height:8px;background:${C.sand};border-radius:2px;overflow:hidden}.sq .lo-bar i{display:block;height:8px;width:auto}
.sq-list{list-style:none;margin:0;padding:0}.sq-list li{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13px;border-bottom:1px solid ${C.line};min-height:44px}
.sq-list small{color:${C.mute}}.sq-list a{margin-left:auto;font-size:12px;font-weight:700;min-height:44px;display:flex;align-items:center}
@media(max-width:1099px){.sq-mini{display:block;position:sticky;top:64px;z-index:5;background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px;padding:12px;font-size:13px;color:${C.body};text-decoration:none;min-height:44px}.sq-mini b{color:${C.ink}}.sq-mini span{color:${C.orangeText};font-weight:700;float:right}.sq-cols{grid-template-columns:minmax(0,1fr)}.sq-pad{position:static}.sq-outs{grid-template-columns:repeat(2,minmax(0,1fr))}.sq-types{grid-template-columns:repeat(2,minmax(0,1fr))}}
`
