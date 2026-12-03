'use client'

import { useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

// The pitch-level views of The MLB test: where every pitch he faced (or threw) was, where the hot and cold zones are at each level beside the majors, how he has been hitting the ball month by
// month, and where it goes. All plain data in; the server page (src/lib/mlb-test/maps.ts) does the counting. EVERY panel prints the number of pitches or balls in play behind it, and a
// square or point with too few behind it is left blank or faded rather than shown as a rate.
//   PitchMap      the pitches, as the catcher sees them, with the strike zone box, coloured by what happened.
//   HotZones      one grid of quarter-foot squares per level (the majors last), coloured by the chosen measure; squares with fewer than MIN_CELL pitches stay blank.
//   BattedTrend   a measure of how he hits the ball (ground-ball %, line-drive %, fly-ball %, average launch angle, hard-hit %) month by month, with the balls in play under each month.
//   SprayMap      where the balls in play went (hit coordinates), minor-league data only.

const INK = '#1A1A1A', ORANGE = '#FF5722', LINE = '#e7e2d8', MUTE = '#8a8275'
const FONT = 'var(--font-redhat), system-ui, sans-serif'
const MIN_CELL = 5          // pitches in a square before it is coloured
const MIN_AB = 3            // at-bats in a square before its batting average is shown
const SMALL_BIP = 20        // balls in play behind a month before its point is drawn faded
const OUT_COLOR = ['#b9b09b', '#2F63A8', '#D4533B', '#F59E0B', '#6b6354', '#16A34A', '#FF5722']
const OUT_LABEL = ['Ball', 'Called strike', 'Swing and miss', 'Foul', 'In play, out', 'In play, hit', 'Home run']

export type Cells = Record<'n' | 'sw' | 'wh' | 'cs' | 'ab' | 'h' | 'tb' | 'k', number[]>
export type MapView = {
  key: string; label: string; pitches: number; tracked: number; bip: number; szTop: number | null; szBot: number | null
  cells: Cells | null; points: [number, number, number][]; spray: [number, number, number][]
}
export type TrendPoint = { key: string; month: string; label: string; level: string; n: number; gb: number; ld: number; fb: number; pu: number; hard: number; la_sum: number; la_n: number; ev_n: number }
const GX0 = -1.5, GZ0 = 0.5, GS = 0.25, NX = 12, NZ = 16

const select = { height: 34, padding: '0 8px', border: `1px solid ${LINE}`, borderRadius: 6, background: '#fff', font: 'inherit', fontSize: 14, fontWeight: 700, color: INK } as const
const pill = (on: boolean) => ({ padding: '5px 11px', border: `1px solid ${LINE}`, borderRadius: 6, background: on ? INK : '#fff', color: on ? '#FAF8F3' : INK, font: 'inherit', fontSize: 13, fontWeight: 700, cursor: 'pointer' }) as const
const Foot = ({ children }: { children: React.ReactNode }) => <p style={{ margin: '6px 0 0', fontSize: 12, color: MUTE }}>{children}</p>

// view box: x from -2 to 2 ft across 240, z from 0.5 to 4.5 ft up 280
const X = (ft: number) => ((ft + 2) / 4) * 240
const Y = (ft: number) => 280 - ((ft - 0.5) / 4) * 280

function ZoneBox({ top, bot }: { top: number | null; bot: number | null }) {
  const t = top ?? 3.4, b = bot ?? 1.6, l = X(-0.708), r = X(0.708)
  return (
    <g>
      <rect x={l} y={Y(t)} width={r - l} height={Y(b) - Y(t)} fill="none" stroke={INK} strokeWidth="1.4" />
      {[1, 2].map(k => <line key={'v' + k} x1={l + ((r - l) * k) / 3} x2={l + ((r - l) * k) / 3} y1={Y(t)} y2={Y(b)} stroke={LINE} />)}
      {[1, 2].map(k => <line key={'h' + k} y1={Y(t) + ((Y(b) - Y(t)) * k) / 3} y2={Y(t) + ((Y(b) - Y(t)) * k) / 3} x1={l} x2={r} stroke={LINE} />)}
      <polygon points={`${X(-0.708)},${Y(0.6)} ${X(0.708)},${Y(0.6)} ${X(0.708)},${Y(0.45)} ${X(0)},${Y(0.3)} ${X(-0.708)},${Y(0.45)}`} fill="#fff" stroke={INK} strokeWidth="1" />
    </g>
  )
}

function Legend() {
  return (
    <div style={{ display: 'flex', gap: '4px 14px', flexWrap: 'wrap', marginTop: 6, fontSize: 12, color: MUTE }}>
      {OUT_LABEL.map((l, i) => <span key={l} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 10, background: OUT_COLOR[i] }} />{l}</span>)}
    </div>
  )
}

export function PitchMap({ views, who }: { views: MapView[]; who: string }) {
  const withPts = views.filter(v => v.points.length > 0)
  const [k, setK] = useState(withPts[withPts.length - 1]?.key ?? '')
  const v = withPts.find(x => x.key === k) ?? withPts[0]
  if (!v) return <p style={{ margin: 0, fontSize: 14, color: MUTE }}>No pitch locations are stored for these levels yet. Locations exist for Triple-A, Single-A and the majors; High-A and Double-A track the pitch type only, or nothing.</p>
  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        {withPts.map(x => <button key={x.key} type="button" onClick={() => setK(x.key)} aria-pressed={x.key === v.key} style={pill(x.key === v.key)}>{x.label} · {x.tracked.toLocaleString('en-US')} pitches</button>)}
      </div>
      <svg viewBox="0 0 240 290" role="img" aria-label={`Pitch map, ${v.label}`} style={{ width: '100%', maxWidth: 420, height: 'auto', display: 'block', background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6 }}>
        <ZoneBox top={v.szTop} bot={v.szBot} />
        {v.points.map((p, i) => <circle key={i} cx={X(p[0])} cy={Y(p[1])} r={p[2] >= 5 ? 3.4 : 2.6} fill={OUT_COLOR[p[2]]} fillOpacity={p[2] === 0 ? 0.45 : 0.85} stroke="#fff" strokeWidth={0.4} />)}
      </svg>
      <Legend />
      <Foot>{v.label}: {v.tracked.toLocaleString('en-US')} of {v.pitches.toLocaleString('en-US')} pitches have a location{v.points.length < v.tracked ? `; ${v.points.length.toLocaleString('en-US')} are drawn, taken evenly across the ${who}` : ''}. As the catcher sees them; the box is the average strike zone.</Foot>
    </div>
  )
}

const HOT_METRICS = [
  { key: 'avg', label: 'Batting average on the pitch that ended the plate appearance', short: 'AVG' },
  { key: 'whiff', label: 'Swing-and-miss rate (misses per swing)', short: 'Whiff %' },
  { key: 'swing', label: 'Swing rate', short: 'Swing %' },
  { key: 'pitches', label: 'Where the pitches were (share of pitches)', short: 'Pitches' },
] as const
function cellValue(c: Cells, i: number, m: (typeof HOT_METRICS)[number]['key'], total: number): number | null {
  if (m === 'avg') return c.ab[i] >= MIN_AB ? c.h[i] / c.ab[i] : null
  if (c.n[i] < MIN_CELL) return null
  if (m === 'whiff') return c.sw[i] >= MIN_AB ? c.wh[i] / c.sw[i] : null
  if (m === 'swing') return c.sw[i] / c.n[i]
  return total ? c.n[i] / total : null
}
function heat(v: number, lo: number, hi: number): string {
  const t = hi > lo ? Math.min(1, Math.max(0, (v - lo) / (hi - lo))) : 0.5
  // pale cream to the site's orange to a deep red-orange
  const a = [250, 248, 243], b = [255, 87, 34], c = [160, 30, 10]
  const mix = t < 0.6 ? a.map((x, i) => x + (b[i] - x) * (t / 0.6)) : b.map((x, i) => x + (c[i] - x) * ((t - 0.6) / 0.4))
  return `rgb(${mix.map(Math.round).join(',')})`
}

export function HotZones({ views, pitcher }: { views: MapView[]; pitcher?: boolean }) {
  const [m, setM] = useState<(typeof HOT_METRICS)[number]['key']>('avg')
  const withCells = views.filter(v => v.cells && v.tracked > 0)
  if (!withCells.length) return <p style={{ margin: 0, fontSize: 14, color: MUTE }}>No pitch locations are stored for these levels yet, so there are no zones to colour.</p>
  const all = withCells.flatMap(v => Array.from({ length: NX * NZ }, (_, i) => cellValue(v.cells!, i, m, v.tracked)).filter((x): x is number => x != null))
  const lo = all.length ? Math.min(...all) : 0, hi = all.length ? Math.max(...all) : 1
  const meta = HOT_METRICS.find(x => x.key === m)!
  return (
    <div>
      <select aria-label="Measure" value={m} onChange={e => setM(e.target.value as typeof m)} style={{ ...select, marginBottom: 10 }}>
        {HOT_METRICS.map(x => <option key={x.key} value={x.key}>{pitcher && x.key === 'avg' ? 'Batting average against' : x.label}</option>)}
      </select>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
        {withCells.map(v => (
          <div key={v.key}>
            <div style={{ fontSize: 13, fontWeight: 800 }}>{v.label}</div>
            <svg viewBox="0 0 240 290" role="img" aria-label={`Hot zones, ${v.label}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6 }}>
              {Array.from({ length: NX * NZ }, (_, i) => {
                const val = cellValue(v.cells!, i, m, v.tracked)
                if (val == null) return null
                const ix = i % NX, iz = Math.floor(i / NX)
                const x0 = GX0 + ix * GS, z0 = GZ0 + iz * GS
                return <rect key={i} x={X(x0)} y={Y(z0 + GS)} width={X(x0 + GS) - X(x0)} height={Y(z0) - Y(z0 + GS)} fill={heat(val, lo, hi)} fillOpacity={0.92}><title>{`${meta.short} ${m === 'avg' ? val.toFixed(3).replace(/^0/, '') : m === 'pitches' ? `${(val * 100).toFixed(1)}%` : `${(val * 100).toFixed(0)}%`} on ${v.cells!.n[i]} pitches`}</title></rect>
              })}
              <ZoneBox top={v.szTop} bot={v.szBot} />
            </svg>
            <div style={{ fontSize: 12, color: MUTE }}>{v.tracked.toLocaleString('en-US')} pitches · {v.bip.toLocaleString('en-US')} in play</div>
          </div>
        ))}
      </div>
      <Foot>{meta.label}. Squares with fewer than {m === 'avg' ? `${MIN_AB} at-bats` : m === 'whiff' ? `${MIN_AB} swings` : `${MIN_CELL} pitches`} are left blank rather than coloured, so a thin square never looks like a hot one. Darker is higher, scaled across all the grids shown ({lo > 0 || hi > 0 ? `${m === 'avg' ? lo.toFixed(3).replace(/^0/, '') : `${(lo * 100).toFixed(0)}%`} to ${m === 'avg' ? hi.toFixed(3).replace(/^0/, '') : `${(hi * 100).toFixed(0)}%`}` : 'no range'}). Catcher&apos;s view.</Foot>
    </div>
  )
}

const TREND_METRICS = [
  { key: 'gb', label: 'Ground-ball %', get: (p: TrendPoint) => (p.n ? p.gb / p.n : null), pct: true },
  { key: 'ld', label: 'Line-drive %', get: (p: TrendPoint) => (p.n ? p.ld / p.n : null), pct: true },
  { key: 'fb', label: 'Fly-ball %', get: (p: TrendPoint) => (p.n ? p.fb / p.n : null), pct: true },
  { key: 'la', label: 'Average launch angle (degrees)', get: (p: TrendPoint) => (p.la_n ? p.la_sum / p.la_n : null), pct: false },
  { key: 'hard', label: 'Hard-hit % (95+ mph)', get: (p: TrendPoint) => (p.ev_n ? p.hard / p.ev_n : null), pct: true },
] as const
const LEVEL_COLOR: Record<string, string> = { fsl: '#b9b09b', a: '#b9b09b', higha: '#F7A27F', aa: '#F4723E', aaa: '#FF5722', mlb: INK }

export function BattedTrend({ points, labels }: { points: TrendPoint[]; labels: Record<string, string> }) {
  const [m, setM] = useState<(typeof TREND_METRICS)[number]['key']>('gb')
  const meta = TREND_METRICS.find(x => x.key === m)!
  const rows = points.map((p, i) => ({ ...p, i, value: meta.get(p) }))
  if (rows.length < 2) return <p style={{ margin: 0, fontSize: 14, color: MUTE }}>He needs balls in play in at least two months to draw a trend.</p>
  const fmt = (v: number | null) => (v == null ? '—' : meta.pct ? `${(v * 100).toFixed(0)}%` : `${v.toFixed(1)}°`)
  const overall = (() => { const n = points.reduce((a, p) => a + (m === 'la' ? p.la_n : m === 'hard' ? p.ev_n : p.n), 0); const s = points.reduce((a, p) => a + (m === 'gb' ? p.gb : m === 'ld' ? p.ld : m === 'fb' ? p.fb : m === 'hard' ? p.hard : p.la_sum), 0); return n ? (m === 'la' ? s / n : s / n) : null })()
  // the level changes along the line, marked so "he moved up here" can be seen
  const changes = rows.filter((r, i) => i > 0 && r.level !== rows[i - 1].level)
  const Tick = ({ x, y, payload }: { x?: number | string; y?: number | string; payload?: { value?: unknown } }) => {
    const r = rows[Number(payload?.value)]
    if (!r) return null
    return (
      <g transform={`translate(${x},${y})`}>
        <text dy={14} textAnchor="middle" fill={MUTE} fontSize={11} fontFamily={FONT}>{r.label}</text>
        <text dy={28} textAnchor="middle" fill={INK} fontSize={10.5} fontWeight={700} fontFamily={FONT}>{r.n} BIP{r.n < SMALL_BIP ? ' *' : ''}</text>
      </g>
    )
  }
  return (
    <div>
      <select aria-label="Measure" value={m} onChange={e => setM(e.target.value as typeof m)} style={{ ...select, marginBottom: 8 }}>
        {TREND_METRICS.map(x => <option key={x.key} value={x.key}>{x.label}</option>)}
      </select>
      <div style={{ width: '100%', height: 296 }}>
        <ResponsiveContainer>
          <LineChart data={rows} margin={{ top: 22, right: 14, bottom: 14, left: 0 }}>
            <CartesianGrid stroke={LINE} vertical={false} />
            <XAxis dataKey="i" type="number" domain={[0, rows.length - 1]} ticks={rows.map(r => r.i).filter((_, i) => rows.length <= 14 || i % Math.ceil(rows.length / 14) === 0)} tick={Tick} tickLine={false} axisLine={{ stroke: LINE }} height={46} interval={0} />
            <YAxis tick={{ fontSize: 12, fill: MUTE, fontFamily: FONT }} tickLine={false} axisLine={false} width={44} tickFormatter={v => fmt(Number(v))} domain={['auto', 'auto']} />
            <Tooltip contentStyle={{ borderRadius: 6, border: `1px solid ${LINE}`, fontFamily: FONT, fontSize: 13 }} formatter={v => [fmt(Number(v)), meta.label]} labelFormatter={l => { const r = rows[Number(l)]; return r ? `${r.label} · ${labels[r.level] ?? r.level} · ${r.n} balls in play` : '' }} />
            {overall != null && <ReferenceLine y={overall} stroke={INK} strokeDasharray="4 4" label={{ value: `overall ${fmt(overall)}`, position: 'insideTopRight', fontSize: 11, fill: INK, fontFamily: FONT }} />}
            {changes.map(c => <ReferenceLine key={c.key} x={c.i} stroke={MUTE} strokeDasharray="3 3" label={{ value: labels[c.level] ?? c.level, position: 'top', fontSize: 11, fill: INK, fontFamily: FONT }} />)}
            <Line dataKey="value" stroke={ORANGE} strokeWidth={2.4} isAnimationActive={false} connectNulls
              dot={(p: { cx?: number; cy?: number; index?: number; payload?: { level: string; n: number } }) => (p.cx == null || p.cy == null || p.payload == null ? <g key={`d${p.index}`} /> : <circle key={`d${p.index}`} cx={p.cx} cy={p.cy} r={4} fill={LEVEL_COLOR[p.payload.level] ?? ORANGE} fillOpacity={p.payload.n < SMALL_BIP ? 0.35 : 1} stroke="#fff" strokeWidth={1} />)} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <Foot>One point a month, with the balls in play behind it printed underneath (BIP). * = under {SMALL_BIP}, drawn faded. Dot colour is the level that month (grey Single-A, orange climbing, black the majors). Ground balls and a low launch angle mean he is hitting the ball into the ground; a rising launch angle and fewer ground balls would show him getting under it.</Foot>
    </div>
  )
}

export function SprayMap({ views }: { views: MapView[] }) {
  const withSpray = views.filter(v => v.spray.length > 0)
  const [k, setK] = useState(withSpray[withSpray.length - 1]?.key ?? '')
  const v = withSpray.find(x => x.key === k) ?? withSpray[0]
  if (!v) return <p style={{ margin: 0, fontSize: 14, color: MUTE }}>No hit locations are stored for these levels yet.</p>
  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        {withSpray.map(x => <button key={x.key} type="button" onClick={() => setK(x.key)} aria-pressed={x.key === v.key} style={pill(x.key === v.key)}>{x.label} · {x.bip.toLocaleString('en-US')} in play</button>)}
      </div>
      <svg viewBox="0 0 220 210" role="img" aria-label={`Where the balls in play went, ${v.label}`} style={{ width: '100%', maxWidth: 420, height: 'auto', display: 'block', background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6 }}>
        <path d="M110 195 L10 90 Q110 5 210 90 Z" fill="#EDE8E0" stroke="#D4C9C0" strokeWidth="1" />
        <path d="M110 195 L68 153 L110 111 L152 153 Z" fill="#E2D5CB" stroke="#D4C9C0" strokeWidth=".5" />
        <line x1="110" y1="195" x2="10" y2="90" stroke="#C4BDB7" strokeWidth=".5" strokeDasharray="4,3" />
        <line x1="110" y1="195" x2="210" y2="90" stroke="#C4BDB7" strokeWidth=".5" strokeDasharray="4,3" />
        <polygon points="110,200 106,195 108,189 112,189 114,195" fill={INK} />
        {v.spray.map((p, i) => <circle key={i} cx={(p[0] / 250) * 220} cy={(p[1] / 250) * 200} r={p[2] >= 5 ? 3.2 : 2.6} fill={OUT_COLOR[p[2]]} fillOpacity={0.85} stroke="#fff" strokeWidth={0.4} />)}
      </svg>
      <div style={{ display: 'flex', gap: '4px 14px', flexWrap: 'wrap', marginTop: 6, fontSize: 12, color: MUTE }}>
        {[4, 5, 6].map(i => <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 10, background: OUT_COLOR[i] }} />{OUT_LABEL[i]}</span>)}
      </div>
      <Foot>{v.label}: {v.spray.length.toLocaleString('en-US')} of {v.bip.toLocaleString('en-US')} balls in play are drawn.</Foot>
    </div>
  )
}
