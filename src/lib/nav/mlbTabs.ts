// The ONE list of MLB section tabs. Used by the white bar under the header (MLBSubNav).
// Labs are not in this list. They live in the header's Labs menu, so the bar is the
// section switcher and the header is the product menu.
// Not in the nav on purpose (routes stay): /mlb/abs, Contact Lab, Platoon Lab, Track Record / Past Games.
// Teams is skipped until a /mlb/teams index page exists (today only /mlb/teams/[slug]).
export type MlbTab = { id: string; href: string; label: string; pro?: boolean }

export const MLB_TABS: MlbTab[] = [
  { id: 'games', href: '/mlb', label: 'Home' },
  { id: 'scores', href: '/mlb/scores', label: 'Scores' },
  { id: 'scout', href: '/mlb/scout-reports', label: 'Scout reports' },
  { id: 'stats', href: '/mlb/stats', label: 'Stats' },
  { id: 'ask', href: '/mlb/ask', label: 'Ask the stats' },
  { id: 'glossary', href: '/mlb/glossary', label: 'Glossary' },
]

/** Which white-bar tab is active. Lab paths return nothing here, because Labs is a header menu. */
export function activeMlbTab(pathname: string | null): string | undefined {
  const p = pathname ?? ''
  if (p.startsWith('/mlb/lab')) return undefined
  if (p.startsWith('/mlb/scout-reports') || /^\/mlb\/[^/]+\/scout-report\/?$/.test(p)) return 'scout'
  if (p.startsWith('/mlb/scores')) return 'scores'
  if (p.startsWith('/mlb/ask')) return 'ask'
  if (p.startsWith('/mlb/stats')) return 'stats'
  if (p.startsWith('/mlb/glossary')) return 'glossary'
  if (p === '/mlb' || /^\/mlb\/\d{4}|^\/mlb\/[a-z0-9-]+-\d{4}-\d{2}-\d{2}/.test(p)) return 'games'
  return undefined
}
