'use client'
// src/components/league-landscape/interactive.tsx
//
// The small amount of client JavaScript the league dashboard needs. The charts themselves stay server-rendered SVG
// (charts.tsx); this file only adds:
//   - ChartTips: one delegated tooltip for every mark carrying data-tip="line 1\nline 2…". Works on hover and on
//     tap (touch has no hover: CLAUDE.md §10.6), and is clamped inside its container so it never spills.
//   - SortTable: a table whose columns sort on click / tap (aria-sort set), optional group headers, "show all".
//   - SprayExplorer: the league spray map with batted-ball type and colour-by filters.
// Props are plain data only: server components can't pass functions to client components.

import { useCallback, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { C, SANS, teamLogo } from '@/components/team/ui'
import { playerPath } from '@/lib/player-slug'
import type { PlayerLine } from '@/lib/league-landscape/extras'   // type only: erased, no server code reaches the client

/* ================================================================== tooltips */
type Tip = { x: number; y: number; lines: string[]; pinned: boolean }

export function ChartTips({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<Tip | null>(null)

  const place = useCallback((target: Element, clientX: number, clientY: number, pinned: boolean) => {
    const host = box.current
    const text = target.getAttribute('data-tip')
    if (!host || !text) return
    const r = host.getBoundingClientRect()
    setTip({ x: clientX - r.left, y: clientY - r.top, lines: text.split('\n'), pinned })
  }, [])

  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const t = (e.target as Element).closest?.('[data-tip]')
    if (t) place(t, e.clientX, e.clientY, false)
    else if (tip && !tip.pinned) setTip(null)
  }
  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return
    const t = (e.target as Element).closest?.('[data-tip]')
    if (t) place(t, e.clientX, e.clientY, true)
    else setTip(null)
  }
  const onFocus = (e: React.FocusEvent) => {
    const t = (e.target as Element).closest?.('[data-tip]')
    if (!t || !box.current) return
    const b = t.getBoundingClientRect()
    place(t, b.left + b.width / 2, b.top, true)
  }

  // Keep the card inside the container: flip left of the pointer near the right edge, above near the bottom.
  const W = 240
  let style: React.CSSProperties = { display: 'none' }
  if (tip && box.current) {
    const hostW = box.current.clientWidth
    const left = Math.max(4, Math.min(tip.x + 14 + W > hostW ? tip.x - W - 14 : tip.x + 14, hostW - W - 4))
    const top = Math.max(4, tip.y - 12)
    style = { position: 'absolute', left, top, width: W, maxWidth: 'calc(100% - 8px)', zIndex: 30, pointerEvents: 'none' }
  }

  return (
    <div ref={box} style={{ position: 'relative', minWidth: 0 }} onPointerMove={onMove} onPointerDown={onDown}
      onPointerLeave={() => tip && !tip.pinned && setTip(null)} onFocus={onFocus} onBlur={() => setTip(null)}>
      <style>{`[data-tip]{cursor:pointer}[data-tip]:hover{opacity:.82}`}</style>
      {children}
      {tip && (
        <div role="tooltip" style={{ ...style, background: C.card, border: `1px solid ${C.lineStrong}`, borderRadius: 6, padding: '8px 10px',
          fontFamily: SANS, fontVariantNumeric: 'tabular-nums', fontSize: 12, lineHeight: 1.45, color: C.body }}>
          {tip.lines.map((l, i) => (
            <div key={i} style={i === 0 ? { color: C.ink, fontWeight: 800, fontSize: 13, marginBottom: 2 } : undefined}>{l}</div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ================================================================== sortable table */
export type Cell = {
  v: number | string | null      // sort value (null sorts last)
  t?: string                     // display text (defaults to v)
  href?: string
  logo?: number                  // club id: small logo before the text
  tone?: 'good' | 'bad' | 'strong' | 'faint' | 'hi' | 'lo'
  tip?: string                   // tooltip text (data-tip)
}
export type Col = { key: string; label: string; title?: string; num?: boolean; lowFirst?: boolean }
export type Row = { id: string; group?: string; cells: Record<string, Cell> }

const TONE: Record<NonNullable<Cell['tone']>, React.CSSProperties> = {
  good: { color: C.goodText }, bad: { color: C.badText }, strong: { color: C.ink, fontWeight: 700 },
  faint: { color: C.faint }, hi: { color: C.orangeText, fontWeight: 700, background: C.orangeTint }, lo: { color: C.blueText, background: C.blueTint },
}

export function SortTable({ cols, rows, initial, limit, caption, stickyFirst = true }: {
  cols: Col[]
  rows: Row[]
  initial?: { key: string; dir: 'asc' | 'desc' } | null   // null: keep the given order (and its groups)
  limit?: number                                          // show this many until "Show all"
  caption?: string
  stickyFirst?: boolean
}) {
  const [sort, setSort] = useState(initial ?? null)
  const [all, setAll] = useState(false)

  const sorted = useMemo(() => {
    if (!sort) return rows
    const k = sort.key, m = sort.dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const x = a.cells[k]?.v ?? null, y = b.cells[k]?.v ?? null
      if (x === y) return 0
      if (x === null) return 1
      if (y === null) return -1
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * m
    })
  }, [rows, sort])

  const shown = limit && !all ? sorted.slice(0, limit) : sorted
  const grouped = !sort && rows.some((r) => r.group)

  const click = (c: Col) => setSort((s) => {
    const first: 'asc' | 'desc' = c.num ? (c.lowFirst ? 'asc' : 'desc') : 'asc'
    if (!s || s.key !== c.key) return { key: c.key, dir: first }
    return { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' }
  })

  let lastGroup: string | undefined
  return (
    <div style={{ minWidth: 0 }}>
      <div className="ld-scroll">
        <table className={`ld-tbl${stickyFirst ? '' : ' ld-tbl-free'}`}>
          {caption && <caption style={{ textAlign: 'left', fontSize: 11, color: C.mute, padding: '0 0 6px' }}>{caption}</caption>}
          <thead>
            <tr>
              {cols.map((c) => {
                const on = sort?.key === c.key
                return (
                  <th key={c.key} scope="col" aria-sort={on ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none'} title={c.title}>
                    <button type="button" className="ld-sort" onClick={() => click(c)} data-on={on || undefined}>
                      {c.label}<span aria-hidden="true">{on ? (sort!.dir === 'asc' ? ' ▲' : ' ▼') : ' ↕'}</span>
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const head = grouped && r.group !== lastGroup ? r.group : undefined
              lastGroup = r.group
              return [
                head ? <tr key={`g-${head}`} className="ld-grp"><th colSpan={cols.length} scope="colgroup">{head}</th></tr> : null,
                <tr key={r.id}>
                  {cols.map((c) => {
                    const cell = r.cells[c.key]
                    if (!cell) return <td key={c.key}>–</td>
                    const text = cell.t ?? (cell.v == null ? '–' : String(cell.v))
                    const inner = cell.href ? <Link href={cell.href}>{text}</Link> : text
                    return (
                      <td key={c.key} style={cell.tone ? TONE[cell.tone] : undefined} data-tip={cell.tip}>
                        {cell.logo != null ? (
                          <span className="ld-team">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={teamLogo(cell.logo)} alt="" width={16} height={16} loading="lazy" style={{ width: 16, height: 16, objectFit: 'contain', flexShrink: 0 }} />
                            {inner}
                          </span>
                        ) : inner}
                      </td>
                    )
                  })}
                </tr>,
              ]
            })}
          </tbody>
        </table>
      </div>
      {limit && sorted.length > limit && (
        <button type="button" className="ld-showall" onClick={() => setAll((x) => !x)}>
          {all ? `Show the top ${limit}` : `Show all ${sorted.length}`}
        </button>
      )}
    </div>
  )
}

/* ================================================================== spray explorer */
// One hex per (q, r, type). Grid: pointy-top axial, HEX_SIZE 6 (scripts/sync_league_landscape.py), on Gameday's
// 250 x 250 hit-coordinate grid with home plate near (125, 205).
export type SprayCell = [q: number, r: number, type: number, n: number, hits: number, hr: number, nEv: number, sumEv: number]
export const SPRAY_TYPES = ['Ground balls', 'Line drives', 'Fly balls', 'Pop-ups'] as const

const HEX = 6
const HOME = { x: 125, y: 205 }
const R_FIELD = 205                       // farthest drawn ball (measured: about 199 units from home)
const FOUL = 52                           // degrees from straightaway centre to the drawn edge (foul lines at 45)
const hexCenter = (q: number, r: number) => ({ x: HEX * Math.sqrt(3) * (q + r / 2), y: HEX * 1.5 * r })
const polar = (deg: number, d: number) => ({ x: HOME.x + d * Math.sin((deg * Math.PI) / 180), y: HOME.y - d * Math.cos((deg * Math.PI) / 180) })
function hexPath(cx: number, cy: number, s: number) {
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 30)
    return `${(cx + s * Math.cos(a)).toFixed(1)},${(cy + s * Math.sin(a)).toFixed(1)}`
  })
  return `M${pts.join('L')}Z`
}
const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`

type Metric = 'hits' | 'volume' | 'ev'

export function SprayExplorer({ cells, tracked, title }: { cells: SprayCell[]; tracked: boolean; title: string }) {
  const [types, setTypes] = useState<boolean[]>([true, true, true, true])
  const [metric, setMetric] = useState<Metric>('hits')
  const [sel, setSel] = useState<string | null>(null)

  // Merge the chosen types into one value per hex.
  const hexes = useMemo(() => {
    const m = new Map<string, { q: number; r: number; n: number; hits: number; hr: number; nEv: number; sumEv: number; byType: number[] }>()
    for (const [q, r, t, n, hits, hr, nEv, sumEv] of cells) {
      if (!types[t]) continue
      const k = `${q},${r}`
      const h = m.get(k) ?? { q, r, n: 0, hits: 0, hr: 0, nEv: 0, sumEv: 0, byType: [0, 0, 0, 0] }
      h.n += n; h.hits += hits; h.hr += hr; h.nEv += nEv; h.sumEv += sumEv; h.byType[t] += n
      m.set(k, h)
    }
    return [...m.values()].filter((h) => h.n >= 3)
  }, [cells, types])

  const total = hexes.reduce((a, h) => a + h.n, 0)
  const max = Math.max(1, ...hexes.map((h) => h.n))
  const minN = Math.max(15, Math.round(total / 2500))
  // Thirds of the well-sampled patches set the colour cuts, so "orange" always means the top third of the view.
  const valueOf = (h: (typeof hexes)[number]) => metric === 'hits' ? h.hits / h.n : metric === 'ev' ? (h.nEv ? h.sumEv / h.nEv : NaN) : h.n
  const ranked = hexes.filter((h) => h.n >= minN).map(valueOf).filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
  const cut = ranked.length ? [ranked[Math.floor(ranked.length / 3)], ranked[Math.floor((ranked.length * 2) / 3)]] : [0, 0]

  const clipD = (() => {
    const a = polar(-FOUL, R_FIELD), b = polar(FOUL, R_FIELD)
    return `M ${HOME.x} ${HOME.y + 8} L ${a.x} ${a.y} A ${R_FIELD} ${R_FIELD} 0 0 1 ${b.x} ${b.y} Z`
  })()
  const fair = (() => {
    const a = polar(-45, R_FIELD), b = polar(45, R_FIELD)
    return `M ${HOME.x} ${HOME.y} L ${a.x} ${a.y} A ${R_FIELD} ${R_FIELD} 0 0 1 ${b.x} ${b.y} Z`
  })()
  // Bases 90 ft apart at about 2.5 ft per grid unit: a 36-unit square turned 45 degrees.
  const base = 36 / Math.SQRT2
  const vb = { x: HOME.x - R_FIELD * Math.sin((FOUL * Math.PI) / 180) - 4, w: 2 * R_FIELD * Math.sin((FOUL * Math.PI) / 180) + 8 }
  const selHex = sel ? hexes.find((h) => `${h.q},${h.r}` === sel) : null

  const tipOf = (h: (typeof hexes)[number]) => {
    const lines = [
      `${h.n.toLocaleString()} balls in play`,
      `${h.hits.toLocaleString()} hits (${pct(h.hits / h.n)})${h.hr ? `, ${h.hr} home runs` : ''}`,
    ]
    if (h.nEv) lines.push(`Avg exit velocity ${(h.sumEv / h.nEv).toFixed(1)} mph (${h.nEv.toLocaleString()} measured)`)
    const mix = h.byType.map((n, i) => ({ n, i })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)
    lines.push(mix.map((x) => `${SPRAY_TYPES[x.i]} ${pct(x.n / h.n)}`).join(' · '))
    if (h.n < minN) lines.push(`Thin sample (under ${minN}): greyed`)
    return lines
  }

  return (
    <div>
      <div className="ld-filters" role="group" aria-label="Spray map filters">
        <div className="ld-chips" role="group" aria-label="Batted-ball type">
          {SPRAY_TYPES.map((t, i) => (
            <button key={t} type="button" className="ld-chip" aria-pressed={types[i]}
              onClick={() => setTypes((s) => { const n = [...s]; n[i] = !n[i]; return n.some(Boolean) ? n : s })}>
              {t}
            </button>
          ))}
        </div>
        <div className="ld-chips" role="group" aria-label="Colour by">
          {([['hits', 'Hit rate'], ['volume', 'How many'], ...(tracked ? [['ev', 'Exit velocity']] : [])] as [Metric, string][]).map(([k, label]) => (
            <button key={k} type="button" className="ld-chip" aria-pressed={metric === k} onClick={() => setMetric(k)}>{label}</button>
          ))}
        </div>
      </div>

      <div className="ld-spray">
        <svg viewBox={`${vb.x} -4 ${vb.w} 222`} width="100%" role="img" aria-label={title} style={{ display: 'block', margin: '0 auto', maxWidth: 640, overflow: 'hidden' }}>
          <defs><clipPath id="ld-field-clip"><path d={clipD} /></clipPath></defs>
          <path d={clipD} fill={C.sand} />
          <path d={fair} fill={C.cream} stroke={C.lineStrong} strokeWidth={0.6} />
          <path d={`M ${HOME.x} ${HOME.y} l ${-base} ${-base} l ${base} ${-base} l ${base} ${base} Z`} fill="none" stroke={C.lineStrong} strokeWidth={0.6} />
          <g clipPath="url(#ld-field-clip)">
            {hexes.map((h) => {
              const c = hexCenter(h.q, h.r)
              const v = valueOf(h)
              const thin = h.n < minN || !Number.isFinite(v)
              const fill = thin ? C.stone : v >= cut[1] ? C.orange : v <= cut[0] ? C.blue : C.stone
              const size = metric === 'volume' ? HEX * 0.95 : HEX * (0.35 + 0.6 * Math.sqrt(h.n / max))
              const k = `${h.q},${h.r}`
              return (
                <path key={k} d={hexPath(c.x, c.y, size)} fill={fill} fillOpacity={thin ? 0.35 : metric === 'volume' ? 0.25 + 0.75 * Math.sqrt(h.n / max) : 0.9}
                  stroke={sel === k ? C.ink : 'none'} strokeWidth={0.8} data-tip={tipOf(h).join('\n')} tabIndex={-1}
                  onClick={() => setSel((s) => (s === k ? null : k))} />
              )
            })}
          </g>
        </svg>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', fontSize: 11, color: C.body, marginTop: 8 }}>
        {metric === 'volume' ? (
          <span>Darker orange: more balls landed there. {total.toLocaleString()} balls shown.</span>
        ) : (
          <>
            <span><Swatch c={C.orange} /> top third{metric === 'hits' ? ` (${pct(cut[1])}+ hits)` : ` (${cut[1].toFixed(1)}+ mph)`}</span>
            <span><Swatch c={C.stone} /> middle</span>
            <span><Swatch c={C.blue} /> bottom third{metric === 'hits' ? ` (${pct(cut[0])} or less)` : ` (${cut[0].toFixed(1)} mph or less)`}</span>
            <span>Faded: fewer than {minN} balls. Size: how many landed there.</span>
          </>
        )}
      </div>
      {selHex && (
        <div style={{ marginTop: 10, padding: '10px 12px', border: `1px solid ${C.line}`, borderLeft: `3px solid ${C.orange}`, borderRadius: 6, fontSize: 12, color: C.body, lineHeight: 1.5 }}>
          <strong style={{ color: C.ink }}>Selected patch</strong>
          {tipOf(selHex).map((l, i) => <div key={i}>{l}</div>)}
        </div>
      )}
    </div>
  )
}

function Swatch({ c }: { c: string }) {
  return <span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: c, marginRight: 4, verticalAlign: -1 }} />
}

/* ================================================================== leaders board */
// Rows arrive fully built from the server (display text, sort values, tips). `flag` on a row = qualified.
const pct1 = (x: number) => `${(x * 100).toFixed(1)}%`
type Board = { cols: Col[]; rows: (Row & { flag?: boolean })[]; initial: { key: string; dir: 'asc' | 'desc' } }

const H_COLS = (savant: boolean): Col[] => [
  { key: 'name', label: 'Player' }, { key: 'pos', label: 'Pos' }, { key: 'pa', label: 'PA', num: true },
  { key: 'hr', label: 'HR', num: true }, { key: 'avg', label: 'AVG', num: true }, { key: 'obp', label: 'OBP', num: true },
  { key: 'slg', label: 'SLG', num: true }, { key: 'ops', label: 'OPS', num: true }, { key: 'iso', label: 'ISO', num: true },
  { key: 'k', label: 'K%', num: true, lowFirst: true }, { key: 'bb', label: 'BB%', num: true }, { key: 'sb', label: 'SB', num: true },
  ...(savant ? [
    { key: 'xwoba', label: 'xwOBA', num: true, title: 'Expected wOBA from exit velocity and launch angle (Baseball Savant)' },
    { key: 'ev', label: 'Avg EV', num: true }, { key: 'brl', label: 'Barrel%', num: true }, { key: 'hh', label: 'Hard-hit%', num: true },
    { key: 'chase', label: 'Chase%', num: true, lowFirst: true }, { key: 'whiff', label: 'Whiff%', num: true, lowFirst: true },
  ] : []),
]
const P_COLS = (savant: boolean): Col[] => [
  { key: 'name', label: 'Player' }, { key: 'gs', label: 'GS', num: true }, { key: 'ip', label: 'IP', num: true },
  { key: 'era', label: 'ERA', num: true, lowFirst: true }, { key: 'fip', label: 'FIP', num: true, lowFirst: true, title: 'Fielding independent pitching, computed from this league-season (hover a number for the constant)' },
  { key: 'whip', label: 'WHIP', num: true, lowFirst: true }, { key: 'k', label: 'K%', num: true }, { key: 'bb', label: 'BB%', num: true, lowFirst: true },
  { key: 'kbb', label: 'K−BB%', num: true }, { key: 'so', label: 'SO', num: true }, { key: 'sv', label: 'SV', num: true },
  ...(savant ? [
    { key: 'xera', label: 'xERA', num: true, lowFirst: true }, { key: 'xwoba', label: 'xwOBA', num: true, lowFirst: true },
    { key: 'velo', label: 'FB mph', num: true }, { key: 'whiff', label: 'Whiff%', num: true }, { key: 'chase', label: 'Chase%', num: true },
  ] : []),
]
const ipText = (ip: number) => `${Math.floor(ip + 1e-6)}.${Math.round((ip - Math.floor(ip + 1e-6)) * 3)}`
const f3 = (v: number | undefined) => (v == null ? '–' : v.toFixed(3).replace(/^0/, ''))
function cellOf(v: number | undefined, t: (x: number) => string, tone?: Cell['tone']): Cell {
  return v == null ? { v: null, t: '–' } : { v, t: t(v), tone }
}
function playerCells(link: boolean, p: PlayerLine, grp: 'hitting' | 'pitching'): Row['cells'] {
  const s = p.s
  const sample = grp === 'hitting' ? `${s.pa ?? 0} PA` : `${ipText(s.ip ?? 0)} IP, ${s.bf ?? 0} batters faced`
  const name: Cell = {
    v: p.name, href: link ? playerPath(p.id, p.name) : undefined, logo: p.teamId ?? undefined,
    tip: `${p.name}${p.pos ? `, ${p.pos}` : ''}${p.teams > 1 ? ` (${p.teams} clubs)` : ''}\n${sample}${p.qualified ? ', qualified' : ''}`,
  }
  if (grp === 'hitting') return {
    name, pos: { v: p.pos ?? null, t: p.pos ?? '–' }, pa: cellOf(s.pa, (x) => String(x)), hr: cellOf(s.hr, (x) => String(x), 'strong'),
    avg: cellOf(s.avg, (x) => f3(x)), obp: cellOf(s.obp, (x) => f3(x)), slg: cellOf(s.slg, (x) => f3(x)), ops: cellOf(s.ops, (x) => f3(x), 'strong'),
    iso: cellOf(s.iso, (x) => f3(x)), k: cellOf(s.kPct, (x) => pct1(x)), bb: cellOf(s.bbPct, (x) => pct1(x)), sb: cellOf(s.sb, (x) => String(x)),
    xwoba: { ...cellOf(s.xwoba, (x) => f3(x)), tip: s.xwoba != null && s.slg != null ? `${p.name}\nxwOBA ${f3(s.xwoba)} · xBA ${f3(s.xba)} · xSLG ${f3(s.xslg)}\nActual AVG ${f3(s.avg)} · SLG ${f3(s.slg)}\nSLG − xSLG: ${s.xslg != null ? ((s.slg - s.xslg) >= 0 ? '+' : '') + (s.slg - s.xslg).toFixed(3) : '–'}` : undefined },
    ev: cellOf(s.ev, (x) => x.toFixed(1)), brl: cellOf(s.brl, (x) => pct1(x)), hh: cellOf(s.hh, (x) => pct1(x)),
    chase: cellOf(s.chase, (x) => pct1(x)), whiff: cellOf(s.whiff, (x) => pct1(x)),
  }
  return {
    name, gs: cellOf(s.gs, (x) => String(x)), ip: cellOf(s.ip, (x) => ipText(x)),
    era: cellOf(s.era, (x) => x.toFixed(2), 'strong'),
    fip: { ...cellOf(s.fip, (x) => x.toFixed(2)), tip: s.fip != null ? `${p.name}: FIP ${s.fip.toFixed(2)}\n(13·${s.hr ?? 0} HR + 3·(${s.bb ?? 0} BB + ${s.hbp ?? 0} HBP) − 2·${s.so ?? 0} K) ÷ ${ipText(s.ip ?? 0)} IP\n+ league constant ${s.fip_c?.toFixed(3)}\nERA ${s.era?.toFixed(2) ?? '–'} (gap ${s.era != null ? (s.era - s.fip >= 0 ? '+' : '') + (s.era - s.fip).toFixed(2) : '–'})` : undefined },
    whip: cellOf(s.whip, (x) => x.toFixed(2)), k: cellOf(s.kPct, (x) => pct1(x)), bb: cellOf(s.bbPct, (x) => pct1(x)), kbb: cellOf(s.kbb, (x) => pct1(x)),
    so: cellOf(s.so, (x) => String(x)), sv: cellOf(s.sv, (x) => String(x)),
    xera: cellOf(s.xera, (x) => x.toFixed(2)), xwoba: cellOf(s.xwoba, (x) => f3(x)), velo: cellOf(s.velo, (x) => x.toFixed(1)),
    whiff: cellOf(s.whiff, (x) => pct1(x)), chase: cellOf(s.chase, (x) => pct1(x)),
  }
}


export function LeadersBoard({ hitting, pitching, savant, linkPlayers, qualifiedNote }: {
  hitting: PlayerLine[]; pitching: PlayerLine[]; savant: boolean; linkPlayers: boolean; qualifiedNote: string
}) {
  const [side, setSide] = useState<'hitting' | 'pitching'>('hitting')
  const [qualOnly, setQualOnly] = useState(true)
  const b: Board = useMemo(() => {
    const ps = side === 'hitting' ? hitting : pitching
    return {
      cols: side === 'hitting' ? H_COLS(savant) : P_COLS(savant),
      rows: ps.map((p) => ({ id: String(p.id), flag: p.qualified, cells: playerCells(linkPlayers, p, side) })),
      initial: side === 'hitting' ? { key: savant ? 'xwoba' : 'ops', dir: 'desc' } : { key: 'fip', dir: 'asc' },
    }
  }, [side, hitting, pitching, savant, linkPlayers])
  const rows = qualOnly ? b.rows.filter((r) => r.flag) : b.rows
  return (
    <div>
      <div className="ld-filters">
        <div className="ld-chips" role="group" aria-label="Hitters or pitchers">
          <button type="button" className="ld-chip" aria-pressed={side === 'hitting'} onClick={() => setSide('hitting')}>Hitters</button>
          <button type="button" className="ld-chip" aria-pressed={side === 'pitching'} onClick={() => setSide('pitching')}>Pitchers</button>
        </div>
        <div className="ld-chips" role="group" aria-label="Player pool">
          <button type="button" className="ld-chip" aria-pressed={qualOnly} onClick={() => setQualOnly(true)}>Qualified</button>
          <button type="button" className="ld-chip" aria-pressed={!qualOnly} onClick={() => setQualOnly(false)}>{side === 'hitting' ? '100+ PA' : '20+ IP'}</button>
        </div>
      </div>
      <p style={{ margin: '0 0 8px', fontSize: 11, color: C.mute }}>{rows.length.toLocaleString()} players. {qualifiedNote} Tap a column to sort.</p>
      <SortTable key={`${side}-${qualOnly}`} cols={b.cols} rows={rows} initial={b.initial} limit={50} />
    </div>
  )
}
