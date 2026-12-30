'use client'

// src/components/admin/count-stories/StoriesListClient.tsx
//
// Admin drafts index for /admin/stories: list, create (with starting layout preset),
// import JSON (with safe merge when slug matches), seed sample draft, duplicate, and delete.

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { StoryDraftSummary, StoryLayoutPreset } from '@/lib/count-stories/schema'

const LAYOUT_OPTIONS: { key: StoryLayoutPreset; label: string; note: string }[] = [
  { key: 'data-led', label: 'Data-led', note: 'Hero metric + full chart + compact KPIs' },
  { key: 'balanced', label: 'Balanced', note: 'Half visual, half writing (default)' },
  { key: 'writing-led', label: 'Writing-led', note: 'One anchor number + several paragraphs' },
]

function formatTimestamp(iso: string): string {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function StoriesListClient({
  initialDrafts,
  migrationMissing,
  initialError,
}: {
  initialDrafts: StoryDraftSummary[]
  migrationMissing: boolean
  initialError?: string
}) {
  const router = useRouter()
  const [drafts, setDrafts] = useState<StoryDraftSummary[]>(initialDrafts)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError ?? '')
  const [notice, setNotice] = useState('')

  // New draft drawer state
  const [showNew, setShowNew] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newTopic, setNewTopic] = useState('')
  const [newLayout, setNewLayout] = useState<StoryLayoutPreset>('balanced')

  // Import JSON drawer state
  const [showImport, setShowImport] = useState(false)
  const [importText, setImportText] = useState('')

  // Delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  async function refreshList() {
    const res = await fetch('/api/admin/stories', { cache: 'no-store' })
    const data = await res.json()
    if (res.ok && Array.isArray(data.drafts)) {
      setDrafts(data.drafts)
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/admin/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTitle.trim() || 'Untitled Count Story',
          topic: newTopic.trim(),
          layout: newLayout,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not create draft')
      router.push(`/admin/stories/${data.draft.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create draft')
    } finally {
      setBusy(false)
    }
  }

  async function handleSeedSample() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/admin/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed-sample' }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not seed sample draft')
      await refreshList()
      setNotice(`Ready: "${data.draft.title}"`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not seed sample draft')
    } finally {
      setBusy(false)
    }
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault()
    if (!importText.trim()) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/admin/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'import', json: importText }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Invalid JSON')
      setShowImport(false)
      setImportText('')
      if (data.merged) {
        setNotice(
          `Merged into existing draft "${data.draft.title}" (${data.conflicts?.length ?? 0} conflict(s) preserved as George's edits).`,
        )
      }
      router.push(`/admin/stories/${data.draft.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleDuplicate(id: string) {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/stories/${id}/duplicate`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Duplicate failed')
      await refreshList()
      setNotice(`Duplicated as "${data.draft.title}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Duplicate failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(id: string) {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/stories/${id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Delete failed')
      setConfirmDeleteId(null)
      setDrafts(prev => prev.filter(d => d.id !== id))
      setNotice('Draft deleted.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {migrationMissing && (
        <div
          style={{
            border: '1px solid #FF5722',
            background: '#FFF7F4',
            padding: '14px 16px',
            borderRadius: 6,
            fontSize: 13,
            lineHeight: 1.55,
          }}
        >
          <strong>Database migration needed:</strong> run{' '}
          <code>supabase/migrations/20261230150000_story_drafts.sql</code> against GCP Cloud SQL (<code>x9lab-db</code>) to create{' '}
          <code>story_drafts</code> and <code>story_draft_revisions</code> (and seed &ldquo;0-0: the first pitch&rdquo;).
        </div>
      )}

      {error && !migrationMissing && (
        <div style={{ border: '1px solid #C83B0E', background: '#FFF7F4', color: '#9A2B08', padding: '10px 14px', borderRadius: 6, fontSize: 13 }}>
          {error}
        </div>
      )}

      {notice && (
        <div style={{ border: '1px solid #1A1A1A22', background: '#FAF8F3', color: '#1A1A1A', padding: '10px 14px', borderRadius: 6, fontSize: 13 }}>
          {notice}
        </div>
      )}

      {/* Action Bar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            disabled={busy || migrationMissing}
            onClick={() => { setShowNew(v => !v); setShowImport(false) }}
            style={btnPrimary}
          >
            + New story
          </button>
          <button
            type="button"
            disabled={busy || migrationMissing}
            onClick={() => { setShowImport(v => !v); setShowNew(false) }}
            style={btnSecondary}
          >
            Import JSON
          </button>
          {!drafts.some(d => d.slug === '0-0-the-first-pitch') && (
            <button
              type="button"
              disabled={busy || migrationMissing}
              onClick={handleSeedSample}
              style={btnSecondary}
            >
              Seed &ldquo;0-0: the first pitch&rdquo;
            </button>
          )}
        </div>
        <div style={{ fontSize: 12, color: '#6b6b66' }}>
          {drafts.length} {drafts.length === 1 ? 'draft' : 'drafts'} · Schema docs: <code>docs/count-stories-schema.md</code>
        </div>
      </div>

      {/* New Draft Form */}
      {showNew && (
        <form onSubmit={handleCreate} style={panelBox}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>Create a new 4-page Count Story</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <label style={fieldLabel}>
              <span>Title</span>
              <input
                type="text"
                required
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder="e.g. 0-2: when hitters protect"
                style={textInput}
              />
            </label>
            <label style={fieldLabel}>
              <span>Topic (optional)</span>
              <input
                type="text"
                value={newTopic}
                onChange={e => setNewTopic(e.target.value)}
                placeholder="e.g. Two-strike chase & whiff"
                style={textInput}
              />
            </label>
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#6b6b66', marginBottom: 8 }}>
              Starting layout
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
              {LAYOUT_OPTIONS.map(opt => {
                const active = newLayout === opt.key
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setNewLayout(opt.key)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 6,
                      border: `1px solid ${active ? '#FF5722' : '#1A1A1A22'}`,
                      background: active ? '#FFF7F4' : '#FFFFFF',
                      cursor: 'pointer',
                      font: 'inherit',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13.5, color: active ? '#C83B0E' : '#1A1A1A' }}>{opt.label}</div>
                    <div style={{ fontSize: 12, color: '#6b6b66', marginTop: 2 }}>{opt.note}</div>
                  </button>
                )
              })}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" disabled={busy} style={btnPrimary}>
              {busy ? 'Creating...' : 'Create draft'}
            </button>
            <button type="button" onClick={() => setShowNew(false)} style={btnSecondary}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Import JSON Form */}
      {showImport && (
        <form onSubmit={handleImport} style={panelBox}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>Import Count Story JSON</div>
          <div style={{ fontSize: 12.5, color: '#6b6b66' }}>
            Paste either a full draft envelope (<code>{'{ title, slug, post_text, content }'}</code>) or a bare{' '}
            <code>StoryContent</code> JSON object. If the slug matches an existing draft, your edited blocks stay intact.
          </div>
          <textarea
            value={importText}
            onChange={e => setImportText(e.target.value)}
            placeholder='{"title": "0-0: the first pitch", "slug": "0-0-the-first-pitch", "content": {"schemaVersion": 1, ...}}'
            rows={10}
            style={{ ...textInput, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12 }}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <button type="submit" disabled={busy || !importText.trim()} style={btnPrimary}>
              {busy ? 'Validating & Importing...' : 'Validate & Import'}
            </button>
            <label style={{ ...btnSecondary, display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
              Load .json file
              <input
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={async e => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  setImportText(await file.text())
                }}
              />
            </label>
            <button type="button" onClick={() => setShowImport(false)} style={btnSecondary}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Drafts Table */}
      {drafts.length === 0 ? (
        <div className="empty">
          No Count Stories drafts yet. Create one above, import JSON from your assistant, or seed &ldquo;0-0: the first pitch&rdquo;.
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #1A1A1A22', textAlign: 'left', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#6b6b66' }}>
                <th style={{ padding: '10px 8px 10px 0' }}>Story</th>
                <th style={{ padding: '10px 8px' }}>Status</th>
                <th style={{ padding: '10px 8px' }}>Created by</th>
                <th style={{ padding: '10px 8px' }}>Pages / Rev</th>
                <th style={{ padding: '10px 8px' }}>Last edited</th>
                <th style={{ padding: '10px 0 10px 8px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {drafts.map(d => (
                <tr key={d.id} style={{ borderBottom: '1px solid #1A1A1A14' }}>
                  <td style={{ padding: '14px 8px 14px 0' }}>
                    <Link
                      href={`/admin/stories/${d.id}`}
                      style={{ fontWeight: 700, fontSize: 15, color: '#1A1A1A', textDecoration: 'none' }}
                    >
                      {d.title}
                    </Link>
                    <div style={{ fontSize: 12, color: '#6b6b66', marginTop: 2 }}>
                      {d.series}{d.topic ? ` · ${d.topic}` : ''} · <code>{d.slug}</code>
                    </div>
                  </td>
                  <td style={{ padding: '14px 8px' }}>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: d.status === 'final' ? '#C83B0E' : d.status === 'edited' ? '#1A1A1A' : '#6b6b66',
                      }}
                    >
                      {d.status}
                    </span>
                  </td>
                  <td style={{ padding: '14px 8px', color: '#4B4842', textTransform: 'capitalize' }}>
                    {d.source}
                  </td>
                  <td style={{ padding: '14px 8px', color: '#4B4842', fontVariantNumeric: 'tabular-nums' }}>
                    {d.page_count}p · r{d.revision}
                  </td>
                  <td style={{ padding: '14px 8px', color: '#6b6b66', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    {formatTimestamp(d.updated_at)}
                  </td>
                  <td style={{ padding: '14px 0 14px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {confirmDeleteId === d.id ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 12, color: '#9A2B08', fontWeight: 700 }}>Delete?</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(d.id)}
                          style={{ ...btnInline, color: '#FFFFFF', background: '#C83B0E', borderColor: '#C83B0E' }}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          style={btnInline}
                        >
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <Link href={`/admin/stories/${d.id}`} style={{ ...btnInline, textDecoration: 'none', color: '#1A1A1A', fontWeight: 700 }}>
                          Edit
                        </Link>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDuplicate(d.id)}
                          style={btnInline}
                        >
                          Duplicate
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteId(d.id)}
                          style={{ ...btnInline, color: '#9A2B08' }}
                        >
                          Delete
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const panelBox: React.CSSProperties = {
  border: '1px solid #1A1A1A1A',
  background: '#FAF8F3',
  borderRadius: 8,
  padding: 16,
  display: 'grid',
  gap: 12,
}

const fieldLabel: React.CSSProperties = {
  display: 'grid',
  gap: 5,
  fontSize: 12,
  fontWeight: 700,
  color: '#4B4842',
}

const textInput: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '9px 11px',
  borderRadius: 6,
  border: '1px solid #1A1A1A26',
  background: '#FFFFFF',
  fontSize: 13.5,
  fontFamily: 'inherit',
  color: '#1A1A1A',
}

const btnPrimary: React.CSSProperties = {
  minHeight: 38,
  padding: '0 15px',
  borderRadius: 6,
  border: '1px solid #1A1A1A',
  background: '#1A1A1A',
  color: '#FFFFFF',
  fontSize: 13,
  fontWeight: 700,
  fontFamily: 'inherit',
  cursor: 'pointer',
}

const btnSecondary: React.CSSProperties = {
  minHeight: 38,
  padding: '0 14px',
  borderRadius: 6,
  border: '1px solid #1A1A1A28',
  background: '#FFFFFF',
  color: '#1A1A1A',
  fontSize: 13,
  fontWeight: 600,
  fontFamily: 'inherit',
  cursor: 'pointer',
}

const btnInline: React.CSSProperties = {
  minHeight: 30,
  padding: '0 10px',
  borderRadius: 5,
  border: '1px solid #1A1A1A22',
  background: '#FFFFFF',
  color: '#4B4842',
  fontSize: 12,
  fontWeight: 600,
  fontFamily: 'inherit',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
}
