// src/lib/me-workspace/inbox-fixtures.ts
//
// PREVIEW DATA ONLY (same rules as ./fixtures.ts): fictional players, labelled "Preview data" on screen,
// loaded only when previewAllowed and ?preview=<mode>. Built through the real buildInbox() so the
// fixtures exercise the same grouping, process gate and stale policy as live data.
// The Pro-dense z / D² / TVD values are filled in here only, to show the layout; live cards show "—"
// until those statistics are computed (Section 3).

import { buildInbox, type InboxBuild, type ShapeIn } from './inbox'
import type { SeasonalMode } from './types'

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const pair = (game: number, season: number, flagged: boolean) => ({ game, season, delta: Number((game - season).toFixed(1)), flagged })

export const FIXTURE_PLAYERS = [
  { id: 900001, name: 'R. Alcantar', isPitcher: true },
  { id: 900002, name: 'T. Varga', isPitcher: true },
  { id: 900003, name: 'D. Okafor', isPitcher: false },
  { id: 900004, name: 'M. Brandt', isPitcher: false },
]

export function buildInboxFixtures(mode: SeasonalMode, today: string): InboxBuild {
  // In the offseason preview the outings are from late September, so the stale policy is visible.
  const recent = mode === 'offseason_lockout' ? '2026-09-24' : addDays(today, -1)
  const older = mode === 'offseason_lockout' ? '2026-09-12' : addDays(today, -4)
  const shapes: ShapeIn[] = [
    {
      pitcherId: 900001,
      name: 'R. Alcantar',
      gameDate: recent,
      pitches: 94,
      href: null,
      rows: [
        { pitchType: 'FF', name: 'Four-seam', nGame: 41, nSeason: 1180, thin: false, velo: pair(93.6, 95.2, true), ivb: pair(14.3, 16.4, true), hb: pair(7.9, 8.2, false), slot: pair(43, 46, true) },
        { pitchType: 'SL', name: 'Slider', nGame: 22, nSeason: 610, thin: false, velo: pair(85.1, 85.4, false), ivb: pair(1.2, 0.9, false), hb: pair(-4.1, -4.4, false), slot: pair(43, 46, true) },
      ],
    },
    {
      pitcherId: 900002,
      name: 'T. Varga',
      gameDate: older,
      pitches: 78,
      href: null,
      rows: [{ pitchType: 'CH', name: 'Changeup', nGame: 18, nSeason: 420, thin: false, velo: pair(86, 86.3, false), ivb: pair(6.1, 7.8, true), hb: pair(15.9, 14.2, true), slot: pair(51, 51, false) }],
    },
  ]
  const build = buildInbox({
    mode,
    today,
    shapes,
    alerts: [
      { id: 'fx-alert-1', playerId: 900001, who: 'R. Alcantar', signal: 'speed_drop', title: 'R. Alcantar: fastball speed down', detail: 'Watch rule', date: recent, href: '#', pitchType: 'FF', baseline: 95.2, recent: 93.6, nRecent: 41 },
      { id: 'fx-alert-2', playerId: 900004, who: 'M. Brandt', signal: 'roster_move', title: 'M. Brandt: placed on the 10-day injured list', detail: 'Watch rule · MLB transactions', date: addDays(today, -2), href: '#', pitchType: null, baseline: null, recent: null, nRecent: null },
    ],
    flags: [
      { id: 'luck-900003', playerId: 900003, player: 'D. Okafor', title: 'D. Okafor: results behind contact quality', detail: '', date: null, href: null, evidence: { metric: 'woba_gap', observed: -0.046, prior: 0, n: 312 } },
      { id: 'sig-900004', playerId: 900004, player: 'M. Brandt', title: 'M. Brandt is cooling off: OPS .612', detail: '', date: addDays(today, -3), href: null },
    ],
    wire: [
      { id: 'fx-w1', who: 'Club A', kind: 'team', text: 'Selected the contract of a minor league pitcher', date: addDays(today, -1), href: null, tag: 'Transaction' },
      { id: 'fx-w2', who: 'Club A', kind: 'team', text: 'Won 6–3 vs Club B', date: addDays(today, -1), href: null, tag: 'Result' },
    ],
  })
  // Layout-only Pro statistics (live packets leave these null).
  let k = 0
  for (const it of build.items) {
    if (it.kind !== 'signal') continue
    for (const p of it.packets) {
      k++
      p.stats = { z: Number((p.rawDelta / (p.metric.key === 'velo' ? 0.9 : 1.6)).toFixed(2)), d2: Number((4.1 + k * 0.7).toFixed(2)), tvd: Number((0.08 + k * 0.03).toFixed(2)) }
    }
  }
  return build
}

export function buildRuleFixtures() {
  const base = { active: true, delivery: 'bell' as const, firedLast30: 0, pitchType: null as string | null, param: null as number | null }
  return [
    { ...base, id: 'fx-r1', scope: 'any_follow' as const, playerId: null, playerName: null, signal: 'shape_drift' as const, firedLast30: 4 },
    { ...base, id: 'fx-r2', scope: 'player' as const, playerId: 900002, playerName: 'T. Varga', signal: 'shape_drift' as const, firedLast30: 1 },
    { ...base, id: 'fx-r3', scope: 'any_follow' as const, playerId: null, playerName: null, signal: 'speed_drop' as const, param: 1.5, delivery: 'bell_email' as const, firedLast30: 2 },
    { ...base, id: 'fx-r4', scope: 'player' as const, playerId: 900001, playerName: 'R. Alcantar', signal: 'speed_drop' as const, param: 1, firedLast30: 2 },
    { ...base, id: 'fx-r5', scope: 'everyone' as const, playerId: null, playerName: null, signal: 'roster_move' as const },
  ]
}
