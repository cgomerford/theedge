'use client'

// src/components/pitching-lab/dashboard/PitchingDashboard.tsx
//
// The Pitching Lab Overview dashboard (George approved the mockup mockups/pitching-lab-dashboard.html on 2026-12-08).
//   Main column: a percentile strip, a fixed pair (movement plot + sortable pitch table), then panels the reader can show, hide and reorder.
//   Right rail (a bottom sheet under 1180px): views (presets), compare (league / his previous season / nothing), the panel list, tips on/off.
//   Tips are layered: a plain question on every card, an "i" for definitions, and "How to read this" on the complex charts.
// Data: his season pitch log (/api/mlb/pitch-log via the shared labJson cache, so the other tabs reuse it), league shapes
// (/api/mlb/pitch-shape-league), Savant run value per pitch (/api/pitcher-arsenal) and the server-read percentile strip (kpis prop).
// Free content only, so there is no Pro gate here. Settings are kept on this device (localStorage), never on the server.

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import type { StorySubject } from './StoryExport'
import { C } from '@/components/team/ui'
import { Tip } from '@/components/pitch-shape/InfoTip'
import { STAT_INFO, type StatInfo } from '@/lib/pitch-shape/stat-info'
import { ChartTips } from '@/components/league-landscape/interactive'
import { labJson } from '@/lib/lab-log'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { summarizeLog, percentileIn, rolling, THIN_PITCHES, type GameVelo, type LeagueShape, type LogSummary, type PitchSummary } from '@/lib/pitching-lab/dashboard'
import type { PitcherPitchLog } from '@/lib/pitcher-pitch-log'
import type { PitcherKpis } from '@/lib/pitching-lab/kpis'   // type only
import { GradeStrip, LeagueMap } from './LeagueRank'
import { DASH_CSS } from './dashStyles'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import { ordinal } from '@/lib/ordinal'

type PanelId = 'map' | 'fingerprint' | 'ladder' | 'hands' | 'velo'
type Compare = 'league' | 'prev' | 'none'
type Settings = { preset: string; order: PanelId[]; on: Record<PanelId, boolean>; compare: Compare; tips: boolean; focus: 'two' | null }

const PANELS: { id: PanelId; title: string }[] = [
  { id: 'map', title: 'What kind of pitcher is he?' },
  { id: 'fingerprint', title: 'How unusual is each pitch?' },
  { id: 'ladder', title: 'What he throws in each count' },
  { id: 'hands', title: 'Lefties against righties' },
  { id: 'velo', title: 'Fastball speed through the season' },
]
const PRESETS: Record<string, { panels: PanelId[]; compare: Compare; focus?: 'two' }> = {
  Overview: { panels: ['map', 'fingerprint', 'ladder', 'hands', 'velo'], compare: 'league' },
  'Fantasy check': { panels: ['velo', 'map', 'hands', 'fingerprint'], compare: 'prev' },
  'Vs lefties': { panels: ['hands', 'ladder', 'fingerprint'], compare: 'league' },
  'Two-strike plan': { panels: ['ladder', 'fingerprint'], compare: 'league', focus: 'two' },
  'What changed': { panels: ['velo', 'fingerprint', 'hands'], compare: 'prev' },
}
// Pro only, loaded on demand: the html-to-image code never reaches a free reader's browser.
const StoryExport = dynamic(() => import('./StoryExport'), { ssr: false, loading: () => <p className="pd-tip">Loading export…</p> })
const ALL_IDS = PANELS.map(p => p.id)
const STORE = 'x9-pitching-dash-v1'
function fromPreset(name: string): Settings {
  const p = PRESETS[name]
  return { preset: name, compare: p.compare, focus: p.focus ?? null, tips: true,
    order: [...p.panels, ...ALL_IDS.filter(id => !p.panels.includes(id))],
    on: Object.fromEntries(ALL_IDS.map(id => [id, p.panels.includes(id)])) as Record<PanelId, boolean> }
}

const pct = (x: number | null | undefined, d = 1) => (x == null ? '–' : `${(x * 100).toFixed(d)}%`)
const f3 = (x: number | null | undefined) => (x == null ? '–' : x.toFixed(3).replace(/^0/, ''))
const sgn = (x: number | null) => (x == null ? '–' : `${x > 0 ? '+' : ''}${x}`)
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const TIPS: Record<string, StatInfo> = {
  csw: { title: 'CSW%', what: 'Called strikes plus whiffs, divided by all pitches of this type.' },
  runs100: { title: 'Runs saved per 100 pitches', what: 'Savant’s runs measure for this pitch per 100 thrown, from his side: positive means runs saved.', caution: 'Includes location, sequencing, defense and luck, not only the pitch.' },
}

type Loaded<T> = T | null | 'error'

export default function PitchingDashboard({ playerId, season, kpis, base, more, subject }: { playerId: number; season: number; kpis: PitcherKpis | null; base: string; more?: ReactNode; subject: StorySubject }) {
  const [s, setS] = useState<Settings>(() => fromPreset('Overview'))
  const [sel, setSel] = useState<string | null>(null)
  const [sheet, setSheet] = useState(false)
  const [cloud, setCloud] = useState(true)
  // The page is cached for everyone, so Pro is asked of the server after load (never assumed): null = not known yet.
  const [isPro, setIsPro] = useState<boolean | null>(null)
  useEffect(() => {
    let off = false
    labJson<{ isPro?: boolean }>('/api/me/pro-status').then(j => { if (!off) setIsPro(j?.isPro === true) }).catch(() => { if (!off) setIsPro(false) })
    return () => { off = true }
  }, [])
  const [log, setLog] = useState<Loaded<LogSummary>>(null)
  const [prev, setPrev] = useState<Loaded<LogSummary>>(null)
  const [league, setLeague] = useState<LeagueShape | null>(null)
  const [rv, setRv] = useState<Record<string, number | null>>({})

  // Settings from this device, after mount (so the server HTML and first client render match).
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (v && Array.isArray(v.order)) {
        // Panels added since the settings were saved go first and start shown; unknown ids are dropped.
        const known = (v.order as string[]).filter((id): id is PanelId => ALL_IDS.includes(id as PanelId))
        const added = ALL_IDS.filter(id => !known.includes(id))
        setS({ ...fromPreset('Overview'), ...v, order: [...added, ...known], on: { ...Object.fromEntries(added.map(id => [id, true])), ...v.on } })   // eslint-disable-line react-hooks/set-state-in-effect -- device settings are read after mount so the server HTML and first render match
      }
    } catch { /* ignore */ }
  }, [])
  const update = (next: Settings) => { setS(next); try { localStorage.setItem(STORE, JSON.stringify(next)) } catch { /* ignore */ } }

  useEffect(() => {
    let off = false
    labJson<PitcherPitchLog & { error?: string }>(`/api/mlb/pitch-log?playerId=${playerId}&season=${season}`)
      .then(j => { if (!off) setLog(j && !j.error && j.pitches?.length ? summarizeLog(j) : 'error') }).catch(() => { if (!off) setLog('error') })
    labJson<LeagueShape & { error?: string }>(`/api/mlb/pitch-shape-league?season=${season}`)
      .then(j => { if (!off && j && !j.error) setLeague(j) }).catch(() => {})
    labJson<{ rows?: { pitchType: string; runValuePer100: number | null }[] }>(`/api/pitcher-arsenal?pitcherId=${playerId}&season=${season}`)
      .then(j => { if (!off) setRv(Object.fromEntries((j?.rows ?? []).map(r => [r.pitchType, r.runValuePer100]))) }).catch(() => {})
    return () => { off = true }
  }, [playerId, season])

  // His previous season loads only when someone asks to compare with it.
  useEffect(() => {
    if (s.compare !== 'prev' || prev !== null) return
    let off = false
    labJson<PitcherPitchLog & { error?: string }>(`/api/mlb/pitch-log?playerId=${playerId}&season=${season - 1}`)
      .then(j => { if (!off) setPrev(j && !j.error && j.pitches?.length ? summarizeLog(j) : 'error') }).catch(() => { if (!off) setPrev('error') })
    return () => { off = true }
  }, [s.compare, prev, playerId, season])

  const L = log && log !== 'error' ? log : null
  const P = prev && prev !== 'error' ? prev : null
  const pool = L && league ? league.hands[L.throws] : null
  const prevOf = (c: string) => (s.compare === 'prev' && P ? P.types.find(t => t.code === c) ?? null : null)


  const setPreset = (name: string) => update(fromPreset(name))
  const move = (id: PanelId, d: -1 | 1) => {
    const o = [...s.order]; const i = o.indexOf(id), j = i + d
    if (j < 0 || j >= o.length) return
    ;[o[i], o[j]] = [o[j], o[i]]
    update({ ...s, order: o, preset: 'Custom' })
  }
  const pick = (code: string) => setSel(x => (x === code ? null : code))
  // Two panels a row on a wide screen. The map always takes a full row; a half-width panel left without a partner
  // (because the next one is full-width, or it is last) also takes the full row, so no card sits beside a blank space.
  // The movement card is the tallest, so on a wide screen it spans two rows and one panel sits under the pitch table to fill the
  // space beside it: "Lefties against righties" when shown (it extends the table's usage column), else the first half-width panel.
  const visible = s.order.filter(id => s.on[id])
  const beside: PanelId | null = visible.includes('hands') ? 'hands' : visible.find(id => id !== 'map') ?? null
  const shownPanels = (() => {
    const ids = visible.filter(id => id !== beside)
    const out: { id: PanelId; wide: boolean }[] = []
    let run: PanelId[] = []
    const flush = () => { run.forEach((id, i) => out.push({ id, wide: run.length % 2 === 1 && i === run.length - 1 })); run = [] }
    for (const id of ids) { if (id === 'map') { flush(); out.push({ id, wide: true }) } else run.push(id) }
    flush()
    return out
  })()

  return (
    <div className={`pd${s.tips ? '' : ' notips'}`}>
      <style>{DASH_CSS}</style>
      <SpinBallStyles />
      <ChartTips>
        <div className="pd-desk">
          <div className="pd-main">
            {kpis && <GradeStrip k={kpis} />}
            {log === null ? <div className="pd-empty">Loading his {season} pitches…</div>
              : log === 'error' ? <div className="pd-empty">No pitch-tracking log for {season}, so the pitch-by-pitch panels are empty.</div>
              : <>
                <div className="pd-cards">
                  <section className={`pd-card${beside ? ' pd-tall' : ''}`}>
                    <h2>How his pitches move</h2>
                    <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> what shape does each pitch have, and how does it compare?</p>
                    <div className="pd-chips" style={{ marginBottom: 8 }}>
                      <button className="pd-chip" aria-pressed={cloud} onClick={() => setCloud(c => !c)}>Every pitch {cloud ? 'on' : 'off'}</button>
                    </div>
                    <div className="pd-mvw"><div className="pd-mvgrid">
                      <Movement L={log} shapes={pool} showRange={s.compare === 'league'} prevOf={prevOf} sel={sel} onPick={pick} cloud={cloud} />
                      <MovementReadout L={log} shapes={pool} sel={sel} onPick={pick} />
                    </div></div>
                    <p className="pd-tip">
                      {s.compare === 'league' ? `Shaded: where the middle 50% and 90% of ${log.throws === 'R' ? 'right' : 'left'}-handers’ pitches of each type fall. ` : ''}
                      {s.compare === 'prev' ? (P ? `Open dot and dashed line: where each pitch sat in ${season - 1}. ` : prev === 'error' ? `No ${season - 1} log to compare with. ` : `Loading ${season - 1}… `) : ''}
                      Faint dots: single pitches. Ring: his average for the pitch. Dashed ring = fewer than {THIN_PITCHES} pitches.
                    </p>
                    <details className="pd-read"><summary>How to read this chart</summary><ul>
                      <li>Up = the pitch drops less than gravity alone would make it (it “rides”); down = it sinks.</li>
                      <li>Right = toward his arm side; left = toward his glove side. Flipped for left-handers so arm side is always right.</li>
                      <li>A pitch far from its shaded area is unusual for its type. Tap it to see the line from the league average and the gap in inches.</li>
                      <li>A tight cloud of dots means the pitch keeps the same shape; a wide one means it varies.</li></ul></details>
                    <p className="pd-src">Induced break in inches from {log.pitches.toLocaleString()} tracked {season} pitches (Baseball Savant). League ranges: pitchers of his hand with {league?.minPitches ?? 100}+ of that pitch, from Savant’s pitch-movement leaderboard; sweep direction there is taken from the league average for the pitch type.</p>
                  </section>
                  <section className="pd-card">
                    <h2>His pitches</h2>
                    <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> what does he throw, and what happened when he threw it?</p>
                    <PitchTable L={log} rv={rv} prevOf={prevOf} sel={sel} onPick={pick} showDelta={s.compare === 'prev' && !!P} />
                    <p className="pd-tip">{s.compare === 'prev' && P ? `Small numbers: change from ${season - 1} (green = better for him). ` : ''}Tap a row to follow that pitch through every panel.</p>
                    <p className="pd-src">Whiff% = misses ÷ swings. CSW% = (called strikes + whiffs) ÷ pitches. xwOBA from Savant’s expected wOBA on plate appearances that ended with the pitch. Runs/100 from Savant’s pitch-arsenal leaderboard. Greyed rows: fewer than {THIN_PITCHES} pitches.</p>
                  </section>
                  {[...(beside ? [{ id: beside, wide: false }] : []), ...shownPanels].map(({ id, wide }) => (
                    <section key={id} className={`pd-card${wide ? ' pd-wide' : ''}`}>
                      <h2>{PANELS.find(p => p.id === id)!.title}</h2>
                      {id === 'map' && (kpis ? <LeagueMap k={kpis} /> : <div className="pd-empty">No MLB season line for him, so there is no league map.</div>)}
                      {id === 'fingerprint' && <Fingerprint L={log} pool={pool} sel={sel} onPick={pick} />}
                      {id === 'ladder' && <Ladder L={log} sel={sel} two={s.focus === 'two'} />}
                      {id === 'hands' && <Hands L={log} sel={sel} onPick={pick} />}
                      {id === 'velo' && <Velo L={log} P={s.compare === 'prev' ? P : null} season={season} wide={wide} />}
                    </section>
                  ))}
                  {visible.length === 0 && <div className="pd-empty pd-wide">Every panel is hidden. Turn some on under “Panels”.</div>}
                </div>
              </>}
          </div>

          <div className="pd-side">
          <div className="pd-card pd-story">
            <h3>Share his story</h3>
            {isPro === null ? <p className="pd-tip" style={{ margin: 0 }}>Checking your membership…</p>
              : isPro && L && kpis ? <><p className="pd-tip" style={{ margin: '0 0 8px' }}>This Overview as a 1080 × 1920 picture for Instagram or TikTok stories. A picked pitch stays highlighted.</p>
                <StoryExport isPro={isPro} L={L} kpis={kpis} pool={pool} season={season} sel={sel} subject={subject} /></>
              : isPro ? <p className="pd-tip" style={{ margin: 0 }}>The story picture needs his MLB season line and pitch log.</p>
              : <><p className="pd-tip" style={{ margin: 0 }}>Pro members can save this Overview as a 9:16 story picture: grades, pitch movement and fastball speed.</p><Link className="pd-link" href="/pricing">See Pro →</Link></>}
          </div>
          <aside id="pd-rail" className={`pd-rail${sheet ? ' open' : ''}`} aria-label="View settings">
            <div className="pd-card">
              <h3>Views</h3>
              <div className="pd-chips">{Object.keys(PRESETS).map(n => <button key={n} className="pd-chip" aria-pressed={s.preset === n} onClick={() => setPreset(n)}>{n}</button>)}</div>
              <p className="pd-tip">A view sets the panels and the comparison together. Your changes are remembered on this device.</p>
            </div>
            <div className="pd-card">
              <h3>Compare with</h3>
              <div className="pd-chips">
                {([['league', 'League average'], ['prev', `His ${season - 1}`], ['none', 'Nothing']] as [Compare, string][]).map(([k, l]) =>
                  <button key={k} className="pd-chip" aria-pressed={s.compare === k} onClick={() => update({ ...s, compare: k, preset: 'Custom' })}>{l}</button>)}
              </div>
              <p className="pd-tip">{s.compare === 'league' ? 'League = pitchers of his hand who throw the same pitch type.' : s.compare === 'prev' ? (P ? `${season - 1}: ${P.pitches.toLocaleString()} pitches. Changes show beside each number.` : prev === 'error' ? `No ${season - 1} pitch log for him.` : `Loading ${season - 1}…`) : 'No comparison shown.'}</p>
            </div>
            <div className="pd-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h3 style={{ margin: 0 }}>Panels</h3><button className="pd-link" onClick={() => update(fromPreset('Overview'))}>Reset</button></div>
              <p className="pd-tip" style={{ margin: '0 0 8px' }}>Tick to show, arrows to reorder. The top pair stays.</p>
              <ul className="pd-plist">
                <li className="pd-fixed">Movement + pitch table (always shown)</li>
                {s.order.map((id, i) => (
                  <li key={id}>
                    <label><input type="checkbox" checked={s.on[id]} onChange={e => update({ ...s, on: { ...s.on, [id]: e.target.checked }, preset: 'Custom' })} /> {PANELS.find(p => p.id === id)!.title}</label>
                    <button className="pd-mv" aria-label={`Move ${PANELS.find(p => p.id === id)!.title} up`} disabled={i === 0} onClick={() => move(id, -1)}>↑</button>
                    <button className="pd-mv" aria-label={`Move ${PANELS.find(p => p.id === id)!.title} down`} disabled={i === s.order.length - 1} onClick={() => move(id, 1)}>↓</button>
                  </li>
                ))}
              </ul>
            </div>
            <div className="pd-card">
              <label className="pd-switch">Show tips <input type="checkbox" checked={s.tips} onChange={e => update({ ...s, tips: e.target.checked })} /></label>
              <h3 style={{ marginTop: 8 }}>How to use</h3>
              <ul className="pd-tip" style={{ paddingLeft: 16, margin: 0 }}>
                <li>Every number shows its sample. Grey means thin: read it with care.</li>
                <li>Tap a pitch in the table or the plot to follow it through every panel.</li>
                <li>Hover or tap a chart mark for its numbers; tap “i” for a definition.</li>
              </ul>
            </div>
          </aside>
          <div className="pd-more" aria-label="More on him">
            {L && <ArsenalCard L={L} href={`${base}/arsenal`} />}
            {more}
            <div className="pd-card">
              <h3>Career</h3>
              <p className="pd-tip" style={{ margin: 0 }}>Every season, his last five games, splits and the last 30 days.</p>
              <Link className="pd-link" href={`${base}/career`}>Open the Career tab →</Link>
            </div>
          </div>
          </div>
        </div>
      </ChartTips>
      <button className="pd-sheetbtn" aria-controls="pd-rail" aria-expanded={sheet} onClick={() => setSheet(o => !o)}>{sheet ? 'Close settings' : 'View settings'}</button>
    </div>
  )
}

/* ------------------------------------------------------------------ right column: pointer to the Arsenal tab */
function ArsenalCard({ L, href }: { L: LogSummary; href: string }) {
  const top = L.types.slice(0, 4)
  return (
    <div className="pd-card">
      <h3>Arsenal &amp; spin</h3>
      <div className="pd-mix" aria-label="His pitch mix">{L.types.map(t => <span key={t.code} style={{ flexGrow: t.usage, background: pitchColor(t.code) }} data-tip={`${t.name}: ${pct(t.usage)} of ${L.pitches.toLocaleString()}`} />)}</div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 4 }}>
        {top.map(t => (
          <li key={t.code} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <SpinBall code={t.code} spin={{ rpm: t.spin, ivb: t.ivb, hb: t.hb }} size={20} />
            <b style={{ flex: 1, color: C.ink, minWidth: 0 }}>{t.name}</b>
            <span style={{ color: C.mute }}>{t.spin != null ? `${t.spin.toLocaleString()} rpm` : '–'}</span>
          </li>
        ))}
      </ul>
      <Link className="pd-link" href={href}>Release, speed bands and spin on the Arsenal tab →</Link>
    </div>
  )
}

/* ------------------------------------------------------------------ movement plot */
// Equal inches on both axes, so a round league range really is round. Each faint dot is one of his pitches (an even sample of
// up to 300 a type); the labelled ring is his average. Labels that would overlap are pushed apart, with a short line back to the
// true spot. A picked pitch gets a line from the league average for its type to his average: the distance is how unusual it is.
const MV = { lo: -24, hi: 24, ylo: -20, yhi: 24, px: 8, l: 30, r: 10, t: 12, b: 30 }
export function Movement({ L, shapes, showRange, prevOf, sel, onPick, cloud }: { L: LogSummary; shapes: LeagueShape['hands']['R'] | null; showRange: boolean; prevOf: (c: string) => PitchSummary | null; sel: string | null; onPick: (c: string) => void; cloud: boolean }) {
  const W = MV.l + (MV.hi - MV.lo) * MV.px + MV.r, H = MV.t + (MV.yhi - MV.ylo) * MV.px + MV.b
  const clampX = (v: number) => Math.max(MV.lo, Math.min(MV.hi, v)), clampY = (v: number) => Math.max(MV.ylo, Math.min(MV.yhi, v))
  const x = (v: number) => MV.l + (clampX(v) - MV.lo) * MV.px
  const y = (v: number) => MV.t + (MV.yhi - clampY(v)) * MV.px
  const shown = L.types.filter(t => t.ivb != null && t.hb != null)
  // Push overlapping labels apart (a few rounds of pairwise repulsion), keeping each within 28px of its true spot.
  const lab = (() => {
    const pts = shown.map(t => ({ code: t.code, x0: x(t.hb!), y0: y(t.ivb!), x: x(t.hb!), y: y(t.ivb!) }))
    for (let it = 0; it < 40; it++) for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, need = 26
      if (d >= need) continue
      const push = (need - d) / 2, ux = dx / d, uy = dy / d
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push
    }
    for (const p of pts) { const dx = p.x - p.x0, dy = p.y - p.y0, d = Math.hypot(dx, dy); if (d > 28) { p.x = p.x0 + (dx / d) * 28; p.y = p.y0 + (dy / d) * 28 } }
    return Object.fromEntries(pts.map(p => [p.code, p]))
  })()   // a handful of pitches, so this is cheap enough to run each render
  const dimOf = (code: string) => !!sel && sel !== code
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Pitch movement: every pitch, his average for each type, and league ranges" style={{ display: 'block', maxWidth: 560, margin: '0 auto' }}>
      {[-20, -10, 10, 20].map(t => <line key={`gx${t}`} x1={x(t)} x2={x(t)} y1={MV.t} y2={H - MV.b} stroke={C.line} />)}
      {[-10, 10, 20].map(t => <line key={`gy${t}`} x1={MV.l} x2={W - MV.r} y1={y(t)} y2={y(t)} stroke={C.line} />)}
      <line x1={x(0)} x2={x(0)} y1={MV.t} y2={H - MV.b} stroke={C.lineStrong} />
      <line x1={MV.l} x2={W - MV.r} y1={y(0)} y2={y(0)} stroke={C.lineStrong} />
      {[-20, -10, 0, 10, 20].map(t => <text key={`x${t}`} x={x(t)} y={H - MV.b + 12} textAnchor="middle" fontSize={9} fill={C.mute}>{t > 0 ? '+' : ''}{t}</text>)}
      {[-10, 0, 10, 20].map(t => <text key={`y${t}`} x={MV.l - 4} y={y(t) + 3} textAnchor="end" fontSize={9} fill={C.mute}>{t > 0 ? '+' : ''}{t}</text>)}
      <text x={W - MV.r} y={H - 4} textAnchor="end" fontSize={9} fontWeight={700} fill={C.mute}>arm side →</text>
      <text x={MV.l} y={H - 4} fontSize={9} fontWeight={700} fill={C.mute}>← glove side</text>
      <text x={x(0) + 4} y={MV.t + 9} fontSize={9} fontWeight={700} fill={C.mute}>↑ rises more</text>
      <text x={x(0) + 4} y={H - MV.b - 4} fontSize={9} fontWeight={700} fill={C.mute}>↓ sinks more</text>
      {showRange && shapes && shown.map(t => {
        const r = shapes[t.code]?.range
        if (!r || t.n < THIN_PITCHES) return null
        const op = dimOf(t.code) ? 0.3 : 1
        // 2.146 and 1.177 SD: the 90% and 50% contours of a 2-D normal.
        return [[2.146, 0.08], [1.177, 0.14]].map(([k, fo]) => (
          <ellipse key={`${t.code}${k}`} cx={x(r.mx)} cy={y(r.my)} rx={r.a * k * MV.px} ry={r.b * k * MV.px} opacity={op}
            transform={`rotate(${-r.ang} ${x(r.mx)} ${y(r.my)})`} fill={pitchColor(t.code)} fillOpacity={fo}
            stroke={pitchColor(t.code)} strokeOpacity={0.35} strokeDasharray={k > 2 ? '3 3' : undefined}
            data-tip={`League ${t.name} (${r.n} ${L.throws === 'R' ? 'right' : 'left'}-handers)\nAverage: rise ${sgn(r.my)} in, sweep ${sgn(r.mx)} in\n${k > 2 ? 'Outer: 90%' : 'Inner: 50%'} of them fall inside`} />
        ))
      })}
      {cloud && shown.map(t => (
        <g key={`c${t.code}`} fill={pitchColor(t.code)} opacity={sel ? (sel === t.code ? 0.55 : 0.06) : 0.3} style={{ pointerEvents: 'none' }}>
          {t.pts.map(([a, b], i) => <circle key={i} cx={x(a)} cy={y(b)} r={1.7} />)}
        </g>
      ))}
      {sel && showRange && shapes && (() => {
        const t = shown.find(z => z.code === sel), r = shapes[sel]?.range
        if (!t || !r) return null
        return <g>
          <line x1={x(r.mx)} y1={y(r.my)} x2={x(t.hb!)} y2={y(t.ivb!)} stroke={C.ink} strokeWidth={1.5} />
          <circle cx={x(r.mx)} cy={y(r.my)} r={4} fill={C.card} stroke={C.ink} strokeWidth={1.5} />
          <text x={x(r.mx)} y={y(r.my) + 14} textAnchor="middle" fontSize={8} fontWeight={800} fill={C.ink}>league avg</text>
        </g>
      })()}
      {shown.map(t => {
        const p = prevOf(t.code), lp = lab[t.code]
        const cx = x(t.hb!), cy = y(t.ivb!), on = sel === t.code
        const tip = `${t.name}: ${t.n.toLocaleString()} pitches (${pct(t.usage)})\nRise ${sgn(t.ivb)} in · sweep ${sgn(t.hb)} in · ${t.velo ?? '–'} mph${t.sdIvb != null ? `\nScatter (1 SD): ±${t.sdIvb} rise, ±${t.sdHb} sweep` : ''}${p ? `\nLast season: rise ${sgn(p.ivb)}, sweep ${sgn(p.hb)}, ${p.velo ?? '–'} mph` : ''}`
        return (
          <g key={t.code} opacity={dimOf(t.code) ? 0.3 : 1}>
            {p && p.ivb != null && p.hb != null && <>
              <line x1={x(p.hb)} y1={y(p.ivb)} x2={cx} y2={cy} stroke={C.ink} strokeDasharray="2 2" opacity={0.7} />
              <circle cx={x(p.hb)} cy={y(p.ivb)} r={3} fill={C.card} stroke={C.ink} />
            </>}
            {lp && Math.hypot(lp.x - cx, lp.y - cy) > 4 && <><line x1={cx} y1={cy} x2={lp.x} y2={lp.y} stroke={pitchColor(t.code)} strokeWidth={1.5} /><circle cx={cx} cy={cy} r={2.5} fill={pitchColor(t.code)} /></>}
            <g data-tip={tip} style={{ cursor: 'pointer' }} onClick={() => onPick(t.code)} tabIndex={0} role="button" aria-label={tip.replace(/\n/g, '. ')}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(t.code) } }}>
              <circle cx={lp?.x ?? cx} cy={lp?.y ?? cy} r={on ? 13 : 11} fill={on ? pitchColor(t.code) : C.card} stroke={pitchColor(t.code)} strokeWidth={2.5} strokeDasharray={t.n < THIN_PITCHES ? '3 2' : undefined} />
              <text x={lp?.x ?? cx} y={(lp?.y ?? cy) + 3} textAnchor="middle" fontSize={9} fontWeight={800} fill={on ? C.card : C.ink}>{t.code}</text>
            </g>
          </g>
        )
      })}
    </svg>
  )
}

/** Beside the plot: every pitch with its spin, and for a picked pitch, how far its shape sits from the league average for its type. */
export function MovementReadout({ L, shapes, sel, onPick }: { L: LogSummary; shapes: LeagueShape['hands']['R'] | null; sel: string | null; onPick: (c: string) => void }) {
  const hand = L.throws === 'R' ? 'right' : 'left'
  const t = sel ? L.types.find(z => z.code === sel) ?? null : null
  if (!t) return (
    <div>
      <div className="pd-mini-h">His pitches · tap one</div>
      <ul className="pd-mvlist">
        {L.types.map(z => (
          <li key={z.code}><button onClick={() => onPick(z.code)} className={z.n < THIN_PITCHES ? 'thin' : ''}>
            <SpinBall code={z.code} spin={{ rpm: z.spin, ivb: z.ivb, hb: z.hb, spinAxis: z.spinAxis }} size={34} />
            <span className="nm">{z.name}{z.n < THIN_PITCHES && <span className="pd-tag">n {z.n}</span>}</span>
            <span className="u">{pct(z.usage, 0)}</span>
          </button></li>
        ))}
      </ul>
      <p className="pd-src">Each ball spins along his average movement for the pitch, faster for more spin (slowed down so you can see it).</p>
    </div>
  )
  const P = shapes?.[t.code] ?? null, r = P?.range
  const veloAvg = P && P.velo.length ? P.velo.reduce((a, b) => a + b, 0) / P.velo.length : null
  const row = (label: string, v: string, diff: number | null, unit: string, pctl: number | null, word: [string, string]) => (
    <div className="pd-mvrow">
      <span className="l">{label}</span><b>{v}</b>
      <span className="d">{diff == null ? 'no league pool' : Math.abs(diff) < 0.05 ? 'same as average' : `${Math.abs(diff).toFixed(1)} ${unit} ${diff > 0 ? word[0] : word[1]}`}{pctl != null && ` · ${ordinal(pctl)} pct`}</span>
    </div>
  )
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <SpinBall code={t.code} spin={{ rpm: t.spin, ivb: t.ivb, hb: t.hb, spinAxis: t.spinAxis }} size={56} showAxis />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 800 }}>{t.name}</div>
          <div style={{ fontSize: 12, color: C.faint }}>{t.n.toLocaleString()} pitches · {pct(t.usage)} of his total</div>
        </div>
      </div>
      <div className="pd-mini-h" style={{ marginTop: 12 }}>Against the average {hand}-hander’s {t.name.toLowerCase()}</div>
      {row('Speed', `${t.velo ?? '–'} mph`, t.velo != null && veloAvg != null ? t.velo - veloAvg : null, 'mph', P ? percentileIn(P.velo, t.velo) : null, ['faster', 'slower'])}
      {row('Rise', `${sgn(t.ivb)} in`, t.ivb != null && r ? t.ivb - r.my : null, 'in', P ? percentileIn(P.ivb, t.ivb) : null, ['more rise', 'more sink'])}
      {row('Sweep', `${sgn(t.hb)} in`, t.hb != null && r ? t.hb - r.mx : null, 'in', P && t.hb != null ? percentileIn(P.hb, Math.abs(t.hb)) : null, ['more to his arm side', 'more to his glove side'])}
      <div className="pd-mvrow"><span className="l">Spin</span><b>{t.spin != null ? `${t.spin.toLocaleString()} rpm` : '–'}</b><span className="d">his average</span></div>
      {t.sdIvb != null && <div className="pd-mvrow"><span className="l">Scatter</span><b>±{t.sdIvb} / ±{t.sdHb}</b><span className="d">1 SD of rise / sweep, pitch to pitch: smaller = a steadier shape</span></div>}
      {t.n < THIN_PITCHES && <p className="pd-tip">Only {t.n} thrown: read these with care.</p>}
      {r && <p className="pd-src">League: {r.n} {hand}-handers with {THIN_PITCHES}+ of the pitch. Percentiles rank size, not quality (sweep uses distance from centre).</p>}
      <button className="pd-link" onClick={() => onPick(t.code)}>← All his pitches</button>
    </div>
  )
}

/* ------------------------------------------------------------------ pitch table */
type SortKey = 'name' | 'n' | 'usage' | 'velo' | 'ivb' | 'hb' | 'whiff' | 'csw' | 'xwoba' | 'rv'
export function PitchTable({ L, rv, prevOf, sel, onPick, showDelta }: { L: LogSummary; rv: Record<string, number | null>; prevOf: (c: string) => PitchSummary | null; sel: string | null; onPick: (c: string) => void; showDelta: boolean }) {
  const [key, setKey] = useState<SortKey>('n')
  const [dir, setDir] = useState<1 | -1>(-1)
  const rows = useMemo(() => {
    const r = L.types.map(t => ({ ...t, rv: rv[t.code] ?? null }))
    return r.sort((a, b) => {
      if (key === 'name') return a.name.localeCompare(b.name) * dir
      const va = a[key] as number | null, vb = b[key] as number | null
      if (va == null && vb == null) return 0
      if (va == null) return 1
      if (vb == null) return -1
      return (va - vb) * dir
    })
  }, [L, rv, key, dir])
  const cols: [SortKey, string, StatInfo | null][] = [['name', 'Pitch', null], ['n', 'Pitches', STAT_INFO.pitches], ['usage', 'Usage', null], ['velo', 'mph', null], ['ivb', 'Rise', STAT_INFO.ride], ['hb', 'Sweep', STAT_INFO.run], ['whiff', 'Whiff%', STAT_INFO.whiff], ['csw', 'CSW%', TIPS.csw], ['xwoba', 'xwOBA', STAT_INFO.xwoba], ['rv', 'Runs/100', TIPS.runs100]]
  const delta = (v: number | null, pv: number | null | undefined, fmt: (d: number) => string, lowerBetter = false) => {
    if (!showDelta || v == null || pv == null) return null
    const d = v - pv
    if (Math.abs(d) < 1e-9) return null
    const good = lowerBetter ? d < 0 : d > 0
    return <span style={{ fontSize: 10, marginLeft: 4, color: good ? C.goodText : C.badText }}>{d > 0 ? '+' : '−'}{fmt(Math.abs(d))}</span>
  }
  return (
    <div className="pd-scroll">
      <table>
        <thead><tr>{cols.map(([k, l, info]) => (
          <th key={k} aria-sort={key === k ? (dir > 0 ? 'ascending' : 'descending') : 'none'}>
            <button className="pd-sort" onClick={() => { if (key === k) setDir(d => (d === 1 ? -1 : 1)); else { setKey(k); setDir(k === 'name' ? 1 : -1) } }}>
              {l}<span style={{ color: C.faint, fontSize: 9 }}>{key === k ? (dir > 0 ? '▲' : '▼') : '↕'}</span>
            </button>{info && <span style={{ marginLeft: 2 }}><Tip info={info} /></span>}
          </th>))}</tr></thead>
        <tbody>
          {rows.map(t => {
            const p = prevOf(t.code), thin = t.n < THIN_PITCHES
            return (
              <tr key={t.code} className={`${sel === t.code ? 'on' : ''}${thin ? ' thin' : ''}`} onClick={() => onPick(t.code)}>
                <td><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, verticalAlign: 'middle' }}><SpinBall code={t.code} spin={{ rpm: t.spin, ivb: t.ivb, hb: t.hb }} size={22} paused={!!sel && sel !== t.code} /><b style={{ color: C.ink }}>{t.name}</b></span>{thin && <span className="pd-tag">n {t.n}</span>}</td>
                <td>{t.n.toLocaleString()}</td>
                <td>{pct(t.usage)}{delta(t.usage, p?.usage, d => (d * 100).toFixed(1))}</td>
                <td>{t.velo ?? '–'}{delta(t.velo, p?.velo, d => d.toFixed(1))}</td>
                <td>{sgn(t.ivb)}</td>
                <td>{sgn(t.hb)}</td>
                <td>{pct(t.whiff)}{delta(t.whiff, p?.whiff, d => (d * 100).toFixed(1))}</td>
                <td>{pct(t.csw)}</td>
                <td>{f3(t.xwoba)}{delta(t.xwoba, p?.xwoba, d => f3(d), true)}</td>
                <td style={{ fontWeight: 800, color: t.rv == null ? C.faint : t.rv > 0 ? C.goodText : t.rv < 0 ? C.badText : C.faint }}>{t.rv == null ? '–' : `${t.rv > 0 ? '+' : ''}${t.rv.toFixed(1)}`}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/* ------------------------------------------------------------------ panels */
export function Fingerprint({ L, pool, sel, onPick }: { L: LogSummary; pool: LeagueShape['hands']['R'] | null; sel: string | null; onPick: (c: string) => void }) {
  const hand = L.throws === 'R' ? 'right' : 'left'
  const q = <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> how far from typical is each pitch’s speed and shape?</p>
  if (!pool) return <>{q}<div className="pd-empty">League shapes are loading or unavailable.</div></>
  const rows = L.types.filter(t => t.n >= THIN_PITCHES && pool[t.code])
  // One row per pitch, one dot per measure on a 0-100 track: a dot plot reads position faster than three bars from zero.
  const cell = (t: PitchSummary, label: string, v: number | null, raw: string) => (
    <div className="pd-fp-cell" data-tip={`${t.name} · ${label}: ${raw}\n${v == null ? 'No league pool' : `${ordinal(v)} percentile among ${pool[t.code].range.n} ${hand}-handers`}`}>
      <div className="pd-fp-track">
        <span className="mid" />
        {v != null && <span className="dot" style={{ left: `${v}%`, background: pitchColor(t.code) }} />}
      </div>
      <b>{v ?? '–'}</b>
    </div>
  )
  return (
    <>
      {q}
      {rows.length === 0 ? <div className="pd-empty">No pitch with {THIN_PITCHES}+ thrown has a league pool to compare with.</div> : (
        <div className="pd-fp" role="table" aria-label="Percentile of each pitch's speed, rise and sweep">
          <div className="pd-fp-row pd-fp-h" role="row"><span role="columnheader">Pitch</span><span role="columnheader">Speed</span><span role="columnheader">Rise</span><span role="columnheader">Sweep</span></div>
          {rows.map(t => (
            <div key={t.code} role="row" className="pd-fp-row" onClick={() => onPick(t.code)} style={{ opacity: sel && sel !== t.code ? 0.35 : 1 }}>
              <span className="nm"><span className="pd-dot" style={{ background: pitchColor(t.code) }} />{t.name}</span>
              {cell(t, 'Speed', percentileIn(pool[t.code].velo, t.velo), `${t.velo} mph`)}
              {cell(t, 'Rise', percentileIn(pool[t.code].ivb, t.ivb), `${sgn(t.ivb)} in`)}
              {cell(t, 'Sweep', percentileIn(pool[t.code].hb, t.hb == null ? null : Math.abs(t.hb)), `${t.hb == null ? '–' : Math.abs(t.hb)} in`)}
            </div>
          ))}
          <div className="pd-fp-row pd-fp-axis" aria-hidden><span /><span>0 · 50 · 100</span><span>0 · 50 · 100</span><span>0 · 50 · 100</span></div>
        </div>
      )}
      <p className="pd-tip">Percentile among {hand}-handers throwing the same pitch: 90 means more than 90% of them. It shows how <i>unusual</i> a pitch is, not whether it is good: a sinker wants less rise, a four-seamer more. The tick is the middle (50).</p>
      <p className="pd-src">Savant pitch-movement leaderboard, pitchers with 100+ of the pitch. His pitches under {THIN_PITCHES} thrown are left out.</p>
    </>
  )
}

export function Ladder({ L, sel, two }: { L: LogSummary; sel: string | null; two: boolean }) {
  const nameOf = (c: string) => L.types.find(t => t.code === c)?.name ?? c
  return (
    <>
      <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> what does he go to when he’s ahead, even or behind?</p>
      <div className="pd-ct">
        <span className="ax corner"><span>Balls →</span><span>Strikes ↓</span></span>
        {[0, 1, 2, 3].map(b => <span key={`b${b}`} className="ax">{b}</span>)}
        {[0, 1, 2].map(st => [
          <span key={`s${st}`} className="ax side">{st}</span>,
          ...[0, 1, 2, 3].map(b => {
            const c = L.counts[`${b}-${st}`]
            if (!c) return <div key={`${b}${st}`} className="pd-ctc empty">{b}-{st}</div>
            const mix = Object.entries(c.mix).sort((a, z) => z[1] - a[1])
            const hl = two && st === 2
            return (
              <div key={`${b}${st}`} className={`pd-ctc${hl ? ' hl' : ''}${c.n < 30 ? ' thin' : ''}`}
                data-tip={`${b}-${st} count · ${c.n.toLocaleString()} pitches\n${mix.map(([k, v]) => `${nameOf(k)} ${pct(v, 0)}`).join('\n')}`}>
                <div className="h"><b>{b}-{st}</b><span>n {c.n}</span></div>
                <div className="bar">{mix.map(([k, v]) => <span key={k} style={{ flexGrow: v, background: pitchColor(k), opacity: sel && sel !== k ? 0.2 : 1 }} />)}</div>
                <div className="top">{nameOf(mix[0][0])} {pct(mix[0][1], 0)}</div>
              </div>
            )
          }),
        ])}
      </div>
      <p className="pd-tip">Each bar is his mix in that count, before the pitch.{two ? ' Two-strike counts are highlighted.' : ''} Hover or tap a cell for the full mix. Faded: under 30 pitches.</p>
      <details className="pd-read"><summary>How to read this</summary><ul>
        <li>Top-left (0-0) is the first pitch; down a row = one more strike, right = one more ball.</li>
        <li>The bottom row is two strikes: what he goes to when he can finish a hitter.</li>
        <li>n = pitches thrown in that count. Small n: read with care.</li></ul></details>
    </>
  )
}

export function Hands({ L, sel, onPick }: { L: LogSummary; sel: string | null; onPick: (c: string) => void }) {
  const rows = L.types.filter(t => t.n >= THIN_PITCHES)
  const max = Math.max(0.01, ...rows.flatMap(t => [t.usageL, t.usageR]))
  return (
    <>
      <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> does he change his mix for left-handed hitters?</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 96px minmax(0,1fr)', fontSize: 10, fontWeight: 800, letterSpacing: '.08em', color: C.mute, textTransform: 'uppercase', marginBottom: 4 }}>
        <span style={{ textAlign: 'right' }}>vs LHB · {L.nL.toLocaleString()}</span><span /><span>vs RHB · {L.nR.toLocaleString()}</span>
      </div>
      {rows.map(t => (
        <div key={t.code} onClick={() => onPick(t.code)} data-tip={`${t.name}\nvs left-handed hitters: ${pct(t.usageL)}\nvs right-handed hitters: ${pct(t.usageR)}`}
          style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 96px minmax(0,1fr)', gap: 8, alignItems: 'center', fontSize: 12, minHeight: 28, opacity: sel && sel !== t.code ? 0.35 : 1, cursor: 'pointer' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 6 }}><span style={{ color: C.mute }}>{pct(t.usageL, 0)}</span><div style={{ height: 10, width: `${(t.usageL / max) * 100}%`, background: pitchColor(t.code), borderRadius: '3px 0 0 3px' }} /></div>
          <div style={{ textAlign: 'center', fontWeight: 800 }}>{t.name}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><div style={{ height: 10, width: `${(t.usageR / max) * 100}%`, background: pitchColor(t.code), borderRadius: '0 3px 3px 0' }} /><span style={{ color: C.mute }}>{pct(t.usageR, 0)}</span></div>
        </div>
      ))}
      <p className="pd-tip">Share of his pitches to each side. Pitches under {THIN_PITCHES} thrown are left out.</p>
    </>
  )
}

export function Velo({ L, P, season, wide = false }: { L: LogSummary; P: LogSummary | null; season: number; wide?: boolean }) {
  const g = L.veloGames
  const pg = P && P.primary === L.primary ? P.veloGames : []
  const name = L.types.find(t => t.code === L.primary)?.name ?? 'Fastball'
  const q = <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> did his {name.toLowerCase()} hold its speed through the season?</p>
  if (!L.primary || g.length === 0) return <>{q}<div className="pd-empty">No fastball in his log.</div></>
  const W = wide ? 1000 : 520, H = wide ? 240 : 220, l = 34, r = 84, t = 12, b = 24   // full-row: a longer timeline, not a taller one
  // Day of the year, so two seasons line up on the same calendar.
  const doy = (d: string) => { const [, m, dd] = d.split('-').map(Number); return Math.round((Date.UTC(2001, m - 1, dd) - Date.UTC(2001, 0, 1)) / 864e5) }
  const days = [...g, ...pg].map(v => doy(v.date))
  const d0 = Math.min(...days), d1 = Math.max(...days, d0 + 1)
  const all = [...g, ...pg].map(v => v.mph)
  const lo = Math.floor(Math.min(...all) - 0.3), hi = Math.ceil(Math.max(...all) + 0.3)
  const x = (d: number) => l + ((d - d0) / (d1 - d0)) * (W - l - r)
  const y = (v: number) => t + ((hi - v) / (hi - lo || 1)) * (H - t - b)
  const step = hi - lo > 6 ? 2 : 1
  const W5 = 5
  const roll = rolling(g.map(v => v.mph), W5), proll = rolling(pg.map(v => v.mph), W5)
  const wsum = g.reduce((s, v) => s + v.n, 0)
  const seasonAvg = Math.round((g.reduce((s, v) => s + v.mph * v.n, 0) / wsum) * 10) / 10
  const line = (pts: GameVelo[], rv: number[]) => pts.map((v, i) => `${x(doy(v.date)).toFixed(1)},${y(rv[i]).toFixed(1)}`).join(' ')
  const monthTicks = Array.from({ length: 12 }, (_, i) => ({ m: i, d: doy(`2001-${String(i + 1).padStart(2, '0')}-01`) })).filter(o => o.d >= d0 && o.d <= d1)
  const endY = y(roll[roll.length - 1]), avgY = y(seasonAvg)
  const endLabelY = Math.abs(endY - avgY) < 12 ? (endY < avgY ? avgY - 12 : avgY + 12) : endY
  const first = g.slice(0, W5), last = g.slice(-W5)
  const mean = (a: GameVelo[]) => a.reduce((s, v) => s + v.mph * v.n, 0) / a.reduce((s, v) => s + v.n, 0)
  const showChange = g.length >= W5 * 2
  const ch = showChange ? mean(last) - mean(first) : 0
  return (
    <>
      {q}
      {showChange && (
        <div style={{ fontSize: 13, color: C.body, marginBottom: 8 }}>
          First {W5} games <b style={{ color: C.ink }}>{mean(first).toFixed(1)}</b> → last {W5} <b style={{ color: C.ink }}>{mean(last).toFixed(1)} mph</b>{' '}
          <span style={{ color: Math.abs(ch) < 0.3 ? C.mute : ch > 0 ? C.goodText : C.badText, fontWeight: 800 }}>{Math.abs(ch) < 0.05 ? 'no change' : `${ch > 0 ? '▲ +' : '▼ −'}${Math.abs(ch).toFixed(1)}`}</span>
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${name} speed by game with a ${W5}-game rolling average`} style={{ display: 'block' }}>
        {Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step).map(v => (
          <g key={v}><line x1={l} x2={W - r} y1={y(v)} y2={y(v)} stroke={C.line} /><text x={l - 6} y={y(v) + 3} textAnchor="end" fontSize={10} fill={C.mute}>{v}</text></g>))}
        {monthTicks.map(o => <text key={o.m} x={x(o.d)} y={H - 6} textAnchor="middle" fontSize={10} fill={C.mute}>{MON[o.m]}</text>)}
        <line x1={l} x2={W - r} y1={avgY} y2={avgY} stroke={C.mute} strokeWidth={1} />
        <text x={W - r + 6} y={avgY + 3} fontSize={10} fill={C.mute}>Season {seasonAvg}</text>
        {pg.length > 1 && <>
          <polyline fill="none" stroke={C.stone} strokeWidth={2} strokeLinejoin="round" points={line(pg, proll)} />
          <text x={x(doy(pg[pg.length - 1].date)) + 6} y={y(proll[proll.length - 1]) + 3} fontSize={10} fontWeight={700} fill={C.mute}>{season - 1}</text>
        </>}
        {g.map(v => <circle key={v.date} cx={x(doy(v.date))} cy={y(v.mph)} r={3} fill={C.orange} fillOpacity={0.3} />)}
        <polyline fill="none" stroke={C.orange} strokeWidth={2} strokeLinejoin="round" points={line(g, roll)} />
        <circle cx={x(doy(g[g.length - 1].date))} cy={endY} r={4} fill={C.orange} stroke={C.card} strokeWidth={2} />
        <text x={W - r + 6} y={endLabelY + 3} fontSize={10} fontWeight={800} fill={C.ink}>{W5}-game {roll[roll.length - 1].toFixed(1)}</text>
        {g.map((v, i) => (
          <rect key={`h${v.date}`} x={x(doy(v.date)) - 6} y={t} width={12} height={H - t - b} fill="transparent"
            data-tip={`${v.date}: ${v.mph} mph on ${v.n} ${name.toLowerCase()}s\n${W5}-game average: ${roll[i].toFixed(1)} mph`} />
        ))}
      </svg>
      <p className="pd-tip">Faint dots: his average {name.toLowerCase()} speed in each game (5+ thrown). Line: the average of his last {W5} games{pg.length ? `; grey line = the same in ${season - 1}` : ''}. Hover or tap a game for its sample.</p>
    </>
  )
}
