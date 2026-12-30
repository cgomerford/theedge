-- Count Stories: editable 4-page X story drafts stored in GCP Cloud SQL (x9lab-db).
-- RLS is enabled with NO public policies: only server-side code (getGcpSqlPool) reads and writes these tables.

create table if not exists public.story_drafts (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  title       text not null,
  series      text not null default 'Count Stories',
  topic       text not null default '',
  status      text not null default 'draft' check (status in ('draft', 'edited', 'final')),
  content     jsonb not null,
  post_text   text not null default '',
  source      text not null default 'manual' check (source in ('assistant', 'manual')),
  revision    integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists story_drafts_updated_idx
  on public.story_drafts (updated_at desc);

create table if not exists public.story_draft_revisions (
  id          uuid primary key default gen_random_uuid(),
  draft_id    uuid not null references public.story_drafts(id) on delete cascade,
  revision    integer not null,
  title       text not null,
  status      text not null,
  content     jsonb not null,
  post_text   text not null default '',
  source      text not null default 'manual',
  saved_at    timestamptz not null default now()
);

create index if not exists story_draft_revisions_draft_idx
  on public.story_draft_revisions (draft_id, saved_at desc);

alter table public.story_drafts enable row level security;
alter table public.story_draft_revisions enable row level security;

-- Seed sample draft ("0-0: the first pitch") idempotently.
insert into public.story_drafts (
  slug,
  title,
  series,
  topic,
  status,
  source,
  revision,
  post_text,
  content
)
values (
  '0-0-the-first-pitch',
  '0-0: the first pitch',
  'Count Stories',
  '0-0 First-Pitch Strike Rate',
  'draft',
  'assistant',
  1,
  E'0-0: the first pitch.\n\n61.3% of MLB plate appearances started with a strike in 2026 (111,874 of 182,556).\n\nAfter 0-1: 30.3% K, 5.2% BB.\nAfter 1-0: 18.4% K, 15.8% BB.\n\nTrevor Rogers led baseball at 69.5%. Andrew Alvarez sat at 53.8%. Meanwhile, first-pitch swings crept up from 30.7% in 2022 to 31.8% in 2026.',
  $${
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
  }$$::jsonb
)
on conflict (slug) do nothing;
