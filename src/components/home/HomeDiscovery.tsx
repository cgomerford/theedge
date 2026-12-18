// src/components/home/HomeDiscovery.tsx
//
// Two plain, server-rendered link sections at the foot of the homepage, so the first HTML links to the newest articles and to every club page:
//   Latest analysis   the newest published articles (title, date, the clubs it is tagged with)
//   MLB teams         one link per club, grouped by league and division
// No client code, no data of its own: the page passes the articles in and the clubs come from src/lib/teams.ts. Warm cream and white, hairline borders, 6px corners, one orange accent.
import Link from 'next/link'
import { MLB_TEAMS } from '@/lib/teams'
import { articlePath } from '@/lib/seo/news'
import type { ArticleSummary } from '@/lib/articles'

const DIVISIONS: { league: 'AL' | 'NL'; division: string }[] = [
  { league: 'AL', division: 'East' }, { league: 'AL', division: 'Central' }, { league: 'AL', division: 'West' },
  { league: 'NL', division: 'East' }, { league: 'NL', division: 'Central' }, { league: 'NL', division: 'West' },
]
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }) : '')

export default function HomeDiscovery({ articles }: { articles: Pick<ArticleSummary, 'slug' | 'title' | 'published_at' | 'team_tags' | 'excerpt'>[] }) {
  return (
    <div className="hd-wrap">
      <style>{`
        .hd-wrap{max-width:1800px;margin:0 auto;box-sizing:border-box;padding:48px 32px 24px;font-family:var(--font-redhat),system-ui,sans-serif;color:#231F1B}
        .hd-kick{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#C83B0E}
        .hd-h{margin:4px 0 16px;font-size:30px;font-weight:800;letter-spacing:-.01em;line-height:1.1}
        .hd-sec+.hd-sec{margin-top:48px}
        .hd-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
        .hd-card{display:flex;flex-direction:column;gap:8px;background:#fff;border:1px solid #ECE8E0;border-radius:6px;padding:16px;text-decoration:none;color:inherit;min-height:44px}
        .hd-card:hover{border-color:#FF5722}
        .hd-card b{font-size:18px;font-weight:700;line-height:1.3;color:#231F1B}
        .hd-card p{margin:0;font-size:14px;line-height:1.5;color:#5B5347;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
        .hd-meta{font-size:12px;font-weight:600;color:#7B7266;font-variant-numeric:tabular-nums}
        .hd-more{display:inline-flex;align-items:center;min-height:44px;margin-top:8px;font-size:14px;font-weight:700;color:#C83B0E;text-decoration:none}
        .hd-more:hover{text-decoration:underline}
        .hd-divs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
        .hd-div{background:#fff;border:1px solid #ECE8E0;border-radius:6px;padding:12px 16px}
        .hd-div h3{margin:0 0 4px;font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#7B7266}
        .hd-div a{display:flex;align-items:center;min-height:44px;font-size:15px;font-weight:600;color:#231F1B;text-decoration:none;border-top:1px solid #F4F1EA}
        .hd-div a:first-of-type{border-top:0}
        .hd-div a:hover{color:#C83B0E}
        @media (max-width:1000px){.hd-cards,.hd-divs{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media (max-width:640px){.hd-wrap{padding:32px 16px 16px}.hd-cards,.hd-divs{grid-template-columns:1fr}.hd-h{font-size:24px}}
      `}</style>

      {articles.length > 0 && (
        <section className="hd-sec" aria-labelledby="hd-latest">
          <div className="hd-kick">Articles</div>
          <h2 id="hd-latest" className="hd-h">Latest analysis</h2>
          <div className="hd-cards">
            {articles.map(a => (
              <Link key={a.slug} href={articlePath(a.slug)} className="hd-card">
                <span className="hd-meta">{when(a.published_at)}{a.team_tags.length > 0 && a.team_tags.length < 8 ? ` · ${a.team_tags.slice(0, 2).join(' · ')}` : ''}</span>
                <b>{a.title}</b>
                {a.excerpt ? <p>{a.excerpt}</p> : null}
              </Link>
            ))}
          </div>
          <Link href="/articles" className="hd-more">All articles →</Link>
        </section>
      )}

      <section className="hd-sec" aria-labelledby="hd-teams">
        <div className="hd-kick">Clubs</div>
        <h2 id="hd-teams" className="hd-h">MLB teams</h2>
        <div className="hd-divs">
          {DIVISIONS.map(d => (
            <div key={d.league + d.division} className="hd-div">
              <h3>{d.league} {d.division}</h3>
              {MLB_TEAMS.filter(t => t.league === d.league && t.division === d.division).map(t => (
                <Link key={t.slug} href={`/mlb/teams/${t.slug}`}>{t.name}</Link>
              ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
