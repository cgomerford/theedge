// src/app/players-sitemap.xml/route.ts
//
// Canonical XML sitemap for active MLB players across all 30 rosters.
// Emits ONLY the public, indexable /mlb/players/{name}-{id} URLs (200 OK, no sign-in wall).
// Lab URLs (/mlb/lab/pitching-lab/* and /mlb/lab/batting-lab/*) sit behind the account wall
// (307 -> /signup with noindex), so they must never be submitted in a sitemap.
// Cached for 24h at both ISR and CDN layers.

import { getTeamRoster, LEAGUE_BY_TEAM_ID } from '@/lib/lab'
import { playerPath } from '@/lib/player-slug'
import { SITE_URL } from '@/lib/site'
import { log } from '@/lib/log'

export const revalidate = 86400

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

export async function GET() {
  const names = new Map<number, string>()
  const teamIds = Object.keys(LEAGUE_BY_TEAM_ID).map(Number)

  const rosters = await Promise.all(
    teamIds.map(async id => {
      try {
        return await getTeamRoster(id)
      } catch (e) {
        log.error('players-sitemap', `roster ${id} failed`, e instanceof Error ? e.message : e)
        return []
      }
    }),
  )

  for (const r of rosters) {
    for (const p of r) {
      if (!names.has(p.id)) names.set(p.id, p.fullName)
    }
  }

  const entry = (path: string, priority: string) =>
    `  <url><loc>${esc(`${SITE_URL}${path}`)}</loc><changefreq>weekly</changefreq><priority>${priority}</priority></url>`

  const body = [...names.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([id, name]) => entry(playerPath(id, name), '0.7'))
    .join('\n')

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=86400, stale-while-revalidate=172800',
    },
  })
}
