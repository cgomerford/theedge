import Link from 'next/link'
import { getArticlesByTeam } from '@/lib/articles'
import { C, SANS } from '@/components/team/ui'

interface TeamArticlesProps {
  teamCode: string // e.g. 'NYY' -- must match article.team_tags values exactly
}

export default async function TeamArticles({ teamCode }: TeamArticlesProps) {
  const articles = await getArticlesByTeam(teamCode, 5)

  if (articles.length === 0) return null

  return (
    <section
      aria-label="Club articles"
      style={{
        border: `1px solid ${C.line}`,
        borderRadius: 6,
        padding: '16px 18px',
        background: C.card,
        fontFamily: SANS,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 8,
        }}
      >
        <div>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orangeText }}>
            Analysis
          </div>
          <h2
            style={{
              margin: '3px 0 0',
              fontSize: 16,
              fontWeight: 700,
              color: C.ink,
            }}
          >
            Club articles
          </h2>
        </div>
        <Link
          href="/articles"
          style={{ fontSize: 12, fontWeight: 700, color: C.orangeText, textDecoration: 'none' }}
        >
          All articles →
        </Link>
      </div>

      <div style={{ display: 'grid' }}>
        {articles.map((a, idx) => (
          <Link
            key={a.id}
            href={`/articles/${a.slug}`}
            style={{
              display: 'block',
              padding: '10px 0',
              minHeight: 44,
              borderTop: idx === 0 ? 'none' : `1px solid ${C.line}`,
              textDecoration: 'none',
              color: C.ink,
            }}
          >
            <div style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.35, color: C.ink }}>
              {a.title}
            </div>
            {a.published_at && (
              <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute, marginTop: 3 }}>
                {new Date(a.published_at).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </div>
            )}
          </Link>
        ))}
      </div>
    </section>
  )
}
