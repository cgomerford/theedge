// src/lib/pitcher-pitch-log.ts
//
// Raw per-pitch plate location (plate_x, plate_z — real Statcast columns,
// the actual crossing-the-plate coordinates, not the bucketed 1-9/11-14
// zone code) for one pitcher's whole season, live from the same Savant
// CSV endpoint already proven in pitcher-statcast-profile.ts /
// pitcher-situational-zones.ts / pitcher-start-trends.ts. Returned as a
// flat per-pitch list (date + pitch type + coordinates) rather than
// pre-aggregated, so the client can bucket by game/week/month/season
// interactively without another round trip — a season's worth of pitches
// (a few thousand rows, a dozen small fields each) is small enough as JSON.
//
// This is the raw material for a continuous density heatmap (binned +
// smoothed client-side in PitchDensityHeatmap.tsx) — genuinely different
// from the discrete 13-zone grid everywhere else in the Pitching Lab,
// which reads off Statcast's own pre-bucketed `zone` column instead.
//
// 2026-09-14: extended with velo/result/count/inning/batter so the
// per-pitch scatter view can show a real hover readout, not just a dot.
// Batter is a numeric Statcast id in the raw CSV — resolved to a name via
// ONE bulk MLB people lookup for every unique batter faced that season
// (same real /people endpoint the rest of this app already uses),
// instead of one request per pitch.
//
// 2026-09-14 (later): added isHit (real events value against the same
// HIT_EVENTS set used elsewhere in this codebase — pitcher-statcast-
// profile.ts) and onBase — real on_1b/on_2b/on_3b columns, each holding
// the runner's Statcast id when occupied. Presence only (not who), per
// what was asked — no extra lookup needed for that.
//
// 2026-09-14 (later still): extended to a general-purpose raw pitch log —
// zone/game_pk/at_bat_number/pitch_number (for the Sequencing tab's real
// prev→next pitch explorer, which needs pitches in their true thrown
// order within each at-bat) and release_pos_x/z, arm_angle,
// release_spin_rate, release_extension (for Arsenal's arm-angle/release
// chart and the Stuff & Movement tab) — all confirmed real columns on
// this same CSV (verified against a live pull before building on them;
// an earlier turn wrongly assumed release point/spin weren't available
// anywhere in this app's pipeline — they are, just hadn't been checked
// against the raw CSV rather than the narrower TS parsers already
// written). One raw per-pitch fetch, four consumers.

import { withSavantCache } from '@/lib/savant-cache'
import { pitchLogTtlSeconds } from '@/lib/pitch-log-ttl'
import { getMilbGames } from '@/lib/milb-shape/game-log'
import { isMilb, type Level } from '@/lib/milb-shape/levels'

const SEASON_FALLBACK = new Date().getFullYear()
const MLB_API = 'https://statsapi.mlb.com/api/v1'
const HIT_EVENTS = new Set(['single', 'double', 'triple', 'home_run'])

export type RawPitch = {
  date: string
  pitchType: string
  plateX: number
  plateZ: number
  zone: string | null // Statcast's own pre-bucketed 1-9/11-14 zone code, as a string key matching ZONE_LABELS elsewhere
  velo: number | null
  result: string | null // real events value (e.g. "single", "strikeout") when the pitch ended the PA, else the pitch description (e.g. "called_strike", "ball", "foul")
  description: string | null // real Statcast `description` column, ALWAYS the pitch-level call (ball/called_strike/swinging_strike/foul/hit_into_play/...) even on a PA-ending pitch, where `result` above is overwritten by the event instead
  isHit: boolean // events is single/double/triple/home_run
  balls: number | null
  strikes: number | null
  inning: number | null
  batterId: number | null
  onBase: { first: boolean; second: boolean; third: boolean }
  gamePk: number | null
  atBatNumber: number | null
  pitchNumber: number | null // order within the at-bat — 1 = first pitch of the PA
  releasePosX: number | null
  releasePosZ: number | null
  armAngle: number | null
  spinRate: number | null
  extension: number | null
  // Statcast's fitted flight path, in feet and seconds measured from release_pos_y (about 50 ft from the plate, catcher's view, +y toward the pitcher):
  // [vx0, vy0, vz0, ax, ay, az, release_pos_y]. Position at time t is p0 + v0*t + a*t^2/2. Null if any piece is missing.
  traj: number[] | null
  stand: 'L' | 'R' | null // the batter's side
  topBot: 'T' | 'B' | null // top or bottom of the inning: the top means the away team is batting
  // Savant home_team / away_team, read off the side batting (top = away). Optional: logs cached before 2026-12-08 lack it. Pro-only in /api/mlb/pitch-log.
  opp?: string | null
  tto?: number | null // Savant n_thruorder_pitcher: 1 = the first time this hitter has faced him in the game. Pro-only, like opp.
  spinAxis?: number | null // Savant spin_axis, degrees (180 = pure backspin from the catcher's view)
  // Results on a pitch that ended the plate appearance (null otherwise). woba: Savant's woba_value; xwoba: expected value from exit speed and angle on a ball in play; wobaDen: woba_denom (1 for a plate appearance that counts).
  woba: number | null; xwoba: number | null; wobaDen: number | null
  exitVelo: number | null
  // Launch angle on a ball in play (pitcher logs parsed from 2026-12-08 on; older cached logs lack it). Bat speed and swing length only on a batter's pitches seen through src/lib/lab-log.ts.
  launchAngle?: number | null
  // Savant launch_speed_angle: the batted-ball class from exit speed and angle, 1 to 6; 6 = a barrel. Pitcher logs parsed from 2026-12-08 on.
  lsa?: number | null
  // Where a ball in play landed (Savant hc_x / hc_y, 0 to 250 with home plate near 125, 205) and its batted-ball type; null on a pitch that was not put in play.
  hcX?: number | null; hcY?: number | null; bbType?: string | null
  batSpeed?: number | null
  swingLength?: number | null
  // Savant's own movement against a spin-free path, feet, from the catcher's view: [pfx_x, pfx_z]. Null if missing.
  pfx: [number, number] | null
  effectiveSpeed: number | null // real Savant field — release speed adjusted for extension (and a small batter-perceived-distance factor), i.e. "how fast it actually plays" to the hitter, not just the radar-gun number
}

export type PitcherPitchLog = {
  pitcherId: number
  throws: 'L' | 'R' | null
  season: number
  pitches: RawPitch[]
  pitchNames: Record<string, string>
  batterNames: Record<number, string>
  // Real MLB people-endpoint `active` flag per batter faced — lets a
  // consumer split "all-time vs currently-active players" without a
  // second lookup (used by TopBattersFaced's active/retired toggle).
  batterActive: Record<number, boolean>
}

function parseCSVLine(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') inQuotes = !inQuotes
    else if (ch === ',' && !inQuotes) { cells.push(current.trim()); current = '' }
    else current += ch
  }
  cells.push(current.trim())
  return cells
}

export async function resolveBatters(ids: number[]): Promise<{ names: Record<number, string>; active: Record<number, boolean> }> {
  if (ids.length === 0) return { names: {}, active: {} }
  try {
    // MLB's /people endpoint caps how many ids one request handles well —
    // chunk to stay safe for career-long batter lists (a full Statcast-era
    // career log can face 400+ unique batters).
    const chunks: number[][] = []
    for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100))
    const names: Record<number, string> = {}
    const active: Record<number, boolean> = {}
    for (const chunk of chunks) {
      const res = await fetch(`${MLB_API}/people?personIds=${chunk.join(',')}`, { next: { revalidate: 86400 } })
      if (!res.ok) continue
      const json = await res.json()
      for (const p of json.people ?? []) {
        names[p.id] = p.fullName ?? `#${p.id}`
        active[p.id] = p.active === true
      }
    }
    return { names, active }
  } catch {
    return { names: {}, active: {} }
  }
}

// First full season of pitch-level Statcast tracking — the real floor for
// any "career" pull, regardless of how much earlier a pitcher debuted.
const STATCAST_FIRST_SEASON = 2015

/**
 * One pitcher's season (or career) of pitches. `level` is MLB by default and unchanged; 'aaa' and 'fsl' read Baseball Savant's minor-league CSV for the same pitcher and keep only the
 * games the MLB Stats API places at that level (a pitcher's Triple-A and Single-A games arrive together), as a season only. Exact repeat rows are dropped at every level: Savant
 * lists some balls in play twice, which would double count them in every location and sequencing figure.
 */
export async function getPitcherPitchLog(pitcherId: number, season = SEASON_FALLBACK, range: 'season' | 'career' = 'season', level: Level = 'mlb'): Promise<PitcherPitchLog | null> {
  // Per-pitch logs exist for MLB, Triple-A and the Florida State League only. Spring Training and the Arizona Fall League are in the shape tables, not here, and asking Savant for a
  // Single-A log under their name would show the wrong league, so they answer nothing.
  if (level === 'afl' || level === 'st') return null
  const isPastSeason = range === 'season' && season < new Date().getFullYear()
  const ttlSeconds = pitchLogTtlSeconds(season, isPastSeason ? 7 * 86400 : 18 * 3600)
  const cacheKey = `pitch-log:v2:${level}:${range}:${season}:${pitcherId}`
  return withSavantCache<PitcherPitchLog | null>(cacheKey, ttlSeconds, () => fetchPitcherPitchLogLive(pitcherId, season, range, level))
}

async function fetchPitcherPitchLogLive(pitcherId: number, season: number, range: 'season' | 'career', level: Level): Promise<PitcherPitchLog | null> {
  const milb = isMilb(level)
  const games = milb ? await getMilbGames(pitcherId, season, level) : null
  if (milb && (games == null || games.size === 0)) return null
  const isCareer = milb ? false : range === 'career'
  const fromYear = isCareer ? STATCAST_FIRST_SEASON : season
  const toYear = season
  const hfSea = isCareer
    ? Array.from({ length: toYear - fromYear + 1 }, (_, i) => `${fromYear + i}%7C`).join('')
    : `${season}%7C`

  const url = [
    milb ? 'https://baseballsavant.mlb.com/statcast-search-minors/csv' : 'https://baseballsavant.mlb.com/statcast_search/csv',
    `?all=true&hfGT=R%7C&hfSea=${hfSea}&player_type=pitcher${milb ? `&minors=true&hfLevel=${level === 'aaa' ? 'AAA' : 'A'}%7C` : ''}`,
    `&pitchers_lookup%5B%5D=${pitcherId}`,
    `&game_date_gt=${fromYear}-01-01&game_date_lt=${toYear}-12-31`,
    '&min_pitches=0&min_results=0&group_by=name&sort_col=pitches',
    '&player_event_sort=api_p_release_speed&sort_order=desc&type=details',
  ].join('')

  let text: string
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TheEdge/1.0)', Accept: 'text/csv,*/*' },
      // Career pulls span seasons that are done and won't change — safe to
      // cache longer than the current-season 6h window.
      next: { revalidate: isCareer ? 86400 : 21600 },
    })
    if (!res.ok) return null
    text = await res.text()
  } catch {
    return null
  }

  const lines = text.trim().split('\n')
  if (lines.length < 2) return null
  const headers = parseCSVLine(lines[0]).map(h => h.replace(/^﻿?"|"$/g, ''))
  const idx = (n: string) => headers.indexOf(n)
  const iDate = idx('game_date'), iPitchType = idx('pitch_type'), iPitchName = idx('pitch_name')
  const iPlateX = idx('plate_x'), iPlateZ = idx('plate_z'), iZone = idx('zone')
  const iVelo = idx('release_speed'), iDesc = idx('description'), iEvents = idx('events')
  const iEffSpeed = idx('effective_speed')
  const iBalls = idx('balls'), iStrikes = idx('strikes'), iInning = idx('inning'), iBatter = idx('batter')
  const iOn1b = idx('on_1b'), iOn2b = idx('on_2b'), iOn3b = idx('on_3b')
  const iGamePk = idx('game_pk'), iAtBat = idx('at_bat_number'), iPitchNum = idx('pitch_number')
  const iRelX = idx('release_pos_x'), iRelZ = idx('release_pos_z'), iArm = idx('arm_angle')
  const iSpin = idx('release_spin_rate'), iExt = idx('release_extension')
  const iTraj = ['vx0', 'vy0', 'vz0', 'ax', 'ay', 'az', 'release_pos_y'].map(idx)
  const iThrows = idx('p_throws')
  const iPfxX = idx('pfx_x'), iPfxZ = idx('pfx_z')
  const iTopBot = idx('inning_topbot'), iHome = idx('home_team'), iAway = idx('away_team'), iTto = idx('n_thruorder_pitcher'), iAxis = idx('spin_axis')
  const iStand = idx('stand'), iWv = idx('woba_value'), iXw = idx('estimated_woba_using_speedangle'), iWd = idx('woba_denom'), iEv = idx('launch_speed'), iHcX = idx('hc_x'), iHcY = idx('hc_y'), iBbt = idx('bb_type')
  const iLA = idx('launch_angle'), iLsa = idx('launch_speed_angle')
  const cellNum = (i: number, cells: string[]) => (i !== -1 && cells[i] !== '' && cells[i] !== 'null' && Number.isFinite(Number(cells[i])) ? Number(cells[i]) : null)
  let throws: 'L' | 'R' | null = null
  if (iDate === -1 || iPitchType === -1 || iPlateX === -1 || iPlateZ === -1) return null

  const pitches: RawPitch[] = []
  const pitchNames: Record<string, string> = {}
  const batterIds = new Set<number>()
  const seen = new Set<string>()

  for (let i = 1; i < lines.length; i++) {
    const cells = parseCSVLine(lines[i]).map(c => c.replace(/^"|"$/g, ''))
    const date = cells[iDate]
    const pitchType = cells[iPitchType]
    const plateX = Number(cells[iPlateX])
    const plateZ = Number(cells[iPlateZ])
    if (!date || !pitchType || Number.isNaN(plateX) || Number.isNaN(plateZ)) continue
    if (games && !games.has(Number(cells[iGamePk]))) continue   // a minor-league level keeps only the games the Stats API places there
    const ident = iGamePk !== -1 && iAtBat !== -1 && iPitchNum !== -1 ? `${cells[iGamePk]}:${cells[iAtBat]}:${cells[iPitchNum]}` : null
    if (ident) { if (seen.has(ident)) continue; seen.add(ident) }   // an exact repeat of the same pitch
    if (iPitchName !== -1 && cells[iPitchName] && !pitchNames[pitchType]) pitchNames[pitchType] = cells[iPitchName]

    const velo = iVelo !== -1 ? Number(cells[iVelo]) : NaN
    const eventsVal = iEvents !== -1 ? cells[iEvents] : ''
    const descVal = iDesc !== -1 ? cells[iDesc] : ''
    const balls = iBalls !== -1 ? Number(cells[iBalls]) : NaN
    const strikes = iStrikes !== -1 ? Number(cells[iStrikes]) : NaN
    const inning = iInning !== -1 ? Number(cells[iInning]) : NaN
    const batterId = iBatter !== -1 ? Number(cells[iBatter]) : NaN
    if (!Number.isNaN(batterId)) batterIds.add(batterId)

    const zoneRaw = iZone !== -1 ? Number(cells[iZone]) : NaN
    const gamePk = iGamePk !== -1 ? Number(cells[iGamePk]) : NaN
    const atBatNumber = iAtBat !== -1 ? Number(cells[iAtBat]) : NaN
    const pitchNumber = iPitchNum !== -1 ? Number(cells[iPitchNum]) : NaN
    const releasePosX = iRelX !== -1 ? Number(cells[iRelX]) : NaN
    const releasePosZ = iRelZ !== -1 ? Number(cells[iRelZ]) : NaN
    const armAngle = iArm !== -1 ? Number(cells[iArm]) : NaN
    const spinRate = iSpin !== -1 ? Number(cells[iSpin]) : NaN
    const extension = iExt !== -1 ? Number(cells[iExt]) : NaN
    const effectiveSpeed = iEffSpeed !== -1 ? Number(cells[iEffSpeed]) : NaN

    const trajRaw = iTraj.every(k => k !== -1) ? iTraj.map(k => cells[k]) : null
    const traj = trajRaw && trajRaw.every(c => c !== '' && Number.isFinite(Number(c))) ? trajRaw.map(c => Math.round(Number(c) * 1000) / 1000) : null
    const pfxX = iPfxX !== -1 && cells[iPfxX] !== '' ? Number(cells[iPfxX]) : NaN
    const pfxZ = iPfxZ !== -1 && cells[iPfxZ] !== '' ? Number(cells[iPfxZ]) : NaN
    const pfx: [number, number] | null = Number.isFinite(pfxX) && Number.isFinite(pfxZ) ? [pfxX, pfxZ] : null
    if (!throws && iThrows !== -1 && (cells[iThrows] === 'L' || cells[iThrows] === 'R')) throws = cells[iThrows] as 'L' | 'R'

    pitches.push({
      date, pitchType, plateX, plateZ,
      zone: Number.isNaN(zoneRaw) ? null : String(Math.trunc(zoneRaw)),
      velo: Number.isNaN(velo) ? null : velo,
      result: eventsVal || descVal || null,
      description: descVal || null,
      isHit: HIT_EVENTS.has(eventsVal),
      balls: Number.isNaN(balls) ? null : balls,
      strikes: Number.isNaN(strikes) ? null : strikes,
      inning: Number.isNaN(inning) ? null : inning,
      batterId: Number.isNaN(batterId) ? null : batterId,
      onBase: {
        first: iOn1b !== -1 && cells[iOn1b] !== '',
        second: iOn2b !== -1 && cells[iOn2b] !== '',
        third: iOn3b !== -1 && cells[iOn3b] !== '',
      },
      gamePk: Number.isNaN(gamePk) ? null : gamePk,
      atBatNumber: Number.isNaN(atBatNumber) ? null : atBatNumber,
      pitchNumber: Number.isNaN(pitchNumber) ? null : pitchNumber,
      releasePosX: Number.isNaN(releasePosX) ? null : releasePosX,
      releasePosZ: Number.isNaN(releasePosZ) ? null : releasePosZ,
      armAngle: Number.isNaN(armAngle) ? null : armAngle,
      spinRate: Number.isNaN(spinRate) ? null : spinRate,
      extension: Number.isNaN(extension) ? null : extension,
      traj, pfx,
      topBot: iTopBot !== -1 ? (cells[iTopBot] === 'Top' ? 'T' : cells[iTopBot] === 'Bot' ? 'B' : null) : null,
      opp: iTopBot === -1 ? null : cells[iTopBot] === 'Top' ? (cells[iAway] || null) : cells[iTopBot] === 'Bot' ? (cells[iHome] || null) : null,
      tto: cellNum(iTto, cells), spinAxis: cellNum(iAxis, cells),
      stand: iStand !== -1 && (cells[iStand] === 'L' || cells[iStand] === 'R') ? (cells[iStand] as 'L' | 'R') : null,
      woba: cellNum(iWv, cells), xwoba: cellNum(iXw, cells), wobaDen: cellNum(iWd, cells), exitVelo: cellNum(iEv, cells), launchAngle: cellNum(iLA, cells), lsa: cellNum(iLsa, cells), hcX: cellNum(iHcX, cells), hcY: cellNum(iHcY, cells), bbType: iBbt !== -1 && cells[iBbt] ? cells[iBbt] : null,
      effectiveSpeed: Number.isNaN(effectiveSpeed) ? null : effectiveSpeed,
    })
  }

  if (pitches.length === 0) return null
  const { names: batterNames, active: batterActive } = await resolveBatters([...batterIds])
  return { pitcherId, season, pitches, pitchNames, batterNames, batterActive, throws }
}
