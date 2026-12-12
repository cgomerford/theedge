'use client'

// src/components/pitch-shape/BehindShape.tsx
//
// "Behind their shape" tab of the Pitch Shape Lab (v3). Every shape map the lab has (whiffs, wOBA, xwOBA, average, slugging, runs saved) is stacked into ONE map: a spot is red when the measures agree that
// league pitches with that movement have done better than the league average pitch of this type (hitters missed more, or hit it worse), blue when they agree it has done worse. Then the pitchers whose
// average shape sits in the red but whose season ERA is high are listed and marked: the ones whose results are behind the shape they throw.
//   shape    what league pitches with his average movement have produced, all seasons added up (the board's `shape`, the same numbers the maps are built from)
//   results  his ERA, xERA, FIP and innings this season, for ALL his pitches. The shape is for THIS pitch only, so a high ERA can come from his other pitches: the table also says how this pitch's own
//            results compare with its shape.
// "Clearly better" means more than an eighth of the measure's colour scale away from the league average (the pale middle of the lab's colour scale counts as level). Describes what already happened; no forecast.
// Plain data in, one fetch (the outcome lattices, through the same server action the map uses). Pro rule is enforced inside that action.

import { useEffect, useMemo, useState } from 'react'
import { C, Empty, Foot } from '@/components/team/ui'
import { placeLabels } from './labelLayout'
import { HEAT_GRADIENT_REV_CSS, HEAT_HALF, heatRgbAt, stats, type Grid } from './heatGrid'
import { METRICS, type MetricKey } from './metrics'
import { shapeMetric } from '@/app/mlb/lab/pitch-shape/actions'
import { LATTICE_STEP } from '@/lib/pitch-shape/filtered-heat'
import type { Board, BoardRow } from '@/lib/pitch-shape/results'
import type { ViewHand } from './bothHands'
import { log } from '@/lib/log'

const LAYERS: MetricKey[] = ['whiff', 'woba', 'xwoba', 'avg', 'slg', 'runs']
const CELL_LAYERS: MetricKey[] = ['woba', 'xwoba', 'avg', 'slg', 'runs']
const LAYER_WORD: Record<string, string> = { whiff: 'Whiffs', woba: 'wOBA', xwoba: 'xwOBA', avg: 'Average', slg: 'Slugging', runs: 'Runs saved' }
/** a measure counts as clearly better than the league when it is this share of its colour scale away from the league value */
const MARGIN = 1 / 8
const MIN_LAYERS_ON_MAP = 4
const MIN_WINDOW_SWINGS = 40

type Lat = { n: number; values: (number | null)[]; hb0: number; ivb0: number; half: number; league: number | null }
export type PitchOpt = { code: string; name: string; locked: boolean }

/** +1 clearly better than the league for the pitcher, -1 clearly worse, 0 level; null when there is no value */
function verdictOf(key: MetricKey, v: number | null, league: number | null): 1 | 0 | -1 | null {
  if (v == null || league == null || !Number.isFinite(v)) return null
  const m = METRICS[key], gap = (m.hi - m.lo) * MARGIN
  const better = m.betterHigh ? v - league : league - v
  return better > gap ? 1 : better < -gap ? -1 : 0
}

const f2 = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(2))

export default function BehindShape({ board, grid, hb0, ivb0, type, hand, level, lc, team, types, onType, onClearTeam, onOpen }: {
  board: Board | null | undefined
  /** every season of the whole-cell league grid (whiffs per swing), for the whiff layer */
  grid: Grid | null
  hb0: number; ivb0: number
  type: string; hand: ViewHand; level: string; lc: string
  /** a club chosen in the right-hand column; '' for none */
  team: string
  /** the pitch types on offer, in order, for the Previous / Next pitch buttons */
  types: PitchOpt[]
  onType: (code: string) => void
  onClearTeam: () => void
  onOpen: (id: number) => void
}) {
  const [on, setOn] = useState<Record<string, boolean>>({ whiff: true, woba: true, xwoba: true, avg: true, slg: true, runs: true })
  const [agree, setAgree] = useState<'all' | 'five' | 'four'>('all')
  const [eraMin, setEraMin] = useState(4.5)
  const [ipMin, setIpMin] = useState(20)
  const [onlyMatches, setOnlyMatches] = useState(true)
  const key = `${type}|${hand}|${level}|${hb0}|${ivb0}`
  const [got, setGot] = useState<{ key: string; lats: Record<string, Lat | null> } | null>(null)
  const lats = got && got.key === key ? got.lats : undefined   // undefined while the maps for a new pitch are loading

  // the outcome lattices, one call per measure; the whiff layer is built here from the grid
  useEffect(() => {
    let live = true
    Promise.all(CELL_LAYERS.map(m => shapeMetric({ type, hand, level, metric: m, radius: 1, centre: { hb: hb0, ivb: ivb0 } })
      .then(r => [m, r.ok ? { n: r.lattice.n, values: r.lattice.values, hb0: r.lattice.hb0, ivb0: r.lattice.ivb0, half: r.lattice.half, league: r.lattice.leagueValue } as Lat : null] as const)))
      .then(rs => { if (live) setGot({ key, lats: Object.fromEntries(rs) }) })
      .catch(e => { log.error('BehindShape', 'shapeMetric failed', e instanceof Error ? e.message : String(e)); if (live) setGot({ key, lats: {} }) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const whiffLat = useMemo<Lat | null>(() => {
    if (!grid) return null
    const n = Math.round((2 * HEAT_HALF) / LATTICE_STEP) + 1, values: (number | null)[] = []
    for (let iy = 0; iy < n; iy++) for (let ix = 0; ix < n; ix++) {
      const s = stats(grid, Math.round((hb0 - HEAT_HALF + ix * LATTICE_STEP) * 10), Math.round((ivb0 - HEAT_HALF + iy * LATTICE_STEP) * 10), 10)
      values.push(s.swings >= MIN_WINDOW_SWINGS ? s.whiffs / s.swings : null)
    }
    return { n, values, hb0, ivb0, half: HEAT_HALF, league: grid.swings > 0 ? grid.whiffs / grid.swings : null }
  }, [grid, hb0, ivb0])

  const layers = useMemo(() => LAYERS.filter(k => on[k]), [on])
  const lat = (k: MetricKey): Lat | null => (k === 'whiff' ? whiffLat : lats?.[k] ?? null)
  const ready = lats !== undefined && whiffLat != null

  // the stacked map: for each spot, how many of the chosen measures are clearly better than the league, out of those that have a value there
  const stack = useMemo(() => {
    if (!ready || !whiffLat) return null
    const n = whiffLat.n, share: (number | null)[] = new Array(n * n).fill(null)
    const need = Math.min(MIN_LAYERS_ON_MAP, layers.length)
    if (layers.length === 0) return { n, share }
    for (let i = 0; i < n * n; i++) {
      let good = 0, bad = 0, have = 0
      for (const k of layers) {
        const L = lat(k)
        if (!L || L.n !== n) continue
        const v = verdictOf(k, L.values[i], k === 'runs' ? 0 : L.league)
        if (v == null) continue
        have++
        if (v === 1) good++
        else if (v === -1) bad++
      }
      if (have >= need && have > 0) share[i] = (good - bad) / have   // +1 every map says better, -1 every map says worse, 0 level or split
    }
    return { n, share }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, whiffLat, lats, layers])

  // each pitcher: how many of the chosen measures call his average shape clearly better than the league, out of those with a number
  const rows = useMemo(() => {
    if (!board) return []
    const lg = board.league
    return board.rows.map(r => {
      let good = 0, have = 0
      for (const k of layers) {
        const v = k === 'runs' ? verdictOf('runs', r.shape.saved, 0) : verdictOf(k, r.shape[k as 'whiff' | 'woba' | 'xwoba' | 'avg' | 'slg'], lg[k as 'whiff' | 'woba' | 'xwoba' | 'avg' | 'slg'])
        if (v == null) continue
        have++
        if (v === 1) good++
      }
      return { r, good, have }
    })
  }, [board, layers])

  const need = (have: number) => (agree === 'all' ? have : agree === 'five' ? 5 : 4)
  const passes = (x: { r: BoardRow; good: number; have: number }) => {
    if (x.have < Math.min(4, layers.length) || layers.length === 0) return false
    const shapeOk = agree === 'all' ? x.good === x.have : x.good >= need(x.have)
    const era = x.r.stats?.era, ip = x.r.stats?.ip
    return shapeOk && era != null && era >= eraMin && ip != null && ip >= ipMin
  }
  const inScope = rows.filter(x => !team || x.r.teamAbbr === team)
  const matches = inScope.filter(passes)
  const shown = (onlyMatches ? matches : inScope).slice().sort((a, b) => (b.r.stats?.era ?? -1) - (a.r.stats?.era ?? -1))
  const isMatch = new Set(matches.map(x => x.r.pitcherId))

  const idx = types.findIndex(t => t.code === type)
  const prev = idx > 0 ? types[idx - 1] : null, next = idx >= 0 && idx < types.length - 1 ? types[idx + 1] : null
  const btn = (disabled = false): React.CSSProperties => ({ minHeight: 40, padding: '0 14px', borderRadius: 6, border: `1.5px solid ${C.ink}`, background: 'var(--x9-card, #fff)', color: C.ink, fontWeight: 800, fontSize: 13.5, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.4 : 1, fontFamily: 'inherit' })
  const sel: React.CSSProperties = { padding: '8px 10px', border: `1px solid ${C.line}`, borderRadius: 6, background: 'var(--x9-card, #fff)', fontSize: 13.5, fontWeight: 600, fontFamily: 'inherit', color: C.ink, minHeight: 40 }
  const k: React.CSSProperties = { fontSize: 10, letterSpacing: '.14em', fontWeight: 800, color: 'var(--x9-dk-6B6355, #6b6355)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }
  const th: React.CSSProperties = { padding: '6px 8px', fontSize: 10.5, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute, fontWeight: 800, textAlign: 'right', borderBottom: `1px solid ${C.line}`, whiteSpace: 'nowrap' }
  const td: React.CSSProperties = { padding: '7px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', borderTop: `1px solid ${C.soft}`, whiteSpace: 'nowrap' }

  return (
    <div>
      <p style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--x9-dk-3D382F, #3d382f)', lineHeight: 1.55, maxWidth: 1000 }}>
        The six maps (whiffs, wOBA, xwOBA, average, slugging, runs saved) are stacked into one. <b>Red</b> is where they agree that league {lc}s with that movement did better than the league average {lc}; <b>blue</b> is where they agree they did worse.
        The pitchers marked are the ones whose average {lc} sits in the red but whose ERA is high: their results are behind the shape they throw.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 18px', alignItems: 'flex-end', marginBottom: 12 }}>
        <div>
          <span style={k}>Maps stacked</span>
          <div role="group" aria-label="Maps stacked" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {LAYERS.map(m => <button key={m} type="button" aria-pressed={!!on[m]} onClick={() => setOn(o => ({ ...o, [m]: !o[m] }))} style={{ ...btn(), minHeight: 36, padding: '0 12px', background: on[m] ? C.orangeTint : 'var(--x9-card, #fff)', color: on[m] ? C.orangeText : C.ink, borderColor: on[m] ? C.orangeBorder : C.line }}>{LAYER_WORD[m]}</button>)}
          </div>
        </div>
        <label><span style={k}>Maps that must agree</span>
          <select value={agree} onChange={e => setAgree(e.target.value as 'all' | 'five' | 'four')} style={sel}>
            <option value="all">All of the stacked maps</option><option value="five">5 or more</option><option value="four">4 or more</option>
          </select></label>
        <label><span style={k}>ERA at least</span>
          <select value={eraMin} onChange={e => setEraMin(Number(e.target.value))} style={sel}>{[3.5, 4, 4.5, 5, 5.5].map(v => <option key={v} value={v}>{v.toFixed(2)}</option>)}</select></label>
        <label><span style={k}>Innings at least</span>
          <select value={ipMin} onChange={e => setIpMin(Number(e.target.value))} style={sel}>{[0, 10, 20, 40, 60].map(v => <option key={v} value={v}>{v === 0 ? 'Any' : `${v} IP`}</option>)}</select></label>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 12px', alignItems: 'center', marginBottom: 12 }}>
        <button type="button" disabled={!prev} onClick={() => prev && onType(prev.code)} style={btn(!prev)}>← {prev ? prev.name : 'Previous pitch'}</button>
        <b style={{ fontSize: 14 }}>{idx >= 0 ? types[idx].name : lc}</b>
        <button type="button" disabled={!next} onClick={() => next && onType(next.code)} style={btn(!next)}>{next ? next.name : 'Next pitch'} →</button>
        <span style={{ fontSize: 13, color: 'var(--x9-body, #5b5347)' }}>
          {team ? <>Team: <b style={{ color: C.ink }}>{team}</b> stays chosen as you move through the pitches. <button type="button" onClick={onClearTeam} style={{ border: 0, background: 'none', color: C.orange, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit', padding: 0 }}>Clear team</button></>
            : 'Choose a team in the right-hand column and it stays chosen as you move through the pitches.'}
        </span>
      </div>

      {board === undefined || lats === undefined ? <Empty>Stacking the maps…</Empty>
        : board === null || board.rows.length === 0 ? <Empty>No pitcher list is available for this pitch and level, so nothing can be marked. Nothing is estimated in its place.</Empty>
        : layers.length === 0 ? <Empty>Switch on at least one map to stack.</Empty>
        : (
          <div className="psl-behind" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 22, alignItems: 'start' }}>
            <style>{`@media(max-width:1250px){.psl-behind{grid-template-columns:minmax(0,1fr) !important}}`}</style>
            <div style={{ minWidth: 0 }}>
              <StackMap stack={stack} hb0={hb0} ivb0={ivb0} marks={(onlyMatches ? matches : inScope).map(x => ({ id: x.r.pitcherId, hb: x.r.hb, ivb: x.r.ivb, label: `${x.r.name.split(' ').slice(-1)[0]}${x.r.stats?.era != null ? ` ${x.r.stats.era.toFixed(2)}` : ''}`, hot: isMatch.has(x.r.pitcherId), name: x.r.name }))}
                onOpen={onOpen} label={`${lc} movement map: ${layers.length} measures stacked, red where they agree the shape is good`} />
              <div style={{ marginTop: 10, maxWidth: 520 }}>
                <div aria-hidden style={{ height: 12, borderRadius: 3, background: HEAT_GRADIENT_REV_CSS, border: `1px solid ${C.line}` }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 700, color: 'var(--x9-body, #5b5347)', marginTop: 3 }}><span>Blue: the maps agree it did worse</span><span>Red: the maps agree it did better</span></div>
              </div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 4 }}>
                {matches.length} {team ? `${team} ` : ''}pitcher{matches.length === 1 ? '' : 's'} {agree === 'all' ? 'in all the red' : `in the red on ${agree === 'five' ? '5+' : '4+'} maps`} with ERA {eraMin.toFixed(2)}+
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--x9-body, #5b5347)', marginBottom: 8 }}>
                of {inScope.length} {team ? `${team} ` : ''}pitcher{inScope.length === 1 ? '' : 's'} with 100+ {lc}s.{' '}
                <label style={{ cursor: 'pointer', fontWeight: 700 }}><input type="checkbox" checked={onlyMatches} onChange={e => setOnlyMatches(e.target.checked)} /> Only the ones that fit</label>
              </div>
              {shown.length === 0 ? <Empty>{team ? `No ${team} pitcher fits on the ${lc}. Untick “Only the ones that fit” to see every ${team} pitcher, or move to another pitch.` : `No pitcher fits on the ${lc} with these settings. Loosen the ERA, innings or the number of maps that must agree.`}</Empty> : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                    <thead><tr><th style={{ ...th, textAlign: 'left' }}>Pitcher</th><th style={th}>Maps red</th><th style={th}>{lc} n</th><th style={th}>ERA</th><th style={th}>xERA</th><th style={th}>FIP</th><th style={th}>IP</th><th style={th}>This pitch vs its shape</th></tr></thead>
                    <tbody>{shown.map(x => {
                      const r = x.r, hot = isMatch.has(r.pitcherId)
                      return (
                        <tr key={r.pitcherId} style={{ background: hot ? '#EEF4FB' : undefined }}>
                          <td style={{ ...td, textAlign: 'left' }}><button type="button" onClick={() => onOpen(r.pitcherId)} style={{ border: 0, background: 'none', padding: 0, fontFamily: 'inherit', fontWeight: 800, fontSize: 13.5, cursor: 'pointer', textDecoration: 'underline', textDecorationColor: C.line, textUnderlineOffset: 3, color: C.ink }}>{r.name}</button> <span style={{ color: C.mute, fontSize: 12 }}>{r.teamAbbr}</span></td>
                          <td style={{ ...td, fontWeight: 800 }}>{x.good} of {x.have}</td>
                          <td style={td}>{r.pitches.toLocaleString('en-US')}</td>
                          <td style={{ ...td, fontWeight: 800 }}>{f2(r.stats?.era)}</td>
                          <td style={td}>{f2(r.stats?.xera)}</td>
                          <td style={td}>{f2(r.stats?.fip)}</td>
                          <td style={td}>{r.stats?.ip != null ? r.stats.ip.toFixed(1) : '—'}</td>
                          <td style={{ ...td, color: r.verdict === 'behind' ? 'var(--x9-dk-A8391F, #A8391F)' : r.verdict === 'ahead' ? 'var(--x9-dk-13694F, #13694F)' : 'var(--x9-body, #5b5347)', fontWeight: 700 }}>{r.verdict === 'behind' ? 'Below it' : r.verdict === 'ahead' ? 'Above it' : r.verdict === 'level' ? 'In line' : '—'}</td>
                        </tr>
                      )
                    })}</tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      <Foot>Shape: what league {lc}s with his average movement produced, all seasons added up, ±1 inch window. “Clearly better” means more than an eighth of the colour scale away from the league average for that measure. ERA, xERA, FIP and innings are his whole season, every pitch he throws, while the shape is this one pitch, so a high ERA can come from another pitch: the last column says how this pitch alone compares with its shape. Blank squares have too few swings or events. Source: Baseball Savant pitch data, MLB Stats API. Describes what already happened; it is not a forecast.</Foot>
    </div>
  )
}

const W = 560, ML = 44, MT = 8, MB = 34, MR = 8

function StackMap({ stack, hb0, ivb0, marks, onOpen, label }: {
  stack: { n: number; share: (number | null)[] } | null; hb0: number; ivb0: number
  marks: { id: number; hb: number; ivb: number; label: string; hot: boolean; name: string }[]
  onOpen: (id: number) => void; label: string
}) {
  // the stacked cells painted once into a small image (one pixel per lattice point)
  const url = useMemo(() => {
    if (!stack) return null
    const n = stack.n, cv = document.createElement('canvas')
    cv.width = n; cv.height = n
    const ctx = cv.getContext('2d')
    if (!ctx) return null
    for (let iy = 0; iy < n; iy++) for (let ix = 0; ix < n; ix++) {
      const s = stack.share[iy * n + ix]
      if (s == null) continue
      const c = heatRgbAt(0.5 + s / 2)   // +1 (all maps say better for the pitcher) is the red end, as on every lab map; 0 the pale middle, -1 the blue end
      ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`
      ctx.fillRect(ix, n - 1 - iy, 1, 1)
    }
    return cv.toDataURL('image/png')
  }, [stack])
  const PW = W - ML - MR, PH = PW, H = PH + MT + MB, span = 2 * HEAT_HALF
  const X = (hb: number) => ML + ((hb - (hb0 - HEAT_HALF)) / span) * PW
  const Y = (ivb: number) => MT + PH - ((ivb - (ivb0 - HEAT_HALF)) / span) * PH
  const inside = marks.filter(m => m.hb > hb0 - HEAT_HALF && m.hb < hb0 + HEAT_HALF && m.ivb > ivb0 - HEAT_HALF && m.ivb < ivb0 + HEAT_HALF)
  const hotOnes = inside.filter(m => m.hot)
  const placed = placeLabels(hotOnes.map(m => ({ id: m.id, x: X(m.hb), y: Y(m.ivb), text: m.label })), { fs: 11, r: 8, x0: ML + 2, y0: MT + 2, x1: ML + PW - 2, y1: MT + PH - 2 })
  const at = (id: number) => placed.find(p => p.id === id)
  const ticks = (c: number) => { const out: number[] = []; for (let v = Math.ceil((c - HEAT_HALF) / 5) * 5; v <= c + HEAT_HALF; v += 5) out.push(v); return out }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} style={{ width: '100%', maxWidth: 640, height: 'auto', display: 'block' }}>
      <rect x={ML} y={MT} width={PW} height={PH} rx={6} fill="var(--x9-dk-EDE8DC, #EDE8DC)" stroke={C.line} />
      {url && <image href={url} x={ML} y={MT} width={PW} height={PH} preserveAspectRatio="none" style={{ imageRendering: 'pixelated' }} opacity={0.92} />}
      {ticks(hb0).map(v => <g key={`x${v}`}><line x1={X(v)} x2={X(v)} y1={MT} y2={MT + PH} stroke="var(--x9-card, #fff)" strokeOpacity={0.55} /><text x={X(v)} y={MT + PH + 20} textAnchor="middle" fontSize="13" fontWeight={800} fill={C.ink}>{v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '0'}</text></g>)}
      {ticks(ivb0).map(v => <g key={`y${v}`}><line x1={ML} x2={ML + PW} y1={Y(v)} y2={Y(v)} stroke="var(--x9-card, #fff)" strokeOpacity={0.55} /><text x={ML - 7} y={Y(v) + 4.5} textAnchor="end" fontSize="13" fontWeight={800} fill={C.ink}>{v}</text></g>)}
      <text x={ML + 8} y={MT + 16} fontSize="10" fontWeight={800} letterSpacing=".1em" fill={C.ink}>↑ RIDE (IN)</text>
      <text x={ML + PW - 8} y={MT + PH - 8} fontSize="10" fontWeight={800} letterSpacing=".1em" fill={C.ink} textAnchor="end">RUN (IN) →</text>
      {inside.filter(m => !m.hot).map(m => <circle key={m.id} cx={X(m.hb)} cy={Y(m.ivb)} r={3.2} fill="var(--x9-ink, #1A1A1A)" fillOpacity={0.45} onClick={() => onOpen(m.id)} style={{ cursor: 'pointer' }}><title>{m.name}</title></circle>)}
      {hotOnes.map(m => { const l = at(m.id); return l && l.leader ? <line key={`l${m.id}`} x1={X(m.hb)} y1={Y(m.ivb)} x2={l.x} y2={l.y - 3} stroke={C.ink} strokeWidth={0.8} strokeOpacity={0.5} /> : null })}
      {hotOnes.map(m => <circle key={m.id} cx={X(m.hb)} cy={Y(m.ivb)} r={7} fill={C.orange} fillOpacity={0.9} stroke={C.ink} strokeWidth={2} onClick={() => onOpen(m.id)} style={{ cursor: 'pointer' }}><title>{m.name}</title></circle>)}
      {hotOnes.map(m => { const l = at(m.id); return l ? <text key={`t${m.id}`} x={l.x} y={l.y} textAnchor={l.anchor} fontSize="11" fontWeight={800} fill={C.ink} stroke="var(--x9-card, #fff)" strokeWidth={3} paintOrder="stroke">{m.label}</text> : null })}
    </svg>
  )
}
