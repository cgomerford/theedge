'use client'

// src/components/lab-profile/ArsenalBoard.tsx
//
// The pitcher Arsenal tab in the new frame. Three views: every pitch side by side, one pitch in depth, and when he throws what.
// Labels, numbers and samples only. The release figure, spin and flight, and season-by-season table are the Arsenal dashboard's own.
import { useEffect, useMemo, useState } from 'react'
import { C } from '@/components/team/ui'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import { FlightPanel, ReleasePanel, ARS_CSS } from '@/components/pitching-lab/dashboard/ArsenalDashboard'
import { DASH_CSS } from '@/components/pitching-lab/dashboard/dashStyles'
import ArsenalCompare, { type SeasonLine, type VsSlot } from './ArsenalCompare'
import ArsenalUsage from './ArsenalUsage'
import type { RunValues } from '@/lib/lab-profile/arsenal-context'   // types only
import { labJson } from '@/lib/lab-log'
import { summarizeLog, THIN_PITCHES, type PitchSummary } from '@/lib/pitching-lab/dashboard'
import { realPitches } from '@/lib/pitching-lab/arsenal'
import { agg, fromPitcherLog, type P } from '@/lib/lab-profile/stats'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { ZONES13, zone13Name, type Zone13 } from '@/lib/lab-profile/zone13'
import type { PitcherPitchLog } from '@/lib/pitcher-pitch-log'
import { ChartTips } from '@/components/league-landscape/interactive'
import LabRail from './LabRail'
import ScrollCues from './ScrollCues'
import { OVERVIEW_CSS } from './OverviewBoard'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

const MIN = 10
const p0 = (v: number | null) => (v == null ? '–' : `${Math.round(v * 100)}%`)
const f3 = (v: number | null) => (v == null ? '–' : v.toFixed(3).replace(/^0/, ''))
const f1 = (v: number | null | undefined) => (v == null ? '–' : v.toFixed(1))
const signed = (v: number | null) => (v == null ? '–' : `${v > 0 ? '+' : ''}${v.toFixed(1)}`)
const over = (a: number, b: number) => (b >= MIN ? a / b : null)
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const exitMph = (ps: P[]) => { const e = ps.flatMap(p => (p.desc === 'hit_into_play' && p.exit != null ? [p.exit] : [])); return e.length >= MIN ? mean(e) : null }

function Seg<T extends string>({ value, options, set, label }: { value: T; options: readonly (readonly [T, string])[]; set: (v: T) => void; label: string }) {
  return <div className="ov-seg" role="group" aria-label={label}>{options.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)}>{l}</button>)}</div>
}
const VIEWS = [['all', 'All pitches'], ['one', 'One pitch'], ['use', 'When he throws it']] as const
type View = typeof VIEWS[number][0]
const SIDES = [['all', 'All hitters'], ['L', 'vs LHB'], ['R', 'vs RHB']] as const
type Side = typeof SIDES[number][0]
const sideOf = (ps: P[], side: Side) => (side === 'all' ? ps : ps.filter(p => (p.side ?? p.stand) === side))

export default function ArsenalBoard({ playerId, season, base, rv, vsSlot, line }: { playerId: number; season: number; base: string; rv: RunValues | null; vsSlot: VsSlot; line: SeasonLine }) {
  const [log, setLog] = useState<PitcherPitchLog | null | 'error'>(null)
  const [view, setView] = useState<View>('all'), [sel, setSel] = useState<string | null>(null)
  useEffect(() => {
    let off = false
    labJson<PitcherPitchLog & { error?: string }>(`/api/mlb/pitch-log?playerId=${playerId}&season=${season}`)
      .then(j => { if (!off) setLog(j && !j.error && j.pitches?.length ? j : 'error') }).catch(() => { if (!off) setLog('error') })
    return () => { off = true }
  }, [playerId, season])
  const data = useMemo(() => {
    if (!log || log === 'error') return null
    return { log, raw: realPitches(log.pitches), ps: fromPitcherLog(log), L: summarizeLog(log) }
  }, [log])
  const types = useMemo(() => data?.L.types ?? [], [data])
  const T = types.find(t => t.code === sel) ?? types[0]
  const open = (code: string) => { setSel(code); setView('one') }

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!data || !types.length) return null
    const primary = types[0]
    const topWhiff = [...types].filter(t => t.n >= 30 && t.whiff != null).sort((a, b) => (b.whiff ?? 0) - (a.whiff ?? 0))[0] ?? primary
    const rvAll = rv?.all ?? {}
    const rv100Of = (code: string) => {
      const e = rvAll[code]
      return e && e.n >= MIN ? (100 * e.rv) / e.n : null
    }
    const rvEntries = types
      .map(t => [t.code, rv100Of(t.code)] as const)
      .filter((x): x is readonly [string, number] => x[1] != null)
    const bestRv = [...rvEntries].sort((a, b) => b[1] - a[1])[0]
    return {
      tabKey: 'arsenal',
      tabLabel: 'Arsenal',
      headline: `${season} pitch arsenal breakdown: velocity, movement, swing-and-miss, and run value.`,
      season,
      sampleNote: `${data.raw.length.toLocaleString('en-US')} regular-season pitches · Baseball Savant`,
      kpis: [
        { label: 'Primary Pitch', value: primary.name, sub: `${p0(primary.usage)} · ${f1(primary.velo)} mph`, accent: 'blue' },
        { label: 'Top Whiff%', value: topWhiff.whiff != null ? `${(topWhiff.whiff * 100).toFixed(1)}%` : '–', sub: topWhiff.name },
        { label: 'Best RV/100', value: bestRv ? `${bestRv[1] > 0 ? '+' : ''}${bestRv[1].toFixed(1)}` : '–', sub: bestRv ? pitchLabel(bestRv[0]) : 'Run value', accent: bestRv && bestRv[1] >= 0 ? 'good' : 'ink' },
        { label: 'Pitch Mix', value: `${types.filter(t => t.usage >= 0.03).length} pitches`, sub: `${data.raw.length.toLocaleString()} tracked` },
      ],
      visual: {
        kind: 'arsenal',
        title: 'Pitch-by-pitch arsenal table',
        subtitle: 'Usage share, velocity, induced break, whiff rate, and runs saved per 100',
        columns: ['Velo', 'IVB / HB', 'Whiff%', 'RV/100'],
        rows: types.slice(0, 6).map(t => {
          const rVal = rv100Of(t.code)
          return {
            code: t.code,
            name: t.name,
            color: pitchColor(t.code),
            share: t.usage,
            c1: t.velo != null ? `${t.velo.toFixed(1)}` : '–',
            c2: t.ivb != null && t.hb != null ? `${t.ivb.toFixed(0)}/${t.hb.toFixed(0)}"` : '–',
            c3: t.whiff != null ? `${(t.whiff * 100).toFixed(1)}%` : '–',
            c4: rVal != null ? `${rVal > 0 ? '+' : ''}${rVal.toFixed(1)}` : '–',
            c4Tone: rVal == null ? 'ink' : rVal >= 0 ? 'good' : 'bad',
          }
        }),
      },
      highlights: [
        { label: 'Fastball velo', value: line?.velo != null ? `${line.velo.toFixed(1)} mph` : `${f1(primary.velo)} mph`, tone: 'blue' },
        { label: 'Overall Whiff%', value: line?.whiff != null ? `${(line.whiff * 100).toFixed(1)}%` : '–' },
        { label: 'Season K%', value: line?.kPct != null ? `${(line.kPct * 100).toFixed(1)}%` : '–' },
      ],
    }
  }, [data, types, rv, season, line])
  useTabShareCard(shareSpec)

  return (
    <div className="ov">
      <style>{OVERVIEW_CSS + DASH_CSS + ARS_CSS + CSS}</style>
      <SpinBallStyles />
      <ScrollCues />
      <LabRail base={base} active="arsenal" />
      <div className="ov-main">
        {!data || !T ? <section className="ov-card"><p className="ov-empty">{log === null ? `Loading his ${season} pitches…` : `No pitch tracking stored for ${season}.`}</p></section> : <>
          <div className="ar-pick" role="group" aria-label="His pitches">{types.map(t => (
            <button key={t.code} type="button" aria-pressed={view !== 'all' && T.code === t.code} onClick={() => (view === 'all' ? open(t.code) : setSel(t.code))}>
              <span className="ring" style={{ borderColor: pitchColor(t.code) }}><SpinBall code={t.code} size={48} spin={{ rpm: t.spin, ivb: t.ivb, hb: t.hb, spinAxis: t.spinAxis ?? null }} /></span>
              <span><b>{t.name}</b><small>{p0(t.usage)} · {f1(t.velo)} mph</small></span>
            </button>))}</div>
          <div className="ar-views"><Seg value={view} options={VIEWS} set={setView} label="View" /></div>
          {view === 'all' && <>
            <ArsenalCompare types={types} ps={data.ps} raw={data.raw} rv={rv} vsSlot={vsSlot} line={line} playerId={playerId} season={season} open={open} />
            <section className="ov-card ar-mt">
              <div className="ov-head"><h4>Release point</h4></div>
              <div className="pd"><ChartTips><ReleasePanel plain raw={data.raw} L={data.L} sel={sel} onPick={open} /></ChartTips></div>
            </section>
          </>}
          {view === 'one' && <One key={T.code} t={T} data={data} />}
          {view === 'use' && <ArsenalUsage types={types} log={data.log} playerId={playerId} />}
          <p className="ov-src">{season} MLB regular season, {data.raw.length.toLocaleString('en-US')} pitches, Baseball Savant. The <a href={`${base}/arsenal`}>previous Arsenal tab</a> still has the story export.</p>
        </>}
      </div>
    </div>
  )
}

type Data = { log: PitcherPitchLog; raw: ReturnType<typeof realPitches>; ps: P[]; L: ReturnType<typeof summarizeLog> }

/* ------------------------------------------------------------------ one pitch */
const METRICS = [['loc', 'Where'], ['whiff', 'Whiff%'], ['avg', 'AVG'], ['woba', 'wOBA'], ['xwoba', 'xwOBA']] as const
type Metric = typeof METRICS[number][0]
const UNIT: Record<Metric, string> = { loc: 'pitches', whiff: 'swings', avg: 'at-bats', woba: 'batters', xwoba: 'batters' }
function measure(ps: P[], m: Metric, total: number): { v: number | null; n: number } {
  const a = agg(ps)
  if (m === 'loc') return { v: total ? a.n / total : null, n: a.n }
  const [num, den] = m === 'whiff' ? [a.wh, a.sw] : m === 'avg' ? [a.h, a.ab] : m === 'woba' ? [a.wo, a.den] : [a.xw, a.den]
  return { v: den ? num / den : null, n: den }
}
const PAD = 38, IN = 68, SIZE = PAD * 2 + IN * 3, MID = PAD + IN * 1.5
const OUT: Partial<Record<Zone13, { d: string; x: number; y: number }>> = {
  '11': { d: `M0 0H${MID}V${PAD}H${PAD}V${MID}H0Z`, x: 34, y: 16 }, '12': { d: `M${SIZE} 0H${MID}V${PAD}H${SIZE - PAD}V${MID}H${SIZE}Z`, x: SIZE - 34, y: 16 },
  '13': { d: `M0 ${SIZE}H${MID}V${SIZE - PAD}H${PAD}V${MID}H0Z`, x: 34, y: SIZE - 22 }, '14': { d: `M${SIZE} ${SIZE}H${MID}V${SIZE - PAD}H${SIZE - PAD}V${MID}H${SIZE}Z`, x: SIZE - 34, y: SIZE - 22 },
}
const spot = (z: Zone13) => OUT[z] ?? { d: `M${PAD + ((Number(z) - 1) % 3) * IN} ${PAD + Math.floor((Number(z) - 1) / 3) * IN}h${IN}v${IN}h${-IN}Z`, x: PAD + ((Number(z) - 1) % 3 + 0.5) * IN, y: PAD + (Math.floor((Number(z) - 1) / 3) + 0.5) * IN }

/** Savant's 13 zones. Orange = better for him than this pitch overall, blue = worse; for location, darker = more often. */
function ZoneMap({ cells, m, all, lit, pick, small }: { cells: Record<Zone13, { v: number | null; n: number }>; m: Metric; all: number | null; lit?: Zone13 | null; pick?: (z: Zone13 | null) => void; small?: boolean }) {
  const top = Math.max(0.01, ...ZONES13.map(z => cells[z].v ?? 0))
  const fill = (z: Zone13): [string, number] => {
    const { v, n } = cells[z]
    if (v == null || (m !== 'loc' && n < MIN) || (m === 'loc' && !n)) return [C.sand, 1]
    if (m === 'loc') return [C.orange, 0.08 + 0.82 * (v / top)]
    const gap = (v - (all ?? 0)) * (m === 'whiff' ? 1 : -1), full = m === 'whiff' ? 0.25 : 0.2
    return [gap >= 0 ? C.orange : C.blue, 0.1 + 0.6 * Math.min(1, Math.abs(gap) / full)]
  }
  const show = (v: number | null) => (m === 'loc' || m === 'whiff' ? p0(v) : f3(v))
  return (
    <svg viewBox={`-2 -2 ${SIZE + 4} ${SIZE + (small ? 4 : 44)}`} width="100%" role="img" aria-label={`${m} by zone`}>
      {ZONES13.map(z => { const s = spot(z), [c, o] = fill(z), thin = m !== 'loc' && cells[z].n < MIN; return (
        <g key={z} style={pick && { cursor: 'pointer' }} onMouseEnter={pick && (() => pick(z))} onMouseLeave={pick && (() => pick(null))} onClick={pick && (() => pick(z))}>
          <path d={s.d} fill={c} fillOpacity={o} stroke={lit === z ? C.ink : C.card} strokeWidth={lit === z ? 3 : 2} />
          {!small && <><text x={s.x} y={s.y + (OUT[z] ? 0 : -1)} textAnchor="middle" fontSize={OUT[z] ? 13 : 16} fontWeight={800} fill={thin ? C.faint : C.ink}>{show(cells[z].v)}</text>
            <text x={s.x} y={s.y + (OUT[z] ? 13 : 16)} textAnchor="middle" fontSize={10} fill={C.body}>n {cells[z].n}</text></>}
        </g>) })}
      <rect x={PAD} y={PAD} width={IN * 3} height={IN * 3} fill="none" stroke={C.ink} strokeWidth={small ? 5 : 2} pointerEvents="none" />
      {!small && <path d={`M${MID - 46} ${SIZE + 10}H${MID + 46}V${SIZE + 24}L${MID} ${SIZE + 40}L${MID - 46} ${SIZE + 24}Z`} fill={C.card} stroke={C.stone} />}
    </svg>
  )
}

function One({ t, data }: { t: PitchSummary; data: Data }) {
  const [m, setM] = useState<Metric>('loc'), [side, setSide] = useState<Side>('all'), [lit, setLit] = useState<Zone13 | null>(null)
  const all = data.ps.filter(p => p.pt === t.code), mine = sideOf(all, side)
  const grid = (k: Metric) => Object.fromEntries(ZONES13.map(z => [z, measure(mine.filter(p => String(p.zone) === z), k, mine.length)])) as Record<Zone13, { v: number | null; n: number }>
  const whole = (k: Metric) => measure(mine, k, mine.length)
  const cells = grid(m), a = agg(mine), tot = whole(m)
  const fmt = (k: Metric, v: number | null) => (k === 'loc' || k === 'whiff' ? p0(v) : f3(v))
  const tiles: [string, string, string][] = [
    ['Speed', f1(t.velo), 'mph'], ['Spin', t.spin == null ? '–' : Math.round(t.spin).toLocaleString('en-US'), 'rpm'], ['Rise', signed(t.ivb), 'in, induced'], ['Side', t.hb == null ? '–' : `${Math.abs(t.hb).toFixed(1)}`, t.hb == null ? 'in' : `in, ${t.hb >= 0 ? 'arm' : 'glove'} side`],
    ['Whiff%', p0(over(a.wh, a.sw)), `${a.sw} swings`], ['Chase%', p0(over(a.ch, a.out)), `${a.out} outside`], ['wOBA', f3(over(a.wo, a.den)), `${a.den} batters`], ['xwOBA', f3(over(a.xw, a.den)), `${a.den} batters`],
  ]
  return (
    <>
      <section className="ov-card" style={{ borderTop: `4px solid ${pitchColor(t.code)}` }}>
        <div className="ov-head"><h4>{t.name} · {mine.length} thrown{t.n < THIN_PITCHES ? ' · small sample' : ''}</h4><Seg value={side} options={SIDES} set={setSide} label="Hitter side" /></div>
        <div className="ar-tiles">{tiles.map(([l, v, u]) => <div key={l}><small>{l}</small><b>{v}</b><small>{u}</small></div>)}</div>
      </section>
      <div className="ar-two ar-mt">
        <section className="ov-card">
          <div className="ov-head"><h4>Where it goes, and what happens there</h4></div>
          <div className="ar-metrics" role="group" aria-label="Map">{METRICS.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={m === k} onClick={() => setM(k)}>
              <ZoneMap small cells={grid(k)} m={k} all={whole(k).v} /><b>{l}</b><small>{k === 'loc' ? `${mine.length}` : fmt(k, whole(k).v)}</small>
            </button>))}</div>
          <div className="ar-zone"><ZoneMap cells={cells} m={m} all={tot.v} lit={lit} pick={setLit} /></div>
          <p className="ar-read" aria-live="polite">{lit ? <><b>{zone13Name(lit, data.L.throws)}</b>{fmt(m, cells[lit].v)}{m === 'loc' ? ` of this pitch, ${cells[lit].n} thrown` : ` on ${cells[lit].n} ${UNIT[m]}`}</> : <><b>{METRICS.find(x => x[0] === m)![1]}{m === 'loc' ? '' : `: ${fmt(m, tot.v)} overall`}</b>Tap or hover an area. Catcher’s view.</>}</p>
          <p className="ov-src">{m === 'loc' ? 'Darker = he throws it there more.' : `Orange = better for him than this pitch overall, blue = worse. Grey = fewer than ${MIN} ${UNIT[m]}.`} Black box = strike zone, Savant’s 13 zones.</p>
        </section>
        <section className="ov-card">
          <div className="ov-head"><h4>Spin, axis and flight</h4></div>
          <div className="pd"><FlightPanel log={data.log} raw={data.raw} L={data.L} sel={t.code} /></div>
        </section>
      </div>
    </>
  )
}

const CSS = `
.ar-pick{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;margin-bottom:12px;padding:2px}
.ar-pick button{flex:1 0 auto;display:flex;align-items:center;gap:8px;padding:8px 12px 8px 8px;background:${C.card};border:2px solid ${C.line};border-radius:6px;font:inherit;color:${C.ink};cursor:pointer;text-align:left;scroll-snap-align:start}
.ar-pick button[aria-pressed=true]{border-color:${C.ink};background:${C.sand}}.ar-pick .ring{display:flex;padding:2px;border:3px solid;border-radius:50%}.ar-pick b{display:block;font-size:13px}.ar-pick small{font-size:11px;color:${C.mute};white-space:nowrap}
.ar-views{margin-bottom:12px}.ar-views .ov-seg button{font-size:14px;padding:0 20px}.ar-togs{display:flex;flex-wrap:wrap;gap:8px}.ar-mt{margin-top:16px}
.ar-tiles{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:8px}.ar-tiles div{display:flex;flex-direction:column;background:${C.sand};border-radius:6px;padding:8px 12px}.ar-tiles b{font-size:24px;font-weight:800}.ar-tiles small{font-size:11px;color:${C.mute}}
.ar-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:stretch}
.ar-metrics{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}.ar-metrics button{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 4px;background:${C.card};border:1px solid ${C.line};border-radius:6px;font:inherit;color:${C.ink};cursor:pointer}.ar-metrics button[aria-pressed=true]{background:${C.orangeTint};outline:2px solid ${C.ink}}.ar-metrics svg{max-width:64px}.ar-metrics b{font-size:12px}.ar-metrics small{font-size:11px;color:${C.mute}}
.ar-zone{width:100%;max-width:360px;margin:16px auto 0}.ar-read{text-align:center;font-size:13px;color:${C.body};min-height:40px;margin:8px 0 0}.ar-read b{display:block;color:${C.ink};font-size:14px}
.ov .pd{padding:0;margin:0;background:transparent;max-width:none}
.ov .pd-seg{display:inline-flex;gap:4px;padding:4px;background:${C.sand};border-radius:6px}.ov .pd-seg button{min-height:44px;padding:0 12px;border:0;border-radius:6px;background:transparent;font:inherit;font-size:12px;font-weight:700;color:${C.body};cursor:pointer}.ov .pd-seg button[aria-selected=true]{background:${C.card};color:${C.ink};outline:1px solid ${C.lineStrong}}
@media(min-width:900px){.ov .ad-rel{grid-template-columns:minmax(0,420px) minmax(0,1fr);gap:24px}.ov .ad-rel .pd-mvlist{grid-template-columns:repeat(2,minmax(0,1fr));align-content:center;align-self:stretch}}
@media(max-width:1350px){.ar-two{grid-template-columns:minmax(0,1fr)}.ar-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:599px){.ar-views .ov-seg{display:flex}.ar-views .ov-seg button{flex:1;padding:0 8px;font-size:12px}.ar-metrics{gap:4px}.ar-tiles b{font-size:20px}}
`
