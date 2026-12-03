// src/components/mlb-hub/LeagueNews.tsx
//
// "Around the league": the newest few headlines from HubSnapshot.news, one line each: the title, then its source and how old it is. Server component, no data of its own.
// The time is the source's own published time. When a source gave none (published_at null) or it cannot be read, the row shows the source only: never "just now" for an unknown time.
// The age is worked out when the page is built, so it can run a few minutes behind on a cached page. No news in the snapshot: an empty state.
import { kicker } from './style'
import type { HubNews } from '@/lib/mlb-hub/types'

function age(iso: string | null): string {
  const t = iso ? new Date(iso).getTime() : NaN
  if (!Number.isFinite(t)) return ''
  const m = Math.floor((Date.now() - t) / 60_000)
  if (m < -5) return ''
  if (m < 60) return `${Math.max(1, m)}m`
  if (m < 1440) return `${Math.floor(m / 60)}h`
  return `${Math.floor(m / 1440)}d`
}

export default function LeagueNews({ news, count = 3 }: { news: HubNews[]; count?: number }) {
  const rows = news.slice(0, Math.max(0, count))
  return (
    <section aria-labelledby="hub-news-h">
      <h2 id="hub-news-h" style={{ ...kicker, marginBottom: 6 }}>Around the league</h2>
      {rows.length === 0 ? (
        <p style={{ margin: 0, padding: '12px 0', borderTop: '1px solid #e7e2d8', fontSize: 14, color: '#5b5347' }}>League headlines are not available right now.</p>
      ) : rows.map(n => (
        <a key={n.url} href={n.url} target="_blank" rel="noopener noreferrer" style={{ display: 'block', padding: '11px 0', borderTop: '1px solid #e7e2d8', color: '#1A1A1A', textDecoration: 'none', fontSize: 15, lineHeight: 1.35 }}>
          {n.title}<span style={{ fontSize: 12.5, color: '#8a8275' }}> · {[n.source, age(n.published_at)].filter(Boolean).join(' · ')}</span>
        </a>
      ))}
    </section>
  )
}
