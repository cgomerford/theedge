'use client'

// src/components/bullpen/tabs/RolesTab.tsx
//
// Bullpen Lab, club level: "Who got which innings, month by month, and when did that change?" As charts (George, 2026-12-10):
//   Role timeline: one lane per reliever, a dot per relief entry by date, coloured by the role it fit (plain rules in model.ts ROLES), ringed
//   when it met the High pressure rule.
//   One role by month: stacked bars of the chosen role's entries by pitcher (top 3 named, the rest as one).
//   Lead arm by month: who took the most entries in that role each month, and the months it switched.
//   Each reliever's role mix: his entries split by role, so specialists and swing arms stand out.
// Counts only; the matrix table sits under "Show the numbers".

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { C } from '@/components/team/ui'
import { Grid, HBars, Key, Panel, OTHERS, SERIES, useWidth } from '../charts'
import { dayNum, lastName, MONTH_NAME, monthOf, ord, marginTxt, PR_NAME, ROLES, type App, type Game, type Node, type RoleKey } from '../model'

// One role per entry for the timeline (first rule that fits), in this order. High pressure is shown as a ring, on top of the role.
const CATS = [
  { label: '9th or later, ahead 1–3', test: ROLES[0].test, color: C.orangeText },
  { label: '8th, within 3', test: ROLES[1].test, color: C.orange },
  { label: '7th, within 3', test: ROLES[2].test, color: C.blue },
  { label: '6th or earlier', test: ROLES[4].test, color: C.stone },
  { label: '7th or later, other scores', test: (_a: App) => true, color: C.lineStrong },
] as const
const catOf = (a: App) => CATS.findIndex(c => c.test(a))
const dateOf = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10)

export default function RolesTab({ games, byId, club, role, onRole, onSelect }: {
  games: Game[]; byId: Map<number, Node>; club: string; role: RoleKey; onRole: (r: RoleKey) => void; onSelect: (id: number) => void
}) {
  const R = ROLES.find(r => r.key === role) ?? ROLES[0]
  const relief = games.flatMap(g => g.p.filter(a => !a.gs))
  const months = [...new Set(games.map(g => monthOf(g.date)))].sort()
  const entries = relief.filter(a => R.test(a))
  const cell = new Map<string, number>(), byMonth = new Map<string, number>()
  for (const a of entries) {
    const m = monthOf(a.g.date)
    cell.set(`${a.id}|${m}`, (cell.get(`${a.id}|${m}`) ?? 0) + 1)
    byMonth.set(m, (byMonth.get(m) ?? 0) + 1)
  }
  const arms = [...new Set(entries.map(a => a.id))].map(id => ({ id, n: entries.filter(a => a.id === id).length })).sort((a, b) => b.n - a.n)
  const named = arms.slice(0, 3).map(x => x.id)
  const colorOf = (id: number | null) => { const i = id == null ? -1 : named.indexOf(id); return i < 0 ? OTHERS : SERIES[i] }
  const lead = new Map(months.map(m => {
    const top = arms.map(x => ({ id: x.id, n: cell.get(`${x.id}|${m}`) ?? 0 })).sort((a, b) => b.n - a.n)[0]
    return [m, top && top.n > 0 ? top : null] as const
  }))
  const changes = months.flatMap((m, i) => {
    const prev = i ? lead.get(months[i - 1]) : null, cur = lead.get(m)
    if (!i || !cur || !prev || cur.id === prev.id) return []
    const first = entries.filter(a => a.id === cur.id && monthOf(a.g.date) === m).map(a => a.g).sort((a, b) => a.date.localeCompare(b.date))[0]
    return [{ m, from: prev.id, to: cur.id, first }]
  })
  const byMonthData = months.map(m => {
    const row: Record<string, number | string> = { m: MONTH_NAME(m) }
    named.forEach(id => { row[String(id)] = cell.get(`${id}|${m}`) ?? 0 })
    row.others = (byMonth.get(m) ?? 0) - named.reduce((s, id) => s + (cell.get(`${id}|${m}`) ?? 0), 0)
    return row
  })

  // timeline lanes: the 12 relievers with the most relief entries
  const lanes = [...new Set(relief.map(a => a.id))].map(id => ({ id, rows: relief.filter(a => a.id === id) }))
    .filter(x => !byId.get(x.id)?.pos).sort((a, b) => b.rows.length - a.rows.length).slice(0, 12)
  const [ref, w] = useWidth<HTMLDivElement>()
  const d0 = games.length ? dayNum(games[0].date) : 0, d1 = games.length ? dayNum(games[games.length - 1].date) : 1
  const narrow = w > 0 && w < 600, L = narrow ? 84 : 132, rh = 26, top = 18
  const W = Math.max(narrow ? 640 : 600, w || 900), plotW = W - L - 12
  const X = (d: number) => L + ((d - d0) / Math.max(1, d1 - d0)) * plotW

  const mix = lanes.slice(0, 12)

  return (
    <Grid>
      <Panel wide kicker="Usage & role" title="Every relief entry, by date and role"
        q={`When did each ${club} reliever pitch, and in what kind of spot?`}
        tip="One lane per reliever (most entries at the top); each dot is one relief entry, coloured by the role it fit. A dark ring = the High pressure rule. Tap a dot for the game, a name to follow him."
        how={['Roles are plain rules on the inning and score when he came in, not the club’s own labels. An entry takes the first rule it fits, in the order of the key.', 'Watch for a lane whose colour changes part-way through the season: that is a role change.']}>
        <Key items={[...CATS.map(c => [c.color, c.label, 'dot'] as [string, string, 'dot']), [C.ink, 'High pressure', 'ring']]} />
        <div ref={ref} className="bp-scroll">
          <svg width={W} height={top + lanes.length * rh + 4} className="bp-svg" role="img" aria-label="Relief entries by date and role">
            {months.map(m => { const d = dayNum(`${m}-01`) < d0 ? d0 : dayNum(`${m}-01`); return (
              <g key={m}><line x1={X(d)} x2={X(d)} y1={top - 4} y2={top + lanes.length * rh} style={{ stroke: C.line }} />
                <text x={X(d) + 3} y={11} fontSize={10} fontWeight={700} style={{ fill: C.mute }}>{MONTH_NAME(m)}</text></g>
            ) })}
            {lanes.map((ln, i) => {
              const y = top + i * rh + rh / 2, n = byId.get(ln.id)
              return (
                <g key={ln.id}>
                  <line x1={L} x2={L + plotW} y1={y} y2={y} style={{ stroke: C.line }} />
                  <text x={0} y={y + 4} fontSize={11} fontWeight={700} style={{ fill: C.ink, cursor: 'pointer' }} onClick={() => onSelect(ln.id)}>
                    {narrow ? lastName(n?.name ?? '') : n?.name} <tspan style={{ fill: C.mute }} fontWeight={600}>{n?.hand}</tspan>
                  </text>
                  {ln.rows.map((a, k) => {
                    const c = CATS[catOf(a)]
                    return <circle key={k} cx={X(dayNum(a.g.date))} cy={y} r={5} strokeWidth={a.pr === 2 ? 2 : 1}
                      style={{ fill: c.color, stroke: a.pr === 2 ? C.ink : C.card }}
                      data-tip={`${n?.name} · ${a.g.date} v ${a.g.opp}\nIn: ${ord(a.inn)}, ${a.outsIn} out, ${marginTxt(a.margin)}${a.ir ? `, ${a.ir} on` : ''}\n${c.label}${a.pr != null ? ` · ${PR_NAME[a.pr]} pressure` : ''}\n${a.outs / 3 >= 1 ? Math.floor(a.outs / 3) : 0}.${a.outs % 3} IP · ${a.r} R · ${a.k} K${a.sv ? ' · SV' : ''}${a.hld ? ' · HLD' : ''}${a.bs ? ' · BS' : ''}`} />
                  })}
                </g>
              )
            })}
          </svg>
        </div>
      </Panel>

      <Panel wide title={`${R.label}: who got it`} kicker="What changed"
        q="Choose a role; each bar is one month of entries in it, split by pitcher."
        head={<div className="bp-fchips">{ROLES.map(r => <button key={r.key} className={`bp-fchip ${r.key === role ? 'on' : ''}`} onClick={() => onRole(r.key)}>{r.label.split(',')[0]}</button>)}</div>}
        tip={<>{entries.length} relief entries fit this role. The three arms with the most keep their colours; everyone else is stone. {changes.length === 0 ? 'The same arm led every month.' : <>Lead arm changed: {changes.map(c => `${MONTH_NAME(c.m)} (${byId.get(c.to)?.name}, after ${lastName(byId.get(c.from)?.name ?? '')}${c.first ? `; first: ${c.first.date} v ${c.first.opp}` : ''})`).join(' · ')}.</>}</>}
        numbers={entries.length ? (
          <table className="bp-mx">
            <thead><tr><th>Pitcher</th>{months.map(m => <th key={m} className="bp-c">{MONTH_NAME(m)}</th>)}<th className="r">Season</th></tr></thead>
            <tbody>
              {arms.slice(0, 14).map(x => (
                <tr key={x.id}><td className="bp-who" onClick={() => onSelect(x.id)}>{byId.get(x.id)?.name ?? x.id}</td>
                  {months.map(m => <td key={m} className="bp-c">{cell.get(`${x.id}|${m}`) || ''}</td>)}<td className="r num">{x.n}</td></tr>
              ))}
              <tr><td style={{ fontWeight: 700, color: C.mute }}>All {club}</td>{months.map(m => <td key={m} className="bp-c" style={{ color: C.mute }}>{byMonth.get(m) ?? 0}</td>)}<td className="r num">{entries.length}</td></tr>
            </tbody>
          </table>
        ) : undefined}
        >
        {entries.length === 0 ? <p className="bp-foot">No {club} relief entries fit this role.</p> : <>
          <Key items={[...named.map(id => [colorOf(id), byId.get(id)?.name ?? String(id)] as [string, string]), [OTHERS, 'Everyone else']]} />
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byMonthData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid vertical={false} style={{ stroke: C.line }} />
                <XAxis dataKey="m" tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong} />
                <Tooltip contentStyle={{ borderRadius: 6, border: `1px solid ${C.lineStrong}`, fontSize: 12 }} cursor={{ fill: C.soft }} />
                {named.map(id => <Bar key={id} dataKey={String(id)} name={byId.get(id)?.name ?? String(id)} stackId="r" fill={colorOf(id)} stroke={C.card} strokeWidth={1} isAnimationActive={false} />)}
                <Bar dataKey="others" name="Everyone else" stackId="r" fill={OTHERS} stroke={C.card} strokeWidth={1} radius={[2, 2, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="bp-mh" style={{ marginTop: 12 }}>The lead arm each month · an orange top edge marks a month it changed</div>
          <div className="bp-ribbon">
          {months.map(m => {
            const ld = lead.get(m), tot = byMonth.get(m) ?? 0, changed = changes.some(c => c.m === m)
            const col = colorOf(ld?.id ?? null)
            return (
              <div key={m} style={{ flex: 1, background: ld ? `color-mix(in srgb, ${col} 22%, ${C.card})` : C.sand, borderTop: `4px solid ${changed ? C.orangeText : ld ? col : C.line}` }}
                data-tip={ld ? `${MONTH_NAME(m)}: ${byId.get(ld.id)?.name}\n${ld.n} of ${tot} entries in this role${changed ? '\nLead arm changed this month' : ''}` : `${MONTH_NAME(m)}: no entries`}>
                <small style={{ color: C.mute, fontWeight: 800 }}>{MONTH_NAME(m)}</small>
                <b>{ld ? lastName(byId.get(ld.id)?.name ?? '') : '–'}</b>
                <small className="num" style={{ color: C.body }}>{ld ? `${ld.n} of ${tot}` : '0'}</small>
              </div>
            )
          })}
        </div>
        </>}
      </Panel>

      <Panel kicker="Usage & role" title="Each reliever’s role mix"
        q="Is he a one-role arm, or used all over the game?"
        tip="Each bar is one reliever’s season of relief entries, split by role (same colours as the timeline). Tap a name to follow him."
        src="Roles are plain rules on the inning and the club’s margin when he came in (model.ts), not the club’s own labels.">
        <HBars pct100 rows={mix.map(ln => {
          const n = byId.get(ln.id)
          return {
            key: ln.id, label: n?.name ?? ln.id, text: `${ln.rows.length} entries`, onClick: () => onSelect(ln.id),
            tip: `${n?.name}\n${ln.rows.length} relief entries`, thin: ln.rows.length < 10,
            parts: CATS.map((c, i) => { const k = ln.rows.filter(a => catOf(a) === i).length; return { v: k, color: c.color, tip: `${n?.name}: ${c.label}\n${k} of ${ln.rows.length} entries` } }),
          }
        })} />
      </Panel>
    </Grid>
  )
}

export { dateOf }
