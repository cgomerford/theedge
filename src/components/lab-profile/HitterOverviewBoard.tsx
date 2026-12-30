'use client'

// src/components/lab-profile/HitterOverviewBoard.tsx
//
// Hitter Overview, each panel in the place of its pitcher counterpart (OverviewBoard): season, pitches seen and swing path | percentiles | where he hits it,
// then pitcher hands, actual against expected, and where he swings against the league. Labels, numbers and samples only: no sentence here is written about the player.
// The frame (BattingFrame) brings the styles and the tool list.
import { useMemo, useState } from 'react'
import { C } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import type { Ball, SeasonProfile } from '@/lib/lab-profile/data'                        // types only
import type { SwingPath, SwingZones, SwingZoneSide } from '@/lib/lab-profile/hitter-overview'   // types only
import type { SidePlan } from '@/lib/lab-profile/overview'                               // types only
import { RATE, type Group } from '@/lib/lab-profile/stats'
import { LAYOUT, ZONES17, zoneName, type Zone17 } from '@/lib/pitching-lab/zones17'
import { Percentiles } from './OverviewBoard'
import { ActualExpected, Splits } from './OverviewSections'
import ScrollCues from './ScrollCues'
import { ExitHist, Plot, SprayPlot } from './SnapCharts'
import SwingPathFigure from './SwingPathFigure'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

const f3 = (v: number | null | undefined) => (v == null ? '–' : (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, ''))
const p0 = (v: number | null | undefined) => (v == null ? '–' : v > 0 && v < 0.005 ? '<1%' : `${Math.round(v * 100)}%`)
const int = (v: number | null | undefined) => (v == null ? '–' : Math.round(v).toLocaleString('en-US'))
const THIN_PA = 20, THIN_SW = 20

const CSS = `
.hb-spray{height:360px}.hb-spray svg,.hb-hist svg{display:block}.hb-hist{flex:1 1 170px;min-height:170px;position:relative}.hb-hist svg{position:absolute;inset:0}
.hb-key{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;font-weight:600;color:${C.body}}.hb-key i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px}
.ov .hb-t td:first-child,.ov .hb-t th:first-child{text-align:left}
.ov .hb-t td{padding:0 4px;height:36px}.hb-t button{width:100%;min-height:44px;border:0;background:none;font:inherit;font-weight:700;color:${C.ink};text-align:left;cursor:pointer;display:flex;align-items:center;gap:8px}.hb-t button i{width:10px;height:10px;border-radius:3px;flex:none}
.ov .hb-t tr.on>*{background:${C.orangeTint}}.ov .hb-t tr.thin>*{color:${C.faint}}
.hb-paths{display:grid;grid-template-columns:1fr 1fr;gap:12px}.hb-paths figure{margin:0;text-align:center}.hb-paths figcaption{font-size:12px;font-weight:700}
.ov .ov-focus>div button{grid-template-columns:48px minmax(0,1fr) 108px}.ov .ov-focus button b small{min-width:64px;margin-left:6px}
`
type Props = { s: SeasonProfile; seen: Group[]; total: number; balls: Ball[]; plans: SidePlan[]; zones: SwingZoneSide[] | null; path: SwingPath | null; rvByPitch?: Record<string, number | null> }

export default function HitterOverviewBoard({ s, seen, total, balls, plans, zones, path, rvByPitch = {} }: Props) {
  const x = s.stats, mx = Math.max(0.01, ...seen.map(p => p.a.n / total))

  const shareSpec = useMemo<TabShareCardSpec>(() => {
    const pctOf = (k: string) => s.swarms.find(m => m.key === k)?.pct ?? null
    const pullN = balls.filter(b => b.dir === 'pull').length
    const midN = balls.filter(b => b.dir === 'center').length
    const oppN = balls.filter(b => b.dir === 'oppo').length
    const bTot = Math.max(1, pullN + midN + oppN)
    const topSeen = seen[0]
    const bestRv = [...seen]
      .filter(p => rvByPitch[p.key] != null)
      .sort((a, b) => (rvByPitch[b.key] ?? -99) - (rvByPitch[a.key] ?? -99))[0]
    return {
      tabKey: 'overview',
      tabLabel: 'Overview',
      headline: `${s.season} batting profile: production, expected quality, and spray distribution.`,
      season: s.season,
      sampleNote: `${int(total)} pitches seen · MLB percentiles vs ${s.poolN} hitters (200+ PA) · Baseball Savant`,
      kpis: [
        { label: 'OPS', value: f3(x.ops), sub: `${f3(x.avg)} / ${f3(x.obp)} / ${f3(x.slg)}`, pct: pctOf('ops'), accent: 'blue' },
        { label: 'xwOBA', value: f3(x.xwoba), sub: `wOBA ${f3(x.woba)}`, pct: pctOf('xwoba') },
        { label: 'Barrel %', value: x.brl != null ? `${(x.brl * 100).toFixed(1)}%` : '–', sub: `Hard-Hit ${p0(x.hh)}`, pct: pctOf('brl') },
        { label: 'HR / PA', value: `${int(x.hr)} HR`, sub: `${int(x.pa)} PA · ${int(x.rbi)} RBI`, pct: pctOf('wrcPlus') },
      ],
      visual: {
        kind: 'spray',
        title: `Batted-ball spray (${balls.length} BIP)`,
        subtitle: 'Home runs (navy), other hits (sky), outs (grey) with field direction split',
        points: balls.map(b => ({
          x: b.x,
          y: b.y,
          outcome: b.end,
        })),
        dirs: [
          { label: 'Pull', pct: pullN / bTot, detail: `${pullN} BIP`, color: '#1D4ED8' },
          { label: 'Center', pct: midN / bTot, detail: `${midN} BIP`, color: '#0284C7' },
          { label: 'Opposite', pct: oppN / bTot, detail: `${oppN} BIP`, color: '#64748B' },
        ],
      },
      highlights: [
        ...(topSeen ? [{ label: 'Most seen pitch', value: `${pitchLabel(topSeen.key)} (${p0(topSeen.a.n / Math.max(1, total))})`, tone: 'blue' as const }] : []),
        ...(bestRv && rvByPitch[bestRv.key] != null ? [{ label: 'Best pitch value', value: `${pitchLabel(bestRv.key)} (${rvByPitch[bestRv.key]! > 0 ? '+' : ''}${rvByPitch[bestRv.key]!.toFixed(1)} RV/100)`, tone: rvByPitch[bestRv.key]! >= 0 ? 'good' as const : 'bad' as const }] : []),
        { label: 'Discipline', value: `BB ${p0(x.bbPct)} · K ${p0(x.kPct)}` },
      ],
    }
  }, [s, x, seen, total, balls, rvByPitch])
  useTabShareCard(shareSpec)
  return (
    <div className="ov">
      <style>{CSS}</style>
      <ScrollCues />
      <div className="ov-main">
        <div className="ov-three">
          <section className="ov-card">
            <h3>{s.season} season</h3>
            <div className="ov-scroll"><table>
              <thead><tr>{['G', 'PA', 'H', '2B', 'HR', 'RBI', 'SB', 'AVG', 'OPS'].map(h => <th key={h}>{h}</th>)}</tr></thead>
              <tbody><tr>{[int(x.g), int(x.pa), int(x.h), int(x.d), int(x.hr), int(x.rbi), int(x.sb), f3(x.avg), f3(x.ops)].map((v, i) => <td key={i} style={{ fontWeight: 700, fontSize: 13 }}>{v}</td>)}</tr></tbody>
            </table></div>
            <h3>Pitches he sees</h3>
            {seen.length ? <table className="use">
              <thead><tr><th style={{ textAlign: 'left' }}>Pitch</th><th style={{ textAlign: 'left' }}>Seen</th><th /><th>xwOBA</th><th>Whiff%</th><th>RV/100</th></tr></thead>
              <tbody>{seen.map(p => {
                const rv = rvByPitch[p.key] ?? null
                return (
                <tr key={p.key}>
                  <td className="pn"><span style={{ borderColor: pitchColor(p.key) }}>{pitchLabel(p.key)}</span></td>
                  <td className="ov-ub" style={{ width: '36%' }}><i style={{ width: `${(100 * p.a.n) / total / mx}%`, background: pitchColor(p.key) }} /></td><td className="n">{p0(p.a.n / total)}</td>
                  <td style={{ fontWeight: 800, color: p.a.den < THIN_PA ? C.faint : C.ink }}>{f3(RATE.xwoba(p.a))}</td>
                  <td style={{ color: p.a.sw < THIN_SW ? C.faint : C.body }}>{p0(RATE.whiff(p.a))}</td>
                  <td style={{ fontWeight: 700, color: rv == null ? C.faint : rv > 0 ? C.goodText : rv < 0 ? C.badText : C.body }}>{rv == null ? '–' : `${rv > 0 ? '+' : ''}${rv.toFixed(1)}`}</td>
                </tr>)})}</tbody>
            </table> : <p className="ov-empty">His pitch-by-pitch log is not stored yet.</p>}
            <h3 style={{ marginTop: 24 }}>Swing path</h3>
            {path ? <Path path={path} bats={zones?.[0]?.stand ?? 'R'} /> : <p className="ov-empty">Fewer than 50 tracked swings are stored for him.</p>}
            <p className="ov-src">{int(total)} pitches seen. Grey: under {THIN_PA} plate appearances or {THIN_SW} swings.{path ? ` Swing path: ${int(path.me.n)} full swings. League = the middle of ${path.hitters} hitters with 200+.` : ''}</p>
          </section>

          <Percentiles s={s} role="hitting" />
          <Spray balls={balls} />
        </div>

        {seen.length > 0 && <Splits plans={plans} codes={seen.map(p => p.key)} role="hitting" />}
        <ActualExpected s={s} role="hitting" />
        <SwingGaps sides={zones} />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ swing path: dugout side view & catcher view */
function Path({ path, bats }: { path: SwingPath; bats: 'L' | 'R' }) {
  const { me, league } = path
  const rows: [string, string, string, string][] = [
    ['Bat speed', `${me.speed.toFixed(1)} mph`, `${league.speed.toFixed(1)} mph`, 'Speed of the sweet spot at contact'],
    ['Swing length', `${me.length.toFixed(1)} ft`, `${league.length.toFixed(1)} ft`, 'How far the bat head travels'],
    ['Attack angle', `${me.attack.toFixed(1)}°`, `${league.attack.toFixed(1)}°`, 'Up or down path of the bat at contact'],
    ['Swing tilt', `${me.tilt.toFixed(1)}°`, `${league.tilt.toFixed(1)}°`, 'Slope of the swing against the ground'],
  ]
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <SwingPathFigure
        me={{ attack: me.attack, tilt: me.tilt, speed: me.speed, length: me.length }}
        refData={{ attack: league.attack, tilt: league.tilt, speed: league.speed, length: league.length }}
        bats={bats}
        meLabel="Him"
        refLabel="League avg"
        layout="toggle"
      />
      <table className="hb-t"><thead><tr><th /><th>Him</th><th>League</th></tr></thead><tbody>{rows.map(([l, a, b, what]) => <tr key={l}><td><b>{l}</b><small style={{ display: 'block', whiteSpace: 'normal', color: C.mute }}>{what}</small></td><td style={{ fontWeight: 800 }}>{a}</td><td style={{ color: C.mute }}>{b}</td></tr>)}</tbody></table>
    </div>
  )
}

/* ------------------------------------------------------------------ where he hits it (the pitcher board has movement here) */
const DIR: Record<Ball['dir'], string> = { pull: 'Pulled', center: 'Middle', oppo: 'Opposite' }
function sum(A: Ball[]) {
  const ev = A.flatMap(b => (b.ev == null ? [] : [b.ev]))
  return { n: A.length, hr: A.filter(b => b.end === 'hr').length, h: A.filter(b => b.end !== 'out').length, xw: A.length ? A.reduce((t, b) => t + b.xw, 0) / A.length : null, ev: ev.length ? ev.reduce((a, b) => a + b, 0) / ev.length : null, hard: ev.length ? ev.filter(v => v >= 95).length / ev.length : null }
}
function Spray({ balls }: { balls: Ball[] }) {
  const [view, setView] = useState<'dir' | 'pt'>('dir'), [sel, setSel] = useState<string | null>(null)
  if (!balls.length) return <section className="ov-card"><h3>Where he hits it</h3><p className="ov-empty">No tracked balls in play are stored for him.</p></section>
  const match = (b: Ball) => !sel || b[view] === sel
  const by = new Map<string, Ball[]>()
  for (const b of balls) { const a = by.get(b.pt); if (a) a.push(b); else by.set(b.pt, [b]) }
  const rows = view === 'dir' ? (Object.keys(DIR) as Ball['dir'][]).map(k => ({ k: k as string, label: DIR[k], col: C.orange, q: sum(balls.filter(b => b.dir === k)) }))
    : [...by].sort((a, b) => b[1].length - a[1].length).slice(0, 7).map(([k, bs]) => ({ k, label: pitchLabel(k), col: pitchColor(k), q: sum(bs) }))
  return (
    <section className="ov-card">
      <div className="ov-head" style={{ marginBottom: 4 }}><h3 style={{ margin: 0 }}>Where he hits it</h3><div className="hb-key"><span><i style={{ background: C.orangeText }} />Home run</span><span><i style={{ background: C.orange }} />Other hit</span><span><i style={{ background: C.stone }} />Out</span></div></div>
      <Plot w0={440} h0={360} className="hb-spray" label="Where his balls in play landed">{(W, H) => <SprayPlot balls={balls} match={match} W={W} H={H} />}</Plot>
      <div className="ov-seg" role="group" aria-label="Group his balls in play" style={{ alignSelf: 'flex-start', margin: '8px 0' }}>{([['dir', 'By direction'], ['pt', 'By pitch type']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => { setView(k); setSel(null) }}>{l}</button>)}</div>
      <div className="ov-scroll"><table className="hb-t">
        <thead><tr><th>{view === 'dir' ? 'Direction' : 'Pitch'}</th><th>Balls</th><th>Hits</th><th>HR</th><th>xwOBA</th><th>Exit</th><th>Hard%</th></tr></thead>
        <tbody>{rows.map(({ k, label, col, q }) => <tr key={k} className={sel === k ? 'on' : q.n < 10 ? 'thin' : undefined}>
          <td><button type="button" aria-pressed={sel === k} onClick={() => setSel(sel === k ? null : k)}><i style={{ background: col }} />{label}</button></td><td>{q.n}</td><td>{q.h}</td><td>{q.hr}</td><td style={{ fontWeight: 800 }}>{f3(q.xw)}</td><td>{q.ev?.toFixed(1) ?? '–'}</td><td>{p0(q.hard)}</td></tr>)}</tbody>
      </table></div>
      <h4 style={{ margin: '16px 0 4px' }}>Exit speed, mph</h4>
      <Plot w0={440} h0={180} className="hb-hist" label="Exit speed of his balls in play">{(W, H) => <ExitHist balls={balls.filter(match)} W={W} H={H} />}</Plot>
      <p className="ov-src">{balls.length} balls in play. Tap a row to see it alone. xwOBA here is on contact only: no strikeouts or walks. Grey rows: under 10 balls.</p>
    </section>
  )
}

/* ------------------------------------------------------------------ swings by area, against the league */
type Mode = 'swing' | 'miss'
const MIN: Record<Mode, number> = { swing: 15, miss: 10 }
type Read = { mine: number; league: number; of: number; count: number; d: number }
/** His rate and the league's in one area, or null under the sample. */
function read(p: SwingZones, z: Zone17, mode: Mode): Read | null {
  const c = p.zones[z], of = mode === 'swing' ? c.n : c.sw, count = mode === 'swing' ? c.sw : c.miss, lg = mode === 'swing' ? c.lgSwing : c.lgMiss
  return of < MIN[mode] || lg == null ? null : { mine: count / of, league: lg, of, count, d: (count / of - lg) * 100 }
}
const EDGE = [0, 48, 110, 172, 234, 282]
const box = (z: Zone17) => { const l = LAYOUT[z], x = EDGE[l.c], y = EDGE[l.r]; return { x, y, w: EDGE[l.c + l.w] - x, h: EDGE[l.r + l.h] - y } }
const signed = (d: number) => { const r = Math.round(d); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}` }

function ZoneMap({ p, mode, lit, onLit, label }: { p: SwingZones; mode: Mode; lit?: Zone17 | null; onLit?: (z: Zone17 | null) => void; label: string }) {
  return (
    <svg viewBox="-2 -2 286 322" width="100%" role="img" aria-label={label}>
      {ZONES17.map(z => {
        const b = box(z), r = read(p, z, mode), big = !!onLit
        return <g key={z} onPointerEnter={onLit && (e => { if (e.pointerType === 'mouse') onLit(z) })} onPointerLeave={onLit && (e => { if (e.pointerType === 'mouse') onLit(null) })} onClick={onLit && (() => onLit(z))} style={big ? { cursor: 'pointer' } : undefined}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={C.card} />
          <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={!r ? C.sand : r.d >= 0 ? C.orange : C.blue} fillOpacity={r ? Math.min(1, Math.abs(r.d) / 25) * 0.75 + 0.04 : 1} stroke={C.stone} strokeWidth={big ? 1.5 : 3} />
          {big && <><text x={b.x + b.w / 2} y={b.y + b.h / 2 + 2} textAnchor="middle" fontSize={15} fontWeight={800} fill={r ? C.ink : C.faint}>{r ? signed(r.d) : '–'}</text><text x={b.x + b.w / 2} y={b.y + b.h / 2 + 16} textAnchor="middle" fontSize={10} fontWeight={600} fill={C.body}>n={mode === 'swing' ? p.zones[z].n : p.zones[z].sw}</text></>}
        </g>
      })}
      <rect x={EDGE[1]} y={EDGE[1]} width={EDGE[4] - EDGE[1]} height={EDGE[4] - EDGE[1]} fill="none" stroke={C.ink} strokeWidth={onLit ? 2 : 4} pointerEvents="none" />
      {lit && (() => { const b = box(lit); return <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke={C.ink} strokeWidth={4} pointerEvents="none" /> })()}
      <path d="M48 290H234L246 302L141 316L36 302Z" fill={C.sand} stroke={C.stone} strokeWidth={onLit ? 1.5 : 3} />
    </svg>
  )
}

function SwingGaps({ sides }: { sides: SwingZoneSide[] | null }) {
  const [stand, setStand] = useState<string | null>(null), [code, setCode] = useState('ALL'), [mode, setMode] = useState<Mode>('swing'), [lit, setLit] = useState<Zone17 | null>(null)
  const title = <h3 className="ov-h">Where he swings, against the league</h3>
  const side = sides?.find(x => x.stand === stand) ?? sides?.[0], p = side?.pitches.find(x => x.code === code) ?? side?.pitches[0]
  if (!side || !p) return <>{title}<section className="ov-card"><p className="ov-empty">{sides ? 'Fewer than 100 pitches are stored for him by area.' : 'The zone tables could not be read just now.'}</p></section></>
  const name = (c: string) => (c === 'ALL' ? 'All pitches' : pitchLabel(c)), area = (z: Zone17) => zoneName(z, 'R', side.stand)
  const reads = ZONES17.flatMap(z => { const r = read(p, z, mode); return r ? [{ z, r }] : [] }).sort((a, b) => b.r.d - a.r.d)
  const more = reads.filter(q => q.r.d >= 1).slice(0, 3), less = reads.filter(q => q.r.d <= -1).reverse().slice(0, 3)
  const verb = mode === 'swing' ? 'swings' : 'misses', unit = mode === 'swing' ? 'pitches' : 'swings', on = lit ? read(p, lit, mode) : null
  const col = p.code === 'ALL' ? C.orange : pitchColor(p.code)
  const list = (heading: string, qs: typeof reads) => (
    <div>
      <h5>{heading}</h5>
      {!qs.length ? <p className="ov-empty">No area with enough {unit} differs by a point or more.</p> : qs.map(({ z, r }) => (
        <button key={z} type="button" className={lit === z ? 'on' : undefined} onClick={() => setLit(lit === z ? null : z)} onPointerEnter={e => { if (e.pointerType === 'mouse') setLit(z) }} onPointerLeave={e => { if (e.pointerType === 'mouse') setLit(null) }}>
          <span className="n">{area(z)}</span><em style={{ background: r.d > 0 ? C.orangeTint : C.blueTint, color: r.d > 0 ? C.orangeText : C.blueText }}>{signed(r.d)}</em>
          <span className="w">Him</span><u><i style={{ width: `${r.mine * 100}%`, background: col }} /></u><b>{p0(r.mine)}<small> {r.count} of {r.of}</small></b>
          <span className="w">League</span><u><i style={{ width: `${r.league * 100}%`, background: C.stone }} /></u><b>{p0(r.league)}<small /></b>
        </button>))}
    </div>
  )
  return (
    <>
      {title}
      <section className="ov-card">
        <div className="ov-head">
          <p className="ov-q" style={{ margin: 0 }}><b>The question:</b> {mode === 'swing' ? 'does he swing where other hitters swing?' : 'when he swings, where does he miss more than other hitters?'} Choose a pitch below.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {sides!.length > 1 && <div className="ov-seg" role="group" aria-label="Batting side">{sides!.map(x => <button key={x.stand} type="button" aria-pressed={x === side} onClick={() => { setStand(x.stand); setLit(null) }}>Batting {x.stand === 'L' ? 'left' : 'right'}</button>)}</div>}
            <div className="ov-seg" role="group" aria-label="What to compare">{([['swing', 'Swings'], ['miss', 'Misses']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}>{l}</button>)}</div>
          </div>
        </div>
        <div className="ov-thumbs" role="group" aria-label="Pitch">{side.pitches.map(q => (
          <button key={q.code} type="button" aria-pressed={q === p} onClick={() => { setCode(q.code); setLit(null) }} style={{ borderTopColor: q.code === 'ALL' ? C.ink : pitchColor(q.code) }}>
            <b>{name(q.code)}</b><small>{int(q.n)} seen{q.n < 100 ? ' · few' : ''}</small>
            <span style={{ opacity: q.n < 100 ? 0.5 : 1 }}><ZoneMap p={q} mode={mode} label="" /></span>
          </button>))}</div>
        <div className="ov-focus">
          <figure>
            <ZoneMap p={p} mode={mode} lit={lit} onLit={setLit} label={`${name(p.code)}: his ${verb} by area against the league`} />
            <figcaption aria-live="polite">{lit ? <><b>{area(lit)}</b>{on ? <>He {verb} at {p0(on.mine)} of {unit} here ({on.count} of {on.of}); the league, {p0(on.league)}.</> : <>Under {MIN[mode]} {unit} here.</>}</> : <><b>{name(p.code)}, {int(p.n)} seen</b>Tap or hover an area. Catcher&apos;s view.</>}</figcaption>
          </figure>
          {list(`He ${verb} here more`, more)}
          {list(`He ${verb} here less`, less)}
        </div>
        <div className="ov-key"><span>Less than the league</span><i style={{ background: `linear-gradient(90deg, ${C.blue}, ${C.sand}, ${C.orange})` }} /><span>More than the league</span></div>
        <p className="ov-src">Number = his {mode === 'swing' ? 'swings per 100 pitches' : 'misses per 100 swings'} in the area minus the league’s, in points. The league is every hitter on the same side, weighted to the same pitches and pitcher hands he saw there. Black box = strike zone. {mode === 'swing' ? 'n = pitches. A difference is not good or bad by itself.' : 'n = swings. Foul tips are not counted as misses here, so these run a little under the Whiff% above.'} Grey: under {MIN[mode]} {unit}.</p>
      </section>
    </>
  )
}
