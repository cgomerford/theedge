import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import raw from './games.json'
import { checkName } from './name'
import { dayOf, isDay, mondayOf, nextTenAt, seasonOf, shift } from './day'
import { HOLDS, gameOf, hintFor, openAfter, openerOf, proPack, scoreCall, shown, tenOf } from './daily'
import { TEN, badgeOf, countMix, groupsOf, hintOf, judge, lookOf, seenPitch, type Game, levelOf, ringPts, type Entry } from './rules'
import { LESSONS } from './copy'
import { batReveal, batShown, batTen, deckOf, openerOf as batOpener } from './bat-daily'
import { batScore, levelOfAtBat, type Level } from './batting'

const DAYS = Array.from({ length: 200 }, (_, i) => shift('2026-12-24', i))
const p = { t: 'FF', x: 0, z: 2.5, top: 3.4, bot: 1.6, v: 95, d: 'ball', b: 0, k: 0 }

describe('scoring', () => {
  it('gives 50 for the pitch and 50 for the spot', () => {
    expect(judge({ t: 'FF', x: 0, z: 2.5 }, p).pts).toBe(100)
    expect(judge({ t: 'SI', x: 0, z: 2.5 }, p)).toMatchObject({ pp: 20, sp: 50, pts: 70, near: true, right: false })
    expect(judge({ t: 'CU', x: 0, z: 2.5 + 7 / 12 }, p)).toMatchObject({ pp: 0, sp: 30 })
    expect(judge({ t: 'CU', x: 2, z: 5 }, p).pts).toBe(0)
  })
  it('pays each ring as the guide says', () => expect([0, 3, 4, 6, 9, 12, 18, 19].map(ringPts)).toEqual([50, 50, 40, 40, 30, 20, 10, 0]))
  it('names the levels', () => expect([1000, 700, 699, 550, 400, 250, 0].map(levelOf)).toEqual(['Mastermind', 'Mastermind', 'Field general', 'Field general', 'Everyday catcher', 'Backup catcher', 'Bullpen catcher']))
  it('groups points by hitter', () => expect(groupsOf([{ who: 0, ab: 0, pts: 10 }, { who: 0, ab: 0, pts: 20 }, { who: 1, ab: 0, pts: 99 }, { who: 0, ab: 1, pts: 30 }] as Entry[])).toEqual([[10, 20], [30]]))
})

describe('the daily ten', () => {
  it('has ten real pitches every day, each scored without a gap', () => {
    for (const d of DAYS) {
      const t = tenOf(d); expect(t.q).toHaveLength(TEN)
      const log = t.q.map((_, i) => scoreCall(d, i, { t: t.game.types[0], x: 0, z: 2.5 })); expect(log.every(e => e.pts >= 0 && e.pts <= 100 && e.pts % 10 === 0 && e.data.pts >= 0)).toBe(true); expect(badgeOf(log)).toBeTruthy()
    }
  })
  it('never has the same pitcher two days running, and uses every one before any comes back', () => {
    const g = DAYS.map(gameOf); g.forEach((x, i) => i && expect(x).not.toBe(g[i - 1])); expect(new Set(Array.from({ length: 200 }, (_, i) => gameOf(shift('2026-12-24', i)))).size).toBe(HOLDS.games)
  })
  it('sends no answer ahead of the call for it, for every day and every point in the round', () => {
    for (const d of DAYS.slice(0, 40)) {
      const t = tenOf(d)
      for (let made = 0; made <= TEN; made++) {
        const s = shown(d, made), g = s.games[0], open = openAfter(t, made)
        t.q.forEach(([a, j], i) => {
          const r = g.abs[a].p[j]
          if (i < made) expect(r![0]).toBe(t.game.abs[a].p[j]![0])
          else { expect(r === null || (r[0] === null && r[1] === null && r[2] === null && r[5] === null && r[6] === null)).toBe(true); expect(g.abs[a].ev).toBe('') }
        })
        expect(open.every((n, a) => n <= t.game.abs[a].p.length)).toBe(true)
      }
      expect(proPack(d).games.some(g => g.pk === t.game.pk)).toBe(false)
      expect(shown(d, 0).games[1].pk).not.toBe(t.game.pk)
    }
  })
  it('sends only the players who come up', () => { const s = shown('2026-12-24', 0); expect(JSON.stringify(s).length).toBeLessThan(40_000); expect(Object.keys(s.names).length).toBeLessThan(Object.keys((raw as unknown as { names: object }).names).length) })
})

describe('PitchCom', () => {
  const games = (raw as unknown as { games: Game[] }).games
  it('always has the real pitch as one of its two, and his most common one first', () => {
    for (const g of games) for (const a of g.abs) for (const r of a.p) {
      const s = seenPitch(r!), h = hintOf(g, a.s, s); expect(h.two).toHaveLength(2); expect(h.two[0][0]).not.toBe(h.two[1][0])
      expect(h.two.map(x => x[0])).toContain(s.t); expect(h.two[0][0]).toBe(countMix(g, a.s, s.b, s.k).list[0][0])
    }
  })
  it('does not give the answer away: the first is right about as often as it says, whichever second pitch is named', () => {
    const by: Record<string, [number, number, number]> = {}
    for (const g of games) for (const a of g.abs) for (const r of a.p) {
      const s = seenPitch(r!), h = hintOf(g, a.s, s), rank = countMix(g, a.s, s.b, s.k).list.findIndex(x => x[0] === h.two[1][0]), f = (by[rank] ??= [0, 0, 0])
      f[0]++; f[1] += Number(h.two[0][0] === s.t); f[2] += h.two[0][1] / 100
    }
    for (const [n, right, said] of Object.values(by)) if (n >= 60) expect(Math.abs(right - said) / n).toBeLessThan(.1)
  })
  it('points to the part of the zone the pitch crossed, from the hitter’s side', () => {
    const at = (x: number, z: number, s = 'R') => lookOf(s, { x, z, top: 3.5, bot: 1.5 })
    expect([at(0, 2.5), at(0, 3.6), at(.3, 1), at(-.8, 2.5), at(.8, 2.5), at(-.8, 2.5, 'L')]).toEqual(['middle', 'high', 'low', 'inside', 'outside', 'outside'])
  })
  it('gives the same help every time it is asked', () => { for (const d of DAYS.slice(0, 20)) for (let i = 0; i < TEN; i++) expect(hintFor(d, i)).toEqual(hintFor(d, i)) })
})

describe('the clock', () => {
  it('turns over at midnight in New York, winter and summer', () => {
    expect(dayOf(new Date('2026-12-25T04:59:00Z'))).toBe('2026-12-24'); expect(dayOf(new Date('2026-12-25T05:00:00Z'))).toBe('2026-12-25'); expect(dayOf(new Date('2027-07-01T03:59:00Z'))).toBe('2027-06-30')
    expect(nextTenAt(new Date('2026-12-24T23:00:00Z')).toISOString()).toBe('2026-12-25T05:00:00.000Z'); expect(nextTenAt(new Date('2027-07-01T12:00:00Z')).toISOString()).toBe('2027-07-02T04:00:00.000Z')
    expect(nextTenAt(new Date('2027-03-14T05:30:00Z')).toISOString()).toBe('2027-03-15T04:00:00.000Z') // the night the clocks go forward
  })
  it('knows Mondays, seasons and real dates', () => {
    expect(mondayOf('2026-12-24')).toBe('2026-12-21'); expect(mondayOf('2026-12-27')).toBe('2026-12-21'); expect(mondayOf('2026-12-28')).toBe('2026-12-28')
    expect(seasonOf('2026-12-24')).toEqual({ name: '2027', from: '2026-12-24', to: '2027-12-31' }); expect(seasonOf('2028-02-01').from).toBe('2028-01-01')
    expect(isDay('2026-02-30')).toBe(false); expect(isDay('2026-12-24')).toBe(true); expect(isDay(20261224)).toBe(false)
  })
})

describe('names', () => {
  it('lets ordinary names through', () => { for (const n of ['Test Kid', 'Mark', 'Kirk 22', 'Nightowl', 'Swank', 'Dickens', 'Cassie', 'Pakistan XI', 'José', 'O’Neil', 'Bob', 'Sussex', 'Hannah', 'Titan', 'Analise']) expect(checkName(n), n).toMatchObject({ ok: true }) })
  it('refuses rude, reserved and broken ones', () => { for (const n of ['x', 'The Data', 'f u c k', 'sh1thead', 'SHIIIT', 'n1gger', 'dick', 'a tit', '<b>hi</b>', 'a@b.co', 'admin', 'x9Lab', '....', 'seventeen letters!']) expect(checkName(n), n).toMatchObject({ ok: false }) })
  it('treats look-alikes as one name', () => { const k = (n: string) => { const c = checkName(n); return c.ok && c.key }; expect(k('Big Al')).toBe(k('big-al')); expect(k('José')).toBe(k('jose')) })
})

describe('the packed game', () => {
  it('is up to date with its sources (run: node games/called-shot/build.mjs)', async () => {
    const { files } = await import(/* @vite-ignore */ '../../../games/called-shot/build.mjs') as { files: () => { made: Record<string, Buffer>; list: string } }
    const { made, list } = files(); expect(readFileSync('src/lib/called-shot/assets.json', 'utf8')).toBe(list); expect(readdirSync('public/called-shot/assets').filter(f => /\.\w{10}\.\w+$/.test(f)).sort()).toEqual(Object.keys(made).sort())
  })
  it('teaches the same ten lessons as the guide', () => { const src = readFileSync('games/called-shot/src/learn.js', 'utf8'); for (const [h, t] of LESSONS) { expect(src).toContain(`'${h}'`); expect(src).toContain(t) } })
})

it('opens every day on a first pitch with his own pitches to choose from', () => {
  for (const d of DAYS) { const o = openerOf(d), t = tenOf(d); expect(t.q[0][1]).toBe(0); expect(o.shares.map(s => s[0]).sort()).toEqual([...t.game.types].sort()); expect(o.shares.every(s => s[1] >= 0 && s[1] <= 100)).toBe(true) }
})

describe('batting (parked, kept working)', () => {
  const LV: Level[] = ['easy', 'medium', 'hard'], ff = { ...p, d: 'foul' }
  it('scores the guess and the swing', () => {
    expect(batScore(ff, 'fastballs', 0, 'hard')).toMatchObject({ right: true, z: true, pts: 100 })
    expect(batScore(ff, 'breaking balls', 0, 'hard').pts).toBe(50)
    expect(batScore(ff, 'fastballs', null, 'hard').pts).toBe(50) // watched a strike
    expect(batScore({ ...ff, x: 2 }, 'breaking balls', null, 'hard').pts).toBe(50) // good eye
    expect(batScore({ ...ff, x: 2 }, 'fastballs', 0, 'hard').pts).toBe(50) // chased
    expect(batScore(ff, 'fastballs', 60, 'hard').eye).toBe(40)
    expect(batScore(ff, 'fastballs', 100, 'hard').eye).toBe(25)
    expect(batScore(ff, 'fastballs', 400, 'hard').eye).toBe(10)
    expect(batScore({ ...ff, x: 0, d: 'ball' }, 'fastballs', null, 'easy').eye).toBe(50) // the umpire's real call stands
  })
  it('deals ten pitches of the right level every day, never from the game being called', () => {
    for (const l of LV) for (const d of DAYS.slice(2)) {
      const t = batTen(d, l); expect(t.q).toHaveLength(TEN); expect(deckOf(d, l).every(r => r[0] !== gameOf(d))).toBe(true)
      expect(t.games.every(g => levelOfAtBat(g, g.abs[0]) === l && ![453562, 621074, 643327].includes(g.abs[0].id))).toBe(true); expect(new Set(deckOf(d, l).map(String)).size).toBe(t.games.length)
      const o = batOpener(d, l); expect(o.shares.length).toBeGreaterThan(1); expect(o.shares.every(s => s[1] >= 0 && s[1] <= 100)).toBe(true)
    }
  })
  it('uses up each level before an at-bat comes back', () => {
    for (const [l, days] of [['easy', 18], ['medium', 30], ['hard', 14]] as const) { const all = DAYS.slice(2, 2 + days).flatMap(d => deckOf(d, l).map(String)); expect(new Set(all).size).toBe(all.length) }
  })
  it('says nothing about a pitch before it is guessed', () => {
    for (const l of LV) for (const d of DAYS.slice(2, 40)) {
      expect(batShown(d, l).games.every(g => g.abs[0].ev === '' && g.abs[0].p.every((r, j) => (j ? r === null : r![0] === null && r![1] === null && r![5] === null && r![6] === null)))).toBe(true)
      const { q } = batTen(d, l); for (let i = 0; i < TEN; i++) { const r = batReveal(d, l, i); expect(r.ab.p.filter(x => x && x[0]).length).toBe(q[i][1] + 1); expect(r.ab.ev === '').toBe(q[i][1] + 1 < r.ab.p.length) }
    }
  })
})
