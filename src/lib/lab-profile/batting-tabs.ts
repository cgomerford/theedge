// src/lib/lab-profile/batting-tabs.ts
//
// Canonical list for the Batting Lab's left rail, mirroring the Pitching Lab's grouped structure.
// Safe in client code.

export type Gap = { title: string; matches: string; needs: string }
export type BattingTab = {
  seg: string                 // under /mlb/lab/batting-lab/<id>; '' is the Overview
  label: string
  group: 'Profile' | 'Execution' | 'Context' | 'Batting only'
}

export const BATTING_TABS: BattingTab[] = [
  { seg: '', label: 'Overview', group: 'Profile' },
  { seg: 'statcast', label: 'Statcast', group: 'Profile' },
  { seg: 'arsenal', label: 'vs pitch type', group: 'Profile' },
  { seg: 'swing', label: 'Swing', group: 'Profile' },
  { seg: 'contact', label: 'Contact', group: 'Profile' },
  { seg: 'career', label: 'Career', group: 'Profile' },

  { seg: 'location', label: 'Location Lab', group: 'Execution' },
  { seg: 'setup', label: 'AB Setup', group: 'Execution' },
  { seg: 'sequencing', label: 'Sequencing', group: 'Execution' },
  { seg: 'hot-zones', label: 'Hot Zone Overlay', group: 'Execution' },

  { seg: 'h2h', label: 'H2H', group: 'Context' },
  { seg: 'similar', label: 'Similar hitters', group: 'Context' },
  { seg: 'trends', label: 'Trends', group: 'Context' },

  { seg: 'approach', label: 'Approach', group: 'Batting only' },
  { seg: 'spray', label: 'Spray', group: 'Batting only' },
  { seg: 'platoon', label: 'Platoon', group: 'Batting only' },
  { seg: 'outcomes', label: 'Outcomes', group: 'Batting only' },
  { seg: 'months', label: 'Month by month', group: 'Batting only' },
  { seg: 'snapshot', label: 'Snapshot', group: 'Batting only' },
]

/** The tab an address is on: /mlb/lab/batting-lab/<id>/<seg>. Minor-league /at/<level> maps to ''. */
export function battingSeg(pathname: string): string {
  const seg = pathname.split('/')[5] ?? ''
  if (seg === 'at' || seg === 'profile') return ''
  return seg
}
