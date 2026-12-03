import Link from 'next/link'
import Thumb from './Thumb'
import { getLatestArticles } from '@/lib/articles'
import { getMLBNewsMultiSource } from '@/lib/mlb-homepage'

// The strip down the right of the homepage, outside the featured report card: x9Lab articles, then articles from around
// the league. Rows are divider rows with a square thumbnail (a plain icon when there is no picture).

const MUTED = '#8a8275'
const H: React.CSSProperties = { margin: '0 0 6px', fontSize: 13, fontWeight: 800, letterSpacing: '.12em', color: '#FF5722', textTransform: 'uppercase' }
const ROW: React.CSSProperties = { display: 'flex', gap: 12, padding: '12px 0', borderTop: '1px solid #e7e2d8', color: '#1A1A1A', textDecoration: 'none' }
const TITLE: React.CSSProperties = { fontSize: 14, fontWeight: 700, lineHeight: 1.3 }

// "12m", "2h", "1d" from a feed's published time. No time (missing, unreadable, or in the future beyond a few minutes of clock difference) gives '' so the row shows no time at all.
function ago(iso: string | null): string {
  const t = iso ? new Date(iso).getTime() : NaN
  if (!Number.isFinite(t)) return ''
  const m = Math.floor((Date.now() - t) / 60_000)
  if (m < -5) return ''
  if (m < 60) return `${Math.max(1, m)}m`
  if (m < 1440) return `${Math.floor(m / 60)}h`
  return `${Math.floor(m / 1440)}d`
}

export default async function HomeRail({ top, articleCount = 4 }: { /** extra sections shown above the articles (e.g. on /mlb) */ top?: React.ReactNode; /** x9Lab articles listed; 0 hides the section (the page shows them elsewhere) */ articleCount?: number }) {
  const [articles, news] = await Promise.all([articleCount > 0 ? getLatestArticles(articleCount).catch(() => []) : Promise.resolve([]), getMLBNewsMultiSource().catch(() => [])])

  return (
    <aside aria-label="Articles" className="hm-rail">
      {top}
      {articles.length > 0 && (
        <section style={{ marginBottom: 28 }}>
          <h2 style={H}>From x9Lab</h2>
          {articles.map(a => (
            <Link key={a.id} href={`/articles/${a.slug}`} style={ROW}>
              <Thumb src={a.hero_image} />
              <span style={{ minWidth: 0 }}>
                <span style={{ ...TITLE, display: 'block' }}>{a.title}</span>
                <span style={{ fontSize: 12, color: MUTED }}>{ago(a.published_at)}</span>
              </span>
            </Link>
          ))}
          <Link href="/articles" style={{ display: 'block', borderTop: '1px solid #e7e2d8', paddingTop: 10, fontSize: 13, fontWeight: 800, color: '#1A1A1A', textDecoration: 'underline', textUnderlineOffset: 3 }}>All articles</Link>
        </section>
      )}

      {news.length > 0 && (
        <section>
          <h2 style={H}>Around the league</h2>
          {news.slice(0, 5).map(n => (
            <a key={n.id} href={n.link} target="_blank" rel="noopener noreferrer" style={ROW}>
              <Thumb src={n.image} />
              <span style={{ minWidth: 0 }}>
                <span style={{ ...TITLE, display: 'block' }}>{n.headline}</span>
                <span style={{ fontSize: 12, color: MUTED }}>{[n.source, ago(n.published)].filter(Boolean).join(' · ')}</span>
              </span>
            </a>
          ))}
        </section>
      )}
    </aside>
  )
}
