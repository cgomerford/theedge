// src/lib/mlb-hub/snapshot.ts
//
// getHubSnapshot(): the shared, same-for-everyone data of the /mlb hub, as a HubSnapshot (src/lib/mlb-hub/types.ts). Server only, no cookies, no viewer: it is safe inside an ISR page.
// 1. Preferred: today's row of mlb_hub_snapshot (written nightly by scripts/sync_mlb_hub_snapshot.py, which does not exist yet).
// 2. Until that table and job exist, or when its row is not today's: the same shape is built from the cached loaders the page used before (MLB Stats API fetches cached 5 min to 6 h, the articles table,
//    batter_hot_zones for the feature card). This fallback is temporary and is the one place that does live reads when the page is built; delete it once the nightly job is the only source.
// Known gaps in the fallback, all null or empty rather than made up: matchup_line (no stored source), the xwOBA leaders tab, in-season key dates, minor-league pitches.
import { createAdminClient } from '@/lib/supabase'
import { logOnce } from '@/lib/log'
import { getLatestArticles } from '@/lib/articles'
import { getMLBNewsMultiSource, getMLBStatLeaders } from '@/lib/mlb-homepage'
import { getMilbOpsLeaders } from '@/lib/fantasy-minors'
import { getOffseasonCalendar } from '@/lib/mlb-offseason'
import { etDate, getPostseasonFinals, getPostseasonLeaders, getScheduleWithProbables, getSeasonState } from '@/lib/mlb-home-dashboard'
import { slugifyGame, type MLBGame } from '@/lib/mlb'
import { MLB_TEAMS } from '@/lib/teams'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { getMovementCells } from '@/lib/pitch-shape/data'
import { heatRgb } from '@/components/pitch-shape/heatGrid'
import { rgbaToPngDataUri } from './png'
import type { HubGame, HubLeaderRow, HubLeaders, HubShapeSpotlight, HubSnapshot, SeasonPhase } from './types'

const daysBetween = (a: string, b: string) => Math.floor((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000)

function timeLabel(iso: string): string {
  const t = (tz: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz })
  return `${t('America/New_York')} ET · ${t('America/Los_Angeles')} PT`
}

async function todaysGames(date: string): Promise<HubGame[]> {
  const raw = await getScheduleWithProbables(date)
  if (!raw) { logOnce('mlb-hub:schedule', 'mlb-hub', 'schedule not available'); return [] }
  const games = raw.filter(g => !/postponed|cancelled/i.test(g.status?.detailedState ?? ''))
  return games.map((g): HubGame => {
    const pp = (side: 'away' | 'home') => { const p = g.teams?.[side]?.probablePitcher; return p?.id ? { id: Number(p.id), name: String(p.fullName) } : null }
    return {
      gamePk: Number(g.gamePk), slug: slugifyGame(g as MLBGame),
      away: { id: Number(g.teams.away.team.id), abbr: String(g.teams.away.team.abbreviation) }, home: { id: Number(g.teams.home.team.id), abbr: String(g.teams.home.team.abbreviation) },
      firstPitch: String(g.gameDate), timeLabel: timeLabel(String(g.gameDate)),
      probables: { away: pp('away'), home: pp('home') }, matchup_line: null,
    }
  }).sort((a, b) => a.firstPitch.localeCompare(b.firstPitch))
}

const MAP_HALF = 12         // inches either side of the league's average that the map covers (the lab's own window)
const BOX = 0.25            // inches per pixel of the stored picture (the browser smooths it when scaled up)
const REACH = 2             // each pixel pools the pixels within this many steps (a 5 x 5 square, about 1.25 in), as the lab pools a window around each box
const MIN_SWINGS = 40       // the lab's rule: a spot with fewer swings than this has no rate and stays blank

/**
 * The hero's Pitch Shape snippet: the strikeout leader's most-thrown pitch type on the lab's league heat map, drawn like the lab's: the whole league cloud for that type and hand, blue to red by whiffs per
 * swing. Reads stored rows only: his pitch_shape_pitcher row, the league's (for two comparisons and the other labelled pitchers), and the pitch_shape_cells row (0.1 in cells, latest season), which is pooled here into
 * 0.25 in pixels (each pooling the pixels around it, so the picture is smooth) and stored as a tiny PNG. Returns null when anything is missing or too thin, so the hero shows nothing rather than a guess.
 */
async function buildShapeSpotlight(pitcherId: number, name: string, team: string, teamId: number | null, season: number, others: { id: number; name: string }[]): Promise<HubShapeSpotlight | null> {
  try {
    const supa = createAdminClient()
    const mine = await supa.from('pitch_shape_pitcher').select('pitch_type, p_throws, n_pitches, velo, ivb, hb, n_swings, n_whiffs').eq('season', season).eq('pitcher_id', pitcherId).order('n_pitches', { ascending: false }).limit(1)
    if (mine.error) { logOnce('mlb-hub:shape-mine', 'mlb-hub', 'pitch_shape_pitcher read failed', mine.error.message); return null }
    const m = (mine.data ?? [])[0] as unknown as { pitch_type: string; p_throws: string; n_pitches: number | string; velo: number | string; ivb: number | string; hb: number | string; n_swings: number | string; n_whiffs: number | string } | undefined
    if (!m || Number(m.n_pitches) < 300 || (m.p_throws !== 'R' && m.p_throws !== 'L')) return null
    const hand = m.p_throws as 'R' | 'L', hb = Number(m.hb), ivb = Number(m.ivb), velo = Number(m.velo)
    const [league, near] = await Promise.all([
      supa.from('pitch_shape_pitcher').select('ivb, velo').eq('season', season).eq('pitch_type', m.pitch_type).gte('n_pitches', 100).limit(1000),
      others.length ? supa.from('pitch_shape_pitcher').select('pitcher_id, ivb, hb, n_pitches').eq('season', season).eq('pitch_type', m.pitch_type).in('pitcher_id', others.map(o => o.id)).gte('n_pitches', 300) : Promise.resolve({ data: [], error: null }),
    ])
    if (league.error) { logOnce('mlb-hub:shape-league', 'mlb-hub', 'pitch_shape_pitcher league read failed', league.error.message); return null }
    const L = ((league.data ?? []) as unknown as { ivb: number | string; velo: number | string }[]).map(r => ({ ivb: Number(r.ivb), velo: Number(r.velo) })).filter(r => Number.isFinite(r.ivb) && Number.isFinite(r.velo))
    if (L.length < 30) return null

    const cells = await getMovementCells(m.pitch_type, hand, null, null, MAP_HALF, 0)
    const latest = cells?.seasons[cells.seasons.length - 1]
    if (!cells || !latest || latest.season !== season) return null
    const size = Math.round((MAP_HALF * 2) / BOX), lo10x = Math.round((cells.hb0 - MAP_HALF) * 10), lo10y = Math.round((cells.ivb0 - MAP_HALF) * 10), step10 = Math.round(BOX * 10)
    const sw = new Float64Array(size * size), wh = new Float64Array(size * size)
    for (let k = 0; k < latest.cells.length; k += 5) {
      const cx = Math.floor((latest.cells[k] - lo10x) / step10), cy = Math.floor((latest.cells[k + 1] - lo10y) / step10)
      if (cx < 0 || cx >= size || cy < 0 || cy >= size) continue
      sw[cy * size + cx] += latest.cells[k + 3]; wh[cy * size + cx] += latest.cells[k + 4]
    }
    const rgba = new Uint8Array(size * size * 4)
    let drawn = 0
    for (let cy = 0; cy < size; cy++) for (let cx = 0; cx < size; cx++) {
      let s3 = 0, w3 = 0
      for (let dy = -REACH; dy <= REACH; dy++) for (let dx = -REACH; dx <= REACH; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) { s3 += sw[y * size + x]; w3 += wh[y * size + x] } }
      const o = ((size - 1 - cy) * size + cx) * 4   // picture row 0 is the top: the most ride
      if (s3 >= MIN_SWINGS) { const [r, g, b] = heatRgb(w3 / s3); rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = 255; drawn++ }
    }
    if (drawn < size * size * 0.15) return null

    const byId = new Map(others.map(o => [o.id, o.name]))
    const spread = ((near.data ?? []) as unknown as { pitcher_id: number | string; ivb: number | string; hb: number | string }[]).map(r => ({ name: (byId.get(Number(r.pitcher_id)) ?? '').split(' ').slice(-1)[0], hb: Math.round(Number(r.hb) * 10) / 10, ivb: Math.round(Number(r.ivb) * 10) / 10 })).filter(r => r.name && Number.isFinite(r.hb) && Number.isFinite(r.ivb))
    return {
      pitcherId, name, team, teamId, season, hand, pitchType: m.pitch_type, pitchName: PITCH_NAMES[m.pitch_type] ?? m.pitch_type,
      n: Number(m.n_pitches), velo, ivb, hb, swings: Number(m.n_swings), whiffs: Number(m.n_whiffs),
      veloPctile: Math.round(100 * L.filter(c => c.velo < velo).length / L.length), ridePctile: Math.round(100 * L.filter(c => c.ivb < ivb).length / L.length), nLeague: L.length,
      leagueAvg: { hb: cells.hb0, ivb: cells.ivb0 }, others: spread,
      map: { src: rgbaToPngDataUri(size, size, rgba), hb0: lo10x / 10, ivb0: lo10y / 10, span: MAP_HALF * 2, leagueSwings: latest.league.swings },
    }
  } catch (e) {
    logOnce('mlb-hub:shape-fail', 'mlb-hub', 'shape spotlight failed', e instanceof Error ? e.message : e)
    return null
  }
}

/**
 * "Look back" games for the offseason: a few finished postseason games from the season just played, picked the same way for everyone on a given day (a shuffle seeded by the date, so the cards change from day to
 * day but the page stays one cached page). Each links to its post-game report. Empty when the MLB API has none.
 */
async function lookBackGames(date: string, year: number, count = 6): Promise<HubGame[]> {
  const finals = await getPostseasonFinals(year)
  if (!finals || finals.length === 0) { logOnce('mlb-hub:lookback', 'mlb-hub', 'no finished postseason games to look back on'); return [] }
  let seed = 0
  for (const ch of date) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  const pool = finals.filter(g => Number.isFinite(Number(g.teams?.away?.score)) && Number.isFinite(Number(g.teams?.home?.score)))   // a game with no score on file is not shown
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
  const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return pool.slice(0, count).sort((a, b) => String(b.gameDate).localeCompare(String(a.gameDate))).map((g): HubGame => {
    const d = String(g.officialDate ?? g.gameDate).slice(0, 10), note = (g.seriesDescription as string | undefined) ?? null
    return {
      gamePk: Number(g.gamePk), slug: slugifyGame(g as MLBGame),
      away: { id: Number(g.teams.away.team.id), abbr: String(g.teams.away.team.abbreviation) }, home: { id: Number(g.teams.home.team.id), abbr: String(g.teams.home.team.abbreviation) },
      firstPitch: String(g.gameDate), timeLabel: `${note ?? 'Final'} · ${short(d)}`, probables: { away: null, home: null }, matchup_line: null,
      final: { awayScore: Number(g.teams.away.score), homeScore: Number(g.teams.home.score), date: d, note },
    }
  })
}

async function buildLive(date: string): Promise<HubSnapshot> {
  const season = await getSeasonState(date)
  const phase: SeasonPhase = season.state === 'preseason' ? 'spring' : season.state
  const inSeason = phase === 'regular' || phase === 'postseason'
  // postseason leaders only while the postseason is on and for 7 days after its last game; otherwise the regular season
  const showPost = phase === 'postseason' || (phase === 'offseason' && !!season.lastFinal && daysBetween(date, season.lastFinal.date) <= 7)

  const [games, articles, news, aaa, aa] = await Promise.all([
    inSeason ? todaysGames(date) : lookBackGames(date, season.year - (phase === 'offseason' && Number(date.slice(5, 7)) <= 2 ? 1 : 0)),
    getLatestArticles(4).catch(() => []),
    getMLBNewsMultiSource().catch(() => []),
    getMilbOpsLeaders(11, 4).catch(() => []),
    getMilbOpsLeaders(12, 4).catch(() => []),
  ])
  // the leaders story: six boards, ten deep (the postseason board has its own groups while it is on)
  const BOARDS: { label: string; cat: string; group: 'batting' | 'pitching' }[] = [
    { label: 'Home runs', cat: 'homeRuns', group: 'batting' }, { label: 'Batting average', cat: 'battingAverage', group: 'batting' }, { label: 'RBI', cat: 'runsBattedIn', group: 'batting' },
    { label: 'Stolen bases', cat: 'stolenBases', group: 'batting' }, { label: 'Strikeouts', cat: 'strikeOuts', group: 'pitching' }, { label: 'ERA', cat: 'earnedRunAverage', group: 'pitching' },
  ]
  const boards = await Promise.all(BOARDS.map(b => getMLBStatLeaders(b.cat, 10, b.group)))
  const postGroups = showPost ? await getPostseasonLeaders(season.year - (phase === 'offseason' && Number(date.slice(5, 7)) <= 2 ? 1 : 0), 10) : []
  const keyDates = phase === 'offseason' || phase === 'spring' ? await getOffseasonCalendar(season).catch(() => []) : []

  const teamIdOf = (abbr: string) => MLB_TEAMS.find(t => t.abbrev === abbr)?.id ?? null
  const rows = (l: typeof boards[number]): HubLeaderRow[] => l.map(r => ({ id: r.personId, name: r.name, team: MLB_TEAMS.find(t => t.id === r.teamId)?.abbrev ?? r.teamAbbr, teamId: r.teamId ?? null, value: r.statValue, games: null }))
  const leaders: HubLeaders = showPost && postGroups.some(g => g.rows.length > 0)
    ? { board: 'postseason', season: season.year, groups: postGroups.map(g => ({ label: g.label, unit: g.unit, rows: g.rows.map(r => ({ id: r.id, name: r.name, team: r.team, teamId: teamIdOf(r.team), value: String(r.value), games: r.games })) })) }
    : { board: 'regular', season: season.year, groups: BOARDS.map((b, i) => ({ label: b.label, unit: null, rows: rows(boards[i]) })).filter(g => g.rows.length > 0) }

  const hr = boards[0], so = boards[4]
  const shape = so[0]?.personId ? await buildShapeSpotlight(so[0].personId, so[0].name, MLB_TEAMS.find(t => t.id === so[0].teamId)?.abbrev ?? so[0].teamAbbr, so[0].teamId ?? null, season.year, so.slice(1, 7).map(r => ({ id: r.personId, name: r.name }))) : null
  const top = hr[0]
  return {
    snapshot_date: date, season_phase: phase, built_at: new Date().toISOString(), games, leaders,
    articles: articles.map(a => ({ slug: a.slug, title: a.title, published_at: a.published_at ?? null, hero_image: a.hero_image ?? null })),
    farm: { aaa, aa, pitches: [] }, key_dates: keyDates,
    news: news.map(n => ({ title: n.headline, source: n.source ?? '', url: n.link, published_at: n.published || null })),
    featured: { statOfTheDay: null, shapeSpotlight: shape, labSpotlight: top?.personId ? { batterId: top.personId, name: top.name, team: top.teamAbbr, year: season.year } : null },
  }
}

export async function getHubSnapshot(date = etDate()): Promise<HubSnapshot> {
  try {
    const { data, error } = await createAdminClient().from('mlb_hub_snapshot').select('*').eq('snapshot_date', date).limit(1)
    if (error) logOnce('mlb-hub:read', 'mlb-hub', 'mlb_hub_snapshot not readable, building from the cached loaders', error.message)
    else if (data && data.length > 0) return data[0] as unknown as HubSnapshot
  } catch (e) {
    logOnce('mlb-hub:read-fail', 'mlb-hub', 'mlb_hub_snapshot read failed', e instanceof Error ? e.message : e)
  }
  return buildLive(date)
}
