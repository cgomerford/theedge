'use client'

// src/components/situational-craft/Simulator.tsx
//
// "Same swing, different legs". Reads the offline-computed lookup grid (src/lib/situational-craft/xsit_sim_grid.json, written by pipeline/export.py and loaded as its own code-split chunk, so no network call to a service) and shows what one batted ball was worth with a runner of the chosen sprint speed
// against the same ball with a league-average (27.0 ft/s) runner. No server call: src/lib/situational-craft/sim.ts only interpolates between the grid's cells. Right-handed hitter; arms, alignments and park are held at
// league average, so the only thing that moves when the speed slider moves is the runner. Describes how plays were worth, not what will happen.

import { useEffect, useMemo, useState } from 'react'
import { PRESETS, LEAGUE_SPEED, outcome, parseGrid, type Grid } from '@/lib/situational-craft/sim'
import { BODY, GREY, INK, LINE, ORANGE, ORANGE_TEXT, SOFT } from '../spray-lab/format'

const STATES: { key: string; label: string; bases: [boolean, boolean, boolean] }[] = [
  { key: '100_0', label: 'Runner on 1st, no outs', bases: [true, false, false] },
  { key: '010_0', label: 'Runner on 2nd, no outs', bases: [false, true, false] },
  { key: '001_1', label: 'Runner on 3rd, 1 out', bases: [false, false, true] },
  { key: '011_1', label: 'Runners on 2nd and 3rd, 1 out', bases: [false, true, true] },
]
const label: React.CSSProperties = { display: 'block', fontSize: 11, letterSpacing: '.1em', fontWeight: 800, color: BODY, textTransform: 'uppercase', margin: '0 0 6px' }
const sign = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`

function Diamond({ bases, on }: { bases: [boolean, boolean, boolean]; on: boolean }) {
  const pts: [number, number][] = [[22, 8], [8, 22], [22, 36], [36, 22]]   // second, third, home, first as drawn clockwise from the top
  const occupied = [bases[1], bases[2], false, bases[0]]
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <polygon points={pts.map(p => p.join(',')).join(' ')} fill="none" stroke={on ? INK : GREY} strokeWidth="1.5" />
      {pts.map(([x, y], i) => <rect key={i} x={x - 5} y={y - 5} width="10" height="10" transform={`rotate(45 ${x} ${y})`} fill={occupied[i] ? ORANGE : '#fff'} stroke={on ? INK : GREY} strokeWidth="1.5" />)}
    </svg>
  )
}

/** a bar from a zero line: right of it is runs gained, left is runs lost; the width change is animated */
function Bar({ v, max, colour, title, caption }: { v: number; max: number; colour: string; title: string; caption: string }) {
  const half = 50, w = Math.min(half, (Math.abs(v) / max) * half)
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
        <span style={{ fontSize: 13.5, fontWeight: 800, color: INK }}>{title}</span>
        <span style={{ fontSize: 22, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' }}>{sign(v)} runs</span>
      </div>
      <div style={{ position: 'relative', height: 22, background: SOFT, borderRadius: 4, marginTop: 4 }}>
        <div style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1, background: GREY }} />
        <div style={{ position: 'absolute', top: 3, bottom: 3, left: v >= 0 ? '50%' : `${half - w}%`, width: `${w}%`, background: colour, borderRadius: 3, transition: 'width .25s ease, left .25s ease' }} />
      </div>
      <div style={{ fontSize: 12, color: BODY, marginTop: 3 }}>{caption}</div>
    </div>
  )
}

export default function Simulator() {
  const [grid, setGrid] = useState<Grid | null>(null)
  const [err, setErr] = useState(false)
  const [state, setState] = useState('100_0')
  const [preset, setPreset] = useState('oppo')
  const [speed, setSpeed] = useState(30.0)
  const [ev, setEv] = useState(92), [la, setLa] = useState(8), [spray, setSpray] = useState(25)

  useEffect(() => {
    let live = true
    import('@/lib/situational-craft/xsit_sim_grid.json').then(m => { if (live) setGrid(parseGrid(m.default as unknown as Record<string, unknown>)) }).catch(() => { if (live) setErr(true) })
    return () => { live = false }
  }, [])

  const p = PRESETS.find(x => x.key === preset)
  const ball = useMemo(() => ({ ev, la, spray, special: p?.special }), [ev, la, spray, p])
  const o = useMemo(() => (grid ? outcome(grid, state, speed, ball) : null), [grid, state, speed, ball])
  const pick = (key: string) => {
    const x = PRESETS.find(z => z.key === key)
    setPreset(key)
    if (x && !x.special) { setEv(x.ev); setLa(x.la); setSpray(x.spray) }
  }
  const custom = (fn: () => void) => { setPreset('custom'); fn() }
  const st = STATES.find(s => s.key === state)!
  const gain = o ? o.distortion : 0

  if (err) return <p style={{ margin: 0, fontSize: 14, color: BODY }}>The simulator could not load its lookup table just now. Try again shortly.</p>
  if (!grid) return <p style={{ margin: 0, fontSize: 14, color: BODY }}>Loading the lookup table…</p>

  return (
    <div className="sc-sim">
      <style>{'.sc-sim{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:28px}@media(max-width:900px){.sc-sim{grid-template-columns:minmax(0,1fr)}}.sc-btn{font-family:inherit;cursor:pointer}'}</style>
      <div>
        <span style={label}>Situation</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8, marginBottom: 16 }}>
          {STATES.map(s => (
            <button key={s.key} type="button" className="sc-btn" onClick={() => setState(s.key)} aria-pressed={state === s.key}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', textAlign: 'left', borderRadius: 6, border: `1px solid ${state === s.key ? INK : LINE}`, background: state === s.key ? '#fff' : SOFT, boxShadow: state === s.key ? `inset 0 -3px 0 ${ORANGE}` : 'none' }}>
              <Diamond bases={s.bases} on={state === s.key} />
              <span style={{ fontSize: 13, fontWeight: 700, color: INK, lineHeight: 1.25 }}>{s.label}</span>
            </button>
          ))}
        </div>

        <span style={label}>The batted ball</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          {PRESETS.map(x => (
            <button key={x.key} type="button" className="sc-btn" onClick={() => pick(x.key)} aria-pressed={preset === x.key}
              style={{ padding: '6px 11px', borderRadius: 6, fontSize: 13, fontWeight: 700, border: `1px solid ${preset === x.key ? INK : LINE}`, background: preset === x.key ? INK : '#fff', color: preset === x.key ? '#fff' : INK }}>{x.label}</button>
          ))}
        </div>
        {(!p?.special) && (
          <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
            {[
              { name: 'Exit speed', unit: 'mph', v: ev, set: (n: number) => custom(() => setEv(n)), min: 70, max: 110, step: 1 },
              { name: 'Launch angle', unit: '°', v: la, set: (n: number) => custom(() => setLa(n)), min: -10, max: 35, step: 1 },
              { name: 'Direction', unit: '° (right field +)', v: spray, set: (n: number) => custom(() => setSpray(n)), min: -35, max: 35, step: 1 },
            ].map(s => (
              <label key={s.name} style={{ display: 'grid', gridTemplateColumns: '112px minmax(0,1fr) 120px', alignItems: 'center', gap: 8, fontSize: 13, color: INK, fontWeight: 700 }}>
                {s.name}
                <input type="range" min={s.min} max={s.max} step={s.step} value={s.v} onChange={e => s.set(Number(e.target.value))} style={{ accentColor: ORANGE, width: '100%' }} />
                <span style={{ color: BODY, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{s.v} {s.unit}</span>
              </label>
            ))}
          </div>
        )}
        {p?.special === 'bunt' && <p style={{ margin: '0 0 14px', fontSize: 12.5, color: BODY }}>A typical bunt: about 35 mph, rolling toward the infield.</p>}
        {p?.special === 'strikeout' && <p style={{ margin: '0 0 14px', fontSize: 12.5, color: BODY }}>A strikeout is worth the same whoever is on base, so the runner’s speed changes nothing here.</p>}

        <span style={label}>The runner’s sprint speed</span>
        <label style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 110px', alignItems: 'center', gap: 10 }}>
          <input type="range" min={23} max={30.5} step={0.5} value={speed} onChange={e => setSpeed(Number(e.target.value))} style={{ accentColor: ORANGE, width: '100%' }} />
          <span style={{ fontSize: 15, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' }}>{speed.toFixed(1)} ft/s</span>
        </label>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: BODY, marginTop: 2 }}><span>slow, 23.0</span><span>league average, {LEAGUE_SPEED.toFixed(1)}</span><span>fast, 30.5</span></div>
        <p style={{ margin: '8px 0 0', fontSize: 12, color: BODY }}>Every runner on base gets this speed. Fielders’ arms, positioning and the ballpark stay at league average.</p>
      </div>

      <div>
        {!o ? <p style={{ margin: 0, fontSize: 14, color: BODY }}>That combination is not in the table.</p> : (
          <>
            <Bar v={o.raw} max={1.2} colour={ORANGE} title={`With a ${speed.toFixed(1)} ft/s runner`} caption="What the play is worth in runs, compared with the average play in this situation. This bar moves with the slider." />
            <Bar v={o.neutral} max={1.2} colour={INK} title={`With a league-average ${LEAGUE_SPEED.toFixed(1)} ft/s runner`} caption="The same ball with an average runner. This bar stays put: the hitter’s own contact is the same." />
            <div style={{ background: SOFT, borderRadius: 6, padding: '12px 14px', marginBottom: 12 }}>
              <div style={{ fontSize: 11, letterSpacing: '.12em', fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase' }}>Credit that belongs to the runner, not the hitter</div>
              <div style={{ fontSize: 30, fontWeight: 800, color: INK, letterSpacing: '-.01em', fontVariantNumeric: 'tabular-nums' }}>{sign(gain)} runs</div>
              <p style={{ margin: '2px 0 0', fontSize: 13.5, lineHeight: 1.5, color: BODY }}>
                {Math.abs(gain) < 0.005 ? `With ${st.label.toLowerCase()}, this play is worth the same whatever the runner’s speed.`
                  : `With ${st.label.toLowerCase()}, a ${speed.toFixed(1)} ft/s runner ${gain > 0 ? 'turns this ball into' : 'costs the team'} ${Math.abs(gain).toFixed(2)} runs ${gain > 0 ? 'more' : 'less'} than an average one would, and the hitter did nothing different.`}
              </p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
              <div style={{ border: `1px solid ${LINE}`, borderRadius: 6, padding: '10px 12px' }}>
                <div style={{ fontSize: 11, letterSpacing: '.1em', fontWeight: 800, color: BODY, textTransform: 'uppercase' }}>A run scores this inning</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' }}>{(o.pRaw * 100).toFixed(0)}%</div>
                <div style={{ fontSize: 12, color: BODY }}>with this runner, from this play on</div>
              </div>
              <div style={{ border: `1px solid ${LINE}`, borderRadius: 6, padding: '10px 12px' }}>
                <div style={{ fontSize: 11, letterSpacing: '.1em', fontWeight: 800, color: BODY, textTransform: 'uppercase' }}>Average runner</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' }}>{(o.pNeutral * 100).toFixed(0)}%</div>
                <div style={{ fontSize: 12, color: BODY }}>{sign((o.pRaw - o.pNeutral) * 100, 0)} points from the runner</div>
              </div>
            </div>
          </>
        )}
        <p style={{ margin: '12px 0 0', fontSize: 11.5, lineHeight: 1.5, color: GREY }}>
          Source and method: a gradient-boosted model trained on Statcast plate appearances with runners on base, 2021 to 2026, run offline for every cell of this table (exit speed 70 to 110 mph, launch angle −10 to 35°, direction −35 to +35°, sprint speed 23.0 to 30.5 ft/s) and interpolated here. Right-handed hitter. Model estimate, not a measurement.
        </p>
      </div>
    </div>
  )
}
