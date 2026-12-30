'use client'

// src/components/lab-profile/MonthsView.tsx
//
// Profile tab 2, Month by month: a month chart and table, then the open month by pitch type, by location and game by game.
// `data.months[].games` is null when the viewer may not see game lines (decided on the server): nothing about them is sent.

import { useEffect, useRef, useState } from 'react'
import { C } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { labJson } from '@/lib/lab-log'
import { better, era, innings, matters, RATE, SAMPLE, shortDate, STAT, THIN, type Role, type StatKey } from '@/lib/lab-profile/stats'
import type { GameAb, MonthData, MonthGame, MonthsPayload } from '@/lib/lab-profile/data'   // types only
import { ColourKey, Definitions, ProfileStyles, Rate, ZoneMaps } from './parts'

const COLS: Record<Role, StatKey[]> = { pitching: ['woba', 'xwoba', 'k', 'bb', 'whiff', 'chase', 'hard'], hitting: ['woba', 'xwoba', 'avg', 'slg', 'k', 'bb', 'whiff', 'chase', 'hard'] }
/** A pitch type is ranked in a month only with this many plate appearances ended on it. A display line, not a point where xwOBA settles. */
const RANK_PA = 15
const words = (s: string) => { const t = s.replace(/_/g, ' '); return t[0].toUpperCase() + t.slice(1) }

export default function MonthsView({ data, playerId }: { data: MonthsPayload; playerId: number }) {
  const { role, months } = data
  const [stat, setStat] = useState<StatKey>('xwoba')
  // Opens on the latest month with a real sample.
  const [open, setOpen] = useState<number>(() => ([...months].reverse().find(m => m.a.pa >= 40) ?? months[months.length - 1]).key)
  const m = months.find(x => x.key === open) ?? months[0]
  const panel = useRef<HTMLDivElement>(null)
  const choose = (k: number) => { setOpen(k); panel.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
  return (
    <div className="lp">
      <ProfileStyles />
      <section className="lp-card">
        <h2>{data.season}, month by month</h2>
        <p className="lp-sub">Choose a stat, then tap a month to open it. Through {shortDate(data.through)}.</p>
        <div className="lp-chips" role="group" aria-label="Stat on the chart">{COLS[role].map(k => <button key={k} type="button" className="lp-chip" aria-pressed={k === stat} onClick={() => setStat(k)}>{STAT[k].label}</button>)}</div>
        <MonthChart data={data} stat={stat} open={m.key} onOpen={choose} />
        <p className="lp-sub" style={{ marginTop: 8 }}><b style={{ color: C.ink }}>{STAT[stat].label}:</b> {STAT[stat].what}</p>
        <div className="lp-scroll">
          <table>
            <thead><tr><th scope="col">Month</th><th scope="col">Games</th>{role === 'pitching' && <><th scope="col">Innings</th><th scope="col">ERA</th></>}<th scope="col">PA</th>{role === 'hitting' && <th scope="col">HR</th>}{COLS[role].map(k => <th key={k} scope="col">{STAT[k].label}</th>)}</tr></thead>
            <tbody>
              <tr className="base"><td>Season</td><td>{months.reduce((t, x) => t + x.nGames, 0)}</td>{role === 'pitching' && <><td>{data.box ? innings(data.box.outs) : '–'}</td><td>{era(data.box)}</td></>}<td>{data.a.pa}</td>{role === 'hitting' && <td>{data.a.hr}</td>}{COLS[role].map(k => <td key={k}><Rate a={data.a} k={k} role={role} /></td>)}</tr>
              {months.map(x => (
                <tr key={x.key} className={x.key === m.key ? 'on' : ''}>
                  <td><button type="button" className="lp-pick" aria-pressed={x.key === m.key} onClick={() => choose(x.key)}>{x.label}</button></td>
                  <td>{x.nGames}</td>{role === 'pitching' && <><td>{x.box ? innings(x.box.outs) : '–'}</td><td>{era(x.box)}</td></>}<td>{x.a.pa}</td>{role === 'hitting' && <td>{x.a.hr}</td>}
                  {COLS[role].map(k => <td key={k}><Rate a={x.a} k={k} base={data.a} role={role} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ColourKey than="his season" />
        <Definitions keys={COLS[role]} />
      </section>

      <div ref={panel} style={{ scrollMarginTop: 72 }} className="lp">
        <div className="lp-chips" role="group" aria-label="Open month">{months.map(x => <button key={x.key} type="button" className="lp-chip" aria-pressed={x.key === m.key} onClick={() => setOpen(x.key)}>{x.label}</button>)}</div>
        <PitchPanel data={data} m={m} />
        <div className="lp-two" style={{ alignItems: 'start' }}>
        <section className="lp-card" style={{ position: 'sticky', top: 72 }}>
          <h2>{m.label} by location</h2>
          <p className="lp-sub">{m.label} beside his season</p>
          <ZoneMaps role={role} maps={[{ title: m.label, zones: m.zones, n: m.a.n }, { title: 'Season', zones: data.zones, n: data.a.n }]} />
        </section>
        <Games key={m.key} m={m} data={data} playerId={playerId} />
        </div>
      </div>
      <p className="lp-src">Pitch-by-pitch data: Baseball Savant. Innings and earned runs: MLB Stats API. One month is a small sample; the PA column shows how small. Colours compare with his own season, which includes that month. Intentional walks are not counted. wOBA here uses Statcast’s run weight for each event, so it can differ by a few points from the season figure on the Snapshot.</p>
    </div>
  )
}

function MonthChart({ data, stat, open, onOpen }: { data: MonthsPayload; stat: StatKey; open: number; onOpen: (k: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(900)
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(e => setW(Math.max(280, Math.round(e[0].contentRect.width)))); ro.observe(el); return () => ro.disconnect() }, [])
  const H = 200, T = 32, B = 44
  const pts = data.months.map((m, i) => ({ m, x: ((i + 0.5) / data.months.length) * W, v: RATE[stat](m.a), thin: SAMPLE[stat].n(m.a) < THIN[stat] }))
  const season = RATE[stat](data.a)
  const vs = [...pts.filter(p => p.v != null).map(p => p.v!), ...(season != null ? [season] : [])]
  if (!vs.length || season == null) return <div className="lp-empty" style={{ marginTop: 12 }}>No {STAT[stat].label} to show.</div>
  const lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo) * 0.15 || 0.01
  const y = (v: number) => T + (1 - (v - (lo - pad)) / (hi - lo + pad * 2)) * (H - T - B)
  const line = pts.filter(p => p.v != null)
  return (
    <div ref={box} style={{ marginTop: 12 }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${STAT[stat].label} by month`} style={{ display: 'block', maxWidth: '100%' }}>
        <line x1={0} x2={W} y1={y(season)} y2={y(season)} stroke={C.mute} strokeWidth={1} strokeDasharray="4 4" />
        <text x={0} y={y(season) - 5} fontSize={11} fill={C.mute}>Season {STAT[stat].fmt(season)}</text>
        <polyline points={line.map(p => `${p.x},${y(p.v!)}`).join(' ')} fill="none" stroke={C.stone} strokeWidth={2} />
        {pts.map(p => {
          const on = p.m.key === open, d = p.v == null || p.thin || !matters(stat, p.v - season) ? 0 : better(data.role, stat, p.v - season)
          return (
            <g key={p.m.key} role="button" tabIndex={0} aria-label={`Open ${p.m.label}: ${p.v == null ? 'no data' : STAT[stat].fmt(p.v)}`} aria-pressed={on} style={{ cursor: 'pointer' }} onClick={() => onOpen(p.m.key)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(p.m.key) } }}>
              <rect x={p.x - W / data.months.length / 2} y={0} width={W / data.months.length} height={H} rx={6} fill={on ? C.orangeTint : 'transparent'} fillOpacity={on ? 0.7 : 0} />
              {p.v != null && <>
                <circle cx={p.x} cy={y(p.v)} r={on ? 7 : 5} fill={p.thin ? C.card : d > 0 ? C.good : d < 0 ? C.bad : C.stone} stroke={p.thin ? C.stone : C.card} strokeWidth={2} />
                <text x={p.x} y={y(p.v) - 12} textAnchor="middle" fontSize={13} fontWeight={800} fill={p.thin ? C.faint : C.ink} stroke={on ? C.orangeTint : C.card} strokeWidth={4} paintOrder="stroke">{STAT[stat].fmt(p.v)}</text>
              </>}
              <text x={p.x} y={H - 22} textAnchor="middle" fontSize={12} fontWeight={on ? 800 : 700} fill={on ? C.orangeText : C.body}>{W < 480 ? p.m.label.slice(0, 3) : p.m.label}</text>
              <text x={p.x} y={H - 7} textAnchor="middle" fontSize={11} fill={C.mute}>{p.m.a.pa} PA</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function PitchPanel({ data, m }: { data: MonthsPayload; m: MonthData }) {
  const { role } = data
  const season = (k: string) => data.pitches.find(p => p.key === k)?.a
  const diff = (k: string, v: number | null) => { const s = season(k), b = s ? RATE.xwoba(s) : null; return v == null || b == null ? 0 : v - b }
  const rows = m.pitches.map(p => ({ ...p, v: RATE.xwoba(p.a), d: diff(p.key, RATE.xwoba(p.a)), ranked: p.a.den >= RANK_PA }))
  const sign = role === 'pitching' ? 1 : -1
  const ranked = rows.filter(r => r.ranked).sort((a, b) => sign * (a.d - b.d))
  const same = (r: (typeof rows)[number]) => !matters('xwoba', r.d)
  const parts: [string, typeof rows][] = [
    ['Better than his season', ranked.filter(r => !same(r) && better(role, 'xwoba', r.d) > 0)],
    ['Close to his season (within .015)', ranked.filter(same)],
    ['Worse than his season', ranked.filter(r => !same(r) && better(role, 'xwoba', r.d) < 0)],
    [`Too few to rank (under ${RANK_PA} PA)`, rows.filter(r => !r.ranked).sort((a, b) => b.a.n - a.a.n)],
  ]
  const cols: StatKey[] = ['avg', 'slg', 'whiff', 'chase', 'hard']
  return (
    <section className="lp-card">
      <h2>{m.label} by pitch</h2>
      <p className="lp-sub">{role === 'pitching' ? 'Each pitch he threw' : 'Each pitch he saw'}, against the same pitch over his season. Ordered by the change in xwOBA.</p>
      <div className="lp-scroll">
        <table>
          <thead><tr><th scope="col">Pitch</th><th scope="col">Pitches</th><th scope="col">Share</th><th scope="col">PA</th><th scope="col">xwOBA</th><th scope="col">His season</th><th scope="col">Change</th>{cols.map(k => <th key={k} scope="col">{STAT[k].label}</th>)}</tr></thead>
          {parts.filter(p => p[1].length).map(([title, rs]) => (
            <tbody key={title}>
              <tr className="grp"><td colSpan={12}>{title}</td></tr>
              {rs.map(r => {
                const s = season(r.key), sv = s ? RATE.xwoba(s) : null
                return (
                  <tr key={r.key}>
                    <td><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: pitchColor(r.key), marginRight: 8 }} />{r.label}</td>
                    <td>{r.a.n}</td><td>{Math.round((100 * r.a.n) / m.a.n)}%</td><td>{r.a.pa}</td>
                    <td style={{ color: r.ranked ? C.ink : C.faint }}>{r.v == null ? '–' : STAT.xwoba.fmt(r.v)}</td><td>{sv == null ? '–' : STAT.xwoba.fmt(sv)}</td>
                    <td>{r.v == null || sv == null ? '–' : <span className={`lp-cell ${!r.ranked ? 'thin' : same(r) ? '' : better(role, 'xwoba', r.d) > 0 ? 'up' : 'down'}`}>{Math.abs(r.d) < 0.0005 ? '' : r.d > 0 ? '+' : '−'}{Math.abs(r.d).toFixed(3).replace(/^0/, '')}</span>}</td>
                    {cols.map(k => <td key={k}><Rate a={r.a} k={k} base={s} role={role} /></td>)}
                  </tr>
                )
              })}
            </tbody>
          ))}
        </table>
      </div>
      <ColourKey than="the same pitch over his season" />
    </section>
  )
}

function Games({ m, data, playerId }: { m: MonthData; data: MonthsPayload; playerId: number }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <section className="lp-card">
      <h2>{m.label}, game by game</h2>
      {!m.games ? (
        <>
          <p className="lp-sub">{m.nGames} games. Included with Pro, or as today’s free look at one player:</p>
          <ul style={{ margin: '0 0 12px', paddingLeft: 20, fontSize: 13, color: C.body, lineHeight: 1.7 }}><li>Every game that month, with its line</li><li>Every at-bat in the game</li><li>Every pitch: type, speed, count and result</li></ul>
          <a href="/pricing" className="lp-pick">See Pro</a>
        </>
      ) : (
        <>
          <p className="lp-sub">Tap a game to see every at-bat and pitch</p>
          {m.games.map(g => (
            <div key={g.g} style={{ borderTop: `1px solid ${C.line}` }}>
              <button type="button" className="lp-game" aria-expanded={open === g.g} onClick={() => setOpen(open === g.g ? null : g.g)}>
                <b>{shortDate(g.date)}</b><span>{g.opp || '–'}</span><span style={{ color: C.body, gridColumn: 'auto' }}>{line(data.role, g)}</span><span aria-hidden="true" style={{ color: C.orangeText }}>{open === g.g ? '–' : '+'}</span>
              </button>
              {open === g.g && <Game role={data.role} playerId={playerId} game={g.g} />}
            </div>
          ))}
        </>
      )}
    </section>
  )
}
function line(role: Role, g: MonthGame): string {
  const x = RATE.xwoba(g.a), xs = x == null ? '' : ` · xwOBA ${STAT.xwoba.fmt(x)}`
  if (role === 'pitching') return g.box ? `${innings(g.box.outs)} IP, ${g.box.er} ER, ${g.box.h} H, ${g.box.k} K, ${g.box.bb} BB${xs}` : `${g.a.n} pitches, ${g.a.k} K, ${g.a.bb} BB${xs}`
  return `${g.a.h}-for-${g.a.ab}${g.a.hr ? `, ${g.a.hr} HR` : ''}${g.a.bb ? `, ${g.a.bb} BB` : ''}${g.a.k ? `, ${g.a.k} K` : ''}${xs}`
}

function Game({ role, playerId, game }: { role: Role; playerId: number; game: number }) {
  const [s, set] = useState<{ abs?: GameAb[]; err?: string } | null>(null)
  useEffect(() => {
    let live = true
    // Read on tap through the labs' shared request cache, so opening the same game twice asks once. Nothing is requested while the page renders.
    labJson<{ abs?: GameAb[]; error?: string }>(`/api/lab/profile-game?role=${role}&id=${playerId}&game=${game}`)
      .then(j => { if (live) set(j.abs ? { abs: j.abs } : { err: j.error === 'Pro required' ? 'This game needs Pro or today’s free look.' : 'This game did not load. Close it and open it again.' }) })
      .catch(() => { if (live) set({ err: 'This game did not load. Check the connection and open it again.' }) })
    return () => { live = false }
  }, [role, playerId, game])
  if (!s) return <p className="lp-sub">Loading…</p>
  if (s.err) return <p className="lp-sub" role="alert">{s.err}</p>
  return (
    <div style={{ paddingBottom: 12 }}>
      {s.abs!.map(a => (
        <div key={a.ab} className="lp-ab">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}><span style={{ color: C.mute }}>Inning {a.inning ?? '–'}</span><b>{a.opp}</b><span>{words(a.result)}</span>{a.exit != null && <span style={{ color: C.body }}>{a.exit.toFixed(1)} mph{a.la != null ? `, ${Math.round(a.la)}°` : ''}</span>}{a.xwoba != null && <span style={{ color: C.mute }}>xwOBA {STAT.xwoba.fmt(a.xwoba)}</span>}</div>
          <div className="lp-abp">{a.pitches.map((p, i) => <span key={i}><i style={{ background: pitchColor(p.pt) }} />{p.count} {pitchLabel(p.pt)} {p.velo?.toFixed(0) ?? ''} · {words(p.call)}</span>)}</div>
        </div>
      ))}
    </div>
  )
}
