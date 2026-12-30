// src/components/league-landscape/LeagueLandscape.tsx
//
// The league dashboard: /mlb now, then AAA / AA / High-A / FSL / AFL with the same component.
// It behaves like the team pages (src/app/mlb/teams/[slug]/page.tsx): a header card with the KPI strip and the
// tab bar, then a two-column desk: the active tab on the left (server-rendered, ?tab=, cross-slide via
// TeamTabStage) and a persistent sticky rail on the right. One tab at a time, no long scroll.
//
// Hairline borders only (no shadows, no blur): CLAUDE.md §10.1.
// Every lead sentence is built only from the numbers on that tab. Tabs whose data a league does not have
// (ABS, pitching, batted balls at untracked levels) are left out, never filled.

import { Suspense } from 'react'
import Link from 'next/link'
import { C, SANS, DISPLAY, Empty, teamLogo } from '@/components/team/ui'
import Tabs from '@/components/ui/Tabs'
import TeamTabStage from '@/components/team/TeamTabStage'
import { MLB_TEAMS } from '@/lib/teams'
import type { LandscapeData, StandingRow, LeagueKey } from '@/lib/league-landscape/data'
import { pearson, type AgeView, type PlayerLine, type Tile } from '@/lib/league-landscape/extras'
import { playerPath } from '@/lib/player-slug'
import {
  WinsDumbbell, RacePanel, ScoringHistory, MonthBars, AbsZoneMap, CountGrid, RateBars, TeamQuadrant,
  VeloHistogram, MixColumns, AgeScatter, AgeShareBars, SERIES, monthLabel,
} from './charts'
import { ChartTips, SortTable, SprayExplorer, LeadersBoard, type Col, type Row } from './interactive'

export const LEAGUE_NAMES: Record<LeagueKey, { short: string; long: string }> = {
  mlb: { short: 'MLB', long: 'Major League Baseball' },
  aaa: { short: 'Triple-A', long: 'Triple-A (International and Pacific Coast Leagues)' },
  aa: { short: 'Double-A', long: 'Double-A (Eastern, Southern and Texas Leagues)' },
  higha: { short: 'High-A', long: 'High-A (Midwest, South Atlantic and Northwest Leagues)' },
  fsl: { short: 'Florida State League', long: 'Single-A Florida State League' },
  afl: { short: 'Arizona Fall League', long: 'Arizona Fall League' },
}

const PITCH_NAMES: Record<string, string> = {
  FF: 'Four-seam', SI: 'Sinker', FC: 'Cutter', SL: 'Slider', ST: 'Sweeper', CU: 'Curveball', KC: 'Knuckle curve',
  SV: 'Slurve', CH: 'Changeup', FS: 'Splitter', FO: 'Forkball', SC: 'Screwball', KN: 'Knuckleball', EP: 'Eephus',
}

export type TabId = 'overview' | 'leaders' | 'standings' | 'scoring' | 'abs' | 'pitching' | 'batted-balls' | 'clubs'

const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`
const signed = (x: number) => `${x > 0 ? '+' : ''}${x}`
const nice = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const short = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const mlbTeam = (lk: LeagueKey, id: number) => (lk === 'mlb' ? MLB_TEAMS.find((t) => t.id === id) : undefined)

const CSS = `
.ld-root{font-family:${SANS};font-variant-numeric:tabular-nums;color:${C.ink}}
.ld-shell{max-width:1800px;margin:0 auto;padding:16px 16px 72px;box-sizing:border-box}
.ld-head{background:${C.card};border:1px solid ${C.line};border-radius:6px;overflow:hidden}
.ld-stage{position:relative;overflow:hidden}
.ld-stage-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 55%}
.ld-stage-wash{position:absolute;inset:0;background:linear-gradient(95deg,rgba(250,248,243,.95) 0%,rgba(250,248,243,.86) 50%,rgba(250,248,243,.7) 100%);pointer-events:none}
.ld-head-top{position:relative;z-index:1;padding:22px 20px 20px;display:flex;flex-direction:column;gap:18px}
.ld-team{display:inline-flex;align-items:center;gap:8px;min-width:0}
.ld-id-row{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px 24px}
.ld-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.ld-kpi{background:rgba(255,255,255,.92);border:1px solid ${C.line};border-radius:6px;padding:10px 14px;min-width:0}
.ld-tabs{padding:0 12px;border-top:1px solid ${C.line};background:${C.card}}
.ld-tabs .x9-tabs{background:${C.card};border-bottom:0}
.ld-tabs{padding:0 20px}
.ld-tabs .x9-tab-indicator{display:none}
.ld-tabs .x9-tab[aria-selected="true"]{border-bottom-color:${C.orange}}
.ld-desk{margin-top:20px;display:grid;grid-template-columns:minmax(0,1fr);gap:20px;align-items:start}
.ld-desk>*,.ld-main>*,.ld-rail>*{min-width:0;max-width:100%}
.ld-main,.ld-rail{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0}
.ld-panel{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:20px;box-sizing:border-box;min-width:0}
.ld-two,.ld-three{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
.ld-race{display:grid;grid-template-columns:minmax(0,1fr);gap:12px 20px}
.ld-tbl{width:100%;border-collapse:collapse;font-size:12px}
.ld-tbl th{font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:${C.mute};font-weight:700;text-align:right;padding:6px 8px;background:${C.sand}}
.ld-tbl th:first-child,.ld-tbl td:first-child{text-align:left;position:sticky;left:0;background:inherit}
.ld-tbl td{padding:7px 8px;border-top:1px solid ${C.line};text-align:right;color:${C.body}}
.ld-tbl tr{background:${C.card}}
.ld-tbl a{color:${C.ink};font-weight:700;text-decoration:none}
.ld-tbl a:hover{color:${C.orangeText}}
.ld-scroll{overflow-x:auto}
.ld-more summary{cursor:pointer;font-size:12px;font-weight:700;color:${C.orangeText};min-height:44px;display:flex;align-items:center;list-style:none}
.ld-more summary::-webkit-details-marker{display:none}
.ld-go{font-size:12px;font-weight:800;color:${C.orangeText};text-decoration:none;white-space:nowrap}
.ld-go:hover{color:${C.orange}}
.ld-clubs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
.ld-clubs a{display:block;font-size:13px;color:${C.body};text-decoration:none;padding:8px 0;min-height:28px}
.ld-clubs a:hover{color:${C.orangeText}}
.ld-mini{width:100%;border-collapse:collapse;font-size:12px}
.ld-mini td{padding:5px 0;border-top:1px solid ${C.line};color:${C.body};text-align:right}
.ld-mini td:first-child{text-align:left;color:${C.ink};font-weight:700}
.ld-mini a{color:inherit;text-decoration:none}
.ld-mini a:hover{color:${C.orangeText}}
.ld-sort{all:unset;cursor:pointer;display:inline-flex;align-items:center;min-height:32px;white-space:nowrap}
.ld-sort span{color:${C.faint};font-size:9px}
.ld-sort[data-on] {color:${C.orangeText}}
.ld-sort[data-on] span{color:${C.orangeText}}
.ld-sort:focus-visible{outline:2px solid ${C.orange};outline-offset:2px;border-radius:2px}
.ld-tbl th:first-child .ld-sort{justify-content:flex-start}
.ld-tbl-free th:first-child,.ld-tbl-free td:first-child{position:static}
.ld-tbl tr.ld-grp th{background:${C.card};text-align:left;color:${C.mute};padding-top:14px}
.ld-showall{margin-top:8px;min-height:44px;background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px;padding:0 14px;font:inherit;font-size:12px;font-weight:700;color:${C.orangeText};cursor:pointer}
.ld-filters{display:flex;flex-wrap:wrap;gap:8px 16px;margin-bottom:12px}
.ld-chips{display:flex;gap:6px;overflow-x:auto;scroll-snap-type:x mandatory;max-width:100%;padding-bottom:2px}
.ld-chip{scroll-snap-align:start;flex:0 0 auto;min-height:44px;padding:0 14px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:12px;font-weight:700;color:${C.body};cursor:pointer}
.ld-chip[aria-pressed="true"]{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText}}
.ld-spray{overflow:hidden;max-width:100%}
.ld-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.ld-tile{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:12px 14px;min-width:0}
.ld-lead-cards{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.ld-lead-card ol{margin:6px 0 0;padding:0;list-style:none;display:grid;gap:4px}
.ld-lead-card li{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:${C.body};padding:4px 0;border-top:1px solid ${C.line}}
.ld-lead-card a{color:${C.ink};font-weight:700;text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ld-lead-card a:hover{color:${C.orangeText}}
.ld-cal-wrap{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
.ld-cal{min-width:0;max-width:420px}
.ld-cal-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;font-size:14px}
.ld-cal-nav{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:6px;font-size:20px;color:${C.orangeText};text-decoration:none}
.ld-cal-nav:hover{background:${C.soft}}
.ld-cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px}
.ld-cal-dow{text-align:center;font-size:10px;font-weight:700;color:${C.faint};padding:2px 0}
.ld-cal-day{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:44px;border-radius:6px;font-size:12px;font-weight:700;color:${C.ink};text-decoration:none;border:1px solid ${C.line};background:${C.card}}
.ld-cal-day i{width:6px;height:6px;border-radius:3px;background:${C.orange}}
.ld-cal-day:hover{background:${C.soft}}
.ld-cal-off{color:${C.faint};font-weight:500;background:transparent;border-color:transparent}
.ld-cal-sel{background:${C.orangeTint};border-color:${C.orange};color:${C.orangeText}}
.ld-cal-today{outline:2px solid ${C.ink};outline-offset:-2px}
.ld-cal-list{min-width:0}
.ld-cal-game{border:1px solid ${C.line};border-radius:6px;padding:8px 10px;font-size:13px}
.ld-cal-game:hover{background:${C.soft}}
.ld-cal-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
@media (min-width:640px){.ld-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}.ld-lead-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (min-width:900px){.ld-cal-wrap{grid-template-columns:340px minmax(0,1fr)}.ld-cal-list ul{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (min-width:1024px){.ld-lead-cards{grid-template-columns:repeat(4,minmax(0,1fr))}.ld-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media (min-width:640px){.ld-shell{padding:24px 24px 90px}.ld-head-top{padding:26px 28px 22px}.ld-tabs{padding:0 28px}.ld-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.ld-race{grid-template-columns:repeat(2,minmax(0,1fr))}.ld-clubs{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (min-width:1024px){.ld-shell{padding:24px 32px 96px}.ld-kpis{grid-template-columns:repeat(6,minmax(0,1fr))}.ld-two{grid-template-columns:repeat(2,minmax(0,1fr))}.ld-three{grid-template-columns:repeat(3,minmax(0,1fr))}.ld-race{grid-template-columns:repeat(3,minmax(0,1fr))}.ld-clubs{grid-template-columns:repeat(6,minmax(0,1fr))}}
@media (min-width:1180px){.ld-desk{grid-template-columns:minmax(0,1fr) 370px;gap:24px}.ld-rail{position:sticky;top:76px}}
`

/* ------------------------------------------------------------------ small pieces */
/** Club logo from MLB's own logo CDN (MLB and MiLB club ids both resolve). Decorative: the name sits beside it. */
function Logo({ id, size = 18 }: { id: number; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={teamLogo(id)} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" style={{ width: size, height: size, objectFit: 'contain', flexShrink: 0 }} />
}

function Kpi({ label, value, sub, icon }: { label: string; value: string; sub: string; icon?: React.ReactNode }) {
  return (
    <div className="ld-kpi">
      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase', color: C.mute }}>{label}</div>
      <div style={{ fontFamily: DISPLAY, fontSize: 24, fontWeight: 800, color: C.ink, marginTop: 2, display: 'flex', alignItems: 'center', gap: 8 }}>{icon}{value}</div>
      <div style={{ fontSize: 12, color: C.mute }}>{sub}</div>
    </div>
  )
}

function Panel({ title, note, go, children, style }: { title: string; note?: React.ReactNode; go?: { tab: TabId; label: string }; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <section className="ld-panel" aria-label={title} style={style}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: note ? 4 : 12 }}>
        <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 18, fontWeight: 800, letterSpacing: '-.01em', color: C.ink, lineHeight: 1.25 }}>{title}</h2>
        {go && <Link className="ld-go" href={`?tab=${go.tab}`} scroll={false}>{go.label} →</Link>}
      </div>
      {note && <p style={{ margin: '0 0 12px', fontSize: 13, lineHeight: 1.5, color: C.body, maxWidth: 1000 }}>{note}</p>}
      {children}
    </section>
  )
}

/** The tab's question and its dated, numbers-only answer. */
function Lead({ question, children }: { question: string; children: React.ReactNode }) {
  return (
    <section aria-label="The question" style={{ background: C.card, border: `1px solid ${C.line}`, borderLeft: `4px solid ${C.orange}`, borderRadius: 6, padding: '16px 20px' }}>
      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 4 }}>{question}</div>
      <div style={{ fontSize: 15, lineHeight: 1.6, color: C.ink, maxWidth: 1000 }}>{children}</div>
    </section>
  )
}

function More({ children }: { children: React.ReactNode }) {
  return (
    <details className="ld-more" style={{ marginTop: 4 }}>
      <summary>Show the numbers ▾</summary>
      <div className="ld-scroll">{children}</div>
    </details>
  )
}

function Source({ children }: { children: React.ReactNode }) {
  return <p style={{ margin: '12px 0 0', fontSize: 11, lineHeight: 1.55, color: C.faint }}>{children}</p>
}

function TeamName({ lk, r }: { lk: LeagueKey; r: Pick<StandingRow, 'teamId' | 'name'> }) {
  const t = mlbTeam(lk, r.teamId)
  return (
    <span className="ld-team"><Logo id={r.teamId} size={16} />
      {t ? <Link href={`/mlb/teams/${t.slug}`}>{r.name}</Link> : <strong style={{ color: C.ink }}>{r.name}</strong>}
    </span>
  )
}

function dumbTip(r: StandingRow) {
  return [
    `${r.name}: ${r.w}–${r.l}`,
    `Expected ${r.xw}–${r.xl} from ${r.rs ?? '–'} runs scored, ${r.ra ?? '–'} allowed (${r.diff == null ? '–' : signed(r.diff)})`,
    `${r.w - r.xw! > 0 ? '+' : ''}${r.w - r.xw!} wins against expected`,
    `Home ${r.home ?? '–'} · Away ${r.away ?? '–'} · Last 10 ${r.l10 ?? '–'}`,
  ].join('\n')
}

function roleLabel(r: string) {
  return r === 'other_fielder' ? 'Other fielders' : `${r[0].toUpperCase()}${r.slice(1)}s`
}

/* ------------------------------------------------------------------ derived facts (one place, every tab reads them) */
function facts(data: LandscapeData) {
  const rows = data.standings?.rows ?? []
  const seasonsAll = data.seasons ?? []
  const cur = seasonsAll.find((s) => s.season === data.season) ?? null
  const prev = seasonsAll.find((s) => s.season === data.season - 1) ?? null
  // 2020 (60 games) stays on the chart but is never the "most since" comparison.
  const history = seasonsAll.filter((s) => s.season !== 2020 && s.season < data.season).reverse()
  const up = cur && prev ? cur.rpg >= prev.rpg : true
  const since = cur ? history.find((s) => (up ? s.rpg >= cur.rpg : s.rpg <= cur.rpg))?.season ?? null : null

  const pctOf = (r: StandingRow) => r.w / Math.max(r.w + r.l, 1)
  const best = [...rows].sort((a, b) => pctOf(b) - pctOf(a))[0]
  const withX = rows.filter((r) => r.xw != null)
  const over = [...withX].sort((a, b) => (b.w - b.xw!) - (a.w - a.xw!))[0]
  const under = [...withX].sort((a, b) => (a.w - a.xw!) - (b.w - b.xw!))[0]
  const divisions = [...new Map(rows.map((r) => [r.divisionId ?? r.leagueId, r.division ?? 'League'])).entries()]

  const abs = data.abs
  const absRate = abs ? abs.overturned / abs.total : 0
  const role = (k: string) => abs?.byRole.find((r) => r.role === k)

  const pitch = data.pitch
  const ff = pitch?.fourSeam ?? []
  const ffN = ff.reduce((a, m) => a + m.n, 0)
  const ffMean = ffN ? ff.reduce((a, m) => a + m.mph * m.n, 0) / ffN : null
  const ff97 = pitch ? pitch.fourSeamHist.filter((b) => b.mph >= 97).reduce((a, b) => a + b.n, 0) : 0

  return { rows, seasonsAll, cur, prev, up, since, best, over, under, divisions, abs, absRate, role, pitch, ff, ffN, ffMean, ff97 }
}
type Facts = ReturnType<typeof facts>

/* ------------------------------------------------------------------ tabs */
function OverviewTab({ data, f, calendar, tiles, age }: { data: LandscapeData; f: Facts; calendar: React.ReactNode | null; tiles: Tile[]; age: AgeView | null }) {
  const lk = data.league
  // Three more tiles from numbers already on the page (same packet rule: inputs and formula in `math`).
  const extra: Tile[] = []
  if (f.abs) {
    const best = [...f.abs.byCount].filter((c) => c.n >= 100).sort((a, b) => b.overturned / b.n - a.overturned / a.n)[0]
    if (best) extra.push({ key: 'abs-count', label: 'Best count to challenge', value: `${best.balls}-${best.strikes}`,
      sub: `${pct(best.overturned / best.n, 0)} overturned, vs ${pct(f.absRate, 0)} overall`,
      math: [`ABS challenges on a ${best.balls}-${best.strikes} count`, `${best.overturned} of ${best.n} overturned (${pct(best.overturned / best.n, 1)})`, 'Counts with 100+ challenges only', 'Source: game feeds (review types MJ and MZ)'] })
  }
  const pre = f.seasonsAll.find((x) => x.season === 2022)
  if (f.cur && pre && data.season > 2022) extra.push({ key: 'sb', label: 'Steals per game', value: f.cur.sbPerG.toFixed(2),
    sub: `${(f.cur.sbPerG / pre.sbPerG).toFixed(2)}× the 2022 rate (${pre.sbPerG.toFixed(2)})`,
    math: ['Stolen bases per team game', `${data.season}: ${f.cur.sbPerG.toFixed(3)}`, `2022 (before larger bases and pickoff limits): ${pre.sbPerG.toFixed(3)}`, 'Source: MLB Stats API season team totals'] })
  const lucky = f.rows.filter((r) => r.xw != null && Math.abs(r.w - r.xw) >= 5)
  if (f.rows.length && f.rows.every((r) => r.xw != null)) extra.push({ key: 'luck', label: 'Clubs 5+ wins off their run diff', value: String(lucky.length),
    sub: `of ${f.rows.length} clubs`,
    math: ['Actual wins minus expected wins (Pythagorean, from runs scored and allowed)', ...(lucky.length ? lucky.map((r) => `${r.name}: ${signed(r.w - r.xw!)}`) : ['None this season']), 'Source: MLB Stats API standings (xWinLoss)'] })
  const allTiles = [...tiles, ...extra]
  const things: React.ReactNode[] = []
  if (f.best && data.standings) things.push(<>The <TeamName lk={lk} r={f.best} /> had the best record, {f.best.w}–{f.best.l}, as of {nice(data.standings.asOf)}.{f.over && f.over.w - f.over.xw! > 0 && <> The <TeamName lk={lk} r={f.over} /> won {f.over.w - f.over.xw!} more games than their run differential implies.</>}</>)
  if (f.cur) things.push(<>Teams scored {f.cur.rpg.toFixed(2)} runs per game{f.prev ? `, ${f.up ? 'up' : 'down'} from ${f.prev.rpg.toFixed(2)} in ${f.prev.season}` : ''}{f.since && f.since < data.season - 2 ? ` and the ${f.up ? 'most' : 'fewest'} since ${f.since}` : ''}.</>)
  if (f.ffMean != null) things.push(<>The average four-seam fastball was {f.ffMean.toFixed(1)} mph across {f.ffN.toLocaleString()} pitches; {pct(f.ff97 / Math.max(f.ffN, 1), 1)} reached 97 or more.</>)

  return (
    <div className="ld-main">
      {things.length > 0 && (
        <section aria-label="Season snapshot" style={{ background: C.card, border: `1px solid ${C.line}`, borderLeft: `4px solid ${C.orange}`, borderRadius: 6, padding: '18px 22px' }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 6 }}>Three things to know</div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 15, lineHeight: 1.65, color: C.ink }}>
            {things.map((t, i) => <li key={i}>{t}</li>)}
          </ul>
        </section>
      )}
      {allTiles.length > 0 && (
        <section aria-label="Numbers people miss">
          <h2 style={{ margin: '4px 0 8px', fontSize: 11, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.orangeText }}>Numbers people miss</h2>
          <div className="ld-tiles">
            {allTiles.map((t) => (
              <div key={t.key} className="ld-tile" data-tip={t.math.join('\n')} tabIndex={0}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.mute }}>{t.label}</div>
                <div style={{ fontFamily: DISPLAY, fontSize: 24, fontWeight: 800, color: C.ink, marginTop: 2 }}>{t.value}</div>
                <div style={{ fontSize: 11, color: C.faint, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.sub}</div>
              </div>
            ))}
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 11, color: C.faint }}>Hover or tap a tile for the inputs and the formula.</p>
        </section>
      )}
      {calendar && <Panel title="Games" note="Every game day of the season. Choose a day for its final scores.">{calendar}</Panel>}
      <div className="ld-two">
        {f.seasonsAll.length > 1 && (
          <Panel title="Runs per team game" note={`${f.seasonsAll[0].season}–${f.seasonsAll[f.seasonsAll.length - 1].season}. Dashed lines mark rule changes.`} go={{ tab: 'scoring', label: 'Scoring' }}>
            <ScoringHistory seasons={f.seasonsAll} title={`${LEAGUE_NAMES[lk].short} runs per team game by season`} />
          </Panel>
        )}
        {data.standings && (
          <Panel title="Wins against run differential" note="The five clubs furthest from the record their runs imply." go={{ tab: 'standings', label: 'Standings' }}>
            <WinsDumbbell title="Clubs with the largest gap between actual and expected wins"
              rows={f.rows.filter((r) => r.xw != null).sort((a, b) => Math.abs(b.w - b.xw!) - Math.abs(a.w - a.xw!)).slice(0, 5).map((r) => ({ label: r.abbrev ?? r.name.slice(0, 3), w: r.w, xw: r.xw!, tip: dumbTip(r) }))} />
          </Panel>
        )}
        {f.pitch && f.ffMean != null && (
          <Panel title="Four-seam velocity" note={`${f.ffN.toLocaleString()} four-seamers; ${pct(f.ff97 / Math.max(f.ffN, 1), 1)} at 97 mph or more.`} go={{ tab: 'pitching', label: 'Pitching' }}>
            <VeloHistogram bins={f.pitch.fourSeamHist} mean={f.ffMean} title={`Distribution of four-seam velocity, average ${f.ffMean.toFixed(1)} mph`} />
          </Panel>
        )}
        {age && age.clubs.length >= 5 && <ClubAgePanel age={age} lk={lk} />}
        {age && age.totalPa > 0 && <AgeSharePanel age={age} />}
        {f.abs && (
          <Panel title="ABS challenges: who asked" note={`${f.abs.total.toLocaleString()} challenges, ${pct(f.absRate, 1)} overturned.`} go={{ tab: 'abs', label: 'ABS' }}>
            <RateBars overall={f.absRate} rows={f.abs.byRole.filter((r) => r.n > 0).map((r) => ({ label: roleLabel(r.role), n: r.n, rate: r.overturned / r.n }))} />
          </Panel>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Overview: age panels */
function strength(r: number) {
  const a = Math.abs(r)
  return a < 0.1 ? 'almost no link' : a < 0.3 ? 'a weak link' : a < 0.5 ? 'a moderate link' : 'a strong link'
}

function ClubAgePanel({ age, lk }: { age: AgeView; lk: LeagueKey }) {
  const c = age.clubs
  const rb = pearson(c.map((x) => x.batAge), c.map((x) => x.winPct))
  const withP = c.filter((x) => x.pitAge != null)
  const rp = pearson(withP.map((x) => x.pitAge!), withP.map((x) => x.winPct))
  const youngest = [...c].sort((a, b) => a.batAge - b.batAge)[0], oldest = [...c].sort((a, b) => b.batAge - a.batAge)[0]
  const dots = c.map((x) => ({
    label: String(x.teamId), logo: teamLogo(x.teamId), x: x.batAge, y: x.winPct,
    tip: `${x.name}: ${x.w}–${x.l} (${f3(x.winPct)})\nHitters ${x.batAge.toFixed(1)} (PA-weighted, ${Math.round(x.pa).toLocaleString()} PA)\nPitchers ${x.pitAge?.toFixed(1) ?? '–'} (IP-weighted, ${Math.round(x.ip).toLocaleString()} IP)`,
  }))
  return (
    <Panel title="Does an older lineup win more?"
      note={rb == null ? 'Club hitter age against winning percentage.' : `Hitter age vs win %: r = ${rb.toFixed(2)} across ${c.length} clubs, ${strength(rb)}${rp != null ? `. Pitcher age: r = ${rp.toFixed(2)}, ${strength(rp)}` : ''}. Youngest lineup: ${mlbTeam(lk, youngest.teamId)?.short ?? youngest.name} (${youngest.batAge.toFixed(1)}); oldest: ${mlbTeam(lk, oldest.teamId)?.short ?? oldest.name} (${oldest.batAge.toFixed(1)}).`}>
      <AgeScatter dots={dots} xLabel="hitter age (weighted by plate appearances)" title={`${c.length} clubs by hitter age and winning percentage`} />
      <Source>Season age = age on June 30. Each player counts only for the club he played for, weighted by his plate appearances (hitters) or innings (pitchers). r is a correlation over {c.length} clubs: it describes this season and does not say age causes wins. Sources: MLB Stats API player lines, birth dates and standings.</Source>
    </Panel>
  )
}

function AgeSharePanel({ age }: { age: AgeView }) {
  const rows = age.buckets.filter((b) => b.pa > 0 || b.ip > 0).map((b) => ({
    label: b.label, paShare: b.pa / Math.max(age.totalPa, 1), ipShare: b.ip / Math.max(age.totalIp, 1),
    tip: [
      `Age ${b.label}`,
      `Hitters: ${b.hitters} players, ${Math.round(b.pa).toLocaleString()} PA (${pct(b.pa / Math.max(age.totalPa, 1))})`,
      `  OBP ${f3(b.obp)} · SLG ${f3(b.slg)}${b.xwoba != null ? ` · xwOBA ${f3(b.xwoba)}` : ''}`,
      `Pitchers: ${b.pitchers} players, ${Math.round(b.ip).toLocaleString()} IP (${pct(b.ip / Math.max(age.totalIp, 1))})`,
      `  ERA ${b.era?.toFixed(2) ?? '–'} · FIP ${b.fip?.toFixed(2) ?? '–'} · K ${b.kPct != null ? pct(b.kPct) : '–'}${b.velo != null ? ` · FB ${b.velo.toFixed(1)} mph` : ''}`,
    ].join('\n'),
  }))
  const young = age.buckets.filter((b) => b.hi <= 25)
  const youngPa = young.reduce((a, b) => a + b.pa, 0) / Math.max(age.totalPa, 1)
  const youngIp = young.reduce((a, b) => a + b.ip, 0) / Math.max(age.totalIp, 1)
  return (
    <Panel title="Who carries the league, by age" note={`Players 25 and under took ${pct(youngPa, 0)} of plate appearances and threw ${pct(youngIp, 0)} of innings. Hover an age group for how it hit and pitched.`}>
      <AgeShareBars rows={rows} />
      <div style={{ display: 'flex', gap: 14, marginTop: 10, fontSize: 11, color: C.body }}>
        <span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: C.orange, marginRight: 4 }} />Share of plate appearances</span>
        <span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: C.blue, marginRight: 4 }} />Share of innings</span>
      </div>
      <Source>Season age = age on June 30. OBP and SLG are built from each group&apos;s summed counts; xwOBA and fastball speed are weighted by PA and innings. FIP uses this season&apos;s league constant{age.fipC != null ? ` (${age.fipC.toFixed(3)})` : ''}. Sources: MLB Stats API{age.buckets.some((b) => b.xwoba != null) ? ', Baseball Savant' : ''}.</Source>
    </Panel>
  )
}

function StandingsTab({ data, f }: { data: LandscapeData; f: Facts }) {
  const lk = data.league, st = data.standings
  if (!st || !f.best) return <div className="ld-main"><Empty>Standings for {data.season} are not loaded yet.</Empty></div>
  return (
    <div className="ld-main">
      <Lead question="Who led, and did their run differential earn it?">
        As of {nice(st.asOf)}, the <TeamName lk={lk} r={f.best} /> had the best record at {f.best.w}–{f.best.l}.
        {f.over && f.over.w - f.over.xw! > 0 && <> The <TeamName lk={lk} r={f.over} /> won {f.over.w - f.over.xw!} more games than their runs scored and allowed would normally produce;</>}
        {f.under && f.under.w - f.under.xw! < 0 && <> the <TeamName lk={lk} r={f.under} /> won {f.under.xw! - f.under.w} fewer.</>}
      </Lead>
      <Panel title="Actual wins against the record their run differential implies" note="Black dot: actual wins. Ring: expected wins (MLB's Pythagorean record). Orange line: more wins than expected; blue: fewer.">
        <div className="ld-race">
          {f.divisions.map(([id, label]) => {
            const dr = f.rows.filter((r) => (r.divisionId ?? r.leagueId) === id && r.xw != null).sort((a, b) => b.w - a.w)
            return dr.length ? (
              <div key={id}>
                <h3 style={{ fontSize: 11, fontWeight: 800, color: C.mute, textTransform: 'uppercase', letterSpacing: '.08em', margin: '4px 0 0' }}>{label}</h3>
                <WinsDumbbell title={`${label}: actual against expected wins`} rows={dr.map((r) => ({ label: r.abbrev ?? r.name.slice(0, 3), w: r.w, xw: r.xw!, tip: dumbTip(r) }))} />
              </div>
            ) : null
          })}
        </div>
      </Panel>
      {data.race && (
        <Panel title="How each race moved" note="Games above or below .500, every Sunday. Orange: the club leading when the data ends.">
          <div className="ld-race">
            {f.divisions.map(([id, label]) => {
              const s = data.race!.filter((r) => (r.divisionId ?? -1) === id)
              return s.length ? (
                <div key={id}>
                  <h3 style={{ fontSize: 11, fontWeight: 800, color: C.mute, textTransform: 'uppercase', letterSpacing: '.08em', margin: 0 }}>{label}</h3>
                  <RacePanel series={s} title={`${label}: games above .500 by week`} />
                </div>
              ) : null
            })}
          </div>
        </Panel>
      )}
      <Panel title={`Full standings, ${data.season}`} note={`As of ${nice(st.asOf)}.`}>
        <SortTable initial={null} cols={STANDING_COLS} rows={f.divisions.flatMap(([id, label]) => f.rows.filter((r) => (r.divisionId ?? r.leagueId) === id).map((r) => standingRow(lk, r, label)))} />
        <Source>Source: MLB Stats API standings, one snapshot per day. Expected W–L is MLB&apos;s Pythagorean record (xWinLoss), from runs scored and allowed. Descriptive only.</Source>
      </Panel>
    </div>
  )
}

const STANDING_COLS: Col[] = [
  { key: 'club', label: 'Club' }, { key: 'w', label: 'W', num: true }, { key: 'l', label: 'L', num: true, lowFirst: true },
  { key: 'pct', label: 'Pct', num: true }, { key: 'gb', label: 'GB', num: true, lowFirst: true }, { key: 'diff', label: 'Run diff', num: true },
  { key: 'xwl', label: 'Expected W–L', num: true }, { key: 'vs', label: 'Wins vs expected', num: true },
  { key: 'home', label: 'Home', num: true }, { key: 'away', label: 'Away', num: true }, { key: 'l10', label: 'Last 10', num: true }, { key: 'streak', label: 'Streak' },
]
const wlPct = (x: string | null) => { if (!x) return null; const [w, l] = x.split('–').map(Number); return w + l ? w / (w + l) : null }
function standingRow(lk: LeagueKey, r: StandingRow, group: string): Row {
  const t = mlbTeam(lk, r.teamId)
  const p = r.w / Math.max(r.w + r.l, 1)
  return {
    id: String(r.teamId), group,
    cells: {
      club: { v: r.name, logo: r.teamId, href: t ? `/mlb/teams/${t.slug}` : undefined, tip: dumbTip(r) },
      w: { v: r.w, tone: 'strong' }, l: { v: r.l }, pct: { v: p, t: p.toFixed(3).replace(/^0/, '') },
      gb: { v: r.gb == null || r.gb === '-' ? 0 : Number(r.gb), t: r.gb == null || r.gb === '-' ? '–' : r.gb },
      diff: { v: r.diff, t: r.diff == null ? '–' : signed(r.diff), tone: (r.diff ?? 0) >= 0 ? 'good' : 'bad' },
      xwl: { v: r.xw, t: r.xw != null && r.xl != null ? `${r.xw}–${r.xl}` : '–' },
      vs: { v: r.xw != null ? r.w - r.xw : null, t: r.xw != null ? signed(r.w - r.xw) : '–' },
      home: { v: wlPct(r.home), t: r.home ?? '–' }, away: { v: wlPct(r.away), t: r.away ?? '–' },
      l10: { v: wlPct(r.l10), t: r.l10 ?? '–' }, streak: { v: r.streak ?? null, t: r.streak ?? '–' },
    },
  }
}

function ScoringTab({ data, f }: { data: LandscapeData; f: Facts }) {
  const name = LEAGUE_NAMES[data.league].short
  if (f.seasonsAll.length === 0) return <div className="ld-main"><Empty>Season totals are not loaded yet.</Empty></div>
  return (
    <div className="ld-main">
      {f.cur && (
        <Lead question="Is scoring up or down?">
          Teams scored {f.cur.rpg.toFixed(2)} runs per game in {f.cur.season}{f.prev ? `, ${f.up ? 'up' : 'down'} from ${f.prev.rpg.toFixed(2)} in ${f.prev.season}` : ''}
          {f.since && f.since < data.season - 2 ? ` and the ${f.up ? 'most' : 'fewest'} since ${f.since}` : ''}. Batters struck out in {pct(f.cur.kPct)} of plate appearances and walked in {pct(f.cur.bbPct)};
          the league hit {f.cur.avg.toFixed(3).slice(1)}/{f.cur.obp.toFixed(3).slice(1)}/{f.cur.slg.toFixed(3).slice(1)}.
        </Lead>
      )}
      <div className="ld-two">
        <Panel title="Runs per team game, by season" note="Dashed lines mark rule changes. 2020 was a 60-game season.">
          <ScoringHistory seasons={f.seasonsAll} title={`${name} runs per team game by season`} />
        </Panel>
        {data.months && data.months.length > 0 && (
          <Panel title={`${data.season}, month by month`} note="Runs per team game in each month; the dashed line is the season average.">
            <MonthBars months={data.months} league={f.cur?.rpg ?? null} title={`${name} runs per team game by month, ${data.season}`} />
          </Panel>
        )}
      </div>
      <Panel title="Every season" note="Tap a column to sort.">
        <SortTable initial={{ key: 'season', dir: 'desc' }} cols={[
          { key: 'season', label: 'Season', num: true }, { key: 'rpg', label: 'Runs/G', num: true }, { key: 'k', label: 'K%', num: true },
          { key: 'bb', label: 'BB%', num: true }, { key: 'hr', label: 'HR/PA', num: true }, { key: 'avg', label: 'AVG', num: true },
          { key: 'obp', label: 'OBP', num: true }, { key: 'slg', label: 'SLG', num: true }, { key: 'sb', label: 'SB/G', num: true }, { key: 'pa', label: 'PA', num: true },
        ]} rows={f.seasonsAll.map((x) => ({ id: String(x.season), cells: {
          season: { v: x.season, t: x.season === 2020 ? '2020 (60 g)' : String(x.season), tone: 'strong' },
          rpg: { v: x.rpg, t: x.rpg.toFixed(2) }, k: { v: x.kPct, t: pct(x.kPct) }, bb: { v: x.bbPct, t: pct(x.bbPct) },
          hr: { v: x.hrPct, t: pct(x.hrPct, 2) }, avg: { v: x.avg, t: x.avg.toFixed(3) }, obp: { v: x.obp, t: x.obp.toFixed(3) },
          slg: { v: x.slg, t: x.slg.toFixed(3) }, sb: { v: x.sbPerG, t: x.sbPerG.toFixed(2) }, pa: { v: x.pa, t: x.pa.toLocaleString() },
        } }))} />
        <Source>Source: MLB Stats API season team totals summed across clubs; months from every final regular-season game feed. Runs per team game = runs ÷ team games.</Source>
      </Panel>
    </div>
  )
}

function AbsTab({ data, f }: { data: LandscapeData; f: Facts }) {
  const abs = f.abs!
  const abbrevOf = new Map(f.rows.map((r) => [r.teamId, r.abbrev ?? r.name.slice(0, 3)]))
  const nameOf = new Map(f.rows.map((r) => [r.teamId, r.name]))
  const ranked = [...abs.byTeam].filter((t) => t.n > 0).sort((x, y) => y.overturned / y.n - x.overturned / x.n)
  const dots = abs.byTeam.filter((t) => t.games > 0 && abbrevOf.has(t.teamId)).map((t) => ({
    label: abbrevOf.get(t.teamId)!, logo: teamLogo(t.teamId), perGame: t.n / t.games, rate: t.overturned / t.n, n: t.n,
    tip: `${nameOf.get(t.teamId) ?? abbrevOf.get(t.teamId)}\n${t.overturned} of ${t.n} overturned (${pct(t.overturned / t.n)})\n${(t.n / t.games).toFixed(2)} challenges per game over ${t.games} games\nOverturn rate ranks ${ranked.findIndex((x) => x.teamId === t.teamId) + 1} of ${ranked.length}`,
  }))
  const c = f.role('catcher'), b = f.role('batter')
  return (
    <div className="ld-main">
      <Lead question="Who wins ABS challenges, and where?">
        {LEAGUE_NAMES[data.league].short} clubs made {abs.total.toLocaleString()} ABS challenges across {abs.games.toLocaleString()} games, and {pct(f.absRate, 1)} were overturned.
        {c && b && c.n >= 30 && b.n >= 30 && <> Catchers won {pct(c.overturned / c.n, 0)} of theirs ({c.n.toLocaleString()}); batters won {pct(b.overturned / b.n, 0)} ({b.n.toLocaleString()}).</>}
      </Lead>
      <div className="ld-three">
        <Panel title="Where challenged pitches crossed" note={`Catcher's view. Orange: overturned; ring: call stood. ${abs.points.length.toLocaleString()} of ${abs.pointsOf.toLocaleString()} located challenges, an even sample.`}>
          <AbsZoneMap points={abs.points} title={`Location of ${abs.points.length} challenged pitches`} />
        </Panel>
        <Panel title="Success by count" note="Overturn rate by the count when the pitch was thrown.">
          <CountGrid cells={abs.byCount} overall={f.absRate} />
        </Panel>
        <Panel title="Who asked" note="Overturn rate by the player who challenged.">
          <RateBars overall={f.absRate} rows={abs.byRole.filter((r) => r.n > 0).map((r) => ({ label: roleLabel(r.role), n: r.n, rate: r.overturned / r.n }))} />
        </Panel>
      </div>
      {dots.length > 2 && (
        <Panel title="Clubs: how often they challenge, how often they win" note="Dashed lines: league medians. Each club's sample is in its tooltip and in the table.">
          <TeamQuadrant dots={dots} title={`${dots.length} clubs by challenges per game and overturn rate`} />
          <More>
            <SortTable initial={{ key: 'rate', dir: 'desc' }} cols={[
              { key: 'club', label: 'Club' }, { key: 'n', label: 'Challenges', num: true }, { key: 'o', label: 'Overturned', num: true },
              { key: 'rate', label: 'Rate', num: true }, { key: 'g', label: 'Games', num: true }, { key: 'pg', label: 'Per game', num: true },
            ]} rows={abs.byTeam.filter((t) => t.n > 0).map((t) => ({ id: String(t.teamId), cells: {
              club: { v: nameOf.get(t.teamId) ?? String(t.teamId), logo: t.teamId, href: mlbTeam(data.league, t.teamId) ? `/mlb/teams/${mlbTeam(data.league, t.teamId)!.slug}` : undefined },
              n: { v: t.n }, o: { v: t.overturned }, rate: { v: t.overturned / t.n, t: pct(t.overturned / t.n), tone: 'strong' },
              g: { v: t.games }, pg: { v: t.games ? t.n / t.games : null, t: t.games ? (t.n / t.games).toFixed(2) : '–' },
            } }))} />
          </More>
          <Source>Source: MLB game feeds, every challenge marked as an ABS review (types MJ and MZ), checked against each game&apos;s own challenge totals. Pitch height is scaled to an average zone. Counts with fewer than 25 challenges are greyed.</Source>
        </Panel>
      )}
    </div>
  )
}

function PitchingTab({ data, f }: { data: LandscapeData; f: Facts }) {
  const pitch = f.pitch!
  const name = LEAGUE_NAMES[data.league].short
  const months = [...new Set(pitch.mix.map((m) => m.month))].sort()
  const totals = new Map<string, number>()
  for (const m of pitch.mix) totals.set(m.type, (totals.get(m.type) ?? 0) + m.n)
  const top = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([code]) => code)
  const monthTotal = (mo: string) => pitch.mix.filter((m) => m.month === mo).reduce((a, m) => a + m.n, 0)
  const share = (mo: string, t: string) => {
    const tot = monthTotal(mo)
    if (!tot) return 0
    if (t === 'OTHER') return pitch.mix.filter((m) => m.month === mo && !top.includes(m.type)).reduce((a, m) => a + m.n, 0) / tot
    return (pitch.mix.find((m) => m.month === mo && m.type === t)?.n ?? 0) / tot
  }
  const types = [...top.map((c) => ({ code: c, label: PITCH_NAMES[c] ?? c })), { code: 'OTHER', label: 'Other' }]
  const first = months[0], last = months[months.length - 1]
  const mover = top.map((t) => ({ t, d: first && last ? share(last, t) - share(first, t) : 0 })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0]
  const ffm = f.ff.filter((m) => m.n >= 500)
  return (
    <div className="ld-main">
      {f.ffMean != null && (
        <Lead question="How hard did pitchers throw, and what did they throw?">
          The average {name} four-seam fastball was {f.ffMean.toFixed(1)} mph across {f.ffN.toLocaleString()} tracked four-seamers, and {pct(f.ff97 / Math.max(f.ffN, 1), 1)} reached 97 mph or more.
          {ffm.length > 1 && <> It moved from {ffm[0].mph.toFixed(1)} in {monthLabel(ffm[0].month)} to {ffm[ffm.length - 1].mph.toFixed(1)} in {monthLabel(ffm[ffm.length - 1].month)}.</>}
          {mover && Math.abs(mover.d) >= 0.005 && <> The biggest shift in the mix: {PITCH_NAMES[mover.t] ?? mover.t} went from {pct(share(first, mover.t))} to {pct(share(last, mover.t))}.</>}
        </Lead>
      )}
      <div className="ld-two">
        {f.ffMean != null && (
          <Panel title="Every four-seam fastball, by speed" note="Each bar is half a mile per hour. Orange: 97 mph and up.">
            <VeloHistogram bins={pitch.fourSeamHist} mean={f.ffMean} title={`Distribution of ${f.ffN} four-seam fastballs`} />
          </Panel>
        )}
        <Panel title="Pitch mix by month" note="Share of all tracked pitches.">
          <MixColumns months={months} types={types} share={share} title={`${name} pitch mix by month, ${data.season}`} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 10 }}>
            {types.map((t, i) => (
              <span key={t.code} style={{ fontSize: 11, color: C.body, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: SERIES[i % SERIES.length] }} />{t.label}
              </span>
            ))}
          </div>
        </Panel>
      </div>
      <Panel title="Month by month" note="Tap a column to sort.">
        <SortTable initial={null} cols={[
          { key: 'm', label: 'Month', num: true }, { key: 'n', label: 'Four-seamers', num: true }, { key: 'mph', label: 'Avg mph', num: true },
          ...types.map((t) => ({ key: t.code, label: t.label, num: true })),
        ]} rows={months.map((m) => {
          const x = f.ff.find((yy) => yy.month === m)
          const cells: Row['cells'] = { m: { v: m, t: monthLabel(m), tone: 'strong' }, n: { v: x?.n ?? null, t: x ? x.n.toLocaleString() : '–' }, mph: { v: x?.mph ?? null, t: x ? x.mph.toFixed(1) : '–' } }
          for (const t of types) cells[t.code] = { v: share(m, t.code), t: pct(share(m, t.code)) }
          return { id: m, cells }
        })} />
        <Source>Source: MLB game feeds (release speed and pitch type from the tracking system), {pitch.pitches.toLocaleString()} tracked pitches. Averages use the midpoint of each half-mile bin, so they can differ from other sites by about 0.1 mph.</Source>
      </Panel>
    </div>
  )
}

function BattedBallsTab({ data }: { data: LandscapeData }) {
  const spray = data.spray!
  const name = LEAGUE_NAMES[data.league].short
  return (
    <div className="ld-main">
      <Lead question="Where do batted balls land, and which spots turn into hits?">
        {spray.bip.toLocaleString()} balls were put in play and {pct(spray.hits / Math.max(spray.bip, 1), 1)} became hits. Each hexagon is a patch of the field:
        the bigger it is, the more balls landed there; the colour shows how that patch compares with the rest of the field. Filter by batted-ball type,
        switch what the colour shows, and tap a patch for its numbers.
        {!spray.tracked && <> At this level locations are charted by a scorer, not measured by tracking.</>}
      </Lead>
      <Panel title={`${name} spray map, ${data.season}`} note="Fair territory is cream; foul ground is shaded. Patches with fewer than 3 balls are not drawn.">
        <SprayExplorer cells={spray.cells} tracked={spray.tracked} title={`League spray map of ${spray.bip} balls in play`} />
        <Source>Source: MLB game feeds, hit coordinates on Gameday&apos;s 250-by-250 field grid, binned into hexagons (bunts folded into their batted-ball type). Hits include home runs. Base paths drawn at about 2.5 ft per grid unit.</Source>
      </Panel>
    </div>
  )
}

// Only the numbers the board shows go to the browser (page weight).
const H_KEYS = ['pa', 'hr', 'avg', 'obp', 'slg', 'ops', 'iso', 'kPct', 'bbPct', 'sb', 'xwoba', 'xba', 'xslg', 'ev', 'brl', 'hh', 'chase', 'whiff']
const P_KEYS = ['gs', 'ip', 'bf', 'era', 'fip', 'fip_c', 'whip', 'kPct', 'bbPct', 'kbb', 'so', 'sv', 'hr', 'bb', 'hbp', 'xera', 'xwoba', 'velo', 'whiff', 'chase']
function slim(ps: PlayerLine[], keys: string[]): PlayerLine[] {
  return ps.map((p) => ({ ...p, s: Object.fromEntries(keys.filter((k) => p.s[k] != null).map((k) => [k, p.s[k]])) }))
}
const ipText = (ip: number) => `${Math.floor(ip + 1e-6)}.${Math.round((ip - Math.floor(ip + 1e-6)) * 3)}`
const f3 = (v: number | null | undefined) => (v == null ? '–' : v.toFixed(3).replace(/^0/, ''))

type Cat = { key: string; label: string; grp: 'hitting' | 'pitching'; get: (p: PlayerLine) => number | undefined; fmt: (x: number) => string; low?: boolean; pool: 'q' | 'all' }
const CATS: Cat[] = [
  { key: 'hr', label: 'Home runs', grp: 'hitting', get: (p) => p.s.hr, fmt: (x) => String(x), pool: 'all' },
  { key: 'ops', label: 'OPS', grp: 'hitting', get: (p) => p.s.ops, fmt: f3, pool: 'q' },
  { key: 'xwoba', label: 'xwOBA', grp: 'hitting', get: (p) => p.s.xwoba, fmt: f3, pool: 'q' },
  { key: 'sb', label: 'Stolen bases', grp: 'hitting', get: (p) => p.s.sb, fmt: (x) => String(x), pool: 'all' },
  { key: 'era', label: 'ERA', grp: 'pitching', get: (p) => p.s.era, fmt: (x) => x.toFixed(2), low: true, pool: 'q' },
  { key: 'fip', label: 'FIP', grp: 'pitching', get: (p) => p.s.fip, fmt: (x) => x.toFixed(2), low: true, pool: 'q' },
  { key: 'kbb', label: 'K−BB%', grp: 'pitching', get: (p) => p.s.kbb, fmt: (x) => pct(x), pool: 'q' },
  { key: 'so', label: 'Strikeouts', grp: 'pitching', get: (p) => p.s.so, fmt: (x) => String(x), pool: 'all' },
]

function LeadersTab({ data, leaders }: { data: LandscapeData; leaders: { hitting: PlayerLine[]; pitching: PlayerLine[] } | null }) {
  const lk = data.league
  if (!leaders || (leaders.hitting.length === 0 && leaders.pitching.length === 0)) {
    return <div className="ld-main"><Empty>Player leaderboards for {data.season} are not loaded yet.</Empty></div>
  }
  const savant = leaders.hitting.some((p) => p.s.xwoba != null)
  const cats = CATS.filter((c) => leaders[c.grp].some((p) => c.get(p) != null))
  return (
    <div className="ld-main">
      <Lead question="Who led the league, and does the process back it up?">
        Counting stats sit beside the measures that explain them: home runs beside xwOBA and barrel rate, ERA beside FIP and strikeout-minus-walk rate.
        Rate leaders use MLB&apos;s qualifiers ({leaders.hitting.filter((p) => p.qualified).length} hitters, {leaders.pitching.filter((p) => p.qualified).length} pitchers); totals use everyone.
      </Lead>
      <div className="ld-lead-cards">
        {cats.map((c) => {
          const pool = leaders[c.grp].filter((p) => (c.pool === 'all' || p.qualified) && c.get(p) != null)
          const top = [...pool].sort((a, b) => (c.low ? c.get(a)! - c.get(b)! : c.get(b)! - c.get(a)!)).slice(0, 5)
          return (
            <section key={c.key} className="ld-panel ld-lead-card" aria-label={`${c.label} leaders`}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.mute }}>{c.label}</div>
              <ol>
                {top.map((p, i) => (
                  <li key={p.id} data-tip={`${p.name}\n${c.label}: ${c.fmt(c.get(p)!)}\n${c.grp === 'hitting' ? `${p.s.pa} PA` : `${ipText(p.s.ip ?? 0)} IP`}${p.qualified ? ', qualified' : ''}`}>
                    <span className="ld-team" style={{ minWidth: 0 }}>
                      <span style={{ color: C.faint, width: 12 }}>{i + 1}</span>
                      {p.teamId != null && <Logo id={p.teamId} size={14} />}
                      {lk === 'mlb' ? <Link href={playerPath(p.id, p.name)}>{p.name}</Link> : <strong style={{ color: C.ink }}>{p.name}</strong>}
                    </span>
                    <strong style={{ color: i === 0 ? C.orangeText : C.ink }}>{c.fmt(c.get(p)!)}</strong>
                  </li>
                ))}
              </ol>
            </section>
          )
        })}
      </div>
      <Panel title={`Leaderboard, ${data.season}`}>
        <LeadersBoard hitting={slim(leaders.hitting, H_KEYS)} pitching={slim(leaders.pitching, P_KEYS)} savant={savant} linkPlayers={lk === 'mlb'}
          qualifiedNote={`Qualified: MLB's thresholds (3.1 PA and 1 IP per team game).`} />
        <Source>
          Sources: MLB Stats API season lines{savant ? '; Baseball Savant for xwOBA, xBA, xSLG, xERA, exit velocity, barrel, hard-hit, chase and whiff rates' : ''}.
          K% and BB% are per plate appearance (hitters) or batter faced (pitchers). FIP is computed here with this league-season&apos;s own constant
          (league ERA minus league raw FIP); hover a FIP number for the working. Descriptive only.
        </Source>
      </Panel>
    </div>
  )
}

function ClubsTab() {
  return (
    <div className="ld-main">
      <Panel title="Every club" note="Each club page breaks down its season, pitching staff, lineup, defense, ABS record and roster.">
        <div className="ld-clubs">
          {['AL East', 'AL Central', 'AL West', 'NL East', 'NL Central', 'NL West'].map((div) => (
            <div key={div}>
              <h3 style={{ fontSize: 11, fontWeight: 800, color: C.mute, textTransform: 'uppercase', letterSpacing: '.08em', margin: '0 0 4px' }}>{div}</h3>
              {MLB_TEAMS.filter((t) => `${t.league} ${t.division}` === div).map((t) => <Link key={t.id} href={`/mlb/teams/${t.slug}`}>{t.name}</Link>)}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}

/* ------------------------------------------------------------------ rail: the same on every tab */
function StandingsRail({ data, f }: { data: LandscapeData; f: Facts }) {
  if (!data.standings) return null
  return (
    <section className="ld-panel" aria-label="Division standings">
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: C.ink }}>Standings</h2>
        <span style={{ fontSize: 11, color: C.faint }}>as of {short(data.standings.asOf)}</span>
      </div>
      {f.divisions.map(([id, label]) => (
        <table key={id} className="ld-mini" style={{ marginTop: 8 }}>
          <caption style={{ textAlign: 'left', fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.mute, paddingBottom: 2 }}>{label}</caption>
          <tbody>
            {f.rows.filter((r) => (r.divisionId ?? r.leagueId) === id).map((r) => {
              const t = mlbTeam(data.league, r.teamId)
              return (
                <tr key={r.teamId}>
                  <td><span className="ld-team"><Logo id={r.teamId} size={16} />{t ? <Link href={`/mlb/teams/${t.slug}`}>{t.short}</Link> : (r.abbrev ?? r.name)}</span></td>
                  <td style={{ width: 56 }}>{r.w}–{r.l}</td>
                  <td style={{ width: 40, color: C.faint }}>{r.gb === '-' ? '–' : r.gb}</td>
                  <td style={{ width: 44, color: (r.diff ?? 0) >= 0 ? C.goodText : C.badText }}>{r.diff == null ? '' : signed(r.diff)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ))}
    </section>
  )
}

/* ------------------------------------------------------------------ the page body */
export function availableTabs(data: LandscapeData): { id: TabId; label: string }[] {
  return [
    { id: 'overview', label: 'Overview' },
    { id: 'leaders', label: 'Leaders' },
    { id: 'standings', label: 'Standings' },
    { id: 'scoring', label: 'Scoring' },
    ...(data.pitch ? [{ id: 'pitching' as const, label: 'Pitching' }] : []),
    ...(data.spray ? [{ id: 'batted-balls' as const, label: 'Batted balls' }] : []),
    ...(data.abs ? [{ id: 'abs' as const, label: 'ABS challenges' }] : []),
    ...(data.league === 'mlb' ? [{ id: 'clubs' as const, label: 'Every club' }] : []),
  ]
}

export default function LeagueLandscape({ data, tab, calendar, tiles, leaders, age, rail, heroImage }: {
  data: LandscapeData
  tab: TabId
  calendar: React.ReactNode | null   // games calendar on the Overview tab
  tiles: Tile[]                      // "Numbers people miss" (Overview)
  leaders: { hitting: PlayerLine[]; pitching: PlayerLine[] } | null   // loaded only when tab === 'leaders'
  age: AgeView | null                // club age and age-group panels (Overview)
  heroImage: string | null        // header background photo, under a cream wash (team-page pattern)
  rail: React.ReactNode           // articles + news, under the standings in the rail
}) {
  const f = facts(data)
  const name = LEAGUE_NAMES[data.league]
  const tabs = availableTabs(data)
  const asOf = data.standings?.asOf ?? data.lastGameDate

  const panel =
    tab === 'leaders' ? <LeadersTab data={data} leaders={leaders} />
    : tab === 'standings' ? <StandingsTab data={data} f={f} />
    : tab === 'scoring' ? <ScoringTab data={data} f={f} />
    : tab === 'abs' && data.abs ? <AbsTab data={data} f={f} />
    : tab === 'pitching' && data.pitch ? <PitchingTab data={data} f={f} />
    : tab === 'batted-balls' && data.spray ? <BattedBallsTab data={data} />
    : tab === 'clubs' ? <ClubsTab />
    : <OverviewTab data={data} f={f} calendar={calendar} tiles={tiles} age={age} />

  return (
    <div className="ld-root">
      <style>{CSS}</style>
      <div className="ld-shell">
        <header className="ld-head">
          <div style={{ height: 5, background: C.orange }} aria-hidden="true" />
          <div className="ld-stage">
          {heroImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={heroImage} alt="" aria-hidden="true" className="ld-stage-bg" decoding="async" fetchPriority="low" />
          )}
          {heroImage && <div className="ld-stage-wash" aria-hidden="true" />}
          <div className="ld-head-top">
            <div className="ld-id-row">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.orangeText }}>
                  {name.long} · {data.season} regular season
                </div>
                <h1 style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 'clamp(30px, 4.4vw, 46px)', letterSpacing: '-.02em', lineHeight: 1.05, margin: '6px 0 0' }}>
                  {name.short} stats and standings, {data.season}
                </h1>
              </div>
              <div style={{ fontSize: 12, color: C.mute, textAlign: 'right', lineHeight: 1.5 }}>
                {asOf && <div>Through <strong style={{ color: C.ink }}>{nice(asOf)}</strong></div>}
                <div>{data.games.toLocaleString()} games{data.updatedAt ? ` · updated ${short(data.updatedAt.slice(0, 10))}` : ''}</div>
              </div>
            </div>
            <div className="ld-kpis">
              {f.best && <Kpi label="Best record" icon={<Logo id={f.best.teamId} size={24} />} value={`${f.best.w}–${f.best.l}`} sub={mlbTeam(data.league, f.best.teamId)?.short ?? f.best.name} />}
              {f.cur && <Kpi label="Runs per game" value={f.cur.rpg.toFixed(2)} sub={f.prev ? `${signed(Number((f.cur.rpg - f.prev.rpg).toFixed(2)))} vs ${f.prev.season}` : `${f.cur.teamGames.toLocaleString()} team games`} />}
              {f.cur && <Kpi label="Strikeout rate" value={pct(f.cur.kPct)} sub={f.prev ? `${f.prev.season}: ${pct(f.prev.kPct)}` : `of ${f.cur.pa.toLocaleString()} PA`} />}
              {f.cur && <Kpi label="Home runs per PA" value={pct(f.cur.hrPct, 2)} sub={f.prev ? `${f.prev.season}: ${pct(f.prev.hrPct, 2)}` : 'per plate appearance'} />}
              {f.ffMean != null && <Kpi label="Avg four-seam" value={`${f.ffMean.toFixed(1)} mph`} sub={`${f.ffN.toLocaleString()} pitches`} />}
              {f.abs && <Kpi label="ABS overturned" value={pct(f.absRate, 0)} sub={`of ${f.abs.total.toLocaleString()} challenges`} />}
            </div>
          </div>
          </div>
          <div className="ld-tabs">
            <Suspense fallback={<div style={{ height: 46 }} />}>
              <Tabs label="League sections" defaultTab="overview" sticky={false} tabs={tabs} />
            </Suspense>
          </div>
        </header>

        <div className="ld-desk">
          <TeamTabStage activeTab={tab} tabOrder={tabs.map((t) => t.id)}><ChartTips>{panel}</ChartTips></TeamTabStage>
          <aside className="ld-rail" aria-label="Around the league">
            <StandingsRail data={data} f={f} />
            {rail}
          </aside>
        </div>
      </div>
    </div>
  )
}
