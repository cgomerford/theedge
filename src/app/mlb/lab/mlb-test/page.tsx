// src/app/mlb/lab/mlb-test/page.tsx
//
// The MLB test. Re-reads a minor leaguer's results through the lens of WHO he faced: for a Triple-A or Florida State League batter, how he did against pitchers who have gone on to
// (or never reached) the majors; for a pitcher, the same against hitters. Opponent quality is each opponent's own major-league record so far (player_mlb_outcome: not reached, brief,
// regular, established, star), so a long run of plate appearances against a future star counts for more than the same line against pitchers who never got there.
//
// Reads precomputed rows only (milb_pa, player_mlb_outcome: scripts/build_milb_pa.py and scripts/build_player_mlb_outcome.py); nothing is fetched from an outside API here and nothing is
// predicted: every sentence describes what has happened, with the plate appearances behind it. Free page (no Pro gate yet), so there is no isPro here.
// Not built yet, and shown as such rather than invented: tests on MLB-grade pitches and the four "mold" presets (they need the per-pitch table for these levels with batter ids), and the
// league comparison "typical change for hitters at his level" (needs a league baseline per level).

import type { Metadata } from 'next'
import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import FollowControl from '@/components/signup/FollowControl'
import MlbTestPicker from '@/components/mlb-test/MlbTestPicker'
import { CallUpPairs, EdgeBars, GroupBars, ValueBars, type ValueRow, LevelLine, OpponentMix, RollingForm, type EdgeRow, type GroupRow, type LevelRow, type MixRow, type RollRow, type LevelMark } from '@/components/mlb-test/Charts'
import { leagueLines } from '@/lib/mlb-test/league'
import { BattedTrend, HotZones, PitchMap, SprayMap, type MapView, type TrendPoint } from '@/components/mlb-test/MapCharts'
import { combine, loadMajorMaps, loadMinorMaps, type MapSet } from '@/lib/mlb-test/maps'
import { edge, readOf, type ReadLevel } from '@/lib/mlb-test/read'
import { loadMlbLine } from '@/lib/mlb-test/mlb-line'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { pageMeta } from '@/lib/seo'
import { Headshot } from '@/components/home/Logo'
import { loadMlbTestPlayer, loadSimilarArms, loadWatchlist, suggestedPlayers, type SimilarArm } from '@/lib/mlb-test/data'
import { bySituation, byMeeting, byTier, lastBefore, lineOf, mlbLevelSplit, notableOpponents, opponentIndex, opponentList, rolling, verdict, type Rates } from '@/lib/mlb-test/aggregate'
import { FELL_AWAY, HELD_WITHIN, LEVEL_LABEL, MIN_SPLIT_PA, MLB_LEVEL, MLB_LIKE_DISTANCE, READ, TIERS, TIER_LABEL, TIER_SHORT, WATCH, WATCH_BUCKETS } from '@/lib/mlb-test/config'
import { playerPath } from '@/lib/player-slug'

export const metadata: Metadata = pageMeta({
  title: 'The MLB test',
  description: 'How a minor-league player, from Single-A to Triple-A, has done against opponents who went on to the majors, and against those who did not, level by level, with the plate appearances behind every number.',
  path: '/mlb/lab/mlb-test',
})
export const dynamic = 'force-dynamic'

const INK = '#1A1A1A', ORANGE = '#FF5722', LINE = '#e7e2d8', MUTE = '#8a8275', CREAM = '#FAF8F3', SOFT = '#5b5347'
const card: React.CSSProperties = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, padding: 18, minWidth: 0 }
const kicker: React.CSSProperties = { fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE, margin: '0 0 6px' }
const q: React.CSSProperties = { margin: '0 0 12px', fontSize: 15, color: SOFT, lineHeight: 1.5 }
const th: React.CSSProperties = { textAlign: 'right', padding: '6px 8px', fontSize: 12, color: MUTE, fontWeight: 700 }
const td: React.CSSProperties = { textAlign: 'right', padding: '7px 8px', fontVariantNumeric: 'tabular-nums' }

const p3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
const pct = (v: number | null) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`)
const small = (pa: number) => pa < MIN_SPLIT_PA

type SP = { player?: string; role?: string; level?: string; season?: string; wr?: string; wl?: string }
const WATCH_LEVELS = ['aaa', 'aa', 'higha', 'a', 'fsl']

function RateCells({ r }: { r: Rates }) {
  return (<>
    <td style={td}>{r.pa.toLocaleString('en-US')}</td><td style={td}>{r.pitchPa > 0 ? r.pitches.toLocaleString('en-US') : '—'}</td><td style={td}>{r.pitchesPerPa != null ? r.pitchesPerPa.toFixed(2) : '—'}</td><td style={td}>{p3(r.avg)}</td><td style={td}>{p3(r.obp)}</td><td style={td}>{p3(r.slg)}</td><td style={td}>{pct(r.kPct)}</td><td style={td}>{pct(r.bbPct)}</td>
  </>)
}
const HEAD = ['PA', 'Pitches', 'P/PA', 'AVG', 'OBP', 'SLG', 'K%', 'BB%']
const PITCH_NAME: Record<string, string> = { FF: 'Four-seam', SI: 'Sinker', FC: 'Cutter', SL: 'Slider', ST: 'Sweeper', SV: 'Slurve', CU: 'Curveball', KC: 'Knuckle curve', CH: 'Changeup', FS: 'Splitter', KN: 'Knuckleball' }

export default async function MlbTestPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const id = Number(sp.player)
  const wantedRole = sp.role === 'pitch' ? 'pitch' : sp.role === 'bat' ? 'bat' : undefined
  const data = Number.isFinite(id) && id > 0 ? await loadMlbTestPlayer(id, wantedRole) : null
  const suggestions = data ? [] : await suggestedPlayers()
  // the home screen: players worth a look, in named buckets, at every level (mlb_test_watchlist, rebuilt nightly)
  const wr: 'bat' | 'pitch' = sp.wr === 'pitch' ? 'pitch' : 'bat'
  const wl = WATCH_LEVELS.includes(String(sp.wl)) ? String(sp.wl) : ''
  const watch = data ? [] : await loadWatchlist()
  const watchHref = (over: Partial<SP>) => { const u = new URLSearchParams(); const m = { wr, wl, ...over }; for (const [k, v] of Object.entries(m)) if (v) u.set(k, String(v)); const q2 = u.toString(); return `/mlb/lab/mlb-test${q2 ? `?${q2}` : ''}` }

  // filters: level and season narrow his plate appearances; the opponent tiers stay each opponent's own record
  const levels = data ? [...new Set(data.rows.map(r => r.level))].sort() : []
  const seasons = data ? [...new Set(data.rows.map(r => r.season))].sort() : []
  const level = sp.level && levels.includes(sp.level) ? sp.level : ''
  const season = Number(sp.season) && seasons.includes(Number(sp.season)) ? Number(sp.season) : 0
  const rows = data ? data.rows.filter(r => (!level || r.level === level) && (!season || r.season === season)) : []
  const role = data?.role ?? 'bat'
  const keepQs = (over: Partial<SP>) => {
    const u = new URLSearchParams()
    const merged = { player: sp.player, role: data?.role, level: sp.level, season: sp.season, ...over }
    for (const [k, v] of Object.entries(merged)) if (v) u.set(k, String(v))
    return `/mlb/lab/mlb-test?${u.toString()}`
  }
  const keep = (level ? `&level=${level}` : '') + (season ? `&season=${season}` : '')

  const tiers = data ? byTier(rows, role, data.outcomes) : null
  const split = data ? mlbLevelSplit(rows, role, data.outcomes) : null
  const index = data ? opponentIndex(rows, role, data.outcomes) : null
  const notable = data ? notableOpponents(rows, role, data.outcomes) : []
  const situations = data ? bySituation(rows, role, data.outcomes) : []
  const meetings = data ? byMeeting(rows, role) : []
  const opps = data ? opponentList(rows, role, data.outcomes) : []
  // "throws like a major leaguer": for hitters only (it matches the PITCHERS he faced to major leaguers by pitch shape); the 150 he saw most are matched
  const similar: SimilarArm[] = data && role === 'bat' ? await loadSimilarArms(opps.slice().sort((a, b) => b.rates.pa - a.rates.pa).slice(0, 150).map(o => ({ id: o.id, name: o.name }))) : []
  const paBy = new Map(opps.map(o => [o.id, o.rates]))
  const likeMlb = similar.filter(a => a.comp.distance <= MLB_LIKE_DISTANCE)
  const likeStats = { arms: likeMlb.length, tracked: similar.length, pa: likeMlb.reduce((a, x) => a + (paBy.get(x.opponentId)?.pa ?? 0), 0), pitches: likeMlb.reduce((a, x) => a + (paBy.get(x.opponentId)?.pitches ?? 0), 0) }
  const comps = (() => {
    const m = new Map<number, { name: string; team: string; arms: number; pa: number; pitches: number }>()
    for (const a of likeMlb) { const c = m.get(a.comp.pitcherId) ?? { name: a.comp.name, team: a.comp.teamAbbr, arms: 0, pa: 0, pitches: 0 }; const r = paBy.get(a.opponentId); c.arms++; c.pa += r?.pa ?? 0; c.pitches += r?.pitches ?? 0; m.set(a.comp.pitcherId, c) }
    return [...m.values()].sort((a, b) => b.pa - a.pa || b.arms - a.arms).slice(0, 10)
  })()
  // the dashboard: levels in climbing order, with his line, the competition mix and the headline numbers at each
  const LADDER = ['fsl', 'a', 'higha', 'aa', 'aaa']
  const levelRows: LevelRow[] = data ? LADDER.filter(l => rows.some(r => r.level === l)).map(l => {
    const rs = rows.filter(r => r.level === l); const rt = lineOf(rs); const ix = opponentIndex(rs, role, data.outcomes)
    return { level: l, label: LEVEL_LABEL[l] ?? l, pa: rt.pa, obp: rt.obp, slg: rt.slg, ops: rt.ops, kPct: rt.kPct, bbPct: rt.bbPct, mlbShare: ix.mlbShare }
  }) : []
  const mixRows: MixRow[] = data ? levelRows.map(lr => {
    const rs = rows.filter(r => r.level === lr.level); const bt = byTier(rs, role, data.outcomes).tiers
    const row: MixRow = { level: lr.level, label: lr.label, pa: lr.pa }
    for (const t of bt) row[t.tier] = t.rates.pa
    return row
  }) : []
  const groupBars: GroupRow[] = tiers ? tiers.tiers.map(t => ({ key: t.tier, label: TIER_LABEL[t.tier].replace(' major leaguer', '').replace('Has not reached the majors', 'Not reached').replace('Reached the majors briefly', 'Brief'), pa: t.rates.pa, obp: t.rates.obp })) : []
  const totalLine = data ? lineOf(rows) : null
  const marquee = opps.filter(o => o.tier === 'star' || o.tier === 'established').slice(0, 6)
  const unit = role === 'bat' ? 'PA' : 'BF'
  // his major-league line (one cached MLB call), only when his record says he has played there
  const mlbLine = data?.self && data.self.mlb_sample > 0 ? await loadMlbLine(data.id, role) : null
  if (mlbLine && !level && !season) levelRows.push({ level: 'mlb', label: 'Majors', pa: mlbLine.total.sample, obp: mlbLine.total.obp, slg: mlbLine.total.slg, ops: mlbLine.total.ops, kPct: mlbLine.total.kPct, bbPct: mlbLine.total.bbPct, mlbShare: null, major: true })
  // rolling form across every plate appearance in view, with a mark where he moved to a new level
  const sortedRows = [...rows].sort((a, b) => a.game_date.localeCompare(b.game_date) || a.game_pk - b.game_pk || a.at_bat_number - b.at_bat_number)
  const ROLL_WINDOW = 75
  const rollRows: RollRow[] = rolling(sortedRows, ROLL_WINDOW, 10).map(r => ({ ...r, label: LEVEL_LABEL[r.level] ?? r.level }))
  const marks: LevelMark[] = sortedRows.reduce<LevelMark[]>((acc, r, idx) => (idx > 0 && r.level !== sortedRows[idx - 1].level ? [...acc, { i: idx + 1, label: LEVEL_LABEL[r.level] ?? r.level }] : acc), [])
    .filter(m => rollRows.length > 0 && m.i >= rollRows[0].i)
  // the call-up: his last stretch before it, as many plate appearances as he has had in the majors, beside the majors line
  const debut = data?.self?.debut_date ?? null
  const preN = mlbLine ? Math.min(mlbLine.total.sample, 600) : 0
  const preRows = data && mlbLine && debut ? lastBefore(data.rows, debut, preN) : []
  const preLine = preRows.length >= 30 ? lineOf(preRows) : null
  const preLevels = [...new Set(preRows.map(r => r.level))].map(l => LEVEL_LABEL[l] ?? l).join(' and ')
  // "against his league": his OPS at each level and season divided by the league's, weighted by plate appearances (all his plate appearances, whatever the filters say, so the read does not move with them)
  const allRows = data ? data.rows : []
  const lg = data ? await leagueLines([...new Set(allRows.map(r => `${r.level}|${r.season}`))].map(k => { const [level, sn] = k.split('|'); return { level, season: Number(sn) } })) : new Map()
  const readLevels: ReadLevel[] = data ? LADDER.filter(l => allRows.some(r => r.level === l)).map(l => {
    const rs = allRows.filter(r => r.level === l)
    let num = 0, den = 0
    for (const sn of [...new Set(rs.map(r => r.season))]) {
      const seasonRows = rs.filter(r => r.season === sn); const ln = lineOf(seasonRows); const base = lg.get(`${l}|${sn}`)
      if (base && ln.ops != null) { num += ln.pa * (ln.ops / base.ops); den += ln.pa }
    }
    return { level: l, label: LEVEL_LABEL[l] ?? l, pa: rs.length, rel: den ? num / den : null }
  }) : []
  const edgeRows: EdgeRow[] = readLevels.filter(l => l.rel != null).map(l => ({ level: l.level, label: l.label, pa: l.pa, rel: l.rel, edge: edge(l.rel, role) }))
  if (data?.self && data.self.mlb_sample > 0 && data.self.mlb_rel_ops != null) edgeRows.push({ level: 'mlb', label: 'Majors', pa: data.self.mlb_sample, rel: data.self.mlb_rel_ops, edge: edge(data.self.mlb_rel_ops, role), major: true })
  const topLevel = [...readLevels].reverse().find(l => l.pa >= READ.minLevelPa)
  const allSplit = data ? mlbLevelSplit(allRows, role, data.outcomes) : null
  // pitch maps, hot zones and batted-ball shape: his minor-league maps (milb_pitch_maps, empty until loaded) beside his major-league ones (pitch_events), one view per level
  const [minorMaps, majorMaps] = data ? await Promise.all([loadMinorMaps(data.id, role), data.self && data.self.mlb_sample > 0 ? loadMajorMaps(data.id, role) : Promise.resolve([] as MapSet[])]) : [[] as MapSet[], [] as MapSet[]]
  const inView = (m: MapSet) => (!season || m.season === season) && (m.level === 'mlb' || !level || m.level === level)
  const mapViews: MapView[] = [...LADDER, 'mlb'].flatMap(l => {
    const sets = [...minorMaps, ...majorMaps].filter(m => m.level === l && inView(m))
    const c = combine(sets)
    return c ? [{ key: l, label: l === 'mlb' ? 'The majors' : (LEVEL_LABEL[l] ?? l), pitches: c.pitches, tracked: c.tracked, bip: c.bip, szTop: c.szTop, szBot: c.szBot, cells: c.cells, points: c.points, spray: c.spray } as MapView] : []
  })
  const trendPoints: TrendPoint[] = [...LADDER, 'mlb'].flatMap(l => {
    const by = new Map<string, MapSet['batted']>()
    for (const m of [...minorMaps, ...majorMaps].filter(x => x.level === l && inView(x))) for (const [mo, b] of Object.entries(m.monthly)) { const cur = by.get(mo); by.set(mo, cur ? (Object.fromEntries(Object.keys(b).map(k => [k, (cur as Record<string, number>)[k] + (b as unknown as Record<string, number>)[k]])) as unknown as MapSet['batted']) : b) }
    return [...by.entries()].map(([mo, b]) => ({ key: `${mo}|${l}`, month: mo, level: l, label: new Date(`${mo}-15T12:00:00`).toLocaleDateString('en-US', { month: 'short', year: '2-digit' }), n: b.n, gb: b.gb, ld: b.ld, fb: b.fb, pu: b.pu, hard: b.hard, la_sum: b.la_sum, la_n: b.la_n, ev_n: b.ev_n }))
  }).sort((a, b) => a.month.localeCompare(b.month) || LADDER.indexOf(a.level) - LADDER.indexOf(b.level)).filter(p => p.n > 0 || p.la_n > 0)
  const bbByLevel = mapViews.map(v => { const sets = [...minorMaps, ...majorMaps].filter(m => m.level === v.key && inView(m)); const c = combine(sets); return { key: v.key, label: v.label, n: c?.batted.n ?? 0, gb: c?.batted.gb ?? 0, la: c && c.batted.la_n ? c.batted.la_sum / c.batted.la_n : null, bip: c?.bip ?? 0 } }).filter(x => x.bip > 0)
  // power as he climbs: his isolated power (SLG minus AVG) against the league's at the same level and season, and his ground-ball rate, level by level
  const powerRows: ValueRow[] = data ? LADDER.filter(l => allRows.some(r => r.level === l)).flatMap(l => {
    const rs = allRows.filter(r => r.level === l)
    let num = 0, den = 0
    for (const sn of [...new Set(rs.map(r => r.season))]) { const ln = lineOf(rs.filter(r => r.season === sn)); const b = lg.get(`${l}|${sn}`); if (b && ln.slg != null && ln.avg != null && b.iso > 0) { num += ln.pa * ((ln.slg - ln.avg) / b.iso); den += ln.pa } }
    return den ? [{ key: l, label: LEVEL_LABEL[l] ?? l, n: rs.length, value: num / den - 1 }] : []
  }) : []
  const gbRows: ValueRow[] = bbByLevel.filter(b => b.n > 0).map(b => ({ key: b.key, label: b.label, n: b.bip, value: b.gb / b.n, major: b.key === 'mlb' }))
  const theRead = data && allSplit ? readOf({
    role, levels: readLevels,
    mlb: data.self && data.self.mlb_sample > 0 ? { sample: data.self.mlb_sample, rel: data.self.mlb_rel_ops } : null,
    vsMlb: { pa: allSplit.mlb.pa, obp: allSplit.mlb.obp, overallObp: allSplit.all.obp, verdict: verdict(allSplit.mlb.obp, allSplit.all.obp, allSplit.mlb.pa, READ.minVsMlbPa, HELD_WITHIN, FELL_AWAY, role === 'bat') },
    kPct: { top: topLevel ? lineOf(allRows.filter(r => r.level === topLevel.level)).kPct : null, mlb: mlbLine?.total.kPct ?? null },
    power: powerRows.map(r => ({ label: r.label, pa: r.n, rel: r.value == null ? null : r.value + 1 })),
    groundBalls: gbRows.filter(g => g.key !== 'mlb').map(g => ({ label: g.label, bip: g.n, pct: g.value })),
  }) : null
  const higherBetter = role === 'bat'
  const tag = split ? verdict(split.mlb.obp, split.all.obp, split.mlb.pa, MIN_SPLIT_PA, HELD_WITHIN, FELL_AWAY, higherBetter) : null
  const noun = role === 'bat' ? { opp: 'pitchers', me: 'hitter', faced: 'faced', pa: 'plate appearances' } : { opp: 'hitters', me: 'pitcher', faced: 'faced', pa: 'batters faced' }
  const lineLabel = role === 'bat' ? 'On-base percentage' : 'On-base percentage against'

  return (
    <main style={{ minHeight: '100vh', background: CREAM, color: INK }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: 'Labs', path: '/mlb/lab' }, { name: 'The MLB test', path: '/mlb/lab/mlb-test' }]} />
      <SiteHeader variant="page" />
      <MLBSubNav />
      <style>{`.mt-layout{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:24px;align-items:start}.mt-aside{position:sticky;top:76px}.mt-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}@media (max-width:700px){.mt-pair{grid-template-columns:minmax(0,1fr)!important}}@media (max-width:1000px){.mt-layout{grid-template-columns:minmax(0,1fr)}.mt-aside{position:static}.mt-two{grid-template-columns:minmax(0,1fr)}}`}</style>
      <div style={{ maxWidth: 1800, margin: '0 auto', padding: '24px 32px 80px' }}>
        <div className="mt-layout">
          <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
            {!data ? (
              <>
                <section style={card}>
                  <p style={kicker}>The MLB test</p>
                  <h1 style={{ margin: '0 0 8px', fontSize: 'clamp(30px, 5vw, 48px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.05 }}>Who has he actually faced?</h1>
                  <p style={{ ...q, maxWidth: 900 }}>A batting line in the minors means little without knowing the pitchers behind it. The MLB test re-reads a minor leaguer&apos;s results, level by level, by the major-league record of each opponent: pitchers (or hitters) who never reached the majors, reached them briefly, or went on to long careers. A long run against someone who became a star counts for more than the same line against opponents who never got there.</p>
                  {Number.isFinite(id) && id > 0 && <p style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700 }}>That player has no plate appearances in the table yet. Every full-season level from Single-A to Triple-A, and the Florida State League, is loaded from 2023 onward.</p>}
                  {suggestions.length > 0 && (<>
                    <p style={{ ...kicker, color: MUTE }}>Recent call-ups to try</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {suggestions.map(s => <Link key={s.id} href={`/mlb/lab/mlb-test?player=${s.id}`} style={{ padding: '7px 13px', border: `1px solid ${LINE}`, borderRadius: 6, background: '#fff', color: INK, fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>{s.name}</Link>)}
                    </div>
                  </>)}
                </section>
                <section style={card} aria-label="Worth a look">
                  <p style={kicker}>Worth a look</p>
                  <h2 style={{ margin: '0 0 6px', fontSize: 'clamp(22px, 3vw, 30px)', fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.15 }}>Players the numbers say to watch, at every level</h2>
                  <p style={q}>Rebuilt every night from this season&apos;s plate appearances. Each player is placed by a written rule and carries the figures behind it. It is a list of what has happened, somewhere to look first, not a forecast.</p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                    {(['bat', 'pitch'] as const).map(r => <Link key={r} href={watchHref({ wr: r })} aria-current={wr === r} style={{ padding: '6px 12px', border: `1px solid ${LINE}`, borderRadius: 6, background: wr === r ? INK : '#fff', color: wr === r ? CREAM : INK, fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>{r === 'bat' ? 'Hitters' : 'Pitchers'}</Link>)}
                    <span style={{ width: 1, background: LINE, margin: '0 4px' }} />
                    {[['', 'All levels'], ...WATCH_LEVELS.map(l => [l, LEVEL_LABEL[l] ?? l])].map(([v, l]) => <Link key={v} href={watchHref({ wl: v })} aria-current={wl === v} style={{ padding: '6px 12px', border: `1px solid ${LINE}`, borderRadius: 6, background: wl === v ? INK : '#fff', color: wl === v ? CREAM : INK, fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>{l}</Link>)}
                  </div>
                  {watch.length === 0 ? <p style={{ margin: 0, fontSize: 14, color: MUTE }}>The watchlist is built overnight and has not been built yet. It appears here after the first run.</p> : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 14 }}>
                      {WATCH_BUCKETS.map(b => {
                        const all = watch.filter(w => w.role === wr && w.bucket === b && (!wl || w.level === wl))
                        // all levels: the best two at each level, highest level first; one level: the top eight there
                        const rows = wl ? all.slice(0, 8) : WATCH_LEVELS.flatMap(l => all.filter(w => w.level === l).slice(0, 2))
                        return (
                          <div key={b} style={{ border: `1px solid ${LINE}`, borderRadius: 6, background: CREAM, padding: 14, minWidth: 0 }}>
                            <h3 style={{ margin: '0 0 2px', fontSize: 17, fontWeight: 800 }}>{WATCH[b][wr].title}</h3>
                            <details style={{ marginBottom: 8 }}><summary style={{ cursor: 'pointer', fontSize: 12, color: MUTE }}>How this is chosen</summary><p style={{ margin: '4px 0 0', fontSize: 12.5, color: SOFT, lineHeight: 1.5 }}>{WATCH[b][wr].rule}</p></details>
                            {rows.length === 0 ? <p style={{ margin: 0, fontSize: 13, color: MUTE }}>No one meets this rule {wl ? `at ${LEVEL_LABEL[wl]}` : ''} this season.</p> : (
                              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
                                {rows.map(w => (
                                  <li key={`${w.level}${w.playerId}`} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                                    <Headshot id={w.playerId} name={w.name} size={40} />
                                    <div style={{ minWidth: 0 }}>
                                      <Link href={`/mlb/lab/mlb-test?player=${w.playerId}&role=${w.role}`} style={{ fontWeight: 800, fontSize: 15, color: INK, textDecoration: 'none' }}>{w.name}</Link>
                                      <div style={{ fontSize: 12, color: MUTE }}>{LEVEL_LABEL[w.level] ?? w.level}{w.age != null ? ` · age ${w.age.toFixed(1)}` : ''} · {w.sample.toLocaleString('en-US')} {w.role === 'bat' ? 'PA' : 'BF'}{w.edge != null ? ` · ${w.edge >= 0 ? '+' : '−'}${Math.abs(Math.round(w.edge * 100))}% vs the league` : ''}{w.mlbSample > 0 && w.mlbTier ? ` · ${TIER_LABEL[w.mlbTier].toLowerCase()}` : ''}</div>
                                      <div style={{ fontSize: 12.5, color: SOFT, lineHeight: 1.4 }}>{w.reason}</div>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>
                <section style={card}>
                  <p style={kicker}>What each group means</p>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: SOFT, lineHeight: 1.7 }}>
                    {TIERS.map(t => <li key={t}><b style={{ color: INK }}>{TIER_LABEL[t]}</b>: {TIER_SHORT[t]}</li>)}
                  </ul>
                  <p style={{ margin: '10px 0 0', fontSize: 12.5, color: MUTE }}>A group is what a player has done in the majors so far. It changes the morning after a call-up, and it says nothing about what he will do.</p>
                </section>
              </>
            ) : (
              <>
                {/* banner */}
                <section style={{ ...card, borderTop: `6px solid ${ORANGE}`, padding: '16px 18px' }}>
                  <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Headshot id={data.id} name={data.name} size={64} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <p style={{ ...kicker, margin: 0 }}>The MLB test · {role === 'bat' ? 'batter' : 'pitcher'}</p>
                      <h1 style={{ margin: '2px 0 0', fontSize: 'clamp(28px, 4vw, 42px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.05 }}>{data.name}</h1>
                      <p style={{ margin: '4px 0 0', fontSize: 14, color: SOFT }}>
                        {rows.length.toLocaleString('en-US')} {noun.pa} at {(level ? [level] : levels).map(l => LEVEL_LABEL[l] ?? l).join(' and ')}{season ? ` in ${season}` : seasons.length > 1 ? `, ${seasons[0]}–${seasons[seasons.length - 1]}` : seasons.length ? `, ${seasons[0]}` : ''}.
                        {data.self ? ` In the majors so far: ${TIER_LABEL[data.self.tier].toLowerCase()}${data.self.mlb_sample ? ` (${data.self.mlb_sample.toLocaleString('en-US')} ${role === 'bat' ? 'PA' : 'batters faced'})` : ''}.` : ''}
                      </p>
                    </div>
                    <FollowControl kind="player" refId={String(data.id)} name={data.name} />
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12, alignItems: 'center' }}>
                    {data.hasBoth && (['bat', 'pitch'] as const).map(r => <Link key={r} href={keepQs({ role: r, level: undefined, season: undefined })} aria-current={role === r} style={{ padding: '5px 11px', border: `1px solid ${LINE}`, borderRadius: 6, background: role === r ? INK : '#fff', color: role === r ? CREAM : INK, fontWeight: 700, fontSize: 13, textDecoration: 'none' }}>{r === 'bat' ? 'As a batter' : 'As a pitcher'}</Link>)}
                    {levels.length > 1 && <>{[['', 'All levels'] as const, ...levels.map(l => [l, LEVEL_LABEL[l] ?? l] as const)].map(([v, l]) => <Link key={v} href={keepQs({ level: v || undefined })} style={{ padding: '5px 11px', border: `1px solid ${LINE}`, borderRadius: 6, background: level === v ? INK : '#fff', color: level === v ? CREAM : INK, fontWeight: 700, fontSize: 13, textDecoration: 'none' }}>{l}</Link>)}</>}
                    {seasons.length > 1 && <>{[[0, 'All seasons'] as const, ...seasons.map(s => [s, String(s)] as const)].map(([v, l]) => <Link key={v} href={keepQs({ season: v ? String(v) : undefined })} style={{ padding: '5px 11px', border: `1px solid ${LINE}`, borderRadius: 6, background: season === v ? INK : '#fff', color: season === v ? CREAM : INK, fontWeight: 700, fontSize: 13, textDecoration: 'none' }}>{l}</Link>)}</>}
                  </div>
                </section>

                {theRead && (
                  <section style={{ ...card, borderLeft: `6px solid ${ORANGE}` }} aria-label="The read">
                    <p style={kicker}>The read</p>
                    <h2 style={{ margin: '0 0 6px', fontSize: 'clamp(22px, 3vw, 30px)', fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.15 }}>{theRead.label}</h2>
                    <p style={{ margin: '0 0 12px', fontSize: 16, lineHeight: 1.5, color: SOFT, maxWidth: 1000 }}>{theRead.headline}</p>
                    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 7 }}>
                      {theRead.evidence.map(e => (
                        <li key={e.text} style={{ display: 'flex', gap: 10, alignItems: 'baseline', fontSize: 14.5, lineHeight: 1.45 }}>
                          <span aria-hidden style={{ flex: '0 0 auto', width: 20, height: 20, borderRadius: 10, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, color: '#fff', background: e.kind === 'for' ? '#1D9E75' : e.kind === 'against' ? '#D4533B' : '#b9b09b' }}>{e.kind === 'for' ? '✓' : e.kind === 'against' ? '✕' : '•'}</span>
                          <span>{e.text}</span>
                        </li>
                      ))}
                    </ul>
                    <p style={{ margin: '12px 0 0', fontSize: 12, color: MUTE, lineHeight: 1.5 }}>How this is read: relative OPS is his OPS divided by the league&apos;s at the same level and season (1.00 is the average {role === 'bat' ? 'hitter' : 'pitcher'}; for a pitcher lower is better). A level counts once it has {READ.minLevelPa} {unit}; standing out means {Math.round(READ.strongEdge * 100)}% better than average; the majors are read from {READ.mlbEnough} {unit}. It describes what has happened, not what comes next.</p>
                  </section>
                )}

                {rows.length > 0 && totalLine && split && (
                  <>
                    {/* the numbers a front office reads first */}
                    <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
                      {([
                        ['Plate appearances', totalLine.pa.toLocaleString('en-US'), `${levelRows.length} level${levelRows.length === 1 ? '' : 's'}`],
                        ['Pitches seen', totalLine.pitchPa > 0 ? totalLine.pitches.toLocaleString('en-US') : '—', totalLine.pitchesPerPa != null ? `${totalLine.pitchesPerPa.toFixed(2)} per plate appearance` : 'pitch counts not stored yet'],
                        ['Line against everyone', `${p3(totalLine.obp)}`, `${p3(totalLine.avg)} / ${p3(totalLine.obp)} / ${p3(totalLine.slg)}`],
                        ['Against major-league level', `${p3(split.mlb.obp)}`, `${split.mlb.pa.toLocaleString('en-US')} PA${tag ? ` · ${tag}` : small(split.mlb.pa) ? ' · small sample' : ''}`],
                        ['Opponent quality', index?.index != null ? index.index.toFixed(2) : '—', `0 to 4 · ${pct(index?.mlbShare ?? null)} major-league level`],
                      ] as const).map(([l, v, sub]) => (
                        <div key={l} style={{ ...card, padding: '12px 14px' }}>
                          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: MUTE }}>{l}</div>
                          <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.01em', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>{v}</div>
                          <div style={{ fontSize: 12.5, color: SOFT }}>{sub}</div>
                        </div>
                      ))}
                    </section>

                    {/* the competition, and how he compares with his league */}
                    <div className="mt-two">
                      <section style={card}>
                        <p style={kicker}>How the competition changes</p>
                        <p style={q}>Who he faced at each level, as a share of his plate appearances, by the opponent&apos;s own major-league record. More orange is tougher opposition.</p>
                        {mixRows.length > 0 ? <OpponentMix unit={unit} data={mixRows} groups={TIERS.map(t => ({ key: t, label: TIER_LABEL[t].replace(' major leaguer', '').replace('Has not reached the majors', 'Not reached').replace('Reached the majors briefly', 'Brief') }))} /> : <p style={{ margin: 0, color: MUTE }}>No levels to compare.</p>}
                      </section>
                      <section style={card}>
                        <p style={kicker}>Against his league</p>
                        <p style={q}>How much better or worse than the average {role === 'bat' ? 'hitter' : 'pitcher'} at each level he is, on OPS, ending in the majors. This is what lets a line at one level be read beside another.</p>
                        {edgeRows.length > 0 ? <EdgeBars data={edgeRows} noun={role === 'bat' ? 'the average hitter' : 'the average pitcher'} unit={unit} /> : <p style={{ margin: 0, color: MUTE }}>No league baseline could be loaded for these levels just now.</p>}
                      </section>
                    </div>
                    <div className="mt-two">
                      <section style={card}>
                        <p style={kicker}>His line, level by level</p>
                        <p style={q}>The same measure at each level he has played at, lowest level on the left, ending in the majors if he has been there. The plate appearances behind each bar are printed under it.</p>
                        {levelRows.length > 0 ? <LevelLine data={levelRows} pitcher={role === 'pitch'} unit={unit} /> : null}
                      </section>
                      <section style={card}>
                        <p style={kicker}>Against each kind of opponent</p>
                        <p style={q}>{role === 'bat' ? 'On-base percentage' : 'On-base percentage against'} by the opponent&apos;s major-league record, with his overall mark as the dashed line.</p>
                        <GroupBars data={groupBars} overall={totalLine.obp} pitcher={role === 'pitch'} unit={unit} />
                      </section>
                    </div>

                    {/* rolling form across the whole career in view */}
                    <section style={card}>
                      <p style={kicker}>Form across his career</p>
                      <p style={q}>His {role === 'bat' ? 'on-base percentage' : 'on-base percentage against'} over a rolling {ROLL_WINDOW} {unit}, from his first {unit} to his latest, with a dashed line where he moved to a new level.</p>
                      {rollRows.length > 1 ? <RollingForm data={rollRows} marks={marks} window={ROLL_WINDOW} total={sortedRows.length} pitcher={role === 'pitch'} unit={unit} /> : <p style={{ margin: 0, fontSize: 14, color: MUTE }}>He needs at least {ROLL_WINDOW} {unit} in view for a rolling line; he has {sortedRows.length}.</p>}
                    </section>

                    {/* the call-up */}
                    <section style={{ ...card, borderLeft: `6px solid ${INK}` }}>
                      <p style={kicker}>Since the call-up</p>
                      {!mlbLine ? (
                        <p style={{ margin: 0, fontSize: 15 }}>{data.self && data.self.mlb_sample > 0 ? 'His major-league line could not be loaded right now. Try again in a moment.' : <>He has not played in the majors yet, so there is no call-up to read. When he does, this panel sets his first stretch there beside his last stretch in the minors, the same number of {noun.pa} each, and the page updates the next morning.</>}</p>
                      ) : (<>
                        <p style={q}>How he has done since reaching the majors{debut ? ` (first game ${debut})` : ''}, set beside his last stretch in the minors before it.</p>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 12 }}>
                          {([
                            [`${unit} in the majors`, mlbLine.total.sample.toLocaleString('en-US'), `${mlbLine.seasons.length} season${mlbLine.seasons.length === 1 ? '' : 's'}${mlbLine.total.ip != null ? ` · ${Math.round(mlbLine.total.ip)} IP` : ''}`],
                            ['OPS in the majors', p3(mlbLine.total.ops), `${p3(mlbLine.total.avg)} / ${p3(mlbLine.total.obp)} / ${p3(mlbLine.total.slg)}`],
                            ['Against the league', data.self?.mlb_rel_ops != null ? data.self.mlb_rel_ops.toFixed(2) : '—', role === 'bat' ? 'relative OPS; 1.00 is average' : 'relative OPS against; lower is better'],
                            [preLine ? 'OPS in the minors before' : 'OPS in the minors before', preLine ? p3(preLine.ops) : '—', preLine ? `last ${preRows.length.toLocaleString('en-US')} ${unit} at ${preLevels}` : 'too few before the call-up in the table'],
                            ['Change in OPS', preLine && preLine.ops != null && mlbLine.total.ops != null ? `${mlbLine.total.ops - preLine.ops >= 0 ? '+' : '−'}${Math.abs(mlbLine.total.ops - preLine.ops).toFixed(3).replace(/^0/, '')}` : '—', 'majors minus minors'],
                          ] as const).map(([l, v, sub]) => (
                            <div key={l} style={{ border: `1px solid ${LINE}`, borderRadius: 6, padding: '10px 12px', background: CREAM }}>
                              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: MUTE }}>{l}</div>
                              <div style={{ fontSize: 26, fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>{v}</div>
                              <div style={{ fontSize: 12, color: SOFT }}>{sub}</div>
                            </div>
                          ))}
                        </div>
                        {preLine ? <CallUpPairs minors={preLine} majors={mlbLine.total} minorsPa={preRows.length} majorsPa={mlbLine.total.sample} minorsLabel={`Last stretch in the minors`} pitcher={role === 'pitch'} unit={unit} /> : null}
                        {mlbLine.total.sample < 100 && <p style={{ margin: '8px 0 0', fontSize: 12.5, color: MUTE }}>Small sample: {mlbLine.total.sample} {unit} in the majors is too few to say how he is doing there. Read it as what has happened so far.</p>}
                        {mlbLine.seasons.length > 1 && (
                          <div style={{ marginTop: 14 }}>
                            <p style={{ ...kicker, color: MUTE }}>In the majors, season by season</p>
                            <LevelLine unit={unit} pitcher={role === 'pitch'} data={mlbLine.seasons.map(sn => ({ level: String(sn.season), label: String(sn.season), pa: sn.sample, obp: sn.obp, slg: sn.slg, ops: sn.ops, kPct: sn.kPct, bbPct: sn.bbPct, mlbShare: null, major: true }))} />
                          </div>
                        )}
                      </>)}
                    </section>

                    {role === 'bat' && (powerRows.length > 1 || gbRows.length > 1) && (
                      <div className="mt-two">
                        <section style={card}>
                          <p style={kicker}>Power as he climbs</p>
                          <p style={q}>His isolated power (slugging minus average) against the league&apos;s at each level. A hitter with power at one level whose power fades at the next is not catching up to the better pitching.</p>
                          {powerRows.length > 0 ? <ValueBars data={powerRows} kind="edge" unit="PA" note="Above zero is more power than the average hitter at that level." /> : <p style={{ margin: 0, color: MUTE }}>No league baseline could be loaded just now.</p>}
                        </section>
                        <section style={card}>
                          <p style={kicker}>Ground balls as he climbs</p>
                          <p style={q}>The share of his balls in play that were ground balls at each level. A rising rate means he is hitting the ball into the ground more as the pitching gets better.</p>
                          {gbRows.length > 0 ? <ValueBars data={gbRows} kind="pct" unit="BIP" small={20} note="BIP = balls in play." /> : <p style={{ margin: 0, color: MUTE }}>Batted-ball data is loading for these levels.</p>}
                        </section>
                      </div>
                    )}

                    {/* pitch by pitch */}
                    <section style={card}>
                      <p style={kicker}>{role === 'bat' ? 'Every pitch he has faced' : 'Every pitch he has thrown'}</p>
                      <p style={q}>{role === 'bat' ? 'Where each pitch he saw was, as the catcher sees it, coloured by what happened.' : 'Where each pitch he threw was, as the catcher sees it, coloured by what happened.'} One map per level; choose the level above the map.</p>
                      {minorMaps.length === 0 && <p style={{ margin: '0 0 10px', fontSize: 13.5, color: MUTE }}>Minor-league pitch maps are not loaded yet{majorMaps.length ? ', so only the majors show below. The minor-league maps appear here beside them as soon as they are loaded' : ''}.</p>}
                      <PitchMap views={mapViews} who={role === 'bat' ? 'pitches he saw' : 'pitches he threw'} />
                    </section>

                    <section style={card}>
                      <p style={kicker}>Hot zones, level by level</p>
                      <p style={q}>Where {role === 'bat' ? 'he does his damage and where he is beaten' : 'hitters do their damage against him and where he gets the miss'}, one grid per level with the majors last, so a change as he climbs shows. Every grid prints its pitches.</p>
                      <HotZones views={mapViews} pitcher={role === 'pitch'} />
                    </section>

                    <section style={card}>
                      <p style={kicker}>{role === 'bat' ? 'Is he topping the ball?' : 'The contact he allows'}</p>
                      <p style={q}>{role === 'bat' ? 'How he has been hitting the ball month by month: a rising ground-ball rate or a falling launch angle means more balls hit into the ground; the reverse means he is getting under it more.' : 'The kind of contact hitters make against him month by month.'}</p>
                      {bbByLevel.length > 0 && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 12 }}>
                          {bbByLevel.map(b => (
                            <div key={b.key} style={{ border: `1px solid ${LINE}`, borderRadius: 6, padding: '9px 12px', background: CREAM }}>
                              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: MUTE }}>{b.label}</div>
                              <div style={{ fontSize: 24, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{b.n ? `${Math.round((b.gb / b.n) * 100)}%` : '—'} <span style={{ fontSize: 13, fontWeight: 600, color: SOFT }}>ground balls</span></div>
                              <div style={{ fontSize: 12, color: SOFT }}>launch angle {b.la != null ? `${b.la.toFixed(1)}°` : '—'} · {b.bip.toLocaleString('en-US')} balls in play{b.bip < 20 ? ' · small sample' : ''}</div>
                            </div>
                          ))}
                        </div>
                      )}
                      <BattedTrend points={trendPoints} labels={{ ...LEVEL_LABEL, mlb: 'The majors' }} />
                    </section>

                    {mapViews.some(v => v.spray.length > 0) && (
                      <section style={card}>
                        <p style={kicker}>Where the ball goes</p>
                        <p style={q}>Hit locations for the balls he put in play, coloured by the result.</p>
                        <SprayMap views={mapViews} />
                      </section>
                    )}

                    {/* marquee matchups with faces */}
                    {marquee.length > 0 && (
                      <section style={card}>
                        <p style={kicker}>Marquee matchups</p>
                        <p style={q}>Established and star major leaguers he has met at these levels, with the line between them.</p>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 12 }}>
                          {marquee.map(o => (
                            <Link key={o.id} href={playerPath(o.id, o.name)} style={{ display: 'flex', gap: 10, alignItems: 'center', border: `1px solid ${LINE}`, borderRadius: 6, padding: 10, background: CREAM, textDecoration: 'none', color: INK }}>
                              <Headshot id={o.id} name={o.name} size={52} />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 800, fontSize: 15, lineHeight: 1.15 }}>{o.name}</div>
                                <div style={{ fontSize: 12, color: MUTE }}>{TIER_LABEL[o.tier as 'star'].replace(' major leaguer', '')}{o.relOps != null ? ` · rel. OPS ${o.relOps.toFixed(2)}` : ''}</div>
                                <div style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>{o.rates.pa} PA{o.rates.pitchPa > 0 ? ` · ${o.rates.pitches} pitches` : ''} · {p3(o.rates.avg)}/{p3(o.rates.obp)}/{p3(o.rates.slg)}</div>
                              </div>
                            </Link>
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                )}

                {rows.length === 0 ? (
                  <section style={card}><p style={{ margin: 0, fontSize: 15 }}>No {noun.pa} for that level and season. Choose another above.</p></section>
                ) : (<>
                  {/* headline */}
                  <section style={card}>
                    <p style={kicker}>The test</p>
                    <p style={q}>How does his {role === 'bat' ? 'on-base percentage' : 'on-base percentage against'} look against {noun.opp} who have gone on to regular major-league careers, compared with his overall line?</p>
                    <div className="mt-two">
                      {([['Against major-league-level ' + noun.opp, split!.mlb], ['Against all others', split!.other]] as const).map(([label, r]) => (
                        <div key={label} style={{ border: `1px solid ${LINE}`, borderRadius: 6, padding: '12px 14px', background: CREAM }}>
                          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: MUTE }}>{label}</div>
                          <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.01em', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>{p3(r.obp)}</div>
                          <div style={{ fontSize: 13, color: SOFT }}>{lineLabel} · {r.pa.toLocaleString('en-US')} {noun.pa}{small(r.pa) && r.pa > 0 ? ' · small sample' : ''}</div>
                          <div style={{ fontSize: 13, color: SOFT, marginTop: 2 }}>{p3(r.avg)} / {p3(r.obp)} / {p3(r.slg)} · K {pct(r.kPct)} · BB {pct(r.bbPct)}</div>
                        </div>
                      ))}
                    </div>
                    <p style={{ margin: '12px 0 0', fontSize: 15, lineHeight: 1.5 }}>
                      {tag
                        ? <><b style={{ background: tag === 'fell away' ? '#FAD9D2' : '#E1F5EE', color: tag === 'fell away' ? '#7A1F14' : '#085041', padding: '2px 8px', borderRadius: 4 }}>{tag}</b>{' '}{role === 'bat' ? <>His on-base percentage against major-league-level pitchers is {p3(split!.mlb.obp)}</> : <>Major-league-level hitters have reached base against him at {p3(split!.mlb.obp)}</>}, beside {p3(split!.all.obp)} overall ({split!.mlb.pa.toLocaleString('en-US')} {noun.pa}).</>
                        : <span style={{ color: MUTE }}>No verdict: it takes at least {MIN_SPLIT_PA} {noun.pa} against major-league-level {noun.opp} and he has {split!.mlb.pa}.</span>}
                      {index && index.index != null && <> The average {noun.opp.slice(0, -1)} he {noun.faced} sits at {index.index.toFixed(2)} on a 0 to 4 scale (0 never reached the majors, 4 star); {pct(index.mlbShare)} of his {noun.pa} were against major-league-level opponents.</>}
                    </p>
                    <p style={{ margin: '8px 0 0', fontSize: 12, color: MUTE }}>The comparison with &ldquo;the typical change for {role === 'bat' ? 'hitters' : 'pitchers'} at his level&rdquo; is not built yet: it needs a league baseline for each level, so for now he is measured against his own overall line. Held = within {HELD_WITHIN.toFixed(3).replace(/^0/, '')} of it; fell away = lower by more than {FELL_AWAY.toFixed(3).replace(/^0/, '')}.</p>
                  </section>

                  {/* by tier */}
                  <section style={card}>
                    <p style={kicker}>By who he {noun.faced}</p>
                    <p style={q}>His line against each kind of opponent, by that opponent&apos;s own major-league record so far.</p>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                        <thead><tr style={{ borderBottom: `1px solid ${INK}` }}><th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Opponent</th><th style={th}>{noun.opp[0].toUpperCase() + noun.opp.slice(1)}</th>{HEAD.map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
                        <tbody>{tiers!.tiers.map(t => (
                          <tr key={t.tier} style={{ borderTop: `1px solid ${LINE}`, opacity: t.rates.pa === 0 ? 0.45 : 1 }}>
                            <td style={{ padding: '7px 8px 7px 0', fontWeight: 700 }}>{TIER_LABEL[t.tier]}<div style={{ fontSize: 11.5, color: MUTE, fontWeight: 500 }}>{TIER_SHORT[t.tier]}</div></td>
                            <td style={td}>{t.opponents}</td>
                            <RateCells r={t.rates} />
                          </tr>
                        ))}
                          <tr style={{ borderTop: `2px solid ${INK}`, fontWeight: 800 }}><td style={{ padding: '8px 8px 6px 0' }}>All</td><td style={td}>{new Set(rows.map(r => (role === 'bat' ? r.pitcher_id : r.batter_id))).size}</td><RateCells r={lineOf(rows)} /></tr>
                        </tbody>
                      </table>
                    </div>
                    <p style={{ margin: '8px 0 0', fontSize: 12, color: MUTE }}>Rows under {MIN_SPLIT_PA} {noun.pa} are small samples: read them as a count of what happened, not a verdict.{tiers!.unknown > 0 ? ` ${tiers!.unknown.toLocaleString('en-US')} ${noun.pa} are against opponents whose major-league record has not been loaded yet and are counted as not reached.` : ''}</p>
                  </section>

                  {/* notable opponents */}
                  <section style={card}>
                    <p style={kicker}>The best major leaguers he {noun.faced}</p>
                    <p style={q}>Established and star major leaguers he met in these levels, with his line against each. Their rate is their own major-league OPS{role === 'bat' ? '' : ' (for a hitter)'} against the league: 1.00 is league average.</p>
                    {notable.length === 0 ? <p style={{ margin: 0, fontSize: 14, color: MUTE }}>He has not {noun.faced} an established or star major leaguer in these {noun.pa}.</p> : (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                          <thead><tr style={{ borderBottom: `1px solid ${INK}` }}><th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Opponent</th><th style={th}>Group</th><th style={th}>MLB {role === 'bat' ? 'IP' : 'PA'}</th><th style={th}>Rel. OPS</th>{HEAD.map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
                          <tbody>{notable.map(o => (
                            <tr key={o.id} style={{ borderTop: `1px solid ${LINE}` }}>
                              <td style={{ padding: '7px 8px 7px 0', fontWeight: 700 }}><Link href={playerPath(o.id, o.name)} style={{ color: INK, textDecoration: 'none' }}>{o.name}</Link></td>
                              <td style={{ ...td, textAlign: 'right' }}>{TIER_LABEL[o.tier].replace(' major leaguer', '')}</td>
                              <td style={td}>{role === 'bat' ? (o.mlbIp != null ? Math.round(o.mlbIp).toLocaleString('en-US') : '—') : o.mlbSample.toLocaleString('en-US')}</td>
                              <td style={td}>{o.relOps != null ? o.relOps.toFixed(2) : '—'}</td>
                              <RateCells r={o.rates} />
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* everyone he has faced */}
                  <section style={card}>
                    <p style={kicker}>Everyone he {noun.faced}</p>
                    <p style={q}>Every {noun.opp.slice(0, -1)} he has met in these {noun.pa}, with how many {noun.pa} and pitches that was, and where that opponent stands in the majors. Best major-league record first.</p>
                    {(() => {
                      const head = <thead><tr style={{ borderBottom: `1px solid ${INK}` }}><th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Opponent</th><th style={{ ...th, textAlign: 'left' }}>Group</th><th style={{ ...th, textAlign: 'left' }}>Levels</th><th style={th}>MLB {role === 'bat' ? 'IP' : 'PA'}</th><th style={th}>Rel. OPS</th>{HEAD.map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
                      const line = (o: (typeof opps)[number]) => (
                        <tr key={o.id} style={{ borderTop: `1px solid ${LINE}` }}>
                          <td style={{ padding: '6px 8px 6px 0', fontWeight: 700 }}>{o.name}</td>
                          <td style={{ padding: '6px 8px', fontSize: 13 }}>{o.tier === 'unknown' ? 'Record not loaded' : TIER_LABEL[o.tier].replace(' major leaguer', '').replace('Has not reached the majors', 'Not reached').replace('Reached the majors briefly', 'Brief')}</td>
                          <td style={{ padding: '6px 8px', fontSize: 13 }}>{o.levels.map(l => LEVEL_LABEL[l] ?? l).join(', ')}</td>
                          <td style={td}>{o.tier === 'unknown' || o.tier === 'not_reached' ? '—' : role === 'bat' ? (o.mlbIp != null ? Math.round(o.mlbIp).toLocaleString('en-US') : '—') : o.mlbSample.toLocaleString('en-US')}</td>
                          <td style={td}>{o.relOps != null ? o.relOps.toFixed(2) : '—'}</td>
                          <RateCells r={o.rates} />
                        </tr>
                      )
                      return (<>
                        <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>{head}<tbody>{opps.slice(0, 25).map(line)}</tbody></table></div>
                        {opps.length > 25 && (
                          <details style={{ marginTop: 8 }}>
                            <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: 14 }}>Show all {opps.length.toLocaleString('en-US')} {noun.opp}</summary>
                            <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>{head}<tbody>{opps.slice(25, 800).map(line)}</tbody></table></div>
                          </details>
                        )}
                        <p style={{ margin: '8px 0 0', fontSize: 12, color: MUTE }}>Pitches are counted for every plate appearance that has a pitch count stored; a dash means none are stored for that row yet.</p>
                      </>)
                    })()}
                  </section>

                  {/* throws like a major leaguer (hitters only) */}
                  {role === 'bat' && (
                    <section style={card}>
                      <p style={kicker}>Pitchers who throw like major leaguers</p>
                      <p style={q}>Each pitcher he faced is matched to the major leaguer whose average pitch of the same type and hand is nearest to his main pitch, on speed, ride, run and arm angle (no results go in). Only Triple-A and the Florida State League track pitches, so only pitchers there can be matched; Double-A and High-A have no pitch tracking.</p>
                      {likeStats.tracked === 0 ? <p style={{ margin: 0, fontSize: 14, color: MUTE }}>None of the pitchers he faced here have tracked pitches yet, so there is nothing to match.</p> : (<>
                        <p style={{ margin: '0 0 10px', fontSize: 15, lineHeight: 1.5 }}>
                          <b>{likeStats.arms}</b> of the {likeStats.tracked} pitchers he faced who have tracked pitches throw close to a major leaguer (a match score of {MLB_LIKE_DISTANCE.toFixed(1)} or less): <b>{likeStats.pa.toLocaleString('en-US')}</b> plate appearances{likeStats.pitches > 0 ? <> and <b>{likeStats.pitches.toLocaleString('en-US')}</b> pitches</> : null}.
                        </p>
                        {comps.length > 0 && (
                          <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                              <thead><tr style={{ borderBottom: `1px solid ${INK}` }}><th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Major leaguer they resemble</th><th style={th}>Pitchers faced</th><th style={th}>PA</th><th style={th}>Pitches</th></tr></thead>
                              <tbody>{comps.map(c => <tr key={c.name} style={{ borderTop: `1px solid ${LINE}` }}><td style={{ padding: '6px 8px 6px 0', fontWeight: 700 }}>{c.name} <span style={{ fontWeight: 500, color: MUTE }}>{c.team}</span></td><td style={td}>{c.arms}</td><td style={td}>{c.pa.toLocaleString('en-US')}</td><td style={td}>{c.pitches > 0 ? c.pitches.toLocaleString('en-US') : '—'}</td></tr>)}</tbody>
                            </table>
                          </div>
                        )}
                        <details style={{ marginTop: 10 }}>
                          <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: 14 }}>Each pitcher and his closest major leaguer</summary>
                          <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                              <thead><tr style={{ borderBottom: `1px solid ${INK}` }}><th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Pitcher</th><th style={{ ...th, textAlign: 'left' }}>Main pitch</th><th style={{ ...th, textAlign: 'left' }}>Closest major leaguer</th><th style={th}>Match score</th><th style={th}>PA</th><th style={th}>Pitches</th></tr></thead>
                              <tbody>{similar.slice().sort((a, b) => (paBy.get(b.opponentId)?.pa ?? 0) - (paBy.get(a.opponentId)?.pa ?? 0)).slice(0, 60).map(a => (
                                <tr key={a.opponentId} style={{ borderTop: `1px solid ${LINE}` }}>
                                  <td style={{ padding: '6px 8px 6px 0', fontWeight: 700 }}>{a.opponentName}</td>
                                  <td style={{ padding: '6px 8px', fontSize: 13 }}>{PITCH_NAME[a.pitchType] ?? a.pitchType} ({a.hand})</td>
                                  <td style={{ padding: '6px 8px', fontSize: 13 }}>{a.comp.name} <span style={{ color: MUTE }}>{a.comp.teamAbbr}</span></td>
                                  <td style={{ ...td, color: a.comp.distance <= MLB_LIKE_DISTANCE ? INK : MUTE }}>{a.comp.distance.toFixed(2)}</td>
                                  <td style={td}>{paBy.get(a.opponentId)?.pa ?? 0}</td><td style={td}>{(paBy.get(a.opponentId)?.pitchPa ?? 0) > 0 ? (paBy.get(a.opponentId)?.pitches ?? 0).toLocaleString('en-US') : '—'}</td>
                                </tr>
                              ))}</tbody>
                            </table>
                          </div>
                          <p style={{ margin: '6px 0 0', fontSize: 12, color: MUTE }}>The match score is a distance in standard deviations of speed, ride, run and arm angle; {MLB_LIKE_DISTANCE.toFixed(1)} or less counts as close. It describes how the pitch moves and how fast it is thrown, not how well the pitcher has done.</p>
                        </details>
                      </>)}
                    </section>
                  )}

                  {/* situations */}
                  <section style={card}>
                    <p style={kicker}>In major-league situations</p>
                    <p style={q}>The same situations, read separately against major-league-level opponents and against everyone else.</p>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                        <thead><tr style={{ borderBottom: `1px solid ${INK}` }}><th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Situation</th><th style={th} colSpan={3}>Major-league-level {noun.opp}</th><th style={th} colSpan={3}>Everyone else</th></tr>
                          <tr style={{ borderBottom: `1px solid ${LINE}` }}><th style={th} />{['PA', 'OBP', 'K%', 'PA', 'OBP', 'K%'].map((h, i) => <th key={i} style={th}>{h}</th>)}</tr></thead>
                        <tbody>{situations.map(s => (
                          <tr key={s.key} style={{ borderTop: `1px solid ${LINE}` }}>
                            <td style={{ padding: '7px 8px 7px 0', fontWeight: 700 }}>{s.label}</td>
                            <td style={td}>{s.mlb.pa}{small(s.mlb.pa) && s.mlb.pa > 0 ? '*' : ''}</td><td style={td}>{p3(s.mlb.obp)}</td><td style={td}>{pct(s.mlb.kPct)}</td>
                            <td style={td}>{s.other.pa}{small(s.other.pa) && s.other.pa > 0 ? '*' : ''}</td><td style={td}>{p3(s.other.obp)}</td><td style={td}>{pct(s.other.kPct)}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                    <p style={{ margin: '8px 0 0', fontSize: 12, color: MUTE }}>* under {MIN_SPLIT_PA} {noun.pa}. The game score is not stored with each plate appearance yet, so &ldquo;late and close&rdquo; is shown as the 7th inning or later.</p>
                  </section>

                  {/* meetings */}
                  <section style={card}>
                    <p style={kicker}>Second look</p>
                    <p style={q}>Does it change the more often he has {role === 'bat' ? 'seen' : 'faced'} the same {noun.opp.slice(0, -1)} in a season? The first meeting, the second, and the third or later.</p>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                        <thead><tr style={{ borderBottom: `1px solid ${INK}` }}><th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Meeting</th>{HEAD.map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
                        <tbody>{meetings.map(m => <tr key={m.label} style={{ borderTop: `1px solid ${LINE}` }}><td style={{ padding: '7px 8px 7px 0', fontWeight: 700 }}>{m.label}</td><RateCells r={m.rates} /></tr>)}</tbody>
                      </table>
                    </div>
                    <p style={{ margin: '8px 0 0', fontSize: 12, color: MUTE }}>Counted within a season against the same {noun.opp.slice(0, -1)}. A series (consecutive games against one club) is not tracked yet.</p>
                  </section>

                  {/* career by level */}
                  <section style={card}>
                    <p style={kicker}>His line by season</p>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                        <thead><tr style={{ borderBottom: `1px solid ${INK}` }}><th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Season</th><th style={{ ...th, textAlign: 'left' }}>Level</th>{HEAD.map(h => <th key={h} style={th}>{h}</th>)}<th style={th}>Share vs MLB-level</th></tr></thead>
                        <tbody>{(() => {
                          const keys = [...new Set(data.rows.map(r => `${r.season}|${r.level}`))].sort()
                          return keys.map(k => {
                            const [s, l] = k.split('|')
                            const rs = data.rows.filter(r => r.season === Number(s) && r.level === l)
                            const idx = opponentIndex(rs, role, data.outcomes)
                            return <tr key={k} style={{ borderTop: `1px solid ${LINE}` }}><td style={{ padding: '7px 8px 7px 0', fontWeight: 700 }}>{s}</td><td style={{ padding: '7px 8px', fontWeight: 600 }}>{LEVEL_LABEL[l] ?? l}</td><RateCells r={lineOf(rs)} /><td style={td}>{pct(idx.mlbShare)}</td></tr>
                          })
                        })()}</tbody>
                      </table>
                    </div>
                  </section>

                  {/* the majors */}
                  {data.self && data.self.mlb_sample > 0 && (
                    <section style={card}>
                      <p style={kicker}>What he has done in the majors</p>
                      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>
                        {data.self.mlb_sample.toLocaleString('en-US')} {role === 'bat' ? 'plate appearances' : 'batters faced'}{data.self.mlb_ip != null ? ` (${Math.round(data.self.mlb_ip)} innings)` : ''}
                        {data.self.mlb_rel_ops != null ? `, a relative OPS${role === 'bat' ? '' : ' against'} of ${data.self.mlb_rel_ops.toFixed(2)} (1.00 is a league-average ${noun.me}${role === 'bat' ? '' : '; lower is better'})` : ''}. Career so far: {TIER_LABEL[data.self.tier].toLowerCase()}.
                      </p>
                      <p style={{ margin: '8px 0 0', fontSize: 12, color: MUTE }}>Comparing this with his minor-league line at a similar sample, against the league at each level, is the next step: it needs a league baseline for each level.</p>
                    </section>
                  )}

                  {/* not built yet */}
                  <section style={{ ...card, background: CREAM }}>
                    <p style={kicker}>Not built yet</p>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: SOFT, lineHeight: 1.7 }}>
                      <li><b style={{ color: INK }}>Results on major-league-grade pitches</b> (whiff, chase, zone contact and hard-hit rates on pitches that would grade as major-league quality): needs the per-pitch table for these levels with a batter id on each pitch, which is empty today.</li>
                      <li><b style={{ color: INK }}>Molds</b> (patient hitter, low-slot arm with unusual movement, outlier release point, contact bat with rising bat speed): the same per-pitch table, plus arm angle and release for each pitcher.</li>
                    </ul>
                  </section>
                </>)}

                {data.self?.tier_rule && <p style={{ margin: 0, fontSize: 12, color: MUTE, lineHeight: 1.6 }}><b>How the groups are set.</b> {data.self.tier_rule} Relative OPS is a player&apos;s OPS (or the OPS against him) divided by the league OPS in each season he played, weighted by plate appearances; it is not park-adjusted. Source: MLB Stats API, plate appearance by plate appearance. Levels: {MLB_LEVEL.length ? 'major-league level means regular, established or star' : ''}.</p>}
              </>
            )}
          </div>

          <aside className="mt-aside" aria-label="Choose a player">
            <div style={{ display: 'grid', gap: 14 }}>
              <section style={card}><MlbTestPicker keep={keep} /></section>
              <section style={card}>
                <p style={kicker}>How to use</p>
                <ol style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: SOFT, lineHeight: 1.65 }}>
                  <li>Search any minor leaguer from Single-A to Triple-A, 2023 onward.</li>
                  <li>Read how he did against {role === 'bat' ? 'pitchers' : 'hitters'} who reached the majors, and against those who did not.</li>
                  <li>Narrow by level or season with the buttons above his line.</li>
                </ol>
                <p style={{ margin: '10px 0 0', fontSize: 12.5, color: MUTE }}>Every number shows how many {noun.pa} are behind it.</p>
              </section>
            </div>
          </aside>
        </div>
      </div>
    </main>
  )
}
