// src/app/articles/page.tsx
//
// x9Lab Articles & Breakdowns index (/articles).
// Server-rendered list of published articles handed to ArticlesDeskClient
// for instant search and working club-tag filtering (?team= supported).

import SiteHeader from '@/components/SiteHeader'
import ArticlesDeskClient, { type ArticleListItem } from '@/components/article/ArticlesDeskClient'
import { AboutFreeCta } from '@/components/about/AboutSuiteChrome'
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
  const rows = await getAllPublishedArticles(50)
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

  return (
    <main style={{ minHeight: '100vh', background: '#FAF8F3', color: '#231F1B', overflowX: 'clip' }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'Articles', path: '/articles' }]} />
      <SiteHeader variant="page" />

      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '22px 20px 84px', boxSizing: 'border-box' }}>
        <ArticlesDeskClient articles={articles} initialTeam={team ?? ''} />

        <AboutFreeCta
          headline="Explore the live data behind every breakdown"
          body="Create a free x9Lab account to follow clubs and players, unlock full Statcast & Advanced leaderboards, and trigger post-game watch rules."
        />
      </div>
    </main>
  )
}
