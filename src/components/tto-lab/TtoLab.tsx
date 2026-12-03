'use client'

// src/components/tto-lab/TtoLab.tsx
//
// The Three True Outcomes Lab. One triangle (strikeouts, walks, home runs) that can be repainted with anything we measure, and the comparisons that say how much the three outcomes matter:
//   The triangle · Every measure · What explains production · Trait or result · Leaderboard
// Layout is the Pitch Shape v3 pattern (DESIGN_SYSTEM §9): story tabs on the left, a sticky filters column on the right, every tab opening with its question. Everything shown describes hitters
// who already played; nothing is a forecast. Every number carries its sample (PA or batted balls). Props are plain stored rows; all maths runs in src/lib/tto-lab/stats.ts.

import { useEffect, useMemo, useState } from 'react'
import Tabs from '@/components/ui/Tabs'
import { C, Card, Empty, Foot } from '@/components/team/ui'
import Triangle, { HeatLegend, type TriArea } from '@/components/tto-lab/Triangle'
import { AreaPanel, KpiStrip, LinkedCharts, ProfileCard, weighted, type PinSort, type SeasonPoint } from '@/components/tto-lab/Dashboard'
import BaseTrot from '@/components/BaseTrot'
import { loadTtoLabLevel, type LevelData } from '@/app/mlb/lab/true-outcomes/actions'
import { log } from '@/lib/log'
import Explainer, { type SeasonTotals } from '@/components/tto-lab/Explainer'
import { Callout, ColourNote, Example, Glossary, Steps, TheMaths } from '@/components/tto-lab/Guides'
import { BarList, PairScatter, Waffle } from '@/components/tto-lab/parts'
import {
  ALL_PREDICTORS, DEFAULT_MIN_PA, GROUPS, METRIC, METRICS, MIN_PA_CHOICES, WHY, isComplete, toDot, type Dot, type LabRow, type MetricKey,
} from '@/lib/tto-lab/model'
import { correlation, meanOf, medianOf, pairs, pearson, positionR2, predictFor, quartiles, rSquared, sdOf } from '@/lib/tto-lab/stats'

const TABS = [
  { id: 'how', label: 'How it works' },
  { id: 'triangle', label: 'The triangle' },
  { id: 'measures', label: 'Every measure' },
  { id: 'matters', label: 'What explains production' },
  { id: 'trait', label: 'Trait or result' },
  { id: 'board', label: 'Leaderboard' },
]
const MINI: MetricKey[] = ['woba', 'tto', 'brl', 'ev', 'ap', 'gb']
const fmt = (n: number) => n.toLocaleString('en-US')
const pc = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`)
const PAGE = 15
const pc1 = (v: number | null) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`)
const w3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))

const Q = ({ children }: { children: React.ReactNode }) => (
  <div style={{ margin: '0 0 14px' }}>
    <div style={{ fontSize: 10, letterSpacing: '.14em', fontWeight: 700, color: C.orange, textTransform: 'uppercase' }}>The question</div>
    <h2 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-.01em', margin: '2px 0 0', lineHeight: 1.15 }}>{children}</h2>
  </div>
)
const Answer = ({ children }: { children: React.ReactNode }) => (
  <p style={{ borderLeft: `4px solid ${C.orange}`, background: C.soft, borderRadius: '0 6px 6px 0', padding: '10px 14px', margin: '14px 0 0', fontSize: 14.5, lineHeight: 1.45, color: C.ink, maxWidth: 820 }}>{children}</p>
)

type Level = 'mlb' | 'aaa' | 'aa' | 'higha' | 'a'
const LEVEL_OPTIONS: [Level, string][] = [['mlb', 'MLB'], ['aaa', 'Triple-A'], ['aa', 'Double-A'], ['higha', 'High-A'], ['a', 'Single-A']]
/** the measures the minor-league tables carry: counts of strikeouts, walks and home runs only (no batted-ball tracking and no wOBA there) */
const MILB_METRICS: MetricKey[] = ['k', 'bb', 'hr', 'tto']
const MILB_HIDDEN_TABS = ['measures', 'matters', 'trait']

export default function TtoLab({ rows: mlbRows, seasons: mlbSeasons }: { rows: LabRow[]; seasons: number[] }) {
  const [level, setLevel] = useState<Level>('mlb')
  const [lvData, setLvData] = useState<LevelData | undefined>(undefined)   // undefined while a minor-league level loads; null when it holds nothing
  const rows = level === 'mlb' ? mlbRows : lvData?.rows ?? []
  const seasons = level === 'mlb' ? mlbSeasons : lvData?.seasons ?? []
  const loading = level !== 'mlb' && lvData === undefined
  const levelLabel = LEVEL_OPTIONS.find(o => o[0] === level)?.[1] ?? 'MLB'
  const [season, setSeason] = useState(mlbSeasons[0] ?? new Date().getFullYear())
  const [minPa, setMinPa] = useState<number>(DEFAULT_MIN_PA)
  const [tab, setTab] = useState('how')
  const [metric, setMetric] = useState<MetricKey>('woba')
  const [showTto, setShowTto] = useState(false)   // mark the hitters with the highest TTO share on the triangle
  const [pick, setPick] = useState<number | null>(null)   // the hitter in focus
  const [pinnedIds, setPinnedIds] = useState<number[]>([])   // hitters inside the areas clicked on the triangle
  const [areas, setAreas] = useState<{ cx: number; cy: number }[]>([])
  const [addMode, setAddMode] = useState(false)   // touch screens have no Shift: this adds the next click to the pins instead of replacing them
  const [pinSort, setPinSort] = useState<PinSort>('tto')
  const [sort, setSort] = useState<MetricKey>('woba')
  const [shown, setShown] = useState(PAGE)

  const totals = useMemo<SeasonTotals[]>(() => {
    const m = new Map<number, SeasonTotals>()
    for (const r of rows) { const t = m.get(r.season) ?? { season: r.season, hitters: 0, pa: 0, k: 0, bb: 0, hr: 0 }; t.hitters++; t.pa += r.pa; t.k += r.k; t.bb += r.bb; t.hr += r.hr; m.set(r.season, t) }
    return [...m.values()].sort((a, b) => a.season - b.season)
  }, [rows])
  useEffect(() => {
    if (level === 'mlb') { setLvData(undefined); setSeason(mlbSeasons[0] ?? new Date().getFullYear()); return }
    let live = true
    setLvData(undefined)
    loadTtoLabLevel(level)
      .then(d => { if (!live) return; setLvData(d); if (d) setSeason(d.seasons[0]) })
      .catch(e => { log.error('TtoLab', 'loadTtoLabLevel failed', e instanceof Error ? e.message : String(e)); if (live) setLvData(null) })
    return () => { live = false }
  }, [level, mlbSeasons])
  const changeLevel = (l: Level) => {
    setLevel(l); setPick(null); setPinnedIds([]); setAreas([])
    if (l !== 'mlb') { setMetric(m => (MILB_METRICS.includes(m) ? m : 'tto')); setSort(m => (MILB_METRICS.includes(m) ? m : 'tto')); setTab(t => (MILB_HIDDEN_TABS.includes(t) ? 'triangle' : t)) }
  }
  const tabs = level === 'mlb' ? TABS : TABS.filter(t => !MILB_HIDDEN_TABS.includes(t.id))
  const avail = level === 'mlb' ? METRICS : METRICS.filter(x => MILB_METRICS.includes(x.key))
  const bySeason = useMemo(() => {
    const m = new Map<number, Dot[]>()
    for (const r of rows) { const d = toDot(r); if (d) m.set(r.season, [...(m.get(r.season) ?? []), d]) }
    return m
  }, [rows])
  const inSeason = useMemo(() => (bySeason.get(season) ?? []).filter(d => d.pa >= minPa), [bySeason, season, minPa])
  const complete = useMemo(() => inSeason.filter(isComplete), [inSeason])
  const me = pick == null ? null : (bySeason.get(season) ?? []).find(d => d.id === pick) ?? null
  const painted = useMemo(() => inSeason.filter(d => d.v[metric] != null), [inSeason, metric])
  const vals = painted.map(d => d.v[metric] as number)
  const base = vals.length ? meanOf(vals) : 0, sd = vals.length ? sdOf(vals) : 1
  const m = METRIC[metric]
  const sample = (d: Dot) => (m.sampleOf === 'PA' ? `${fmt(d.pa)} PA` : `${fmt(d.bbe)} batted balls`)
  const topTto = useMemo(() => [...inSeason].filter(d => d.v.tto != null).sort((a, b) => (b.v.tto as number) - (a.v.tto as number)).slice(0, 8), [inSeason])
  const ttoCut = useMemo(() => { const v = inSeason.flatMap(d => (d.v.tto == null ? [] : [d.v.tto])).sort((a, b) => a - b); return v.length >= 20 ? v[Math.floor(v.length * 0.75)] : null }, [inSeason])
  const ttoMarks = useMemo(() => (showTto && ttoCut != null ? inSeason.filter(d => (d.v.tto ?? 0) >= ttoCut).map(d => ({ shares: d.shares, name: `${d.name}: TTO share ${pc(d.v.tto)}` })) : []), [showTto, ttoCut, inSeason])
  const pinned = useMemo(() => { const ids = new Set(pinnedIds); return inSeason.filter(d => ids.has(d.id)) }, [pinnedIds, inSeason])   // a hitter who no longer meets the minimum drops out
  const pinMarks = useMemo(() => pinned.map(d => ({ shares: d.shares, name: d.name })), [pinned])
  const onCell = (a: TriArea, add: boolean) => {
    const extra = add || addMode
    const same = areas.findIndex(x => x.cx === a.cx && x.cy === a.cy)
    if (extra && same >= 0) { const left = areas.filter((_, i) => i !== same); setAreas(left); return }   // clicking a pinned area again removes it
    setAreas(extra ? [...areas, { cx: a.cx, cy: a.cy }] : [{ cx: a.cx, cy: a.cy }])
    setPinnedIds(prev => [...new Set(extra ? [...prev, ...a.ids] : a.ids)].slice(0, 60))
  }
  const clearPins = () => { setPinnedIds([]); setAreas([]) }
  const rankOf = (id: number, key: MetricKey) => { const v = inSeason.filter(d => d.v[key] != null).sort((a, b) => (b.v[key] as number) - (a.v[key] as number)); const i = v.findIndex(d => d.id === id); return i < 0 ? null : i + 1 }
  const leagueMix = useMemo<[number, number, number] | null>(() => { const k = weighted(inSeason, 'k'), b = weighted(inSeason, 'bb'), h = weighted(inSeason, 'hr'); if (k == null || b == null || h == null) return null; const t = k + b + h; return t > 0 ? [k / t, b / t, h / t] : null }, [inSeason])
  const leagueRates = useMemo(() => ({ k: weighted(inSeason, 'k'), bb: weighted(inSeason, 'bb'), hr: weighted(inSeason, 'hr') }), [inSeason])
  const seasonPoints = useMemo<SeasonPoint[]>(() => (pick == null ? [] : [...bySeason.entries()].sort((a, b) => a[0] - b[0]).flatMap(([yr, ds]) => { const d = ds.find(x => x.id === pick); return d ? [{ season: yr, pa: d.pa, tto: d.v.tto, thin: d.pa < minPa }] : [] })), [bySeason, pick, minPa])
  // what the colour follows: the link between the painted measure and each corner's share, over the hitters painted
  const lead = useMemo(() => {
    if (painted.length < 30) return null
    const names = ['strikeout', 'walk', 'home-run'] as const
    const rs = ([0, 1, 2] as const).map(i => ({ i, r: pearson(painted.map(d => d.shares[i]), painted.map(d => d.v[metric] as number)) }))
    const best = rs.filter((x): x is { i: 0 | 1 | 2; r: number } => x.r != null).sort((a, b) => Math.abs(b.r) - Math.abs(a.r))[0]
    if (!best) return null
    return { name: names[best.i], r: best.r, n: painted.length, weak: Math.abs(best.r) < 0.3 }
  }, [painted, metric])
  const board = useMemo(() => [...inSeason].filter(d => d.v[sort] != null).sort((a, b) => (b.v[sort] as number) - (a.v[sort] as number)), [inSeason, sort])
  const names = useMemo(() => [...(bySeason.get(season) ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [bySeason, season])

  const groupFits = useMemo(() => GROUPS.map(g => ({ ...g, r2: rSquared(complete, g.keys, 'woba') })), [complete])
  const all = useMemo(() => rSquared(complete, ALL_PREDICTORS, 'woba'), [complete])
  const drops = useMemo(() => (all == null ? [] : GROUPS.filter(g => g.keys.length > 1 || g.keys[0] !== 'tto').flatMap(g => {
    const r = rSquared(complete, ALL_PREDICTORS.filter(k => !g.keys.includes(k)), 'woba')
    return r == null ? [] : [{ label: `Without ${g.label.charAt(0).toLowerCase()}${g.label.slice(1)}`, v: all - r }]
  }).sort((a, b) => b.v - a.v)), [complete, all])
  const corrs = useMemo(() => METRICS.filter(x => x.key !== 'woba').flatMap(x => { const r = correlation(complete, x.key, 'woba'); return r == null ? [] : [{ label: x.label, v: r }] }).sort((a, b) => b.v - a.v), [complete])

  const prev = bySeason.get(season - 1)
  const pair = useMemo(() => (prev ? pairs(prev.filter(d => d.pa >= minPa), inSeason) : []), [prev, inSeason, minPa])
  const pairTto = pair.map(([a, b]) => [a.v.tto as number, b.v.tto as number] as [number, number])
  const pairWoba = pair.flatMap(([a, b]) => (a.v.woba != null && b.v.woba != null ? [[a.v.woba, b.v.woba] as [number, number]] : []))
  const rTto = pearson(pairTto.map(p => p[0]), pairTto.map(p => p[1])), rWoba = pearson(pairWoba.map(p => p[0]), pairWoba.map(p => p[1]))
  const qs = useMemo(() => quartiles(complete, 'tto', 'woba'), [complete])
  // worked examples: the hitter in focus if he qualifies, else the one with the most plate appearances
  const exM = useMemo(() => (me ? complete.find(d => d.id === me.id) : undefined) ?? [...complete].sort((a, b) => b.pa - a.pa)[0] ?? null, [me, complete])
  const exFit = useMemo(() => (exM && complete.length >= 30 ? { three: predictFor(complete, ['k', 'bb', 'hr'], 'woba', exM), tto: predictFor(complete, ['tto'], 'woba', exM) } : null), [exM, complete])
  const avgC = (key: MetricKey) => (complete.length ? meanOf(complete.map(d => d.v[key] as number)) : null)
  const exPair = useMemo(() => (pair.length ? pair.find(([a]) => a.id === pick) ?? [...pair].sort((x, y) => y[1].pa - x[1].pa)[0] : null), [pair, pick])
  const moveTto = useMemo(() => medianOf(pair.map(([a, b]) => Math.abs((b.v.tto as number) - (a.v.tto as number)))), [pair])
  const moveWoba = useMemo(() => medianOf(pairWoba.map(q => Math.abs(q[1] - q[0]))), [pairWoba])

  const control = (label: string, node: React.ReactNode) => (
    <label style={{ display: 'block', marginBottom: 12 }}>
      <span style={{ display: 'block', fontSize: 10, letterSpacing: '.12em', fontWeight: 700, color: C.mute, textTransform: 'uppercase', marginBottom: 4 }}>{label}</span>{node}
    </label>
  )
  const selStyle: React.CSSProperties = { width: '100%', padding: '8px 10px', border: `1px solid ${C.line}`, borderRadius: 6, background: '#fff', fontFamily: 'inherit', fontSize: 14, color: C.ink }

  const none = !inSeason.length
  const noComplete = complete.length < 30

  return (
    <div className="ttl-wrap">
      <style>{CSS}</style>
      <div className="ttl-main">
        <KpiStrip dots={inSeason} season={season} minPa={minPa} ttoCut={ttoCut} levelLabel={levelLabel} />
        <Tabs tabs={tabs} value={tab} onChange={setTab} urlSync={false} sticky={false} label="Three True Outcomes Lab sections" />
        <div style={{ marginTop: 18 }}>
          {loading ? <BaseTrot what={`${levelLabel} hitters`} /> : none ? <Empty>{level === 'mlb' ? <>No hitters with {minPa}+ plate appearances are stored for {season} yet.</> : <>No {levelLabel} hitters with {minPa}+ plate appearances are stored yet.</>}</Empty> : <>
          {tab === 'how' && <Explainer totals={totals} onGo={setTab} />}
          {tab === 'triangle' && (
            <div>
              <Q>Where do hitters land between strikeouts, walks and home runs, and what does each spot look like?</Q>
              <p className="ttl-cap">Painted by <b>{m.label}</b>: {m.what} Change the colouring, or mark the highest TTO shares, in the controls on the right.</p>
              <div className="ttl-hero">
                <Card>
                  <Triangle maxWidth={680} marks={ttoMarks} areas={areas} pinned={pinMarks} onCellClick={onCell}
                    dots={painted.map(d => ({ shares: d.shares, v: d.v[metric] as number, name: d.name, note: sample(d), id: d.id }))} baseline={base} spread={sd * 0.8} format={m.format} label={m.label}
                    me={me && me.v[metric] != null ? { shares: me.shares, name: me.name, tip: `${me.name}: ${m.format(me.v[metric] as number)} (${sample(me)})` } : null} />
                  <HeatLegend low="Below the average hitter" high="Above" />
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, margin: '8px 0 0', cursor: 'pointer' }}>
                    <input type="checkbox" checked={addMode} onChange={e => setAddMode(e.target.checked)} /> Keep earlier areas when I click (the same as holding Shift)
                  </label>
                  <ColourNote measure={m.label} why={WHY[metric]} sample={`${fmt(painted.length)} hitters with ${minPa}+ PA in ${season}. The link is the correlation between the measure and each corner's share of the three outcomes (−1 to 1; 0 is no link).`}
                    lead={lead == null ? <>There are too few hitters to say which corner it follows.</> : lead.weak
                      ? <>It follows no single corner closely: the strongest link is with {lead.name} share (r = {lead.r.toFixed(2)}).</>
                      : <>It follows <b>{lead.name} share</b> most: hitters with a higher {lead.name} share tend to have {lead.r > 0 ? 'a higher' : 'a lower'} {m.label.toLowerCase()} (r = {lead.r.toFixed(2)}).</>} />
                  <Foot>{fmt(painted.length)} hitters with {minPa}+ PA in {season}; average {m.label.toLowerCase()} {vals.length ? m.format(base) : '—'}. The triangle alone accounts for {pc(noComplete ? null : positionR2(painted, metric))} of the differences between hitters in it. A hitter is placed where his strikeouts, walks and home runs split. Colour is smoothed over hitters nearby; hover a hexagon for its number, click it to pin the hitters around it.</Foot>
                </Card>
                <AreaPanel pinned={pinned} top={topTto} metric={metric} focusId={pick} sort={pinSort} onSort={setPinSort} onFocus={setPick} onClear={clearPins} areaCount={areas.length} />
              </div>
              <LinkedCharts showScatter={level === 'mlb'} all={inSeason} pinned={pinned} me={me} ttoCut={ttoCut} league={leagueRates} />
              <details style={{ marginTop: 14 }}>
                <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: 14, color: C.orange, padding: '6px 0' }}>Key: where the three-true-outcomes hitters land</summary>
              <Card style={{ marginTop: 6 }}>
                <div className="ttl-key">
                  <div>
                    <p style={{ margin: '0 0 8px', fontSize: 13.5, lineHeight: 1.5, color: '#3d382f' }}>Position shows the <b>mix</b> of a hitter&apos;s three outcomes, not how often they happen. How often is <b>TTO share</b> (choose it above): the share of plate appearances that end in a strikeout, walk or home run.</p>
                    <ul className="ttl-zones">
                      <li><b>Top corner</b>: strikeouts are most of the three. Few walks, few homers.</li>
                      <li><b>Right edge</b>: strikeouts and home runs, hardly any walks. Swing hard, miss or connect.</li>
                      <li><b>Bottom edge</b>: walks and home runs, strikeouts rare. Patient power.</li>
                      <li><b>Left edge</b>: strikeouts and walks, little power. Patient without the homers.</li>
                      <li><b>Middle</b>: a balanced mix of the three.</li>
                      <li><b>Zoom</b>: no hitter is near 100% of any one outcome, so each axis starts at the lowest share anyone has. Corners mean &quot;the most of that outcome&quot;, not all of it.</li>
                    </ul>
                  </div>
                  <div>
                    <div className="ttl-k">Highest TTO share, {season} ({minPa}+ PA)</div>
                    <table className="ttl-tbl" style={{ minWidth: 0, marginTop: 4 }}>
                      <thead><tr><th>Hitter</th><th className="r">TTO</th><th className="r">K</th><th className="r">BB</th><th className="r">HR</th></tr></thead>
                      <tbody>{topTto.map(d => (
                        <tr key={d.id} className={d.id === pick ? 'me' : ''} onClick={() => setPick(d.id)}>
                          <td><b>{d.name}</b></td><td className="r hi">{pc(d.v.tto)}</td>
                          <td className="r">{Math.round(d.shares[0] * 100)}%</td><td className="r">{Math.round(d.shares[1] * 100)}%</td><td className="r">{Math.round(d.shares[2] * 100)}%</td>
                        </tr>))}</tbody>
                    </table>
                    <div className="ttl-s" style={{ marginTop: 6 }}>K, BB and HR here are each outcome&apos;s share of the three, so a row adds to 100%. Click a hitter to mark him on the triangle.</div>
                  </div>
                </div>
              </Card>
              </details>
              <Answer>Read the colours as neighbourhoods: hitters who live in the same corner of the triangle tend to look alike on whatever you paint it with. Switch to TTO share, then to wOBA, and see which one has a shape.</Answer>
            </div>
          )}
          {tab === 'measures' && (
            <div>
              <Q>Which measures follow a hitter&apos;s mix of strikeouts, walks and home runs, and which ignore it?</Q>
              <div className="ttl-mini">
                {MINI.map(k => {
                  const mm = METRIC[k], pts = inSeason.filter(d => d.v[k] != null), v = pts.map(d => d.v[k] as number), b = v.length ? meanOf(v) : 0, s = v.length ? sdOf(v) : 1
                  return (
                    <Card key={k} style={{ padding: 12, borderRadius: 6, cursor: 'pointer' }}>
                      <div role="button" tabIndex={0} aria-label={`Open ${mm.label} on the main triangle`} onClick={() => { setMetric(k); setTab('triangle') }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setMetric(k); setTab('triangle') } }}>
                      <div style={{ fontWeight: 800, fontSize: 14 }}>{mm.label}</div>
                      <Triangle dots={pts.map(d => ({ shares: d.shares, v: d.v[k] as number }))} baseline={b} spread={s * 0.8} format={mm.format} label={mm.label} mini />
                      <div style={{ fontSize: 12, color: C.mute }}>Triangle position tells <b style={{ color: C.orange }}>{pc(pts.length < 30 ? null : positionR2(pts, k))}</b> of it · {fmt(pts.length)} hitters</div>
                      <div style={{ fontSize: 11.5, color: C.orange, fontWeight: 700, marginTop: 4 }}>Open on the main triangle →</div>
                      </div>
                    </Card>
                  )
                })}
              </div>
              <Foot>Each triangle is coloured the same way: red above the average hitter, blue below. The percentage is how much of the measure a hitter&apos;s strikeout, walk and home run mix accounts for (a curved fit to the same {fmt(inSeason.length)} hitters, {season}; not tested on other hitters).</Foot>
              <Answer>A high percentage means the measure has a clear shape across the triangle. A low one means two hitters with the same mix can look very different on it.</Answer>
            </div>
          )}
          {tab === 'matters' && (noComplete ? <Empty>Fewer than 30 hitters have every measure at {minPa}+ PA in {season}.</Empty> : (
            <div>
              <Q>Out of 100 points of difference in wOBA between hitters, who explains what?</Q>
              <Glossary terms={[
                ['wOBA', 'A single number for how much a hitter produces per plate appearance: every way it can end (out, walk, single, home run…) counted by what it is worth.'],
                ['TTO share', 'The share of a hitter’s plate appearances that end in a strikeout, walk or home run.'],
                ['Share of the differences explained', 'Line the hitters up by wOBA. If you knew only certain facts about each, how much of the gaps between them could you close? 0 = none of it, 100 = all of it.'],
                ['Rate', 'Something per plate appearance: a 22% strikeout rate is 22 strikeouts in every 100 plate appearances.'],
              ]} />
              <Steps items={[
                <>We take the <b>{fmt(complete.length)} hitters</b> with {minPa}+ plate appearances in {season} and look at one thing: how far each hitter’s wOBA is from the average hitter’s ({w3(avgC('woba'))}).</>,
                <>Then we ask: if you only knew <i>some</i> facts about a hitter, how much of that gap could you work out? Each grid below is <b>100 squares = all of the differences in wOBA between these hitters</b>. Filled squares are the part those facts account for.</>,
                <>Compare the first two grids. They use the same three outcomes. Rolled into <b>one number</b> (TTO share) they account for <b>{pc(groupFits[0]?.r2 ?? null)}</b>. Kept as <b>three separate rates</b> they account for <b>{pc(groupFits[1]?.r2 ?? null)}</b>.</>,
                <>The last grid adds contact quality and batted-ball type: <b>{pc(all)}</b> together. The other <b>{all == null ? '—' : `${Math.round((1 - all) * 100)}%`}</b> is what none of these measures capture.</>,
              ]} />
              <Card>
                <div className="ttl-waf">
                  {groupFits.map((g, i) => g.r2 == null ? null : (
                    <div key={g.label}>
                      <Callout tone={i === 0 ? 'orange' : i === 1 ? 'good' : 'ink'}>{['Rolled into one number', 'Kept as three rates', 'Contact quality', 'Batted-ball type'][i] ?? ''}</Callout>
                      <Waffle share={g.r2} color={[C.faint, C.orange, C.ink, C.mute][i % 4]} label={g.label} />
                      <div style={{ fontWeight: 800, fontSize: 30, letterSpacing: '-.02em' }}>{Math.round(g.r2 * 100)}</div>
                      <div style={{ fontWeight: 700, fontSize: 12.5, lineHeight: 1.25 }}>{g.label}</div>
                    </div>
                  ))}
                  {all != null && <div><Callout tone="good">All measures</Callout><Waffle share={all} color={C.good} label="Everything together" /><div style={{ fontWeight: 800, fontSize: 30, letterSpacing: '-.02em' }}>{Math.round(all * 100)}</div><div style={{ fontWeight: 700, fontSize: 12.5 }}>Everything together</div></div>}
                </div>
                <Foot>Each grid is 100 squares; filled squares are the share of the differences in wOBA that group accounts for, for the same {fmt(complete.length)} hitters with {minPa}+ PA in {season}. wOBA is built from walks and home runs, so part of the three-rates grid is by construction.</Foot>
              </Card>
              {exM && exFit && exFit.three != null && exFit.tto != null && (
                <Example name={exM.name} sub={`${exM.team ?? ''} · ${fmt(exM.pa)} PA · ${season}${me && me.id === exM.id ? ' · the hitter you chose' : ' · the hitter with the most plate appearances (choose another under “Find a hitter”)'}`}
                  rows={[
                    { label: 'Strikeout rate', his: pc1(exM.v.k), league: pc1(avgC('k')) }, { label: 'Walk rate', his: pc1(exM.v.bb), league: pc1(avgC('bb')) }, { label: 'Home run rate', his: pc1(exM.v.hr), league: pc1(avgC('hr')) },
                    { label: 'TTO share', his: pc1(exM.v.tto), league: pc1(avgC('tto')) },
                    { label: 'What TTO share alone points to for wOBA', his: w3(exFit.tto), league: w3(avgC('woba')), note: 'from a straight-line fit across these hitters' },
                    { label: 'What the three rates point to for wOBA', his: w3(exFit.three), league: w3(avgC('woba')), note: 'same kind of fit, three rates instead of one' },
                    { label: 'His actual wOBA', his: w3(exM.v.woba), league: w3(avgC('woba')) },
                  ]}>
                  TTO share alone puts {exM.name} at {w3(exFit.tto)}, almost the same as the average hitter, because strikeouts pull it down while walks and home runs push it up. His three rates separately point to {w3(exFit.three)}. He actually produced {w3(exM.v.woba)}: {exM.v.woba != null && Math.abs(exM.v.woba - exFit.three) < 0.015 ? 'close to what his three rates point to.' : exM.v.woba != null && exM.v.woba > exFit.three ? 'above what his three rates point to, so something outside them (contact quality, for one) is helping.' : 'below what his three rates point to, so something outside them is holding it back.'}
                </Example>
              )}
              <div className="ttl-two">
                <Card title="Link with wOBA, measure by measure"><div className="ttl-s" style={{ marginBottom: 6 }}>For each measure alone: does it rise with wOBA?</div><BarList items={corrs} max={0.7} format={v => v.toFixed(2)} highlight={['Home run rate', 'Walk rate', 'Strikeout rate']} /><Foot>1.00 would be a perfect rising line, 0 no link, a minus sign means it falls as wOBA rises. {fmt(complete.length)} hitters, {minPa}+ PA, {season}.</Foot></Card>
                <Card title="What is lost when a group is left out"><div className="ttl-s" style={{ marginBottom: 6 }}>Remove one group of facts: how much does the “everything together” grid lose?</div><BarList items={drops} max={Math.max(0.05, ...drops.map(d => d.v))} format={v => `−${Math.round(v * 100)} pts`} highlight={drops.length ? [drops[0].label] : []} /><Foot>Everything together accounts for {pc(all)}; each bar is how many percentage points that falls when the group is removed. The longest bar is the group the others cannot stand in for.</Foot></Card>
              </div>
              <Answer>For these {fmt(complete.length)} hitters, strikeouts, walks and home runs kept as three rates account for <b>{pc(groupFits[1]?.r2 ?? null)}</b> of the differences in wOBA; rolled into a single TTO share they account for <b>{pc(groupFits[0]?.r2 ?? null)}</b>. Walks and home runs raise wOBA and strikeouts do not, so in one number they cancel. The three outcomes have to be read separately.</Answer>
              <TheMaths>Each grid is the R-squared of an ordinary least-squares straight-line fit of wOBA on that group of measures, over these same hitters; it describes these hitters and was not tested on others. “What is lost” refits the all-measures model without one group and reports how much is lost. “Link with wOBA” is the Pearson correlation of each measure with wOBA. Hitters missing any measure are left out of all three.</TheMaths>
            </div>
          ))}
          {tab === 'trait' && (
            <div>
              <Q>Is the mix of outcomes a trait of the hitter, or just a result that moves around?</Q>
              {!prev || pair.length < 30 ? <Empty>This needs {season - 1} data for the same hitters (30 or more with {minPa}+ PA in both years); {pair.length} found.</Empty> : (
                <>
                  <Glossary terms={[
                    ['Trait', 'Something a hitter keeps from one season to the next: his approach, his swing, his build.'],
                    ['Result', 'Something that moves around from season to season, with luck, opponents, parks and health as well as skill.'],
                    ['Correlation (r)', 'How closely two seasons line up. 1.00: every hitter keeps his exact place in the order. 0: last season says nothing about this one.'],
                    ['TTO share', 'The share of plate appearances that end in a strikeout, walk or home run.'],
                  ]} />
                  <Steps items={[
                    <>Each dot is <b>one hitter</b> with {minPa}+ plate appearances in both {season - 1} and {season}: {fmt(pair.length)} hitters. Left to right is {season - 1}, bottom to top is {season}.</>,
                    <>A hitter who did exactly the same both years sits on the <b>dotted line</b>. The tighter the cloud hugs it, the more the measure is a <b>lasting trait</b>.</>,
                    <>The big number under each chart is the correlation: <b>TTO share {rTto == null ? '—' : rTto.toFixed(2)}</b>, <b>wOBA {rWoba == null ? '—' : rWoba.toFixed(2)}</b>.</>,
                    <>Below, the same hitters are split into four equal groups by TTO share, with each group’s average wOBA. If wOBA climbs from the lowest group to the highest, a higher TTO share comes with more production.</>,
                  ]} />
                  <div className="ttl-two">
                    <Card title="TTO share, one season against the next"><Callout tone="orange">Hugs the line: a trait</Callout><PairScatter mark={exPair ? { at: [exPair[0].v.tto as number, exPair[1].v.tto as number], name: exPair[0].name } : null} pts={pairTto} axis="TTO share" format={v => `${Math.round(v * 100)}%`} label="TTO share" /><div className="ttl-big">{rTto == null ? '—' : rTto.toFixed(2)}</div><Foot>{season - 1} against {season}, the same {fmt(pair.length)} hitters. Dotted line = identical both years.</Foot></Card>
                    <Card title="wOBA, one season against the next"><Callout tone="ink">Scattered wide: moves around</Callout><PairScatter mark={exPair && exPair[0].v.woba != null && exPair[1].v.woba != null ? { at: [exPair[0].v.woba, exPair[1].v.woba], name: exPair[0].name } : null} pts={pairWoba} axis="wOBA" format={v => v.toFixed(3).replace(/^0/, '')} label="wOBA" /><div className="ttl-big">{rWoba == null ? '—' : rWoba.toFixed(2)}</div><Foot>{season - 1} against {season}, {fmt(pairWoba.length)} hitters.</Foot></Card>
                  </div>
                  {exPair && exPair[0].v.tto != null && exPair[1].v.tto != null && exPair[0].v.woba != null && exPair[1].v.woba != null && moveTto != null && moveWoba != null && (
                    <Example name={exPair[0].name} sub={`${exPair[0].team ?? ''} · ${fmt(exPair[0].pa)} PA in ${season - 1}, ${fmt(exPair[1].pa)} PA in ${season}${pick != null && exPair[0].id === pick ? ' · the hitter you chose' : ' · the hitter with the most plate appearances (choose another under “Find a hitter”)'}`}
                      rows={[
                        { label: `TTO share, ${season - 1}`, his: pc1(exPair[0].v.tto), league: '' }, { label: `TTO share, ${season}`, his: pc1(exPair[1].v.tto), league: '' },
                        { label: 'How far it moved', his: `${(Math.abs(exPair[1].v.tto - exPair[0].v.tto) * 100).toFixed(1)} pts`, league: `${(moveTto * 100).toFixed(1)} pts`, note: 'average column: the typical hitter’s move (the middle one)' },
                        { label: `wOBA, ${season - 1}`, his: w3(exPair[0].v.woba), league: '' }, { label: `wOBA, ${season}`, his: w3(exPair[1].v.woba), league: '' },
                        { label: 'How far it moved', his: `${Math.round(Math.abs(exPair[1].v.woba - exPair[0].v.woba) * 1000)} pts`, league: `${Math.round(moveWoba * 1000)} pts`, note: 'wOBA points; .001 = 1 pt' },
                      ]}>
                      {exPair[0].name}’s TTO share moved {(Math.abs(exPair[1].v.tto - exPair[0].v.tto) * 100).toFixed(1)} points between {season - 1} and {season}; the typical hitter’s moved {(moveTto * 100).toFixed(1)}. His wOBA moved {Math.round(Math.abs(exPair[1].v.woba - exPair[0].v.woba) * 1000)} points; the typical hitter’s moved {Math.round(moveWoba * 1000)}. He is the yellow dot on both charts.
                    </Example>
                  )}
                  {qs.length === 4 && (
                    <Card title="Do hitters with a higher TTO share produce more?" style={{ marginTop: 14 }}>
                      <div className="ttl-q">{qs.map((q, i) => <div key={i} className="ttl-stat"><div className="ttl-k">{['Lowest', 'Lower middle', 'Upper middle', 'Highest'][i]} share</div><div className="ttl-big">{q.avg.toFixed(3).replace(/^0/, '')}</div><div className="ttl-s">wOBA · {Math.round(q.lo * 100)}–{Math.round(q.hi * 100)}% of PA · {q.n} hitters</div></div>)}</div>
                      <Foot>Four equal groups of {fmt(complete.length)} hitters by TTO share, {season}; average wOBA of each group.</Foot>
                    </Card>
                  )}
                  <Answer>{rTto != null && rWoba != null && rTto - rWoba >= 0.15
                    ? <>TTO share is a <b>trait</b>: from {season - 1} to {season} it lines up at <b>{rTto.toFixed(2)}</b>, against <b>{rWoba.toFixed(2)}</b> for wOBA. A hitter keeps his mix of strikeouts, walks and home runs from year to year far more than he keeps his production, which moves around more. </>
                    : <>From {season - 1} to {season} TTO share lines up at <b>{rTto == null ? '—' : rTto.toFixed(2)}</b> and wOBA at <b>{rWoba == null ? '—' : rWoba.toFixed(2)}</b>; the two are close here, so this season does not separate trait from result clearly. </>}
                    {qs.length === 4 ? <>The four TTO-share groups average {w3(qs[0].avg)} (lowest) to {w3(qs[3].avg)} (highest) in wOBA, so a higher share {Math.abs(qs[3].avg - qs[0].avg) < 0.01 ? 'does not come with' : qs[3].avg > qs[0].avg ? 'comes with somewhat more' : 'comes with less'} production in {season}.</> : null}</Answer>
                  <TheMaths>The correlation is the Pearson r between a hitter’s figure in {season - 1} and in {season}, over hitters with {minPa}+ plate appearances in both. It says how well the order of hitters is kept, not whether any hitter improved. The typical move is the median absolute change across the same hitters. The four groups split this season’s hitters into equal quarters by TTO share and average their wOBA.</TheMaths>
                </>
              )}
            </div>
          )}
          {tab === 'board' && (
            <div>
              <Q>Every hitter, sorted by any measure.</Q>
              <div className="ttl-pills">{avail.map(x => <button key={x.key} type="button" aria-pressed={x.key === sort} onClick={() => { setSort(x.key); setShown(PAGE) }}>{x.label}</button>)}</div>
              <div className="ttl-tw"><table className="ttl-tbl"><thead><tr><th>#</th><th>Hitter</th><th className="r">PA</th><th className="r">K%</th><th className="r">BB%</th><th className="r">HR%</th><th className="r">TTO%</th><th className="r">wOBA</th><th className="r">Barrel%</th><th className="r">Batted balls</th></tr></thead>
                <tbody>{board.slice(0, shown).map((d, i) => (
                  <tr key={d.id} className={d.id === pick ? 'me' : ''} onClick={() => { setPick(d.id); setTab('triangle') }}>
                    <td className="m">{i + 1}</td><td><b>{d.name}</b> <span className="m">{d.team ?? ''}</span></td><td className="r">{fmt(d.pa)}</td>
                    {(['k', 'bb', 'hr', 'tto', 'woba', 'brl'] as MetricKey[]).map(k => <td key={k} className={`r${k === sort ? ' hi' : ''}`}>{d.v[k] == null ? '—' : METRIC[k].format(d.v[k] as number)}</td>)}
                    <td className="r">{fmt(d.bbe)}</td>
                  </tr>))}</tbody></table></div>
              {board.length > shown && <button type="button" className="ttl-more" onClick={() => setShown(s => s + PAGE)}>Show {Math.min(PAGE, board.length - shown)} more</button>}
              <Foot>{fmt(board.length)} hitters with {minPa}+ PA in {season}, sorted by {METRIC[sort].label.toLowerCase()}. Click a hitter to find him on the triangle.</Foot>
            </div>
          )}
          </>}
        </div>
      </div>
      <aside className="ttl-aside">
        <Card style={{ borderRadius: 6 }}>
          {control('Level', <select value={level} onChange={e => changeLevel(e.target.value as Level)} style={selStyle}>{LEVEL_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>)}
          {level !== 'mlb' && <div style={{ fontSize: 12, color: C.mute, margin: '-4px 0 12px', lineHeight: 1.45 }}>{levelLabel} carries strikeouts, walks and home runs only. Batted-ball measures and wOBA are MLB-only, so those tabs and colours are not offered here.</div>}
          {control('Season', <select value={season} onChange={e => { setSeason(Number(e.target.value)); setPick(null); clearPins() }} style={selStyle}>{(seasons.length ? seasons : [season]).map(s => <option key={s} value={s}>{s}</option>)}</select>)}
          {control('Minimum plate appearances', <select value={minPa} onChange={e => setMinPa(Number(e.target.value))} style={selStyle}>{MIN_PA_CHOICES.map(n => <option key={n} value={n}>{n}+ PA</option>)}</select>)}
          {control('Colour the triangle by', <select value={metric} onChange={e => setMetric(e.target.value as MetricKey)} style={selStyle}>{avail.map(x => <option key={x.key} value={x.key}>{x.label}</option>)}</select>)}
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, fontWeight: 700, margin: '0 0 12px', cursor: ttoCut == null ? 'not-allowed' : 'pointer' }}>
            <input type="checkbox" checked={showTto} disabled={ttoCut == null} onChange={e => setShowTto(e.target.checked)} style={{ marginTop: 3 }} />
            <span>Mark the top quarter by TTO share as dots{ttoCut != null ? ` (${pc(ttoCut)} or more)` : ''}</span>
          </label>
          {control('Find a hitter', <select value={pick ?? ''} onChange={e => setPick(e.target.value ? Number(e.target.value) : null)} style={selStyle}><option value="">None</option>{names.map(d => <option key={d.id} value={d.id}>{d.name} ({d.pa} PA)</option>)}</select>)}
          <div style={{ fontSize: 12, color: C.mute }}>{fmt(inSeason.length)} hitters shown{complete.length !== inSeason.length ? `; ${fmt(complete.length)} with every measure are used in the comparisons` : ''}.</div>
        </Card>
        <ProfileCard me={me} rankTto={me ? rankOf(me.id, 'tto') : null} rankMetric={me ? rankOf(me.id, metric) : null} metric={metric} of={inSeason.length} league={leagueMix} points={seasonPoints} onClear={() => setPick(null)} />
        <Card title="How to use" style={{ borderRadius: 6, marginTop: 12 }}>
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.5, color: C.mute }}>
            <li>Click a hexagon on the triangle to pin the hitters there; Shift-click adds another area.</li>
            <li>Click a name to see him in the profile and on the charts.</li>
            <li>Paint the triangle with TTO share, then with wOBA, from the colour control.</li>
            <li>Open Every measure to see which ones have a shape.</li>
            <li>What explains production says how much the three outcomes account for.</li>
            <li>Trait or result checks whether a hitter keeps his mix from year to year.</li>
          </ol>
        </Card>
      </aside>
    </div>
  )
}

const CSS = `
.ttl-wrap{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:28px;align-items:start}
.ttl-aside{position:sticky;top:76px}
.ttl-main{min-width:0}
.ttl-pills{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.ttl-pills button{font:inherit;font-weight:700;font-size:12.5px;padding:6px 12px;border:1px solid ${C.line};border-radius:6px;background:#fff;color:${C.mute};cursor:pointer}
.ttl-pills button[aria-pressed=true]{background:${C.ink};color:#fff;border-color:${C.ink}}
.ttl-pills button:focus-visible,.ttl-more:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.ttl-cap{font-size:13.5px;color:#5b5347;margin:0 0 12px;max-width:70ch}
.ttl-hero{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(320px,1fr);gap:14px;align-items:start}
.ttl-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:0 0 16px}
.ttl-kpi{background:#fff;border:1px solid ${C.line};border-radius:6px;padding:10px 12px;min-width:0}
.ttl-kv{font-size:26px;font-weight:800;letter-spacing:-.02em;line-height:1.1;margin-top:2px;font-variant-numeric:tabular-nums}
.ttl-ks{font-size:11.5px;color:${C.mute};margin-top:2px}
.ttl-charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;margin-top:14px}
.ttl-side{display:flex;flex-direction:column;gap:10px}
.ttl-stat{background:#fff;border:1px solid ${C.line};border-radius:6px;padding:12px 14px;min-width:0}
.ttl-k{font-size:10px;letter-spacing:.12em;font-weight:700;color:${C.mute};text-transform:uppercase}
.ttl-big{font-size:30px;font-weight:800;letter-spacing:-.02em;line-height:1.15;margin-top:2px;font-variant-numeric:tabular-nums}
.ttl-s{font-size:12px;color:${C.mute};margin-top:2px}
.ttl-li{font-size:13px;margin-top:5px}.ttl-li span{color:${C.faint};font-size:11.5px}
.ttl-mini{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
.ttl-waf{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:16px}
.ttl-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-top:14px}
.ttl-q{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.ttl-tw{overflow-x:auto;border:1px solid ${C.line};border-radius:6px;background:#fff}
.ttl-tbl{width:100%;border-collapse:collapse;font-size:13.5px;min-width:640px}
.ttl-tbl th{background:${C.soft};text-align:left;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:${C.mute};padding:8px 12px;font-weight:700;white-space:nowrap}
.ttl-tbl td{padding:8px 12px;border-top:1px solid ${C.line};white-space:nowrap;font-variant-numeric:tabular-nums}
.ttl-tbl tbody tr{cursor:pointer}.ttl-tbl tbody tr:hover,.ttl-tbl tr.me{background:#fffdf3}
.ttl-tbl .r{text-align:right}.ttl-tbl .m{color:${C.mute};font-size:12px}.ttl-tbl .hi{font-weight:800}
.ttl-key{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px}
.ttl-zones{margin:0;padding-left:18px;font-size:13px;line-height:1.55;color:#3d382f}
@media(max-width:800px){.ttl-key{grid-template-columns:1fr}}
.ttl-more{margin-top:12px;border:1px solid ${C.line};background:#fff;border-radius:6px;padding:7px 18px;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit}
@media(max-width:1000px){.ttl-wrap{grid-template-columns:1fr}.ttl-aside{position:static;order:-1}.ttl-hero{grid-template-columns:1fr}}
`
