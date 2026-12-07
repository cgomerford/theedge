import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/admin/',
          '/me/',
          '/account/',
          '/login',
          '/signup',
          '/dev/',
          '/preferences',
          '/stats/player/',
        ],
      },
      {
        userAgent: ['Bytespider', 'CCBot', 'MJ12bot', 'AhrefsBot', 'SemrushBot'],
        disallow: '/',
      },
    ],
    sitemap: [
      `${SITE_URL}/sitemap.xml`,
      `${SITE_URL}/players-sitemap.xml`,
    ],
  }
}
