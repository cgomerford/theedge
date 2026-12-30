'use client'

// src/components/lab-profile/PitchesView.tsx
//
// Profile tab 3. Pitcher: "Pitches". Hitter: "Contact & swing". Choose a pitch (or all of them) and every panel below is about that pitch:
// results beside the league, by count, by side, by situation, by location and by month.

import { useState } from 'react'
import { C } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { MONTH, RATE, shortDate, STAT, type Role, type StatKey } from '@/lib/lab-profile/stats'
import type { PitchData, PitchesPayload, PitchResult } from '@/lib/lab-profile/data'   // types only
import dynamic from 'next/dynamic'
import BatterArsenal from '@/components/batting-lab/BatterArsenal'
import BatSpeedPanel from '@/components/batting-lab/BatSpeedPanel'
import { ColourKey, Definitions, ProfileStyles, Rate, SplitTable, ZoneMaps } from './parts'

// Loaded when a view that needs them opens, so the first view stays light.
const wait = () => <div className="lp-empty">Loading…</div>
const ShapeView = dynamic(() => import('./OldPanels').then(m => m.ShapeView), { loading: wait })
const WhenView = dynamic(() => import('./OldPanels').then(m => m.WhenView), { loading: wait })
const HeatView = dynamic(() => import('./OldPanels').then(m => m.HeatView), { loading: wait })
const TrackingCard = dynamic(() => import('./OldPanels').then(m => m.TrackingCard), { loading: wait })

type View = 'results' | 'shape' | 'where' | 'when' | 'faced' | 'swing'
const VIEWS: Record<Role, [View, string][]> = {
  pitching: [['results', 'Results'], ['shape', 'Movement and release'], ['where', 'Location'], ['when', 'When he throws it']],
  hitting: [['results', 'Results'], ['where', 'Location'], ['faced', 'Pitches he faces'], ['swing', 'Bat speed']],
}
const TILES: StatKey[] = ['woba', 'xwoba', 'avg', 'slg', 'whiff', 'chase', 'hard', 'brl', 'gb']

export default function PitchesView({ data, playerId, isPro }: { data: PitchesPayload; playerId: number; isPro: boolean }) {
  const { role, pitches } = data
  const [code, setCode] = useState('ALL')
  const [view, setView] = useState<View>('results')
  const p = pitches.find(x => x.code === code) ?? pitches[0]
  const all = pitches[0], types = pitches.slice(1)
  const what = p.code === 'ALL' ? 'All pitches' : p.label
  const split = (title: string, sub: string, first: string, rows: PitchData['sides']) => (
    <section className="lp-card"><h2>{title}</h2><p className="lp-sub">{sub}</p><SplitTable rows={rows} base={p.a} baseLabel={what} role={role} first={first} cols={['xwoba', 'whiff', 'chase', 'hard']} /></section>
  )
  const side = split(role === 'pitching' ? 'By hitter’s side' : 'By pitcher’s hand', what, 'Side', p.sides)
  const sel = p.code === 'ALL' ? null : p.code
  const pick = (c: string) => setCode(x => (x === c || !pitches.some(t => t.code === c) ? 'ALL' : c))
  return (
    <div className="lp">
      <ProfileStyles />
      <div className="lp-chips" role="group" aria-label="What to look at">{VIEWS[role].map(([k, l]) => <button key={k} type="button" className="lp-chip" aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}</div>
      {view !== 'faced' && view !== 'swing' && (
      <div className="lp-chips" role="group" aria-label="Pitch to look at" style={{ position: 'sticky', top: 0, zIndex: 5, background: C.cream, padding: '8px 2px' }}>
        {pitches.map(t => <button key={t.code} type="button" className="lp-chip" aria-pressed={t.code === p.code} onClick={() => setCode(t.code)}>{t.code !== 'ALL' && <i style={{ background: pitchColor(t.code) }} />}{t.label}</button>)}
      </div>
      )}

      {view === 'results' && <>
      {data.contact && (
        <div className="lp-two">
          <section className="lp-card"><h2>How he hits it</h2><p className="lp-sub">Balls in play by type</p><SplitTable contact rows={data.contact.types} role={role} first="Type" cols={['avg', 'slg', 'woba', 'xwoba', 'hard']} /></section>
          <section className="lp-card"><h2>Where he hits it</h2><p className="lp-sub">Balls in play by direction, the field split in three</p><SplitTable contact rows={data.contact.directions} role={role} first="Direction" cols={['avg', 'slg', 'woba', 'xwoba', 'hard']} /></section>
        </div>
      )}
      <section className="lp-card">
        <h2>{role === 'pitching' ? 'Every pitch he throws' : 'Every pitch he sees'}</h2>
        <p className="lp-sub">{data.season} season through {shortDate(data.through)}. Colours compare each pitch with his own average on all pitches.</p>
        <SplitTable rows={types.map(t => ({ key: t.code, label: t.label, a: t.a }))} base={all.a} baseLabel="All pitches" role={role} first="Pitch" dot={pitchColor} cols={['woba', 'xwoba', 'avg', 'slg', 'k', 'whiff', 'chase', 'hard']} />
        <ColourKey than="his average" />
        <Definitions keys={TILES} />
      </section>

      {data.shape && data.shape.results.length > 0 && <Expected rows={data.shape.results} sel={sel} />}
      <section className="lp-card">
        <h2>{what}</h2>
        <p className="lp-sub">{p.a.n.toLocaleString('en-US')} pitches{p.code !== 'ALL' ? `, ${(p.share * 100).toFixed(0)}% of the total` : ''}, {p.a.pa} plate appearances ended</p>
        <div className="lp-facts">
          {p.code !== 'ALL' && <Fact l="Speed" v={p.a.vn ? `${(p.a.v / p.a.vn).toFixed(1)} mph` : '–'} />}
          {role === 'pitching' && p.code !== 'ALL' && <>
            <Fact l="Movement up or down" v={p.ivb == null ? '–' : `${Math.abs(p.ivb).toFixed(1)} in ${p.ivb >= 0 ? 'up' : 'down'}`} /><Fact l={p.hb != null && p.hb < 0 ? 'Toward glove side' : 'Toward arm side'} v={p.hb == null ? '–' : `${Math.abs(p.hb).toFixed(1)} in`} /><Fact l="Spin" v={p.spin == null ? '–' : `${Math.round(p.spin)} rpm`} /></>}
          {TILES.map(k => {
            const lg = k === 'xwoba' ? p.league?.xwoba : k === 'hard' ? p.league?.hard : k === 'brl' ? p.league?.brl : null
            return <div key={k} className="lp-fact"><div className="l">{STAT[k].label}</div><div className="v"><Rate a={p.a} k={k} role={role} /></div>{lg != null && <div className="l">MLB {STAT[k].fmt(lg)}</div>}</div>
          })}
        </div>
        <p className="lp-src">MLB = every {p.code === 'ALL' ? 'pitch' : p.label.toLowerCase()} thrown in the {data.season} regular season.</p>
      </section>

      {/* Two columns that end together: the count table is the longest, so the short side table goes under it only when the situation tables fill the other column. */}
      <div className="lp-two">
        <div className="lp-col">{split('By count', what, 'Count', p.counts)}{p.runners && side}</div>
        <div className="lp-col">
          {p.runners ? split('With runners on', what, 'Runners', p.runners) : side}
          {p.tto && split('Each time through the order', what, 'Time', p.tto)}
          {p.innings && !p.tto && split('By inning', what, 'Innings', p.innings)}
          {!p.runners && <section className="lp-card"><h2>More situations</h2><p className="lp-sub">Runners on base{role === 'pitching' ? ', and each time through the order' : ', and early, middle and late innings'}. Included with Pro, or as today’s free look at one player.</p><a href="/pricing" className="lp-pick">See Pro</a></section>}
        </div>
      </div>

      <section className="lp-card"><h2>By month</h2><p className="lp-sub">{what}</p><SplitTable rows={p.months.map(m => ({ ...m, label: MONTH[Number(m.key)] }))} base={p.a} baseLabel="Season" role={role} first="Month" cols={p.code === 'ALL' ? ['xwoba', 'avg', 'slg', 'whiff', 'chase', 'hard'] : ['velo', 'xwoba', 'avg', 'slg', 'whiff', 'chase', 'hard']} /></section>
      {role === 'pitching' && <TrackingCard id={playerId} sel={sel} />}
      </>}
      {view === 'shape' && data.shape && <ShapeView id={playerId} season={data.season} shape={data.shape} sel={sel} onPick={pick} />}
      {view === 'when' && data.shape && <WhenView id={playerId} season={data.season} shape={data.shape} sel={sel} onPick={pick} isPro={isPro} />}
      {view === 'where' && <>
      <section className="lp-card"><h2>By location</h2><p className="lp-sub">{what}</p><ZoneMaps role={role} maps={[{ title: what, zones: p.zones, n: p.a.n }, ...p.sideZones.map(z => ({ title: z.label, zones: z.zones, n: z.n }))]} /></section>
      {role === 'pitching' && <HeatView id={playerId} season={data.season} sel={sel} name={p.code === 'ALL' ? 'all his pitches' : p.label} />}
      </>}
      {view === 'faced' && <BatterArsenal batterId={playerId} latest={data.season} />}
      {view === 'swing' && <BatSpeedPanel plain />}
      <p className="lp-src">Pitch-by-pitch data: Baseball Savant. xwOBA counts only the pitch that ended the plate appearance. {RATE.xwoba(all.a) != null ? `His xwOBA on all pitches is ${STAT.xwoba.fmt(RATE.xwoba(all.a)!)}.` : ''} wOBA here uses Statcast’s run weight for each event, so it can differ by a few points from the season figure on the Snapshot. In the split tables, colours compare a row with the same pitch across all situations. {roleNote(role)}</p>
    </div>
  )
}
/** What each pitch allowed beside what that contact usually brings. */
function Expected({ rows, sel }: { rows: PitchResult[]; sel: string | null }) {
  const f3 = (v: number | null) => (v == null ? '–' : STAT.xwoba.fmt(v)), pc = (v: number | null) => (v == null ? '–' : `${(v * 100).toFixed(1)}%`)
  return (
    <section className="lp-card">
      <h2>Actual and expected, pitch by pitch</h2>
      <p className="lp-sub">Expected = what contact this hard, at these angles, usually brings. Put-away% = two-strike pitches that ended in a strikeout. Runs per 100 = runs saved per 100 thrown.</p>
      <div className="lp-scroll"><table>
        <thead><tr>{['Pitch', 'PA', 'AVG', 'xBA', 'SLG', 'xSLG', 'wOBA', 'xwOBA', 'K%', 'Put-away%', 'Runs per 100'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => { const thin = r.pa < 20; return (
          <tr key={r.code} className={sel === r.code ? 'on' : ''}>
            <td><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: pitchColor(r.code), marginRight: 8 }} />{pitchLabel(r.code)}</td><td>{r.pa}</td>
            {[f3(r.ba), f3(r.xba), f3(r.slg), f3(r.xslg), f3(r.woba), f3(r.xwoba), pc(r.k), pc(r.putAway), r.rv100 == null ? '–' : `${r.rv100 > 0 ? '+' : r.rv100 < 0 ? '−' : ''}${Math.abs(r.rv100).toFixed(1)}`].map((v, i) => <td key={i}><span className={`lp-cell${thin ? ' thin' : ''}`}>{v}</span></td>)}
          </tr>) })}</tbody>
      </table></div>
      <p className="lp-src">Baseball Savant pitch arsenal leaderboard, stored nightly. Grey = under 20 plate appearances.</p>
    </section>
  )
}
const roleNote = (role: Role) => (role === 'pitching' ? 'Movement is measured against the same pitch thrown with no spin.' : 'Bat speed, swing path and spray charts are in the Swing and Spray tabs.')
function Fact({ l, v }: { l: string; v: string }) { return <div className="lp-fact"><div className="l">{l}</div><div className="v" style={{ fontSize: 16 }}>{v}</div></div> }
