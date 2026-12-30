// src/app/admin/stories/page.tsx

import Link from 'next/link'
import XMark from '@/components/XMark'
import { css } from '@/app/admin/admin-css'
import { listStoryDrafts } from '@/lib/count-stories/store'
import StoriesListClient from '@/components/admin/count-stories/StoriesListClient'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Count Stories - Admin - x9Lab',
  robots: { index: false, follow: false },
}

export default async function CountStoriesListPage() {
  const { drafts, migrationMissing, error } = await listStoryDrafts()

  return (
    <main className="admin">
      <style>{css}</style>
      <div className="wrap" style={{ maxWidth: 1180 }}>
        <div className="topbar">
          <div className="brand">
            <Link href="/admin" style={{ color: 'inherit', textDecoration: 'none' }}>
              X9LAB <span className="sub">/ admin</span>
            </Link>{' '}
            <span className="sub">/ Count Stories</span>
          </div>
          <div className="topmeta">4-page X stories · 1080x1350 (2x PNG)</div>
        </div>

        <section className="sec card">
          <div className="sechead">
            <span className="glyph"><XMark /></span>
            <h2>Count Stories</h2>
            <span className="tag">Drafts &amp; Assistant Imports</span>
          </div>
          <StoriesListClient
            initialDrafts={drafts}
            migrationMissing={migrationMissing}
            initialError={error}
          />
        </section>
      </div>
    </main>
  )
}
