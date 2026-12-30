'use client'

// src/components/lab-profile/SetupTable.tsx (Pro): "All the data" (George, 2026-12-23). The raw numbers behind AB Setup: every
// combination of pitches he has used to set up an at-bat, counted, and every pitch on its own row. Counting only, nothing modelled.

import { useMemo, useState } from 'react'
import type { SetupData } from '@/lib/lab-profile/setup'
import { zoneName, zoneOf } from '@/lib/pitching-lab/zones17'
import { RESULTS, TIMING_WORD, atBats, resultOf, timingOf, type SPitch } from './setupMath'
import { Seg, ShowMath } from './locationUi'
import { ordinalInning } from './SetupReplay'

const PAGE = 50, THIN = 10 // a combination seen fewer times than this is greyed
type Cell = string | number | null
type Col = { key: string; label: string; fmt?: (v: number) => string; text?: boolean }
type Row = { id: string; cells: Record<string, Cell>; thin?: boolean }
type Split = 'place' | 'result' | 'count' | 'side'
const SPLITS: [Split, string][] = [['place', 'Location'], ['result', 'Results before'], ['count', 'Count'], ['side', 'Batter side']]
const nice = (r: string) => r.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
const pct = (v: number) => `${Math.round(v)}%`
const SWUNG = ['whiff', 'foulGround', 'foulAir', 'foulOther', 'inPlay']

function Table({ cols, rows, sortBy }: { cols: Col[]; rows: Row[]; sortBy: string }) {
  const [sort, setSort] = useState<{ key: string; down: boolean }>({ key: sortBy, down: true })
  const [page, setPage] = useState(0)
  const sorted = useMemo(() => {
    const key = cols.some(c => c.key === sort.key) ? sort.key : sortBy
    return [...rows].sort((a, b) => {
      const x = a.cells[key], y = b.cells[key]
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1 // blanks last, either way
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
      return sort.down ? -d : d
    })
  }, [rows, sort, cols, sortBy])
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE)), at = Math.min(page, pages - 1)
  return (
    <>
      <p className="lo-note"><b>{rows.length.toLocaleString('en-US')} rows.</b> Tap a heading to sort. Swipe or scroll sideways for more columns →</p>
      <div className="su-scroll">
        <table>
          <thead><tr>{cols.map(c => <th key={c.key} className={c.text ? 'txt' : undefined} aria-sort={sort.key === c.key ? (sort.down ? 'descending' : 'ascending') : undefined}>
            <button type="button" onClick={() => { setSort(s => ({ key: c.key, down: s.key === c.key ? !s.down : true })); setPage(0) }}>{c.label}{sort.key === c.key ? (sort.down ? ' ↓' : ' ↑') : ''}</button></th>)}</tr></thead>
          <tbody>
            {sorted.slice(at * PAGE, (at + 1) * PAGE).map(r => (
              <tr key={r.id} className={r.thin ? 'thin' : undefined}>
                {cols.map(c => { const v = r.cells[c.key]; return <td key={c.key} className={c.text ? 'txt' : undefined}>{v == null || v === '' ? '—' : typeof v === 'number' && c.fmt ? c.fmt(v) : v}</td> })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="lo-note">Nothing for these choices.</p>}
      <div className="su-nav">
        <button type="button" disabled={at === 0} onClick={() => setPage(at - 1)}>‹ Previous</button>
        <span>Page {at + 1} of {pages}</span>
        <button type="button" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>Next ›</button>
      </div>
    </>
  )
}

export default function SetupTable({ data }: { data: SetupData }) {
  const lists = useMemo(() => atBats(data.pitches), [data])
  const [mode, setMode] = useState<'combos' | 'pitches'>('combos')
  const [len, setLen] = useState<2 | 3 | 4 | 0>(2) // 0: the whole at-bat
  const [split, setSplit] = useState<Set<Split>>(new Set())
  const [side, setSide] = useState<'all' | 'R' | 'L'>('all')
  const [bid, setBid] = useState(0)
  const [first, setFirst] = useState('any')
  const types = [...data.pitches.reduce((m, p) => m.set(p.t, (m.get(p.t) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([t]) => t)
  const hitters = useMemo(() => [...new Set(data.pitches.map(p => p.bid))].map(id => ({ id, name: data.hitters[id] ?? `Hitter ${id}` })).sort((a, b) => a.name.localeCompare(b.name)), [data])
  const name = (p: SPitch) => data.names[p.t] ?? p.t
  const place = (p: SPitch) => { const z = zoneOf(p.x, p.z); return z ? zoneName(z, data.throws, p.s) : '—' }
  const result = (p: SPitch) => RESULTS.find(r => r.key === resultOf(p))!.label
  const own = lists.filter(l => (side === 'all' || l[0].s === side) && (!bid || l[0].bid === bid))

  const combos = useMemo(() => {
    type G = { setup: string; cells: Record<string, Cell>; end: SPitch[]; pa: string[] }
    const groups = new Map<string, G>(), before = new Map<string, number>()
    const part = (p: SPitch, last: boolean) => [name(p), split.has('place') ? place(p) : '', split.has('result') && !last ? result(p) : ''].filter(Boolean).join(', ')
    for (const l of own) {
      const size = len || l.length
      for (let i = 0; i + size <= l.length; i++) {
        const seq = l.slice(i, i + size)
        if (seq.some((p, k) => k && p.n !== seq[k - 1].n + 1) || (!len && seq[0].n !== 1) || (first !== 'any' && seq[0].t !== first)) continue
        const end = seq[seq.length - 1]
        const extra = { count: split.has('count') ? `${end.b}-${end.k}` : '', side: split.has('side') ? (end.s === 'R' ? 'Right' : 'Left') : '' }
        const parts = seq.map((p, k) => part(p, k === seq.length - 1))
        const setup = [...parts.slice(0, -1), extra.count, extra.side, size].join('|'), key = [setup, parts[parts.length - 1]].join('>')
        before.set(setup, (before.get(setup) ?? 0) + 1)
        const g = groups.get(key) ?? { setup, cells: { seq: parts.join('  →  '), ...extra, len: size }, end: [], pa: [] }
        g.end.push(end); g.pa.push(l[l.length - 1] === end ? end.res : '')
        groups.set(key, g)
      }
    }
    return [...groups].map(([id, g]): Row => {
      const n = g.end.length, of = (keys: string[]) => (100 * g.end.filter(p => keys.includes(resultOf(p))).length) / n
      const swings = g.end.filter(p => SWUNG.includes(resultOf(p))), ev = g.end.filter(p => resultOf(p) === 'inPlay' && p.ev != null)
      return {
        id, thin: n < THIN,
        cells: {
          ...g.cells, n, share: (100 * n) / before.get(g.setup)!, strike: of(['called', ...SWUNG]), swing: of(SWUNG),
          miss: swings.length ? (100 * swings.filter(p => resultOf(p) === 'whiff').length) / swings.length : null,
          called: of(['called']), foul: of(['foulGround', 'foulAir', 'foulOther']), play: of(['inPlay']), ball: of(['ball']),
          ev: ev.length ? ev.reduce((s, p) => s + p.ev!, 0) / ev.length : null,
          k: g.pa.filter(r => r.startsWith('strikeout')).length, bb: g.pa.filter(r => r === 'walk').length,
          hit: g.pa.filter(r => ['single', 'double', 'triple', 'home_run'].includes(r)).length, hr: g.pa.filter(r => r === 'home_run').length,
        },
      }
    })
  }, [lists, len, split, side, bid, first, data]) // eslint-disable-line react-hooks/exhaustive-deps

  const pitches = useMemo(() => (mode !== 'pitches' ? [] : own.flatMap(l => l.map((p, i): Row | null => {
    if (first !== 'any' && l[0].t !== first) return null
    const prev = i && l[i - 1].n === p.n - 1 ? l[i - 1] : undefined, t = timingOf(p, data.depth)
    return {
      id: `${p.g}-${p.a}-${p.n}`,
      cells: {
        date: p.d, hitter: data.hitters[p.bid] ?? `Hitter ${p.bid}`, side: p.s, inn: p.inn, n: p.n, count: `${p.b}-${p.k}`, pitch: name(p),
        velo: p.velo, spin: p.sr ?? null, place: place(p), x: p.x * 12, z: p.z * 12, result: result(p), swing: t ? TIMING_WORD[t.key] : null,
        ev: p.ev, la: p.la, prev: prev ? name(prev) : null, prevPlace: prev ? place(prev) : null, prevResult: prev ? result(prev) : null,
        dv: prev?.velo != null && p.velo != null ? p.velo - prev.velo : null, pa: nice(l[l.length - 1].res),
      },
    }
  })).filter((r): r is Row => r != null)), [mode, lists, side, bid, first, data]) // eslint-disable-line react-hooks/exhaustive-deps

  const comboCols: Col[] = [
    { key: 'seq', label: len ? 'Pitches in order' : 'The whole at-bat', text: true },
    ...(split.has('count') ? [{ key: 'count', label: 'Count on last' }] : []), ...(split.has('side') ? [{ key: 'side', label: 'Batter side' }] : []),
    ...(!len ? [{ key: 'len', label: 'Pitches' }] : []),
    { key: 'n', label: 'Times' }, { key: 'share', label: 'Share after that lead-up', fmt: pct },
    { key: 'strike', label: 'Strike', fmt: pct }, { key: 'swing', label: 'Swing', fmt: pct }, { key: 'miss', label: 'Miss per swing', fmt: pct },
    { key: 'called', label: 'Called', fmt: pct }, { key: 'foul', label: 'Foul', fmt: pct }, { key: 'play', label: 'In play', fmt: pct }, { key: 'ball', label: 'Ball', fmt: pct },
    { key: 'ev', label: 'Exit mph', fmt: v => v.toFixed(1) }, { key: 'k', label: 'K' }, { key: 'bb', label: 'BB' }, { key: 'hit', label: 'Hits' }, { key: 'hr', label: 'HR' },
  ]
  const one = (v: number) => v.toFixed(1)
  const pitchCols: Col[] = [
    { key: 'date', label: 'Date', text: true }, { key: 'hitter', label: 'Hitter', text: true }, { key: 'side', label: 'Side' },
    { key: 'inn', label: 'Inning', fmt: ordinalInning }, { key: 'n', label: 'Pitch of PA' }, { key: 'count', label: 'Count' }, { key: 'pitch', label: 'Pitch', text: true },
    { key: 'velo', label: 'mph', fmt: one }, { key: 'spin', label: 'Spin rpm', fmt: v => String(Math.round(v)) }, { key: 'place', label: 'Location', text: true },
    { key: 'x', label: 'Across, in', fmt: one }, { key: 'z', label: 'Height, in', fmt: one }, { key: 'result', label: 'Result', text: true }, { key: 'swing', label: 'Swing timing' },
    { key: 'ev', label: 'Exit mph', fmt: one }, { key: 'la', label: 'Launch °', fmt: v => String(Math.round(v)) },
    { key: 'prev', label: 'Pitch before', text: true }, { key: 'prevPlace', label: 'Where it was', text: true }, { key: 'prevResult', label: 'What it did', text: true },
    { key: 'dv', label: 'mph change', fmt: v => `${v > 0 ? '+' : ''}${v.toFixed(1)}` }, { key: 'pa', label: 'At-bat ended', text: true },
  ]
  const toggle = (k: Split) => setSplit(s => { const next = new Set(s); if (next.has(k)) next.delete(k); else next.add(k); return next })
  const view = [mode, len, [...split].join(), side, bid, first].join() // a new choice starts the table again at page 1

  return (
    <>
      <div className="lo-row"><Seg label="Rows" value={mode} options={[['combos', 'Every combination'], ['pitches', 'Every pitch']]} onChange={setMode} /></div>
      <div className="lo-row">
        {mode === 'combos' && <label className="su-pick">Sequence <select value={len} onChange={e => setLen(Number(e.target.value) as 2 | 3 | 4 | 0)}><option value={2}>2 pitches</option><option value={3}>3 pitches</option><option value={4}>4 pitches</option><option value={0}>Whole at-bat</option></select></label>}
        <label className="su-pick">Starts with <select value={first} onChange={e => setFirst(e.target.value)}><option value="any">any pitch</option>{types.map(t => <option key={t} value={t}>{data.names[t] ?? t}</option>)}</select></label>
        <label className="su-pick">Hitter <select value={bid} onChange={e => setBid(Number(e.target.value))}><option value={0}>all hitters</option>{hitters.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
        <Seg label="Batter side" value={side} options={[['all', 'Both sides'], ['R', 'vs RHB'], ['L', 'vs LHB']]} onChange={setSide} />
      </div>
      {mode === 'combos' && (
        <div className="su-split" role="group" aria-label="Split the combinations by">
          <span>Split by</span>
          {SPLITS.map(([k, t]) => <button key={k} type="button" aria-pressed={split.has(k)} onClick={() => toggle(k)}>{t}</button>)}
        </div>
      )}
      <Table key={view} cols={mode === 'combos' ? comboCols : pitchCols} rows={mode === 'combos' ? combos : pitches} sortBy={mode === 'combos' ? 'n' : 'date'} />
      <ShowMath>
        <p>A <b>combination</b> is that many pitches in a row in one at-bat, counted every time it happened, so a long at-bat holds several. A gap in the pitch data breaks the run.</p>
        <p>Strike to Ball describe the <b>last</b> pitch of the combination. Miss is per swing; the others are per pitch. K, BB, hits and HR count only when that last pitch ended the at-bat.</p>
        <p><b>Share after that lead-up</b> is how often the last pitch followed the same earlier ones. Greyed rows happened fewer than {THIN} times. Swing timing is our estimate, as explained on Read the swing.</p>
      </ShowMath>
    </>
  )
}
