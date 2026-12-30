'use client'

// src/components/lab-profile/SetupReplay.tsx: one real at-bat, pitch by pitch, on the hitter's own zones.

import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { C } from '@/components/team/ui'
import { labJson } from '@/lib/lab-log'
import { pitchColor } from '@/lib/mlb'
import type { SetupData } from '@/lib/lab-profile/setup'
import type { BatterZones } from '@/lib/pitching-lab/league-zones'
import { LAYOUT, ZONES17, ZX, ZZ, zoneName, zoneOf, type Zone17 } from '@/lib/pitching-lab/zones17'
import { RESULTS, TIMING_WORD, atBats, countKey, resultOf, timingOf, usualMix, type SPitch } from './setupMath'
import { Seg, ShowMath } from './locationUi'
import Ball3D from './Ball3D'

const VIEW: [number, number, number, number] = [-1.8, -4.55, 3.6, 4.6]
const XE = [-1.75, ...ZX, 1.75], ZE = [4.5, ...[...ZZ].reverse(), 0.5]
type Metric = 'xwoba' | 'swing' | 'whiff'
const METRICS: Record<Metric, { label: string; min: number; of: (a: { n: number; swings: number; whiffs: number; xwoba: number; den: number }) => [number, number]; fmt: (v: number) => string }> = {
  xwoba: { label: 'Damage', min: 10, of: a => [a.xwoba, a.den], fmt: v => v.toFixed(3).replace(/^0/, '') },
  swing: { label: 'Swings', min: 20, of: a => [a.swings, a.n], fmt: v => `${Math.round(v * 100)}%` },
  whiff: { label: 'Misses', min: 10, of: a => [a.whiffs, a.swings], fmt: v => `${Math.round(v * 100)}%` },
}
const RES_WORD: Record<string, string> = { strikeout: 'Strikeout', walk: 'Walk', single: 'Single', double: 'Double', triple: 'Triple', home_run: 'Home run', field_out: 'Out', hit_by_pitch: 'Hit by pitch', force_out: 'Force out', grounded_into_double_play: 'Double play', sac_fly: 'Sacrifice fly', field_error: 'Reached on error' }
const word = (r: string) => RES_WORD[r] ?? r.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
export const ordinalInning = (n: number) => `${n}${[, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`

export default function SetupReplay({ data, isPro }: { data: SetupData; isPro: boolean }) {
  const all = useMemo(() => atBats(data.pitches), [data])
  const hitters = useMemo(() => {
    const m = new Map<number, number>()
    for (const l of all) m.set(l[0].bid, (m.get(l[0].bid) ?? 0) + 1)
    return [...m].map(([id, n]) => ({ id, n, name: data.hitters[id] ?? `Hitter ${id}` })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
  }, [all, data])
  const usual = useMemo(() => usualMix(data.pitches), [data])
  const [bid, setBid] = useState(hitters[0].id)
  const own = all.filter(l => l[0].bid === bid).reverse()
  // open on his latest at-bat against this hitter with enough pitches to show a setup
  const fullest = (id: number) => { const l = all.filter(x => x[0].bid === id).reverse(); const i = l.findIndex(x => x.length >= 4); return i >= 0 ? i : l.reduce((best, x, j) => (x.length > l[best].length ? j : best), 0) }
  const [paAt, setPa] = useState(() => fullest(hitters[0].id))
  const pa = own[Math.min(paAt, own.length - 1)]
  const [step, setStep] = useState(99) // 99: the whole at-bat
  const [playing, setPlaying] = useState(false)
  const here = Math.min(step, pa.length)
  const [metric, setMetric] = useState<Metric>('xwoba')
  const [only, setOnly] = useState<'all' | 'type'>('all')
  const [zones, setZones] = useState<{ bid: number; z: BatterZones | null | 'error' } | null>(null)

  useEffect(() => {
    let on = true
    labJson<{ zones?: BatterZones | null; error?: string }>(`/api/lab/setup-zones?batter=${bid}&season=${data.season}&throws=${data.throws}`)
      .then(j => { if (on) setZones({ bid, z: j.error ? 'error' : j.zones ?? null }) })
      .catch(e => { console.error('[SetupReplay] zones failed:', e); if (on) setZones({ bid, z: 'error' }) })
    return () => { on = false }
  }, [bid, data.season, data.throws])
  useEffect(() => {
    if (!playing) return
    if (here >= pa.length) { setPlaying(false); return }
    const t = setTimeout(() => setStep(here + 1), 2300)
    return () => clearTimeout(t)
  }, [playing, here, pa.length])

  const [again, setAgain] = useState(0) // "Throw it again"
  const cur = pa[here - 1]
  const z = zones?.bid === bid ? zones.z : undefined
  const side = z && z !== 'error' ? z.byStand[cur.s] : undefined
  const zoneAgg = (id: Zone17) => {
    const sum = { n: 0, swings: 0, whiffs: 0, xwoba: 0, den: 0 }
    for (const [t, byZone] of Object.entries(side ?? {})) {
      if (only === 'type' && t !== cur.t) continue
      const a = byZone[id]
      sum.n += a.n; sum.swings += a.swings; sum.whiffs += a.whiffs; sum.xwoba += a.xwoba; sum.den += a.den
    }
    return sum
  }
  const M = METRICS[metric]
  const cells = ZONES17.map(id => { const [top, den] = M.of(zoneAgg(id)); return { id, den, v: den >= M.min ? top / den : null } })
  const [allTop, allDen] = ZONES17.reduce((s, id) => { const [a, b] = M.of(zoneAgg(id)); return [s[0] + a, s[1] + b] }, [0, 0])
  const mean = allDen ? allTop / allDen : 0
  const scale = metric === 'xwoba' ? 0.15 : 0.2
  const fill = (v: number | null) => (v == null ? C.sand : `color-mix(in srgb, ${v >= mean ? C.orange : C.blue} ${Math.round(Math.min(1, Math.abs(v - mean) / scale) * 75)}%, ${C.card})`)
  const name = data.hitters[bid] ?? `Hitter ${bid}`
  const pick = (id: number) => { setBid(id); setPa(fullest(id)); setStep(99); setPlaying(false) }
  const goTo = (i: number) => { setStep(i); setPlaying(false) }

  return (
    <>
      <div className="lo-row">
        <label className="su-pick">Hitter <select value={bid} onChange={e => pick(Number(e.target.value))}>{hitters.map(h => <option key={h.id} value={h.id}>{h.name} ({h.n} PA)</option>)}</select></label>
        <label className="su-pick">At-bat <select value={Math.min(paAt, own.length - 1)} onChange={e => { setPa(Number(e.target.value)); setStep(99); setPlaying(false) }}>{own.map((l, i) => <option key={`${l[0].g}-${l[0].a}`} value={i}>{l[0].d}, {ordinalInning(l[0].inn)}: {word(l[l.length - 1].res)}, {l.length} pitches</option>)}</select></label>
        <button type="button" className="lo-play" onClick={() => { if (here >= pa.length) setStep(1); setPlaying(p => !p) }}>{playing ? 'Pause' : '▶ Play the at-bat'}</button>
      </div>
      <div className="su-steps" role="group" aria-label="Pitch">
        {pa.map((p, i) => (
          <button key={p.n} type="button" aria-pressed={here === i + 1} onClick={() => goTo(i + 1)} style={{ borderTopColor: pitchColor(p.t) }}>
            <small>{p.b}-{p.k}</small><b>{data.names[p.t] ?? p.t}</b><span>{RESULTS.find(r => r.key === resultOf(p))!.short}</span>
          </button>
        ))}
        <div className="su-out">{word(pa[pa.length - 1].res)}</div>
      </div>
      <div className="su-replay">
        <figure>
          <div className="lo-row"><Seg label="Zone colour" value={metric} options={[['xwoba', 'Damage'], ['swing', 'Swings'], ['whiff', 'Misses']]} onChange={setMetric} /><Seg label="Zones from" value={only} options={[['all', 'All pitches'], ['type', data.names[cur.t] ?? cur.t]]} onChange={setOnly} /></div>
          <Throw key={`${cur.g}-${cur.a}-${cur.n}-${again}`} p={cur} prev={pa[here - 2]} asked={again > 0 || playing} label={`Pitch ${here} on ${name}'s zones, catcher's view`}>
            {cells.map(c => {
              const at = LAYOUT[c.id], x = XE[at.c], w = XE[at.c + at.w] - x, top = ZE[at.r], hgt = top - ZE[at.r + at.h]
              return (
                <g key={c.id}>
                  <rect x={x} y={-top} width={w} height={hgt} fill={fill(c.v)} stroke={C.card} strokeWidth={0.015} />
                  <text x={c.id === 'u' || c.id === 'd' ? x + 0.18 : x + w / 2} y={-top + hgt / 2 + 0.04} textAnchor="middle" fontSize={0.11} fontWeight={700} fill={c.v == null ? C.faint : C.body}>{c.v == null ? '—' : M.fmt(c.v)}</text>
                </g>
              )
            })}
            <rect x={ZX[0]} y={-ZZ[3]} width={ZX[3] - ZX[0]} height={ZZ[3] - ZZ[0]} fill="none" stroke={C.ink} strokeWidth={0.025} />
            <path d="M-0.708 -0.34H0.708V-0.24L0 -0.1L-0.708 -0.24Z" fill={C.card} stroke={C.lineStrong} strokeWidth={0.02} />
            {pa.slice(1, here - 1).map((p, i) => <path key={p.n} d={`M${pa[i].x} ${-pa[i].z}L${p.x} ${-p.z}`} stroke={C.ink} strokeWidth={0.014} strokeDasharray="0.05 0.04" />)}
            {pa.slice(0, here - 1).map((p, i) => (
              <g key={`${p.g}-${p.a}-${p.n}`} onClick={() => goTo(i + 1)}>
                <circle cx={p.x} cy={-p.z} r={0.12} fill={pitchColor(p.t)} stroke={C.card} strokeWidth={0.025} />
                <text x={p.x} y={-p.z + 0.045} textAnchor="middle" fontSize={0.13} fontWeight={800} fill="#fff" stroke={C.ink} strokeWidth={0.02} paintOrder="stroke">{p.n}</text>
              </g>
            ))}
          </Throw>
          <button type="button" className="su-again" onClick={() => setAgain(n => n + 1)}>↻ Throw pitch {here} again</button>
          <figcaption>Catcher&apos;s view. Colours are {name}&apos;s {data.season} {M.label.toLowerCase()} against {data.throws === 'R' ? 'right' : 'left'}-handers: warm above his own average ({allDen ? M.fmt(mean) : '—'}), cool below, grey where too few.{z === undefined ? ' Loading his zones…' : z === 'error' || z === null ? ' No zones on record for him.' : ''}</figcaption>
        </figure>
        <ol className="su-cards">
          {pa.slice(0, here).map((p, i) => <PitchCard key={p.n} p={p} prev={pa[i - 1]} data={data} usual={usual} isPro={isPro} open={i === here - 1} />).reverse()}
        </ol>
      </div>
      <ShowMath>
        <p>Zones are season totals, so they include games after this at-bat. Damage is xwOBA on at-bats that ended in that zone (10 or more); swings need 20 pitches, misses 10 swings.</p>
        <p>&quot;His usual&quot; is how often he throws that pitch in the same count to hitters on the same side, all season.</p>
      </ShowMath>
    </>
  )
}

/** The pitch in flight along its Statcast path, seen from behind the catcher: it leaves the hand small and grows into its real spot. */
function Throw({ p, prev, asked, label, children }: { p: SPitch; prev?: SPitch; asked: boolean; label: string; children: React.ReactNode }) {
  const PLATE = 8.5 / 12, BACK = 8, EYE = 2.5
  const path = (() => {
    if (!p.f || p.rx == null || p.rz == null || p.ext == null) return null
    const [vx, vy, vz, ax, ay, az] = p.f, y0 = 60.5 - p.ext
    const end = (-vy - Math.sqrt(vy * vy - 2 * ay * (y0 - PLATE))) / ay
    const at = (u: number) => {
      const t = u * end, y = y0 + vy * t + (ay * t * t) / 2, k = BACK / (BACK + y - PLATE)
      const x = p.rx! + vx * t + (ax * t * t) / 2, z = p.rz! + vz * t + (az * t * t) / 2
      return { x: x * k, y: -(EYE + (z - EYE) * k), k }
    }
    return { at, ms: end * 3000 } // three times slower than life
  })()
  const [u, setU] = useState(1) // share of the flight flown
  useLayoutEffect(() => {
    if (!path || (!asked && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return
    let id = 0, from = 0
    setU(0)
    const tick = (now: number) => { from ||= now; const v = Math.min(1, (now - from) / path.ms); setU(v); if (v < 1) id = requestAnimationFrame(tick) }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const now = path ? path.at(u) : { x: p.x, y: -p.z, k: 1 }
  const trail = path && Array.from({ length: 31 }, (_, i) => { const q = path.at((u * i) / 30); return `${i ? 'L' : 'M'}${q.x.toFixed(3)} ${q.y.toFixed(3)}` }).join('')
  return (
    <div className="su-view">
      <svg viewBox={VIEW.join(' ')} role="img" aria-label={label}>
        {children}
        <g pointerEvents="none">
          {trail && <path d={trail} fill="none" stroke={pitchColor(p.t)} strokeWidth={0.05} strokeLinecap="round" strokeOpacity={0.7} />}
          {u >= 1 && prev && <path d={`M${prev.x} ${-prev.z}L${p.x} ${-p.z}`} stroke={C.ink} strokeWidth={0.014} strokeDasharray="0.05 0.04" />}
        </g>
      </svg>
      <Ball3D p={p} view={VIEW} x={now.x} y={now.y} d={0.36 * Math.max(0.3, now.k)} n={u >= 1 ? p.n : undefined} />
    </div>
  )
}

function PitchCard({ p, prev, data, usual, isPro, open }: { p: SPitch; prev?: SPitch; data: SetupData; usual: ReturnType<typeof usualMix>; isPro: boolean; open: boolean }) {
  const e = usual.get(countKey(p))!, share = Math.round((100 * (e.t.get(p.t) ?? 0)) / e.n)
  const zone = zoneOf(p.x, p.z)
  const res = resultOf(p), timing = timingOf(p, data.depth)
  const dv = prev?.velo != null && p.velo != null ? p.velo - prev.velo : null
  const down = prev ? (prev.z - p.z) * 12 : 0, across = prev ? Math.abs(p.x - prev.x) * 12 : 0
  return (
    <li className={open ? 'open' : ''}>
      {prev && <p className="su-then">Then{dv != null && ` ${Math.abs(dv).toFixed(1)} mph ${dv < 0 ? 'slower' : 'faster'},`} {Math.abs(down).toFixed(0)} in {down >= 0 ? 'lower' : 'higher'} and {across.toFixed(0)} in across</p>}
      <header><i style={{ background: pitchColor(p.t) }} /><b>{p.n}. {data.names[p.t] ?? p.t}</b><span>{p.velo?.toFixed(1) ?? '—'} mph</span><small>{p.b}-{p.k}</small></header>
      <p><b>{RESULTS.find(r => r.key === res)!.label}</b>{zone && `, ${zoneName(zone, data.throws, p.s)}`}{res === 'inPlay' && p.ev != null && `, ${p.ev.toFixed(0)} mph off the bat`}</p>
      {open && <>
        <div className="su-usual"><span>His usual in {p.b}-{p.k}</span><span className="lo-bar"><i style={{ width: `${share}%`, background: pitchColor(p.t) }} /></span><b>{share}%</b><small>of {e.n}</small></div>
        {isPro ? (p.sw ? (
          <p className="su-swing">
            {timing ? <><b>{TIMING_WORD[timing.key]}</b> (met it {Math.abs(timing.depth).toFixed(0)} in {timing.depth >= 0 ? 'farther out front' : 'deeper'} than usual). </> : null}
            {p.sw.bs != null && `Bat speed ${p.sw.bs.toFixed(0)} mph. `}{p.sw.miss != null && `Missed by ${p.sw.miss.toFixed(1)} in. `}{res !== 'whiff' && p.la != null && `Came off at ${p.la.toFixed(0)}°.`}
          </p>
        ) : null) : ['whiff', 'foulGround', 'foulAir', 'foulOther', 'inPlay'].includes(res) && <p className="su-swing">Where he met it, bat speed and miss distance are Pro.</p>}
        <a href={`/api/mlb/pitch-video?gamePk=${p.g}&ab=${p.a}&pn=${p.n}`} target="_blank" rel="noreferrer">Watch the pitch ↗</a>
      </>}
    </li>
  )
}
