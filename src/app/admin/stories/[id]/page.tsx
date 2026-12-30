// src/app/admin/stories/[id]/page.tsx

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getStoryDraftById, listStoryRevisions } from '@/lib/count-stories/store'
import StoryEditorClient from '@/components/admin/count-stories/StoryEditorClient'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Edit Count Story - Admin - x9Lab',
  robots: { index: false, follow: false },
}

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function CountStoryEditorPage({ params }: PageProps) {
  const { id } = await params
  const draft = await getStoryDraftById(id)

  if (!draft) {
    // Check if it's a valid UUID vs missing record
    if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 20px', fontFamily: "'Red Hat Display', sans-serif" }}>
        <h1 style={{ fontSize: 24, marginBottom: 8 }}>Story draft not found</h1>
        <p style={{ color: '#6b6b66', marginBottom: 16 }}>
          This draft may have been deleted or the <code>story_drafts</code> table has not been migrated yet.
        </p>
        <Link href="/admin/stories" style={{ color: '#FF5722', fontWeight: 700 }}>
          ← Back to Count Stories
        </Link>
      </main>
    )
  }

  const revisions = await listStoryRevisions(draft.id)

  return <StoryEditorClient initialDraft={draft} initialRevisions={revisions} />
}
