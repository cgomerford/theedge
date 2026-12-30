/**
 * JSON-LD structured data helpers. Server components: the markup is in the HTML.
 *
 *   <SiteSchema />                  Organization + WebSite   (root layout)
 *   <BreadcrumbSchema items />      BreadcrumbList           (every public page)
 *   <PersonSchema />                player pages (no image)
 *   <SportsTeamSchema />            team pages
 *   <SportsEventSchema />           game, scout-report and postgame pages
 *   <FAQSchema />                   /faq
 *   <DatasetSchema />               league landscape pages and the stats leaderboards
 *   <ItemListSchema />              a ranked list a page shows (the stats leaderboards' top rows)
 *
 * No Product or Offer schema, and no logo image.
 */

import { buildOrganizationJsonLd } from '@/lib/seo/news'
import { SITE_NAME, SITE_URL } from '@/lib/site'

function JsonLd({ data }: { data: Record<string, unknown> }) {
  // "<" is escaped so a stray "</script>" in a name can never close the tag.
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  )
}

export function SiteSchema() {
  return (
    <>
      <JsonLd data={buildOrganizationJsonLd()} />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: SITE_NAME,
          url: SITE_URL,
          potentialAction: {
            '@type': 'SearchAction',
            target: `${SITE_URL}/mlb/ask?q={search_term_string}`,
            'query-input': 'required name=search_term_string',
          },
        }}
      />
    </>
  )
}

export function BreadcrumbSchema({ items }: { items: { name: string; path: string }[] }) {
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items.map((it, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: it.name,
          item: SITE_URL + it.path,
        })),
      }}
    />
  )
}

export function PersonSchema({
  name,
  path,
  teamName,
  position,
  mlbId,
}: {
  name: string
  path: string
  teamName?: string | null
  position?: string | null
  mlbId?: number | null
}) {
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': 'Person',
        name,
        url: SITE_URL + path,
        jobTitle: position ? `MLB ${position}` : 'Baseball player',
        ...(teamName ? { affiliation: { '@type': 'SportsTeam', name: teamName } } : {}),
        ...(mlbId ? { sameAs: [`https://www.mlb.com/player/${mlbId}`] } : {}),
      }}
    />
  )
}

export function SportsTeamSchema({ name, path }: { name: string; path: string }) {
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': 'SportsTeam',
        name,
        sport: 'Baseball',
        url: SITE_URL + path,
        memberOf: { '@type': 'SportsOrganization', name: 'Major League Baseball' },
      }}
    />
  )
}

export function SportsEventSchema({
  homeTeam,
  awayTeam,
  gameDate,
  venue,
  path,
}: {
  homeTeam: string
  awayTeam: string
  gameDate?: string | null // ISO
  venue?: string | null
  path: string
}) {
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': 'SportsEvent',
        name: `${awayTeam} at ${homeTeam}`,
        sport: 'Baseball',
        url: SITE_URL + path,
        ...(gameDate ? { startDate: gameDate } : {}),
        ...(venue ? { location: { '@type': 'StadiumOrArena', name: venue } } : {}),
        homeTeam: { '@type': 'SportsTeam', name: homeTeam },
        awayTeam: { '@type': 'SportsTeam', name: awayTeam },
      }}
    />
  )
}

/** A free game played in the browser (/called-shot). Only facts the page shows: no ratings, because there are none. */
export function VideoGameSchema({ name, description, path, image }: { name: string; description: string; path: string; image: string }) {
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': ['VideoGame', 'WebApplication'],
        name, description, url: SITE_URL + path, image: SITE_URL + image,
        applicationCategory: 'GameApplication', operatingSystem: 'Any', gamePlatform: 'Web browser', genre: ['Sports', 'Daily puzzle'], playMode: 'SinglePlayer', inLanguage: 'en', isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
      }}
    />
  )
}

export function FAQSchema({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: items.map(it => ({
          '@type': 'Question',
          name: it.question,
          acceptedAnswer: { '@type': 'Answer', text: it.answer },
        })),
      }}
    />
  )
}

/** Dataset: league landscape pages (/mlb and the minor-league pages). dateModified must match the "updated" date shown on the page. */
export function DatasetSchema({ name, description, path, dateModified, temporalCoverage, keywords }: {
  name: string; description: string; path: string; dateModified: string | null; temporalCoverage: string; keywords: string[]
}) {
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': 'Dataset',
        name,
        description,
        url: SITE_URL + path,
        keywords,
        temporalCoverage,
        isAccessibleForFree: true,
        creator: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
        ...(dateModified ? { dateModified } : {}),
        isBasedOn: 'https://statsapi.mlb.com',
      }}
    />
  )
}

/** ItemList: the first rows of a ranked list the page actually shows, in the order shown. Each item names a page of ours; nothing here is on the page unlisted. */
export function ItemListSchema({ name, items }: { name: string; items: { name: string; path: string }[] }) {
  if (items.length === 0) return null
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name,
        itemListOrder: 'https://schema.org/ItemListOrderDescending',
        numberOfItems: items.length,
        itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, url: SITE_URL + it.path })),
      }}
    />
  )
}
