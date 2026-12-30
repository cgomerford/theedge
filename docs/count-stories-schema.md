# Count Stories Schema (`story_drafts`)

Count Stories turns MLB count data into a four-page editorial set (`1080x1350` logical, exported at `2160x2700` 2x PNG) for X.

Your assistant can insert drafts directly into the GCP Cloud SQL (`x9lab-db`) table `public.story_drafts` (RLS is enabled with no public policies; only server-side code reads and writes it via `getGcpSqlPool()`) OR paste the same JSON into the **Import JSON** dialog in `/admin/stories`.

---

## 1. Table Columns (`public.story_drafts`)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key (`gen_random_uuid()`) |
| `slug` | `text` (unique) | URL/file stem used for exports (`slug-01.png`, `slug-02.png`, ...) |
| `title` | `text` | Story title shown in `/admin/stories` |
| `series` | `text` | Default `'Count Stories'` |
| `topic` | `text` | Short topic tag (e.g., `'0-0 First-Pitch Strike Rate'`) |
| `status` | `text` | `'draft'`, `'edited'`, or `'final'` |
| `content` | `jsonb` | Validated by `StoryContentSchema` (shape below) |
| `post_text` | `text` | Suggested X post caption |
| `source` | `text` | `'assistant'` or `'manual'` |
| `revision` | `integer` | Incremented on every save (default `1`) |
| `created_at` | `timestamptz` | Auto-set |
| `updated_at` | `timestamptz` | Updated on every save |

---

## 2. `content` JSON Shape (`schemaVersion: 1`)

```ts
{
  schemaVersion: 1,
  theme: "clean",
  footnote: {
    source: string,   // e.g. "Public Statcast via Baseball Savant"
    method: string,   // e.g. "Regular season pitch-level count splits"
    sample: string,   // e.g. "2026 MLB regular season"
    updated: string   // e.g. "30 Dec 2026"
  },
  pages: Page[]       // At least 1 page (normally 4)
}
```

### `Page`

```ts
{
  id: string,                // Stable ID used for safe merges across revisions (e.g. "p1-league")
  kicker: string,            // Short uppercase eyebrow (e.g. "COUNT STORIES · 0-0")
  headline: string,          // Main page headline
  intro: string,             // Short lead sentence under the headline
  hero: {                    // Optional focal hero stat (or null)
    value: string,           // e.g. "61.3%"
    label: string,           // e.g. "MLB first-pitch strike rate (111,874 of 182,556)"
    n?: number | null        // Sample size (required to pass pre-export checks)
  } | null,
  layout?: "data-led" | "balanced" | "writing-led",
  blocks: Block[],
  footnote?: Footnote        // Optional per-page footnote override
}
```

---

## 3. Block Types

Every block shares three common fields:

```ts
{
  id: string,                      // Stable ID (required for merge safety)
  type: BlockType,
  author: "assistant" | "george",  // Set "assistant" on generated drafts
  hidden?: boolean                 // Hidden blocks stay in the draft but are omitted from PNG export
}
```

### Merge rule
When George edits any block in `/admin/stories/[id]`, its `author` switches to `"george"`. If a newer assistant draft is imported or merged later:
- Blocks with `author: "george"` are **never overwritten automatically**.
- Untouched `author: "assistant"` blocks update in place.
- Any conflict between George's edited block and a changed incoming assistant block is shown side-by-side so George can choose **Keep mine** or **Accept assistant**.

### Supported block shapes

1. **`text`** - editorial prose supporting paragraphs (blank line separated), `**bold**`, and `*italic*` only:
   ```json
   { "id": "p1-text", "type": "text", "author": "assistant", "body": "Falling behind **0-1** adds nearly twelve points to K%." }
   ```
2. **`prompt`** - a question from the assistant for George to answer. Only `body` is exported; if `body` is empty, the block is omitted from PNG export:
   ```json
   { "id": "p1-prompt", "type": "prompt", "author": "assistant", "question": "What stands out here?", "body": "" }
   ```
3. **`stats`** - up to 4 KPI tiles:
   ```json
   {
     "id": "p1-stats",
     "type": "stats",
     "author": "assistant",
     "items": [
       { "label": "After 0-1 K%", "value": "30.3%", "n": 91856, "compare": "+11.9 pts vs 1-0" }
     ]
   }
   ```
4. **`bars`** - horizontal comparison bars with optional league marker:
   ```json
   {
     "id": "p3-bars",
     "type": "bars",
     "author": "assistant",
     "title": "First-pitch strike gap",
     "marker": { "value": 61.3, "label": "MLB avg 61.3%" },
     "items": [
       { "label": "Trevor Rogers", "value": 69.5, "display": "69.5%", "n": 694, "highlight": true }
     ]
   }
   ```
5. **`ranking`** - leaderboard rows with optional team, extras, reference marker, and per-row `note` for George's commentary:
   ```json
   {
     "id": "p2-ranking",
     "type": "ranking",
     "author": "assistant",
     "title": "Highest first-pitch strike rate (2026)",
     "metric": "F-Strike%",
     "marker": { "value": 61.3, "label": "MLB avg 61.3%" },
     "rows": [
       {
         "name": "Trevor Rogers",
         "team": "BAL",
         "value": 69.5,
         "display": "69.5%",
         "n": 694,
         "extra": [{ "label": "Strikes", "display": "482 / 694", "n": 694 }],
         "note": ""
       }
     ]
   }
   ```
6. **`trend`** - line chart across seasons/windows. If `startAtZero` is `false`, the pre-export checker warns and automatically appends `"Trend axis does not start at zero."` to the page footnote:
   ```json
   {
     "id": "p4-trend-chart",
     "type": "trend",
     "author": "assistant",
     "title": "MLB first-pitch swing rate (2022 vs 2026)",
     "startAtZero": false,
     "points": [
       { "x": "2022", "y": 30.7, "display": "30.7%", "n": 181420 },
       { "x": "2026", "y": 31.8, "display": "31.8%", "n": 182556 }
     ]
   }
   ```
7. **`compare`** - two-column side-by-side comparison:
   ```json
   {
     "id": "p1-compare",
     "type": "compare",
     "author": "assistant",
     "left": { "title": "After 0-1", "items": [{ "label": "Strikeout rate", "value": "30.3%", "n": 91856 }] },
     "right": { "title": "After 1-0", "items": [{ "label": "Strikeout rate", "value": "18.4%", "n": 70046 }] }
   }
   ```
8. **`zone`** - simple 3x3 strike-zone pitch location grid (`x: 0..2` left-to-right, `y: 0..2` top-to-bottom):
   ```json
   {
     "id": "p2-zone",
     "type": "zone",
     "author": "assistant",
     "title": "0-0 pitch location",
     "caption": "Catcher view (% of first pitches)",
     "n": 694,
     "cells": [
       { "x": 0, "y": 0, "value": 9 },
       { "x": 1, "y": 0, "value": 12 }
     ]
   }
   ```
9. **`image`** - uploaded or external image with caption and credit:
   ```json
   { "id": "p3-img", "type": "image", "author": "assistant", "url": "https://...", "caption": "Release overlay", "credit": "x9Lab" }
   ```
10. **`takeaway`** - highlighted editorial callout card:
    ```json
    { "id": "p4-takeaway", "type": "takeaway", "author": "assistant", "label": "Takeaway", "body": "Pitch one sets the terms of the at-bat." }
    ```

---

## 4. Pre-Export Checks

Before PNG export (`2160x2700`), Count Stories checks every visible page:
- **Overflow (blocks export):** Content exceeds the `1080x1350` frame after chart compression (body font never shrinks below `22px`).
- **Missing `n` (warning):** Any hero, stat, bar, ranking row, trend point, compare item, or zone grid missing a sample size `n`.
- **Missing footnote field (warning):** Any empty `source`, `method`, `sample`, or `updated`.
- **Trend axis not starting at zero (warning + auto-footnote):** Appends `"Trend axis does not start at zero."` to the exported footnote automatically.
- **Restricted wording (warning):** Flags betting, win probability, or prediction terminology.

---

## 5. Full Valid Example (Import JSON Envelope)

```json
{
  "title": "0-0: the first pitch",
  "slug": "0-0-the-first-pitch",
  "series": "Count Stories",
  "topic": "0-0 First-Pitch Strike Rate",
  "status": "draft",
  "source": "assistant",
  "post_text": "0-0: the first pitch.\n\n61.3% of MLB plate appearances started with a strike in 2026 (111,874 of 182,556).\n\nAfter 0-1: 30.3% K, 5.2% BB.\nAfter 1-0: 18.4% K, 15.8% BB.\n\nTrevor Rogers led baseball at 69.5%. Andrew Alvarez sat at 53.8%. Meanwhile, first-pitch swings crept up from 30.7% in 2022 to 31.8% in 2026.",
  "content": {
    "schemaVersion": 1,
    "theme": "clean",
    "footnote": {
      "source": "Public Statcast via Baseball Savant",
      "method": "Regular season pitch-level count splits",
      "sample": "2026 MLB regular season",
      "updated": "30 Dec 2026"
    },
    "pages": [
      {
        "id": "p1-league",
        "layout": "balanced",
        "kicker": "COUNT STORIES · 0-0",
        "headline": "The first pitch splits the entire plate appearance.",
        "intro": "More than six in ten plate appearances opened with a strike in 2026, setting up two completely different games by pitch two.",
        "hero": {
          "value": "61.3%",
          "label": "MLB first-pitch strike rate (111,874 of 182,556)",
          "n": 182556
        },
        "blocks": [
          {
            "id": "p1-compare",
            "type": "compare",
            "author": "assistant",
            "left": {
              "title": "After 0-1",
              "items": [
                { "label": "Strikeout rate", "value": "30.3%", "n": 91856 },
                { "label": "Walk rate", "value": "5.2%", "n": 91856 }
              ]
            },
            "right": {
              "title": "After 1-0",
              "items": [
                { "label": "Strikeout rate", "value": "18.4%", "n": 70046 },
                { "label": "Walk rate", "value": "15.8%", "n": 70046 }
              ]
            }
          },
          {
            "id": "p1-text",
            "type": "text",
            "author": "assistant",
            "body": "Falling behind **0-1** adds nearly twelve percentage points to the strikeout rate while cutting walks to a third of the **1-0** baseline. The count tilts immediately on pitch one."
          },
          {
            "id": "p1-prompt",
            "type": "prompt",
            "author": "assistant",
            "question": "What is your opening angle on why the first pitch changes hitter posture right away?",
            "body": ""
          }
        ]
      },
      {
        "id": "p2-highest",
        "layout": "balanced",
        "kicker": "COUNT STORIES · LEADERS",
        "headline": "Trevor Rogers owned the 0-0 count.",
        "intro": "No qualified arm attacked the first pitch more consistently than Rogers in 2026, clearing the league average by more than eight points.",
        "hero": {
          "value": "69.5%",
          "label": "Trevor Rogers first-pitch strike rate (482 of 694)",
          "n": 694
        },
        "blocks": [
          {
            "id": "p2-ranking",
            "type": "ranking",
            "author": "assistant",
            "title": "Highest first-pitch strike rate (2026)",
            "metric": "F-Strike%",
            "marker": { "value": 61.3, "label": "MLB avg 61.3%" },
            "rows": [
              {
                "name": "Trevor Rogers",
                "team": "BAL",
                "value": 69.5,
                "display": "69.5%",
                "n": 694,
                "extra": [{ "label": "Strikes", "display": "482 / 694", "n": 694 }],
                "note": ""
              },
              {
                "name": "MLB Average",
                "value": 61.3,
                "display": "61.3%",
                "n": 182556,
                "extra": [{ "label": "Gap", "display": "+8.2 pts", "n": 694 }],
                "note": ""
              }
            ]
          },
          {
            "id": "p2-text",
            "type": "text",
            "author": "assistant",
            "body": "At **482 first-pitch strikes in 694 plate appearances**, Rogers started nearly seven of every ten hitters in a hole before his secondary mix even entered the sequence."
          },
          {
            "id": "p2-prompt",
            "type": "prompt",
            "author": "assistant",
            "question": "Add a scouting note on how Rogers gets ahead on 0-0 (fastball shape, command, or pitch mix).",
            "body": ""
          }
        ]
      },
      {
        "id": "p3-lowest",
        "layout": "balanced",
        "kicker": "COUNT STORIES · THE OTHER END",
        "headline": "Andrew Alvarez lived behind in the count.",
        "intro": "At the bottom of the 2026 board, Alvarez opened almost half his plate appearances at 1-0.",
        "hero": {
          "value": "53.8%",
          "label": "Andrew Alvarez first-pitch strike rate (255 of 474)",
          "n": 474
        },
        "blocks": [
          {
            "id": "p3-bars",
            "type": "bars",
            "author": "assistant",
            "title": "First-pitch strike gap across the board",
            "marker": { "value": 61.3, "label": "MLB avg 61.3%" },
            "items": [
              { "label": "Trevor Rogers (High)", "value": 69.5, "display": "69.5%", "n": 694 },
              { "label": "MLB Average", "value": 61.3, "display": "61.3%", "n": 182556 },
              { "label": "Andrew Alvarez (Low)", "value": 53.8, "display": "53.8%", "n": 474, "highlight": true }
            ]
          },
          {
            "id": "p3-text",
            "type": "text",
            "author": "assistant",
            "body": "With **255 strikes on 474 first pitches**, Alvarez trailed the league rate by **7.5 percentage points** and gave hitters nearly twice as many 1-0 openings as Rogers."
          },
          {
            "id": "p3-prompt",
            "type": "prompt",
            "author": "assistant",
            "question": "What does living at 53.8% first-pitch strikes force a pitcher to do on pitch two?",
            "body": ""
          }
        ]
      },
      {
        "id": "p4-trend",
        "layout": "balanced",
        "kicker": "COUNT STORIES · THE SHIFT",
        "headline": "Hitters are ambushing 0-0 more often.",
        "intro": "League first-pitch swing rate rose by 1.1 percentage points between 2022 and 2026 as hitters hunted early fastballs.",
        "hero": {
          "value": "31.8%",
          "label": "2026 MLB first-pitch swing rate (up from 30.7% in 2022)",
          "n": 182556
        },
        "blocks": [
          {
            "id": "p4-trend-chart",
            "type": "trend",
            "author": "assistant",
            "title": "MLB first-pitch swing rate (2022 vs 2026)",
            "startAtZero": false,
            "points": [
              { "x": "2022", "y": 30.7, "display": "30.7%", "n": 181420 },
              { "x": "2026", "y": 31.8, "display": "31.8%", "n": 182556 }
            ]
          },
          {
            "id": "p4-text",
            "type": "text",
            "author": "assistant",
            "body": "With pitchers working harder to steal **0-1**, hitters have nudged their first-pitch swing rate from **30.7%** in 2022 to **31.8%** in 2026. Pitch one is no longer an automatic take."
          },
          {
            "id": "p4-prompt",
            "type": "prompt",
            "author": "assistant",
            "question": "Write your closing takeaway on how the 0-0 tug-of-war plays out across a full season.",
            "body": ""
          }
        ]
      }
    ]
  }
}
```
