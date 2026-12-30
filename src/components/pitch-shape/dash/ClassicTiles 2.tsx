// src/components/pitch-shape/dash/ClassicTiles.tsx
//
// The classic page's two small-multiple views, inside the v4 dashboard (George, 2026-12-10): every pitch type's league map side by side (view=all), and one pitch type at every
// level on the MLB window (view=levels). Server component; the same readers and drawing (getCellsFor, coarseHeat, MiniHeat) as PitchShapeContent, so the numbers match the
// classic page. Locked pitch types are never read.
import Link from 'next/link'
import MiniHeat from '@/components/pitch-shape/MiniHeat'
import { ownScale } from '@/components/pitch-shape/ownScale'
import HeatLegend from '@/components/pitch-shape/HeatLegend'
import { LockedCard } from '@/components/pitch-shape/parts'
import { getAvailablePitchTypes } from '@/lib/pitch-shape/data'
import { getCellsFor } from '@/lib/pitch-shape/cells-for'
import { coarseHeat } from '@/lib/pitch-shape/coarse-heat'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { LEVELS, LEVEL_LABEL, type Level } from '@/lib/milb-shape/levels'
import { C } from '@/components/team/ui'

const n0 = (v: number) => v.toLocaleString('en-US')
const diff = (x: number, base: number) => `${x - base >= 0 ? '+' : '−'}${Math.abs(x - base).toFixed(1)} in`

export async function AllTypesTiles({ types, locked, hand, level, handText, typeHref }: {
  types: string[]; locked: (t: string) => boolean; hand: 'R' | 'L'; level: Level; handText: string
  /** a dashboard address with __T__ for the pitch type */
  typeHref: string
}) {
  const minis = await Promise.all(types.map(async t => (locked(t) ? { t, locked: true as const, heat: null } : { t, locked: false as const, heat: await getCellsFor(t, hand, level).then(p => (p ? coarseHeat(p) : null)) })))
  return (
    <section className="psd-card">
      <div className="ct-bar">
        <div className="ct-own"><b>How often hitters swing and miss</b>
          <div className="ct-own-bar" /><div className="ct-own-l"><span>← fewer misses</span><span>more misses →</span></div>
          <small>Each map has its own colour range, shown under it, so a pitch that is missed a lot everywhere still shows where it is missed most.</small></div>
        <details className="psd-info"><summary aria-label="About these maps">i</summary><p>Each map is the league shape map for {handText} at {LEVEL_LABEL[level]}: every spot is the share of swings that missed among pitches within ±1 in of it, sampled every half inch. Colours run from the fewest to the most misses on that pitch’s own map (its 5th to 95th percentile). Blank under 40 swings nearby. Source: Baseball Savant pitch data{level === 'mlb' ? '' : ', minor-league tracking'}.</p></details>
      </div>
      <div className="psd-tiles">
        {minis.map(m => (
          <div key={m.t} className="psd-ctile">
            <div className="psd-ctile-h"><b>{PITCH_NAMES[m.t] ?? m.t}</b>{!m.locked && m.heat ? <span className="ct-val">{m.heat.swings > 0 ? `${((100 * m.heat.whiffs) / m.heat.swings).toFixed(1)}%` : '—'}</span> : null}</div>
            {m.locked ? <LockedCard title="Pro pitch type" />
              : m.heat ? <>
                <MiniHeat own heat={m.heat} label={`${PITCH_NAMES[m.t] ?? m.t} league movement map at ${LEVEL_LABEL[level]}, coloured by how often hitters swing and miss`} />
                <div className="ct-foot"><span>{n0(m.heat.swings)} swings{(() => { const sc = ownScale(m.heat); return sc ? ` · colours ${Math.round(sc.lo * 100)}–${Math.round(sc.hi * 100)}%` : '' })()}</span><Link href={typeHref.replace('__T__', m.t)}>Open</Link></div>
              </> : <p className="psd-note">Not enough {handText} data at {LEVEL_LABEL[level]} yet. Nothing is estimated in its place.</p>}
          </div>
        ))}
      </div>
    </section>
  )
}

export async function LevelTiles({ type, hand, season, handText, name, isLocked }: { type: string; hand: 'R' | 'L'; season: number; handText: string; name: string; isLocked: boolean }) {
  if (isLocked) return <section className="psd-card"><LockedCard title={`${name} across levels`} /></section>
  const base = await getCellsFor(type, hand, 'mlb')
  const centre = base ? { hb: base.hb0, ivb: base.ivb0 } : undefined
  const have = await Promise.all(LEVELS.map(async l => ({ l, ok: l === 'mlb' || (await getAvailablePitchTypes(l, season)).includes(type) })))
  const tiles = await Promise.all(have.filter(h => h.ok).map(async ({ l }) => ({ level: l, heat: await (l === 'mlb' ? Promise.resolve(base) : getCellsFor(type, hand, l, centre)).then(p => (p ? coarseHeat(p) : null)) })))
  const mlb = tiles.find(t => t.level === 'mlb')?.heat ?? null
  return (
    <section className="psd-card">
      <div className="ct-bar">
        <HeatLegend compact />
        <details className="psd-info"><summary aria-label="About these maps">i</summary><p>Every map is drawn on the same window, centred on the MLB average shape (white ring), so where the colour sits is a real difference between levels. The yellow dot marks each level’s own average shape. Results are not compared across levels, because the hitters differ.</p></details>
      </div>
      <div className="psd-tiles">
        {tiles.map(t => (
          <div key={t.level} className="psd-ctile">
            <div className="psd-ctile-h"><b>{LEVEL_LABEL[t.level]}</b>{t.heat && t.heat.swings > 0 ? <span className="ct-val">{((100 * t.heat.whiffs) / t.heat.swings).toFixed(1)}%</span> : null}</div>
            {t.heat ? <>
              <MiniHeat heat={t.heat} label={`${name} league movement map at ${LEVEL_LABEL[t.level]}, coloured by how often hitters swing and miss`}
                marks={[...(mlb ? [{ hb: mlb.meanHb, ivb: mlb.meanIvb, color: C.card, ring: true }] : []), { hb: t.heat.meanHb, ivb: t.heat.meanIvb, color: C.yellow }]} />
              <dl className="ct-stats">
                <div><dt>Swings</dt><dd>{n0(t.heat.swings)}</dd></div>
                <div><dt>Ride</dt><dd>{t.heat.meanIvb.toFixed(1)} in{t.level !== 'mlb' && mlb ? <small>{diff(t.heat.meanIvb, mlb.meanIvb)}</small> : null}</dd></div>
                <div><dt>Run</dt><dd>{t.heat.meanHb.toFixed(1)} in{t.level !== 'mlb' && mlb ? <small>{diff(t.heat.meanHb, mlb.meanHb)}</small> : null}</dd></div>
              </dl>
            </> : <p className="psd-note">No {handText} data at this level yet. Nothing is estimated in its place.</p>}
          </div>
        ))}
      </div>
    </section>
  )
}
