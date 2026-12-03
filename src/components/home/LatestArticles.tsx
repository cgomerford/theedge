import Link from 'next/link'
import Thumb from './Thumb'
import { getLatestArticles } from '@/lib/articles'

// The homepage's stories. `lead` is the one headline under the lab pictures.
// `rest` is the list under the player doors. `all` keeps the older single block.

const MUTED = '#8a8275'
const ago = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }) : '')

export default async function LatestArticles({ layout = 'stack', part = 'all' }: { layout?: 'stack' | 'board'; part?: 'all' | 'lead' | 'rest' }) {
  const articles = await getLatestArticles(9).catch(() => [])
  if (articles.length === 0) {
    if (part !== 'all') return null
    return (
      <section style={{ padding: '32px 0 8px' }}>
        <h2 style={{ margin: 0, fontSize: 'clamp(30px, 5vw, 52px)', fontWeight: 800, letterSpacing: '-0.02em' }}>MLB analytics in plain numbers</h2>
      </section>
    )
  }
  const board = layout === 'board'
  const [lead, ...rest] = articles
  if (part === 'rest' && rest.length === 0) return null
  const heading = part === 'lead' ? 'The story behind the numbers' : part === 'rest' ? 'More from x9Lab' : 'Latest from x9Lab'
  return (
    <section aria-label={part === 'lead' ? 'The story' : 'Latest articles'} style={{ padding: part === 'lead' ? '4px 0 0' : '8px 0 12px' }}>
      {board && (
        <style>{`
          .hm-lead{display:grid;grid-template-columns:minmax(0,0.9fr) minmax(0,1.15fr);gap:16px;align-items:center}
          .hm-art-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:22px}
          .hm-ex{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
          @media (max-width:720px){.hm-lead,.hm-art-grid{grid-template-columns:minmax(0,1fr)}}
        `}</style>
      )}
      <h2 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 800, letterSpacing: '.12em', color: '#FF5722', textTransform: 'uppercase' }}>{heading}</h2>
      {part !== 'rest' && <Link href={`/articles/${lead.slug}`} className={board ? 'hm-lead' : undefined} style={{ display: board ? undefined : 'block', color: '#1A1A1A', textDecoration: 'none', paddingBottom: part === 'lead' ? 0 : 18 }}>
        {lead.hero_image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={lead.hero_image} alt="" style={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', border: '1px solid #e7e2d8', borderRadius: 2, display: 'block', marginBottom: board ? 0 : 12 }} />
        )}
        <span style={{ display: 'block', minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 'clamp(24px, 3.4vw, 36px)', fontWeight: 800, letterSpacing: '-0.015em', lineHeight: 1.12 }}>{lead.title}</span>
          {lead.excerpt && <span style={{ display: 'block', marginTop: 8, fontSize: 16, lineHeight: 1.5, color: '#3a352c' }}>{lead.excerpt}</span>}
          <span style={{ display: 'block', marginTop: 6, fontSize: 12, color: MUTED }}>{ago(lead.published_at)}</span>
        </span>
      </Link>}
      {part !== 'lead' && <div className={board ? 'hm-art-grid' : undefined}>
        {rest.map(a => (
          <Link key={a.id} href={`/articles/${a.slug}`} style={{ display: 'flex', gap: 14, padding: '14px 0', borderTop: '1px solid #e7e2d8', color: '#1A1A1A', textDecoration: 'none' }}>
            <Thumb src={a.hero_image} size={board ? 64 : 84} />
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: board ? 15 : 17, fontWeight: 800, lineHeight: 1.25 }}>{a.title}</span>
              {a.excerpt && <span className={board ? 'hm-ex' : undefined} style={{ display: board ? undefined : 'block', marginTop: 4, fontSize: 13.5, lineHeight: 1.45, color: '#5b5347' }}>{a.excerpt.length > 150 ? `${a.excerpt.slice(0, 150).trimEnd()}…` : a.excerpt}</span>}
              <span style={{ display: 'block', marginTop: 4, fontSize: 12, color: MUTED }}>{ago(a.published_at)}</span>
            </span>
          </Link>
        ))}
      </div>}
      {part !== 'lead' && <Link href="/articles" style={{ display: 'block', borderTop: '1px solid #e7e2d8', paddingTop: 12, fontSize: 14, fontWeight: 800, color: '#1A1A1A', textDecoration: 'underline', textUnderlineOffset: 3 }}>All articles →</Link>}
    </section>
  )
}
