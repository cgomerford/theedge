// src/components/pitch-shape/dash/ClassicMeasureTiles.tsx
//
// The Every pitch type and Levels views for the results measures (AVG, SLG, wOBA, xwOBA, runs saved), George 2026-12-11. The whiff versions are in ClassicTiles.tsx. Same results grids
// and sample gates as the dashboard map (levelGrid, sampleMeasure), so a tile can never disagree with the map. Colour: red = better for the pitcher, white = that pitch's league rate,
// blue = worse. Every pitch type colours each map on its own range; Levels shares the MLB range so a colour means the same number at every level. A spot under the measure's sample gate
// is blank, and a level or pitch that holds no results says so. Locked pitch types are never read.
import Link from 'next/link'
import { LockedCard } from '@/components/pitch-shape/parts'
import { getAvailablePitchTypes } from '@/lib/pitch-shape/data'
import { getCellsFor, seasonFor } from '@/lib/pitch-shape/cells-for'
import { coarseHeat } from '@/lib/pitch-shape/coarse-heat'
import { levelGrid } from '@/lib/pitch-shape/results'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { LEVELS, LEVEL_LABEL, type Level } from '@/lib/milb-shape/levels'
import { C } from '@/components/team/ui'
import MeasureHeat from './MeasureHeat'
import { MEASURE_INFO, centreOf, cntOf, fmtMeasure, sampleMeasure, type Measure, type Samples } from './mapData'

const n0 = (v: number) => v.toLocaleString('en-US')
const diff = (x: number, base: number) => `${x - base >= 0 ? '+' : '−'}${Math.abs(x - base).toFixed(1)} in`

function Key({ measure, shared, leagueText }: { measure: Measure; shared: boolean; leagueText?: string }) {
  const mi = MEASURE_INFO[measure]
  return (
    <div className="ct-bar">
      <div className="ct-own"><b>{mi.label.charAt(0).toUpperCase() + mi.label.slice(1)}</b>
        <div className="ct-own-bar" style={{ background: 'linear-gradient(90deg,#2166AC,#F7F7F7,#B2182B)' }} />
        <div className="ct-own-l"><span>← worse for the pitcher</span><span>better for the pitcher →</span></div>
        <small>{shared ? 'Every map is on the same scale, so a colour is the same number at every level.' : 'Each map has its own colour range, shown under it.'} White is the league rate{leagueText ? ` (${leagueText})` : ''}; blank is under {mi.gate}. A map marked “thin sample” uses a wider ±2 in window and a lower minimum, so read it as direction only.</small></div>
      <details className="psd-info"><summary aria-label="About these maps">i</summary><p>Each spot is {mi.label} among pitches within ±1 in of it, sampled every half inch, from the league’s pitch results. It is left blank under {mi.gate}, never guessed. Source: Baseball Savant pitch data.</p></details>
    </div>
  )
}

const range = (s: Samples) => `${fmtMeasure(s.measure, s.leagueVal == null ? null : s.leagueVal + s.scale.dir * -s.scale.half)} to ${fmtMeasure(s.measure, s.leagueVal == null ? null : s.leagueVal + s.scale.dir * s.scale.half)}`

export async function AllTypesMeasureTiles({ types, locked, hand, level, season, handText, typeHref, measure }: {
  types: string[]; locked: (t: string) => boolean; hand: 'R' | 'L'; level: Level; season: number; handText: string; typeHref: string; measure: Measure
}) {
  const mi = MEASURE_INFO[measure]
  const minis = await Promise.all(types.map(async t => {
    if (locked(t)) return { t, locked: true as const, s: null, tot: 0 }
    const hit = await levelGrid(t, hand, level, season)
    if (!hit) return { t, locked: false as const, s: null, tot: 0 }
    const s = sampleMeasure(hit.grid, hit.league, measure, centreOf(hit.grid))
    return { t, locked: false as const, s, tot: s.cnt.reduce((a, b) => Math.max(a, b), 0) }
  }))
  return (
    <section className="psd-card">
      <Key measure={measure} shared={false} />
      <div className="psd-tiles">
        {minis.map(m => (
          <div key={m.t} className="psd-ctile">
            <div className="psd-ctile-h"><b>{PITCH_NAMES[m.t] ?? m.t}</b>{m.s ? <span className="ct-val">{fmtMeasure(measure, m.s.leagueVal)}</span> : null}</div>
            {m.locked ? <LockedCard title="Pro pitch type" />
              : m.s && m.s.val.some(v => v != null) ? <>
                <MeasureHeat n={m.s.n} x0={m.s.x0} y0={m.s.y0} half={m.s.half} val={m.s.val} scale={m.s.scale} label={`${PITCH_NAMES[m.t] ?? m.t} league map at ${LEVEL_LABEL[level]}, coloured by ${mi.label}`} />
                <div className="ct-foot"><span>{m.s.thin ? <em className="ct-thin">Thin sample · </em> : null}League rate · colours {range(m.s)}</span><Link href={typeHref.replace('__T__', m.t)}>Open</Link></div>
              </> : <p className="psd-note">No {mi.label} for {handText} {PITCH_NAMES[m.t] ?? m.t} at {LEVEL_LABEL[level]}: results are not stored for it, or every spot is under {mi.gate}. Nothing is estimated in its place.</p>}
          </div>
        ))}
      </div>
    </section>
  )
}

export async function LevelMeasureTiles({ type, hand, handText, name, isLocked, measure }: { type: string; hand: 'R' | 'L'; handText: string; name: string; isLocked: boolean; measure: Measure }) {
  if (isLocked) return <section className="psd-card"><LockedCard title={`${name} across levels`} /></section>
  const mi = MEASURE_INFO[measure]
  const mlbSeason = await seasonFor('mlb')
  const mlb = await levelGrid(type, hand, 'mlb', mlbSeason)
  if (!mlb) return <section className="psd-card"><p className="psd-note">No MLB results for {handText} {name}s yet. Nothing is estimated in its place.</p></section>
  const centre = centreOf(mlb.grid)
  const base = sampleMeasure(mlb.grid, mlb.league, measure, centre)
  const tiles = await Promise.all(LEVELS.map(async l => {
    const season = await seasonFor(l)
    if (l !== 'mlb' && !(await getAvailablePitchTypes(l, season)).includes(type)) return null
    const hit = l === 'mlb' ? mlb : await levelGrid(type, hand, l, season)
    const s = hit ? sampleMeasure(hit.grid, hit.league, measure, centre, base.scale) : null
    const heat = await getCellsFor(type, hand, l, l === 'mlb' ? undefined : centre).then(p => (p ? coarseHeat(p) : null))
    return { l, s, heat, top: s ? Math.max(0, ...s.cnt) : 0 }
  }))
  const mlbHeat = tiles.find(t => t?.l === 'mlb')?.heat ?? null
  return (
    <section className="psd-card">
      <Key measure={measure} shared leagueText={`${fmtMeasure(measure, base.leagueVal)} for MLB ${name}s`} />
      <div className="psd-tiles">
        {tiles.filter((t): t is NonNullable<typeof t> => t != null).map(t => (
          <div key={t.l} className="psd-ctile">
            <div className="psd-ctile-h"><b>{LEVEL_LABEL[t.l]}</b>{t.s && t.s.leagueVal != null ? <span className="ct-val">{fmtMeasure(measure, t.s.leagueVal)}</span> : null}</div>
            {t.s && t.s.val.some(v => v != null)
              ? <MeasureHeat n={t.s.n} x0={t.s.x0} y0={t.s.y0} half={t.s.half} val={t.s.val} scale={t.s.scale} label={`${name} league map at ${LEVEL_LABEL[t.l]}, coloured by ${mi.label}`}
                marks={[...(mlbHeat ? [{ hb: mlbHeat.meanHb, ivb: mlbHeat.meanIvb, color: C.card, ring: true }] : []), ...(t.heat ? [{ hb: t.heat.meanHb, ivb: t.heat.meanIvb, color: C.yellow }] : [])]} />
              : <p className="psd-note">{LEVEL_LABEL[t.l]} holds no {mi.label} for {handText} {name}s: results are not stored there, or every spot is under {mi.gate}. Nothing is estimated in its place.</p>}
            {t.heat ? <dl className="ct-stats">
              <div><dt>Swings</dt><dd>{n0(t.heat.swings)}</dd></div>
              <div><dt>Ride</dt><dd>{t.heat.meanIvb.toFixed(1)} in{t.l !== 'mlb' && mlbHeat ? <small>{diff(t.heat.meanIvb, mlbHeat.meanIvb)}</small> : null}</dd></div>
              <div><dt>Run</dt><dd>{t.heat.meanHb.toFixed(1)} in{t.l !== 'mlb' && mlbHeat ? <small>{diff(t.heat.meanHb, mlbHeat.meanHb)}</small> : null}</dd></div>
            </dl> : null}
            {t.s?.thin ? <div className="ct-foot"><span><em className="ct-thin">Thin sample, wider window</em></span></div> : null}
          </div>
        ))}
      </div>
    </section>
  )
}
