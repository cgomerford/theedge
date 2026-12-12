// src/lib/release-flags.ts
//
// Pre-release gating (George, 2026-12-09, for the 2026-12-10 release). On the live site (a production build) the pieces below are hidden or
// shown as "Coming soon"; localhost (`next dev`) still shows everything, so work on them carries on. To show them in a production build too,
// set NEXT_PUBLIC_SHOW_PRERELEASE=1 (or delete the entries below once each piece ships).
// NODE_ENV and NEXT_PUBLIC_* are inlined at build time, so this file is safe in both server and client components.

export const PRERELEASE_HIDDEN = process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_SHOW_PRERELEASE !== '1'

/** Pitching Lab player tabs hidden on the live site: the tab disappears and its address goes to the Overview. */
export const HIDDEN_PITCHING_TABS = ['shape', 'similar', 'levels']

/** Labs that show a "Coming soon" page on the live site (every page under each address). */
export const COMING_SOON_LABS = ['/mlb/lab/sequencing', '/mlb/lab/situational-craft', '/mlb/lab/spray', '/mlb/lab/true-outcomes', '/mlb/lab/bullpen']
