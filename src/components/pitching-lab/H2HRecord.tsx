'use client'

// src/components/pitching-lab/H2HRecord.tsx
//
// H2H record view (George, 2026-12-22): his line against every player, every club and at every ballpark. A row opens underneath itself:
// club or park → the players → the games → every plate appearance, pitch by pitch. Lines are sums of the compact matchup rows MatchupLab
// loads; pitch detail is fetched for one player only when his row is opened. xwOBA is coloured only at or above the H2H sample floor.

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { TeamMark } from '@/components/home/Logo'
import PlayerPhoto from '@/components/lab-profile/PlayerPhoto'
import { C } from '@/components/team/ui'
import { pitchColor } from '@/lib/mlb'
import { MIN_SAMPLE } from '@/lib/min-sample'
import { MLB_TEAMS } from '@/lib/teams'
import { batterAsPitchLog, labJson } from '@/lib/lab-log'
import type { BatterPitchLog } from '@/lib/batter-pitch-log'
import type { PitcherPitchLog, RawPitch } from '@/lib/pitcher-pitch-log'
import { buildPAs, label, resCode, resWord, type PA } from './h2hPA'
import { f3, lineOf, pc, slgOfLine, toneOf, type H2HGame, type H2HOpp, type Line } from './h2hShared'

type Role = 'pitcher' | 'batter'
type Mode = 'players' | 'clubs' | 'parks'
export type H2HFocus = { mode: 'players' | 'clubs'; id: number; n: number }
type GameInfo = { away: number; home: number; venueId: number | null; venue: string }
type Log = PitcherPitchLog | 'loading' | 'error'
type Group = { key: string; name: string; icon: React.ReactNode; line: Line; games: H2HGame[] }
type Col = { k: string; h: string; v: (l: Line) => number | null; f: (l: Line) => string; wide?: boolean }

const COLS: Col[] = [
  { k: 'g', h: 'G', v: l => l.games, f: l => String(l.games), wide: true },
  { k: 'pa', h: 'PA', v: l => l.pa, f: l => String(l.pa) },
  { k: 'h', h: 'H', v: l => l.agg.hits, f: l => String(l.agg.hits) },
  { k: 'hr', h: 'HR', v: l => l.hr, f: l => String(l.hr) },
  { k: 'bb', h: 'BB', v: l => l.bb, f: l => String(l.bb), wide: true },
  { k: 'k', h: 'K', v: l => l.k, f: l => String(l.k) },
  { k: 'avg', h: 'AVG', v: l => l.avg, f: l => f3(l.avg) },
  { k: 'slg', h: 'SLG', v: slgOfLine, f: l => f3(slgOfLine(l)), wide: true },
  { k: 'xw', h: 'xwOBA', v: l => l.xw, f: l => f3(l.xw) },
]

const club = (id: number | null) => MLB_TEAMS.find(t => t.id === id) ?? null
const Mark = ({ id }: { id: number | null }) => { const t = club(id); return t ? <TeamMark id={t.id} abbr={t.abbrev} size={22} /> : null }
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const words = (g: H2HGame) => [`${g.agg.hits} for ${g.agg.ab}`, g.hr ? `${g.hr} HR` : '', g.bb ? `${g.bb} BB` : '', g.k ? `${g.k} K` : ''].filter(Boolean).join(' · ')

export default function H2HRecord({ opps, games, role, subjectId, scope, season, usual, focus }: {
  opps: H2HOpp[]; games: Record<number, GameInfo>; role: Role; subjectId: number; scope: 'season' | 'career'; season: number; usual: Line; focus: H2HFocus | null
}) {
  const who = role === 'pitcher' ? 'Hitter' : 'Pitcher'
  const [mode, setMode] = useState<Mode>('players')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [sort, setSort] = useState<{ k: string; up: boolean }>({ k: 'pa', up: false })
  const [all, setAll] = useState(false)
  const [logs, setLogs] = useState<Record<number, Log>>({})
  const wrap = useRef<HTMLDivElement>(null)
  const toggle = (k: string) => setOpen(o => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n })

  useEffect(() => {
    if (!focus) return
    const key = focus.mode === 'players' ? `p${focus.id}` : `c${focus.id}`
    setMode(focus.mode); setOpen(new Set([key]))
    if (focus.mode === 'players') { setAll(true); load(focus.id) }
    setTimeout(() => wrap.current?.querySelector(`[data-k="${key}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60)
  }, [focus?.n]) // eslint-disable-line react-hooks/exhaustive-deps

  // pitch-by-pitch for one player, once
  function load(id: number) {
    if (logs[id] && logs[id] !== 'error') return
    setLogs(m => ({ ...m, [id]: 'loading' }))
    const url = role === 'pitcher'
      ? `/api/mlb/pitch-log?playerId=${subjectId}&season=${season}&range=${scope}&batterId=${id}`
      : `/api/mlb/batter-pitch-log?batterId=${subjectId}&season=${season}&range=${scope}&pitcherId=${id}`
    labJson(url).then(j => setLogs(m => ({ ...m, [id]: j.error ? 'error' : role === 'pitcher' ? j : batterAsPitchLog(j as BatterPitchLog) })))
      .catch(e => { console.error('[H2HRecord.load] failed:', e); setLogs(m => ({ ...m, [id]: 'error' })) })
  }

  const col = COLS.find(c => c.k === sort.k) ?? COLS[1]
  const order = <T extends { line: Line }>(xs: T[]) => [...xs].sort((a, b) => ((col.v(a.line) ?? -1) - (col.v(b.line) ?? -1)) * (sort.up ? 1 : -1) || b.line.pa - a.line.pa)

  const players = useMemo(() => opps.map(o => ({ o, games: o.games, line: lineOf(o.games) })).filter(x => x.line.pa > 0), [opps])
  const groups = useMemo<Group[]>(() => {
    const m = new Map<string, { name: string; icon: React.ReactNode; games: H2HGame[] }>()
    for (const o of opps) for (const g of o.games) {
      const info = games[g.g]
      const key = mode === 'clubs' ? (g.team != null ? `c${g.team}` : null) : info ? `v${info.venueId ?? info.venue}` : null
      if (!key) continue
      if (!m.has(key)) m.set(key, mode === 'clubs' ? { name: club(g.team)?.name ?? 'Other club', icon: <Mark id={g.team} />, games: [] } : { name: info!.venue, icon: <Mark id={info!.home} />, games: [] })
      m.get(key)!.games.push(g)
    }
    // a club's or a park's "games" are its distinct games, not one per player met
    return [...m].map(([key, x]) => ({ key, ...x, line: { ...lineOf(x.games), games: new Set(x.games.map(g => g.g)).size } }))
  }, [opps, games, mode])

  const head = (
    <thead><tr>
      <th className="hr-name">{mode === 'players' ? who : mode === 'clubs' ? 'Club' : 'Ballpark'}</th>
      {COLS.map(c => (
        <th key={c.k} className={c.wide ? 'hr-wide' : undefined} aria-sort={sort.k === c.k ? (sort.up ? 'ascending' : 'descending') : 'none'}>
          <button type="button" onClick={() => setSort(s => ({ k: c.k, up: s.k === c.k ? !s.up : false }))}>{c.h}{sort.k === c.k ? (sort.up ? ' ↑' : ' ↓') : ''}</button>
        </th>
      ))}
    </tr></thead>
  )
  const cells = (l: Line) => {
    const t = toneOf(l, usual, 'xw', role)
    return COLS.map(c => <td key={c.k} className={c.wide ? 'hr-wide' : undefined} style={c.k === 'xw' ? { fontWeight: 800, color: t === 'good' ? C.orangeText : t === 'bad' ? C.blueText : undefined } : undefined}>{c.f(l)}</td>)
  }

  const playerRow = (x: { o: H2HOpp; games: H2HGame[]; line: Line }, key: string, depth: number) => {
    const isOpen = open.has(key), thin = x.line.pa < MIN_SAMPLE.h2hPA
    const flip = () => { toggle(key); if (!isOpen) load(x.o.id) }
    return (
      <Fragment key={key}>
        <tr className={`hr-row${isOpen ? ' on' : ''}${thin ? ' thin' : ''}`} data-k={key} onClick={flip}>
          <td className="hr-name"><button type="button" aria-expanded={isOpen} onClick={e => { e.stopPropagation(); flip() }} style={{ paddingLeft: depth * 16 }}><i>{isOpen ? '−' : '+'}</i><PlayerPhoto id={x.o.id} name={x.o.name} size={36} color={C.stone} /><span>{x.o.name}</span></button></td>
          {cells(x.line)}
        </tr>
        {isOpen && <tr className="hr-detail"><td colSpan={COLS.length + 1}><Meetings key={key} games={x.games} info={games} log={logs[x.o.id]} retry={() => load(x.o.id)} who={x.o.name} /></td></tr>}
      </Fragment>
    )
  }

  const shownPlayers = order(players)
  return (
    <div className="hr" ref={wrap}>
      <style>{CSS}</style>
      <div className="hr-top">
        <div role="group" aria-label="Record against" className="hr-seg">
          {([['players', `${who}s`], ['clubs', 'Clubs'], ['parks', 'Ballparks']] as [Mode, string][]).map(([k, l]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => { setMode(k); setOpen(new Set()) }}>{l}</button>)}
        </div>
        <span>Tap a row to open it. Tap a heading to sort.</span>
      </div>
      <div className="hr-scroll">
        <table>
          {head}
          <tbody>
            {mode === 'players'
              ? (all ? shownPlayers : shownPlayers.slice(0, 25)).map(x => playerRow(x, `p${x.o.id}`, 0))
              : order(groups).map(gr => {
                const isOpen = open.has(gr.key), ids = new Set(gr.games.map(g => g))
                return (
                  <Fragment key={gr.key}>
                    <tr className={`hr-row${isOpen ? ' on' : ''}${gr.line.pa < MIN_SAMPLE.h2hPA ? ' thin' : ''}`} data-k={gr.key} onClick={() => toggle(gr.key)}>
                      <td className="hr-name"><button type="button" aria-expanded={isOpen} onClick={e => { e.stopPropagation(); toggle(gr.key) }}><i>{isOpen ? '−' : '+'}</i>{gr.icon}<span>{gr.name}</span></button></td>
                      {cells(gr.line)}
                    </tr>
                    {isOpen && order(opps.map(o => { const gs = o.games.filter(g => ids.has(g)); return { o, games: gs, line: lineOf(gs) } }).filter(x => x.line.pa > 0)).map(x => playerRow(x, `${gr.key}:${x.o.id}`, 1))}
                  </Fragment>
                )
              })}
          </tbody>
        </table>
      </div>
      {mode === 'players' && shownPlayers.length > 25 && <button type="button" className="hr-more" onClick={() => setAll(v => !v)}>{all ? 'Show the first 25' : `Show all ${shownPlayers.length}`}</button>}
      <p className="hr-note">Regular season, Statcast data (2015 on). Faded rows are under {MIN_SAMPLE.h2hPA} plate appearances. xwOBA turns <b style={{ color: C.orangeText }}>orange</b> when he did better than his usual ({f3(usual.xw)}) and <b style={{ color: C.blueText }}>blue</b> when worse. A {who.toLowerCase()} is counted under the club he played for in that game.</p>
    </div>
  )
}

/** One player's meetings: the pitches seen, then game by game, each opening to its plate appearances. */
function Meetings({ games, info, log, retry, who }: { games: H2HGame[]; info: Record<number, GameInfo>; log: Log | undefined; retry: () => void; who: string }) {
  const [openGame, setOpenGame] = useState<number | null>(null)
  const list = [...games].sort((a, b) => (a.d < b.d ? 1 : -1))
  const ready = log && log !== 'loading' && log !== 'error' ? log : null
  const pks = new Set(games.map(g => g.g))
  const pas: PA[] = ready ? buildPAs(ready.pitches).filter(p => pks.has(Number(p.key.split('-')[0]))) : []
  const types = new Map<string, RawPitch[]>()
  for (const p of pas.flatMap(x => x.pitches)) types.set(p.pitchType, [...(types.get(p.pitchType) ?? []), p])
  const total = pas.reduce((n, p) => n + p.pitches.length, 0)
  return (
    <div className="hr-meet">
      {log === 'error' && <p className="hr-note">Couldn’t load the pitches. <button type="button" className="hr-more" onClick={retry}>Try again</button></p>}
      {(!log || log === 'loading') && <p className="hr-note">Loading every pitch to {who}…</p>}
      {ready && total > 0 && (
        <div className="hr-types">
          {[...types].sort((a, b) => b[1].length - a[1].length).map(([t, ps]) => {
            const miss = ps.filter(p => resCode(p.description) === 'SS').length
            const ends = pas.filter(p => p.pitches.at(-1)?.pitchType === t && p.kind !== 'open')
            return (
              <div key={t}>
                <b><i style={{ background: pitchColor(t) }} />{ready.pitchNames[t] ?? t}</b>
                <span>{ps.length} thrown · {pc(ps.length / total)}</span>
                <span>{miss} swing{miss === 1 ? '' : 's'} and miss · {ends.filter(p => p.kind === 'hit' || p.kind === 'hr').length} H · {ends.filter(p => p.kind === 'k').length} K</span>
              </div>
            )
          })}
        </div>
      )}
      {list.map(g => {
        const on = openGame === g.g, i = info[g.g]
        return (
          <div key={g.g} className="hr-game">
            <button type="button" aria-expanded={on} onClick={() => setOpenGame(on ? null : g.g)}>
              <i>{on ? '−' : '+'}</i><b>{day(g.d)}</b><Mark id={g.team} /><span>{i?.venue ?? ''}</span><em>{words(g)}</em>
            </button>
            {on && (ready ? pas.filter(p => Number(p.key.split('-')[0]) === g.g).reverse().map(p => (
              <div key={p.key} className="hr-pa">
                <div className="hr-pahead"><b style={{ color: p.kind === 'hit' || p.kind === 'hr' ? C.badText : p.kind === 'k' ? C.blueText : C.ink }}>{p.text}</b><span>{p.inning != null ? `Inning ${p.inning} · ` : ''}{p.runners}</span></div>
                <div className="hr-scroll">
                  <table className="hr-pitches">
                    <thead><tr><th>#</th><th>Count</th><th>Pitch</th><th>Velo</th><th>Result</th><th>Exit speed</th></tr></thead>
                    <tbody>{p.pitches.map((x, n) => (
                      <tr key={n}>
                        <td>{n + 1}</td><td>{x.balls}-{x.strikes}</td>
                        <td><i style={{ background: pitchColor(x.pitchType) }} />{ready.pitchNames[x.pitchType] ?? x.pitchType}</td>
                        <td>{x.velo != null ? x.velo.toFixed(1) : '—'}</td>
                        <td>{resWord[resCode(x.description)] ?? x.description ?? '—'}{n === p.pitches.length - 1 && p.event ? ` · ${label(p.event)}` : ''}</td>
                        <td>{x.exitVelo != null ? `${x.exitVelo.toFixed(1)} mph` : '—'}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </div>
            )) : <p className="hr-note">Loading…</p>)}
          </div>
        )
      })}
    </div>
  )
}

/** Season by season: who he met most, who struck out most against him and who got the most hits. Counts, not rates, so small samples stay honest. */
export function H2HSeasons({ opps, role, onPick }: { opps: H2HOpp[]; role: Role; onPick: (p: { id: number; name: string }) => void }) {
  const years = [...new Set(opps.flatMap(o => o.games.map(g => g.d.slice(0, 4))))].sort().reverse()
  const top = (year: string, v: (l: Line) => number) => opps.map(o => ({ o, l: lineOf(o.games.filter(g => g.d.startsWith(year))) })).filter(x => v(x.l) > 0).sort((a, b) => v(b.l) - v(a.l) || b.l.pa - a.l.pa).slice(0, 3)
  const boards: [string, (l: Line) => number, (l: Line) => string][] = [
    ['Met most', l => l.pa, l => `${l.pa} PA · ${l.agg.hits} for ${l.agg.ab}`],
    [role === 'pitcher' ? 'Struck out most' : 'Struck him out most', l => l.k, l => `${l.k} K in ${l.pa} PA`],
    [role === 'pitcher' ? 'Most hits off him' : 'Most hits against', l => l.agg.hits, l => `${l.agg.hits} for ${l.agg.ab}${l.hr ? ` · ${l.hr} HR` : ''}`],
  ]
  return (
    <div className="hr" style={{ marginTop: 16 }}>
      <style>{CSS}</style>
      <h3 style={{ margin: '0 0 12px', fontSize: 18, fontWeight: 800 }}>Season by season</h3>
      {years.map(y => (
        <div key={y} className="hr-year">
          <b>{y}</b>
          {boards.map(([title, v, text]) => (
            <div key={title}>
              <h4>{title}</h4>
              {top(y, v).map(({ o, l }) => <button key={o.id} type="button" onClick={() => onPick({ id: o.id, name: o.name })}><PlayerPhoto id={o.id} name={o.name} size={36} color={C.stone} /><span><strong>{o.name}</strong><small>{text(l)}</small></span></button>)}
            </div>
          ))}
        </div>
      ))}
      <p className="hr-note">Top three in each, by count. Tap a player to open every meeting.</p>
    </div>
  )
}

const CSS = `
.hr{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;min-width:0;font-variant-numeric:tabular-nums}
.hr button{font:inherit;color:inherit;cursor:pointer}
.hr-top{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:12px;font-size:12px;color:${C.mute}}
.hr-seg{display:flex;background:${C.sand};border-radius:6px;padding:3px}
.hr-seg button{min-height:40px;padding:0 16px;border:0;border-radius:6px;background:none;font-size:13px;font-weight:700}
.hr-seg button[aria-pressed=true]{background:${C.card};color:${C.orangeText}}
.hr-scroll{overflow-x:auto;min-width:0}
.hr table{width:100%;border-collapse:collapse;font-size:13px}
.hr th{font-size:11px;font-weight:600;color:${C.mute};text-align:right;padding:0 8px;border-bottom:1px solid ${C.lineStrong};white-space:nowrap}
.hr th button{border:0;background:none;min-height:40px;padding:0}
.hr td{padding:6px 8px;text-align:right;border-bottom:1px solid ${C.line};white-space:nowrap}
.hr .hr-name{text-align:left;position:sticky;left:0;background:inherit;z-index:1}
.hr thead .hr-name{background:${C.card}}
.hr-row{background:${C.card};cursor:pointer}
.hr-row:nth-child(even){background:${C.soft}}
.hr-row.on{background:${C.orangeTint}}
.hr-row:hover{background:${C.sand}}
.hr-row.thin td:not(.hr-name){color:${C.faint}}
.hr-name button{display:flex;gap:8px;align-items:center;border:0;background:none;min-height:44px;font-weight:700;text-align:left}
.hr i{font-style:normal}
.hr-name button>i,.hr-game>button>i{width:14px;color:${C.orange};font-weight:800;flex:none}
.hr-detail>td{padding:0;white-space:normal;text-align:left}
.hr-meet{border-left:3px solid ${C.orange};padding:8px 12px 12px;position:sticky;left:0;max-width:calc(100vw - 72px);box-sizing:border-box}
.hr-types{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;margin-bottom:8px}
.hr-types>div{background:${C.sand};border-radius:6px;padding:8px;display:grid;gap:2px;font-size:12px;color:${C.body}}
.hr-types b{color:${C.ink};display:flex;gap:6px;align-items:center}
.hr-types i,.hr-pitches i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px}
.hr-game{border-bottom:1px solid ${C.line}}
.hr-game>button{display:flex;gap:12px;align-items:center;flex-wrap:wrap;width:100%;min-height:44px;border:0;background:none;text-align:left;font-size:13px;padding:4px 0}
.hr-game>button>span{color:${C.mute};font-size:12px}
.hr-game>button>em{margin-left:auto;font-style:normal;font-weight:800}
.hr-pa{margin:0 0 8px 26px}
.hr-pahead{display:flex;gap:12px;flex-wrap:wrap;font-size:13px;padding:4px 0}
.hr-pahead span{color:${C.mute};font-size:12px}
.hr .hr-pitches{font-size:12px}
.hr .hr-pitches th,.hr .hr-pitches td{text-align:left;padding:5px 8px}
.hr .hr-pitches tbody tr:nth-child(even){background:${C.soft}}
.hr-more{min-height:44px;width:100%;margin-top:8px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font-size:13px;font-weight:700}
.hr-note{margin:8px 0 0;font-size:11px;color:${C.faint};line-height:1.5;white-space:normal}
.hr-year{display:grid;grid-template-columns:56px repeat(3,minmax(0,1fr));gap:12px;padding:12px 0;border-top:1px solid ${C.line}}
.hr-year>b{font-size:18px;font-weight:800}
.hr-year h4{margin:0 0 4px;font-size:11px;font-weight:600;color:${C.mute}}
.hr-year button{display:flex;gap:8px;align-items:center;width:100%;min-height:44px;border:0;background:none;text-align:left;padding:2px 0}
.hr-year strong{display:block;font-size:13px}.hr-year small{display:block;font-size:11px;color:${C.mute}}
@media(max-width:899px){.hr{padding:12px}.hr th,.hr td{padding-left:4px;padding-right:4px}.hr .hr-name{width:108px}.hr-name button{white-space:normal;line-height:1.2;gap:4px;width:108px}.hr table{font-size:12px}.hr-name button .pp{width:28px!important;height:28px!important}.hr-types{grid-template-columns:repeat(2,minmax(0,1fr))}.hr .hr-wide{display:none}.hr-year{grid-template-columns:minmax(0,1fr)}.hr-meet{max-width:calc(100vw - 56px)}.hr-game>button>em{margin-left:26px;width:100%}}
`
