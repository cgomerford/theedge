// src/components/Breadcrumbs.tsx
//
// The visible breadcrumb trail. A server component, so the links are in the first HTML. It takes the same { name, path } items the page hands to BreadcrumbSchema, so the trail a visitor
// sees and the structured data a crawler reads can never disagree. The last item is the current page: shown as text (aria-current), not a link.
// Same width and side padding as the product pages (1800px, 32px; 16px on a phone), warm hairline colours, Red Hat Display through the page's font variable.
import Link from 'next/link'

export type Crumb = { name: string; path: string }

export default function Breadcrumbs({ items }: { items: Crumb[] }) {
  if (items.length < 2) return null
  return (
    <nav aria-label="Breadcrumb" className="x9-crumbs">
      <style>{`
        .x9-crumbs{max-width:1800px;margin:0 auto;box-sizing:border-box;padding:12px 32px 0;font-family:var(--font-redhat),system-ui,sans-serif;font-size:13px;line-height:1.4;color:#7B7266}
        .x9-crumbs ol{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;align-items:center;gap:2px 0}
        .x9-crumbs li{display:inline-flex;align-items:center;min-width:0}
        .x9-crumbs li+li::before{content:"/";margin:0 8px;color:#B5AC9D}
        .x9-crumbs a{color:#C83B0E;font-weight:600;text-decoration:none;display:inline-flex;align-items:center;min-height:28px}
        .x9-crumbs a:hover{text-decoration:underline}
        .x9-crumbs [aria-current]{color:#5B5347;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60vw}
        @media (max-width:720px){.x9-crumbs{padding:10px 16px 0}.x9-crumbs a{min-height:44px}}
      `}</style>
      <ol>
        {items.map((c, i) => (
          <li key={c.path + i}>
            {i === items.length - 1 ? <span aria-current="page">{c.name}</span> : <Link href={c.path}>{c.name}</Link>}
          </li>
        ))}
      </ol>
    </nav>
  )
}
