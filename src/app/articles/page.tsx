// src/app/articles/page.tsx
//
// Full-width x9Lab Articles & Breakdowns index (/articles), aligned to the Apple-white Lab shell
// with left navigation rail, instant search, club filters, and 3 views (Magazine, Wire, By Club).

import SiteHeader from '@/components/SiteHeader'
import Breadcrumbs from '@/components/Breadcrumbs'
import ArticlesDeskClient, { type ArticleListItem } from '@/components/article/ArticlesDeskClient'
import { AboutFreeCta } from '@/components/about/AboutSuiteChrome'
import { C, SANS } from '@/components/team/ui'
import { getAllPublishedArticles } from '@/lib/articles'
import { pageMeta } from '@/lib/seo'
import { BreadcrumbSchema } from '@/components/StructuredData'

export const metadata = pageMeta({
  title: 'Articles & Breakdowns',
  description:
    'Analysis and breakdowns from x9Lab: pitch-level reads, club trends, and player studies, each written around the numbers and the sample behind them.',
  path: '/articles',
})

export const revalidate = 60

async function loadPublishedArticles(): Promise<ArticleListItem[]> {
  const rows = await getAllPublishedArticles(60)
  return rows.map(r => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    excerpt: r.excerpt,
    hero_image: r.hero_image,
    team_tags: r.team_tags,
    author: r.author,
    published_at: r.published_at,
  }))
}

export default async function ArticlesIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ team?: string }>
}) {
  const [{ team }, articles] = await Promise.all([
    searchParams,
    loadPublishedArticles(),
  ])

  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Articles', path: '/articles' }]

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, overflowX: 'clip', fontFamily: SANS }}>
      <BreadcrumbSchema items={crumbs} />
      <SiteHeader variant="page" />
      <Breadcrumbs items={crumbs} />

      <div className="art-page-shell">
        <style>{`
          .art-page-shell {
            width: 100%;
            box-sizing: border-box;
            margin: 0 auto;
            padding: 16px 16px 72px;
          }
          @media (min-width: 640px) {
            .art-page-shell { padding: 20px 24px 88px; }
          }
          @media (min-width: 1360px) {
            .art-page-shell { padding: 24px 32px 96px; }
          }
        `}</style>

        <ArticlesDeskClient articles={articles} initialTeam={team ?? ''} />

        <div style={{ marginTop: 28 }}>
          <AboutFreeCta
            headline="Explore the live data behind every breakdown"
            body="Create a free x9Lab account to follow clubs and players, unlock full Statcast and Advanced leaderboards, and trigger post-game watch rules."
          />
        </div>
      </div>
    </main>
  )
}
