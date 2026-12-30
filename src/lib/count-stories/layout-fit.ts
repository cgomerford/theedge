// src/lib/count-stories/layout-fit.ts
//
// Deterministic 1080x1350 page-budget calculator, adaptive chart compression,
// and one-click overflow actions for Count Stories.
//
// Hard guarantee: body text NEVER shrinks below 22px at 1080px canvas width.

import type { StoryBlock, StoryContent, StoryPage } from './schema'
import { STORY_THEMES } from './theme'

export const STORY_FRAME_WIDTH = STORY_THEMES.clean.width // 1080
export const STORY_FRAME_HEIGHT = STORY_THEMES.clean.height // 1350
export const MIN_BODY_FONT_PX = STORY_THEMES.clean.minBodyFontSize // 22
export const DEFAULT_BODY_FONT_PX = STORY_THEMES.clean.defaultBodyFontSize // 24

// Chrome reservation inside the 1080x1350 frame:
// top padding (64) + brand bar (42) + gap (22) + bottom footer (82) + bottom padding (52) = 262px
export const CHROME_RESERVED_PX = 262
export const AVAILABLE_BODY_PX = STORY_FRAME_HEIGHT - CHROME_RESERVED_PX // 1088px

export const MIN_CHART_SCALE = 0.72
export const BLOCK_GAP_PX = 22

export interface BlockHeightEstimate {
  id: string
  type: StoryBlock['type']
  isChart: boolean
  heightPx: number
}

export interface PageLayoutReport {
  pageId: string
  usedPx: number
  availablePx: number
  fillPct: number
  overflowPx: number
  isOverflow: boolean
  chartScale: number
  bodyFontSizePx: number
  blocks: BlockHeightEstimate[]
}

export function isBlockRenderedInExport(block: StoryBlock): boolean {
  if (block.hidden) return false
  if (block.type === 'prompt' && block.body.trim().length === 0) return false
  return true
}

function estimateWrappedLines(text: string, charsPerLine: number): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  const paragraphs = trimmed.split(/\n+/)
  return paragraphs.reduce((sum, p) => {
    const clean = p.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1').trim()
    if (!clean) return sum
    return sum + Math.max(1, Math.ceil(clean.length / charsPerLine))
  }, 0)
}

function estimateHeaderHeight(page: StoryPage): number {
  let h = 0
  if (page.kicker.trim()) h += 24
  if (page.headline.trim()) {
    const lines = estimateWrappedLines(page.headline, 31)
    h += lines * 56 + 10
  }
  if (page.intro.trim()) {
    const lines = estimateWrappedLines(page.intro, 60)
    h += lines * 33 + 12
  }
  if (page.hero) {
    const labelLines = Math.max(1, estimateWrappedLines(page.hero.label, 48))
    h += 96 + labelLines * 26 + 26
  }
  return h
}

const CHART_TYPES = new Set<StoryBlock['type']>(['bars', 'ranking', 'trend', 'zone', 'image'])

function estimateBlockHeight(
  block: StoryBlock,
  chartScale: number,
  bodyFontPx: number,
  includeEmptyPrompts: boolean,
): number {
  if (block.hidden) return 0
  if (block.type === 'prompt' && !includeEmptyPrompts && block.body.trim().length === 0) return 0

  const lineHeight = Math.round(bodyFontPx * 1.48)
  const charsPerLine = Math.round((936 / (bodyFontPx * 0.52)))

  switch (block.type) {
    case 'text': {
      const paragraphs = block.body.trim().split(/\n\s*\n/).filter(Boolean)
      const lines = estimateWrappedLines(block.body, charsPerLine)
      const paraGaps = Math.max(0, paragraphs.length - 1) * 14
      return Math.max(lineHeight, lines * lineHeight + paraGaps)
    }
    case 'prompt': {
      if (!block.body.trim()) return 96 // editor prompt card height
      const paragraphs = block.body.trim().split(/\n\s*\n/).filter(Boolean)
      const lines = estimateWrappedLines(block.body, charsPerLine)
      const paraGaps = Math.max(0, paragraphs.length - 1) * 14
      return Math.max(lineHeight, lines * lineHeight + paraGaps)
    }
    case 'stats': {
      return 128
    }
    case 'compare': {
      const maxRows = Math.max(block.left.items.length, block.right.items.length, 1)
      return 74 + maxRows * 52
    }
    case 'takeaway': {
      const lines = Math.max(1, estimateWrappedLines(block.body, charsPerLine - 6))
      return 48 + lines * Math.round(lineHeight * 0.96) + 28
    }
    case 'bars': {
      const rowH = Math.round(54 * chartScale)
      return Math.round(62 + Math.max(1, block.items.length) * Math.max(36, rowH))
    }
    case 'ranking': {
      const rowsH = block.rows.reduce((sum, row) => {
        const base = Math.max(46, Math.round(62 * chartScale))
        const noteH = row.note?.trim()
          ? estimateWrappedLines(row.note, 68) * 24 + 8
          : 0
        return sum + base + noteH
      }, 0)
      return 64 + Math.max(54, rowsH)
    }
    case 'trend': {
      return Math.max(185, Math.round(256 * chartScale))
    }
    case 'zone': {
      return Math.max(210, Math.round(290 * chartScale))
    }
    case 'image': {
      return Math.max(190, Math.round(295 * chartScale))
    }
  }
}

export function measurePageLayout(
  page: StoryPage,
  opts?: { forExport?: boolean; domOverflowPx?: number },
): PageLayoutReport {
  const forExport = opts?.forExport ?? true
  const headerH = estimateHeaderHeight(page)

  const calc = (chartScale: number, bodyFontPx: number) => {
    const blocks: BlockHeightEstimate[] = []
    let blocksTotal = 0
    for (const block of page.blocks) {
      const h = estimateBlockHeight(block, chartScale, bodyFontPx, !forExport)
      if (h > 0) {
        blocks.push({ id: block.id, type: block.type, isChart: CHART_TYPES.has(block.type), heightPx: h })
        blocksTotal += h
      }
    }
    const gaps = blocks.length > 0 ? blocks.length * BLOCK_GAP_PX : 0
    return { total: headerH + blocksTotal + gaps, blocks }
  }

  // Pass 1: natural spacing (24px body, full chart height)
  let bodyFontSizePx = DEFAULT_BODY_FONT_PX
  let chartScale = 1
  let pass = calc(chartScale, bodyFontSizePx)

  // Pass 2: gently compress chart height down to MIN_CHART_SCALE as writing grows
  if (pass.total > AVAILABLE_BODY_PX) {
    const hasCharts = pass.blocks.some(b => b.isChart)
    if (hasCharts) {
      const minPass = calc(MIN_CHART_SCALE, bodyFontSizePx)
      const compressible = Math.max(1, pass.total - minPass.total)
      const excess = pass.total - AVAILABLE_BODY_PX
      const ratio = Math.min(1, excess / compressible)
      chartScale = Number((1 - ratio * (1 - MIN_CHART_SCALE)).toFixed(3))
      pass = calc(chartScale, bodyFontSizePx)
    }
  }

  // Pass 3: allow body font to step down only to MIN_BODY_FONT_PX (22px), never smaller
  if (pass.total > AVAILABLE_BODY_PX) {
    bodyFontSizePx = MIN_BODY_FONT_PX
    pass = calc(chartScale, bodyFontSizePx)
  }

  const estimatedOverflow = Math.max(0, Math.round(pass.total - AVAILABLE_BODY_PX))
  const domOverflow = opts?.domOverflowPx && opts.domOverflowPx > 2 ? Math.round(opts.domOverflowPx) : 0
  const overflowPx = Math.max(estimatedOverflow, domOverflow)
  const usedPx = domOverflow > 0
    ? Math.max(Math.round(pass.total), AVAILABLE_BODY_PX + domOverflow)
    : Math.round(pass.total)
  const fillPct = Math.round((usedPx / AVAILABLE_BODY_PX) * 100)

  return {
    pageId: page.id,
    usedPx,
    availablePx: AVAILABLE_BODY_PX,
    fillPct,
    overflowPx,
    isOverflow: overflowPx > 0,
    chartScale,
    bodyFontSizePx,
    blocks: pass.blocks,
  }
}

/** Moves the trailing block(s) causing overflow on `pageIndex` onto a newly inserted next page. */
export function moveOverflowToNewPage(content: StoryContent, pageIndex: number): StoryContent {
  const page = content.pages[pageIndex]
  if (!page) return content

  const visibleIndices = page.blocks
    .map((b, i) => ({ b, i }))
    .filter(({ b }) => isBlockRenderedInExport(b))

  if (visibleIndices.length <= 1) return content

  // Walk backwards moving visible blocks until the current page fits (always keep at least 1 block).
  const movedIds = new Set<string>()
  let workingBlocks = [...page.blocks]

  for (let k = visibleIndices.length - 1; k >= 1; k--) {
    const candidate = visibleIndices[k]
    movedIds.add(candidate.b.id)
    workingBlocks = page.blocks.filter(b => !movedIds.has(b.id))
    const check = measurePageLayout({ ...page, blocks: workingBlocks }, { forExport: true })
    if (!check.isOverflow) break
  }

  const movedBlocks = page.blocks.filter(b => movedIds.has(b.id))
  if (movedBlocks.length === 0) return content

  const newPage: StoryPage = {
    id: `${page.id}-cont-${Date.now().toString(36)}`,
    layout: 'writing-led',
    kicker: page.kicker,
    headline: `${page.headline} (cont.)`,
    intro: '',
    hero: null,
    blocks: movedBlocks,
    footnote: page.footnote,
  }

  const nextPages = [...content.pages]
  nextPages[pageIndex] = { ...page, blocks: workingBlocks }
  nextPages.splice(pageIndex + 1, 0, newPage)

  return { ...content, pages: nextPages }
}

/** Hides the last visible block on `pageIndex` to recover space immediately. */
export function hideLastVisibleBlock(content: StoryContent, pageIndex: number): StoryContent {
  const page = content.pages[pageIndex]
  if (!page) return content

  for (let i = page.blocks.length - 1; i >= 0; i--) {
    if (isBlockRenderedInExport(page.blocks[i])) {
      const nextBlocks = page.blocks.map((b, idx) => (idx === i ? { ...b, hidden: true } : b))
      const nextPages = content.pages.map((p, idx) => (idx === pageIndex ? { ...p, blocks: nextBlocks } : p))
      return { ...content, pages: nextPages }
    }
  }
  return content
}
