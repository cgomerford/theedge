'use client'

// src/components/spray-lab/SprayLab.tsx
//
// The Spray Lab page body (/mlb/lab/spray): "What xwOBA leaves out". Statcast's xwOBA is built from how hard and how high a ball was hit and does not use which way it went. Layout follows the Pitch Shape Lab: a LEAGUE VIEW first
// (one question, one chart, a read-out, the five field zones, the leaderboard), then, when a hitter is chosen, the PLAYER VIEW (a banner and four story tabs). One hitter is selected for the whole page (the address carries
// ?p=, season and tab). The filters live in a sticky right-hand column. All hitter numbers are ON CONTACT (balls in play only). sxwOBA is published only as EXPERIMENTAL because it did not beat xwOBA in our test.
// `isPro` is a REQUIRED prop: the wall-scraper fields arrive only for Pro, and a hitter's balls come from a Pro-only server action, so a free reader never receives them.
// Props are plain data. Describes hitters who already played; nothing here looks forward.

import { useMemo, useState } from 'react'
import LeagueChart from './LeagueChart'
import ZoneBars from './ZoneBars'
import PlayerView, { tabIds } from './PlayerView'
import { Beeswarm, Dumbbell, ParkJitter, type Placed } from './charts'
import ProofBar, { tiers } from './ProofBar'
import { BODY, GREY, INK, LINE, ORANGE, ORANGE_TEXT, SOFT, fmtN, pts } from './format'
import { percentile, shrinkRates } from '@/lib/spray-lab/hex'
import type { ModelState, SprayRow } from '@/lib/spray-lab/data'
import type { HexRow } from '@/lib/spray-lab/hex'

const card: React.CSSProperties = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, padding: '18px 20px', marginBottom: 18, borderTop: `3px solid ${ORANGE}` }
const kicker: React.CSSProperties = { fontSize: 11, letterSpacing: '.14em', fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase' }
const h2: React.CSSProperties = { margin: '4px 0 2px', fontSize: 28, fontWeight: 800, letterSpacing: '-.015em', lineHeight: 1.1, color: INK }
const q: React.CSSProperties = { margin: '0 0 12px', fontSize: 16, lineHeight: 1.45, color: BODY }
const note: React.CSSProperties = { margin: '8px 0 0', fontSize: 12.5, lineHeight: 1.5, color: BODY }
const field: React.CSSProperties = { width: '100%', padding: '9px 10px', border: `1px solid ${LINE}`, borderRadius: 4, background: '#fff', fontFamily: 'inherit', fontSize: 14, color: INK }
const label: React.CSSProperties = { display: 'block', fontSize: 11, letterSpacing: '.1em', fontWeight: 800, color: BODY, textTransform: 'uppercase', margin: '0 0 4px' }

const WORDS: [string, string][] = [
  ['wOBA', 'One number for how much a hitter’s results helped his team score. Here it counts balls in play only.'],
  ['xwOBA', 'What Statcast says a hitter’s contact has usually produced, judged by how hard and how high it was hit.'],
  ['Exit velocity, launch angle', 'How fast the ball leaves the bat, in mph, and how steeply it goes up, in degrees.'],
  ['Spray angle, pull', 'Which way across the field the ball goes. A pulled ball goes toward the hitter’s own side.'],
  ['Points of wOBA', 'A difference of .010 in wOBA is 10 points. Results vs Statcast is what happened minus Statcast’s xwOBA, in points.'],
  ['Close-wall fly', 'A pulled fly ball or line drive hit 95 to 105 mph at 20 to 35 degrees. Also called a wall-scraper.'],
]
const POWER: [number, string][] = [[0, 'All hitters'], [1, 'Group 1, lowest exit speed'], [2, 'Group 2'], [3, 'Group 3'], [4, 'Group 4, hardest hitters']]
const PULL_HEAVY = 0.225   // shrunk pulled fly ball and line drive rate for the pulls-the-air-often filters

export default function SprayLab({ rows, seasons, model, hex, isPro, initialSeason, initialId, initialTab }: {
  rows: SprayRow[]; seasons: number[]; model: ModelState; hex: HexRow[] | null; isPro: boolean; initialSeason: number; initialId: number | null; initialTab: string
}) {
  const open = model.status === 'passed' || model.status === 'experimental'
  const experimental = model.status === 'experimental'
  const metricName = open ? 'Spray gap' : 'Results vs Statcast'
  const [season, setSeason] = useState(initialSeason)
  const [team, setTeam] = useState('')
  const [power, setPower] = useState(0)
  const [minBbe, setMinBbe] = useState(150)
  const [selectedId, setSelectedId] = useState<number | null>(initialId)
  const [tab, setTab] = useState(tabIds.includes(initialTab) ? initialTab : 'where')
  const [text, setText] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [colourBy, setColourBy] = useState<'ev90' | 'diff'>('ev90')
  const [group, setGroup] = useState<'all' | 'pull' | 'below' | 'credit'>('all')   // Pro filters

  const inSeason = useMemo(() => rows.filter(r => r.season === season && r.bbe >= minBbe), [rows, season, minBbe])
  const shr = useMemo(() => {
    const base = inSeason.flatMap(r => { const m = open ? r.gap : r.woba != null && r.xwoba != null ? r.woba - r.xwoba : null; return m == null ? [] : [{ r, m }] })
    const withRate = base.filter(b => b.r.pullFlyLineRate != null)
    const sh = shrinkRates(withRate.map(b => ({ n: b.r.bbe, p: b.r.pullFlyLineRate as number })))
    const ebById = new Map(withRate.map((b, i) => [b.r.batterId, sh.eb[i]]))
    return { base, ebById, mean: sh.mean, k: sh.k, cut: percentile(sh.eb, 0.9) }
  }, [inSeason, open])
  const placed = useMemo<Placed[]>(() => shr.base.map(b => ({ ...b.r, metric: b.m, resid: (b.r.woba ?? 0) - (b.r.xwoba ?? 0), eb: shr.ebById.get(b.r.batterId) ?? null })), [shr])
  const teams = useMemo(() => [...new Set(placed.map(r => r.team).filter((t): t is string => !!t))].sort(), [placed])
  const filtered = useMemo(() => placed.filter(r => (!team || r.team === team) && (!power || r.powerGroup === power) && (group === 'all' || (group === 'credit' ? r.gap != null && r.sxwoba != null && r.gap >= 0.015 && r.woba != null && r.woba < r.sxwoba : r.eb != null && r.eb >= PULL_HEAVY && (group === 'pull' || (r.woba != null && r.xwoba != null && r.woba < r.xwoba))))), [placed, team, power, group])
  const ordered = useMemo(() => [...filtered].sort((a, b) => b.metric - a.metric), [filtered])
  const shownRows = useMemo(() => {
    const n = showAll ? 30 : 10
    const top = ordered.slice(0, n), bottom = ordered.slice(-n).filter(r => !top.includes(r))
    const sel = selectedId == null ? null : ordered.find(r => r.batterId === selectedId)
    const base = [...top, ...bottom]
    return sel && !base.includes(sel) ? [...base, sel] : base
  }, [ordered, showAll, selectedId])
  const selectedRow = useMemo(() => (selectedId == null ? null : rows.find(r => r.season === season && r.batterId === selectedId) ?? null), [rows, season, selectedId])
  const matches = useMemo(() => (text.trim().length < 2 ? [] : inSeason.filter(r => r.name?.toLowerCase().includes(text.trim().toLowerCase())).slice(0, 8)), [inSeason, text])

  const syncUrl = (id: number | null, t: string, yr: number) => {
    if (typeof window === 'undefined') return
    const u = new URL(window.location.href)
    if (id == null) { u.searchParams.delete('p'); u.searchParams.delete('tab') } else { u.searchParams.set('p', String(id)); u.searchParams.set('tab', t) }
    u.searchParams.set('season', String(yr))
    window.history.replaceState(null, '', u.toString())
  }
  const choose = (id: number | null) => {
    setSelectedId(id)
    const t = id == null ? tab : 'where'
    if (id != null) setTab('where')
    syncUrl(id, t, season)
    if (id != null && typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const chooseTab = (t: string) => { setTab(t); syncUrl(selectedId, t, season) }
  const t = tiers(placed, open)

  return (
    <div className="spl-wrap">
      <style>{CSS}</style>
      <div className="spl-main">
        {selectedRow ? (
          <PlayerView row={selectedRow} placed={placed} allRows={rows} hex={hex} model={model} isPro={isPro} tab={tab} onTab={chooseTab} onSelect={choose} onBack={() => choose(null)} season={season} />
        ) : (
          <>
            {/* ---------- hero ---------- */}
            <section style={card} aria-labelledby="spl-h1">
              <div style={kicker}>MLB · Lab · Spray</div>
              <h1 id="spl-h1" style={{ ...h2, fontSize: 'clamp(34px, 5vw, 50px)' }}>What xwOBA leaves out</h1>
              <p style={{ margin: '6px 0 0', fontSize: 17, lineHeight: 1.5, color: BODY, maxWidth: 840 }}>Statcast scores a batted ball by how hard and how high it was hit, not by which way it went. This page asks whether hitters who pull more fly balls and line drives have collected more than that number says.</p>
              {experimental && <p style={{ ...note, fontSize: 13.5, color: ORANGE_TEXT, fontWeight: 700 }}>Our own spray-aware score, sxwOBA, is published as experimental: it did not beat Statcast’s xwOBA in our test.</p>}
            </section>

            {/* ---------- the question ---------- */}
            <section style={card} aria-labelledby="spl-hq">
              <div style={kicker}>The question</div>
              <h2 id="spl-hq" style={h2}>Do hitters who pull the air collect more than Statcast’s number says?</h2>
              <p style={q}>Each dot is a hitter. Across: how often he pulls fly balls and line drives. Up: how far his results ran above or below Statcast’s number, in points of wOBA on contact.</p>
              <LeagueChart rows={filtered} allRows={rows} season={season} open={open} selectedId={selectedId} onSelect={choose} colourBy={colourBy} />
            </section>

            {/* ---------- same distance, different direction ---------- */}
            <section style={card} aria-labelledby="spl-hz">
              <div style={kicker}>Same distance, different direction</div>
              <h2 id="spl-hz" style={h2}>A fly ball that carries 340 to 400 ft</h2>
              <p style={q}>Statcast gives it about the same credit in every direction. What did it actually produce?</p>
              {hex && hex.length ? <ZoneBars hex={hex} selectedId={selectedId} season={season} isPro={isPro} /> : <p style={{ fontSize: 14, color: BODY }}>The field zones load with the next data refresh.</p>}
            </section>

            {/* ---------- five groups ---------- */}
            <section style={card} aria-labelledby="spl-hp">
              <div style={kicker}>The pattern, in five groups</div>
              <h2 id="spl-hp" style={h2}>How far above or below Statcast, by how often a hitter pulls the air</h2>
              <p style={q}>Hitters grouped by how often they pull fly balls and line drives, with the group’s average difference from Statcast’s number.</p>
              <ProofBar rows={placed} open={open} />
              <p style={note}>
                {t[4].n && t[0].n ? <>The group that pulls the air most averages {pts(t[4].mean)} on what happened minus Statcast (n = {fmtN(t[4].n)} hitters); the group that pulls it least averages {pts(t[0].mean)} (n = {fmtN(t[0].n)}). </> : null}
                Rates are adjusted toward the league average when a hitter’s sample is small. The slate bar is the group’s average of what happened (wOBA on contact) minus Statcast’s xwOBA{open ? '; the orange bar is our spray gap for the same group' : ''}, in points of wOBA; whiskers are one standard error. {season} regular season, {minBbe}+ balls in play. Source: Statcast via Baseball Savant. This describes what has already happened; whether it repeats is what the <a href="#spl-test" style={{ color: ORANGE_TEXT, fontWeight: 800 }}>test below</a> checks.
              </p>
            </section>

            {/* ---------- leaderboard ---------- */}
            <section style={card} aria-labelledby="spl-h2">
              <div style={kicker}>Highest and lowest</div>
              <h2 id="spl-h2" style={h2}>{open ? 'Which hitters does direction help?' : 'Who ran furthest above and below Statcast?'}</h2>
              <p style={q}>{open ? 'Which hitters does direction help, and which does it not?' : 'Which hitters have produced more, or less, than Statcast says their contact should have?'}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, fontSize: 13, color: BODY, margin: '0 0 8px', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 11, height: 11, borderRadius: 6, background: INK, display: 'inline-block' }} />What happened (wOBA)</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 10, height: 10, borderRadius: 6, border: '2px solid #6E6A61', display: 'inline-block' }} />Statcast’s xwOBA</span>
                {open && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 11, height: 11, background: ORANGE, border: `1.5px solid ${INK}`, display: 'inline-block', transform: 'rotate(45deg)' }} />Ours, sxwOBA</span>}
              </div>
              <Dumbbell rows={shownRows} selectedId={selectedId} onSelect={choose} open={open} metricName={metricName} />
              <button type="button" onClick={() => setShowAll(v => !v)} style={{ marginTop: 8, border: `1px solid ${LINE}`, background: '#fff', borderRadius: 4, padding: '7px 14px', fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>{showAll ? 'Show fewer' : 'Show more hitters'}</button>
              <p style={note}>Sorted by {open ? 'spray gap' : 'what happened minus Statcast’s number'}, {season} regular season, on contact. Hitters with fewer than {minBbe} balls in play are hidden; each row shows its balls in play (n). Pulled air is the share of his balls in play that are pulled fly balls and line drives, adjusted toward the league average for small samples. Source: Statcast via Baseball Savant{open ? '; sxwOBA is x9Lab’s own model, experimental' : ''}.</p>
            </section>

            {/* ---------- more views ---------- */}
            <details style={{ ...card, borderTop: `1px solid ${LINE}` }}>
              <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: 17, color: INK }}>More views: the whole league on one line, and by home park</summary>
              <div style={{ marginTop: 14 }}>
                <div style={{ fontWeight: 800, fontSize: 15, color: INK }}>The whole league</div>
                <p style={{ ...q, fontSize: 14 }}>Is the {open ? 'spray gap' : 'difference'} large for many hitters, or only a few?</p>
                <Beeswarm rows={filtered} selectedId={selectedId} onSelect={choose} open={open} metricName={metricName} />
                <p style={note}>One dot per hitter with {minBbe}+ balls in play ({fmtN(filtered.length)} here). Orange: {open ? 'direction helped' : 'results above Statcast'}. Grey: {open ? 'it did not' : 'results below Statcast'}. Points of wOBA on contact.</p>
                <div style={{ fontWeight: 800, fontSize: 15, color: INK, marginTop: 18 }}>Ballpark</div>
                <p style={{ ...q, fontSize: 14 }}>Do hitters in some parks show a bigger {open ? 'gap' : 'difference'} than hitters in others?</p>
                <ParkJitter rows={placed} selectedId={selectedId} onSelect={choose} metricName={metricName} />
                <p style={note}>One dot per hitter, grouped by the club he batted for most; the black bar is that park’s median. A park’s figure mixes the wall and the hitters who play there. Parks with fewer than three hitters are left out.</p>
              </div>
            </details>
          </>
        )}

        {/* ---------- how to read (both views) ---------- */}
        <section style={{ ...card, borderTop: `1px solid ${LINE}`, padding: '14px 18px' }} aria-label="Words used here">
          <div style={kicker}>Words used here</div>
          <dl className="spl-words">
            {WORDS.map(([w, d]) => <div key={w} style={{ borderLeft: `3px solid ${ORANGE}`, paddingLeft: 10 }}><dt style={{ fontWeight: 800, fontSize: 13.5, color: INK }}>{w}</dt><dd style={{ margin: '2px 0 0', fontSize: 13, lineHeight: 1.45, color: BODY }}>{d}</dd></div>)}
          </dl>
        </section>
        <section style={card} id="spl-test" aria-labelledby="spl-h6">
          <div style={kicker}>Does it hold up?</div>
          <h2 id="spl-h6" style={h2}>{model.status === 'passed' ? 'Built on 2023 and 2024, tested on 2025' : experimental ? 'Published as experimental: it did not beat xwOBA' : 'The test, and where it stands'}</h2>
          <Badge model={model} />
        </section>
        <section style={{ ...card, borderTop: `1px solid ${LINE}` }} aria-labelledby="spl-h7">
          <div style={kicker}>How to read this</div>
          <h2 id="spl-h7" style={{ ...h2, fontSize: 22 }}>What to take from it, and what not to</h2>
          <ul style={{ margin: '8px 0 0', paddingLeft: 20, fontSize: 14.5, lineHeight: 1.6, color: BODY, maxWidth: 840 }}>
            <li>These figures count balls in play only. Strikeouts and walks are not here.</li>
            <li>At the level of single balls, the same fly ball is a home run down the line and an out to centre, and Statcast’s number does not see the difference. Across hitters the link with how often they pull the air is small.</li>
            <li>How often a hitter pulls the air is a steady habit from year to year; how far his results land above Statcast’s number mostly is not.</li>
            <li>A park’s dot cloud mixes the wall with the hitters who play there.</li>
            <li>Shifts and defence are not adjusted for. A pulled ground ball that is an easy out may owe something to where fielders stood.</li>
            <li>Under the minimum sample a figure shows “small sample” or a dash, never an estimate.</li>
          </ul>
          <p style={note}>Statcast via Baseball Savant. sxwOBA is x9Lab’s own model; method on this page.</p>
        </section>
      </div>

      {/* ---------- right column ---------- */}
      <aside className="spl-aside" aria-label="Filters">
        <div style={{ ...card, borderTop: `3px solid ${ORANGE}`, padding: '16px 16px 6px' }}>
          <div style={{ fontWeight: 800, fontSize: 17, margin: '0 0 12px', color: INK }}>Find a hitter</div>
          <label style={{ display: 'block', marginBottom: 12, position: 'relative' }}>
            <span style={label}>Search</span>
            <input value={text} onChange={e => setText(e.target.value)} placeholder="Type a name" style={field} aria-label="Search for a hitter" autoComplete="off" />
            {matches.length > 0 && (
              <ul style={{ position: 'absolute', zIndex: 5, left: 0, right: 0, top: '100%', margin: '2px 0 0', padding: 0, listStyle: 'none', background: '#fff', border: `1px solid ${LINE}`, borderRadius: 4, boxShadow: '0 6px 18px rgba(0,0,0,.1)' }}>
                {matches.map(m => <li key={m.batterId}><button type="button" onClick={() => { choose(m.batterId); setText('') }} style={{ all: 'unset', display: 'block', width: '100%', boxSizing: 'border-box', padding: '8px 10px', cursor: 'pointer', fontSize: 14, color: INK }}><b>{m.name}</b> <span style={{ color: BODY, fontSize: 12 }}>{m.team ?? ''} · n = {fmtN(m.bbe)}</span></button></li>)}
              </ul>
            )}
          </label>
          <label style={{ display: 'block', marginBottom: 12 }}><span style={label}>Season</span>
            <select value={season} onChange={e => { const yr = Number(e.target.value); setSeason(yr); setTeam(''); syncUrl(selectedId, tab, yr) }} style={field}>{seasons.map(s => <option key={s} value={s}>{s}</option>)}</select></label>
          <label style={{ display: 'block', marginBottom: 12 }}><span style={label}>Balls in play at least</span>
            <select value={minBbe} onChange={e => setMinBbe(Number(e.target.value))} style={field}>{[150, 250, 400].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
          <label style={{ display: 'block', marginBottom: 12 }}><span style={label}>Power group</span>
            <select value={power} onChange={e => setPower(Number(e.target.value))} style={field}>{POWER.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label style={{ display: 'block', marginBottom: 12 }}><span style={label}>Team</span>
            <select value={team} onChange={e => setTeam(e.target.value)} style={field}><option value="">All teams</option>{teams.map(x => <option key={x} value={x}>{x}</option>)}</select></label>
          <label style={{ display: 'block', marginBottom: 12 }}><span style={label}>Colour the dots by</span>
            <select value={colourBy} onChange={e => setColourBy(e.target.value as 'ev90' | 'diff')} style={field}><option value="ev90">Power (90th-percentile exit speed)</option><option value="diff">Over or under Statcast</option></select></label>
          {selectedId != null && <button type="button" onClick={() => choose(null)} style={{ ...field, cursor: 'pointer', fontWeight: 800, marginBottom: 12 }}>Back to the league view</button>}
          <div style={{ fontSize: 12, color: BODY, margin: '0 0 12px' }}>{fmtN(filtered.length)} hitters shown. Set the power group to one group to compare like with like.</div>
        </div>
        <div style={{ ...card, borderTop: `1px solid ${LINE}`, padding: '14px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <span style={{ fontWeight: 800, fontSize: 15, color: INK }}>Pulls-the-air filters</span>
            <span style={{ background: ORANGE, color: '#fff', fontSize: 10, fontWeight: 800, letterSpacing: '.08em', padding: '2px 6px', borderRadius: 3 }}>PRO</span>
          </div>
          {([['all', 'All qualified hitters'], ['pull', 'Pulls the air often: 22.5% or more of balls in play'], ['below', 'Pulls the air often, results below Statcast'], ...(open ? [['credit', 'Spray gap of 15+ pts, results below sxwOBA']] : [])] as ['all' | 'pull' | 'below' | 'credit', string][]).map(([k, l]) => {
            const locked = !isPro && k !== 'all'
            return <button key={k} type="button" disabled={locked} aria-pressed={group === k} onClick={() => setGroup(k)} title={locked ? 'Part of Pro' : undefined}
              style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: 6, padding: '9px 10px', borderRadius: 4, border: `1.5px solid ${group === k ? INK : LINE}`, background: group === k ? INK : '#fff', color: group === k ? '#fff' : locked ? '#A8A090' : INK, fontWeight: 700, fontSize: 13, lineHeight: 1.35, cursor: locked ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}>{l}{locked ? ' · Pro' : ''}</button>
          })}
          {!isPro && <a href="/pricing" style={{ fontSize: 12.5, fontWeight: 800, color: ORANGE_TEXT }}>See Pro</a>}
          <p style={{ ...note, margin: '6px 0 0' }}>Rates are adjusted toward the league average for small samples. The last two filters describe hitters whose wOBA on contact is below a model number; they are descriptions, not recommendations.</p>
        </div>
        <div style={{ ...card, borderTop: `1px solid ${LINE}`, padding: '14px 16px' }}>
          <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 6, color: INK }}>How to use this page</div>
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.55, color: BODY }}>
            <li>Read the question and the read-out beside the chart.</li>
            <li>Move over a dot to see a hitter; click it to open him.</li>
            <li>Walk his four tabs with the Next button.</li>
            <li>Pro readers see his balls on the field and the cost of his pulled grounders.</li>
          </ol>
        </div>
      </aside>
    </div>
  )
}

// ---------- the badge ----------

function Badge({ model }: { model: ModelState }) {
  const t = model.testSeason, tr = model.trainSeasons
  if (model.status === 'notrun') {
    return <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: BODY, maxWidth: 820 }}>We publish sxwOBA only if it beats xwOBA on a season it has never seen. That test has not been run yet, so this page shows no sxwOBA figures.</p>
  }
  const body = (
    <table style={{ borderCollapse: 'collapse', fontSize: 14, margin: '8px 0 0' }}>
      <tbody>
        <tr><td style={td}>Statcast xwOBA, last season’s figure against this season’s wOBA on contact</td><td style={{ ...td, fontWeight: 800 }}>r = {model.rX == null ? '—' : model.rX.toFixed(3)}</td></tr>
        <tr><td style={td}>sxwOBA, the same test</td><td style={{ ...td, fontWeight: 800 }}>r = {model.rSx == null ? '—' : model.rSx.toFixed(3)}</td></tr>
        <tr><td style={td}>Hitters tested</td><td style={{ ...td, fontWeight: 800 }}>n = {model.nHitters == null ? '—' : fmtN(model.nHitters)}</td></tr>
        {model.rControl != null && <tr><td style={td}>Our model without direction, for comparison</td><td style={{ ...td, fontWeight: 800 }}>r = {model.rControl.toFixed(3)}</td></tr>}
      </tbody>
    </table>
  )
  return (
    <div>
      <p style={{ margin: '0 0 6px', fontSize: 15, lineHeight: 1.55, color: BODY, maxWidth: 840 }}>
        {model.status === 'passed' || model.status === 'experimental'
          ? <>We built sxwOBA on {tr?.join(' and ')} and tested it on {t}, a season it had never seen. The test asks which number, taken from the year before, lines up better with a hitter’s wOBA on contact the next year.{model.status === 'experimental' ? <> <b style={{ color: INK }}>sxwOBA did not line up better than Statcast’s xwOBA, so it is published here as experimental.</b></> : null}</>
          : <>We publish sxwOBA only if it beats xwOBA on a season it has never seen. We built it on {tr?.join(' and ')} and tested it on {t}. <b style={{ color: INK }}>That test has not been passed yet, so this page shows no sxwOBA figures.</b> Here is what the test found.</>}
      </p>
      {body}
      {model.ci && <p style={note}>The gap between the two correlations, sxwOBA minus xwOBA, is {(model.rSx != null && model.rX != null ? (model.rSx - model.rX) : 0).toFixed(3)}, with a 90% interval of {model.ci[0].toFixed(3)} to {model.ci[1].toFixed(3)}.</p>}
      <p style={note}>How we built it: a nearest-neighbours model that scores each ball by the 100 most similar balls (same exit speed, launch angle and direction, same batter side) in the seasons it learned from. {model.status === 'passed' ? 'Method and model version: ' + (model.version ?? '') + '.' : 'Version ' + (model.version ?? '') + '.'} Statcast via Baseball Savant; sxwOBA is x9Lab’s own model.</p>
    </div>
  )
}
const td: React.CSSProperties = { padding: '6px 18px 6px 0', borderTop: `1px solid ${LINE}`, color: BODY }

const CSS = `
.spl-wrap{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:28px;align-items:start}
.spl-main{min-width:0}
.spl-aside{position:sticky;top:76px;min-width:0}
.spl-words{margin:8px 0 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px 18px}
.spl-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:0 0 6px}
.spl-lc{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(250px,1fr);gap:24px;align-items:start}
.spl-readout{background:#FAF8F3;border:1px solid ${LINE};border-radius:6px;padding:16px}
.spl-strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;margin-top:16px}
.spl-where{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px;align-items:start}
.spx-bar{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin:0 0 6px}
.spx-bar label{min-width:0;max-width:100%}
.spx-bar select{min-width:0;max-width:100%}
.spl-wrap select,.spl-wrap input{max-width:100%;min-width:0;box-sizing:border-box}
@media(max-width:1100px){.spl-wrap{grid-template-columns:minmax(0,1fr)}.spl-aside{position:static;order:-1}}
@media(max-width:900px){.spl-lc,.spl-where{grid-template-columns:minmax(0,1fr)}}
@media(max-width:640px){.spl-wrap{gap:16px}.spx-bar label{flex:1 1 100%;flex-direction:column !important;align-items:stretch !important;gap:4px !important}.spx-bar select{width:100%}}
`
