'use client'

// src/components/lab-profile/SnapshotBoard.tsx
//
// The Snapshot (layout D, chosen by George 2026-12-22): where he ranks beside what he throws or where he hits it, then his recent games, his season, his career, and what kind of player he is.
// All numbers come from the server as plain data. Labels, numbers, samples and definitions only: no sentence here is written about the player.
import { useMemo, useState } from 'react'
import { C } from '@/components/team/ui'
import { ordinal } from '@/lib/ordinal'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { percentileIn } from '@/lib/pitching-lab/dashboard'
import { METRICS, PAIRS, POOL_MIN, STAND_IN, TOP12, type MetricDef } from '@/lib/lab-profile/metrics'
import { innings, RATE, shortDate, type Agg, type Role } from '@/lib/lab-profile/stats'
import type { Ball, SeasonProfile, SnapshotLog, SwarmMetric } from '@/lib/lab-profile/data'   // types only
import type { Career } from '@/lib/lab-profile/career'                                      // types only
import CareerSeasons from './CareerSeasons'
import { Bees, ExitHist, LeagueMapPlot, MonthLines, MovePlot, PairBar, Plot, RollLine, SpeedLine, SprayPlot, type MapPoint, type MapSpec } from './SnapCharts'
import { SNAP_CSS } from './snapCss'

const f3 = (v: number | null | undefined) => (v == null ? '–' : (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, ''))
const p0 = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v * 100)}%`)
const pc = (v: number) => `${(v * 100).toFixed(1)}%`
const s1 = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`
type M = MetricDef & { d: SwarmMetric }

export default function SnapshotBoard({ role, s, log, career, base }: { role: Role; s: SeasonProfile; log: SnapshotLog | null; career: Career | null; base: string }) {
  const pitcher = role === 'pitching'
  const recent = log?.recent ?? [], chart = pitcher ? (log?.months.length ?? 0) > 0 : (log?.roll.length ?? 0) >= 10
  const xw = s.swarms.find(m => m.key === 'xwoba')
  return (
    <div className="sn">
      <style>{SNAP_CSS}</style>
      <Top role={role} s={s} log={log} />
      {recent.length > 0 && <section className={`d2${chart ? '' : ' one'}`}>
        <div className="wc"><div className="hd"><h2>Last five games</h2><span className="sub">Regular season</span></div><Recent role={role} log={log!} /></div>
        {chart && <div className="col wc">
          <div className="hd"><h2>{pitcher ? 'Month by month' : 'Expected results through the season'}</h2>{!pitcher && <span className="sub">xwOBA over each 50 plate appearances</span>}</div>
          {pitcher ? <Plot w0={760} h0={220} className="two" label="ERA and expected results by month">{(W, H) => <MonthLines months={log!.months} era={s.stats.era} xw={s.stats.xwoba} W={W} H={H} />}</Plot>
            : <Plot w0={760} h0={220} label="Expected results over each 50 plate appearances">{(W, H) => <RollLine roll={log!.roll} gap={log!.gap} league={xw?.median ?? 0.315} W={W} H={H} />}</Plot>}
        </div>}
      </section>}
      {career && <section className="sec wc"><div className="hd"><h2>Career</h2></div><CareerSeasons career={career} max={5} careerHref={`${base}/career`} /></section>}
      <Kind role={role} s={s} log={log} />
    </div>
  )
}

/* ------------------------------------------------------------------ ranks beside the lead chart */
function Top({ role, s, log }: { role: Role; s: SeasonProfile; log: SnapshotLog | null }) {
  const [open, setOpen] = useState<string | null>(null), [all, setAll] = useState(false), [scale, setScale] = useState<'pct' | 'grade'>('pct')
  const pitcher = role === 'pitching'
  const [first, rest] = useMemo(() => {
    const ms = METRICS[role].map((m): M => ({ ...m, d: s.swarms.find(x => x.key === m.key)! })), has = (k: string) => ms.find(m => m.key === k && m.d.value != null)
    const keys = [...TOP12[role].filter(has)]
    for (const k of STAND_IN) if (keys.length < 12 && has(k) && !keys.includes(k)) keys.push(k)
    return [keys.map(k => has(k)!), ms.filter(m => !keys.includes(m.key))]
  }, [role, s])
  const pool = `${s.poolN} ${pitcher ? 'pitchers' : 'hitters'} with ${POOL_MIN[role].text}`
  const text = (m: M) => {
    const { d } = m, better = (v: number) => (m.lowerBetter ? v < d.value! : v > d.value!)
    if (d.value == null || d.pct == null) return <><div><b>{m.label}</b> {m.what}</div><div>{d.value == null ? 'Not on this season’s stored leaderboard.' : 'No league pool to rank him in.'}</div></>
    const L = d.vals.flatMap((v, i) => (v == null ? [] : [{ n: s.pool[i], v }])).sort((a, b) => (m.lowerBetter ? 1 : -1) * (a.v - b.v)), n = L.filter(a => better(a.v)).length, up = L[n - 1], next = L.slice(n).find(q => q.v !== d.value)
    return <><div><b>{m.label}</b> {m.what}</div><div>{s.inPool && <><b>{m.lowerBetter === null ? `${ordinal(n + 1)} most` : `Rank ${n + 1}`} of {L.length + 1}</b> · </>}league middle {m.fmt(d.median)}{up ? ` · ${m.lowerBetter === null ? 'next above' : 'just ahead'}: ${up.n} ${m.fmt(up.v)}` : next ? ` · next: ${next.n} ${m.fmt(next.v)}` : ''}</div></>
  }
  const row = (m: M, tall = false) => (
    <div key={m.key}>
      <button type="button" className={`pr${tall ? ' tall' : ''}${open === m.key ? ' on' : ''}`} aria-pressed={open === m.key} aria-label={`${m.label} ${m.d.value == null ? 'not measured' : m.fmt(m.d.value)}${m.d.pct == null ? '' : `, percentile ${m.d.pct}`}`} onClick={() => setOpen(open === m.key ? null : m.key)}>
        <span className="n">{m.label}</span>
        <Plot w0={tall ? 380 : 360} h0={tall ? 42 : 30}>{(W, H) => <Bees d={m.d} m={m} scale={scale} dashed={!s.inPool} W={W} H={H} />}</Plot>
        <span className="v">{m.d.value == null ? '–' : m.fmt(m.d.value)}</span>
      </button>
      {open === m.key && <div className="inl" aria-live="polite">{text(m)}</div>}
    </div>
  )
  const picked = [...first, ...rest].find(m => m.key === open), nCol = pitcher ? 2 : 3, per = Math.ceil(rest.length / nCol)
  // With no pitch log (or no ball in play yet) there is no lead chart, so the ranks take the full width in two columns.
  const panel = !log ? null : pitcher ? (log.shape?.L.types.length ? <PitchPanel log={log} /> : null) : log.balls.length ? <SprayPanel log={log} /> : null
  return (
    <section className={`d1 wc${panel ? '' : ' solo'}`}>
      <div>
        <div className="hd"><h2>Where he ranks</h2><button type="button" className="link" onClick={() => setScale(scale === 'pct' ? 'grade' : 'pct')}>{scale === 'pct' ? 'Show 20–80 grades' : 'Show percentiles'}</button></div>
        {picked ? <div className="slot pick" aria-live="polite">{text(picked)}</div> : <div className="slot">
          <div>Each dot is one of {pool}. Thin line = league middle.</div>
          <div>{s.inPool ? `Circle = his ${scale === 'pct' ? 'percentile' : 'grade, 50 is average'}. Tap a stat.` : `Dashed circle: he is under that line (${pitcher ? `${innings(s.stats.outs ?? 0)} innings` : `${Math.round(s.sample)} plate appearances`}). Tap a stat.`}</div>
        </div>}
      </div>
      <div className="six"><div>{first.slice(0, 3).map(m => row(m, true))}</div><div>{first.slice(3, 6).map(m => row(m))}</div></div>
      <div className="lead2 col">{panel ?? (!log && <p className="none" style={{ padding: 0 }}>His pitch-by-pitch log is not stored yet, so his pitches, recent games and splits are not shown.</p>)}<Expected role={role} s={s} /></div>
      <div className="six"><div>{first.slice(6, 9).map(m => row(m))}</div><div>{first.slice(9, 12).map(m => row(m))}</div></div>
      <div className="foot bot">
        <button type="button" className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show the main 12' : `Show all ${first.length + rest.length}`}</button>
        <div className="key"><span><i className="o" style={{ background: C.orange }} />Top third</span><span><i className="o" style={{ background: C.stone }} />Middle third, or a style</span><span><i className="o" style={{ background: C.blue }} />Bottom third</span></div>
      </div>
      {all && <div className="rest" style={{ gridTemplateColumns: `repeat(${nCol},minmax(0,1fr))` }}>
        {Array.from({ length: nCol }, (_, i) => <div key={i}>{rest.slice(i * per, i * per + per).map(m => row(m))}</div>)}
        <p className="src" style={{ gridColumn: '1/-1' }}>A style ({pitcher ? 'ground ball% and fly ball%' : 'BABIP, launch angle and where he hits it'}) has no better end: right means more of it.</p>
      </div>}
    </section>
  )
}

function Expected({ role, s }: { role: Role; s: SeasonProfile }) {
  const [other, setOther] = useState(false)
  const by = (k: string) => PAIRS[role].find(p => p.real === k)!, sets = role === 'pitching' ? [['era', 'woba'], ['avg', 'slg']] : [['avg', 'woba'], ['slg', 'iso']], names = (ks: string[]) => ks.map(k => by(k).label).join(' and ')
  return (
    <div className="exp">
      <div className="bot"><span style={{ display: 'flex', gap: '0 14px', alignItems: 'baseline', flexWrap: 'wrap' }}><h3>Actual and expected</h3><span className="sub"><span style={{ color: C.ink }}>●</span> actual <span style={{ color: C.orangeText }}>○</span> expected, which leaves out fielding, parks and luck</span></span>
        <button type="button" className="link" onClick={() => setOther(!other)}>Show {names(sets[other ? 0 : 1])}</button></div>
      <div className="ex2">{sets[other ? 1 : 0].map(k => { const p = by(k), a = s.swarms.find(m => m.key === p.real)!, e = s.swarms.find(m => m.key === p.exp)!, gap = a.value != null && e.value != null ? a.value - e.value : null; return (
        <div key={k} className="r"><div className="p">{a.value == null ? '–' : p.fmt(a.value)} {p.label}<br /><em>{e.value == null ? '–' : p.fmt(e.value)} {p.expLabel}</em></div>
          <Plot w0={240} h0={26}>{W => <PairBar a={a} e={e} W={W} />}</Plot><div className="g" title="Actual minus expected">{gap == null ? '–' : `${gap > 0 ? '+' : gap < 0 ? '−' : ''}${p.fmt(Math.abs(gap))}`}</div></div>) })}</div>
    </div>
  )
}

const Fact = ({ l, v, m }: { l: string; v: string; m: string }) => <div style={{ minWidth: 0 }}><div className="l">{l}</div><div className="v">{v}</div><div className="m">{m}</div></div>

/* ------------------------------------------------------------------ pitchers */
function PitchPanel({ log }: { log: SnapshotLog }) {
  const { L, league } = log.shape!, pool = league.hands[L.throws]
  const [sel, setSel] = useState(L.types[0]?.code ?? '')
  const t = L.types.find(x => x.code === sel)
  if (!t) return null
  const g = pool[sel], months = log.months.map(m => m.label), by = log.speedBy[sel] ?? [], all = [...new Set([...months, ...Object.values(log.speedBy).flat().map(d => d.label)])]
  const mid = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const vs = (l: string | null, p: number | null) => (l == null ? 'no league pool' : `league ${l}${p == null ? '' : ` · ${ordinal(p)}`}`)
  return (
    <div className="lead">
      <div className="hd"><h2>What he throws, and how it moves</h2><span className="sub">Shaded: the league, same pitch and hand</span></div>
      <div className="in">
        <Plot w0={470} h0={470} className="plot" label="Movement of each of his pitches in inches">{(W, H) => <MovePlot L={L} pool={pool} sel={sel} onPick={setSel} W={W} H={H} />}</Plot>
        <div className="col">
          <div className="plr hdr"><i style={{ visibility: 'hidden' }} /><span className="nm">Pitch</span><span>Thrown</span><span>mph</span><span>Whiff%</span></div>
          {L.types.map(p => <button key={p.code} type="button" className={`plr${p.code === sel ? ' on' : ''}${p.n < 100 ? ' thin' : ''}`} aria-pressed={p.code === sel} onClick={() => setSel(p.code)}><i style={{ background: pitchColor(p.code) }} /><span className="nm">{pitchLabel(p.code)}{p.n < 100 && <span className="tag">n {p.n}</span>}</span><span>{p.usage < 0.01 ? '<1%' : p0(p.usage)}</span><b>{p.velo?.toFixed(1) ?? '–'}</b><span>{p.swings < 20 ? '–' : p0(p.whiff)}</span></button>)}
          <div className="box">
            <div className="dt" aria-live="polite">
              <Fact l={`${t.n.toLocaleString('en-US')} thrown`} v={pitchLabel(t.code)} m={`vs L ${p0(t.usageL)} · R ${p0(t.usageR)}`} />
              <Fact l="Speed" v={t.velo == null ? '–' : `${t.velo.toFixed(1)} mph`} m={vs(g ? mid(g.velo).toFixed(1) : null, g ? percentileIn(g.velo, t.velo) : null)} />
              <Fact l="Rise" v={t.ivb == null ? '–' : `${s1(t.ivb)} in`} m={vs(g ? s1(g.range.my) : null, g ? percentileIn(g.ivb, t.ivb) : null)} />
              <Fact l="Sweep" v={t.hb == null ? '–' : `${s1(t.hb)} in`} m={vs(g ? s1(g.range.mx) : null, g && t.hb != null ? percentileIn(g.hb, Math.abs(t.hb)) : null)} />
              <Fact l="Spin" v={t.spin == null ? '–' : `${Math.round(t.spin).toLocaleString('en-US')} rpm`} m="his average" />
              <Fact l="xwOBA" v={t.pa < 20 ? '–' : f3(t.xwoba)} m={t.pa < 20 ? `only ${t.pa} PA` : `on ${t.pa} PA`} />
            </div>
            <h3>{pitchLabel(t.code)} speed by month</h3>
            <Plot w0={330} h0={120} label={`${pitchLabel(t.code)} speed by month`}>{(W, H) => <SpeedLine code={sel} by={by} months={all} league={g ? mid(g.velo) : null} W={W} H={H} />}</Plot>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ hitters */
const DIR: Record<Ball['dir'], string> = { pull: 'Pulled', center: 'Middle', oppo: 'Opposite' }
function ballSum(A: Ball[]) {
  const n = A.length, ev = A.flatMap(b => (b.ev == null ? [] : [b.ev]))
  return { n, h: A.filter(b => b.end !== 'out').length, hr: A.filter(b => b.end === 'hr').length, xw: n ? A.reduce((t, b) => t + b.xw, 0) / n : null, ev: ev.length ? ev.reduce((a, b) => a + b, 0) / ev.length : null, max: ev.length ? Math.max(...ev) : null, hard: ev.length ? ev.filter(v => v >= 95).length / ev.length : null }
}
function SprayPanel({ log }: { log: SnapshotLog }) {
  const [view, setView] = useState<'dir' | 'type'>('dir'), [sel, setSel] = useState<string | null>(null)
  const { balls } = log, match = (b: Ball) => !sel || (view === 'dir' ? b.dir === sel : b.pt === sel), some = balls.filter(match), a = ballSum(balls), t = ballSum(some)
  const what = !sel ? 'every ball in play' : view === 'dir' ? DIR[sel as Ball['dir']].toLowerCase() : `off the ${pitchLabel(sel).toLowerCase()}`
  const pick = (k: string) => setSel(sel === k ? null : k), seen = log.pitches.filter(p => p.a.n / log.a.n >= 0.005).slice(0, 8)
  return (
    <div className="lead">
      <div className="hd"><h2>Where he hits it</h2><div className="key"><span><i className="o" style={{ background: C.orangeText }} />Home run</span><span><i className="o" style={{ background: C.orange }} />Other hit</span><span><i className="o" style={{ background: C.stone }} />Out</span></div></div>
      <div className="in h">
        <Plot w0={510} h0={440} className="plot" label="Where his balls in play landed">{(W, H) => <SprayPlot balls={balls} match={match} W={W} H={H} />}</Plot>
        <div className="col">
          <div className="vw" role="group" aria-label="Filter the chart by">{([['dir', 'By direction'], ['type', 'By pitch type']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => { setView(k); setSel(null) }}>{l}</button>)}</div>
          {view === 'dir' ? <div>
            <div className="plr hdr"><i style={{ visibility: 'hidden' }} /><span className="nm">Direction</span><span>Balls</span><span>xwOBA</span><span>Hard%</span></div>
            {(Object.keys(DIR) as Ball['dir'][]).map(k => { const q = ballSum(balls.filter(b => b.dir === k)); return <button key={k} type="button" className={`plr${sel === k ? ' on' : ''}${q.n < 10 ? ' thin' : ''}`} style={{ minHeight: 44 }} aria-pressed={sel === k} onClick={() => pick(k)}><i style={{ background: C.orange }} /><span className="nm">{DIR[k]}</span><span>{q.n}</span><b>{f3(q.xw)}</b><span>{p0(q.hard)}</span></button> })}
          </div> : <div className="pn">
            <div className="plr hdr"><i style={{ visibility: 'hidden' }} /><span className="nm">Pitch he sees</span><span>PA</span><span>Seen</span><span>xwOBA</span><span>Whiff%</span></div>
            {seen.map(p => <button key={p.key} type="button" className={`plr${sel === p.key ? ' on' : ''}${p.a.pa < 20 ? ' thin' : ''}`} style={{ minHeight: seen.length > 6 ? 30 : 36 }} aria-pressed={sel === p.key} onClick={() => pick(p.key)}><i style={{ background: pitchColor(p.key) }} /><span className="nm">{p.label}</span><span>{p.a.pa}</span><span>{p0(p.a.n / log.a.n)}</span><b>{f3(RATE.xwoba(p.a))}</b><span>{p0(RATE.whiff(p.a))}</span></button>)}
          </div>}
          <div className="box"><h3>Exit speed, {what}</h3><Plot w0={292} h0={170} label={`Exit speed, ${what}`}>{(W, H) => <ExitHist balls={some} W={W} H={H} />}</Plot></div>
        </div>
      </div>
      <div className="strip" style={{ paddingTop: 8 }}><div className="dt" aria-live="polite">
        <Fact l="Balls in play" v={String(t.n)} m={sel ? `of ${a.n}` : 'all of them'} /><Fact l="Hits" v={String(t.h)} m={`${t.hr} home run${t.hr === 1 ? '' : 's'}`} />
        <Fact l="xwOBA on contact" v={f3(t.xw)} m={sel ? `all balls ${f3(a.xw)}` : 'no strikeouts, walks'} /><Fact l="Exit speed" v={t.ev == null ? '–' : `${t.ev.toFixed(1)} mph`} m={sel ? `all balls ${a.ev?.toFixed(1) ?? '–'}` : 'average'} />
        <Fact l="Hard-hit%" v={p0(t.hard)} m={sel ? `all balls ${p0(a.hard)}` : '95 mph or more'} /><Fact l="Hardest" v={t.max == null ? '–' : t.max.toFixed(1)} m="mph" />
      </div></div>
    </div>
  )
}

/* ------------------------------------------------------------------ last five games */
function Recent({ role, log }: { role: Role; log: SnapshotLog }) {
  const pitcher = role === 'pitching', notes = pitcher && log.recent.some(g => g.note)
  const head = pitcher ? ['IP', 'H', 'ER', 'BB', 'K', 'Pitches', 'xwOBA', ...(notes ? ['Result'] : [])] : ['PA', 'H', 'HR', 'BB', 'K', 'xwOBA', 'Hardest']
  return (
    <div className="tw"><table><thead><tr><th scope="col">Date</th><th scope="col" className="lft">Opponent</th>{head.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>
      {log.recent.map(g => { const b = g.box, a = g.a, cells = pitcher ? [b ? innings(b.outs) : '–', b?.h ?? a.h, b?.er ?? '–', b?.bb ?? a.bb, b?.k ?? a.k, b?.np ?? a.n, f3(RATE.xwoba(a)), ...(notes ? [g.note || '–'] : [])] : [a.pa, a.h, a.hr, a.bb, a.k, f3(RATE.xwoba(a)), g.hardest == null ? '–' : g.hardest.toFixed(1)]
        return <tr key={g.g}><td>{shortDate(g.date)}</td><td className="lft">{g.opp || '–'}</td>{cells.map((c, i) => <td key={i} style={i === (pitcher ? 2 : 1) ? { fontWeight: 800 } : undefined}>{c}</td>)}</tr> })}
    </tbody></table></div>
  )
}

/* ------------------------------------------------------------------ what kind of player */
function mapSpec(role: Role, s: SeasonProfile): MapSpec | null {
  const p = role === 'pitching', a = s.swarms.find(m => m.key === (p ? 'kbb' : 'kPct')), b = s.swarms.find(m => m.key === (p ? 'xwoba' : 'brl'))
  if (!a || !b || a.value == null || b.value == null) return null
  const pts = s.pool.flatMap((n, i): MapPoint[] => (a.vals[i] == null || b.vals[i] == null ? [] : [{ n, x: a.vals[i]!, y: b.vals[i]! }]))
  if (pts.length < 30) return null
  const me = { n: s.name, x: a.value, y: b.value }, span = (k: 'x' | 'y') => Math.max(...pts.map(q => q[k])) - Math.min(...pts.map(q => q[k])), rx = span('x'), ry = span('y'), far = (q: MapPoint) => Math.hypot((q.x - me.x) / rx, (q.y - me.y) / ry)
  const near = [...pts].sort((q, r) => far(q) - far(r)).slice(0, 3)
  return p ? { pts, me, near, mx: a.median, my: b.median, flipX: false, flipY: true, xt: [0, 0.1, 0.2, 0.3], yt: [0.22, 0.26, 0.3, 0.34, 0.38], yf: f3, xl: 'K−BB% → more strikeouts than walks', yl: '↑ less damage allowed (xwOBA)', corners: ['Less damage, low K−BB%', 'Less damage, high K−BB%', 'More damage, low K−BB%', 'More damage, high K−BB%'] }
    : { pts, me, near, mx: a.median, my: b.median, flipX: true, flipY: false, xt: [0.1, 0.15, 0.2, 0.25, 0.3, 0.35], yt: [0.05, 0.1, 0.15, 0.2, 0.25], yf: p0, xl: 'K% → fewer strikeouts', yl: '↑ Barrel%: more power', corners: ['Power, with strikeouts', 'Power and contact', 'Strikeouts, little power', 'Contact, little power'] }
}
function Stack({ rows }: { rows: [string, number, string, string][] }) {
  const total = rows.reduce((t, r) => t + r[1], 0)
  if (!total) return <p className="none">None tracked yet.</p>
  return <><div className="bar" aria-hidden="true">{rows.filter(r => r[1] > 0).map(([l, n, bg, fg]) => <span key={l} style={{ flexGrow: n, background: bg, color: fg }}>{n / total > 0.075 ? p0(n / total) : ''}</span>)}</div><div className="key">{rows.map(([l, n, bg]) => <span key={l}><i style={{ background: bg }} />{l} <b style={{ color: C.ink }}>{n}</b></span>)}</div></>
}
function Kind({ role, s, log }: { role: Role; s: SeasonProfile; log: SnapshotLog | null }) {
  const [tapped, setTapped] = useState<MapPoint | null>(null)
  const m = useMemo(() => mapSpec(role, s), [role, s]), p = role === 'pitching', yf = p ? f3 : pc, a = log?.a
  if (!m && !a) return null
  const line = (q: MapPoint, me = false) => <tr key={q.n}><td style={me ? { color: C.orangeText } : undefined}>{q.n}</td><td>{pc(q.x)}</td><td>{yf(q.y)}</td></tr>
  const ends = (x: Agg): [string, number, string, string][] => [['Strikeouts', x.k, C.blueText, C.card], ['Walks', x.bb, C.blue, C.card], ['Home runs', x.hr, C.orangeText, C.card], ['Other hits', x.h - x.hr, C.orange, C.ink], ['Everything else', x.pa - x.k - x.bb - x.h, C.stone, C.ink]]
  return (
    <section className={`d4 wc${m && a ? '' : ' one'}`}>
      {m && <div className="col"><div className="hd"><h2>{p ? 'What kind of pitcher he is' : 'What kind of hitter he is'}</h2><span className="sub">Each dot is one of {s.poolN}. Tap one for the name.</span></div>
        <Plot w0={820} h0={460} className="map" label={`${m.xl} against ${m.yl}`}>{(W, H) => <LeagueMapPlot m={m} tapped={tapped} onTap={setTapped} W={W} H={H} />}</Plot></div>}
      <div>
        {m && <table><thead><tr><th scope="col"><span style={{ color: C.ink }}>●</span> Closest on the map</th><th scope="col">{p ? 'K−BB%' : 'K%'}</th><th scope="col">{p ? 'xwOBA' : 'Barrel%'}</th></tr></thead><tbody>{line(m.me, true)}{m.near.map(q => line(q))}</tbody></table>}
        {a && log && <>
          <div className="hd" style={{ marginTop: 16 }}><h3>{p ? 'Against each side' : 'Against each hand'}</h3></div>
          <div className="tw"><table><thead><tr><th scope="col">{p ? 'Hitters' : 'Pitchers'}</th>{['PA', 'xwOBA', 'AVG', 'SLG', 'K%', 'BB%', 'Whiff%'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>
            {log.sides.map(r => <tr key={r.key} className={r.a.pa < 20 ? 'thin' : ''}><td>{r.label}</td><td className="thin">{r.a.pa}</td><td><b>{f3(RATE.xwoba(r.a))}</b></td><td>{f3(RATE.avg(r.a))}</td><td>{f3(RATE.slg(r.a))}</td><td>{p0(RATE.k(r.a))}</td><td>{p0(RATE.bb(r.a))}</td><td>{p0(RATE.whiff(r.a))}</td></tr>)}
          </tbody></table></div>
          <div className="hd" style={{ marginTop: 12 }}><h3>How {p ? 'hitters’' : 'his'} at-bats end</h3></div><Stack rows={ends(a)} />
          <h3 style={{ margin: '16px 0 8px' }}>Balls in play</h3><Stack rows={[['Ground', a.gb, C.stone, C.ink], ['Line drive', a.ld, C.orange, C.ink], ['Fly ball', a.fb, C.orangeBorder, C.ink], ['Pop-up', a.pu, C.blue, C.card]]} />
        </>}
      </div>
    </section>
  )
}

