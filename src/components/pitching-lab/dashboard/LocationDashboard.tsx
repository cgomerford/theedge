'use client'

// src/components/pitching-lab/dashboard/LocationDashboard.tsx
//
// The Pitching Lab Location tab as a dashboard, in the Arsenal tab's frame (George, 2026-12-08: "this is all about locations: what they do
// in each zone and why"; 17 zones, every metric group, the why by pitch, count and hitter side, and the league). Mockup waived: George chose
// the Arsenal-style dashboard over a mockup.
//   Top card: pitch picker plus hitter-side and count filters; every panel follows them.
//   Panels: the 17-zone map (pick a metric; tap a zone and the other panels follow it) · the zone's scorecard (all 14 numbers against his
//   own overall) · which pitches go there · when he goes there (the count) · against lefties and righties · against the league.
//   The league panel is an empty state until a league zone table is built (no league numbers are invented).
// Zone maths: src/lib/pitching-lab/zones17.ts. Data: his season pitch log through the shared labJson cache.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { C } from '@/components/team/ui'
import { ChartTips } from '@/components/league-landscape/interactive'
import { labJson } from '@/lib/lab-log'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { summarizeLog, THIN_PITCHES, type LogSummary } from '@/lib/pitching-lab/dashboard'
import { realPitches } from '@/lib/pitching-lab/arsenal'
import type { PitcherPitchLog, RawPitch } from '@/lib/pitcher-pitch-log'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import {
  COUNT_STATES, GROUPS, LAYOUT, ZONES17, Z17_METRICS, defOf, fmt, thin, value, zoneName, zoneOf, zoneTable,
  type Agg17, type CountState, type MetricGroup, type Z17Metric, type Zone17, type ZoneTable,
} from '@/lib/pitching-lab/zones17'
import type { LeagueZones } from '@/lib/pitching-lab/league-zones'
import { DASH_CSS } from './dashStyles'

type PanelId = 'map' | 'zone' | 'mix' | 'count' | 'side' | 'league'
const PANELS: { id: PanelId; title: string; q: string; wide?: boolean }[] = [
  { id: 'map', title: 'What happens in each zone', q: 'where does he throw it, and what happens there?', wide: true },
  { id: 'zone', title: 'The zone, number by number', q: 'everything that happens in this zone, against his own overall.' },
  { id: 'mix', title: 'Which pitches go there', q: 'what does he throw to this zone, and how does each pitch do there?' },
  { id: 'count', title: 'When he goes there', q: 'does he go to this zone more when he’s ahead, behind or with two strikes?' },
  { id: 'side', title: 'Lefties and righties', q: 'does he use this zone differently against each side?' },
  { id: 'league', title: 'Against the league', q: 'is this zone a strength or a weakness compared with every pitcher?' },
]
const ALL_IDS = PANELS.map(p => p.id)
const STORE = 'x9-location-dash-v1'
type Settings = { order: PanelId[]; on: Record<PanelId, boolean>; tips: boolean }
const DEFAULTS: Settings = { order: ALL_IDS, on: Object.fromEntries(ALL_IDS.map(id => [id, true])) as Record<PanelId, boolean>, tips: true }
type Stand = 'all' | 'L' | 'R'
const pct = (x: number | null | undefined, d = 0) => (x == null ? '–' : `${(x * 100).toFixed(d)}%`)

/** Shade for a zone value: volume metrics by size (orange), rate metrics against his own overall (orange better for him, blue worse). */
function tone(k: Z17Metric, v: number | null, n: number, overall: number | null, max: number): { bg: string; ink: string; thin: boolean } {
  const d = defOf(k)
  if (v == null || thin(k, n)) return { bg: C.sand, ink: C.faint, thin: true }
  const mixc = (c: string, op: number) => `color-mix(in srgb, ${c} ${Math.round(op * 100)}%, ${C.card})`
  if (d.dir === 'none') { const op = 0.06 + 0.84 * (max > 0 ? Math.max(0, v) / max : 0); return { bg: mixc(C.orange, op), ink: op > 0.65 ? C.card : C.ink, thin: false } }
  const diff = overall == null ? 0 : (v - overall) / d.spread
  const good = d.dir === 'pitcher' ? diff > 0 : diff < 0
  const op = 0.08 + 0.72 * Math.min(1, Math.abs(diff))
  return { bg: mixc(good ? C.orange : C.blue, op), ink: op > 0.6 ? C.card : C.ink, thin: false }
}

export default function LocationDashboard({ playerId, season, base }: { playerId: number; season: number; base: string }) {
  const [s, setS] = useState<Settings>(DEFAULTS)
  const [sheet, setSheet] = useState(false)
  const [log, setLog] = useState<PitcherPitchLog | null | 'error'>(null)
  const [pitch, setPitch] = useState<string | null>(null)
  const [stand, setStand] = useState<Stand>('all')
  const [count, setCount] = useState<CountState | 'all'>('all')
  const [zone, setZone] = useState<Zone17 | null>(null)
  const [metric, setMetric] = useState<Z17Metric>('share')
  const [league, setLeague] = useState<LeagueZones | 'none' | null>(null)

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (v && Array.isArray(v.order)) {
        const known = (v.order as string[]).filter((id): id is PanelId => ALL_IDS.includes(id as PanelId))
        const added = ALL_IDS.filter(id => !known.includes(id))
        setS({ ...DEFAULTS, ...v, order: [...added, ...known], on: { ...DEFAULTS.on, ...v.on } })   // eslint-disable-line react-hooks/set-state-in-effect -- device settings are read after mount so the server HTML and first render match
      }
    } catch { /* ignore */ }
  }, [])
  const update = (next: Settings) => { setS(next); try { localStorage.setItem(STORE, JSON.stringify(next)) } catch { /* ignore */ } }

  useEffect(() => {
    let off = false
    labJson<PitcherPitchLog & { error?: string }>(`/api/mlb/pitch-log?playerId=${playerId}&season=${season}`)
      .then(j => { if (!off) setLog(j && !j.error && j.pitches?.length ? j : 'error') }).catch(() => { if (!off) setLog('error') })
    return () => { off = true }
  }, [playerId, season])

  const raw = useMemo(() => (log && log !== 'error' ? realPitches(log.pitches) : []), [log])
  const L: LogSummary | null = useMemo(() => (log && log !== 'error' ? summarizeLog(log) : null), [log])
  const throws = L?.throws ?? 'R'
  const byPitch = (p: RawPitch) => pitch == null || p.pitchType === pitch
  const bySide = (p: RawPitch) => stand === 'all' || p.stand === stand
  const byCount = (p: RawPitch) => count === 'all' || COUNT_STATES.find(c => c.id === count)!.test(p)
  const ps = useMemo(() => raw.filter(p => byPitch(p) && bySide(p) && byCount(p)), [raw, pitch, stand, count])   // eslint-disable-line react-hooks/exhaustive-deps -- the filters are the three states listed
  const T = useMemo(() => zoneTable(ps), [ps])
  const inZone = (p: RawPitch) => zone == null || zoneOf(p.plateX, p.plateZ) === zone
  const zName = zone ? zoneName(zone, throws, stand === 'all' ? null : stand) : 'Every zone'
  const pitchName = pitch ? L?.types.find(t => t.code === pitch)?.name ?? pitch : 'all his pitches'
  const filterNote = [pitchName, stand === 'all' ? null : `vs ${stand === 'L' ? 'lefties' : 'righties'}`, count === 'all' ? null : COUNT_STATES.find(c => c.id === count)!.label.toLowerCase()].filter(Boolean).join(' · ')

  // The league side of "Against the league": same hand, pitch, hitter side and count, from the precomputed league_zone17 table.
  const leagueOn = s.on.league
  useEffect(() => {
    if (!L || !leagueOn) return
    let off = false
    const q = new URLSearchParams({ season: String(season), throws: L.throws ?? 'R' })
    if (pitch) q.set('pitch', pitch)
    if (stand !== 'all') q.set('stand', stand)
    if (count !== 'all') q.set('count', count)
    setLeague(null)   // eslint-disable-line react-hooks/set-state-in-effect -- show loading while the new filter's league rows arrive
    labJson<LeagueZones & { error?: string }>(`/api/mlb/league-zones?${q}`).then(j => { if (!off) setLeague(j && !j.error ? j : 'none') }).catch(() => { if (!off) setLeague('none') })
    return () => { off = true }
  }, [L, leagueOn, season, pitch, stand, count])

  const visible = s.order.filter(id => s.on[id])
  const laid = (() => {
    const out: { id: PanelId; wide: boolean }[] = []; let run: PanelId[] = []
    const flush = () => { run.forEach((id, i) => out.push({ id, wide: run.length % 2 === 1 && i === run.length - 1 })); run = [] }
    for (const id of visible) { if (PANELS.find(p => p.id === id)!.wide) { flush(); out.push({ id, wide: true }) } else run.push(id) }
    flush(); return out
  })()
  const move = (id: PanelId, d: -1 | 1) => { const o = [...s.order]; const i = o.indexOf(id), j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; update({ ...s, order: o }) }

  return (
    <div className={`pd${s.tips ? '' : ' notips'}`}>
      <style>{DASH_CSS + LZ_CSS}</style>
      <SpinBallStyles />
      <ChartTips>
        <div className="pd-desk">
          <div className="pd-main">
            {log === null ? <div className="pd-empty">Loading his {season} pitches…</div>
              : log === 'error' || !L ? <div className="pd-empty">No pitch-tracking log for {season}, so the Location panels are empty.</div>
              : <>
                <section className="pd-card">
                  <h2>Where he throws it</h2>
                  <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> what does he do in each part of the zone, and why? Choose a pitch, a hitter side or a count; every panel follows.</p>
                  <div className="lz-pick" role="tablist" aria-label="Choose a pitch">
                    <button role="tab" aria-selected={pitch === null} className="lz-pbtn" onClick={() => setPitch(null)}>
                      <span className="lz-all" aria-hidden />
                      <span className="nm">All pitches<span className="u">{L.pitches.toLocaleString()} thrown</span></span>
                    </button>
                    {L.types.map(t => (
                      <button key={t.code} role="tab" aria-selected={pitch === t.code} className={`lz-pbtn${t.n < THIN_PITCHES ? ' thin' : ''}`} onClick={() => setPitch(t.code)}>
                        <SpinBall code={t.code} spin={{ rpm: t.spin, ivb: t.ivb, hb: t.hb }} size={22} paused={pitch !== t.code} />
                        <span className="nm">{t.name}<span className="u">{pct(t.usage)} · {t.n} thrown</span></span>
                      </button>
                    ))}
                  </div>
                  <div className="lz-filters">
                    <div className="pd-chips" role="group" aria-label="Hitter side">
                      {([['all', 'All hitters'], ['L', 'Vs lefties'], ['R', 'Vs righties']] as const).map(([k, l]) =>
                        <button key={k} className="pd-chip" aria-pressed={stand === k} onClick={() => setStand(k)}>{l}</button>)}
                    </div>
                    <div className="pd-chips" role="group" aria-label="Count">
                      <button className="pd-chip" aria-pressed={count === 'all'} onClick={() => setCount('all')}>Any count</button>
                      {COUNT_STATES.map(c => <button key={c.id} className="pd-chip" aria-pressed={count === c.id} onClick={() => setCount(c.id)}>{c.label}</button>)}
                    </div>
                  </div>
                  <p className="pd-tip" style={{ marginBottom: 0 }}>Showing <b style={{ color: C.ink }}>{filterNote}</b>: {T.total.toLocaleString()} pitches{zone ? <> · zone: <b style={{ color: C.ink }}>{zName}</b> <button className="pd-link" onClick={() => setZone(null)}>Show every zone</button></> : null}.</p>
                  {T.total > 0 && T.total < THIN_PITCHES && <p className="pd-tip" style={{ color: C.badText }}>Only {T.total} pitches with these filters: read every number with care.</p>}
                </section>

                {T.total === 0 ? <div className="pd-empty">No pitches with these filters.</div> : (
                  <div className="pd-cards">
                    {laid.map(({ id, wide }) => {
                      const meta = PANELS.find(p => p.id === id)!
                      return (
                        <section key={id} className={`pd-card${wide ? ' pd-wide' : ''}`}>
                          <h2>{meta.title}</h2>
                          <p className="pd-q"><b style={{ color: C.ink }}>The question:</b> {meta.q}</p>
                          {id === 'map' && <MapPanel T={T} metric={metric} setMetric={setMetric} zone={zone} setZone={setZone} throws={throws} stand={stand} />}
                          {id === 'zone' && <ZonePanel T={T} zone={zone} name={zName} />}
                          {id === 'mix' && <MixPanel ps={raw.filter(p => bySide(p) && byCount(p) && inZone(p))} all={raw.filter(p => bySide(p) && byCount(p))} L={L} name={zName} />}
                          {id === 'count' && <SplitPanel rows={COUNT_STATES.map(c => ({ label: c.label, ps: raw.filter(p => byPitch(p) && bySide(p) && c.test(p)) }))} inZone={inZone} name={zName} first="Count" />}
                          {id === 'side' && <SplitPanel rows={([['L', 'Vs lefties'], ['R', 'Vs righties']] as const).map(([k, l]) => ({ label: l, ps: raw.filter(p => byPitch(p) && byCount(p) && p.stand === k) }))} inZone={inZone} name={zName} first="Hitters" />}
                          {id === 'league' && <LeaguePanel T={T} league={league} metric={metric} setMetric={setMetric} zone={zone} setZone={setZone} throws={throws} stand={stand} desc={filterNote} />}
                        </section>
                      )
                    })}
                    {visible.length === 0 && <div className="pd-empty pd-wide">Every panel is hidden. Turn some on under “Panels”.</div>}
                  </div>
                )}
              </>}
          </div>

          <div className="pd-side">
            <aside id="lz-rail" className={`pd-rail${sheet ? ' open' : ''}`} aria-label="Panel settings">
              <div className="pd-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h3 style={{ margin: 0 }}>Panels</h3><button className="pd-link" onClick={() => update(DEFAULTS)}>Reset</button></div>
                <p className="pd-tip" style={{ margin: '0 0 8px' }}>Tick to show, arrows to reorder. The filters stay on top.</p>
                <ul className="pd-plist">
                  {s.order.map((id, i) => {
                    const t = PANELS.find(p => p.id === id)!.title
                    return (
                      <li key={id}>
                        <label><input type="checkbox" checked={s.on[id]} onChange={e => update({ ...s, on: { ...s.on, [id]: e.target.checked } })} /> {t}</label>
                        <button className="pd-mv" aria-label={`Move ${t} up`} disabled={i === 0} onClick={() => move(id, -1)}>↑</button>
                        <button className="pd-mv" aria-label={`Move ${t} down`} disabled={i === s.order.length - 1} onClick={() => move(id, 1)}>↓</button>
                      </li>
                    )
                  })}
                </ul>
              </div>
              <div className="pd-card">
                <label className="pd-switch">Show tips <input type="checkbox" checked={s.tips} onChange={e => update({ ...s, tips: e.target.checked })} /></label>
                <h3 style={{ marginTop: 8 }}>How to use</h3>
                <ul className="pd-tip" style={{ paddingLeft: 16, margin: 0 }}>
                  <li>Choose a number above the map, then tap a zone: every panel follows that zone.</li>
                  <li>Nine boxes are the strike zone; the eight around them are outside it.</li>
                  <li>Every number shows its sample. Grey means too few to read.</li>
                </ul>
              </div>
            </aside>
            <div className="pd-more">
              <div className="pd-card">
                <h3>His pitches</h3>
                <p className="pd-tip" style={{ margin: 0 }}>Shape, release point and how each pitch is used through the season are on the Arsenal tab.</p>
                <Link className="pd-link" href={`${base}/arsenal`}>Open the Arsenal →</Link>
              </div>
            </div>
          </div>
        </div>
      </ChartTips>
      <button className="pd-sheetbtn" aria-controls="lz-rail" aria-expanded={sheet} onClick={() => setSheet(o => !o)}>{sheet ? 'Close panels' : 'Panels'}</button>
    </div>
  )
}

/* ------------------------------------------------------------------ the 17-zone map */
function MapPanel({ T, metric, setMetric, zone, setZone, throws, stand }: { T: ZoneTable; metric: Z17Metric; setMetric: (k: Z17Metric) => void; zone: Zone17 | null; setZone: (z: Zone17 | null) => void; throws: 'L' | 'R'; stand: Stand }) {
  const def = defOf(metric)
  const [group, setGroup] = useState<MetricGroup>(def.group)
  const overall = value(T.all, metric, T.total)
  const vals = ZONES17.map(z => value(T.by[z], metric, T.total))
  const max = Math.max(0, ...vals.filter((x, i) => x.v != null && !thin(metric, vals[i].n)).map(x => x.v!))
  // 5 x 5 layout, outer ring a little narrower than the strike-zone boxes.
  const CW = 78, RW = 62, GAP = 3
  const colX = [0, RW, RW + CW, RW + 2 * CW, RW + 3 * CW], colW = [RW, CW, CW, CW, RW]
  const W = RW * 2 + CW * 3, H = W
  const armLeft = throws === 'R'
  const sideWord = (left: boolean) => (stand === 'all' ? (left === armLeft ? 'Arm side' : 'Glove side') : (left === armLeft) === (stand === throws) ? 'Inside' : 'Away')
  return (
    <>
      <div className="pd-chips" role="group" aria-label="Metric group" style={{ marginBottom: 8 }}>
        {GROUPS.map(g => <button key={g.id} className="pd-chip" aria-pressed={group === g.id} onClick={() => { setGroup(g.id); setMetric(Z17_METRICS.find(m => m.group === g.id)!.key) }}>{g.label}</button>)}
      </div>
      <div className="pd-chips" role="group" aria-label="Metric" style={{ marginBottom: 12 }}>
        {Z17_METRICS.filter(m => m.group === group).map(m => <button key={m.key} className="pd-chip" aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}>{m.short}</button>)}
      </div>
      <div className="lz-map">
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: C.mute, maxWidth: W, margin: '0 auto 4px' }}><span>← {sideWord(true)}</span><span>{sideWord(false)} →</span></div>
          <svg viewBox={`-2 -2 ${W + 4} ${H + 4}`} width="100%" style={{ maxWidth: W + 4, display: 'block', margin: '0 auto' }} role="img" aria-label={`${def.label} in 17 zones, catcher's view`}>
            {ZONES17.map((z, i) => {
              const g = LAYOUT[z], x = colX[g.c], y = colX[g.r], w = colW.slice(g.c, g.c + g.w).reduce((a, b) => a + b, 0), h = colW.slice(g.r, g.r + g.h).reduce((a, b) => a + b, 0)
              const { v, n } = vals[i], t = tone(metric, v, n, overall.v, max), on = zone === z
              const tip = `${zoneName(z, throws, stand === 'all' ? null : stand)}\n${def.short}: ${fmt(metric, v)} (${Math.round(n)} ${def.den})${t.thin ? ` · fewer than ${def.min}: too few to read` : ''}\nHis overall: ${fmt(metric, overall.v)}`
              return (
                <g key={z} data-tip={tip} onClick={() => setZone(on ? null : z)} style={{ cursor: 'pointer' }} role="button" aria-pressed={on} aria-label={`${zoneName(z, throws, null)}: ${fmt(metric, v)}`}>
                  <rect x={x + GAP / 2} y={y + GAP / 2} width={w - GAP} height={h - GAP} rx={4} fill={t.bg} stroke={on ? C.ink : 'none'} strokeWidth={on ? 2.5 : 0} />
                  {!t.thin && <text x={x + w / 2} y={y + h / 2 - 1} textAnchor="middle" fontSize={17} fontWeight={800} fill={t.ink} style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(metric, v)}</text>}
                  <text x={x + w / 2} y={t.thin ? y + h / 2 + 4 : y + h / 2 + 15} textAnchor="middle" fontSize={11} fill={t.ink} fillOpacity={0.75} style={{ fontVariantNumeric: 'tabular-nums' }}>{Math.round(n)}</text>
                </g>
              )
            })}
            <rect x={RW} y={RW} width={CW * 3} height={CW * 3} fill="none" stroke={C.ink} strokeWidth={2} rx={3} pointerEvents="none" />
          </svg>
        </div>
        <div className="lz-key">
          {metric === 'share'
            ? <div className="lz-big">{T.total.toLocaleString()}<span>pitches with these filters; each zone shows its share</span></div>
            : <div className="lz-big">{fmt(metric, overall.v)}<span>{def.short} overall · {Math.round(overall.n).toLocaleString()} {def.den}</span></div>}
          <p style={{ margin: '8px 0' }}>{def.what}</p>
          {def.dir === 'none'
            ? <p className="pd-tip" style={{ margin: 0 }}><i className="lz-sw" style={{ background: `color-mix(in srgb, ${C.orange} 70%, ${C.card})` }} />Darker = a higher number.</p>
            : <p className="pd-tip" style={{ margin: 0 }}><i className="lz-sw" style={{ background: `color-mix(in srgb, ${C.orange} 60%, ${C.card})` }} />Better for him than his overall · <i className="lz-sw" style={{ background: `color-mix(in srgb, ${C.blue} 60%, ${C.card})` }} />worse for him.</p>}
          <p className="pd-tip" style={{ margin: '4px 0 0' }}><i className="lz-sw" style={{ background: C.sand }} />Too few to read (sample shown). Small number in each zone: its sample ({def.den}).</p>
          <p className="pd-tip" style={{ margin: '4px 0 0' }}>Bold box = the strike zone, catcher’s view. Tap a zone and every panel below follows it.</p>
        </div>
      </div>
      <p className="pd-src">Baseball Savant pitch-by-pitch data: plate_x and plate_z place each pitch; description, events, woba_value, estimated_woba_using_speedangle, launch_speed, launch_angle, launch_speed_angle and bb_type give the numbers. Strike zone drawn at 1.5–3.5 ft, the plate plus a ball’s width each side.</p>
    </>
  )
}

/* ------------------------------------------------------------------ the zone's scorecard */
function ZonePanel({ T, zone, name }: { T: ZoneTable; zone: Zone17 | null; name: string }) {
  const a = zone ? T.by[zone] : T.all
  return (
    <>
      <p className="pd-tip" style={{ marginTop: 0 }}><b style={{ color: C.ink }}>{name}</b>{zone ? `: ${a.n} pitches, ${pct(T.total ? a.n / T.total : null, 1)} of them.` : '. Tap a zone on the map to see one zone.'}</p>
      {GROUPS.map(g => (
        <div key={g.id}>
          <div className="lz-grp">{g.label}</div>
          {Z17_METRICS.filter(m => m.group === g.id).map(m => {
            const z = value(a, m.key, T.total), o = value(T.all, m.key, T.total), th = thin(m.key, z.n)
            const diff = z.v != null && o.v != null && zone && m.dir !== 'none' && !th ? (m.dir === 'pitcher' ? z.v - o.v : o.v - z.v) : null
            return (
              <div key={m.key} className={`lz-row${th ? ' thin' : ''}`} data-tip={`${m.label}\n${m.what}`}>
                <span className="nm">{m.label}<span className="n">{Math.round(z.n)} {m.den}{th ? ' · too few to read' : ''}</span></span>
                <MetricBar k={m.key} v={th ? null : z.v} ref0={zone ? o.v : null} color={diff == null || Math.abs(diff) < m.spread * 0.1 ? C.stone : diff > 0 ? C.orange : C.blue} />
                <span className="v" style={{ color: diff == null || Math.abs(diff) < m.spread * 0.1 ? C.ink : diff > 0 ? C.orangeText : C.blueText }}>{fmt(m.key, z.v)}</span>
                <span className="o">{zone ? `overall ${fmt(m.key, o.v)}` : ''}</span>
              </div>
            )
          })}
        </div>
      ))}
      <p className="pd-tip">Bar = this zone; the dark tick = his overall. Orange = better for him than his overall, blue = worse. Share, swing% and launch angle are not better or worse, so they stay grey.</p>
    </>
  )
}

/* ------------------------------------------------------------------ which pitches go there */
function MixPanel({ ps, all, L, name }: { ps: RawPitch[]; all: RawPitch[]; L: LogSummary; name: string }) {
  const rows = L.types.map(t => {
    const mine = ps.filter(p => p.pitchType === t.code), every = all.filter(p => p.pitchType === t.code)
    const T = zoneTable(mine)
    return { t, n: T.all.n, share: ps.length ? T.all.n / ps.length : null, here: every.length ? T.all.n / every.length : null, a: T.all }
  }).filter(r => r.n > 0)
  if (!rows.length) return <div className="pd-empty">No pitches here.</div>
  const ref = zoneTable(ps).all
  return (
    <>
      <p className="pd-tip" style={{ marginTop: 0 }}><b style={{ color: C.ink }}>{name}</b>: {ps.length} pitches.</p>
      <Table head={['Pitch', 'Thrown', '% of zone', '% of pitch', 'Whiff%', 'CSW%', 'xwOBA', 'Hard-hit%']}
        rows={rows.map(r => ({
          thin: r.n < 15,
          cells: [<span key="p" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i className="lz-dot" style={{ background: pitchColor(r.t.code) }} />{r.t.name}</span>,
            String(r.n), <ShareBar key="s" v={r.share} color={pitchColor(r.t.code)} />, <ShareBar key="h" v={r.here} color={pitchColor(r.t.code)} />,
            cell(r.a, 'whiff', ref), cell(r.a, 'csw', ref), cell(r.a, 'xwoba', ref), cell(r.a, 'hard', ref)],
        }))} />
      <p className="pd-tip">% of zone: his pitches in this zone that were this pitch. % of pitch: how much of that pitch he puts here. Shaded cells against all his pitches in this zone: orange = better for him, blue = worse. Grey text: too few to read.</p>
    </>
  )
}
/** A table number, shaded like the map against a reference (orange = better for him, blue = worse); grey text when too few to read. */
function cell(a: Agg17, k: Z17Metric, ref: Agg17): React.ReactNode {
  const { v, n } = value(a, k, a.n), d = defOf(k), th = thin(k, n)
  const o = value(ref, k, ref.n).v
  const t = !th && v != null && d.dir !== 'none' ? tone(k, v, n, o, 0) : null
  return (
    <span className="lz-cell" title={`${Math.round(n)} ${d.den}${th ? ' · too few to read' : ''}`}
      style={th ? { color: C.faint } : t ? { background: t.bg, color: t.ink } : undefined}>{fmt(k, v)}</span>
  )
}
/** A share shown as a small bar plus its number. */
function ShareBar({ v, color }: { v: number | null; color: string }) {
  return (
    <span className="lz-sbar">
      <span className="tr"><span style={{ width: `${Math.max(0, Math.min(1, v ?? 0)) * 100}%`, background: color }} /></span>
      <span className="nv">{pct(v)}</span>
    </span>
  )
}
// Scales for the scorecard bars: a fixed range per unit, so the same number is the same length in every zone.
const BAR_RANGE: Record<string, [number, number]> = { pct: [0, 1], rate: [0, 0.8], mph: [60, 105], deg: [-30, 45] }
/** Zone value as a bar with a tick at his overall. */
function MetricBar({ k, v, ref0, color }: { k: Z17Metric; v: number | null; ref0: number | null; color: string }) {
  const [lo, hi] = BAR_RANGE[defOf(k).unit]
  const at = (x: number) => `${Math.max(0, Math.min(1, (x - lo) / (hi - lo))) * 100}%`
  return (
    <span className="lz-mbar" aria-hidden>
      {v != null && <span className="f" style={{ width: at(v), background: color }} />}
      {ref0 != null && <span className="t" style={{ left: at(ref0) }} />}
    </span>
  )
}

/* ------------------------------------------------------------------ by count / by hitter side */
function SplitPanel({ rows, inZone, name, first }: { rows: { label: string; ps: RawPitch[] }[]; inZone: (p: RawPitch) => boolean; name: string; first: string }) {
  const out = rows.map(r => {
    const here = r.ps.filter(inZone), T = zoneTable(here)
    return { label: r.label, of: r.ps.length, n: here.length, a: T.all }
  })
  const ref = zoneTable(rows.flatMap(r => r.ps).filter(inZone)).all
  return (
    <>
      <p className="pd-tip" style={{ marginTop: 0 }}><b style={{ color: C.ink }}>{name}</b></p>
      <Table head={[first, 'Pitches', 'Go there', 'Swing%', 'Whiff%', 'CSW%', 'xwOBA']}
        rows={out.map(r => ({ thin: r.n < 15, cells: [r.label, String(r.of), <ShareBar key="g" v={r.of ? r.n / r.of : null} color={C.orange} />, cell(r.a, 'swing', ref), cell(r.a, 'whiff', ref), cell(r.a, 'csw', ref), cell(r.a, 'xwoba', ref)] }))} />
      <p className="pd-tip">Go there: the share of his pitches in that {first === 'Count' ? 'count' : 'matchup'} that crossed {name === 'Every zone' ? 'any zone' : 'this zone'}, then how hitters did with them. Shaded cells against every row together: orange = better for him, blue = worse. The pitch filter above still applies.</p>
    </>
  )
}

/* ------------------------------------------------------------------ against the league */
/** Him minus the league, written in the metric's own unit (percentage points for rates shown as %). */
export function gapText(k: Z17Metric, d: number | null): string {
  if (d == null) return '–'
  const u = defOf(k).unit, sg = d > 0 ? '+' : d < 0 ? '−' : '±', a = Math.abs(d)
  if (u === 'pct') return `${sg}${Math.round(a * 100)} pts`
  if (u === 'rate') return `${sg}${a.toFixed(3).replace(/^0/, '')}`
  if (u === 'mph') return `${sg}${a.toFixed(1)}`
  return `${sg}${Math.round(a)}°`
}
// How big a gap must be before it is shaded, per metric (share uses 2 points; the rest a tenth of the metric's colour spread).
export const gapFloor = (k: Z17Metric) => (k === 'share' ? 0.02 : defOf(k).spread * 0.1)

function LeaguePanel({ T, league, metric, setMetric, zone, setZone, throws, stand, desc }: {
  T: ZoneTable; league: LeagueZones | 'none' | null; metric: Z17Metric; setMetric: (k: Z17Metric) => void
  zone: Zone17 | null; setZone: (z: Zone17 | null) => void; throws: 'L' | 'R'; stand: Stand; desc: string
}) {
  if (league === null) return <div className="pd-empty">Loading the league…</div>
  if (league === 'none') return (
    <div className="pd-empty" style={{ textAlign: 'left' }}>
      <b style={{ color: C.ink }}>No league numbers for this view yet.</b> The league table (every MLB pitch in the 17 zones) has not been
      loaded for this season, or no {throws === 'R' ? 'right' : 'left'}-handed pitcher threw this pitch with these filters. It stays empty
      rather than showing numbers we don’t have.
    </div>
  )
  const def = defOf(metric)
  const Lall = Object.values(league.by).reduce<Agg17>((acc, a) => { (Object.keys(a) as (keyof Agg17)[]).forEach(k => { acc[k] = (acc[k] ?? 0) + a[k] }); return acc }, {} as Agg17)
  const him = (z: Zone17 | null) => value(z ? T.by[z] : T.all, metric, T.total)
  const lg = (z: Zone17 | null) => value(z ? league.by[z] : Lall, metric, league.pitches)
  const better = (k: Z17Metric, d: number) => (defOf(k).dir === 'hitter' ? -d : d)   // > 0 = better for him (share and 'none' metrics: just "more")
  const CW = 66, RW = 52, GAP = 3
  const colX = [0, RW, RW + CW, RW + 2 * CW, RW + 3 * CW], colW = [RW, CW, CW, CW, RW], W = RW * 2 + CW * 3
  const armLeft = throws === 'R'
  const sideWord = (left: boolean) => (stand === 'all' ? (left === armLeft ? 'Arm side' : 'Glove side') : (left === armLeft) === (stand === throws) ? 'Inside' : 'Away')
  const hand = throws === 'R' ? 'right-handed' : 'left-handed'
  const mixc = (c: string, op: number) => `color-mix(in srgb, ${c} ${Math.round(op * 100)}%, ${C.card})`
  const zName = zone ? zoneName(zone, throws, stand === 'all' ? null : stand) : 'Every zone'
  return (
    <>
      <p className="pd-tip" style={{ marginTop: 0 }}>
        Him (<b style={{ color: C.ink }}>{desc}</b>) against every MLB {hand} pitcher with the same filters: {league.pitches.toLocaleString()} league
        pitches{league.lastDay ? `, through ${new Date(league.lastDay + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}.
      </p>
      <label className="lz-sel">Number
        <select value={metric} onChange={e => setMetric(e.target.value as Z17Metric)}>
          {GROUPS.map(g => <optgroup key={g.id} label={g.label}>{Z17_METRICS.filter(m => m.group === g.id).map(m => <option key={m.key} value={m.key}>{m.label}</option>)}</optgroup>)}
        </select>
      </label>
      <div className="lz-map" style={{ marginTop: 12 }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: C.mute, maxWidth: W, margin: '0 auto 4px' }}><span>← {sideWord(true)}</span><span>{sideWord(false)} →</span></div>
          <svg viewBox={`-2 -2 ${W + 4} ${W + 4}`} width="100%" style={{ maxWidth: W + 4, display: 'block', margin: '0 auto' }} role="img" aria-label={`${def.label}: him minus the league in 17 zones`}>
            {ZONES17.map(z => {
              const g = LAYOUT[z], x = colX[g.c], y = colX[g.r], w = colW.slice(g.c, g.c + g.w).reduce((a, b) => a + b, 0), h = colW.slice(g.r, g.r + g.h).reduce((a, b) => a + b, 0)
              const m = him(z), l = lg(z), th = thin(metric, m.n) || m.v == null || l.v == null
              const d = th ? null : m.v! - l.v!
              const big = d != null && Math.abs(d) >= gapFloor(metric)
              const shadeBy = metric === 'share' ? 0.1 : def.spread || 0.1
              const op = d == null || !big ? 0 : 0.12 + 0.68 * Math.min(1, Math.abs(d) / shadeBy)
              const col = def.dir === 'none' ? C.orange : better(metric, d ?? 0) > 0 ? C.orange : C.blue
              const fill = d == null ? C.sand : big ? mixc(col, op) : C.card
              const ink = op > 0.6 ? C.card : d == null ? C.faint : C.ink
              const on = zone === z
              const tip = `${zoneName(z, throws, stand === 'all' ? null : stand)}\n${def.short}: him ${fmt(metric, m.v)} (${Math.round(m.n)} ${def.den}) · league ${fmt(metric, l.v)}\nGap: ${gapText(metric, d)}${th ? ' · too few of his to read' : ''}`
              return (
                <g key={z} data-tip={tip} onClick={() => setZone(on ? null : z)} style={{ cursor: 'pointer' }} role="button" aria-pressed={on} aria-label={`${zoneName(z, throws, null)}: gap ${gapText(metric, d)}`}>
                  <rect x={x + GAP / 2} y={y + GAP / 2} width={w - GAP} height={h - GAP} rx={4} fill={fill} stroke={on ? C.ink : C.line} strokeWidth={on ? 2.5 : 1} />
                  <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" fontSize={d == null ? 11 : 13} fontWeight={d == null ? 500 : 800} fill={ink} style={{ fontVariantNumeric: 'tabular-nums' }}>{d == null ? Math.round(m.n) : gapText(metric, d)}</text>
                </g>
              )
            })}
            <rect x={RW} y={RW} width={CW * 3} height={CW * 3} fill="none" stroke={C.ink} strokeWidth={2} rx={3} pointerEvents="none" />
          </svg>
        </div>
        <div className="lz-key">
          <p style={{ marginTop: 0 }}>Each zone shows <b style={{ color: C.ink }}>him minus the league</b> on {def.label.toLowerCase()}.</p>
          {def.dir === 'none'
            ? <p className="pd-tip" style={{ margin: 0 }}><i className="lz-sw" style={{ background: mixc(C.orange, 0.6) }} />Darker = a bigger gap (more or less than the league; neither is better).</p>
            : <p className="pd-tip" style={{ margin: 0 }}><i className="lz-sw" style={{ background: mixc(C.orange, 0.6) }} />Better for him than the league · <i className="lz-sw" style={{ background: mixc(C.blue, 0.6) }} />worse for him.</p>}
          <p className="pd-tip" style={{ margin: '4px 0 0' }}><i className="lz-sw" style={{ background: C.card }} />White = within {gapText(metric, gapFloor(metric)).slice(1)} of the league · <i className="lz-sw" style={{ background: C.sand }} />too few of his pitches to read (his sample shown).</p>
        </div>
      </div>

      <div className="lz-grp" style={{ marginTop: 8 }}>{zName}: every number, him against the league</div>
      <div className="lz-dkey"><span><i className="lz-dot" style={{ background: C.ink }} /> Him</span><span><i className="lz-dot lz-ring" /> League</span></div>
      {GROUPS.map(g => (
        <div key={g.id}>
          <div className="lz-grp">{g.label}</div>
          {Z17_METRICS.filter(m => m.group === g.id).map(m => {
            const a = value(zone ? T.by[zone] : T.all, m.key, T.total), b = value(zone ? league.by[zone] : Lall, m.key, league.pitches)
            const th = thin(m.key, a.n) || a.v == null
            const d = th || b.v == null ? null : a.v! - b.v
            const good = d != null && Math.abs(d) >= gapFloor(m.key) && m.dir !== 'none' ? better(m.key, d) > 0 : null
            return (
              <div key={m.key} className={`lz-lrow${th ? ' thin' : ''}`} data-tip={`${m.label}\nHim ${fmt(m.key, a.v)} (${Math.round(a.n)} ${m.den}) · league ${fmt(m.key, b.v)} (${Math.round(b.n).toLocaleString()} ${m.den})`}>
                <span className="nm">{m.label}<span className="n">{Math.round(a.n)} {m.den}{th ? ' · too few to read' : ''}</span></span>
                <Dumbbell k={m.key} him={th ? null : a.v} base={b.v} good={good} />
                <span className="v">{fmt(m.key, a.v)}<span className="o">lg {fmt(m.key, b.v)}</span></span>
                <span className="g" style={{ color: good == null ? C.mute : good ? C.orangeText : C.blueText }}>{gapText(m.key, d)}</span>
              </div>
            )
          })}
        </div>
      ))}
      <p className="pd-tip">The line joins him and the league: orange when the gap is in his favour, blue when it isn’t, grey when the number is neither better nor worse. League rows are every MLB pitch of the season from Baseball Savant, counted into the same 17 zones with the same rules.</p>
    </>
  )
}
export function Dumbbell({ k, him, base, good }: { k: Z17Metric; him: number | null; base: number | null; good: boolean | null }) {
  const [lo, hi] = BAR_RANGE[defOf(k).unit]
  const at = (x: number) => Math.max(0, Math.min(1, (x - lo) / (hi - lo))) * 100
  const col = good == null ? C.stone : good ? C.orange : C.blue
  return (
    <span className="lz-db" aria-hidden>
      {him != null && base != null && <span className="ln" style={{ left: `${Math.min(at(him), at(base))}%`, width: `${Math.abs(at(him) - at(base))}%`, background: col }} />}
      {base != null && <span className="lgd" style={{ left: `${at(base)}%` }} />}
      {him != null && <span className="me" style={{ left: `${at(him)}%` }} />}
    </span>
  )
}

function Table({ head, rows }: { head: string[]; rows: { thin: boolean; cells: React.ReactNode[] }[] }) {
  return (
    <div className="lz-tbl-wrap">
      <table className="lz-tbl">
        <thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className={r.thin ? 'thin' : undefined}>{r.cells.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

export const LZ_CSS = `
  .lz-pick{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding-bottom:4px;margin-bottom:12px}
  .lz-pick::-webkit-scrollbar{display:none}
  .lz-pbtn{all:unset;box-sizing:border-box;cursor:pointer;scroll-snap-align:start;flex-shrink:0;display:flex;align-items:center;gap:8px;min-height:48px;padding:4px 12px 4px 8px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card}}
  .lz-pbtn:hover{background:${C.soft}} .lz-pbtn:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  .lz-pbtn[aria-selected="true"]{border-color:${C.orange};background:${C.orangeTint}}
  .lz-pbtn.thin .nm{color:${C.faint}}
  .lz-pbtn .nm{display:flex;flex-direction:column;font-size:13px;font-weight:800;color:${C.ink};white-space:nowrap}
  .lz-pbtn .u{font-size:11px;font-weight:500;color:${C.mute}}
  .lz-all{width:22px;height:22px;border-radius:11px;box-sizing:border-box;border:3px solid ${C.stone};background:${C.card}}
  .lz-filters{display:flex;flex-direction:column;gap:8px;margin-bottom:8px}
  .lz-filters .pd-chips{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
  .lz-map{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
  @media (min-width:760px){.lz-map{grid-template-columns:minmax(0,440px) minmax(0,1fr)}}
  .lz-map svg g:focus-visible rect{outline:none}
  .lz-key{font-size:13px;color:${C.body};line-height:1.5}
  .lz-big{font-size:28px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums;display:flex;flex-direction:column}
  .lz-big span{font-size:12px;font-weight:600;color:${C.mute}}
  .lz-sw{display:inline-block;width:12px;height:12px;border-radius:3px;border:1px solid ${C.line};vertical-align:-1px;margin-right:4px}
  .lz-dot{display:inline-block;width:10px;height:10px;border-radius:5px}
  .lz-grp{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute};padding:12px 0 4px}
  .lz-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(64px,140px) 56px 84px;gap:8px;align-items:center;padding:8px 0;border-top:1px solid ${C.line};font-size:12px;color:${C.body}}
  .lz-row.thin{opacity:.5}
  .lz-row .nm{display:flex;flex-direction:column;font-weight:700;color:${C.ink}} .lz-row .n{font-size:10px;font-weight:500;color:${C.faint}}
  .lz-row .v{text-align:right;font-size:14px;font-weight:800;font-variant-numeric:tabular-nums}
  .lz-row .o{text-align:right;font-size:11px;color:${C.mute};font-variant-numeric:tabular-nums}
  .lz-mbar{position:relative;height:8px;border-radius:4px;background:${C.sand}}
  .lz-mbar .f{position:absolute;left:0;top:0;bottom:0;border-radius:4px}
  .lz-mbar .t{position:absolute;top:-3px;bottom:-3px;width:2px;margin-left:-1px;background:${C.ink};border-radius:1px}
  .lz-sbar{display:inline-flex;align-items:center;gap:6px;justify-content:flex-end}
  .lz-sbar .tr{display:inline-block;width:40px;height:8px;border-radius:4px;background:${C.sand};overflow:hidden}
  .lz-sbar .tr span{display:block;height:100%;border-radius:4px}
  .lz-sbar .nv{min-width:32px;text-align:right}
  .lz-cell{display:inline-block;min-width:44px;padding:4px 6px;border-radius:4px;text-align:right;box-sizing:border-box}
  .lz-sel{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:700;color:${C.mute}}
  .lz-sel select{min-height:44px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};color:${C.ink};font:inherit;font-weight:700;font-size:13px}
  .lz-dkey{display:flex;gap:16px;font-size:11px;font-weight:700;color:${C.mute};margin:4px 0}
  .lz-dkey span{display:inline-flex;align-items:center;gap:6px}
  .lz-ring{background:${C.card}!important;border:2px solid ${C.ink};box-sizing:border-box}
  .lz-lrow{display:grid;grid-template-columns:minmax(0,1fr) minmax(72px,180px) 64px 64px;gap:8px;align-items:center;padding:8px 0;border-top:1px solid ${C.line};font-size:12px}
  .lz-lrow.thin{opacity:.5}
  .lz-lrow .nm{display:flex;flex-direction:column;font-weight:700;color:${C.ink}} .lz-lrow .n{font-size:10px;font-weight:500;color:${C.faint}}
  .lz-lrow .v{display:flex;flex-direction:column;text-align:right;font-size:14px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums}
  .lz-lrow .v .o{font-size:10px;font-weight:500;color:${C.mute}}
  .lz-lrow .g{text-align:right;font-size:12px;font-weight:800;font-variant-numeric:tabular-nums}
  .lz-db{position:relative;height:16px}
  .lz-db::before{content:"";position:absolute;left:0;right:0;top:7px;height:2px;border-radius:1px;background:${C.sand}}
  .lz-db .ln{position:absolute;top:6px;height:4px;border-radius:2px}
  .lz-db .me,.lz-db .lgd{position:absolute;top:3px;width:10px;height:10px;margin-left:-5px;border-radius:5px;box-sizing:border-box}
  .lz-db .me{background:${C.ink};border:2px solid ${C.card}}
  .lz-db .lgd{background:${C.card};border:2px solid ${C.ink}}
  @media (max-width:520px){.lz-lrow{grid-template-columns:minmax(0,1fr) 72px 56px 52px}}
  .lz-tbl-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
  .lz-tbl{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;color:${C.body}}
  .lz-tbl th{font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:${C.mute};text-align:right;padding:8px;background:${C.sand};white-space:nowrap}
  .lz-tbl td{text-align:right;padding:4px 8px;border-top:1px solid ${C.line};white-space:nowrap}
  .lz-tbl th:first-child,.lz-tbl td:first-child{text-align:left;position:sticky;left:0;background:${C.card};font-weight:700;color:${C.ink}}
  .lz-tbl th:first-child{background:${C.sand}}
  .lz-tbl tr.thin td{color:${C.faint}}
`
