/**
 * Sitemap served at /sitemap.xml.
 *
 * Every URL is built from SITE_URL, has no query string, and uses the same slugs the routes use:
 *  - team pages use the short slugs in src/lib/teams.ts (/mlb/teams/yankees)
 *  - game pages use "-vs-" (/mlb/yankees-vs-red-sox-2026-09-27 style, via teamSlug())
 *  - players are in /players-sitemap.xml as /mlb/players/{name}-{id}
 * lastModified is only set where there is a real date (a game's date, an article's updated_at); static pages, labs and teams have none, so it is left out rather than faked as "now".
 * /mlb/leaders and /mlb/swing-decisions are redirects (to /mlb/stats and /mlb/lab/contact), so they are not listed; a sitemap names final URLs only.
 * Left out on purpose: /login, /signup, /me, /lab, /account, /admin, /dev, /preferences, /maintenance.
 */

import type { MetadataRoute } from 'next'
import { isMaintenanceGated } from '@/lib/maintenance-gates'
import { createAdminClient } from '@/lib/supabase'
import { teamSlug } from '@/lib/mlb'
import { MLB_TEAMS } from '@/lib/teams'
import { getLatestArticles } from '@/lib/articles'
import { authorFor } from '@/lib/authors'
import { SITE_URL } from '@/lib/site'
import { log } from '@/lib/log'

export const revalidate = 86400 // 24h

type Entry = MetadataRoute.Sitemap[number]

const STATIC_PATHS: { path: string; changeFrequency: Entry['changeFrequency']; priority: number }[] = [
  { path: '/', changeFrequency: 'daily', priority: 1.0 },
  { path: '/mlb', changeFrequency: 'daily', priority: 0.9 },
  { path: '/mlb/scores', changeFrequency: 'daily', priority: 0.8 },
  { path: '/mlb/stats', changeFrequency: 'daily', priority: 0.8 },
  { path: '/mlb/front-office', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/mlb/abs', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/mlb/scout-reports', changeFrequency: 'daily', priority: 0.6 },
  { path: '/mlb/ask', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/mlb/glossary', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/mlb/lab', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/mlb/lab/pitch-shape/guide', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/mlb/lab/pitch-shape/how-shape-is-built', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/called-shot', changeFrequency: 'daily', priority: 0.9 },
  { path: '/called-shot/guide', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/called-shot/leaderboard', changeFrequency: 'daily', priority: 0.6 },
  { path: '/articles', changeFrequency: 'daily', priority: 0.6 },
  { path: '/how-it-works', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/why-edge', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/about', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/contact', changeFrequency: 'yearly', priority: 0.4 },
  { path: '/faq', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/pricing', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/privacy', changeFrequency: 'yearly', priority: 0.3 },
  { path: '/terms', changeFrequency: 'yearly', priority: 0.3 },
]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const url = (path: string) => `${SITE_URL}${path === '/' ? '' : path}`

  const staticPages: MetadataRoute.Sitemap = STATIC_PATHS.map(p => ({
    url: p.path === '/' ? `${SITE_URL}/` : url(p.path),
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }))

  // Individual /mlb/lab/* interactive labs sit behind the free-account wall (307 -> /signup noindex),
  // so only the open shop-window pages (/mlb/lab, /guide, /how-shape-is-built in STATIC_PATHS) are listed.
  const labPages: MetadataRoute.Sitemap = []

  const teamPages: MetadataRoute.Sitemap = MLB_TEAMS.map(t => ({
    url: url(`/mlb/teams/${t.slug}`),
    changeFrequency: 'daily',
    priority: 0.7,
  }))

  // Games: today and the past 14 days.
  const gamePages: MetadataRoute.Sitemap = []
  try {
    const since = new Date(now)
    since.setDate(since.getDate() - 14)
    const { data, error } = await createAdminClient()
      .from('edge_predictions')
      .select('game_date, home_team, away_team')
      .gte('game_date', since.toISOString().split('T')[0])
      .order('game_date', { ascending: false })
      .range(0, 999)
    if (error) log.error('sitemap', 'games Supabase error', error.message)
    const todayIso = now.toISOString().split('T')[0]
    const seen = new Set<string>()
    for (const p of (data ?? []) as { game_date: string; home_team: string | null; away_team: string | null }[]) {
      if (!p.home_team || !p.away_team) continue
      const path = `/mlb/${teamSlug(p.away_team)}-vs-${teamSlug(p.home_team)}-${p.game_date}`
      if (seen.has(path)) continue
      seen.add(path)
      const isPast = p.game_date < todayIso
      gamePages.push({ url: url(path), lastModified: new Date(p.game_date), changeFrequency: isPast ? 'monthly' : 'daily', priority: isPast ? 0.4 : 0.6 })
    }
  } catch (e) {
    log.error('sitemap', 'game pages failed', e)
  }

  // Players are in their own file, /players-sitemap.xml (named addresses, src/app/players-sitemap.xml/route.ts), so this one stays short.

  const articlePages: MetadataRoute.Sitemap = []
  try {
    const authors = new Map<string, Date>()
    for (const a of await getLatestArticles(5000)) {
      const when = new Date(a.updated_at ?? a.published_at ?? now)
      articlePages.push({ url: url(`/articles/${a.slug}`), lastModified: when, changeFrequency: 'monthly', priority: 0.5 })
      const slug = authorFor(a.author).slug
      if (!authors.has(slug) || when > (authors.get(slug) as Date)) authors.set(slug, when)
    }
    for (const [slug, when] of authors) articlePages.push({ url: url(`/authors/${slug}`), lastModified: when, changeFrequency: 'weekly', priority: 0.4 })
  } catch (e) {
    log.error('sitemap', 'articles failed', e)
  }

  return [...staticPages, ...labPages, ...teamPages, ...gamePages, ...articlePages].filter(
    e => !isMaintenanceGated(new URL(e.url).pathname),
  )
}
