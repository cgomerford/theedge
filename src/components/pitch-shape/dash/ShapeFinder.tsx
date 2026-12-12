'use client'

// src/components/pitch-shape/dash/ShapeFinder.tsx
//
// Shape finder (v4 dashboard; George, 2026-12-09: "can you find a shape for an arm angle and a velo"). Choose an arm-angle band and a speed range; it ranks the 2 in x 2 in
// shapes that league pitches thrown from that slot at that speed have produced the best results with, on the chosen measure, and outlines the top five on the map.
//
// Data: pitch_shape_bins (league 2024 on), the only table with speed and arm angle on every row. It carries whiffs, called strikes + whiffs, ground balls, hard-hit and xwOBA on
// contact, so those are the measures offered. AVG, SLG, wOBA, xwOBA on all PA and runs saved need a results table with speed and arm angle, which does not exist yet; the
// note under the list says so rather than borrowing a number from a table without the filter. Every cell has to clear its own gate; nothing is guessed.
import { useEffect, useMemo, useState } from 'react'
import { FINDER_VELO, type FinderPack } from './dashCharts'

type Key = 'whiff' | 'csw' | 'xwcon' | 'gb' | 'hh'
/**
 * Ranking uses the Empirical Bayes shrink (CLAUDE.md §10.4): R = n / (n + M), ranked on R·rate + (1 − R)·(all pitches from this slot and speed), so a fringe shape with
 * barely enough swings cannot top the list on noise. M values are working placeholders George has still to set (whiffs reuse the lab's GAP_M of 100 swings).
 */
const SHRINK_M: Record<Key, number> = { whiff: 100, csw: 300, xwcon: 100, gb: 100, hh: 100 }
const METRICS: Record<Key, { label: string; short: string; lowerBetter: boolean; gate: number; unit: string; fmt: (v: number) => string }> = {
  whiff: { label: 'Whiffs per swing', short: 'whiffs', lowerBetter: false, gate: 100, unit: 'swings', fmt: v => `${(100 * v).toFixed(1)}%` },
  csw: { label: 'Called strikes + whiffs', short: 'CSW', lowerBetter: false, gate: 300, unit: 'pitches', fmt: v => `${(100 * v).toFixed(1)}%` },
  xwcon: { label: 'xwOBA on contact (lower)', short: 'xwOBA con', lowerBetter: true, gate: 40, unit: 'balls in play', fmt: v => v.toFixed(3).replace(/^0/, '') },
  gb: { label: 'Ground balls', short: 'ground balls', lowerBetter: false, gate: 40, unit: 'balls in play', fmt: v => `${(100 * v).toFixed(1)}%` },
  hh: { label: 'Hard-hit (lower)', short: 'hard-hit', lowerBetter: true, gate: 40, unit: 'balls in play', fmt: v => `${(100 * v).toFixed(1)}%` },
}
export type FinderCell = { hb: number; ivb: number; half: number; rank: number }
type Agg = { ivbBin: number; hbBin: number; p: number; s: number; w: number; csw: number; bbe: number; gb: number; hh: number; xw: number }

const rate = (a: Agg, k: Key): { v: number | null; n: number } => {
  if (k === 'whiff') return { v: a.s >= METRICS.whiff.gate ? a.w / a.s : null, n: a.s }
  if (k === 'csw') return { v: a.p >= METRICS.csw.gate ? a.csw / a.p : null, n: a.p }
  const ok = a.bbe >= METRICS[k].gate
  return { v: ok ? (k === 'gb' ? a.gb : k === 'hh' ? a.hh : a.xw / 1000) / a.bbe : null, n: a.bbe }
}
const n0 = (v: number) => v.toLocaleString('en-US')

export default function ShapeFinder({ pack, defaults, onCells, onChoose }: {
  pack: FinderPack; defaults: { slot: number | null; velo: number | null }
  onCells: (c: FinderCell[]) => void; onChoose: (hb: number, ivb: number) => void
}) {
  // arm-angle bands that hold pitches, with their totals
  const slots = useMemo(() => {
    const m = new Map<number, number>()
    for (const r of pack.rows) m.set(r[0], (m.get(r[0]) ?? 0) + r[4])
    return [...m.entries()].filter(([, p]) => p >= 300).sort((a, b) => a[0] - b[0])
  }, [pack])
  const busiest = slots.reduce((a, b) => (b[1] > a[1] ? b : a), slots[0] ?? [0, 0])[0]
  const [slot, setSlot] = useState<number>(defaults.slot != null && slots.some(s => s[0] === defaults.slot) ? defaults.slot : busiest)
  const velos = useMemo(() => {
    const m = new Map<number, number>()
    for (const r of pack.rows) if (r[0] === slot) m.set(r[1], (m.get(r[1]) ?? 0) + r[4])
    return [...m.entries()].filter(([, p]) => p >= 100).sort((a, b) => a[0] - b[0])
  }, [pack, slot])
  const vBusy = velos.reduce((a, b) => (b[1] > a[1] ? b : a), velos[0] ?? [0, 0])[0]
  const vCentre = defaults.velo != null && velos.some(v => v[0] === defaults.velo) ? defaults.velo : vBusy
  const [lo, setLo] = useState<number>(vCentre - FINDER_VELO)
  const [hi, setHi] = useState<number>(vCentre + FINDER_VELO)
  const [k, setK] = useState<Key>('whiff')
  // a new slot keeps the speed range only if the slot has pitches in it
  useEffect(() => {
    if (!velos.length) return
    if (!velos.some(v => v[0] >= lo && v[0] <= hi)) { setLo(vBusy - FINDER_VELO); setHi(vBusy + FINDER_VELO) }
  }, [velos, vBusy, lo, hi])

  const { cells, all, total } = useMemo(() => {
    const by = new Map<string, Agg>()
    const all: Agg = { ivbBin: 0, hbBin: 0, p: 0, s: 0, w: 0, csw: 0, bbe: 0, gb: 0, hh: 0, xw: 0 }
    for (const r of pack.rows) {
      if (r[0] !== slot || r[1] < lo || r[1] > hi) continue
      const key = `${r[2]}|${r[3]}`
      const a = by.get(key) ?? (by.set(key, { ivbBin: r[2], hbBin: r[3], p: 0, s: 0, w: 0, csw: 0, bbe: 0, gb: 0, hh: 0, xw: 0 }), by.get(key)!)
      for (const t of [a, all]) { t.p += r[4]; t.s += r[5]; t.w += r[6]; t.csw += r[7]; t.bbe += r[8]; t.gb += r[9]; t.hh += r[10]; t.xw += r[11] }
    }
    const m = METRICS[k], base = rate(all, k).v
    const scored = [...by.values()].map(a => ({ a, ...rate(a, k) })).filter((x): x is { a: Agg; v: number; n: number } => x.v != null)
      .map(x => { const R = x.n / (x.n + SHRINK_M[k]); return { ...x, R, reg: base == null ? x.v : R * x.v + (1 - R) * base } })
    scored.sort((x, y) => (m.lowerBetter ? x.reg - y.reg : y.reg - x.reg))
    return { cells: scored, all, total: by.size }
  }, [pack, slot, lo, hi, k])

  const top = cells.slice(0, 5)
  const base = rate(all, k)
  useEffect(() => {
    onCells(top.map((c, i) => ({ hb: c.a.hbBin * pack.binHb, ivb: c.a.ivbBin * pack.binIvb, half: pack.binHb / 2, rank: i + 1 })))
    // top is derived from cells; depending on cells keeps the outline in step with the list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cells, onCells, pack])
  const m = METRICS[k]
  const veloOpts = velos.map(v => v[0])

  return (
    <div className="psd-sf">
      <div className="psd-sf-ctl">
        <label>Arm angle
          <select value={slot} onChange={e => setSlot(Number(e.target.value))}>
            {slots.map(([s, p]) => <option key={s} value={s}>{s}–{s + 9}° · {n0(p)} pitches</option>)}
          </select>
        </label>
        <label>From
          <select value={lo} onChange={e => { const v = Number(e.target.value); setLo(v); if (v > hi) setHi(v) }}>
            {veloOpts.map(v => <option key={v} value={v}>{v} mph</option>)}
          </select>
        </label>
        <label>To
          <select value={hi} onChange={e => { const v = Number(e.target.value); setHi(v); if (v < lo) setLo(v) }}>
            {veloOpts.map(v => <option key={v} value={v}>{v + FINDER_VELO - 1} mph</option>)}
          </select>
        </label>
        <label>Ranked by
          <select value={k} onChange={e => setK(e.target.value as Key)}>
            {(Object.keys(METRICS) as Key[]).map(x => <option key={x} value={x}>{METRICS[x].label}</option>)}
          </select>
        </label>
      </div>
      <p className="psd-note">
        {n0(all.p)} league pitches from {slot}–{slot + 9}° at {lo}–{hi + FINDER_VELO - 1} mph, in {total} shapes of 2 × 2 in; {cells.length} clear {m.gate} {m.unit}.
        {' '}All of them together: <b>{base.v == null ? '—' : m.fmt(base.v)}</b> {m.short} ({n0(base.n)} {m.unit}).
      </p>
      {top.length === 0 ? <p className="psd-note">No shape from this slot and speed clears {m.gate} {m.unit}. Widen the speed range; nothing is estimated in its place.</p> : (
        <ol className="psd-sf-list">
          {top.map((c, i) => {
            const ivb = c.a.ivbBin * pack.binIvb, hb = c.a.hbBin * pack.binHb
            const d = base.v == null ? null : c.v - base.v
            return (
              <li key={`${c.a.ivbBin}|${c.a.hbBin}`}>
                <button type="button" onClick={() => onChoose(hb, ivb)} aria-label={`Show ${ivb} in ride, ${hb} in run on the map`}>
                  <span className="rk">{i + 1}</span>
                  <span className="sh"><b>{ivb - 1} to {ivb + 1} in ride</b><small>{hb - 1} to {hb + 1} in run · {(100 * c.a.p) / Math.max(1, all.p) < 1 ? 'under 1' : Math.round((100 * c.a.p) / Math.max(1, all.p))}% of these pitches · R {c.R.toFixed(2)}, shrunk {m.fmt(c.reg)}</small></span>
                  <span className="vl"><b>{m.fmt(c.v)}</b><small>{d == null ? '' : `${d >= 0 ? '+' : '−'}${k === 'xwcon' ? Math.abs(d).toFixed(3).replace(/^0/, '') : `${Math.abs(100 * d).toFixed(1)} pts`} vs all · `}{n0(c.n)} {m.unit === 'balls in play' ? 'BIP' : m.unit}</small></span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
      <p className="psd-note">Ranked after the sample shrink (R = n / (n + M), M = {SHRINK_M[k]} {m.unit}, a working number); the big number is the raw rate. Outlined and numbered on the map. Tap a row to move the map there. League shape bins, 2024 on, lefties mirrored. AVG, SLG, wOBA and runs saved are not offered here: the results table with those has no speed or arm angle, so they cannot be split this way yet.</p>
    </div>
  )
}
