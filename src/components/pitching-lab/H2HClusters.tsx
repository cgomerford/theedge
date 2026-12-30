'use client'

// src/components/pitching-lab/H2HClusters.tsx
//
// H2H "Network" for the new Profile tab (George, 2026-12-22): the subject in the middle, one branch to each club (or result, or batting
// side), and that group's players packed inside a soft bubble at the end of it; a bigger face means more plate appearances and the ring says how it went against the subject's usual. Career: a
// season slider and play button. Packing is deterministic: largest first, each placed at the nearest free spot to the middle.

import { useEffect, useMemo, useRef, useState } from 'react'
import { C } from '@/components/team/ui'
import { espnHeadshotUrl } from '@/lib/espn-headshot'
import { teamLogoUrl } from '@/lib/mlb'
import { MIN_SAMPLE } from '@/lib/min-sample'
import { MLB_TEAMS } from '@/lib/teams'
import { METRIC_LABEL, TONE_COLOR, f3, fmtM, lineOf, mainClub, mainSide, pc, toneOf, valueOf, type H2HMetric, type H2HOpp, type Line, type Tone } from './h2hShared'
import type { NextOpp } from './FacedNetwork'

type Mode = 'club' | 'result' | 'side'
type Row = { id: number; name: string; line: Line; club: number | null; side: 'L' | 'R' | null }
type Placed = Row & { x: number; y: number; d: number }
type Cluster = { key: string; label: string; teamId: number | null; color: string; pa: number; r: number; items: Placed[] }

const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i
const last = (n: string) => n.split(' ').filter(w => !SUFFIX.test(w)).slice(-1)[0] ?? n
const initials = (n: string) => n.split(' ').filter(w => !SUFFIX.test(w)).map(w => w[0]).slice(0, 2).join('')
const GAP = 14   // room round a face for its name

function pack(rows: (Row & { d: number })[]): { items: Placed[]; r: number } {
  const items: Placed[] = []
  for (const row of rows) {
    const mine = row.d / 2 + GAP
    let spot = { x: 0, y: 0 }
    if (items.length) {
      search: for (let ring = 6; ring < 2000; ring += 3) {
        const steps = Math.max(8, Math.round(ring / 4))
        for (let s = 0; s < steps; s++) {
          const a = -Math.PI / 2 + (s / steps) * Math.PI * 2, x = ring * Math.cos(a), y = ring * Math.sin(a)
          if (items.every(o => Math.hypot(o.x - x, o.y - y) >= mine + o.d / 2 + GAP)) { spot = { x, y }; break search }
        }
      }
    }
    items.push({ ...row, ...spot })
  }
  // recentre on the box the faces fill, then take the circle that holds them
  const xs = items.flatMap(o => [o.x - o.d / 2, o.x + o.d / 2]), ys = items.flatMap(o => [o.y - o.d / 2, o.y + o.d / 2])
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const moved = items.map(o => ({ ...o, x: o.x - cx, y: o.y - cy }))
  return { items: moved, r: Math.max(...moved.map(o => Math.hypot(o.x, o.y) + o.d / 2 + GAP)) + 6 }
}

/**
 * Where each bubble goes, so nothing overlaps and no line crosses another group.
 * Wide: each group owns a wedge of the circle, sized by its bubble, and sits far enough out to stay inside it; its straight line runs
 * down the middle of that wedge. Phone: the subject on top, one trunk down the left, the bubbles stacked beside it.
 */
function arrange(clusters: Cluster[], width: number, mid: number) {
  if (width < 600) {
    let y = mid + 40
    const spots = clusters.map(c => {
      const fit = Math.min(1, (width - 34) / 2 / c.r), r = c.r * fit
      const spot = { x: (30 + (width - 4)) / 2 - width / 2, y: y + r + 16, r, fit }
      y = spot.y + r + 10
      return spot
    })
    return { spots, cx: width / 2, cy: mid + 4, height: mid + 4 + y, trunk: 14 - width / 2, scale: 1 }
  }
  // big and small take turns round the circle so the picture stays balanced
  const order: number[] = []
  for (let i = 0, j = clusters.length - 1; i <= j; i++, j--) { order.push(i); if (i !== j) order.push(j) }
  const room = clusters.map(c => Math.max(62, c.r + 8))
  const total = room.reduce((a, b) => a + b, 0)
  const raw: { x: number; y: number; r: number }[] = []
  let at = -Math.PI / 2 - (Math.PI * room[order[0]]) / total
  for (const i of order) {
    const half = (Math.PI * room[i]) / total, a = at + half
    const d = Math.max(mid + room[i] + 40, (room[i] + 6) / Math.sin(Math.min(half, Math.PI / 2)))
    raw[i] = { x: d * Math.cos(a), y: d * Math.sin(a), r: clusters[i].r }
    at += half * 2
  }
  const left = Math.min(-mid, ...raw.map((o, i) => o.x - room[i])), right = Math.max(mid, ...raw.map((o, i) => o.x + room[i]))
  const top = Math.min(-mid, ...raw.map((o, i) => o.y - room[i])) - 14, bottom = Math.max(mid + 24, ...raw.map((o, i) => o.y + room[i])) + 8
  const scale = Math.min(1, width / (right - left))
  return { spots: raw.map(o => ({ x: o.x * scale, y: o.y * scale, r: o.r * scale, fit: scale })), cx: width / 2 - ((left + right) / 2) * scale, cy: -top * scale, height: (bottom - top) * scale, trunk: null, scale }
}

export default function H2HClusters({ opps, subjectId, subjectName, role, scope, loadNext, onPick }: {
  opps: H2HOpp[]; subjectId: number; subjectName: string; role: 'pitcher' | 'batter'; scope: 'season' | 'career'
  loadNext?: () => Promise<NextOpp>
  onPick: (p: { id: number; name: string }) => void
}) {
  const [mode, setMode] = useState<Mode>('club')
  const [m, setM] = useState<H2HMetric>('xw')
  const [top, setTop] = useState(30)
  const [upTo, setUpTo] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [sel, setSel] = useState<number | null>(null)
  const [lightNext, setLightNext] = useState(false)
  const [next, setNext] = useState<NextOpp | 'none'>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(900)

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => { if (e.contentRect.width) setWidth(e.contentRect.width) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    if (!lightNext || next || !loadNext) return
    loadNext().then(n => setNext(n ?? 'none')).catch(e => { console.error('[H2HClusters.loadNext] failed:', e); setNext('none') })
  }, [lightNext, next, loadNext])

  const years = useMemo(() => [...new Set(opps.flatMap(o => o.games.map(g => Number(g.d.slice(0, 4)))))].sort((a, b) => a - b), [opps])
  const yr = upTo ?? years.at(-1) ?? 0
  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => setUpTo(y => { const i = years.indexOf(y ?? years[0]); if (i < 0 || i >= years.length - 1) { setPlaying(false); return y } return years[i + 1] }), 1400)
    return () => clearInterval(t)
  }, [playing, years])

  const view = useMemo(() => {
    const rows = opps.map(o => {
      const gs = o.games.filter(g => Number(g.d.slice(0, 4)) <= yr)
      return { id: o.id, name: o.name, line: lineOf(gs), club: mainClub(gs), side: mainSide(gs) }
    }).filter(o => o.line.pa > 0)
    const usual = lineOf(opps.flatMap(o => o.games.filter(g => Number(g.d.slice(0, 4)) <= yr)))
    const shown = rows.sort((a, b) => b.line.pa - a.line.pa).slice(0, top)
    return { shown, usual, maxPa: Math.max(1, ...shown.map(o => o.line.pa)) }
  }, [opps, yr, top])
  const tone = (l: Line): Tone => toneOf(l, view.usual, m, role)

  const clusters = useMemo<Cluster[]>(() => {
    const groups = new Map<string, { label: string; teamId: number | null; color: string; rows: Row[] }>()
    for (const o of view.shown) {
      let key: string, label: string, teamId: number | null = null, color: string = C.stone
      if (mode === 'club') { const t = MLB_TEAMS.find(x => x.id === o.club); key = String(o.club); label = t?.abbrev ?? 'Other'; teamId = t?.id ?? null; color = t?.primary_color ?? C.stone }
      else if (mode === 'side') { key = o.side ?? '?'; label = o.side === 'L' ? 'Bats left' : o.side === 'R' ? 'Bats right' : 'Side not known' }
      else { const t = tone(o.line); key = t; color = TONE_COLOR[t]; label = t === 'good' ? 'Better than his usual' : t === 'bad' ? 'Worse than his usual' : t === 'even' ? 'About his usual' : 'Too few to read' }
      if (!groups.has(key)) groups.set(key, { label, teamId, color, rows: [] })
      groups.get(key)!.rows.push(o)
    }
    const scale = width < 500 ? 0.86 : 1
    return [...groups].map(([key, g]) => {
      const sized = g.rows.map(o => ({ ...o, d: Math.round((36 + 36 * Math.sqrt(o.line.pa / view.maxPa)) * scale) }))
      return { key, label: g.label, teamId: g.teamId, color: g.color, pa: g.rows.reduce((s, o) => s + o.line.pa, 0), ...pack(sized) }
    }).sort((a, b) => b.pa - a.pa)
  }, [view, mode, m, width]) // eslint-disable-line react-hooks/exhaustive-deps -- tone follows view and m

  const mid = width < 600 ? 46 : 62   // radius of the subject's photo
  const map = useMemo(() => arrange(clusters, width, mid), [clusters, width, mid])
  const most = Math.max(1, ...clusters.map(c => c.pa))

  if (!opps.length) return null
  const picked = view.shown.find(o => o.id === sel) ?? null
  const nextOn = lightNext && next && next !== 'none'
  const lit = (o: Row) => !nextOn || (next.posted ? next.ids.includes(o.id) : o.club === next.teamId)
  const who = role === 'pitcher' ? 'hitter' : 'pitcher'
  const seg = <T extends string | number>(label: string, items: [T, string][], value: T, set: (v: T) => void) => (
    <div className="cl-seg" role="group" aria-label={label}><span>{label}</span>{items.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => { set(k); setSel(null) }}>{l}</button>)}</div>
  )

  return (
    <div className="cl">
      <style>{CSS}</style>
      <h3>Who {subjectName} has faced most{scope === 'career' ? ` · up to ${yr}` : ''}</h3>
      <div className="cl-tools">
        {seg<Mode>('Group', [['club', 'Club'], ['result', 'Result'], ...(view.shown.some(o => o.side) && role === 'pitcher' ? [['side', 'Side'] as [Mode, string]] : [])], mode, setMode)}
        {seg<H2HMetric>('Colour', (['xw', 'k', 'avg'] as H2HMetric[]).map(k => [k, METRIC_LABEL[k]]), m, setM)}
        {seg<number>('Show', [[15, 'Top 15'], [30, 'Top 30'], [50, 'Top 50']], top, setTop)}
        {loadNext && <div className="cl-seg"><button type="button" aria-pressed={lightNext} onClick={() => setLightNext(v => !v)}>Light up next opponent</button></div>}
      </div>
      {lightNext && next === 'none' && <p className="cl-note">No next outing on the schedule yet, so nobody is lit up.</p>}
      {nextOn && <p className="cl-note">Lit up: {next.posted ? `the posted ${next.name} lineup` : `every ${next.name} ${who} shown (no lineup posted yet)`}. Matchup notes from past meetings only.</p>}

      <div className="cl-body">
        <div className="cl-field" ref={boxRef}>
          <div style={{ position: 'relative', height: map.height }}>
            <svg width="100%" height={map.height} aria-hidden style={{ position: 'absolute', inset: 0 }}>
              {map.trunk != null && map.spots.length > 0 && <path d={`M${map.cx},${map.cy} H${map.cx + map.trunk} V${map.cy + map.spots.at(-1)!.y}`} fill="none" stroke={C.lineStrong} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />}
              {clusters.map((c, i) => {
                const o = map.spots[i], x = map.cx + o.x, y = map.cy + o.y
                const d = map.trunk == null ? `M${map.cx},${map.cy} L${x},${y}` : `M${map.cx + map.trunk},${y} H${x}`
                return <path key={c.key} d={d} fill="none" stroke={`color-mix(in srgb, ${c.color} 45%, ${C.card})`} strokeWidth={2 + 8 * Math.sqrt(c.pa / most)} strokeLinecap="round" strokeLinejoin="round" />
              })}
            </svg>
            <div className="cl-me" style={{ left: map.cx, top: map.cy, width: mid * 2 * map.scale, height: mid * 2 * map.scale }}>
              <span>
                <em>{initials(subjectName)}</em>
                {espnHeadshotUrl(subjectId) && // eslint-disable-next-line @next/next/no-img-element
                  <img src={espnHeadshotUrl(subjectId)!} alt={subjectName} onError={e => { e.currentTarget.style.display = 'none' }} />}
              </span>
              <small>{last(subjectName)}</small>
            </div>
            {clusters.map((c, i) => {
              const { x, y, r, fit } = map.spots[i], size = r * 2
              return (
                <section key={c.key} style={{ left: map.cx + x - r, top: map.cy + y - r, width: size, height: size }}>
                  <div className="cl-bubble" style={{ width: size, height: size, background: `color-mix(in srgb, ${c.color} 7%, ${C.card})`, borderColor: `color-mix(in srgb, ${c.color} 34%, ${C.card})` }}>
                  {c.items.map(o => {
                    const src = espnHeadshotUrl(o.id), d = o.d * fit
                    return (
                      <button key={o.id} type="button" className={`cl-face${sel === o.id ? ' on' : ''}${lit(o) && (sel == null || sel === o.id) ? '' : ' dim'}`}
                        style={{ left: size / 2 + o.x * fit, top: size / 2 + o.y * fit, width: d, height: d }} onClick={() => setSel(sel === o.id ? null : o.id)}
                        aria-label={`${o.name}: ${o.line.pa} plate appearances, ${METRIC_LABEL[m]} ${fmtM(m, valueOf(o.line, m))}`} title={`${o.name} · ${o.line.pa} PA · ${METRIC_LABEL[m]} ${fmtM(m, valueOf(o.line, m))}`}>
                        <span style={{ borderColor: TONE_COLOR[tone(o.line)] }}>
                          <em style={{ fontSize: d * 0.3 }}>{initials(o.name)}</em>
                          {src && // eslint-disable-next-line @next/next/no-img-element
                            <img src={src} alt="" onError={e => { e.currentTarget.style.display = 'none' }} />}
                        </span>
                        <small>{last(o.name)}</small>
                      </button>
                    )
                  })}
                  </div>
                  <h4>
                    {c.teamId
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={teamLogoUrl(c.teamId)} alt="" width={20} height={20} />
                      : <i style={{ background: c.color }} />}
                    <b>{c.label}</b><span>{c.pa} PA</span>
                  </h4>
                </section>
              )
            })}
          </div>
        </div>
        <aside className="cl-side">
          {picked ? (
            <div className="cl-card">
              <b className="cl-name">{picked.name}</b>
              <dl>
                <div><dt>PA</dt><dd>{picked.line.pa}</dd></div><div><dt>AVG</dt><dd>{f3(picked.line.avg)}</dd></div><div><dt>xwOBA</dt><dd>{f3(picked.line.xw)}</dd></div>
                <div><dt>K%</dt><dd>{pc(picked.line.kp)}</dd></div><div><dt>HR</dt><dd>{picked.line.hr}</dd></div><div><dt>Games</dt><dd>{picked.line.games}</dd></div>
              </dl>
              <p>{tone(picked.line) === 'thin' ? `Under ${MIN_SAMPLE.h2hPA} plate appearances: too few to set against his usual.` : `His usual ${METRIC_LABEL[m]}: ${fmtM(m, valueOf(view.usual, m))}. Against ${last(picked.name)}: ${fmtM(m, valueOf(picked.line, m))}.`}</p>
              <button type="button" className="cl-go" onClick={() => onPick({ id: picked.id, name: picked.name })}>Open every meeting →</button>
            </div>
          ) : <div className="cl-card"><p style={{ margin: 0 }}>Bigger face = more plate appearances. Tap a {who} for his line{mode === 'club' ? `. Each sits under the club he played for in most of their meetings` : ''}.</p></div>}
          <div className="cl-card cl-key">
            <span><i style={{ borderColor: TONE_COLOR.good }} />he did better than his usual</span>
            <span><i style={{ borderColor: TONE_COLOR.bad }} />he did worse</span>
            <span><i style={{ borderColor: TONE_COLOR.even }} />about his usual</span>
            <span><i style={{ borderColor: TONE_COLOR.thin }} />under {MIN_SAMPLE.h2hPA} PA</span>
            <p>Usual = his {METRIC_LABEL[m]} over every meeting shown: {fmtM(m, valueOf(view.usual, m))} in {view.usual.pa} PA.</p>
          </div>
        </aside>
      </div>
      {scope === 'career' && years.length > 1 && (
        <div className="cl-slider">
          <button type="button" onClick={() => { if (!playing && yr >= years[years.length - 1]) setUpTo(years[0]); setSel(null); setPlaying(v => !v) }}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
          <input type="range" min={years[0]} max={years[years.length - 1]} value={yr} onChange={e => { setPlaying(false); setUpTo(Number(e.target.value)); setSel(null) }} aria-label="Show meetings up to this season" />
          <b>{yr}</b>
        </div>
      )}
      <p className="cl-note">Regular season, Statcast data (2015 on).</p>
    </div>
  )
}

const CSS = `
.cl{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;font-variant-numeric:tabular-nums}
.cl h3{margin:0 0 12px;font-size:18px;font-weight:800}
.cl button{font:inherit;color:inherit;cursor:pointer}
.cl-tools{display:flex;flex-wrap:wrap;gap:8px 12px;margin-bottom:12px}
.cl-seg{display:flex;align-items:center;gap:2px;background:${C.sand};border-radius:6px;padding:3px;max-width:100%;overflow-x:auto}
.cl-seg>span{font-size:11px;font-weight:600;color:${C.mute};padding:0 8px}
.cl-seg button{min-height:44px;padding:0 12px;border:1px solid transparent;border-radius:6px;background:none;font-size:13px;font-weight:700;white-space:nowrap}
.cl-seg button[aria-pressed=true]{background:${C.card};border-color:${C.line};color:${C.orangeText}}
.cl-body{display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:16px;align-items:start}
.cl-field{background:${C.cream};border-radius:6px;min-width:0;overflow:hidden}
.cl-field section{position:absolute;transition:left .5s,top .5s}
.cl-field h4{position:absolute;left:50%;top:0;transform:translate(-50%,-55%);display:flex;align-items:center;gap:6px;margin:0;padding:3px 10px;background:${C.card};border:1px solid ${C.line};border-radius:6px;font-size:13px;white-space:nowrap;z-index:1}
.cl-me{position:absolute;transform:translate(-50%,-50%);z-index:1}
.cl-me>span{position:relative;display:block;width:100%;height:100%;box-sizing:border-box;border:5px solid ${C.orange};border-radius:50%;overflow:hidden;background:${C.card}}
.cl-me em{position:absolute;inset:0;display:grid;place-items:center;font-style:normal;font-weight:800;font-size:26px;color:${C.body}}
.cl-me img{position:relative;display:block;width:100%;height:100%;object-fit:cover;object-position:top;background:${C.card}}
.cl-me small{position:absolute;left:50%;top:100%;transform:translateX(-50%);margin-top:-8px;padding:2px 10px;background:${C.card};border:1px solid ${C.line};border-radius:6px;font-size:13px;font-weight:800;white-space:nowrap}
.cl-field h4 b{font-weight:800}.cl-field h4 span{font-size:11px;font-weight:600;color:${C.mute}}
.cl-field h4 i{width:10px;height:10px;border-radius:50%}
.cl-bubble{position:relative;border:1px solid;border-radius:50%}
.cl .cl-face{position:absolute;transform:translate(-50%,-50%);padding:0;border:0;background:none;transition:left .5s,top .5s,width .3s,height .3s,opacity .2s}
.cl-face>span{position:relative;display:block;width:100%;height:100%;box-sizing:border-box;border:3px solid;border-radius:50%;overflow:hidden;background:${C.card}}
.cl-face em{position:absolute;inset:0;display:grid;place-items:center;font-style:normal;font-weight:800;color:${C.body}}
.cl-face img{background:${C.card};position:relative;display:block;width:100%;height:100%;object-fit:cover;object-position:top}
.cl-face small{position:absolute;left:50%;top:100%;transform:translateX(-50%);margin-top:-5px;padding:0 5px;background:${C.card};border:1px solid ${C.line};border-radius:6px;font-size:10px;font-weight:700;white-space:nowrap;max-width:76px;overflow:hidden;text-overflow:ellipsis}
.cl-face:hover{z-index:2}.cl-face:hover>span,.cl-face.on>span{outline:2px solid ${C.ink};outline-offset:2px}.cl-face.on{z-index:3}
.cl .cl-face.dim{opacity:.25}
.cl-side{display:grid;gap:12px;position:sticky;top:72px}
.cl-card{border:1px solid ${C.line};border-radius:6px;padding:12px;font-size:12px;color:${C.body};line-height:1.5}
.cl-card p{margin:8px 0 0}
.cl-name{display:block;font-size:18px;font-weight:800;color:${C.ink}}
.cl-card dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:8px 0 0}
.cl-card dl div{background:${C.sand};border-radius:6px;padding:6px}
.cl-card dt{font-size:10px;font-weight:600;color:${C.mute}}.cl-card dd{margin:0;font-size:15px;font-weight:800;color:${C.ink}}
.cl-go{min-height:44px;margin-top:12px;padding:0 14px;border:0;border-radius:6px;background:${C.orange};color:${C.card}!important;font-size:13px;font-weight:800}
.cl-key{display:grid;gap:6px}.cl-key p{margin:4px 0 0}
.cl-key i{display:inline-block;width:8px;height:8px;border:3px solid;border-radius:50%;margin-right:8px;vertical-align:-3px}
.cl-slider{display:flex;align-items:center;gap:12px;margin-top:12px}
.cl-slider button{min-height:44px;padding:0 14px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font-size:13px;font-weight:700}
.cl-slider input{flex:1;height:44px;accent-color:${C.orange}}.cl-slider b{font-size:22px;min-width:56px}
.cl-note{margin:8px 0 0;font-size:11px;color:${C.faint}}
@media(max-width:1000px){.cl-body{grid-template-columns:minmax(0,1fr)}.cl-side{position:static}}
@media(prefers-reduced-motion:reduce){.cl .cl-face,.cl-field section{transition:none}}
`
