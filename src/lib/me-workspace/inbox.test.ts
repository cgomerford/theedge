import { describe, expect, it } from 'vitest'
import { buildPacket, reliability, severityOf } from './evidence'
import { buildInbox, inTab, type ShapeIn } from './inbox'

const pair = (game: number, season: number, flagged = true) => ({ game, season, delta: Number((game - season).toFixed(1)), flagged })
const shape = (o: Partial<ShapeIn> = {}): ShapeIn => ({
  pitcherId: 7,
  name: 'Tate Kuehner',
  gameDate: '2026-09-17',
  pitches: 92,
  href: '/p/7',
  rows: [{ pitchType: 'FF', name: 'Four-seam', nGame: 40, nSeason: 900, thin: false, velo: pair(93.4, 95), ivb: pair(14.1, 16.2), hb: pair(8, 8.3, false), slot: pair(44, 47) }],
  ...o,
})

describe('evidence maths', () => {
  it('R(n) = n/(n+M)', () => {
    expect(reliability(65, 100)).toBeCloseTo(0.394, 3)
    expect(reliability(0, 50)).toBe(0)
  })
  it('severity bands', () => {
    expect(severityOf(0.5)).toBe('critical')
    expect(severityOf(0.3)).toBe('analytical')
    expect(severityOf(0.1)).toBe('routine')
  })
  it('regressed estimate shrinks toward the prior', () => {
    const p = buildPacket({ id: 'x', metric: 'velo', observed: 93, prior: 95, priorLabel: 's', n: 15, timestamp: '2026-09-17', source: 't' })
    expect(p.R).toBe(0.5)
    expect(p.thetaHat).toBe(94)
    expect(p.rawDelta).toBe(-2)
    expect(p.regressedDelta).toBe(-1)
    expect(p.direction).toBe('down')
    expect(p.stats).toEqual({ z: null, d2: null, tvd: null })
  })
})

describe('buildInbox', () => {
  const base = { mode: 'in_season' as const, today: '2026-09-20', alerts: [], flags: [], wire: [] }

  it('co-occurring flags from one outing become one incident with directional readout', () => {
    const { items } = buildInbox({ ...base, shapes: [shape()] })
    expect(items).toHaveLength(1)
    const s = items[0]
    if (s.kind !== 'signal') throw new Error('expected signal')
    expect(s.incident).toBe(true)
    expect(s.packets.map(p => p.metric.key)).toEqual(['velo', 'ivb', 'slot'])
    expect(s.readout).toBe('Four-seam: −1.6 mph · −2.1" IVB · −3° arm angle')
    expect(s.takeaway).toMatch(/1\.6 mph slower, 2\.1" less rise/)
  })

  it('a same-day speed_drop rule joins the incident instead of its own card', () => {
    const alert = { id: 'al1', playerId: 7, who: 'Tate Kuehner', signal: 'speed_drop', title: 't', detail: 'd', date: '2026-09-17', href: '/h', pitchType: 'FF', baseline: 95, recent: 93.4, nRecent: 40 }
    const { items } = buildInbox({ ...base, shapes: [shape()], alerts: [alert] })
    expect(items).toHaveLength(1)
    expect(items[0].kind === 'signal' && items[0].fromRule).toBe(true)
  })

  it('form swings on results stats are hidden and counted (process gate)', () => {
    const r = buildInbox({ ...base, shapes: [], flags: [{ id: 'sig-1', playerId: 1, player: 'A', title: 'cooling', detail: '', date: '2026-09-18', href: null }] })
    expect(r.items).toEqual([])
    expect(r.hiddenFormSwings).toBe(1)
  })

  it('contact gap needs 75 PA, and gets the descriptive badge', () => {
    const f = (n: number) => ({ id: 'luck-2', playerId: 2, player: 'B', title: 't', detail: '', date: null, href: null, evidence: { metric: 'woba_gap' as const, observed: -0.04, prior: 0, n } })
    expect(buildInbox({ ...base, shapes: [], flags: [f(60)] }).items).toEqual([])
    const s = buildInbox({ ...base, shapes: [], flags: [f(300)] }).items[0]
    expect(s.kind === 'signal' && s.badge).toBe('Results trail contact')
  })

  it('offseason: signals older than 21 days are stale and land in Archived', () => {
    const { items } = buildInbox({ ...base, mode: 'offseason_lockout', today: '2026-12-08', shapes: [shape()] })
    const st = { seen: new Set<string>(), archived: new Set<string>() }
    expect(items[0].stale).toBe(true)
    expect(inTab(items[0], 'unread', st)).toBe(false)
    expect(inTab(items[0], 'archived', st)).toBe(true)
  })

  it('thin pitch types never produce packets', () => {
    const s = shape()
    s.rows[0].thin = true
    expect(buildInbox({ ...base, shapes: [s] }).items).toEqual([])
  })
})
