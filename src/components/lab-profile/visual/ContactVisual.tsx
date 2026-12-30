'use client'
// src/components/lab-profile/visual/ContactVisual.tsx
//
// Batting Lab Contact tab: his last three seasons as pictures (build brief 2026-12-30). Titles name the data; nothing here states a conclusion.
// Contact depth is measured from his body, not the plate, so no home plate is drawn on the depth chart.
import { useState } from 'react'
import type { Ball, Dot, Family, HitterVisual, LeagueMark, Side, VisualSeason } from '@/lib/lab-profile/hitter-visual'
import { Chart, ChipToggle, CSS, INK, MLB, MONTH, MUTE, Ridge, Scale, SeasonKey, Seasons, SeasonSlope, SIDE_OPTIONS, T, ZoneGrid, diverge, f3, num, pct, seasonColor, type ZoneMeasure } from './pieces'

const FAMS = [['all', 'All pitches'], ['fb', 'Fastballs'], ['brk', 'Breaking'], ['off', 'Offspeed']] as const satisfies readonly (readonly [Family, string])[]
const BALLS = [['all', 'All'], ['air', 'In the air'], ['gnd', 'On the ground']] as const
type BallKind = (typeof BALLS)[number][0]
const ZONES: ZoneMeasure[] = [
  { key: 'miss', label: 'Missed', min: 12, n: b => b[0], v: b => b[1] / b[0], text: v => pct(v), scale: [0, 0.25, 0.6], unit: 'swings' },
  { key: 'ev', label: 'Exit speed', min: 8, n: b => b[6], v: b => b[7] / b[6], text: v => v.toFixed(0), scale: [76, 89, 102], unit: 'balls in play' },
  { key: 'xw', label: 'xwOBA', min: 8, n: b => b[8], v: b => b[9] / b[8], text: v => f3(v), scale: [0.1, 0.37, 0.75], unit: 'balls in play' },
]
const ZONE_TABS = [['miss', 'Missed'], ['ev', 'Exit speed'], ['xw', 'xwOBA']] as const
const ZONE_ENDS = { miss: ['0%', '60%'], ev: ['76 mph', '102 mph'], xw: ['.100', '.750'] }
/** drawn in this order, so the hard-hit dots sit on top */
const OUT = [{ o: 1, l: 'Foul', c: '#cdd3de' }, { o: 0, l: 'Missed', c: '#2f3a52' }, { o: 2, l: 'Other in play', c: '#f8b49c' }, { o: 3, l: 'Hard-hit', c: '#f04e14' }] as const
const spread = (m?: LeagueMark) => (m?.p10 != null && m.p90 != null ? m.p90 - m.p10 : null)
const kept = (balls: Ball[], k: BallKind) => balls.filter(b => k === 'all' || (b[5] != null && (k === 'gnd') === (b[5] === 1)))
const dots = (ps: [number, number][]) => ps.map(([x, y]) => `M${x.toFixed(1)} ${y.toFixed(1)}h0`).join('')

/* ------------------------------------------------------------------ the field */
function Field({ r, kind, side }: { r: VisualSeason; kind: BallKind; side: Side }) {
  const balls = kept(r.batted_balls ?? [], kind), at = balls.filter(b => b[0] != null), thirds = [at.filter(b => b[0]! < -15), at.filter(b => Math.abs(b[0]!) <= 15), at.filter(b => b[0]! > 15)]
  const names = side === 'L' ? ['Opposite', 'Center', 'Pulled'] : ['Pulled', 'Center', 'Opposite'], share = thirds.map(t => (at.length ? t.length / at.length : null))
  return (
    <Chart label={`Where his balls in play went in ${r.season}: ${names.map((n, i) => `${n.toLowerCase()} ${pct(share[i])}`).join(', ')}, ${balls.length} balls in play`} height={w => Math.round(Math.min(w, 420) * 0.74) + 48} start={300} max={420}
      marks={names.map((n, i) => `${n}: ${pct(share[i])}, ${thirds[i].length} of ${at.length} balls, ${thirds[i].filter(b => b[4]).length} home runs`)}>
      {(w, m) => {
        const cx = w / 2, cy = Math.round(w * 0.74) - 4, k = (w * 0.67) / 440, p = (deg: number, ft: number) => [cx + Math.sin((deg * Math.PI) / 180) * ft * k, cy - Math.cos((deg * Math.PI) / 180) * ft * k] as [number, number]
        const wedge = (a: number, b: number, ft: number) => { const [x1, y1] = p(a, ft), [x2, y2] = p(b, ft); return `M${cx} ${cy}L${x1} ${y1}A${ft * k} ${ft * k} 0 0 1 ${x2} ${y2}Z` }
        // A ball in the air is drawn where it came down; a grounder where it was fielded.
        const spot = (b: Ball) => { const ft = b[5] === 1 ? b[6] : b[1] ?? b[6]; return ft == null ? null : p(b[0]!, ft) }
        const put = (hr: 0 | 1) => dots(at.filter(b => b[4] === hr).flatMap(b => { const s = spot(b); return s ? [s] : [] }))
        return <>
          {[[-45, -15], [-15, 15], [15, 45]].map(([a, b], i) => <path key={a} {...m.at(i)} d={wedge(a, b, 400)} fill="#1d4ed8" fillOpacity={Math.min((share[i] ?? 0) * 0.55, 0.4)} stroke={m.on === i ? INK : '#fff'} strokeWidth={2} />)}
          {[200, 300].map(ft => { const [x1, y1] = p(-45, ft), [x2, y2] = p(45, ft); return <path key={ft} d={`M${x1} ${y1}A${ft * k} ${ft * k} 0 0 1 ${x2} ${y2}`} fill="none" stroke="#fff" strokeWidth={1.5} pointerEvents="none" /> })}
          <path d={put(0)} stroke="#6f7789" strokeOpacity={0.75} strokeWidth={5} strokeLinecap="round" fill="none" pointerEvents="none" /><path d={put(1)} stroke="#c02f00" strokeWidth={7.5} strokeLinecap="round" fill="none" pointerEvents="none" />
          {names.map((n, i) => <g key={n} {...m.at(i)}><T x={[w * 0.15, cx, w * 0.85][i]} y={cy + 28} s={18} w={800} c={INK}>{pct(share[i])}</T><T x={[w * 0.15, cx, w * 0.85][i]} y={cy + 45}>{n}</T></g>)}
        </>
      }}
    </Chart>
  )
}

/* ------------------------------------------------------------------ launch angle and exit speed */
function Fan({ r, top }: { r: VisualSeason; top: number }) {
  const bins = r.launch_bins ?? [], deg = (d: number) => (d === -50 ? 'Below −40°' : d === 70 ? '70° and up' : `${d}° to ${d + 10}°`)
  return (
    <Chart label={`Launch angles in ${r.season}, colored by exit speed`} height={w => Math.round(Math.min(w, 420) * 1.12)} start={300} max={420} marks={bins.map(b => `${deg(b[0])}: ${pct(b[2])} of balls, ${b[1]} of them, ${num(b[3], 1, ' mph')}`)}>
      {(w, m) => {
        const ox = 12, R = w * 0.72, oy = R + 22, p = (d: number, q: number) => [ox + Math.cos((d * Math.PI) / 180) * q, oy - Math.sin((d * Math.PI) / 180) * q] as const
        const arc = (a: number, b: number, q: number) => { const [x1, y1] = p(a, q), [x2, y2] = p(b, q); return `${x1} ${y1}A${q} ${q} 0 0 0 ${x2} ${y2}` }
        return <>
          {[0.05, 0.1, 0.15].map(s => <g key={s}><path d={`M${arc(-20, 80, (s / top) * R)}`} fill="none" stroke="#e8e8ed" strokeWidth={1.5} /><T x={p(-24, (s / top) * R)[0]} y={p(-24, (s / top) * R)[1] + 6} s={12} halo>{pct(s)}</T></g>)}
          <line x1={ox} x2={ox + R + 24} y1={oy} y2={oy} stroke="#aeaeb2" strokeWidth={1.5} />
          {bins.map((b, i) => (b[2] ? <path key={b[0]} {...m.at(i)} d={`M${ox} ${oy}L${arc(b[0], b[0] + 10, (b[2] / top) * R)}Z`} fill={b[3] == null ? '#fafafc' : diverge(b[3], 76, 89, 102).fill} stroke={m.on === i ? INK : '#fff'} strokeWidth={m.on === i ? 2 : 1} /> : null))}
          {[0, 30, 60].map(d => { const [x, y] = p(d, R + 8); return <g key={d}>{d > 0 && <line x1={ox} y1={oy} x2={p(d, R)[0]} y2={p(d, R)[1]} stroke="#e8e8ed" strokeWidth={1.5} />}<T x={x + (d === 0 ? 4 : 2)} y={y + (d === 0 ? -6 : 0)} w={700} c="#4a4a4f" a="start" halo>{d}°</T></g> })}
        </>
      }}
    </Chart>
  )
}
/** With one season there is no second fan to sit beside, so the same bins are listed as bars. */
function LaunchBars({ r }: { r: VisualSeason }) {
  const bins = (r.launch_bins ?? []).filter(b => b[1] > 0).reverse(), top = Math.max(...bins.map(b => b[2] ?? 0), 0.01)
  return <div><h4>Share of balls and exit speed</h4><div style={{ display: 'grid', gridTemplateColumns: '92px minmax(0,1fr) 44px 74px', gap: '5px 10px', alignItems: 'center', fontSize: 13 }}>{bins.map(b => [
    <span key={`a${b[0]}`}>{b[0] === -50 ? 'Below −40°' : b[0] === 70 ? '70° and up' : `${b[0]}° to ${b[0] + 10}°`}</span>, <span key={`b${b[0]}`} style={{ height: 14, width: `${((b[2] ?? 0) / top) * 100}%`, background: b[3] == null ? MLB : diverge(b[3], 76, 89, 102).fill, border: '1px solid #d8d8df' }} />,
    <b key={`c${b[0]}`} style={{ textAlign: 'right' }}>{pct(b[2])}</b>, <span key={`d${b[0]}`} style={{ textAlign: 'right' }}>{num(b[3], 0, ' mph')}</span>])}</div></div>
}

/* ------------------------------------------------------------------ every full swing from above, and what happened at each depth */
const DEPTH: [number, number] = [4, 60]
/** Space at the sides, shared by the depth map and the monthly ridges so their axes line up. */
const PAD: [number, number] = [112, 74], PAD_SMALL: [number, number] = [36, 6]
function DepthMap({ r, fam }: { r: VisualSeason; fam: Family }) {
  const f = { all: -1, fb: 0, brk: 1, off: 2 }[fam], mine = (r.swing_dots ?? []).filter(d => f < 0 || d[3] === f), avg = mine.length ? mine.reduce((t, d) => t + d[0], 0) / mine.length : null
  const bars = (r.depth_outcome?.[fam] ?? []).map(([lo, ...c]) => ({ lo, c, n: c.reduce((a, b) => a + b, 0) })).filter(b => b.n >= 15 && b.lo >= DEPTH[0] && b.lo + 4 <= DEPTH[1])
  return (
    <Chart label={`Every full swing in ${r.season} from above by contact depth, with the share of misses, fouls and balls in play at each depth. Average ${num(avg, 1, ' inches')}`} height={480} start={860}
      marks={bars.map(b => `${b.lo} to ${b.lo + 4} in: ${[3, 2, 1, 0].map(o => `${OUT.find(x => x.o === o)!.l.toLowerCase()} ${pct(b.c[o] / b.n)}`).join(', ')}, ${b.n} full swings`)}>
      {(w, m) => {
        const small = w < 520, [pl, pr] = small ? PAD_SMALL : PAD, x = (d: number) => pl + ((d - DEPTH[0]) / (DEPTH[1] - DEPTH[0])) * (w - pl - pr), y = (v: number) => 154 + Math.min(Math.max(v, -24), 24) * 5, by = 312, bh = 118
        const path = (o: Dot[2]) => dots(mine.filter(d => d[2] === o && d[0] >= DEPTH[0] && d[0] <= DEPTH[1]).map(d => [x(d[0]), y(d[1])]))
        return <>
          <rect x={0} y={y(-8.5)} width={w} height={y(8.5) - y(-8.5)} fill="#f5f6f9" />
          {[10, 20, 30, 40, 50].map(t => <g key={t}><line x1={x(t)} x2={x(t)} y1={28} y2={by + bh} stroke="#e3e5ea" strokeWidth={1.5} /><T x={x(t)} y={by + bh + 20}>{t}{small ? '' : ' in'}</T></g>)}
          {OUT.map(o => <path key={o.o} d={path(o.o)} fill="none" stroke={o.c} strokeWidth={(small ? 4 : 6) + o.o} strokeLinecap="round" strokeOpacity={o.o < 2 ? 0.75 : 0.95} />)}
          {avg != null && <><line x1={x(avg)} x2={x(avg)} y1={24} y2={280} stroke={INK} strokeWidth={2.5} /><T x={x(avg)} y={17} s={16} w={800} c={INK}>{avg.toFixed(1)} in</T></>}
          <T x={0} y={17} s={14} w={700} c={INK} a="start">From above</T><T x={small ? w - 2 : 0} y={small ? y(-8.5) + 16 : y(0) + 5} w={700} c="#4a4a4f" a={small ? 'end' : 'start'} halo>Over the plate</T>
          <T x={0} y={by - 10} s={14} w={700} c={INK} a="start">What happened at each depth</T>
          {bars.map((b, i) => { let top = by; return <g key={b.lo} {...m.at(i)}>{[3, 2, 1, 0].map(o => { const h = (b.c[o] / b.n) * bh, y0 = top; top += h; return <rect key={o} x={x(b.lo) + 1} y={y0} width={x(b.lo + 4) - x(b.lo) - 2} height={h} fill={OUT.find(z => z.o === o)!.c} /> })}
            {m.on === i && <rect x={x(b.lo) + 1} y={by} width={x(b.lo + 4) - x(b.lo) - 2} height={bh} fill="none" stroke={INK} strokeWidth={2} />}</g> })}
          <T x={pl} y={by + bh + 42} a="start">Closer to his body</T><T x={w - pr} y={by + bh + 42} a="end">Further out front</T>
        </>
      }}
    </Chart>
  )
}

/* ------------------------------------------------------------------ the tab */
export default function ContactVisual({ data, name }: { data: HitterVisual | null; name: string }) {
  const [side, setSide] = useState<Side>(data?.main ?? 'L'), [kind, setKind] = useState<BallKind>('all'), [fam, setFam] = useState<Family>('all'), [zm, setZm] = useState<(typeof ZONE_TABS)[number][0]>('miss'), [yr, setYr] = useState<number | null>(null)
  const rows = data?.sides[side], cur = rows?.[rows.length - 1]
  if (!data || !rows?.length || !cur) return <div className="ov-card"><p style={{ margin: 0, fontSize: 14 }}>No tracked swings stored for {name} yet.</p></div>
  const latest = cur.season, seasons = rows.map(r => r.season), one = rows.length === 1, both = data.sides.L?.length && data.sides.R?.length, lg = data.league?.averages, pick = rows.find(r => r.season === yr) ?? cur
  const slope = (k: 'miss' | 'hard' | 'barrel' | 'gb' | 'ev90') => rows.map(r => ({ season: r.season, v: r.contact[k] })), top = Math.max(0.18, ...rows.flatMap(r => (r.launch_bins ?? []).map(b => b[2] ?? 0)))
  const months = Object.entries(pick.months).filter(([m, a]) => MONTH[m] && a.n >= 25)
  return (
    <div className="hv"><style>{CSS}</style>
      {both ? <ChipToggle label="Batting side" options={SIDE_OPTIONS} value={side} set={setSide} /> : null}
      <section>
        <div className="hv-head"><h3>His contact, {one ? 'one season' : rows.length === 2 ? 'two seasons' : 'three seasons'}</h3><SeasonKey seasons={seasons} extra={one ? [{ label: 'MLB middle', color: MLB }] : undefined} /></div>
        <div className="hv-head">{one ? <span /> : <ChipToggle label="Balls in play" options={BALLS} value={kind} set={setKind} />}<div className="hv-key" style={{ fontSize: 13 }}><span><i style={{ background: '#c02f00', width: 12, height: 12 }} />Home run</span><span><i style={{ background: '#6f7789', width: 12, height: 12 }} />Everything else</span></div></div>
        {one ? <div className="hv-three">{BALLS.map(([k, l], i) => <div key={k} style={{ order: i }}><h4>{l}, {latest}</h4><Field r={cur} kind={k} side={side} /></div>)}</div> : <Seasons rows={rows}>{r => <Field r={r} kind={kind} side={side} />}</Seasons>}
        <p className="hv-note">A darker wedge has a bigger share of his balls in play. Center is within 15° of straightaway.</p>
        <div className="hv-slopes">
          <SeasonSlope title="Missed" points={slope('miss')} d={0} unit="%" times={100} mlb={lg?.miss?.p50} range={spread(lg?.miss)} /><SeasonSlope title="Hard-hit" points={slope('hard')} d={0} unit="%" times={100} mlb={lg?.hard?.p50} range={spread(lg?.hard)} />
          <SeasonSlope title="Barrels" points={slope('barrel')} d={1} unit="%" times={100} mlb={lg?.barrel?.p50} range={spread(lg?.barrel)} /><SeasonSlope title="Grounders" points={slope('gb')} d={0} unit="%" times={100} mlb={lg?.gb?.p50} range={spread(lg?.gb)} />
          <SeasonSlope title="Top 10% exit speed" points={slope('ev90')} d={1} unit="" mlb={lg?.ev90?.p50} range={spread(lg?.ev90)} />
        </div>
      </section>
      <section>
        <div className="hv-head"><h3>How it left the bat</h3><Scale from="76 mph" to="102 mph" lo="#1d4ed8" mid="#f6f6f8" hi="#f04e14" /></div>
        {one ? <div className="hv-two"><Fan r={cur} top={top} /><LaunchBars r={cur} /></div> : <Seasons rows={rows}>{r => <Fan r={r} top={top} />}</Seasons>}
        <p className="hv-note">Longer wedges are more common launch angles. Color is average exit speed.</p>
      </section>
      <section>
        <div className="hv-head"><h3>Where he meets the ball, {pick.season}</h3><div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 18px' }}>{!one && <ChipToggle label="Season" options={[...seasons].reverse().map(s => [String(s), String(s)] as const)} value={String(pick.season)} set={s => setYr(Number(s))} />}<ChipToggle label="Pitches" options={FAMS} value={fam} set={setFam} /></div></div>
        <div className="hv-key" style={{ fontSize: 13, marginBottom: 10 }}>{[3, 2, 1, 0].map(o => OUT.find(x => x.o === o)!).map(o => <span key={o.o}><i style={{ background: o.c, width: 12, height: 12 }} />{o.l}</span>)}</div>
        <DepthMap r={pick} fam={fam} />
        <p className="hv-note">Pitcher to the right. Depth is inches in front of his body. Each dot is one full swing, and the black line is his average. Bars need 15 swings.</p>
      </section>
      <section>
        <div className="hv-head"><h3>Contact depth, month by month, {pick.season}</h3></div>
        {months.length ? <Ridge label={`Contact depth by month in ${pick.season}`} domain={DEPTH} ticks={[10, 20, 30, 40, 50]} tick={v => `${v} in`} fmt={v => `${v.toFixed(1)} in`} pad={PAD} small={PAD_SMALL} ends={['Closer to his body', 'Further out front']}
          rows={months.map(([m, a]) => ({ key: m, label: MONTH[m], sub: `${a.n} full swings`, bins: pick.depth_bins?.[m] ?? null, mean: a.depth, color: seasonColor(pick.season, latest), hollow: a.n < 100 }))} /> : <p className="hv-note">No month has 25 full swings yet.</p>}
        <div className="hv-key" style={{ borderTop: '1px solid #e8e8ed', marginTop: 10, paddingTop: 12 }}><b>Season average</b>{rows.map(r => <span key={r.season}><i style={{ background: seasonColor(r.season, latest) }} />{r.season} {num(r.averages.depth, 1, ' in')}</span>)}{one && lg && <span><i style={{ background: MLB }} />MLB middle {num(lg.depth.p50, 1, ' in')}</span>}</div>
        <p className="hv-note">Same scale as the chart above. Hollow months have fewer than 100 full swings, and months under 25 are left out.</p>
      </section>
      <section>
        <div className="hv-head"><h3>Around the strike zone</h3>{!one && <ChipToggle label="Measure" options={ZONE_TABS} value={zm} set={setZm} />}</div>
        {one ? <div className="hv-three">{ZONES.map((z, i) => <div key={z.key} style={{ order: i }}><h4>{ZONE_TABS[i][1]}, {latest}</h4><ZoneGrid boxes={cur.zone} m={z} title={`${ZONE_TABS[i][1]}, ${latest}`} /></div>)}</div>
          : <><Seasons rows={rows}>{r => <ZoneGrid boxes={r.zone} m={ZONES.find(z => z.key === zm)!} title={`${ZONE_TABS.find(t => t[0] === zm)![1]}, ${r.season}`} />}</Seasons><div style={{ marginTop: 10 }}><Scale from={ZONE_ENDS[zm][0]} to={ZONE_ENDS[zm][1]} lo="#1d4ed8" mid="#f6f6f8" hi="#f04e14" /></div></>}
        <p className="hv-note">Catcher’s view, so he stands on the {side === 'L' ? 'right' : 'left'}. xwOBA is on balls in play. Blank means fewer than 12 swings, or 8 balls in play.</p>
      </section>
      <p style={{ margin: 0, fontSize: 13, color: MUTE }}>Regular season, Statcast.</p>
    </div>
  )
}
