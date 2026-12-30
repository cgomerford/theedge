'use client'

// src/components/lab-profile/HitterArsenalBoard.tsx
//
// Upgraded Batting Lab "vs pitch type" board matching Pitching Lab's ArsenalBoard kinetic animations + complete batting details:
//   - Top 3D Spinning Baseball Pitch Picker (<SpinBall> with real avg RPM, IVB, HB of pitches seen)
//   - All pitches: 3-tab Complete Batting Detail table (Results & Expected | Discipline & Contact | Swing Mechanics & Pitch Physics)
//     + Live Animated 2D Pitch-Tunnel Flight Player (<FlightPlayer> + <SpeedToggle>) & Reaction Window table
//   - One pitch: 8-tile Scorecard + Live 2D Flight / 3D Spin & Axis viewer (<PitchSpin3D>) + 13-Zone Plate Map
//     + Complete Batting Details Card + Count & Monthly breakdowns
//   - By situation: Pitcher hand, Count, and (Pro) Runners & Inning pitch-mix + damage splits.

import { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { C, SANS } from '@/components/team/ui'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import { FlightPlayer, SpeedToggle, type PitchPath } from '@/components/pitching-lab/PitchFlight'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import type { HitterArsenalPayload, HitterPitchDetails, HitterPitchVarProfile, PitchVarRow } from '@/lib/lab-profile/hitter-arsenal'
import { agg, COUNTS, countKey, INNINGS, inningKey, isSwing, MONTH, monthOf, RATE, RUNNERS, type Agg, type P } from '@/lib/lab-profile/stats'
import { ZONES13, zone13Name, type Zone13 } from '@/lib/lab-profile/zone13'
import ScrollCues from './ScrollCues'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

const PitchSpin3D = dynamic(() => import('@/components/pitching-lab/dashboard/PitchSpin3D'), {
  ssr: false,
  loading: () => <div style={{ padding: '40px 12px', textAlign: 'center', fontSize: 13, color: C.mute }}>Loading 3D baseball…</div>,
})

const VIEWS = [['all', 'All pitches'], ['one', 'One pitch'], ['sit', 'By situation']] as const
type View = (typeof VIEWS)[number][0]
const SIDES = [['all', 'All pitchers'], ['R', 'vs RHP'], ['L', 'vs LHP']] as const
type Side = (typeof SIDES)[number][0]
const DETAIL_TABS = [['results', 'Results & Expected'], ['contact', 'Discipline & Contact'], ['mechanics', 'Swing & Pitch Physics']] as const
type DetailTab = (typeof DETAIL_TABS)[number][0]
const ZMETRICS = [['xwoba', 'xwOBA'], ['swing', 'Swing%'], ['whiff', 'Whiff%'], ['n', 'Pitches']] as const
type ZMetric = (typeof ZMETRICS)[number][0]
const VAR_LENSES = [
  ['releaseHeight', 'Release height (Tall / Low)'],
  ['veloWindow', 'Velocity windows'],
  ['armAngle', 'Arm angle (Slot)'],
  ['extension', 'Release extension'],
] as const
type VarLens = (typeof VAR_LENSES)[number][0]

const BLUE_ACCENT = '#1D4ED8'
const BLUE_TINT = '#EFF6FF'
const BLUE_TEXT = '#1E40AF'

/** One sentence, and only when the gap between his best and worst window is more than twice its standard error. Otherwise nothing is said. */
function buildVarStory(pitchName: string, rows: PitchVarRow[]): string | null {
  const usable = rows.filter(r => r.xwoba != null && r.xwobaSe != null).sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0))
  if (usable.length < 2) return null
  const best = usable[0], worst = usable[usable.length - 1]
  const gap = (best.xwoba ?? 0) - (worst.xwoba ?? 0)
  if (gap <= 2 * Math.hypot(best.xwobaSe ?? 0, worst.xwobaSe ?? 0)) return null
  return `Against ${pitchName}: ${f3(best.xwoba)} xwOBA vs ${best.label.toLowerCase()} (${best.den} results) and ${f3(worst.xwoba)} vs ${worst.label.toLowerCase()} (${worst.den} results). That gap is more than twice its standard error.`
}

function PitchVariablesSection({
  pitchName,
  profile,
  baselineXwoba,
  lens,
  setLens,
  hand,
  setHand,
}: {
  pitchName: string
  profile: HitterPitchVarProfile | undefined
  baselineXwoba: number | null
  lens: VarLens
  setLens: (v: VarLens) => void
  hand: Side
  setHand: (v: Side) => void
}) {
  const rows = profile?.[lens] ?? []
  const story = buildVarStory(pitchName, rows)

  return (
    <section className="ov-card">
      <div className="ha-bar" style={{ marginBottom: 10 }}>
        <div>
          <h3 className="ov-h" style={{ margin: 0 }}>How pitcher traits shift results: {pitchName}, {hand === 'all' ? 'both hands' : `${hand}HP`}</h3>
          <p style={{ margin: '3px 0 0', fontSize: 12.5, color: C.mute }}>
            Isolate how tall vs low release points, velocity windows, arm angles, and long extension change his contact quality and swing mechanics on this pitch. It opens on four-seamers from one pitcher hand, so the rows compare like with like.
          </p>
        </div>
        <Seg value={hand} options={SIDES} set={setHand} label="Pitcher hand for this table" />
        <Seg value={lens} options={VAR_LENSES} set={setLens} label="Pitcher trait lens" />
      </div>

      {story && <p className="ha-story">{story}</p>}
      {!rows.some(r => r.pitches > 0) && <p style={{ margin: 0, fontSize: 13, color: C.mute }}>Fewer than 15 of these pitches from this hand.</p>}

      <div className="ov-scroll">
        <table className="ov-tbl">
          <thead>
            <tr>
              <th>Window</th>
              <th>Pitches</th>
              <th>Results (PA)</th>
              <th style={{ minWidth: 130 }}>xwOBA vs avg</th>
              <th>wOBA</th>
              <th>Whiff%</th>
              <th>Chase%</th>
              <th>Avg EV</th>
              <th>Hard-Hit%</th>
              <th>Bat Speed</th>
              <th>Attack Ang</th>
              <th>Depth</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const thin = r.pitches < 15
              const xw = r.xwoba
              const barPct = xw != null ? Math.min(100, Math.max(4, (xw / 0.55) * 100)) : 0
              const basePct = baselineXwoba != null ? Math.min(96, Math.max(4, (baselineXwoba / 0.55) * 100)) : null
              const above = xw != null && baselineXwoba != null ? xw >= baselineXwoba : false
              return (
                <tr key={r.key} style={{ opacity: thin ? 0.55 : 1 }}>
                  <th>
                    <strong style={{ display: 'block', color: C.ink }}>{r.label}</strong>
                    <span style={{ display: 'block', fontSize: 11, fontWeight: 500, color: C.mute }}>
                      {r.rangeNote}{thin ? ' · small sample' : ''}
                    </span>
                  </th>
                  <td>{r.pitches}</td>
                  <td>{r.den}</td>
                  <td style={{ opacity: r.den < 25 ? 0.55 : 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
                      <div className="ha-vtrack" title={baselineXwoba != null ? `Baseline vs ${pitchName}: ${f3(baselineXwoba)}` : undefined}>
                        <div className="ha-vfill" style={{ width: `${barPct}%`, background: above ? BLUE_ACCENT : '#94A3B8' }} />
                        {basePct != null && <span className="ha-vbase" style={{ left: `${basePct}%` }} />}
                      </div>
                      <strong style={{ minWidth: 38, color: above ? BLUE_TEXT : C.ink }}>{f3(xw)}</strong>
                    </div>
                  </td>
                  <td>{f3(r.woba)}</td>
                  <td>{pc(r.whiffPct, 0)}</td>
                  <td>{pc(r.chasePct, 0)}</td>
                  <td>{f1(r.avgEv)}</td>
                  <td>{pc(r.hardPct, 0)}</td>
                  <td>{r.batSpeed != null ? `${f1(r.batSpeed)} mph` : '–'}</td>
                  <td>{f1(r.attackAngle, '°')}</td>
                  <td>{f1(r.contactDepthIn, '"')}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p style={{ margin: '8px 0 0', fontSize: 11, color: C.faint }}>
        Dark tick on each bar marks his overall {pitchName} xwOBA{baselineXwoba != null ? ` (${f3(baselineXwoba)})` : ''}. Results are plate appearances that ended on one of these pitches. Under 15 pitches or 25 results is greyed as a small sample.
      </p>
    </section>
  )
}

const FASTBALLS = new Set(['FF', 'SI', 'FC', 'FA'])
const BREAKING = new Set(['SL', 'ST', 'CU', 'KC', 'SV', 'CS', 'KN'])
const OFFSPEED = new Set(['CH', 'FS', 'FO', 'SC'])

const MIN_PA = 10
const MIN_SW = 10
const f3 = (v: number | null | undefined) => (v == null ? '–' : (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, ''))
const f1 = (v: number | null | undefined, suf = '') => (v == null ? '–' : `${v.toFixed(1)}${suf}`)
const f2 = (v: number | null | undefined, suf = '') => (v == null ? '–' : `${v.toFixed(2)}${suf}`)
const pc = (v: number | null | undefined, d = 1) => (v == null ? '–' : `${(v * 100).toFixed(d)}%`)
const signed = (v: number | null | undefined, d = 1) => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(d)}`)
const signed3 = (v: number | null | undefined) => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(3).replace(/^0/, '')}`)

function avgEv(ps: P[]): number | null {
  const es = ps.filter(p => p.desc === 'hit_into_play' && p.exit != null).map(p => p.exit as number)
  return es.length >= 5 ? es.reduce((a, b) => a + b, 0) / es.length : null
}

function zoneSwing(ps: P[]): number | null {
  const inz = ps.filter(p => {
    const z = Number(p.zone)
    return z >= 1 && z <= 9
  })
  return inz.length >= 10 ? inz.filter(p => isSwing(p.desc)).length / inz.length : null
}

function Seg<T extends string>({ value, options, set, label }: { value: T; options: readonly (readonly [T, string])[]; set: (v: T) => void; label: string }) {
  return (
    <div className="ov-seg" role="group" aria-label={label}>
      {options.map(([k, l]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)}>{l}</button>
      ))}
    </div>
  )
}

function cellBg(metric: ZMetric, a: Agg): string {
  if (a.n < 5) return C.cream
  if (metric === 'xwoba') {
    const v = RATE.xwoba(a)
    if (v == null || a.den < 5) return C.cream
    if (v >= 0.42) return '#FDE8E2'
    if (v >= 0.34) return '#FFF4EF'
    if (v <= 0.24) return '#E8F0FA'
    return C.card
  }
  if (metric === 'whiff') {
    const v = RATE.whiff(a)
    if (v == null || a.sw < 5) return C.cream
    if (v >= 0.35) return '#E8F0FA'
    if (v <= 0.16) return '#FDE8E2'
    return C.card
  }
  if (metric === 'swing') {
    const v = a.n ? a.sw / a.n : 0
    if (v >= 0.65) return '#FFF4EF'
    if (v <= 0.25) return '#F4F1EA'
    return C.card
  }
  return C.card
}

function cellVal(metric: ZMetric, a: Agg): string {
  if (metric === 'n') return String(a.n)
  if (metric === 'xwoba') return a.den >= 5 ? f3(RATE.xwoba(a)) : '–'
  if (metric === 'whiff') return a.sw >= 5 ? pc(RATE.whiff(a), 0) : '–'
  return a.n >= 5 ? pc(a.sw / a.n, 0) : '–'
}

const CSS = `
.ha{display:grid;gap:16px;font-variant-numeric:tabular-nums;color:${C.ink}}
.ha-balls{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;-webkit-overflow-scrolling:touch}
.ha-ball-btn{flex:0 0 auto;min-height:62px;display:inline-flex;align-items:center;gap:10px;padding:6px 12px 6px 8px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;color:${C.ink};cursor:pointer;text-align:left}
.ha-ball-btn:hover{background:${C.cream}}
.ha-ball-btn[aria-pressed=true]{border-color:${BLUE_ACCENT};background:${BLUE_TINT}}
.ha-ring{width:46px;height:46px;border-radius:50%;border:2.5px solid;display:flex;align-items:center;justify-content:center;background:${C.cream};flex:none;overflow:hidden}
.ha-ball-btn b{display:block;font-size:13px;font-weight:800;line-height:1.15}
.ha-ball-btn small{display:block;font-size:11px;color:${C.mute};margin-top:2px;white-space:nowrap}
.ha-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.ha-tabs{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid ${C.line};margin-bottom:12px}
.ha-tabs button{min-height:44px;padding:0 14px;border:0;border-bottom:3px solid transparent;background:none;font:inherit;font-size:13px;font-weight:700;color:${C.mute};cursor:pointer;white-space:nowrap}
.ha-tabs button[aria-selected=true]{border-bottom-color:${BLUE_ACCENT};color:${BLUE_TEXT}}
.ha-story{margin:0 0 12px;padding:10px 12px;border:1px solid rgba(29,78,216,0.18);border-radius:6px;background:${BLUE_TINT};font-size:13px;line-height:1.5;color:${C.ink}}
.ha-vtrack{position:relative;flex:1;min-width:68px;max-width:110px;height:7px;background:${C.sand};border-radius:3px}
.ha-vfill{height:100%;border-radius:3px}
.ha-vbase{position:absolute;top:-3px;width:2px;height:13px;background:${C.ink}}
.ha-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:16px}
.ha-kpi{border:1px solid ${C.line};border-radius:6px;padding:10px 12px;background:${C.cream}}
.ha-kpi-l{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute}}
.ha-kpi-v{font-size:20px;font-weight:800;line-height:1.15;margin-top:3px}
.ha-kpi-s{font-size:11px;color:${C.mute};margin-top:2px}
.ha-two{display:grid;grid-template-columns:minmax(0,430px) minmax(0,1fr);gap:18px;align-items:start}
.ha-equal{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}
.ha-zbox{position:relative;width:100%;max-width:280px;margin:10px auto 0}
.ha-zgrid{display:grid;grid-template-columns:repeat(3,1fr);border:2px solid ${C.ink};border-radius:4px;overflow:hidden}
.ha-zcell{aspect-ratio:1/1.05;display:flex;flex-direction:column;align-items:center;justify-content:center;border:1px solid ${C.line};padding:4px;text-align:center}
.ha-zcell b{font-size:14px;font-weight:800;line-height:1.1}
.ha-zcell small{font-size:10px;color:${C.mute};margin-top:2px}
.ha-zout{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}
.ha-zout>div{border:1px solid ${C.line};border-radius:4px;padding:6px 4px;text-align:center}
.ha-zout b{display:block;font-size:12.5px;font-weight:800}
.ha-zout span{display:block;font-size:10px;color:${C.mute}}
.ha-dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:14px}
.ha-dl>div{border:1px solid ${C.line};border-radius:6px;padding:8px 10px;background:${C.cream}}
.ha-dl dt{font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:${C.mute}}
.ha-dl dd{margin:2px 0 0;font-size:15px;font-weight:800}
.ha-row-btn{cursor:pointer}
.ha-pos{color:${C.goodText};font-weight:800}.ha-neg{color:${C.badText};font-weight:800}
.ha-thin{color:${C.faint}}
.ha-sw{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:7px;vertical-align:middle}
@media(max-width:1180px){.ha-two,.ha-equal{grid-template-columns:minmax(0,1fr)}}
@media(max-width:860px){.ha-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.ha-dl{grid-template-columns:repeat(2,minmax(0,1fr))}}
`

export default function HitterArsenalBoard({
  data,
  isPro,
}: {
  data: HitterArsenalPayload
  isPro: boolean
}) {
  const { pitches, splits, details, pitchVars, pathsByHand, majorityHand, season, through } = data
  const [view, setView] = useState<View>('all')
  const [side, setSide] = useState<Side>('all')
  const [detailTab, setDetailTab] = useState<DetailTab>('results')
  const [varLens, setVarLens] = useState<VarLens>('releaseHeight')
  const [allVarPitch, setAllVarPitch] = useState<string>('FF')
  const [varHand, setVarHand] = useState<Side>(majorityHand)
  const [zMetric, setZMetric] = useState<ZMetric>('xwoba')
  const [flightMode, setFlightMode] = useState<'2d' | '3d'>('2d')
  const [flightHand, setFlightHand] = useState<'R' | 'L'>(majorityHand)
  const [slow, setSlow] = useState(4)

  const splitByType = useMemo(() => new Map(splits.map(s => [s.pitchType, s])), [splits])
  const filtered = useMemo(() => (side === 'all' ? pitches : pitches.filter(p => p.side === side)), [pitches, side])

  const pitchRows = useMemo(() => {
    const total = filtered.length || 1
    const by = new Map<string, P[]>()
    for (const p of filtered) {
      if (!p.pt) continue
      const arr = by.get(p.pt)
      if (arr) arr.push(p)
      else by.set(p.pt, [p])
    }
    return [...by.entries()]
      .map(([code, list]) => {
        const a = agg(list)
        const sp = splitByType.get(code)
        const det: HitterPitchDetails | undefined = details[code]
        const woba = a.den >= MIN_PA ? RATE.woba(a) : sp?.woba ?? null
        const xwoba = a.den >= MIN_PA ? RATE.xwoba(a) : sp?.estWoba ?? null
        return {
          code,
          list,
          a,
          sp,
          det,
          share: list.length / total,
          rv100: side === 'all' ? (sp?.rv100 ?? null) : null,
          ba: a.ab >= MIN_PA ? RATE.avg(a) : sp?.ba ?? null,
          estBa: side === 'all' ? (sp?.estBa ?? null) : null,
          slg: a.ab >= MIN_PA ? RATE.slg(a) : sp?.slg ?? null,
          estSlg: side === 'all' ? (sp?.estSlg ?? null) : null,
          woba,
          xwoba,
          luck: woba != null && xwoba != null ? woba - xwoba : null,
          kPct: a.den >= MIN_PA ? a.k / a.den : sp?.kPct != null ? sp.kPct / 100 : null,
          putAway: side === 'all' && sp?.putAway != null ? sp.putAway / 100 : null,
          whiff: a.sw >= MIN_SW ? RATE.whiff(a) : sp?.whiffPct != null ? sp.whiffPct / 100 : null,
          chase: a.out >= MIN_SW ? RATE.chase(a) : null,
          zSwing: zoneSwing(list),
          hard: a.bbe >= 5 ? RATE.hard(a) : sp?.hardHitPct != null ? sp.hardHitPct / 100 : null,
          brl: a.bbe >= 5 ? RATE.brl(a) : null,
          ev: avgEv(list),
        }
      })
      .filter(r => r.share >= 0.01 || r.a.n >= 20)
      .sort((a, b) => b.a.n - a.a.n)
  }, [filtered, side, splitByType, details])

  const [picked, setPicked] = useState<string | null>(null)
  const activePitch = pitchRows.find(r => r.code === picked) ?? pitchRows[0] ?? null

  const activeHandPaths: PitchPath[] = useMemo(() => {
    const h = side === 'all' ? flightHand : side
    return pathsByHand[h]?.length ? pathsByHand[h] : pathsByHand[h === 'R' ? 'L' : 'R'] ?? []
  }, [pathsByHand, side, flightHand])

  const onePath = useMemo(
    () => (activePitch ? activeHandPaths.filter(p => p.type === activePitch.code) : []),
    [activeHandPaths, activePitch],
  )

  const spin3dData = useMemo(() => {
    if (!activePitch) return null
    const det = activePitch.det
    const pth = onePath[0]
    const ivb = pth?.ivb ?? det?.avgIvb ?? 10
    const hb = pth?.hb ?? det?.avgHb ?? 0
    const spinAxis = (((Math.atan2(hb, -ivb) * 180) / Math.PI) % 360 + 360) % 360
    return {
      code: activePitch.code,
      name: pitchLabel(activePitch.code),
      rpm: Math.round(pth?.spin ?? det?.avgSpin ?? 2200),
      spinAxis,
      axisSource: 'movement' as const,
      ivb,
      hb,
      velo: pth?.velo ?? det?.avgVelo ?? null,
      n: activePitch.a.n,
    }
  }, [activePitch, onePath])

  const oneZones = useMemo(() => {
    if (!activePitch) return null
    const map = new Map<string, P[]>()
    for (const p of activePitch.list) {
      if (!p.zone) continue
      const arr = map.get(p.zone)
      if (arr) arr.push(p)
      else map.set(p.zone, [p])
    }
    return Object.fromEntries(ZONES13.map(z => [z, agg(map.get(z) ?? [])])) as Record<Zone13, Agg>
  }, [activePitch])

  const oneCounts = useMemo(() => {
    if (!activePitch) return []
    return COUNTS.map(c => {
      const xs = activePitch.list.filter(p => countKey(p) === c.key)
      return { ...c, a: agg(xs), ev: avgEv(xs) }
    }).filter(x => x.a.n > 0)
  }, [activePitch])

  const oneMonths = useMemo(() => {
    if (!activePitch) return []
    const ms = [...new Set(activePitch.list.map(p => monthOf(p.date)).filter(Boolean))].sort((a, b) => a - b)
    return ms.map(m => {
      const xs = activePitch.list.filter(p => monthOf(p.date) === m)
      return { key: m, label: MONTH[m] ?? `M${m}`, a: agg(xs), ev: avgEv(xs) }
    })
  }, [activePitch])

  const sitGroups = useMemo(() => {
    const build = (title: string, defs: { key: string; label: string; filter: (p: P) => boolean }[]) => ({
      title,
      rows: defs
        .map(d => {
          const xs = pitches.filter(d.filter)
          const a = agg(xs)
          const n = xs.length || 1
          return {
            key: d.key,
            label: d.label,
            a,
            fb: xs.filter(p => FASTBALLS.has(p.pt)).length / n,
            brk: xs.filter(p => BREAKING.has(p.pt)).length / n,
            off: xs.filter(p => OFFSPEED.has(p.pt)).length / n,
            ev: avgEv(xs),
          }
        })
        .filter(r => r.a.n > 0),
    })

    return [
      build('By pitcher hand', [
        { key: 'R', label: 'vs Right-handed pitchers', filter: p => p.side === 'R' },
        { key: 'L', label: 'vs Left-handed pitchers', filter: p => p.side === 'L' },
      ]),
      build('By count', COUNTS.map(c => ({ key: c.key, label: c.label, filter: p => countKey(p) === c.key }))),
      ...(isPro
        ? [
            build('By runners on base', RUNNERS.map(r => ({ key: r.key, label: r.label, filter: p => p.on === r.key }))),
            build('By inning', INNINGS.map(i => ({ key: i.key, label: i.label, filter: p => inningKey(p) === i.key }))),
          ]
        : []),
    ]
  }, [pitches, isPro])

  const openOne = (code: string) => {
    setPicked(code)
    setAllVarPitch(code)
    setView('one')
  }

  const allVarCode = allVarPitch === 'ALL' || pitchRows.some(r => r.code === allVarPitch) ? allVarPitch : 'ALL'
  // The trait table has its own hand, so the baseline tick is worked out from the same pitch and hand as its rows.
  const varBase = (code: string) => RATE.xwoba(agg(pitches.filter(p => (code === 'ALL' || p.pt === code) && (varHand === 'all' || p.side === varHand))))
  const allVarProfile = pitchVars[`${varHand}:${allVarCode}`]
  const allVarBaseXwoba = varBase(allVarCode)
  const oneVarProfile = activePitch ? pitchVars[`${varHand}:${activePitch.code}`] : undefined

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!pitchRows.length) return null
    const qualified = pitchRows.filter(r => r.a.den >= 15)
    const best = [...qualified].sort((a, b) => (RATE.xwoba(b.a) ?? 0) - (RATE.xwoba(a.a) ?? 0))[0] ?? pitchRows[0]
    const worst = [...qualified].sort((a, b) => (RATE.xwoba(a.a) ?? 9) - (RATE.xwoba(b.a) ?? 9))[0]
    const topSeen = pitchRows[0]
    return {
      tabKey: 'arsenal',
      tabLabel: 'vs Pitch Type',
      headline: `Damage, swing-and-miss, and run value against each pitch type (${season}).`,
      season,
      sampleNote: `${pitches.length.toLocaleString('en-US')} regular-season pitches seen · Baseball Savant`,
      kpis: [
        { label: 'Best Pitch', value: pitchLabel(best.code), sub: `xwOBA ${f3(RATE.xwoba(best.a))}`, accent: 'good' },
        { label: 'Toughest Pitch', value: worst ? pitchLabel(worst.code) : '–', sub: worst ? `xwOBA ${f3(RATE.xwoba(worst.a))}` : undefined, accent: 'bad' },
        { label: 'Most Seen', value: pitchLabel(topSeen.code), sub: `${pc(topSeen.share, 0)} of pitches`, accent: 'blue' },
        { label: 'Pitches Seen', value: pitches.length.toLocaleString('en-US'), sub: `${pitchRows.length} pitch types` },
      ],
      visual: {
        kind: 'arsenal',
        title: 'Performance vs pitch type',
        subtitle: 'Pitch share, xwOBA, Whiff%, Hard-Hit%, and batter RV/100',
        columns: ['xwOBA', 'Whiff%', 'Hard%', 'RV/100'],
        rows: pitchRows.slice(0, 6).map(r => ({
          code: r.code,
          name: pitchLabel(r.code),
          color: pitchColor(r.code),
          share: r.share,
          c1: f3(RATE.xwoba(r.a)),
          c2: pc(RATE.whiff(r.a), 1),
          c3: pc(RATE.hard(r.a), 0),
          c4: r.rv100 != null ? signed(r.rv100) : '–',
          c4Tone: r.rv100 == null ? 'ink' : r.rv100 >= 0 ? 'good' : 'bad',
        })),
      },
      highlights: [
        { label: 'Best pitch RV/100', value: best.rv100 != null ? `${pitchLabel(best.code)} (${signed(best.rv100)})` : pitchLabel(best.code), tone: 'good' },
        { label: 'Highest whiff vs', value: [...pitchRows].filter(r => r.a.sw >= 15).sort((a, b) => (RATE.whiff(b.a) ?? 0) - (RATE.whiff(a.a) ?? 0))[0] ? pitchLabel([...pitchRows].filter(r => r.a.sw >= 15).sort((a, b) => (RATE.whiff(b.a) ?? 0) - (RATE.whiff(a.a) ?? 0))[0].code) : '–' },
        { label: 'Side filter', value: side === 'all' ? 'All pitchers' : side === 'R' ? 'vs RHP' : 'vs LHP', tone: 'blue' },
      ],
    }
  }, [pitchRows, pitches.length, season, side])
  useTabShareCard(shareSpec)

  return (
    <div className="ha" style={{ fontFamily: SANS }}>
      <style>{CSS}</style>
      <SpinBallStyles />
      <ScrollCues />

      {/* Top 3D Spinning Baseball Pitch Picker (matching Pitching Lab ArsenalBoard) */}
      <div className="ha-balls" role="group" aria-label="Pitches he sees">
        {pitchRows.map(r => {
          const d = r.det
          return (
            <button
              key={r.code}
              type="button"
              className="ha-ball-btn"
              aria-pressed={view === 'one' && activePitch?.code === r.code}
              onClick={() => openOne(r.code)}
            >
              <span className="ha-ring" style={{ borderColor: pitchColor(r.code) }}>
                <SpinBall
                  code={r.code}
                  size={42}
                  spin={{
                    rpm: d?.avgSpin ?? 2200,
                    ivb: d?.avgIvb ?? null,
                    hb: d?.avgHb ?? null,
                    spinAxis: null,
                  }}
                />
              </span>
              <span>
                <b>{pitchLabel(r.code)}</b>
                <small>
                  {pc(r.share, 0)} · {f1(d?.avgVelo, ' mph')}
                  {r.rv100 != null ? ` · RV ${signed(r.rv100)}` : ''}
                </small>
              </span>
            </button>
          )
        })}
      </div>

      {/* View & Pitcher Hand Bar */}
      <div className="ha-bar">
        <Seg value={view} options={VIEWS} set={setView} label="View" />
        <Seg value={side} options={SIDES} set={setSide} label="Pitcher hand" />
      </div>

      {/* VIEW 1: ALL PITCHES */}
      {view === 'all' && (
        <>
          <section className="ov-card">
            <div className="ha-bar" style={{ marginBottom: 8 }}>
              <h3 className="ov-h">Every pitch he sees ({season})</h3>
              <span style={{ fontSize: 12, color: C.mute }}>Tap any row or spinning ball for 3D spin, flight animation &amp; zone map</span>
            </div>

            <div className="ha-tabs" role="tablist" aria-label="Pitch detail category">
              {DETAIL_TABS.map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={detailTab === k} onClick={() => setDetailTab(k)}>
                  {l}
                </button>
              ))}
            </div>

            <div className="ov-scroll">
              {detailTab === 'results' && (
                <table className="ov-tbl">
                  <thead>
                    <tr>
                      <th>Pitch</th>
                      <th>Pitches</th>
                      <th>Seen%</th>
                      <th>PA</th>
                      <th>RV/100</th>
                      <th>AVG</th>
                      <th>xBA</th>
                      <th>SLG</th>
                      <th>xSLG</th>
                      <th>wOBA</th>
                      <th>xwOBA</th>
                      <th>Luck Gap</th>
                      <th>K%</th>
                      <th>Put-Away%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pitchRows.map(r => (
                      <tr key={r.code} className="ha-row-btn" onClick={() => openOne(r.code)}>
                        <th><span className="ha-sw" style={{ background: pitchColor(r.code) }} />{pitchLabel(r.code)}</th>
                        <td>{r.a.n}</td>
                        <td>{pc(r.share, 0)}</td>
                        <td>{r.sp?.pa ?? r.a.den}</td>
                        <td className={r.rv100 == null ? 'ha-thin' : r.rv100 > 0 ? 'ha-pos' : r.rv100 < 0 ? 'ha-neg' : ''}>{signed(r.rv100)}</td>
                        <td>{f3(r.ba)}</td>
                        <td>{f3(r.estBa)}</td>
                        <td>{f3(r.slg)}</td>
                        <td>{f3(r.estSlg)}</td>
                        <td>{f3(r.woba)}</td>
                        <td style={{ fontWeight: 800, color: C.ink }}>{f3(r.xwoba)}</td>
                        <td className={r.luck == null ? 'ha-thin' : r.luck > 0.025 ? 'ha-pos' : r.luck < -0.025 ? 'ha-neg' : ''}>{signed3(r.luck)}</td>
                        <td>{pc(r.kPct)}</td>
                        <td>{pc(r.putAway)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {detailTab === 'contact' && (
                <table className="ov-tbl">
                  <thead>
                    <tr>
                      <th>Pitch</th>
                      <th>Zone Sw%</th>
                      <th>Chase%</th>
                      <th>Whiff%</th>
                      <th>CSW%</th>
                      <th>Called%</th>
                      <th>Foul%</th>
                      <th>Avg EV</th>
                      <th>Max EV</th>
                      <th>Hard-Hit%</th>
                      <th>Barrel%</th>
                      <th>Sweet-Spot%</th>
                      <th>Avg LA</th>
                      <th>GB%</th>
                      <th>Pull%</th>
                      <th>Oppo%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pitchRows.map(r => (
                      <tr key={r.code} className="ha-row-btn" onClick={() => openOne(r.code)}>
                        <th><span className="ha-sw" style={{ background: pitchColor(r.code) }} />{pitchLabel(r.code)}</th>
                        <td>{pc(r.zSwing)}</td>
                        <td>{pc(r.chase)}</td>
                        <td><strong>{pc(r.whiff)}</strong></td>
                        <td>{pc(r.det?.cswPct)}</td>
                        <td>{pc(r.det?.calledPct)}</td>
                        <td>{pc(r.det?.foulPct)}</td>
                        <td><strong>{f1(r.ev)}</strong></td>
                        <td>{f1(r.det?.maxEv)}</td>
                        <td>{pc(r.hard)}</td>
                        <td><strong>{pc(r.brl)}</strong></td>
                        <td>{pc(r.det?.sweetPct)}</td>
                        <td>{f1(r.det?.avgLa, '°')}</td>
                        <td>{pc(r.det?.gbPct)}</td>
                        <td>{pc(r.det?.pullPct)}</td>
                        <td>{pc(r.det?.oppoPct)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {detailTab === 'mechanics' && (
                <table className="ov-tbl">
                  <thead>
                    <tr>
                      <th>Pitch</th>
                      <th>Avg Velo</th>
                      <th>Flight</th>
                      <th>Spin</th>
                      <th>Swings</th>
                      <th>Bat Speed</th>
                      <th>Fast-Sw%</th>
                      <th>Swing Len</th>
                      <th>Attack Angle</th>
                      <th>Swing Tilt</th>
                      <th>Contact Depth</th>
                      <th>Avg Miss</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pitchRows.map(r => (
                      <tr key={r.code} className="ha-row-btn" onClick={() => openOne(r.code)}>
                        <th><span className="ha-sw" style={{ background: pitchColor(r.code) }} />{pitchLabel(r.code)}</th>
                        <td><strong>{f1(r.det?.avgVelo, ' mph')}</strong></td>
                        <td>{r.det?.flightMs != null ? `${Math.round(r.det.flightMs)} ms` : '–'}</td>
                        <td>{r.det?.avgSpin != null ? `${Math.round(r.det.avgSpin)}` : '–'}</td>
                        <td>{r.det?.swings ?? 0}</td>
                        <td><strong>{f1(r.det?.batSpeed, ' mph')}</strong></td>
                        <td>{pc(r.det?.fastPct)}</td>
                        <td>{f2(r.det?.swingLen, ' ft')}</td>
                        <td>{f1(r.det?.attackAngle, '°')}</td>
                        <td>{f1(r.det?.swingTilt, '°')}</td>
                        <td>{f1(r.det?.contactY, '"')}</td>
                        <td>{f2(r.det?.missIn, '"')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          {/* Opposing Pitcher Traits Explorer (Release Height, Velocity, Arm Angle, Extension) */}
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: C.mute, marginRight: 4 }}>Isolate pitch:</span>
              <div className="ov-seg" role="group" aria-label="Isolate pitch for pitcher variables">
                <button type="button" aria-pressed={allVarCode === 'ALL'} onClick={() => setAllVarPitch('ALL')}>
                  All pitches
                </button>
                {pitchRows.slice(0, 6).map(r => (
                  <button key={r.code} type="button" aria-pressed={allVarCode === r.code} onClick={() => setAllVarPitch(r.code)}>
                    {pitchLabel(r.code)}
                  </button>
                ))}
              </div>
            </div>
            <PitchVariablesSection
              pitchName={allVarCode === 'ALL' ? 'all pitches' : pitchLabel(allVarCode)}
              profile={allVarProfile}
              baselineXwoba={allVarBaseXwoba}
              lens={varLens}
              setLens={setVarLens}
              hand={varHand}
              setHand={setVarHand}
            />
          </div>

          {/* Animated Pitch Tunnel Flight Replay & Reaction Window */}
          {activeHandPaths.length > 0 && (
            <section className="ov-card">
              <div className="ha-bar" style={{ marginBottom: 12 }}>
                <div>
                  <h3 className="ov-h">Pitch flight animation (batter&apos;s view)</h3>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: C.mute }}>
                    Every pitch type he faces from {side === 'all' ? (flightHand === 'R' ? 'right-handed' : 'left-handed') : side === 'R' ? 'right-handed' : 'left-handed'} pitchers, flying in its true measured Statcast path and flight time.
                  </p>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  {side === 'all' && (
                    <Seg value={flightHand} options={[['R', 'RHP flight'], ['L', 'LHP flight']]} set={setFlightHand} label="Flight pitcher hand" />
                  )}
                  <SpeedToggle slow={slow} setSlow={setSlow} />
                </div>
              </div>

              <div className="ha-two">
                <div style={{ maxWidth: 360, width: '100%', margin: '0 auto' }}>
                  <FlightPlayer key={`all-${side === 'all' ? flightHand : side}-${slow}`} paths={activeHandPaths.slice(0, 6)} slow={slow} />
                </div>
                <div className="ov-scroll">
                  <table className="ov-tbl">
                    <thead>
                      <tr>
                        <th>Pitch</th>
                        <th>Velo</th>
                        <th>Extension</th>
                        <th>Flight Time</th>
                        <th>Decision Win.</th>
                        <th>IVB / HB</th>
                        <th>Whiff%</th>
                        <th>xwOBA</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeHandPaths.slice(0, 7).map(pth => {
                        const row = pitchRows.find(r => r.code === pth.type)
                        const d = details[pth.type]
                        return (
                          <tr key={pth.type} className="ha-row-btn" onClick={() => openOne(pth.type)}>
                            <th><span className="ha-sw" style={{ background: pitchColor(pth.type) }} />{pth.name}</th>
                            <td><strong>{f1(pth.velo, ' mph')}</strong></td>
                            <td>{f1(pth.ext, ' ft')}</td>
                            <td>{Math.round(pth.T * 1000)} ms</td>
                            <td>{d?.decisionMs != null ? `${Math.round(d.decisionMs)} ms` : '–'}</td>
                            <td>{signed(pth.ivb, 0)}&quot; / {signed(pth.hb, 0)}&quot;</td>
                            <td>{pc(row?.whiff)}</td>
                            <td style={{ fontWeight: 800, color: C.ink }}>{f3(row?.xwoba)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  <p style={{ margin: '8px 0 0', fontSize: 11, color: C.faint }}>
                    Decision window = real flight time minus ~200 ms human reaction and ~150 ms swing time. Click any pitch to open its 3D spin &amp; zone breakdown.
                  </p>
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {/* VIEW 2: ONE PITCH DEEP DIVE */}
      {view === 'one' && activePitch && (
        <>
          <div className="ha-kpis">
            <div className="ha-kpi">
              <div className="ha-kpi-l">RV/100 · Seen</div>
              <div className="ha-kpi-v">{signed(activePitch.rv100)}</div>
              <div className="ha-kpi-s">{activePitch.a.n} pitches ({pc(activePitch.share, 0)})</div>
            </div>
            <div className="ha-kpi">
              <div className="ha-kpi-l">wOBA / xwOBA</div>
              <div className="ha-kpi-v">{f3(activePitch.woba)} / {f3(activePitch.xwoba)}</div>
              <div className="ha-kpi-s">Luck gap {signed3(activePitch.luck)}</div>
            </div>
            <div className="ha-kpi">
              <div className="ha-kpi-l">AVG / SLG (Expected)</div>
              <div className="ha-kpi-v">{f3(activePitch.ba)} / {f3(activePitch.slg)}</div>
              <div className="ha-kpi-s">xBA {f3(activePitch.estBa)} · xSLG {f3(activePitch.estSlg)}</div>
            </div>
            <div className="ha-kpi">
              <div className="ha-kpi-l">Whiff% / Put-Away%</div>
              <div className="ha-kpi-v">{pc(activePitch.whiff)}</div>
              <div className="ha-kpi-s">Put-Away {pc(activePitch.putAway)} · K% {pc(activePitch.kPct)}</div>
            </div>
            <div className="ha-kpi">
              <div className="ha-kpi-l">Zone Sw% / Chase%</div>
              <div className="ha-kpi-v">{pc(activePitch.zSwing)} / {pc(activePitch.chase)}</div>
              <div className="ha-kpi-s">CSW {pc(activePitch.det?.cswPct)} · Called {pc(activePitch.det?.calledPct)}</div>
            </div>
            <div className="ha-kpi">
              <div className="ha-kpi-l">Exit Velo / Hard-Hit%</div>
              <div className="ha-kpi-v">{f1(activePitch.ev, ' mph')}</div>
              <div className="ha-kpi-s">Max {f1(activePitch.det?.maxEv)} · Hard {pc(activePitch.hard)} · Brl {pc(activePitch.brl)}</div>
            </div>
            <div className="ha-kpi">
              <div className="ha-kpi-l">Bat Speed / Swing Len</div>
              <div className="ha-kpi-v">{f1(activePitch.det?.batSpeed, ' mph')}</div>
              <div className="ha-kpi-s">Len {f2(activePitch.det?.swingLen, ' ft')} · Fast {pc(activePitch.det?.fastPct)}</div>
            </div>
            <div className="ha-kpi">
              <div className="ha-kpi-l">Attack Angle / Depth</div>
              <div className="ha-kpi-v">{f1(activePitch.det?.attackAngle, '°')}</div>
              <div className="ha-kpi-s">Tilt {f1(activePitch.det?.swingTilt, '°')} · Depth {f1(activePitch.det?.contactY, '"')}</div>
            </div>
          </div>

          <PitchVariablesSection
            pitchName={pitchLabel(activePitch.code)}
            profile={oneVarProfile}
            baselineXwoba={varBase(activePitch.code)}
            lens={varLens}
            setLens={setVarLens}
            hand={varHand}
            setHand={setVarHand}
          />

          <div className="ha-equal">
            {/* Left: 2D Pitch Flight Animation & 3D Spin Viewer */}
            <section className="ov-card">
              <div className="ha-bar" style={{ marginBottom: 10 }}>
                <h3 className="ov-h">{pitchLabel(activePitch.code)} flight &amp; 3D spin</h3>
                <Seg value={flightMode} options={[['2d', '2D flight'], ['3d', '3D spin & axis']]} set={setFlightMode} label="Animation mode" />
              </div>

              {flightMode === '2d' ? (
                onePath.length > 0 ? (
                  <>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                      {side === 'all' && (
                        <Seg value={flightHand} options={[['R', 'vs RHP'], ['L', 'vs LHP']]} set={setFlightHand} label="Pitcher hand" />
                      )}
                      <SpeedToggle slow={slow} setSlow={setSlow} />
                    </div>
                    <div style={{ maxWidth: 340, width: '100%', margin: '0 auto' }}>
                      <FlightPlayer key={`one-${activePitch.code}-${side === 'all' ? flightHand : side}-${slow}`} paths={onePath} slow={slow} />
                    </div>
                  </>
                ) : (
                  <p style={{ margin: 0, fontSize: 13, color: C.mute }}>Too few tracked trajectories for this pitcher hand to animate.</p>
                )
              ) : spin3dData ? (
                <PitchSpin3D data={spin3dData} />
              ) : null}

              <dl className="ha-dl">
                <div><dt>Avg Velo</dt><dd>{f1(activePitch.det?.avgVelo, ' mph')}</dd></div>
                <div><dt>Flight Time</dt><dd>{activePitch.det?.flightMs != null ? `${Math.round(activePitch.det.flightMs)} ms` : '–'}</dd></div>
                <div><dt>Avg Spin</dt><dd>{activePitch.det?.avgSpin != null ? `${Math.round(activePitch.det.avgSpin)} rpm` : '–'}</dd></div>
                <div><dt>Sweet-Spot%</dt><dd>{pc(activePitch.det?.sweetPct)}</dd></div>
                <div><dt>Ground-Ball%</dt><dd>{pc(activePitch.det?.gbPct)}</dd></div>
                <div><dt>Pull% / Oppo%</dt><dd>{pc(activePitch.det?.pullPct, 0)} / {pc(activePitch.det?.oppoPct, 0)}</dd></div>
              </dl>
            </section>

            {/* Right: 13-Zone Plate Map */}
            <section className="ov-card">
              <div className="ha-bar" style={{ marginBottom: 8 }}>
                <h3 className="ov-h">Strike zone vs {pitchLabel(activePitch.code)}</h3>
                <Seg value={zMetric} options={ZMETRICS} set={setZMetric} label="Zone metric" />
              </div>

              {oneZones && (
                <div className="ha-zbox">
                  <div className="ha-zgrid">
                    {(['1', '2', '3', '4', '5', '6', '7', '8', '9'] as Zone13[]).map(z => {
                      const a = oneZones[z]
                      return (
                        <div key={z} className="ha-zcell" style={{ background: cellBg(zMetric, a) }} title={zone13Name(z, side === 'L' ? 'L' : 'R')}>
                          <b>{cellVal(zMetric, a)}</b>
                          <small>{a.n}p</small>
                        </div>
                      )
                    })}
                  </div>
                  <div className="ha-zout">
                    {(['11', '12', '13', '14'] as Zone13[]).map(z => {
                      const a = oneZones[z]
                      const lbl = z === '11' ? 'Up-In' : z === '12' ? 'Up-Out' : z === '13' ? 'Low-In' : 'Low-Out'
                      return (
                        <div key={z} style={{ background: cellBg(zMetric, a) }} title={zone13Name(z, side === 'L' ? 'L' : 'R')}>
                          <span>{lbl}</span>
                          <b>{cellVal(zMetric, a)}</b>
                          <span>{a.n}p</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              <dl className="ha-dl">
                <div><dt>Avg Launch Ang</dt><dd>{f1(activePitch.det?.avgLa, '°')}</dd></div>
                <div><dt>Foul%</dt><dd>{pc(activePitch.det?.foulPct)}</dd></div>
                <div><dt>Avg Miss Dist</dt><dd>{f2(activePitch.det?.missIn, '"')}</dd></div>
              </dl>
            </section>
          </div>

          <div className="ha-equal">
            <section className="ov-card">
              <h3 className="ov-h">{pitchLabel(activePitch.code)} by count</h3>
              <div className="ov-scroll">
                <table className="ov-tbl">
                  <thead>
                    <tr>
                      <th>Count</th>
                      <th>Pitches</th>
                      <th>Swing%</th>
                      <th>Whiff%</th>
                      <th>Avg EV</th>
                      <th>xwOBA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {oneCounts.map(c => (
                      <tr key={c.key}>
                        <th>{c.label}</th>
                        <td>{c.a.n}</td>
                        <td>{c.a.n >= 5 ? pc(c.a.sw / c.a.n, 0) : '–'}</td>
                        <td>{c.a.sw >= 5 ? pc(RATE.whiff(c.a), 0) : '–'}</td>
                        <td>{f1(c.ev)}</td>
                        <td style={{ fontWeight: 800, color: C.ink }}>{c.a.den >= 5 ? f3(RATE.xwoba(c.a)) : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="ov-card">
              <h3 className="ov-h">{pitchLabel(activePitch.code)} month by month</h3>
              <div className="ov-scroll">
                <table className="ov-tbl">
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th>Pitches</th>
                      <th>Swing%</th>
                      <th>Whiff%</th>
                      <th>Avg EV</th>
                      <th>xwOBA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {oneMonths.map(m => (
                      <tr key={m.key}>
                        <th>{m.label}</th>
                        <td>{m.a.n}</td>
                        <td>{m.a.n >= 5 ? pc(m.a.sw / m.a.n, 0) : '–'}</td>
                        <td>{m.a.sw >= 5 ? pc(RATE.whiff(m.a), 0) : '–'}</td>
                        <td>{f1(m.ev)}</td>
                        <td style={{ fontWeight: 800, color: C.ink }}>{m.a.den >= 5 ? f3(RATE.xwoba(m.a)) : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}

      {/* VIEW 3: BY SITUATION */}
      {view === 'sit' && (
        <div style={{ display: 'grid', gap: 16 }}>
          {sitGroups.map(g => (
            <section key={g.title} className="ov-card">
              <h3 className="ov-h">{g.title}</h3>
              <div className="ov-scroll">
                <table className="ov-tbl">
                  <thead>
                    <tr>
                      <th>Situation</th>
                      <th>Pitches</th>
                      <th>FB%</th>
                      <th>BRK%</th>
                      <th>OFF%</th>
                      <th>Whiff%</th>
                      <th>Chase%</th>
                      <th>Avg EV</th>
                      <th>xwOBA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.rows.map(r => (
                      <tr key={r.key}>
                        <th>{r.label}</th>
                        <td>{r.a.n}</td>
                        <td>{pc(r.fb, 0)}</td>
                        <td>{pc(r.brk, 0)}</td>
                        <td>{pc(r.off, 0)}</td>
                        <td>{r.a.sw >= 10 ? pc(RATE.whiff(r.a), 1) : '–'}</td>
                        <td>{r.a.out >= 10 ? pc(RATE.chase(r.a), 1) : '–'}</td>
                        <td>{f1(r.ev)}</td>
                        <td style={{ fontWeight: 800, color: C.ink }}>{r.a.den >= 10 ? f3(RATE.xwoba(r.a)) : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}

      <p style={{ margin: 0, fontSize: 11, color: C.faint, lineHeight: 1.5 }}>
        {season} MLB regular season through {through}. Source: Baseball Savant pitch and bat tracking.
      </p>
    </div>
  )
}
