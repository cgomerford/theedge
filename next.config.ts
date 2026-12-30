import type { NextConfig } from 'next'
import { MLB_TEAMS } from './src/lib/teams'
import { SITE_HOST, SITE_URL } from './src/lib/site'

// Long team slugs (/mlb/teams/new-york-yankees) redirect to the short slugs the routes use (/mlb/teams/yankees).
const longTeamSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const teamSlugRedirects = MLB_TEAMS.filter(t => longTeamSlug(t.name) !== t.slug).map(t => ({
  source: `/mlb/teams/${longTeamSlug(t.name)}`,
  destination: `/mlb/teams/${t.slug}`,
  permanent: true,
}))

const nextConfig: NextConfig = {
  // All images use plain <img> tags; keep Next image optimization disabled so future additions never trigger Vercel Image Optimization billing.
  images: { unoptimized: true },
  output: 'standalone',
  // the X-graphic route reads its font files at request time; make sure the deploy bundles them
  outputFileTracingIncludes: { '/api/postgame-card/[gamePk]': ['./src/lib/postgame/cards/fonts/**/*'] },
  // Labs moved under /mlb/lab/ — permanent (308) so old bookmarks, emails and share-card
  // links keep working. `:path*` also matches the bare index and every tab segment.
  async redirects() {
    return [
      // www -> apex, same path
      { source: '/:path*', has: [{ type: 'host' as const, value: `www.${SITE_HOST}` }], destination: `${SITE_URL}/:path*`, permanent: true },
      // the old domain -> the current one, same path (permanent)
      { source: '/:path*', has: [{ type: 'host' as const, value: '(www\\.)?edgereportdaily\\.com' }], destination: `${SITE_URL}/:path*`, permanent: true },
      // old "-at-" game slugs -> "-vs-" (also covers /postgame, /scout-report, etc.)
      { source: '/mlb/:away([^/]+?)-at-:home([^/]+)', destination: '/mlb/:away-vs-:home', permanent: true },
      { source: '/mlb/:away([^/]+?)-at-:home([^/]+)/:rest*', destination: '/mlb/:away-vs-:home/:rest*', permanent: true },
      ...teamSlugRedirects,
      { source: '/stats', destination: '/mlb/stats', permanent: true },
      { source: '/stats/player/:id', destination: '/mlb/players/:id', permanent: true },
      { source: '/stats/player', has: [{ type: 'query' as const, key: 'id', value: '(?<id>[0-9]+)' }], destination: '/mlb/players/:id', permanent: true },
      { source: '/tonight', destination: '/mlb', permanent: true },
      { source: '/track-record', destination: '/mlb/scores', permanent: true },
      { source: '/lab', destination: '/me', permanent: true },
      { source: '/dugout', destination: '/me', permanent: true },
      { source: '/account', destination: '/me', permanent: true },
      { source: '/account/:path*', destination: '/me', permanent: true },
      { source: '/pro', destination: '/pricing', permanent: true },
      { source: '/mlb/pitching-lab/:path*', destination: '/mlb/lab/pitching-lab/:path*', permanent: true },
      { source: '/mlb/batting-lab/:path*', destination: '/mlb/lab/batting-lab/:path*', permanent: true },
      // Pitching Lab promoted new profile views to canonical URLs and archived Stuff / Overlay / Levels (2026-12-27).
      { source: '/mlb/lab/pitching-lab/:id/profile', destination: '/mlb/lab/pitching-lab/:id', permanent: true },
      { source: '/mlb/lab/pitching-lab/:id/profile/months', destination: '/mlb/lab/pitching-lab/:id', permanent: true },
      { source: '/mlb/lab/pitching-lab/:id/profile/pitches', destination: '/mlb/lab/pitching-lab/:id', permanent: true },
      { source: '/mlb/lab/pitching-lab/:id/profile/:tab', destination: '/mlb/lab/pitching-lab/:id/:tab', permanent: true },
      { source: '/mlb/lab/pitching-lab/:id/stuff', destination: '/mlb/lab/pitching-lab/:id', permanent: true },
      { source: '/mlb/lab/pitching-lab/:id/overlay', destination: '/mlb/lab/pitching-lab/:id', permanent: true },
      { source: '/mlb/lab/pitching-lab/:id/levels', destination: '/mlb/lab/pitching-lab/:id', permanent: true },
      // Batting Lab promoted new profile views to canonical URLs (2026-12-28).
      { source: '/mlb/lab/batting-lab/:id/profile', destination: '/mlb/lab/batting-lab/:id', permanent: true },
      { source: '/mlb/lab/batting-lab/:id/profile/levels', destination: '/mlb/lab/batting-lab/:id', permanent: true },
      { source: '/mlb/lab/batting-lab/:id/profile/:tab', destination: '/mlb/lab/batting-lab/:id/:tab', permanent: true },
      { source: '/mlb/lab/batting-lab/:id/levels', destination: '/mlb/lab/batting-lab/:id', permanent: true },
    ]
  },
  // ?level=<key> on a player page becomes a path segment so the page can be cached (reading search params makes a page dynamic, and every bot hit pays a full render). The address the visitor sees does not change.
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/mlb/lab/batting-lab/:id', has: [{ type: 'query' as const, key: 'level', value: '(?<lv>mlb|aaa|aa|higha|a|rk|winter)' }], destination: '/mlb/lab/batting-lab/:id/at/:lv' },
        { source: '/mlb/lab/pitching-lab/:id', has: [{ type: 'query' as const, key: 'level', value: '(?<lv>mlb|aaa|aa|higha|a|rk|winter)' }], destination: '/mlb/lab/pitching-lab/:id/at/:lv' },
        { source: '/mlb/players/:id', has: [{ type: 'query' as const, key: 'level', value: '(?<lv>mlb|aaa|aa|higha|a|rk|winter)' }], destination: '/mlb/players/:id/at/:lv' },
      ],
    }
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        // The game's files carry a fingerprint in their names, so a browser can keep them
        source: '/called-shot/assets/:file*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        // Don't index personal preference URLs
        source: '/preferences/:token*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ]
  },
}

export default nextConfig