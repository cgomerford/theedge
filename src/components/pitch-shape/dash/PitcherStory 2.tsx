// src/components/pitch-shape/dash/PitcherStory.tsx
//
// Pitch Shape Lab dashboard (v4): one pitcher's story inside the dashboard frame (George, 2026-12-09: "the pitcher's story once you select a pitcher should then be in the dashboard").
// The PitcherHero banner stays above it (in PitchShapeDashboard). Sections, in scout vocabulary, each answering one question with a visual first and the numbers second:
//   The question · The story so far (his shape on the league map, and among pitchers at his arm angle) · How he wins / Where he's vulnerable (his results against his shape's,
//   four measures, each with R and a regressed gap) · What changed (month by month) · Who else throws this shape · Situational (the dashboard's speed / slot / contact / location charts).
// Async server component: the only read is his monthly rows (getPitchViewMonths, an existing reader of pitch_shape_monthly). Everything else is data the dashboard already holds.
// Describes what happened; nothing here looks forward.
import Link from 'next/link'
import { C } from '@/components/team/ui'
import type { Board, BoardRow } from '@/lib/pitch-shape/results'
import type { RGrid } from '@/lib/pitch-shape/results-math'
import { getPitchViewMonths } from '@/lib/pitch-shape/data'
import { ordinal } from '@/lib/ordinal'
import { n0, nearRows } from './dashData'
import {
  MONTHS, MONTH_MIN_SWINGS, SLOT_WITHIN, SOURCES, STATS, fmtGap, fmtStat, gapOf, monthPoints, pitcherGaps, placeOf, slotMates,
  type Evidence, type PitcherGap, type StatKey, type StatSpec,
} from './leadersData'
import { STORY_CSS } from './dashCss'
import type { Measure } from './mapData'
import { Dumb, Face, MonthLine, ShowMath, StoryHead, Strip, domainOf } from './storyKit'

type Props = {
  pick: BoardRow; board: Board; grid: RGrid | null; type: string; measure: Measure
  name: string; handText: string; leagueSpan: string
  /** the dashboard's own map card, shapes-around card and shape charts, passed in as they are */
  map: React.ReactNode; compass: React.ReactNode; charts: React.ReactNode
  toPitcher: (id: number) => string
}

const verdictOf = (g: PitcherGap | null, s: StatSpec) => (g == null ? null : g.reg >= s.level ? 'ahead' : g.reg <= -s.level ? 'trailing' : 'level')
const VERDICT = { ahead: 'Results ran ahead of his shape', trailing: 'Results trailed his shape', level: 'Results in line with his shape' } as const
const levelText = (s: StatSpec) => (s.unit === 'pct' ? `${(100 * s.level).toFixed(1)} pts` : s.unit === 'runs' ? `${s.level.toFixed(2)} runs per 100` : s.level.toFixed(3).replace(/^0/, ''))
const signed = (v: number, d = 1, unit = '') => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}${unit}`
/** his own figure minus the shape's, in the measure's raw direction (a lower wOBA reads as a negative number) */
const rawGap = (s: StatSpec, g: PitcherGap) => fmtGap(s, s.higherBetter ? g.gap : -g.gap)

/** the board's range for one measure, so each dumbbell track runs over what pitchers actually did */
function domFor(board: Board, s: StatSpec, his: number[] = []): [number, number] {
  const vals = board.rows.flatMap(r => [s.read(r.own, board.league), s.read(r.shape, board.league)]).filter((v): v is number => v != null).sort((a, b) => a - b)
  if (!vals.length) return [0, 1]
  const q = (p: number) => vals[Math.min(vals.length - 1, Math.max(0, Math.round(p * (vals.length - 1))))]
  return domainOf([q(0.02), q(0.98), ...his], s.unit === 'pct' ? 0.05 : s.unit === 'runs' ? 0.5 : 0.05, s.unit === 'pct' ? 0 : undefined)
}

export default async function PitcherStory({ pick, board, grid, type, measure, name, handText, leagueSpan, map, compass, charts, toPitcher }: Props) {
  const lc = name.toLowerCase()
  const season = board.season
  const s = STATS[measure]

  // ---- The question ----
  const g = gapOf(pick, s, board.league)
  const verdict = verdictOf(g, s)
  const all = pitcherGaps(board, s).sort((a, b) => a.reg - b.reg)   // most trailing first
  const trailRank = g && g.reg < 0 ? all.findIndex(x => x.row.pitcherId === pick.pitcherId) + 1 : null
  const aheadRank = g && g.reg > 0 ? [...all].reverse().findIndex(x => x.row.pitcherId === pick.pitcherId) + 1 : null
  const dom = domFor(board, s, g ? [g.own, g.shape] : [])
  const answer = g ? `His ${lc}: ${fmtStat(s, g.own)} ${s.short} on ${n0(g.n)} ${s.nLabel} (${season}). League ${lc}s within ±1 in of his shape: ${fmtStat(s, g.shape)} on ${n0(g.shapeN)} ${s.nLabel} (${leagueSpan}). Gap ${fmtGap(s, g.gap)}; weighted by his sample (R = ${g.R.toFixed(2)}) it is ${fmtGap(s, g.reg)}.` : null
  const rankLine = g ? (trailRank ? `On that weighted gap his results trailed his shape by ${trailRank === 1 ? 'the largest margin' : `the ${ordinal(trailRank)} largest margin`} of ${all.length} ${handText}.` : aheadRank ? `On that weighted gap his results ran ahead of his shape by ${aheadRank === 1 ? 'the largest margin' : `the ${ordinal(aheadRank)} largest margin`} of ${all.length} ${handText}.` : null) : null
  const qEv: Evidence | null = g ? {
    formula: `Gap = his ${s.label.toLowerCase()} − league ${lc}s within ±1 in of his average ride (${pick.ivb.toFixed(1)} in) and run (${pick.hb.toFixed(1)} in). R = n / (n + M); weighted gap = R × gap.`,
    constants: [['M', `${n0(s.M)} ${s.nLabel} — a working number, still to be set${s.key === 'whiff' ? ' (GAP_M)' : ''}`], ['Ahead / trailing', `weighted gap of ${levelText(s)} or more either way; inside that, in line`]],
    steps: [`Gap = ${fmtStat(s, g.own)} − ${fmtStat(s, g.shape)} = ${fmtGap(s, g.gap)} (positive = better for the pitcher).`, `R = ${n0(g.n)} / (${n0(g.n)} + ${n0(s.M)}) = ${g.R.toFixed(3)}.`, `Weighted gap = ${g.R.toFixed(3)} × ${fmtGap(s, g.gap)} = ${fmtGap(s, g.reg)}.`, ...(rankLine ? [rankLine] : [])],
    baseline: `league ${lc}s from ${handText}, any speed and arm angle, ${leagueSpan}`,
    sources: [SOURCES.results, SOURCES.own],
  } : null

  // ---- The story so far: his shape among pitchers at his arm angle ----
  const mates = slotMates(board, pick)
  const group = mates.bySlot ? `${mates.rows.length} ${handText} within ±${SLOT_WITHIN}° of his ${Math.round(pick.slot as number)}° arm angle` : `all ${mates.rows.length} ${handText} on the board (his arm angle is not on record)`
  const velos = mates.rows.map(r => r.velo).filter((v): v is number => v != null)
  const slotsAll = board.rows.map(r => r.slot).filter((v): v is number => v != null)
  const scat = (r: BoardRow) => (r.sdHb == null || r.sdIvb == null ? null : Math.hypot(r.sdHb, r.sdIvb))
  const scats = mates.rows.map(scat).filter((v): v is number => v != null)
  const myScat = scat(pick)
  const strips = [
    { k: 'Ride', vals: mates.rows.map(r => r.ivb), mine: pick.ivb as number | null, f: (v: number) => `${v.toFixed(1)} in`, place: placeOf(mates.rows.map(r => r.ivb), pick.ivb), of: mates.rows.length, word: 'most ride' },
    { k: 'Arm-side run', vals: mates.rows.map(r => r.hb), mine: pick.hb as number | null, f: (v: number) => `${v.toFixed(1)} in`, place: placeOf(mates.rows.map(r => r.hb), pick.hb), of: mates.rows.length, word: 'most arm-side run' },
    { k: 'Velocity', vals: velos, mine: pick.velo, f: (v: number) => `${v.toFixed(1)} mph`, place: placeOf(velos, pick.velo), of: velos.length, word: 'fastest' },
    { k: 'Arm angle (every pitcher)', vals: slotsAll, mine: pick.slot, f: (v: number) => `${Math.round(v)}°`, place: placeOf(slotsAll, pick.slot), of: slotsAll.length, word: 'highest' },
  ]
  const tightPlace = myScat == null ? null : scats.filter(v => v < myScat).length + 1
  const shapeEv: Evidence = {
    formula: `Group = ${group}, on the ${lc} board for ${handText} (${season}, 100+ ${lc}s each). Place = 1 + the number of pitchers in the group above him.`,
    constants: [['Arm-angle window', `±${SLOT_WITHIN}°`], ['Pitch-to-pitch scatter', 'the root of (ride SD² + run SD²), one standard deviation of his own pitches']],
    steps: strips.map(x => `${x.k}: ${x.mine == null ? 'not on record' : `${x.f(x.mine)}, ${x.place ? ordinal(x.place) : '—'} ${x.word} of ${x.of}`}.`).concat(myScat == null ? [] : [`Scatter: ±${pick.sdIvb?.toFixed(1)} in ride, ±${pick.sdHb?.toFixed(1)} in run; ${ordinal(tightPlace as number)} tightest of ${scats.length}.`]),
    baseline: 'pitchers at his arm angle; for arm angle itself, every pitcher on the board',
    sources: [SOURCES.own],
  }

  // ---- How he wins / Where he's vulnerable ----
  const keys: StatKey[] = ['whiff', 'xwoba', 'woba', 'avg', 'slg', 'runs']
  const rows = keys.map(k => { const sp = STATS[k]; const gg = gapOf(pick, sp, board.league); return { sp, g: gg, v: verdictOf(gg, sp), dom: domFor(board, sp, gg ? [gg.own, gg.shape] : []) } })
  const wins = rows.filter(r => r.v === 'ahead'), weak = rows.filter(r => r.v === 'trailing'), level = rows.filter(r => r.v === 'level'), none = rows.filter(r => r.g == null)
  const resEv: Evidence = {
    formula: `For each measure: gap = his figure (${season}) − league ${lc}s within ±1 in of his shape (${leagueSpan}), turned so positive is better for the pitcher. R = n / (n + M); weighted gap = R × gap. How he wins: weighted gap at or above the threshold; where he’s vulnerable: at or below minus the threshold.`,
    constants: keys.map(k => [`M, ${STATS[k].label}`, `${n0(STATS[k].M)} ${STATS[k].nLabel} (working number) · threshold ${levelText(STATS[k])}`] as [string, string]),
    steps: [],
    baseline: `league ${lc}s from ${handText} within ±1 in of his average shape, any speed and arm angle`,
    sources: [SOURCES.results, SOURCES.own],
    table: { head: ['Measure', 'His', 'His shape', 'Gap', 'n', 'R', 'Weighted (+ = better)'], rows: rows.map(r => [r.sp.label, r.g ? fmtStat(r.sp, r.g.own) : '—', r.g ? fmtStat(r.sp, r.g.shape) : '—', r.g ? rawGap(r.sp, r.g) : '—', r.g ? `${n0(r.g.n)} ${r.sp.nLabel}` : 'under the gate', r.g ? r.g.R.toFixed(3) : '—', r.g ? fmtGap(r.sp, r.g.reg) : '—']), thin: rows.map(r => !r.g || r.g.thin) },
  }
  const MeasureRow = ({ r }: { r: (typeof rows)[number] }) => r.g ? (
    <div className={`st-mrow${r.g.thin ? ' thin' : ''}`}>
      <div className="st-mtop"><span>{r.sp.label}</span><b style={{ color: r.g.thin ? C.body : r.g.reg >= 0 ? C.goodText : C.badText }}>{r.g.reg >= 0 ? 'better by ' : 'worse by '}{fmtGap(r.sp, Math.abs(r.g.reg)).slice(1)}</b></div>
      <Dumb own={r.g.own} shape={r.g.shape} dom={r.dom} better={r.g.gap >= 0} thin={r.g.thin} />
      <small>his {fmtStat(r.sp, r.g.own)} · his shape {fmtStat(r.sp, r.g.shape)} · gap {rawGap(r.sp, r.g)} · n {n0(r.g.n)} {r.sp.nLabel}, M {n0(r.sp.M)}, R {r.g.R.toFixed(2)}{r.g.thin ? ' · small sample' : ''}</small>
    </div>
  ) : null

  // ---- What changed ----
  const monthsAll = await getPitchViewMonths(pick.pitcherId, season)   // existing reader; {} on error (logged there)
  const pts = monthPoints(monthsAll[type], grid)
  const first = pts[0], last = pts[pts.length - 1]
  const changeLine = pts.length >= 2 ? `${MONTHS[first.month]} to ${MONTHS[last.month]}: ride ${first.ivb.toFixed(1)} → ${last.ivb.toFixed(1)} in (${signed(last.ivb - first.ivb)}), arm-side run ${first.hb.toFixed(1)} → ${last.hb.toFixed(1)} in (${signed(last.hb - first.hb)}), speed ${first.speed.toFixed(1)} → ${last.speed.toFixed(1)} mph (${signed(last.speed - first.speed)}).` : null
  const monthEv: Evidence = {
    formula: `Each month: his average ride, run and speed on the ${lc}, his whiffs per swing (from ${MONTH_MIN_SWINGS} swings), and what league ${lc}s within ±1 in of THAT month’s average shape produced (${leagueSpan}), so the baseline moves when his shape moves.`,
    constants: [['Month minimum', `${MONTH_MIN_SWINGS} swings for a whiff figure`], ['Reading it', 'one month is a small sample: these lines describe each month and are not a form signal (CLAUDE.md §10.4)']],
    steps: changeLine ? [changeLine] : [],
    baseline: 'his first month on record this season, and league pitches at each month’s shape',
    sources: [SOURCES.monthly, SOURCES.results],
    table: { head: ['Month', 'Pitches', 'Ride', 'Run', 'mph', 'Swings', 'His whiffs', 'Shape whiffs'], rows: pts.map(p => [MONTHS[p.month], n0(p.n), p.ivb.toFixed(1), p.hb.toFixed(1), p.speed.toFixed(1), p.swings == null ? '—' : n0(p.swings), p.rate == null ? '—' : fmtStat(STATS.whiff, p.rate), p.shapeRate == null ? '—' : fmtStat(STATS.whiff, p.shapeRate)]), thin: pts.map(p => p.rate == null) },
  }

  // ---- Who else throws this shape ----
  const near = nearRows(board, pick.hb, pick.ivb).filter(r => r.pitcherId !== pick.pitcherId).slice(0, 8)
  const nearAll = nearRows(board, pick.hb, pick.ivb).length - 1
  const sW = STATS.whiff
  const nearEv: Evidence = {
    formula: `Pitchers on the ${lc} board for ${handText} (${season}) whose average ride and run are within 1.5 in of his; closest first. Whiff gap as in the question above (M = ${n0(sW.M)} swings, working number).`,
    constants: [['Distance', 'straight-line inches on the ride / run plane']],
    steps: [`${nearAll} other pitchers are within 1.5 in; the ${near.length} closest are shown.`],
    baseline: `him: ${pick.velo?.toFixed(1) ?? '—'} mph, ${pick.slot == null ? '—' : `${Math.round(pick.slot)}°`} arm angle`,
    sources: [SOURCES.own, SOURCES.results],
    table: { head: ['Pitcher', 'Distance', 'mph', 'Arm angle', 'His whiffs', 'Shape whiffs', 'Swings', 'R', 'Weighted gap'], rows: near.map(r => { const gg = gapOf(r, sW, board.league); return [r.name, `${r.d.toFixed(1)} in`, r.velo?.toFixed(1) ?? '—', r.slot == null ? '—' : `${Math.round(r.slot)}°`, fmtStat(sW, r.own.whiff), fmtStat(sW, r.shape.whiff), n0(r.own.n.swings), gg ? gg.R.toFixed(3) : '—', gg ? fmtGap(sW, gg.reg) : '—'] }), thin: near.map(r => { const gg = gapOf(r, sW, board.league); return !gg || gg.thin }) },
  }

  return (
    <>
      <style>{STORY_CSS}</style>
      {/* The question */}
      <section className="psd-card st-question">
        <span className="st-kick">The question</span>
        <p className="st-big">Did his {lc} produce the {s.key === 'whiff' || s.key === 'runs' ? s.label.toLowerCase() : s.label} that league {lc}s of the same shape produced?</p>
        {g && verdict && qEv ? (
          <>
            <div className="st-verdict">
              <b style={{ color: g.thin ? C.body : verdict === 'ahead' ? C.goodText : verdict === 'trailing' ? C.badText : C.ink }}>{VERDICT[verdict]}</b>
              <span>{g.thin ? 'small sample: R under 0.5' : `weighted gap ${fmtGap(s, g.reg)}`}</span>
            </div>
            <div className="st-dbwrap">
              <Dumb own={g.own} shape={g.shape} dom={dom} better={g.gap >= 0} thin={g.thin} big />
              <div className="st-dblab"><span>{fmtStat(s, dom[0])}</span><span>{fmtStat(s, dom[1])}</span></div>
            </div>
            <div className="psd-strip st-kpis">
              <div><strong>{fmtStat(s, g.own)}</strong><span>His {s.short} · {n0(g.n)} {s.nLabel}, {season}</span></div>
              <div><strong>{fmtStat(s, g.shape)}</strong><span>League, his shape · {n0(g.shapeN)} {s.nLabel}</span></div>
              <div><strong>{fmtGap(s, g.gap)}</strong><span>Gap (+ = better for him)</span></div>
              <div><strong>{g.R.toFixed(2)}</strong><span>R = n / (n + M), M = {n0(s.M)}</span></div>
            </div>
            <p className="st-lede">{answer} {rankLine}</p>
            <div className="psd-legend"><span><i style={{ background: C.card, border: `2px solid ${C.stone}` }} />league, his shape</span><span><i style={{ background: g.thin ? C.faint : g.gap >= 0 ? C.orange : C.blue }} />his {season}</span><span>track: the middle 96% of pitchers on this measure, stretched to fit his figures</span></div>
            <ShowMath ev={qEv} />
          </>
        ) : <p className="psd-note">Too few {s.nLabel} this season to set his {s.label.toLowerCase()} against his shape. Nothing is estimated in its place.</p>}
      </section>

      {/* The story so far */}
      <StoryHead kicker="The story so far" title="Where his shape is" q={`Where does his ${lc} land on the league map, and how does it compare with pitchers who throw from his arm angle?`} id="shape" />
      <div className="psd-grid">
        {map}
        <div className="psd-stack">
          <section className="psd-card">
            <div className="psd-ch"><b>Against pitchers at his arm angle</b><span>{mates.rows.length} pitchers</span></div>
            <p className="psd-q">Each grey dot is one of the {group}; the orange dot is him.</p>
            {strips.map(x => x.mine == null || !x.vals.length ? (
              <div key={x.k} className="st-stripwrap"><div className="st-mtop"><span>{x.k}</span><b>—</b></div><small>not on record</small></div>
            ) : (
              <div key={x.k} className="st-stripwrap">
                <div className="st-mtop"><span>{x.k}</span><b>{x.f(x.mine)}</b></div>
                <Strip values={x.vals} mine={x.mine} label={x.k} fmt={x.f} />
                <small>{x.place ? `${ordinal(x.place)} ${x.word} of ${x.of}` : ''}</small>
              </div>
            ))}
            {myScat != null && <p className="psd-note">Pitch to pitch his {lc} scatters ±{pick.sdIvb?.toFixed(1)} in of ride and ±{pick.sdHb?.toFixed(1)} in of run (one standard deviation): {ordinal(tightPlace as number)} tightest of {scats.length} at his arm angle.</p>}
            <ShowMath ev={shapeEv} />
          </section>
          {compass}
        </div>
      </div>

      {/* How he wins / Where he's vulnerable */}
      <StoryHead kicker="How he wins · Where he’s vulnerable" title="His results against his shape" q={`On which measures did his ${lc} produce more, or less, than league pitches of the same shape?`} id="results" />
      <div className="psd-grid">
        <section className="psd-card">
          <div className="psd-ch"><b>How he wins</b><span>ran ahead of his shape</span></div>
          {wins.length ? wins.map(r => <MeasureRow key={r.sp.key} r={r} />) : <p className="psd-note">No measure ran ahead of his shape by its threshold after the weighting.</p>}
        </section>
        <section className="psd-card">
          <div className="psd-ch"><b>Where he’s vulnerable</b><span>trailed his shape</span></div>
          {weak.length ? weak.map(r => <MeasureRow key={r.sp.key} r={r} />) : <p className="psd-note">No measure trailed his shape by its threshold after the weighting.</p>}
        </section>
        {(level.length > 0 || none.length > 0) && (
          <section className="psd-card psd-span2">
            <div className="psd-ch"><b>In line with his shape</b><span>inside the threshold, or under the sample gate</span></div>
            {level.map(r => <MeasureRow key={r.sp.key} r={r} />)}
            {none.length > 0 && <p className="psd-note">Under the sample gate this season, so not compared: {none.map(r => r.sp.label).join(', ')}. Nothing is estimated in their place.</p>}
          </section>
        )}
        <div className="psd-span2">
          <div className="psd-legend"><span><i style={{ background: C.card, border: `2px solid ${C.stone}` }} />league, his shape</span><span><i style={{ background: C.orange }} />his, better</span><span><i style={{ background: C.blue }} />his, worse</span><span>AVG, SLG, wOBA and xwOBA allowed: lower is better for the pitcher. Command, sequencing, deception or chance can open a gap; shape alone does not explain it.</span></div>
          <ShowMath ev={resEv} />
        </div>
      </div>

      {/* What changed */}
      <StoryHead kicker="What changed" title="His shape month by month" q={`Did his ${lc}’s shape or speed move during ${season}, and did his whiffs move with it?`} id="changed" />
      {pts.length < 2 ? (
        <section className="psd-card"><p className="psd-note">{pts.length === 0 ? 'No monthly rows for this pitch yet.' : 'One month on record so far, so there is nothing to compare.'} Nothing is estimated in its place.</p></section>
      ) : (
        <section className="psd-card">
          {changeLine && <p className="st-lede">{changeLine}</p>}
          <div className="st-months">
            <div><b>Ride (in)</b><MonthLine months={pts.map(p => p.month)} his={pts.map(p => p.ivb)} label="Ride" fmt={v => v.toFixed(1)} months0={MONTHS} /></div>
            <div><b>Arm-side run (in)</b><MonthLine months={pts.map(p => p.month)} his={pts.map(p => p.hb)} label="Arm-side run" fmt={v => v.toFixed(1)} months0={MONTHS} /></div>
            <div><b>Speed (mph)</b><MonthLine months={pts.map(p => p.month)} his={pts.map(p => p.speed)} label="Speed" fmt={v => v.toFixed(1)} months0={MONTHS} /></div>
            <div><b>Whiffs per swing</b><MonthLine months={pts.map(p => p.month)} his={pts.map(p => p.rate)} base={pts.map(p => p.shapeRate)} label="Whiffs per swing" fmt={v => `${(100 * v).toFixed(0)}%`} months0={MONTHS} /></div>
          </div>
          <div className="psd-legend"><span><i style={{ background: C.orange }} />his month</span><span><i className="st-dash" />league {lc}s at that month’s shape</span><span>gaps in the whiff line: under {MONTH_MIN_SWINGS} swings that month</span></div>
          <ShowMath ev={monthEv} />
        </section>
      )}

      {/* Who else throws this shape */}
      <StoryHead kicker="Matchup notes" title="Who else throws this shape" q={`Which ${handText} throw a ${lc} shaped like his, and how do their speed, arm angle and whiffs compare?`} id="who" />
      {near.length === 0 ? <section className="psd-card"><p className="psd-note">No other pitcher on the board averages within 1.5 in of his shape.</p></section> : (
        <section className="psd-card">
          <div className="st-faces">
            {near.map(r => {
              const gg = gapOf(r, sW, board.league)
              const dv = r.velo != null && pick.velo != null ? r.velo - pick.velo : null, ds = r.slot != null && pick.slot != null ? r.slot - pick.slot : null
              return (
                <Link key={r.pitcherId} href={toPitcher(r.pitcherId)} className={`st-facecard${!gg || gg.thin ? ' thin' : ''}`} aria-label={`${r.name}: open his story`}>
                  <Face id={r.pitcherId} name={r.name} team={r.teamAbbr} sub={`${r.d.toFixed(1)} in away`} size={40} />
                  <span className="st-chips">
                    <span>{r.velo?.toFixed(1) ?? '—'} mph{dv != null ? ` (${signed(dv)})` : ''}</span>
                    <span>{r.slot == null ? '—' : `${Math.round(r.slot)}°`}{ds != null ? ` (${signed(ds, 0, '°')})` : ''}</span>
                  </span>
                  <span className="st-facegap">{gg ? <><b style={{ color: gg.thin ? C.body : gg.reg >= 0 ? C.goodText : C.badText }}>{fmtGap(sW, gg.reg)}</b> whiffs vs shape · R {gg.R.toFixed(2)}</> : <small>too few swings to compare</small>}</span>
                </Link>
              )
            })}
          </div>
          <p className="psd-note">Brackets: against him (speed in mph, arm angle in degrees). Whiff gap weighted by each pitcher’s sample; greyed: R under 0.5.</p>
          <ShowMath ev={nearEv} />
        </section>
      )}

      {/* Situational */}
      <StoryHead kicker="Situational" title="His shape by speed, arm angle, contact and location" q={`At his shape, how did league ${lc}s do at each speed and arm angle, on contact, and where did they cross the plate? His own speed and slot are marked.`} id="situational" />
      {charts}
    </>
  )
}
