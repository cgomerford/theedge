import Link from 'next/link'
import { getArticlesByTeam } from '@/lib/articles'

interface TeamArticlesProps {
  teamCode: string // e.g. 'NYY' — must match article.team_tags values exactly
}

const FONT = 'var(--font-redhat), system-ui, sans-serif'

export default async function TeamArticles({ teamCode }: TeamArticlesProps) {
  const articles = await getArticlesByTeam(teamCode, 5)

  if (articles.length === 0) return null

  return (
    <section
      aria-label="Club articles"
      style={{
        border: '1px solid #E7E2D8',
        borderRadius: 12,
        padding: 20,
        background: '#FFFFFF',
        boxShadow: '0 8px 26px rgba(92, 68, 42, 0.045)',
        fontFamily: FONT,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 12,
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: 16.5,
            fontWeight: 800,
            color: '#231F1B',
          }}
        >
          Club articles
        </h2>
        <Link
          href="/articles"
          style={{ fontSize: 13, fontWeight: 800, color: '#C83B0E', textDecoration: 'none' }}
        >
          All articles →
        </Link>
      </div>

      <div style={{ display: 'grid', gap: 10 }}>
        {articles.map(a => (
          <Link
            key={a.id}
            href={`/articles/${a.slug}`}
            style={{
              display: 'block',
              padding: '10px 12px',
              borderRadius: 8,
              background: '#FAF8F3',
              border: '1px solid #E7E2D8',
              textDecoration: 'none',
              color: '#231F1B',
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 800, lineHeight: 1.35, color: '#231F1B' }}>
              {a.title}
            </div>
            {a.published_at && (
              <div style={{ fontSize: 12, fontWeight: 600, color: '#7B7266', marginTop: 4 }}>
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
