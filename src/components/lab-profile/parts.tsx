'use client'

// src/components/lab-profile/parts.tsx
//
// Shared pieces of the lab Profile tabs: styles, the split table, the strike-zone map and the definitions list.
// Labels, numbers, samples and definitions only: nothing here writes a sentence about the player (George, 2026-12-21).

import { useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import { better, matters, RATE, SAMPLE, STAT, THIN, type Agg, type Group, type Role, type StatKey } from '@/lib/lab-profile/stats'

export const PROFILE_CSS = `
  .lp{font-family:${SANS};font-variant-numeric:tabular-nums;color:${C.ink};display:grid;gap:16px;min-width:0}
  .lp-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;min-width:0}
  .lp h2{margin:0;font-size:18px;font-weight:800;letter-spacing:-.01em}
  .lp h3{margin:0;font-size:14px;font-weight:800}
  .lp-sub{font-size:12px;color:${C.mute};margin:4px 0 12px;line-height:1.5}
  .lp-src{font-size:11px;color:${C.mute};line-height:1.5;margin:12px 0 0;max-width:1000px}
  .lp-two{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
  .lp-two>*{min-width:0}
  @media (max-width:899px){.lp-two>*{position:static !important}}
  .lp-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:1px;background:${C.card};border:1px solid ${C.line};border-radius:6px;overflow:hidden}
  .lp-fact{background:${C.card};padding:12px;box-shadow:0 0 0 1px ${C.line}}
  .lp-fact .l{font-size:12px;color:${C.mute};font-weight:600}
  .lp-fact .v{font-size:20px;font-weight:800;margin-top:4px;white-space:nowrap}
  .lp-bar{display:flex;gap:2px;height:16px;margin:0 0 8px}
  .lp-bar span{min-width:2px;border-radius:2px;flex-basis:0}
  .lp-rows{display:grid;gap:0}
  .lp-col{display:grid;gap:16px;align-content:stretch}
  .lp-fill{display:flex;flex-direction:column}.lp-fill .lp-rows{flex:1;align-content:space-between}
  .lp-maps{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
  .lp-row{display:grid;grid-template-columns:12px minmax(0,1fr) auto auto;gap:8px;align-items:center;font-size:13px;padding:8px 0;border-top:1px solid ${C.line}}
  .lp-row i{width:12px;height:12px;border-radius:6px;display:block}
  .lp-row .r{text-align:right;min-width:56px}
  .lp-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
  .lp table{width:100%;border-collapse:collapse;font-size:13px}
  .lp th{font-size:12px;color:${C.mute};font-weight:700;text-align:right;padding:8px;background:${C.sand};white-space:nowrap}
  .lp td{padding:8px;border-top:1px solid ${C.line};text-align:right;white-space:nowrap;color:${C.body};height:44px;box-sizing:border-box}
  .lp th:first-child,.lp td:first-child{text-align:left;position:sticky;left:0;z-index:1}
  .lp td:first-child{background:${C.card};color:${C.ink};font-weight:700}
  .lp tr.base td{background:${C.sand};font-weight:700}
  .lp tr.grp td{background:${C.card};font-size:12px;font-weight:800;color:${C.mute};height:36px}
  .lp tr.on td{background:${C.orangeTint}}
  .lp-pick{all:unset;box-sizing:border-box;cursor:pointer;min-height:44px;display:inline-flex;align-items:center;gap:8px;font-weight:800;color:${C.orangeText}}
  .lp td .lp-pick{margin:-8px 0}
  .lp-pick:focus-visible,.lp-chip:focus-visible,.lp-game:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  .lp-cell{display:inline-block;border-radius:4px;padding:2px 6px;margin:0 -6px;color:${C.ink}}
  .lp-cell.up{background:${C.goodTint};color:${C.goodText};font-weight:700}
  .lp-cell.down{background:${C.badTint};color:${C.badText};font-weight:700}
  .lp-cell.thin{color:${C.faint}}
  .lp-chips{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;padding:2px}
  .lp-chips::-webkit-scrollbar{display:none}
  .lp-chip{flex:0 0 auto;scroll-snap-align:start;min-height:44px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:13px;font-weight:700;color:${C.body};cursor:pointer;display:inline-flex;align-items:center;gap:8px}
  .lp-chip[aria-pressed="true"]{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText}}
  .lp-chip i{width:10px;height:10px;border-radius:5px}
  .lp-key{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:12px;color:${C.body};margin-top:12px}
  .lp-key span{display:inline-flex;align-items:center;gap:6px}
  .lp-key i{width:12px;height:12px;border-radius:3px}
  .lp-def summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:13px;font-weight:800;color:${C.orangeText}}
  .lp-def dl{margin:0;display:grid;grid-template-columns:minmax(80px,auto) minmax(0,1fr);gap:8px 16px;font-size:13px;color:${C.body};line-height:1.5}
  .lp-def dt{font-weight:800;color:${C.ink}} .lp-def dd{margin:0;max-width:760px}
  .lp-empty{font-size:13px;color:${C.mute};padding:24px;text-align:center;border:1px dashed ${C.lineStrong};border-radius:6px;line-height:1.5}
  .lp-swarm{display:grid;grid-template-columns:minmax(0,1fr);gap:4px 24px;padding:12px 0;border-top:1px solid ${C.line}}
  .lp-swarm .hd{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px 12px;align-items:baseline}
  .lp-swarm .nm{font-size:14px;font-weight:800} .lp-swarm .val{font-size:18px;font-weight:800;text-align:right}
  .lp-swarm .pct{font-size:12px;font-weight:800;border-radius:6px;padding:2px 8px;min-width:44px;text-align:center}
  .lp-swarm .df{grid-column:1/-1;font-size:12px;color:${C.mute};line-height:1.4}
  .lp-swarm .ends{display:flex;justify-content:space-between;gap:8px;font-size:11px;color:${C.mute};min-height:16px}
  .lp-swarm .ends b{color:${C.ink}}
  .lp-game{all:unset;box-sizing:border-box;cursor:pointer;width:100%;min-height:52px;display:grid;grid-template-columns:88px minmax(0,1fr) 16px;gap:4px 12px;align-items:center;padding:8px 0;font-size:13px}
  .lp-ab{padding:8px 0;border-top:1px solid ${C.line};font-size:13px;display:grid;gap:8px}
  .lp-abp{display:flex;flex-wrap:wrap;gap:4px}
  .lp-abp span{font-size:11px;border:1px solid ${C.line};border-radius:4px;padding:2px 6px;background:${C.card};display:inline-flex;gap:4px;align-items:center;color:${C.body}}
  .lp-abp i{width:8px;height:8px;border-radius:4px}
  @media (min-width:900px){.lp-maps.three{grid-template-columns:repeat(3,minmax(0,1fr))}.lp-two{grid-template-columns:repeat(2,minmax(0,1fr))}.lp-card{padding:20px}
    .lp-swarm{grid-template-columns:300px minmax(0,1fr);align-items:center}
    .lp-game{grid-template-columns:88px 88px minmax(0,1fr) 16px}}
`
export function ProfileStyles() { return <style>{PROFILE_CSS}</style> }

/** One rate. Coloured only when it has enough behind it and differs from the comparison; thin samples are grey. The sample is in the title and in its own column. */
export function Rate({ a, k, base, role }: { a: Agg; k: StatKey; base?: Agg; role: Role }) {
  const v = RATE[k](a)
  if (v == null) return <span className="lp-cell thin">–</span>
  const n = SAMPLE[k].n(a), thin = n < THIN[k], b = base ? RATE[k](base) : null
  // Small gaps are left uncoloured: over a month or a split they are mostly noise.
  const dir = !thin && b != null && matters(k, v - b) ? better(role, k, v - b) : 0
  return <span className={`lp-cell${thin ? ' thin' : dir > 0 ? ' up' : dir < 0 ? ' down' : ''}`} title={`${n} ${SAMPLE[k].unit}`}>{STAT[k].fmt(v)}</span>
}

export const SPLIT_COLS: StatKey[] = ['xwoba', 'avg', 'slg', 'whiff', 'chase', 'hard']

/** Rows of pitches cut one way (pitch type, count, side…), with the comparison row on top. */
export function SplitTable({ rows, base, baseLabel, role, first, cols = SPLIT_COLS, dot, contact }: { rows: Group[]; base?: Agg; baseLabel?: string; role: Role; first: string; cols?: StatKey[]; dot?: (key: string) => string; /** rows are balls in play, where pitches and plate appearances are the same thing: one count column */ contact?: boolean }) {
  if (!rows.length) return <div className="lp-empty">No tracked pitches here.</div>
  return (
    <div className="lp-scroll">
      <table>
        <thead><tr><th scope="col">{first}</th><th scope="col">{contact ? 'Balls in play' : 'Pitches'}</th>{!contact && <th scope="col">PA</th>}{cols.map(c => <th key={c} scope="col">{STAT[c].label}</th>)}</tr></thead>
        <tbody>
          {base && <tr className="base"><td>{baseLabel}</td><td>{base.n}</td><td>{base.pa}</td>{cols.map(c => <td key={c}><Rate a={base} k={c} role={role} /></td>)}</tr>}
          {rows.map(r => (
            <tr key={r.key}>
              <td>{dot && <i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: dot(r.key), marginRight: 8 }} />}{r.label}</td>
              <td>{r.a.n}</td>{!contact && <td>{r.a.pa}</td>}
              {cols.map(c => <td key={c}><Rate a={r.a} k={c} base={base} role={role} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ColourKey({ than }: { than: string }) {
  return (
    <div className="lp-key" aria-label="Colour key">
      <span><i style={{ background: C.goodTint, border: `1px solid ${C.good}` }} />Better for him than {than}</span>
      <span><i style={{ background: C.badTint, border: `1px solid ${C.bad}` }} />Worse for him than {than}</span>
      <span>No colour = close to it (under .015 of xwOBA, or 2 points of a percentage)</span>
      <span style={{ color: C.faint }}>Grey number = small sample</span>
    </div>
  )
}

export function Definitions({ keys }: { keys: StatKey[] }) {
  return <details className="lp-def"><summary>What these stats mean</summary><dl>{keys.map(k => <div key={k} style={{ display: 'contents' }}><dt>{STAT[k].label}</dt><dd>{STAT[k].what}</dd></div>)}</dl></details>
}

/* ------------------------------------------------------------------ strike-zone map */
export type MapStat = 'share' | 'xwoba' | 'whiff' | 'hard'
const MAP_LABEL: Record<MapStat, string> = { share: 'Where pitches went', xwoba: 'xwOBA', whiff: 'Whiff%', hard: 'Hard-hit%' }
/** Statcast zones from the catcher's view: 1-9 the strike zone, 11-14 the four corners outside it. */
const CELLS: [string, number, number, number, number][] = [
  ['11', 0, 0, 100, 110], ['12', 100, 0, 100, 110], ['13', 0, 110, 100, 110], ['14', 100, 110, 100, 110],
  ...([1, 2, 3, 4, 5, 6, 7, 8, 9].map((z, i): [string, number, number, number, number] => [String(z), 34 + (i % 3) * 44, 34 + Math.floor(i / 3) * 50.67, 44, 50.67])),
]
/** Where each outer label sits so the strike zone never covers it. */
const OUT: Record<string, [number, number]> = { '11': [17, 20], '12': [183, 20], '13': [17, 206], '14': [183, 206] }

export function ZoneMap({ zones, stat, role, title, n }: { zones: Record<string, Agg>; stat: MapStat; role: Role; title: string; n: number }) {
  const total = Object.values(zones).reduce((t, a) => t + a.n, 0)
  const all = Object.values(zones)
  // Every map is coloured against the average of its own thirteen areas, so the colour answers "where", not "how good overall".
  const overall = stat === 'share' ? null : (() => { const s = all.reduce((t, a) => ({ ...t, xw: t.xw + a.xw, den: t.den + a.den, wh: t.wh + a.wh, sw: t.sw + a.sw, hard: t.hard + a.hard, bbe: t.bbe + a.bbe }), { xw: 0, den: 0, wh: 0, sw: 0, hard: 0, bbe: 0 }); return RATE[stat](s as Agg) })()
  const SPAN = { xwoba: 0.2, whiff: 0.25, hard: 0.3 }
  const maxShare = Math.max(0.0001, ...all.map(a => a.n / (total || 1)))
  return (
    <figure style={{ margin: 0, minWidth: 0 }}>
      <figcaption style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>{title} <span style={{ color: C.mute, fontWeight: 600 }}>{n} pitches</span></figcaption>
      <svg viewBox="0 0 200 220" width="100%" role="img" aria-label={`${title}: ${MAP_LABEL[stat]} by strike-zone area, catcher's view`} style={{ display: 'block', maxWidth: 320, margin: '0 auto' }}>
        {CELLS.map(([z, x, y, w, h]) => {
          const a = zones[z]
          const v = a ? (stat === 'share' ? a.n / (total || 1) : RATE[stat](a)) : null
          const cnt = a ? (stat === 'share' ? a.n : SAMPLE[stat].n(a)) : 0
          const thin = stat !== 'share' && cnt < (stat === 'hard' ? 5 : 8)
          let fill: string = C.card, op = 1
          if (v != null && !thin) {
            if (stat === 'share') { fill = C.orange; op = 0.08 + 0.62 * (v / maxShare) }
            else if (overall != null) { const d = better(role, stat, v - overall); fill = d >= 0 ? C.orange : C.blue; op = Math.min(0.7, 0.05 + (Math.abs(v - overall) / SPAN[stat]) * 0.65) }
          }
          const [tx, ty] = OUT[z] ?? [x + w / 2, y + h / 2 + 4]
          return (
            <g key={z}>
              <rect x={x} y={y} width={w} height={h} fill={C.card} />
              <rect x={x} y={y} width={w} height={h} fill={fill} fillOpacity={op} stroke={C.lineStrong} strokeWidth={0.8} />
              <text x={tx} y={ty} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={thin || v == null ? C.faint : C.ink}>{v == null ? '–' : stat === 'share' ? `${Math.round(v * 100)}%` : stat === 'xwoba' ? STAT.xwoba.fmt(v) : `${Math.round(v * 100)}%`}</text>
            </g>
          )
        })}
        <rect x={34} y={34} width={132} height={152} fill="none" stroke={C.ink} strokeWidth={1.6} />
      </svg>
    </figure>
  )
}

export function ZoneMaps({ maps, role }: { maps: { title: string; zones: Record<string, Agg>; n: number }[]; role: Role }) {
  const [stat, setStat] = useState<MapStat>('share')
  return (
    <>
      <div className="lp-chips" role="group" aria-label="What the map shows" style={{ marginBottom: 16 }}>
        {(Object.keys(MAP_LABEL) as MapStat[]).map(k => <button key={k} type="button" className="lp-chip" aria-pressed={k === stat} onClick={() => setStat(k)}>{MAP_LABEL[k]}</button>)}
      </div>
      <div className={`lp-maps${maps.length === 3 ? ' three' : ''}`}>
        {maps.map(m => <ZoneMap key={m.title} {...m} stat={stat} role={role} />)}
      </div>
      <div className="lp-key">
        {stat === 'share' ? <span><i style={{ background: C.orange, opacity: 0.6 }} />Darker = more pitches</span> : <>
          <span><i style={{ background: C.orange, opacity: 0.6 }} />Better for him than the map’s average</span><span><i style={{ background: C.blue, opacity: 0.6 }} />Worse for him</span></>}
        <span>Catcher’s view. Black box = strike zone.</span>
      </div>
    </>
  )
}
