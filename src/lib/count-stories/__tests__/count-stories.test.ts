import { describe, expect, it } from 'vitest'
import {
  StoryContentSchema,
  createEmptyBlock,
  parseStoryImport,
  type StoryBlockType,
} from '../schema'
import { buildSampleStoryContent } from '../sample'
import { applyMergeResolution, mergeAssistantContent } from '../merge'
import {
  MIN_BODY_FONT_PX,
  hideLastVisibleBlock,
  isBlockRenderedInExport,
  measurePageLayout,
  moveOverflowToNewPage,
} from '../layout-fit'
import { getEffectiveFootnote, runStoryChecks } from '../checks'

describe('Count Stories validation (Zod schema)', () => {
  it('validates the seeded 4-page "0-0: the first pitch" draft with exact 2026 numbers', () => {
    const sample = buildSampleStoryContent()
    const parsed = StoryContentSchema.safeParse(sample)
    expect(parsed.success).toBe(true)
    expect(sample.pages).toHaveLength(4)
    expect(sample.pages[0].hero?.value).toBe('61.3%')
    expect(sample.pages[0].hero?.n).toBe(182556)
    expect(sample.pages[1].hero?.value).toBe('69.5%')
    expect(sample.pages[2].hero?.value).toBe('53.8%')
    expect(sample.pages[3].hero?.value).toBe('31.8%')
    // Every page has a short text block and an empty prompt block
    for (const page of sample.pages) {
      expect(page.blocks.some(b => b.type === 'text' && b.body.trim().length > 0)).toBe(true)
      expect(page.blocks.some(b => b.type === 'prompt' && b.body === '')).toBe(true)
    }
  })

  it('validates all 10 supported block types', () => {
    const allTypes: StoryBlockType[] = [
      'text', 'prompt', 'stats', 'bars', 'ranking', 'trend', 'compare', 'zone', 'image', 'takeaway',
    ]
    const content = buildSampleStoryContent()
    content.pages[0].blocks = allTypes.map((t, i) => createEmptyBlock(t, `b-${i}`, 'assistant'))
    const parsed = StoryContentSchema.safeParse(content)
    expect(parsed.success).toBe(true)
  })

  it('rejects stats blocks with more than 4 items and invalid schemaVersion', () => {
    const badStats = buildSampleStoryContent()
    badStats.pages[0].blocks = [
      {
        id: 'too-many',
        type: 'stats',
        author: 'assistant',
        items: [
          { label: 'A', value: '1', n: 10 },
          { label: 'B', value: '2', n: 10 },
          { label: 'C', value: '3', n: 10 },
          { label: 'D', value: '4', n: 10 },
          { label: 'E', value: '5', n: 10 },
        ],
      },
    ]
    expect(StoryContentSchema.safeParse(badStats).success).toBe(false)

    const badVersion = { ...buildSampleStoryContent(), schemaVersion: 2 }
    expect(StoryContentSchema.safeParse(badVersion).success).toBe(false)
  })

  it('parses both full draft envelopes and bare StoryContent objects on JSON import', () => {
    const content = buildSampleStoryContent()
    const rawResult = parseStoryImport(content)
    expect(rawResult.content.pages).toHaveLength(4)

    const envResult = parseStoryImport({
      title: '0-0: the first pitch',
      slug: '0-0-the-first-pitch',
      source: 'assistant',
      content,
    })
    expect(envResult.title).toBe('0-0: the first pitch')
    expect(envResult.content.pages).toHaveLength(4)

    expect(() => parseStoryImport({ bad: true })).toThrow()
  })
})

describe('Count Stories safe merge rule', () => {
  it('never overwrites blocks marked author="george", updates untouched assistant blocks, and surfaces conflicts', () => {
    const current = buildSampleStoryContent()
    // George edits p1-text and adds a custom takeaway block
    current.pages[0].blocks = current.pages[0].blocks.map(b =>
      b.id === 'p1-text' && b.type === 'text'
        ? { ...b, author: 'george', body: 'George custom analysis on 0-0 leverage.' }
        : b,
    )
    current.pages[0].blocks.push({
      id: 'george-note',
      type: 'takeaway',
      author: 'george',
      label: 'My note',
      body: 'Keep this block safe on re-import.',
    })

    // Newer assistant draft modifies both p1-text (conflict!) and p1-compare (safe auto-update!)
    const incoming = buildSampleStoryContent()
    incoming.pages[0].blocks = incoming.pages[0].blocks.map(b => {
      if (b.id === 'p1-text' && b.type === 'text') {
        return { ...b, author: 'assistant', body: 'Assistant revised paragraph.' }
      }
      if (b.id === 'p1-compare' && b.type === 'compare') {
        return {
          ...b,
          left: {
            title: 'After 0-1 (updated)',
            items: [{ label: 'Strikeout rate', value: '30.5%', n: 92000 }],
          },
        }
      }
      return b
    })

    const { merged, conflicts, changes } = mergeAssistantContent(current, incoming)

    // George's block is untouched in merged output
    const mergedText = merged.pages[0].blocks.find(b => b.id === 'p1-text')
    expect(mergedText?.type === 'text' && mergedText.body).toBe('George custom analysis on 0-0 leverage.')
    expect(mergedText?.author).toBe('george')

    // George-only block is preserved
    expect(merged.pages[0].blocks.some(b => b.id === 'george-note')).toBe(true)

    // Untouched assistant block was updated automatically
    const mergedCompare = merged.pages[0].blocks.find(b => b.id === 'p1-compare')
    expect(mergedCompare?.type === 'compare' && mergedCompare.left.title).toBe('After 0-1 (updated)')
    expect(changes.length).toBeGreaterThan(0)

    // Conflict was surfaced and can be resolved either way
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0].kind).toBe('block')
    if (conflicts[0].kind === 'block') {
      expect(conflicts[0].blockId).toBe('p1-text')
    }

    const keptMine = applyMergeResolution(merged, conflicts[0], 'mine')
    const keptText = keptMine.pages[0].blocks.find(b => b.id === 'p1-text')
    expect(keptText?.type === 'text' && keptText.body).toBe('George custom analysis on 0-0 leverage.')

    const accepted = applyMergeResolution(merged, conflicts[0], 'assistant')
    const acceptedText = accepted.pages[0].blocks.find(b => b.id === 'p1-text')
    expect(acceptedText?.type === 'text' && acceptedText.body).toBe('Assistant revised paragraph.')
  })
})

describe('Count Stories overflow, adaptive layout, and pre-export checks', () => {
  it('fits all 4 seeded pages inside 1080x1350 and keeps body text >= 22px', () => {
    const sample = buildSampleStoryContent()
    for (const page of sample.pages) {
      const report = measurePageLayout(page, { forExport: true })
      expect(report.isOverflow).toBe(false)
      expect(report.fillPct).toBeLessThan(100)
      expect(report.bodyFontSizePx).toBeGreaterThanOrEqual(MIN_BODY_FONT_PX)
    }
  })

  it('catches overflow without shrinking body text below 22px and resolves via moveOverflowToNewPage or hideLastVisibleBlock', () => {
    const content = buildSampleStoryContent()
    const longPara = 'Baseball pitchers fight for strike one because every pitch that follows changes the hitter swing decision. '.repeat(8)
    content.pages[0].blocks.push(
      { id: 'extra-1', type: 'text', author: 'george', body: longPara },
      { id: 'extra-2', type: 'text', author: 'george', body: longPara },
      { id: 'extra-3', type: 'text', author: 'george', body: longPara },
    )

    const before = measurePageLayout(content.pages[0], { forExport: true })
    expect(before.isOverflow).toBe(true)
    expect(before.bodyFontSizePx).toBe(MIN_BODY_FONT_PX)

    const checksBefore = runStoryChecks(content)
    expect(checksBefore.canExport).toBe(false)
    expect(checksBefore.errors.some(e => e.code === 'overflow')).toBe(true)

    const split = moveOverflowToNewPage(content, 0)
    expect(split.pages).toHaveLength(content.pages.length + 1)
    expect(measurePageLayout(split.pages[0], { forExport: true }).isOverflow).toBe(false)

    const hidden = hideLastVisibleBlock(content, 0)
    const lastExtra = hidden.pages[0].blocks.find(b => b.id === 'extra-3')
    expect(lastExtra?.hidden).toBe(true)
  })

  it('omits empty prompt blocks and hidden blocks from export and warns on missing n, footnote, non-zero trend, and betting wording', () => {
    const content = buildSampleStoryContent()
    // Empty prompt on page 1 is excluded from export
    const promptBlock = content.pages[0].blocks.find(b => b.type === 'prompt')!
    expect(isBlockRenderedInExport(promptBlock)).toBe(false)

    // Page 4 trend has startAtZero: false -> warns and automatically appends disclosure to footnote
    const p4Foot = getEffectiveFootnote(content, content.pages[3])
    expect(p4Foot.method).toContain('Trend axis does not start at zero.')

    // Introduce missing n, missing footnote field, and restricted wording
    content.footnote.updated = ''
    content.pages[0].hero = { value: '61.3%', label: 'First-pitch strikes', n: null }
    content.pages[0].blocks.push({
      id: 'bad-copy',
      type: 'text',
      author: 'george',
      body: 'This improves win probability and looks like a sharp betting lock.',
    })
    // Hidden block with missing n should NOT trigger a warning
    content.pages[0].blocks.push({
      id: 'hidden-stat',
      type: 'stats',
      author: 'george',
      hidden: true,
      items: [{ label: 'Hidden', value: '99%', n: null }],
    })

    const report = runStoryChecks(content)
    expect(report.warnings.some(w => w.code === 'missing-n')).toBe(true)
    expect(report.warnings.some(w => w.code === 'missing-footnote')).toBe(true)
    expect(report.warnings.some(w => w.code === 'trend-non-zero')).toBe(true)
    expect(report.warnings.some(w => w.code === 'banned-wording')).toBe(true)
    expect(report.warnings.some(w => w.blockId === 'hidden-stat')).toBe(false)
  })
})

describe('Count Stories admin API auth guard', () => {
  it('returns 401 to signed-out requests on every /api/admin/stories route handler', async () => {
    const { NextRequest } = await import('next/server')
    const rootRoute = await import('@/app/api/admin/stories/route')
    const idRoute = await import('@/app/api/admin/stories/[id]/route')
    const dupRoute = await import('@/app/api/admin/stories/[id]/duplicate/route')
    const mergeRoute = await import('@/app/api/admin/stories/[id]/merge/route')
    const restoreRoute = await import('@/app/api/admin/stories/[id]/revisions/[revId]/restore/route')

    const makeReq = (url: string, method = 'GET') => new NextRequest(`http://localhost:3000${url}`, { method })

    const paramsId = { params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000000' }) }
    const paramsRev = {
      params: Promise.resolve({
        id: '00000000-0000-0000-0000-000000000000',
        revId: '00000000-0000-0000-0000-000000000001',
      }),
    }

    expect((await rootRoute.GET(makeReq('/api/admin/stories'))).status).toBe(401)
    expect((await rootRoute.POST(makeReq('/api/admin/stories', 'POST'))).status).toBe(401)
    expect((await idRoute.GET(makeReq('/api/admin/stories/x'), paramsId)).status).toBe(401)
    expect((await idRoute.PATCH(makeReq('/api/admin/stories/x', 'PATCH'), paramsId)).status).toBe(401)
    expect((await idRoute.DELETE(makeReq('/api/admin/stories/x', 'DELETE'), paramsId)).status).toBe(401)
    expect((await dupRoute.POST(makeReq('/api/admin/stories/x/duplicate', 'POST'), paramsId)).status).toBe(401)
    expect((await mergeRoute.POST(makeReq('/api/admin/stories/x/merge', 'POST'), paramsId)).status).toBe(401)
    expect((await restoreRoute.POST(makeReq('/api/admin/stories/x/revisions/y/restore', 'POST'), paramsRev)).status).toBe(401)
  })
})
