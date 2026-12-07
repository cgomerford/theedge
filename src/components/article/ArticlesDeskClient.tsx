'use client'

// src/components/article/ArticlesDeskClient.tsx
//
// Elevated x9Lab Articles & Breakdowns desk:
//   - Command Header with instant keyword search & working club-tag filter pills
//   - Featured Lead Story card (1.15fr / 1fr editorial split)
//   - Responsive 3-column article card grid with pointer-gated hover lift
//   - Zero page reloads when filtering; supports initial ?team= query param

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { C, SANS, DISPLAY } from '@/components/team/ui'

export interface ArticleListItem {
  id: string
  title: string
  slug: string
  excerpt: string | null
  hero_image: string | null
  team_tags: string[]
  author: string
  published_at: string | null
}

const NAVY = '#0D3B66'

function formatDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'America/New_York',
  })
}

export default function ArticlesDeskClient({
  articles,
  initialTeam = '',
}: {
  articles: ArticleListItem[]
  initialTeam?: string
}) {
  const teamsInUse = useMemo(
    () => Array.from(new Set(articles.flatMap(a => a.team_tags))).sort(),
    [articles],
  )

  const [selectedTeam, setSelectedTeam] = useState<string>(
    initialTeam && teamsInUse.includes(initialTeam.toUpperCase()) ? initialTeam.toUpperCase() : '',
  )
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return articles.filter(a => {
      if (selectedTeam && !a.team_tags.includes(selectedTeam)) return false
      if (!q) return true
      return (
        a.title.toLowerCase().includes(q) ||
        (a.excerpt ?? '').toLowerCase().includes(q) ||
        a.author.toLowerCase().includes(q) ||
        a.team_tags.some(t => t.toLowerCase().includes(q))
      )
    })
  }, [articles, selectedTeam, query])

  const [featured, ...rest] = filtered

  return (
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <style>{`
        .art-hdr {
          background: ${C.surface};
          border: 1px solid ${C.line};
          border-radius: 14px;
          box-shadow: 0 8px 28px rgba(92, 68, 42, 0.06);
          overflow: hidden;
          margin-bottom: 22px;
        }
        .art-hdr-top {
          padding: 24px 26px 20px;
          background: linear-gradient(108deg, rgba(250, 248, 243, 0.96) 0%, rgba(255, 255, 255, 0.99) 55%, rgba(255, 242, 236, 0.55) 100%);
          display: flex;
          flex-wrap: wrap;
          align-items: flex-end;
          justify-content: space-between;
          gap: 16px 24px;
        }
        .art-filter-bar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 6px;
          padding: 11px 24px;
          border-top: 1px solid ${C.line};
          background: ${C.surface};
        }
        .art-pill {
          border: 1px solid ${C.line};
          background: ${C.cream};
          color: ${C.body};
          font-family: ${SANS};
          font-size: 11.5px;
          font-weight: 800;
          letter-spacing: 0.04em;
          padding: 5px 11px;
          min-height: 32px;
          border-radius: 6px;
          cursor: pointer;
          transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
        }
        .art-pill[data-active="true"] {
          background: ${C.orangeTint};
          border-color: ${C.orangeBorder};
          color: ${C.orangeText};
        }
        .art-featured {
          display: grid;
          grid-template-columns: 1.18fr 1fr;
          gap: 26px;
          background: ${C.surface};
          border: 1px solid ${C.line};
          border-radius: 14px;
          padding: 20px;
          margin-bottom: 22px;
          text-decoration: none;
          color: ${C.ink};
          align-items: center;
          box-shadow: 0 8px 26px rgba(92, 68, 42, 0.05);
          transition: transform 170ms cubic-bezier(0.23, 1, 0.32, 1), border-color 170ms ease, box-shadow 170ms ease;
        }
        .art-featured[data-noimg="true"] {
          grid-template-columns: minmax(0, 1fr);
        }
        .art-featured:active, .art-card:active {
          transform: scale(0.99);
        }
        .art-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 18px;
        }
        .art-card {
          display: flex;
          flex-direction: column;
          background: ${C.surface};
          border: 1px solid ${C.line};
          border-radius: 12px;
          overflow: hidden;
          text-decoration: none;
          color: ${C.ink};
          box-shadow: 0 4px 18px rgba(92, 68, 42, 0.04);
          transition: transform 170ms cubic-bezier(0.23, 1, 0.32, 1), border-color 170ms ease, box-shadow 170ms ease;
        }
        .art-img-wrap {
          overflow: hidden;
          background: ${C.cream};
        }
        .art-img-wrap img {
          display: block;
          width: 100%;
          object-fit: cover;
          transition: transform 280ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        @media (hover: hover) {
          .art-featured:hover, .art-card:hover {
            border-color: ${C.orangeBorder};
            box-shadow: 0 10px 28px rgba(92, 68, 42, 0.09);
            transform: translateY(-2px);
          }
          .art-featured:hover .art-img-wrap img,
          .art-card:hover .art-img-wrap img {
            transform: scale(1.03);
          }
        }
        @media (max-width: 1020px) {
          .art-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 780px) {
          .art-featured { grid-template-columns: minmax(0, 1fr); gap: 16px; padding: 15px; }
          .art-grid { grid-template-columns: minmax(0, 1fr); }
          .art-hdr-top { padding: 18px 16px; }
          .art-filter-bar { padding: 10px 14px; }
        }
      `}</style>

      {/* Elevated Editorial Command Header */}
      <header className="art-hdr">
        <div className="art-hdr-top">
          <div style={{ maxWidth: 680 }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: C.orangeText }}>
              x9Lab Editorial · Research &amp; Breakdowns
            </div>
            <h1
              style={{
                margin: '4px 0 0',
                fontFamily: DISPLAY,
                fontSize: 'clamp(28px, 3.6vw, 42px)',
                fontWeight: 900,
                letterSpacing: '-0.028em',
                lineHeight: 1.06,
                color: C.ink,
              }}
            >
              Articles &amp; Breakdowns
            </h1>
            <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.55, color: C.body }}>
              Pitch-level reads, club trends, and player studies — each written around the numbers and the sample behind them.
            </p>
          </div>

          <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 320 }}>
            <Search size={14} color={C.mute} aria-hidden="true" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search articles, players, clubs…"
              aria-label="Search articles"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                height: 40,
                padding: '0 12px 0 34px',
                borderRadius: 8,
                border: `1px solid ${C.lineStrong}`,
                background: C.surface,
                color: C.ink,
                fontFamily: SANS,
                fontSize: 13.5,
                fontWeight: 600,
              }}
            />
          </div>
        </div>

        {/* Working Club Tag Filter Pills */}
        {teamsInUse.length > 0 && (
          <div className="art-filter-bar" role="group" aria-label="Filter articles by club">
            <button
              type="button"
              className="art-pill"
              data-active={selectedTeam === ''}
              onClick={() => setSelectedTeam('')}
            >
              All ({articles.length})
            </button>
            {teamsInUse.map(code => (
              <button
                key={code}
                type="button"
                className="art-pill"
                data-active={selectedTeam === code}
                onClick={() => setSelectedTeam(prev => (prev === code ? '' : code))}
              >
                {code}
              </button>
            ))}
          </div>
        )}
      </header>

      {filtered.length === 0 ? (
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.line}`,
            borderRadius: 12,
            padding: '44px 20px',
            textAlign: 'center',
            color: C.mute,
            fontSize: 14.5,
          }}
        >
          No articles match your current filter.{' '}
          <button
            type="button"
            onClick={() => {
              setSelectedTeam('')
              setQuery('')
            }}
            style={{ border: 0, background: 'none', color: C.orangeText, fontWeight: 800, cursor: 'pointer', fontFamily: SANS }}
          >
            Reset filters
          </button>
        </div>
      ) : (
        <>
          {/* Featured Lead Story Card */}
          {featured && (
            <Link
              href={`/articles/${featured.slug}`}
              className="art-featured"
              data-noimg={!featured.hero_image}
            >
              {featured.hero_image && (
                <div className="art-img-wrap" style={{ borderRadius: 10, border: `1px solid ${C.line}` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={featured.hero_image}
                    alt=""
                    style={{ height: 320, width: '100%' }}
                  />
                </div>
              )}

              <div style={{ padding: '4px 6px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                  <span style={{ fontSize: 10, fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase', padding: '3px 8px', borderRadius: 5, background: C.orange, color: '#FFFFFF' }}>
                    Latest Breakdown
                  </span>
                  {featured.team_tags.map(t => (
                    <span
                      key={t}
                      style={{
                        fontSize: 10.5,
                        fontWeight: 800,
                        letterSpacing: '0.06em',
                        padding: '2px 7px',
                        borderRadius: 5,
                        background: C.cream,
                        border: `1px solid ${C.lineStrong}`,
                        color: NAVY,
                      }}
                    >
                      {t}
                    </span>
                  ))}
                </div>

                <h2
                  style={{
                    margin: '0 0 12px',
                    fontFamily: DISPLAY,
                    fontWeight: 900,
                    fontSize: 'clamp(23px, 2.8vw, 32px)',
                    letterSpacing: '-0.025em',
                    lineHeight: 1.12,
                    color: C.ink,
                  }}
                >
                  {featured.title}
                </h2>

                {featured.excerpt && (
                  <p style={{ margin: '0 0 16px', fontSize: 15, lineHeight: 1.6, color: C.body }}>
                    {featured.excerpt}
                  </p>
                )}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 12, borderTop: `1px solid ${C.line}` }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: C.mute }}>
                    {featured.author} · {formatDate(featured.published_at)}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 800, color: C.orangeText }}>
                    Read breakdown →
                  </span>
                </div>
              </div>
            </Link>
          )}

          {/* 3-Column Remaining Articles Grid */}
          {rest.length > 0 && (
            <div className="art-grid">
              {rest.map(a => (
                <Link key={a.id} href={`/articles/${a.slug}`} className="art-card">
                  {a.hero_image && (
                    <div className="art-img-wrap" style={{ borderBottom: `1px solid ${C.line}` }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={a.hero_image} alt="" style={{ height: 180, width: '100%' }} />
                    </div>
                  )}

                  <div style={{ padding: '16px 18px 16px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                    {a.team_tags.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 9 }}>
                        {a.team_tags.map(t => (
                          <span
                            key={t}
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              letterSpacing: '0.06em',
                              padding: '2px 7px',
                              borderRadius: 4,
                              background: C.cream,
                              border: `1px solid ${C.line}`,
                              color: NAVY,
                            }}
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}

                    <h3
                      style={{
                        margin: '0 0 8px',
                        fontFamily: DISPLAY,
                        fontWeight: 800,
                        fontSize: 18,
                        letterSpacing: '-0.015em',
                        lineHeight: 1.24,
                        color: C.ink,
                      }}
                    >
                      {a.title}
                    </h3>

                    {a.excerpt && (
                      <p style={{ margin: '0 0 14px', fontSize: 13.5, lineHeight: 1.55, color: C.body, flex: 1 }}>
                        {a.excerpt}
                      </p>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 10, borderTop: `1px solid ${C.line}`, marginTop: 'auto' }}>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: C.mute }}>
                        {a.author} · {formatDate(a.published_at)}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 800, color: C.orangeText }}>Read →</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
