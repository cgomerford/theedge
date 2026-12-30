// src/lib/count-stories/schema.ts
//
// Zod schema and TypeScript types for Count Stories content, drafts, and JSON import/export.

import { z } from 'zod'

export const STORY_STATUSES = ['draft', 'edited', 'final'] as const
export type StoryStatus = (typeof STORY_STATUSES)[number]

export const STORY_SOURCES = ['assistant', 'manual'] as const
export type StorySource = (typeof STORY_SOURCES)[number]

export const STORY_AUTHORS = ['assistant', 'george'] as const
export type StoryAuthor = (typeof STORY_AUTHORS)[number]

export const STORY_LAYOUTS = ['data-led', 'balanced', 'writing-led'] as const
export type StoryLayoutPreset = (typeof STORY_LAYOUTS)[number]

export const SampleSizeSchema = z.number().int().nonnegative().nullable().optional()

export const StoryFootnoteSchema = z.object({
  source: z.string(),
  method: z.string(),
  sample: z.string(),
  updated: z.string(),
})
export type StoryFootnote = z.infer<typeof StoryFootnoteSchema>

export const StoryHeroSchema = z.object({
  value: z.string(),
  label: z.string(),
  n: SampleSizeSchema,
})
export type StoryHero = z.infer<typeof StoryHeroSchema>

const BaseBlockFields = {
  id: z.string().min(1),
  author: z.enum(STORY_AUTHORS).default('assistant'),
  hidden: z.boolean().optional(),
}

export const TextBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal('text'),
  body: z.string(),
})

export const PromptBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal('prompt'),
  question: z.string(),
  body: z.string(),
})

export const StatItemSchema = z.object({
  label: z.string(),
  value: z.string(),
  n: SampleSizeSchema,
  compare: z.string().optional(),
})

export const StatsBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal('stats'),
  items: z.array(StatItemSchema).max(4),
})

export const BarMarkerSchema = z.object({
  value: z.number(),
  label: z.string(),
})

export const BarItemSchema = z.object({
  label: z.string(),
  value: z.number(),
  display: z.string(),
  n: SampleSizeSchema,
  highlight: z.boolean().optional(),
})

export const BarsBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal('bars'),
  title: z.string(),
  items: z.array(BarItemSchema),
  marker: BarMarkerSchema.optional(),
})

export const RankingExtraSchema = z.object({
  label: z.string(),
  display: z.string(),
  n: SampleSizeSchema,
})

export const RankingRowSchema = z.object({
  name: z.string(),
  team: z.string().optional(),
  value: z.number(),
  display: z.string(),
  n: SampleSizeSchema,
  extra: z.array(RankingExtraSchema).optional(),
  note: z.string().optional(),
})

export const RankingBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal('ranking'),
  title: z.string(),
  metric: z.string(),
  rows: z.array(RankingRowSchema),
  marker: BarMarkerSchema.optional(),
})

export const TrendPointSchema = z.object({
  x: z.string(),
  y: z.number(),
  display: z.string(),
  n: SampleSizeSchema,
})

export const TrendBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal('trend'),
  title: z.string(),
  points: z.array(TrendPointSchema),
  startAtZero: z.boolean(),
})

export const CompareItemSchema = z.object({
  label: z.string(),
  value: z.string(),
  n: SampleSizeSchema,
  detail: z.string().optional(),
})

export const CompareSideSchema = z.object({
  title: z.string(),
  items: z.array(CompareItemSchema),
})

export const CompareBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal('compare'),
  left: CompareSideSchema,
  right: CompareSideSchema,
})

export const ZoneCellSchema = z.object({
  x: z.number().int().min(0).max(4),
  y: z.number().int().min(0).max(4),
  value: z.number(),
  display: z.string().optional(),
})

export const ZoneBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal('zone'),
  title: z.string(),
  cells: z.array(ZoneCellSchema),
  caption: z.string(),
  n: SampleSizeSchema,
})

export const ImageBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal('image'),
  url: z.string(),
  caption: z.string(),
  credit: z.string(),
})

export const TakeawayBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal('takeaway'),
  label: z.string(),
  body: z.string(),
})

export const StoryBlockSchema = z.discriminatedUnion('type', [
  TextBlockSchema,
  PromptBlockSchema,
  StatsBlockSchema,
  BarsBlockSchema,
  RankingBlockSchema,
  TrendBlockSchema,
  CompareBlockSchema,
  ZoneBlockSchema,
  ImageBlockSchema,
  TakeawayBlockSchema,
])
export type StoryBlock = z.infer<typeof StoryBlockSchema>
export type StoryBlockType = StoryBlock['type']

export const StoryPageSchema = z.object({
  id: z.string().min(1),
  kicker: z.string(),
  headline: z.string(),
  intro: z.string(),
  hero: StoryHeroSchema.nullable(),
  blocks: z.array(StoryBlockSchema),
  footnote: StoryFootnoteSchema.optional(),
  layout: z.enum(STORY_LAYOUTS).optional(),
  editedFields: z.array(z.string()).optional(),
})
export type StoryPage = z.infer<typeof StoryPageSchema>

export const StoryContentSchema = z.object({
  schemaVersion: z.literal(1),
  theme: z.literal('clean').default('clean'),
  footnote: StoryFootnoteSchema,
  pages: z.array(StoryPageSchema).min(1),
})
export type StoryContent = z.infer<typeof StoryContentSchema>

export const StoryDraftRecordSchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(1),
  title: z.string().min(1),
  series: z.string(),
  topic: z.string(),
  status: z.enum(STORY_STATUSES),
  content: StoryContentSchema,
  post_text: z.string(),
  source: z.enum(STORY_SOURCES),
  revision: z.number().int().positive(),
  created_at: z.string(),
  updated_at: z.string(),
})
export type StoryDraftRecord = z.infer<typeof StoryDraftRecordSchema>

export interface StoryDraftSummary {
  id: string
  slug: string
  title: string
  series: string
  topic: string
  status: StoryStatus
  source: StorySource
  revision: number
  page_count: number
  created_at: string
  updated_at: string
}

export interface StoryRevisionRecord {
  id: string
  draft_id: string
  revision: number
  title: string
  status: StoryStatus
  content: StoryContent
  post_text: string
  source: StorySource
  saved_at: string
}

/** Accepts either a full draft envelope or a bare StoryContent object when importing JSON. */
export const StoryImportEnvelopeSchema = z.object({
  title: z.string().min(1).optional(),
  slug: z.string().min(1).optional(),
  series: z.string().optional(),
  topic: z.string().optional(),
  status: z.enum(STORY_STATUSES).optional(),
  post_text: z.string().optional(),
  source: z.enum(STORY_SOURCES).optional(),
  content: StoryContentSchema,
})

export function parseStoryImport(input: unknown): {
  title?: string
  slug?: string
  series?: string
  topic?: string
  status?: StoryStatus
  post_text?: string
  source?: StorySource
  content: StoryContent
} {
  const envelope = StoryImportEnvelopeSchema.safeParse(input)
  if (envelope.success) return envelope.data
  const raw = StoryContentSchema.safeParse(input)
  if (raw.success) return { content: raw.data }
  const firstErr = envelope.error.issues[0] ?? raw.error.issues[0]
  const path = firstErr?.path?.length ? `${firstErr.path.join('.')}: ` : ''
  throw new Error(`${path}${firstErr?.message ?? 'Invalid story JSON'}`)
}

export function slugifyStory(value: string): string {
  const clean = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72)
  return clean || `story-${Date.now().toString(36)}`
}

export function createEmptyBlock(type: StoryBlockType, id: string, author: StoryAuthor = 'george'): StoryBlock {
  switch (type) {
    case 'text':
      return { id, type: 'text', author, body: 'Write your analysis here. Use **bold** or *italic* sparingly.' }
    case 'prompt':
      return { id, type: 'prompt', author, question: 'What stands out to you about this pattern?', body: '' }
    case 'stats':
      return {
        id,
        type: 'stats',
        author,
        items: [
          { label: 'Metric A', value: '30.0%', n: 1000 },
          { label: 'Metric B', value: '15.0%', n: 1000 },
        ],
      }
    case 'bars':
      return {
        id,
        type: 'bars',
        author,
        title: 'Comparison',
        items: [
          { label: 'Group A', value: 64.0, display: '64.0%', n: 500, highlight: true },
          { label: 'Group B', value: 52.0, display: '52.0%', n: 500 },
        ],
      }
    case 'ranking':
      return {
        id,
        type: 'ranking',
        author,
        title: 'Leaders',
        metric: 'Rate',
        rows: [
          { name: 'Player One', team: 'MLB', value: 68.0, display: '68.0%', n: 450, note: '' },
          { name: 'Player Two', team: 'MLB', value: 65.5, display: '65.5%', n: 420, note: '' },
        ],
      }
    case 'trend':
      return {
        id,
        type: 'trend',
        author,
        title: 'Multi-year trend',
        startAtZero: false,
        points: [
          { x: '2022', y: 30.7, display: '30.7%', n: 180000 },
          { x: '2026', y: 31.8, display: '31.8%', n: 182556 },
        ],
      }
    case 'compare':
      return {
        id,
        type: 'compare',
        author,
        left: { title: 'After 0-1', items: [{ label: 'Strikeout rate', value: '30.3%', n: 91856 }] },
        right: { title: 'After 1-0', items: [{ label: 'Strikeout rate', value: '18.4%', n: 70046 }] },
      }
    case 'zone':
      return {
        id,
        type: 'zone',
        author,
        title: 'First-pitch location',
        caption: 'Catcher view, 3x3 strike zone (% of pitches)',
        n: 1000,
        cells: [
          { x: 0, y: 0, value: 9 }, { x: 1, y: 0, value: 12 }, { x: 2, y: 0, value: 10 },
          { x: 0, y: 1, value: 11 }, { x: 1, y: 1, value: 16 }, { x: 2, y: 1, value: 12 },
          { x: 0, y: 2, value: 8 }, { x: 1, y: 2, value: 13 }, { x: 2, y: 2, value: 9 },
        ],
      }
    case 'image':
      return { id, type: 'image', author, url: '', caption: '', credit: 'x9Lab' }
    case 'takeaway':
      return { id, type: 'takeaway', author, label: 'Takeaway', body: 'One concise closing thought.' }
  }
}
