// src/lib/count-stories/sample.ts
//
// Seeded sample draft ("0-0: the first pitch") and starting layout preset builders.

import type { StoryContent, StoryLayoutPreset, StoryPage } from './schema'

export const SAMPLE_STORY_SLUG = '0-0-the-first-pitch'
export const SAMPLE_STORY_TITLE = '0-0: the first pitch'
export const SAMPLE_STORY_SERIES = 'Count Stories'
export const SAMPLE_STORY_TOPIC = '0-0 First-Pitch Strike Rate'

export const SAMPLE_STORY_POST_TEXT = `0-0: the first pitch.

61.3% of MLB plate appearances started with a strike in 2026 (111,874 of 182,556).

After 0-1: 30.3% K, 5.2% BB.
After 1-0: 18.4% K, 15.8% BB.

Trevor Rogers led baseball at 69.5%. Andrew Alvarez sat at 53.8%. Meanwhile, first-pitch swings crept up from 30.7% in 2022 to 31.8% in 2026.`

export function buildSampleStoryContent(): StoryContent {
  return {
    schemaVersion: 1,
    theme: 'clean',
    footnote: {
      source: 'Public Statcast via Baseball Savant',
      method: 'Regular season pitch-level count splits',
      sample: '2026 MLB regular season',
      updated: '30 Dec 2026',
    },
    pages: [
      {
        id: 'p1-league',
        layout: 'balanced',
        kicker: 'COUNT STORIES · 0-0',
        headline: 'The first pitch splits the entire plate appearance.',
        intro: 'More than six in ten plate appearances opened with a strike in 2026, setting up two completely different games by pitch two.',
        hero: {
          value: '61.3%',
          label: 'MLB first-pitch strike rate (111,874 of 182,556)',
          n: 182556,
        },
        blocks: [
          {
            id: 'p1-compare',
            type: 'compare',
            author: 'assistant',
            left: {
              title: 'After 0-1',
              items: [
                { label: 'Strikeout rate', value: '30.3%', n: 91856 },
                { label: 'Walk rate', value: '5.2%', n: 91856 },
              ],
            },
            right: {
              title: 'After 1-0',
              items: [
                { label: 'Strikeout rate', value: '18.4%', n: 70046 },
                { label: 'Walk rate', value: '15.8%', n: 70046 },
              ],
            },
          },
          {
            id: 'p1-text',
            type: 'text',
            author: 'assistant',
            body: 'Falling behind **0-1** adds nearly twelve percentage points to the strikeout rate while cutting walks to a third of the **1-0** baseline. The count tilts immediately on pitch one.',
          },
          {
            id: 'p1-prompt',
            type: 'prompt',
            author: 'assistant',
            question: 'What is your opening angle on why the first pitch changes hitter posture right away?',
            body: '',
          },
        ],
      },
      {
        id: 'p2-highest',
        layout: 'balanced',
        kicker: 'COUNT STORIES · LEADERS',
        headline: 'Trevor Rogers owned the 0-0 count.',
        intro: 'No qualified arm attacked the first pitch more consistently than Rogers in 2026, clearing the league average by more than eight points.',
        hero: {
          value: '69.5%',
          label: 'Trevor Rogers first-pitch strike rate (482 of 694)',
          n: 694,
        },
        blocks: [
          {
            id: 'p2-ranking',
            type: 'ranking',
            author: 'assistant',
            title: 'Highest first-pitch strike rate (2026)',
            metric: 'F-Strike%',
            marker: { value: 61.3, label: 'MLB avg 61.3%' },
            rows: [
              {
                name: 'Trevor Rogers',
                team: 'BAL',
                value: 69.5,
                display: '69.5%',
                n: 694,
                extra: [{ label: 'Strikes', display: '482 / 694', n: 694 }],
                note: '',
              },
              {
                name: 'MLB Average',
                value: 61.3,
                display: '61.3%',
                n: 182556,
                extra: [{ label: 'Gap', display: '+8.2 pts', n: 694 }],
                note: '',
              },
            ],
          },
          {
            id: 'p2-text',
            type: 'text',
            author: 'assistant',
            body: 'At **482 first-pitch strikes in 694 plate appearances**, Rogers started nearly seven of every ten hitters in a hole before his secondary mix even entered the sequence.',
          },
          {
            id: 'p2-prompt',
            type: 'prompt',
            author: 'assistant',
            question: 'Add a scouting note on how Rogers gets ahead on 0-0 (fastball shape, command, or pitch mix).',
            body: '',
          },
        ],
      },
      {
        id: 'p3-lowest',
        layout: 'balanced',
        kicker: 'COUNT STORIES · THE OTHER END',
        headline: 'Andrew Alvarez lived behind in the count.',
        intro: 'At the bottom of the 2026 board, Alvarez opened almost half his plate appearances at 1-0.',
        hero: {
          value: '53.8%',
          label: 'Andrew Alvarez first-pitch strike rate (255 of 474)',
          n: 474,
        },
        blocks: [
          {
            id: 'p3-bars',
            type: 'bars',
            author: 'assistant',
            title: 'First-pitch strike gap across the board',
            marker: { value: 61.3, label: 'MLB avg 61.3%' },
            items: [
              { label: 'Trevor Rogers (High)', value: 69.5, display: '69.5%', n: 694 },
              { label: 'MLB Average', value: 61.3, display: '61.3%', n: 182556 },
              { label: 'Andrew Alvarez (Low)', value: 53.8, display: '53.8%', n: 474, highlight: true },
            ],
          },
          {
            id: 'p3-text',
            type: 'text',
            author: 'assistant',
            body: 'With **255 strikes on 474 first pitches**, Alvarez trailed the league rate by **7.5 percentage points** and gave hitters nearly twice as many 1-0 openings as Rogers.',
          },
          {
            id: 'p3-prompt',
            type: 'prompt',
            author: 'assistant',
            question: 'What does living at 53.8% first-pitch strikes force a pitcher to do on pitch two?',
            body: '',
          },
        ],
      },
      {
        id: 'p4-trend',
        layout: 'balanced',
        kicker: 'COUNT STORIES · THE SHIFT',
        headline: 'Hitters are ambushing 0-0 more often.',
        intro: 'League first-pitch swing rate rose by 1.1 percentage points between 2022 and 2026 as hitters hunted early fastballs.',
        hero: {
          value: '31.8%',
          label: '2026 MLB first-pitch swing rate (up from 30.7% in 2022)',
          n: 182556,
        },
        blocks: [
          {
            id: 'p4-trend-chart',
            type: 'trend',
            author: 'assistant',
            title: 'MLB first-pitch swing rate (2022 vs 2026)',
            startAtZero: false,
            points: [
              { x: '2022', y: 30.7, display: '30.7%', n: 181420 },
              { x: '2026', y: 31.8, display: '31.8%', n: 182556 },
            ],
          },
          {
            id: 'p4-text',
            type: 'text',
            author: 'assistant',
            body: 'With pitchers working harder to steal **0-1**, hitters have nudged their first-pitch swing rate from **30.7%** in 2022 to **31.8%** in 2026. Pitch one is no longer an automatic take.',
          },
          {
            id: 'p4-prompt',
            type: 'prompt',
            author: 'assistant',
            question: 'Write your closing takeaway on how the 0-0 tug-of-war plays out across a full season.',
            body: '',
          },
        ],
      },
    ],
  }
}

export function buildPresetPage(layout: StoryLayoutPreset, index: number): StoryPage {
  const uid = `p${index + 1}-${Date.now().toString(36)}`
  if (layout === 'data-led') {
    return {
      id: uid,
      layout: 'data-led',
      kicker: `COUNT STORIES · PAGE ${String(index + 1).padStart(2, '0')}`,
      headline: 'Lead with the number.',
      intro: 'One line framing the split before the chart takes center stage.',
      hero: { value: '61.3%', label: 'Primary headline metric', n: 1000 },
      blocks: [
        {
          id: `${uid}-bars`,
          type: 'bars',
          author: 'george',
          title: 'Key split',
          items: [
            { label: 'Leader', value: 69.5, display: '69.5%', n: 694, highlight: true },
            { label: 'League Avg', value: 61.3, display: '61.3%', n: 182556 },
            { label: 'Laggard', value: 53.8, display: '53.8%', n: 474 },
          ],
          marker: { value: 61.3, label: 'MLB avg' },
        },
        {
          id: `${uid}-stats`,
          type: 'stats',
          author: 'george',
          items: [
            { label: 'After 0-1 K%', value: '30.3%', n: 91856 },
            { label: 'After 1-0 K%', value: '18.4%', n: 70046 },
          ],
        },
      ],
    }
  }
  if (layout === 'writing-led') {
    return {
      id: uid,
      layout: 'writing-led',
      kicker: `COUNT STORIES · PAGE ${String(index + 1).padStart(2, '0')}`,
      headline: 'One number, room to explain why it matters.',
      intro: 'Use this layout when the baseball context carries the slide.',
      hero: { value: '61.3%', label: 'Anchor metric for the essay', n: 182556 },
      blocks: [
        {
          id: `${uid}-text-1`,
          type: 'text',
          author: 'george',
          body: 'Open with the mechanism behind the number. Keep sentences tight, concrete, and grounded in what happens between pitcher and hitter.',
        },
        {
          id: `${uid}-text-2`,
          type: 'text',
          author: 'george',
          body: 'Add a second paragraph connecting the count split to pitch sequencing, approach adjustments, or roster-level trends across the season.',
        },
        {
          id: `${uid}-takeaway`,
          type: 'takeaway',
          author: 'george',
          label: 'Bottom line',
          body: 'One memorable closing sentence for the reader to carry into the next slide.',
        },
      ],
    }
  }
  return {
    id: uid,
    layout: 'balanced',
    kicker: `COUNT STORIES · PAGE ${String(index + 1).padStart(2, '0')}`,
    headline: 'Half visual, half writing.',
    intro: 'Pair one clean chart with two crisp paragraphs of interpretation.',
    hero: { value: '61.3%', label: 'Headline stat', n: 182556 },
    blocks: [
      {
        id: `${uid}-bars`,
        type: 'bars',
        author: 'george',
        title: 'Comparison',
        items: [
          { label: 'Group A', value: 69.5, display: '69.5%', n: 694, highlight: true },
          { label: 'MLB Avg', value: 61.3, display: '61.3%', n: 182556 },
        ],
      },
      {
        id: `${uid}-text`,
        type: 'text',
        author: 'george',
        body: 'Explain what the visual reveals and what a coach or front-office analyst notices first.',
      },
    ],
  }
}

export function buildBlankStoryContent(layout: StoryLayoutPreset = 'balanced'): StoryContent {
  return {
    schemaVersion: 1,
    theme: 'clean',
    footnote: {
      source: 'Public Statcast via Baseball Savant',
      method: 'Regular season pitch-level count splits',
      sample: '2026 MLB regular season',
      updated: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    },
    pages: [
      buildPresetPage(layout, 0),
      buildPresetPage(layout, 1),
      buildPresetPage(layout, 2),
      buildPresetPage(layout, 3),
    ],
  }
}
