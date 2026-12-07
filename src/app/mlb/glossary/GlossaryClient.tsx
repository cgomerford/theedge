'use client'

// src/app/mlb/glossary/GlossaryClient.tsx
//
// Searchable, deep-linkable MLB Stats Glossary matching the unified About &
// Methodology suite (/about, /why-edge, /how-it-works, /mlb/glossary).
// Preserves ?stat=<slug> and ?category= deep links and StatVisual diagrams.

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { ChevronDown, Search } from 'lucide-react'
import SiteHeader from '@/components/SiteHeader'
import { AboutFreeCta, AboutHeader } from '@/components/about/AboutSuiteChrome'
import { StatVisual } from '@/components/glossary/StatDiagrams'
import { GLOSSARY_STATS, CATEGORY_LABEL, getStatBySlug, type StatCategory, type GlossaryStat } from '@/lib/stats-glossary'
import { C, SANS } from '@/components/team/ui'

const NAVY = '#0D3B66'

function StatCard({
  stat,
  isOpen,
  onToggle,
  registerRef,
}: {
  stat: GlossaryStat
  isOpen: boolean
  onToggle: () => void
  registerRef: (el: HTMLDivElement | null) => void
}) {
  return (
    <div
      ref={registerRef}
      id={`stat-${stat.slug}`}
      className="gl-card"
      data-open={isOpen}
      style={{
        background: C.surface,
        border: `1px solid ${isOpen ? C.orangeBorder : C.line}`,
        borderRadius: 12,
        boxShadow: isOpen ? '0 8px 24px rgba(92, 68, 42, 0.07)' : '0 2px 10px rgba(92, 68, 42, 0.025)',
        transition: 'border-color 150ms ease, box-shadow 150ms ease',
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          textAlign: 'left',
          padding: '15px 18px',
          background: 'transparent',
          border: 0,
          cursor: 'pointer',
          fontFamily: SANS,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 15.5, fontWeight: 800, color: C.ink }}>{stat.name}</span>
            <span
              style={{
                fontSize: 10,
                fontWeight: 800,
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                padding: '2px 7px',
                borderRadius: 4,
                background: stat.category === 'statcast' ? C.orangeTint : C.cream,
                color: stat.category === 'statcast' ? C.orangeText : NAVY,
                border: `1px solid ${stat.category === 'statcast' ? C.orangeBorder : C.line}`,
              }}
            >
              {stat.category === 'statcast' ? 'Statcast / Adv' : 'Standard'}
            </span>
          </div>
          <div style={{ fontSize: 13, color: C.mute, marginTop: 3, lineHeight: 1.45 }}>{stat.shortDef}</div>
        </div>
        <ChevronDown
          size={18}
          color={isOpen ? C.orangeText : C.mute}
          aria-hidden="true"
          style={{
            flexShrink: 0,
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 180ms cubic-bezier(0.23, 1, 0.32, 1)',
          }}
        />
      </button>

      {isOpen && (
        <div style={{ padding: '0 18px 18px', borderTop: `1px solid ${C.line}`, paddingTop: 14 }}>
          <div className="gl-body-grid">
            <div>
              <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.6, color: C.ink }}>{stat.detail}</p>
              <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderLeft: `3px solid ${C.orange}`, borderRadius: 8, padding: '10px 12px' }}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 4 }}>
                  How much to trust it
                </div>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: C.body }}>{stat.trust}</p>
              </div>
              {stat.usedIn && stat.usedIn.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute, marginBottom: 4 }}>
                    Where this appears on x9Lab
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 3, fontSize: 12.5, color: C.body }}>
                    {stat.usedIn.map(u => (
                      <li key={u}>{u}</li>
                    ))}
                  </ul>
                </div>
              )}
              {stat.seeAlso && stat.seeAlso.length > 0 && (
                <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {stat.seeAlso.map(slug => {
                    const related = getStatBySlug(slug)
                    if (!related) return null
                    return (
                      <a
                        key={slug}
                        href={`#stat-${slug}`}
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          padding: '4px 9px',
                          borderRadius: 6,
                          border: `1px solid ${C.lineStrong}`,
                          background: C.cream,
                          color: NAVY,
                          textDecoration: 'none',
                        }}
                      >
                        {related.name} →
                      </a>
                    )
                  })}
                </div>
              )}
            </div>

            {stat.visual !== 'none' && (
              <div>
                <StatVisual visual={stat.visual} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function GlossaryPageInner() {
  const searchParams = useSearchParams()
  const router = useRouter()

  const initialCategory = searchParams.get('category') as StatCategory | null
  const initialStat = searchParams.get('stat')

  const [category, setCategory] = useState<StatCategory>(
    initialCategory === 'standard' || initialCategory === 'statcast'
      ? initialCategory
      : initialStat
        ? (getStatBySlug(initialStat)?.category ?? 'statcast')
        : 'statcast',
  )
  const [query, setQuery] = useState('')
  const [openSlug, setOpenSlug] = useState<string | null>(initialStat ?? GLOSSARY_STATS.find(s => s.category === 'statcast')?.slug ?? null)

  const cardRefs = useRef(new Map<string, HTMLDivElement>())
  const didDeepLink = useRef(false)

  useEffect(() => {
    if (didDeepLink.current || !initialStat) return
    didDeepLink.current = true
    const el = cardRefs.current.get(initialStat)
    if (el) {
      requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }))
    }
  }, [initialStat])

  const stdCount = GLOSSARY_STATS.filter(s => s.category === 'standard').length
  const scCount = GLOSSARY_STATS.filter(s => s.category === 'statcast').length

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q) {
      return GLOSSARY_STATS.filter(s => s.name.toLowerCase().includes(q) || s.shortDef.toLowerCase().includes(q) || s.detail.toLowerCase().includes(q))
    }
    return GLOSSARY_STATS.filter(s => s.category === category)
  }, [category, query])

  const switchCategory = (c: StatCategory) => {
    setCategory(c)
    setQuery('')
    router.replace(`/mlb/glossary?category=${c}`, { scroll: false })
  }

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, overflowX: 'clip', fontFamily: SANS }}>
      <SiteHeader variant="page" />

      <div className="gl-shell">
        <style>{`
          .gl-shell {
            max-width: 1200px;
            width: 100%;
            box-sizing: border-box;
            margin: 0 auto;
            padding: 20px 16px 84px;
          }
          .gl-toolbar {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            margin-bottom: 16px;
          }
          .gl-body-grid {
            display: grid;
            grid-template-columns: minmax(0, 1fr) 260px;
            gap: 18px;
            align-items: start;
          }
          @media (min-width: 1024px) {
            .gl-shell { padding: 24px 28px 88px; }
          }
          @media (max-width: 760px) {
            .gl-body-grid { grid-template-columns: minmax(0, 1fr); }
          }
        `}</style>

        <AboutHeader
          active="glossary"
          eyebrow="Reference · Baseball Metrics Explained"
          title="MLB Stats Glossary"
          subtitle="Every standard, Statcast, and advanced metric surfaced on x9Lab — what it measures, how much credence to place in it, and a visual diagram of how it is calculated."
          metrics={[
            { label: 'Total Terms', stat: String(GLOSSARY_STATS.length), sub: 'Plain-English entries' },
            { label: 'Statcast / Adv', stat: String(scCount), sub: 'Tracking & expected stats' },
            { label: 'Standard Stats', stat: String(stdCount), sub: 'Official box-score stats' },
            { label: 'Visual Guides', stat: 'Built-in', sub: 'Diagrams & trust notes' },
          ]}
        />

        {/* Category Switcher + Search */}
        <div className="gl-toolbar">
          <div style={{ display: 'inline-flex', gap: 4, padding: 3, borderRadius: 9, background: C.surface, border: `1px solid ${C.line}` }}>
            {(['statcast', 'standard'] as StatCategory[]).map(c => (
              <button
                key={c}
                type="button"
                onClick={() => switchCategory(c)}
                style={{
                  border: 0,
                  borderRadius: 7,
                  padding: '8px 14px',
                  minHeight: 36,
                  fontFamily: SANS,
                  fontSize: 12.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                  background: category === c && !query ? C.orangeTint : 'transparent',
                  color: category === c && !query ? C.orangeText : C.body,
                }}
              >
                {CATEGORY_LABEL[c]} ({c === 'statcast' ? scCount : stdCount})
              </button>
            ))}
          </div>

          <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 320 }}>
            <Search size={14} color={C.mute} aria-hidden="true" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search all metrics (e.g. xwOBA, Barrel, FIP)…"
              aria-label="Search glossary terms"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                height: 38,
                padding: '0 12px 0 34px',
                borderRadius: 8,
                border: `1px solid ${C.lineStrong}`,
                background: C.surface,
                color: C.ink,
                fontFamily: SANS,
                fontSize: 13,
                fontWeight: 600,
              }}
            />
          </div>
        </div>

        {/* Term Cards */}
        <div style={{ display: 'grid', gap: 10 }}>
          {filtered.length === 0 ? (
            <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: 28, textAlign: 'center', fontSize: 14, color: C.mute }}>
              No glossary entries match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map(stat => (
              <StatCard
                key={stat.slug}
                stat={stat}
                isOpen={openSlug === stat.slug}
                onToggle={() => setOpenSlug(openSlug === stat.slug ? null : stat.slug)}
                registerRef={el => {
                  if (el) cardRefs.current.set(stat.slug, el)
                  else cardRefs.current.delete(stat.slug)
                }}
              />
            ))
          )}
        </div>

        <AboutFreeCta
          headline="See every metric live across 30 MLB clubs"
          body="Open the MLB League Command Desk, inspect Statcast leaderboards, or run plain-English queries in Ask the Stats with a free x9Lab account."
        />
      </div>
    </main>
  )
}

export default function GlossaryClient() {
  return (
    <Suspense fallback={<main style={{ minHeight: '100vh', background: C.cream }} />}>
      <GlossaryPageInner />
    </Suspense>
  )
}
