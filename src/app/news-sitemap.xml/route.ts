// src/app/news-sitemap.xml/route.ts
//
// The Google News sitemap: published articles from the last 48 hours (never scheduled ones), newest first, at most 1000, in the news:news schema. The rules live in
// src/lib/seo/news.ts (tested). The full /sitemap.xml lists every article and page; this one is only the fresh ones, as Google News asks.

import { getRecentArticlesForNewsSitemap } from '@/lib/articles'
import { NEWS_SITEMAP_MAX, NEWS_WINDOW_HOURS, newsSitemapXml } from '@/lib/seo/news'

export const revalidate = 300

export async function GET() {
  const now = Date.now()
  const since = new Date(now - NEWS_WINDOW_HOURS * 3600 * 1000).toISOString()
  const rows = await getRecentArticlesForNewsSitemap(since, new Date(now).toISOString(), NEWS_SITEMAP_MAX)
  const xml = newsSitemapXml(rows, now)
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=600' } })
}
