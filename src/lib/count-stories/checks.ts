// src/lib/count-stories/checks.ts
//
// Pre-export integrity checks for Count Stories:
// - Missing sample size (n) on any visible number
// - Missing footnote fields (source, method, sample, updated)
// - Trend axis not starting at zero (warns + auto-appends note to effective footnote)
// - Betting, win probability, or prediction wording (reuses src/lib/banned-words.ts)
// - Page overflow (blocks PNG export until resolved)

import { lintProse } from '@/lib/banned-words'
import type { StoryContent, StoryFootnote, StoryPage } from './schema'
import { isBlockRenderedInExport, measurePageLayout, type PageLayoutReport } from './layout-fit'

export type StoryCheckSeverity = 'error' | 'warning'
export type StoryCheckCode =
  | 'overflow'
  | 'missing-n'
  | 'missing-footnote'
  | 'trend-non-zero'
  | 'banned-wording'

export interface StoryCheckIssue {
  id: string
  severity: StoryCheckSeverity
  code: StoryCheckCode
  pageIndex: number | null // null = deck-level (e.g. X caption)
  pageId: string | null
  blockId?: string
  message: string
}

export interface StoryCheckReport {
  issues: StoryCheckIssue[]
  errors: StoryCheckIssue[]
  warnings: StoryCheckIssue[]
  canExport: boolean
}

const EXTRA_STORY_BANNED_RE =
  /\b(win probability|win prob|bet|bets|betting|wager|gamble|gambling|predict|predicts|predicted|predicting|prediction|predictions|forecast|forecasts|forecasting|sportsbook|handicap|handicapping|over\/under)\b/gi

const NON_ZERO_AXIS_NOTE = 'Trend axis does not start at zero.'

export function pageHasNonZeroTrend(page: StoryPage): boolean {
  return page.blocks.some(
    b => isBlockRenderedInExport(b) && b.type === 'trend' && !b.startAtZero,
  )
}

export function getEffectiveFootnote(content: StoryContent, page: StoryPage): StoryFootnote {
  const base = page.footnote ?? content.footnote
  const hasNonZero = pageHasNonZeroTrend(page)
  let method = base.method.trim()
  if (hasNonZero && !method.toLowerCase().includes('not start at zero')) {
    method = method ? `${method} · ${NON_ZERO_AXIS_NOTE}` : NON_ZERO_AXIS_NOTE
  }
  return {
    source: base.source.trim(),
    method,
    sample: base.sample.trim(),
    updated: base.updated.trim(),
  }
}

function findWordingHits(text: string): string[] {
  if (!text.trim()) return []
  const words = new Set<string>()
  for (const hit of lintProse(text)) {
    words.add(hit.word.toLowerCase())
  }
  EXTRA_STORY_BANNED_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = EXTRA_STORY_BANNED_RE.exec(text))) {
    words.add(m[1].toLowerCase())
  }
  return [...words]
}

export function runStoryChecks(
  content: StoryContent,
  opts?: { postText?: string; layoutReports?: Record<string, PageLayoutReport> },
): StoryCheckReport {
  const issues: StoryCheckIssue[] = []
  let seq = 0
  const push = (issue: Omit<StoryCheckIssue, 'id'>) => {
    issues.push({ id: `chk-${++seq}`, ...issue })
  }

  content.pages.forEach((page, pageIndex) => {
    const label = `Page ${pageIndex + 1}`

    // 1. Overflow check (blocks export)
    const report = opts?.layoutReports?.[page.id] ?? measurePageLayout(page, { forExport: true })
    if (report.isOverflow) {
      push({
        severity: 'error',
        code: 'overflow',
        pageIndex,
        pageId: page.id,
        message: `${label} overflows the 1080x1350 frame by ~${report.overflowPx}px. Move overflow to a new page or hide a block before exporting.`,
      })
    }

    // 2. Footnote completeness check
    const rawFootnote = page.footnote ?? content.footnote
    const missingFootFields = (['source', 'method', 'sample', 'updated'] as const).filter(
      k => !rawFootnote[k]?.trim(),
    )
    if (missingFootFields.length > 0) {
      push({
        severity: 'warning',
        code: 'missing-footnote',
        pageIndex,
        pageId: page.id,
        message: `${label} footnote is missing: ${missingFootFields.join(', ')}.`,
      })
    }

    // 3. Missing sample size (n) on hero
    if (page.hero && page.hero.n == null) {
      push({
        severity: 'warning',
        code: 'missing-n',
        pageIndex,
        pageId: page.id,
        message: `${label} hero metric "${page.hero.label || page.hero.value}" has no sample size (n).`,
      })
    }

    // Collect visible prose for wording check
    const proseParts: string[] = [page.kicker, page.headline, page.intro]
    if (page.hero) proseParts.push(page.hero.label)

    // 4. Visible blocks (skip hidden blocks and empty prompt blocks)
    for (const block of page.blocks) {
      if (!isBlockRenderedInExport(block)) continue

      switch (block.type) {
        case 'text':
          proseParts.push(block.body)
          break
        case 'prompt':
          proseParts.push(block.body)
          break
        case 'takeaway':
          proseParts.push(block.label, block.body)
          break
        case 'image':
          proseParts.push(block.caption, block.credit)
          break
        case 'stats':
          for (const item of block.items) {
            proseParts.push(item.label, item.compare ?? '')
            if (item.n == null) {
              push({
                severity: 'warning',
                code: 'missing-n',
                pageIndex,
                pageId: page.id,
                blockId: block.id,
                message: `${label} stat "${item.label || item.value}" has no sample size (n).`,
              })
            }
          }
          break
        case 'bars':
          proseParts.push(block.title, block.marker?.label ?? '')
          for (const item of block.items) {
            proseParts.push(item.label)
            if (item.n == null) {
              push({
                severity: 'warning',
                code: 'missing-n',
                pageIndex,
                pageId: page.id,
                blockId: block.id,
                message: `${label} bar "${item.label}" has no sample size (n).`,
              })
            }
          }
          break
        case 'ranking':
          proseParts.push(block.title, block.metric, block.marker?.label ?? '')
          for (const row of block.rows) {
            proseParts.push(row.name, row.note ?? '')
            if (row.n == null) {
              push({
                severity: 'warning',
                code: 'missing-n',
                pageIndex,
                pageId: page.id,
                blockId: block.id,
                message: `${label} ranking row "${row.name}" has no sample size (n).`,
              })
            }
          }
          break
        case 'trend':
          proseParts.push(block.title)
          if (!block.startAtZero) {
            push({
              severity: 'warning',
              code: 'trend-non-zero',
              pageIndex,
              pageId: page.id,
              blockId: block.id,
              message: `${label} trend "${block.title}" does not start at zero (note added automatically to the footnote).`,
            })
          }
          for (const pt of block.points) {
            if (pt.n == null) {
              push({
                severity: 'warning',
                code: 'missing-n',
                pageIndex,
                pageId: page.id,
                blockId: block.id,
                message: `${label} trend point "${pt.x}" has no sample size (n).`,
              })
            }
          }
          break
        case 'compare':
          proseParts.push(block.left.title, block.right.title)
          for (const side of [block.left, block.right]) {
            for (const item of side.items) {
              proseParts.push(item.label, item.detail ?? '')
              if (item.n == null) {
                push({
                  severity: 'warning',
                  code: 'missing-n',
                  pageIndex,
                  pageId: page.id,
                  blockId: block.id,
                  message: `${label} compare item "${side.title}: ${item.label}" has no sample size (n).`,
                })
              }
            }
          }
          break
        case 'zone':
          proseParts.push(block.title, block.caption)
          if (block.n == null) {
            push({
              severity: 'warning',
              code: 'missing-n',
              pageIndex,
              pageId: page.id,
              blockId: block.id,
              message: `${label} zone grid "${block.title}" has no sample size (n).`,
            })
          }
          break
      }
    }

    // 5. Wording check per page
    const wordingHits = findWordingHits(proseParts.join('\n'))
    if (wordingHits.length > 0) {
      push({
        severity: 'warning',
        code: 'banned-wording',
        pageIndex,
        pageId: page.id,
        message: `${label} uses restricted betting/prediction wording: ${wordingHits.join(', ')}.`,
      })
    }
  })

  // Check X post caption wording too
  if (opts?.postText) {
    const captionHits = findWordingHits(opts.postText)
    if (captionHits.length > 0) {
      push({
        severity: 'warning',
        code: 'banned-wording',
        pageIndex: null,
        pageId: null,
        message: `X caption uses restricted betting/prediction wording: ${captionHits.join(', ')}.`,
      })
    }
  }

  const errors = issues.filter(i => i.severity === 'error')
  const warnings = issues.filter(i => i.severity === 'warning')
  return {
    issues,
    errors,
    warnings,
    canExport: errors.length === 0,
  }
}
