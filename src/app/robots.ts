import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'

const BLOCKED_BOTS = ['GPTBot', 'CCBot', 'ClaudeBot', 'anthropic-ai', 'Bytespider', 'Amazonbot', 'meta-externalagent', 'PetalBot', 'AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'DataForSeoBot', 'ImagesiftBot', 'Diffbot', 'Omgilibot']

// Articles, their share images (/articles/<slug>/og) and the images folder are open to every crawler. /api/ is closed, which is why the share cards do not live there.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: ['/', '/articles/', '/news-sitemap.xml', '/players-sitemap.xml'], disallow: ['/api/', '/admin/', '/preferences/', '/preview/', '/nhl/', '/dev/'] },
      // Crawlers that train models or resell data and send no readers: each page they fetch costs a server run. Search engines, link previews and the
      // assistants that fetch a page for a person (OAI-SearchBot, ChatGPT-User, PerplexityBot) stay allowed through the '*' rule above.
      { userAgent: BLOCKED_BOTS, disallow: '/' },
    ],
    sitemap: [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/news-sitemap.xml`, `${SITE_URL}/players-sitemap.xml`],
  }
}
