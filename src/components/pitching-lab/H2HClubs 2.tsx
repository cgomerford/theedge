'use client'

// src/components/pitching-lab/H2HClubs.tsx
//
// H2H → Clubs tab (George, 2026-12-09). The league tile map was dropped once the club rail on the left took over picking a club (it repeated
// the rail); in its place:
//   1. A sortable clubs table: games, PA, AVG, xwOBA, K%, HR and how it compares with his usual (h2hShared.toneOf, never called under the floor).
//   2. Club by season (career only): clubs down the side, seasons across, each cell that season's plate appearances, coloured the same way.
// Tapping a club selects it (the same as the rail). A club is the one the opponent played for in that game. Sums of the matchup rows MatchupLab
// already loads; nothing estimated.

import { useMemo, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import { MIN_SAMPLE } from '@/lib/min-sample'
import { MLB_TEAMS } from '@/lib/teams'
import { TONE_COLOR, clubLines, f3, lineOf, mixc, pc, toneOf, toneWord, type H2HGame, type H2HOpp, type Line } from './h2hShared'

type Key = 'pa' | 'games' | 'avg' | 'xw' | 'kp' | 'hr'
const COLS: [Key, string][] = [['games', 'Games'], ['pa', 'PA'], ['avg', 'AVG'], ['xw', 'xwOBA'], ['kp', 'K%'], ['hr', 'HR']]

export default function H2HClubs({ opps, role, subjectName, scope, onTeam }: {
  opps: H2HOpp[]; role: 'pitcher' | 'batter'; subjectName: string; scope: 'season' | 'career'; onTeam: (teamId: number) => void
}) {
  const opp = role === 'batter' ? 'pitchers' : 'hitters'
  const [view, setView] = useState<'table' | 'season'>('table')
  const [sort, setSort] = useState<{ k: Key; dir: 1 | -1 }>({ k: 'pa', dir: -1 })
  const data = useMemo(() => {
    const all: H2HGame[] = opps.flatMap(o => o.games)
    const bySeason = new Map<string, H2HGame[]>(), years = new Set<number>()
    for (const g of all) {
      if (g.team == null) continue
      const y = Number(g.d.slice(0, 4)); years.add(y)
      const k = `${g.team}|${y}`; if (!bySeason.has(k)) bySeason.set(k, []); bySeason.get(k)!.push(g)
    }
    return { usual: lineOf(all), club: clubLines(opps), season: new Map<string, Line>([...bySeason].map(([k, gs]) => [k, lineOf(gs)])), years: [...years].sort((a, b) => a - b) }
  }, [opps])
  const tone = (l: Line) => toneOf(l, data.usual, 'xw', role)
  const val = (l: Line, k: Key) => (k === 'pa' ? l.pa : k === 'games' ? l.games : k === 'hr' ? l.hr : k === 'avg' ? l.avg : k === 'xw' ? l.xw : l.kp)
  const rows = useMemo(() => [...data.club.entries()].sort((a, b) => {
    const x = val(a[1], sort.k), y = val(b[1], sort.k)
    if (x == null || y == null) return x == null ? 1 : -1
    return sort.dir * (x - y) || b[1].pa - a[1].pa
  }), [data, sort])
  if (!data.club.size) return null
  const hasSeasons = scope === 'career' && data.years.length > 1
  const sortBy = (k: Key) => setSort(s => (s.k === k ? { k, dir: (s.dir * -1) as 1 | -1 } : { k, dir: -1 }))

  return (
    <div className="hc" style={{ fontFamily: SANS }}>
      <style>{HC_CSS}</style>
      <div className="hc-head">
        <p className="hc-q"><b>The question:</b> which clubs has {subjectName} met most, and how have their {opp} done against him? Compared with his usual xwOBA ({f3(data.usual.xw)} over {data.usual.pa} PA). Tap a club to open it.</p>
        {hasSeasons && (
          <div className="hc-sw" role="group" aria-label="View">
            <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')}>Every club</button>
            <button type="button" aria-pressed={view === 'season'} onClick={() => setView('season')}>Club by season</button>
          </div>
        )}
      </div>

      {view === 'table' || !hasSeasons ? (
        <div className="hc-scroll">
          <table className="hc-tbl">
            <thead>
              <tr>
                <th scope="col">Club</th>
                {COLS.map(([k, l]) => (
                  <th key={k} scope="col" aria-sort={sort.k === k ? (sort.dir === -1 ? 'descending' : 'ascending') : 'none'}>
                    <button type="button" onClick={() => sortBy(k)}>{l}{sort.k === k ? (sort.dir === -1 ? ' ↓' : ' ↑') : ''}</button>
                  </th>
                ))}
                <th scope="col">Against his usual</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([tid, l]) => {
                const t = MLB_TEAMS.find(x => x.id === tid), tn = tone(l)
                return (
                  <tr key={tid} className={tn === 'thin' ? 'thin' : ''}>
                    <th scope="row"><button type="button" onClick={() => onTeam(tid)}>{t?.abbrev ?? `#${tid}`}<small>{t?.short}</small></button></th>
                    <td>{l.games}</td><td>{l.pa}</td><td>{f3(l.avg)}</td><td>{f3(l.xw)}</td><td>{pc(l.kp)}</td><td>{l.hr}</td>
                    <td><span className="hc-tone"><i style={{ background: TONE_COLOR[tn] }} />{tn === 'thin' ? `under ${MIN_SAMPLE.h2hPA} PA` : toneWord(tn)}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="hc-scroll">
          <table className="hc-heat">
            <thead><tr><th scope="col">Club</th>{data.years.map(y => <th key={y} scope="col">{y}</th>)}<th scope="col">All</th></tr></thead>
            <tbody>
              {[...data.club.entries()].sort((a, b) => b[1].pa - a[1].pa).map(([tid, l]) => {
                const t = MLB_TEAMS.find(x => x.id === tid)
                return (
                  <tr key={tid}>
                    <th scope="row"><button type="button" onClick={() => onTeam(tid)}>{t?.abbrev ?? `#${tid}`}</button></th>
                    {data.years.map(y => {
                      const c = data.season.get(`${tid}|${y}`)
                      if (!c) return <td key={y} className="empty" aria-label={`${y}: no meetings`}>·</td>
                      const tn = tone(c)
                      return <td key={y} title={`${t?.abbrev} ${y}: ${c.pa} PA, xwOBA ${f3(c.xw)} (${toneWord(tn)})`} style={{ background: tn === 'thin' ? C.sand : mixc(TONE_COLOR[tn], 0.25 + 0.45 * Math.min(1, c.pa / 40)) }}>{c.pa}</td>
                    })}
                    <td className="all">{l.pa}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="hc-src">Each cell is that season’s plate appearances, coloured by xwOBA against his usual; sand = under {MIN_SAMPLE.h2hPA} PA.</p>
        </div>
      )}
      <div className="hc-key">
        <span><i style={{ background: C.orange }} />he did better than his usual</span><span><i style={{ background: C.blue }} />worse</span>
        <span><i style={{ background: C.stone }} />about the same</span><span><i style={{ background: C.lineStrong }} />under {MIN_SAMPLE.h2hPA} PA</span>
      </div>
      <p className="hc-src">Regular season, Statcast data (2015 on). Club = the club the {role === 'batter' ? 'pitcher' : 'hitter'} played for in that game.</p>
    </div>
  )
}

const HC_CSS = `
  .hc{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px}
  .hc-head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:12px}
  .hc-q{margin:0;font-size:13px;color:${C.body};line-height:1.5;max-width:760px} .hc-q b{color:${C.ink}}
  .hc-sw{display:inline-flex;border:1px solid ${C.lineStrong};border-radius:6px;overflow:hidden}
  .hc-sw button{all:unset;cursor:pointer;min-height:40px;padding:0 12px;font-size:13px;font-weight:700;color:${C.body}}
  .hc-sw button[aria-pressed="true"]{background:${C.orangeTint};color:${C.orangeText}}
  .hc-sw button:focus-visible,.hc-tbl button:focus-visible,.hc-heat button:focus-visible{outline:2px solid ${C.orange};outline-offset:-2px}
  .hc-scroll{overflow-x:auto}
  .hc-tbl{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums;min-width:560px}
  .hc-tbl thead th{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute};text-align:right;padding:0 8px;border-bottom:1px solid ${C.line};background:${C.sand}}
  .hc-tbl thead th:first-child,.hc-tbl thead th:last-child{text-align:left}
  .hc-tbl thead th button{all:unset;cursor:pointer;min-height:36px;display:inline-flex;align-items:center}
  .hc-tbl td{text-align:right;padding:4px 8px;border-top:1px solid ${C.line};color:${C.ink}}
  .hc-tbl td:last-child{text-align:left}
  .hc-tbl tbody th{position:sticky;left:0;background:${C.card};text-align:left;padding:0;border-top:1px solid ${C.line}}
  .hc-tbl tbody th button{all:unset;cursor:pointer;display:flex;align-items:baseline;gap:6px;min-height:40px;padding:0 8px;font-weight:800;color:${C.ink}}
  .hc-tbl tbody th small{font-size:11px;font-weight:500;color:${C.mute}}
  .hc-tbl tbody tr:hover td,.hc-tbl tbody tr:hover th{background:${C.soft}}
  .hc-tbl tr.thin td,.hc-tbl tr.thin th button{color:${C.faint}}
  .hc-tone{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:${C.body};white-space:nowrap}
  .hc-tone i,.hc-key i{display:inline-block;width:10px;height:10px;border-radius:50%}
  .hc-key{display:flex;flex-wrap:wrap;gap:12px;margin-top:12px;font-size:12px;color:${C.body}} .hc-key i{margin-right:6px;vertical-align:-1px}
  .hc-heat{border-collapse:separate;border-spacing:2px;font-size:12px;font-variant-numeric:tabular-nums}
  .hc-heat thead th{font-size:10px;font-weight:800;letter-spacing:.08em;color:${C.mute};padding:4px 6px;text-align:center}
  .hc-heat th[scope=row]{position:sticky;left:0;background:${C.card};z-index:1;text-align:left;padding:0}
  .hc-heat th[scope=row] button{all:unset;cursor:pointer;display:block;min-height:32px;line-height:32px;padding:0 8px;font-weight:800;font-size:12px;color:${C.ink}}
  .hc-heat td{min-width:44px;height:32px;text-align:center;font-weight:700;color:${C.ink};border-radius:4px}
  .hc-heat td.empty{color:${C.lineStrong};font-weight:400}
  .hc-heat td.all{color:${C.mute};font-weight:800}
  .hc-src{font-size:10px;color:${C.faint};margin:8px 0 0}
`
