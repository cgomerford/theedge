import 'server-only'
// src/lib/mlb-hub/viewer.ts
//
// buildHubViewer(): the personal answer of /api/me/hub for a signed-in person (HubViewerFree or HubViewerPro, src/lib/mlb-hub/types.ts). It reuses My x9Lab's own loaders so the hub and /me cannot disagree:
// getFollowedPlayers / getFollowedTeams (src/lib/follows/me-data.ts, cached 5 minutes by URL, shared across people), getFollowFeed (roster moves), buildCockpit (the form signal and its flags) and
// getLastGameShape (stored pitch_events). Today's games come from ONE cached schedule read. Nothing here fans out per request beyond those cached reads, and nothing is guessed.
// Free viewers get roster and form updates only. A pitch that moved off its usual shape is Pro-only: for a free viewer it shows up only as hasProUpdates = true, with no pitcher, pitch or number.
import { getPlayerFollows } from '@/lib/follows'
import { getFollowedPlayers, getFollowedTeams, type FollowedPlayer } from '@/lib/follows/me-data'
import { createAdminClient } from '@/lib/supabase'
import { milbDb } from '@/lib/milb-shape/dev-db'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { logOnce } from '@/lib/log'
import { getFollowFeed } from '@/lib/follows/feed'
import { getLastGameShape, type LastGameShape, type ShapeRow } from '@/lib/follows/last-game-shape'
import { buildCockpit } from '@/lib/gm/cockpit'
import { etDate, getScheduleWithProbables, getSeasonState } from '@/lib/mlb-home-dashboard'
import { getJumpBack, RECENT_KINDS } from './recent'
import { MLB_TEAMS } from '@/lib/teams'
import { labPath, playerPath } from '@/lib/player-slug'
import { slugifyGame, type MLBGame } from '@/lib/mlb'
import { initialsOf } from '@/components/ui/InitialsChip'
import { headshotCutoutUrl } from '@/lib/mlb-assets'
import { teamLogoUrl } from '@/lib/mlb'
import type { AuthSubscriber } from '@/lib/auth'
import { rulesDigest } from '@/lib/watch-rules'
import { SIGNAL_BY_ID, type WatchSignal } from '@/lib/watch-catalog'
import type { FollowCard, HubFarmPitch, HubUpdate, HubViewerFree, HubViewerPro, JumpBackKind, PitcherWatch, ProspectCard } from './types'

const CAP = 12   // players read per request (a free account follows at most 10)
const MINOR: Record<string, 'AAA' | 'AA' | 'A+' | 'A'> = { AAA: 'AAA', AA: 'AA', 'A+': 'A+', A: 'A' }
const etTime = (iso: string) => `${new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })} ET`
const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

type Today = { time: string; vs: string; probables: Set<number>; gamePk: number; slug: string }
const FREE_RECENT: readonly JumpBackKind[] = RECENT_KINDS.filter(k => k !== 'saved_view' && k !== 'farm_board')   // saved lab views and Farm boards are Pro's
const LEVEL_TABLE: Record<string, 'aaa' | 'fsl'> = { AAA: 'aaa', A: 'fsl' }                                         // the minor-league levels whose pitches are in our shape tables

const sgn = (n: number, d = 1) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(d)}`
/** His strongest flagged change in one game, as the signal row gives it (game figure, season figure, change, the pitches behind it); null when nothing is flagged. */
function shapeSignal(x: LastGameShape): { line: string; metric: string } | null {
  const M: { k: 'velo' | 'ivb' | 'hb' | 'slot' | 'usage'; label: string; unit: string; thr: number }[] = [
    { k: 'velo', label: 'velocity', unit: ' mph', thr: 1.0 }, { k: 'ivb', label: 'induced vertical break', unit: ' in', thr: 1.5 }, { k: 'hb', label: 'horizontal break', unit: ' in', thr: 1.5 },
    { k: 'slot', label: 'arm angle', unit: '°', thr: 3 }, { k: 'usage', label: 'usage', unit: '%', thr: 8 },
  ]
  let best: { row: ShapeRow; m: typeof M[number]; score: number } | null = null
  for (const row of x.rows) { if (row.thin) continue; for (const m of M) { const p = row[m.k]; if (p.flagged && p.delta != null) { const score = Math.abs(p.delta) / m.thr; if (!best || score > best.score) best = { row, m, score } } } }
  if (!best) return null
  const p = best.row[best.m.k]
  return { metric: best.m.label, line: `${best.row.name} ${best.m.label} ${sgn(p.delta as number)}${best.m.unit} in his last outing: ${p.game}${best.m.unit} against ${p.season}${best.m.unit} this season, on ${best.row.nGame} thrown.` }
}

export async function buildHubViewer(sub: AuthSubscriber, isPro: boolean): Promise<HubViewerFree | HubViewerPro> {
  const date = etDate()
  const [seasonState, follows] = await Promise.all([getSeasonState(date), getPlayerFollows(sub.id)])
  const inSeason = seasonState.state === 'regular' || seasonState.state === 'postseason'
  // same rule as /me: before the new season starts the figures are last season's
  const statsSeason = !inSeason && seasonState.nextStart && seasonState.nextStart.slice(0, 4) === String(seasonState.year) ? seasonState.year - 1 : seasonState.year

  const [players, teams, schedule, jumpBack] = await Promise.all([
    getFollowedPlayers(follows.slice(0, CAP), statsSeason), getFollowedTeams(sub.teams), inSeason ? getScheduleWithProbables(date) : Promise.resolve(null), getJumpBack(sub.id, 3, isPro ? RECENT_KINDS : FREE_RECENT),
  ])
  const [feed, shapes] = await Promise.all([
    getFollowFeed(teams.map(t => ({ id: t.id, short: MLB_TEAMS.find(x => x.slug === t.slug)?.short ?? t.name })), players.map(p => ({ id: p.id, name: p.name }))),
    getLastGameShape(players.filter(p => p.isPitcher).map(p => ({ id: p.id, name: p.name })), statsSeason),
  ])
  const cockpit = await buildCockpit(players, new Map(), feed, false)

  // tonight, by club
  const tonight = new Map<number, Today>()
  for (const g of schedule ?? []) {
    if (/postponed|cancelled/i.test(g.status?.detailedState ?? '')) continue
    const probables = new Set<number>([g.teams?.away?.probablePitcher?.id, g.teams?.home?.probablePitcher?.id].filter(Boolean).map(Number))
    const time = etTime(String(g.gameDate))
    const ids = { time, probables, gamePk: Number(g.gamePk), slug: slugifyGame(g as MLBGame) }
    tonight.set(Number(g.teams.away.team.id), { ...ids, vs: `at ${g.teams.home.team.abbreviation}` })
    tonight.set(Number(g.teams.home.team.id), { ...ids, vs: `v ${g.teams.away.team.abbreviation}` })
  }
  const formOf = new Map(cockpit.members.map(m => [m.id, m.signal?.signal ?? null]))
  const todayLine = (p: FollowedPlayer): string => {
    const t = p.teamId != null ? tonight.get(p.teamId) : undefined
    if (t) return p.isPitcher && t.probables.has(p.id) ? `Pitches tonight · ${t.time} ${t.vs}` : `Team plays tonight · ${t.time} ${t.vs}`
    return p.lastGame ? `Last: ${shortDate(p.lastGame.date)} · ${p.lastGame.line}` : p.next ? `Next: ${shortDate(p.next.date)} ${p.next.label}` : ''
  }

  // where the line on his card goes: tonight's pre-game read, else the post-game report of his last game
  const gameHref = (p: FollowedPlayer): string | null => { const t = p.teamId != null ? tonight.get(p.teamId) : undefined; return t ? `/mlb/${t.slug}` : p.lastGame?.slug ? `/mlb/${p.lastGame.slug}/postgame` : null }
  const playerCards: FollowCard[] = players.map(p => ({
    kind: 'player', id: p.id, name: p.name, chip: initialsOf(p.name), img: headshotCutoutUrl(p.id, 160), href: playerPath(p.id, p.name),
    team: p.teamAbbrev, pos: p.pos, level: p.teamAbbrev ? MINOR[p.teamAbbrev] ?? null : null, gameHref: gameHref(p), today: todayLine(p), form: formOf.get(p.id) ?? null,
  }))
  const teamCards: FollowCard[] = teams.map(t => ({
    kind: 'team', id: t.id, name: MLB_TEAMS.find(x => x.slug === t.slug)?.short ?? t.name, chip: t.abbrev, img: teamLogoUrl(t.id), href: `/mlb/teams/${t.slug}`,
    team: t.abbrev, pos: null, level: null, gameHref: t.next ? `/mlb/${t.next.slug}` : t.last ? `/mlb/${t.last.slug}/postgame` : null, today: t.next ? `Next: ${shortDate(t.next.date)} ${t.next.label}` : t.last?.result ? `Last: ${t.last.result}` : t.record ? `Record ${t.record}` : '', form: null,
  }))

  // who an update is about, resolved to a follow so its row can show a headshot and the club's logo (a roster move arrives with a name only, not an id)
  const subjectOf = (id: number | null, name: string): HubUpdate['subject'] => {
    const p = id != null ? players.find(x => x.id === id) : players.find(x => x.name === name)
    if (p) return { kind: 'player', id: p.id, name: p.name, teamId: p.teamId }
    const t = teams.find(x => x.name === name || MLB_TEAMS.find(m => m.slug === x.slug)?.short === name)
    if (t) return { kind: 'team', id: t.id, name, teamId: t.id }
    return id != null ? { kind: 'player', id, name, teamId: null } : null
  }
  const updates: HubUpdate[] = []
  for (const f of cockpit.flags) {
    const roster = f.id.startsWith('tx-'), form = f.id.startsWith('sig-')
    if (!roster && !form) continue
    updates.push({ id: f.id, type: roster ? 'roster' : 'form', proOnly: false, date: f.date ?? date, text: f.title, sample: roster ? null : f.detail,
      subject: subjectOf(f.playerId, f.player), href: f.playerId ? playerPath(f.playerId, f.player) : '/me' })
  }
  const signalOf = new Map<number, string>()
  for (const x of shapes) {
    const sig = shapeSignal(x)
    if (!sig) continue
    signalOf.set(x.pitcherId, sig.line)
    updates.push({ id: `shape-${x.pitcherId}-${x.gameDate}`, type: 'shape', proOnly: true, date: x.gameDate, text: `${x.name}: ${sig.line}`, sample: `${x.pitches} pitches in the game`,
      subject: subjectOf(x.pitcherId, x.name), href: `${labPath('pitching', x.pitcherId, x.name)}/shape` })
  }
  if (isPro) {
    // location, mix and prospect signals have no stored table yet (the Pitch Shape signal tables are not built): nothing is made up, those types stay empty
    logOnce('mlb-hub:signals', 'buildHubViewer', 'location / mix / prospect update tables do not exist yet; those update types return []')
    updates.push(...(await trackedUpdates(sub.id)))
  }
  for (const u of updates) if (u.subject && u.subject.kind === 'player' && u.subject.teamId == null) u.subject.teamId = players.find(p => p.id === u.subject!.id)?.teamId ?? null   // rule alerts name a player by id only
  updates.sort((a, b) => b.date.localeCompare(a.date))

  const t0 = teams[0]
  const base = {
    followsTotal: follows.length + sub.teams.length,
    follows: [...playerCards, ...teamCards],
    team: t0 ? { slug: t0.slug, name: t0.name, abbrev: t0.abbrev, id: t0.id, record: t0.record, last: t0.last, next: t0.next } : null,
    jumpBack,
  }
  if (!isPro) return { ...base, tier: 'free', updates: updates.filter((u): u is HubUpdate & { proOnly: false } => !u.proOnly), hasProUpdates: updates.some(u => u.proOnly), pitchersTonight: [], prospects: [], rules: null }

  // Pro only: tonight's probable starters among his pitchers, his minor leaguers, the rules he has on, the farm pitches in the snapshot
  const pitchersTonight: PitcherWatch[] = []
  for (const p of players) {
    const t = p.teamId != null ? tonight.get(p.teamId) : undefined
    if (!t || !p.isPitcher || !t.probables.has(p.id)) continue
    pitchersTonight.push({ id: p.id, name: p.name, img: headshotCutoutUrl(p.id, 160), href: playerPath(p.id, p.name), gamePk: t.gamePk, slug: t.slug, opponent: t.vs, timeLabel: t.time, watch: signalOf.get(p.id) ?? null })
  }
  const [prospects, digest, farmPitches] = await Promise.all([prospectCards(players, statsSeason), rulesDigest(sub.id, 5), snapshotFarmPitches(date)])
  return { ...base, tier: 'pro', updates, pitchersTonight, prospects, rules: digest ?? { count: 0, email: null, items: [] }, farmPitches }
}

/** Fired watch alerts (watch_alerts, written nightly by scripts/compute_watch_alerts.py) from the last 14 days, as the alert row gives them. Empty until a person has set rules. */
async function trackedUpdates(subscriberId: string): Promise<HubUpdate[]> {
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10)
  const db = createAdminClient()
  const { data, error } = await db.from('watch_alerts').select('id, player_id, computed_date, pitch_type, signal, baseline_value, recent_value, delta, n_recent, n_baseline, detail').eq('subscriber_id', subscriberId).eq('state', 'fired').gte('computed_date', since).order('computed_date', { ascending: false }).limit(10)
  if (error) { logOnce('mlb-hub:alerts', 'trackedUpdates', 'watch_alerts not readable', error.message); return [] }
  const rows = (data ?? []) as unknown as { id: string; player_id: number; computed_date: string; pitch_type: string; signal: string; baseline_value: number | string | null; recent_value: number | string | null; delta: number | string | null; n_recent: number; n_baseline: number; detail: string | null }[]
  if (rows.length === 0) return []
  // The alert row has no name (an "any follow" rule is not about one player), so names come from his follows.
  const { data: names, error: nErr } = await db.from('player_follows').select('player_id, player_name').eq('subscriber_id', subscriberId).in('player_id', Array.from(new Set(rows.map(r => r.player_id))))
  if (nErr) logOnce('mlb-hub:alerts', 'trackedUpdates names', 'player_follows not readable', nErr.message)
  const nameOf = new Map(((names ?? []) as unknown as { player_id: number; player_name: string }[]).map(n => [n.player_id, n.player_name]))
  return rows.map(r => {
    const name = nameOf.get(r.player_id) ?? 'A player you follow'
    const def = SIGNAL_BY_ID[r.signal as WatchSignal]
    const pitch = r.pitch_type ? `${PITCH_NAMES[r.pitch_type] ?? r.pitch_type} ` : ''
    const text = r.signal === 'roster_move' && r.detail ? `${name}: ${r.detail}`
      : r.signal === 'speed_drop' && r.recent_value != null && r.baseline_value != null
      ? `${name}: fastball speed ${Number(r.recent_value)} mph against ${Number(r.baseline_value)} for the season (${sgn(Number(r.delta))} mph), a rule you set.`
      : `${name}: ${pitch}${(def?.label ?? r.signal).toLowerCase()}, a rule you set.`
    return { id: `alert-${r.id}`, type: 'tracked' as const, proOnly: true, date: r.computed_date, text,
      sample: r.signal === 'roster_move' ? 'MLB transactions' : `${r.n_recent} thrown in that outing, ${r.n_baseline} in the baseline`, subject: { kind: 'player' as const, id: r.player_id, name }, href: `${labPath('pitching', r.player_id, name)}/shape` }
  })
}

/** The farm pitches graded against MLB, from today's snapshot row. [] until that grading exists and the snapshot job fills the column. */
async function snapshotFarmPitches(date: string): Promise<HubFarmPitch[]> {
  const { data, error } = await createAdminClient().from('mlb_hub_snapshot').select('farm').eq('snapshot_date', date).limit(1)
  if (error) { logOnce('mlb-hub:farm', 'snapshotFarmPitches', 'mlb_hub_snapshot not readable', error.message); return [] }
  const farm = (data?.[0] as { farm?: { pitches?: HubFarmPitch[] } } | undefined)?.farm
  return Array.isArray(farm?.pitches) ? farm.pitches : []
}

/** Followed minor leaguers. Where his level's pitches are tracked (Triple-A, the Florida State League) the card carries his most-thrown pitches with speed and the sample; otherwise his latest box-score line. */
async function prospectCards(players: FollowedPlayer[], season: number): Promise<ProspectCard[]> {
  const minors = players.filter(p => p.teamAbbrev && MINOR[p.teamAbbrev])
  if (minors.length === 0) return []
  const trackedIds = minors.filter(p => LEVEL_TABLE[p.teamAbbrev as string]).map(p => p.id)
  const shapes = new Map<number, { pitch_type: string; n_pitches: number | string; velo: number | string }[]>()
  if (trackedIds.length > 0) {
    const { data, error } = await (await milbDb()).from('pitch_shape_pitcher_milb').select('pitcher_id, level, pitch_type, n_pitches, velo').eq('season', season).in('pitcher_id', trackedIds)
    if (error) logOnce('mlb-hub:milb', 'prospectCards', 'pitch_shape_pitcher_milb not readable', error.message)
    for (const r of (data ?? []) as unknown as { pitcher_id: number; level: string; pitch_type: string; n_pitches: number | string; velo: number | string }[]) {
      const p = minors.find(m => m.id === Number(r.pitcher_id)); if (!p || LEVEL_TABLE[p.teamAbbrev as string] !== r.level) continue
      shapes.set(p.id, [...(shapes.get(p.id) ?? []), r])
    }
  }
  return minors.map(p => {
    const level = MINOR[p.teamAbbrev as string], rows = (shapes.get(p.id) ?? []).sort((a, b) => Number(b.n_pitches) - Number(a.n_pitches)).slice(0, 3)
    const tracked = rows.length > 0
    const box = p.lastGame ? `Last: ${shortDate(p.lastGame.date)} · ${p.lastGame.line}` : 'No game on file yet.'
    return {
      id: p.id, name: p.name, img: headshotCutoutUrl(p.id, 160), href: playerPath(p.id, p.name), level, team: p.teamAbbrev as string, tracked,
      line: tracked ? rows.map(r => `${PITCH_NAMES[r.pitch_type] ?? r.pitch_type} ${Number(r.velo).toFixed(1)} mph`).join(' · ') : box,
      sample: tracked ? `${rows.reduce((a, r) => a + Number(r.n_pitches), 0).toLocaleString('en-US')} pitches tracked` : null,
      note: tracked ? null : 'Shapes appear when he pitches somewhere tracked.',
    }
  })
}
