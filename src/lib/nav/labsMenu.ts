// src/lib/nav/labsMenu.ts
//
// ONE source of truth for the header's "Labs" menu. To add, reorder or retire a lab,
// edit this array — LabsMenu.tsx renders whatever is here and has no per-item JSX.
//
//   status: 'live' → built;  'new' → just shipped;  'soon' → stub page ("coming soon").
//   badge:  optional text override for the pill (e.g. 'Phase 3'); otherwise derived from status.
//   tabs:   optional secondary line (tab names). Keep these in step with each lab's
//           LabShell.tsx TABS array — Edge+ is deliberately left out (it is built on the
//           internal score, which stays off casual-facing surfaces; see LabCallout.tsx).
//
// Every href is clickable, including 'soon' items — they must resolve to a stub page,
// never a dead link. Stub routes for the 'soon' items still need to be created.

import { COMING_SOON_LABS, HIDDEN_PITCHING_TABS } from '@/lib/release-flags'

export type LabStatus = 'live' | 'new' | 'soon'
/** which header menu a lab sits under: Pitching Tools, Batting Tools or Team Centric Tools */
export type LabGroup = 'pitching' | 'batting' | 'team'
export const LAB_GROUPS: { key: LabGroup; label: string }[] = [
  { key: 'pitching', label: 'Pitching Tools' },
  { key: 'batting', label: 'Batting Tools' },
  { key: 'team', label: 'Team Centric Tools' },
]

export type LabsMenuItem = {
  label: string
  group: LabGroup
  href: string
  status: LabStatus
  blurb?: string
  /** the hub's lab cards: the one question the lab answers, and a short plain opener that says what is inside (for people who have never opened it) */
  question?: string
  opener?: string
  badge?: string
  tabs?: string[]
  /** which placeholder illustration the stub page draws (components/lab/LabArt.tsx) */
  art?: 'shape' | 'zones' | 'bars' | 'field' | 'chat'
}

const ALL_LABS: LabsMenuItem[] = [
  {
    label: 'Pitching Lab', group: 'pitching', href: '/mlb/lab/pitching-lab', status: 'live',
    question: 'How does he get hitters out?', opener: 'Choose any pitcher: what he throws, where he throws it, how each pitch moves and what he does in each count. Every number shows its sample.',
    tabs: ['Overview', 'Statcast', 'Arsenal', 'Shape', 'Career', 'Location Lab', 'AB Setup', 'Sequencing', 'H2H', 'Similar pitchers', 'Trends'],
  },
  {
    label: 'Batting Lab', group: 'batting', href: '/mlb/lab/batting-lab', status: 'live',
    question: 'What does he do best at the plate?', opener: 'Choose any hitter: which pitches and which parts of the zone he hits hard, when he swings, and how pitchers have worked him.',
    tabs: ['Overview', 'Vs Arsenal', 'Location Lab', 'Hot Zone Overlay', 'Sequencing', 'Trends', 'H2H'],
  },
  {
    label: 'Defense Lab', group: 'team', href: '/mlb/lab/defense-lab', status: 'new', art: 'field',
    question: 'How does a club prevent runs on balls in play and on the bases?',
    opener: 'Compare all 30 clubs by OAA and DRS, inspect on-field directional range, evaluate catcher framing, pop time and exchange, and map satellite Send or Hold zones by exit velocity.',
    tabs: ['Team Defense', 'Range Compass', 'Catcher Defense', 'Send or Hold'],
    blurb: 'Defensive run-prevention studio: 30-club OAA & DRS, on-field directional range, catcher framing & pop time, and exit-velocity satellite Send or Hold.',
  },
  {
    label: 'Spray Lab', group: 'batting', href: '/mlb/lab/spray', status: 'new',
    question: 'Does where he hits it change what a hit is worth?', opener: 'Expected stats ignore which way a ball was hit. A pulled fly ball meets a closer wall, so some hitters gain and some lose. See who, with the balls behind it.',
    tabs: ['Who gains', 'The league', 'Parks', 'One hitter', 'Does it hold up'],
    blurb: 'Statcast’s xwOBA ignores which way a ball was hit, but a pulled fly ball meets a closer wall. See which hitters that helps, with the balls behind every number.',
  },
  {
    label: 'Pitch Shape Lab', group: 'pitching', href: '/mlb/lab/pitch-shape', status: 'new', art: 'shape',
    question: "How does a pitch's shape change what hitters do?", opener: 'Speed, ride and run decide how often hitters miss a pitch. Dial in any shape and see what pitches like it have done: swings, misses and results.',
    blurb: 'Dial in a pitch’s velocity, ride, run and arm angle and see what pitches shaped like it have produced.',
  },
  {
    label: 'x9Stuff Lab', group: 'pitching', href: '/mlb/lab/stuff', status: 'soon', badge: 'We are working on it',
    tabs: ['Pitcher', 'Leaderboard', 'How we grade'],
    blurb: 'How a team\'s analytics department grades a pitch before the results come in: Stuff, Command and Overall on a 100 scale, the arsenal and how each pitch moves.',
  },
  {
    label: 'Situational Craft', group: 'team', href: '/mlb/lab/situational-craft', status: 'new',
    question: 'How much does the runner ahead of him matter?', opener: "How much of a club's production with runners on came from how fast those runners were, with a simulator that changes only the runner.",
    tabs: ['Same swing, different legs', 'The league', 'What we tested', 'How it is made'],
    blurb: 'How much of a club’s runners-on production came from the speed of the runners ahead of its hitters, with a simulator that changes only the runner.',
  },
  {
    label: 'Rotation Lab', group: 'team', href: '/mlb/lab/rotation', status: 'soon', badge: 'We are working on it',
    tabs: ['Rotation', 'Signal board', 'Pitcher detail', 'Around the league'],
    blurb: 'Any club\'s rotation as a dashboard: fastball speed, pitch counts, rest and arm slot for each starter, with the signals that point to fatigue.',
  },
  {
    label: 'Bullpen Lab', group: 'team', href: '/mlb/lab/bullpen', status: 'new', badge: 'Pro',
    question: 'How did each club chain its bullpen?', opener: 'Who handed the ball to whom, in which innings and situations, and whether relievers came in for the handedness matchup or the high-pressure spots.',
    tabs: ['Relay web', 'MLB view'],
    blurb: 'Any club\'s relay web: who handed the ball to whom and in which innings, the situations and pressure behind each handoff, and which clubs chased the platoon matchup.',
  },
  {
    label: 'Three True Outcomes Lab', group: 'batting', href: '/mlb/lab/true-outcomes', status: 'new',
    question: 'How much do strikeouts, walks and home runs explain?', opener: 'Every hitter placed between the three outcomes no fielder touches, on one map you can repaint with other measures.',
    tabs: ['The triangle', 'Every measure', 'What explains production', 'Trait or result', 'Leaderboard'],
    blurb: 'Every hitter placed between strikeouts, walks and home runs on a heat map you can repaint with wOBA, barrel rate, exit velocity and air pull, to show how much the three outcomes explain.',
  },
  {
    label: 'The MLB test', group: 'team', href: '/mlb/lab/mlb-test', status: 'soon', badge: 'We are working on it',
    tabs: ['Who he faced', 'Best opponents', 'Situations', 'Second look'],
    blurb: 'How a minor leaguer, from Single-A to Triple-A, has done against opponents who went on to the majors, and against those who did not, level by level, with the plate appearances behind every number.',
  },
  {
    label: 'Sequencing Lab', group: 'pitching', href: '/mlb/lab/sequencing', status: 'new',
    question: 'What does he throw next?', opener: 'What a pitcher throws after each pitch, in each count and with two strikes, and where he goes with it. Compare any two pitchers.',
    tabs: ['Compare pitchers', 'Pitcher', 'League', 'Second Look', 'Game Plan Card'],
    blurb: 'Compare how every pitcher sequences: what he throws after each pitch, in each count and with two strikes, and where he goes.',
  },
  {
    label: 'Swing Decisions', group: 'batting', href: '/mlb/lab/swing-decisions', status: 'soon', art: 'zones',
    blurb: 'Does each hitter swing at the right pitches? We’ll show the runs his swing-or-take choices gain or lose per 100 pitches, zone by zone.',
  },
  {
    label: 'vs 95+', group: 'batting', href: '/mlb/lab/velocity', status: 'soon', art: 'bars',
    blurb: 'How does each hitter handle high-velocity pitching? We’ll show his results and contact quality against 95+ mph pitches.',
  },
  {
    label: 'Alignment Shifter', group: 'team', href: '/mlb/lab/alignment', status: 'soon', badge: 'We are working on it', art: 'field',
    blurb: 'Where does a defense line up against each hitter, and how has that changed? We’ll show the alignments and what happened on balls in play.',
  },
  {
    label: 'AI Analyst', group: 'team', href: '/mlb/lab/ask', status: 'soon', badge: 'We are working on it', art: 'chat',
    blurb: 'Ask a plain-English question about any pitcher, hitter or matchup and get an answer built from the same Statcast data behind the labs.',
  },
]

// Labs held back for now (src/lib/release-flags.ts) read "Coming soon", and the Pitching Lab's hidden tabs leave its tab list. Localhost shows the same
// menu as the live site, so it is clear what is left to finish (George, 2026-12-26); there, the pages behind those links still open in full.
const SHOW_ALL = process.env.NEXT_PUBLIC_SHOW_PRERELEASE === '1'
const HIDDEN_TAB_LABELS = new Set(HIDDEN_PITCHING_TABS.map(s => ({ shape: 'Shape', similar: 'Similar pitchers', levels: 'Levels' } as Record<string, string>)[s]))
export const LABS_MENU: LabsMenuItem[] = SHOW_ALL ? ALL_LABS : ALL_LABS.map(i =>
  COMING_SOON_LABS.includes(i.href) ? { ...i, status: 'soon' as const, badge: 'Coming soon' }
  : i.href === '/mlb/lab/pitching-lab' && i.tabs ? { ...i, tabs: i.tabs.filter(t => !HIDDEN_TAB_LABELS.has(t)) } : i)

export const STATUS_LABEL: Record<LabStatus, string> = { live: 'Live', new: 'New', soon: 'We are working on it' }
