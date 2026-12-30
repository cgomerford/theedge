'use client'

// src/components/pitching-lab/MatchupLab.tsx
//
// Pitching Lab → H2H. One pitcher against one hitter, every time they have met in the Statcast era (2015 on, regular season), from the
// pitcher's career per-pitch log: the totals, how each pitch type has done, where the pitches went, and every plate appearance with
// the pitches in it (type, speed, zone, count, result, exit speed), filterable by season, runners and result.
// Layout (George, 2026-12-09, from the H2H UX audit): one selection, one main panel — nothing is appended below, so the tab never becomes an
// endless scroll. The club rail on the left (a sheet on phones) picks the level:
//   All clubs → sub-tabs Network · Clubs · Hitters · Ballparks
//   A club    → its 8-number line, then sub-tabs Hitters (faced, with beads; then roster not yet faced) · By season · Ballparks
//   A hitter  → breadcrumb back, filters, then sub-tabs Summary · Every plate appearance (paged)
// Search reaches any player from every level.
//
// Data: /api/mlb/pitch-log?summary=matchups (one compact row per game and hitter, for team, ballpark and who-he-has-faced), ...&batterId= (the
// pitches to one hitter), /api/mlb/game-teams (club and ballpark of each game), /api/mlb/team-roster, /api/lab/search. A season / career switch
// sets the range for all of them. Counting uses src/lib/zone-stats.ts. Nothing is estimated; a hitter he has not faced says so.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Headshot } from '@/components/home/Logo'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import { C, SANS } from '@/components/team/ui'
import { pitchColor } from '@/lib/mlb'
import { MIN_SAMPLE } from '@/lib/min-sample'
import { MLB_TEAMS } from '@/lib/teams'
import type { PitcherPitchLog, RawPitch } from '@/lib/pitcher-pitch-log'
import { aggregate, arrToAgg, merge, metric, type Agg } from '@/lib/zone-stats'
import { batterAsPitchLog, type LabRole } from '@/lib/lab-log'
import type { BatterPitchLog } from '@/lib/batter-pitch-log'
import { SmoothHeatmap } from './ArsenalExtras'
import { Pills, kick, note, star, tile } from './LocationExplorer'
import FacedNetwork, { type NextOpp } from './FacedNetwork'
import H2HClubs from './H2HClubs'
import H2HBeads from './H2HBeads'
import H2HRecord, { H2HSeasons, type H2HFocus } from './H2HRecord'
import H2HMap from './H2HMap'
import { buildPAs, label, resCode, resWord, type PA } from './h2hPA'
import { BEAD, DIVS, TONE_COLOR, beadsOf, clubLines, lineOf, slgOfLine, toneOf, toneWord, type H2HGame, type H2HOpp, type Line } from './h2hShared'
import { useTabShareCard, type TabShareCardSpec } from '@/components/lab-profile/TabShareContext'

type Person = { id: number; name: string }
type Row = { g: number; d: string; tb: 'T' | 'B' | null; b: number; s?: 'L' | 'R' | null; a: number[]; k: number; bb: number; hr: number }
type GameInfo = { away: number; home: number; venueId: number | null; venue: string }
type Tot = { agg: Agg; k: number; bb: number; hr: number; games: Set<number> }
const newTot = (): Tot => ({ agg: merge([]), k: 0, bb: 0, hr: 0, games: new Set() })
function addRow(t: Tot, r: Row) { t.agg = merge([t.agg, arrToAgg(r.a)]); t.k += r.k; t.bb += r.bb; t.hr += r.hr; t.games.add(r.g) }
type Scope = 'season' | 'career'
type RosterRow = { id: number; name: string; pos: string }

const f3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0\./, '.'))
const pc = (v: number | null) => (v == null ? '—' : `${(v * 100).toFixed(0)}%`)

const avgOf = (a: Agg) => (a.ab > 0 ? a.hits / a.ab : null)
const slgOf = (a: Agg) => (a.ab > 0 ? a.bases / a.ab : null)
function TotRow({ t }: { t: Tot }) {
  const a = t.agg
  const pa = a.den
  return <>
    <td>{t.games.size}</td><td>{pa}</td><td>{a.ab}</td><td>{a.hits}</td><td>{t.hr}</td><td>{t.bb}</td><td>{t.k}</td>
    <td>{f3(avgOf(a))}</td><td>{f3(slgOf(a))}</td><td>{f3(metric(a, 'xwoba', 0).v)}</td>
  </>
}
const TOT_HEAD = <><th>Games</th><th>PA</th><th>AB</th><th>H</th><th>HR</th><th>BB</th><th>K</th><th>AVG</th><th>SLG</th><th>xwOBA</th></>

const PAGE = 15   // rows per page: a club's opponents, a hitter's plate appearances
const Opp = (o: string) => o[0].toUpperCase() + o.slice(1)

// Underline sub-tabs (house style): each view fits about one screen, so the tab never becomes an endless stack.
function SubTabs<T extends string>({ items, value, onChange, label: aria }: { items: [T, string, string?][]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="h2-tabs" role="tablist" aria-label={aria}>
      {items.map(([k, l, sub]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} className="h2-tab" onClick={() => onChange(k)}>{l}{sub ? <span className="h2-tabsub">{sub}</span> : null}</button>
      ))}
    </div>
  )
}

type ParkEntry = [string, Tot & { name: string }]
function ParkTable({ entries, title }: { entries: ParkEntry[]; title: string }) {
  const [all, setAll] = useState(false)
  if (!entries.length) return <div style={tile}><p style={note}>No games found.</p></div>
  const shown = all ? entries : entries.slice(0, 10)
  return (
    <div style={{ ...tile, overflowX: 'auto' }}>
      <p className="h2-q"><b>The question:</b> {title}</p>
      <table className="h2-tbl" style={{ marginTop: 6, minWidth: 620 }}>
        <thead><tr><th>Ballpark</th>{TOT_HEAD}</tr></thead>
        <tbody>{shown.map(([k, x]) => <tr key={k}><td style={{ fontWeight: 800 }}>{x.name || 'Unknown'}</td><TotRow t={x} /></tr>)}</tbody>
      </table>
      {entries.length > 10 && <button type="button" className="h2-more" onClick={() => setAll(v => !v)}>{all ? 'Show the top 10' : `Show all ${entries.length} ballparks`}</button>}
      <p style={note}>Where the game was played, whichever club was at home. A park that has been renamed shows its name for that game.</p>
    </div>
  )
}

export default function MatchupLab({ id: pitcherId, name: pitcherName, role = 'pitcher', record = false }: { id: number; name: string; role?: LabRole; record?: boolean }) {
  const opp = role === 'batter' ? 'pitcher' : 'hitter'   // the other side of every matchup on this tab
  const side: 'pitcher' | 'batter' = role === 'batter' ? 'batter' : 'pitcher'
  const season = new Date().getFullYear()
  const [scope, setScope] = useState<Scope>('career')
  // Stacked seasons (career only): any mix of seasons, e.g. 2023 + 2024 + 2025. Empty = every season. Every view on the tab reads only these.
  const [stack, setStack] = useState<string[]>([])
  const [rows, setRows] = useState<Row[] | null>(null)
  const [names, setNames] = useState<Record<number, string>>({})
  const [games, setGames] = useState<Record<number, GameInfo>>({})
  const [park, setPark] = useState('any')
  const [teamId, setTeamId] = useState<number | null>(null)
  // The roster carries the club it belongs to, so a slow answer for one club can never show under another (or stick on "loading").
  const [roster, setRoster] = useState<{ team: number; players: RosterRow[] } | null>(null)
  const [batter, setBatter] = useState<Person | null>(null)
  const [log, setLog] = useState<PitcherPitchLog | null | 'error'>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<{ id: number; fullName: string }[]>([])
  const [yr, setYr] = useState('all')
  const [runners, setRunners] = useState<'any' | 'on' | 'empty'>('any')
  const [kind, setKind] = useState<PA['kind'] | 'all'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [allTab, setAllTab] = useState<'record' | 'network' | 'clubs' | 'hitters' | 'parks'>(record ? 'record' : 'network')
  const [focus, setFocus] = useState<H2HFocus | null>(null)   // what the record view should open
  const [clubTab, setClubTab] = useState<'hitters' | 'season' | 'parks'>('hitters')
  const [hitTab, setHitTab] = useState<'summary' | 'pas'>('summary')
  const [paPage, setPaPage] = useState(0)
  const [clubPage, setClubPage] = useState(0)
  const [sheet, setSheet] = useState(false)
  const topRef = useRef<HTMLDivElement>(null)
  const [nav, setNav] = useState(0)   // bumped on every selection: brings the top of the tab into view after the panel is replaced
  useEffect(() => { if (!nav) return; const el = topRef.current; if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' }) }, [nav])

  useEffect(() => {
    let off = false
    const url = role === 'pitcher' ? `/api/mlb/pitch-log?playerId=${pitcherId}&season=${season}&range=${scope}&summary=matchups` : `/api/mlb/batter-pitch-log?batterId=${pitcherId}&season=${season}&range=${scope}&summary=matchups`
    fetch(url).then(r => r.json()).then(j => {
      if (off) return
      if (j.error) { setRows([]); return }
      // In a hitter's rows the opponent is the pitcher (`p`); keep it under `b`, the opponent id, so the rest of this file is the same for both.
      const rs = (j.rows as (Row & { p?: number })[]).map(r => (role === 'batter' ? { ...r, b: r.p as number } : r)) as Row[]
      setRows(rs); setNames(j.names as Record<number, string>)
      const ids = [...new Set(rs.map(r => r.g))]
      for (let i = 0; i < ids.length; i += 400) fetch(`/api/mlb/game-teams?gamePks=${ids.slice(i, i + 400).join(',')}`).then(x => x.json()).then(g => { if (!off && g.games) setGames(prev => ({ ...prev, ...g.games })) }).catch(() => {})
    }).catch(() => { if (!off) setRows([]) })
    return () => { off = true }
  }, [role, pitcherId, season, scope])

  useEffect(() => {
    if (teamId == null) return
    let off = false
    fetch(`/api/mlb/team-roster?teamId=${teamId}${role === 'batter' ? '&pos=pitchers' : ''}`).then(r => r.json())
      .then(j => { if (!off) setRoster({ team: teamId, players: j.error ? [] : (j.players as RosterRow[]) }) })
      .catch(() => { if (!off) setRoster({ team: teamId, players: [] }) })
    return () => { off = true }
  }, [teamId, role])

  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) return
    const t = setTimeout(() => {
      fetch(`/api/lab/search?q=${encodeURIComponent(q)}`).then(r => r.json()).then(d => setResults((d.people ?? []).slice(0, 6))).catch(() => setResults([]))
    }, 250)
    return () => clearTimeout(t)
  }, [query])

  useEffect(() => {
    if (!batter) return
    let off = false
    const url = role === 'pitcher' ? `/api/mlb/pitch-log?playerId=${pitcherId}&season=${season}&range=${scope}&batterId=${batter.id}` : `/api/mlb/batter-pitch-log?batterId=${pitcherId}&season=${season}&range=${scope}&pitcherId=${batter.id}`
    fetch(url).then(r => r.json()).then(j => { if (!off) setLog(j.error ? 'error' : role === 'pitcher' ? j : batterAsPitchLog(j as BatterPitchLog)) }).catch(() => { if (!off) setLog('error') })
    return () => { off = true }
  }, [role, pitcherId, season, batter, scope])

  // Close the phone club sheet with Escape.
  useEffect(() => {
    if (!sheet) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setSheet(false) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [sheet])

  const allYears = useMemo(() => [...new Set((rows ?? []).map(r => r.d.slice(0, 4)))].sort().reverse(), [rows])
  const inStack = (d: string) => stack.length === 0 || stack.includes(d.slice(0, 4))
  const fRows = useMemo(() => (rows ?? []).filter(r => inStack(r.d)), [rows, stack]) // eslint-disable-line react-hooks/exhaustive-deps -- inStack follows stack
  const toggleYear = (y: string) => { setStack(s => (s.includes(y) ? s.filter(x => x !== y) : [...s, y].sort().reverse())); setYr('all'); setPaPage(0); setClubPage(0) }

  // The opponent's club in that game: a hitter's club is the away side when the top of the inning is being played; a pitcher's is the home side.
  const batterTeam = (r: Row): number | null => { const g = games[r.g]; if (!g || !r.tb) return null; const away = r.tb === 'T'; return (role === 'pitcher') === away ? g.away : g.home }
  const facedMap = useMemo(() => {
    const m = new Map<number, { id: number; name: string; pa: number }>()
    for (const r of fRows) { const e = m.get(r.b) ?? { id: r.b, name: names[r.b] ?? `#${r.b}`, pa: 0 }; e.pa += arrToAgg(r.a).den; m.set(r.b, e) }
    return m
  }, [fRows, names])
  // Every opponent's meetings game by game (with the club he played for and the side he batted from).
  const netOpps = useMemo<H2HOpp[]>(() => {
    const m = new Map<number, H2HOpp>()
    for (const r of fRows) {
      if (!m.has(r.b)) m.set(r.b, { id: r.b, name: names[r.b] ?? `#${r.b}`, games: [] })
      m.get(r.b)!.games.push({ g: r.g, d: r.d, agg: arrToAgg(r.a), k: r.k, bb: r.bb, hr: r.hr, team: batterTeam(r), side: r.s ?? null })
    }
    return [...m.values()].filter(o => o.games.some(g => g.agg.den > 0))
  }, [fRows, names, games]) // eslint-disable-line react-hooks/exhaustive-deps
  const usual = useMemo(() => lineOf(netOpps.flatMap(o => o.games)), [netOpps])
  const clubs = useMemo(() => clubLines(netOpps), [netOpps])

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!netOpps.length) return null
    const ranked = netOpps
      .map(o => ({ name: o.name, line: lineOf(o.games) }))
      .filter(x => x.line.pa >= 5)
      .sort((a, b) => b.line.pa - a.line.pa)
      .slice(0, 6)
    const maxPa = Math.max(1, ranked[0]?.line.pa ?? 1)
    const avgVal = usual.avg
    const kRate = usual.kp
    return {
      tabKey: 'h2h',
      tabLabel: 'H2H Matchups',
      headline: `Head-to-head ${scope} record across ${netOpps.length} opponents (${usual.pa} PA).`,
      season: scope === 'season' ? season : null,
      sampleNote: `${usual.pa} PA vs ${netOpps.length} ${role === 'pitcher' ? 'hitters' : 'pitchers'} (${scope}) · Baseball Savant`,
      kpis: [
        { label: 'Plate App.', value: String(usual.pa), sub: `${netOpps.length} opponents`, accent: 'blue' },
        { label: 'xwOBA', value: f3(usual.xw), sub: `AVG ${f3(avgVal)}` },
        { label: 'Strikeout %', value: pc(kRate), sub: `${usual.k} K · ${usual.bb} BB` },
        { label: 'Home Runs', value: String(usual.hr), sub: `${clubs.size} clubs faced` },
      ],
      visual: {
        kind: 'bars',
        title: `Most-faced ${role === 'pitcher' ? 'hitters' : 'pitchers'} (${scope})`,
        subtitle: 'Plate appearances and xwOBA in head-to-head meetings',
        rows: ranked.map(r => ({
          label: r.name,
          sub: `${r.line.agg.hits}-${r.line.agg.ab}${r.line.hr ? `, ${r.line.hr} HR` : ''}`,
          valueText: `${r.line.pa} PA`,
          detail: `xwOBA ${f3(r.line.xw)}`,
          fill: r.line.pa / maxPa,
          color: '#1D4ED8',
        })),
      },
      highlights: [
        { label: 'Scope', value: scope === 'season' ? `${season} season` : 'Career (2015+)', tone: 'blue' },
        { label: 'Clubs faced', value: String(clubs.size) },
        { label: 'Walks / HR', value: `${usual.bb} BB · ${usual.hr} HR` },
      ],
    }
  }, [netOpps, usual, clubs.size, scope, season, role])
  useTabShareCard(shareSpec)
  // His next opponent, for "Light up next opponent" (fetched only when that chip is tapped).
  const loadNext = useCallback(async (): Promise<NextOpp> => {
    const r = await fetch(`/api/mlb/next-start?playerId=${pitcherId}`)
    if (!r.ok) { console.error('[MatchupLab.loadNext] HTTP', r.status); return null }
    const j = await r.json()
    if (!j?.nextStart) return null
    const lineup: { id: number }[] = j.lineup ?? []
    return { name: j.nextStart.opponentName, teamId: j.nextStart.opponentTeamId, ids: lineup.map(b => b.id), posted: j.lineupSource === 'confirmed' && lineup.length > 0 }
  }, [pitcherId])
  const byTeam = useMemo(() => {
    const m = new Map<number, Tot>()
    for (const r of fRows) { const t = batterTeam(r); if (t == null) continue; if (!m.has(t)) m.set(t, newTot()); addRow(m.get(t)!, r) }
    return m
  }, [fRows, games]) // eslint-disable-line react-hooks/exhaustive-deps
  const parksOf = (keep: (r: Row) => boolean): ParkEntry[] => {
    const m = new Map<string, Tot & { name: string }>()
    for (const r of fRows) { if (!keep(r)) continue; const g = games[r.g]; if (!g) continue; const k = String(g.venueId ?? g.venue); if (!m.has(k)) m.set(k, { ...newTot(), name: g.venue }); addRow(m.get(k)!, r) }
    return [...m.entries()].sort((a, b) => b[1].agg.den - a[1].agg.den)
  }
  const byPark = useMemo(() => parksOf(() => true), [fRows, games]) // eslint-disable-line react-hooks/exhaustive-deps
  const clubParks = useMemo(() => (teamId == null ? [] : parksOf(r => batterTeam(r) === teamId)), [fRows, games, teamId]) // eslint-disable-line react-hooks/exhaustive-deps
  // The chosen club's opponents: only the games they played for that club.
  const clubOpps = useMemo(() => {
    if (teamId == null) return []
    return netOpps.map(o => { const gs = o.games.filter(g => g.team === teamId).sort((a, b) => (a.d < b.d ? -1 : 1)); return { o, gs, line: lineOf(gs) } })
      .filter(x => x.line.pa > 0).sort((a, b) => b.line.pa - a.line.pa)
  }, [netOpps, teamId])
  const clubSeasons = useMemo(() => {
    const m = new Map<string, H2HGame[]>()
    for (const x of clubOpps) for (const g of x.gs) { const y = g.d.slice(0, 4); if (!m.has(y)) m.set(y, []); m.get(y)!.push(g) }
    return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([y, gs]) => ({ y, line: lineOf(gs) }))
  }, [clubOpps])
  const pas = useMemo(() => (log && log !== 'error' ? buildPAs(log.pitches) : []), [log])
  const years = useMemo(() => [...new Set(pas.filter(p => inStack(p.date)).map(p => p.date.slice(0, 4)))].sort().reverse(), [pas, stack]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => pas.filter(p => inStack(p.date) && (yr === 'all' || p.date.startsWith(yr)) && (park === 'any' || String(games[Number(p.key.split('-')[0])]?.venueId) === park) && (runners === 'any' || (runners === 'empty') === (p.runners === 'Bases empty')) && (kind === 'all' || p.kind === kind)), [pas, yr, runners, kind, park, games, stack]) // eslint-disable-line react-hooks/exhaustive-deps
  const shownPitches = useMemo(() => shown.flatMap(p => p.pitches), [shown])
  const agg = useMemo(() => aggregate(shownPitches), [shownPitches])
  const typeRows = useMemo(() => {
    const by = new Map<string, RawPitch[]>()
    for (const p of shownPitches) { if (!by.has(p.pitchType)) by.set(p.pitchType, []); by.get(p.pitchType)!.push(p) }
    return [...by.entries()].sort((a, b) => b[1].length - a[1].length).map(([t, ps]) => {
      const v = ps.filter(p => p.velo != null).map(p => p.velo as number)
      return { t, n: ps.length, velo: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, agg: aggregate(ps).all }
    })
  }, [shownPitches])

  const team = MLB_TEAMS.find(t => t.id === teamId) ?? null
  const level: 'all' | 'club' | 'hitter' = batter ? 'hitter' : team ? 'club' : 'all'
  const rosterReady = roster != null && roster.team === teamId
  const clubIds = useMemo(() => new Set(clubOpps.map(x => x.o.id)), [clubOpps])
  const notFaced = useMemo(() => (rosterReady ? roster!.players.filter(p => !clubIds.has(p.id)).sort((a, b) => (facedMap.get(b.id)?.pa ?? 0) - (facedMap.get(a.id)?.pa ?? 0) || a.name.localeCompare(b.name)) : []), [rosterReady, roster, clubIds, facedMap])

  // Every selection replaces the main panel and brings its top into view; nothing is appended below.
  const toTop = () => setNav(n => n + 1)
  const goAll = () => { setTeamId(null); setBatter(null); setLog(null); setSheet(false); toTop() }
  // In the record view a club or a player opens in its own row instead of replacing the screen.
  const openRow = (mode: H2HFocus['mode'], id: number) => { setAllTab('record'); setFocus(f => ({ mode, id, n: (f?.n ?? 0) + 1 })); setTeamId(null); setBatter(null); setSheet(false); setQuery(''); setResults([]) }
  const pickClub = (id: number) => { if (record) return openRow('clubs', id); setClubPage(0); setTeamId(id); setBatter(null); setLog(null); setClubTab('hitters'); setSheet(false); toTop() }
  const choose = (p: Person) => { if (record) return openRow('players', p.id); setBatter(p); setLog(null); setYr('all'); setPark('any'); setRunners('any'); setKind('all'); setOpen(null); setQuery(''); setResults([]); setHitTab('summary'); setPaPage(0); toTop() }
  const backToClub = () => { setBatter(null); setLog(null); toTop() }
  const last = (n: string) => n.split(' ').slice(-1)[0]
  const tone = (l: Line) => toneOf(l, usual, 'xw', side)

  let K = 0, BB = 0, HR = 0
  for (const p of shown) { if (p.kind === 'k') K++; else if (p.kind === 'bb') BB++; if (p.kind === 'hr') HR++ }
  const pa = shown.filter(p => p.kind !== 'open').length
  // "2023–2025" for a run of seasons, "2021, 2023, 2025" otherwise.
  const stackWord = (() => {
    if (!stack.length) return null
    const ys = [...stack].map(Number).sort((a, b) => a - b)
    const run = ys.every((y, i) => i === 0 || y === ys[i - 1] + 1)
    return ys.length === 1 ? String(ys[0]) : run ? `${ys[0]}–${ys[ys.length - 1]}` : ys.join(', ')
  })()
  const scopeWord = scope === 'season' ? `${season}` : stackWord ?? 'career'

  // The club rail (desktop) and the same list inside the phone sheet.
  const rail = (
    <>
      <button type="button" className={`h2-all${level === 'all' ? ' on' : ''}`} onClick={goAll}>
        <span>All clubs</span><span className="h2-n">{rows === null ? '' : `${usual.pa} PA`}</span>
      </button>
      {DIVS.map(d => (
        <div key={d.label}>
          <div className="h2-dl">{d.label}</div>
          <div className="h2-pair">
            {d.teams.map(t => {
              const l = clubs.get(t.id), tn = l ? tone(l) : null
              return (
                <button key={t.id} type="button" className={`h2-club${teamId === t.id ? ' on' : ''}`} onClick={() => pickClub(t.id)}
                  aria-label={`${t.name}: ${l ? `${l.pa} plate appearances, ${toneWord(tn!)}` : 'no plate appearances'}`}>
                  <i className={`h2-dot${tn === 'thin' || !l ? ' hollow' : ''}`} style={tn && tn !== 'thin' ? { background: TONE_COLOR[tn], borderColor: TONE_COLOR[tn] } : undefined} />
                  <b>{t.abbrev}</b><span className="h2-n">{l ? l.pa : rows === null ? '' : '—'}</span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <p className="h2-railkey">Number = plate appearances. Dot = xwOBA against his usual: <i className="h2-dot" style={{ background: C.orange, borderColor: C.orange }} />better <i className="h2-dot" style={{ background: C.blue, borderColor: C.blue }} />worse <i className="h2-dot" style={{ background: C.stone, borderColor: C.stone }} />about the same <i className="h2-dot hollow" />under {MIN_SAMPLE.h2hPA} PA</p>
    </>
  )

  const loadingAll = rows === null
  const allEmpty = !loadingAll && netOpps.length === 0

  return (
    <div className={`h2-grid${record ? ' h2-full' : ''}`} ref={topRef}>
      <style>{H2_CSS}</style>
      <SpinBallStyles />

      <nav className="h2-side" aria-label="Opponent">
        <div style={{ ...kick, margin: '0 2px 4px' }}>Opponent</div>
        {rail}
      </nav>

      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12, fontFamily: SANS }}>
        <button type="button" className="h2-oppbtn" onClick={() => setSheet(true)} aria-haspopup="dialog">
          <span>Opponent: <b>{team ? team.abbrev : 'All clubs'}</b>{team && clubs.get(team.id) ? <span className="h2-n"> · {clubs.get(team.id)!.pa} PA</span> : null}</span>
          <span className="h2-change">Change ▾</span>
        </button>

        <div className="h2-bar">
          <nav className="h2-crumbs" aria-label="You are here">
            {level === 'all' ? <b>All clubs</b> : <button type="button" onClick={goAll}>All clubs</button>}
            {team && <><span aria-hidden>›</span>{level === 'club' ? <b>{team.abbrev}</b> : <button type="button" onClick={backToClub}>{team.abbrev}</button>}</>}
            {batter && <><span aria-hidden>›</span><b>{last(batter.name)}</b></>}
          </nav>
          <Pills items={[['season', `This season (${season})`], ['career', 'Career (2015 on)']] as [Scope, string][]} value={scope} onChange={v => { setScope(v); setRows(null); setLog(null); setStack([]) }} />
          <div className="h2-search">
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder={`Search any ${opp}`} aria-label={`Search any ${opp}`} />
            {query.trim().length >= 3 && results.length > 0 && (
              <div className="h2-results">
                {results.map(r => <button key={r.id} type="button" onClick={() => choose({ id: r.id, name: r.fullName })}>{r.fullName}</button>)}
              </div>
            )}
          </div>
        </div>

        {scope === 'career' && allYears.length > 1 && (
          <div className="h2-stack" role="group" aria-label="Stack seasons">
            <span className="h2-stacklab">Seasons</span>
            <button type="button" className="h2-yr" aria-pressed={stack.length === 0} onClick={() => { setStack([]); setYr('all') }}>All</button>
            {allYears.map(y => <button key={y} type="button" className="h2-yr" aria-pressed={stack.includes(y)} onClick={() => toggleYear(y)}>{y}</button>)}
            <span className="h2-stacknote">{stack.length ? `Showing ${stackWord} only: tap more seasons to stack them` : 'Tap seasons to stack any mix of them'}</span>
          </div>
        )}

        {level === 'all' && (
          <>
            <SubTabs label="H2H views" value={allTab} onChange={setAllTab} items={record ? [['record', 'Record'], ['network', 'Network']] : [['network', 'Network'], ['clubs', 'Clubs'], ['hitters', `${Opp(opp)}s`], ['parks', 'Ballparks']]} />
            {loadingAll ? <div style={tile}><p style={note}>Loading every meeting… the career log can take up to a minute the first time.</p></div>
              : allEmpty ? <div style={tile}><p style={note}>No plate appearances {scope === 'season' ? 'this season' : stackWord ? `in ${stackWord}` : 'in the regular-season Statcast data (2015 on)'}.</p></div>
              : allTab === 'record' ? <H2HRecord opps={netOpps} games={games} role={side} subjectId={pitcherId} scope={scope} season={season} usual={usual} focus={focus} />
              : allTab === 'network' && record ? <><H2HMap key={`${scope}|${stack.join()}`} opps={netOpps} subjectId={pitcherId} subjectName={pitcherName} role={side} season={season} scope={scope} onPick={choose} /><H2HSeasons opps={netOpps} role={side} onPick={choose} /></>
              : allTab === 'network' ? <FacedNetwork key={`${scope}|${stack.join()}`} opps={netOpps} subjectId={pitcherId} subjectName={pitcherName} role={side} scope={scope} stackLabel={stackWord} loadNext={role === 'batter' ? undefined : loadNext} onPick={choose} onTeam={pickClub} />
              : allTab === 'clubs' ? <H2HClubs opps={netOpps} role={side} subjectName={pitcherName} scope={scope} onTeam={pickClub} />
              : allTab === 'hitters' ? <H2HBeads opps={netOpps} role={side} subjectName={pitcherName} onPick={choose} />
              : <ParkTable entries={byPark} title={`where has ${pitcherName} met these ${opp}s, and how did it go there? (${scopeWord})`} />}
          </>
        )}

        {level === 'club' && team && (() => {
          const t = byTeam.get(team.id)
          return (
            <>
              <div className="h2-card">
                <button type="button" className="h2-back" onClick={goAll}>← All clubs</button>
                <h2 className="h2-title">{team.name}</h2>
                {rows === null ? <p style={note}>Loading…</p> : !t ? <p style={note}>No plate appearances against {team.short} {scope === 'season' ? 'this season' : 'in the Statcast data (2015 on)'}.</p> : (
                  <dl className="h2-stats">
                    {([
                      ['Games', String(t.games.size)], ['PA', String(t.agg.den)], ['AVG', f3(avgOf(t.agg))], ['SLG', f3(slgOf(t.agg))],
                      ['xwOBA', f3(metric(t.agg, 'xwoba', 0).v)], ['K%', t.agg.den ? pc(t.k / t.agg.den) : '—'], ['BB%', t.agg.den ? pc(t.bb / t.agg.den) : '—'], ['Whiff', pc(metric(t.agg, 'whiff', 0).v)],
                    ] as [string, string][]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                  </dl>
                )}
                {t && <p style={note}>{t.agg.den < MIN_SAMPLE.h2hPA ? <>{star} Under {MIN_SAMPLE.h2hPA} plate appearances: a small sample. </> : ''}{Opp(opp)}s are counted for the club they played for in each game, so a player who has since moved is under his old club. {scopeWord === 'career' ? 'Career' : scopeWord}, regular season.</p>}
              </div>
              <SubTabs label={`${team.short} views`} value={clubTab} onChange={setClubTab} items={[['hitters', `${Opp(opp)}s`, `${clubOpps.length} faced`], ['season', 'By season'], ['parks', 'Ballparks']]} />
              {clubTab === 'hitters' && (
                <div style={{ ...tile, overflowX: 'auto' }}>
                  <p className="h2-q"><b>The question:</b> which {team.short} {opp}s has {pitcherName} faced, and how has each done? Tap one for every meeting.</p>
                  {clubOpps.length === 0 ? <p style={note}>None faced {scope === 'season' ? 'this season' : 'in the Statcast data'}.</p> : (
                    <table className="h2-tbl h2-sticky" style={{ marginTop: 6, minWidth: 560 }}>
                      <thead><tr><th>{Opp(opp)}</th><th>PA</th><th>H</th><th>HR</th><th>BB</th><th>K</th><th>AVG</th><th>xwOBA</th><th className="h2-hide-sm" style={{ textAlign: 'left' }}>Every plate appearance</th></tr></thead>
                      <tbody>
                        {clubOpps.slice(clubPage * PAGE, clubPage * PAGE + PAGE).map(({ o, gs, line }) => {
                          const thin = line.pa < MIN_SAMPLE.h2hPA, tn = tone(line)
                          return (
                            <tr key={o.id} className={`h2-row${thin ? ' thin' : ''}`} onClick={() => choose({ id: o.id, name: o.name })}>
                              <td><button type="button" className="h2-who" onClick={e => { e.stopPropagation(); choose({ id: o.id, name: o.name }) }}><Headshot id={o.id} name={o.name} size={24} />{o.name}{thin && <span className="h2-thin">under {MIN_SAMPLE.h2hPA} PA</span>}</button></td>
                              <td>{line.pa}</td><td>{line.agg.hits}</td><td>{line.hr}</td><td>{line.bb}</td><td>{line.k}</td><td>{f3(line.avg)}</td>
                              <td style={{ color: tn === 'good' ? C.orangeText : tn === 'bad' ? C.blueText : undefined, fontWeight: 800 }}>{f3(line.xw)}</td>
                              <td className="h2-hide-sm" style={{ textAlign: 'left' }}><span className="h2-beads">{gs.map((g, gi) => <span key={gi} title={g.d}>{beadsOf(g).map((b, j) => <i key={j} title={`${g.d}: ${BEAD[b].label}`} style={{ background: BEAD[b].color }} />)}</span>)}</span></td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                  {clubOpps.length > PAGE && (
                    <div className="h2-pager">
                      <button type="button" className="h2-more" disabled={clubPage === 0} onClick={() => setClubPage(n => n - 1)}>← Previous</button>
                      <span>{clubPage * PAGE + 1}–{Math.min(clubOpps.length, clubPage * PAGE + PAGE)} of {clubOpps.length}, most plate appearances first</span>
                      <button type="button" className="h2-more" disabled={(clubPage + 1) * PAGE >= clubOpps.length} onClick={() => setClubPage(n => n + 1)}>Next →</button>
                    </div>
                  )}
                  <div className="h2-kicker2">On the {team.short} roster now, not faced for them</div>
                  {!rosterReady ? <p style={note}>Loading the roster…</p> : notFaced.length === 0 ? <p style={note}>Everyone on the roster is in the table above.</p> : (
                    <div className="h2-chips">
                      {notFaced.map(r => { const f = facedMap.get(r.id); return <button key={r.id} type="button" className="h2-chip" onClick={() => choose({ id: r.id, name: r.name })}><Headshot id={r.id} name={r.name} size={24} />{r.name}<span>{r.pos}{f ? ` · ${f.pa} PA with other clubs` : ''}</span></button> })}
                    </div>
                  )}
                  <p style={note}>Beads: one per plate appearance, oldest first ({Object.values(BEAD).map(b => b.label.toLowerCase()).join(', ')}); inside one game they are grouped by result. xwOBA is coloured against his usual ({f3(usual.xw)}).</p>
                </div>
              )}
              {clubTab === 'season' && (
                <div style={{ ...tile, overflowX: 'auto' }}>
                  <p className="h2-q"><b>The question:</b> how have his meetings with {team.short} gone, season by season?</p>
                  {clubSeasons.length === 0 ? <p style={note}>No meetings.</p> : (
                    <table className="h2-tbl" style={{ marginTop: 6, minWidth: 480 }}>
                      <thead><tr><th>Season</th><th>Games</th><th>PA</th><th>AVG</th><th>SLG</th><th>xwOBA</th><th>K%</th><th>HR</th></tr></thead>
                      <tbody>{clubSeasons.map(s => <tr key={s.y} className={s.line.pa < MIN_SAMPLE.h2hPA ? 'thin' : ''}><td style={{ fontWeight: 800 }}>{s.y}</td><td>{s.line.games}</td><td>{s.line.pa}{s.line.pa < MIN_SAMPLE.h2hPA && star}</td><td>{f3(s.line.avg)}</td><td>{f3(slgOfLine(s.line))}</td><td>{f3(s.line.xw)}</td><td>{pc(s.line.kp)}</td><td>{s.line.hr}</td></tr>)}</tbody>
                    </table>
                  )}
                  <p style={note}>{star} Under {MIN_SAMPLE.h2hPA} plate appearances: a small sample, shown, not hidden.</p>
                </div>
              )}
              {clubTab === 'parks' && <ParkTable key={team.id} entries={clubParks} title={`where has ${pitcherName} met ${team.short}, and how did it go there? (${scopeWord})`} />}
            </>
          )
        })()}

        {level === 'hitter' && batter && (
          <>
            <div className="h2-card">
              {team ? <button type="button" className="h2-back" onClick={backToClub}>← {team.short}</button> : <button type="button" className="h2-back" onClick={goAll}>← All clubs</button>}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 4 }}>
                <Headshot id={batter.id} name={batter.name} size={52} />
                <div>
                  <h2 className="h2-title" style={{ margin: 0 }}>{batter.name}</h2>
                  <div style={{ fontSize: 13, color: C.mute }}>{log === null ? 'Loading every meeting…' : log === 'error' ? 'Couldn’t load this matchup right now.' : pas.length === 0 ? 'They have not met in the regular-season Statcast data (2015 on).' : `${pas.filter(p => p.kind !== 'open').length} plate appearances against ${pitcherName} since ${years[years.length - 1]}`}</div>
                </div>
              </div>
            </div>
            {log && log !== 'error' && pas.length > 0 && (
              <>
                <div className="h2-filters">
                  <Pills items={[['all', 'All seasons'], ...years.map(y => [y, y] as [string, string])]} value={yr} onChange={v => { setYr(v); setPaPage(0) }} />
                  <Pills items={[['any', 'Any runners'], ['on', 'Runners on'], ['empty', 'Bases empty']] as ['any' | 'on' | 'empty', string][]} value={runners} onChange={v => { setRunners(v); setPaPage(0) }} />
                  <select value={park} onChange={e => { setPark(e.target.value); setPaPage(0) }} aria-label="Ballpark" className="h2-select" style={{ borderColor: park === 'any' ? C.lineStrong : C.orange }}>
                    <option value="any">Any ballpark</option>
                    {[...new Map(pas.map(p => games[Number(p.key.split('-')[0])]).filter(Boolean).map(g => [String(g.venueId), g.venue])).entries()].map(([id, nm]) => <option key={id} value={id}>{nm}</option>)}
                  </select>
                  <Pills items={[['all', 'Any result'], ['hit', 'Hits'], ['hr', 'Home runs'], ['out', 'Outs'], ['k', 'Strikeouts'], ['bb', 'Walks']] as [PA['kind'] | 'all', string][]} value={kind} onChange={v => { setKind(v); setPaPage(0) }} />
                </div>
                <SubTabs label="Matchup views" value={hitTab} onChange={setHitTab} items={[['summary', 'Summary'], ['pas', 'Every plate appearance', String(shown.length)]]} />
                {hitTab === 'summary' && (
                  <div className="h2-tiles">
                    <div className="h2-span2" style={tile}>
                      <div style={kick}>{pitcherName} vs {batter.name} · the totals</div>
                      <dl className="h2-stats" style={{ marginTop: 12 }}>
                        {([
                          ['PA', String(pa)], ['AB', String(agg.all.ab)], ['H', String(agg.all.hits)], ['HR', String(HR)], ['BB', String(BB)], ['K', String(K)],
                          ['AVG', f3(metric(agg.all, 'ba', 0).v)], ['SLG', f3(metric(agg.all, 'slg', 0).v)], ['xwOBA', f3(metric(agg.all, 'xwoba', 0).v)],
                          ['Whiff', pc(metric(agg.all, 'whiff', 0).v)], ['Hard-hit', pc(metric(agg.all, 'hard', 0).v)], ['Pitches', String(agg.all.n)],
                        ] as [string, string][]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                      </dl>
                      <p style={note}>{pa < MIN_SAMPLE.h2hPA ? <>{star} Under {MIN_SAMPLE.h2hPA} plate appearances: a small sample, so read it as a list of what happened, not a trend. </> : ''}Regular season, 2015 on, over the plate appearances in the filters above.</p>
                    </div>
                    <SmoothHeatmap pitches={shownPitches} title={`${last(batter.name)} · where it was thrown`} counts={false} />
                    <div className="h2-span3" style={{ ...tile, overflowX: 'auto' }}>
                      <div style={kick}>Each pitch type</div>
                      <table className="h2-tbl" style={{ marginTop: 6, minWidth: 560 }}>
                        <thead><tr><th>Pitch</th><th>Thrown</th><th>Share</th><th>Velo</th><th>Whiff</th><th>AVG</th><th>SLG</th><th>xwOBA</th><th>Hard-hit</th></tr></thead>
                        <tbody>
                          {typeRows.map(r => (
                            <tr key={r.t}>
                              <td style={{ fontWeight: 800 }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><SpinBall code={r.t} size={22} spin={null} />{log.pitchNames[r.t] ?? r.t}</span></td>
                              <td>{r.n}</td><td>{pc(r.n / agg.all.n)}</td><td>{r.velo != null ? `${r.velo.toFixed(1)} mph` : '—'}</td>
                              <td>{pc(metric(r.agg, 'whiff', 0).v)}</td><td>{f3(metric(r.agg, 'ba', 0).v)}</td><td>{f3(metric(r.agg, 'slg', 0).v)}</td><td>{f3(metric(r.agg, 'xwoba', 0).v)}</td><td>{pc(metric(r.agg, 'hard', 0).v)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p style={note}>Rates on a few pitches swing a lot: the Thrown column is the count behind each row.</p>
                    </div>
                  </div>
                )}
                {hitTab === 'pas' && (
                  <div style={tile}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {shown.slice(paPage * PAGE, paPage * PAGE + PAGE).map(p => (
                        <div key={p.key}>
                          <button type="button" className="h2-pa" onClick={() => setOpen(open === p.key ? null : p.key)} aria-expanded={open === p.key}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                              <span style={{ width: 92, fontWeight: 800, fontSize: 13 }}>{p.date}</span>
                              <span style={{ width: 70, fontSize: 12, color: C.mute }}>{p.inning != null ? `Inning ${p.inning}` : ''}</span>
                              <span style={{ width: 90, fontSize: 12, color: C.mute }}>{p.runners}</span>
                              <span style={{ width: 150, fontSize: 12, color: C.mute }}>{games[Number(p.key.split('-')[0])]?.venue ?? ''}</span>
                              <span style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
                                {p.pitches.map((x, q) => <span key={q} title={`${log.pitchNames[x.pitchType] ?? x.pitchType} ${x.velo != null ? x.velo.toFixed(1) + ' mph' : ''} · ${x.balls}-${x.strikes} · ${resWord[resCode(x.description)] ?? x.description ?? ''}`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 22, height: 22, borderRadius: 999, background: pitchColor(x.pitchType), color: '#fff', fontSize: 9, fontWeight: 800 }}>{resCode(x.description)}</span>)}
                              </span>
                              <b style={{ marginLeft: 'auto', fontSize: 14, color: p.kind === 'hit' || p.kind === 'hr' ? C.badText : p.kind === 'k' ? C.blueText : C.ink }}>{p.text}</b>
                            </div>
                          </button>
                          {open === p.key && (
                            <div style={{ overflowX: 'auto', padding: '6px 4px 2px' }}>
                              <table className="h2-tbl" style={{ minWidth: 520 }}>
                                <thead><tr><th>#</th><th>Count</th><th>Pitch</th><th>Velo</th><th>Zone</th><th>Result</th><th>Exit speed</th></tr></thead>
                                <tbody>
                                  {p.pitches.map((x, q) => (
                                    <tr key={q}>
                                      <td>{q + 1}</td><td>{x.balls}-{x.strikes}</td>
                                      <td style={{ fontWeight: 800 }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 999, background: pitchColor(x.pitchType) }} />{log.pitchNames[x.pitchType] ?? x.pitchType}</span></td>
                                      <td>{x.velo != null ? x.velo.toFixed(1) : '—'}</td>
                                      <td>{x.zone ? (Number(x.zone) <= 9 ? `Zone ${x.zone}` : `Corner ${x.zone}`) : '—'}</td>
                                      <td>{resWord[resCode(x.description)] ?? x.description ?? '—'}{q === p.pitches.length - 1 && p.event ? ` · ${label(p.event)}` : ''}</td>
                                      <td>{x.exitVelo != null ? `${x.exitVelo.toFixed(1)} mph` : '—'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    {shown.length > PAGE && (
                      <div className="h2-pager">
                        <button type="button" className="h2-more" disabled={paPage === 0} onClick={() => { setPaPage(n => n - 1); setOpen(null) }}>← Newer</button>
                        <span>{paPage * PAGE + 1}–{Math.min(shown.length, paPage * PAGE + PAGE)} of {shown.length}</span>
                        <button type="button" className="h2-more" disabled={(paPage + 1) * PAGE >= shown.length} onClick={() => { setPaPage(n => n + 1); setOpen(null) }}>Older →</button>
                      </div>
                    )}
                    <p style={note}>Each dot is a pitch, coloured by type and marked with how it turned out (B ball, CS called strike, SS swinging strike, F foul, IP in play). Tap a plate appearance for the pitch-by-pitch.</p>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      {sheet && (
        <div className="h2-scrim" onClick={() => setSheet(false)}>
          <div className="h2-sheet" role="dialog" aria-modal="true" aria-label="Choose an opponent" onClick={e => e.stopPropagation()}>
            <div className="h2-sheethead"><b>Choose an opponent</b><button type="button" className="h2-more" onClick={() => setSheet(false)}>Close</button></div>
            {rail}
          </div>
        </div>
      )}
    </div>
  )
}

const H2_CSS = `
  .h2-grid{display:grid;grid-template-columns:236px minmax(0,1fr);gap:24px;align-items:start}
  .h2-grid.h2-full{grid-template-columns:minmax(0,1fr)} .h2-full>.h2-side,.h2-full .h2-oppbtn{display:none!important}
  .h2-side{position:sticky;top:64px;display:flex;flex-direction:column;gap:4px;max-height:calc(100vh - 80px);overflow-y:auto;padding-right:2px}
  .h2-all{all:unset;box-sizing:border-box;cursor:pointer;display:flex;justify-content:space-between;align-items:center;min-height:40px;padding:0 10px;border:1px solid ${C.line};border-radius:6px;background:${C.card};font-size:13px;font-weight:800;color:${C.ink}}
  .h2-all.on,.h2-club.on{border-color:${C.orange};background:${C.orangeTint};color:${C.orangeText}}
  .h2-dl{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:${C.mute};margin:8px 2px 4px}
  .h2-pair{display:grid;grid-template-columns:1fr 1fr;gap:4px}
  .h2-club{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:6px;min-height:34px;padding:0 8px;border:1px solid ${C.line};border-radius:6px;background:${C.card};font-size:12px;color:${C.ink}}
  .h2-club b{font-weight:800}
  .h2-club:hover,.h2-all:hover{border-color:${C.lineStrong}}
  .h2-club:focus-visible,.h2-all:focus-visible,.h2-tab:focus-visible,.h2-back:focus-visible,.h2-crumbs button:focus-visible,.h2-who:focus-visible,.h2-chip:focus-visible,.h2-more:focus-visible,.h2-oppbtn:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  .h2-n{margin-left:auto;font-size:11px;font-weight:600;color:${C.mute};font-variant-numeric:tabular-nums}
  .h2-dot{display:inline-block;width:9px;height:9px;border-radius:50%;border:1.5px solid ${C.lineStrong};box-sizing:border-box;flex-shrink:0;vertical-align:-1px}
  .h2-dot.hollow{background:transparent}
  .h2-railkey{font-size:10px;color:${C.faint};line-height:1.6;margin:8px 2px 0} .h2-railkey .h2-dot{margin:0 3px 0 4px}
  .h2-bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
  .h2-crumbs{display:flex;align-items:center;gap:6px;font-size:14px;color:${C.mute}} .h2-crumbs b{color:${C.ink};font-weight:800}
  .h2-crumbs button{all:unset;cursor:pointer;color:${C.orangeText};font-weight:700;min-height:32px;display:inline-flex;align-items:center}
  .h2-search{position:relative;margin-left:auto;min-width:220px}
  .h2-search input{box-sizing:border-box;width:100%;font-family:inherit;font-size:14px;min-height:40px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};color:${C.ink}}
  .h2-results{position:absolute;right:0;left:0;top:calc(100% + 4px);z-index:5;background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px;display:flex;flex-direction:column;padding:4px}
  .h2-results button{all:unset;cursor:pointer;min-height:40px;padding:0 10px;font-size:13px;font-weight:700;border-radius:4px} .h2-results button:hover{background:${C.soft}}
  .h2-stack{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  .h2-stacklab{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute};margin-right:4px}
  .h2-yr{all:unset;box-sizing:border-box;cursor:pointer;min-height:36px;padding:0 10px;display:inline-flex;align-items:center;border:1px solid ${C.lineStrong};border-radius:6px;font-size:13px;font-weight:700;color:${C.ink};font-variant-numeric:tabular-nums;background:${C.card}}
  .h2-yr[aria-pressed="true"]{border-color:${C.orange};background:${C.orangeTint};color:${C.orangeText}}
  .h2-yr:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  .h2-stacknote{font-size:12px;color:${C.faint};margin-left:4px}
  @media (max-width:700px){.h2-stack{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.h2-stack>*{flex-shrink:0}.h2-yr{min-height:44px}.h2-stacknote{display:none}}
  .h2-tabs{display:flex;gap:4px;border-bottom:1px solid ${C.line};overflow-x:auto;scrollbar-width:none}
  .h2-tab{all:unset;cursor:pointer;box-sizing:border-box;min-height:44px;padding:0 12px;display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:700;color:${C.mute};border-bottom:3px solid transparent;white-space:nowrap}
  .h2-tab[aria-selected="true"]{color:${C.ink};border-bottom-color:${C.orange}}
  .h2-tabsub{font-size:11px;font-weight:600;color:${C.faint}}
  .h2-q{margin:0 0 4px;font-size:13px;color:${C.body};line-height:1.5} .h2-q b{color:${C.ink}}
  .h2-card{background:${C.card};border:1px solid ${C.line};border-top:3px solid ${C.orange};border-radius:6px;padding:12px 16px 16px}
  .h2-back{all:unset;cursor:pointer;font-size:13px;font-weight:800;color:${C.orangeText};min-height:32px;display:inline-flex;align-items:center}
  .h2-title{margin:2px 0 0;font-size:28px;font-weight:800;letter-spacing:-.01em;color:${C.ink}}
  .h2-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(86px,1fr));gap:12px 10px;margin:12px 0 0;font-variant-numeric:tabular-nums}
  .h2-stats dt{font-size:10px;font-weight:800;letter-spacing:.1em;color:${C.faint};text-transform:uppercase} .h2-stats dd{margin:0;font-size:22px;font-weight:800;color:${C.ink}}
  .h2-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;align-items:stretch}
  .h2-span2{grid-column:span 2}.h2-span3{grid-column:1 / -1}
  .h2-tbl{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
  .h2-tbl th{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:${C.mute};text-align:right;padding:6px 8px;border-bottom:1px solid ${C.line};background:${C.sand}}
  .h2-tbl th:first-child,.h2-tbl td:first-child{text-align:left}
  .h2-tbl td{text-align:right;padding:6px 8px;border-top:1px solid ${C.line};color:${C.ink}}
  .h2-tbl tr.thin td{color:${C.faint}}
  .h2-sticky td:first-child,.h2-sticky th:first-child{position:sticky;left:0;z-index:1} .h2-sticky td:first-child{background:${C.card}}
  .h2-row{cursor:pointer} .h2-row:hover td{background:${C.soft}}
  .h2-who{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:8px;min-height:36px;font-weight:800;color:${C.ink}}
  .h2-thin{font-size:10px;font-weight:700;color:${C.faint};border:1px solid ${C.line};border-radius:4px;padding:0 4px}
  .h2-beads{display:flex;flex-wrap:wrap;gap:4px 6px;max-width:440px} .h2-beads>span{display:inline-flex;gap:2px} .h2-beads i{display:inline-block;width:9px;height:9px;border-radius:50%}
  .h2-kicker2{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:${C.mute};margin:16px 0 6px}
  .h2-chips{display:flex;flex-wrap:wrap;gap:6px}
  .h2-chip{all:unset;cursor:pointer;box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 10px 0 6px;border:1px solid ${C.line};border-radius:6px;font-size:13px;font-weight:700;color:${C.ink}}
  .h2-chip span{font-weight:500;color:${C.faint};font-size:12px}
  .h2-more{all:unset;box-sizing:border-box;cursor:pointer;margin-top:12px;min-height:40px;padding:0 14px;display:inline-flex;align-items:center;border:1px solid ${C.lineStrong};border-radius:6px;font-size:13px;font-weight:700;color:${C.ink}}
  .h2-more:disabled{opacity:.4;cursor:default}
  .h2-pager{display:flex;align-items:center;gap:12px;font-size:12px;color:${C.mute};font-variant-numeric:tabular-nums} .h2-pager .h2-more{margin-top:12px}
  .h2-filters{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}
  .h2-select{font-family:inherit;font-size:12px;font-weight:800;border-radius:6px;padding:4px 10px;border:1px solid;background:${C.card};color:${C.ink};min-height:32px}
  .h2-pa{width:100%;text-align:left;background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:10px 12px;cursor:pointer;font-family:inherit}
  .h2-pa:hover{border-color:${C.orange}}
  .h2-oppbtn{all:unset;box-sizing:border-box;cursor:pointer;display:none;justify-content:space-between;align-items:center;min-height:48px;padding:0 14px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font-size:14px;color:${C.body}}
  .h2-oppbtn b{color:${C.ink}} .h2-change{font-weight:800;color:${C.orangeText}}
  .h2-scrim{position:fixed;inset:0;z-index:60;background:color-mix(in srgb, ${C.cream} 70%, transparent);display:flex;align-items:flex-end}
  .h2-sheet{box-sizing:border-box;width:100%;max-height:80vh;overflow-y:auto;background:${C.card};border-top:1px solid ${C.lineStrong};border-radius:6px 6px 0 0;padding:12px 16px 24px}
  .h2-sheet .h2-club,.h2-sheet .h2-all{min-height:44px}
  .h2-sheethead{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px} .h2-sheethead .h2-more{margin-top:0}
  @media (max-width:1180px){.h2-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}
  @media (max-width:860px){.h2-grid{grid-template-columns:minmax(0,1fr)}.h2-side{display:none}.h2-oppbtn{display:flex}.h2-tiles{grid-template-columns:minmax(0,1fr)}.h2-span2{grid-column:auto}.h2-search{margin-left:0;width:100%}}
  @media (max-width:700px){.h2-hide-sm{display:none}.h2-title{font-size:22px}}
`
