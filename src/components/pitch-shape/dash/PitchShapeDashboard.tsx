// src/components/pitch-shape/dash/PitchShapeDashboard.tsx
//
// Pitch Shape Lab as an admin-style dashboard (v4). George approved the mockup on 2026-12-09 (canvas "Pitch Shape Lab redesign mockup"):
// a left sidebar (lab sections, pitch types, help), a filter bar, a title with a breadcrumb, cards and a footer. Choosing a pitcher opens his sub-screen,
// and his pages nest under Pitchers in the sidebar. Stage 2 (George, 2026-12-09): the map gained axes, a pointer readout, tap-to-pick, pitcher dots and
// window / measure switches, and four charts follow the selected shape (velocity, arm angle, contact, plate location).
//
// Since 2026-12-11 (George) this is the default Pitch Shape Lab page, live site included. The classic page (PitchShapeContent) is untouched and still
// opens at ?ui=classic; making page.tsx render it by default again rolls the dashboard back.
//
// Server component, MLB only. Every control is a link, a GET form or a client push to the address, so each view can be shared and the back button works.
// Pro: locked pitch types are never read (nothing is loaded for a type the viewer may not see).
import PitchStory from '@/components/pitch-story/PitchStory'
import { warmWhy } from '@/lib/pitch-shape/diagnosis'
import Link from 'next/link'
import { C, C_HEX, Empty } from '@/components/team/ui'
import type { CSSProperties } from 'react'
import { getArsenalsByHand, getAvailablePitchTypes, getLocationWindow } from '@/lib/pitch-shape/data'
import { getBinsFor, getCellsFor, levelHasArm, seasonFor } from '@/lib/pitch-shape/cells-for'
import { getMilbBoard, getShapeBoard, levelGrid } from '@/lib/pitch-shape/results'
import { LEVELS, LEVEL_LABEL, LEVEL_SHORT, parseLevel, type Level } from '@/lib/milb-shape/levels'
import { FREE_SANDBOX_TYPES, PITCH_NAMES } from '@/lib/pitch-shape/model'
import { GAP_COUNT_AT, GAP_M, f3, gapRows, gapSummary, inches, n0, nearRows, pct, pts, type GapRow } from './dashData'
import { FIND_R, findRows, parseFind, STEP_C, WINDOWS, buildMap, centreOf, compassOf, dotsOf, scalePos, shapeAt, type Compass, type MapData, type Measure, type Win } from './mapData'
import { heatRgbAt } from '@/components/pitch-shape/heatGrid'
import PitcherHero from '@/components/pitch-shape/PitcherHero'
import { Headshot, TeamBadge } from '@/components/front-office/pitching/Avatar'
import { teamOf } from '@/lib/milb-shape/teams'
import { pitchColor } from '@/lib/lab/pitch-meta'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import DashActions, { type ResearchRow } from './DashActions'
import ShapeCardAction from './ShapeCardAction'
import ThemeToggle, { THEME_BOOT, ThemeScope } from './ThemeToggle'
import ShapeBoard from './ShapeBoard'
import PitcherReport from './PitcherReport'
import PitcherV2 from './PitcherV2'
import { getPitcherV2 } from '@/lib/pitch-shape/v2'
import { getPitcherReport } from '@/lib/pitch-shape/report'
import { buildShapeDossier } from '@/lib/pitch-shape/dossier'
import ShapeDossier from '../dossier/ShapeDossier'
import FollowControl from '@/components/signup/FollowControl'
import { BAND_SOLID, binsNear, contact, locSummary, slotBands, veloBands, type Band, type ContactRow } from './dashCharts'
import DashMap from './DashMap'
import ShapePicker from './ShapePicker'
import DialStudio from './DialStudio'
import LinkPending from './LinkPending'
import MoreBelow from './MoreBelow'
import LocGrid from './LocGrid'
import { LeagueClassic, PitcherClassic, type LeagueView, type PitcherView } from './ClassicViews'
import { AllTypesMeasureTiles, LevelMeasureTiles } from './ClassicMeasureTiles'
import { STATS } from './leadersData'
import { DASH_CSS, DARK_CSS } from './dashCss'
import LeadersView from './LeadersView'
import PitcherStory from './PitcherStory'
import { COMPASS_R, MEASURE_INFO, MEASURE_LIST, fmtMeasure, parseMeasure, readAt, valOf } from './mapData'
import { finderPack } from './dashCharts'
import BandDots, { bandDomain, bandTakeaway } from './BandDots'
import DivergeRows, { relOf, type DivRow } from './DivergeRows'
import { latestMlbSeason, pitcherThrows } from '@/lib/pitch-shape/season'

export type DashSP = { tab?: string; type?: string; hand?: string; pitcher?: string; hb?: string; ivb?: string; w?: string; m?: string; ui?: string; /** 'leaders' opens the Leaders view; absent = the dashboard */ view?: string; /** mlb | aaa | fsl | afl | st (George 2026-12-10: switch leagues) */ level?: string; /** a chosen pitcher's classic sub-view: overall | season | levels | why | fantasy; absent = his story */ pv?: string; /** behind | ahead: the "results behind / ahead of their shape" finder */ find?: string; /** the Dial in a shape page: the chosen pitcher's id, and the dialled arm angle and speed */ who?: string; arm?: string; mph?: string }
const BASE = '/mlb/lab/pitch-shape'
/** George 2026-12-11: the Dashboard tab shows only the title, actions, map card, Selected shape and Shapes around this one. The gap card, the four shape charts and the "Who throws from here" table
 * now live in their own "Shape charts" view (?view=charts, the sidebar item), where people go to read the numbers closely. Set true to show them on the Dashboard tab as well. */
const DASH_EXTRAS = false
/** the league tables pool every season the lab holds (2024 on); a pitcher's own line is the latest season */
const LEAGUE_SPAN_MLB = '2024 on'
/** the dashboard's league views (sidebar order); 'leaders' is LeadersView, the rest are the classic page's panels mounted here */
const LEAGUE_VIEW_LIST = [['players', 'Pitchers'], ['behind', 'Behind their shape'], ['board', 'Board'], ['fantasy', 'Fantasy'], ['levels', 'Levels'], ['all', 'Every pitch type']] as const
type LV = 'leaders' | (typeof LEAGUE_VIEW_LIST)[number][0]
const LEAGUE_VIEWS: readonly string[] = ['leaders', 'charts', 'dial', ...LEAGUE_VIEW_LIST.map(x => x[0])]
/** George 2026-12-11: hidden from the sidebar for now. The views still work at their addresses (?view=behind, board, fantasy); remove a key here to bring its item back. */
const HIDDEN_VIEWS: readonly string[] = ['behind', 'board', 'fantasy']
const PITCHER_VIEW_LIST = [['overall', 'Overall'], ['season', 'Over the season'], ['levels', 'Across levels'], ['why', 'Why the results'], ['fantasy', 'Fantasy']] as const
const SCALE = 0.4   // dumbbell and band-bar scale: 0 to 40% whiffs per swing
const ab = (v: number) => Math.abs(100 * v).toFixed(1)   // a gap in points, unsigned (an arrow beside it gives the direction)
const arrow = (d: number) => (d >= 0 ? '↑' : '↓')
const x40 = (v: number) => `${Math.max(0, Math.min(100, (v / SCALE) * 100))}%`

function Dumbbell({ own, shape, big = false }: { own: number; shape: number; big?: boolean }) {
  return (
    <span className={`psd-db${big ? ' big' : ''}`} aria-hidden>
      <span className="track" />
      <span className="link" style={{ left: x40(Math.min(own, shape)), width: `calc(${x40(Math.max(own, shape))} - ${x40(Math.min(own, shape))})` }} />
      <span className="shape" style={{ left: x40(shape) }} />
      <span className="own" style={{ left: x40(own), background: own >= shape ? C.orange : C.blue }} />
    </span>
  )
}

/** a pitcher's headshot, name and club badge */
function Who({ id, name, team, sub }: { id: number; name: string; team: string; sub?: string }) {
  const t = teamOf('mlb', team)
  return (
    <span className="psd-who">
      <Headshot id={id} size={32} />
      <span><b>{name}</b><small>{t ? <TeamBadge id={t.id} size={14} disc={false} /> : null}{team}{sub ? ` · ${sub}` : ''}</small></span>
    </span>
  )
}

/** the selected shape and its neighbours as a 5 x 5 heat tile, coloured on this pitch's own map scale (red = better for the pitcher); each tile moves the map there */
function CompassCard({ tiles, map, to, title }: { tiles: Compass; map: MapData; to: (hb: number, ivb: number) => string; title: string }) {
  const mi = MEASURE_INFO[map.measure]
  const name = (dx: number, dy: number) => [dy ? `${dy > 0 ? '+' : '−'}${Math.abs(dy * STEP_C)} in ride` : '', dx ? `${Math.abs(dx * STEP_C)} in more ${dx > 0 ? 'arm-side' : 'glove-side'} run` : ''].filter(Boolean).join(', ') || 'this shape'
  return (
    <section className="psd-card">
      <div className="psd-ch"><b>{title}</b><span>{mi.tab} · each tile ±1 in</span></div>
      <p className="psd-q">What did league pitches around this shape do? Tiles step {STEP_C} in, out to ±{COMPASS_R * STEP_C} in.</p>
      <div className="psd-compass c5">
        {tiles.map(t => {
          const pos = t.val == null ? null : scalePos(map.scale, t.val)
          // both themes' colours ride on the tile as CSS variables (--hl/--tl light, --hd/--td dark); dashCss picks the pair for the live theme, because this renders on the server
          const rgb = pos == null ? null : heatRgbAt(pos, false), rgbD = pos == null ? null : heatRgbAt(pos, true), strong = pos != null && Math.abs(pos - 0.5) > 0.32
          const tileVars = rgb && rgbD ? ({ '--hl': `rgb(${rgb.join(',')})`, '--tl': strong ? C_HEX.card : C_HEX.ink, '--hd': `rgb(${rgbD.join(',')})`, '--td': '#FFFFFF' } as CSSProperties) : undefined
          return (
            <Link key={`${t.dx}${t.dy}`} href={to(t.hb, t.ivb)} className={`psd-tile${t.dx === 0 && t.dy === 0 ? ' mid' : ''}${rgb ? ' heat' : ' thin'}`} style={tileVars}
              aria-label={`${name(t.dx, t.dy)}: ${fmtMeasure(map.measure, t.val)}, ${n0(t.cnt)} ${mi.count}`}>
              <b>{fmtMeasure(map.measure, t.val)}</b>
              <small>{n0(t.cnt)}</small>
              <LinkPending />
            </Link>
          )
        })}
      </div>
      <div className="psd-compass-ax" aria-hidden><span>← glove side</span><span>↑ more ride</span><span>arm side →</span></div>
      <div className="psd-legend"><span>Map colours: red better for the pitcher, blue worse · small number: {mi.count} · grey: {mi.gate} · outlined: this shape · tap a tile to move there</span></div>
    </section>
  )
}

function GapLine({ g, to }: { g: GapRow; to: string }) {
  return (
    <Link className="psd-gaprow" href={to}>
      <Who id={g.id} name={g.name} team={g.team} sub={`${n0(g.swings)} swings${g.small ? ' · small sample' : ''}`} />
      <Dumbbell own={g.own} shape={g.shape} />
      <span className="psd-delta" style={{ color: g.gap >= 0 ? C.goodText : C.badText }}>{arrow(g.gap)} {ab(g.gap)}</span>
    </Link>
  )
}

/** contact against the league for the pitch type, as diverging dots (right = better for the pitcher); thin under 100 balls in play */
function ContactDots({ rows, lc }: { rows: ContactRow[]; lc: string }) {
  const fmt = (r: ContactRow, v: number | null) => (v == null ? '—' : r.unit === 'pct' ? pct(v) : f3(v))
  const dv: DivRow[] = rows.map(r => ({
    key: r.key, label: ({ csw: 'CSW', gb: 'Ground balls', hh: 'Hard-hit', xw: 'xwOBA con' } as Record<string, string>)[r.key] ?? r.label,
    text: fmt(r, r.shape), league: fmt(r, r.league), rel: relOf(r.shape, r.league, r.lowerBetter),
    n: `${n0(r.n)} ${r.key === 'csw' ? 'pitches' : 'BIP'}`, thin: r.key !== 'csw' && r.n < 100,
    gate: r.key === 'csw' ? 'under 300 pitches' : 'under 40 balls in play',
  }))
  return <DivergeRows rows={dv} ariaLabel={`Contact at this shape against every league ${lc}`} />
}

export default async function PitchShapeDashboard({ sp, isPro }: { sp: DashSP; isPro: boolean }) {
  const level: Level = parseLevel(sp.level)
  const milb = level !== 'mlb'
  // a minor-league level is one season (its latest with data); MLB league shapes run 2024 on, pitchers' own results this season
  const season = milb ? await seasonFor(level) : await latestMlbSeason()
  const LEAGUE_SPAN = milb ? `${LEVEL_SHORT[level]} ${season}` : LEAGUE_SPAN_MLB
  const free = FREE_SANDBOX_TYPES as readonly string[]
  const locked = (t: string) => !isPro && !free.includes(t)
  const types = await getAvailablePitchTypes(level, season)
  const type = types.includes(sp.type ?? '') && !locked(sp.type as string) ? (sp.type as string) : types.find(t => !locked(t)) ?? 'FF'
  const pitcherId = Number.isInteger(Number(sp.pitcher)) && Number(sp.pitcher) > 0 ? Number(sp.pitcher) : null
  // a link that names a pitcher but no hand opens the board for the hand he throws with
  const hand: 'L' | 'R' = sp.hand === 'L' || sp.hand === 'R' ? sp.hand : pitcherId ? ((await pitcherThrows(pitcherId)) ?? 'R') : 'R'
  const name = PITCH_NAMES[type] ?? type
  const lc = name.toLowerCase()
  const handText = hand === 'L' ? 'left-handers' : 'right-handers'
  const w: Win = (WINDOWS as readonly number[]).includes(Number(sp.w)) ? (Number(sp.w) as Win) : 1
  // measures a level has no data for (checked 2026-12-11): the fall league carries no run value or plate-appearance results, spring training no plate-appearance results. Hidden, never shown blank.
  const NO_DATA: Partial<Record<Level, readonly Measure[]>> = { afl: ['runs', 'woba', 'xwoba'], st: ['woba', 'xwoba'] }
  // on the Levels view every measure stays, because each level holds different results and the tile says so when one is missing
  const allLevels = !pitcherId && sp.view === 'levels'
  const measureList = MEASURE_LIST.filter(k => allLevels || !(NO_DATA[level] ?? []).includes(k))
  const asked = parseMeasure(sp.m)
  const measure: Measure = measureList.includes(asked) ? asked : 'whiff'
  const findMode = parseFind(sp.find)
  const pv: PitcherView | null = (PITCHER_VIEW_LIST.map(x => x[0]) as readonly string[]).includes(sp.pv ?? '') ? (sp.pv as PitcherView) : null

  // The Why tab's breakdown scans league pitches with his shape (6-13 s cold). Start it now, without waiting, so it is cached or already running by the time that tab asks for it.
  if (pitcherId && !milb && isPro && !locked(type)) warmWhy(pitcherId, type)
  const [board, gridHit, bins] = await Promise.all([milb ? getMilbBoard(level, season, type, hand) : getShapeBoard(type, hand), levelGrid(type, hand, level, season), getBinsFor(type, hand, level)])
  const pick = pitcherId && board ? board.rows.find(r => r.pitcherId === pitcherId) ?? null : null
  // New Pitching Lab-style Shape Dossier is the default pitcher view; legacy views stay reachable via ?pv=classic|v2|story|pitch|overall|season|levels|why|fantasy
  const dossierOn = Boolean(pick && board && !sp.pv)
  const story = sp.pv === 'story'
  const pitchStoryOn = sp.pv === 'pitch'   // the tabbed pitch story (src/components/pitch-story), one question per tab
  const v2on = sp.pv === 'v2'   // the v2 view (Now / Could / Why not, George 2026-12-11): reached from the pitcher nav
  const report = pick && !milb && !dossierOn && !pv && !story ? await getPitcherReport(pick.pitcherId, board?.season ?? season) : null   // separate await: needs the board's season
  const v2data = report && v2on ? await getPitcherV2(report.pitcherId, report.season) : null   // v2 only: stored pitch_events rows, computed in src/lib/pitch-shape/v2.ts
  // The selected shape: from the address (a tap on the map, the dial or a link), else the chosen pitcher's average shape, else the league's average shape.
  const centre = gridHit ? centreOf(gridHit.grid) : { hb: 0, ivb: 0 }
  const hb = inches(sp.hb) ?? Math.round((pick?.hb ?? centre.hb) * 10) / 10
  const ivb = inches(sp.ivb) ?? Math.round((pick?.ivb ?? centre.ivb) * 10) / 10
  // plate locations are stored for MLB only (pitch_shape_locations)
  const [locPayload] = await Promise.all([milb ? Promise.resolve(null) : getLocationWindow(type, hand, hb, ivb, w)])
  const dossierData = dossierOn && pick && board
    ? await buildShapeDossier({ pick, board, gridHit, bins, locPayload, level, season, type, hand, measure, w, isPro })
    : null

  const href = (o: Partial<DashSP>) => {
    const v: DashSP = { level, type, hand, pitcher: pitcherId ? String(pitcherId) : undefined, hb: sp.hb, ivb: sp.ivb, w: String(w), m: measure, ...o }
    const q = new URLSearchParams()
    if (v.level && v.level !== 'mlb') q.set('level', v.level)
    if (v.type) q.set('type', v.type)
    if (v.hand === 'L') q.set('hand', 'L')
    if (v.pitcher) q.set('pitcher', v.pitcher)
    if (v.hb) q.set('hb', v.hb)
    if (v.ivb) q.set('ivb', v.ivb)
    if (v.w && v.w !== '1') q.set('w', v.w)
    if (v.m && v.m !== 'whiff') q.set('m', v.m)
    { const vw = 'view' in o ? o.view : sp.view && LEAGUE_VIEWS.includes(sp.view as LV) ? sp.view : undefined; if (vw) q.set('view', vw) }   // a league view survives the filter bar and pitch-type links
    if (o.pv) q.set('pv', o.pv)
    if (o.tab) q.set('tab', o.tab)
    { const f = 'find' in o ? o.find : sp.find; if (parseFind(f)) q.set('find', f as string) }   // the Leaders view survives the filter bar and pitch-type links; links that leave it pass view: undefined
    const qs = q.toString()
    return qs ? `${BASE}?${qs}` : BASE
  }
  const classic = (extra = '') => `${BASE}?ui=classic&type=${type}${hand === 'L' ? '&hand=L' : ''}${extra}`   // the old page stays reachable at ?ui=classic

  const gaps = board ? gapRows(board) : []
  const isCharts = !pitcherId && sp.view === 'charts'
  const extras = DASH_EXTRAS || isCharts
  const sum = gapSummary(gaps)
  const near = board ? nearRows(board, hb, ivb) : []
  const pickGap = pick ? gaps.find(g => g.id === pick.pitcherId) ?? null : null
  const lg = gridHit?.league ?? null
  const map = gridHit ? buildMap(gridHit.grid, gridHit.league, measure, w) : null
  const dots = board ? dotsOf(board, measure, STATS[measure].M) : []
  const spot = gridHit ? shapeAt(gridHit.grid, gridHit.league, hb, ivb, w) : null
  const nearBins = binsNear(bins, hb, ivb, w)
  const velo = veloBands(nearBins, bins), slots = slotBands(nearBins, bins), ct = contact(nearBins, bins)
  const binPitches = nearBins.reduce((t, b) => t + b.pitches, 0)
  const loc = locSummary(locPayload?.allWindow)
  const shapeText = `${ivb.toFixed(1)} in ride · ${hb.toFixed(1)} in run`
  const tiles = gridHit ? compassOf(gridHit.grid, gridHit.league, hb, ivb, measure) : []
  // every measure at the selected shape, inside the window the map used (the readout sentence); the finder's slot x speed x shape rows; one x-scale for both band charts
  const exactRead = gridHit ? readAt(gridHit.grid, gridHit.league, hb, ivb, w) : null
  const finder = finderPack(bins)
  const bandDom = bandDomain(velo, slots)
  const nearSw = nearBins.reduce((t, b) => t + b.swings, 0), nearWh = nearBins.reduce((t, b) => t + b.whiffs, 0)
  const shapeWhiff = nearSw >= 40 ? nearWh / nearSw : null
  const pc = pitchColor(type)

  // ---- sidebar ----
  const side = (
    <aside className="psd-side" aria-label="Lab navigation">
      <div className="psd-menu">
        {/* the phone menu opens with a CSS-only toggle (no client code); on a wide screen the list is always shown */}
        <input type="checkbox" id="psd-nav" className="psd-toggle" aria-label="Show the lab menu" />
        <div className="psd-brand"><b>Pitch Shape Lab</b><label htmlFor="psd-nav" className="psd-burger">≡ Menu</label></div>
        <nav>
          <div className="psd-head">Pitch Shape Lab</div>
          <Link className={`psd-item${pitcherId || sp.view ? '' : ' on'}`} href={href({ pitcher: undefined, view: undefined })}><i />Dashboard</Link>
          <Link className={`psd-item${!pitcherId && sp.view === 'leaders' ? ' on' : ''}`} href={href({ pitcher: undefined, hb: undefined, ivb: undefined, view: 'leaders' })}><i />Leaders</Link>
          <Link className={`psd-item${isCharts ? ' on' : ''}`} href={href({ pitcher: undefined, view: 'charts' })}><i />Shape charts</Link>
          <Link className={`psd-item${!pitcherId && sp.view === 'dial' ? ' on' : ''}`} href={href({ pitcher: undefined, view: 'dial' })}><i />Dial in a shape</Link>
          {LEAGUE_VIEW_LIST.filter(([k]) => !HIDDEN_VIEWS.includes(k)).map(([k, label]) => (
            <Link key={k} className={`psd-item${!pitcherId && sp.view === k ? ' on' : ''}`} href={href({ pitcher: undefined, view: k })}><i />{label}{k === 'players' ? <em>{gaps.length || ''}</em> : null}</Link>
          ))}
          {pick && (
            <>
              <Link className={`psd-item psd-sub${pv ? '' : ' on'}`} href={href({ view: undefined })}><i />{pick.name}: story</Link>
              {PITCHER_VIEW_LIST.map(([k, label]) => <Link key={k} className={`psd-item psd-sub2${pv === k ? ' on' : ''}`} href={href({ view: undefined, pv: k })}><i />{label}</Link>)}
            </>
          )}
          <div className="psd-head">Pitch types</div>
          <SpinBallStyles />
          {types.map(t => locked(t)
            ? <span key={t} className="psd-item psd-locked"><span className="psd-ball"><SpinBall code={t} size={20} paused /></span>{PITCH_NAMES[t] ?? t}<em className="pro">Pro</em></span>
            : <Link key={t} className={`psd-item${t === type ? ' on' : ''}`} href={href({ type: t, pitcher: undefined, hb: undefined, ivb: undefined })}><span className="psd-ball"><SpinBall code={t} size={20} /></span>{PITCH_NAMES[t] ?? t}</Link>)}
          <div className="psd-head">Help</div>
          <Link className="psd-item" href="/mlb/lab/pitch-map"><i />How it works</Link>
          <Link className="psd-item" href={`${BASE}/guide`}><i />Guide</Link>
          <Link className="psd-item" href={classic()}><i />Classic view</Link>
        </nav>
      </div>
    </aside>
  )

  // ---- filter bar: hand, window, measure ----
  const bar = (
    <div className="psd-bar">
      <span className="psd-seg" role="group" aria-label="League">
        {LEVELS.map(l => <Link key={l} aria-current={level === l ? 'true' : undefined} href={href({ level: l, pitcher: undefined, hb: undefined, ivb: undefined })} title={LEVEL_LABEL[l]}>{LEVEL_SHORT[l]}</Link>)}
      </span>
      <span className="psd-seg" role="group" aria-label="Pitcher hand">
        <Link aria-current={hand === 'R' ? 'true' : undefined} href={href({ hand: 'R', pitcher: undefined, hb: undefined, ivb: undefined })}>Right-handers</Link>
        <Link aria-current={hand === 'L' ? 'true' : undefined} href={href({ hand: 'L', pitcher: undefined, hb: undefined, ivb: undefined })}>Left-handers</Link>
      </span>
      <span className="psd-seg" role="group" aria-label="Map colour: the measure">
        {measureList.map(k => <Link key={k} aria-current={measure === k ? 'true' : undefined} href={href({ m: k })} title={MEASURE_INFO[k].label}>{MEASURE_INFO[k].tab}</Link>)}
      </span>
      <span className="psd-seg" role="group" aria-label="Shape window">
        {WINDOWS.map(x => <Link key={x} aria-current={w === x ? 'true' : undefined} href={href({ w: String(x) })}>±{x} in</Link>)}
      </span>
      <span className="psd-chip">{milb ? `${LEVEL_LABEL[level]} ${season}` : `League ${LEAGUE_SPAN} · pitchers ${board?.season ?? season}`}</span>
      <ThemeToggle />
    </div>
  )

  const better = (d: number, lowerIsBetter: boolean) => (lowerIsBetter ? d < 0 : d > 0)
  const delta = (v: number | null | undefined, base: number | null | undefined, fmt: (x: number) => string, lowerIsBetter: boolean) => {
    if (v == null || base == null) return null
    const d = v - base
    return { text: `${arrow(d)} ${fmt(Math.abs(d))}`, color: Math.abs(d) < 1e-9 ? C.body : better(d, lowerIsBetter) ? C.goodText : C.badText }
  }
  const m = spot?.m ?? null
  const saved = spot?.saved ?? null
  const overview = [
    { label: 'Whiffs per swing', v: pct(m?.whiff), n: m ? `${n0(m.n.swings)} swings` : '—', d: delta(m?.whiff, lg?.whiff, x => `${(100 * x).toFixed(1)} pts`, false) },
    { label: 'wOBA allowed', v: f3(m?.woba), n: m ? `${n0(m.n.pa)} PA` : '—', d: delta(m?.woba, lg?.woba, x => x.toFixed(3).replace(/^0/, ''), true) },
    { label: 'xwOBA allowed', v: f3(m?.xwoba), n: 'expected, from contact', d: delta(m?.xwoba, lg?.xwoba, x => x.toFixed(3).replace(/^0/, ''), true) },
    { label: 'Runs saved per 100', v: saved == null ? '—' : `${saved >= 0 ? '+' : '−'}${Math.abs(saved).toFixed(2)}`, n: m ? `${n0(m.n.rv)} pitches` : '—', d: saved == null ? null : { text: 'league = 0.00', color: saved > 0 ? C.goodText : saved < 0 ? C.badText : C.body } },
  ]

  const mapCard = (focus: number | null, title: string) => map && exactRead ? (
    <section className="psd-card">
      <div className="psd-ch"><b>{title}</b><Link href={classic()}>Full map</Link></div>
      {(() => {
        const mi = MEASURE_INFO[measure]
        const lgV = measure === 'runs' ? lg?.runs100 ?? null : valOf(map.league, measure)
        const lgN = measure === 'whiff' ? map.league.swings : measure === 'runs' ? map.league.rvN : measure === 'avg' || measure === 'slg' ? map.league.ab : map.league.pa
        const v = valOf(exactRead, measure)
        const d = v == null ? null : measure === 'runs' ? v : lgV == null ? null : v - lgV
        const good = d == null || Math.abs(d) < 1e-9 ? null : mi.lowerBetter ? d < 0 : d > 0
        const dTxt = d == null ? null : measure === 'whiff' ? `${arrow(d)} ${ab(d)} pts` : measure === 'runs' ? `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)} runs` : `${arrow(d)} ${f3(Math.abs(d))}`
        return (
          <div className="psd-kpi"><div><strong>{measure === 'runs' ? (lgV == null ? '—' : lgV.toFixed(2)) : fmtMeasure(measure, lgV)}</strong><span>{measure === 'runs' ? 'League runs allowed per 100' : `League ${mi.label}`} · {n0(lgN)} {mi.count}</span></div>
            {dTxt && <div className="r"><strong style={{ color: good == null ? C.body : good ? C.goodText : C.badText }}>{dTxt}</strong><span>chosen shape vs league</span></div>}</div>
        )
      })()}
      <DashMap data={map} dots={dots} sel={{ hb, ivb }} base={href({ pitcher: undefined, hb: undefined, ivb: undefined })} focusId={focus}
        exactRead={exactRead} pitchLabel={`${handText}’ ${lc}s`} finder={finder.rows.length ? finder : null}
        gapRule={{ M: STATS[measure].M, level: STATS[measure].level }} findInit={findMode} finderDefaults={{ slot: pick?.slot != null ? Math.floor(pick.slot / 10) * 10 : null, velo: pick?.velo != null ? Math.floor(pick.velo / 2) * 2 : null }}
        label={`League ${MEASURE_INFO[measure].label} for ${handText}’ ${lc}s by ride and run, each spot pooling pitches within ±${w} in`} />
      <details id="dial" className="psd-dialwrap"><summary>Type a shape instead</summary>
        <form className="psd-dial" action={BASE} method="get">
          <input type="hidden" name="type" value={type} />{hand === 'L' && <input type="hidden" name="hand" value="L" />}
          {w !== 1 && <input type="hidden" name="w" value={w} />}{measure !== 'whiff' && <input type="hidden" name="m" value={measure} />}
          <label>Ride (in)<input name="ivb" type="number" step="0.1" defaultValue={ivb} /></label>
          <label>Run, arm side (in)<input name="hb" type="number" step="0.1" defaultValue={hb} /></label>
          <button type="submit">Show this shape</button>
        </form>
      </details>
    </section>
  ) : <Empty>No league results for {handText}’ {lc}s yet. Nothing is estimated in its place.</Empty>

  // the four shape-linked charts; on a pitcher's screen his own speed and arm angle are marked
  const veloMark = pick?.velo != null ? Math.floor(pick.velo / 2) * 2 : null
  const slotMark = pick?.slot != null ? Math.floor(pick.slot / 10) * 10 : null
  const veloTake = bandTakeaway(velo, 'mph'), slotTake = bandTakeaway(slots, 'arm angle')
  const binNote = `League pitches in the 2 in shape bins nearest ${shapeText}, ${LEAGUE_SPAN}, lefties mirrored (pitch_shape_bins).`
  const bandLegend = (what: string, dot: string = C.orange) => (
    <div className="psd-legend"><span><i style={{ background: dot }} />this shape (bigger dot = more swings)</span><span><i className="ring" />league at that {what}, every shape</span><span><i className="ref" />this shape, every {what}</span><span>grey: under {BAND_SOLID} swings</span></div>
  )
  const locBiggest = loc ? ([['above the zone', loc.above], ['below the zone', loc.below], ['inside', loc.inside], ['away', loc.away]] as const).reduce((a, b) => (b[1] > a[1] ? b : a)) : null
  // headline value for the top right of each chart tile: the best band (most whiffs per swing, 100+ swings), the contact number, the in-zone share
  const bestOf = (bs: Band[], unit: string) => {
    const solid = bs.filter(b => b.whiff != null && b.swings >= BAND_SOLID)
    if (solid.length < 2) return null
    const b = solid.reduce((a, c) => ((c.whiff as number) > (a.whiff as number) ? c : a))
    return { v: pct(b.whiff as number), l: `best at ${b.label}${unit}` }
  }
  const veloHead = bestOf(velo, ' mph'), slotHead = bestOf(slots, '')
  const xw = ct.find(r => r.key === 'xw')
  const xwTone = xw && xw.shape != null && xw.league != null ? (xw.shape < xw.league - 0.005 ? C.goodText : xw.shape > xw.league + 0.005 ? C.badText : C.body) : C.body
  const head = (title: string, v: string | null, l: string, color: string | undefined, about: string) => (
    <div className="psd-ch psd-tilehead"><div className="psd-ttl"><b>{title}</b><details className="psd-info"><summary aria-label={`What ${title} shows`}>i</summary><p>{about}</p></details></div>{v && <div className="psd-hv"><strong style={color ? { color } : undefined}>{v}</strong><small>{l}</small></div>}</div>
  )
  const charts = (
    <div id="charts" className="psd-grid psd-ctiles">
      <section id="c-velo" className="psd-card psd-t1">
        {head('Velocity at this shape', veloHead?.v ?? null, veloHead?.l ?? '', undefined, `Shows whether more speed meant more whiffs for pitches of this shape. Each row is a 2 mph band. The coloured dot is this shape in that band (bigger = more swings); the ring is every ${lc} at that speed, whatever its shape. A dot right of the ring means this shape missed more bats than the league did at that speed. The dashed vertical line is this shape's whiff rate at every speed together.`)}
        <p className="psd-q">Did more speed help a {lc} shaped like this?</p>
        {veloTake && <p className="psd-take">{veloTake}</p>}
        {velo.length && bandDom ? <BandDots bands={velo} unit="mph" mark={veloMark} markLabel="his speed" domain={bandDom} overall={shapeWhiff} ariaLabel={`Whiffs per swing at this shape by speed, against the league at each speed`} />
          : <p className="psd-note">Too few league pitches near this shape to split. Nothing is estimated in its place.</p>}
        {bandLegend('speed')}
        <p className="psd-note">{binNote} 2 mph bands; a band shows from 40 swings.</p>
      </section>
      <section id="c-arm" className="psd-card psd-t2">
        {head('Arm angle at this shape', slotHead?.v ?? null, slotHead?.l ?? '', undefined, `Shows whether this shape played better from a lower or a higher arm slot. Each row is a 10° band, from sidearm (0°) to over the top (90°). The dot is this shape in that band; the ring is every ${lc} from that slot. The dashed vertical line is this shape's whiff rate at every arm angle together. It uses the same scale as the velocity chart, so the two can be read side by side.`)}
        <p className="psd-q">Did this shape play better from a lower or higher slot?</p>
        {slotTake && <p className="psd-take">{slotTake}</p>}
        {slots.length && bandDom ? <BandDots bands={slots} unit="arm angle" mark={slotMark} markLabel="his slot" domain={bandDom} overall={shapeWhiff} ariaLabel={`Whiffs per swing at this shape by arm angle, against the league at each angle`} />
          : <p className="psd-note">Too few league pitches near this shape to split. Nothing is estimated in its place.</p>}
        {bandLegend('angle', C.blue)}
        <p className="psd-note">{binNote} 10° bands, 0° sidearm to 90° over the top. Same scale as the velocity chart.</p>
      </section>
      <section id="c-contact" className="psd-card psd-t3">
        {head('What happens on contact', xw?.shape != null ? f3(xw.shape) : null, `xwOBA on contact · ${n0(binPitches)} pitches`, xwTone, `Shows what hitters did when they put this shape in play, against every league ${lc}. Each row is one result; the dot sits right of centre when the shape did better for the pitcher than the league, left when worse. The big number is expected wOBA on contact (green: better than the league, red: worse).`)}
        <p className="psd-q">What did hitters do against this shape, set against every league {lc}?</p>
        <ContactDots rows={ct} lc={lc} />
        <div className="psd-legend"><span><i style={{ background: C.good }} />better for the pitcher than the league</span><span><i style={{ background: C.bad }} />worse</span><span><i style={{ background: C.stone }} />level or small sample</span></div>
        <p className="psd-note">{binNote} Dot position: the gap to the league as a share of the league rate, turned so right is always better for the pitcher (fewer hard-hit balls, more ground balls). CSW: called strikes + whiffs per pitch. Hard-hit: 95+ mph off the bat. xwOBA con: expected wOBA on balls in play. BIP: balls in play.</p>
      </section>
      <section id="c-loc" className="psd-card psd-t4">
        {head('Where it crosses the plate', loc ? pct(loc.inZone, 0) : null, loc ? `in the zone · ${n0(loc.n)} pitches` : '', undefined, `Shows where pitchers put ${lc}s of this shape, as seen by the batter. Red is where the most pitches crossed the plate, blue is the thin edge. The dashed box is the rulebook zone; the labels give the share of pitches above, below, inside and away from it. The big number is the share that crossed inside the zone.`)}
        <p className="psd-q">Where did pitchers put {lc}s of this shape?</p>
        {loc ? (
          <div className="psd-loc2">
            <LocGrid hideLine grid={loc.grid} max={loc.max} zones={loc} n={loc.n} label={`Where league ${lc}s of this shape crossed the plate, batter's view`} />
            <div>
              <div className="psd-locstats">
                {([['In the zone', loc.inZone, C.goodTint, C.goodText], ['Upper half', loc.upper, C.goodTint, C.goodText], ['Lower half', loc.lower, C.goodTint, C.goodText], ['Above the zone', loc.above, C.orangeTint, C.orangeText], ['Below the zone', loc.below, C.orangeTint, C.orangeText], ['Inside', loc.inside, C.blueTint, C.blueText], ['Away', loc.away, C.blueTint, C.blueText]] as const).map(([k, v, bg, fg]) => (
                  <div key={k} style={{ background: bg }}><strong style={{ color: fg }}>{pct(v, 0)}</strong><span>{k}</span></div>
                ))}
              </div>
              <p className="psd-take">{pct(loc.inZone, 0)} crossed in the rulebook zone ({pct(loc.upper, 0)} upper half, {pct(loc.lower, 0)} lower half).{locBiggest ? ` The most common miss was ${locBiggest[0]}: ${pct(locBiggest[1], 0)}.` : ''}</p>
              <p className="psd-note">Colour shows where these pitches gathered, not a result: red where they were densest, blue at the thin edge, blank where under 10% of the peak. Dashed box: the rulebook zone, scaled to each batter’s height; inside / away are at zone height. League pitches within ±{w} in of {shapeText}, all seasons (pitch_shape_locations), smoothed over about 2 in; the shares come from the raw counts. Tap for the share there.</p>
            </div>
          </div>
        ) : <p className="psd-note">{milb ? `Plate locations are stored for MLB pitches only so far, so there is no ${LEVEL_LABEL[level]} picture. Nothing is estimated in its place.` : 'Fewer than 60 league pitches of this shape have a tracked location. Nothing is estimated in its place.'}</p>}
      </section>
    </div>
  )

  // ---- research export: the numbers on screen, each with its sample ----
  const rows: ResearchRow[] = []
  const sel = `${name}, ${handText}, ${shapeText}, ±${w} in`
  rows.push(['Selected shape', 'Shape', sel, '', `league ${LEAGUE_SPAN}`])
  for (const o of overview) rows.push(['Selected shape', o.label, o.v, o.n, o.d?.text ?? ''])
  for (const t of tiles) rows.push(['Shapes around', `${t.ivb.toFixed(1)} ride / ${t.hb.toFixed(1)} run`, t.val == null ? '' : measure === 'runs' ? t.val.toFixed(2) : fmtMeasure(measure, t.val), `${t.cnt} ${MEASURE_INFO[measure].count}`, measure === 'runs' ? 'league 0.00' : `league ${fmtMeasure(measure, lg?.[measure] ?? null)}`])
  for (const b of velo) rows.push(['Velocity at this shape', `${b.label} mph`, b.whiff == null ? '' : pct(b.whiff), `${b.swings} swings`, b.league == null ? '' : `league at this speed ${pct(b.league)}`])
  for (const b of slots) rows.push(['Arm angle at this shape', b.label, b.whiff == null ? '' : pct(b.whiff), `${b.swings} swings`, b.league == null ? '' : `league at this angle ${pct(b.league)}`])
  for (const r of ct) rows.push(['Contact', r.label, r.shape == null ? '' : r.unit === 'pct' ? pct(r.shape) : f3(r.shape), String(r.n), r.league == null ? '' : `league ${r.unit === 'pct' ? pct(r.league) : f3(r.league)}`])
  if (loc) for (const [k, v] of [['In the zone', loc.inZone], ['Upper half of the zone', loc.upper], ['Lower half of the zone', loc.lower], ['Above the zone', loc.above], ['Below the zone', loc.below]] as const) rows.push(['Plate location', k, pct(v), `${loc.n} pitches`, ''])
  if (pick) {
    rows.push(['Pitcher', 'Name', pick.name, pick.teamAbbr, `${board?.season}`])
    rows.push(['Pitcher', 'Whiffs per swing', pct(pick.own.whiff), `${pick.own.n.swings} swings`, `his shape ${pct(pick.shape.whiff)} (${pick.shape.n.swings} swings)`])
    rows.push(['Pitcher', 'wOBA allowed', f3(pick.own.woba), `${pick.own.n.pa} PA`, `his shape ${f3(pick.shape.woba)}`])
    rows.push(['Pitcher', 'xwOBA allowed', f3(pick.own.xwoba), `${pick.own.n.pa} PA`, `his shape ${f3(pick.shape.xwoba)}`])
  } else for (const r of near.slice(0, 8)) rows.push(['Who throws from here', r.name, pct(r.own.whiff), `${r.own.n.swings} swings`, `his shape ${pct(r.shape.whiff)}`])
  const here = href({})
  const actions = (
    <DashActions isPro={isPro} refId={`pitch-shape:${type}:${hand}:${pick?.pitcherId ?? ''}:${hb}:${ivb}:${w}:${measure}`} href={here} rows={rows} targetId="psd-export"
      label={pick ? `${pick.name} ${lc} · ${shapeText}` : `${name} (${hand}HP) · ${shapeText} · ±${w} in`}
      fileName={`x9lab-${(pick?.name ?? name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${type.toLowerCase()}`}
      extra={isPro && pick && !milb ? <ShapeCardAction isPro={isPro} pitcherId={pick.pitcherId} pitchType={type} fileName={`x9lab-pitch-shape-${pick.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${type.toLowerCase()}`} /> : null} />
  )

  const selectedCard = (
  <section className="psd-card psd-flush">
    <div className="psd-ch pad"><b>Selected shape</b><span>{shapeText} · ±{w} in</span></div>
    {overview.map(o => (
      <div key={o.label} className="psd-ov"><div><strong>{o.v}</strong><small>{o.n}</small></div><div className="r"><b style={{ color: o.d?.color }}>{o.d?.text ?? '—'}</b><span>{o.label}</span></div></div>
    ))}
    <p className="psd-note pad">Against every league {lc} ({LEAGUE_SPAN}). Green: better for the pitcher; red: worse.</p>
  </section>
  )
  const gapCard = !board ? null : (
  <section className="psd-card">
    <div className="psd-ch"><b>Same shape, different results</b><Link href={`${href({ pitcher: undefined, hb: undefined, ivb: undefined, view: 'leaders' })}#pitchers`}>Leaders</Link></div>
    <div className="psd-kpi"><div><strong>{sum.above} · {sum.below}</strong><span>more · fewer whiffs than their shape</span></div><div className="r"><strong>of {sum.total}</strong><span>{Math.round(GAP_COUNT_AT * 100)}+ pts after the sample shrink</span></div></div>
    <div>{sum.top.map(g => <GapLine key={g.id} g={g} to={href({ pitcher: String(g.id), hb: undefined, ivb: undefined })} />)}{sum.bottom.map(g => <GapLine key={g.id} g={g} to={href({ pitcher: String(g.id), hb: undefined, ivb: undefined })} />)}</div>
    <div className="psd-legend"><span><i style={{ background: C.orange }} />his {board.season}</span><span><i style={{ background: C.stone }} />league, his shape (±1 in)</span><span>0–40%</span></div>
    <details className="psd-math"><summary>Show math</summary>
      <p>Gap = his whiffs per swing − the rate for league {lc}s within ±1 in of his average ride and run (league {LEAGUE_SPAN}). Ranked by R × gap, where R = n / (n + M), n = his swings and M = {GAP_M} swings (a working number, still to be confirmed).{sum.top[0] ? ` Example: ${sum.top[0].name} ${pct(sum.top[0].own)} − ${pct(sum.top[0].shape)} = ${pts(sum.top[0].gap)} pts; n = ${n0(sum.top[0].swings)}, R = ${sum.top[0].R.toFixed(2)}, ranked on ${pts(sum.top[0].reg)}.` : ''}</p></details>
  </section>
  )
  const whoCard = (
  <section className={`psd-card psd-flush${isCharts ? '' : ' psd-span2'}`}>
    <div className="psd-ch pad"><b>Who throws from here</b><span>{near.length ? `${Math.min(8, near.length)} closest of ${near.length} within 1.5 in` : 'none within 1.5 in'}</span></div>
    {near.length === 0 ? <p className="psd-note pad">No {handText.replace(/s$/, '')} on the board averages within 1.5 in of this shape.</p> : (
      <div className="psd-scroll"><table className="psd-table">
        <thead><tr><th>Pitcher</th><th>mph</th><th>Arm angle</th><th>Ride / run</th><th>His whiffs</th><th>vs shape</th></tr></thead>
        <tbody>{near.slice(0, 8).map(r => {
          const g = r.own.whiff != null && r.shape.whiff != null ? r.own.whiff - r.shape.whiff : null, thin = r.own.n.swings < 100
          return (
            <tr key={r.pitcherId} className={thin ? 'thin' : ''}>
              <td><Link href={href({ pitcher: String(r.pitcherId), hb: undefined, ivb: undefined })}><Who id={r.pitcherId} name={r.name} team={r.teamAbbr} /></Link></td>
              <td>{r.velo?.toFixed(1) ?? '—'}</td><td>{r.slot == null ? '—' : `${Math.round(r.slot)}°`}</td><td>{r.ivb.toFixed(1)} / {r.hb.toFixed(1)}</td>
              <td>{pct(r.own.whiff)} <small>({n0(r.own.n.swings)})</small></td>
              <td style={{ color: g == null || thin ? undefined : g >= 0 ? C.goodText : C.badText }}><b>{g == null ? '—' : `${arrow(g)} ${ab(g)}`}</b></td>
            </tr>
          )
        })}</tbody>
      </table></div>
    )}
    <p className="psd-note pad">Greyed: under 100 swings, a small sample.</p>
  </section>
  )

  // ---- league screen ----
  const league = (
    <div className="psd-screen psd-back">
      <div className="psd-title"><h1><i className="psd-pdot" style={{ background: pc }} />{name} pitch shape {isCharts ? 'charts' : 'dashboard'} <span>{handText}</span></h1><div className="psd-crumbs"><Link href="/mlb/lab">Labs</Link> / <Link href={href({ pitcher: undefined, view: undefined })}>Pitch Shape Lab</Link> / {name}{isCharts ? ' / Shape charts' : ''}</div></div>
      {actions}
      <p className="psd-lede">{isCharts ? 'The close read. Choose a shape on the right: the charts show how speed, arm angle, contact and location change the results for pitches of that shape, with the sample behind every dot.' : 'A pitch is a shape before it is a result. Tap the map to choose a shape: every card below follows it.'}</p>
      {!board ? <Empty>No league data for {handText}’ {lc}s yet. Nothing is estimated in its place.</Empty> : (
        <>
          {isCharts ? (
            <div className="psd-grid psd-fill">
              <div className="psd-stack">
                <nav className="psd-jump" aria-label="Jump to a chart"><span>Four charts, scroll or jump:</span><a href="#c-velo">Velocity</a><a href="#c-arm">Arm angle</a><a href="#c-contact">Contact</a><a href="#c-loc">Plate location</a></nav>
                {charts}
              </div>
              <div className="psd-stack">
              <section className="psd-card psd-pickcard">
                <div className="psd-ch"><b>Choose a shape</b><span>{shapeText} · ±{w} in</span></div>
                <p className="psd-note">Every chart on the left follows this shape: pitches within ±{w} in of it. Type a ride and a run, or move around it with the tiles on the right. To use a pitcher’s own shape, open him from <Link href={href({ pitcher: undefined, view: 'players' })}>Pitchers</Link>.</p>
                <ShapePicker base={BASE} ivb={ivb} hb={hb} fixed={{ view: 'charts', type, ...(hand === 'L' ? { hand: 'L' } : {}), ...(w !== 1 ? { w: String(w) } : {}), ...(measure !== 'whiff' ? { m: measure } : {}), ...(level !== 'mlb' ? { level } : {}) }} />
                <p className="psd-note">The map is on the <Link href={href({ pitcher: undefined, view: undefined })}>Dashboard</Link>.</p>
              </section>
                {selectedCard}
                {map && tiles.length > 0 && <CompassCard tiles={tiles} map={map} title="Shapes around this one" to={(h, i) => href({ hb: String(h), ivb: String(i) })} />}
                {gapCard}
                {whoCard}
              </div>
            </div>
          ) : (
          <div className="psd-grid">
            {mapCard(null, measure === 'whiff' ? `Where hitters miss ${lc}s` : measure === 'runs' ? `Where ${lc}s save runs` : `${MEASURE_INFO[measure].tab} allowed across ${lc} shapes`)}
            <div className="psd-stack">
              <div id="psd-area-slot" />
              {findMode && (() => {
                const rows = findRows(dots, findMode, STATS[measure].level), mi = MEASURE_INFO[measure], st = STATS[measure]
                const g = (v: number) => (measure === 'whiff' ? `${v >= 0 ? '+' : '−'}${Math.abs(100 * v).toFixed(1)} pts` : measure === 'runs' ? `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}` : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(3).replace(/^0/, '')}`)
                return (
                  <section className={`psd-card psd-flush psd-findcard ${findMode}`}>
                    <div className="psd-ch pad"><b>{findMode === 'behind' ? 'Results behind their shape' : 'Results ahead of their shape'}</b><Link href={href({ find: undefined })}>Clear</Link></div>
                    <p className="psd-note pad">{rows.length} of {dots.length} pitchers: their {mi.label} ran {findMode === 'behind' ? 'behind' : 'ahead of'} what league {lc}s of the same shape produced by {g(st.level).replace(/^[+−]/, '')} or more after weighting by sample (R × gap, R = n / (n + M), M = {n0(st.M)} {mi.count}). Greyed: R under {FIND_R}, a small sample. The numbers match the labels on the map. What happened, not what comes next.</p>
                    {rows.length === 0 ? <p className="psd-note pad">Nobody passes that line on this measure.</p> : (
                      <ol className="psd-findlist">
                        {rows.slice(0, 15).map((d, i) => (
                          <li key={d.id} className={d.R < FIND_R || d.small ? 'thin' : ''}><Link href={href({ pitcher: String(d.id), hb: undefined, ivb: undefined })}>
                            <i className="psd-rank">{i + 1}</i>
                            <Who id={d.id} name={d.name} team={d.team} sub={`${n0(d.n)} ${mi.count} · R ${d.R.toFixed(2)}${d.R < FIND_R || d.small ? ' · small sample' : ''}`} />
                            <span className="psd-findnum"><b>{fmtMeasure(measure, d.own)}</b><small>shape {fmtMeasure(measure, d.shape)}</small></span>
                            <span className="psd-delta" style={{ color: (d.reg ?? 0) >= 0 ? C.goodText : C.badText }}>{g(d.reg ?? 0)}<small>weighted</small></span>
                          </Link></li>
                        ))}
                      </ol>
                    )}
                    {rows.length > 15 && <p className="psd-note pad">+{rows.length - 15} more: <Link href={`${href({ pitcher: undefined, hb: undefined, ivb: undefined, view: 'leaders' })}#pitchers`}>see the Leaders tab</Link>.</p>}
                  </section>
                )
              })()}
              {selectedCard}
              {map && tiles.length > 0 && <CompassCard tiles={tiles} map={map} title="Shapes around this one" to={(h, i) => href({ hb: String(h), ivb: String(i) })} />}
              <MoreBelow />
              {DASH_EXTRAS && !isCharts && gapCard}
            </div>
          </div>
          )}
          {extras && !isCharts && charts}
          {extras && !isCharts && <div className="psd-grid">{whoCard}</div>}
          {isCharts && <MoreBelow />}
        </>
      )}
    </div>
  )

  // ---- classic panels inside the dashboard (George 2026-12-10): league views and a pitcher's sub-views ----
  const pitcherHref = href({ pitcher: '__ID__', hb: undefined, ivb: undefined, view: undefined })
  const typeHref = href({ type: '__T__', pitcher: undefined, hb: undefined, ivb: undefined })
  const pitchOpts = types.map(t => ({ code: t, name: PITCH_NAMES[t] ?? t, locked: locked(t) }))
  const lv = !pitcherId && sp.view && LEAGUE_VIEWS.includes(sp.view as LV) && sp.view !== 'leaders' && sp.view !== 'charts' && sp.view !== 'dial' ? (sp.view as Exclude<LV, 'leaders'>) : null
  // only the Behind-their-shape view needs the league's movement cells (its stacked maps); read nothing for the others
  const behindCells = lv === 'behind' && !locked(type) ? await getCellsFor(type, hand, level) : null
  const lvLabel = lv ? LEAGUE_VIEW_LIST.find(x => x[0] === lv)?.[1] ?? '' : ''
  const LV_Q: Record<string, string> = {
    players: sp.hb || sp.ivb ? `Which pitchers have an average ${lc} shape like ${shapeText}, and how did they do?` : `Which pitchers threw a strong ${lc} shape, and how did they do?`,
    behind: `Which ${lc} pitchers threw a shape the maps rate well, but allowed results behind it?`,
    board: `Whose ${lc} results ran ahead of or behind what pitches with the same shape produced, against two comparison groups?`,
    fantasy: `Who is rostered in few leagues, and whose results ran ahead of or behind the contact they allowed?`,
    levels: `Does the same ${lc} shape look the same at every level?`,
    all: `Where do hitters miss each pitch type?`,
  }
  const leagueClassic = lv ? (
    <div className="psd-screen psd-in">
      <div className="psd-title"><h1><i className="psd-pdot" style={{ background: pc }} />{name} · {lvLabel} <span>{handText}{milb ? ` · ${LEVEL_LABEL[level]}` : ''}</span></h1><div className="psd-crumbs"><Link href="/mlb/lab">Labs</Link> / <Link href={href({ pitcher: undefined, view: undefined })}>Pitch Shape Lab</Link> / {name} / {lvLabel}</div></div>
      <p className="psd-lede"><b>The question:</b> {LV_Q[lv]}</p>
      {lv === 'levels' ? <LevelMeasureTiles type={type} hand={hand} handText={handText} name={name} isLocked={locked(type)} measure={measure} />
        : lv === 'all' ? <AllTypesMeasureTiles types={types} locked={locked} hand={hand} level={level} season={season} handText={handText} measure={measure} typeHref={href({ type: '__T__', view: undefined, pitcher: undefined, hb: undefined, ivb: undefined })} />
        : lv === 'board' && !milb ? (board ? <ShapeBoard board={board} lc={lc} pitcherHref={pitcherHref} /> : <Empty>The board could not be read just now.</Empty>)
        : <section className="psd-card psd-classic"><LeagueClassic which={lv as LeagueView} board={board} lc={lc} pitcherHref={pitcherHref} typeHref={typeHref} hand={hand} level={level} type={type} types={pitchOpts}
            hb0={centre.hb} ivb0={centre.ivb} sel={sp.hb || sp.ivb ? { hb, ivb } : null} win={w} cells={behindCells} /></section>}
    </div>
  ) : null

  // ---- pitcher screen ----
  const pitcher = pick ? (
    <div className="psd-screen psd-in">
      <div className="psd-crumbs psd-crumbs-top"><Link href="/mlb/lab">Labs</Link> / <Link href={href({ pitcher: undefined, hb: undefined, ivb: undefined, view: undefined })}>{name} dashboard</Link> / {pick.name}</div>
      <PitcherHero id={pick.pitcherId} name={pick.name} teamAbbr={pick.teamAbbr} hand={hand} level={level} season={board?.season ?? season} pitchName={name} backHref={href({ pitcher: undefined, hb: undefined, ivb: undefined, view: undefined })}
        stats={[
          { label: 'Velocity', value: pick.velo == null ? '—' : `${pick.velo.toFixed(1)}`, sub: 'mph' },
          { label: 'Ride', value: pick.ivb.toFixed(1), sub: 'in' },
          { label: 'Run', value: Math.abs(pick.hb).toFixed(1), sub: `in, ${pick.hb >= 0 ? 'arm' : 'glove'} side` },
          { label: 'Arm angle', value: pick.slot == null ? '—' : `${Math.round(pick.slot)}°` },
          { label: `${name}s`, value: n0(pick.pitches), sub: `thrown, ${board?.season ?? season}` },
        ]} />
      {actions}
      <nav className="psd-pvnav" aria-label={`${pick.name}: views`}>
        <Link href={href({ view: undefined, pv: undefined })}>Dossier (New)</Link>
        {!milb && <Link aria-current={sp.pv === 'classic' ? 'page' : undefined} href={href({ view: undefined, pv: 'classic' })}>Report</Link>}
        {!milb && <Link aria-current={v2on ? 'page' : undefined} href={href({ view: undefined, pv: 'v2' })}>v2: now, could, why not</Link>}
        {!milb && <Link aria-current={pitchStoryOn ? 'page' : undefined} href={href({ view: undefined, pv: 'pitch', tab: 'how' })}>Pitch story</Link>}
        <Link aria-current={story ? 'page' : undefined} href={href({ view: undefined, pv: 'story' })}>Story</Link>
        {PITCHER_VIEW_LIST.map(([k, label]) => <Link key={k} aria-current={pv === k ? 'page' : undefined} href={href({ view: undefined, pv: k })}>{label}</Link>)}
      </nav>
      {pv ? (
        <section className="psd-card psd-classic">
          <PitcherClassic which={pv} board={board} lc={lc} pitcherHref={pitcherHref} typeHref={typeHref} row={pick} id={pick.pitcherId} name={pick.name} type={type} hand={hand} level={level}
            line={pick.stats ? { era: pick.stats.era, xera: pick.stats.xera, fip: pick.stats.fip, ip: pick.stats.ip } : null} role={pick.role} season={board?.season ?? season} />
        </section>
      ) : board && pitchStoryOn ? (
        <PitchStory pick={pick} board={board} grid={gridHit?.grid ?? null} type={type} measure={measure} name={name} handText={handText} leagueSpan={LEAGUE_SPAN}
          map={mapCard(pick.pitcherId, `His ${lc} on the league map`)}
          compass={map && tiles.length > 0 ? <CompassCard tiles={tiles} map={map} title={sp.hb || sp.ivb ? 'Shapes around this one' : 'Shapes around his'} to={(h, i) => href({ hb: String(h), ivb: String(i) })} /> : null}
          charts={charts} toPitcher={id => href({ pitcher: String(id), hb: undefined, ivb: undefined, view: undefined })}
          report={report} tab={sp.tab} hrefFor={(t, tb) => href({ type: t, hb: undefined, ivb: undefined, view: undefined, pv: 'pitch', tab: tb })} />
      ) : report && v2on ? (
        <PitcherV2 report={report} v2={v2data} name={pick.name} initialType={type} />
      ) : report ? (
        <PitcherReport report={report} board={board} type={type} name={pick.name} teamAbbr={pick.teamAbbr} peerHref={href({ pitcher: '__ID__', hb: undefined, ivb: undefined, view: undefined, pv: undefined })} />
      ) : board && (
        <PitcherStory pick={pick} board={board} grid={gridHit?.grid ?? null} type={type} measure={measure} name={name} handText={handText} leagueSpan={LEAGUE_SPAN}
          map={mapCard(pick.pitcherId, `His ${lc} on the league map`)}
          compass={map && tiles.length > 0 ? <CompassCard tiles={tiles} map={map} title={sp.hb || sp.ivb ? 'Shapes around this one' : 'Shapes around his'} to={(h, i) => href({ hb: String(h), ivb: String(i) })} /> : null}
          charts={charts} toPitcher={id => href({ pitcher: String(id), hb: undefined, ivb: undefined, view: undefined })} />
      )}
    </div>
  ) : pitcherId ? (
    <div className="psd-screen psd-in"><Empty>That pitcher is not on the {lc} board for {handText} this season (100+ {lc}s needed). <Link href={href({ pitcher: undefined })} style={{ color: C.orangeText, fontWeight: 800 }}>Back to the dashboard</Link>. Nothing is estimated in its place.</Empty></div>
  ) : null

  // ---- Leaders view (?view=leaders): its own component; rows link into the pitcher story or onto a shape on the dashboard ----
  const leaders = sp.view === 'leaders' && !pitcherId ? (
    <LeadersView board={board} grid={gridHit?.grid ?? null} gridLeague={gridHit?.league ?? null} centre={centre} bins={bins} measure={measure} name={name} handText={handText} leagueSpan={LEAGUE_SPAN}
      toPitcher={id => href({ pitcher: String(id), hb: undefined, ivb: undefined, view: undefined })} toShape={(h, i) => href({ hb: String(h), ivb: String(i), view: undefined })} toMeasure={m => href({ m })}
      title={<div className="psd-title"><h1><i className="psd-pdot" style={{ background: pc }} />{name} leaders <span>{handText}</span></h1><div className="psd-crumbs"><Link href="/mlb/lab">Labs</Link> / <Link href={href({ pitcher: undefined, view: undefined })}>Pitch Shape Lab</Link> / {name} / Leaders</div></div>} />
  ) : null

  // ---- Dial in a shape (George 2026-12-11): the studio gets every board pitcher's average and own results, the arsenals, and the finder pack; it computes in the browser as the dial moves ----
  const dialScreen = sp.view === 'dial' && !pitcherId ? await (async () => {
    const ars = board ? await getArsenalsByHand(hand, board.season, isPro, level) : []
    const rows = (board?.rows ?? []).map(r => ({ id: r.pitcherId, name: r.name, team: r.teamAbbr, hb: r.hb, ivb: r.ivb, velo: r.velo, slot: r.slot, n: r.pitches, whiff: r.own.whiff, swings: r.own.n.swings, xwoba: r.own.xwoba, pa: r.own.n.pa, saved: r.own.saved }))
    const num = (v: string | undefined) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null)
    const who = num(sp.who)
    return (
      <div className="psd-screen psd-in">
        <div className="psd-title"><h1><i className="psd-pdot" style={{ background: pc }} />Dial in a {lc} shape <span>{handText}</span></h1><div className="psd-crumbs"><Link href="/mlb/lab">Labs</Link> / <Link href={href({ pitcher: undefined, view: undefined })}>Pitch Shape Lab</Link> / {name} / Dial</div></div>
        {!board || rows.length === 0 ? <Empty>No league data for {handText}’ {lc}s yet. Nothing is estimated in its place.</Empty> : !levelHasArm(level) ? <Empty>{LEVEL_LABEL[level]} pitches carry no arm angle, and the dial needs one. Choose another league. Nothing is estimated in its place.</Empty> : (
          <DialStudio key={`${type}${hand}`} pack={finder} rows={rows} ars={ars} type={type} typeLabel={name} lc={lc} hand={hand} centre={centre}
            init={{ who, hb: num(sp.hb), ivb: num(sp.ivb), arm: num(sp.arm), mph: num(sp.mph) }} names={PITCH_NAMES} lockedNote={!isPro}
            pitchHref={href({ pitcher: '__ID__', hb: undefined, ivb: undefined, view: undefined })} />
        )}
        <MoreBelow />
      </div>
    )
  })() : null

  const dossierNode = dossierData && pick ? (
    <ShapeDossier
      data={dossierData}
      isPro={isPro}
      measure={measure}
      mapScale={map?.scale ?? null}
      mapSlot={
        map && exactRead ? (
          <DashMap
            data={map}
            dots={dots}
            sel={{ hb, ivb }}
            base={href({ pitcher: undefined, hb: undefined, ivb: undefined, pv: undefined })}
            focusId={pick.pitcherId}
            exactRead={exactRead}
            pitchLabel={`${handText}' ${lc}s`}
            finder={finder.rows.length ? finder : null}
            gapRule={{ M: STATS[measure].M, level: STATS[measure].level }}
            findInit={findMode}
            finderDefaults={{ slot: pick.slot != null ? Math.floor(pick.slot / 10) * 10 : null, velo: pick.velo != null ? Math.floor(pick.velo / 2) * 2 : null }}
            label={`League ${MEASURE_INFO[measure].label} for ${handText}' ${lc}s by ride and run, ±${w} in`}
          />
        ) : null
      }
      followSlot={<FollowControl kind="player" refId={String(pick.pitcherId)} name={pick.name} />}
      actionsSlot={actions}
      pitchHrefTemplate={href({ type: '__T__', hb: undefined, ivb: undefined, view: undefined, pv: undefined })}
      pitcherHrefTemplate={href({ pitcher: '__ID__', hb: undefined, ivb: undefined, view: undefined, pv: undefined })}
      mlbPitcherHrefTemplate={href({ level: 'mlb', pitcher: '__ID__', hb: undefined, ivb: undefined, view: undefined, pv: undefined })}
      shapeHrefTemplate={href({ pitcher: undefined, hb: '__HB__', ivb: '__IVB__', view: undefined, pv: undefined })}
      mapHref={href({ pitcher: undefined, hb: undefined, ivb: undefined, view: undefined, pv: undefined })}
      classicHref={href({ pv: 'classic' })}
    />
  ) : null

  return (
    <div className="psd">
      <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      <style>{DASH_CSS + DARK_CSS}</style>
      {side}
      <div className="psd-main">
        {bar}
        <main className="psd-body" id="psd-export"><ThemeScope>{dossierNode ? dossierNode : pitcherId ? pitcher : sp.view === 'dial' ? dialScreen : sp.view === 'leaders' ? leaders : lv ? leagueClassic : league}</ThemeScope></main>
        <footer className="psd-foot"><span>Statcast pitch data via Baseball Savant · league shapes {LEAGUE_SPAN} · pitchers’ own results {board?.season ?? season}</span><span>Descriptions of what has happened, with the sample behind every number</span></footer>
      </div>
    </div>
  )
}
