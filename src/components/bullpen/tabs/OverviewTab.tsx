'use client'

// src/components/bullpen/tabs/OverviewTab.tsx
//
// Bullpen Lab, club Overview as a chart dashboard (George, 2026-12-10: "full of data visualisations not text and tables").
//   KPI strip: five season numbers, each with a 3-week rolling sparkline and its rank among the 30 bullpens.
//   Against the other 29: every club as a dot on each count, this club large in its percentile colour (getLeagueClubRelief).
//   Who got the late innings (last month, stacked by arm) · most-used relief handoffs (bars split by the club's result) · the last 14 days of
//   work (reliever x day heat) · pressure month by month (stacked bars) · handedness or pressure (this club against MLB).
// Every number is a count from the same rows the deeper tabs use, so the two can never disagree.

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { C } from '@/components/team/ui'
import type { ClubRelief, LeagueBullpen } from '@/lib/bullpen/data'
import type { TeamStyle } from '../LeagueView'
import { HBars, Grid, Key, Panel, RankStrip, Spark, WorkCalendar, HeatScale, CAL_MAX, OTHERS, SERIES, type RankRow } from '../charts'
import { dayNum, lastName, MONTH_NAME, monthOf, ord, pct, ROLES, sum, type App, type Edge, type Game, type Node } from '../model'

export type TabKey = 'overview' | 'relay' | 'roles' | 'workload' | 'matchups' | 'velocity' | 'games' | 'finder' | 'mlb'

const r9 = (rows: { r: number; outs: number }[]) => { const o = sum(rows, a => a.outs); return o ? (sum(rows, a => a.r) * 27) / o : null }
const kbb = (rows: { k: number; bb: number; bf: number }[]) => { const bf = sum(rows, a => a.bf); return bf ? (sum(rows, a => a.k) - sum(rows, a => a.bb)) / bf : null }
const irsR = (rows: { ir: number; irs: number }[]) => { const ir = sum(rows, a => a.ir); return ir ? sum(rows, a => a.irs) / ir : null }
const ipTxt = (outs: number) => `${Math.floor(outs / 3)}.${outs % 3}`

export default function OverviewTab({ games, edges, byId, club, teamId, league, clubs, teams, asOf, onGo, onSelect }: {
  games: Game[]; edges: Edge[]; byId: Map<number, Node>; club: string; teamId: number; league: LeagueBullpen | null
  clubs: ClubRelief[]; teams: TeamStyle[]; asOf: string; onGo: (t: TabKey) => void; onSelect: (id: number) => void
}) {
  const relief = games.flatMap(g => g.p.filter(a => !a.gs))
  const outs = sum(relief, a => a.outs), bf = sum(relief, a => a.bf), ir = sum(relief, a => a.ir)

  // ---- weekly series (3-week rolling for rates, plain weekly for counts)
  const d0 = games.length ? dayNum(games[0].date) : 0
  const wk = (a: App) => Math.floor((dayNum(a.g.date) - d0) / 7)
  const nW = games.length ? Math.floor((dayNum(games[games.length - 1].date) - d0) / 7) + 1 : 0
  const byWeek = Array.from({ length: nW }, (_, w) => relief.filter(a => wk(a) === w))
  const roll = (w: number) => byWeek.slice(Math.max(0, w - 2), w + 1).flat()
  const weeks = Array.from({ length: nW }, (_, w) => w)

  // ---- ranks among the 30
  const abbrev = new Map(teams.map(t => [t.id, t.abbrev]))
  const rankRow = (key: string, label: string, sub: string, better: 'high' | 'low', fmt: (v: number) => string, f: (c: ClubRelief) => number | null, n: (c: ClubRelief) => string): RankRow => ({
    key, label, sub, better, fmt, me: teamId,
    pts: clubs.map(c => ({ id: c.teamId, abbrev: abbrev.get(c.teamId) ?? c.team, v: f(c), n: n(c) })).filter((p): p is RankRow['pts'][number] => p.v != null),
  })
  const f2 = (v: number) => v.toFixed(2), p1 = (v: number) => `${(v * 100).toFixed(1)}%`
  const ranks: RankRow[] = clubs.length >= 2 ? [
    rankRow('r9', 'Runs per 9 innings', 'all relief runs', 'low', f2, c => (c.outs ? (c.r * 27) / c.outs : null), c => `${ipTxt(c.outs)} relief IP`),
    rankRow('kbb', 'Strikeouts minus walks', 'per batter faced', 'high', p1, c => (c.bf ? (c.k - c.bb) / c.bf : null), c => `${c.bf} batters faced`),
    rankRow('k', 'Strikeout rate', 'per batter faced', 'high', p1, c => (c.bf ? c.k / c.bf : null), c => `${c.k} K of ${c.bf}`),
    rankRow('bb', 'Walk rate', 'per batter faced', 'low', p1, c => (c.bf ? c.bb / c.bf : null), c => `${c.bb} BB of ${c.bf}`),
    rankRow('irs', 'Inherited runners who scored', 'share of runners left on', 'low', p1, c => (c.ir ? c.irs / c.ir : null), c => `${c.irs} of ${c.ir} inherited`),
    rankRow('bs', 'Blown saves per save chance', 'saves plus blown saves', 'low', p1, c => (c.sv + c.bs ? c.bs / (c.sv + c.bs) : null), c => `${c.bs} blown of ${c.sv + c.bs} chances`),
  ] : []
  const rankOf = (key: string) => {
    const r = ranks.find(x => x.key === key)
    if (!r) return null
    const o = [...r.pts].sort((a, b) => (r.better === 'high' ? b.v - a.v : a.v - b.v)), i = o.findIndex(p => p.id === teamId)
    return i < 0 ? null : { rank: i + 1, of: o.length }
  }

  const tiles: { l: string; v: string; s: string; spark: (number | null)[]; sl: string; rk: ReturnType<typeof rankOf> }[] = [
    { l: 'Relief innings', v: ipTxt(outs), s: `${relief.length} entries · per week below`, spark: weeks.map(w => sum(byWeek[w], a => a.outs) / 3), sl: 'Relief innings each week', rk: null },
    { l: 'Runs per 9', v: r9(relief)?.toFixed(2) ?? '–', s: `${sum(relief, a => a.r)} runs · 3-week rolling`, spark: weeks.map(w => r9(roll(w))), sl: 'Runs per 9, 3-week rolling', rk: rankOf('r9') },
    { l: 'K minus BB', v: kbb(relief) != null ? pct(kbb(relief)!) : '–', s: `${bf} batters · 3-week rolling`, spark: weeks.map(w => kbb(roll(w))), sl: 'Strikeouts minus walks, 3-week rolling', rk: rankOf('kbb') },
    { l: 'Inherited scored', v: ir ? pct(sum(relief, a => a.irs) / ir) : '–', s: `${sum(relief, a => a.irs)} of ${ir} · 3-week rolling`, spark: weeks.map(w => irsR(roll(w))), sl: 'Inherited runners who scored, 3-week rolling', rk: rankOf('irs') },
    { l: 'High-pressure entries', v: String(relief.filter(a => a.pr === 2).length), s: `${sum(relief, a => a.sv)} SV · ${sum(relief, a => a.bs)} BS · per week`, spark: weeks.map(w => byWeek[w].filter(a => a.pr === 2).length), sl: 'High-pressure entries each week', rk: null },
  ]

  // ---- late innings, last month, stacked by arm
  const lastM = [...new Set(games.map(g => monthOf(g.date)))].sort().pop()
  const lateRoles = ROLES.slice(0, 3)
  const lateRows = lateRoles.map(R => relief.filter(a => R.test(a) && monthOf(a.g.date) === lastM))
  const armTot = new Map<number, number>()
  lateRows.flat().forEach(a => armTot.set(a.id, (armTot.get(a.id) ?? 0) + 1))
  // One colour per pitcher: each role's lead arm first (so every bar shows who led it), then the most-used, three at most.
  const leadOf = (rows: App[]) => [...new Set(rows.map(a => a.id))].sort((x, y) => rows.filter(a => a.id === y).length - rows.filter(a => a.id === x).length)[0]
  const named = [...new Set([...lateRows.map(leadOf).filter((x): x is number => x != null), ...[...armTot.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)])].slice(0, 3)
  const colorOf = (id: number) => { const i = named.indexOf(id); return i < 0 ? OTHERS : SERIES[i] }

  // ---- handoffs
  const chains = [...edges].filter(e => byId.get(e.a) && !byId.get(e.a)!.sp).sort((a, b) => b.n - a.n).slice(0, 7)

  // ---- recent work, 14 days
  const from = String(new Date((dayNum(asOf) - 13) * 86_400_000).toISOString().slice(0, 10))
  const recentIds = [...new Set(relief.filter(a => dayNum(a.g.date) <= dayNum(asOf) && dayNum(a.g.date) > dayNum(asOf) - 14).map(a => a.id))]
    .map(id => ({ id, p: sum(relief.filter(a => a.id === id && dayNum(a.g.date) <= dayNum(asOf) && dayNum(a.g.date) > dayNum(asOf) - 14), a => a.pitches ?? 0) }))
    .sort((a, b) => b.p - a.p).slice(0, 12).map(x => x.id)

  // ---- pressure by month
  const months = [...new Set(games.map(g => monthOf(g.date)))].sort()
  const prData = months.map(m => {
    const rows = relief.filter(a => monthOf(a.g.date) === m)
    return { m: MONTH_NAME(m), High: rows.filter(a => a.pr === 2).length, Medium: rows.filter(a => a.pr === 1).length, Low: rows.filter(a => a.pr === 0).length, n: rows.length }
  })

  // ---- handedness or pressure
  const lc = league?.clubs.find(c => c.teamId === teamId)
  const lgTot = league ? sum(league.clubs, c => c.n) : 0
  const lgObs = league && lgTot ? sum(league.clubs, c => c.obs * c.n) / lgTot : null
  const lgCh = league && lgTot ? sum(league.clubs, c => c.chance * c.n) / lgTot : null
  const lgHp = league ? sum(league.clubs, c => c.hpn) : 0
  const lgTop = league && lgHp ? sum(league.clubs, c => (c.top3 ?? 0) * c.hpn) / lgHp : null

  const Open = ({ t, l }: { t: TabKey; l: string }) => <button className="bp-open" style={{ marginTop: 12 }} onClick={() => onGo(t)}>{l} →</button>
  const tipM = { contentStyle: { borderRadius: 6, border: `1px solid ${C.lineStrong}`, fontSize: 12 }, cursor: { fill: C.soft } }

  return (
    <>
      <div className="bp-kgrid">
        {tiles.map(t => (
          <div key={t.l} className="bp-k">
            <div className="l">{t.l}</div>
            <div className="v num">{t.v}{t.rk && <small style={{ background: C.sand, color: C.body }}>{ord(t.rk.rank)} of {t.rk.of}</small>}</div>
            <Spark values={t.spark} label={t.sl} />
            <div className="s">{t.s}</div>
          </div>
        ))}
      </div>

      <Grid>
        <Panel wide kicker="Matchup notes" title={`The ${club} bullpen against the other 29`}
          q="Where does this bullpen rank among all 30 on the counts that settle fastest? Better is always to the right."
          tip={<>Each small dot is one club; the large tag is the <b>{club}</b>, coloured by where it ranks (orange top third, stone middle, blue bottom third). Tap any dot for the club and its sample.</>}
          how={['Rates that are better when lower (runs, walks, inherited runners scoring, blown saves) are turned around, so right always means better.', 'The short dark tick is the middle club (the median).', 'Each club’s whole relief line counts: every appearance by a pitcher who did not begin the game, for the club he pitched for that day.']}
          src="Source: MLB Stats API box scores, regular season, every relief appearance (bullpen_apps). Ranks among the clubs with the number.">
          {ranks.length ? <RankStrip rows={ranks} /> : <p className="bp-foot">The league numbers for this season are not loaded yet.</p>}
        </Panel>

        <Panel kicker="Usage & role" title={`Who got the late innings in ${lastM ? MONTH_NAME(lastM) : '–'}`}
          q="For the three late roles, how were last month's entries shared out?"
          tip="Bar length = entries in that role last month; each colour is one pitcher (the same pitcher keeps his colour on every bar)."
          numbers={<table><thead><tr><th>Role</th><th className="r">Entries</th><th>By pitcher</th></tr></thead><tbody>{lateRoles.map((R, i) => (
            <tr key={R.key}><td>{R.label}</td><td className="r num">{lateRows[i].length}</td><td>{[...new Set(lateRows[i].map(a => a.id))].map(id => `${lastName(byId.get(id)?.name ?? '')} ${lateRows[i].filter(a => a.id === id).length}`).join(' · ')}</td></tr>
          ))}</tbody></table>}>
          <Key items={[...named.map(id => [colorOf(id), byId.get(id)?.name ?? String(id)] as [string, string]), [OTHERS, 'Everyone else']]} />
          <HBars rows={lateRoles.map((R, i) => {
            const rows = lateRows[i], ids = named.filter(id => rows.some(a => a.id === id))
            const others = rows.filter(a => !named.includes(a.id)).length
            return {
              key: R.key, label: R.key === 'ninth' ? '9th+, ahead 1–3' : R.label.replace(', within 3 runs', ''), text: `${rows.length} entries`,
              tip: `${R.label}\n${rows.length} entries in ${lastM ? MONTH_NAME(lastM) : ''}`,
              parts: [...ids.map(id => {
                const k = rows.filter(a => a.id === id).length
                return { v: k, color: colorOf(id), tip: `${byId.get(id)?.name}\n${k} of ${rows.length} entries`, label: k >= 2 ? lastName(byId.get(id)?.name ?? '') : undefined }
              }), { v: others, color: OTHERS, tip: `Everyone else\n${others} of ${rows.length} entries` }],
            }
          })} />
          <Open t="roles" l="Roles month by month" />
        </Panel>

        <Panel kicker="How they win" title="Most-used relief handoffs"
          q="Which reliever-to-reliever handoffs did the club go to most, and how did those games end?"
          tip={`Bar length = times that handoff happened. Orange = the ${club} won that game, stone = lost.`}
          numbers={<table><thead><tr><th>Handoff</th><th className="r">Times</th><th className="r">Won–lost</th></tr></thead><tbody>{chains.map(e => <tr key={`${e.a}>${e.b}`}><td>{byId.get(e.a)?.name} → {byId.get(e.b)?.name}</td><td className="r num">{e.n}</td><td className="r num">{e.w}–{e.l}</td></tr>)}</tbody></table>}>
          <Key items={[[C.orange, `${club} won`], [C.stone, `${club} lost`]]} />
          {chains.length ? <HBars rows={chains.map(e => ({
            key: `${e.a}>${e.b}`, label: `${lastName(byId.get(e.a)?.name ?? '')} → ${lastName(byId.get(e.b)?.name ?? '')}`, text: `${e.n} times · ${e.w}–${e.l}`,
            tip: `${byId.get(e.a)?.name} → ${byId.get(e.b)?.name}\n${e.n} times · ${club} ${e.w}–${e.l}`, onClick: () => onSelect(e.b),
            parts: [{ v: e.w, color: C.orange, tip: `${club} won ${e.w}` }, { v: e.l, color: C.stone, tip: `${club} lost ${e.l}` }],
          }))} /> : <p className="bp-foot">No relief handoffs yet.</p>}
          <Open t="relay" l="The relay web" />
        </Panel>

        <Panel wide kicker="Availability" title={`The last 14 days of work, to ${asOf}`}
          q="Who has been throwing, and how much, in the two weeks up to the chosen date?"
          tip="Each square is one day; the darker, the more pitches. Blank columns are off days. The dashed line is the chosen date (change it in the right-hand column). Tap a square for the outing."
          src="Pitch counts from the MLB Stats API box score. A description of the work done, not a statement about whether anyone could pitch.">
          <HeatScale max={CAL_MAX} unit="pitches in a day" />
          <WorkCalendar games={games} byId={byId} ids={recentIds} from={from} to={asOf} mark={asOf} onSelect={onSelect} />
          <Open t="workload" l="The whole season’s workload" />
        </Panel>

        <Panel kicker="Situational" title="Pressure, month by month"
          q="How many relief entries came in tight late spots, and did that change through the season?"
          tip="Each bar is one month of relief entries, split by the pressure when the reliever came in (the lab’s plain rule, below)."
          numbers={<table><thead><tr><th>Month</th><th className="r">High</th><th className="r">Medium</th><th className="r">Low</th><th className="r">All</th></tr></thead><tbody>{prData.map(d => <tr key={d.m}><td>{d.m}</td><td className="r num">{d.High}</td><td className="r num">{d.Medium}</td><td className="r num">{d.Low}</td><td className="r num">{d.n}</td></tr>)}</tbody></table>}>
          <Key items={[[C.orangeText, 'High'], [C.orange, 'Medium'], [C.orangeBorder, 'Low']]} />
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={prData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid vertical={false} style={{ stroke: C.line }} />
                <XAxis dataKey="m" tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong} />
                <YAxis tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong} allowDecimals={false} />
                <Tooltip {...tipM} />
                <Bar dataKey="High" stackId="p" fill={C.orangeText} stroke={C.card} strokeWidth={1} isAnimationActive={false} />
                <Bar dataKey="Medium" stackId="p" fill={C.orange} stroke={C.card} strokeWidth={1} isAnimationActive={false} />
                <Bar dataKey="Low" stackId="p" fill={C.orangeBorder} stroke={C.card} strokeWidth={1} radius={[2, 2, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel kicker="Matchup notes" title="Handedness or pressure?"
          q={`Did ${club} relievers come in to face same-side hitters, and did the same few arms take the tight spots?`}
          tip="Dark tick = MLB as a whole; dot = this club. A dot right of the tick faced more same-side hitters, or gave more of its high-pressure work to its top 3 arms."
          how={['Same-side = of the first 3 batters each reliever faced, the share who batted on his side (lefty v lefty, righty v righty).', 'Lineup alone = that share if he had simply faced the opponent’s 9 starters; the gap between the two is the matchup the club went for.']}>
          {lc && lgObs != null && lgCh != null ? (
            <div className="bp-bullets" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
              {([['Same-side hitters, first 3 faced', lc.obs, lgObs, `${lc.n} relief entries · lineup alone ${pct(lc.chance)}`],
                ['Lineup alone would give', lc.chance, lgCh, 'the opponent’s 9 starters on his side'],
                ['High-pressure entries to the top 3 arms', lc.top3 ?? 0, lgTop ?? 0, `${lc.hpn} high-pressure entries`]] as [string, number, number, string][]).map(([l, v, m, s]) => (
                <div key={l} className="bp-bullet" style={{ borderTopColor: C.line, padding: '8px 12px' }}>
                  <div className="l">{l}</div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}><span className="v num" style={{ fontSize: 22 }}>{pct(v)}</span><span className="bp-foot">MLB {pct(m)} · {s}</span></div>
                  <div className="bp-btrack">
                    <span className="m" style={{ left: `${m * 100}%` }} data-tip={`MLB: ${pct(m)}`} />
                    <span className="me" style={{ left: `${v * 100}%`, background: v >= m ? C.orange : C.blue }} data-tip={`${club}: ${pct(v)}\n${s}`} />
                  </div>
                  <div className="bp-baxis"><span>0%</span><span>50%</span><span>100%</span></div>
                </div>
              ))}
            </div>
          ) : <p className="bp-foot">League numbers not loaded.</p>}
          <Open t="mlb" l="Against every club" />
        </Panel>
      </Grid>
    </>
  )
}
