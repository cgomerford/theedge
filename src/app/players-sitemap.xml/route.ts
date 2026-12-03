// src/app/players-sitemap.xml/route.ts
//
// The player sitemap: one named address per player, plus his lab overview, (/mlb/players/tarik-skubal-669373, see src/lib/player-slug.ts) for everyone on a major-league active roster, so search engines
// find the name in the address. Kept apart from /sitemap.xml (pages, teams, games, articles) because it is the long list, and it is its own file in robots.txt. Rosters come from the
// MLB Stats API, 30 calls, cached for 24 hours: rosters barely change day to day, and a crawler asking again costs nothing. A team whose roster cannot be read is skipped and logged;
// a short sitemap is better than an error page for the crawler. Players who left the active rosters keep working at their old address; they just are not listed until they return.

import { getTeamRoster, LEAGUE_BY_TEAM_ID } from '@/lib/lab'
import { labPath, playerPath } from '@/lib/player-slug'
import { SITE_URL } from '@/lib/site'
import { log } from '@/lib/log'

export const revalidate = 86400

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

export async function GET() {
  const names = new Map<number, string>()
  const pitchers = new Set<number>()
  const rosterPos = new Map<number, string>()
  const teamIds = Object.keys(LEAGUE_BY_TEAM_ID).map(Number)
  const rosters = await Promise.all(teamIds.map(async id => {
    try { return await getTeamRoster(id) } catch (e) { log.error('players-sitemap', `roster ${id} failed`, e instanceof Error ? e.message : e); return [] }
  }))
  for (const r of rosters) for (const p of r) { if (!names.has(p.id)) names.set(p.id, p.fullName); if (p.primaryPosition === 'P' || p.primaryPosition === 'TWP') pitchers.add(p.id); rosterPos.set(p.id, p.primaryPosition) }

  const today = new Date().toISOString().slice(0, 10)
  // Per player: his page, plus his lab overview (Pitching Lab for pitchers and two-way players, Batting Lab for everyone who bats; a pitcher's own batting lab is left out).
  const entry = (path: string, priority: string) => `  <url><loc>${esc(`${SITE_URL}${path}`)}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>${priority}</priority></url>`
  const body = [...names.entries()].sort((a, b) => a[0] - b[0]).flatMap(([id, name]) => [
    entry(playerPath(id, name), '0.5'),
    ...(pitchers.has(id) ? [entry(labPath('pitching', id, name), '0.4')] : []),
    ...(!pitchers.has(id) || (rosterPos.get(id) === 'TWP') ? [entry(labPath('batting', id, name), '0.4')] : []),
  ]).join('\n')
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=86400, stale-while-revalidate=172800' } })
}
