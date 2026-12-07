# DESIGN_SYSTEM.md — The Edge

The look and structure used on the redesigned **MLB team page**, **MLB player page**
and the **Pro Statcast trends** tab. **Use this for every new sport and page — NFL
first.** It is written from the shipped code, not from a mockup; when this file and
the code disagree, the code (`src/components/team/ui.tsx`) wins and this file should be fixed.

Referenced from `CLAUDE.md` §6.

---

## 1. Fonts — the rule

| Role | Font | Where it is used |
|---|---|---|
| **Base text, ALL headers, ALL bold, big numbers** | **Red Hat Display** (Google Fonts; the sitewide brand face) | body copy, section titles, hero names, stat-tile values, table names, bold values, rank chips, card titles, `<b>` / `<strong>` |
| **Labels, axis ticks, footnotes, numbers** | **Red Hat Display** (lighter weight / smaller size) | small uppercase kickers, axis ticks, footnotes, table numbers, tab labels — same family, differentiated by weight, size and letter-spacing |
| ~~Bebas Neue~~ | **not used on new pages** | it was the old display face (condensed all-caps). Do not use it for headers |
| ~~Fraunces~~ | **not used on new pages** | it was the old serif. Do not use it for body, headers or "italic notes" |

**ONE FONT EVER: Red Hat Display.** No monospace, no squared faces, no condensed caps, no serif, no handwriting — anywhere on the site (CLAUDE.md §6). Headers and bold are Red Hat 700–800; labels are Red Hat at lighter weight.
If something is bold or a heading, it is Red Hat at weight 700–800.

### How fonts are wired (do not get this wrong)

Fonts are loaded once in `src/app/layout.tsx` with `next/font` and exposed as CSS variables:

```
--font-redhat     → Red Hat Display      (also --font-sans in globals.css; the sitewide default)
--font-jetbrains  → alias of Red Hat (kept only so old references resolve; JetBrains Mono is no longer loaded)
```

**Always reference the variables, never a literal family name.** `next/font` hashes its
family names, so `fontFamily: 'Fraunces, serif'` or `'JetBrains Mono'` as a string
silently falls back to the system font (this shipped broken once).

In code, import the constants — do not retype them:

```ts
import { SANS, MONO, DISPLAY, DISPLAY_WEIGHT, C } from '@/components/team/ui'
// SANS    = 'var(--font-redhat), system-ui, sans-serif'
// MONO    = SANS  (alias — there is no second font)
// DISPLAY = SANS          (headers/big numbers use Red Hat…)
// DISPLAY_WEIGHT = 800    (…at heavy weight; every DISPLAY use sets fontWeight: 800)
```

### Type scale used on the new pages

| Use | Style |
|---|---|
| Hero name | Red Hat 800, `clamp(34px, 5.6vw, 56px)`, letter-spacing `-0.02em`, line-height 1 |
| Section title (x9 mark + number) | Red Hat 800, 30px, letter-spacing `-0.01em` |
| Stat tile / hero stat value | Red Hat 800, 26–30px, tabular numbers |
| Card title / kicker | small caps, 10px, letter-spacing `.14em`, **bold → Red Hat**, orange |
| Body / descriptions | Red Hat 13–15px, colour `#5b5347` |
| Footnotes / sources | Red Hat 9.5px, `#a89e8c` |
| Data numbers in tables | Red Hat with `fontVariantNumeric: 'tabular-nums'` (bold for emphasis) |

### Embedded / legacy components

Older components (GradeBanner, SignatureSummary, CareerTable, …) use Tailwind
`font-serif` / `font-bold`. Wrap the page root in `className="tp-root"` and include this
rule so they follow the same faces without editing each one:

```css
.tp-root b, .tp-root strong, .tp-root h1, .tp-root h2, .tp-root h3,
.tp-root .font-bold, .tp-root .font-semibold, .tp-root .font-black, .tp-root .font-serif {
  font-family: var(--font-redhat), system-ui, sans-serif !important;
  font-variant-numeric: tabular-nums;
}
```

(`TeamPage.tsx` and `PlayerPageClient.tsx` both do this.)

---

## 2. Colour

```ts
C = { cream: '#FAF8F3', card: '#fff', line: '#e7e2d8', soft: '#f1eee6', ink: '#1A1A1A',
      mute: '#8a8275', faint: '#a89e8c', orange: '#FF5722',
      good: '#1D9E75', bad: '#D4533B' }
```

- **Brand palette: cream `#FAF8F3` and orange `#FF5722` throughout.** Page background is cream `#FAF8F3`; cards are white `#FFFFFF` with a `1px #e7e2d8` border; warm dark ink is for readable text only.
- **No dark surfaces, bands, headers, or dark buttons.** Buttons, highlights, `PRO`/`NEW` badges, and accents use orange `#FF5722` and cream `#FAF8F3` tints.
- **Charts only:** yellow (`#FDE047`, kept on `C` solely for existing chart series) is allowed **only** inside data charts — never in brand styling, UI chrome, pills, or badges.
- **Team / player hero background = the team's primary colour**, text = the team's `text_on_primary`
  (NFL: add `primary_color` / `text_on_primary` to the NFL team table the same way `MLB_TEAMS` has them).
- Rank colours run green → grey → red by rank (`rankTone()` in `ui.tsx`): top ~5 dark green,
  top third light green, middle grey, bottom third light red, bottom ~5 red. **Rank = position among the clubs that have the number;
  missing data is `null` and an empty state, never a substitute.**

## 3. Shape & layout

- **Update (George, 2026-11-12): corners are now 6px on cards, banners, tables and buttons** (pills are 6px too, not fully round). The 14px below is the older team/player-page value and is being brought down to 6px as pages are touched.
- **Rounded cards (14px) are used on team / player pages** — this is the documented
  exception to the old "zero border-radius" rule. New sport pages follow the team-page look.
- **Page width `max-width: 1800px`, `32px` side padding, on every product page and in the site header and sub-nav (George, 2026-11-12).** Pages that are mostly reading or forms (sign-up, legal, an article body) keep a narrow column. Cap paragraph lines at about 1000px so text stays readable on a wide screen.
- Section marker: the x9 mark (`<XMark />` from `src/components/XMark.tsx`) replaces the old `§` before each section title. The `⊕` kicker glyph is retired (George, 2026-11-24): kickers are plain small orange caps with no symbol.
- **Responsive layout uses a `<style>` block with plain CSS `@media`** (`.tp-grid-2`, `.tp-grid-3`,
  `.tp-tiles`, `.tp-tiles-2`, `.tp-cards`, breakpoint 900px). Tailwind responsive classes are
  unreliable under Turbopack.
- Sticky nav pills under the hero (`Season · Identity · …`) on the team page; a sticky **tab bar**
  (`ProfileTabs`) on the player page.

## 4. Building blocks (copy, don't rewrite)

| File | What it gives you |
|---|---|
| `src/components/team/ui.tsx` | `C`, `SANS`, `MONO`, `DISPLAY`, `Section`, `Card`, `Tile`, `RankBars`, `RankChip`, `VersusBars`, `StackedBar`, `Foot`, `Empty`, `rankTone`, headshot/logo URL helpers |
| `src/components/team/charts.tsx` | Recharts client charts: timeline, radar, donut, scatter (props are plain data — **never pass functions from a server component**) |
| `src/components/profile/ProPanel.tsx` | The Pro "expand" pattern (see §5) |
| `src/components/profile/ProfileTabs.tsx` | Tab bar with `PRO` badges; panels stay mounted |
| `src/lib/ordinal.ts` | Dependency-free `ordinal()` — client components must not import server-only modules |
| `src/lib/team-profile/league.ts` | `metric()` / `metricFromValues()`: one league table, one ranking helper, so a rank can never disagree with the number beside it |

## 5. Pro pattern

- **Free page first, Pro "expands" it.** Every section ends with one `ProPanel` that extends a concept already on the page.
- `isPro` is a **required prop and is never defaulted** (a default of `true` once leaked Pro to logged-out users).
- Locked state = a card with the feature list and an upgrade link — **no numbers** (empty state over fabricated data). Never blur real data. The only allowed blur is the Pro wall's number-free module outline: a static SVG silhouette with no values, rendered server-side with no data in the HTML.
- **Gate on the server.** For non-Pro, the Pro children must not be constructed and Pro data must not be fetched or shipped in the HTML/RSC payload. APIs use `requirePro()` (`src/lib/require-pro.ts`), route layouts use `isProViewer()`.
- Local dev unlocks Pro (`next dev` only); add `?pro=0` to a page (or cookie `edge_force_locked=1` for APIs/layouts) to preview the locked state.

## 6. Content rules (unchanged, non-negotiable)

- Not a betting/tips product and no prediction language. **Scout vocabulary:** The question · The story so far · Availability · Usage & role · How they win · Where they're vulnerable · What changed · Matchup notes · Situational · Venue · X-factor · What to watch · What we flagged, what happened. Banned words: `scripts/checks/copy-lint.ts`.
- The raw Edge Score never appears on a public surface. <!-- copy-lint-ignore -->
- Bebas Neue and Fraunces are retired for new UI.
- Gate on the server.
- Descriptions of what happened, with the sample behind them — not predictions. Footnote the source and method on every chart.
- Charts: **Recharts** only.

---

## 7. NFL checklist — apply this when building NFL pages

1. **Fonts:** Red Hat for everything — one font ever. **No JetBrains Mono / any monospace, no Bebas Neue, no Fraunces.** Import `SANS` / `MONO` / `DISPLAY` from `components/team/ui.tsx`; never write a literal family name.
2. **Reuse, don't fork:** start from `Section`, `Card`, `Tile`, `RankBars`, `ProPanel`, `ProfileTabs`. If `team/ui.tsx` is too MLB-named for you, move the shared pieces to a sport-neutral folder (e.g. `src/components/profile-ui/`) and re-export from `team/ui.tsx` — don't copy the file.
3. **Ranks are among 32 clubs**, not 30 — the helpers take `of` from the data; don't hard-code 30 in copy ("rank among 30" text, `maxRank = 30`).
4. **Same page shape:** team-coloured hero → sticky section nav → numbered `§` sections → Pro `ProPanel` at the end of each section → source/method footnote.
5. **Same data rule:** cron → Python → Supabase → page reads rows. League-wide rank tables from one cached call/table; nothing live-fanned-out in a render path.
6. **Same Pro rule:** server-side gate, required `isPro`, locked card with feature list only.
7. **NFL-specific gotchas still apply** (see `CLAUDE.md` §4): ESPN team-ID maps are corrupted (verify with curl), coverage names use underscores, participation→pbp join keys. Verify every external field against a live response before parsing.
8. **Verify visually** (headless Chrome screenshot) and check the browser console — the last redesign caught a hook-order bug and a server→client function-prop bug that `tsc` could not.

## 8. Exports (X graphics, share cards, story slides, sheets)

Anything exported as an image follows the same fonts — **Red Hat only — 800 for headers/bold, lighter Red Hat for labels; no monospace, no Bebas Neue.** How each kind of export loads them:

| Export kind | Where | How the font is loaded |
|---|---|---|
| **Server-rendered X graphics** (`next/og` / Satori, 1600×900) | `src/lib/postgame/cards/*`, route `api/postgame-card/[gamePk]` | Satori cannot read CSS variables — it needs real font files. Static **`RedHatDisplay-400/700/800.ttf`** live in `src/lib/postgame/cards/fonts/` (Outfit and JetBrains files removed) and are loaded in `frame.tsx` (`DISPLAY = 'Red Hat Display'`, with `fontWeight: 800`). `next.config.ts` traces that folder into the route. WOFF/TTF/OTF only — **not WOFF2**, and not variable fonts (the Google static TTFs are fine). |
| **DOM-captured cards** (`html-to-image` → PNG) | `KeyPlayersShareCard`, `Top3ShareCard`, `ShareCard`, `ScoutStorySlideshow`, story/teaser components | `fontFamily: 'var(--font-redhat), system-ui, sans-serif'` + `fontWeight: 800`. Never a literal `'Red Hat Display'`/`'Bebas Neue'` string (next/font hashes names). |
| **`next/font` in a sheet component** | `postgame/ScorecardSheet.tsx` | `Red_Hat_Display({ weight: ['800'] })` and `display.className`. |

Red Hat is wider than Bebas: when swapping, cut display sizes ~15–20%, drop forced `.toUpperCase()` on long names, and **render the card and look at it** for overflow before shipping.

## 9. The Pitch Shape Lab layout is the pattern for new data pages (George, 2026-11-12)

The v3 Pitch Shape Lab (`/mlb/lab/pitch-shape`) is the layout to copy for data pages, NFL first:

- **Two columns:** the subject banner and the tabbed content on the left, and a sticky right-hand column (about 330px) holding the search, the filters as dropdowns, and a short "How to use" card.
- **Subject banner:** a light card with an orange bar on top, the subject's name in big type, a strip of league numbers under it, and a small marker for the subject (for a pitch, the spinning ball in the pitch's colour). A chosen player gets a banner in his club's colours with his headshot and club badge (`PitcherHero`), and the page becomes about him.
- **Story tabs, underline style** (the site `Tabs` component): each tab opens with its one-line question ("The question"), answers it, and ends with a "Next" button. Sub-tabs for a chosen player: Overview, His shape, Who else, Over the season, Across levels, Why the results, Fantasy.
- **Fantasy facts live only in a Fantasy tab**, never in the other tabs.
- **Every number carries its sample and window**, thin samples are shown greyed and tagged (never hidden or invented), and colour rules are stated beside the colour key.
- **Guide page** with real screenshots, a sticky contents column on the right, and the same width.
