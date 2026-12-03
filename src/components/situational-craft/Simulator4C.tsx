'use client'

// src/components/situational-craft/Simulator4C.tsx
//
// "Same swing, different environment". Reads the offline lookup grid src/lib/situational-craft/xsit_4c_sim_grid.json (pipeline/export_v2.py; loaded as its own code-split chunk, no network call to a service) and shows what
// one batted ball was worth with the chosen runner speed, outfield arm, outfield range and ballpark, against the same ball with every one of those at average. src/lib/situational-craft/sim4c.ts only interpolates.
// Right-handed hitter. Describes how plays were worth, not what will happen.

import { useEffect, useMemo, useState } from 'react'
import { SIM_PRESETS, outcome4c, type SimGrid } from '@/lib/situational-craft/sim4c'
import { BODY, GREY, INK, LINE, ORANGE, ORANGE_TEXT, SOFT } from '../spray-lab/format'

const STATES: { key: string; label: string; bases: [boolean, boolean, boolean] }[] = [
  { key: '100_0', label: 'R1, 0 outs', bases: [true, false, false] },
  { key: '010_0', label: 'R2, 0 outs', bases: [false, true, false] },
  { key: '001_1', label: 'R3, 1 out', bases: [false, false, true] },
  { key: '011_1', label: 'R2 & R3, 1 out', bases: [false, true, true] },
]
const VENUES: { key: string; label: string }[] = [
  { key: 'neutral', label: 'All 30 parks averaged' }, { key: 'COL', label: 'Coors Field (COL)' }, { key: 'BOS', label: 'Fenway Park (BOS)' },
  { key: 'PHI', label: 'Citizens Bank Park (PHI)' }, { key: 'SEA', label: 'T-Mobile Park (SEA)' }, { key: 'TB', label: 'Rays home park (TB)' },
]
const label: React.CSSProperties = { display: 'block', fontSize: 11, letterSpacing: '.1em', fontWeight: 800, color: BODY, textTransform: 'uppercase', margin: '0 0 6px' }
const sign = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`

function Diamond({ bases, on }: { bases: [boolean, boolean, boolean]; on: boolean }) {
  const pts: [number, number][] = [[22, 8], [8, 22], [22, 36], [36, 22]]   // second, third, home, first, clockwise from the top
  const occupied = [bases[1], bases[2], false, bases[0]]
  return (
    <svg width="40" height="40" viewBox="0 0 44 44" aria-hidden="true">
      <polygon points={pts.map(p => p.join(',')).join(' ')} fill="none" stroke={on ? INK : GREY} strokeWidth="1.5" />
      {pts.map(([x, y], i) => <rect key={i} x={x - 5} y={y - 5} width="10" height="10" transform={`rotate(45 ${x} ${y})`} fill={occupied[i] ? ORANGE : '#fff'} stroke={on ? INK : GREY} strokeWidth="1.5" />)}
    </svg>
  )
}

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

function Slider({ name, v, set, min, max, step, fmt, ticks }: { name: string; v: number; set: (n: number) => void; min: number; max: number; step: number; fmt: (n: number) => string; ticks: [string, string, string] }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={{ display: 'grid', gridTemplateColumns: '128px minmax(0,1fr) 92px', alignItems: 'center', gap: 8, fontSize: 13, color: INK, fontWeight: 700 }}>
        {name}
        <input type="range" min={min} max={max} step={step} value={v} onChange={e => set(Number(e.target.value))} style={{ accentColor: ORANGE, width: '100%' }} />
        <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{fmt(v)}</span>
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: '128px minmax(0,1fr) 92px', gap: 8 }}><span />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: BODY }}><span>{ticks[0]}</span><span>{ticks[1]}</span><span>{ticks[2]}</span></div><span />
      </div>
    </div>
  )
}

export default function Simulator4C() {
  const [grid, setGrid] = useState<SimGrid | null>(null)
  const [err, setErr] = useState(false)
  const [state, setState] = useState('100_0')
  const [preset, setPreset] = useState('oppo')
  const [ev, setEv] = useState(92), [la, setLa] = useState(8), [spray, setSpray] = useState(25)
  const [speed, setSpeed] = useState(30)
  const [arm, setArm] = useState<number | null>(null)
  const [oaa, setOaa] = useState(0)
  const [venue, setVenue] = useState('neutral')

  useEffect(() => {
    let live = true
    import('@/lib/situational-craft/xsit_4c_sim_grid.json').then(m => { if (live) setGrid(m.default as unknown as SimGrid) }).catch(() => { if (live) setErr(true) })
    return () => { live = false }
  }, [])

  const p = SIM_PRESETS.find(x => x.key === preset)
  const avgArm = grid?.arm_baselines.of ?? 87.8
  const armV = arm ?? Math.round(avgArm)
  const env = useMemo(() => ({ speed, arm: armV, oaa, venue }), [speed, armV, oaa, venue])
  const ball = useMemo(() => ({ ev, la, spray, special: p?.special }), [ev, la, spray, p])
  const o = useMemo(() => (grid ? outcome4c(grid, state, ball, env) : null), [grid, state, ball, env])
  const choose = (key: string) => {
    const x = SIM_PRESETS.find(z => z.key === key)
    if (!x) return
    setPreset(key)
    if (!x.special || x.special === 'tagup') { setEv(x.ev); setLa(x.la); setSpray(x.spray) }
    if (x.states && !x.states.includes(state)) setState(x.states[0])
  }
  const custom = (fn: () => void) => { setPreset('custom'); fn() }
  const reset = () => { setSpeed(27); setArm(null); setOaa(0); setVenue('neutral') }
  const st = STATES.find(s => s.key === state)!

  if (err) return <p style={{ margin: 0, fontSize: 14, color: BODY }}>The simulator could not load its lookup table just now. Try again shortly.</p>
  if (!grid) return <p style={{ margin: 0, fontSize: 14, color: BODY }}>Loading the lookup table…</p>
  const gap = o ? o.raw - o.neutral : 0
  const items = o ? [
    { k: 'Runner speed', v: o.speed }, { k: 'Outfield arm', v: o.arm }, { k: 'Outfield range', v: o.oaa }, { k: 'Ballpark', v: o.park },
  ] : []

  return (
    <div className="sc-sim">
      <style>{'.sc-sim{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:28px}@media(max-width:900px){.sc-sim{grid-template-columns:minmax(0,1fr)}}.sc-btn{font-family:inherit;cursor:pointer}'}</style>
      <div>
        <span style={label}>Base-out situation</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8, marginBottom: 16 }}>
          {STATES.map(s => {
            const off = p?.states && !p.states.includes(s.key)
            return (
              <button key={s.key} type="button" className="sc-btn" disabled={off} onClick={() => setState(s.key)} aria-pressed={state === s.key}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 10px', textAlign: 'left', borderRadius: 6, border: `1px solid ${state === s.key ? INK : LINE}`, background: state === s.key ? '#fff' : SOFT, boxShadow: state === s.key ? `inset 0 -3px 0 ${ORANGE}` : 'none', opacity: off ? 0.4 : 1 }}>
                <Diamond bases={s.bases} on={state === s.key} />
                <span style={{ fontSize: 13, fontWeight: 700, color: INK }}>{s.label}</span>
              </button>
            )
          })}
        </div>

        <span style={label}>The batted ball (the hitter’s part)</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          {SIM_PRESETS.map(x => (
            <button key={x.key} type="button" className="sc-btn" onClick={() => choose(x.key)} aria-pressed={preset === x.key}
              style={{ padding: '6px 11px', borderRadius: 6, fontSize: 13, fontWeight: 700, border: `1px solid ${preset === x.key ? INK : LINE}`, background: preset === x.key ? INK : '#fff', color: preset === x.key ? '#fff' : INK }}>{x.label}</button>
          ))}
        </div>
        {!p?.special && (
          <div style={{ marginBottom: 6 }}>
            <Slider name="Exit speed" v={ev} set={n => custom(() => setEv(n))} min={70} max={110} step={1} fmt={n => `${n} mph`} ticks={['70', '90', '110']} />
            <Slider name="Launch angle" v={la} set={n => custom(() => setLa(n))} min={-10} max={35} step={1} fmt={n => `${n}°`} ticks={['−10°', '12°', '35°']} />
            <Slider name="Direction" v={spray} set={n => custom(() => setSpray(n))} min={-35} max={35} step={1} fmt={n => `${n > 0 ? '+' : ''}${n}°`} ticks={['left field', 'centre', 'right field']} />
          </div>
        )}
        {p?.special === 'tagup' && <p style={{ margin: '0 0 12px', fontSize: 12.5, color: BODY }}>A caught fly to centre at 260 ft (about 84 mph at 43°, the typical real ball at that distance), valued with the tag-up model: the runner on third scores or holds.</p>}
        {p?.special === 'bunt' && <p style={{ margin: '0 0 12px', fontSize: 12.5, color: BODY }}>A typical bunt: about 35 mph, rolling toward the infield.</p>}
        {p?.special === 'strikeout' && <p style={{ margin: '0 0 12px', fontSize: 12.5, color: BODY }}>A strikeout is worth the same whoever is on base or in the outfield, so nothing below changes it.</p>}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={label}>The environment (not the hitter’s part)</span>
          <button type="button" className="sc-btn" onClick={reset} style={{ border: 0, background: 'none', color: ORANGE_TEXT, fontWeight: 800, fontSize: 12.5, padding: 0 }}>Back to average</button>
        </div>
        <Slider name="Runner speed" v={speed} set={setSpeed} min={23} max={30.5} step={0.5} fmt={n => `${n.toFixed(1)} ft/s`} ticks={['slow 23.0', 'avg 27.0', 'fast 30.5']} />
        <Slider name="Outfield arms" v={armV} set={n => setArm(n)} min={78} max={100} step={1} fmt={n => `${n} mph`} ticks={['78', `avg ${avgArm.toFixed(1)}`, '100']} />
        <Slider name="Outfield range" v={oaa} set={setOaa} min={-15} max={20} step={1} fmt={n => `${n > 0 ? '+' : ''}${n} OAA`} ticks={['−15', 'avg 0', '+20']} />
        <label style={{ display: 'grid', gridTemplateColumns: '128px minmax(0,1fr)', alignItems: 'center', gap: 8, fontSize: 13, color: INK, fontWeight: 700 }}>Ballpark
          <select value={venue} onChange={e => setVenue(e.target.value)} style={{ padding: '7px 9px', border: `1px solid ${LINE}`, borderRadius: 4, fontFamily: 'inherit', fontSize: 13.5, background: '#fff', color: INK }}>
            {VENUES.map(v => <option key={v.key} value={v.key}>{v.label}</option>)}
          </select>
        </label>
        <p style={{ margin: '8px 0 0', fontSize: 12, color: BODY }}>Every runner on base gets the chosen speed; all three outfielders get the chosen arm and range. Averages are {grid.season_matrices} league figures measured from Baseball Savant (arms: LF {grid.arm_baselines.lf.toFixed(1)}, CF {grid.arm_baselines.cf.toFixed(1)}, RF {grid.arm_baselines.rf.toFixed(1)} mph).</p>
      </div>

      <div>
        {!o ? <p style={{ margin: 0, fontSize: 14, color: BODY }}>That combination is not in the table.</p> : (
          <>
            <Bar v={o.raw} max={1.2} colour={ORANGE} title="In this environment" caption="What the play is worth in runs against the average play in this situation. Moves with every environment control." />
            <Bar v={o.neutral} max={1.2} colour={INK} title="In a neutral environment" caption="Average runner, arms and range, every park averaged. This bar only moves when the batted ball changes." />
            <div style={{ background: SOFT, borderRadius: 6, padding: '12px 14px', marginBottom: 12 }}>
              <div style={{ fontSize: 11, letterSpacing: '.12em', fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase' }}>Runs the environment moved, not the hitter</div>
              <div style={{ fontSize: 30, fontWeight: 800, color: INK, letterSpacing: '-.01em', fontVariantNumeric: 'tabular-nums' }}>{sign(gap)} runs</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {items.map(i => (
                  <span key={i.k} style={{ display: 'inline-flex', gap: 6, alignItems: 'baseline', padding: '3px 9px', borderRadius: 6, background: '#fff', border: `1px solid ${LINE}`, fontSize: 12.5, color: BODY }}>
                    {i.k}<b style={{ color: Math.abs(i.v) < 0.005 ? GREY : INK, fontVariantNumeric: 'tabular-nums' }}>{sign(i.v)}</b>
                  </span>
                ))}
              </div>
              <p style={{ margin: '8px 0 0', fontSize: 13, lineHeight: 1.5, color: BODY }}>
                {Math.abs(gap) < 0.005 ? `With ${st.label}, this play is worth the same in this environment as in a neutral one.`
                  : `With ${st.label}, this environment makes the same ball worth ${Math.abs(gap).toFixed(2)} runs ${gap > 0 ? 'more' : 'less'}. xRE24 neutral credits the hitter with the dark bar only.`}
              </p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: o.pScore ? 'repeat(3,minmax(0,1fr))' : 'repeat(2,minmax(0,1fr))', gap: 10 }}>
              <div style={{ border: `1px solid ${LINE}`, borderRadius: 6, padding: '10px 12px' }}>
                <div style={{ fontSize: 11, letterSpacing: '.1em', fontWeight: 800, color: BODY, textTransform: 'uppercase' }}>P(a run scores this inning)</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' }}>{(o.pRaw * 100).toFixed(0)}%</div>
                <div style={{ fontSize: 12, color: BODY }}>in this environment, from this play on</div>
              </div>
              <div style={{ border: `1px solid ${LINE}`, borderRadius: 6, padding: '10px 12px' }}>
                <div style={{ fontSize: 11, letterSpacing: '.1em', fontWeight: 800, color: BODY, textTransform: 'uppercase' }}>Neutral</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' }}>{(o.pNeutral * 100).toFixed(0)}%</div>
                <div style={{ fontSize: 12, color: BODY }}>{sign((o.pRaw - o.pNeutral) * 100, 0)} points from the environment</div>
              </div>
              {o.pScore && (
                <div style={{ border: `1px solid ${LINE}`, borderRadius: 6, padding: '10px 12px' }}>
                  <div style={{ fontSize: 11, letterSpacing: '.1em', fontWeight: 800, color: BODY, textTransform: 'uppercase' }}>Runner on 3rd scores</div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' }}>{(o.pScore.raw * 100).toFixed(0)}%</div>
                  <div style={{ fontSize: 12, color: BODY }}>neutral {(o.pScore.neutral * 100).toFixed(0)}%</div>
                </div>
              )}
            </div>
          </>
        )}
        <p style={{ margin: '12px 0 0', fontSize: 11.5, lineHeight: 1.5, color: GREY }}>
          Source and method: gradient-boosted models trained on Statcast plate appearances with runners on, 2021 to {grid.season_matrices}, with physics constraints (faster runners never lower the worth; stronger arms and more range never raise it).
          Run offline for every cell of this table and interpolated here. Each control is moved alone in the model and the four changes are added, so the pill lines always sum to the gap. The tag-up fly uses the dedicated tag-up model. Right-handed hitter. Model estimate, not a measurement.
        </p>
      </div>
    </div>
  )
}
