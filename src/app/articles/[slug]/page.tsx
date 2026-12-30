// src/app/articles/[slug]/page.tsx
//
// Editorial article reader (/articles/[slug]).
// Uses the sitewide DESIGN_SYSTEM.md palette (#FAF8F3 cream, #FFFFFF sheets,
// 1px #e7e2d8 hairlines, #FF5722 orange kickers, 6px radius, Red Hat Display only).
// Prevents horizontal overspill on league-wide (30-club) tags and wide embeds.

import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getArticleBySlug, getArticlesByTeam, getLatestArticles } from '@/lib/articles';
import ArticleView from '@/components/article/ArticleView';
import Comments from '@/components/article/Comments';
import { getComments } from '@/lib/comments';
import { ARTICLE_CSS } from '@/components/article/article-css';
import SiteHeader from '@/components/SiteHeader';
import XMark from '@/components/XMark';
import { BreadcrumbSchema } from '@/components/StructuredData';
import Breadcrumbs from '@/components/Breadcrumbs';
import { C, SANS, DISPLAY } from '@/components/team/ui';
import { TEAM_CODE_TO_SLUG, teamCodeToId, teamCodeToName } from '@/lib/team-codes';
import { getMLBTeamLeaders } from '@/lib/mlb-homepage';
import { SITE_HOST, X_HANDLE, X_URL } from '@/lib/site';
import { authorFor } from '@/lib/authors';
import { articleUrl, authorUrl, buildNewsArticleJsonLd, descriptionOf, iso, sectionLabel, shareImage } from '@/lib/seo/news';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const revalidate = 300;
export async function generateStaticParams() { return []; }

const VALID_ARTICLE_SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!VALID_ARTICLE_SLUG.test(slug)) {
    return { title: 'Article not found', robots: { index: false, follow: true } };
  }
  const article = await getArticleBySlug(slug);

  if (!article) {
    return { title: 'Article not found', robots: { index: false, follow: true } };
  }

  const url = articleUrl(article.slug);
  const description = descriptionOf(article);
  const image = shareImage(article);
  const au = authorFor(article.author);
  const auUrl = authorUrl(article.author);

  return {
    title: article.title,
    description,
    alternates: { canonical: url },
    authors: [{ name: au.name, url: auUrl }],
    openGraph: {
      title: article.title,
      description,
      url,
      siteName: 'x9Lab',
      type: 'article',
      publishedTime: iso(article.published_at),
      modifiedTime: iso(article.updated_at),
      authors: [auUrl],
      section: sectionLabel(article),
      tags: article.team_tags,
      images: [{ url: image.url, width: image.width, height: image.height, alt: image.alt }],
    },
    twitter: {
      card: 'summary_large_image',
      site: X_HANDLE,
      title: article.title,
      description,
      images: [{ url: image.url, alt: image.alt }],
    },
  };
}

export default async function ArticlePage({ params }: PageProps) {
  const { slug } = await params;
  if (!VALID_ARTICLE_SLUG.test(slug)) {
    notFound();
  }
  const article = await getArticleBySlug(slug);

  if (!article) {
    notFound();
  }

  const dateLabel = article.published_at
    ? new Date(article.published_at).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'America/New_York',
      })
    : null;

  // Treat articles tagged with 8+ clubs as league-wide so we never flood the header with 30 tags
  // or attach an arbitrary single-club leaders box in the sidebar.
  const isLeagueWide = article.team_tags.length >= 8;
  const focusedTeams = isLeagueWide ? [] : article.team_tags.slice(0, 6);
  const teamsForRail = focusedTeams.slice(0, 2);

  const [teamLeaderResults, relatedByTeam, latestFallback, comments] = await Promise.all([
    Promise.all(
      teamsForRail.map(async (code) => {
        const teamId = teamCodeToId(code);
        if (!teamId) return { code, leaders: [] };
        const leaders = await getMLBTeamLeaders(teamId);
        return { code, leaders };
      })
    ),
    focusedTeams[0] ? getArticlesByTeam(focusedTeams[0], 6) : Promise.resolve([]),
    getLatestArticles(6),
    getComments(article.id),
  ]);

  const otherArticles = [...relatedByTeam, ...latestFallback]
    .filter((a) => a.id !== article.id)
    .filter((a, i, arr) => arr.findIndex((x) => x.id === a.id) === i)
    .slice(0, 5);

  const railLess = article.layout === 'data' || article.layout === 'quick';
  const primaryTeam = focusedTeams[0];
  const primaryTeamSlug = primaryTeam ? TEAM_CODE_TO_SLUG[primaryTeam] : undefined;
  const jsonLd = buildNewsArticleJsonLd(article);
  // one list feeds both the BreadcrumbList JSON-LD and the visible trail, so they cannot disagree
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Articles', path: '/articles' }, { name: article.title, path: `/articles/${article.slug}` }];

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, overflowX: 'clip', fontFamily: SANS }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <BreadcrumbSchema items={crumbs} />

      <SiteHeader variant="page" />
      <Breadcrumbs items={crumbs} />

      <div className="art-shell">
        {/* Clean editorial top bar */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px 16px',
            paddingBottom: 14,
            marginBottom: 20,
            borderBottom: `1px solid ${C.line}`,
          }}
        >
          <Link
            href="/articles"
            style={{
              fontSize: 12.5,
              fontWeight: 700,
              color: C.mute,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: 36,
            }}
          >
            ← All Articles &amp; Breakdowns
          </Link>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '4px 10px',
              fontSize: 11.5,
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: C.mute,
            }}
          >
            {isLeagueWide ? (
              <span style={{ color: C.orange }}>MLB · League-Wide</span>
            ) : focusedTeams.length > 0 ? (
              focusedTeams.map((code, idx) => {
                const tSlug = TEAM_CODE_TO_SLUG[code];
                return (
                  <span key={code} style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                    {idx > 0 && <span style={{ color: C.faint }}>·</span>}
                    {tSlug ? (
                      <Link href={`/mlb/teams/${tSlug}`} style={{ color: C.ink, textDecoration: 'none' }}>
                        {teamCodeToName(code)}
                      </Link>
                    ) : (
                      <span>{code}</span>
                    )}
                  </span>
                );
              })
            ) : (
              <span style={{ color: C.orange }}>x9Lab Analysis</span>
            )}
          </div>
        </div>

        <div
          className={`article-layout${railLess ? ' article-wide' : ''}`}
          style={railLess ? { maxWidth: article.layout === 'data' ? 980 : 760, margin: '0 auto' } : undefined}
        >
          {/* Main editorial reading sheet */}
          <article className="art-sheet">
            <ArticleView article={article} dateLabel={dateLabel} />

            <div style={{ marginTop: 40, paddingTop: 24, borderTop: `1px solid ${C.line}` }}>
              <Comments articleId={article.id} initial={comments} />
            </div>

            <footer
              style={{
                marginTop: 36,
                paddingTop: 18,
                borderTop: `1px solid ${C.line}`,
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                fontSize: 12,
                color: C.mute,
              }}
            >
              <span>x9Lab · {SITE_HOST}</span>

              <a
                href={X_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="x9Lab on X"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  color: C.ink,
                  fontWeight: 700,
                  textDecoration: 'none',
                  minHeight: 36,
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
                {X_HANDLE}
              </a>
            </footer>
          </article>

          {/* Editorial Sidebar Rail */}
          {!railLess && (
            <aside className="art-rail">
              {teamLeaderResults.map(({ code, leaders }) =>
                leaders.length > 0 ? (
                  <section key={code} style={railCardStyle}>
                    <div style={railHeadStyle}>
                      <XMark /> {teamCodeToName(code)} Leaders
                    </div>
                    {leaders.map((l, idx) => (
                      <div
                        key={`${l.category}-${l.label}`}
                        style={{
                          ...leaderRowStyle,
                          borderBottom: idx < leaders.length - 1 ? `1px solid ${C.soft}` : 'none',
                        }}
                      >
                        <span style={{ fontSize: 10.5, fontWeight: 800, color: C.faint, width: 34 }}>{l.label}</span>
                        <span style={{ flex: 1, fontSize: 13.5, fontWeight: 600, color: C.ink, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {l.name}
                        </span>
                        <span style={{ fontFamily: DISPLAY, fontSize: 13, fontWeight: 800, color: C.ink, fontVariantNumeric: 'tabular-nums' }}>
                          {l.value}
                        </span>
                      </div>
                    ))}
                  </section>
                ) : null
              )}

              {/* Light-surface Editorial CTA Card (strictly no dark surfaces) */}
              <section style={{ ...railCardStyle, background: C.card }}>
                <div style={railHeadStyle}>
                  <XMark /> {primaryTeam ? `${teamCodeToName(primaryTeam)} Desk` : 'x9Lab Analytics'}
                </div>
                <div style={{ fontFamily: DISPLAY, fontSize: 18, fontWeight: 800, color: C.ink, lineHeight: 1.25, marginBottom: 6 }}>
                  {primaryTeam
                    ? `Follow the ${teamCodeToName(primaryTeam)}`
                    : 'Track the numbers behind the story'}
                </div>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: '#5b5347', lineHeight: 1.5 }}>
                  {primaryTeam
                    ? `Open the ${teamCodeToName(primaryTeam)} club desk for pitch-shape maps, roster contracts, and daily scout reports.`
                    : 'Explore qualified Statcast leaderboards, Pitch Shape Lab maps, and all 30 MLB club desks.'}
                </p>
                <Link
                  href={primaryTeamSlug ? `/mlb/teams/${primaryTeamSlug}` : '/mlb'}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: 44,
                    padding: '0 16px',
                    background: C.orange,
                    color: '#FFFFFF',
                    borderRadius: 6,
                    fontSize: 13,
                    fontWeight: 800,
                    textDecoration: 'none',
                    width: '100%',
                    boxSizing: 'border-box',
                  }}
                >
                  {primaryTeam ? `Open ${teamCodeToName(primaryTeam)} Desk →` : 'Explore MLB Hub →'}
                </Link>
              </section>

              {otherArticles.length > 0 && (
                <section style={railCardStyle}>
                  <div style={railHeadStyle}>
                    <XMark /> More from x9Lab
                  </div>
                  {otherArticles.map((a, idx) => {
                    const tagSummary =
                      a.team_tags.length >= 8
                        ? 'MLB · League-Wide'
                        : a.team_tags.slice(0, 3).join(' · ') || 'x9Lab';
                    return (
                      <Link
                        key={a.id}
                        href={`/articles/${a.slug}`}
                        className="art-more-link"
                        style={{
                          display: 'block',
                          padding: '11px 0',
                          borderBottom: idx < otherArticles.length - 1 ? `1px solid ${C.soft}` : 'none',
                          textDecoration: 'none',
                          color: C.ink,
                        }}
                      >
                        <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.35, marginBottom: 4, color: C.ink }}>
                          {a.title}
                        </div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: C.mute, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                          {tagSummary}
                        </div>
                      </Link>
                    );
                  })}
                </section>
              )}
            </aside>
          )}
        </div>
      </div>

      <style>{`
        .art-shell {
          width: 100%;
          box-sizing: border-box;
          margin: 0 auto;
          padding: 20px 16px 72px;
        }
        @media (min-width: 640px) {
          .art-shell { padding: 24px 24px 80px; }
        }
        @media (min-width: 1024px) {
          .art-shell { padding: 24px 32px 88px; }
        }
        .article-layout {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          gap: 24px;
          align-items: start;
        }
        @media (min-width: 960px) {
          .article-layout {
            grid-template-columns: minmax(0, 1fr) 340px;
            gap: 24px;
          }
        }
        @media (min-width: 1400px) {
          .article-layout {
            grid-template-columns: minmax(0, 1fr) 380px;
            gap: 28px;
          }
        }
        .article-wide.article-layout {
          grid-template-columns: minmax(0, 1fr);
        }
        .art-sheet {
          min-width: 0;
          max-width: 100%;
          overflow-x: clip;
          background: ${C.card};
          border: 1px solid ${C.line};
          border-radius: 6px;
          padding: 22px 18px 28px;
          box-sizing: border-box;
        }
        @media (min-width: 700px) {
          .art-sheet { padding: 34px 38px 40px; }
        }
        .art-rail {
          min-width: 0;
          display: grid;
          gap: 18px;
        }
        @media (min-width: 960px) {
          .art-rail { position: sticky; top: 20px; }
        }
        .art-more-link:hover > div:first-child {
          color: ${C.orange};
        }
      `}</style>
      <style>{ARTICLE_CSS}</style>
    </main>
  );
}

const railCardStyle: React.CSSProperties = {
  background: C.card,
  border: `1px solid ${C.line}`,
  borderRadius: 6,
  padding: '16px 18px',
};

const railHeadStyle: React.CSSProperties = {
  fontSize: 10.5,
  fontWeight: 800,
  letterSpacing: '0.14em',
  textTransform: 'uppercase',
  color: C.orange,
  marginBottom: 12,
  paddingBottom: 8,
  borderBottom: `1px solid ${C.line}`,
  display: 'flex',
  alignItems: 'center',
  gap: 4,
};

const leaderRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '7px 0',
};
