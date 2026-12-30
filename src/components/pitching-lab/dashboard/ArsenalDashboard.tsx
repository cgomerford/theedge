'use client'

// src/components/pitching-lab/dashboard/ArsenalDashboard.tsx
//
// The Pitching Lab Arsenal tab as a dashboard, in the Overview's frame (George, 2026-12-08: "same dashboard frame"; mockup waived:
// "do that whilst i scope out the 3d model"). One pitch picker at the top; every panel follows the picked pitch.
//   Panels: location heatmaps (where, whiff%, AVG, wOBA, xwOBA) · release point (catcher's view figure) · pitch flight (2D now; the 3D view
//   replaces it once George picks the model) · selection over the season · selection by situation · selection against each club.
//   Right column: the 9:16 Arsenal story (Pro), the panel list, tips, and links back to the Overview.
// Data: his season pitch log through the shared labJson cache (the Overview already loaded it, so this tab usually opens without a fetch).
// Runners, inning, times through the order and the opponent are game fields the API sends only to Pro (server gate in /api/mlb/pitch-log);
// without them those rows show a locked card with no numbers.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { C } from '@/components/team/ui'
import { ChartTips } from '@/components/league-landscape/interactive'
import { labJson } from '@/lib/lab-log'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { summarizeLog, THIN_PITCHES, type LogSummary } from '@/lib/pitching-lab/dashboard'
import { gameMix, hasGameFields, HEAT, locationGrid, thermalField, opponentMix, realPitches, releaseSpots, rollingMix, situationMix, type HeatMetric } from '@/lib/pitching-lab/arsenal'
import type { PitcherPitchLog, RawPitch } from '@/lib/pitcher-pitch-log'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import { FlightPlayer, SpeedToggle, buildPaths } from '@/components/pitching-lab/PitchFlight'
import { HeatKey, HeatMap, MixBar, ReleaseFigure, ThermalKey, ThermalMap } from './ArsenalCharts'
import { DASH_CSS } from './dashStyles'
import PitchTrackingTable from './PitchTrackingTable'
import type { StorySubject } from './StoryExport'

type PanelId = 'tracking' | 'heat' | 'release' | 'flight' | 'season' | 'situation' | 'teams'
const PANELS: { id: PanelId; title: string; q: string; wide?: boolean }[] = [
  { id: 'tracking', title: 'Pitch tracking', q: 'what has each pitch done, season by season: how much, how hard, and what happened on it?', wide: true },
  { id: 'heat', title: 'Where it goes, and what happens there', q: 'where does he throw it, and where does it miss bats or get hit?', wide: true },
  { id: 'release', title: 'Release point', q: 'where does each pitch leave his hand, and do they all look the same out of it?' },
  { id: 'flight', title: '3D spin, axis and flight', q: 'how does this pitch spin out of his hand, and what does the hitter see on the way in?' },
  { id: 'season', title: 'Selection through the season', q: 'has he leaned on this pitch more or less as the season went on?', wide: true },
  { id: 'situation', title: 'Selection by situation', q: 'when does he go to it: the count, the hitter’s side, runners, the time through the order?' },
  { id: 'teams', title: 'Selection against each club', q: 'does he change his mix against certain lineups?' },
]
const ALL_IDS = PANELS.map(p => p.id)
const STORE = 'x9-arsenal-dash-v1'
type Settings = { order: PanelId[]; on: Record<PanelId, boolean>; tips: boolean }
const DEFAULTS: Settings = { order: ALL_IDS, on: Object.fromEntries(ALL_IDS.map(id => [id, true])) as Record<PanelId, boolean>, tips: true }
const METRICS: HeatMetric[] = ['loc', 'whiff', 'avg', 'woba', 'xwoba']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pct = (x: number | null | undefined, d = 0) => (x == null ? '–' : `${(x * 100).toFixed(d)}%`)
const f3 = (x: number | null | undefined) => (x == null ? '–' : x.toFixed(3).replace(/^0/, ''))
const sgn = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x).toFixed(0)}`

const ArsenalStoryExport = dynamic(() => import('./ArsenalStoryExport'), { ssr: false, loading: () => <p className="pd-tip">Loading export…</p> })
const PitchSpin3D = dynamic(() => import('./PitchSpin3D'), { ssr: false, loading: () => <div className="pd-empty">Loading 3D baseball…</div> })

export default function ArsenalDashboard({ playerId, season, base, subject }: { playerId: number; season: number; base: string; subject: StorySubject }) {
  const [s, setS] = useState<Settings>(DEFAULTS)
  const [sel, setSel] = useState<string | null>(null)
  const [picked, setPicked] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [isPro, setIsPro] = useState<boolean | null>(null)
  const [log, setLog] = useState<PitcherPitchLog | null | 'error'>(null)

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (v && Array.isArray(v.order)) {
        const known = (v.order as string[]).filter((id): id is PanelId => ALL_IDS.includes(id as PanelId))
        const added = ALL_IDS.filter(id => !known.includes(id))
        setS({ ...DEFAULTS, ...v, order: [...added, ...known], on: { ...DEFAULTS.on, ...v.on } })   // eslint-disable-line react-hooks/set-state-in-effect -- device settings are read after mount so the server HTML and first render match
      }
    } catch { /* ignore */ }
  }, [])
  const update = (next: Settings) => { setS(next); try { localStorage.setItem(STORE, JSON.stringify(next)) } catch { /* ignore */ } }

  useEffect(() => {
    let off = false
    labJson<{ isPro?: boolean }>('/api/me/pro-status').then(j => { if (!off) setIsPro(j?.isPro === true) }).catch(() => { if (!off) setIsPro(false) })
    labJson<PitcherPitchLog & { error?: string }>(`/api/mlb/pitch-log?playerId=${playerId}&season=${season}`)
      .then(j => { if (!off) setLog(j && !j.error && j.pitches?.length ? j : 'error') }).catch(() => { if (!off) setLog('error') })
    return () => { off = true }
  }, [playerId, season])

  const raw = useMemo(() => (log && log !== 'error' ? realPitches(log.pitches) : []), [log])
  const L: LogSummary | null = useMemo(() => (log && log !== 'error' ? summarizeLog(log) : null), [log])
  const axisByCode = useMemo(() => {
    const by = new Map<string, number[]>()
    for (const p of raw) {
      if (p.spinAxis == null || !Number.isFinite(p.spinAxis)) continue
      ;(by.get(p.pitchType) ?? by.set(p.pitchType, []).get(p.pitchType)!).push(p.spinAxis)
    }
    const out: Record<string, number | null> = {}
    for (const [k, arr] of by) out[k] = circularMeanDeg(arr)
    return out
  }, [raw])
  // Until the reader picks, follow his most-thrown pitch (heatmaps need one pitch to be readable).
  const cur = picked ? sel : sel ?? L?.types[0]?.code ?? null
  const ps = useMemo(() => (cur ? raw.filter(p => p.pitchType === cur) : raw), [raw, cur])
  const order = L?.types.map(t => t.code) ?? []
  const T = L?.types.find(t => t.code === cur) ?? null
  const pick = (c: string | null) => { setPicked(true); setSel(c) }

  const visible = s.order.filter(id => s.on[id])
  // Two half panels a row; a half panel left without a partner takes the full row.
  const laid = (() => {
    const out: { id: PanelId; wide: boolean }[] = []; let run: PanelId[] = []
    const flush = () => { run.forEach((id, i) => out.push({ id, wide: run.length % 2 === 1 && i === run.length - 1 })); run = [] }
    for (const id of visible) { if (PANELS.find(p => p.id === id)!.wide) { flush(); out.push({ id, wide: true }) } else run.push(id) }
    flush(); return out
  })()
  const move = (id: PanelId, d: -1 | 1) => { const o = [...s.order]; const i = o.indexOf(id), j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; update({ ...s, order: o }) }

  return (
    <div className={`pd${s.tips ? '' : ' notips'}`}>
      <style>{DASH_CSS + ARS_CSS}</style>
      <SpinBallStyles />
      <ChartTips>
        <div className="pd-desk">
          <div className="pd-main">
            {log === null ? <div className="pd-empty">Loading his {season} pitches…</div>
              : log === 'error' || !L ? <div className="pd-empty">No pitch-tracking log for {season}, so the Arsenal panels are empty.</div>
              : <>
                <section className="pd-card">
                  <h2>His arsenal</h2>
                  <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> what does he throw? Choose a pitch and every panel below follows it.</p>
                  <div className="ad-pick" role="tablist" aria-label="Choose a pitch">
                    <button role="tab" aria-selected={cur === null} className="ad-pbtn" onClick={() => pick(null)}>
                      <span className="ad-all" aria-hidden />
                      <span className="nm">All pitches<span className="u">{L.pitches.toLocaleString()} thrown</span></span>
                    </button>
                    {L.types.map(t => (
                      <button key={t.code} role="tab" aria-selected={cur === t.code} className={`ad-pbtn${t.n < THIN_PITCHES ? ' thin' : ''}`} onClick={() => pick(t.code)}>
                        <SpinBall code={t.code} spin={{ rpm: t.spin, ivb: t.ivb, hb: t.hb, spinAxis: axisByCode[t.code] ?? null }} size={32} />
                        <span className="nm">{t.name}<span className="u">{pct(t.usage)} · {t.velo ?? '–'} mph{t.n < THIN_PITCHES ? ` · n ${t.n}` : ''}</span></span>
                      </button>
                    ))}
                  </div>
                  {T ? (
                    <div className="ad-tiles">
                      {[['Thrown', `${T.n}`, `${pct(T.usage, 1)} of his pitches`], ['Speed', `${T.velo ?? '–'}`, 'mph'], ['Rise', T.ivb == null ? '–' : `${T.ivb > 0 ? '+' : ''}${T.ivb.toFixed(1)}`, 'in, induced'],
                        ['Sweep', T.hb == null ? '–' : `${T.hb > 0 ? '+' : ''}${T.hb.toFixed(1)}`, 'in, + = arm side'], ['Spin', T.spin == null ? '–' : Math.round(T.spin).toLocaleString(), 'rpm'],
                        ['Whiff%', pct(T.whiff, 1), `${T.swings} swings`], ['CSW%', pct(T.csw, 1), 'called + whiffs'], ['xwOBA', f3(T.xwoba), `${T.pa} PA ended on it`]].map(([l, v, u]) => (
                        <div key={l} className="pd-kpi"><div className="l">{l}</div><div className="v">{v}</div><div className="s">{u}</div></div>
                      ))}
                    </div>
                  ) : <p className="pd-tip">Every pitch together. Choose one above to see its own numbers and panels.</p>}
                  {T && T.n < THIN_PITCHES && <p className="pd-tip" style={{ color: C.badText }}>Only {T.n} thrown: read every number for this pitch with care.</p>}
                </section>

                <div className="pd-cards">
                  {laid.map(({ id, wide }) => {
                    const meta = PANELS.find(p => p.id === id)!
                    return (
                      <section key={id} className={`pd-card${wide ? ' pd-wide' : ''}`}>
                        <h2>{meta.title}</h2>
                        <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> {meta.q}</p>
                        {id === 'tracking' && <PitchTrackingTable playerId={playerId} sel={cur} />}
                        {id === 'heat' && <HeatPanel ps={ps} name={T?.name ?? 'all his pitches'} />}
                        {id === 'release' && <ReleasePanel raw={raw} L={L} sel={cur} onPick={pick} />}
                        {id === 'flight' && <FlightPanel log={log} raw={raw} L={L} sel={cur} />}
                        {id === 'season' && <SeasonPanel raw={raw} order={order} sel={cur} L={L} />}
                        {id === 'situation' && <SituationPanel raw={raw} order={order} sel={cur} L={L} isPro={isPro} />}
                        {id === 'teams' && <TeamsPanel raw={raw} order={order} sel={cur} L={L} isPro={isPro} />}
                      </section>
                    )
                  })}
                  {visible.length === 0 && <div className="pd-empty pd-wide">Every panel is hidden. Turn some on under “Panels”.</div>}
                </div>
              </>}
          </div>

          <div className="pd-side">
            <div className="pd-card pd-story">
              <h3>Share his arsenal</h3>
              {isPro === null ? <p className="pd-tip" style={{ margin: 0 }}>Checking your membership…</p>
                : isPro && L && log && log !== 'error' ? <><p className="pd-tip" style={{ margin: '0 0 8px' }}>His whole arsenal as a 1080 × 1920 picture for Instagram or TikTok stories.</p>
                  <ArsenalStoryExport isPro={isPro} L={L} raw={raw} season={season} subject={subject} /></>
                : isPro ? <p className="pd-tip" style={{ margin: 0 }}>The story picture needs his pitch log.</p>
                : <><p className="pd-tip" style={{ margin: 0 }}>Pro members can save his arsenal as a 9:16 story picture: every pitch, release point and where he throws his top pitches.</p><Link className="pd-link" href="/pricing">See Pro →</Link></>}
            </div>
            <aside id="ad-rail" className={`pd-rail${sheet ? ' open' : ''}`} aria-label="Panel settings">
              <div className="pd-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h3 style={{ margin: 0 }}>Panels</h3><button className="pd-link" onClick={() => update(DEFAULTS)}>Reset</button></div>
                <p className="pd-tip" style={{ margin: '0 0 8px' }}>Tick to show, arrows to reorder. The pitch picker stays on top.</p>
                <ul className="pd-plist">
                  {s.order.map((id, i) => {
                    const t = PANELS.find(p => p.id === id)!.title
                    return (
                      <li key={id}>
                        <label><input type="checkbox" checked={s.on[id]} onChange={e => update({ ...s, on: { ...s.on, [id]: e.target.checked } })} /> {t}</label>
                        <button className="pd-mv" aria-label={`Move ${t} up`} disabled={i === 0} onClick={() => move(id, -1)}>↑</button>
                        <button className="pd-mv" aria-label={`Move ${t} down`} disabled={i === s.order.length - 1} onClick={() => move(id, 1)}>↓</button>
                      </li>
                    )
                  })}
                </ul>
              </div>
              <div className="pd-card">
                <label className="pd-switch">Show tips <input type="checkbox" checked={s.tips} onChange={e => update({ ...s, tips: e.target.checked })} /></label>
                <h3 style={{ marginTop: 8 }}>How to use</h3>
                <ul className="pd-tip" style={{ paddingLeft: 16, margin: 0 }}>
                  <li>Choose a pitch at the top; every panel follows it.</li>
                  <li>Every cell and row shows its sample. Grey means thin: read it with care.</li>
                  <li>Hover or tap a cell, dot or row for its numbers.</li>
                </ul>
              </div>
            </aside>
            <div className="pd-more">
              <div className="pd-card">
                <h3>Shape and grades</h3>
                <p className="pd-tip" style={{ margin: 0 }}>His movement plot, the pitch table and how each pitch compares with the league are on the Overview.</p>
                <Link className="pd-link" href={base}>Open the Overview →</Link>
              </div>
            </div>
          </div>
        </div>
      </ChartTips>
      <button className="pd-sheetbtn" aria-controls="ad-rail" aria-expanded={sheet} onClick={() => setSheet(o => !o)}>{sheet ? 'Close panels' : 'Panels'}</button>
    </div>
  )
}

export const ARS_CSS = `
  .ad-pick{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding-bottom:4px;margin-bottom:12px}
  .ad-pick::-webkit-scrollbar{display:none}
  .ad-pbtn{all:unset;box-sizing:border-box;cursor:pointer;scroll-snap-align:start;flex-shrink:0;display:flex;align-items:center;gap:8px;min-height:48px;padding:4px 12px 4px 8px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card}}
  .ad-pbtn:hover{background:${C.soft}} .ad-pbtn:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  .ad-pbtn[aria-selected="true"]{border-color:${C.orange};background:${C.orangeTint}}
  .ad-pbtn.thin .nm{color:${C.faint}}
  .ad-pbtn .nm{display:flex;flex-direction:column;font-size:13px;font-weight:800;color:${C.ink};white-space:nowrap}
  .ad-pbtn .u{font-size:11px;font-weight:500;color:${C.mute}}
  .ad-all{width:22px;height:22px;border-radius:11px;box-sizing:border-box;border:3px solid ${C.stone};background:${C.card}}
  .ad-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  @media (min-width:640px){.ad-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}}
  @media (min-width:1280px){.ad-tiles{grid-template-columns:repeat(8,minmax(0,1fr))}}
  .ad-heats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 12px}
  @media (min-width:700px){.ad-heats{grid-template-columns:repeat(3,minmax(0,1fr))}}
  @media (min-width:1100px){.ad-heats{grid-template-columns:repeat(5,minmax(0,1fr))}}
  .ad-heat h4{margin:0 0 2px;font-size:13px;font-weight:800}
  .ad-expand{display:block;margin:6px auto 0;min-height:44px;padding:0 12px;border:0;background:none;font:inherit;font-size:12px;font-weight:700;color:${C.orangeText};cursor:pointer}
  .ad-expand:hover{text-decoration:underline}
  .ad-heat .o{font-size:11px;color:${C.mute};margin-bottom:6px}
  .ad-rel{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-items:start}
  @media (min-width:640px){.ad-rel{grid-template-columns:minmax(0,1fr) 200px}}
  .ad-rows{display:grid;gap:0}
  .ad-row{display:grid;grid-template-columns:minmax(110px,1.3fr) minmax(0,2fr) 76px;gap:12px;align-items:center;padding:8px 0;border-top:1px solid ${C.line};font-size:12px;color:${C.body}}
  .ad-row.thin{opacity:.5}
  .ad-row .nm{font-weight:700;color:${C.ink}} .ad-row .n{font-size:10px;color:${C.faint}}
  .ad-row .v{text-align:right;font-weight:800;color:${C.ink}} .ad-row .d{font-size:10px;font-weight:700}
  .ad-grp{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute};padding:12px 0 4px}
  .ad-lock{border:1px dashed ${C.lineStrong};border-radius:6px;padding:12px;font-size:12px;color:${C.body};margin-top:8px}
  .ad-lock b{color:${C.ink}}
`

/* ------------------------------------------------------------------ heatmaps */
// Thermal smoothness: the Gaussian width each pitch is spread over, in feet.
const SMOOTH = { fine: { label: 'Fine', bw: 0.2, inch: 2.5 }, mid: { label: 'Medium', bw: 0.3, inch: 3.5 }, broad: { label: 'Broad', bw: 0.45, inch: 5.5 } } as const
export function HeatPanel({ ps, name }: { ps: RawPitch[]; name: string }) {
  const [side, setSide] = useState<'all' | 'L' | 'R'>('all')
  const rows = useMemo(() => (side === 'all' ? ps : ps.filter(p => p.stand === side)), [ps, side])
  const [view, setView] = useState<'grid' | 'thermal'>('grid')
  const [smooth, setSmooth] = useState<keyof typeof SMOOTH>('mid')
  const [big, setBig] = useState<HeatMetric | null>(null)
  const grids = METRICS.map(m => locationGrid(rows, m))
  const bw = SMOOTH[smooth].bw
  const fields = useMemo(() => (view === 'thermal' ? METRICS.map(m => thermalField(rows, m, 40, bw)) : null), [view, rows, bw])
  // The expanded map gets a finer surface so it stays smooth at full width.
  const bigField = useMemo(() => (view === 'thermal' && big ? thermalField(rows, big, 72, bw) : null), [view, rows, big, bw])
  const head = (g: (typeof grids)[number]) => (
    <>
      <h4>{HEAT[g.metric].label}</h4>
      <div className="o">{g.metric === 'loc' ? `${rows.length.toLocaleString()} pitches` : `${g.metric === 'whiff' ? pct(g.overall.value) : f3(g.overall.value)} overall · ${Math.round(g.overall.den)} ${HEAT[g.metric].den}`}</div>
    </>
  )
  const bigGrid = big ? grids.find(g => g.metric === big) ?? null : null
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', marginBottom: 12 }}>
        <div className="pd-chips">
          {([['all', 'All hitters'], ['L', 'Vs lefties'], ['R', 'Vs righties']] as const).map(([k, l]) =>
            <button key={k} className="pd-chip" aria-pressed={side === k} onClick={() => setSide(k)}>{l}</button>)}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {view === 'thermal' && (
            <div className="pd-chips" role="group" aria-label="Smoothness">
              {(Object.keys(SMOOTH) as (keyof typeof SMOOTH)[]).map(k =>
                <button key={k} className="pd-chip" aria-pressed={smooth === k} onClick={() => setSmooth(k)} title={`Each pitch smoothed about ${SMOOTH[k].inch} inches either way`}>{SMOOTH[k].label}</button>)}
            </div>
          )}
          <div className="pd-chips" role="group" aria-label="Map style">
            {([['grid', 'Grid'], ['thermal', 'Thermal']] as const).map(([k, l]) =>
              <button key={k} className="pd-chip" aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}
          </div>
        </div>
      </div>
      {rows.length === 0 ? <div className="pd-empty">No pitches here.</div> : bigGrid ? (
        <div className="ad-heat ad-heat-big">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <div>{head(bigGrid)}</div>
            <button className="pd-chip" onClick={() => setBig(null)}>Back to all five</button>
          </div>
          <div style={{ maxWidth: 520, margin: '8px auto 0' }}>
            {bigField ? <ThermalMap f={bigField} g={bigGrid} cell={96} /> : <HeatMap g={bigGrid} cell={96} />}
          </div>
        </div>
      ) : (
        <div className="ad-heats">
          {grids.map((g, i) => (
            <div key={g.metric} className="ad-heat">
              {head(g)}
              {fields ? <ThermalMap f={fields[i]} g={g} /> : <HeatMap g={g} />}
              <button className="ad-expand" onClick={() => setBig(g.metric)} aria-label={`Expand ${HEAT[g.metric].label}`}>Expand</button>
            </div>
          ))}
        </div>
      )}
      <div style={{ marginTop: 12 }}>{view === 'thermal' ? <ThermalKey rates /> : <HeatKey rates />}</div>
      {view === 'thermal' ? <p className="pd-tip">Each pitch is smoothed over a small area around where it crossed the plate (about {SMOOTH[smooth].inch} inches either way), so the map shows a smooth surface instead of boxes. Smoothness sets how far: Fine shows tighter pockets, Broad the overall shape. Rates are left blank wherever fewer than {HEAT.whiff.min} swings, at-bats or plate appearances fall nearby. Tap any spot for the numbers in the grid cell under it.</p> : <p className="pd-tip">Small number in each cell: its sample (pitches for location; swings, at-bats or plate appearances for the rates). The outer ring holds everything beyond the box. Colours compare each cell with {name} overall, so they show where it works best for him, not how it ranks in the league.</p>}
      <details className="pd-read"><summary>How to read these maps</summary><ul>
        {METRICS.map(m => <li key={m}><b>{HEAT[m].short}:</b> {HEAT[m].what}</li>)}
        <li>Cells with fewer than {HEAT.whiff.min} in their sample are grey: shown, but too few to read.</li></ul></details>
      <p className="pd-src">Baseball Savant pitch-by-pitch data: plate location, description, events, woba_value and estimated_woba_using_speedangle. Zone drawn at 1.5–3.5 ft, plate width plus a ball either side.</p>
    </>
  )
}

/* ------------------------------------------------------------------ release point */
/** plain: labels only, without the sentence about how close his release points are (the new Profile tabs). */
export function ReleasePanel({ raw, L, sel, onPick, plain = false }: { plain?: boolean; raw: RawPitch[]; L: LogSummary; sel: string | null; onPick: (c: string) => void }) {
  const spots = useMemo(() => releaseSpots(raw), [raw])
  const [over, setOver] = useState<string | null>(null)
  if (!spots.length) return <div className="pd-empty">No release points in his log.</div>
  const main = spots.filter(x => x.n >= 30)
  const far = main.length > 1 ? Math.max(...main.flatMap(a => main.map(b => Math.hypot(a.x - b.x, a.z - b.z)))) * 12 : null
  return (
    <>
      <div className="ad-rel">
        <ReleaseFigure onHover={setOver} spots={spots} throws={L.throws} sel={over ?? sel} names={Object.fromEntries(L.types.map(t => [t.code, t.name]))} />
        <ul className="pd-mvlist">
          {spots.map(x => (
            <li key={x.code}><button className={x.n < THIN_PITCHES ? 'thin' : ''} onClick={() => onPick(x.code)} onMouseEnter={() => setOver(x.code)} onMouseLeave={() => setOver(null)} onFocus={() => setOver(x.code)} onBlur={() => setOver(null)} aria-pressed={sel === x.code} style={sel === x.code ? { borderColor: C.orange, background: C.orangeTint } : undefined}>
              <span className="pd-dot" style={{ background: pitchColor(x.code) }} />
              <span className="nm">{L.types.find(t => t.code === x.code)?.name ?? x.code}<br /><span className="u">{x.z.toFixed(1)} ft high · {x.arm?.toFixed(0) ?? '–'}° · {x.ext?.toFixed(1) ?? '–'} ft ext.</span></span>
            </button></li>
          ))}
        </ul>
      </div>
      {!plain && far != null && <p className="pd-tip" style={{ color: C.ink }}>His main pitches ({main.length} with 30+ thrown) leave his hand within <b>{far.toFixed(1)} inches</b> of each other. The closer together, the later a hitter can tell them apart.</p>}
      <p className="pd-tip">From behind the pitcher (pitcher’s view): right-handers throw on the right, left-handers on the left. Each coloured ball is a pitch’s average release point, with faint dots for single pitches.</p>
      <p className="pd-src">Baseball Savant release_pos_x, release_pos_z, arm_angle and release_extension, {raw.length.toLocaleString()} pitches.</p>
    </>
  )
}

/* ------------------------------------------------------------------ 3D spin & axis + 2D flight */
function circularMeanDeg(degs: number[]): number | null {
  if (!degs.length) return null
  let s = 0
  let c = 0
  for (const d of degs) {
    const r = (d * Math.PI) / 180
    s += Math.sin(r)
    c += Math.cos(r)
  }
  const avg = (Math.atan2(s / degs.length, c / degs.length) * 180) / Math.PI
  return ((avg % 360) + 360) % 360
}

export function FlightPanel({ log, raw, L, sel }: { log: PitcherPitchLog; raw: RawPitch[]; L: LogSummary; sel: string | null }) {
  const [mode, setMode] = useState<'3d' | '2d'>('3d')
  const [slow, setSlow] = useState(4)
  const paths = useMemo(() => buildPaths(log).filter(p => p.n >= 30), [log])
  const shown = sel ? paths.filter(p => p.type === sel) : paths

  const activeType = useMemo(() => L.types.find(t => t.code === sel) ?? L.types[0] ?? null, [L.types, sel])
  const spinData = useMemo(() => {
    if (!activeType) return null
    const subset = raw.filter(p => p.pitchType === activeType.code)
    const axes = subset.map(p => p.spinAxis).filter((v): v is number => v != null && Number.isFinite(v))
    const measAxis = circularMeanDeg(axes)
    // Fallback to movement-inferred axis only when spin_axis is missing from the log
    let spinAxis = measAxis
    let axisSource: 'statcast' | 'movement' = 'statcast'
    if (spinAxis == null) {
      axisSource = 'movement'
      const ivb = activeType.ivb ?? 10
      const hb = activeType.hb ?? 0
      // Statcast catcher's view: 180° = +IVB (backspin), 90° = +HB (catcher right)
      spinAxis = (((Math.atan2(hb, -ivb) * 180) / Math.PI) % 360 + 360) % 360
    }
    return {
      code: activeType.code,
      name: activeType.name,
      rpm: activeType.spin ?? 2200,
      spinAxis,
      axisSource,
      ivb: activeType.ivb,
      hb: activeType.hb,
      velo: activeType.velo,
      n: activeType.n,
    }
  }, [activeType, raw])

  return (
    <>
      <div className="pd-seg" role="tablist" aria-label="Spin and flight view" style={{ marginBottom: 12 }}>
        <button role="tab" aria-selected={mode === '3d'} onClick={() => setMode('3d')}>3D spin &amp; axis</button>
        <button role="tab" aria-selected={mode === '2d'} onClick={() => setMode('2d')}>2D flight path</button>
      </div>
      {mode === '3d' ? (
        spinData ? (
          <PitchSpin3D data={spinData} />
        ) : (
          <div className="pd-empty">No spin data in his log for this pitch.</div>
        )
      ) : !shown.length ? (
        <div className="pd-empty">{sel ? 'Too few of this pitch with flight data to draw its path.' : 'No flight data in his log.'}</div>
      ) : (
        <>
          <SpeedToggle slow={slow} setSlow={setSlow} />
          <div style={{ maxWidth: 380, margin: '8px auto 0' }}><FlightPlayer key={`${sel}-${slow}`} paths={shown} slow={slow} /></div>
          <p className="pd-tip">From behind the plate, the hitter’s view. {sel ? 'His average path for this pitch' : 'Every pitch with 30+ thrown'}, from Statcast’s measured flight; each one lands in its own real time.</p>
        </>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ selection through the season */
export function SeasonPanel({ raw, order, sel, L }: { raw: RawPitch[]; order: string[]; sel: string | null; L: LogSummary }) {
  const games = useMemo(() => gameMix(raw), [raw])
  const roll = useMemo(() => rollingMix(games, 5), [games])
  if (games.length < 3) return <div className="pd-empty">Fewer than three games in his log, so there is no season line.</div>
  const W = 1000, H = 260, ml = 40, mr = 120, mt = 10, mb = 26
  const X = (i: number) => ml + (games.length === 1 ? 0 : (i / (games.length - 1)) * (W - ml - mr))
  const months = games.map((g, i) => ({ i, m: Number(g.date.slice(5, 7)) })).filter((x, j, a) => j === 0 || a[j - 1].m !== x.m)
  const slots = Math.max(1, (W - ml - mr) / games.length)
  if (sel) {
    const share = roll.map(r => (r.n ? (r.by[sel] ?? 0) / r.n : 0))
    const raw1 = games.map(g => (g.n ? (g.by[sel] ?? 0) / g.n : 0))
    const avg = L.types.find(t => t.code === sel)?.usage ?? 0
    const ymax = Math.min(1, Math.ceil(Math.max(...share, ...raw1, avg) * 10 + 0.5) / 10)
    const Y = (v: number) => mt + (1 - v / ymax) * (H - mt - mb)
    const d = share.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('')
    const first = share.slice(0, 5), last = share.slice(-5)
    const a5 = first.reduce((x, y) => x + y, 0) / first.length, b5 = last.reduce((x, y) => x + y, 0) / last.length
    const col = pitchColor(sel)
    return (
      <>
        <div style={{ fontSize: 13, color: C.body, marginBottom: 8 }}>First 5 games <b style={{ color: C.ink }}>{pct(a5)}</b> → last 5 <b style={{ color: C.ink }}>{pct(b5)}</b> <span style={{ color: C.mute }}>({sgn((b5 - a5) * 100)} points) · {games.length} games, 5-game line</span></div>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 1200, display: 'block' }} role="img" aria-label={`Share of his pitches that were ${sel}, game by game`}>
          {[0, ymax / 2, ymax].map(v => <g key={v}><line x1={ml} x2={W - mr} y1={Y(v)} y2={Y(v)} stroke={C.line} /><text x={ml - 6} y={Y(v) + 4} fontSize={11} fill={C.mute} textAnchor="end">{pct(v)}</text></g>)}
          {months.map(x => <text key={x.i} x={X(x.i)} y={H - 6} fontSize={11} fill={C.mute}>{MON[x.m - 1]}</text>)}
          <line x1={ml} x2={W - mr} y1={Y(avg)} y2={Y(avg)} stroke={C.stone} strokeDasharray="4 4" />
          <text x={W - mr + 8} y={Y(avg) + 4} fontSize={11} fill={C.mute} paintOrder="stroke" stroke={C.card} strokeWidth={4}>Season {pct(avg)}</text>
          {raw1.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r={Math.max(2, Math.min(6, Math.sqrt(games[i].n)))} fill={col} fillOpacity={0.3} />)}
          <path d={d} fill="none" stroke={col} strokeWidth={2.5} strokeLinejoin="round" />
          <circle cx={X(share.length - 1)} cy={Y(share[share.length - 1])} r={5} fill={col} stroke={C.card} strokeWidth={2} />
          <text x={W - mr + 8} y={Y(share[share.length - 1]) + 4} fontSize={12} fontWeight={800} fill={C.ink} paintOrder="stroke" stroke={C.card} strokeWidth={4}>Last 5: {pct(share[share.length - 1])}</text>
          {games.map((g, i) => <rect key={g.key} x={X(i) - slots / 2} y={mt} width={slots} height={H - mt - mb} fill="transparent"
            data-tip={`${g.date}\n${g.by[sel] ?? 0} of ${g.n} pitches (${pct(raw1[i])})\n5-game share ${pct(share[i])}`} />)}
        </svg>
        <p className="pd-tip">Faint dots: single games (bigger = more pitches thrown). Line: share over his last five games. Dashed: his season share.</p>
      </>
    )
  }
  // All pitches: the whole mix as a 100% stacked area, five games at a time.
  const Y = (v: number) => mt + (1 - v) * (H - mt - mb)
  const bands: { code: string; d: string }[] = []
  const acc = roll.map(() => 0)
  for (const code of order) {
    const lo = acc.slice(), hi = roll.map((r, i) => (acc[i] += r.n ? (r.by[code] ?? 0) / r.n : 0))
    const top = hi.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('')
    const bot = lo.map((v, i) => `L${X(lo.length - 1 - i).toFixed(1)},${Y(lo[lo.length - 1 - i]).toFixed(1)}`).join('')
    bands.push({ code, d: `${top}${bot}Z` })
  }
  const lastY: { code: string; y: number }[] = []
  { let a = 0; const r = roll[roll.length - 1]; for (const code of order) { const v = r.n ? (r.by[code] ?? 0) / r.n : 0; if (v >= 0.06) lastY.push({ code, y: Y(a + v / 2) }); a += v } }
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', fontSize: 11, color: C.mute, marginBottom: 8 }}>
        {order.map(c => <span key={c}><span className="pd-dot" style={{ background: pitchColor(c) }} />{L.types.find(t => t.code === c)?.name}</span>)}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 1200, display: 'block' }} role="img" aria-label="His pitch mix through the season, five games at a time">
        {bands.map(b => <path key={b.code} d={b.d} fill={pitchColor(b.code)} stroke={C.card} strokeWidth={1.5} />)}
        {[0, 0.5, 1].map(v => <text key={v} x={ml - 6} y={Y(v) + 4} fontSize={11} fill={C.mute} textAnchor="end">{pct(v)}</text>)}
        {months.map(x => <text key={x.i} x={X(x.i)} y={H - 6} fontSize={11} fill={C.mute}>{MON[x.m - 1]}</text>)}
        {lastY.map(l => <text key={l.code} x={W - mr + 8} y={l.y + 4} fontSize={12} fontWeight={800} fill={C.ink}>{L.types.find(t => t.code === l.code)?.name ?? l.code}</text>)}
        {games.map((g, i) => <rect key={g.key} x={X(i) - slots / 2} y={mt} width={slots} height={H - mt - mb} fill="transparent"
          data-tip={`${g.date} · ${g.n} pitches\n` + order.filter(c => roll[i].by[c]).map(c => `${c} ${pct((roll[i].by[c] ?? 0) / roll[i].n)}`).join(' · ') + '\n(last five games)'} />)}
      </svg>
      <p className="pd-tip">Each band is one pitch’s share of his last five games. Choose a pitch above to see its own line with game-by-game dots.</p>
    </>
  )
}

/* ------------------------------------------------------------------ selection by situation */
function MixRows({ rows, order, sel, overall, thinAt }: { rows: { key: string; label: string; n: number; by: Record<string, number>; sub?: string }[]; order: string[]; sel: string | null; overall: number | null; thinAt: number }) {
  return (
    <div className="ad-rows">
      {rows.map(r => {
        const v = sel && r.n ? (r.by[sel] ?? 0) / r.n : null
        const d = v != null && overall != null ? (v - overall) * 100 : null
        return (
          <div key={r.key} className={`ad-row${r.n < thinAt ? ' thin' : ''}`} data-tip={`${r.label} · ${r.n} pitches\n` + order.filter(c => r.by[c]).map(c => `${c} ${pct((r.by[c] ?? 0) / r.n)}`).join(' · ')}>
            <div><div className="nm">{r.label}</div><div className="n">{r.n.toLocaleString()} pitches{r.sub ? ` · ${r.sub}` : ''}{r.n < thinAt ? ' · thin' : ''}</div></div>
            <MixBar mix={r} order={order} sel={sel} />
            <div className="v">{v == null ? '' : pct(v)}{d != null && r.n >= thinAt && <div className="d" style={{ color: Math.abs(d) < 3 ? C.faint : C.body }}>{sgn(d)} vs usual</div>}</div>
          </div>
        )
      })}
    </div>
  )
}
function ProLock({ what }: { what: string }) {
  return <div className="ad-lock"><b>Pro:</b> {what}. <Link className="pd-link" href="/pricing" style={{ minHeight: 0 }}>See Pro →</Link></div>
}
export function SituationPanel({ raw, order, sel, L, isPro }: { raw: RawPitch[]; order: string[]; sel: string | null; L: LogSummary; isPro: boolean | null }) {
  const rows = useMemo(() => situationMix(raw), [raw])
  const game = hasGameFields(raw)
  const overall = sel ? L.types.find(t => t.code === sel)?.usage ?? null : null
  const groups = [...new Set(rows.map(r => r.group))]
  return (
    <>
      {groups.map(g => {
        const rs = rows.filter(r => r.group === g)
        if (rs[0].pro && !game) return null
        return <div key={g}><div className="ad-grp">{g}</div><MixRows rows={rs} order={order} sel={sel} overall={overall} thinAt={40} /></div>
      })}
      {!game && (isPro ? <p className="pd-tip">Runner, inning and times-through rows need the game fields in his log, which did not load.</p>
        : <ProLock what="his mix with runners on, by inning and each time through the order" />)}
      <p className="pd-tip">{sel ? `Right column: how often he threw the ${L.types.find(t => t.code === sel)?.name.toLowerCase()} in that spot, and the change from his season share.` : 'Choose a pitch above to see its share in each spot.'} Faded rows: fewer than 40 pitches.</p>
      <p className="pd-src">Baseball Savant balls, strikes, stand, on_1b/2b/3b, inning and n_thruorder_pitcher.</p>
    </>
  )
}

/* ------------------------------------------------------------------ selection against each club */
export function TeamsPanel({ raw, order, sel, L, isPro }: { raw: RawPitch[]; order: string[]; sel: string | null; L: LogSummary; isPro: boolean | null }) {
  const rows = useMemo(() => opponentMix(raw), [raw])
  const overall = sel ? L.types.find(t => t.code === sel)?.usage ?? null : null
  if (!rows.length) return isPro
    ? <div className="pd-empty">His log does not carry the opponent yet. It arrives with the next refresh of his pitch log.</div>
    : <ProLock what="his pitch mix against every club he faced, with games and pitches for each" />
  // Sort by the picked pitch's share when there is one, so the clubs he leaned on it most against come first.
  const sorted = sel ? [...rows].sort((a, b) => (b.n >= 30 ? 1 : 0) - (a.n >= 30 ? 1 : 0) || (b.by[sel] ?? 0) / b.n - (a.by[sel] ?? 0) / a.n) : rows
  return (
    <>
      <MixRows rows={sorted.map(r => ({ key: r.team, label: r.team, n: r.n, by: r.by, sub: `${r.games} game${r.games === 1 ? '' : 's'}` }))} order={order} sel={sel} overall={overall} thinAt={30} />
      <p className="pd-tip">{sel ? 'Sorted by how often he threw this pitch against each club. ' : ''}Faded rows: fewer than 30 pitches, so one outing decides them.</p>
      <p className="pd-src">Baseball Savant home_team / away_team, read from the side batting.</p>
    </>
  )
}
