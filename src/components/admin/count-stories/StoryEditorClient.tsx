'use client'

// src/components/admin/count-stories/StoryEditorClient.tsx
//
// Three-column Count Stories editor:
//   Left   -> page thumbnails, fullness, add/duplicate/reorder/delete pages
//   Center -> scaled live 1080x1350 preview (click-to-edit), fullness meter, overflow actions, merge conflict resolver
//   Right  -> Page settings, Blocks inspector, Pre-export checks, X caption box (char count + copy)
// Plus autosave ("Saved"), Merge JSON, Export JSON, last 20 Revisions restore, and 2160x2700 (2x) PNG export.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  STORY_LAYOUTS,
  STORY_STATUSES,
  createEmptyBlock,
  type StoryBlock,
  type StoryBlockType,
  type StoryContent,
  type StoryDraftRecord,
  type StoryLayoutPreset,
  type StoryPage,
  type StoryRevisionRecord,
  type StoryStatus,
} from '@/lib/count-stories/schema'
import { buildPresetPage } from '@/lib/count-stories/sample'
import {
  hideLastVisibleBlock,
  measurePageLayout,
  moveOverflowToNewPage,
  type PageLayoutReport,
} from '@/lib/count-stories/layout-fit'
import { runStoryChecks } from '@/lib/count-stories/checks'
import {
  applyMergeResolution,
  type MergeChangeSummary,
  type StoryMergeConflict,
} from '@/lib/count-stories/merge'
import StoryPageCanvas from './StoryPageCanvas'
import BlockInspector from './BlockInspector'
import { renderStoryPagePng, storyPngFileName, triggerPngDownload } from './exportPng'

type RightTab = 'page' | 'blocks' | 'checks' | 'post'

const BLOCK_TYPES: { type: StoryBlockType; label: string }[] = [
  { type: 'text', label: 'Text' },
  { type: 'prompt', label: 'Prompt' },
  { type: 'stats', label: 'Stats (4)' },
  { type: 'bars', label: 'Bars' },
  { type: 'ranking', label: 'Ranking' },
  { type: 'trend', label: 'Trend' },
  { type: 'compare', label: 'Compare' },
  { type: 'zone', label: 'Zone 3x3' },
  { type: 'image', label: 'Image' },
  { type: 'takeaway', label: 'Takeaway' },
]

function makeLocalUid(prefix: string): string {
  const rand = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().slice(0, 8)
    : `${Date.now().toString(36)}`
  return `${prefix}-${rand}`
}

export default function StoryEditorClient({
  initialDraft,
  initialRevisions,
}: {
  initialDraft: StoryDraftRecord
  initialRevisions: StoryRevisionRecord[]
}) {
  const [title, setTitle] = useState(initialDraft.title)
  const [slug, setSlug] = useState(initialDraft.slug)
  const [series, setSeries] = useState(initialDraft.series)
  const [topic, setTopic] = useState(initialDraft.topic)
  const [status, setStatus] = useState<StoryStatus>(initialDraft.status)
  const [postText, setPostText] = useState(initialDraft.post_text)
  const [content, setContent] = useState<StoryContent>(initialDraft.content)
  const [revision, setRevision] = useState(initialDraft.revision)
  const [revisions, setRevisions] = useState<StoryRevisionRecord[]>(initialRevisions)

  const [activePageIndex, setActivePageIndex] = useState(0)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
    initialDraft.content.pages[0]?.blocks[0]?.id ?? null,
  )
  const [rightTab, setRightTab] = useState<RightTab>('blocks')
  const [domOverflows, setDomOverflows] = useState<Record<string, number>>({})

  // Save state
  const [saveState, setSaveState] = useState<'saved' | 'dirty' | 'saving' | 'error'>('saved')
  const [saveError, setSaveError] = useState('')
  const isFirstMount = useRef(true)

  // Drawers / modals
  const [showMergeModal, setShowMergeModal] = useState(false)
  const [mergeJsonText, setMergeJsonText] = useState('')
  const [mergeError, setMergeError] = useState('')
  const [mergeBusy, setMergeBusy] = useState(false)
  const [pendingConflicts, setPendingConflicts] = useState<StoryMergeConflict[]>([])
  const [recentMergeChanges, setRecentMergeChanges] = useState<MergeChangeSummary[]>([])

  const [showRevisions, setShowRevisions] = useState(false)
  const [exportBusy, setExportBusy] = useState<string | null>(null)
  const [exportNotice, setExportNotice] = useState('')
  const [copiedCaption, setCopiedCaption] = useState(false)

  // Preview responsive scaling
  const previewWrapRef = useRef<HTMLDivElement | null>(null)
  const [previewScale, setPreviewScale] = useState(0.5)
  const exportNodesRef = useRef<Record<string, HTMLDivElement | null>>({})

  useEffect(() => {
    const el = previewWrapRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => {
      const availW = Math.max(300, el.clientWidth - 28)
      const availH = Math.max(400, window.innerHeight - 280)
      const s = Math.min(availW / 1080, availH / 1350, 0.56)
      setPreviewScale(Math.max(0.28, Number(s.toFixed(3))))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    window.addEventListener('resize', update)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])

  const safePageIndex = Math.min(activePageIndex, Math.max(0, content.pages.length - 1))
  const activePage = content.pages[safePageIndex]

  // Layout reports for every page (combining deterministic budget + measured DOM overflow)
  const layoutReports = useMemo(() => {
    const map: Record<string, PageLayoutReport> = {}
    for (const p of content.pages) {
      map[p.id] = measurePageLayout(p, { forExport: true, domOverflowPx: domOverflows[p.id] ?? 0 })
    }
    return map
  }, [content.pages, domOverflows])

  const activeLayout = activePage ? layoutReports[activePage.id] : null

  const checkReport = useMemo(
    () => runStoryChecks(content, { postText, layoutReports }),
    [content, postText, layoutReports],
  )

  const persistDraft = useCallback(
    async (payload: {
      title: string
      slug: string
      series: string
      topic: string
      status: StoryStatus
      post_text: string
      content: StoryContent
    }) => {
      setSaveState('saving')
      setSaveError('')
      try {
        const res = await fetch(`/api/admin/stories/${initialDraft.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Save failed')
        setRevision(data.draft.revision)
        if (Array.isArray(data.revisions)) setRevisions(data.revisions)
        setSaveState('saved')
      } catch (err) {
        setSaveState('error')
        setSaveError(err instanceof Error ? err.message : 'Save failed')
      }
    },
    [initialDraft.id],
  )

  // Autosave 900ms after stopping edits
  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false
      return
    }
    setSaveState('dirty')
    const timer = setTimeout(() => {
      void persistDraft({ title, slug, series, topic, status, post_text: postText, content })
    }, 900)
    return () => clearTimeout(timer)
  }, [title, slug, series, topic, status, postText, content, persistDraft])

  function markEditedStatus() {
    if (status === 'draft') setStatus('edited')
  }

  function updatePage(pageIdx: number, updater: (page: StoryPage) => StoryPage) {
    markEditedStatus()
    setContent(prev => ({
      ...prev,
      pages: prev.pages.map((p, i) => (i === pageIdx ? updater(p) : p)),
    }))
  }

  function handleEditPageField(field: 'kicker' | 'headline' | 'intro', value: string) {
    updatePage(safePageIndex, page => {
      const editedFields = Array.from(new Set([...(page.editedFields ?? []), field]))
      return { ...page, [field]: value, editedFields }
    })
  }

  function handleEditHeroField(field: 'value' | 'label', value: string) {
    updatePage(safePageIndex, page => {
      if (!page.hero) return page
      const editedFields = Array.from(new Set([...(page.editedFields ?? []), 'hero']))
      return { ...page, hero: { ...page.hero, [field]: value }, editedFields }
    })
  }

  function handleEditBlock(blockId: string, updater: (b: StoryBlock) => StoryBlock) {
    updatePage(safePageIndex, page => ({
      ...page,
      blocks: page.blocks.map(b => (b.id === blockId ? { ...updater(b), author: 'george' } : b)),
    }))
  }

  function handleAddBlock(type: StoryBlockType) {
    const id = makeLocalUid(`b-${type}`)
    const block = createEmptyBlock(type, id, 'george')
    updatePage(safePageIndex, page => ({ ...page, blocks: [...page.blocks, block] }))
    setSelectedBlockId(id)
    setRightTab('blocks')
  }

  function handleMoveBlock(blockIndex: number, delta: -1 | 1) {
    updatePage(safePageIndex, page => {
      const target = blockIndex + delta
      if (target < 0 || target >= page.blocks.length) return page
      const next = [...page.blocks]
      const [item] = next.splice(blockIndex, 1)
      next.splice(target, 0, item)
      return { ...page, blocks: next }
    })
  }

  function handleDuplicateBlock(blockIndex: number) {
    updatePage(safePageIndex, page => {
      const src = page.blocks[blockIndex]
      if (!src) return page
      const copy: StoryBlock = { ...structuredClone(src), id: makeLocalUid(`${src.id}-copy`), author: 'george' }
      const next = [...page.blocks]
      next.splice(blockIndex + 1, 0, copy)
      setSelectedBlockId(copy.id)
      return { ...page, blocks: next }
    })
  }

  function handleDeleteBlock(blockId: string) {
    updatePage(safePageIndex, page => ({
      ...page,
      blocks: page.blocks.filter(b => b.id !== blockId),
    }))
    if (selectedBlockId === blockId) setSelectedBlockId(null)
  }

  function handleAddPage(preset: StoryLayoutPreset) {
    markEditedStatus()
    const nextPage = buildPresetPage(preset, content.pages.length)
    setContent(prev => ({ ...prev, pages: [...prev.pages, nextPage] }))
    setActivePageIndex(content.pages.length)
    setSelectedBlockId(nextPage.blocks[0]?.id ?? null)
  }

  function handleDuplicatePage(idx: number) {
    markEditedStatus()
    const src = content.pages[idx]
    if (!src) return
    const suffix = makeLocalUid('dup')
    const copy: StoryPage = {
      ...structuredClone(src),
      id: `${src.id}-copy-${suffix}`,
      blocks: src.blocks.map(b => ({ ...structuredClone(b), id: `${b.id}-${suffix}`, author: 'george' })),
    }
    setContent(prev => {
      const pages = [...prev.pages]
      pages.splice(idx + 1, 0, copy)
      return { ...prev, pages }
    })
    setActivePageIndex(idx + 1)
  }

  function handleMovePage(idx: number, delta: -1 | 1) {
    const target = idx + delta
    if (target < 0 || target >= content.pages.length) return
    markEditedStatus()
    setContent(prev => {
      const pages = [...prev.pages]
      const [p] = pages.splice(idx, 1)
      pages.splice(target, 0, p)
      return { ...prev, pages }
    })
    setActivePageIndex(target)
  }

  function handleDeletePage(idx: number) {
    if (content.pages.length <= 1) return
    markEditedStatus()
    setContent(prev => ({ ...prev, pages: prev.pages.filter((_, i) => i !== idx) }))
    setActivePageIndex(Math.max(0, idx - 1))
  }

  async function handleMergeAssistantJson(e: React.FormEvent) {
    e.preventDefault()
    if (!mergeJsonText.trim()) return
    setMergeBusy(true)
    setMergeError('')
    try {
      const res = await fetch(`/api/admin/stories/${initialDraft.id}/merge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ json: mergeJsonText }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Merge failed')
      setContent(data.draft.content)
      setRevision(data.draft.revision)
      if (Array.isArray(data.revisions)) setRevisions(data.revisions)
      setPendingConflicts(data.conflicts ?? [])
      setRecentMergeChanges(data.changes ?? [])
      setShowMergeModal(false)
      setMergeJsonText('')
      setSaveState('saved')
    } catch (err) {
      setMergeError(err instanceof Error ? err.message : 'Merge failed')
    } finally {
      setMergeBusy(false)
    }
  }

  function handleResolveConflict(conflict: StoryMergeConflict, choice: 'mine' | 'assistant') {
    if (choice === 'assistant') {
      setContent(prev => applyMergeResolution(prev, conflict, 'assistant'))
    }
    setPendingConflicts(prev => prev.filter(c => c.id !== conflict.id))
  }

  async function handleRestoreRevision(revId: string) {
    setSaveState('saving')
    try {
      const res = await fetch(`/api/admin/stories/${initialDraft.id}/revisions/${revId}/restore`, {
        method: 'POST',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Restore failed')
      setTitle(data.draft.title)
      setStatus(data.draft.status)
      setPostText(data.draft.post_text)
      setContent(data.draft.content)
      setRevision(data.draft.revision)
      if (Array.isArray(data.revisions)) setRevisions(data.revisions)
      setShowRevisions(false)
      setSaveState('saved')
    } catch (err) {
      setSaveState('error')
      setSaveError(err instanceof Error ? err.message : 'Restore failed')
    }
  }

  function handleExportJson() {
    const payload = {
      title,
      slug,
      series,
      topic,
      status,
      post_text: postText,
      source: initialDraft.source,
      content,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${slug || 'count-story'}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  }

  async function handleExportPages(indices: number[]) {
    if (!checkReport.canExport) {
      setRightTab('checks')
      return
    }
    setExportBusy(indices.length === 1 ? `Exporting page ${indices[0] + 1}...` : `Exporting ${indices.length} pages...`)
    setExportNotice('')
    try {
      for (const idx of indices) {
        const page = content.pages[idx]
        if (!page) continue
        const node = exportNodesRef.current[page.id]
        if (!node) continue
        const dataUrl = await renderStoryPagePng(node)
        triggerPngDownload(dataUrl, storyPngFileName(slug, idx))
        if (indices.length > 1) {
          await new Promise(r => setTimeout(r, 260))
        }
      }
      setExportNotice(
        indices.length === 1
          ? `Downloaded ${storyPngFileName(slug, indices[0])} (2160x2700 PNG)`
          : `Downloaded ${indices.length} PNGs (${slug}-01.png .. ${String(indices.length).padStart(2, '0')}.png)`,
      )
    } catch (err) {
      setExportNotice(err instanceof Error ? err.message : 'PNG export failed')
    } finally {
      setExportBusy(null)
    }
  }

  async function handleCopyCaption() {
    try {
      await navigator.clipboard.writeText(postText)
      setCopiedCaption(true)
      setTimeout(() => setCopiedCaption(false), 1800)
    } catch {
      /* ignore */
    }
  }

  const domOverflowCallback = useCallback(
    (px: number) => {
      if (!activePage) return
      setDomOverflows(prev => (prev[activePage.id] === px ? prev : { ...prev, [activePage.id]: px }))
    },
    [activePage],
  )

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#FAF8F3',
        color: '#1A1A1A',
        fontFamily: "'Red Hat Display', sans-serif",
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top Editor Bar */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          background: '#FFFFFF',
          borderBottom: '1px solid #1A1A1A1A',
          padding: '10px 18px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 320px' }}>
          <Link href="/admin/stories" style={{ ...topBtn, textDecoration: 'none' }}>
            ← Stories
          </Link>
          <input
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            aria-label="Story title"
            style={{
              fontSize: 16,
              fontWeight: 800,
              border: '1px solid transparent',
              borderRadius: 6,
              padding: '5px 8px',
              background: 'transparent',
              color: '#1A1A1A',
              fontFamily: 'inherit',
              minWidth: 160,
              flex: 1,
            }}
          />
          <select
            value={status}
            onChange={e => setStatus(e.target.value as StoryStatus)}
            aria-label="Draft status"
            style={{ ...topBtn, textTransform: 'uppercase', fontSize: 11, letterSpacing: '0.07em' }}
          >
            {STORY_STATUSES.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: saveState === 'error' ? '#C83B0E' : saveState === 'saved' ? '#15803D' : '#6b6b66',
              whiteSpace: 'nowrap',
            }}
          >
            {saveState === 'saved'
              ? `Saved · r${revision}`
              : saveState === 'saving'
                ? 'Saving...'
                : saveState === 'error'
                  ? `Error: ${saveError}`
                  : 'Unsaved...'}
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <button type="button" onClick={() => setShowMergeModal(true)} style={topBtn}>
            Merge JSON
          </button>
          <button type="button" onClick={handleExportJson} style={topBtn}>
            Export JSON
          </button>
          <button type="button" onClick={() => setShowRevisions(v => !v)} style={topBtn}>
            Revisions ({revisions.length})
          </button>
          <button
            type="button"
            disabled={!checkReport.canExport || exportBusy != null}
            onClick={() => void handleExportPages([safePageIndex])}
            style={{
              ...topBtn,
              opacity: !checkReport.canExport ? 0.45 : 1,
              cursor: !checkReport.canExport ? 'not-allowed' : 'pointer',
            }}
            title={checkReport.canExport ? 'Export current page at 2160x2700 PNG' : 'Fix page overflow before exporting'}
          >
            Export Page {safePageIndex + 1}
          </button>
          <button
            type="button"
            disabled={!checkReport.canExport || exportBusy != null}
            onClick={() => void handleExportPages(content.pages.map((_, i) => i))}
            style={{
              ...topBtn,
              background: checkReport.canExport ? '#1A1A1A' : '#9CA3AF',
              borderColor: checkReport.canExport ? '#1A1A1A' : '#9CA3AF',
              color: '#FFFFFF',
              cursor: !checkReport.canExport ? 'not-allowed' : 'pointer',
            }}
            title={checkReport.canExport ? 'Export all pages as 2160x2700 PNGs' : 'Fix page overflow before exporting'}
          >
            {exportBusy ?? `Export All (${content.pages.length})`}
          </button>
        </div>
      </header>

      {exportNotice && (
        <div style={{ background: '#FFF7F4', borderBottom: '1px solid #FFD4C2', padding: '8px 18px', fontSize: 12.5, color: '#9A2B08', display: 'flex', justifyContent: 'space-between' }}>
          <span>{exportNotice}</span>
          <button type="button" onClick={() => setExportNotice('')} style={{ border: 0, background: 'transparent', cursor: 'pointer', fontWeight: 700 }}>×</button>
        </div>
      )}

      {/* Revisions Drawer */}
      {showRevisions && (
        <div style={{ background: '#FFFFFF', borderBottom: '1px solid #1A1A1A1A', padding: '12px 18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ fontSize: 13 }}>Revision history (last 20 saves)</strong>
            <button type="button" onClick={() => setShowRevisions(false)} style={topBtn}>Close</button>
          </div>
          {revisions.length === 0 ? (
            <div style={{ fontSize: 12.5, color: '#6b6b66' }}>No saved revisions yet.</div>
          ) : (
            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
              {revisions.map(rev => (
                <div
                  key={rev.id}
                  style={{
                    flex: '0 0 auto',
                    border: '1px solid #1A1A1A1A',
                    borderRadius: 6,
                    padding: '8px 10px',
                    background: '#FAF8F3',
                    fontSize: 12,
                    minWidth: 165,
                  }}
                >
                  <div style={{ fontWeight: 700 }}>r{rev.revision} · {rev.status}</div>
                  <div style={{ color: '#6b6b66', marginTop: 2 }}>
                    {new Date(rev.saved_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRestoreRevision(rev.id)}
                    style={{ ...topBtn, marginTop: 6, minHeight: 26, fontSize: 11.5 }}
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Merge Conflict Resolver Banner */}
      {(pendingConflicts.length > 0 || recentMergeChanges.length > 0) && (
        <div style={{ background: '#FFF7F4', borderBottom: '1px solid #FF5722', padding: '12px 18px', display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 13.5, color: '#9A2B08' }}>
              Assistant draft merged: {recentMergeChanges.length} untouched update(s) applied · {pendingConflicts.length} protected George edit(s) need your decision
            </strong>
            <button
              type="button"
              onClick={() => { setPendingConflicts([]); setRecentMergeChanges([]) }}
              style={topBtn}
            >
              Dismiss
            </button>
          </div>
          {pendingConflicts.map(conflict => (
            <div
              key={conflict.id}
              style={{
                border: '1px solid #1A1A1A1A',
                borderRadius: 6,
                background: '#FFFFFF',
                padding: 10,
                display: 'grid',
                gap: 8,
                fontSize: 12.5,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong>
                  Page {conflict.pageIndex + 1} · {conflict.kind === 'block' ? `${conflict.blockType} (${conflict.blockId})` : conflict.field}
                </strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" onClick={() => handleResolveConflict(conflict, 'mine')} style={topBtn}>
                    Keep mine
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolveConflict(conflict, 'assistant')}
                    style={{ ...topBtn, background: '#FF5722', borderColor: '#FF5722', color: '#FFFFFF' }}
                  >
                    Accept assistant
                  </button>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div style={{ background: '#FAF8F3', padding: 8, borderRadius: 4 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', color: '#6b6b66', marginBottom: 4 }}>Yours (kept)</div>
                  <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 11.5, fontFamily: 'ui-monospace, monospace' }}>
                    {typeof conflict.mine === 'string' ? conflict.mine : JSON.stringify(conflict.mine, null, 2)}
                  </pre>
                </div>
                <div style={{ background: '#F5F5F7', padding: 8, borderRadius: 4 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', color: '#C83B0E', marginBottom: 4 }}>Incoming assistant</div>
                  <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 11.5, fontFamily: 'ui-monospace, monospace' }}>
                    {typeof conflict.incoming === 'string' ? conflict.incoming : JSON.stringify(conflict.incoming, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Three-Column Workspace */}
      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: '216px minmax(0, 1fr) 360px',
          minHeight: 0,
          alignItems: 'start',
        }}
      >
        {/* LEFT COLUMN: Page Thumbnails */}
        <aside
          style={{
            borderRight: '1px solid #1A1A1A14',
            background: '#FFFFFF',
            padding: 12,
            display: 'grid',
            gap: 10,
            position: 'sticky',
            top: 57,
            maxHeight: 'calc(100vh - 57px)',
            overflowY: 'auto',
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: '#6b6b66' }}>
            Pages ({content.pages.length})
          </div>

          {content.pages.map((p, idx) => {
            const rep = layoutReports[p.id]
            const isActive = idx === safePageIndex
            return (
              <div
                key={p.id}
                onClick={() => {
                  setActivePageIndex(idx)
                  setSelectedBlockId(p.blocks[0]?.id ?? null)
                }}
                style={{
                  border: `1.5px solid ${isActive ? '#FF5722' : rep?.isOverflow ? '#C83B0E' : '#1A1A1A1A'}`,
                  borderRadius: 8,
                  padding: 8,
                  background: isActive ? '#FFF7F4' : '#FAF8F3',
                  cursor: 'pointer',
                  display: 'grid',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, fontWeight: 700 }}>
                  <span>Page {String(idx + 1).padStart(2, '0')}</span>
                  <span style={{ color: rep?.isOverflow ? '#C83B0E' : '#6b6b66' }}>
                    {rep ? `${rep.fillPct}%` : ''}
                  </span>
                </div>
                <div
                  style={{
                    width: 168,
                    height: 210,
                    overflow: 'hidden',
                    borderRadius: 4,
                    border: '1px solid #1A1A1A12',
                    background: '#FFFFFF',
                    pointerEvents: 'none',
                  }}
                >
                  <div style={{ width: 1080, height: 1350, transform: 'scale(0.1555)', transformOrigin: 'top left' }}>
                    <StoryPageCanvas
                      content={content}
                      page={p}
                      pageIndex={idx}
                      totalPages={content.pages.length}
                      exportMode
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 4, justifyContent: 'space-between' }} onClick={e => e.stopPropagation()}>
                  <div style={{ display: 'flex', gap: 3 }}>
                    <button type="button" disabled={idx === 0} onClick={() => handleMovePage(idx, -1)} style={thumbBtn}>↑</button>
                    <button type="button" disabled={idx === content.pages.length - 1} onClick={() => handleMovePage(idx, 1)} style={thumbBtn}>↓</button>
                    <button type="button" onClick={() => handleDuplicatePage(idx)} style={thumbBtn}>Dup</button>
                  </div>
                  {content.pages.length > 1 && (
                    <button type="button" onClick={() => handleDeletePage(idx)} style={{ ...thumbBtn, color: '#9A2B08' }}>Del</button>
                  )}
                </div>
              </div>
            )
          })}

          <div style={{ borderTop: '1px solid #1A1A1A14', paddingTop: 10, display: 'grid', gap: 6 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#6b6b66' }}>
              + Add page
            </div>
            {STORY_LAYOUTS.map(layout => (
              <button
                key={layout}
                type="button"
                onClick={() => handleAddPage(layout)}
                style={{ ...topBtn, justifyContent: 'flex-start', fontSize: 12, textTransform: 'capitalize' }}
              >
                + {layout.replace('-', ' ')}
              </button>
            ))}
          </div>
        </aside>

        {/* CENTER COLUMN: Live 1080x1350 Preview + Fullness Meter */}
        <section
          ref={previewWrapRef}
          style={{
            padding: '18px 20px 36px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 14,
            minWidth: 0,
          }}
        >
          {/* Fullness Meter + Overflow Guard */}
          {activePage && activeLayout && (
            <div
              style={{
                width: Math.round(1080 * previewScale),
                maxWidth: '100%',
                background: '#FFFFFF',
                border: `1px solid ${activeLayout.isOverflow ? '#C83B0E' : '#1A1A1A18'}`,
                borderRadius: 8,
                padding: '10px 14px',
                display: 'grid',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: 12.5 }}>
                <div style={{ fontWeight: 700 }}>
                  Page {safePageIndex + 1} fullness:{' '}
                  <span style={{ color: activeLayout.isOverflow ? '#C83B0E' : activeLayout.fillPct > 88 ? '#B45309' : '#15803D' }}>
                    {activeLayout.fillPct}%
                  </span>
                </div>
                <div style={{ fontSize: 11.5, color: '#6b6b66' }}>
                  Body {activeLayout.bodyFontSizePx}px (min 22px) · Chart scale {Math.round(activeLayout.chartScale * 100)}%
                </div>
              </div>
              <div style={{ height: 6, background: '#ECECEF', borderRadius: 999, overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${Math.min(100, activeLayout.fillPct)}%`,
                    height: '100%',
                    background: activeLayout.isOverflow ? '#C83B0E' : activeLayout.fillPct > 88 ? '#FF5722' : '#1D1D1F',
                    transition: 'width 150ms ease',
                  }}
                />
              </div>

              {activeLayout.isOverflow && (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 4 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#9A2B08' }}>
                    Page is too full (+{activeLayout.overflowPx}px). Export is blocked until resolved.
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => {
                        markEditedStatus()
                        setContent(prev => moveOverflowToNewPage(prev, safePageIndex))
                      }}
                      style={{ ...topBtn, background: '#FF5722', borderColor: '#FF5722', color: '#FFFFFF', fontSize: 12 }}
                    >
                      Move overflow to a new page
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        markEditedStatus()
                        setContent(prev => hideLastVisibleBlock(prev, safePageIndex))
                      }}
                      style={{ ...topBtn, fontSize: 12 }}
                    >
                      Hide a block
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Scaled 1080x1350 Live Interactive Frame */}
          {activePage && (
            <div
              style={{
                width: Math.round(1080 * previewScale),
                height: Math.round(1350 * previewScale),
                overflow: 'hidden',
                borderRadius: 10,
                boxShadow: '0 14px 40px rgba(29, 29, 31, 0.12)',
                border: '1px solid #1A1A1A14',
                background: '#FFFFFF',
              }}
            >
              <div
                style={{
                  width: 1080,
                  height: 1350,
                  transform: `scale(${previewScale})`,
                  transformOrigin: 'top left',
                }}
              >
                <StoryPageCanvas
                  content={content}
                  page={activePage}
                  pageIndex={safePageIndex}
                  totalPages={content.pages.length}
                  selectedBlockId={selectedBlockId}
                  onSelectBlock={id => {
                    setSelectedBlockId(id)
                    setRightTab('blocks')
                  }}
                  onEditPageField={handleEditPageField}
                  onEditHeroField={handleEditHeroField}
                  onEditBlock={handleEditBlock}
                  onDomOverflowChange={domOverflowCallback}
                />
              </div>
            </div>
          )}

          <div style={{ fontSize: 12, color: '#6b6b66' }}>
            Click any headline, intro, hero metric, text block, prompt, or pitcher note directly on the page to edit.
          </div>
        </section>

        {/* RIGHT COLUMN: Editing Fields, Checks & X Post */}
        <aside
          style={{
            borderLeft: '1px solid #1A1A1A14',
            background: '#FFFFFF',
            position: 'sticky',
            top: 57,
            maxHeight: 'calc(100vh - 57px)',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* Underline Tabs */}
          <div style={{ display: 'flex', borderBottom: '1px solid #1A1A1A14', padding: '0 12px' }}>
            {(
              [
                { id: 'blocks', label: `Blocks (${activePage?.blocks.length ?? 0})` },
                { id: 'page', label: 'Page' },
                {
                  id: 'checks',
                  label: `Checks${checkReport.issues.length > 0 ? ` (${checkReport.issues.length})` : ''}`,
                },
                { id: 'post', label: 'X Post' },
              ] as const
            ).map(t => {
              const active = rightTab === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRightTab(t.id)}
                  style={{
                    flex: 1,
                    padding: '12px 6px',
                    border: 0,
                    borderBottom: `2px solid ${active ? '#FF5722' : 'transparent'}`,
                    background: 'transparent',
                    color: active ? '#1A1A1A' : '#6b6b66',
                    fontSize: 12.5,
                    fontWeight: active ? 700 : 600,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  {t.label}
                </button>
              )
            })}
          </div>

          <div style={{ padding: 14, display: 'grid', gap: 14 }}>
            {/* BLOCKS TAB */}
            {rightTab === 'blocks' && activePage && (
              <>
                <div style={{ display: 'grid', gap: 6 }}>
                  <div style={secLbl}>Add block to Page {safePageIndex + 1}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {BLOCK_TYPES.map(bt => (
                      <button key={bt.type} type="button" onClick={() => handleAddBlock(bt.type)} style={thumbBtn}>
                        + {bt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'grid', gap: 10 }}>
                  {activePage.blocks.map((block, idx) => {
                    const isSelected = selectedBlockId === block.id
                    return (
                      <div
                        key={block.id}
                        style={{
                          border: `1px solid ${isSelected ? '#FF5722' : '#1A1A1A1A'}`,
                          borderRadius: 7,
                          padding: 10,
                          background: block.hidden ? '#F4F4F5' : '#FFFFFF',
                          opacity: block.hidden ? 0.68 : 1,
                        }}
                      >
                        <div
                          onClick={() => setSelectedBlockId(isSelected ? null : block.id)}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            cursor: 'pointer',
                            fontSize: 12.5,
                            fontWeight: 700,
                            marginBottom: isSelected ? 10 : 0,
                          }}
                        >
                          <span>
                            {idx + 1}. {block.type}
                            {block.hidden ? ' (hidden)' : ''}
                          </span>
                          <span style={{ fontSize: 11, color: block.author === 'george' ? '#C83B0E' : '#6b6b66' }}>
                            {block.author} {isSelected ? '▾' : '▸'}
                          </span>
                        </div>

                        {isSelected && (
                          <BlockInspector
                            block={block}
                            index={idx}
                            total={activePage.blocks.length}
                            onChange={next =>
                              updatePage(safePageIndex, page => ({
                                ...page,
                                blocks: page.blocks.map(b => (b.id === block.id ? next : b)),
                              }))
                            }
                            onMove={delta => handleMoveBlock(idx, delta)}
                            onDuplicate={() => handleDuplicateBlock(idx)}
                            onToggleHidden={() =>
                              updatePage(safePageIndex, page => ({
                                ...page,
                                blocks: page.blocks.map(b => (b.id === block.id ? { ...b, hidden: !b.hidden } : b)),
                              }))
                            }
                            onDelete={() => handleDeleteBlock(block.id)}
                          />
                        )}
                      </div>
                    )
                  })}
                </div>
              </>
            )}

            {/* PAGE TAB */}
            {rightTab === 'page' && activePage && (
              <div style={{ display: 'grid', gap: 12 }}>
                <div style={secLbl}>Story metadata</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <label style={fieldLbl}>
                    <span>Slug (PNG filename stem)</span>
                    <input type="text" value={slug} onChange={e => setSlug(e.target.value)} style={fieldInput} />
                  </label>
                  <label style={fieldLbl}>
                    <span>Series</span>
                    <input type="text" value={series} onChange={e => setSeries(e.target.value)} style={fieldInput} />
                  </label>
                </div>
                <label style={fieldLbl}>
                  <span>Topic</span>
                  <input type="text" value={topic} onChange={e => setTopic(e.target.value)} style={fieldInput} />
                </label>

                <div style={{ borderTop: '1px solid #1A1A1A14', paddingTop: 12, display: 'grid', gap: 10 }}>
                  <div style={secLbl}>Page {safePageIndex + 1} copy</div>
                  <label style={fieldLbl}>
                    <span>Kicker</span>
                    <input type="text" value={activePage.kicker} onChange={e => handleEditPageField('kicker', e.target.value)} style={fieldInput} />
                  </label>
                  <label style={fieldLbl}>
                    <span>Headline</span>
                    <textarea rows={2} value={activePage.headline} onChange={e => handleEditPageField('headline', e.target.value)} style={fieldInput} />
                  </label>
                  <label style={fieldLbl}>
                    <span>Intro</span>
                    <textarea rows={3} value={activePage.intro} onChange={e => handleEditPageField('intro', e.target.value)} style={fieldInput} />
                  </label>
                </div>

                <div style={{ borderTop: '1px solid #1A1A1A14', paddingTop: 12, display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={secLbl}>Hero number</span>
                    <button
                      type="button"
                      onClick={() =>
                        updatePage(safePageIndex, p => ({
                          ...p,
                          editedFields: Array.from(new Set([...(p.editedFields ?? []), 'hero'])),
                          hero: p.hero ? null : { value: '61.3%', label: 'Headline metric', n: 1000 },
                        }))
                      }
                      style={thumbBtn}
                    >
                      {activePage.hero ? 'Remove hero' : '+ Add hero'}
                    </button>
                  </div>
                  {activePage.hero && (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 6 }}>
                        <label style={fieldLbl}>
                          <span>Value</span>
                          <input
                            type="text"
                            value={activePage.hero.value}
                            onChange={e => handleEditHeroField('value', e.target.value)}
                            style={fieldInput}
                          />
                        </label>
                        <label style={fieldLbl}>
                          <span>Sample (n)</span>
                          <input
                            type="text"
                            value={activePage.hero.n ?? ''}
                            onChange={e => {
                              const cleaned = e.target.value.replace(/,/g, '').trim()
                              const n = cleaned ? Number.parseInt(cleaned, 10) : null
                              updatePage(safePageIndex, p =>
                                p.hero
                                  ? {
                                      ...p,
                                      editedFields: Array.from(new Set([...(p.editedFields ?? []), 'hero'])),
                                      hero: { ...p.hero, n: Number.isFinite(n) ? n : null },
                                    }
                                  : p,
                              )
                            }}
                            style={fieldInput}
                          />
                        </label>
                      </div>
                      <label style={fieldLbl}>
                        <span>Label</span>
                        <input
                          type="text"
                          value={activePage.hero.label}
                          onChange={e => handleEditHeroField('label', e.target.value)}
                          style={fieldInput}
                        />
                      </label>
                    </>
                  )}
                </div>

                <div style={{ borderTop: '1px solid #1A1A1A14', paddingTop: 12, display: 'grid', gap: 8 }}>
                  <div style={secLbl}>Deck footnote (shared across pages)</div>
                  {(['source', 'method', 'sample', 'updated'] as const).map(k => (
                    <label key={k} style={fieldLbl}>
                      <span style={{ textTransform: 'capitalize' }}>{k}</span>
                      <input
                        type="text"
                        value={content.footnote[k]}
                        onChange={e => {
                          markEditedStatus()
                          setContent(prev => ({
                            ...prev,
                            footnote: { ...prev.footnote, [k]: e.target.value },
                          }))
                        }}
                        style={fieldInput}
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* CHECKS TAB */}
            {rightTab === 'checks' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: checkReport.canExport ? '#15803D' : '#9A2B08' }}>
                  {checkReport.canExport
                    ? checkReport.warnings.length === 0
                      ? 'All pre-export checks passed.'
                      : `Ready to export (${checkReport.warnings.length} warning${checkReport.warnings.length === 1 ? '' : 's'}).`
                    : `${checkReport.errors.length} blocking error(s) must be fixed before PNG export.`}
                </div>
                {checkReport.issues.map(issue => (
                  <div
                    key={issue.id}
                    onClick={() => {
                      if (issue.pageIndex != null) setActivePageIndex(issue.pageIndex)
                      if (issue.blockId) {
                        setSelectedBlockId(issue.blockId)
                        setRightTab('blocks')
                      }
                    }}
                    style={{
                      border: `1px solid ${issue.severity === 'error' ? '#C83B0E' : '#1A1A1A1A'}`,
                      background: issue.severity === 'error' ? '#FFF7F4' : '#FAF8F3',
                      borderRadius: 6,
                      padding: '9px 11px',
                      fontSize: 12.5,
                      lineHeight: 1.45,
                      cursor: issue.pageIndex != null ? 'pointer' : 'default',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 10.5,
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: issue.severity === 'error' ? '#C83B0E' : '#B45309',
                        marginBottom: 3,
                      }}
                    >
                      {issue.severity} · {issue.code}
                    </div>
                    <div>{issue.message}</div>
                  </div>
                ))}
              </div>
            )}

            {/* X POST TAB */}
            {rightTab === 'post' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={secLbl}>X Post Caption</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: postText.length > 280 ? '#C83B0E' : '#6b6b66', fontVariantNumeric: 'tabular-nums' }}>
                    {postText.length} / 280 chars
                  </span>
                </div>
                <textarea
                  rows={10}
                  value={postText}
                  onChange={e => {
                    markEditedStatus()
                    setPostText(e.target.value)
                  }}
                  placeholder="Write the X post caption that accompanies these 4 images..."
                  style={{ ...fieldInput, lineHeight: 1.5 }}
                />
                <button type="button" onClick={() => void handleCopyCaption()} style={{ ...topBtn, justifyContent: 'center' }}>
                  {copiedCaption ? 'Copied caption' : 'Copy X caption'}
                </button>
                <div style={{ fontSize: 12, color: '#6b6b66', lineHeight: 1.5 }}>
                  Nothing is posted to X automatically. Export the 4 PNGs and paste your caption when ready.
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Merge Incoming Assistant JSON Modal */}
      {showMergeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Merge assistant JSON"
          onClick={e => { if (e.target === e.currentTarget) setShowMergeModal(false) }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            background: 'rgba(26, 26, 26, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <form
            onSubmit={handleMergeAssistantJson}
            style={{
              width: 'min(680px, 95vw)',
              background: '#FFFFFF',
              borderRadius: 10,
              padding: 20,
              display: 'grid',
              gap: 12,
              boxShadow: '0 24px 64px rgba(0,0,0,0.22)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 16 }}>Import / Merge newer assistant JSON</strong>
              <button type="button" onClick={() => setShowMergeModal(false)} style={topBtn}>×</button>
            </div>
            <div style={{ fontSize: 12.5, color: '#6b6b66', lineHeight: 1.5 }}>
              Blocks you edited (<code>author: &quot;george&quot;</code>) are never overwritten. Any differences appear in a diff banner so you can keep yours or accept the assistant update.
            </div>
            <textarea
              rows={11}
              value={mergeJsonText}
              onChange={e => setMergeJsonText(e.target.value)}
              placeholder='Paste StoryContent or draft envelope JSON...'
              style={{ ...fieldInput, fontFamily: 'ui-monospace, monospace', fontSize: 12 }}
            />
            {mergeError && <div style={{ fontSize: 12.5, color: '#9A2B08' }}>{mergeError}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" onClick={() => setShowMergeModal(false)} style={topBtn}>Cancel</button>
              <button
                type="submit"
                disabled={mergeBusy || !mergeJsonText.trim()}
                style={{ ...topBtn, background: '#1A1A1A', borderColor: '#1A1A1A', color: '#FFFFFF' }}
              >
                {mergeBusy ? 'Merging...' : 'Merge safely'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Hidden Full-Resolution 1080x1350 Export Stage (for 2160x2700 2x PNG capture) */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: -20000,
          top: 0,
          pointerEvents: 'none',
          display: 'flex',
          gap: 24,
        }}
      >
        {content.pages.map((p, idx) => (
          <div
            key={p.id}
            ref={el => { exportNodesRef.current[p.id] = el }}
          >
            <StoryPageCanvas
              content={content}
              page={p}
              pageIndex={idx}
              totalPages={content.pages.length}
              exportMode
            />
          </div>
        ))}
      </div>
    </div>
  )
}

const topBtn: React.CSSProperties = {
  minHeight: 34,
  padding: '0 11px',
  borderRadius: 6,
  border: '1px solid #1A1A1A22',
  background: '#FFFFFF',
  color: '#1A1A1A',
  fontSize: 12.5,
  fontWeight: 600,
  fontFamily: 'inherit',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
}

const thumbBtn: React.CSSProperties = {
  minHeight: 24,
  padding: '0 7px',
  borderRadius: 4,
  border: '1px solid #1A1A1A20',
  background: '#FFFFFF',
  color: '#1A1A1A',
  fontSize: 11,
  fontWeight: 600,
  fontFamily: 'inherit',
  cursor: 'pointer',
}

const secLbl: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.09em',
  color: '#6b6b66',
}

const fieldLbl: React.CSSProperties = {
  display: 'grid',
  gap: 4,
  fontSize: 12,
  fontWeight: 600,
  color: '#4B4842',
}

const fieldInput: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '7px 9px',
  borderRadius: 6,
  border: '1px solid #1A1A1A24',
  background: '#FFFFFF',
  fontSize: 12.5,
  fontFamily: 'inherit',
  color: '#1A1A1A',
}
