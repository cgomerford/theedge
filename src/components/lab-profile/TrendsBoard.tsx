'use client'

// src/components/lab-profile/TrendsBoard.tsx
//
// The new Trends tab (George, 2026-12-23): eight everyday trends on straight point-to-point lines, with the moments that matter drawn as
// vertical markers. Two choices drive the chart: WHAT (the measure) and AGAINST (time, days of rest, and for Pro the conditions, splits, inside the game and inside the at-bat). Lines are never curved; a rolling
// window pools pitches. A point needs a minimum sample, and every number shows its count.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { C, SANS } from '@/components/team/ui'
import { fetchLabLog } from '@/lib/lab-log'
import { pitchColor } from '@/lib/mlb'
import type { PitcherPitchLog, RawPitch } from '@/lib/pitcher-pitch-log'
import { FACTORS, M, MARKER_LABEL, bucketsOf, dayLabel, fmt, markersOf, outingsOf, pearson, pool, rolled, type Cond, type Day, type Event, type Grain, type Marker, type MarkerKind, type Measure } from './trendsData'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

type Series = { key: string; name: string; color: string; m: Measure; filter?: (p: RawPitch) => boolean; share?: (p: RawPitch) => boolean }
type TrendKey = 'velo' | 'usage' | 'sequence' | 'release' | 'movement' | 'whiffs' | 'contact' | 'rest'
const TRENDS: { key: TrendKey; label: string; question: string; subs?: [string, string][] }[] = [
  { key: 'velo', label: 'Velocity', question: 'Is he throwing as hard as before?', subs: [['velo', 'Velocity'], ['spin', 'Spin']] },
  { key: 'usage', label: 'Pitch usage', question: 'What is he throwing more, and less?' },
  { key: 'sequence', label: 'Sequencing', question: 'How does he open a plate appearance, and how does he try to end it?', subs: [['first', 'First pitch'], ['two', 'Two strikes']] },
  { key: 'release', label: 'Release point', question: 'Is the ball leaving his hand from the same place?', subs: [['arm', 'Arm angle'], ['relz', 'Height'], ['relx', 'Side'], ['ext', 'Extension']] },
  { key: 'movement', label: 'Movement', question: 'Are his pitches moving the same way?', subs: [['ivb', 'Rise'], ['hb', 'Side break']] },
  { key: 'whiffs', label: 'Whiffs and strikes', question: 'Is he missing bats and finding the zone?', subs: [['whiff', 'Whiff'], ['csw', 'Called + swinging'], ['zone', 'Zone'], ['chase', 'Chase']] },
  { key: 'contact', label: 'Contact quality', question: 'How hard is he being hit?', subs: [['xwoba', 'xwOBA'], ['hard', 'Hard-hit'], ['ev', 'Exit speed']] },
  { key: 'rest', label: 'Days of rest', question: 'Does the time between outings show up in his work?', subs: [['velo', 'Velocity'], ['whiff', 'Whiff'], ['xwoba', 'xwOBA']] },
]
const MARKER_COLOR: Record<MarkerKind, string> = { allstar: C.ink, season: C.faint, arsenal: '#0284C7', shift: C.blue, il: C.bad, trade: C.good }

type Chart = 'line' | 'bars' | 'dots'
type Props = { id: number; name: string; isPro: boolean; events: Event[]; conditions: Record<string, Cond> | null }
const ALL = 'all'
// Watch rules available directly from each trend view (saved to Cloud SQL and evaluated on My x9Lab for every signed-in user)
const ALERTS: Partial<Record<TrendKey, { signal: string; label: string; pro: boolean; param: number | null }>> = {
  velo: { signal: 'speed_drop', label: 'Alert me if his fastball drops 1.5 mph in an outing', pro: false, param: 1.5 },
  usage: { signal: 'new_pitch', label: 'Alert me if he adds or drops a pitch', pro: false, param: null },
  movement: { signal: 'shape_drift', label: 'Alert me if a pitch drifts off its shape', pro: false, param: null },
  release: { signal: 'location', label: 'Alert me if his release point shifts outside its usual range', pro: false, param: null },
}

export default function TrendsBoard({ id, name, isPro, events, conditions }: Props) {
  const [log, setLog] = useState<PitcherPitchLog | null | 'loading'>('loading')
  const [season, setSeason] = useState<number | 'career'>('career')
  const [grainPick, setGrain] = useState<Grain | null>(null)
  const [roll, setRoll] = useState(1)
  const [trend, setTrend] = useState<TrendKey>('velo')
  const [sub, setSub] = useState<Partial<Record<TrendKey, string>>>({})
  const [against, setAgainst] = useState('time')
  const [chartPick, setChart] = useState<Chart | null>(null)
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [kinds, setKinds] = useState<Set<MarkerKind>>(new Set(['allstar', 'season', 'arsenal', 'shift', 'il', 'trade']))
  const [note, setNote] = useState<{ text: string; href: string; cta: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [savingAlert, setSavingAlert] = useState(false)

  useEffect(() => {
    let off = false
    const q = new URLSearchParams(window.location.search)
    fetchLabLog('pitcher', id, new Date().getUTCFullYear(), '&range=career').then(j => {
      if (off) return
      // Apply saved chart URL choices together with the loaded log so there is no cascading effect setState
      const t = TRENDS.find(x => x.key === q.get('t'))
      if (t) { setTrend(t.key); if (q.get('s')) setSub({ [t.key]: q.get('s')! }) }
      const f = FACTORS.find(x => x.key === q.get('x'))
      if (f && (isPro || !f.pro)) setAgainst(f.key)
      if (['line', 'bars', 'dots'].includes(q.get('k') ?? '')) setChart(q.get('k') as Chart)
      if (q.get('g')) setGrain(q.get('g') as Grain)
      if (q.get('r')) setRoll(Number(q.get('r')) || 1)
      if (q.get('h')) setHidden(new Set(q.get('h')!.split(',')))
      setLog(j)
      const y = q.get('y')
      if (j?.pitches.length) setSeason(y === 'career' ? 'career' : y ? Number(y) : Math.max(...j.pitches.map(p => Number(p.date.slice(0, 4)))))
    })
    return () => { off = true }
  }, [id, isPro])

  const all = useMemo(() => (log && log !== 'loading' ? outingsOf(log.pitches) : []), [log])
  const names = log && log !== 'loading' ? log.pitchNames : {}
  const years = useMemo(() => [...new Set(all.map(o => o.season))].sort((a, b) => b - a), [all])
  const career = season === 'career'
  const grain: Grain = grainPick && (career || grainPick !== 'season') ? grainPick : career ? 'month' : 'outing'
  const outings = useMemo(() => (career ? all : all.filter(o => o.season === season)), [all, season, career])
  // markers are found across the whole career (a change in April needs last September to be seen), then cut to what is on screen
  const markers = useMemo(() => markersOf(all, events, names).filter(k => career || (k.date.startsWith(String(season)) && k.kind !== 'season')), [all, events, season, career]) // eslint-disable-line react-hooks/exhaustive-deps -- names travels with all
  const types = useMemo(() => {
    const n = new Map<string, number>()
    for (const o of outings) for (const p of o.ps) if (p.pitchType) n.set(p.pitchType, (n.get(p.pitchType) ?? 0) + 1)
    const total = [...n.values()].reduce((a, b) => a + b, 0)
    return [...n].filter(([t, c]) => t !== 'PO' && t !== 'UN' && c / total >= 0.02).sort((a, b) => b[1] - a[1]).map(([t]) => t)
  }, [outings])
  const days = useMemo(() => new Map<string, Day>(all.map(o => [o.date, { rest: o.rest, c: conditions?.[o.date] ?? null }])), [all, conditions])
  const buckets = useMemo(() => rolled(bucketsOf(outings, grain, career), grain === 'outing' ? roll : 1), [outings, grain, career, roll])

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!log || log === 'loading' || !outings.length || !types.length) return null
    const def = TRENDS.find(t => t.key === trend)!
    const pick = sub[trend] ?? def.subs?.[0][0] ?? ''
    const series = seriesFor(trend, pick, types, names).filter(s => !hidden.has(s.key))
    if (!series.length) return null
    const psAll = outings.flatMap(o => o.ps)
    const trendSeries = series.slice(0, 3).map(s => ({
      label: s.name,
      color: s.color,
      points: buckets
        .map(b => {
          const r = read(b.ps, s)
          return r.v != null && r.n >= s.m.min ? { x: b.label, y: r.v } : null
        })
        .filter((pt): pt is { x: string; y: number } => pt != null),
    })).filter(s => s.points.length >= 2)
    const firstS = series[0]
    const firstPts = trendSeries[0]?.points ?? []
    const overallR = read(psAll, firstS)
    const latestPt = firstPts[firstPts.length - 1]
    const earliestPt = firstPts[0]
    const delta = latestPt && earliestPt ? latestPt.y - earliestPt.y : null
    const fmtY: 'pct' | 'velo' | 'woba' | 'num' =
      firstS.m.unit === '%' ? 'pct' : firstS.m.digits === 3 ? 'woba' : firstS.m.unit === 'mph' ? 'velo' : 'num'
    return {
      tabKey: `trends-${trend}`,
      tabLabel: `Trends · ${def.label}`,
      headline: `${def.question} (${career ? 'Career' : season} · ${outings.length} outings)`,
      season: career ? (years[0] ?? null) : season,
      sampleNote: `${psAll.length.toLocaleString('en-US')} tracked pitches across ${outings.length} outings · Baseball Savant`,
      kpis: [
        { label: `Latest ${firstS.name}`, value: latestPt ? fmt(firstS.m, latestPt.y) : fmt(firstS.m, overallR.v), sub: latestPt?.x, accent: 'blue' },
        { label: 'Window Avg', value: fmt(firstS.m, overallR.v), sub: `${overallR.n} sample` },
        { label: 'Change', value: delta != null ? `${delta >= 0 ? '+' : ''}${fmt(firstS.m, delta)}` : '–', sub: earliestPt ? `since ${earliestPt.x}` : undefined },
        { label: 'Outings', value: String(outings.length), sub: career ? `${years.length} seasons` : `${season} MLB` },
      ],
      visual: {
        kind: 'trend',
        title: `${def.label} trend (${career ? 'Career' : season})`,
        subtitle: `Straight point-to-point ${grain} averages (minimum sample enforced)`,
        formatY: fmtY,
        series: trendSeries.length ? trendSeries : [{ label: firstS.name, color: firstS.color, points: overallR.v != null ? [{ x: String(season), y: overallR.v }] : [] }],
      },
      highlights: series.slice(0, 3).map(s => {
        const r = read(psAll, s)
        return { label: s.name, value: fmt(s.m, r.v), tone: s.key === firstS.key ? 'blue' as const : 'ink' as const }
      }),
    }
  }, [log, outings, types, trend, sub, names, hidden, buckets, career, season, years, grain])
  useTabShareCard(shareSpec)

  if (log === 'loading') return <div className="tr-empty" style={{ fontFamily: SANS }}>Loading every outing… a long career can take up to a minute the first time.<style>{CSS}</style></div>
  if (!log || !all.length) return <div className="tr-empty" style={{ fontFamily: SANS }}>No regular-season pitches to draw trends from.<style>{CSS}</style></div>

  const def = TRENDS.find(t => t.key === trend)!
  const pick = sub[trend] ?? def.subs?.[0][0] ?? ''
  const factor = FACTORS.find(f => f.key === against)!
  const series = seriesFor(trend, pick, types, names)
  const visible = series.filter(s => !hidden.has(s.key))
  const first = series[0]?.m
  const shareView = trend === 'usage' || trend === 'sequence'
  const overTime = factor.key === 'time'
  const chartOptions: [Chart, string][] = [['line', 'Line'], ['bars', 'Bars'], ...(factor.numeric ? [['dots', 'Dots, one per outing'] as [Chart, string]] : [])]
  const chart: Chart = chartPick && chartOptions.some(([k]) => k === chartPick) ? chartPick : overTime || factor.ordered ? 'line' : 'bars'

  const values = (ps: RawPitch[]) => Object.fromEntries(series.flatMap(s => { const r = read(ps, s); return [[s.key, r.v != null && r.n >= s.m.min ? r.v : null], [`${s.key}~n`, r.n]] })) as Record<string, number | null>
  const pitches = outings.flatMap(o => o.ps)
  const rows = overTime
    ? buckets.map(b => ({ label: b.label, ps: b.ps, outings: b.outings }))
    : factor.groups.map(([label, test]) => { const ps = pitches.filter(p => test(p, days.get(p.date)!)); return { label, ps, outings: new Set(ps.map(p => p.date)).size } }).filter(g => g.ps.length)
  const data: Record<string, string | number | null>[] = rows.map(r => ({ label: r.label, ...values(r.ps) }))
  const overall = values(pitches)
  // one dot per outing: the factor's number across, the measure up
  const dots = chart === 'dots' && factor.numeric ? visible.map(s => ({ s, points: outings.flatMap(o => { const x = factor.numeric!.of(days.get(o.date)!), r = read(o.ps, s); return x != null && r.v != null && r.n >= s.m.min ? [{ x, y: r.v, date: o.date, n: r.n }] : [] }) })) : []

  // a marker sits on the first point at or after its date
  const at = (date: string) => { const key = grain === 'outing' ? date : grain === 'month' ? date.slice(0, 7) : date.slice(0, 4); return buckets.find(b => b.key >= key)?.label }
  const shown = overTime ? markers.filter(k => kinds.has(k.kind)) : []
  const lines = [...new Map(shown.map(k => [at(k.date), shown.filter(x => at(x.date) === at(k.date))])).entries()].filter(([x]) => x)
  const present = overTime ? [...new Set(markers.map(k => k.kind))] : []
  // too many to label with words: number them (the list below carries the same numbers) and leave the calendar lines unlabelled
  const dense = lines.length > 6
  const listed = shown.filter(k => k.kind !== 'season' && k.kind !== 'allstar')
  const numberOf = new Map(listed.map((k, i) => [k, i + 1]))
  let slot = 0
  const tags = lines.map(([x, ks]) => {
    const own = ks.filter(k => numberOf.has(k))
    const text = dense ? own.map(k => numberOf.get(k)).join('·') : ks.length > 2 ? `${ks[0].short} +${ks.length - 1}` : ks.map(k => k.short).join(' ')
    return { x, ks, lead: own[0] ?? ks[0], text, low: text ? slot++ % 2 === 1 : false }
  })
  const toggle = <T,>(set: Set<T>, v: T) => { const n = new Set(set); if (n.has(v)) n.delete(v); else n.add(v); return n }
  const choose = (t: TrendKey) => { setTrend(t); setNote(null); if (t === 'rest') setAgainst('rest'); else if (trend === 'rest') setAgainst('time') }

  const what = `${def.label}${def.subs ? ` (${def.subs.find(([k]) => k === pick)?.[1]?.toLowerCase()})` : ''}`
  const title = `${what} ${overTime ? 'over time' : `by ${factor.label.toLowerCase()}`}, ${career ? 'career' : season}`
  const tick = (v: number) => (first?.digits === 3 ? v.toFixed(3).replace(/^0\./, '.') : first?.digits === 2 ? v.toFixed(2) : String(Math.round(v * 10) / 10))

  // Summary strip: latest point vs whole-window average for each visible series
  const latestStrip = visible
    .slice(0, 5)
    .map(s => {
      const lastRow = [...data].reverse().find(r => r[s.key] != null)
      const latestVal = typeof lastRow?.[s.key] === 'number' ? (lastRow[s.key] as number) : null
      const avgVal = overall[s.key] ?? null
      const delta = latestVal != null && avgVal != null ? latestVal - avgVal : null
      return { s, latestVal, avgVal, delta, lastLabel: typeof lastRow?.label === 'string' ? lastRow.label : null }
    })
    .filter(x => x.avgVal != null)

  const summaryLine = latestStrip
    .slice(0, 2)
    .map(x => `${x.s.name}: ${fmt(x.s.m, x.latestVal ?? x.avgVal)} (avg ${fmt(x.s.m, x.avgVal)})`)
    .join(' · ')

  const save = async () => {
    if (saving) return
    setSaving(true)
    try {
      const q = new URLSearchParams({
        t: trend,
        x: against,
        k: chart,
        y: String(season),
        g: grain,
        r: String(roll),
        ...(pick ? { s: pick } : {}),
        ...(hidden.size ? { h: [...hidden].join(',') } : {}),
      })
      const res = await fetch('/api/me/saved-charts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: id,
          playerName: name,
          title,
          query: q.toString(),
          path: typeof window !== 'undefined' ? window.location.pathname : `/mlb/lab/pitching-lab/${id}/trends`,
          summary: summaryLine || undefined,
        }),
      }).catch(() => null)
      const json = (await res?.json().catch(() => null)) as { error?: string; existing?: boolean } | null
      if (res?.ok) {
        setNote({
          text: json?.existing ? 'Already saved to My x9Lab.' : 'Saved to My x9Lab.',
          href: '/me#saved-charts',
          cta: 'View on My x9Lab',
        })
      } else {
        setNote({
          text: json?.error ?? 'Could not save this chart right now.',
          href: res?.status === 401 ? '/login' : '/me',
          cta: res?.status === 401 ? 'Sign in' : '',
        })
      }
    } finally {
      setSaving(false)
    }
  }
  const alertDef = ALERTS[trend]
  const addAlert = async () => {
    if (!alertDef || savingAlert) return
    setSavingAlert(true)
    try {
      const res = await fetch('/api/me/watch-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope: 'player',
          playerId: id,
          playerName: name,
          signal: alertDef.signal,
          param: alertDef.param,
          delivery: 'bell',
        }),
      }).catch(() => null)
      const json = (await res?.json().catch(() => null)) as { error?: string } | null
      if (res?.ok) {
        setNote({
          text: 'Alert active on My x9Lab. Tracked automatically against his latest outing.',
          href: '/me#alerts-builder',
          cta: 'Open Alerts on My x9Lab',
        })
      } else {
        setNote({
          text: json?.error ?? 'Could not save this alert right now.',
          href: res?.status === 401 ? '/login' : '/me',
          cta: res?.status === 401 ? 'Sign in' : '',
        })
      }
    } finally {
      setSavingAlert(false)
    }
  }

  return (
    <div className="tr" style={{ fontFamily: SANS }}>
      <style>{CSS}</style>
      <section className="tr-card">
        <h2>{name}: trends</h2>
        <nav className="tr-tabs" aria-label="Trends">{TRENDS.map(t => <button key={t.key} type="button" aria-pressed={trend === t.key} onClick={() => choose(t.key)}>{t.label}</button>)}</nav>
        <p className="tr-q">{def.question}</p>
        <div className="tr-bar">
          {def.subs && <Seg label="Show" items={def.subs} value={pick} set={v => setSub({ ...sub, [trend]: v })} />}
          <label>Against
            <select value={against} onChange={e => { setAgainst(e.target.value); setChart(null) }}>
              {FACTORS.map(f => <option key={f.key} value={f.key} disabled={f.pro && !isPro}>{f.label}{f.pro && !isPro ? ' (Pro)' : ''}</option>)}
            </select>
          </label>
          <label>Window
            <select value={String(season)} onChange={e => { setSeason(e.target.value === 'career' ? 'career' : Number(e.target.value)); setGrain(null) }}>
              <option value="career">Career</option>
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
          <Seg label="Chart" items={chartOptions} value={chart} set={v => setChart(v as Chart)} />
          {overTime && <Seg label="One point per" items={career ? [['outing', 'Outing'], ['month', 'Month'], ['season', 'Season']] : [['outing', 'Outing'], ['month', 'Month']]} value={grain} set={v => setGrain(v as Grain)} />}
          {overTime && grain === 'outing' && <Seg label="Rolling" items={[['1', 'Off'], ['3', '3'], ['5', '5']]} value={String(roll)} set={v => setRoll(Number(v))} />}
        </div>

        <div className="tr-legend">
          <span>Pitches:</span>
          {series.map(s => <button key={s.key} type="button" aria-pressed={!hidden.has(s.key)} onClick={() => setHidden(toggle(hidden, s.key))}><i style={{ background: s.color }} />{s.name}</button>)}
        </div>
        {latestStrip.length > 0 && (
          <div className="tr-kpis">
            {latestStrip.map(x => (
              <div key={x.s.key} className="tr-kpi">
                <span className="tr-kl">
                  <i style={{ background: x.s.color }} />
                  {x.s.name}
                </span>
                <b>{fmt(x.s.m, x.latestVal ?? x.avgVal)}</b>
                <small>
                  {x.lastLabel ? `${x.lastLabel} · ` : ''}avg {fmt(x.s.m, x.avgVal)}
                  {x.delta != null
                    ? ` (${x.delta >= 0 ? '+' : '-'}${x.s.m.digits === 3 ? Math.abs(x.delta).toFixed(3).replace(/^0\./, '.') : Math.abs(x.delta).toFixed(x.s.m.digits)})`
                    : ''}
                </small>
              </div>
            ))}
          </div>
        )}
        <div className="tr-plot">
        <div className="tr-chart" style={{ minWidth: chart === 'bars' && !shareView ? data.length * visible.length * 9 + 60 : undefined }}>
          <ResponsiveContainer width="100%" height="100%">
            {chart === 'dots' ? (
              <ScatterChart margin={{ top: 16, right: 16, bottom: 22, left: 0 }}>
                <CartesianGrid stroke={C.line} />
                <XAxis type="number" dataKey="x" name={factor.numeric!.label} domain={['auto', 'auto']} tick={{ fontSize: 11, fill: C.mute }} tickLine={false} axisLine={{ stroke: C.lineStrong }} label={{ value: factor.numeric!.label, position: 'bottom', fontSize: 11, fill: C.mute }} />
                <YAxis type="number" dataKey="y" domain={['auto', 'auto']} tick={{ fontSize: 11, fill: C.mute }} tickLine={false} axisLine={false} width={46} tickFormatter={tick} />
                <Tooltip content={<DotTip m={first} />} />
                {dots.map(d => <Scatter key={d.s.key} name={d.s.name} data={d.points} fill={d.s.color} isAnimationActive={false} />)}
              </ScatterChart>
            ) : (
              <ComposedChart data={data} margin={{ top: overTime ? 36 : 16, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={C.line} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.mute }} tickLine={false} axisLine={{ stroke: C.lineStrong }} minTickGap={overTime ? 24 : 4} />
                <YAxis domain={chart === 'bars' ? [0, shareView ? 100 : 'auto'] : ['auto', 'auto']} allowDataOverflow={chart === 'bars' && shareView} tick={{ fontSize: 11, fill: C.mute }} tickLine={false} axisLine={false} width={46} tickFormatter={tick} />
                <Tooltip content={<Tip series={visible} markers={lines} />} />
                {tags.map(t => <ReferenceLine key={t.x} x={t.x} stroke={MARKER_COLOR[t.lead.kind]} strokeDasharray={t.lead.kind === 'season' ? undefined : '4 3'} strokeWidth={t.lead.kind === 'season' || !t.text ? 1 : 1.5} strokeOpacity={t.text ? 1 : 0.35} label={t.text ? <Tag text={t.text} color={MARKER_COLOR[t.lead.kind]} low={t.low} /> : undefined} />)}
                {chart === 'bars'
                  ? visible.map(s => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} stackId={shareView ? 'mix' : undefined} isAnimationActive={false} />)
                  : visible.map(s => <Line key={s.key} type="linear" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={s.key === ALL ? 3 : 2} strokeDasharray={s.key === ALL ? '7 3' : undefined} dot={data.length <= 45 ? { r: 3, fill: s.color, strokeWidth: 0 } : false} activeDot={{ r: 5 }} connectNulls={false} isAnimationActive={false} />)}
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>
        </div>
        {chart === 'dots' && (
          <details className="tr-r">
            <summary><span>How closely the dots line up</span>{dots.map(d => { const r = pearson(d.points.map(p => [p.x, p.y])); return <b key={d.s.key}><i style={{ background: d.s.color }} />{r == null ? '—' : `r ${r >= 0 ? '+' : '−'}${Math.abs(r).toFixed(2)}`} <small>{d.points.length} outings{d.points.length < 30 ? ', small sample' : ''}</small></b> })}<em>Show math</em></summary>
            <p>r is the Pearson correlation between “{factor.numeric!.label.toLowerCase()}” and {what.toLowerCase()} across outings. It runs from −1 to +1; near 0 means the two do not move together. It needs at least 10 outings, and each outing needs {first?.min} {first?.of}. It describes these outings and does not show that one causes the other.</p>
          </details>
        )}
        {present.length > 0 && (
          <div className="tr-keys">
            <span>Markers:</span>
            {present.map(k => <button key={k} type="button" aria-pressed={kinds.has(k)} onClick={() => setKinds(toggle(kinds, k))}><i style={{ background: MARKER_COLOR[k] }} />{MARKER_LABEL[k]}</button>)}
          </div>
        )}
        <div className="tr-act">
          <button type="button" className="tr-save" disabled={saving} onClick={save}>
            {saving ? 'Saving...' : 'Save chart to My x9Lab'}
          </button>
          {alertDef && (
            <button type="button" disabled={savingAlert} onClick={addAlert}>
              {savingAlert ? 'Saving alert...' : alertDef.label}
            </button>
          )}
          {note && (
            <span role="status" className="tr-note">
              {note.text}{' '}
              {note.cta && <Link href={note.href}>{note.cta}</Link>}
            </span>
          )}
        </div>
        <p className="tr-src">Regular season. A point needs a minimum sample ({series[0]?.share ? '15 pitches' : `${first?.min} ${first?.of}`}), so a gap means too few. {overTime && roll > 1 && grain === 'outing' ? `Each point pools the last ${roll} outings of that season. ` : ''}{series.some(s => s.key === ALL) ? '“All pitches” averages everything he threw, so it also moves when his mix changes. ' : ''}{factor.weather ? 'Conditions are MLB’s game-day record. ' : ''}{factor.key === 'rest' ? 'Rest is the full days off since his previous outing in the same season. ' : ''}Lines join the points and project nothing.</p>
      </section>

      <Compare head={overTime ? 'Point' : factor.label} rows={rows} series={visible} values={values} overall={overall} />
      <Markers list={shown} numberOf={dense ? numberOf : null} />
      {!isPro && (
        <section className="tr-card">
          <h3>Go deeper <span className="tr-pro">PRO</span></h3>
          <ul className="tr-ul">
            <li>Conditions: day or night, temperature, wind, sky, roof, grass or turf</li>
            <li>Splits: home and road, left and right-handed hitters</li>
            <li>Inside the game and the at-bat: inning, time through the order, pitch number, count</li>
          </ul>
          <Link className="tr-go" href="/pricing">See Pro</Link>
        </section>
      )}
    </div>
  )
}

/** The numbers behind the chart: a row per group, a column per pitch, each with its distance from his figure across the whole window. */
function Compare({ head, rows, series, values, overall }: { head: string; rows: { label: string; ps: RawPitch[]; outings: number }[]; series: Series[]; values: (ps: RawPitch[]) => Record<string, number | null>; overall: Record<string, number | null> }) {
  const [open, setOpen] = useState(false)
  const list = open ? rows : rows.slice(0, 12)
  const diff = (m: Measure, d: number) => `${d >= 0 ? '+' : '−'}${m.digits === 3 ? Math.abs(d).toFixed(3).replace(/^0\./, '.') : Math.abs(d).toFixed(m.digits)}`
  return (
    <section className="tr-card">
      <h3>The numbers</h3>
      <div className="tr-scroll">
        <table>
          <thead><tr><th>{head}</th><th>Outings</th><th>Pitches</th>{series.map(s => <th key={s.key}><i style={{ background: s.color }} /> {s.name}</th>)}</tr></thead>
          <tbody>
            {list.map(r => { const v = values(r.ps); return (
              <tr key={r.label}><td>{r.label}</td><td>{r.outings}</td><td>{r.ps.length.toLocaleString('en-US')}</td>
                {series.map(s => <td key={s.key} title={`${v[`${s.key}~n`] ?? 0} ${s.share ? 'pitches' : s.m.of}`}>{fmt(s.m, v[s.key])}{v[s.key] != null && overall[s.key] != null && <small> {diff(s.m, v[s.key]! - overall[s.key]!)}</small>}</td>)}
              </tr>
            ) })}
            <tr className="tr-all"><td>Whole window</td><td /><td />{series.map(s => <td key={s.key}>{fmt(s.m, overall[s.key])}</td>)}</tr>
          </tbody>
        </table>
      </div>
      {rows.length > 12 && <button type="button" className="tr-more" onClick={() => setOpen(v => !v)}>{open ? 'Show fewer' : `Show all ${rows.length}`}</button>}
      <p className="tr-src">The small figure is the difference from his whole-window number. A dash means too few pitches to show. Days differ in many ways at once (opponent, park, time of year), so a difference here does not show a cause.</p>
    </section>
  )
}

function DotTip({ active, payload, m }: { active?: boolean; payload?: { name?: string; payload: { x: number; y: number; date: string; n: number } }[]; m?: Measure }) {
  const p = payload?.[0]?.payload
  if (!active || !p || !m) return null
  return <div className="tr-tip"><b>{dayLabel(p.date, true)}</b><div>{fmt(m, p.y)} <small>{p.n} {m.of}</small></div><div><small>across: {p.x}</small></div></div>
}

/** A series reads either the average of a measure over one pitch type, or a share of the pitches. */
function read(ps: RawPitch[], s: Series): { v: number | null; n: number } {
  const set = s.filter ? ps.filter(s.filter) : ps
  if (!s.share) return pool(set, s.m.per)
  return { v: set.length >= 15 ? (set.filter(s.share).length / set.length) * 100 : null, n: set.length }
}
function seriesFor(trend: TrendKey, pick: string, types: string[], names: Record<string, string>): Series[] {
  const base = (t: string) => ({ key: t, name: names[t] ?? t, color: pitchColor(t) })
  const shareM: Measure = { key: 'share', label: 'Share', unit: '%', digits: 1, min: 15, of: 'pitches', per: () => [0, 0] }
  const share = (filter?: (p: RawPitch) => boolean) => types.map(t => ({ ...base(t), m: shareM, filter, share: (p: RawPitch) => p.pitchType === t }))
  // shares of the mix: "all pitches" would always be 100%, so it is not offered
  if (trend === 'usage') return share()
  if (trend === 'sequence') return share(pick === 'two' ? p => p.strikes === 2 : p => p.balls === 0 && p.strikes === 0)
  // every other trend offers the same buttons: all pitches together, then each pitch
  return [{ key: ALL, name: 'All pitches', color: C.ink, m: M[pick] }, ...types.map(t => ({ ...base(t), m: M[pick], filter: (p: RawPitch) => p.pitchType === t }))]
}

/** A marker's label above its line; neighbours alternate height so they do not collide. */
function Tag({ text, color, low, viewBox }: { text: string; color: string; low: boolean; viewBox?: { x?: number; y?: number } }) {
  return <text x={viewBox?.x ?? 0} y={(viewBox?.y ?? 0) - (low ? 5 : 19)} textAnchor="middle" fontSize={10} fontWeight={800} fill={color}>{text}</text>
}

function Seg({ label, items, value, set }: { label: string; items: [string, string][]; value: string; set: (v: string) => void }) {
  return <div className="tr-seg" role="group" aria-label={label}><span>{label}</span>{items.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)}>{l}</button>)}</div>
}

function Tip({ active, payload, label, series, markers }: { active?: boolean; label?: string; payload?: { payload: Record<string, number | null> }[]; series: Series[]; markers: [string | undefined, Marker[]][] }) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  const here = markers.find(([x]) => x === label)?.[1] ?? []
  return (
    <div className="tr-tip">
      <b>{label}</b>
      {series.map(s => <div key={s.key}><i style={{ background: s.color }} />{s.name} <b>{fmt(s.m, row[s.key] as number | null)}</b> <small>{row[`${s.key}~n`] ?? 0}</small></div>)}
      {here.map((k, i) => <em key={i}>{k.title}</em>)}
    </div>
  )
}

function Markers({ list, numberOf }: { list: Marker[]; numberOf: Map<Marker, number> | null }) {
  const [all, setAll] = useState(false)
  const rows = list.filter(k => k.kind !== 'season').reverse()
  if (!rows.length) return null
  return (
    <section className="tr-card">
      <h3>What the markers are</h3>
      {rows.slice(0, all ? rows.length : 8).map(k => (
        <details key={`${k.kind}${k.date}${k.title}`}>
          <summary><i style={{ background: MARKER_COLOR[k.kind] }} /><span>{dayLabel(k.date, true)}</span><b>{numberOf?.has(k) ? `${numberOf.get(k)}. ` : ''}{k.title}</b><em>Show math</em></summary>
          <p>{k.rule}</p>
          <dl>{k.math.map(([a, b], i) => <div key={i}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
        </details>
      ))}
      {rows.length > 8 && <button type="button" className="tr-more" onClick={() => setAll(v => !v)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}
    </section>
  )
}

const CSS = `
.tr{display:grid;gap:16px;font-variant-numeric:tabular-nums;color:${C.ink}}
.tr-empty{padding:48px 16px;text-align:center;font-size:13px;color:${C.mute}}
.tr-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;min-width:0}
.tr h2{margin:0;font-size:22px;font-weight:800}.tr h3{margin:0 0 8px;font-size:18px;font-weight:700}
.tr button,.tr select{font:inherit;font-size:13px;font-weight:700;color:${C.ink};background:${C.card};min-height:44px;border:1px solid ${C.lineStrong};border-radius:6px;padding:0 12px;cursor:pointer}
.tr button:focus-visible,.tr select:focus-visible,.tr summary:focus-visible{outline:2px solid ${C.blue};outline-offset:2px}
.tr-bar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:12px 0}
.tr-bar label{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:${C.mute}}
.tr-seg{display:flex;align-items:center;gap:2px;background:${C.sand};border-radius:6px;padding:3px;width:fit-content;max-width:100%;overflow-x:auto}
.tr-seg>span{font-size:11px;font-weight:600;color:${C.mute};padding:0 8px;white-space:nowrap}
.tr .tr-seg button{border-color:transparent;background:none;white-space:nowrap;min-width:44px}.tr .tr-seg button[aria-pressed=true]{background:${C.card};border-color:${C.line};color:${C.blueText}}
.tr-tabs{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid ${C.line};margin-top:4px}
.tr .tr-tabs button{border:0;border-bottom:3px solid transparent;border-radius:0;background:none;white-space:nowrap}.tr .tr-tabs button[aria-pressed=true]{border-bottom-color:${C.blue};color:${C.blueText}}
.tr-q{margin:10px 0;font-size:13px;color:${C.body}}
.tr-legend,.tr-keys{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:10px}.tr-keys span{font-size:12px;font-weight:600;color:${C.mute}}
.tr-legend button,.tr-keys button{display:inline-flex;align-items:center;gap:6px}
.tr-legend button[aria-pressed=false],.tr-keys button[aria-pressed=false]{opacity:.45}
.tr i{display:inline-block;width:9px;height:9px;border-radius:2px;flex:none}
.tr-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-top:10px;padding:10px 0;border-top:1px solid ${C.line};border-bottom:1px solid ${C.line}}
.tr-kpi{display:flex;flex-direction:column;gap:2px;min-width:0}
.tr-kl{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;color:${C.body}}
.tr-kpi b{font-size:19px;font-weight:800;line-height:1.15;color:${C.ink}}
.tr-kpi small{font-size:10.5px;color:${C.mute}}
.tr-plot{overflow-x:auto;margin-top:8px}.tr-chart{height:400px}
.tr-legend>span{font-size:12px;font-weight:600;color:${C.mute}}
.tr-act{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px;padding-top:12px;border-top:1px solid ${C.line}}
.tr .tr-save{background:${C.blue};border-color:${C.blue};color:#fff}
.tr button:disabled{opacity:.5;cursor:default}
.tr-note{font-size:13px;font-weight:700;color:${C.ink}}.tr-note a{color:${C.blueText};text-decoration:underline}
.tr .tr-r summary{flex-wrap:wrap}.tr .tr-r summary b{flex:none;display:inline-flex;align-items:center;gap:6px}.tr .tr-r summary small{font-weight:400;color:${C.mute}}.tr .tr-r summary em{margin-left:auto}
.tr td small{color:${C.mute}}.tr th i{vertical-align:-1px}.tr tr.tr-all td{font-weight:800;border-top:2px solid ${C.lineStrong}}
.tr-src{margin:10px 0 0;font-size:11px;color:${C.faint};line-height:1.5}
.tr-tip{background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px;padding:8px 10px;font-size:12px;max-width:260px}
.tr-tip div{display:flex;gap:6px;align-items:center}.tr-tip small{color:${C.faint}}.tr-tip em{display:block;margin-top:4px;font-style:normal;font-weight:800;color:${C.blueText}}
.tr details{border-bottom:1px solid ${C.line}}
.tr summary{display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer;font-size:13px;list-style:none}.tr summary span{color:${C.mute};min-width:78px;font-size:12px}.tr summary b{flex:1;font-weight:700}.tr summary em{font-style:normal;font-size:12px;font-weight:700;color:${C.blueText}}
.tr details p{margin:0 0 8px;font-size:12px;color:${C.body}}.tr details dl{margin:0 0 10px;display:grid;gap:4px}.tr details dl div{display:flex;gap:10px;font-size:12px}.tr details dt{color:${C.mute};min-width:120px}.tr details dd{margin:0;font-weight:700}
.tr .tr-more{margin-top:10px}
.tr-scroll{overflow-x:auto;margin-top:10px}.tr table{width:100%;border-collapse:collapse;font-size:12px}.tr th,.tr td{padding:8px 6px;text-align:right;border-bottom:1px solid ${C.line};white-space:nowrap}
.tr th:first-child,.tr td:first-child{text-align:left;position:sticky;left:0;background:inherit}.tr tr{background:${C.card}}.tr thead th{font-size:11px;color:${C.mute};font-weight:600}.tr tbody tr:nth-child(even){background:${C.soft}}.tr td.thin{color:${C.faint}}
.tr-pro{font-size:10px;font-weight:800;letter-spacing:.1em;color:${C.blueText};border:1px solid ${C.blue};border-radius:6px;padding:2px 6px;vertical-align:2px}
.tr-ul{margin:0 0 12px;padding-left:18px;font-size:13px;color:${C.body};line-height:1.8}
.tr-go{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:6px;background:${C.blue};color:#fff;font-size:13px;font-weight:800;text-decoration:none}
@media(max-width:600px){.tr-chart{height:300px}.tr-card{padding:12px}}
`
