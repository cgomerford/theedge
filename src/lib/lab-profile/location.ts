// src/lib/lab-profile/location.ts: one pitcher's latest stored season as rows for the Location tab. Server only; Cloud SQL only.
// Reads the stored pitch log, statcast_pitches (the hitter's zone height) and, for Pro, pitch_tempo (written only by scripts/load_pitch_tempo.py).
import { BALL, MIN_SPOT, MIN_TYPE, countGroup, type Challenge, type League, type LocPitch } from '@/components/lab-profile/locationMath'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import type { RawPitch } from '@/lib/pitcher-pitch-log'
import { getStoredPitches } from './data'
import leagueFile from './league-command.json'

export type OutingMeta = { away: string; home: string; awayScore: number | null; homeScore: number | null }
export type LocationData = { season: number; through: string; throws: 'L' | 'R'; pitches: LocPitch[]; names: Record<string, string>; catchers: Record<number, string>; games?: Record<string, OutingMeta>; league: League | null; timed: number; abs: Challenge[] | null; absLeague: { role: string; n: number; won: number }[] }

/** The ball as it left the hand, worked back from Statcast's flight path (given at release_pos_y) to the release distance. */
function released(p: RawPitch) {
  if (!p.traj || p.extension == null) return { vra: null, hra: null, f: null }
  const [vx, vy, vz, ax, ay, az, y0] = p.traj, yr = 60.5 - p.extension
  const t = (-vy - Math.sqrt(vy * vy - 2 * ay * (y0 - yr))) / ay
  const f = [vx + ax * t, vy + ay * t, vz + az * t, ax, ay, az]
  if (!f.every(Number.isFinite)) return { vra: null, hra: null, f: null }
  return { vra: (Math.atan2(f[2], -f[1]) * 180) / Math.PI, hra: (Math.atan2(f[0], -f[1]) * 180) / Math.PI, f: f.map(v => Math.round(v * 1000) / 1000) }
}

const key = (g: number | string, ab: number | string, n: number | string) => `${g}-${ab}-${n}`

export async function getLocation(id: number, isPro: boolean): Promise<LocationData | null> {
  const pool = getGcpSqlPool()
  const log = await getStoredPitches('pitching', id).catch(e => { console.error('[getLocation] stored log failed:', e); return null })
  if (!pool || !log?.raw) return null
  try {
    const [pitchRows, abs, absLeague] = await Promise.all([
      // statcast_pitches has no index on pitcher, so his pitches are found through pitch_tempo (indexed by pitcher, 2023 on)
      // and joined on the pitch key. A season before that falls back to the slow full read.
      pool.query(`SELECT s.game_pk, s.at_bat_number, s.pitch_number, s.sz_top, s.sz_bot, s.outs_when_up, s.home_team, s.away_team, s.inning_topbot, t.catcher_id, extract(epoch FROM t.start_time) AS t
                    FROM pitch_tempo t JOIN statcast_pitches s ON s.game_pk = t.game_pk AND s.at_bat_number = t.at_bat_number AND s.pitch_number = t.pitch_number
                   WHERE t.pitcher_id = $1 AND s.pitcher = $1 AND s.game_year = $2 AND s.game_type = 'R' LIMIT 6000`, [id, log.season])
        .then(r => (r.rows.length ? r : pool.query(`SELECT game_pk, at_bat_number, pitch_number, sz_top, sz_bot, outs_when_up, home_team, away_team, inning_topbot, NULL::int AS catcher_id, NULL::float AS t
                                                      FROM statcast_pitches WHERE pitcher = $1 AND game_year = $2 AND game_type = 'R' LIMIT 6000`, [id, log.season]))),
      // ABS challenges on his pitches (written only by scripts/load_abs_challenges.py); null when the read fails, so it is never shown as zero
      pool.query(`SELECT a.x_mid, a.z_mid, a.sz_top, a.sz_bot, a.edge_in, a.final_strike, a.overturned, a.challenger_role, a.challenger_id, s.pitch_type, s.game_date::date::text AS d, s.balls, s.strikes
                    FROM abs_challenges a JOIN statcast_pitches s ON s.game_pk = a.game_pk AND s.at_bat_number = a.at_bat_number AND s.pitch_number = a.pitch_number AND s.pitcher = a.pitcher_id
                   WHERE a.pitcher_id = $1 AND a.season = $2 AND s.game_type = 'R' ORDER BY s.game_date LIMIT 500`, [id, log.season])
        .catch(e => { console.error('[getLocation] abs_challenges failed:', e.message); return null }),
      pool.query(`SELECT challenger_role AS role, count(*)::int AS n, count(*) FILTER (WHERE overturned)::int AS won FROM abs_challenges WHERE season = $1 AND challenger_role IS NOT NULL GROUP BY 1 LIMIT 5`, [log.season])
        .catch(e => { console.error('[getLocation] abs league failed:', e.message); return null }),
    ])
    const zone = new Map(pitchRows.rows.map(r => [key(r.game_pk, r.at_bat_number, r.pitch_number), [Number(r.sz_top), Number(r.sz_bot)]]))
    const clock = new Map(pitchRows.rows.map(r => [key(r.game_pk, r.at_bat_number, r.pitch_number), {
      c: r.catcher_id as number | null,
      t: r.t == null ? null : Number(r.t),
      outs: r.outs_when_up == null ? null : Number(r.outs_when_up),
      home: (r.home_team as string | null) ?? null,
      away: (r.away_team as string | null) ?? null,
      tb: r.inning_topbot === 'Top' ? 'T' as const : r.inning_topbot === 'Bot' ? 'B' as const : null,
    }]))

    // regular season only: the games statcast_pitches calls regular
    const games = new Set(pitchRows.rows.map(r => Number(r.game_pk)))
    const gameScores = isPro && games.size
      ? await pool
          .query('SELECT game_pk, home_team, away_team, home_score, away_score FROM public.games WHERE game_pk = ANY($1::bigint[]) LIMIT 200', [[...games]])
          .then(r => new Map(r.rows.map(x => [Number(x.game_pk), { away: String(x.away_team ?? ''), home: String(x.home_team ?? ''), awayScore: x.away_score == null ? null : Number(x.away_score), homeScore: x.home_score == null ? null : Number(x.home_score) }])))
          .catch(() => new Map<number, OutingMeta>())
      : new Map<number, OutingMeta>()
    const gamesByDate: Record<string, OutingMeta> = {}
    const ordered = log.raw.pitches.filter(p => p.gamePk != null && games.has(p.gamePk))
      .sort((a, b) => a.gamePk! - b.gamePk! || (a.atBatNumber ?? 0) - (b.atBatNumber ?? 0) || (a.pitchNumber ?? 0) - (b.pitchNumber ?? 0))
    const rows: LocPitch[] = []
    let game = 0, np = 0, bf = 0, ab = -1
    for (const p of ordered) {
      if (p.gamePk !== game) { game = p.gamePk!; np = 0; bf = 0; ab = -1 }
      np++
      if (p.atBatNumber !== ab) { ab = p.atBatNumber ?? -1; bf++ }
      if (!p.pitchType || p.pitchType === 'PO' || p.pitchType === 'UN' || !p.stand || p.balls == null || p.strikes == null) continue
      const k = key(game, p.atBatNumber ?? 0, p.pitchNumber ?? 0)
      const sz = zone.get(k)
      if (!sz || !sz[0] || !sz[1]) continue // no zone on record for this pitch: left out rather than guessed
      const [top, bot] = sz
      const row: LocPitch = {
        d: p.date, t: p.pitchType, s: p.stand, b: p.balls, k: p.strikes, x: p.plateX * 12, v: (p.plateZ - (top + bot) / 2) * 12, h: (top - bot) * 6 + BALL,
        sx: 0, sv: 0, r: p.description ?? '', xw: p.description === 'hit_into_play' ? p.xwoba : null,
      }
      if (isPro) {
        const now = clock.get(k), before = (p.pitchNumber ?? 1) > 1 ? clock.get(key(game, p.atBatNumber ?? 0, p.pitchNumber! - 1)) : undefined
        const ev = p.result && (p.result !== p.description || p.result === 'hit_by_pitch') && p.result !== 'truncated_pa' ? p.result : null
        const gm = gameScores.get(game)
        if (!gamesByDate[p.date] && (gm || (now?.away && now?.home))) {
          gamesByDate[p.date] = gm ?? { away: now?.away ?? '', home: now?.home ?? '', awayScore: null, homeScore: null }
        }
        const tb = now?.tb ?? p.topBot ?? null
        const awayT = gm?.away || now?.away || null
        const homeT = gm?.home || now?.home || null
        const bteam = tb === 'T' ? awayT : tb === 'B' ? homeT : p.opp ?? null
        const pteam = tb === 'T' ? homeT : tb === 'B' ? awayT : null
        const bases = (p.onBase.first ? 1 : 0) + (p.onBase.second ? 2 : 0) + (p.onBase.third ? 4 : 0)
        Object.assign(row, {
          relx: p.releasePosX, relz: p.releasePosZ, ext: p.extension, arm: p.armAngle, spin: p.spinRate, axis: p.spinAxis ?? null, velo: p.velo,
          inn: p.inning, tto: p.tto ?? null, np, bf, pab: p.pitchNumber ?? undefined, c: now?.c ?? null,
          ...released(p),
          gap: now?.t != null && before?.t != null ? Math.round((now.t - before.t) * 10) / 10 : null,
          on: p.onBase.second || p.onBase.third ? 2 : p.onBase.first ? 1 : 0,
          ev,
          bat: p.batterId != null ? log.names[p.batterId] ?? null : null,
          bid: p.batterId ?? null,
          opp: p.opp ?? bteam,
          outs: now?.outs ?? null,
          tb,
          bases,
          bteam,
          pteam,
        } satisfies Partial<LocPitch>)
      }
      rows.push(row)
    }

    // his usual spot: pitch, side and count where there are enough, else pitch and side, else the pitch
    const count = new Map<string, number>()
    for (const p of rows) count.set(p.t, (count.get(p.t) ?? 0) + 1)
    const pitches = rows.filter(p => count.get(p.t)! >= MIN_TYPE)
    const sums = new Map<string, [number, number, number]>()
    const keys = (p: LocPitch) => [`${p.t}|${p.s}|${countGroup(p.b, p.k)}`, `${p.t}|${p.s}`, p.t]
    for (const p of pitches) for (const g of keys(p)) { const a = sums.get(g) ?? [0, 0, 0]; a[0] += p.x; a[1] += p.v; a[2]++; sums.set(g, a) }
    for (const p of pitches) {
      const [fine, side, all] = keys(p).map(g => sums.get(g)!)
      const use = fine[2] >= MIN_SPOT ? fine : side[2] >= MIN_SPOT ? side : all
      p.sx = use[0] / use[2]; p.sv = use[1] / use[2]
    }

    const ids = [...new Set(pitches.map(p => p.c).filter((c): c is number => !!c))]
    const catchers = Object.fromEntries(await Promise.all(ids.map(async c => [c, (await getMlbPerson(c).catch(() => null))?.fullName ?? `Catcher ${c}`])))
    const league = leagueFile as unknown as League
    const who = new Map(await Promise.all([...new Set((abs?.rows ?? []).map(r => Number(r.challenger_id)).filter(Boolean))].map(async c => [c, (await getMlbPerson(c).catch(() => null))?.fullName ?? null] as const)))
    const challenges: Challenge[] | null = abs && abs.rows.filter(r => r.x_mid != null && r.sz_top != null).map(r => ({
      d: r.d, t: r.pitch_type, x: Number(r.x_mid), v: Number(r.z_mid) - (Number(r.sz_top) + Number(r.sz_bot)) / 2, h: (Number(r.sz_top) - Number(r.sz_bot)) / 2 + BALL,
      edge: Number(r.edge_in), strike: r.final_strike, overturned: r.overturned, role: r.challenger_role, who: who.get(Number(r.challenger_id)) ?? null, b: r.balls, k: r.strikes,
    }))
    return {
      season: log.season, through: log.through, throws: log.raw.throws === 'L' ? 'L' : 'R', pitches, names: log.raw.pitchNames, catchers, games: gamesByDate,
      league: league.season === log.season ? league : null, timed: pitches.filter(p => p.gap != null).length, abs: challenges, absLeague: absLeague?.rows ?? [],
    }
  } catch (error) {
    console.error('[getLocation] DB error:', error instanceof Error ? error.message : error)
    return null
  }
}
