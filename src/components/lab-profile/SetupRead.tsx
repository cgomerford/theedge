'use client'

// src/components/lab-profile/SetupRead.tsx (Pro): "Read the swing" (George, 2026-12-23). Three steps: what the swing said (early, on it,
// late, or no swing), what he threw next with real examples, and what happened.

import { useMemo, useState } from 'react'
import { C } from '@/components/team/ui'
import { pitchColor } from '@/lib/mlb'
import type { SetupData } from '@/lib/lab-profile/setup'
import { ZX, ZZ } from '@/lib/pitching-lab/zones17'
import { DEPTH_GAP, RESULTS, atBats, expectedShare, resultOf, timingOf, usualMix, type Result, type SPitch } from './setupMath'
import { ShowMath } from './locationUi'
import { ordinalInning } from './SetupReplay'

type Read = 'early' | 'on' | 'late' | 'took'
const READS: { key: Read; label: string; what: string }[] = [
  { key: 'early', label: 'Early', what: 'Swung and met it out front' },
  { key: 'on', label: 'On it', what: 'Swung at his usual spot' },
  { key: 'late', label: 'Late', what: 'Swung and let it get deep' },
  { key: 'took', label: 'No swing', what: 'Watched it go by' },
]
type Pair = { a: SPitch; b: SPitch }
const readOf = (p: SPitch, depth: Record<number, number>): Read | null => {
  const r = resultOf(p)
  if (r === 'ball' || r === 'called') return 'took'
  const t = timingOf(p, depth)
  return t ? (t.key === 'front' ? 'early' : t.key === 'deep' ? 'late' : 'on') : null
}
/** Where the first pitch of the pair crossed, from the hitter's point of view. */
type Spot = 'any' | 'up' | 'down' | 'in' | 'away' | 'upaway' | 'upin' | 'downaway' | 'downin'
const SPOTS: [Spot, string][] = [['any', 'Anywhere'], ['upaway', 'High and away'], ['upin', 'High and in'], ['downaway', 'Low and away'], ['downin', 'Low and in'], ['up', 'High'], ['down', 'Low'], ['away', 'Away'], ['in', 'In']]
function at(p: SPitch, spot: Spot) {
  const away = p.x * (p.s === 'R' ? 1 : -1) > 0.28, inside = p.x * (p.s === 'R' ? 1 : -1) < -0.28, up = p.z > ZZ[2], down = p.z < ZZ[1]
  return spot === 'any' || { up, down, in: inside, away, upaway: up && away, upin: up && inside, downaway: down && away, downin: down && inside }[spot]
}
const OUTCOMES: { key: string; label: string; color: string; of: Result[] }[] = [
  { key: 'miss', label: 'Swing and miss', color: C.orange, of: ['whiff'] }, { key: 'called', label: 'Called strike', color: C.stone, of: ['called'] },
  { key: 'foul', label: 'Foul', color: '#FFB199', of: ['foulGround', 'foulAir', 'foulOther'] }, { key: 'play', label: 'In play', color: C.blue, of: ['inPlay'] }, { key: 'ball', label: 'Ball', color: C.sand, of: ['ball'] },
]

/* A bat traced to scale: 34 inches long, 2.6 across the barrel, against a 17 inch plate. [inches from the knob end, half-width in inches] */
const PROFILE = [[0, 0.6], [0.15, 0.92], [0.75, 0.92], [1.15, 0.5], [8, 0.48], [12, 0.55], [16, 0.72], [20, 1.02], [23, 1.22], [26, 1.3], [32.7, 1.3], [33.5, 1.15], [34, 0.6]]
const IN = 44 / 17 // drawing units per inch: the plate below is 44 wide
const outline = (to: number) => { const pts = PROFILE.filter(p => p[0] <= to); return `M${pts.map(([x, r]) => `${(x * IN).toFixed(1)} ${(-r * IN).toFixed(1)}`).join('L')}L${[...pts].reverse().map(([x, r]) => `${(x * IN).toFixed(1)} ${(r * IN).toFixed(1)}`).join('L')}Z` }
const BAT = outline(34), GRIP = outline(8)
const SWEET = 28 * IN, HANDS = { x: 4, y: 40 }, LOADED = 50

/** Seen from above, the pitcher at the top. The bat turns on the hands to meet the ball; with no swing the ball goes by. */
function BatIcon({ read }: { read: Read }) {
  const to = read === 'early' ? -20 : read === 'late' ? 22 : read === 'on' ? 0 : LOADED
  const rad = (to * Math.PI) / 180
  const ball = read === 'took' ? { x: HANDS.x + SWEET, y: 92 } : { x: HANDS.x + SWEET * Math.cos(rad), y: HANDS.y + SWEET * Math.sin(rad) - 6 }
  return (
    <svg viewBox="-4 -4 108 116" aria-hidden>
      <path d="M40 40H84V54L62 70L40 54Z" fill={C.card} stroke={C.lineStrong} strokeWidth={1.5} />
      <path d="M0 40H104" stroke={C.faint} strokeWidth={0.8} strokeDasharray="3 3" />
      <g transform={`translate(${HANDS.x} ${HANDS.y})`}>
        <g className={read === 'took' ? undefined : 'su-swingbat'} style={{ transform: `rotate(${to}deg)`, '--from': `${LOADED}deg`, '--to': `${to}deg` } as React.CSSProperties}>
          <path d={BAT} fill={C.ink} /><path d={GRIP} fill={C.stone} stroke={C.ink} strokeWidth={0.6} />
        </g>
      </g>
      <circle className={read === 'took' ? 'su-ballby' : 'su-ballin'} cx={ball.x} cy={ball.y} r={1.45 * IN} fill={C.card} stroke={C.orange} strokeWidth={2} />
    </svg>
  )
}

/** Where the two crossed the plate, seen by the catcher. */
function Crossed({ pair }: { pair: Pair }) {
  return (
    <svg className="su-crossed" viewBox="-1.8 -4.4 3.6 4.3" role="img" aria-label="Where both pitches crossed the plate, catcher's view">
      <rect x={ZX[0]} y={-ZZ[3]} width={ZX[3] - ZX[0]} height={ZZ[3] - ZZ[0]} fill={C.cream} stroke={C.ink} strokeWidth={0.025} />
      <path d="M-0.708 -0.55H0.708V-0.45L0 -0.3L-0.708 -0.45Z" fill={C.card} stroke={C.lineStrong} strokeWidth={0.02} />
      <path d={`M${pair.a.x} ${-pair.a.z}L${pair.b.x} ${-pair.b.z}`} stroke={C.ink} strokeWidth={0.015} strokeDasharray="0.06 0.05" />
      {[pair.a, pair.b].map((p, i) => <g key={i}><circle cx={p.x} cy={-p.z} r={0.17} fill={pitchColor(p.t)} stroke={C.ink} strokeWidth={0.025} /><text x={p.x} y={-p.z + 0.07} textAnchor="middle" fontSize={0.2} fontWeight={800} fill="#fff" stroke={C.ink} strokeWidth={0.035} paintOrder="stroke">{i + 1}</text></g>)}
    </svg>
  )
}

export default function SetupRead({ data }: { data: SetupData }) {
  const pairs = useMemo(() => atBats(data.pitches).flatMap(l => l.slice(1).map((b, i) => ({ a: l[i], b })).filter(x => x.b.n === x.a.n + 1)), [data])
  const usual = useMemo(() => usualMix(data.pitches), [data])
  const [read, setRead] = useState<Read>('on')
  const [type, setType] = useState('any')
  const [spot, setSpot] = useState<Spot>('any')
  const [outcome, setOutcome] = useState<string | null>(null)
  const [i, setI] = useState(0)
  const types = [...data.pitches.reduce((m, p) => m.set(p.t, (m.get(p.t) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([t]) => t)
  const base = pairs.filter(x => (type === 'any' || x.a.t === type) && at(x.a, spot))
  const own = base.filter(x => readOf(x.a, data.depth) === read)
  const next = own.map(x => x.b)
  const shown = own.filter(x => (!outcome || OUTCOMES.find(o => o.key === outcome)!.of.includes(resultOf(x.b)))).reverse()
  const pair = shown[Math.min(i, shown.length - 1)]
  const mix = types.map(t => ({ t, now: next.length ? (100 * next.filter(p => p.t === t).length) / next.length : 0, was: expectedShare(next, usual, t) })).filter(r => r.now >= 1 || r.was >= 3).sort((a, b) => b.now - a.now)
  const reset = () => { setI(0); setOutcome(null) }
  const word = (p: SPitch) => RESULTS.find(r => r.key === resultOf(p))!.label
  if (data.swingsFailed) return <p className="lo-note">The swing data could not be loaded. Reload the page to try again.</p>

  return (
    <>
      <div className="lo-row">
        <label className="su-pick">After his <select value={type} onChange={e => { setType(e.target.value); reset() }}><option value="any">any pitch</option>{types.map(t => <option key={t} value={t}>{data.names[t] ?? t}</option>)}</select></label>
        <label className="su-pick">thrown <select value={spot} onChange={e => { setSpot(e.target.value as Spot); reset() }}>{SPOTS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      </div>
      <h3 className="su-h"><i className="n">1</i>What did the hitter do with it?</h3>
      <div className="su-reads">
        {READS.map(r => (
          <button key={r.key} type="button" aria-pressed={read === r.key} onClick={() => { setRead(r.key); reset() }}>
            <BatIcon read={r.key} /><b>{r.label}</b><span>{r.what}</span><small>{base.filter(x => readOf(x.a, data.depth) === r.key).length} times</small>
          </button>
        ))}
      </div>
      {!own.length ? <p className="lo-note">None for these choices.</p> : (
        <>
          <h3 className="su-h"><i className="n">2</i>How did he answer it?</h3>
          {own.length < 30 && <p className="lo-note"><b>Small sample: {own.length} times.</b></p>}
          <div className="su-mix">
            {mix.map(r => (
              <div key={r.t}><span>{data.names[r.t] ?? r.t}</span><span className="su-vs"><i style={{ width: `${r.now}%`, background: pitchColor(r.t) }} /><em style={{ left: `${r.was}%` }} /></span><b>{Math.round(r.now)}%</b><small>usual {Math.round(r.was)}%</small></div>
            ))}
          </div>
          {pair ? (
            <div className="su-tunnel">
              <div className="su-pairs">
                {[pair.a, pair.b].map((p, k) => (
                  <div key={k} className="su-ball" style={{ borderLeftColor: pitchColor(p.t) }}>
                    <small>Pitch {k + 1}, {p.b}-{p.k}</small><b>{data.names[p.t] ?? p.t}, {p.velo?.toFixed(0) ?? '—'} mph</b><span>{word(p)}{k === 0 && read !== 'took' && `, ${READS.find(r => r.key === read)!.label.toLowerCase()}`}</span>
                  </div>
                ))}
                <p className="lo-note">{data.hitters[pair.a.bid] ?? 'Hitter'}, {pair.a.d}, {ordinalInning(pair.a.inn)} inning. <a href={`/api/mlb/pitch-video?gamePk=${pair.b.g}&ab=${pair.b.a}&pn=${pair.b.n}`} target="_blank" rel="noreferrer">Watch pitch 2 ↗</a></p>
                <div className="su-nav">
                  <button type="button" disabled={i <= 0} onClick={() => setI(v => Math.max(0, v - 1))}>‹ Newer</button>
                  <span>{Math.min(i, shown.length - 1) + 1} of {shown.length}</span>
                  <button type="button" disabled={i >= shown.length - 1} onClick={() => setI(v => Math.min(shown.length - 1, v + 1))}>Older ›</button>
                </div>
              </div>
              <div><p className="lo-note">Where they crossed, catcher&apos;s view</p><Crossed pair={pair} /></div>
            </div>
          ) : <p className="lo-note">No examples for these.</p>}
          <h3 className="su-h"><i className="n">3</i>What happened to pitch 2?</h3>
          <div className="su-bar">
            {OUTCOMES.map(o => { const v = (100 * next.filter(p => o.of.includes(resultOf(p))).length) / next.length; return v > 0 ? <button key={o.key} type="button" aria-pressed={outcome === o.key} style={{ width: `${v}%`, background: o.color }} title={`${o.label} ${v.toFixed(1)}%`} onClick={() => { setOutcome(outcome === o.key ? null : o.key); setI(0) }}>{v >= 12 && <em>{o.label} </em>}{v >= 6 ? `${Math.round(v)}%` : ''}</button> : null })}
          </div>
          <div className="lo-legend">{OUTCOMES.map(o => <span key={o.key}><i style={{ background: o.color }} />{o.label} {Math.round((100 * next.filter(p => o.of.includes(resultOf(p))).length) / next.length)}%</span>)}</div>
          <p className="lo-note">Tap a block to watch only those examples.</p>
        </>
      )}
      <ShowMath>
        <p><b>Early, on it, late</b> is our estimate, not a Statcast timing figure. It is where the bat met (or passed) the ball, toward the mound, against that hitter&apos;s usual spot this season (50 swings or more): {DEPTH_GAP} in farther out is early, {DEPTH_GAP} in deeper is late. Pitch location moves that spot too. Swings without that history are left out.</p>
        <p><b>Usual</b> (the dark tick) is his mix in the very same counts.</p>
        <p>What he threw next can also come from the hitter or the game situation, not only the swing.</p>
      </ShowMath>
    </>
  )
}
