'use client'

// src/components/lab-profile/HitterTrendsBoard.tsx
//
// Rebuilt Batting Lab Trends tab:
//   - PA-weighted rolling windows (50 PA, 100 PA) or Monthly breakdown (never noisy game-by-game lines)
//   - 8 authentic hitter process & mechanics trends: xwOBA (+ wOBA luck gap), Exit velocity, Barrel%, Hard-hit%,
//     Whiff%, Chase%, K% & BB%, and Bat speed (Pro unlocks Attack angle & Swing length)
//   - MLB median reference line and IL / Trade event markers from MLB transaction history.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { C, SANS } from '@/components/team/ui'
import type { HitterGameTrendRow } from '@/lib/lab-profile/hitter-data'
import type { Event } from './trendsData'
import ScrollCues from './ScrollCues'

type TrendKey = 'xwoba' | 'ev' | 'barrel' | 'hard' | 'whiff' | 'chase' | 'kbb' | 'swing'
type WindowMode = '50' | '100' | 'month'
type SwingSub = 'batSpeed' | 'attackAngle' | 'swingLen'

const TRENDS: { key: TrendKey; label: string; question: string; unit: 'rate' | 'mph' | 'pct' | 'deg' | 'ft' }[] = [
  { key: 'xwoba', label: 'xwOBA & wOBA', question: 'Is his true contact value trending up, or has luck pulled his results away?', unit: 'rate' },
  { key: 'ev', label: 'Exit velocity', question: 'Is he hitting the ball harder as the season goes on?', unit: 'mph' },
  { key: 'barrel', label: 'Barrel%', question: 'How consistently is he finding his optimal exit speed and launch angle band?', unit: 'pct' },
  { key: 'hard', label: 'Hard-hit%', question: 'Share of balls in play struck at 95 mph or harder.', unit: 'pct' },
  { key: 'whiff', label: 'Whiff%', question: 'Are pitchers missing his bat more or less often?', unit: 'pct' },
  { key: 'chase', label: 'Chase%', question: 'Is his plate discipline holding steady outside the strike zone?', unit: 'pct' },
  { key: 'kbb', label: 'K% & BB%', question: 'How have his strikeout and walk rates tracked side by side?', unit: 'pct' },
  { key: 'swing', label: 'Bat speed & path', question: 'Is his bat speed or swing geometry shifting across the season?', unit: 'mph' },
]

const MONTH_LABEL: Record<string, string> = {
  '03': 'Mar', '04': 'Apr', '05': 'May', '06': 'Jun', '07': 'Jul', '08': 'Aug', '09': 'Sep', '10': 'Oct',
}

type Bucket = {
  key: string
  label: string
  date: string
  pa: number
  woba: number | null
  xwoba: number | null
  ev: number | null
  barrel: number | null
  hard: number | null
  whiff: number | null
  chase: number | null
  kPct: number | null
  bbPct: number | null
  batSpeed: number | null
  attackAngle: number | null
  swingLen: number | null
  bbe: number
  swings: number
  batSpeedN: number
}

function shortDate(iso: string): string {
  const m = MONTH_LABEL[iso.slice(5, 7)] ?? iso.slice(5, 7)
  return `${m} ${Number(iso.slice(8, 10))}`
}

function summarize(rows: HitterGameTrendRow[]): Omit<Bucket, 'key' | 'label' | 'date'> {
  let pa = 0, w = 0, xw = 0, k = 0, bb = 0, sw = 0, wh = 0, ooz = 0, ch = 0, bbe = 0, bip = 0, hard = 0, brl = 0
  let evSum = 0, evN = 0, bsSum = 0, bsN = 0, aaSum = 0, aaN = 0, slSum = 0, slN = 0
  for (const r of rows) {
    pa += r.pa; w += r.wobaSum; xw += r.xwobaSum; k += r.k; bb += r.bb
    sw += r.swings; wh += r.whiffs; ooz += r.ooz; ch += r.chases
    bbe += r.bbe; bip += r.bip; hard += r.hard; brl += r.barrels
    evSum += r.evSum; evN += r.evN
    bsSum += r.batSpeedSum; bsN += r.batSpeedN
    aaSum += r.attackSum; aaN += r.attackN
    slSum += r.swingLenSum; slN += r.swingLenN
  }
  return {
    pa,
    woba: pa >= 10 ? w / pa : null,
    xwoba: pa >= 10 ? xw / pa : null,
    ev: evN >= 8 ? evSum / evN : null,
    barrel: bbe >= 8 ? (brl / bbe) * 100 : null,
    hard: bip >= 8 ? (hard / bip) * 100 : null,
    whiff: sw >= 15 ? (wh / sw) * 100 : null,
    chase: ooz >= 15 ? (ch / ooz) * 100 : null,
    kPct: pa >= 15 ? (k / pa) * 100 : null,
    bbPct: pa >= 15 ? (bb / pa) * 100 : null,
    batSpeed: bsN >= 10 ? bsSum / bsN : null,
    attackAngle: aaN >= 10 ? aaSum / aaN : null,
    swingLen: slN >= 10 ? slSum / slN : null,
    bbe,
    swings: sw,
    batSpeedN: bsN,
  }
}

function fmtVal(unit: 'rate' | 'mph' | 'pct' | 'deg' | 'ft', v: number | null): string {
  if (v == null) return '–'
  if (unit === 'rate') return v.toFixed(3).replace(/^0/, '')
  if (unit === 'pct') return `${v.toFixed(1)}%`
  if (unit === 'deg') return `${v.toFixed(1)}°`
  if (unit === 'ft') return `${v.toFixed(2)} ft`
  return v.toFixed(1)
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

const CSS = `
.ht{display:grid;gap:16px;font-variant-numeric:tabular-nums;color:${C.ink}}
.ht-tabs{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid ${C.line}}
.ht-tabs button{min-height:44px;padding:0 12px;border:0;border-bottom:3px solid transparent;background:none;font:inherit;font-size:13px;font-weight:700;color:${C.mute};cursor:pointer;white-space:nowrap}
.ht-tabs button[aria-selected=true]{border-bottom-color:${C.orange};color:${C.orangeText}}
.ht-bar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin:10px 0 12px}
.ht-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}
.ht-kpi{border:1px solid ${C.line};border-radius:6px;padding:10px 12px;background:${C.cream}}
.ht-kpi-l{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute}}
.ht-kpi-v{font-size:21px;font-weight:800;line-height:1.15;margin-top:2px}
.ht-kpi-s{font-size:11px;color:${C.mute};margin-top:2px}
.ht-chart{height:340px;width:100%}
.ht-legend{display:flex;flex-wrap:wrap;gap:14px;font-size:12px;font-weight:600;color:${C.body};margin-top:6px}
.ht-legend span{display:inline-flex;align-items:center;gap:6px}
.ht-legend i{display:inline-block;width:14px;height:3px}
.ht-tip{background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px;padding:8px 10px;font-size:12px;color:${C.ink}}
.ht-tip b{display:block;margin-bottom:3px}
.ht-events{display:grid;gap:6px;margin-top:10px}
.ht-ev{display:flex;gap:10px;align-items:baseline;font-size:12.5px;padding:6px 0;border-bottom:1px solid ${C.line}}
.ht-ev span{color:${C.mute};min-width:66px;font-weight:600}
.ht-pro-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;border:1px solid ${C.line};border-radius:6px;padding:12px;background:${C.cream};margin-top:12px}
.ht-pro-bar a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:6px;background:${C.orange};color:${C.card};font-size:13px;font-weight:800;text-decoration:none}
@media(max-width:900px){.ht-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.ht-chart{height:280px}}
`

export default function HitterTrendsBoard({
  rows,
  name,
  season,
  isPro,
  events,
  medians,
}: {
  rows: HitterGameTrendRow[]
  name: string
  season: number
  isPro: boolean
  events: Event[]
  medians: Record<string, number | null>
}) {
  const [trend, setTrend] = useState<TrendKey>('xwoba')
  const [win, setWin] = useState<WindowMode>('50')
  const [swSub, setSwSub] = useState<SwingSub>('batSpeed')

  const seasonTotals = useMemo(() => summarize(rows), [rows])

  const monthly = useMemo<Bucket[]>(() => {
    const byM = new Map<string, HitterGameTrendRow[]>()
    for (const r of rows) {
      const m = r.date.slice(0, 7)
      const arr = byM.get(m)
      if (arr) arr.push(r)
      else byM.set(m, [r])
    }
    return [...byM.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([m, gs]) => ({
        key: m,
        label: MONTH_LABEL[m.slice(5, 7)] ?? m,
        date: gs[gs.length - 1].date,
        ...summarize(gs),
      }))
      .filter(b => b.pa >= 10)
  }, [rows])

  const points = useMemo<Bucket[]>(() => {
    if (win === 'month') return monthly
    const targetPa = win === '100' ? 100 : 50
    const minPa = Math.min(25, targetPa)
    const out: Bucket[] = []
    for (let i = 0; i < rows.length; i++) {
      let accPa = 0
      let j = i
      while (j >= 0 && accPa < targetPa) {
        accPa += rows[j].pa
        j--
      }
      if (accPa < minPa) continue
      const slice = rows.slice(j + 1, i + 1)
      out.push({
        key: `${rows[i].date}-${rows[i].gamePk}`,
        label: shortDate(rows[i].date),
        date: rows[i].date,
        ...summarize(slice),
      })
    }
    return out
  }, [rows, win, monthly])

  const seasonEvents = useMemo(
    () => events.filter(e => e.date.startsWith(String(season))),
    [events, season],
  )

  if (!rows.length) {
    return (
      <div className="ov-card" style={{ fontFamily: SANS }}>
        <p style={{ margin: 0, fontSize: 14, color: C.mute }}>No game-level MLB plate appearances stored for {name} in {season} yet.</p>
      </div>
    )
  }

  const def = TRENDS.find(t => t.key === trend)!
  const activeUnit: 'rate' | 'mph' | 'pct' | 'deg' | 'ft' =
    trend === 'swing'
      ? swSub === 'attackAngle'
        ? 'deg'
        : swSub === 'swingLen'
        ? 'ft'
        : 'mph'
      : def.unit

  const primaryKey: keyof Bucket =
    trend === 'xwoba'
      ? 'xwoba'
      : trend === 'ev'
      ? 'ev'
      : trend === 'barrel'
      ? 'barrel'
      : trend === 'hard'
      ? 'hard'
      : trend === 'whiff'
      ? 'whiff'
      : trend === 'chase'
      ? 'chase'
      : trend === 'kbb'
      ? 'kPct'
      : swSub === 'attackAngle'
      ? 'attackAngle'
      : swSub === 'swingLen'
      ? 'swingLen'
      : 'batSpeed'

  const secondaryKey: keyof Bucket | null =
    trend === 'xwoba' ? 'woba' : trend === 'kbb' ? 'bbPct' : null

  const primaryLabel =
    trend === 'xwoba'
      ? 'xwOBA'
      : trend === 'kbb'
      ? 'K%'
      : trend === 'swing'
      ? swSub === 'attackAngle'
        ? 'Attack angle'
        : swSub === 'swingLen'
        ? 'Swing length'
        : 'Bat speed'
      : def.label

  const secondaryLabel = trend === 'xwoba' ? 'Actual wOBA' : trend === 'kbb' ? 'BB%' : null

  const medianRef =
    trend === 'xwoba'
      ? medians.xwoba
      : trend === 'ev'
      ? medians.ev
      : trend === 'barrel'
      ? medians.brl != null
        ? medians.brl * 100
        : null
      : trend === 'hard'
      ? medians.hh != null
        ? medians.hh * 100
        : null
      : trend === 'whiff'
      ? medians.whiff != null
        ? medians.whiff * 100
        : null
      : trend === 'chase'
      ? medians.chase != null
        ? medians.chase * 100
        : null
      : trend === 'swing' && swSub === 'batSpeed'
      ? medians.batSpeed
      : null

  const latest = points.filter(p => p[primaryKey] != null).at(-1) ?? null
  const seasonPrimary = seasonTotals[primaryKey] as number | null
  const latestPrimary = latest ? (latest[primaryKey] as number | null) : null
  const delta = seasonPrimary != null && latestPrimary != null ? latestPrimary - seasonPrimary : null

  const markerAnchors = seasonEvents
    .map(ev => {
      const target = points.find(p => p.date >= ev.date)
      return target ? { ...ev, x: target.label } : null
    })
    .filter((x): x is NonNullable<typeof x> => x != null)

  const yTick = (v: number) =>
    activeUnit === 'rate'
      ? v.toFixed(3).replace(/^0/, '')
      : activeUnit === 'pct'
      ? `${Math.round(v)}%`
      : activeUnit === 'ft'
      ? v.toFixed(1)
      : String(Math.round(v * 10) / 10)

  return (
    <div className="ht" style={{ fontFamily: SANS }}>
      <style>{CSS}</style>
      <ScrollCues />

      <section className="ov-card">
        <div className="ht-tabs" role="tablist" aria-label="Hitter trends">
          {TRENDS.map(t => (
            <button key={t.key} type="button" role="tab" aria-selected={trend === t.key} onClick={() => setTrend(t.key)}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="ht-bar">
          <p style={{ margin: 0, fontSize: 13, color: C.body }}>{def.question}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            {trend === 'swing' && (
              <Seg
                label="Swing metric"
                value={swSub}
                set={v => {
                  if (!isPro && v !== 'batSpeed') return
                  setSwSub(v)
                }}
                options={[
                  ['batSpeed', 'Bat speed'],
                  ['attackAngle', isPro ? 'Attack angle' : 'Attack angle (Pro)'],
                  ['swingLen', isPro ? 'Swing length' : 'Swing length (Pro)'],
                ]}
              />
            )}
            <Seg
              label="Rolling window"
              value={win}
              set={setWin}
              options={[['50', '50 PA'], ['100', '100 PA'], ['month', 'Monthly']]}
            />
          </div>
        </div>

        <div className="ht-kpis">
          <div className="ht-kpi">
            <div className="ht-kpi-l">{season} Season</div>
            <div className="ht-kpi-v">{fmtVal(activeUnit, seasonPrimary)}</div>
            <div className="ht-kpi-s">{seasonTotals.pa} PA tracked</div>
          </div>
          <div className="ht-kpi">
            <div className="ht-kpi-l">Latest ({win === 'month' ? latest?.label ?? 'Month' : `${win} PA`})</div>
            <div className="ht-kpi-v">{fmtVal(activeUnit, latestPrimary)}</div>
            <div className="ht-kpi-s">{latest ? `${latest.pa} PA through ${latest.label}` : 'Waiting on sample'}</div>
          </div>
          <div className="ht-kpi">
            <div className="ht-kpi-l">Recent vs Season</div>
            <div className="ht-kpi-v">
              {delta == null ? '–' : `${delta >= 0 ? '+' : '-'}${fmtVal(activeUnit, Math.abs(delta))}`}
            </div>
            <div className="ht-kpi-s">Current rolling direction</div>
          </div>
          <div className="ht-kpi">
            <div className="ht-kpi-l">MLB Median</div>
            <div className="ht-kpi-v">{fmtVal(activeUnit, medianRef)}</div>
            <div className="ht-kpi-s">{medianRef != null ? '200+ PA qualified hitters' : 'No league baseline'}</div>
          </div>
        </div>

        <div className="ht-chart">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={points} margin={{ top: 18, right: 16, bottom: 4, left: 0 }}>
              <CartesianGrid stroke={C.line} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.mute }} tickLine={false} axisLine={{ stroke: C.lineStrong }} minTickGap={22} />
              <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: C.mute }} tickLine={false} axisLine={false} width={48} tickFormatter={yTick} />
              <Tooltip
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as Bucket | undefined
                  if (!active || !row) return null
                  return (
                    <div className="ht-tip">
                      <b>{row.label} ({row.pa} PA)</b>
                      <div>{primaryLabel}: <strong>{fmtVal(activeUnit, row[primaryKey] as number | null)}</strong></div>
                      {secondaryKey && secondaryLabel && (
                        <div>{secondaryLabel}: <strong>{fmtVal(activeUnit, row[secondaryKey] as number | null)}</strong></div>
                      )}
                      {trend === 'xwoba' && row.woba != null && row.xwoba != null && (
                        <div style={{ color: C.mute, marginTop: 2 }}>
                          Luck gap (wOBA - xwOBA): {row.woba - row.xwoba >= 0 ? '+' : '-'}{Math.abs(row.woba - row.xwoba).toFixed(3).replace(/^0/, '')}
                        </div>
                      )}
                    </div>
                  )
                }}
              />
              {medianRef != null && (
                <ReferenceLine
                  y={medianRef}
                  stroke={C.stone}
                  strokeDasharray="4 4"
                  label={{ value: `MLB ${fmtVal(activeUnit, medianRef)}`, position: 'insideTopRight', fontSize: 10, fill: C.mute }}
                />
              )}
              {markerAnchors.map((m, idx) => (
                <ReferenceLine
                  key={`${m.kind}-${m.date}-${idx}`}
                  x={m.x}
                  stroke={m.kind === 'il' ? C.bad : C.good}
                  strokeDasharray="3 3"
                  label={{ value: m.kind === 'il' ? 'IL' : 'Trade', position: 'top', fontSize: 10, fontWeight: 700, fill: m.kind === 'il' ? C.bad : C.good }}
                />
              ))}
              <Line
                type="linear"
                dataKey={primaryKey}
                name={primaryLabel}
                stroke={C.orange}
                strokeWidth={2.5}
                dot={win === 'month' ? { r: 3.5, fill: C.orange, strokeWidth: 0 } : false}
                activeDot={{ r: 5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
              {secondaryKey && secondaryLabel && (
                <Line
                  type="linear"
                  dataKey={secondaryKey}
                  name={secondaryLabel}
                  stroke={C.blue}
                  strokeWidth={2}
                  strokeDasharray={trend === 'xwoba' ? '6 3' : undefined}
                  dot={win === 'month' ? { r: 3, fill: C.blue, strokeWidth: 0 } : false}
                  activeDot={{ r: 5 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="ht-legend">
          <span><i style={{ background: C.orange }} />{primaryLabel}</span>
          {secondaryLabel && <span><i style={{ background: C.blue }} />{secondaryLabel}</span>}
          {medianRef != null && <span><i style={{ background: C.stone }} />MLB median ({fmtVal(activeUnit, medianRef)})</span>}
        </div>

        {!isPro && (
          <div className="ht-pro-bar">
            <span style={{ fontSize: 13, color: C.body }}>
              <strong>Pro layer:</strong> Unlock rolling Attack Angle and Swing Length tracks to see whether mechanical shifts drove hot or cold stretches.
            </span>
            <Link href="/pricing">See Pro</Link>
          </div>
        )}
      </section>

      <section className="ov-card">
        <h3 className="ov-h" style={{ marginTop: 0 }}>Month-by-month breakdown</h3>
        <div className="ov-scroll">
          <table className="ov-tbl">
            <thead>
              <tr>
                <th>Month</th>
                <th>PA</th>
                <th>wOBA</th>
                <th>xwOBA</th>
                <th>wOBA - xwOBA</th>
                <th>Avg EV</th>
                <th>Hard-Hit%</th>
                <th>Barrel%</th>
                <th>Whiff%</th>
                <th>Chase%</th>
                <th>K%</th>
                <th>BB%</th>
                <th>Bat Speed</th>
              </tr>
            </thead>
            <tbody>
              {monthly.map(m => {
                const gap = m.woba != null && m.xwoba != null ? m.woba - m.xwoba : null
                return (
                  <tr key={m.key}>
                    <th>{m.label}</th>
                    <td>{m.pa}</td>
                    <td>{fmtVal('rate', m.woba)}</td>
                    <td>{fmtVal('rate', m.xwoba)}</td>
                    <td>{gap == null ? '–' : `${gap >= 0 ? '+' : '-'}${Math.abs(gap).toFixed(3).replace(/^0/, '')}`}</td>
                    <td>{fmtVal('mph', m.ev)}</td>
                    <td>{fmtVal('pct', m.hard)}</td>
                    <td>{fmtVal('pct', m.barrel)}</td>
                    <td>{fmtVal('pct', m.whiff)}</td>
                    <td>{fmtVal('pct', m.chase)}</td>
                    <td>{fmtVal('pct', m.kPct)}</td>
                    <td>{fmtVal('pct', m.bbPct)}</td>
                    <td>{fmtVal('mph', m.batSpeed)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {seasonEvents.length > 0 && (
        <section className="ov-card">
          <h3 className="ov-h" style={{ marginTop: 0 }}>Season markers ({season})</h3>
          <div className="ht-events">
            {seasonEvents.map((e, i) => (
              <div key={`${e.date}-${i}`} className="ht-ev">
                <span>{shortDate(e.date)}</span>
                <strong style={{ color: e.kind === 'il' ? C.bad : C.good }}>{e.kind === 'il' ? 'Injured list' : 'Trade'}</strong>
                <div style={{ color: C.body }}>{e.text}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      <p style={{ margin: 0, fontSize: 11, color: C.faint, lineHeight: 1.5 }}>
        {season} MLB regular season. Rolling windows pool games backward until reaching 50 or 100 PA (minimum 25 PA early in the season). Straight point-to-point lines describe observed performance and do not project forward.
      </p>
    </div>
  )
}
