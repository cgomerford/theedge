'use client'

// src/components/pitching-lab/dashboard/OverlayDashboard.tsx
//
// The Pitching Lab Hot Zone Overlay as a dashboard, on the Location tab's premise (George, 2026-12-08: "see against lefties, righties or
// certain players, when you overlay the hot zone, where someone wins"). Same 17 zones, same numbers, same frame.
//   Opponent: lefties or righties (every MLB hitter of that side against pitches of his hand and type, weighted to his own pitch mix;
//   instant, from the precomputed league_zone17 table) or one hitter (his season pitch log, this season first, then last season added).
//   For one hitter the comparison uses the hitter's pitches of the same type from pitchers of the same hand, or only those that look
//   like his (speed, spin, rise and arm-side break within 1.5 SD, src/lib/pitching-lab/lookalike.ts).
//   In each zone, "who wins" sets what hitters of that side did against HIM there against what the opponent usually does there, on the
//   chosen number. Every number shows its sample; zones with too few pitches on either side are greyed and never called.
// Panels: the overlay map (who wins / their hot zones / where he throws, his usage drawn over each) · the zone, number by number ·
// each pitch · each count. Zone maths: src/lib/pitching-lab/zones17.ts.

import { useEffect, useMemo, useRef, useState } from 'react'
import { C } from '@/components/team/ui'
import { ChartTips } from '@/components/league-landscape/interactive'
import { Headshot } from '@/components/home/Logo'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import { labJson } from '@/lib/lab-log'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { summarizeLog, THIN_PITCHES, type LogSummary } from '@/lib/pitching-lab/dashboard'
import { realPitches } from '@/lib/pitching-lab/arsenal'
import { looksLike, profileOf } from '@/lib/pitching-lab/lookalike'
import type { PitcherPitchLog, RawPitch } from '@/lib/pitcher-pitch-log'
import type { BatterPitchLog, RawBatterPitch } from '@/lib/batter-pitch-log'
import type { BatterZones, LeagueZones } from '@/lib/pitching-lab/league-zones'
import {
  COUNT_STATES, GROUPS, INNER, LAYOUT, RING, ZONES17, Z17_METRICS, defOf, empty17, fmt, thin, value, zoneName, zoneTable,
  type Agg17, type CountState, type Z17Metric, type Z17Pitch, type Zone17, type ZoneTable,
} from '@/lib/pitching-lab/zones17'
import { DASH_CSS } from './dashStyles'
import { LZ_CSS, gapFloor, gapText } from './LocationDashboard'

type Opp = { kind: 'side'; side: 'L' | 'R' } | { kind: 'hitter'; id: number; name: string }
type Person = { id: number; fullName: string }
type View = 'wins' | 'hot' | 'his'
type Verdict = 'him' | 'them' | 'even' | 'thin'
const WIN_METRICS = Z17_METRICS.filter(m => m.dir !== 'none')
const pct = (x: number | null | undefined) => (x == null ? '–' : `${Math.round(x * 100)}%`)
const mixc = (c: string, op: number) => `color-mix(in srgb, ${c} ${Math.round(op * 100)}%, ${C.card})`
const VERDICT_FILL: Record<Verdict, string> = { him: mixc(C.orange, 0.55), them: mixc(C.blue, 0.55), even: C.card, thin: C.sand }
const better = (k: Z17Metric, d: number) => (defOf(k).dir === 'hitter' ? -d : d)
// The three overlay views in reading order, each with its one-line question.
const VIEWS: [View, (opp: string) => string][] = [
  ['hot', opp => `Where do ${opp} do damage against pitches like his?`],
  ['his', () => 'Where does he put the ball against this side?'],
  ['wins', opp => `Put together: in which zones does he come out ahead of what ${opp} usually do?`],
]
const viewLabel = (k: View, isSide: boolean, oppName: string, oppShort: string) =>
  k === 'wins' ? 'Who wins' : k === 'his' ? 'Where he throws' : isSide ? `${oppName}’ hot zones` : `${oppShort}’s hot zones`
// "Room to go more": a zone he wins that gets fewer than 1 in 20 of his pitches (the average zone gets 1 in 17).
const RARE_SHARE = 0.05

/** A hitter's pitch in the shape the zone counter reads. */
const fromBatter = (b: RawBatterPitch): Z17Pitch => ({
  plateX: b.plateX, plateZ: b.plateZ, description: b.description, result: b.result, isHit: b.isHit, exitVelo: b.launchSpeed,
  woba: b.woba, xwoba: b.xwoba, wobaDen: b.wobaDen, launchAngle: b.launchAngle, lsa: b.lsa ?? null, bbType: b.bbType,
})
const scaled = (a: Agg17, w: number): Agg17 => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v * w])) as Agg17
function sumTables(parts: { by: Record<Zone17, Agg17>; w: number }[]): ZoneTable {
  const by = Object.fromEntries(ZONES17.map(z => [z, empty17()])) as Record<Zone17, Agg17>
  const all = empty17()
  for (const { by: b, w } of parts) for (const z of ZONES17) {
    const s = scaled(b[z], w)
    for (const k of Object.keys(all) as (keyof Agg17)[]) { by[z][k] += s[k]; all[k] += s[k] }
  }
  return { all, by, total: all.n }
}
function verdict(k: Z17Metric, his: Agg17, hisTotal: number, them: Agg17, themTotal: number, themN: number): { v: Verdict; d: number | null } {
  const a = value(his, k, hisTotal), b = value(them, k, themTotal)
  if (a.v == null || b.v == null || thin(k, a.n) || themN < defOf(k).min) return { v: 'thin', d: null }
  const d = a.v - b.v
  if (Math.abs(d) < gapFloor(k)) return { v: 'even', d }
  return { v: better(k, d) > 0 ? 'him' : 'them', d }
}

export default function OverlayDashboard({ playerId, season }: { playerId: number; season: number }) {
  const [log, setLog] = useState<PitcherPitchLog | null | 'error'>(null)
  const [opp, setOpp] = useState<Opp>({ kind: 'side', side: 'L' })
  const [pitch, setPitch] = useState<string | null>(null)
  const [count, setCount] = useState<CountState | 'all'>('all')
  const [metric, setMetric] = useState<Z17Metric>('xwoba')
  const [view, setView] = useState<View>('wins')
  const [zone, setZone] = useState<Zone17 | null>(null)
  const [like, setLike] = useState(false)   // one hitter's lookalike pitches are few: same type is the default, lookalikes one tap away
  const [twoYears, setTwoYears] = useState(true)
  const [league, setLeague] = useState<LeagueZones | 'none' | null>(null)
  const [bz, setBz] = useState<BatterZones | 'none' | null>(null)
  const [hLog, setHLog] = useState<{ id: number; pitches: RawBatterPitch[]; years: number[]; loading: boolean } | 'locked' | 'error' | null>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Person[]>([])
  const [lineup, setLineup] = useState<{ opp: string | null; people: { id: number; name: string; order: number }[] } | null>(null)
  const gen = useRef(0)

  useEffect(() => {
    let off = false
    labJson<PitcherPitchLog & { error?: string }>(`/api/mlb/pitch-log?playerId=${playerId}&season=${season}`)
      .then(j => { if (!off) setLog(j && !j.error && j.pitches?.length ? j : 'error') }).catch(() => { if (!off) setLog('error') })
    labJson<{ error?: string; nextStart: { opponentName: string } | null; lineup: { id: number; name: string; order: number }[] }>(`/api/mlb/next-start?playerId=${playerId}`)
      .then(j => { if (!off && j && !j.error && j.lineup?.length) setLineup({ opp: j.nextStart?.opponentName ?? null, people: j.lineup }) }).catch(() => {})
    return () => { off = true }
  }, [playerId, season])

  const raw = useMemo(() => (log && log !== 'error' ? realPitches(log.pitches) : []), [log])
  const L: LogSummary | null = useMemo(() => (log && log !== 'error' ? summarizeLog(log) : null), [log])
  const throws = L?.throws ?? 'R'

  // Lefties / righties: the league by pitch type, for his hand, the side and the count. One small cached query.
  const side = opp.kind === 'side' ? opp.side : null
  useEffect(() => {
    if (!L || !side) return
    let off = false
    const q = new URLSearchParams({ season: String(season), throws, stand: side, split: 'pitch' })
    if (count !== 'all') q.set('count', count)
    setLeague(null)   // eslint-disable-line react-hooks/set-state-in-effect -- loading state for the new filter
    labJson<LeagueZones & { error?: string }>(`/api/mlb/league-zones?${q}`).then(j => { if (!off) setLeague(j && !j.error ? j : 'none') }).catch(() => { if (!off) setLeague('none') })
    return () => { off = true }
  }, [L, side, season, throws, count])

  // One hitter: both seasons requested at once; this season is shown as soon as it lands and last season is added when it arrives.
  const hitterId = opp.kind === 'hitter' ? opp.id : null
  // One hitter, same pitch type (the default): his precomputed zones from Cloud SQL, one small read.
  useEffect(() => {
    if (hitterId == null || like || !L) return
    let off = false
    const q = new URLSearchParams({ batter: String(hitterId), throws, seasons: twoYears ? `${season - 1},${season}` : String(season) })
    if (count !== 'all') q.set('count', count)
    setBz(null)   // eslint-disable-line react-hooks/set-state-in-effect -- loading state for the new hitter or filter
    labJson<BatterZones & { error?: string }>(`/api/mlb/batter-zones?${q}`).then(j => { if (!off) setBz(j && !j.error ? j : 'none') }).catch(() => { if (!off) setBz('none') })
    return () => { off = true }
  }, [hitterId, like, L, throws, season, twoYears, count])

  // One hitter, "pitches like his": every pitch is needed (speed, spin, break), so his raw pitch logs are read.
  useEffect(() => {
    if (hitterId == null || !like) return
    let off = false
    const one = (y: number) => labJson<BatterPitchLog & { error?: string }>(`/api/mlb/batter-pitch-log?batterId=${hitterId}&season=${y}`).catch(() => null)
    setHLog({ id: hitterId, pitches: [], years: [], loading: true })   // eslint-disable-line react-hooks/set-state-in-effect -- loading state for the new hitter
    const now = one(season), last = twoYears ? one(season - 1) : Promise.resolve(null)
    let firstDone = false
    now.then(a => {
      if (off) return
      firstDone = true
      if (a?.error && /pro/i.test(a.error)) { setHLog('locked'); return }
      const first = a && !a.error ? a.pitches : []
      if (!twoYears) { setHLog(first.length ? { id: hitterId, pitches: first, years: [season], loading: false } : 'error'); return }
      setHLog(h => (h && typeof h === 'object' && h.id === hitterId && !h.loading ? h : { id: hitterId, pitches: first, years: first.length ? [season] : [], loading: true }))
    })
    Promise.all([now, last]).then(([a, b]) => {
      if (off || !twoYears || !firstDone) return
      if (a?.error && /pro/i.test(a.error)) return
      const first = a && !a.error ? a.pitches : [], second = b && !b.error ? b.pitches : []
      const all = [...first, ...second]
      setHLog(all.length ? { id: hitterId, pitches: all, years: [...(first.length ? [season] : []), ...(second.length ? [season - 1] : [])], loading: false } : 'error')
    })
    return () => { off = true }
  }, [hitterId, season, twoYears, like])

  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) return
    const my = ++gen.current
    const t = setTimeout(() => {
      labJson<{ people?: Person[] }>(`/api/lab/search?q=${encodeURIComponent(q)}`).then(d => { if (my === gen.current) setResults((d.people ?? []).slice(0, 6)) }).catch(() => { if (my === gen.current) setResults([]) })
    }, 250)
    return () => clearTimeout(t)
  }, [query])

  const hList = hLog && typeof hLog === 'object' && hLog.id === hitterId ? hLog.pitches : null
  // The hitter's side against his hand (a switch hitter bats the other way); for lefties / righties it is the side itself.
  const stand: 'L' | 'R' | null = useMemo(() => {
    if (side) return side
    if (!like) return bz && bz !== 'none' ? (bz.stands.L >= bz.stands.R ? 'L' : 'R') : null
    if (!hList) return null
    let l = 0, r = 0
    for (const p of hList) if (p.pitcherThrows === throws) { if (p.stand === 'L') l++; else if (p.stand === 'R') r++ }
    return l === 0 && r === 0 ? null : l >= r ? 'L' : 'R'
  }, [side, hList, throws, like, bz])

  const countFn = (p: { balls: number | null; strikes: number | null }) => count === 'all' || COUNT_STATES.find(c => c.id === count)!.test(p as RawPitch)
  const types = useMemo(() => L?.types ?? [], [L])
  // His pitches against the opponent's side, by pitch type.
  const hisBy = useMemo(() => {
    const m = new Map<string, RawPitch[]>()
    for (const p of raw) if (stand && p.stand === stand && countFn(p)) { if (!m.has(p.pitchType)) m.set(p.pitchType, []); m.get(p.pitchType)!.push(p) }
    return m
  }, [raw, stand, count])   // eslint-disable-line react-hooks/exhaustive-deps -- countFn follows count
  // The opponent, by pitch type: league zones (weighted to his count of that pitch) or the hitter's matching pitches.
  const profiles = useMemo(() => (L ? types.map(t => profileOf(t.code, raw, throws)) : []), [L, types, raw, throws])
  const theirBy = useMemo(() => {
    const m = new Map<string, { T: ZoneTable; n: number }>()
    if (side) {
      if (!league || league === 'none' || !league.byPitch) return m
      for (const t of types) {
        const lz = league.byPitch[t.code]
        if (!lz) continue
        const T = sumTables([{ by: lz, w: 1 }])
        m.set(t.code, { T, n: T.total })
      }
    } else if (!like) {
      const mine = bz && bz !== 'none' && stand ? bz.byStand[stand] : null
      if (mine) for (const t of types) {
        const z = mine[t.code]
        if (!z) continue
        const T = sumTables([{ by: z, w: 1 }])
        m.set(t.code, { T, n: T.total })
      }
    } else if (hList) {
      for (const pr of profiles) {
        const ps = hList.filter(b => b.pitcherThrows === throws && b.pitchType === pr.type && countFn(b) && (!like || looksLike(b, pr, 1.5)))
        m.set(pr.type, { T: zoneTable(ps.map(fromBatter)), n: ps.length })
      }
    }
    return m
  }, [side, league, types, hList, profiles, throws, like, count, bz, stand])   // eslint-disable-line react-hooks/exhaustive-deps -- countFn follows count

  const pick = pitch ? [pitch] : types.map(t => t.code)
  const his = useMemo(() => zoneTable(pick.flatMap(t => hisBy.get(t) ?? [])), [hisBy, pitch, types])   // eslint-disable-line react-hooks/exhaustive-deps
  // League: each pitch type scaled to his own count of it against this side, so "lefties" means lefties against a mix like his.
  // One hitter: his matching pitches pooled as they are (scaling a small sample would only magnify it).
  const theirs = useMemo(() => {
    const parts = pick.flatMap(t => {
      const o = theirBy.get(t); if (!o || !o.T.total) return []
      const mine = (hisBy.get(t) ?? []).length
      return [{ by: o.T.by, w: side ? (pick.length === 1 ? 1 : mine / o.T.total) : 1 }]
    })
    return parts.length ? sumTables(parts) : null
  }, [theirBy, hisBy, pitch, types, side])   // eslint-disable-line react-hooks/exhaustive-deps
  const theirN = (z: Zone17 | null) => pick.reduce((s, t) => { const o = theirBy.get(t); return s + (o ? (z ? o.T.by[z].n : o.T.total) : 0) }, 0)

  const verdicts = useMemo(() => {
    const out = {} as Record<Zone17, { v: Verdict; d: number | null }>
    for (const z of ZONES17) out[z] = theirs ? verdict(metric, his.by[z], his.total, theirs.by[z], theirs.total, theirN(z)) : { v: 'thin', d: null }
    return out
  }, [his, theirs, metric])   // eslint-disable-line react-hooks/exhaustive-deps -- theirN follows theirBy through theirs
  const shareIn = (T: ZoneTable, map: Record<Zone17, { v: Verdict }>) => {
    const o: Record<Verdict, number> = { him: 0, them: 0, even: 0, thin: 0 }
    for (const z of ZONES17) o[map[z].v] += T.by[z].n
    const n = T.total || 1
    return { him: o.him / n, them: o.them / n, even: o.even / n, thin: o.thin / n, n: T.total }
  }

  const oppName = opp.kind === 'side' ? (opp.side === 'L' ? 'Lefties' : 'Righties') : opp.name
  const oppShort = opp.kind === 'side' ? (opp.side === 'L' ? 'lefties' : 'righties') : opp.name.split(' ').slice(-1)[0]
  const def = defOf(metric)
  const loadingOpp = side ? league === null : !like ? bz === null : hLog === null || (typeof hLog === 'object' && hLog.loading && !hList?.length)
  const oppEmpty = side ? league === 'none' : !like ? bz === 'none' : hLog === 'error'

  return (
    <div className="pd">
      <style>{DASH_CSS + LZ_CSS + OV_CSS}</style>
      <SpinBallStyles />
      <ChartTips>
        {log === null ? <div className="pd-empty">Loading his {season} pitches…</div>
          : log === 'error' || !L ? <div className="pd-empty">No pitch-tracking log for {season}, so the overlay is empty.</div>
          : <>
            <section className="pd-card">
              <h2>Where he wins</h2>
              <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> lay his locations over a hitter’s hot zones: in which zones does he come out ahead, and does he go there?</p>
              <div className="ov-opp" role="group" aria-label="Opponent">
                <span className="ov-lab">Against</span>
                <button className="pd-chip" aria-pressed={opp.kind === 'side' && opp.side === 'L'} onClick={() => setOpp({ kind: 'side', side: 'L' })}>Lefties</button>
                <button className="pd-chip" aria-pressed={opp.kind === 'side' && opp.side === 'R'} onClick={() => setOpp({ kind: 'side', side: 'R' })}>Righties</button>
                {opp.kind === 'hitter' && <button className="pd-chip" aria-pressed onClick={() => { setOpp({ kind: 'side', side: 'L' }); setQuery('') }}>{opp.name} ✕</button>}
                <input className="ov-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Or search a hitter" aria-label="Search a hitter" />
              </div>
              {query.trim().length >= 3 && results.length > 0 && (
                <div className="ov-people">
                  {results.map(r => <button key={r.id} className="ov-person" onClick={() => { setOpp({ kind: 'hitter', id: r.id, name: r.fullName }); setResults([]); setQuery(''); setZone(null) }}><Headshot id={r.id} name={r.fullName} size={28} />{r.fullName}</button>)}
                </div>
              )}
              {lineup && (
                <div className="ov-people">
                  <span className="ov-lab">{lineup.opp ? `Next lineup · ${lineup.opp}` : 'Next lineup'}</span>
                  {lineup.people.map(p => <button key={p.id} className="ov-person" aria-pressed={opp.kind === 'hitter' && opp.id === p.id} onClick={() => { setOpp({ kind: 'hitter', id: p.id, name: p.name }); setZone(null) }}><Headshot id={p.id} name={p.name} size={28} />{p.order}. {p.name}</button>)}
                </div>
              )}
              <div className="lz-pick" role="tablist" aria-label="Choose a pitch" style={{ marginTop: 12 }}>
                <button role="tab" aria-selected={pitch === null} className="lz-pbtn" onClick={() => setPitch(null)}>
                  <span className="lz-all" aria-hidden />
                  <span className="nm">All pitches<span className="u">{L.pitches.toLocaleString()} thrown</span></span>
                </button>
                {L.types.map(t => (
                  <button key={t.code} role="tab" aria-selected={pitch === t.code} className={`lz-pbtn${t.n < THIN_PITCHES ? ' thin' : ''}`} onClick={() => setPitch(t.code)}>
                    <SpinBall code={t.code} spin={{ rpm: t.spin, ivb: t.ivb, hb: t.hb }} size={22} paused={pitch !== t.code} />
                    <span className="nm">{t.name}<span className="u">{pct(t.usage)} · {t.n} thrown</span></span>
                  </button>
                ))}
              </div>
              <div className="lz-filters">
                <div className="pd-chips" role="group" aria-label="Count">
                  <button className="pd-chip" aria-pressed={count === 'all'} onClick={() => setCount('all')}>Any count</button>
                  {COUNT_STATES.map(c => <button key={c.id} className="pd-chip" aria-pressed={count === c.id} onClick={() => setCount(c.id)}>{c.label}</button>)}
                </div>
                {opp.kind === 'hitter' && (
                  <div className="pd-chips" role="group" aria-label="Which of the hitter's pitches">
                    <button className="pd-chip" aria-pressed={like} onClick={() => setLike(true)}>Pitches like his (slower)</button>
                    <button className="pd-chip" aria-pressed={!like} onClick={() => setLike(false)}>Same pitch type</button>
                    <button className="pd-chip" aria-pressed={twoYears} onClick={() => setTwoYears(true)}>{season - 1}–{season}</button>
                    <button className="pd-chip" aria-pressed={!twoYears} onClick={() => setTwoYears(false)}>{season} only</button>
                  </div>
                )}
              </div>
              <p className="pd-tip" style={{ marginBottom: 0 }}>
                {opp.kind === 'side'
                  ? <>His pitches to <b style={{ color: C.ink }}>{oppShort}</b> against every MLB {oppShort.slice(0, -1)} facing {throws === 'R' ? 'right' : 'left'}-handers’ pitches of the same type, weighted to his own mix.</>
                  : !like ? <>His pitches to {stand === 'L' ? 'lefties' : stand === 'R' ? 'righties' : 'his side'} against <b style={{ color: C.ink }}>{opp.name}</b>’s pitches of the same type from {throws === 'R' ? 'right' : 'left'}-handers, {twoYears ? `${season - 1}–${season}` : season}{bz && bz !== 'none' ? ` (${bz.pitches.toLocaleString()} of his pitches${bz.stands.L && bz.stands.R ? `; he bats both ways, shown batting ${stand === 'L' ? 'left' : 'right'}` : ''})` : ''}.</>
                  : hLog === 'locked' ? <>This hitter’s pitch-by-pitch log needs Pro.</>
                  : <>His pitches to {stand === 'L' ? 'lefties' : stand === 'R' ? 'righties' : 'his side'} against <b style={{ color: C.ink }}>{opp.name}</b>’s pitches {like ? 'that look like his (speed, spin, rise and break within 1.5 SD)' : 'of the same type'} from {throws === 'R' ? 'right' : 'left'}-handers{typeof hLog === 'object' && hLog ? `, ${hLog.years.length ? hLog.years.slice().sort().join(' and ') : season}${hLog.loading ? ' (adding last season…)' : ''}` : ''}.</>}
              </p>
            </section>

            {loadingOpp ? <div className="pd-empty">Loading {oppName.toLowerCase() === oppName ? oppName : oppName}…</div>
              : oppEmpty || !theirs ? <div className="pd-empty">{side ? 'No league numbers for this view yet: the league zone table is still loading or has no rows for these filters.' : !like ? `No zone rows for ${opp.kind === 'hitter' ? opp.name : 'this hitter'} against ${throws === 'R' ? 'right' : 'left'}-handers in these seasons.` : hLog === 'locked' ? 'This hitter’s pitches need Pro.' : `No pitches for ${opp.kind === 'hitter' ? opp.name : 'this hitter'} with these filters.`}</div>
              : (
                <div className="pd-cards">
                  <section className="pd-card pd-wide">
                    <h2>The overlay</h2>
                    <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> in each zone, does he do better than {oppShort} usually do there, and how much does he go there?</p>
                    <div className="pd-chips ov-swipe" role="group" aria-label="Number" style={{ marginBottom: 8 }}>
                      {WIN_METRICS.map(m => <button key={m.key} className="pd-chip" aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}>{m.short}</button>)}
                    </div>
                    {/* Desktop: the three views side by side, read left to right (their hot zones, where he throws, who wins). Phones: one map, picked with these chips. */}
                    <div className="pd-chips ov-mob ov-swipe" role="group" aria-label="View" style={{ marginBottom: 12 }}>
                      {VIEWS.map(([k], i) =>
                        <button key={k} className="pd-chip" aria-pressed={view === k} onClick={() => setView(k)}>{i + 1}. {viewLabel(k, opp.kind === 'side', oppName, oppShort)}</button>)}
                    </div>
                    <div className="ov-tri">
                      {VIEWS.map(([k, q], i) => (
                        <div key={k} className={`ov-col${view === k ? ' on' : ''}`}>
                          <div className="ov-step"><span className="ov-num">{i + 1}</span>{viewLabel(k, opp.kind === 'side', oppName, oppShort)}</div>
                          <p className="pd-tip" style={{ margin: '0 0 8px' }}>{q(oppShort)}</p>
                          <OverlayMap stacked view={k} metric={metric} his={his} theirs={theirs} theirN={theirN} verdicts={verdicts} zone={zone} setZone={setZone} throws={throws} stand={stand} oppShort={oppShort} />
                        </div>
                      ))}
                    </div>
                    <ZoneRead metric={metric} his={his} theirs={theirs} theirN={theirN} verdicts={verdicts} zone={zone} setZone={setZone} throws={throws} stand={stand} oppShort={oppShort} />
                    <WinStrip s={shareIn(his, verdicts)} oppShort={oppShort} />
                    <p className="pd-src">{side ? 'League: Baseball Savant pitch-by-pitch data for every MLB regular-season pitch, counted nightly into the same 17 zones (league_zone17).' : like ? 'Hitter: his Baseball Savant pitch log, matched pitch by pitch.' : 'Hitter: his Baseball Savant pitches, counted nightly into the same 17 zones (batter_zone17).'} Him: his {season} pitch log. A zone is called only when both sides have at least {def.min} {def.den}; within {gapText(metric, gapFloor(metric)).slice(1)} is even.</p>
                  </section>

                  <section className="pd-card">
                    <h2>The zone, number by number</h2>
                    <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> everything about {zone ? 'this zone' : 'every zone together'}: him against {oppShort}.</p>
                    <ZoneNumbers zone={zone} setZone={setZone} his={his} theirs={theirs} theirN={theirN} metric={metric} side={side != null} oppName={oppName} oppShort={oppShort} throws={throws} stand={stand} />
                  </section>

                  <section className="pd-card">
                    <h2>Each pitch</h2>
                    <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> with each pitch, how much of it lands where he wins against {oppShort}?</p>
                    {types.map(t => {
                      const mine = zoneTable(hisBy.get(t.code) ?? []), o = theirBy.get(t.code)
                      if (!mine.total) return null
                      const vmap = {} as Record<Zone17, { v: Verdict; d: number | null }>
                      for (const z of ZONES17) vmap[z] = o ? verdict(metric, mine.by[z], mine.total, o.T.by[z], o.T.total, o.T.by[z].n) : { v: 'thin', d: null }
                      const s = shareIn(mine, vmap), a = value(mine.all, metric, mine.total), b = o ? value(o.T.all, metric, o.T.total) : { v: null, n: 0 }
                      return (
                        <div key={t.code} className={`ov-prow${mine.total < 15 ? ' thin' : ''}`} data-tip={`${t.name} to ${oppShort}: ${mine.total} pitches\n${def.short}: him ${fmt(metric, a.v)} · ${oppName} ${fmt(metric, b.v)}`}>
                          <span className="nm"><i className="lz-dot" style={{ background: pitchColor(t.code) }} />{t.name}<span className="n">{mine.total} to {oppShort}{o && !side ? ` · ${o.n} of theirs` : ''}</span></span>
                          <Stack s={s} />
                          <span className="v">{pct(s.him)}<span className="o">he wins</span></span>
                        </div>
                      )
                    })}
                    <StackKey oppShort={oppShort} />
                  </section>

                  <section className="pd-card">
                    <h2>Each count</h2>
                    <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> in each count, how much does he go to the zones where he wins?</p>
                    {COUNT_STATES.map(c => {
                      const T = zoneTable(pick.flatMap(t => (raw.filter(p => p.pitchType === t && p.stand === stand && c.test(p)))))
                      if (!T.total) return null
                      const s = shareIn(T, verdicts)
                      return (
                        <div key={c.id} className={`ov-prow${T.total < 15 ? ' thin' : ''}`}>
                          <span className="nm">{c.label}<span className="n">{T.total} pitches to {stand === 'L' ? 'lefties' : 'righties'}</span></span>
                          <Stack s={s} />
                          <span className="v">{pct(s.him)}<span className="o">he wins</span></span>
                        </div>
                      )
                    })}
                    <StackKey oppShort={oppShort} />
                    <p className="pd-tip">Zones are called from the overlay above{count === 'all' ? '' : ' (with its count filter)'}; each row shows where his pitches in that count landed on it.</p>
                  </section>
                </div>
              )}
          </>}
      </ChartTips>
    </div>
  )
}

/* ------------------------------------------------------------------ the overlay map */
function OverlayMap({ view, metric, his, theirs, theirN, verdicts, zone, setZone, throws, stand, oppShort, stacked }: {
  stacked?: boolean; view: View; metric: Z17Metric; his: ZoneTable; theirs: ZoneTable; theirN: (z: Zone17 | null) => number; verdicts: Record<Zone17, { v: Verdict; d: number | null }>
  zone: Zone17 | null; setZone: (z: Zone17 | null) => void; throws: 'L' | 'R'; stand: 'L' | 'R' | null; oppShort: string
}) {
  const def = defOf(metric)
  const CW = 80, RW = 64, GAP = 3
  const MAXW = 420   // stacked (three across): the map may grow a little to fill its column
  const colX = [0, RW, RW + CW, RW + 2 * CW, RW + 3 * CW], colW = [RW, CW, CW, CW, RW], W = RW * 2 + CW * 3
  const maxShare = Math.max(0.0001, ...ZONES17.map(z => his.by[z].n / (his.total || 1)))
  const theirAll = value(theirs.all, metric, theirs.total).v
  const armLeft = throws === 'R'
  const sideWord = (left: boolean) => (!stand ? (left === armLeft ? 'Arm side' : 'Glove side') : (left === armLeft) === (stand === throws) ? 'Inside' : 'Away')
  return (
    <div className={stacked ? 'ov-mapcol' : 'lz-map'}>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: C.mute, maxWidth: stacked ? MAXW : W, margin: '0 auto 4px' }}><span>← {sideWord(true)}</span><span>{sideWord(false)} →</span></div>
        <svg viewBox={`-2 -2 ${W + 4} ${W + 4}`} width="100%" style={{ maxWidth: stacked ? MAXW : W + 4, display: 'block', margin: '0 auto' }} role="img" aria-label={`Overlay: ${def.label}, him against ${oppShort}, 17 zones, catcher's view`}>
          {ZONES17.map(z => {
            const g = LAYOUT[z], x = colX[g.c], y = colX[g.r], w = colW.slice(g.c, g.c + g.w).reduce((a, b) => a + b, 0), h = colW.slice(g.r, g.r + g.h).reduce((a, b) => a + b, 0)
            const share = his.by[z].n / (his.total || 1)
            const mine = value(his.by[z], metric, his.total), th = value(theirs.by[z], metric, theirs.total), tn = theirN(z)
            const vd = verdicts[z]
            let fill: string = C.card, big = '', small = ''
            if (view === 'wins') {
              fill = VERDICT_FILL[vd.v]
              big = vd.v === 'thin' ? '' : vd.v === 'him' ? 'He wins' : vd.v === 'them' ? `${oppShort.length > 9 ? 'They' : oppShort[0].toUpperCase() + oppShort.slice(1)} win${oppShort.endsWith('s') ? '' : 's'}` : 'Even'
              small = vd.v === 'thin' ? `${Math.round(mine.n)} · ${tn}` : gapText(metric, vd.d)
            } else if (view === 'hot') {
              const ok = th.v != null && tn >= def.min && theirAll != null
              const d = ok ? (th.v! - theirAll!) / (def.spread || 0.1) : 0
              const forHim = def.dir === 'hitter' ? -d : d
              const op = ok ? Math.min(0.8, 0.08 + 0.72 * Math.min(1, Math.abs(d))) : 0
              fill = !ok ? C.sand : Math.abs(d) < 0.1 ? C.card : mixc(forHim > 0 ? C.orange : C.blue, op)
              big = ok ? fmt(metric, th.v) : ''
              small = `${tn} ${def.den.split(' ')[0]}`
            } else {
              fill = mixc(C.orange, 0.06 + 0.8 * (share / maxShare))
              big = pct(share)
              small = `${his.by[z].n}`
            }
            const r = 2 + 6 * Math.sqrt(share / maxShare)   // his usage: a dot in the corner, area by share
            const on = zone === z
            const tip = `${zoneName(z, throws, stand)}\nHis share here: ${pct(share)} (${his.by[z].n} pitches)\n${def.short}: him ${fmt(metric, mine.v)} (${Math.round(mine.n)} ${def.den}) · ${oppShort} ${fmt(metric, th.v)} (${tn})\n${vd.v === 'thin' ? 'Too few to call' : vd.v === 'even' ? 'Even' : vd.v === 'him' ? 'He wins here' : `${oppShort} win here`}`
            return (
              <g key={z} data-tip={tip} onClick={() => setZone(on ? null : z)} style={{ cursor: 'pointer' }} role="button" aria-pressed={on} aria-label={tip.split('\n').join('. ')}>
                <rect x={x + GAP / 2} y={y + GAP / 2} width={w - GAP} height={h - GAP} rx={4} fill={fill} stroke={on ? C.ink : C.line} strokeWidth={on ? 2.5 : 1} />
                {view !== 'his' && his.by[z].n > 0 && <circle cx={x + 13} cy={y + 13} r={r} fill={C.ink} fillOpacity={0.7} stroke={C.card} strokeWidth={1.5} pointerEvents="none" />}
                {big && <text x={x + w / 2} y={y + h / 2 - (small ? 2 : -4)} textAnchor="middle" fontSize={view === 'wins' ? 11 : 15} fontWeight={800} fill={C.ink} pointerEvents="none" style={{ fontVariantNumeric: 'tabular-nums' }}>{big}</text>}
                {small && <text x={x + w / 2} y={y + h / 2 + (big ? 13 : 4)} textAnchor="middle" fontSize={10} fill={C.ink} fillOpacity={0.7} pointerEvents="none" style={{ fontVariantNumeric: 'tabular-nums' }}>{small}</text>}
              </g>
            )
          })}
          <rect x={RW} y={RW} width={CW * 3} height={CW * 3} fill="none" stroke={C.ink} strokeWidth={2} rx={3} pointerEvents="none" />
        </svg>
      </div>
      <div className="lz-key">
        {view === 'wins' && <>
          <p style={{ marginTop: 0 }}>Each zone sets {def.label} for {stand === 'L' ? 'lefties' : 'righties'} against <b style={{ color: C.ink }}>him</b> there beside what <b style={{ color: C.ink }}>{oppShort}</b> usually do{oppShort.endsWith('s') ? '' : 'es'} there.</p>
          <p className="pd-tip" style={{ margin: 0 }}><i className="lz-sw" style={{ background: VERDICT_FILL.him }} />He wins · <i className="lz-sw" style={{ background: VERDICT_FILL.them }} />{oppShort} win · <i className="lz-sw" style={{ background: C.card }} />even · <i className="lz-sw" style={{ background: C.sand }} />too few to call (samples shown: his · theirs).</p>
        </>}
        {view === 'hot' && <>
          <p style={{ marginTop: 0 }}><b style={{ color: C.ink }}>{oppShort[0].toUpperCase() + oppShort.slice(1)}</b>: {def.short} in each zone against pitches like his, set against their own overall ({fmt(metric, theirAll)}).</p>
          <p className="pd-tip" style={{ margin: 0 }}><i className="lz-sw" style={{ background: mixc(C.blue, 0.6) }} />Hot for them (worse for him) · <i className="lz-sw" style={{ background: mixc(C.orange, 0.6) }} />cold for them.</p>
        </>}
        {view === 'his' && <p style={{ marginTop: 0 }}>Share of his pitches to {stand === 'L' ? 'lefties' : 'righties'} in each zone. Darker = more often.</p>}
        {view !== 'his' && <p className="pd-tip" style={{ margin: '4px 0 0' }}><svg width="14" height="14" style={{ verticalAlign: -2, marginRight: 4 }} aria-hidden><circle cx="7" cy="7" r="5" fill={C.ink} fillOpacity={0.7} /></svg>Corner dot = how often he throws there (bigger = more; exact share on tap).</p>}
        <p className="pd-tip" style={{ margin: '4px 0 0' }}>Bold box = the strike zone, catcher’s view. Tap a zone for every number.</p>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ the zone, number by number: three views */
// Who's ahead: every number as a bar off a centre line at the opponent's usual, scaled by that number's normal range (MetricDef.spread),
//   so a .050 xwOBA gap and a 5-point whiff gap read on one scale. Numbers with no better/worse direction (share, swing%, launch angle) are context rows.
// 100 pitches: what happened to 100 of his pitches here (taken: called strike / ball; swung: miss / foul / in play; in play: hard-hit 95+ / other),
//   his split drawn solid and the opponent's as a thin bar beneath each level. Counts straight from the zone aggregates.
// Rings: the 17 zones folded into heart (middle box), edges (the other eight in the zone) and off the plate (the eight outside), after
//   Savant's Heart / Shadow / Chase / Waste swing-take view; our zones don't split chase from waste, so there are three rings, not four.
type NumView = 'ahead' | 'journey' | 'rings'
const sumAgg = (T: ZoneTable, zs: readonly Zone17[]): Agg17 => {
  const o = empty17()
  for (const z of zs) for (const k of Object.keys(o) as (keyof Agg17)[]) o[k] += Number(T.by[z][k] ?? 0)
  return o
}
const RINGS: { id: string; label: string; zs: readonly Zone17[] }[] = [
  { id: 'heart', label: 'Heart', zs: ['z5'] },
  { id: 'edges', label: 'Edges', zs: INNER.filter(z => z !== 'z5') },
  { id: 'off', label: 'Off the plate', zs: RING },
]

function ZoneNumbers({ zone, setZone, his, theirs, theirN, metric, side, oppName, oppShort, throws, stand }: {
  zone: Zone17 | null; setZone: (z: Zone17 | null) => void; his: ZoneTable; theirs: ZoneTable; theirN: (z: Zone17 | null) => number; metric: Z17Metric
  side: boolean; oppName: string; oppShort: string; throws: 'L' | 'R'; stand: 'L' | 'R' | null
}) {
  const [nv, setNv] = useState<NumView>('ahead')
  const A = zone ? his.by[zone] : his.all, B = zone ? theirs.by[zone] : theirs.all
  return (
    <>
      <div className="pd-chips ov-swipe" role="group" aria-label="Number view" style={{ marginBottom: 8 }}>
        {([['ahead', 'Who’s ahead'], ['journey', '100 pitches'], ['rings', 'Heart, edges, off']] as [NumView, string][]).map(([k, l]) =>
          <button key={k} className="pd-chip" aria-pressed={nv === k} onClick={() => setNv(k)}>{l}</button>)}
      </div>
      {nv !== 'rings' && <p className="pd-tip" style={{ marginTop: 0 }}><b style={{ color: C.ink }}>{zone ? zoneName(zone, throws, stand) : 'Every zone'}</b>{zone ? <> · <button type="button" className="ov-link" onClick={() => setZone(null)}>back to every zone</button></> : ': tap a zone on the overlay for one zone.'}</p>}
      {nv === 'ahead' && <AheadBars A={A} B={B} hisTotal={his.total} theirTotal={theirs.total} theirN={theirN(zone)} side={side} oppName={oppName} oppShort={oppShort} />}
      {nv === 'journey' && <Journey A={A} B={B} oppName={oppName} oppShort={oppShort} />}
      {nv === 'rings' && <Rings his={his} theirs={theirs} theirN={theirN} metric={metric} zone={zone} oppName={oppName} oppShort={oppShort} />}
    </>
  )
}

function AheadBars({ A, B, hisTotal, theirTotal, theirN, side, oppName, oppShort }: {
  A: Agg17; B: Agg17; hisTotal: number; theirTotal: number; theirN: number; side: boolean; oppName: string; oppShort: string
}) {
  return (
    <div>
      <div className="ov-ab ov-head" aria-hidden><span /><span className="ax"><span>← {oppShort}</span><span className="c">usual</span><span>him →</span></span><span className="v">Him</span><span className="g">Gap</span></div>
      {GROUPS.map(g => (
        <div key={g.id}>
          <div className="lz-grp">{g.label}</div>
          {Z17_METRICS.filter(m => m.group === g.id).map(m => {
            const a = value(A, m.key, hisTotal), b = value(B, m.key, theirTotal)
            const bn = m.key === 'share' ? theirN : Math.round(b.n)
            const th = thin(m.key, a.n) || a.v == null
            const d = th || b.v == null ? null : a.v! - b.v
            const dirless = m.dir === 'none' || !m.spread
            const s = d == null || dirless ? 0 : Math.max(-1, Math.min(1, better(m.key, d) / m.spread))
            const even = d != null && Math.abs(d) < gapFloor(m.key)
            const col = even ? C.stone : s > 0 ? C.orange : C.blue
            const tip = `${m.label}: ${m.what}\nHim ${fmt(m.key, a.v)} (${Math.round(a.n)} ${m.den}) − ${oppName} ${fmt(m.key, b.v)} (${bn} ${m.den}) = ${gapText(m.key, d)}${dirless ? '\nContext only: neither higher nor lower is better.' : `\nBar length = gap ÷ ${fmt(m.key, m.spread).replace(/^\+/, '')} (this number’s normal range), capped at the edge.`}`
            return (
              <div key={m.key} className={`ov-ab${th ? ' thin' : ''}`} data-tip={tip}>
                <span className="nm">{m.label}<span className="n">{Math.round(a.n)} {m.den}{side ? '' : ` · theirs ${bn}`}{th ? ' · too few to read' : ''}</span></span>
                <span className="bar" aria-hidden>
                  <i className="mid" />
                  {dirless ? <span className="ctx">context</span>
                    : d != null && <i className="fill" style={{ background: col, left: s >= 0 ? '50%' : `${50 + s * 50}%`, width: `${Math.max(1.5, Math.abs(s) * 50)}%` }} />}
                </span>
                <span className="v">{fmt(m.key, a.v)}<span className="o">{oppShort.slice(0, 9)} {fmt(m.key, b.v)}</span></span>
                <span className="g" style={{ color: d == null || even || dirless ? C.mute : s > 0 ? C.orangeText : C.blueText }}>{gapText(m.key, d)}</span>
              </div>
            )
          })}
        </div>
      ))}
      <p className="pd-tip">A bar reaching the edge means a gap of one normal range or more (for example .150 of xwOBA, 20 points of whiff%). Grey stub = within the even band. Tap a row for the sum.</p>
    </div>
  )
}

type Seg = { key: string; label: string; v: number; tone: 'him' | 'them' | 'mid' }
function journeyOf(a: Agg17) {
  const n = a.n || 0, inPlay = a.bbtN || 0
  const contact = Math.max(0, a.swings - a.whiffs), foul = Math.max(0, contact - inPlay)
  const hard = a.bbe ? inPlay * (a.hard / a.bbe) : 0
  const per = (x: number) => (n ? (x / n) * 100 : 0)
  return {
    n, inPlayN: inPlay, barrels: a.lsaN ? a.barrels / a.lsaN : null, hardN: a.bbe,
    l1: [{ key: 'taken', label: 'Taken', v: per(a.takes), tone: 'mid' }, { key: 'swung', label: 'Swung at', v: per(a.swings), tone: 'mid' }] as Seg[],
    l2: [
      { key: 'called', label: 'Called strike', v: per(a.called), tone: 'him' }, { key: 'ball', label: 'Ball', v: per(Math.max(0, a.takes - a.called)), tone: 'them' },
      { key: 'miss', label: 'Miss', v: per(a.whiffs), tone: 'him' }, { key: 'foul', label: 'Foul', v: per(foul), tone: 'mid' }, { key: 'play', label: 'In play', v: per(inPlay), tone: 'mid' },
    ] as Seg[],
    l3: [{ key: 'hard', label: 'Hard-hit', v: per(hard), tone: 'them' }, { key: 'soft', label: 'Other contact', v: per(inPlay - hard), tone: 'him' }] as Seg[],
    // the same split as a share of balls in play, so it fills its own bar
    l3b: [{ key: 'hard', label: 'Hard-hit', v: inPlay ? (hard / inPlay) * 100 : 0, tone: 'them' }, { key: 'soft', label: 'Other contact', v: inPlay ? ((inPlay - hard) / inPlay) * 100 : 0, tone: 'him' }] as Seg[],
  }
}
const TONE_FILL = { him: mixc(C.orange, 0.5), them: mixc(C.blue, 0.5), mid: C.sand }
function Journey({ A, B, oppName, oppShort }: { A: Agg17; B: Agg17; oppName: string; oppShort: string }) {
  const h = journeyOf(A), t = journeyOf(B)
  if (h.n < 15) return <p className="ov-none">Too few pitches here ({h.n}) to draw what happened to them.</p>
  const level = (title: string, hs: Seg[], ts: Seg[], offH = 0, offT = 0) => (
    <div className="ov-lvl">
      <div className="ov-lt">{title}</div>
      <div className="ov-bar big">
        {offH > 0 && <span style={{ width: `${offH}%` }} className="gap" />}
        {hs.map(x => <span key={x.key} style={{ width: `${x.v}%`, background: TONE_FILL[x.tone] }} data-tip={`${x.label}: ${x.v.toFixed(0)} per 100 of his pitches · ${oppName} ${(ts.find(y => y.key === x.key)?.v ?? 0).toFixed(0)}`}>{x.v >= 9 ? <><b>{Math.round(x.v)}</b><em> {x.label}</em></> : x.v >= 4 ? <b>{Math.round(x.v)}</b> : null}</span>)}
      </div>
      <div className="ov-bar ghost" aria-label={`${oppName}`}>
        {offT > 0 && <span style={{ width: `${offT}%` }} className="gap" />}
        {ts.map(x => <span key={x.key} style={{ width: `${x.v}%`, background: TONE_FILL[x.tone] }} />)}
      </div>
    </div>
  )
  const rows: { label: string; a: number; b: number; good: 1 | -1 | 0 }[] = [
    ...h.l2.map((x, i) => ({ label: x.label, a: x.v, b: t.l2[i].v, good: (x.tone === 'him' ? 1 : x.tone === 'them' ? -1 : 0) as 1 | -1 | 0 })),
    { label: 'Hard-hit (95+ mph)', a: h.l3[0].v, b: t.l3[0].v, good: -1 },
  ]
  return (
    <div>
      <p className="pd-tip" style={{ marginTop: 0 }}>What happened to 100 of his pitches here. Thick bar = him; thin bar under it = {oppShort} against pitches like his.</p>
      {level('Did they swing?', h.l1, t.l1)}
      {level('What happened', h.l2, t.l2)}
      {level(`When it was put in play (out of every 100 balls in play)`, h.l3b, t.l3b)}
      <div className="ov-jkey"><span><i className="lz-sw" style={{ background: TONE_FILL.him }} />good for him</span><span><i className="lz-sw" style={{ background: TONE_FILL.them }} />good for the hitter</span><span><i className="lz-sw" style={{ background: TONE_FILL.mid }} />neither</span></div>
      <table className="ov-jt">
        <thead><tr><th>Per 100 pitches</th><th>Him</th><th>{oppName}</th><th>Gap</th></tr></thead>
        <tbody>
          {rows.map(r => { const d = r.a - r.b, c = Math.abs(d) < 1 || r.good === 0 ? C.mute : d * r.good > 0 ? C.orangeText : C.blueText
            return <tr key={r.label}><td>{r.label}</td><td>{r.a.toFixed(1)}</td><td>{r.b.toFixed(1)}</td><td style={{ color: c, fontWeight: 800 }}>{d >= 0 ? '+' : '−'}{Math.abs(d).toFixed(1)}</td></tr> })}
        </tbody>
      </table>
      <p className="pd-src">Him: {h.n} pitches, {h.inPlayN} put in play{h.barrels != null ? `, barrels on ${Math.round(h.barrels * 100)}% of tracked balls in play` : ''}. {oppName}: {Math.round(t.n).toLocaleString()} pitches{t.barrels != null ? `, barrels ${Math.round(t.barrels * 100)}%` : ''}. Ball includes hit-by-pitch; hard-hit is the share of tracked balls in play at 95+ mph applied to all balls in play.</p>
    </div>
  )
}

function Rings({ his, theirs, theirN, metric, zone, oppName, oppShort }: {
  his: ZoneTable; theirs: ZoneTable; theirN: (z: Zone17 | null) => number; metric: Z17Metric; zone: Zone17 | null; oppName: string; oppShort: string
}) {
  const def = defOf(metric)
  const rs = RINGS.map(r => {
    const a = sumAgg(his, r.zs), b = sumAgg(theirs, r.zs), tn = r.zs.reduce((s, z) => s + theirN(z), 0)
    const va = value(a, metric, his.total), vb = value(b, metric, theirs.total)
    return { ...r, share: a.n / (his.total || 1), n: a.n, va, vb, tn, vd: verdict(metric, a, his.total, b, theirs.total, tn), on: zone != null && r.zs.includes(zone) }
  })
  const S = 300, box = [[0, S], [56, S - 56], [108, S - 108]] as const   // outer edge of each ring: off the plate, edges (= the strike zone), heart
  return (
    <div className="ov-rings">
      <svg viewBox={`-2 -2 ${S + 4} ${S + 4}`} width="100%" style={{ maxWidth: 300, display: 'block', margin: '0 auto' }} role="img" aria-label={`Heart, edges and off the plate: ${def.label}, him against ${oppShort}`}>
        {[...rs].reverse().map((r, i) => {
          const [lo, hi] = box[i]
          const tip = `${r.label}: ${pct(r.share)} of his pitches (${r.n})\n${def.short}: him ${fmt(metric, r.va.v)} (${Math.round(r.va.n)} ${def.den}) · ${oppShort} ${fmt(metric, r.vb.v)} (${r.tn})\n${r.vd.v === 'thin' ? 'Too few to call' : r.vd.v === 'even' ? 'Even' : r.vd.v === 'him' ? 'He wins here' : `${oppShort} win here`}`
          return (
            <g key={r.id} data-tip={tip}>
              <rect x={lo} y={lo} width={hi - lo} height={hi - lo} rx={6} fill={VERDICT_FILL[r.vd.v]} stroke={r.on ? C.ink : i === 1 ? C.ink : C.line} strokeWidth={r.on ? 3 : i === 1 ? 2 : 1} />
              <text x={S / 2} y={i === 2 ? S / 2 - 6 : lo + 22} textAnchor="middle" fontSize={i === 2 ? 14 : 12} fontWeight={800} fill={C.ink}>{r.label} · {pct(r.share)}</text>
              <text x={S / 2} y={i === 2 ? S / 2 + 12 : lo + 38} textAnchor="middle" fontSize={11} fill={C.ink} fillOpacity={0.75} style={{ fontVariantNumeric: 'tabular-nums' }}>{r.vd.v === 'thin' ? 'too few to call' : `${fmt(metric, r.va.v)} v ${fmt(metric, r.vb.v)}`}</text>
            </g>
          )
        })}
      </svg>
      <div>
        {rs.map(r => (
          <div key={r.id} className={`ov-rrow2${r.vd.v === 'thin' ? ' thin' : ''}${r.on ? ' on' : ''}`}>
            <span className="nm"><i className="lz-sw" style={{ background: VERDICT_FILL[r.vd.v] }} />{r.label}<span className="n">{pct(r.share)} of his pitches · {r.n}</span></span>
            <span className="v">{fmt(metric, r.va.v)}<span className="o">{oppShort.slice(0, 9)} {fmt(metric, r.vb.v)} · {Math.round(r.va.n)} v {r.tn}</span></span>
            <span className="g" style={{ color: r.vd.v === 'him' ? C.orangeText : r.vd.v === 'them' ? C.blueText : C.mute }}>{gapText(metric, r.vd.d)}</span>
          </div>
        ))}
        <p className="pd-tip">Rings use the overlay’s number ({def.short}) and its rules. Heart = the middle of the zone; edges = the rest of the strike zone (bold box); off the plate = everything outside it.{zone ? ' The ring holding your tapped zone is outlined.' : ''}</p>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ the read: the overlay in words, zone by zone */
// Three lists, all read straight off the overlay's own verdicts (same number, same samples, same "too few to call" rule):
//   How he wins: zones he wins, most-used first. Where he's vulnerable: zones the opponent wins, most-used first.
//   Room to go more: zones he wins that get under RARE_SHARE of his pitches, biggest gap first.
function ZoneRead({ metric, his, theirs, theirN, verdicts, zone, setZone, throws, stand, oppShort }: {
  metric: Z17Metric; his: ZoneTable; theirs: ZoneTable; theirN: (z: Zone17 | null) => number; verdicts: Record<Zone17, { v: Verdict; d: number | null }>
  zone: Zone17 | null; setZone: (z: Zone17 | null) => void; throws: 'L' | 'R'; stand: 'L' | 'R' | null; oppShort: string
}) {
  const def = defOf(metric)
  const share = (z: Zone17) => his.by[z].n / (his.total || 1)
  const gapFor = (z: Zone17) => { const d = verdicts[z].d; return d == null ? 0 : Math.abs(d) }
  const wins = ZONES17.filter(z => verdicts[z].v === 'him' && his.by[z].n > 0)
  const cols: { title: string; tone: 'him' | 'them'; q: string; rows: Zone17[]; none: string }[] = [
    { title: 'How he wins', tone: 'him', q: `Zones where he beats what ${oppShort} usually do, the ones he uses most first.`,
      rows: [...wins].sort((a, b) => share(b) - share(a)).slice(0, 3), none: `No zone where he comes out ahead on ${def.short} with enough pitches to call.` },
    { title: 'Where he’s vulnerable', tone: 'them', q: `Zones where ${oppShort} do better against him than usual, the ones he still uses most first.`,
      rows: ZONES17.filter(z => verdicts[z].v === 'them' && his.by[z].n > 0).sort((a, b) => share(b) - share(a)).slice(0, 3), none: `No zone where ${oppShort} come out ahead on ${def.short}.` },
    { title: 'Room to go more', tone: 'him', q: `Zones he wins that get fewer than 1 in ${Math.round(1 / RARE_SHARE)} of his pitches, biggest gap first.`,
      rows: wins.filter(z => share(z) < RARE_SHARE).sort((a, b) => gapFor(b) - gapFor(a)).slice(0, 3), none: 'Every zone he wins already gets a regular share of his pitches.' },
  ]
  return (
    <div className="ov-read">
      {cols.map(c => (
        <div key={c.title} className="ov-rcol">
          <div className="ov-rhead"><i className="lz-sw" style={{ background: VERDICT_FILL[c.tone] }} />{c.title}</div>
          <p className="pd-tip" style={{ margin: '0 0 4px' }}>{c.q}</p>
          {c.rows.length === 0 ? <p className="ov-none">{c.none}</p> : c.rows.map(z => {
            const a = value(his.by[z], metric, his.total), b = value(theirs.by[z], metric, theirs.total), tn = theirN(z)
            const on = zone === z
            const tip = `${zoneName(z, throws, stand)}\n${def.short}: him ${fmt(metric, a.v)} (${Math.round(a.n)} ${def.den}) − ${oppShort} ${fmt(metric, b.v)} (${tn} ${def.den}) = ${gapText(metric, verdicts[z].d)}\nHis share here: ${his.by[z].n} of ${his.total} pitches = ${pct(share(z))}`
            return (
              <button key={z} type="button" className="ov-rrow" aria-pressed={on} data-tip={tip} onClick={() => setZone(on ? null : z)}>
                <span className="nm">{zoneName(z, throws, stand)}<span className="n">{pct(share(z))} of his pitches · {his.by[z].n} thrown</span></span>
                <span className="v">{fmt(metric, a.v)}<span className="o">{oppShort.slice(0, 9)} {fmt(metric, b.v)} · {Math.round(a.n)} v {tn}</span></span>
                <span className="g" style={{ color: c.tone === 'him' ? C.orangeText : C.blueText }}>{gapText(metric, verdicts[z].d)}</span>
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function WinStrip({ s, oppShort }: { s: { him: number; them: number; even: number; thin: number; n: number }; oppShort: string }) {
  return (
    <div className="ov-strip">
      <div className="ov-kpi"><b style={{ color: C.orangeText }}>{pct(s.him)}</b><span>of his pitches go to zones he wins</span></div>
      <div className="ov-kpi"><b style={{ color: C.blueText }}>{pct(s.them)}</b><span>to zones {oppShort} win</span></div>
      <div className="ov-kpi"><b>{pct(s.even)}</b><span>to even zones · {pct(s.thin)} too few to call</span></div>
      <div className="ov-kpi" style={{ gridColumn: '1 / -1' }}><Stack s={s} big /></div>
    </div>
  )
}
function Stack({ s, big }: { s: { him: number; them: number; even: number; thin: number }; big?: boolean }) {
  const seg: [number, string][] = [[s.him, VERDICT_FILL.him], [s.even, C.card], [s.them, VERDICT_FILL.them], [s.thin, C.sand]]
  return (
    <span className={`ov-stack${big ? ' big' : ''}`} aria-hidden>
      {seg.filter(([v]) => v > 0).map(([v, c], i) => <span key={i} style={{ width: `${v * 100}%`, background: c }} />)}
    </span>
  )
}
function StackKey({ oppShort }: { oppShort: string }) {
  return <p className="pd-tip"><i className="lz-sw" style={{ background: VERDICT_FILL.him }} />where he wins · <i className="lz-sw" style={{ background: C.card }} />even · <i className="lz-sw" style={{ background: VERDICT_FILL.them }} />where {oppShort} win · <i className="lz-sw" style={{ background: C.sand }} />too few to call.</p>
}

const OV_CSS = `
  .ov-tri{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;align-items:start}
  .ov-col{min-width:0}
  .ov-step{display:flex;align-items:center;gap:8px;font-size:16px;font-weight:700;color:${C.ink};margin-bottom:4px}
  .ov-num{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:6px;background:${C.orangeTint};border:1px solid ${C.orangeBorder};color:${C.orangeText};font-size:12px;font-weight:800}
  .ov-mapcol{display:flex;flex-direction:column;gap:8px}
  .ov-mapcol .lz-key{font-size:12px}
  .ov-mob{display:none}
  @media (max-width:899px){.ov-swipe{flex-wrap:nowrap;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;margin-left:-4px;margin-right:-4px;padding:0 4px}.ov-swipe::-webkit-scrollbar{display:none}.ov-swipe>*{flex-shrink:0;scroll-snap-align:start}}
  @media (max-width:899px){.ov-mob{display:flex}.ov-tri{grid-template-columns:minmax(0,1fr)}.ov-col{display:none}.ov-col.on{display:block}.ov-col .ov-step{display:none}}
  .ov-link{all:unset;cursor:pointer;color:${C.orangeText};font-weight:700;text-decoration:underline;text-underline-offset:2px}
  .ov-head{border-top:none;min-height:0;padding:4px 0;font-size:10px;font-weight:700;color:${C.mute}}
  .ov-head .ax{display:flex;justify-content:space-between;gap:4px} .ov-head .ax .c{color:${C.faint}}
  .ov-head .v,.ov-head .g{font-size:10px;font-weight:700;color:${C.mute}}
  .ov-bar em{font-style:normal}
  .ov-ab{display:grid;grid-template-columns:minmax(0,38%) minmax(60px,1fr) 64px 56px;gap:12px;align-items:center;padding:8px 0;border-top:1px solid ${C.line};font-size:12px;min-height:44px;box-sizing:border-box}
  .ov-ab.thin{opacity:.5}
  .ov-ab .nm{display:flex;flex-direction:column;font-weight:700;color:${C.ink}} .ov-ab .n{font-size:10px;font-weight:500;color:${C.faint}}
  .ov-ab .bar{position:relative;height:16px}
  .ov-ab .bar .mid{position:absolute;left:50%;top:-4px;bottom:-4px;width:1px;background:${C.lineStrong}}
  .ov-ab .bar .fill{position:absolute;top:3px;height:10px;border-radius:2px}
  .ov-ab .bar .ctx{position:absolute;left:50%;transform:translateX(-50%);top:1px;font-size:10px;color:${C.faint};background:${C.card};padding:0 4px}
  .ov-ab .v{display:flex;flex-direction:column;text-align:right;font-size:14px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums}
  .ov-ab .v .o{font-size:10px;font-weight:500;color:${C.mute}}
  .ov-ab .g{text-align:right;font-size:12px;font-weight:800;font-variant-numeric:tabular-nums}
  @media (max-width:560px){.ov-ab{grid-template-columns:minmax(0,1fr) 64px 48px;row-gap:4px}.ov-ab .bar{grid-column:1/-1;grid-row:2}}
  .ov-lvl{margin:12px 0}
  .ov-lt{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute};margin-bottom:4px}
  .ov-bar{display:flex;width:100%;overflow:hidden;border-radius:4px}
  .ov-bar span{display:flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap;overflow:hidden;font-size:11px;color:${C.ink};min-width:0}
  .ov-bar span + span{border-left:2px solid ${C.card}}
  .ov-bar .gap{background:transparent;border-left:none!important}
  .ov-bar .gap + span{border-left:none}
  .ov-bar.big{height:36px} .ov-bar.ghost{height:8px;margin-top:3px;opacity:.75}
  .ov-bar b{font-weight:800;font-variant-numeric:tabular-nums}
  .ov-jkey{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11px;color:${C.body};margin:8px 0}
  .ov-jt{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;margin-top:8px}
  .ov-jt th{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute};text-align:right;padding:6px 8px;background:${C.sand}}
  .ov-jt th:first-child,.ov-jt td:first-child{text-align:left}
  .ov-jt td{padding:6px 8px;border-top:1px solid ${C.line};text-align:right;color:${C.ink}}
  .ov-rings{display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:16px;align-items:start}
  @media (max-width:700px){.ov-rings{grid-template-columns:minmax(0,1fr)}}
  .ov-rrow2{display:grid;grid-template-columns:minmax(0,1fr) auto 56px;gap:12px;align-items:center;padding:8px;border-top:1px solid ${C.line};font-size:12px;min-height:44px;box-sizing:border-box}
  .ov-rrow2.thin{opacity:.5} .ov-rrow2.on{background:${C.orangeTint}}
  .ov-rrow2 .nm{display:flex;flex-wrap:wrap;align-items:center;gap:0 6px;font-weight:700;color:${C.ink}} .ov-rrow2 .n{flex-basis:100%;font-size:10px;font-weight:500;color:${C.faint}}
  .ov-rrow2 .v{display:flex;flex-direction:column;text-align:right;font-size:14px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums}
  .ov-rrow2 .v .o{font-size:10px;font-weight:500;color:${C.mute}}
  .ov-rrow2 .g{text-align:right;font-size:13px;font-weight:800;font-variant-numeric:tabular-nums}
  .ov-read{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;margin-top:24px;padding-top:16px;border-top:1px solid ${C.line}}
  @media (max-width:899px){.ov-read{grid-template-columns:minmax(0,1fr);gap:16px}}
  .ov-rcol{min-width:0}
  .ov-rhead{display:flex;align-items:center;gap:8px;font-size:16px;font-weight:700;color:${C.ink};margin-bottom:4px}
  .ov-none{font-size:12px;color:${C.faint};margin:8px 0 0}
  .ov-rrow{all:unset;box-sizing:border-box;cursor:pointer;width:100%;min-height:44px;display:grid;grid-template-columns:minmax(0,1fr) auto 56px;gap:12px;align-items:center;padding:8px;border-top:1px solid ${C.line};font-size:12px}
  .ov-rrow:hover{background:${C.soft}} .ov-rrow[aria-pressed="true"]{background:${C.orangeTint}}
  .ov-rrow:focus-visible{outline:2px solid ${C.orange};outline-offset:-2px}
  .ov-rrow .nm{display:flex;flex-direction:column;font-weight:700;color:${C.ink}} .ov-rrow .n{font-size:10px;font-weight:500;color:${C.faint}}
  .ov-rrow .v{display:flex;flex-direction:column;text-align:right;font-size:14px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums}
  .ov-rrow .v .o{font-size:10px;font-weight:500;color:${C.mute}}
  .ov-rrow .g{text-align:right;font-size:13px;font-weight:800;font-variant-numeric:tabular-nums}
  .ov-opp{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
  .ov-lab{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute}}
  .ov-search{min-height:44px;box-sizing:border-box;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;font:inherit;font-size:14px;color:${C.ink};background:${C.card};min-width:200px;flex:1;max-width:320px}
  .ov-search:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  .ov-people{display:flex;gap:8px;align-items:center;overflow-x:auto;scrollbar-width:none;margin-top:8px;padding-bottom:2px}
  .ov-person{all:unset;box-sizing:border-box;cursor:pointer;flex-shrink:0;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:4px 12px 4px 4px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font-size:13px;font-weight:700;color:${C.ink};white-space:nowrap}
  .ov-person:hover{background:${C.soft}} .ov-person[aria-pressed="true"]{border-color:${C.orange};background:${C.orangeTint}}
  .ov-person:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  .ov-strip{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:16px;padding-top:12px;border-top:1px solid ${C.line}}
  .ov-kpi{display:flex;flex-direction:column;font-size:12px;color:${C.body}} .ov-kpi b{font-size:28px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums}
  @media (max-width:560px){.ov-strip{grid-template-columns:minmax(0,1fr)}}
  .ov-stack{display:flex;height:10px;border-radius:4px;overflow:hidden;border:1px solid ${C.line};background:${C.card}}
  .ov-stack.big{height:14px}
  .ov-stack span{display:block;height:100%}
  .ov-stack span + span{border-left:2px solid ${C.card}}
  .ov-prow{display:grid;grid-template-columns:minmax(0,1fr) minmax(80px,200px) 64px;gap:12px;align-items:center;padding:8px 0;border-top:1px solid ${C.line};font-size:12px}
  .ov-prow.thin{opacity:.5}
  .ov-prow .nm{display:flex;flex-wrap:wrap;align-items:center;gap:0 6px;font-weight:700;color:${C.ink}} .ov-prow .n{flex-basis:100%;font-size:10px;font-weight:500;color:${C.faint}}
  .ov-prow .v{display:flex;flex-direction:column;text-align:right;font-size:14px;font-weight:800;color:${C.orangeText};font-variant-numeric:tabular-nums}
  .ov-prow .v .o{font-size:10px;font-weight:500;color:${C.mute}}
  @media (max-width:560px){.ov-head{display:block}.ov-head>span:not(.ax){display:none}.ov-bar em{display:none}.ov-prow{grid-template-columns:minmax(0,1fr) 64px;row-gap:4px}.ov-prow .ov-stack{grid-column:1/-1;grid-row:2}}
`
