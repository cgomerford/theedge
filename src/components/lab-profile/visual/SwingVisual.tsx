'use client'
// src/components/lab-profile/visual/SwingVisual.tsx
//
// Batting Lab Swing tab: his last three seasons as pictures (build brief 2026-12-30). Titles name the data; nothing here states a conclusion.
import { useId, useMemo, useState } from 'react'
import { pitchLabel } from '@/lib/lab/pitch-meta'
import type { Family, HitterVisual, LeagueMark, Side, VisualLeague, VisualSeason } from '@/lib/lab-profile/hitter-visual'
import ScrollCues from '../ScrollCues'
import { useTabShareCard, type TabShareCardSpec } from '../TabShareContext'
import { Chart, ChipToggle, CSS, GRID, INK, MLB, MONTH, MUTE, Ridge, Scale, SeasonKey, Seasons, SeasonSlope, SIDE_OPTIONS, T, ZoneGrid, num, pct, seasonColor, seasonText, type ZoneMeasure } from './pieces'

const FAMS = [['all', 'All pitches'], ['fb', 'Fastballs'], ['brk', 'Breaking'], ['off', 'Offspeed']] as const satisfies readonly (readonly [Family, string])[]
const FAM_COLOR = { fb: '#c2412d', off: '#2b8a57', brk: '#3b5bdb', other: '#66666c' }
const FAM_OF: Record<string, keyof typeof FAM_COLOR> = { FF: 'fb', SI: 'fb', FC: 'fb', FA: 'fb', SL: 'brk', ST: 'brk', CU: 'brk', KC: 'brk', SV: 'brk', CS: 'brk', KN: 'brk', CH: 'off', FS: 'off', FO: 'off', SC: 'off' }
const ZONES: ZoneMeasure[] = [
  { key: 'swings', label: 'Share of his swings', min: 12, n: b => b[0], v: (b, all) => b[0] / all.reduce((t, x) => t + x[0], 0), text: v => pct(v), scale: [-0.08, 0, 0.12], unit: 'swings' },
  { key: 'bs', label: 'Bat speed', min: 12, n: b => b[2], v: b => b[3] / b[2], text: v => v.toFixed(0), scale: [62, 72, 82], unit: 'full swings' },
  { key: 'len', label: 'Swing length', min: 12, n: b => b[2], v: b => b[4] / b[2], text: v => v.toFixed(1), scale: [6, 7.3, 8.6], unit: 'full swings' },
]
const ZONE_TABS = [['swings', 'Where he swings'], ['bs', 'Bat speed'], ['len', 'Swing length']] as const
const ZONE_ENDS = { swings: ['0%', '12%'], bs: ['62 mph', '82 mph'], len: ['6.0 ft', '8.6 ft'] }
const spread = (m?: LeagueMark) => (m?.p10 != null && m.p90 != null ? m.p90 - m.p10 : null)

/* ------------------------------------------------------------------ the bat from behind the plate */
function TiltView({ rows, mlb, side }: { rows: VisualSeason[]; mlb: number | null; side: Side }) {
  const clip = useId(), latest = rows[rows.length - 1].season
  const have = rows.filter(r => r.averages.tilt != null), cur = have[have.length - 1], prev = have.find(r => r.season === cur?.season - 1) ?? null
  const all = [...(mlb != null ? [{ k: 'MLB', tilt: mlb, line: MLB, text: MUTE, now: false }] : []), ...have.map(r => ({ k: String(r.season), tilt: r.averages.tilt!, line: seasonColor(r.season, latest), text: seasonText(r.season, latest), now: r === cur }))]
  if (!cur) return <p className="hv-note">No swing tilt measured yet.</p>
  return (
    <Chart label={`Swing tilt from behind the plate: ${all.map(a => `${a.k} ${a.tilt.toFixed(1)} degrees`).join(', ')}`} height={w => Math.round(Math.min(w, 520) * 0.62) + 60} start={460} max={620}
      marks={all.map(a => `${a.k}: ${a.tilt.toFixed(1)}° swing tilt`)}>
      {(w, m) => {
        const flip = side === 'R', X = (x: number) => (flip ? w - x : x), A = (a: 'start' | 'end') => (flip ? (a === 'start' ? 'end' : 'start') : a)
        const h = Math.round(Math.min(w, 520) * 0.62) + 60, hx = w - 22, hy = 34, L = Math.min(w - 22 - 108, 360, (h - 70) / Math.sin((Math.max(...all.map(a => a.tilt)) * Math.PI) / 180))
        const end = (t: number, r = L) => [hx - Math.cos((t * Math.PI) / 180) * r, hy + Math.sin((t * Math.PI) / 180) * r] as const
        const [ex, ey] = end(cur.averages.tilt!), zw = Math.min(L * 0.36, 118), zx = ex + L * 0.1, zh = zw * 1.35, zy = Math.min(ey - zh * 0.75, h - 34 - zh)
        const order = [...all].sort((a, b) => a.tilt - b.tilt), y0 = Math.min(Math.max(end(order[0].tilt)[1] - 40, 40), h - 22 - (order.length - 1) * 25)
        const R = Math.min(w * 0.15, 66), cx = w - R - 6, cy = h - R - 8, Z = 3.4, [px, py] = end(cur.averages.tilt!, L * 0.9)
        const zoom = (t: number) => { const [ax, ay] = end(t, L * 0.55), [bx, by] = end(t, L * 1.05); return [X(cx + (ax - px) * Z), cy + (ay - py) * Z, X(cx + (bx - px) * Z), cy + (by - py) * Z] as const }
        const wedge = (a: number, b: number) => { const [ax, ay] = end(a), [bx, by] = end(b); return `M${X(hx)} ${hy}L${X(ax)} ${ay}L${X(bx)} ${by}Z` }
        return <>
          <rect x={flip ? w - zx - zw : zx} y={zy} width={zw} height={zh} fill="#fafafc" stroke="#d8d8df" strokeWidth={2} />
          <path d={`M${X(zx + zw / 2) - 38} ${h - 24}h76l-7 8l-31 9l-31 -9z`} fill="#fff" stroke="#aeaeb2" strokeWidth={2} />
          {prev && <path d={wedge(prev.averages.tilt!, cur.averages.tilt!)} fill={seasonColor(cur.season, latest)} opacity={0.22} />}
          {all.filter(a => !a.now).map(a => { const [x, y] = end(a.tilt); return <line key={a.k} x1={X(hx)} y1={hy} x2={X(x)} y2={y} stroke={a.line} strokeWidth={a.k === 'MLB' ? 3 : 3.5} strokeDasharray={a.k === 'MLB' ? '7 6' : undefined} /> })}
          <g transform={`translate(${X(hx)} ${hy}) ${flip ? 'scale(-1 1) ' : ''}rotate(${-cur.averages.tilt!}) scale(${L / 370})`}><path d="M6 -4v8h-14l-150 -2q-120 .5 -200 2.5q-14 0 -14 -4.5q0 -4.500 14 -4.500q80 2 200 2.500l150 -2z" fill={seasonColor(cur.season, latest)} transform="translate(0 0)" /></g>
          {order.map((a, i) => { const [x, y] = end(a.tilt), ly = y0 + i * 25; return <g key={a.k} {...m.at(all.indexOf(a))}>
            <rect x={flip ? w - 96 : 0} y={ly - 16} width={96} height={24} fill="transparent" /><line x1={X(x - 3)} y1={y} x2={X(98)} y2={ly - 5} stroke={a.line} strokeWidth={1.5} />
            <T x={X(94)} y={ly} s={a.now ? 16 : 14} w={a.now ? 800 : 700} c={a.text} a={A('end')} halo>{a.k} {a.tilt.toFixed(1)}°</T></g> })}
          <circle cx={X(px)} cy={py} r={R / Z} fill="none" stroke={INK} strokeWidth={2} />
          <clipPath id={clip}><circle cx={X(cx)} cy={cy} r={R} /></clipPath><circle cx={X(cx)} cy={cy} r={R} fill="#fff" />
          <g clipPath={`url(#${clip})`}>
            {prev && (() => { const a = zoom(prev.averages.tilt!), b = zoom(cur.averages.tilt!); return <path d={`M${a[0]} ${a[1]}L${a[2]} ${a[3]}L${b[2]} ${b[3]}L${b[0]} ${b[1]}Z`} fill={seasonColor(cur.season, latest)} opacity={0.18} /> })()}
            {all.map(a => { const z = zoom(a.tilt); return <line key={a.k} x1={z[0]} y1={z[1]} x2={z[2]} y2={z[3]} stroke={a.line} strokeWidth={a.now ? 11 : 6} strokeDasharray={a.k === 'MLB' ? '10 8' : undefined} /> })}
          </g>
          <circle cx={X(cx)} cy={cy} r={R} fill="none" stroke={INK} strokeWidth={2} />
        </>
      }}
    </Chart>
  )
}

/* ------------------------------------------------------------------ the bat path from the side */
function PathView({ rows, league, side }: { rows: VisualSeason[]; league: VisualLeague | null; side: Side }) {
  const latest = rows[rows.length - 1].season, one = rows.length === 1
  const all = [...(one && league ? [{ k: 'MLB', aa: league.averages.aa.p50, depth: league.averages.depth.p50, line: MLB, text: MUTE, now: false }] : []),
    ...rows.map(r => ({ k: String(r.season), aa: r.averages.aa, depth: r.averages.depth, line: seasonColor(r.season, latest), text: seasonText(r.season, latest), now: r.season === latest }))]
  const words = all.map(a => `${a.k}: attack angle ${num(a.aa, 1, '°')}, contact ${num(a.depth, 1, ' in')} in front of his body`)
  return (
    <Chart label={`Bat path from the side. ${words.join('. ')}`} height={w => 176 + all.length * 26 + Math.round(Math.min(w, 460) * 0.08)} start={460} max={620} marks={words}>
      {(w, m) => {
        const flip = side === 'R', X = (x: number) => (flip ? w - x : x), A = (a: 'start' | 'end') => (flip ? (a === 'start' ? 'end' : 'start') : a)
        const h = 176 + all.length * 26 + Math.round(Math.min(w, 460) * 0.08), x0 = 26, k = (w - x0 - 86) / 44, y = 104, x = (d: number) => x0 + d * k, reach = w * 0.36
        return <>
          <line x1={0} x2={w} y1={h - 6} y2={h - 6} stroke="#aeaeb2" strokeWidth={2} />
          <line x1={X(x0)} x2={X(x0)} y1={26} y2={h - 6} stroke="#aeaeb2" strokeWidth={2} strokeDasharray="4 5" />
          <T x={X(x0 + 8)} y={36} a={A('start')}>His body</T><T x={X(w - 2)} y={h - 14} a={A('end')}>Pitcher this way</T>
          {all.map((a, i) => {
            if (a.depth == null) return null
            const cx = x(a.depth), r = ((a.aa ?? 0) * Math.PI) / 180, left = Math.min(reach, cx - 6), right = Math.min(reach, w - cx - 4), by = 160 + i * 26
            return <g key={a.k} {...m.at(i)}>
              {a.aa != null && <line x1={X(cx - left * Math.cos(r))} y1={y + left * Math.sin(r)} x2={X(cx + right * Math.cos(r))} y2={y - right * Math.sin(r)} stroke={a.line} strokeWidth={a.now ? 6 : 3.5} strokeLinecap="round" />}
              <circle cx={X(cx)} cy={y} r={8} fill="#fff" stroke={a.line} strokeWidth={3.5} />
              <rect x={0} y={by - 14} width={w} height={26} fill="transparent" />
              <line x1={X(x0)} x2={X(cx)} y1={by} y2={by} stroke={a.line} strokeWidth={5} />
              <T x={X(cx + 8)} y={by + 5} s={14} w={a.now ? 800 : 700} c={a.text} a={A('start')} halo>{a.depth.toFixed(1)} in</T>
            </g>
          })}
        </>
      }}
    </Chart>
  )
}

/* ------------------------------------------------------------------ bat path by pitch */
function ByPitch({ cur, league }: { cur: VisualSeason; league: VisualLeague | null }) {
  const rows = Object.entries(cur.by_pitch ?? {}).filter(([, v]) => v.n >= 25 && v.depth != null && v.aa != null).map(([pt, v]) => ({ pt, n: v.n, aa: v.aa!, depth: v.depth!, tilt: v.tilt, mlb: league?.by_pitch[pt] ?? null })).sort((a, b) => a.depth - b.depth)
  if (!rows.length) return <p className="hv-note">No pitch type has 25 full swings yet.</p>
  const step = 56
  return (
    <Chart label={`Attack angle and contact depth against each pitch type in ${cur.season}`} height={rows.length * step + 52} start={860}
      marks={rows.map(r => `${pitchLabel(r.pt)}: attack angle ${r.aa.toFixed(1)}°, contact ${r.depth.toFixed(1)} in, ${r.n} full swings${r.mlb ? `. MLB ${num(r.mlb.aa, 1, '°')}, ${num(r.mlb.depth, 1, ' in')}` : ''}`)}>
      {(w, m) => {
        const small = w < 520, l = small ? 66 : 150, rr = small ? 40 : 64, x = (d: number) => l + ((Math.min(Math.max(d, 10), 50) - 10) / 40) * (w - l - rr), end = rows.length * step, half = small ? 34 : 74
        const stroke = (d: number, aa: number, y: number, c: string, sw: number, r: number) => { const a = (aa * Math.PI) / 180; return <><line x1={x(d) - half * Math.cos(a)} y1={y + half * Math.sin(a)} x2={x(d) + half * Math.cos(a)} y2={y - half * Math.sin(a)} stroke={c} strokeWidth={sw} strokeLinecap="round" /><circle cx={x(d)} cy={y} r={r} fill="#fff" stroke={c} strokeWidth={sw} /></> }
        return <>
          {[10, 20, 30, 40, 50].map(t => <g key={t}><line x1={x(t)} x2={x(t)} y1={4} y2={end} stroke={GRID} strokeWidth={1.5} /><T x={x(t)} y={end + 20}>{t}{small ? '' : ' in'}</T></g>)}
          {rows.map((r, i) => {
            const y = i * step + step / 2 + 2, c = FAM_COLOR[FAM_OF[r.pt] ?? 'other']
            return <g key={r.pt} {...m.at(i)}><rect x={0} y={i * step} width={w} height={step} fill={m.on === i ? '#f6f6f8' : 'transparent'} />
              {r.mlb?.depth != null && r.mlb.aa != null && stroke(r.mlb.depth, r.mlb.aa, y, MLB, 3, 6)}{stroke(r.depth, r.aa, y, c, 5, 8)}
              <T x={0} y={y - 1} s={small ? 13 : 15} w={800} c={INK} a="start">{small ? r.pt : pitchLabel(r.pt)}</T><T x={0} y={y + 15} s={12} a="start">{r.n}{small ? '' : ' swings'}</T>
              <T x={w} y={y + 6} s={small ? 14 : 17} w={800} c={INK} a="end">{r.aa.toFixed(0)}°</T></g>
          })}
          <T x={l} y={end + 42} a="start">{small ? 'Closer' : 'Closer to his body'}</T><T x={w - rr} y={end + 42} a="end">Further out front</T>
        </>
      }}
    </Chart>
  )
}

/* ------------------------------------------------------------------ month by month */
function Months({ rows, k, title, d, unit, league }: { rows: VisualSeason[]; k: 'tilt' | 'bs' | 'aa'; title: string; d: number; unit: string; league: VisualLeague | null }) {
  const latest = rows[rows.length - 1].season
  const pts = rows.flatMap(r => Object.entries(r.months).filter(([mo, a]) => MONTH[mo] && a.n >= 25 && a[k] != null).map(([mo, a]) => ({ season: r.season, mo, n: a.n, v: a[k]! })))
  const months = [...new Set(pts.map(p => p.mo))].sort()
  if (!pts.length) return <div><h4>{title}</h4><p className="hv-note">No month has 25 full swings yet.</p></div>
  const mlb = rows.length === 1 ? league?.averages[k].p50 ?? null : null
  const vs = [...pts.map(p => p.v), ...(mlb != null ? [mlb] : [])], room = Math.max((spread(league?.averages[k]) ?? 0) * 0.7, Math.max(...vs) - Math.min(...vs)), c = (Math.max(...vs) + Math.min(...vs)) / 2, lo = c - room * 0.58, hi = c + room * 0.58
  const by = [1, 2, 5, 10].find(s => (hi - lo) / s <= 6) ?? 20, ticks = Array.from({ length: 12 }, (_, i) => Math.ceil(lo / by) * by + i * by).filter(t => t <= hi)
  return (
    <div><h4>{title}</h4>
      <Chart label={`${title} by month: ${rows.map(r => `${r.season} ${pts.filter(p => p.season === r.season).map(p => `${MONTH[p.mo]} ${p.v.toFixed(d)}`).join(', ')}`).join('. ')}`} height={230} start={290}
        marks={pts.map(p => `${MONTH[p.mo]} ${p.season}: ${p.v.toFixed(d)}${unit}, ${p.n} full swings`)}>
        {(w, m) => {
          const x = (mo: string) => 44 + (months.length === 1 ? 0.5 : months.indexOf(mo) / (months.length - 1)) * (w - 62), y = (v: number) => 194 - ((v - lo) / (hi - lo)) * 180
          return <>
            {ticks.map(t => <g key={t}><line x1={30} x2={w} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1.5} /><T x={24} y={y(t) + 4} s={12} a="end">{t}</T></g>)}
            {months.map(mo => <T key={mo} x={x(mo)} y={222} s={12} c="#4a4a4f">{MONTH[mo]}</T>)}
            {mlb != null && <><line x1={30} x2={w} y1={y(mlb)} y2={y(mlb)} stroke={MLB} strokeWidth={3} strokeDasharray="7 5" /><T x={w} y={y(mlb) - 6} s={12} a="end" halo>MLB {mlb.toFixed(d)}{unit}</T></>}
            {rows.map(r => <polyline key={r.season} points={pts.filter(p => p.season === r.season).map(p => `${x(p.mo)},${y(p.v)}`).join(' ')} fill="none" stroke={seasonColor(r.season, latest)} strokeWidth={r.season === latest ? 3.5 : 2.5} />)}
            {pts.map((p, i) => <g key={`${p.season}${p.mo}`} {...m.at(i)}><circle cx={x(p.mo)} cy={y(p.v)} r={12} fill="transparent" />
              <circle cx={x(p.mo)} cy={y(p.v)} r={(p.season === latest ? 6 : 4.5) + (m.on === i ? 2 : 0)} fill={p.n < 100 ? '#fff' : seasonColor(p.season, latest)} stroke={m.on === i ? INK : seasonColor(p.season, latest)} strokeWidth={2.5} /></g>)}
          </>
        }}
      </Chart></div>
  )
}

/* ------------------------------------------------------------------ the tab */
export default function SwingVisual({ data, name }: { data: HitterVisual | null; name: string }) {
  const [side, setSide] = useState<Side>(data?.main ?? 'L'), [fam, setFam] = useState<Family>('all'), [zm, setZm] = useState<(typeof ZONE_TABS)[number][0]>('swings')
  const rows = data?.sides[side], cur = rows?.[rows.length - 1], lg = data?.league?.averages
  const spec = useMemo<TabShareCardSpec | null>(() => {
    if (!cur) return null
    const a = cur.averages, pitches = Object.entries(cur.by_pitch ?? {}).filter(([, v]) => v.n >= 25 && v.depth != null).sort((x, y) => x[1].depth! - y[1].depth!)
    return {
      tabKey: 'swing', tabLabel: 'Swing', headline: `${cur.season} bat speed, swing tilt, attack angle and contact depth.`, sampleNote: `${a.n.toLocaleString('en-US')} full swings, regular season · Baseball Savant`,
      kpis: [
        { label: 'Bat speed', value: num(a.bs, 1, ' mph'), sub: `MLB ${num(lg?.bs.p50, 1, ' mph')}`, accent: 'blue' }, { label: 'Swing tilt', value: num(a.tilt, 1, '°'), sub: `MLB ${num(lg?.tilt.p50, 1, '°')}` },
        { label: 'Attack angle', value: num(a.aa, 1, '°'), sub: `MLB ${num(lg?.aa.p50, 1, '°')}` }, { label: 'Swing length', value: num(a.len, 2, ' ft'), sub: `MLB ${num(lg?.len.p50, 2, ' ft')}` },
      ],
      visual: { kind: 'bars', title: 'Contact depth by pitch', subtitle: 'Inches in front of his body', rows: pitches.map(([pt, v]) => ({ label: pitchLabel(pt), sub: `${v.n} full swings`, valueText: `${v.depth!.toFixed(1)} in`, detail: `${num(v.aa, 0, '°')} attack`, fill: Math.min(Math.max(v.depth! / 50, 0), 1), color: '#1d4ed8' })) },
    }
  }, [cur, lg])
  useTabShareCard(spec)
  if (!data || !rows?.length || !cur) return <div className="ov-card"><p style={{ margin: 0, fontSize: 14 }}>No tracked swings stored for {name} yet.</p></div>
  const latest = cur.season, seasons = rows.map(r => r.season), one = rows.length === 1, both = data.sides.L?.length && data.sides.R?.length
  const count = one ? 'one season' : rows.length === 2 ? 'two seasons' : 'three seasons', slope = (k: 'tilt' | 'bs' | 'aa' | 'len') => rows.map(r => ({ season: r.season, v: r.averages[k] }))
  const measure = ZONES.find(z => z.key === zm)!
  return (
    <div className="hv"><style>{CSS}</style><ScrollCues />
      {both ? <ChipToggle label="Batting side" options={SIDE_OPTIONS} value={side} set={setSide} /> : null}
      <section>
        <div className="hv-head"><h3>His swing, {count}</h3><SeasonKey seasons={seasons} extra={lg ? [{ label: 'MLB middle', color: MLB }] : undefined} /></div>
        <div className="hv-two"><div><h4>Swing tilt, from behind the plate</h4><TiltView rows={rows} mlb={lg?.tilt.p50 ?? null} side={side} /></div><div><h4>Bat path, from the side</h4><PathView rows={rows} league={data.league} side={side} /></div></div>
        <div className="hv-slopes">
          <SeasonSlope title="Swing tilt" points={slope('tilt')} d={1} unit="°" mlb={lg?.tilt.p50} range={spread(lg?.tilt)} /><SeasonSlope title="Bat speed" points={slope('bs')} d={1} unit=" mph" mlb={lg?.bs.p50} range={spread(lg?.bs)} />
          <SeasonSlope title="Attack angle" points={slope('aa')} d={1} unit="°" mlb={lg?.aa.p50} range={spread(lg?.aa)} /><SeasonSlope title="Swing length" points={slope('len')} d={2} unit=" ft" mlb={lg?.len.p50} range={spread(lg?.len)} />
        </div>
      </section>
      <section>
        <div className="hv-head"><h3>Bat speed on every swing</h3><ChipToggle label="Pitches" options={FAMS} value={fam} set={setFam} /></div>
        <Ridge label="Bat speed" domain={[55, 90]} ticks={[60, 65, 70, 75, 80, 85]} tick={v => (v === 60 ? '60 mph' : String(v))} line={75} rightTitle="75 or faster" fmt={v => `${v.toFixed(1)} mph`} pad={[112, 92]}
          rows={rows.map(r => { const b = r.bat_speed_bins?.[fam] ?? null, n = b ? b.c.reduce((x, y) => x + y, 0) : 0; return { key: String(r.season), label: String(r.season), sub: `${n.toLocaleString('en-US')} swings`, bins: b, mean: b?.mean ?? null, color: seasonColor(r.season, latest), text: seasonText(r.season, latest), right: b && n ? pct(b.c.reduce((t, c, i) => t + (b.lo + i >= 75 ? c : 0), 0) / n) : '–' } })} />
        <p className="hv-note">Full swings, so check swings are left out. The short black line is his average.</p>
      </section>
      <section>
        <div className="hv-head"><h3>Around the strike zone</h3>{!one && <ChipToggle label="Measure" options={ZONE_TABS} value={zm} set={setZm} />}</div>
        {one ? <div className="hv-three">{ZONES.map((z, i) => <div key={z.key} style={{ order: i }}><h4>{ZONE_TABS[i][1]}, {latest}</h4><ZoneGrid boxes={cur.zone} m={z} title={`${ZONE_TABS[i][1]}, ${latest}`} /></div>)}</div>
          : <><Seasons rows={rows}>{r => <ZoneGrid boxes={r.zone} m={measure} title={`${ZONE_TABS.find(t => t[0] === zm)![1]}, ${r.season}`} />}</Seasons>
            <div style={{ marginTop: 10 }}><Scale from={ZONE_ENDS[zm][0]} to={ZONE_ENDS[zm][1]} lo={zm === 'swings' ? '#f6f6f8' : '#1d4ed8'} mid={zm === 'swings' ? '#fba389' : '#f6f6f8'} hi="#f04e14" /></div></>}
        <p className="hv-note">Catcher’s view, so he stands on the {side === 'L' ? 'right' : 'left'}. Outer boxes are pitches off the plate. Blank means fewer than 12 swings.</p>
      </section>
      <section>
        <div className="hv-head"><h3>Bat path by pitch, {latest}</h3><SeasonLegend /></div>
        <ByPitch cur={cur} league={data.league} />
        <p className="hv-note">The line is the angle of the bat at contact. The circle is where he met the ball, in inches in front of his body. Pitch types under 25 full swings are left out.</p>
      </section>
      <section>
        <div className="hv-head"><h3>Month by month</h3><SeasonKey seasons={seasons} /></div>
        <div className="hv-slopes" style={{ border: 0, margin: 0, padding: 0, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,240px),1fr))' }}>
          <Months rows={rows} k="tilt" title="Swing tilt" d={1} unit="°" league={data.league} /><Months rows={rows} k="bs" title="Bat speed, mph" d={1} unit=" mph" league={data.league} /><Months rows={rows} k="aa" title="Attack angle" d={1} unit="°" league={data.league} />
        </div>
        <p className="hv-note">A hollow marker is a month with fewer than 100 full swings. Months under 25 are left out.</p>
      </section>
    </div>
  )
}
const SeasonLegend = () => <div className="hv-key" style={{ fontSize: 13 }}>{([['Fastballs', FAM_COLOR.fb], ['Offspeed', FAM_COLOR.off], ['Breaking', FAM_COLOR.brk], ['MLB middle', MLB]] as const).map(([l, c]) => <span key={l}><i style={{ background: c, width: 12, height: 12 }} />{l}</span>)}</div>
