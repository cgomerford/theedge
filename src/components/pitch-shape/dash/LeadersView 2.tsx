// src/components/pitch-shape/dash/LeadersView.tsx
//
// Pitch Shape Lab dashboard (v4), Leaders view (?view=leaders; George, 2026-12-09: "The dashboard should have a leader tab"). For the open pitch type and hand it answers two questions:
//   1. Which shapes (2 in squares of ride and run) produced the most and the fewest whiffs, or runs saved, league-wide?
//   2. Whose own results ran ahead of what league pitches of his shape produced, and whose trailed it? Ranked on R × gap, R = n / (n + M), so a small sample cannot top a list.
// Plus the shape that produced the most whiffs inside each arm-angle and speed band. Server component; every number comes from data the dashboard has already read, and every
// sentence comes from an Evidence packet printed by "Show math". Descriptions of what happened, never a forecast.
import Link from 'next/link'
import { C, Empty } from '@/components/team/ui'
import type { Board } from '@/lib/pitch-shape/results'
import type { Measures, RGrid } from '@/lib/pitch-shape/results-math'
import type { ShapeBin } from '@/lib/pitch-shape/model'
import type { Measure } from './mapData'
import { n0 } from './dashData'
import { CELL_HALF, SOURCES, STATS, aheadTrailing, dirOf, ends, fmtGap, fmtStat, pitcherGaps, shapeCells, slotBest, veloBest, type BandBest, type Evidence, type PitcherGap, type ShapeCell, type StatSpec } from './leadersData'
import { STORY_CSS } from './dashCss'
import { DivBar, Dumb, DumbAxis, Face, RowLink, ShowMath, domainOf } from './storyKit'

type Props = {
  board: Board | null; grid: RGrid | null; gridLeague: Measures | null; centre: { hb: number; ivb: number }; bins: ShapeBin[]
  measure: Measure; name: string; handText: string; leagueSpan: string
  toPitcher: (id: number) => string; toShape: (hb: number, ivb: number) => string; toMeasure: (m: Measure) => string; title: React.ReactNode
}

const LIST = 10, SHAPES = 6, HOLD_SHOW = 8
/** a shape is ranked here only if at least this many pitchers throw it, so every row has someone to name (George, 2026-12-11: "who has them") */
const MIN_HOLDERS = 2

/** The pitchers who throw a 2 in square: its centre lies within one standard deviation (at least 1 in) of his average ride and run, so it is a shape he throws in the normal run
 * of his outings, not only one that happens to be his average. Ranked on his own result pulled toward the figure for league pitches of his average shape by R = n / (n + M);
 * pitchers without enough swings, PA or pitches are counted but not ranked. */
type Holders = { ranked: { g: PitcherGap; mix: number }[]; unranked: number; all: number }
function holdersByCell(board: Board, gaps: PitcherGap[], s: StatSpec, cells: ShapeCell[]): Map<string, Holders> {
  const out = new Map<string, Holders>()
  const gapBy = new Map(gaps.map(g => [g.row.pitcherId, g]))
  for (const c of cells) {
    const h: Holders = { ranked: [], unranked: 0, all: 0 }
    for (const r of board.rows) {
      if (Math.abs(r.hb - c.hb) > Math.max(1, r.sdHb ?? 1) || Math.abs(r.ivb - c.ivb) > Math.max(1, r.sdIvb ?? 1)) continue
      h.all++
      const g = gapBy.get(r.pitcherId)
      if (g) h.ranked.push({ g, mix: g.R * g.own + (1 - g.R) * g.shape })
    }
    h.ranked.sort((x, y) => dirOf(s, y.mix) - dirOf(s, x.mix))
    h.unranked = h.all - h.ranked.length
    out.set(`${c.hb}|${c.ivb}`, h)
  }
  return out
}
const shapeName = (hb: number, ivb: number) => `${ivb} in ride · ${Math.abs(hb)} in ${hb >= 0 ? 'arm' : 'glove'}-side run`
const levelText = (s: StatSpec) => (s.unit === 'pct' ? `${(100 * s.level).toFixed(1)} pts` : s.unit === 'runs' ? `${s.level.toFixed(2)} runs per 100` : s.level.toFixed(3).replace(/^0/, ''))

/** where the leading squares sit on the ride / run plane: every square with a figure in sand, the most in orange, the fewest in blue, numbered to match the lists */
function ShapeLocator({ cells, top, bottom, centre, lc }: { cells: ShapeCell[]; top: ShapeCell[]; bottom: ShapeCell[]; centre: { hb: number; ivb: number }; lc: string }) {
  const ev = (v: number) => 2 * Math.round(v / 2)
  const hb0 = ev(centre.hb - CELL_HALF) - 1, ivb1 = ev(centre.ivb - CELL_HALF) + 2 * CELL_HALF + 1
  const span = 2 * CELL_HALF + 2, k = 280 / span
  const px = (hb: number) => 10 + (hb - hb0) * k, py = (ivb: number) => 10 + (ivb1 - ivb) * k
  const rank = new Map<string, { i: number; up: boolean }>()
  top.forEach((c, i) => rank.set(`${c.hb}|${c.ivb}`, { i, up: true }))
  bottom.forEach((c, i) => rank.set(`${c.hb}|${c.ivb}`, { i, up: false }))
  return (
    <figure className="st-loc">
      <svg viewBox="0 0 300 300" role="img" aria-label={`Where the ${lc} shapes with the most and the fewest results are, by ride (up) and arm-side run (right)`}>
        {cells.map(c => {
          const r = rank.get(`${c.hb}|${c.ivb}`)
          return <rect key={`${c.hb}|${c.ivb}`} x={px(c.hb - 1) + 1} y={py(c.ivb + 1) + 1} width={2 * k - 2} height={2 * k - 2} rx={3}
            fill={r ? (r.up ? C.orange : C.blue) : C.sand} stroke={r ? 'none' : C.line} />
        })}
        <line x1={px(centre.hb)} x2={px(centre.hb)} y1={10} y2={290} stroke={C.mute} strokeDasharray="3 4" strokeWidth={1} />
        <line y1={py(centre.ivb)} y2={py(centre.ivb)} x1={10} x2={290} stroke={C.mute} strokeDasharray="3 4" strokeWidth={1} />
        {[...rank.entries()].map(([key, r]) => {
          const [hb, ivb] = key.split('|').map(Number)
          return <text key={key} x={px(hb)} y={py(ivb) + 4} textAnchor="middle" fontSize={11} fontWeight={800} fill={r.up ? C.ink : C.card}>{r.up ? r.i + 1 : String.fromCharCode(65 + r.i)}</text>
        })}
      </svg>
      <figcaption className="st-cap">↑ more ride · → more arm-side run · dashed lines: the league’s average {lc} · squares are 2 in, each pooling league pitches within ±1 in of its centre</figcaption>
    </figure>
  )
}

function ShapeList({ cells, s, base, half, labelOf, toShape, toPitcher, mark, holders, openFirst }: { cells: ShapeCell[]; s: StatSpec; base: number; half: number; labelOf: (i: number) => string; toShape: (hb: number, ivb: number) => string; toPitcher: (id: number) => string; mark: 'up' | 'down'; holders: Map<string, Holders>; openFirst?: boolean }) {
  return (
    <div className="st-list">
      {cells.map((c, i) => {
        const h = holders.get(`${c.hb}|${c.ivb}`)
        const shown = h?.ranked.slice(0, HOLD_SHOW) ?? []
        return (
          <details key={`${c.hb}|${c.ivb}`} className="st-shape" open={openFirst && i === 0}>
            <summary className={`st-row${c.thin ? ' thin' : ''}`}>
              <span className={`st-badge ${mark}`}>{labelOf(i)}</span>
              <span className="st-name"><b>{c.ivb} / {c.hb >= 0 ? '+' : '−'}{Math.abs(c.hb)} in</b><small>{n0(c.n)} {s.nLabel} · {h?.all ?? 0} {h?.all === 1 ? 'pitcher throws' : 'pitchers throw'} it{c.thin ? ' · small sample' : ''}</small></span>
              <DivBar v={c.reg} base={base} half={half} thin={c.thin} better={dirOf(s, c.reg - base) >= 0} />
              <span className="st-num"><b>{fmtStat(s, c.rate)}</b><small>R {c.R.toFixed(2)}</small></span>
              <span className="st-chev" aria-hidden>▾</span>
            </summary>
            <div className="st-hold">
              {shown.length === 0 ? <p className="psd-note">{h?.all ? `${h.all} ${h.all === 1 ? 'pitcher throws' : 'pitchers throw'} this shape, but none has enough ${s.nLabel} to rank yet.` : 'No pitcher on the board throws this shape often enough to list. It comes from single pitches, not from a pitcher’s average.'}</p> : (
                <>
                  <p className="st-holdcap">Who throws it, best result first (his own {s.label.toLowerCase()} this season): the shape is inside his usual range around his average</p>
                  {shown.map(({ g, mix }, j) => (
                    <RowLink key={g.row.pitcherId} href={toPitcher(g.row.pitcherId)} thin={g.thin}
                      label={`${g.row.name}: ${fmtStat(s, g.own)} on ${n0(g.n)} ${s.nLabel}, weighted ${fmtStat(s, mix)}. Open his story`}>
                      <span className="st-rank">{j + 1}</span>
                      <Face id={g.row.pitcherId} name={g.row.name} team={g.row.teamAbbr} sub={`${n0(g.n)} ${s.nLabel}${g.thin ? ' · small sample' : ''}`} />
                      <span className="st-num"><b style={{ color: g.thin ? C.body : dirOf(s, g.own - c.rate) >= 0 ? C.goodText : C.badText }}>{fmtStat(s, g.own)}</b><small>weighted {fmtStat(s, mix)} · R {g.R.toFixed(2)}</small></span>
                    </RowLink>
                  ))}
                  {h && h.ranked.length > shown.length && <p className="psd-note">+{h.ranked.length - shown.length} more with this shape.</p>}
                </>
              )}
              {h && h.unranked > 0 && shown.length > 0 && <p className="psd-note">{h.unranked} more {h.unranked === 1 ? 'pitcher throws' : 'pitchers throw'} it with too few {s.nLabel} to rank.</p>}
              <Link className="st-open" href={toShape(c.hb, c.ivb)}>Open this shape on the dashboard →</Link>
            </div>
          </details>
        )
      })}
    </div>
  )
}

function GapList({ rows, s, dom, toPitcher }: { rows: PitcherGap[]; s: StatSpec; dom: [number, number]; toPitcher: (id: number) => string }) {
  return (
    <div className="st-list">
      <div className="st-row head" aria-hidden><span /><span>Pitcher</span><DumbAxis dom={dom} fmt={v => fmtStat(s, v)} /><span className="st-num">R × gap</span></div>
      {rows.map(g => (
        <RowLink key={g.row.pitcherId} href={toPitcher(g.row.pitcherId)} thin={g.thin}
          label={`${g.row.name}: ${fmtStat(s, g.own)} against ${fmtStat(s, g.shape)} for league pitches of his shape; gap ${fmtGap(s, g.gap)}, weighted ${fmtGap(s, g.reg)} (n ${g.n}, R ${g.R.toFixed(2)}). Open his story`}>
          <span />
          <Face id={g.row.pitcherId} name={g.row.name} team={g.row.teamAbbr} sub={`${n0(g.n)} ${s.nLabel}${g.thin ? ' · small sample' : ''}`} />
          <Dumb own={g.own} shape={g.shape} dom={dom} better={g.gap >= 0} thin={g.thin} />
          <span className="st-num"><b style={{ color: g.thin ? C.body : g.reg >= 0 ? C.goodText : C.badText }}>{fmtGap(s, g.reg)}</b><small>raw {fmtGap(s, g.gap)} · R {g.R.toFixed(2)}</small></span>
        </RowLink>
      ))}
    </div>
  )
}

function BandList({ bands, toShape, unit }: { bands: BandBest[]; toShape: (hb: number, ivb: number) => string; unit: string }) {
  const half = Math.max(0.02, ...bands.map(b => (b.best && b.bandRate != null ? Math.abs(b.best.reg - b.bandRate) : 0)))
  const whiff = STATS.whiff
  return (
    <div className="st-list">
      {bands.map(b => b.best && b.bandRate != null ? (
        <RowLink key={b.lo} href={toShape(b.best.hb, b.best.ivb)} thin={b.best.thin}
          label={`${unit} ${b.label}: the most whiffs came at ${shapeName(b.best.hb, b.best.ivb)}, ${fmtStat(whiff, b.best.rate)} on ${n0(b.best.n)} swings, against ${fmtStat(whiff, b.bandRate)} for the band`}>
          <span className="st-band">{b.label}</span>
          <span className="st-name"><b>{b.best.ivb} / {b.best.hb >= 0 ? '+' : '−'}{Math.abs(b.best.hb)} in</b><small>{n0(b.best.n)} swings · band {fmtStat(whiff, b.bandRate)}{b.best.thin ? ' · small sample' : ''}</small></span>
          <DivBar v={b.best.reg} base={b.bandRate} half={half} thin={b.best.thin} />
          <span className="st-num"><b>{fmtStat(whiff, b.best.rate)}</b><small>R {b.best.R.toFixed(2)}</small></span>
        </RowLink>
      ) : (
        <div key={b.lo} className="st-row thin"><span className="st-band">{b.label}</span><span className="st-name"><small>No 2 in shape in this band has 40 swings yet. Nothing is estimated in its place.</small></span><span /><span /></div>
      ))}
    </div>
  )
}

const MEASURE_TABS: [Measure, string][] = [['whiff', 'Whiffs'], ['runs', 'Runs saved'], ['avg', 'AVG'], ['slg', 'SLG'], ['woba', 'wOBA'], ['xwoba', 'xwOBA']]

export default function LeadersView({ board, grid, gridLeague, centre, bins, measure, name, handText, leagueSpan, toPitcher, toShape, toMeasure, title }: Props) {
  const lc = name.toLowerCase()
  const s = STATS[measure]
  if (!board || !grid || !gridLeague) return <div className="psd-screen psd-in">{title}<Empty>No league data for {handText}’ {lc}s yet. Nothing is estimated in its place.</Empty></div>

  // ---- 1. shapes ----
  const cells = shapeCells(grid, gridLeague, s, centre)
  const gaps = pitcherGaps(board, s)
  const holders = holdersByCell(board, gaps, s, cells)
  const thrown = cells.filter(c => (holders.get(`${c.hb}|${c.ivb}`)?.all ?? 0) >= MIN_HOLDERS)
  const byReg = [...thrown].sort((a, b) => dirOf(s, b.reg) - dirOf(s, a.reg))
  const top = byReg.slice(0, SHAPES)
  const bottom = byReg.slice(Math.max(top.length, byReg.length - SHAPES)).reverse()
  const leagueFig = s.key === 'runs' ? null : s.read(gridLeague, gridLeague)
  const base = leagueFig ?? 0
  const half = Math.max(s.unit === 'pct' ? 0.02 : s.unit === 'runs' ? 0.2 : 0.01, ...[...top, ...bottom].map(c => Math.abs(c.reg - base)))
  const { best: most, worst: fewest } = ends(s)
  const leagueN = s.n(gridLeague)
  const shapeEv: Evidence = {
    formula: `Each 2 in square pools league ${lc}s within ±1 in of its centre (${leagueSpan}). Regressed figure = R × square + (1 − R) × ${s.key === 'runs' ? '0 runs saved' : `the league ${s.short}`}, with R = n / (n + M). Squares are ranked on the regressed figure, among the ${thrown.length} of ${cells.length} that at least ${MIN_HOLDERS} pitchers throw (a shape seen only on single pitches has no one to name).`,
    constants: [
      ['M', `${n0(s.M)} ${s.nLabel} — a working number, still to be set`],
      ['Gate', s.key === 'whiff' ? 'a square needs 40 swings to have a figure' : s.key === 'runs' ? 'a square needs 300 pitches to have a figure' : 'a square needs 100 at-bats / PA to have a figure'],
      ['League', s.key === 'runs' ? `runs allowed per 100: ${gridLeague.runs100?.toFixed(2) ?? '—'} on ${n0(leagueN)} pitches (0 runs saved)` : `${s.label} ${fmtStat(s, leagueFig)} on ${n0(leagueN)} ${s.nLabel}`],
      ['Who throws it', `a pitcher is listed on a square when its centre is inside his usual range (one standard deviation, at least 1 in) around his average ride and run; ranked on R × his own figure + (1 − R) × the figure for league pitches of his average shape`],
      ['Order', s.higherBetter ? 'higher is better for the pitcher' : 'lower is better for the pitcher, so the list runs from lowest'],
    ],
    steps: top[0] ? [`Top square, ${shapeName(top[0].hb, top[0].ivb)}: ${fmtStat(s, top[0].rate)} on n = ${n0(top[0].n)}; R = ${n0(top[0].n)} / (${n0(top[0].n)} + ${n0(s.M)}) = ${top[0].R.toFixed(3)}; regressed ${fmtStat(s, top[0].reg)}.`, `${cells.length} squares have a figure.`] : [],
    baseline: s.key === 'runs' ? `the league’s runs allowed per 100 ${lc}s (${leagueSpan}); positive = fewer runs than the league` : `every league ${lc} thrown by ${handText} (${leagueSpan})`,
    sources: [SOURCES.results],
    table: { head: ['Rank', 'Ride / run (in)', s.nLabel, s.short, 'R', 'Regressed'], rows: [...top.map((c, i) => [String(i + 1), `${c.ivb} / ${c.hb}`, n0(c.n), fmtStat(s, c.rate), c.R.toFixed(3), fmtStat(s, c.reg)]), ...bottom.map((c, i) => [String.fromCharCode(65 + i), `${c.ivb} / ${c.hb}`, n0(c.n), fmtStat(s, c.rate), c.R.toFixed(3), fmtStat(s, c.reg)])], thin: [...top, ...bottom].map(c => c.thin) },
  }

  // ---- 2. pitchers against their shape ----
  const at = aheadTrailing(gaps, s, LIST)
  const listed = [...at.ahead, ...at.trailing]
  const dom = domainOf(listed.flatMap(g => [g.own, g.shape]), s.unit === 'pct' ? 0.05 : 0.5, s.unit === 'pct' ? 0 : undefined)
  const gapSentence = `${at.aheadCount} of ${at.total} ${handText} ran ahead of their shape by ${levelText(s)} or more after the sample weighting, and ${at.trailingCount} trailed it by as much.`
  const gapEv = (rows: PitcherGap[], which: string): Evidence => ({
    formula: `Gap = his ${s.label.toLowerCase()} (${board.season}) − the figure for league ${lc}s within ±1 in of his average ride and run (${leagueSpan}). R = n / (n + M), n = his ${s.nLabel}. Lists are ranked on R × gap, so a small sample cannot top them.`,
    constants: [['M', `${n0(s.M)} ${s.nLabel} — a working number, still to be set${s.key === 'whiff' ? ' (GAP_M in dashData.ts)' : ''}`], ['Counted as ahead / trailing', `R × gap of ${levelText(s)} or more either way`], ['Greyed', 'R under 0.5: his sample is still smaller than M']],
    steps: rows[0] ? [`${which}: ${rows[0].row.name} ${fmtStat(s, rows[0].own)} − ${fmtStat(s, rows[0].shape)} = ${fmtGap(s, rows[0].gap)}; n = ${n0(rows[0].n)}, R = ${rows[0].R.toFixed(3)}; R × gap = ${fmtGap(s, rows[0].reg)}.`, gapSentence] : [gapSentence],
    baseline: `league ${lc}s from ${handText} within ±1 in of each pitcher’s own average shape (any speed, any arm angle)`,
    sources: [SOURCES.results, SOURCES.own],
    table: { head: ['Pitcher', `His ${s.short}`, `Shape ${s.short}`, 'Gap', `n (${s.nLabel})`, 'R', 'R × gap'], rows: rows.map(g => [g.row.name, fmtStat(s, g.own), fmtStat(s, g.shape), fmtGap(s, g.gap), n0(g.n), g.R.toFixed(3), fmtGap(s, g.reg)]), thin: rows.map(g => g.thin) },
  })

  // ---- 3. bands ----
  const slots = slotBest(bins), velos = veloBest(bins)
  const bandEv = (bands: BandBest[], unit: string): Evidence => ({
    formula: `Inside each ${unit} band, league ${lc}s are grouped into 2 in ride × 2 in run bins. Each bin’s whiffs per swing is regressed toward the band’s own rate: R × bin + (1 − R) × band, R = n / (n + M). The bin with the highest regressed rate is shown.`,
    constants: [['M', `${n0(STATS.whiff.M)} swings — a working number, still to be set (GAP_M)`], ['Gate', 'a bin needs 40 swings; a band needs 1% of the pitches']],
    steps: [],
    baseline: `the band’s own whiffs per swing over every shape`,
    sources: [SOURCES.bins],
    table: { head: [unit, 'Best ride / run (in)', 'Swings', 'Whiffs', 'R', 'Regressed', 'Band'], rows: bands.map(b => [b.label, b.best ? `${b.best.ivb} / ${b.best.hb}` : '—', b.best ? n0(b.best.n) : '—', b.best ? fmtStat(STATS.whiff, b.best.rate) : '—', b.best ? b.best.R.toFixed(3) : '—', b.best ? fmtStat(STATS.whiff, b.best.reg) : '—', fmtStat(STATS.whiff, b.bandRate)]), thin: bands.map(b => !b.best || b.best.thin) },
  })

  return (
    <div className="psd-screen psd-in">
      <style>{STORY_CSS}</style>
      {title}
      <nav className="psd-seg st-measures" aria-label="Result to rank on">
        {MEASURE_TABS.map(([m, label]) => <Link key={m} href={toMeasure(m)} aria-current={m === measure ? 'true' : undefined}>{label}</Link>)}
      </nav>
      <section className="psd-card st-question">
        <div className="psd-strip st-kpis">
          <div><strong>{s.key === 'runs' ? '0.00' : fmtStat(s, leagueFig)}</strong><span>{s.key === 'runs' ? `League baseline, runs saved per 100 · ${n0(leagueN)} pitches` : `League ${s.key === 'whiff' ? s.label.toLowerCase() : s.label} · ${n0(leagueN)} ${s.nLabel}`}</span></div>
          <div><strong>{n0(at.total)}</strong><span>Pitchers compared · {board.season}</span></div>
          <div><strong style={{ color: C.goodText }}>{at.aheadCount}</strong><span>Results ran ahead of their shape</span></div>
          <div><strong style={{ color: C.badText }}>{at.trailingCount}</strong><span>Results trailed their shape</span></div>
        </div>
      </section>

      <span id="shapes" />
      {cells.length === 0 ? <Empty>No 2 in square has enough league pitches for a figure yet. Nothing is estimated in its place.</Empty> : (
        <div className="psd-grid">
          <section className="psd-card st-stick">
            <div className="psd-ch"><b>Where they are</b><span>{cells.length} squares with a figure</span></div>
            <ShapeLocator cells={cells} top={top} bottom={bottom} centre={centre} lc={lc} />
            <div className="psd-legend"><span><i style={{ background: C.orange }} />{most} (1–{top.length})</span><span><i style={{ background: C.blue }} />{fewest} (A–{String.fromCharCode(64 + bottom.length)})</span><span><i style={{ background: C.sand, border: `1px solid ${C.line}` }} />other squares</span></div>
          </section>
          <section className="psd-card">
            <div className="psd-ch"><b>Shapes that lead, and who has them</b><span>{s.key === 'runs' ? 'bar: runs saved against the league (0)' : `bar: against the league ${fmtStat(s, base)}`}</span></div>
            <h3 className="st-h3">{most[0].toUpperCase() + most.slice(1)}</h3>
            <ShapeList cells={top} s={s} base={base} half={half} labelOf={i => String(i + 1)} toShape={toShape} toPitcher={toPitcher} mark="up" holders={holders} openFirst />
            <h3 className="st-h3">{fewest[0].toUpperCase() + fewest.slice(1)}</h3>
            <ShapeList cells={bottom} s={s} base={base} half={half} labelOf={i => String.fromCharCode(65 + i)} toShape={toShape} toPitcher={toPitcher} mark="down" holders={holders} />
            <p className="psd-note">Bars show the regressed figure; the number is the square’s own. Shapes thrown by at least {MIN_HOLDERS} pitchers. Open a row for the pitchers. Greyed: small sample.</p>
            <ShowMath ev={shapeEv} />
          </section>
        </div>
      )}

      <span id="pitchers" />
      {gaps.length === 0 ? <Empty>No pitcher has enough {s.nLabel} on this pitch to set against his shape yet. Nothing is estimated in its place.</Empty> : (
        <div className="psd-grid st-fill">
          <section className="psd-card">
            <div className="psd-ch"><b>Results ran ahead of their shape</b><span>top {at.ahead.length} on R × gap</span></div>
            {at.ahead.length ? <GapList rows={at.ahead} s={s} dom={dom} toPitcher={toPitcher} /> : <p className="psd-note">No pitcher’s results ran ahead of his shape after the weighting.</p>}
            <ShowMath ev={gapEv(at.ahead, 'Top of the list')} />
          </section>
          <section className="psd-card">
            <div className="psd-ch"><b>Results trailed their shape</b><span>top {at.trailing.length} on R × gap</span></div>
            {at.trailing.length ? <GapList rows={at.trailing} s={s} dom={dom} toPitcher={toPitcher} /> : <p className="psd-note">No pitcher’s results trailed his shape after the weighting.</p>}
            <ShowMath ev={gapEv(at.trailing, 'Top of the list')} />
          </section>
          <div className="psd-legend psd-span2"><span><i style={{ background: C.card, border: `2px solid ${C.stone}` }} />league {lc}s of his shape ({leagueSpan})</span><span><i style={{ background: C.orange }} />his {board.season}, better for him</span><span><i style={{ background: C.blue }} />his {board.season}, worse</span><span><i style={{ background: C.faint }} />small sample (R under 0.5)</span><span>Tap a pitcher for his story. Command, sequencing, deception or chance can open a gap; shape alone does not explain it.</span></div>
        </div>
      )}

      <span id="bands" />
      {measure !== 'whiff' && <p className="psd-note">Arm angle and speed use whiffs per swing.</p>}
      <div className="psd-grid st-fill">
        <section className="psd-card">
          <div className="psd-ch"><b>By arm angle</b><span>0° sidearm, 90° over the top</span></div>
          {slots.length ? <BandList bands={slots} toShape={toShape} unit="Arm angle" /> : <p className="psd-note">No arm-angle bands with enough swings yet. Nothing is estimated in its place.</p>}
          <ShowMath ev={bandEv(slots, 'Arm angle')} />
        </section>
        <section className="psd-card">
          <div className="psd-ch"><b>By speed</b><span>2 mph bands</span></div>
          {velos.length ? <BandList bands={velos} toShape={toShape} unit="Speed" /> : <p className="psd-note">No speed bands with enough swings yet. Nothing is estimated in its place.</p>}
          <ShowMath ev={bandEv(velos, 'Speed')} />
        </section>
      </div>
    </div>
  )
}
