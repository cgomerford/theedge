'use client'

// src/components/article/ArticlesDeskClient.tsx
//
// Full-width Apple-white Articles & Breakdowns desk matching the Lab shell:
//   - Dual-tint subtle orange/blue command header with instant search & 3 view modes (Magazine, Wire, By Club)
//   - 176px sticky left editorial rail (All, League-wide, Club filters, Quick links)
//   - Zero heavy drop shadows, uniform 6px hairlines, 44px mobile tap targets

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { C, SANS, DISPLAY } from '@/components/team/ui'
import { MLB_TEAMS } from '@/lib/teams'
import { teamLogoUrl } from '@/lib/mlb'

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

type ArticleView = 'magazine' | 'wire' | 'clubs'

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
  const clubCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const a of articles) {
      if (a.team_tags.length >= 8) continue
      for (const code of a.team_tags) {
        counts.set(code, (counts.get(code) ?? 0) + 1)
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [articles])

  const teamsInUse = useMemo(() => clubCounts.map(([c]) => c), [clubCounts])

  const [scope, setScope] = useState<'all' | 'league' | string>(
    initialTeam && teamsInUse.includes(initialTeam.toUpperCase()) ? initialTeam.toUpperCase() : 'all',
  )
  const [query, setQuery] = useState('')
  const [view, setView] = useState<ArticleView>('magazine')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return articles.filter(a => {
      if (scope === 'league' && a.team_tags.length < 8) return false
      if (scope !== 'all' && scope !== 'league' && !a.team_tags.includes(scope)) return false
      if (!q) return true
      return (
        a.title.toLowerCase().includes(q) ||
        (a.excerpt ?? '').toLowerCase().includes(q) ||
        a.author.toLowerCase().includes(q) ||
        a.team_tags.some(t => t.toLowerCase().includes(q))
      )
    })
  }, [articles, scope, query])

  const groupedByClub = useMemo(() => {
    const map = new Map<string, { code: string; name: string; teamId: number | null; slug: string | null; primaryColor: string; items: ArticleListItem[] }>()
    const leagueWide: ArticleListItem[] = []
    for (const a of filtered) {
      if (a.team_tags.length === 0 || a.team_tags.length >= 8) {
        leagueWide.push(a)
        continue
      }
      for (const code of a.team_tags.slice(0, 3)) {
        let g = map.get(code)
        if (!g) {
          const tm = MLB_TEAMS.find(t => t.abbrev === code)
          g = { code, name: tm?.name ?? code, teamId: tm?.id ?? null, slug: tm?.slug ?? null, primaryColor: tm?.primary_color ?? C.blue, items: [] }
          map.set(code, g)
        }
        g.items.push(a)
      }
    }
    const clubs = [...map.values()].sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name))
    return { leagueWide, clubs }
  }, [filtered])

  const teamMetaOf = (tags: string[]) => {
    if (tags.length === 0 || tags.length >= 8) return null
    return MLB_TEAMS.find(t => t.abbrev === tags[0]) ?? null
  }

  const [featured, ...rest] = filtered
  const leagueWideCount = useMemo(() => articles.filter(a => a.team_tags.length >= 8).length, [articles])

  return (
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <style>{`
        .art-hdr {
          background: ${C.card};
          border: 1px solid ${C.line};
          border-top: 2px solid ${C.orange};
          border-radius: 6px;
          box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
          overflow: hidden;
        }
        .art-hdr-top {
          padding: 20px 22px 18px;
          background: linear-gradient(105deg, color-mix(in srgb, ${C.orangeTint} 60%, ${C.card}) 0%, ${C.card} 52%, color-mix(in srgb, ${C.blueTint} 52%, ${C.card}) 100%);
          display: flex;
          flex-wrap: wrap;
          align-items: flex-end;
          justify-content: space-between;
          gap: 14px 24px;
        }
        .art-toolbar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 10px 16px;
          padding: 10px 22px;
          border-top: 1px solid ${C.lineStrong};
          background: color-mix(in srgb, ${C.blueTint} 22%, ${C.card});
        }
        .art-seg {
          display: inline-flex;
          gap: 4px;
          padding: 4px;
          border-radius: 6px;
          background: ${C.sand};
        }
        .art-seg button {
          border: 0;
          border-radius: 6px;
          min-height: 34px;
          padding: 0 12px;
          font-family: ${SANS};
          font-size: 12px;
          font-weight: 700;
          color: ${C.body};
          background: transparent;
          cursor: pointer;
          transition: background 140ms ease, color 140ms ease, transform 100ms ease-out;
        }
        .art-seg button:hover { color: ${C.ink}; }
        .art-seg button:active { transform: scale(0.97); }
        .art-seg button[aria-pressed="true"] {
          background: ${C.card};
          color: ${C.ink};
          outline: 1px solid ${C.lineStrong};
        }
        .art-desk {
          margin-top: 16px;
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          gap: 16px;
          align-items: start;
        }
        .art-desk > * { min-width: 0; max-width: 100%; }
        .art-nav {
          background: ${C.card};
          border: 1px solid ${C.line};
          border-radius: 6px;
          padding: 8px;
          min-width: 0;
          box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
        }
        .art-nav h2 {
          margin: 12px 8px 4px;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          color: ${C.orangeText};
        }
        .art-nav > div:nth-child(2) h2 { color: ${C.blueText}; }
        .art-nav > div:first-child h2 { margin-top: 4px; }
        .art-nav button,
        .art-nav a {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          min-height: 36px;
          padding: 0 8px;
          border-radius: 6px;
          border: 1px solid transparent;
          background: transparent;
          font-family: ${SANS};
          font-size: 13px;
          font-weight: 600;
          color: ${C.ink};
          text-decoration: none;
          text-align: left;
          cursor: pointer;
          white-space: nowrap;
          transition: background 150ms ease, transform 100ms ease-out;
        }
        .art-nav button:hover,
        .art-nav a:hover { background: ${C.sand}; }
        .art-nav button:active,
        .art-nav a:active { transform: scale(0.985); }
        .art-nav button[aria-pressed="true"] {
          background: ${C.orangeTint};
          border-color: ${C.orangeBorder};
          color: ${C.orangeText};
          font-weight: 800;
        }
        .art-featured {
          display: grid;
          grid-template-columns: 1.15fr 1fr;
          gap: 24px;
          background: ${C.card};
          border: 1px solid ${C.line};
          border-top: 2px solid ${C.orange};
          border-radius: 6px;
          padding: 18px 20px;
          margin-bottom: 16px;
          text-decoration: none;
          color: ${C.ink};
          align-items: center;
          box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
          transition: border-color 150ms ease, transform 100ms ease-out;
        }
        .art-featured[data-noimg="true"] {
          grid-template-columns: minmax(0, 1fr);
        }
        .art-featured:active, .art-card:active { transform: scale(0.99); }
        .art-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
          gap: 16px;
        }
        .art-card {
          display: flex;
          flex-direction: column;
          background: ${C.card};
          border: 1px solid ${C.line};
          border-radius: 6px;
          overflow: hidden;
          text-decoration: none;
          color: ${C.ink};
          box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
          transition: border-color 150ms ease, transform 100ms ease-out;
        }
        .art-img-wrap {
          overflow: hidden;
          background: ${C.sand};
        }
        .art-img-wrap img {
          display: block;
          width: 100%;
          object-fit: cover;
          transition: transform 260ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .art-wire {
          background: ${C.card};
          border: 1px solid ${C.line};
          border-radius: 6px;
          overflow: hidden;
          box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
        }
        .art-wire-row {
          display: grid;
          grid-template-columns: 104px 108px minmax(0, 1fr) 86px;
          align-items: baseline;
          gap: 12px 16px;
          padding: 13px 18px;
          border-top: 1px solid ${C.line};
          text-decoration: none;
          color: ${C.ink};
          transition: background 140ms ease;
        }
        .art-wire-row:first-child { border-top: 0; }
        .art-wire-row:nth-child(even) { background: ${C.soft}; }
        .art-wire-row:hover { background: color-mix(in srgb, ${C.orangeTint} 30%, ${C.card}); }
        .art-clubs-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
          gap: 16px;
        }
        .art-club-panel {
          background: ${C.card};
          border: 1px solid ${C.line};
          border-top: 2px solid ${C.blue};
          border-radius: 6px;
          padding: 16px 18px;
          box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
        }
        @media (hover: hover) {
          .art-featured:hover, .art-card:hover { border-color: ${C.orangeBorder}; }
          .art-featured:hover .art-img-wrap img,
          .art-card:hover .art-img-wrap img { transform: scale(1.02); }
        }
        @media (prefers-reduced-motion: reduce) {
          .art-seg button, .art-nav button, .art-nav a, .art-featured, .art-card, .art-img-wrap img { transition: none; transform: none; }
        }
        @media (max-width: 899px) {
          .art-nav {
            display: flex;
            overflow-x: auto;
            gap: 4px;
            scroll-snap-type: x proximity;
            scrollbar-width: none;
          }
          .art-nav::-webkit-scrollbar { display: none; }
          .art-nav > div { display: flex; gap: 4px; flex: 0 0 auto; }
          .art-nav h2 { display: none; }
          .art-nav button, .art-nav a { width: auto; min-height: 44px; padding: 0 12px; scroll-snap-align: start; }
          .art-seg button { min-height: 40px; }
          .art-featured { grid-template-columns: minmax(0, 1fr); gap: 16px; padding: 15px; }
          .art-wire-row { grid-template-columns: minmax(0, 1fr); gap: 4px; }
        }
        @media (min-width: 900px) {
          .art-desk { grid-template-columns: 176px minmax(0, 1fr); gap: 16px; }
          .art-nav { position: sticky; top: 76px; max-height: calc(100vh - 96px); overflow-y: auto; }
        }
        @media (min-width: 1360px) {
          .art-desk { gap: 20px; }
        }
      `}</style>

      {/* Apple-White Editorial Command Header */}
      <header className="art-hdr">
        <div className="art-hdr-top">
          <div style={{ maxWidth: 760 }}>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orangeText }}>
              x9Lab Editorial · Research &amp; Breakdowns
            </div>
            <h1
              style={{
                margin: '4px 0 0',
                fontFamily: DISPLAY,
                fontSize: 'clamp(28px, 3.2vw, 38px)',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                lineHeight: 1.05,
                color: C.ink,
              }}
            >
              Articles &amp; Breakdowns
            </h1>
            <p style={{ margin: '6px 0 0', fontSize: 13.5, lineHeight: 1.5, color: C.body }}>
              Pitch-level reads, club trends, and player studies, each written around the numbers and the sample behind them.
            </p>
          </div>

          <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 340 }}>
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
                height: 44,
                padding: '0 12px 0 34px',
                borderRadius: 6,
                border: `1px solid ${C.lineStrong}`,
                background: C.card,
                color: C.ink,
                fontFamily: SANS,
                fontSize: 13.5,
                fontWeight: 600,
              }}
            />
          </div>
        </div>

        <div className="art-toolbar">
          <div style={{ fontSize: 12.5, color: C.body }}>
            <b style={{ color: C.ink }}>{filtered.length}</b> {filtered.length === 1 ? 'article' : 'articles'}
            {scope === 'league' ? ' · League-wide studies' : scope !== 'all' ? ` · Tagged ${scope}` : ' · All topics'}
            {scope !== 'all' || query ? (
              <button
                type="button"
                onClick={() => { setScope('all'); setQuery('') }}
                style={{ marginLeft: 10, border: 0, background: 'none', color: C.orangeText, fontWeight: 700, fontSize: 12, cursor: 'pointer', fontFamily: SANS }}
              >
                Clear filter
              </button>
            ) : null}
          </div>

          <div className="art-seg" role="group" aria-label="Article layout view">
            <button type="button" aria-pressed={view === 'magazine'} onClick={() => setView('magazine')}>Magazine</button>
            <button type="button" aria-pressed={view === 'wire'} onClick={() => setView('wire')}>Wire index</button>
            <button type="button" aria-pressed={view === 'clubs'} onClick={() => setView('clubs')}>By club</button>
          </div>
        </div>
      </header>

      {/* 2-Zone Lab Workspace */}
      <div className="art-desk">
        <nav className="art-nav" aria-label="Article filters and links">
          <div>
            <h2>Sections</h2>
            <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
              <span>All articles</span>
              <span style={{ fontSize: 11, color: C.mute }}>{articles.length}</span>
            </button>
            {leagueWideCount > 0 && (
              <button type="button" aria-pressed={scope === 'league'} onClick={() => setScope('league')}>
                <span>League-wide</span>
                <span style={{ fontSize: 11, color: C.mute }}>{leagueWideCount}</span>
              </button>
            )}
          </div>

          {clubCounts.length > 0 && (
            <div>
              <h2>By club</h2>
              {clubCounts.slice(0, 14).map(([code, count]) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={scope === code}
                  onClick={() => setScope(prev => (prev === code ? 'all' : code))}
                >
                  <span>{code}</span>
                  <span style={{ fontSize: 11, color: C.mute }}>{count}</span>
                </button>
              ))}
            </div>
          )}

          <div>
            <h2>Labs &amp; League</h2>
            <Link href="/mlb/stats">Leaderboards</Link>
            <Link href="/mlb">MLB overview</Link>
            <Link href="/mlb/scores">Scores</Link>
            <Link href="/mlb/lab/pitch-shape">Pitch Shape Lab</Link>
          </div>
        </nav>

        <div style={{ minWidth: 0 }}>
          {filtered.length === 0 ? (
            <div
              style={{
                background: C.card,
                border: `1px solid ${C.line}`,
                borderRadius: 6,
                padding: '40px 20px',
                textAlign: 'center',
                color: C.mute,
                fontSize: 14,
              }}
            >
              No articles match your current filter.{' '}
              <button
                type="button"
                onClick={() => {
                  setScope('all')
                  setQuery('')
                }}
                style={{ border: 0, background: 'none', color: C.orangeText, fontWeight: 700, cursor: 'pointer', fontFamily: SANS }}
              >
                Reset filters
              </button>
            </div>
          ) : view === 'wire' ? (
            /* VIEW 2: COMPACT WIRE INDEX */
            <div className="art-wire">
              {filtered.map(a => {
                const tag = a.team_tags.length >= 8 ? 'MLB Wide' : a.team_tags.slice(0, 3).join(' · ') || 'Analysis'
                return (
                  <Link key={a.id} href={`/articles/${a.slug}`} className="art-wire-row">
                    <span style={{ fontSize: 12, fontWeight: 600, color: C.mute }}>{formatDate(a.published_at)}</span>
                    <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: a.team_tags.length >= 8 ? C.orangeText : C.blueText }}>
                      {tag}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: C.ink, lineHeight: 1.3 }}>{a.title}</div>
                      {a.excerpt && <div style={{ fontSize: 13, color: C.body, marginTop: 3, lineHeight: 1.45 }}>{a.excerpt}</div>}
                      <div style={{ fontSize: 11.5, color: C.mute, marginTop: 4 }}>{a.author}</div>
                    </div>
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: C.orangeText, textAlign: 'right' }}>Read →</span>
                  </Link>
                )
              })}
            </div>
          ) : view === 'clubs' ? (
            /* VIEW 3: GROUPED BY CLUB */
            <div className="art-clubs-grid">
              {groupedByClub.leagueWide.length > 0 && (
                <section className="art-club-panel" style={{ borderTop: `2px solid ${C.orange}` }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', paddingBottom: 10, borderBottom: `1px solid ${C.line}` }}>
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orangeText }}>League-wide</div>
                      <h2 style={{ margin: '2px 0 0', fontSize: 16, fontWeight: 700, color: C.ink }}>MLB Studies</h2>
                    </div>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: C.mute }}>{groupedByClub.leagueWide.length}</span>
                  </div>
                  <div style={{ display: 'grid' }}>
                    {groupedByClub.leagueWide.map((a, idx) => (
                      <Link key={a.id} href={`/articles/${a.slug}`} style={{ display: 'block', padding: '10px 0', borderTop: idx === 0 ? 'none' : `1px solid ${C.line}`, textDecoration: 'none', color: C.ink }}>
                        <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.35 }}>{a.title}</div>
                        <div style={{ fontSize: 11.5, color: C.mute, marginTop: 3 }}>{formatDate(a.published_at)} · {a.author}</div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {groupedByClub.clubs.map(g => (
                <section
                  key={g.code}
                  className="art-club-panel"
                  style={{
                    borderColor: `color-mix(in srgb, ${g.primaryColor} 36%, ${C.line})`,
                    borderTop: `3px solid ${g.primaryColor}`,
                    background: `linear-gradient(135deg, color-mix(in srgb, ${g.primaryColor} 15%, ${C.card}) 0%, color-mix(in srgb, ${g.primaryColor} 6%, ${C.card}) 100%)`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 10, borderBottom: `1px solid color-mix(in srgb, ${g.primaryColor} 20%, ${C.line})` }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      {g.teamId ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={teamLogoUrl(g.teamId)} alt="" width={30} height={30} style={{ width: 30, height: 30, objectFit: 'contain', flexShrink: 0 }} />
                      ) : null}
                      <div>
                        {g.slug ? (
                          <Link href={`/mlb/teams/${g.slug}`} style={{ fontSize: 15, fontWeight: 700, color: C.ink, textDecoration: 'none' }}>{g.name}</Link>
                        ) : (
                          <span style={{ fontSize: 15, fontWeight: 700, color: C.ink }}>{g.name}</span>
                        )}
                      </div>
                    </div>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: C.blueText }}>{g.items.length} {g.items.length === 1 ? 'study' : 'studies'}</span>
                  </div>
                  <div style={{ display: 'grid' }}>
                    {g.items.map((a, idx) => (
                      <Link key={a.id} href={`/articles/${a.slug}`} style={{ display: 'block', padding: '10px 0', borderTop: idx === 0 ? 'none' : `1px solid ${C.line}`, textDecoration: 'none', color: C.ink }}>
                        <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.35 }}>{a.title}</div>
                        <div style={{ fontSize: 11.5, color: C.mute, marginTop: 3 }}>{formatDate(a.published_at)} · {a.author}</div>
                      </Link>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            /* VIEW 1: MAGAZINE (Lead Story + Full-Width Fluid Grid) */
            <>
              {featured && (() => {
                const featTeam = teamMetaOf(featured.team_tags)
                const featCol = featTeam?.primary_color ?? null
                return (
                <Link
                  href={`/articles/${featured.slug}`}
                  className="art-featured"
                  data-noimg={!featured.hero_image}
                  style={featCol ? {
                    borderColor: `color-mix(in srgb, ${featCol} 36%, ${C.line})`,
                    borderTop: `3px solid ${featCol}`,
                    background: `linear-gradient(135deg, color-mix(in srgb, ${featCol} 14%, ${C.card}) 0%, color-mix(in srgb, ${featCol} 5%, ${C.card}) 100%)`,
                  } : undefined}
                >
                  {featured.hero_image && (
                    <div className="art-img-wrap" style={{ borderRadius: 6, border: `1px solid ${C.line}` }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={featured.hero_image}
                        alt=""
                        style={{ height: 320, width: '100%' }}
                      />
                    </div>
                  )}

                  <div style={{ padding: '4px 4px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: 10.5, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                      {featTeam && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={teamLogoUrl(featTeam.id)} alt="" width={20} height={20} style={{ width: 20, height: 20, objectFit: 'contain', flexShrink: 0 }} />
                      )}
                      <span style={{ color: C.orangeText }}>Latest Breakdown</span>
                      {featured.team_tags.length > 0 && (
                        <>
                          <span style={{ color: C.lineStrong }}>·</span>
                          <span style={{ color: C.blueText }}>
                            {featured.team_tags.length >= 8
                              ? 'MLB League-Wide'
                              : featured.team_tags.slice(0, 4).join(' · ')}
                          </span>
                        </>
                      )}
                    </div>

                    <h2
                      style={{
                        margin: '0 0 10px',
                        fontFamily: DISPLAY,
                        fontWeight: 800,
                        fontSize: 'clamp(22px, 2.4vw, 30px)',
                        letterSpacing: '-0.02em',
                        lineHeight: 1.12,
                        color: C.ink,
                      }}
                    >
                      {featured.title}
                    </h2>

                    {featured.excerpt && (
                      <p style={{ margin: '0 0 14px', fontSize: 14.5, lineHeight: 1.55, color: C.body }}>
                        {featured.excerpt}
                      </p>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 12, borderTop: `1px solid ${C.line}` }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: C.mute }}>
                        {featured.author} · {formatDate(featured.published_at)}
                      </span>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: C.orangeText }}>
                        Read breakdown →
                      </span>
                    </div>
                  </div>
                </Link>
                )
              })()}

              {rest.length > 0 && (
                <div className="art-grid">
                  {rest.map(a => {
                    const cardTeam = teamMetaOf(a.team_tags)
                    const cardCol = cardTeam?.primary_color ?? null
                    return (
                    <Link
                      key={a.id}
                      href={`/articles/${a.slug}`}
                      className="art-card"
                      style={cardCol ? {
                        borderColor: `color-mix(in srgb, ${cardCol} 34%, ${C.line})`,
                        borderTop: `3px solid ${cardCol}`,
                        background: `linear-gradient(135deg, color-mix(in srgb, ${cardCol} 13%, ${C.card}) 0%, color-mix(in srgb, ${cardCol} 5%, ${C.card}) 100%)`,
                      } : undefined}
                    >
                      {a.hero_image && (
                        <div className="art-img-wrap" style={{ borderBottom: `1px solid ${C.line}` }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={a.hero_image} alt="" style={{ height: 185, width: '100%' }} />
                        </div>
                      )}

                      <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                        {a.team_tags.length > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.blueText, marginBottom: 6 }}>
                            {cardTeam && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={teamLogoUrl(cardTeam.id)} alt="" width={18} height={18} style={{ width: 18, height: 18, objectFit: 'contain', flexShrink: 0 }} />
                            )}
                            <span>
                              {a.team_tags.length >= 8
                                ? 'MLB · League-Wide'
                                : a.team_tags.slice(0, 4).join(' · ')}
                            </span>
                          </div>
                        )}

                        <h3
                          style={{
                            margin: '0 0 8px',
                            fontFamily: DISPLAY,
                            fontWeight: 700,
                            fontSize: 17,
                            letterSpacing: '-0.015em',
                            lineHeight: 1.25,
                            color: C.ink,
                          }}
                        >
                          {a.title}
                        </h3>

                        {a.excerpt && (
                          <p style={{ margin: '0 0 14px', fontSize: 13.5, lineHeight: 1.5, color: C.body, flex: 1 }}>
                            {a.excerpt}
                          </p>
                        )}

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 10, borderTop: `1px solid ${C.line}`, marginTop: 'auto' }}>
                          <span style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
                            {a.author} · {formatDate(a.published_at)}
                          </span>
                          <span style={{ fontSize: 12, fontWeight: 700, color: C.orangeText }}>Read →</span>
                        </div>
                      </div>
                    </Link>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
