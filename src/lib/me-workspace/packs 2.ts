// src/lib/me-workspace/packs.ts
//
// Tier 1 of the rule builder: one-click starter packs. Each pack is a set of ordinary watch rules
// (src/lib/watch-catalog.ts), saved through the existing /api/me/watch-rules endpoint, so the nightly
// job needs no change for them. Names follow the copy rules (no "buy low": CLAUDE.md, copy-lint).

import type { WatchRuleInput } from '../watch-catalog'

export type StarterPack = { id: string; title: string; blurb: string; rules: WatchRuleInput[] }

export const STARTER_PACKS: StarterPack[] = [
  {
    id: 'arm_fatigue',
    title: 'Arm Fatigue Watch',
    blurb: 'Fastball speed, shape and command for every pitcher you follow, after each outing.',
    rules: [
      { scope: 'any_follow', signal: 'speed_drop', pitchType: null, param: 1.5, delivery: 'bell_email' },
      { scope: 'any_follow', signal: 'shape_drift', pitchType: null, param: null, delivery: 'bell' },
      { scope: 'any_follow', signal: 'location', pitchType: null, param: null, delivery: 'bell' },
    ],
  },
  {
    id: 'breakout_bat',
    title: 'Breakout Bat',
    blurb: 'Hard-hit and barrel rate, and where the ball goes, for every hitter you follow.',
    rules: [
      { scope: 'any_follow', signal: 'contact_change', pitchType: null, param: null, delivery: 'bell' },
      { scope: 'any_follow', signal: 'spray_shift', pitchType: null, param: null, delivery: 'bell' },
    ],
  },
  {
    id: 'unlucky_contact',
    title: 'Unlucky Contact Watch',
    blurb: 'Hitters whose contact quality moves while their results lag behind it.',
    rules: [{ scope: 'any_follow', signal: 'contact_change', pitchType: null, param: null, delivery: 'bell' }],
  },
  {
    id: 'callup_radar',
    title: 'MiLB Call-Up Radar',
    blurb: 'Prospects you follow: promotions, first Statcast outing, and pitches that grade against MLB.',
    rules: [
      { scope: 'prospects', signal: 'roster_move', pitchType: null, param: null, delivery: 'bell_email' },
      { scope: 'prospects', signal: 'first_tracked', pitchType: null, param: null, delivery: 'bell' },
      { scope: 'prospects', signal: 'shape_grade', pitchType: null, param: 75, delivery: 'bell' },
    ],
  },
]
