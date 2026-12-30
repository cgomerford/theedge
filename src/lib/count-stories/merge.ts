// src/lib/count-stories/merge.ts
//
// Safe merge rule for incoming assistant drafts:
// - Any block edited by George (author === 'george') is NEVER overwritten automatically.
// - If an incoming assistant block differs from George's version of the same block id,
//   George's version stays in `merged` and a conflict entry is returned so the editor can
//   show what changed and let George choose "Accept assistant" or "Keep mine".
// - Untouched assistant blocks update cleanly; George-only blocks are preserved.

import type { StoryBlock, StoryContent, StoryPage } from './schema'

export interface BlockMergeConflict {
  kind: 'block'
  id: string
  pageId: string
  pageIndex: number
  blockId: string
  blockType: StoryBlock['type']
  mine: StoryBlock
  incoming: StoryBlock
}

export interface PageFieldConflict {
  kind: 'page-field'
  id: string
  pageId: string
  pageIndex: number
  field: 'kicker' | 'headline' | 'intro' | 'hero'
  mine: string
  incoming: string
  incomingValue: StoryPage['kicker'] | StoryPage['headline'] | StoryPage['intro'] | StoryPage['hero']
}

export type StoryMergeConflict = BlockMergeConflict | PageFieldConflict

export interface MergeChangeSummary {
  pageId: string
  pageIndex: number
  description: string
}

export interface StoryMergeResult {
  merged: StoryContent
  conflicts: StoryMergeConflict[]
  changes: MergeChangeSummary[]
}

function stableJson(value: unknown): string {
  return JSON.stringify(value)
}

function blockContentEqual(a: StoryBlock, b: StoryBlock): boolean {
  const { author: _aAuth, ...aRest } = a
  const { author: _bAuth, ...bRest } = b
  void _aAuth
  void _bAuth
  return stableJson(aRest) === stableJson(bRest)
}

function summarizeHero(hero: StoryPage['hero']): string {
  if (!hero) return '(none)'
  return `${hero.value} - ${hero.label}${hero.n != null ? ` (n=${hero.n})` : ''}`
}

export function mergeAssistantContent(
  current: StoryContent,
  incoming: StoryContent,
): StoryMergeResult {
  const conflicts: StoryMergeConflict[] = []
  const changes: MergeChangeSummary[] = []

  const currentPagesById = new Map(current.pages.map(p => [p.id, p]))
  const matchedCurrentIds = new Set<string>()
  const mergedPages: StoryPage[] = []

  incoming.pages.forEach((incPage, idx) => {
    const curPage = currentPagesById.get(incPage.id) ?? current.pages[idx]
    if (!curPage) {
      mergedPages.push(structuredClone(incPage))
      changes.push({
        pageId: incPage.id,
        pageIndex: mergedPages.length - 1,
        description: `Added new page "${incPage.headline || incPage.id}"`,
      })
      return
    }

    matchedCurrentIds.add(curPage.id)
    const edited = new Set(curPage.editedFields ?? [])
    const pageIndex = mergedPages.length

    const resolveField = <K extends 'kicker' | 'headline' | 'intro' | 'hero'>(
      field: K,
    ): StoryPage[K] => {
      const mineVal = curPage[field]
      const incVal = incPage[field]
      if (stableJson(mineVal) === stableJson(incVal)) return mineVal
      if (edited.has(field)) {
        conflicts.push({
          kind: 'page-field',
          id: `${curPage.id}:field:${field}`,
          pageId: curPage.id,
          pageIndex,
          field,
          mine: field === 'hero' ? summarizeHero(mineVal as StoryPage['hero']) : String(mineVal),
          incoming: field === 'hero' ? summarizeHero(incVal as StoryPage['hero']) : String(incVal),
          incomingValue: structuredClone(incVal),
        })
        return mineVal
      }
      changes.push({
        pageId: curPage.id,
        pageIndex,
        description: `Updated page ${pageIndex + 1} ${field}`,
      })
      return structuredClone(incVal)
    }

    const curBlocksById = new Map(curPage.blocks.map(b => [b.id, b]))
    const seenBlockIds = new Set<string>()
    const mergedBlocks: StoryBlock[] = []

    for (const incBlock of incPage.blocks) {
      const curBlock = curBlocksById.get(incBlock.id)
      if (!curBlock) {
        mergedBlocks.push(structuredClone(incBlock))
        seenBlockIds.add(incBlock.id)
        changes.push({
          pageId: curPage.id,
          pageIndex,
          description: `Added ${incBlock.type} block (${incBlock.id})`,
        })
        continue
      }

      seenBlockIds.add(curBlock.id)
      if (curBlock.author === 'george') {
        mergedBlocks.push(structuredClone(curBlock))
        if (!blockContentEqual(curBlock, incBlock)) {
          conflicts.push({
            kind: 'block',
            id: `${curPage.id}:block:${curBlock.id}`,
            pageId: curPage.id,
            pageIndex,
            blockId: curBlock.id,
            blockType: curBlock.type,
            mine: structuredClone(curBlock),
            incoming: structuredClone(incBlock),
          })
        }
      } else {
        mergedBlocks.push(structuredClone(incBlock))
        if (!blockContentEqual(curBlock, incBlock)) {
          changes.push({
            pageId: curPage.id,
            pageIndex,
            description: `Updated assistant ${incBlock.type} block (${incBlock.id})`,
          })
        }
      }
    }

    // Preserve any George-authored blocks that are not in the incoming assistant draft.
    for (const curBlock of curPage.blocks) {
      if (seenBlockIds.has(curBlock.id)) continue
      if (curBlock.author === 'george') {
        mergedBlocks.push(structuredClone(curBlock))
      }
    }

    mergedPages.push({
      ...curPage,
      kicker: resolveField('kicker'),
      headline: resolveField('headline'),
      intro: resolveField('intro'),
      hero: resolveField('hero'),
      blocks: mergedBlocks,
      footnote: curPage.footnote ?? incPage.footnote,
      layout: curPage.layout ?? incPage.layout,
      editedFields: curPage.editedFields,
    })
  })

  // Preserve any extra pages George created that are not present in the incoming assistant draft.
  for (const curPage of current.pages) {
    if (matchedCurrentIds.has(curPage.id)) continue
    const hasGeorgeWork =
      (curPage.editedFields?.length ?? 0) > 0 ||
      curPage.blocks.some(b => b.author === 'george')
    if (hasGeorgeWork) {
      mergedPages.push(structuredClone(curPage))
    }
  }

  return {
    merged: {
      ...current,
      schemaVersion: 1,
      theme: current.theme || incoming.theme,
      footnote: {
        source: incoming.footnote.source || current.footnote.source,
        method: incoming.footnote.method || current.footnote.method,
        sample: incoming.footnote.sample || current.footnote.sample,
        updated: incoming.footnote.updated || current.footnote.updated,
      },
      pages: mergedPages,
    },
    conflicts,
    changes,
  }
}

export function applyMergeResolution(
  content: StoryContent,
  conflict: StoryMergeConflict,
  choice: 'mine' | 'assistant',
): StoryContent {
  if (choice === 'mine') return content
  return {
    ...content,
    pages: content.pages.map(page => {
      if (page.id !== conflict.pageId) return page
      if (conflict.kind === 'page-field') {
        const nextEdited = (page.editedFields ?? []).filter(f => f !== conflict.field)
        return {
          ...page,
          [conflict.field]: structuredClone(conflict.incomingValue),
          editedFields: nextEdited,
        }
      }
      return {
        ...page,
        blocks: page.blocks.map(b =>
          b.id === conflict.blockId ? structuredClone(conflict.incoming) : b,
        ),
      }
    }),
  }
}
