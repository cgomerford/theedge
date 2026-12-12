// src/components/league-landscape/charts.tsx
//
// Server-rendered SVG charts for the league landscape page. No hooks: every mark is in the HTML Google reads, and
// every chart has role="img" + an aria-label stating the finding and its sample. Each mark carries data-tip
// ("headline\nline\nline"): ChartTips (interactive.tsx) turns that into a hover / tap card with the expanded numbers.
// Baseball geometry (field, zone) is drawn by hand; the simpler charts stay hand-drawn too, so the page ships
// with no chart JavaScript at all. Colours: C tokens only (yellow only as a chart series).

import { C, SANS } from '@/components/team/ui'
import type { AbsCount, AbsPoint, MonthEnv, RaceSeries, SeasonEnv } from '@/lib/league-landscape/data'

const AXIS = { fontFamily: SANS, fontSize: 10, fill: C.mute } as const
const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthLabel = (ym: string) => MONTH[Number(ym.slice(5, 7)) - 1] ?? ym

export const SERIES = [C.orange, C.blue, C.good, C.yellow, C.bad, C.stone, C.body]

/* ------------------------------------------------------------------ Standings: actual vs run-diff record */
export type DumbbellRow = { label: string; w: number; xw: number; tip?: string }
export function WinsDumbbell({ rows, title }: { rows: DumbbellRow[]; title: string }) {
  const W = 340, rowH = 22, padL = 44, padR = 16, top = 22
  const H = top + rows.length * rowH + 8
  const lo = Math.min(...rows.flatMap((r) => [r.w, r.xw])) - 2
  const hi = Math.max(...rows.flatMap((r) => [r.w, r.xw])) + 2
  const x = (v: number) => padL + ((v - lo) / (hi - lo)) * (W - padL - padR)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title} style={{ display: 'block', maxWidth: 520 }}>
      <text x={padL} y={12} style={AXIS}>wins</text>
      {rows.map((r, i) => {
        const y = top + i * rowH + rowH / 2
        const up = r.w >= r.xw
        return (
          <g key={r.label} data-tip={r.tip ?? `${r.label}\n${r.w} wins, ${r.xw} expected\n${r.w - r.xw > 0 ? '+' : ''}${r.w - r.xw} against expected`}>
            <rect x={0} y={y - rowH / 2} width={W} height={rowH} fill="transparent" />
            <text x={padL - 8} y={y + 3.5} textAnchor="end" style={{ ...AXIS, fill: C.ink, fontWeight: 700 }}>{r.label}</text>
            <line x1={padL} x2={W - padR} y1={y} y2={y} stroke={C.line} />
            <line x1={x(r.xw)} x2={x(r.w)} y1={y} y2={y} stroke={up ? C.orange : C.blue} strokeWidth={3} strokeLinecap="round" />
            <circle cx={x(r.xw)} cy={y} r={4.5} fill={C.card} stroke={C.stone} strokeWidth={1.5} />
            <circle cx={x(r.w)} cy={y} r={4.5} fill={C.ink} />
            <text x={x(Math.max(r.w, r.xw)) + 8} y={y + 3.5} style={{ ...AXIS, fill: up ? C.orangeText : C.blueText }}>
              {r.w - r.xw > 0 ? '+' : ''}{r.w - r.xw}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/* ------------------------------------------------------------------ Standings: the race, one panel per division */
export function RacePanel({ series, title }: { series: RaceSeries[]; title: string }) {
  const W = 300, H = 150, padL = 26, padR = 34, padT = 10, padB = 18
  const dates = [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort()
  const vals = series.flatMap((s) => s.points.map((p) => p.overFive))
  const lo = Math.min(-5, ...vals), hi = Math.max(5, ...vals)
  const x = (d: string) => padL + (dates.indexOf(d) / Math.max(dates.length - 1, 1)) * (W - padL - padR)
  const y = (v: number) => padT + ((hi - v) / (hi - lo)) * (H - padT - padB)
  const final = (s: RaceSeries) => s.points[s.points.length - 1]?.overFive ?? 0
  const sorted = [...series].sort((a, b) => final(a) - final(b))   // leader drawn last, on top
  const leader = sorted[sorted.length - 1]
  // Spread end labels so they never overlap: walk down from the top, keep 10px apart.
  const labels = [...sorted].reverse().map((s) => ({ s, y: y(final(s)) }))
  for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 10)
  const months = dates.filter((d, i) => i === 0 || d.slice(5, 7) !== dates[i - 1].slice(5, 7))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title} style={{ display: 'block' }}>
      <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} stroke={C.lineStrong} />
      <text x={padL - 4} y={y(0) + 3} textAnchor="end" style={AXIS}>.500</text>
      {months.map((d) => (
        <text key={d} x={x(d)} y={H - 4} style={AXIS}>{monthLabel(d)}</text>
      ))}
      {sorted.map((s) => {
        const pts = s.points.map((p) => `${x(p.date)},${y(p.overFive)}`).join(' ')
        const hiP = s.points.reduce((a, p) => (p.overFive > a.overFive ? p : a), s.points[0])
        const loP = s.points.reduce((a, p) => (p.overFive < a.overFive ? p : a), s.points[0])
        const f = (v: number) => (v > 0 ? `${v} over .500` : v < 0 ? `${-v} under .500` : 'at .500')
        const tip = hiP && loP ? `${s.name}\nFinal: ${f(final(s))}\nBest: ${f(hiP.overFive)} (${hiP.date.slice(5)})\nWorst: ${f(loP.overFive)} (${loP.date.slice(5)})` : s.name
        return (
          <g key={s.teamId} data-tip={tip}>
            <polyline fill="none" stroke="transparent" strokeWidth={9} points={pts} />
            <polyline fill="none" strokeWidth={s === leader ? 2.2 : 1.3} strokeLinejoin="round" stroke={s === leader ? C.orange : C.stone} points={pts} />
          </g>
        )
      })}
      {labels.map(({ s, y: ly }) => (
        <text key={s.teamId} x={W - padR + 4} y={ly + 3} style={{ ...AXIS, fill: s === leader ? C.orangeText : C.mute, fontWeight: s === leader ? 800 : 600 }}>
          {s.abbrev ?? s.name.slice(0, 3)}
        </text>
      ))}
    </svg>
  )
}

/* ------------------------------------------------------------------ Scoring: runs per game across seasons */
const MARKERS: Record<number, string> = { 2023: 'Pitch clock, shift limits', 2026: 'ABS challenges' }
export function ScoringHistory({ seasons, title }: { seasons: SeasonEnv[]; title: string }) {
  const W = 640, H = 230, padL = 36, padR = 16, padT = 24, padB = 26
  const xs = seasons.map((s) => s.season)
  const lo = Math.floor(Math.min(...seasons.map((s) => s.rpg)) * 4) / 4 - 0.25
  const hi = Math.ceil(Math.max(...seasons.map((s) => s.rpg)) * 4) / 4 + 0.25
  const x = (yr: number) => padL + ((yr - xs[0]) / Math.max(xs[xs.length - 1] - xs[0], 1)) * (W - padL - padR)
  const y = (v: number) => padT + ((hi - v) / (hi - lo)) * (H - padT - padB)
  const ticks: number[] = []
  for (let t = Math.ceil(lo * 2) / 2; t <= hi; t += 0.5) ticks.push(t)
  const last = seasons[seasons.length - 1]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title} style={{ display: 'block' }}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke={C.line} />
          <text x={padL - 6} y={y(t) + 3} textAnchor="end" style={AXIS}>{t.toFixed(1)}</text>
        </g>
      ))}
      {xs.filter((yr, i) => i === 0 || i === xs.length - 1 || yr % 5 === 0).map((yr) => (
        <text key={yr} x={x(yr)} y={H - 6} textAnchor="middle" style={AXIS}>{yr}</text>
      ))}
      {Object.entries(MARKERS).filter(([yr]) => xs.includes(Number(yr))).map(([yr, label]) => (
        <g key={yr}>
          <line x1={x(Number(yr))} x2={x(Number(yr))} y1={padT - 8} y2={H - padB} stroke={C.lineStrong} strokeDasharray="3 3" />
          <text x={x(Number(yr)) - 4} y={padT - 12} textAnchor="end" style={{ ...AXIS, fontSize: 9.5 }}>{label}</text>
        </g>
      ))}
      {xs.includes(2020) && <text x={x(2020)} y={H - padB - 4} textAnchor="middle" style={{ ...AXIS, fontSize: 9 }}>60 games</text>}
      <polyline fill="none" stroke={C.ink} strokeWidth={1.8} strokeLinejoin="round" points={seasons.map((s) => `${x(s.season)},${y(s.rpg)}`).join(' ')} />
      {seasons.map((s) => (
        <g key={s.season} data-tip={`${s.season}${s.season === 2020 ? ' (60 games)' : ''}\n${s.rpg.toFixed(2)} runs per team game\nK ${pct(s.kPct)} · BB ${pct(s.bbPct)} · HR/PA ${pct(s.hrPct, 2)}\n${s.avg.toFixed(3).slice(1)}/${s.obp.toFixed(3).slice(1)}/${s.slg.toFixed(3).slice(1)} (AVG/OBP/SLG)\n${s.pa.toLocaleString()} PA, ${s.teamGames.toLocaleString()} team games`}>
          <circle cx={x(s.season)} cy={y(s.rpg)} r={9} fill="transparent" />
          <circle cx={x(s.season)} cy={y(s.rpg)} r={s === last ? 5 : 2.6} fill={s === last ? C.orange : C.ink} />
        </g>
      ))}
      <text x={x(last.season) - 8} y={y(last.rpg) + 16} textAnchor="end" style={{ ...AXIS, fill: C.orangeText, fontWeight: 800, fontSize: 11 }}>
        {last.rpg.toFixed(2)}
      </text>
    </svg>
  )
}

/* ------------------------------------------------------------------ Scoring: this season month by month (bars) */
export function MonthBars({ months, league, title }: { months: MonthEnv[]; league: number | null; title: string }) {
  const W = 320, H = 170, padL = 28, padR = 8, padT = 16, padB = 34
  const hi = Math.max(...months.map((m) => m.rpg), league ?? 0) * 1.12
  const bw = (W - padL - padR) / months.length
  const y = (v: number) => padT + (1 - v / hi) * (H - padT - padB)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title} style={{ display: 'block', maxWidth: 460 }}>
      {months.map((m, i) => (
        <g key={m.month}>
          <rect x={padL + i * bw + 5} y={y(m.rpg)} width={bw - 10} height={y(0) - y(m.rpg)} rx={2} fill={C.stone}
            data-tip={`${monthLabel(m.month)}\n${m.rpg.toFixed(2)} runs per team game${league != null ? ` (${m.rpg >= league ? '+' : ''}${(m.rpg - league).toFixed(2)} vs season)` : ''}\nK ${pct(m.kPct)} · BB ${pct(m.bbPct)} · HR/PA ${pct(m.hrPct, 2)}\n${m.games} games, ${m.pa.toLocaleString()} PA`} />
          <text x={padL + i * bw + bw / 2} y={y(m.rpg) - 4} textAnchor="middle" style={{ ...AXIS, fill: C.ink, fontWeight: 700 }}>{m.rpg.toFixed(2)}</text>
          <text x={padL + i * bw + bw / 2} y={H - 20} textAnchor="middle" style={AXIS}>{monthLabel(m.month)}</text>
          <text x={padL + i * bw + bw / 2} y={H - 8} textAnchor="middle" style={{ ...AXIS, fontSize: 8.5, fill: C.faint }}>{m.games} g</text>
        </g>
      ))}
      {league != null && (
        <g>
          <line x1={padL} x2={W - padR} y1={y(league)} y2={y(league)} stroke={C.orange} strokeDasharray="4 3" />
          <text x={padL - 4} y={y(league) + 3} textAnchor="end" style={{ ...AXIS, fill: C.orangeText }}>avg</text>
        </g>
      )}
    </svg>
  )
}

/* ------------------------------------------------------------------ ABS: where challenged pitches crossed */
const HALF_PLATE = 17 / 2 / 12   // feet
export function AbsZoneMap({ points, title }: { points: AbsPoint[]; title: string }) {
  // Catcher's view. Each pitch's height is rescaled to an average zone (1.6 to 3.4 ft) so batters of different
  // heights share one picture; side-to-side is plate_x as reported.
  const W = 300, H = 320, ZB = 1.6, ZT = 3.4
  const xMin = -1.9, xMax = 1.9, zMin = 0.6, zMax = 4.4
  const sx = (v: number) => ((v - xMin) / (xMax - xMin)) * W
  const sz = (v: number) => H - ((v - zMin) / (zMax - zMin)) * H
  const norm = (p: AbsPoint) => ZB + ((p.z - p.bot) / Math.max(p.top - p.bot, 0.5)) * (ZT - ZB)
  const drawn = points.filter((p) => p.x >= xMin && p.x <= xMax && norm(p) >= zMin && norm(p) <= zMax)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title} style={{ display: 'block', maxWidth: 360, margin: '0 auto' }}>
      <rect x={sx(-HALF_PLATE)} y={sz(ZT)} width={sx(HALF_PLATE) - sx(-HALF_PLATE)} height={sz(ZB) - sz(ZT)} fill={C.sand} stroke={C.ink} strokeWidth={1.4} />
      {[1, 2].map((i) => (
        <g key={i} stroke={C.lineStrong}>
          <line x1={sx(-HALF_PLATE + (i * 2 * HALF_PLATE) / 3)} x2={sx(-HALF_PLATE + (i * 2 * HALF_PLATE) / 3)} y1={sz(ZT)} y2={sz(ZB)} />
          <line x1={sx(-HALF_PLATE)} x2={sx(HALF_PLATE)} y1={sz(ZB + (i * (ZT - ZB)) / 3)} y2={sz(ZB + (i * (ZT - ZB)) / 3)} />
        </g>
      ))}
      {drawn.filter((p) => !p.overturned).map((p, i) => (
        <circle key={`u${i}`} cx={sx(p.x)} cy={sz(norm(p))} r={3} fill={C.card} fillOpacity={0.01} stroke={C.stone} strokeWidth={1.1} data-tip={`${p.overturned ? 'Overturned' : 'Call stood'}${p.originalCall ? `: called ${p.originalCall.toLowerCase()}` : ''}\nChallenged by the ${p.side} side\n${Math.abs(p.x * 12).toFixed(1)} in ${p.x < 0 ? 'left' : 'right'} of centre (catcher's view)\n${p.z.toFixed(2)} ft high; zone ${p.bot.toFixed(2)}–${p.top.toFixed(2)} ft`} />
      ))}
      {drawn.filter((p) => p.overturned).map((p, i) => (
        <circle key={`o${i}`} cx={sx(p.x)} cy={sz(norm(p))} r={3} fill={C.orange} fillOpacity={0.75} data-tip={`${p.overturned ? 'Overturned' : 'Call stood'}${p.originalCall ? `: called ${p.originalCall.toLowerCase()}` : ''}\nChallenged by the ${p.side} side\n${Math.abs(p.x * 12).toFixed(1)} in ${p.x < 0 ? 'left' : 'right'} of centre (catcher's view)\n${p.z.toFixed(2)} ft high; zone ${p.bot.toFixed(2)}–${p.top.toFixed(2)} ft`} />
      ))}
      <path d={`M ${sx(-HALF_PLATE)} ${H - 14} L ${sx(HALF_PLATE)} ${H - 14} L ${sx(HALF_PLATE)} ${H - 8} L ${sx(0)} ${H - 3} L ${sx(-HALF_PLATE)} ${H - 8} Z`} fill={C.card} stroke={C.stone} />
    </svg>
  )
}

/* ------------------------------------------------------------------ ABS: the count grid (an HTML table, crawlable) */
export function CountGrid({ cells, overall }: { cells: AbsCount[]; overall: number }) {
  const MIN_N = 25
  const at = (b: number, s: number) => cells.find((c) => c.balls === b && c.strikes === s)
  return (
    <table style={{ borderCollapse: 'separate', borderSpacing: 4, fontFamily: SANS, fontVariantNumeric: 'tabular-nums', width: '100%' }}>
      <caption style={{ captionSide: 'bottom', fontSize: 11, color: C.mute, textAlign: 'left', paddingTop: 6 }}>
        Count before the challenged pitch. Orange: above the {pct(overall, 0)} overall rate; blue: below. Grey: fewer than {MIN_N} challenges.
      </caption>
      <thead>
        <tr>
          <th style={{ fontSize: 10, color: C.mute, fontWeight: 700, textAlign: 'left' }} scope="col">Strikes ↓ / Balls →</th>
          {[0, 1, 2, 3].map((b) => <th key={b} scope="col" style={{ fontSize: 11, color: C.mute, fontWeight: 700 }}>{b}</th>)}
        </tr>
      </thead>
      <tbody>
        {[0, 1, 2].map((s) => (
          <tr key={s}>
            <th scope="row" style={{ fontSize: 11, color: C.mute, fontWeight: 700, textAlign: 'left' }}>{s}</th>
            {[0, 1, 2, 3].map((b) => {
              const c = at(b, s)
              const rate = c && c.n > 0 ? c.overturned / c.n : null
              const thin = !c || c.n < MIN_N
              const bg = thin ? C.sand : rate! >= overall + 0.03 ? C.orangeTint : rate! <= overall - 0.03 ? C.blueTint : C.card
              const fg = thin ? C.faint : rate! >= overall + 0.03 ? C.orangeText : rate! <= overall - 0.03 ? C.blueText : C.ink
              return (
                <td key={b} data-tip={c ? `Count ${b}-${s}\n${c.overturned} of ${c.n} overturned (${pct(c.overturned / c.n, 1)})\n${c.overturned / c.n >= overall ? '+' : ''}${((c.overturned / c.n - overall) * 100).toFixed(1)} pts vs the ${pct(overall, 1)} overall rate${c.n < MIN_N ? `\nFewer than ${MIN_N} challenges: greyed` : ''}` : `Count ${b}-${s}\nNo challenges`} style={{ background: bg, border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 4px', textAlign: 'center', minWidth: 44 }}>
                  <div style={{ fontSize: 15, fontWeight: 800, color: fg }}>{rate == null ? '–' : pct(rate, 0)}</div>
                  <div style={{ fontSize: 10, color: C.faint }}>{c ? `${b}-${s} · n ${c.n}` : `${b}-${s}`}</div>
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/* ------------------------------------------------------------------ ABS: who challenges (ranked bars) */
export function RateBars({ rows, overall }: { rows: { label: string; n: number; rate: number }[]; overall: number }) {
  return (
    <div style={{ display: 'grid', gap: 10, fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      {rows.map((r) => (
        <div key={r.label} data-tip={`${r.label}\n${Math.round(r.rate * r.n).toLocaleString()} of ${r.n.toLocaleString()} overturned (${pct(r.rate, 1)})\n${r.rate >= overall ? '+' : ''}${((r.rate - overall) * 100).toFixed(1)} pts vs the ${pct(overall, 1)} overall rate`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: C.ink, fontWeight: 700 }}>
            <span>{r.label}</span>
            <span>{pct(r.rate, 1)} <span style={{ color: C.faint, fontWeight: 500, fontSize: 11 }}>of {r.n.toLocaleString()}</span></span>
          </div>
          <div style={{ position: 'relative', height: 8, background: C.sand, borderRadius: 4, marginTop: 4 }}>
            <div style={{ width: `${r.rate * 100}%`, height: '100%', background: r.rate >= overall ? C.orange : C.blue, borderRadius: 4 }} />
            <div style={{ position: 'absolute', left: `${overall * 100}%`, top: -3, width: 2, height: 14, background: C.ink }} />
          </div>
        </div>
      ))}
      <div style={{ fontSize: 11, color: C.mute }}>Black tick: the {pct(overall, 1)} overall rate.</div>
    </div>
  )
}

/* ------------------------------------------------------------------ ABS: clubs, volume vs success (scatter) */
export type TeamDot = { label: string; logo?: string; perGame: number; rate: number; n: number; tip?: string }
export function TeamQuadrant({ dots, title }: { dots: TeamDot[]; title: string }) {
  const W = 420, H = 300, padL = 40, padR = 16, padT = 14, padB = 34
  const xs = dots.map((d) => d.perGame), ys = dots.map((d) => d.rate)
  const x0 = Math.min(...xs) * 0.92, x1 = Math.max(...xs) * 1.05
  const y0 = Math.min(...ys) - 0.03, y1 = Math.max(...ys) + 0.03
  const x = (v: number) => padL + ((v - x0) / (x1 - x0)) * (W - padL - padR)
  const y = (v: number) => padT + ((y1 - v) / (y1 - y0)) * (H - padT - padB)
  const med = (a: number[]) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)]
  const mx = med(xs), my = med(ys)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title} style={{ display: 'block', maxWidth: 760, margin: '0 auto' }}>
      <line x1={x(mx)} x2={x(mx)} y1={padT} y2={H - padB} stroke={C.lineStrong} strokeDasharray="3 3" />
      <line x1={padL} x2={W - padR} y1={y(my)} y2={y(my)} stroke={C.lineStrong} strokeDasharray="3 3" />
      <text x={W - padR} y={padT + 10} textAnchor="end" style={{ ...AXIS, fontSize: 9.5 }}>challenge often, win often</text>
      <text x={padL + 4} y={H - padB - 6} style={{ ...AXIS, fontSize: 9.5 }}>challenge rarely, win less</text>
      <text x={(padL + W - padR) / 2} y={H - 6} textAnchor="middle" style={AXIS}>challenges per game</text>
      <text x={12} y={(padT + H - padB) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(padT + H - padB) / 2})`} style={AXIS}>overturned</text>
      {[y0 + 0.03, my, y1 - 0.03].map((t) => (
        <text key={t} x={padL - 4} y={y(t) + 3} textAnchor="end" style={AXIS}>{pct(t, 0)}</text>
      ))}
      {dots.map((d) => (
        <g key={d.label} data-tip={d.tip ?? `${d.label}\n${d.perGame.toFixed(2)} challenges per game\n${pct(d.rate)} overturned (${d.n} challenges)`}>
          {d.logo ? (
            <>
              <circle cx={x(d.perGame)} cy={y(d.rate)} r={10} fill={C.card} stroke={d.rate >= my ? C.orange : C.blue} strokeWidth={1.2} />
              <image href={d.logo} x={x(d.perGame) - 7} y={y(d.rate) - 7} width={14} height={14} />
            </>
          ) : (
            <>
              <circle cx={x(d.perGame)} cy={y(d.rate)} r={3.5} fill={d.rate >= my ? C.orange : C.blue} fillOpacity={0.85} />
              <text x={x(d.perGame) + 5} y={y(d.rate) + 3} style={{ ...AXIS, fontSize: 9, fill: C.body }}>{d.label}</text>
            </>
          )}
        </g>
      ))}
    </svg>
  )
}

/* ------------------------------------------------------------------ Pitching: four-seam velocity distribution */
export function VeloHistogram({ bins, mean, title }: { bins: { mph: number; n: number }[]; mean: number; title: string }) {
  const W = 520, H = 190, padL = 12, padR = 12, padT = 18, padB = 24
  const lo = bins[0].mph, hi = bins[bins.length - 1].mph + 0.5
  const max = Math.max(...bins.map((b) => b.n))
  const x = (v: number) => padL + ((v - lo) / (hi - lo)) * (W - padL - padR)
  const bw = x(lo + 0.5) - x(lo)
  const total = bins.reduce((a, b) => a + b.n, 0)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title} style={{ display: 'block' }}>
      {bins.map((b) => (
        <rect key={b.mph} x={x(b.mph) + 0.5} width={Math.max(bw - 1, 1)} y={padT + (1 - b.n / max) * (H - padT - padB)} height={(b.n / max) * (H - padT - padB)}
          fill={b.mph >= 97 ? C.orange : C.stone}
          data-tip={`${b.mph.toFixed(1)}–${(b.mph + 0.4).toFixed(1)} mph\n${b.n.toLocaleString()} four-seamers (${pct(b.n / Math.max(total, 1), 1)})\n${pct(bins.filter((o) => o.mph >= b.mph).reduce((a, o) => a + o.n, 0) / Math.max(total, 1), 1)} were this fast or faster`} />
      ))}
      <line x1={x(mean)} x2={x(mean)} y1={padT - 6} y2={H - padB} stroke={C.ink} strokeWidth={1.4} />
      <text x={x(mean) + 4} y={padT} style={{ ...AXIS, fill: C.ink, fontWeight: 800 }}>avg {mean.toFixed(1)}</text>
      {bins.filter((b) => b.mph % 2 === 0).map((b) => (
        <text key={b.mph} x={x(b.mph)} y={H - 8} textAnchor="middle" style={AXIS}>{b.mph}</text>
      ))}
    </svg>
  )
}

/* ------------------------------------------------------------------ Pitching: pitch mix by month (100% columns) */
export function MixColumns({ months, types, share, title }: { months: string[]; types: { code: string; label: string }[]; share: (m: string, t: string) => number; title: string }) {
  const W = 520, H = 200, padL = 30, padR = 8, padT = 8, padB = 22
  const bw = (W - padL - padR) / months.length
  const y = (v: number) => padT + (1 - v) * (H - padT - padB)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title} style={{ display: 'block' }}>
      {[0, 0.5, 1].map((t) => <text key={t} x={padL - 4} y={y(t) + 3} textAnchor="end" style={AXIS}>{pct(t, 0)}</text>)}
      {months.map((m, i) => {
        let acc = 0
        return (
          <g key={m}>
            {types.map((t, k) => {
              const v = share(m, t.code)
              const yTop = y(acc + v), yBot = y(acc)
              acc += v
              return (
                <rect key={t.code} x={padL + i * bw + 4} width={bw - 8} y={yTop} height={Math.max(yBot - yTop, 0)} fill={SERIES[k % SERIES.length]}
                  data-tip={`${monthLabel(m)}: ${t.label} ${pct(v)}\n${types.filter((o) => o.code !== t.code).map((o) => `${o.label} ${pct(share(m, o.code))}`).join('\n')}`} />
              )
            })}
            <text x={padL + i * bw + bw / 2} y={H - 6} textAnchor="middle" style={AXIS}>{monthLabel(m)}</text>
          </g>
        )
      })}
    </svg>
  )
}

/* ------------------------------------------------------------------ Overview: club age against record (scatter) */
export type AgeDot = { label: string; logo?: string; x: number; y: number; tip: string }
export function AgeScatter({ dots, xLabel, title }: { dots: AgeDot[]; xLabel: string; title: string }) {
  const W = 420, H = 280, padL = 40, padR = 14, padT = 12, padB = 34
  const xs = dots.map((d) => d.x), ys = dots.map((d) => d.y)
  const x0 = Math.floor(Math.min(...xs) * 2) / 2 - 0.25, x1 = Math.ceil(Math.max(...xs) * 2) / 2 + 0.25
  const y0 = Math.min(...ys) - 0.03, y1 = Math.max(...ys) + 0.03
  const x = (v: number) => padL + ((v - x0) / (x1 - x0)) * (W - padL - padR)
  const y = (v: number) => padT + ((y1 - v) / (y1 - y0)) * (H - padT - padB)
  const xt: number[] = []
  for (let t = Math.ceil(x0); t <= x1; t++) xt.push(t)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title} style={{ display: 'block', maxWidth: 640, margin: '0 auto' }}>
      <line x1={padL} x2={W - padR} y1={y(0.5)} y2={y(0.5)} stroke={C.lineStrong} strokeDasharray="3 3" />
      <text x={padL - 4} y={y(0.5) + 3} textAnchor="end" style={AXIS}>.500</text>
      {[y0 + 0.03, y1 - 0.03].map((t) => <text key={t} x={padL - 4} y={y(t) + 3} textAnchor="end" style={AXIS}>{t.toFixed(3).replace(/^0/, '')}</text>)}
      {xt.map((t) => <text key={t} x={x(t)} y={H - 18} textAnchor="middle" style={AXIS}>{t}</text>)}
      <text x={(padL + W - padR) / 2} y={H - 4} textAnchor="middle" style={AXIS}>{xLabel}</text>
      <text x={11} y={(padT + H - padB) / 2} textAnchor="middle" transform={`rotate(-90 11 ${(padT + H - padB) / 2})`} style={AXIS}>win %</text>
      {dots.map((d) => (
        <g key={d.label} data-tip={d.tip}>
          {d.logo ? (
            <>
              <circle cx={x(d.x)} cy={y(d.y)} r={9.5} fill={C.card} stroke={d.y >= 0.5 ? C.orange : C.blue} strokeWidth={1.2} />
              <image href={d.logo} x={x(d.x) - 6.5} y={y(d.y) - 6.5} width={13} height={13} />
            </>
          ) : <circle cx={x(d.x)} cy={y(d.y)} r={4} fill={d.y >= 0.5 ? C.orange : C.blue} />}
        </g>
      ))}
    </svg>
  )
}

/* ------------------------------------------------------------------ Overview: playing time by age (paired bars) */
export type AgeRow = { label: string; paShare: number; ipShare: number; tip: string }
export function AgeShareBars({ rows }: { rows: AgeRow[] }) {
  const max = Math.max(...rows.flatMap((r) => [r.paShare, r.ipShare]), 0.01)
  return (
    <div style={{ display: 'grid', gap: 8, fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      {rows.map((r) => (
        <div key={r.label} data-tip={r.tip} style={{ display: 'grid', gridTemplateColumns: '92px minmax(0,1fr)', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: C.ink }}>{r.label}</span>
          <div style={{ display: 'grid', gap: 3 }}>
            {[['PA', r.paShare, C.orange], ['IP', r.ipShare, C.blue]].map(([k, v, c]) => (
              <div key={k as string} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{ flex: 1, height: 8, background: C.sand, borderRadius: 4 }}>
                  <div style={{ width: `${((v as number) / max) * 100}%`, height: '100%', background: c as string, borderRadius: 4 }} />
                </div>
                <span style={{ width: 52, textAlign: 'right', fontSize: 11, color: C.body }}>{k} {pct(v as number, 0)}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
