'use client'

// src/components/bullpen/tabs/WorkloadTab.tsx
//
// Bullpen Lab, club level: "How hard was each arm worked, and did rest matter?" As charts (George, 2026-12-10):
//   Season calendar: reliever x day, each cell shaded by the pitches he threw (off days blank), the chosen date marked.
//   Recent load: pitches over the 7 days to the chosen date, split into the last 3 days and the 4 before, with back-to-back tags.
//   Rest and results: each reliever's strikeout-minus-walk rate on no rest, 1 day and 2+ days, a dot per band (hollow = thin sample).
//   Days of rest before each outing, and pitches per outing, as club-wide histograms.
// Descriptive only: what each arm did, never whether he will pitch. The old tables sit under "Show the numbers".

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { C } from '@/components/team/ui'
import { Grid, HBars, HeatScale, CAL_MAX, Key, Panel, WorkCalendar } from '../charts'
import { dayNum, ip, lastName, restBefore, sum, type App, type Game, type Node } from '../model'

const RB = ['No rest', '1 day', '2+ days'] as const
const RB_COL = [C.orange, C.stone, C.blue]
const restBand = (r: number | null) => (r == null ? -1 : r === 0 ? 0 : r === 1 ? 1 : 2)
const THIN_BF = 25

export default function WorkloadTab({ games, byId, club, asOf, onSelect }: {
  games: Game[]; byId: Map<number, Node>; club: string; asOf: string; onSelect: (id: number) => void
}) {
  const relief = games.flatMap(g => g.p.filter(a => !a.gs))
  const ids = [...new Set(relief.map(a => a.id))]
  const asOfN = dayNum(asOf)
  const upTo = (a: App) => dayNum(a.g.date) <= asOfN

  // recent work
  const board = ids.map(id => {
    const mine = relief.filter(a => a.id === id).filter(upTo).sort((a, b) => a.g.date.localeCompare(b.g.date))
    const last = mine[mine.length - 1]
    if (!last || asOfN - dayNum(last.g.date) > 21) return null
    const win = (d: number) => mine.filter(a => asOfN - dayNum(a.g.date) < d)
    const days = new Set(mine.map(a => dayNum(a.g.date)))
    let streak = 0
    for (let d = dayNum(last.g.date); days.has(d); d--) streak++
    return { id, last, since: asOfN - dayNum(last.g.date), w3: win(3), w7: win(7), streak: asOfN - dayNum(last.g.date) <= 1 ? streak : 0 }
  }).filter(Boolean) as { id: number; last: App; since: number; w3: App[]; w7: App[]; streak: number }[]
  const recent = board.filter(r => r.w7.length).sort((a, b) => sum(b.w7, x => x.pitches ?? 0) - sum(a.w7, x => x.pitches ?? 0))
  board.sort((a, b) => a.since - b.since)

  const topIds = ids.filter(id => !byId.get(id)?.pos).map(id => ({ id, n: relief.filter(a => a.id === id).length })).sort((a, b) => b.n - a.n).slice(0, 14).map(x => x.id)

  // rest
  const restOf = new Map<App, number | null>()
  for (const id of ids) for (const [a, v] of restBefore(games.flatMap(g => g.p.filter(x => x.id === id)))) restOf.set(a, v)
  const kbb = (rows: App[]) => { const bf = sum(rows, a => a.bf); return bf ? (sum(rows, a => a.k) - sum(rows, a => a.bb)) / bf : null }
  const restRows = topIds.map(id => ({ id, bands: [0, 1, 2].map(b => relief.filter(a => a.id === id && restBand(restOf.get(a) ?? null) === b)) }))
  const allBands = [0, 1, 2].map(b => restRows.flatMap(r => r.bands[b]))
  const vals = [...restRows.flatMap(r => r.bands), ...allBands].map(kbb).filter((v): v is number => v != null)
  const lo = Math.floor(Math.min(-0.1, ...vals) * 20) / 20, hi = Math.ceil(Math.max(0.4, ...vals) * 20) / 20
  const X = (v: number) => ((v - lo) / (hi - lo)) * 100
  const res = (rows: App[]) => {
    const o = sum(rows, a => a.outs), bf = sum(rows, a => a.bf)
    return rows.length ? `${o ? (sum(rows, a => a.r) * 27 / o).toFixed(2) : '–'} R/9 · K−BB ${bf ? `${((sum(rows, a => a.k) - sum(rows, a => a.bb)) / bf * 100).toFixed(0)}%` : '–'} · ${rows.length} outings, ${ip(o)} IP` : '–'
  }

  // histograms
  const restHist = ['0', '1', '2', '3', '4', '5+'].map((l, i) => ({ l, n: relief.filter(a => { const r = restOf.get(a); return r != null && (i === 5 ? r >= 5 : r === i) }).length }))
  const P_BINS: [string, number, number][] = [['1–10', 1, 10], ['11–15', 11, 15], ['16–20', 16, 20], ['21–25', 21, 25], ['26–30', 26, 30], ['31+', 31, 999]]
  const pHist = P_BINS.map(([l, a, b]) => ({ l, n: relief.filter(x => x.pitches != null && x.pitches >= a && x.pitches <= b).length }))
  const tipS = { contentStyle: { borderRadius: 6, border: `1px solid ${C.lineStrong}`, fontSize: 12 }, cursor: { fill: C.soft } }

  return (
    <Grid>
      <Panel wide kicker="Availability" title="The season, day by day"
        q={`How often, and how hard, was each ${club} reliever used through the season?`}
        tip="One row per reliever (most entries at the top), one square per day: the darker, the more pitches. Runs of dark squares are heavy stretches; blank columns are off days. The dashed line is the chosen date."
        how={['Tap a square for the outing: opponent, pitches, innings, runs and the spot he came into.', 'A doubleheader sums the day’s pitches into one square.', 'Scroll sideways on a phone.']}
        src="Pitch counts from the MLB Stats API box score, regular season.">
        <HeatScale max={CAL_MAX} unit="pitches in a day" />
        <WorkCalendar games={games} byId={byId} ids={topIds} from={games[0]?.date ?? asOf} to={games[games.length - 1]?.date ?? asOf} mark={asOf} onSelect={onSelect} />
      </Panel>

      <Panel kicker="Availability" title={`Recent load, 7 days to ${asOf}`}
        q="Who threw the most in the week up to the chosen date (change it in the right-hand column)?"
        tip="Bar = pitches in the 7 days; the darker part came in the last 3. A tag marks back-to-back days. This is the work done, not a statement about whether he could pitch."
        numbers={<table>
          <thead><tr><th>Pitcher</th><th>Last outing</th><th className="r">Days since</th><th className="r">Pitches then</th><th className="r">Outings, 3 days</th><th className="r">Pitches, 3 days</th><th className="r">Outings, 7 days</th><th className="r">Pitches, 7 days</th></tr></thead>
          <tbody>{board.map(r => (
            <tr key={r.id}><td className="bp-who" onClick={() => onSelect(r.id)}>{byId.get(r.id)?.name}</td><td style={{ whiteSpace: 'nowrap' }}>{r.last.g.date} v {r.last.g.opp}</td>
              <td className="r num">{r.since}</td><td className="r num">{r.last.pitches ?? '–'}</td><td className="r num">{r.w3.length}</td><td className="r num">{sum(r.w3, a => a.pitches ?? 0) || '–'}</td>
              <td className="r num">{r.w7.length}</td><td className="r num">{sum(r.w7, a => a.pitches ?? 0) || '–'}</td></tr>
          ))}</tbody>
        </table>}>
        <Key items={[[C.orangeText, 'Last 3 days'], [C.orangeBorder, 'Days 4–7']]} />
        {recent.length ? <HBars rows={recent.slice(0, 12).map(r => {
          const p3 = sum(r.w3, a => a.pitches ?? 0), p7 = sum(r.w7, a => a.pitches ?? 0)
          const tag = r.streak >= 2 ? ` · ${r.streak} days in a row` : ''
          return {
            key: r.id, label: byId.get(r.id)?.name ?? r.id, onClick: () => onSelect(r.id), text: `${p7} pitches · ${r.w7.length} outing${r.w7.length === 1 ? '' : 's'}${tag}`,
            tip: `${byId.get(r.id)?.name}\n${r.w7.length} outings, ${p7} pitches in 7 days\n${r.w3.length} outings, ${p3} pitches in the last 3\nLast: ${r.last.g.date} v ${r.last.g.opp}, ${r.last.pitches ?? '?'} pitches`,
            parts: [{ v: p3, color: C.orangeText }, { v: p7 - p3, color: C.orangeBorder }],
          }
        })} /> : <p className="bp-foot">No {club} reliever pitched in the 7 days to {asOf}.</p>}
      </Panel>

      <Panel kicker="Situational" title="Did rest matter?"
        q="Each reliever’s strikeout-minus-walk rate on no rest, 1 day and 2+ days of rest."
        tip={`One dot per rest band; the grey bar spans his range. A hollow dot has under ${THIN_BF} batters behind it, so read it lightly. Right = more strikeouts than walks.`}
        how={['Strikeout-minus-walk rate settles faster than runs allowed, so it is the dot here; runs per 9 are in the numbers below.', 'Days of rest = calendar days between his outings (a doubleheader counts as no rest).']}
        numbers={<table>
          <thead><tr><th>Pitcher</th>{RB.map(b => <th key={b}>{b}</th>)}</tr></thead>
          <tbody>{restRows.map(r => <tr key={r.id}><td className="bp-who" onClick={() => onSelect(r.id)}>{byId.get(r.id)?.name}</td>{r.bands.map((b, i) => <td key={i} className="num">{res(b)}</td>)}</tr>)}
            <tr><td style={{ fontWeight: 800 }}>All {restRows.length}</td>{allBands.map((b, i) => <td key={i} className="num">{res(b)}</td>)}</tr></tbody>
        </table>}>
        <Key items={[...RB.map((l, i) => [RB_COL[i], l, 'dot'] as [string, string, 'dot']), [C.mute, `Under ${THIN_BF} batters`, 'ring']]} />
        <div className="bp-foot" style={{ textAlign: 'right', marginBottom: 2 }}>Outings: no rest · 1 day · 2+</div>
        <div className="bp-dumb">
          {[...restRows.map(r => ({ id: r.id as number | null, label: lastName(byId.get(r.id)?.name ?? ''), bands: r.bands })), { id: null, label: `All ${restRows.length}`, bands: allBands }].map(r => {
            const v = r.bands.map(kbb), on = v.filter((x): x is number => x != null)
            return (
              <div key={r.id ?? 'all'} className="bp-drow">
                {r.id != null ? <button className="bp-hl" onClick={() => onSelect(r.id!)}>{r.label}</button> : <span className="bp-hl" style={{ fontWeight: 800 }}>{r.label}</span>}
                <div className="bp-dtrack">
                  {lo < 0 && <span className="zero" style={{ left: `${X(0)}%` }} />}
                  {on.length > 1 && <span className="seg" style={{ left: `${X(Math.min(...on))}%`, width: `${X(Math.max(...on)) - X(Math.min(...on))}%` }} />}
                  {v.map((x, i) => x == null ? null : (
                    <span key={i} className={`dot${sum(r.bands[i], a => a.bf) < THIN_BF ? ' hollow' : ''}`}
                      style={{ left: `${X(x)}%`, background: RB_COL[i], borderColor: sum(r.bands[i], a => a.bf) < THIN_BF ? RB_COL[i] : C.card }}
                      data-tip={`${r.label} · ${RB[i]}\nK−BB ${(x * 100).toFixed(0)}% over ${sum(r.bands[i], a => a.bf)} batters\n${res(r.bands[i])}`} />
                  ))}
                </div>
                <span className="bp-hv num" title="Outings: no rest / 1 day / 2+ days">{r.bands.map(b => b.length).join(' · ')}</span>
              </div>
            )
          })}
          <div className="bp-drow"><span /><div className="bp-daxis">{[lo, (lo + hi) / 2, hi].map(t => <em key={t} style={{ left: `${X(t)}%` }}>{Math.round(t * 100)}%</em>)}</div><span /></div>
        </div>
      </Panel>

      <Panel kicker="Usage & role" title="Days of rest before each outing"
        q={`How often did ${club} relievers pitch on no rest, or after a long layoff?`}
        tip="Each bar counts relief outings by the days off before them (0 = pitched the day before)."
        src="A pitcher’s first outing of the season has no rest count and is left out.">
        <div style={{ height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={restHist} margin={{ top: 8, right: 8, bottom: 16, left: -16 }}>
              <CartesianGrid vertical={false} style={{ stroke: C.line }} />
              <XAxis dataKey="l" tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong} label={{ value: 'Days of rest', position: 'insideBottom', offset: -8, fontSize: 11, fill: C.body }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong} />
              <Tooltip {...tipS} formatter={(v) => [`${v} outings`, 'Relief outings']} labelFormatter={l => `${l} days of rest`} />
              <Bar dataKey="n" fill={C.orange} radius={[2, 2, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel kicker="Usage & role" title="Pitches per outing"
        q="Were the relief outings short, or long?"
        tip="Each bar counts relief outings by the pitches thrown in them."
        src="Pitch counts from the box score; outings with no count are left out.">
        <div style={{ height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={pHist} margin={{ top: 8, right: 8, bottom: 16, left: -16 }}>
              <CartesianGrid vertical={false} style={{ stroke: C.line }} />
              <XAxis dataKey="l" tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong} label={{ value: 'Pitches', position: 'insideBottom', offset: -8, fontSize: 11, fill: C.body }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong} />
              <Tooltip {...tipS} formatter={(v) => [`${v} outings`, 'Relief outings']} labelFormatter={l => `${l} pitches`} />
              <Bar dataKey="n" fill={C.blue} radius={[2, 2, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </Grid>
  )
}
