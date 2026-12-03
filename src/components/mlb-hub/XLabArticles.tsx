// src/components/mlb-hub/XLabArticles.tsx
//
// The latest x9Lab articles for the hub, from HubSnapshot.articles: a thumbnail, the title and how old it is ("10d ago"). Server component, no data of its own.
// The age is worked out when the page is built, so on a page cached for minutes it can run a little behind; it is shown in coarse units (h, d) for that reason.
// A missing or future date shows no age. No articles in the snapshot: an empty state, not a blank gap.
import Link from 'next/link'
import Thumb from '@/components/home/Thumb'
import { head, h2, kicker, link } from './style'
import type { HubArticle } from '@/lib/mlb-hub/types'

function age(iso: string | null): string {
  const t = iso ? new Date(iso).getTime() : NaN
  if (!Number.isFinite(t)) return ''
  const h = Math.floor((Date.now() - t) / 3_600_000)
  if (h < 0) return ''
  if (h < 1) return 'under 1h ago'
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

export default function XLabArticles({ articles, count }: { articles: HubArticle[]; count: number }) {
  const rows = articles.slice(0, Math.max(0, count))
  return (
    <section aria-labelledby="hub-articles-h">
      <style>{`.hub-articles{display:grid;grid-template-columns:minmax(0,1fr);column-gap:32px}@container hubmain (min-width:760px){.hub-articles{grid-template-columns:repeat(2,minmax(0,1fr))}}`}</style>
      <div style={head}>
        <div><p style={kicker}>From x9Lab</p><h2 id="hub-articles-h" style={h2}>The latest breakdowns</h2></div>
        <Link href="/articles" style={link}>All articles →</Link>
      </div>
      {rows.length === 0 ? (
        <p style={{ margin: 0, padding: '12px 0', borderTop: '1px solid #e7e2d8', fontSize: 14, color: '#5b5347' }}>No articles yet. New ones appear here as they are published.</p>
      ) : <div className="hub-articles">{rows.map(a => (
        <Link key={a.slug} href={`/articles/${a.slug}`} style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '12px 0', borderTop: '1px solid #e7e2d8', color: '#1A1A1A', textDecoration: 'none' }}>
          <Thumb src={a.hero_image} />
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 16, fontWeight: 800, lineHeight: 1.3 }}>{a.title}</span>
            {age(a.published_at) && <span style={{ fontSize: 12.5, color: '#8a8275' }}>{age(a.published_at)}</span>}
          </span>
        </Link>
      ))}</div>}
    </section>
  )
}
