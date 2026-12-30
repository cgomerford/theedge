// src/lib/called-shot/store.ts
//
// The ONLY writer of called_shot_players and called_shot_runs (Cloud SQL, scripts/sql/2026-12-24_called_shot.sql).
// A round is stored call by call: the server scores each call before it says what was really thrown, so a score can't be typed in or changed afterwards.
// Everything returns null / [] when the database can't be reached. The game then still plays, and says the score isn't being kept.

import 'server-only'
import { getGcpSqlPool, noteGcpSqlFailure } from '@/lib/gcp-sql'
import { log } from '@/lib/log'
import { PERFECT, TEN, badgeOf, groupsOf, type Badge, type Call, type Entry } from './rules'
import { scoreCall, tenOf } from './daily'
import { entry } from './rules'
import { LAUNCH, dayOf, mondayOf, seasonOf, shift } from './day'

/** Rows made by a local dev server are marked, and only a local dev server shows them */
const TEST = process.env.NODE_ENV !== 'production'
type Kept = { t: string; x: number; z: number; pts: number; data: number; pc?: boolean }
export type Run = { id: string; day: string; subscriber: string | null; calls: Kept[]; done: boolean; points: number; dataPoints: number; badge: Badge | null }
type Row = Record<string, unknown>

/** null = the database could not answer (already logged). An empty list is a real answer. */
async function ask(fn: string, sql: string, args: unknown[]): Promise<Row[] | null> {
  const pool = getGcpSqlPool()
  if (!pool) { log.error(fn, 'Cloud SQL is not available'); return null }
  try { return (await pool.query(sql, args)).rows as Row[] } catch (e) { noteGcpSqlFailure(e); log.error(fn, 'DB error', e); return null }
}
const COLS = `id, to_char(day,'YYYY-MM-DD') as day, subscriber_id, calls, finished_at, points, data_points, badge`
const toRun = (r: Row): Run => ({ id: String(r.id), day: String(r.day), subscriber: (r.subscriber_id as string | null) ?? null, calls: r.calls as Kept[], done: !!r.finished_at, points: Number(r.points), dataPoints: Number(r.data_points), badge: (r.badge as Badge | null) ?? null })

/** This player's round for the day. A signed-in player's own round comes first; otherwise the one this browser began, which becomes theirs when they sign in. */
export async function findRun(day: string, cookieId: string | null, subscriber: string | null): Promise<{ ok: boolean; run: Run | null }> {
  if (subscriber) {
    const mine = await ask('findRun', `select ${COLS} from called_shot_runs where subscriber_id=$1 and day=$2 and test=$3 limit 1`, [subscriber, day, TEST])
    if (!mine) return { ok: false, run: null }
    if (mine[0]) return { ok: true, run: toRun(mine[0]) }
    if (!cookieId) return { ok: true, run: null }
    const taken = await ask('claimRun', `update called_shot_runs r set subscriber_id=$1 where id=$2 and day=$3 and test=$4 and subscriber_id is null
      and not exists (select 1 from called_shot_runs o where o.subscriber_id=$1 and o.day=$3 and o.test=$4) returning ${COLS}`, [subscriber, cookieId, day, TEST])
    if (taken?.[0]) forget()
    return { ok: !!taken, run: taken?.[0] ? toRun(taken[0]) : null }
  }
  if (!cookieId) return { ok: true, run: null }
  const own = await ask('findRun', `select ${COLS} from called_shot_runs where id=$1 and day=$2 and test=$3 limit 1`, [cookieId, day, TEST])
  return { ok: !!own, run: own?.[0] ? toRun(own[0]) : null }
}

/** Whether PitchCom helped with any pitch of a round, which decides the board it is ranked on */
export const helped = (run: Run | null) => !!run?.calls.some(c => c.pc)
/** The stored calls as the game shows them */
export function entriesOf(run: Run): Entry[] { const ten = tenOf(run.day); return run.calls.map((c, i) => ({ ...entry(ten.game, ten.q[i], i, { t: c.t, x: c.x, z: c.z }), ...(c.pc ? { pc: true } : {}) })) }

/** Score call number i and store it. pc = PitchCom had helped with this pitch. It never changes the points; it puts the round on the PitchCom boards. The first answer stands: sending the same pitch again returns what was stored. null = could not be stored. */
export async function addCall(day: string, i: number, call: Call, run: Run | null, newId: string, subscriber: string | null, pc = false): Promise<{ entry: Entry; done: boolean } | 'order' | null> {
  const have = run?.calls.length ?? 0
  if (run && i < have) return { entry: entriesOf(run)[i], done: run.done }
  if (i !== have || i >= TEN) return 'order'
  const e: Entry = { ...scoreCall(day, i, call), ...(pc ? { pc: true } : {}) }, kept: Kept = { ...call, pts: e.pts, data: e.data.pts, ...(pc ? { pc: true } : {}) }, last = i === TEN - 1
  const all = run ? [...entriesOf(run), e] : [e], perfect = Number(e.pts >= PERFECT), right = Number(e.right)
  const rows = run
    ? await ask('addCall', `update called_shot_runs set calls=calls||$2::jsonb, points=points+$3, data_points=data_points+$4, right_calls=right_calls+$5, perfect=perfect+$6,
        finished_at=case when $7 then now() end, badge=$8 where id=$1 and jsonb_array_length(calls)=$9 and finished_at is null returning ${COLS}`,
      [run.id, JSON.stringify([kept]), e.pts, e.data.pts, right, perfect, last, last ? badgeOf(all) : null, i])
    : await ask('beginRun', `insert into called_shot_runs (id, day, subscriber_id, test, calls, points, data_points, right_calls, perfect) values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9) on conflict do nothing returning ${COLS}`,
      [newId, day, subscriber, TEST, JSON.stringify([kept]), e.pts, e.data.pts, right, perfect])
  if (!rows) return null
  if (rows[0]) { if (last) forget(); return { entry: e, done: last } }
  // Two taps, or two tabs, at once: whichever was stored first is the answer
  const again = await findRun(day, run?.id ?? newId, subscriber)
  return again.run && again.run.calls.length > i ? { entry: entriesOf(again.run)[i], done: again.run.done } : null
}

/* ---------- names ---------- */
export async function nameOf(subscriber: string): Promise<string | null> {
  const r = await ask('nameOf', 'select name from called_shot_players where subscriber_id=$1 and test=$2 limit 1', [subscriber, TEST])
  return (r?.[0]?.name as string) ?? null
}
export async function setName(subscriber: string, name: string, key: string): Promise<'ok' | 'taken' | null> {
  const pool = getGcpSqlPool(); if (!pool) { log.error('setName', 'Cloud SQL is not available'); return null }
  try {
    await pool.query(`insert into called_shot_players (subscriber_id, test, name, name_key) values ($1,$2,$3,$4)
      on conflict (subscriber_id, test) do update set name=excluded.name, name_key=excluded.name_key, updated_at=now()`, [subscriber, TEST, name, key])
    forget(); return 'ok'
  } catch (e) {
    if ((e as { code?: string }).code === '23505') return 'taken'
    noteGcpSqlFailure(e); log.error('setName', 'DB error', e); return null
  }
}

/* ---------- the player's own days ---------- */
export type DayDone = { day: string; p: number[][]; data: number; badge: Badge | null; pc: boolean }
export type Mine = { days: DayDone[]; streak: number }
/** Finished rounds, newest first, with the run of days in a row that is still alive (today not played yet does not break it) */
export async function myDays(subscriber: string, today = dayOf()): Promise<Mine | null> {
  const r = await ask('myDays', `select ${COLS} from called_shot_runs where subscriber_id=$1 and test=$2 and finished_at is not null and day>=$3 order by day desc limit 400`, [subscriber, TEST, LAUNCH])
  if (!r) return null
  const runs = r.map(toRun), had = new Set(runs.map(x => x.day)); let streak = 0, d = had.has(today) ? today : shift(today, -1)
  while (had.has(d)) { streak++; d = shift(d, -1) }
  return { days: runs.slice(0, 60).map(x => ({ day: x.day, p: groupsOf(entriesOf(x)), data: x.dataPoints, badge: x.badge, pc: helped(x) })), streak }
}

/* ---------- the boards ---------- */
export type BoardKey = 'today' | 'week' | 'average' | 'streak' | 'perfect'
export type BoardRow = { rank: number; name: string; score: number; days: number; you: boolean }
/** pc: the boards for rounds played with PitchCom, which are ranked apart. Streaks count every round, so there is one streak board. */
export type Board = { key: BoardKey; pc: boolean; rows: BoardRow[]; players: number; me: BoardRow | null; from: string; to: string }
/** Days a player needs before their season average is ranked */
export const MIN_DAYS = 5
const SHOW = 50, KEEP = 20_000
type Raw = { sub: string; rank: number; name: string; score: number; days: number }
const g = globalThis as typeof globalThis & { __calledShotBoards?: Map<string, { until: number; rows: Raw[] }> }
const boards = (g.__calledShotBoards ??= new Map())
/** A new score or name shows at once on this server, and within 20 seconds on any other */
function forget() { boards.clear() }

// One row per player who has chosen a name, ranked. Ties share a rank; whoever got there first is listed first.
const RANKED = (score: string, having = '') => `with s as (
    select r.subscriber_id as sub, p.name, ${score} as score, count(*)::int as days, max(r.finished_at) as at
    from called_shot_runs r join called_shot_players p on p.subscriber_id=r.subscriber_id and p.test=r.test
    where r.finished_at is not null and r.test=$1 and r.day between $2 and $3 and not p.hidden and (r.calls @> '[{"pc":true}]'::jsonb) = $4::boolean
    group by r.subscriber_id, p.name ${having})
  select sub, name, score, days, rank() over (order by score desc)::int as rank from s where score > 0 order by score desc, at, name limit 5000`
const SQL: Record<BoardKey, string> = {
  today: RANKED('sum(r.points)::int'), week: RANKED('sum(r.points)::int'),
  average: RANKED('round(avg(r.points))::int', `having count(*) >= ${MIN_DAYS}`), perfect: RANKED('sum(r.perfect)::int'),
  // days in a row: a day minus its position is the same number all through a run of days
  streak: `with d as (select r.subscriber_id as sub, p.name, r.day, r.finished_at, r.day - (row_number() over (partition by r.subscriber_id order by r.day))::int as run
      from called_shot_runs r join called_shot_players p on p.subscriber_id=r.subscriber_id and p.test=r.test
      where r.finished_at is not null and r.test=$1 and r.day between $2 and $3 and not p.hidden),
    n as (select sub, name, count(*)::int as len, max(finished_at) as at from d group by sub, name, run),
    s as (select distinct on (sub) sub, name, len as score, len as days, at from n order by sub, len desc, at)
    select sub, name, score, days, rank() over (order by score desc)::int as rank from s where score > 1 order by score desc, at, name limit 5000`,
}
export function spanOf(key: BoardKey, today = dayOf()): { from: string; to: string } {
  if (key === 'today') return { from: today, to: today }
  if (key === 'week') { const m = mondayOf(today); return { from: m < LAUNCH ? LAUNCH : m, to: shift(m, 6) } }
  const s = seasonOf(today); return { from: s.from, to: s.to }
}
export async function boardOf(key: BoardKey, viewer: string | null, help = false, today = dayOf()): Promise<Board | null> {
  const { from, to } = spanOf(key, today), pc = help && key !== 'streak', id = key + from + (pc ? 'pc' : ''); let kept = boards.get(id)
  if (!kept || kept.until < Date.now()) {
    const r = await ask('boardOf', SQL[key], key === 'streak' ? [TEST, from, to] : [TEST, from, to, pc]); if (!r) return null
    kept = { until: Date.now() + KEEP, rows: r.map(x => ({ sub: String(x.sub), rank: Number(x.rank), name: String(x.name), score: Number(x.score), days: Number(x.days) })) }
    if (boards.size > 40) boards.clear(); boards.set(id, kept)
  }
  // ids stay on the server: a row only says whether it is the person looking
  const show = (x: Raw): BoardRow => ({ rank: x.rank, name: x.name, score: x.score, days: x.days, you: x.sub === viewer })
  const me = viewer ? kept.rows.find((x: Raw) => x.sub === viewer) : undefined
  return { key, pc, rows: kept.rows.slice(0, SHOW).map(show), players: kept.rows.length, me: me ? show(me) : null, from, to }
}
