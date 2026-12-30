'use client'

// src/components/pitch-shape/dash/PitcherV2.tsx
//
// The v2 pitcher view (George, 2026-12-11; layout checked in the published mockup, order and tabs reviewed by an analyst and a UX agent). One pitcher, three top-level tabs, no sub-tabs:
//   Now      what he throws and how it is holding up: the Pitching Lab movement plot, arsenal results, outing strip, fatigue, last outings
//   Could    how each pitch compares with pitchers who throw it alike (the matched fit): his runs saved against theirs, and his shape against what his arm angle gives. Never a forecast
//   Why not  what sits between his shape and his results: a luck check, causes ranked by size, count shift, release height. Charts that need columns we do not store show as a one-line list, never drawn
// Text diet: a title of a few words, one short caption, everything else behind "Show math". Numbers come from props only (getPitcherReport + getPitcherV2); nothing is estimated here.
// Props are plain data (no functions), so this can be rendered from a server component. Pitch-type chips switch every chart at once; panels stay mounted.
import { useEffect, useState, type ReactNode } from 'react'
import { C } from '@/components/team/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import type { PitcherReport, ReportPitch } from '@/lib/pitch-shape/report'
import type { PitcherV2 as V2, TypeV2, StripCell } from '@/lib/pitch-shape/v2'
import MovementCard from '@/components/pitching-lab/dashboard/MovementCard'

/** PLACEHOLDERS for George to set (CLAUDE.md 10.4): stabilization constants M and league priors for the luck check. Shown as placeholders in Show math, never as settled numbers. */
const M_BABIP = 860, M_K = 30, PRIOR_BABIP = 0.29, PRIOR_K = 0.225
const THIN = 100, MIN_RESULT = 274, LEVEL = 0.2

const nm = (t: string) => PITCH_NAMES[t] ?? t
const sg = (x: number | null | undefined, d = 2) => (x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}`)
const f1 = (x: number | null | undefined) => (x == null ? '—' : x.toFixed(1))
const d3 = (x: number) => x.toFixed(3).replace(/^0/, '')

type Tab = 'now' | 'could' | 'why'
const TABS: { id: Tab; label: string; lead: string }[] = [
  { id: 'now', label: 'Now', lead: 'What he throws and how it is holding up.' },
  { id: 'could', label: 'Could', lead: 'How his pitches compare with pitchers who throw them alike.' },
  { id: 'why', label: 'Why not', lead: 'What sits between his shape and his results.' },
]

export default function PitcherV2({ report, v2, name, initialType }: { report: PitcherReport; v2: V2 | null; name: string; initialType: string }) {
  const [tab, setTabState] = useState<Tab>('now')
  // the tab lives in the address hash (#v2-now, #v2-could, #v2-why) so a view can be sent or bookmarked; read after mount so the server and first client render match
  useEffect(() => { const h = window.location.hash.replace('#v2-', ''); if (h === 'now' || h === 'could' || h === 'why') setTabState(h) }, [])   // eslint-disable-line react-hooks/set-state-in-ef
  const setTab = (t: Tab) => { setTabState(t); try { window.history.replaceState(null, '', `#v2-${t}`) } catch { /* ignore */ } }
  const shown = report.pitches.filter(p => p.pitches >= THIN)
  const [type, setType] = useState(shown.some(p => p.type === initialType) ? initialType : shown[0]?.type ?? '')
  const pitch = report.pitches.find(p => p.type === type) ?? report.pitches[0]
  const tv = v2?.types.find(t => t.type === type) ?? null
  if (!pitch) return <p className="v2-empty">The fit holds no {report.season} MLB pitches for {name} yet. Nothing is estimated in its place.</p>
  const lead = TABS.find(t => t.id === tab)?.lead
  return (
    <div className="v2">
      <style>{CSS}</style>
      <div className="v2-top">
        <div className="v2-tabs" role="tablist" aria-label={`${name}: three questions`}>
          {TABS.map((t, i) => (
            <button key={t.id} role="tab" id={`v2t-${t.id}`} aria-selected={tab === t.id} aria-controls={`v2p-${t.id}`} onClick={() => setTab(t.id)}
              onKeyDown={e => { if (e.key === 'ArrowRight') setTab(TABS[(i + 1) % 3].id); if (e.key === 'ArrowLeft') setTab(TABS[(i + 2) % 3].id) }}>{t.label}</button>
          ))}
        </div>
        <div className="v2-chips" role="group" aria-label="Pitch type">
          {shown.map(p => <button key={p.type} className="v2-chip" aria-pressed={type === p.type} onClick={() => setType(p.type)}><i style={{ background: pitchColor(p.type) }} />{nm(p.type)}</button>)}
        </div>
      </div>
      <p className="v2-lead"><b>The question:</b> {lead}</p>

      <section id="v2p-now" role="tabpanel" aria-labelledby="v2t-now" hidden={tab !== 'now'}><NowTab report={report} tv={tv} pitch={pitch} /></section>
      <section id="v2p-could" role="tabpanel" aria-labelledby="v2t-could" hidden={tab !== 'could'}><CouldTab report={report} pitch={pitch} /></section>
      <section id="v2p-why" role="tabpanel" aria-labelledby="v2t-why" hidden={tab !== 'why'}><WhyTab pitch={pitch} tv={tv} v2={v2} /></section>

      <button className="v2-next" onClick={() => { setTab(tab === 'now' ? 'could' : tab === 'could' ? 'why' : 'now'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
        <span>{tab === 'now' ? 'Next: could' : tab === 'could' ? 'Next: why not' : 'Back to now'}</span><i aria-hidden>→</i>
      </button>
      <p className="v2-foot">Source: pitch_shape_pitch_fit and pitch_events, MLB {report.season} regular season. What happened, not what comes next.</p>
    </div>
  )
}

/* ------------------------------------------------------------------ Now */
function NowTab({ report, tv, pitch }: { report: PitcherReport; tv: TypeV2 | null; pitch: ReportPitch }) {
  return (
    <div className="v2-grid">
      <Card title="How his pitches move" cap="His average pitch against the league range for his hand.">
        <MovementCard playerId={report.pitcherId} season={report.season} />
      </Card>
      <div className="v2-stack">
        <Card title="Arsenal and results" cap={`${report.total.toLocaleString()} pitches in the fit.`} grow>
          <div className="v2-scroll"><table className="v2-tbl">
            <thead><tr><th>Pitch</th><th>Use</th><th>mph</th><th>Ride</th><th>Run</th><th>Runs/100</th></tr></thead>
            <tbody>{report.pitches.map(p => (
              <tr key={p.type} className={p.pitches < THIN ? 'thin' : undefined}>
                <td><i className="v2-dot" style={{ background: pitchColor(p.type) }} />{nm(p.type)}</td>
                <td>{Math.round((p.pitches / report.total) * 100)}%</td><td>{f1(p.velo)}</td><td>{f1(p.ivb)}</td><td>{f1(p.hb)}</td>
                <td>{p.pitches < THIN || p.ownSaved == null ? '—' : sg(p.ownSaved)}</td>
              </tr>))}</tbody>
          </table></div>
          <Math_ title="Show math">Runs saved per 100 pitches needs {MIN_RESULT}+ pitches with a result; under that it shows a dash. Pitches under {THIN} are greyed. Run is arm side positive. Source: pitch_shape_pitch_fit.</Math_>
        </Card>
        <Card title={`${nm(pitch.type)}: last outings`} cap="Ride against his season average, by outing." grow>
          {tv && tv.lastOutings.length ? (
            <div className="v2-scroll"><table className="v2-tbl">
              <thead><tr><th>Date</th><th>n</th><th>mph</th><th>Ride</th><th>vs season</th></tr></thead>
              <tbody>{tv.lastOutings.map(o => (
                <tr key={o.d}><td>{o.d.slice(5).replace('-', '/')}</td><td>{o.n}</td><td>{f1(o.velo)}</td><td>{f1(o.ivb)}</td>
                  <td>{Math.abs(o.z) >= 2 ? <span className={`v2-pill ${o.z < 0 ? 'b' : 'o'}`}>{o.z < 0 ? 'below' : 'above'} {Math.abs(o.z).toFixed(1)} SD</span> : <span className="v2-pill">in range</span>}</td></tr>))}</tbody>
            </table></div>
          ) : <Empty>Not enough outings with {15}+ {nm(pitch.type).toLowerCase()}s.</Empty>}
        </Card>
      </div>
      <Card title="Outing strip" cap="Did the pitch change, and in which outing?" wide>
        {tv?.ride ? <>
          <Strip label="Ride" cells={tv.ride.cells} />
          {tv.velo && <Strip label="Velocity" cells={tv.velo.cells} />}
          <div className="v2-key"><span><i style={{ background: '#245A99' }} />far below</span><span><i style={{ background: '#3F7CC4' }} />below</span><span><i style={{ background: '#E2DDD3' }} />within ±2 SD of his outings</span><span><i style={{ background: '#FF5722' }} />above</span><span><i style={{ background: '#C83B0E' }} />far above</span></div>
          <Math_ title="Show math">One cell per outing, in date order. Colour = (this outing’s average − his average outing, {f1(tv.ride.mean)} in) ÷ the SD of his outing averages, {f1(tv.ride.sd)}. Grey inside ±2; needs 8 outings of 15+ pitches. Park-to-park tracking calibration can move release and movement a little. Source: pitch_events.</Math_>
        </> : <Empty>Needs 10 outings with 15+ {nm(pitch.type).toLowerCase()}s.</Empty>}
      </Card>
      <Card title="Fatigue" cap="Does the pitch drift as the outing goes on?" wide>
        {tv?.fatigue ? <div className="v2-fat">
          <FatigueFan bins={tv.fatigue} />
          <div className="v2-scroll"><table className="v2-tbl">
            <thead><tr><th>Pitch of outing</th><th>n</th><th>mph</th><th>Ride</th><th>Rel. ht</th></tr></thead>
            <tbody>{tv.fatigue.map((b, i) => <tr key={b.label}><td><i className="v2-dot" style={{ background: FAT[i] }} />{b.label}</td><td>{b.n}</td><td>{f1(b.velo)}</td><td>{f1(b.ivb)}</td><td>{b.relZ.toFixed(2)}</td></tr>)}</tbody>
          </table></div>
        </div> : <Empty>Needs 30+ {nm(pitch.type).toLowerCase()}s in each of four bins.</Empty>}
        {tv?.fatigue && <Math_ title="Show math">Pitches are numbered through the outing (all types) and binned 1–25, 26–50, 51–75, 76+. Each ring holds 68% of that bin&rsquo;s release points (centre ± 1.51 × SD), so it shows range, not only the average. Descriptive: no fatigue score. Source: pitch_events.</Math_>}
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------------ Could */
function CouldTab({ report, pitch }: { report: PitcherReport; pitch: ReportPitch }) {
  const rows = report.pitches.filter(p => p.pitches >= THIN && p.matched.groupSaved != null)
  return (
    <div className="v2-grid eq">
      <Card title="Against pitchers like him" cap="Runs saved per 100 pitches: his, then the group's." grow>
        <Dumbbell rows={rows} />
        <div className="v2-key"><span><i style={{ background: '#3F7CC4' }} />his, behind the group</span><span><i style={{ background: '#FF5722' }} />his, ahead</span><span><i className="ring" />same-shape group</span></div>
        <Math_ title="Show math">Group = pitchers with the same hand, speed, arm angle and ride/run (the matched fit). {nm(pitch.type)}: his {sg(pitch.ownSaved)} against the group&rsquo;s {sg(pitch.matched.groupSaved)}, a group of {pitch.matched.pitchers ?? '—'} pitchers ({pitch.matched.pitches?.toLocaleString() ?? '—'} pitches). His result needs {MIN_RESULT}+ pitches with a result. What the group earned, not what he will. Mechanical changes carry health risk; nothing here implies one.</Math_>
      </Card>
      <div className="v2-stack">
        <Card title="Shape against expected" cap="Ride and run against what his arm angle and speed usually give, in inches.">
          <ExpBars rows={report.pitches.filter(p => p.pitches >= THIN)} />
          <Math_ title="Show math">Expected movement: a fit of ride and run on arm angle and speed across every {report.hand === 'L' ? 'left' : 'right'}-hander&rsquo;s pitches of the type. Positive ride = more rise than expected; positive run = more arm side. Source: pitch_shape_pitch_fit.</Math_>
        </Card>
        <Card title="Gap and reliability" cap="His runs saved against the group's, and how much sample is behind it." grow>
          <div className="v2-scroll"><table className="v2-tbl">
            <thead><tr><th>Pitch</th><th>His</th><th>Group</th><th>Gap</th><th>R</th></tr></thead>
            <tbody>{rows.map(p => (
              <tr key={p.type}><td><i className="v2-dot" style={{ background: pitchColor(p.type) }} />{nm(p.type)}</td>
                <td>{p.ownSaved == null ? '—' : sg(p.ownSaved)}</td><td>{sg(p.matched.groupSaved)}</td>
                <td>{p.ownSaved == null ? '—' : <span className={`v2-pill ${(p.matched.gap ?? 0) < -LEVEL ? 'b' : (p.matched.gap ?? 0) > LEVEL ? 'o' : ''}`}>{sg(p.matched.gap)}</span>}</td>
                <td>{p.R == null ? '—' : p.R.toFixed(2)}</td></tr>))}</tbody>
          </table></div>
          <Math_ title="Show math">Gap = his runs saved − the group&rsquo;s, per 100 pitches. R = n ÷ (n + M) is the weight the fit gives his own result; M is the fit&rsquo;s own constant, not yet re-derived. Pitches with no R have too few results.</Math_>
        </Card>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Why not */
function WhyTab({ pitch, tv, v2 }: { pitch: ReportPitch; tv: TypeV2 | null; v2: V2 | null }) {
  return (
    <div className="v2-grid eq">
      <Card title="Luck check" cap="Results against what the contact and counts say they should be." wide>
        {v2?.luck ? <LuckStrip l={v2.luck} /> : <Empty>No plate appearances stored for this season.</Empty>}
      </Card>
      <div className="v2-stack">
        <Card title={`Causes: ${nm(pitch.type).toLowerCase()}`} cap="Runs saved per 100 pitches, against the ride and run group." grow>
          <Causes pitch={pitch} />
        </Card>
        <Card title="Not stored yet" cap="Three charts wait on new columns. Nothing is drawn until they exist.">
          <ul className="v2-ns">
            <li><b>Flat for height</b> needs the league approach-angle baseline refit.</li>
            <li><b>Spin vs break</b> needs <code>spin_axis</code>.</li>
            <li><b>Back-to-back separation</b> needs <code>vx0</code> to <code>az</code> and <code>release_pos_y</code>.</li>
          </ul>
        </Card>
      </div>
      <div className="v2-stack">
        <Card title="Count shift" cap="Behind in the count to two strikes." grow>
          {tv?.countShift ? <>
            <CountShift cs={tv.countShift} />
            <p className="v2-mini">Share of pitches in the count: behind {tv.useByCount.behind}% · even {tv.useByCount.even}% · ahead {tv.useByCount.ahead}% · two strikes {tv.useByCount.two}%</p>
            <Math_ title="Show math">Behind = 2+ balls and 0–1 strikes (n {tv.countShift.nBehind}); two strikes n {tv.countShift.nTwo}. Bar = 95% interval, normal approximation; orange only when it clears zero. It shows what the ball did, not what he intended. Needs 80 per group.</Math_>
          </> : <Empty>Needs 80+ {nm(pitch.type).toLowerCase()}s in each count group.</Empty>}
        </Card>
        <Card title="Release height and ride" cap="Do his higher releases break differently?" grow>
          {tv?.relBreak ? <>
            <RelBreak rb={tv.relBreak} />
            <p className="v2-mini">r = {tv.relBreak.r.toFixed(2)} · {tv.relBreak.slope > 0 ? '+' : '−'}{Math.abs(tv.relBreak.slope).toFixed(1)} in per ft · n {tv.relBreak.n}</p>
            <Math_ title="Show math">Pearson r {tv.relBreak.r.toFixed(2)}, 95% interval {tv.relBreak.lo.toFixed(2)} to {tv.relBreak.hi.toFixed(2)} (Fisher z), least-squares slope. Co-movement, not cause; park-to-park tracking calibration can contribute. Needs 150+ pitches.</Math_>
          </> : <Empty>Needs 150+ {nm(pitch.type).toLowerCase()}s.</Empty>}
        </Card>
      </div>
    </div>
  )
}

/** causes ranked by size (all four share the pitch's R, so size order is size × reliability order); under R 0.2 they sit behind a "still stabilizing" fold */
function Causes({ pitch }: { pitch: ReportPitch }) {
  const p = pitch.parts, R = pitch.R
  if (!p || pitch.rideRun.gap == null || R == null) return <Empty>Needs {MIN_RESULT}+ pitches with a result for a breakdown.</Empty>
  const part = (...v: (number | null)[]) => (v.every(x => x == null) ? null : v.reduce<number>((s, x) => s + (x ?? 0), 0))
  const rows = [
    { k: 'Not accounted for', v: p.unexplained, why: 'Deception, defence, catcher and chance, plus what we do not measure yet.' },
    { k: 'Shape and speed', v: p.veloSlot, why: 'What his speed and arm angle usually earn, against the plain ride and run group.' },
    { k: 'Execution', v: part(p.aim, p.scatter), why: `Where he aims ${sg(p.aim)} and how tightly ${sg(p.scatter)}. Command cannot be measured from public data (no catcher target).` },
    { k: 'Usage', v: part(p.usageCount, p.platoon), why: `By count ${sg(p.usageCount)}, by batter hand ${sg(p.platoon)}.` },
  ].filter((r): r is { k: string; v: number; why: string } => r.v != null).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 5)
  const body = rows.map(r => (
    <details key={r.k} className="v2-cause" open={R >= LEVEL}>
      <summary><span className="n">{r.k}</span><Bar v={r.v} /><span className={`v2-pill ${r.v < 0 ? 'b' : 'o'}`}>{sg(r.v)}</span></summary>
      <div className="v2-cb">{r.why}</div>
    </details>))
  return (
    <>
      {R >= LEVEL ? body : <details className="v2-fold"><summary>Still stabilizing: R {R.toFixed(2)}</summary>{body}</details>}
      <div className="v2-key"><span><i style={{ background: '#FF5722' }} />helps him</span><span><i style={{ background: '#3F7CC4' }} />costs him</span></div>
      <Math_ title="Show math">The parts sum to {sg(pitch.rideRun.gap)}, his gap against the ride and run group. n {pitch.pitches}, R = n ÷ (n + M) = {R.toFixed(2)}; weighted gap {sg(pitch.rideRun.weighted)}. Bars: ±2.4 is full. A cause counts as real at R ≥ 0.5 and a gap of 2+ SE (proposal, not yet set). Against the + speed &amp; arm group his gap is {sg(pitch.matched.gap)}; the breakdown is not built for that group yet.</Math_>
    </>
  )
}

function LuckStrip({ l }: { l: NonNullable<V2['luck']> }) {
  const babip = (l.hits) / Math.max(1, l.bip - l.hr), Rb = l.bip / (l.bip + M_BABIP), regB = PRIOR_BABIP + Rb * (babip - PRIOR_BABIP)
  const k = l.k / l.pa, Rk = l.pa / (l.pa + M_K), regK = PRIOR_K + Rk * (k - PRIOR_K)
  const items = [
    { big: `${d3(l.woba)} vs ${d3(l.xwoba)}`, lab: 'wOBA against, and what contact and counts say (xwOBA)' },
    { big: `${d3(babip)} → ${d3(regB)}`, lab: `BABIP, and regressed (R ${Rb.toFixed(2)}, ${l.bip} in play)` },
    { big: `${(100 * k).toFixed(1)}% → ${(100 * regK).toFixed(1)}%`, lab: `Strikeout rate, and regressed (R ${Rk.toFixed(2)}, ${l.pa} PA)` },
  ]
  return (
    <>
      <div className="v2-luck">{items.map(i => <div key={i.lab}><b>{i.big}</b><span>{i.lab}</span></div>)}</div>
      <Math_ title="Show math">Regressed = prior + R × (observed − prior), R = n ÷ (n + M). <b>Placeholders, not yet set or computed in-house:</b> M {M_BABIP} (BABIP), M {M_K} (K%); league priors .290 BABIP and 22.5% K. Published stabilization points differ by method, so treat the regressed values as a guide. BABIP = (hits − HR) ÷ (balls in play − HR) = {l.hits} ÷ {l.bip - l.hr}. A luck gap is shown small and grey: at this sample most of it is noise.</Math_>
    </>
  )
}

/* ------------------------------------------------------------------ small pieces */
function Card({ title, cap, children, wide, grow }: { title: string; cap?: string; children: ReactNode; wide?: boolean; grow?: boolean }) {
  return (
    <section className={`v2-card${wide ? ' wide' : ''}${grow ? ' grow' : ''}`}>
      <h3>{title}</h3>{cap && <p className="v2-cap">{cap}</p>}
      <div className="v2-cb2">{children}</div>
    </section>
  )
}
const Empty = ({ children }: { children: ReactNode }) => <p className="v2-empty">{children}</p>
function Math_({ title, children }: { title: string; children: ReactNode }) {
  return <details className="v2-math"><summary>{title}</summary><div>{children}</div></details>
}
const Bar = ({ v }: { v: number }) => <span className="v2-bar" aria-hidden><i className={v >= 0 ? 'up' : 'dn'} style={v >= 0 ? { left: '50%', width: `${Math.min(Math.abs(v) / 2.4, 1) * 50}%` } : { right: '50%', width: `${Math.min(Math.abs(v) / 2.4, 1) * 50}%` }} /></span>

const cellColor = (c: StripCell) => (c.n < 15 || Math.abs(c.z) < 2 ? '#E2DDD3' : c.z < 0 ? (c.z < -4 ? '#245A99' : '#3F7CC4') : c.z > 4 ? '#C83B0E' : '#FF5722')
function Strip({ label, cells }: { label: string; cells: StripCell[] }) {
  const W = 640, cw = (W - 64) / cells.length, H = 56
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="v2-svg" role="img" aria-label={`${label}: one cell per outing`}>
      <text x="0" y="22" fontSize="12" fontWeight="800" fill={C.ink}>{label}</text>
      {cells.map((c, i) => <rect key={c.d} x={64 + i * cw + 1} y="6" width={Math.max(cw - 2, 2)} height="30" rx="2" fill={cellColor(c)}><title>{`${c.d}: ${c.m} (${c.n} pitches), ${c.z} SD`}</title></rect>)}
      {cells.map((c, i) => (i === 0 || c.d.slice(5, 7) !== cells[i - 1].d.slice(5, 7)) ? <text key={`m${c.d}`} x={64 + i * cw} y="50" fontSize="10" fill={C.mute}>{['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+c.d.slice(5, 7) - 1]}</text> : null)}
    </svg>
  )
}

const FAT = ['#F6C6B5', '#EE9576', '#E0602F', '#9E2F0B']
function FatigueFan({ bins }: { bins: NonNullable<TypeV2['fatigue']> }) {
  const S = 240, m = 24, side = S - 2 * m
  const cx = bins.reduce((s, b) => s + b.mx, 0) / bins.length, cz = bins.reduce((s, b) => s + b.mz, 0) / bins.length
  const L = Math.max(0.2, ...bins.map(b => Math.max(Math.abs(b.mx - cx) + 1.51 * b.sx, Math.abs(b.mz - cz) + 1.51 * b.sz))) * 1.15
  const X = (v: number) => m + ((v - cx + L) / (2 * L)) * side, Y = (v: number) => m + side - ((v - cz + L) / (2 * L)) * side
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="v2-svg v2-fan" role="img" aria-label="Release point by pitch of the outing, catcher's view">
      <rect x={m} y={m} width={side} height={side} fill="none" stroke={C.line} />
      {bins.map((b, i) => <g key={b.label}><ellipse cx={X(b.mx)} cy={Y(b.mz)} rx={(1.51 * b.sx / (2 * L)) * side} ry={(1.51 * b.sz / (2 * L)) * side} fill={FAT[i]} fillOpacity=".22" stroke={FAT[i]} strokeWidth="1.5" /><circle cx={X(b.mx)} cy={Y(b.mz)} r="3" fill={FAT[i]} /></g>)}
      <text x={m + 4} y={m + 12} fontSize="10" fill={C.mute}>↑ release height, ft</text>
      <text x={m + side - 4} y={m + side - 5} textAnchor="end" fontSize="10" fill={C.mute}>side, ft (catcher&rsquo;s view)</text>
    </svg>
  )
}

function Dumbbell({ rows }: { rows: ReportPitch[] }) {
  const W = 560, rh = 100, l = 8, r = 8, lo = -2.6, hi = 1.4, X = (v: number) => l + ((v - lo) / (hi - lo)) * (W - l - r), H = rows.length * rh + 26
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="v2-svg" role="img" aria-label="His runs saved per 100 pitches against pitchers with the same shape">
      {[-2, -1, 0, 1].map(v => <g key={v}><line x1={X(v)} x2={X(v)} y1="2" y2={H - 20} stroke={v === 0 ? C.ink : C.line} /><text x={X(v)} y={H - 6} textAnchor="middle" fontSize="10" fill={C.mute}>{sg(v, 0).replace('+0', '0')}</text></g>)}
      {rows.map((p, i) => {
        const y = 14 + i * rh, g = p.matched.groupSaved as number, o = p.ownSaved, col = o != null && o < g ? '#3F7CC4' : '#FF5722'
        return (
          <g key={p.type}>
            <text x={l} y={y - 2} fontSize="12" fontWeight="800" fill={C.ink}>{nm(p.type)}</text>
            <text x={W - r} y={y - 2} textAnchor="end" fontSize="10" fill={C.mute}>{p.matched.pitchers ?? '—'} like him · n {p.pitches}</text>
            {o != null && <line x1={X(g)} x2={X(o)} y1={y + 14} y2={y + 14} stroke={col} strokeWidth="3" />}
            <circle cx={X(g)} cy={y + 14} r="6" fill={C.card} stroke={C.mute} strokeWidth="2" />
            {o != null ? <circle cx={X(o)} cy={y + 14} r="6" fill={col} /> : <text x={W - r} y={y + 18} textAnchor="end" fontSize="10" fill={C.faint}>his result: under {MIN_RESULT} with a result</text>}
          </g>)
      })}
    </svg>
  )
}

function ExpBars({ rows }: { rows: ReportPitch[] }) {
  const items = rows.flatMap(p => [{ t: p.type, k: 'ride', v: p.ivbVsExp }, { t: p.type, k: 'run', v: p.hbVsExp }]).filter(x => x.v != null) as { t: string; k: string; v: number }[]
  const W = 520, rh = 20, l = 110, mx = 4, X = (v: number) => l + ((v + mx) / (2 * mx)) * (W - l - 40), H = items.length * rh + 24
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="v2-svg" role="img" aria-label="Ride and run against expected, inches">
      {[-4, -2, 0, 2, 4].map(v => <g key={v}><line x1={X(v)} x2={X(v)} y1="0" y2={H - 18} stroke={v === 0 ? C.ink : C.line} /><text x={X(v)} y={H - 5} textAnchor="middle" fontSize="10" fill={C.mute}>{sg(v, 0).replace('+0', '0')}</text></g>)}
      {items.map((it, i) => {
        const y = i * rh + 3, w = (Math.min(Math.abs(it.v), mx) / mx) * (X(mx) - X(0))
        return (
          <g key={`${it.t}${it.k}`}>
            <text x="4" y={y + 12} fontSize="11" fontWeight={it.k === 'ride' ? 800 : 500} fill={C.ink}>{it.k === 'ride' ? `${nm(it.t)} ride` : '  run'}</text>
            <rect x={it.v >= 0 ? X(0) : X(0) - w} y={y + 2} width={w} height="11" rx="2" fill={pitchColor(it.t)} opacity={it.k === 'ride' ? 1 : 0.55} />
            <text x={W - 2} y={y + 12} textAnchor="end" fontSize="10" fill={C.mute}>{sg(it.v, 1)}</text>
          </g>)
      })}
    </svg>
  )
}

function CountShift({ cs }: { cs: NonNullable<TypeV2['countShift']> }) {
  const W = 460, rh = 42, H = cs.rows.length * rh + 22, X = (v: number) => 230 + v * 80
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="v2-svg" role="img" aria-label="How the pitch changed from behind in the count to two strikes">
      {[-2, -1, 0, 1, 2].map(v => <g key={v}><line x1={X(v)} x2={X(v)} y1="2" y2={H - 18} stroke={v === 0 ? C.ink : C.line} /><text x={X(v)} y={H - 5} textAnchor="middle" fontSize="10" fill={C.mute}>{sg(v, 0).replace('+0', '0')}</text></g>)}
      {cs.rows.map((r, i) => {
        const y = 14 + i * rh, real = Math.abs(r.d) > r.ci, col = real ? '#FF5722' : '#B5AC9D'
        return (
          <g key={r.label}>
            <text x="4" y={y - 1} fontSize="11" fontWeight="800" fill={C.ink}>{r.label}</text>
            <text x={W - 4} y={y - 1} textAnchor="end" fontSize="10" fill={C.mute}>{sg(r.d, 1)} ± {r.ci.toFixed(1)}</text>
            <line x1={X(r.d - r.ci)} x2={X(r.d + r.ci)} y1={y + 16} y2={y + 16} stroke={col} strokeWidth="2" /><circle cx={X(r.d)} cy={y + 16} r="5" fill={col} />
          </g>)
      })}
    </svg>
  )
}

function RelBreak({ rb }: { rb: NonNullable<TypeV2['relBreak']> }) {
  const W = 460, H = 170, l = 32, b = 24, t = 6, r = 6
  const xs = rb.pts.map(p => p[0]), ys = rb.pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const X = (v: number) => l + ((v - x0) / Math.max(x1 - x0, 0.01)) * (W - l - r), Y = (v: number) => t + ((y1 - v) / Math.max(y1 - y0, 0.01)) * (H - t - b)
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length, my = ys.reduce((s, v) => s + v, 0) / ys.length
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="v2-svg" role="img" aria-label="Release height against ride">
      <rect x={l} y={t} width={W - l - r} height={H - t - b} fill="none" stroke={C.line} />
      {rb.pts.map((p, i) => <circle key={i} cx={X(p[0])} cy={Y(p[1])} r="2" fill={C.orange} opacity=".35" />)}
      <line x1={X(x0)} y1={Y(my + rb.slope * (x0 - mx))} x2={X(x1)} y2={Y(my + rb.slope * (x1 - mx))} stroke={C.ink} strokeWidth="1.5" />
      <text x={l} y={H - 8} fontSize="10" fill={C.mute}>release height, ft →</text><text x={l + 4} y={t + 12} fontSize="10" fill={C.mute}>↑ ride, in</text>
    </svg>
  )
}

const CSS = `
.v2{display:grid;gap:16px;color:${C.body};font-size:13px;line-height:1.5;font-variant-numeric:tabular-nums}
.v2-top{position:sticky;top:0;z-index:6;background:${C.cream};padding:4px 0 8px;display:grid;gap:8px;border-bottom:1px solid ${C.line}}
.v2-tabs{display:flex;gap:0;border-bottom:1px solid ${C.lineStrong}}
.v2-tabs button{flex:1;min-height:44px;border:0;background:none;font:inherit;font-size:15px;font-weight:800;color:${C.mute};border-bottom:3px solid transparent;cursor:pointer}
.v2-tabs button[aria-selected=true]{color:${C.ink};border-bottom-color:${C.orange}}
.v2-tabs button:focus-visible,.v2-chip:focus-visible,.v2-next:focus-visible{outline:2px solid ${C.orange};outline-offset:-2px}
.v2-chips{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;padding-bottom:2px}
.v2-chip{flex:none;scroll-snap-align:start;min-height:44px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:12px;font-weight:700;color:${C.body};display:inline-flex;align-items:center;gap:8px;cursor:pointer}
.v2-chip i{width:9px;height:9px;border-radius:50%}
.v2-chip[aria-pressed=true]{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText}}
.v2-lead{margin:0;font-size:14px;color:${C.body}}.v2-lead b{color:${C.ink}}
.v2-grid{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:16px;align-items:stretch}
.v2-stack{display:flex;flex-direction:column;gap:16px;min-width:0}.v2-stack>.v2-card.grow{flex:1}.v2-grid.eq{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.v2-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;min-width:0;display:flex;flex-direction:column}
.v2-card.wide{grid-column:1/-1}
.v2-card h3{margin:0;font-size:18px;font-weight:800;color:${C.ink}}
.v2-cap{margin:2px 0 12px;font-size:12px;color:${C.mute}}
.v2-cb2{flex:1;display:flex;flex-direction:column;gap:8px;min-width:0}
.v2-svg{display:block;width:100%;height:auto}.v2-svg text{font-family:inherit}
.v2-fan{max-width:260px}
.v2-fat{display:grid;grid-template-columns:minmax(0,260px) minmax(0,1fr);gap:16px;align-items:center}
.v2-scroll{overflow-x:auto}
.v2-tbl{border-collapse:collapse;width:100%;font-size:13px}
.v2-tbl th{font-size:12px;font-weight:700;color:${C.mute};text-align:right;padding:8px 4px;border-bottom:1px solid ${C.lineStrong};white-space:nowrap}
.v2-tbl td{padding:8px 4px;border-bottom:1px solid ${C.line};text-align:right;color:${C.ink};font-weight:600;white-space:nowrap}
.v2-tbl th:first-child,.v2-tbl td:first-child{text-align:left;position:sticky;left:0;background:${C.card}}
.v2-tbl tr.thin td{opacity:.5}
.v2-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px}
.v2-pill{display:inline-block;font-size:12px;font-weight:700;border-radius:4px;padding:1px 8px;background:${C.sand};color:${C.body};white-space:nowrap}
.v2-pill.b{background:${C.blueTint};color:${C.blueText}}.v2-pill.o{background:${C.orangeTint};color:${C.orangeText}}
.v2-key{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:${C.mute}}.v2-key i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}
.v2-key i.ring{background:${C.card};border:2px solid ${C.mute};border-radius:50%;width:8px;height:8px}
.v2-mini{margin:0;font-size:12px;color:${C.mute}}
.v2-empty{margin:0;padding:12px 16px;border:1px dashed ${C.lineStrong};border-radius:6px;color:${C.mute};font-size:13px}
.v2-math{font-size:12px}.v2-math summary{cursor:pointer;color:${C.blueText};font-weight:700;min-height:44px;display:flex;align-items:center}
.v2-math>div{background:${C.sand};border-radius:6px;padding:8px 12px;color:${C.body};line-height:1.6}
.v2-cause{border-top:1px solid ${C.line}}.v2-cause:first-of-type{border-top:0}
.v2-cause summary{list-style:none;cursor:pointer;display:grid;grid-template-columns:minmax(0,1fr) 38% auto;gap:12px;align-items:center;min-height:44px}
.v2-cause summary::-webkit-details-marker{display:none}
.v2-cause .n{font-weight:800;color:${C.ink};font-size:14px}
.v2-cb{font-size:12px;color:${C.body};padding:0 0 8px}
.v2-bar{position:relative;height:10px;background:${C.sand};border-radius:3px}
.v2-bar::after{content:"";position:absolute;left:50%;top:-2px;bottom:-2px;width:1px;background:${C.ink}}
.v2-bar i{position:absolute;top:0;bottom:0;border-radius:2px}.v2-bar i.up{background:${C.orange}}.v2-bar i.dn{background:${C.blue}}
.v2-fold summary{cursor:pointer;font-weight:700;color:${C.body};min-height:44px;display:flex;align-items:center}
.v2-luck{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.v2-luck b{display:block;font-size:24px;font-weight:800;color:${C.ink}}.v2-luck span{font-size:12px;color:${C.mute}}
.v2-ns{margin:0;padding-left:18px;font-size:12px;color:${C.body};line-height:1.7}.v2-more{grid-column:1/-1;background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:0 16px}
.v2-more summary{cursor:pointer;min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:12px;color:${C.ink};font-size:14px}.v2-more summary span{font-size:12px;color:${C.mute}}
.v2-more ul{margin:0 0 12px;padding-left:18px;font-size:12px;color:${C.body}}
.v2-next{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;padding:0 16px;background:${C.card};border:1px solid ${C.line};border-radius:6px;font:inherit;font-weight:800;font-size:14px;color:${C.ink};cursor:pointer}
.v2-next i{font-style:normal;color:${C.orangeText};font-size:20px}
.v2-foot{margin:0;font-size:10px;color:${C.faint}}
@media (max-width:900px){.v2-grid,.v2-grid.eq{grid-template-columns:minmax(0,1fr)}.v2-fat{grid-template-columns:minmax(0,1fr)}.v2-luck{grid-template-columns:minmax(0,1fr)}.v2-cause summary{grid-template-columns:minmax(0,1fr) 30% auto}}
`
