'use client'

// src/components/pitch-shape/dash/PlayerCompare.tsx
//
// Compare view for the Pitchers tab. The question: these pitchers throw the same pitch with the same hand; do they get there with the same shape, and what has each got out of it?
// Two to four pitchers sit side by side: a ride/run map with one ring each (the picture of "same shape"), then one table with a column per pitcher and a league column.
// Descriptive only. Every results cell carries its sample in the rows above it; a cell from a thin sample is shown (never hidden or invented) in grey with a "thin" tag, and it is
// never marked as the best in its row. Shape rows (speed, ride, run, arm angle) are never marked because neither end is better.
import { useMemo, useState } from 'react'
import type { Board, BoardRow } from '@/lib/pitch-shape/results'
import { GATE } from '@/lib/pitch-shape/results-math'
import PlayerPhoto from '@/components/pitch-shape/PlayerPhoto'
import CompareMap from './CompareMap'
import { C } from '@/components/team/ui'

const COLORS = ['#FF5722', '#2F6DB5', '#1D9E75', '#8A4FBF']
const signed = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`
const pct = (v: number) => `${(v * 100).toFixed(1)}%`
const ROLE: Record<string, string> = { starter: 'Starter', closer: 'Closer', setup: 'Setup', reliever: 'Reliever' }
const mean = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }

type Cell = { v: number | null; thin?: boolean }
type Line = { label: string; unit?: string; get: (r: BoardRow) => Cell; fmt: (v: number) => string; league?: (b: Board) => number | null; best?: boolean; group?: string; diff?: (d: number) => string }
// his own sample is thin when the gated figure is missing (under the 300-pitch / 40-swing gate) or the board flags him small; the raw figure is then shown, tagged
const ownWhiff = (r: BoardRow): Cell => (r.own.whiff != null ? { v: r.own.whiff, thin: r.small } : { v: r.ownRaw.whiff, thin: r.ownRaw.whiff != null })
const shapeWhiff = (r: BoardRow): Cell => (r.shape.whiff != null ? { v: r.shape.whiff } : { v: r.shapeRaw.whiff, thin: r.shapeRaw.whiff != null })
const ownSaved = (r: BoardRow): Cell => (r.own.saved != null ? { v: r.own.saved, thin: r.small } : { v: r.ownRaw.saved, thin: r.ownRaw.saved != null })

const LINES: Line[] = [
  { group: 'The sample', label: 'Pitches in his shape', get: r => ({ v: r.pitches }), fmt: v => v.toLocaleString('en-US'), diff: d => signed(d, 0) },
  { label: 'Pitches behind his results', get: r => ({ v: r.ownRaw.n.rv, thin: r.ownRaw.n.rv < GATE.rvPitches }), fmt: v => v.toLocaleString('en-US'), diff: d => signed(d, 0) },
  { label: 'Swings behind his whiffs', get: r => ({ v: r.ownRaw.n.swings, thin: r.ownRaw.n.swings < GATE.swings }), fmt: v => v.toLocaleString('en-US'), diff: d => signed(d, 0) },
  { group: 'His shape', label: 'Speed (mph)', get: r => ({ v: r.velo }), fmt: v => v.toFixed(1), diff: d => signed(d, 1), league: b => mean(b.rows.map(r => r.velo)) },
  { label: 'Ride (in)', get: r => ({ v: r.ivb }), fmt: v => v.toFixed(1), diff: d => signed(d, 1), league: b => mean(b.rows.map(r => r.ivb)) },
  { label: 'Run (in, arm side +)', get: r => ({ v: r.hb }), fmt: v => v.toFixed(1), diff: d => signed(d, 1), league: b => mean(b.rows.map(r => r.hb)) },
  { label: 'Arm angle (°)', get: r => ({ v: r.slot }), fmt: v => String(Math.round(v)), diff: d => signed(d, 0), league: b => mean(b.rows.map(r => r.slot)) },
  { group: 'What it has done this season (+ runs saved is better for the pitcher)', label: 'Own whiffs per swing', get: ownWhiff, fmt: pct, diff: d => `${signed(d * 100, 1)} pts`, league: b => b.league.whiff, best: true },
  { label: 'Own runs saved per 100', get: ownSaved, fmt: v => signed(v), diff: d => signed(d), best: true },
  { group: 'What league pitches of his shape have done', label: 'Whiffs per swing', get: shapeWhiff, fmt: pct, diff: d => `${signed(d * 100, 1)} pts`, league: b => b.league.whiff },
  { label: 'Runs saved per 100', get: r => ({ v: r.shape.saved ?? r.shapeRaw.saved, thin: r.shape.saved == null && r.shapeRaw.saved != null }), fmt: v => signed(v), diff: d => signed(d) },
  { label: 'Own minus shape, runs per 100', get: r => ({ v: r.gap, thin: r.small }), fmt: v => signed(v), diff: d => signed(d), best: true },
]

export default function PlayerCompare({ board, ids, lc, hand, onToggle, onOpen, max }: {
  board: Board | null; ids: number[]; lc: string; hand: string; onToggle: (id: number) => void; onOpen: (id: number) => void; max: number
}) {
  const [q, setQ] = useState('')
  const rows = ids.map(id => board?.rows.find(r => r.pitcherId === id)).filter((r): r is BoardRow => !!r)
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!board || t.length < 2) return []
    return board.rows.filter(r => !ids.includes(r.pitcherId) && r.name.toLowerCase().includes(t)).slice(0, 6)
  }, [board, q, ids])
  const full = ids.length >= max
  const two = rows.length === 2
  const who = `${hand === 'L' ? 'left' : 'right'}-handed ${lc}s`
  const search = (
    <div className="pcmp-search">
      <input value={q} onChange={e => setQ(e.target.value)} placeholder={`Find a pitcher who throws a ${lc}…`} aria-label="Search pitchers to bring in" disabled={full}
        style={{ width: '100%', minHeight: 44, padding: '0 12px', border: `1px solid ${C.line}`, borderRadius: 6, fontSize: 14, fontFamily: 'inherit', background: '#fff' }} />
      {hits.length > 0 && (
        <div style={{ position: 'absolute', top: 48, left: 0, right: 0, zIndex: 5, background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6 }}>
          {hits.map(h => <button key={h.pitcherId} type="button" onClick={() => { onToggle(h.pitcherId); setQ('') }} style={{ display: 'block', width: '100%', textAlign: 'left', minHeight: 44, border: 0, borderBottom: `1px solid ${C.soft}`, background: '#fff', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, padding: '0 12px' }}><b>{h.name}</b> <span style={{ color: C.mute }}>{h.teamAbbr} · {h.pitches.toLocaleString('en-US')} pitches</span></button>)}
        </div>
      )}
      {full && <div style={{ fontSize: 12, color: C.mute, marginTop: 4 }}>Four is the most. Remove one to bring in another.</div>}
    </div>
  )
  const css = `.pcmp-search{position:relative;max-width:420px;margin-bottom:12px}
.pcmp-grid{display:grid;grid-template-columns:minmax(260px,360px) minmax(0,1fr);gap:20px;align-items:start}
.pcmp-map{position:sticky;top:72px}
@media(max-width:900px){.pcmp-map{position:static}}
@media(max-width:900px){.pcmp-grid{grid-template-columns:1fr}}
.pcmp{overflow-x:auto;scroll-snap-type:x proximity}
.pcmp table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:14px;font-variant-numeric:tabular-nums}
.pcmp th,.pcmp td{padding:10px 12px;text-align:right;border-bottom:1px solid ${C.line};scroll-snap-align:start}
.pcmp .pc-lab{text-align:left;position:sticky;left:0;background:#fff;z-index:1;color:${C.body};font-weight:600;white-space:normal;line-height:1.3;overflow-wrap:anywhere}
.pcmp .pc-c0{width:240px}
.pcmp .pc-lg{color:${C.mute};background:${C.sand}}
.pcmp .pc-grp td{background:${C.sand};text-align:left;font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${C.mute};padding:6px 12px}
.pcmp .pc-best{color:${C.ink};font-weight:800;box-shadow:inset 0 -3px 0 ${C.orange}}
.pcmp .pc-thin{color:${C.faint}}
.pcmp .pc-tag{display:block;font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${C.faint}}
@media(max-width:520px){.pcmp .pc-c0{width:132px}.pcmp th,.pcmp td{padding:8px}.pcmp .pc-lab{font-size:13px}}`
  if (rows.length < 2) {
    return (
      <div>
        <style>{css}</style>
        {search}
        <div style={{ fontSize: 14, color: C.body, background: C.soft, borderRadius: 6, padding: '14px 16px', lineHeight: 1.55 }}>
          <b style={{ color: C.ink }}>{rows.length === 0 ? 'Nobody chosen yet.' : `${rows[0].name} is chosen. One more to compare.`}</b> Search above, or press <b>Compare</b> on pitchers in the Pitchers table. Two to {max} {who} line up here, side by side. A board holds one pitch and one hand, so a pitcher from the other side is not listed.
        </div>
      </div>
    )
  }
  return (
    <div>
      <style>{css}</style>
      <p style={{ margin: '0 0 10px', fontSize: 13.5, color: C.body, lineHeight: 1.5, maxWidth: 900 }}>
        {rows.length} {who}. Do they get there with the same shape, and what has each got out of it? <b style={{ color: C.ink }}>Own minus shape</b> is his own runs saved per 100 pitches less what league {lc}s with his shape saved.
      </p>
      {search}
      <div className="pcmp-grid">
        <div className="pcmp-map">
          {board && <CompareMap board={board} rows={rows} colors={COLORS} lc={lc} />}
        </div>
        <div className="pcmp">
          <table style={{ minWidth: 132 + (rows.length + 1 + (two ? 1 : 0)) * 118 }}>
            <colgroup><col className="pc-c0" />{rows.map(r => <col key={r.pitcherId} />)}{two && <col />}<col /></colgroup>
            <thead>
              <tr>
                <th className="pc-lab" style={{ borderBottom: `2px solid ${C.ink}` }} />
                {rows.map((r, i) => (
                  <th key={r.pitcherId} style={{ borderBottom: `2px solid ${C.ink}`, verticalAlign: 'bottom', minWidth: 118 }}>
                    <button type="button" onClick={() => onOpen(r.pitcherId)} style={{ all: 'unset', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3, minHeight: 44 }}>
                      <PlayerPhoto id={r.pitcherId} size={40} />
                      <b style={{ color: COLORS[i % COLORS.length], fontSize: 14 }}>{r.name}</b>
                      <span style={{ color: C.mute, fontSize: 12, fontWeight: 600 }}>{r.teamAbbr}{r.role ? ` · ${ROLE[r.role]}` : ''}</span>
                    </button>
                    <button type="button" onClick={() => onToggle(r.pitcherId)} aria-label={`Remove ${r.name} from the comparison`} style={{ minHeight: 44, minWidth: 44, border: 0, background: 'none', color: C.mute, fontWeight: 700, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>Remove</button>
                  </th>
                ))}
                {two && <th style={{ borderBottom: `2px solid ${C.ink}`, verticalAlign: 'bottom' }}>Difference<span className="pc-tag">{rows[0].name.split(' ').slice(-1)[0]} − {rows[1].name.split(' ').slice(-1)[0]}</span></th>}
                <th className="pc-lg" style={{ borderBottom: `2px solid ${C.ink}`, verticalAlign: 'bottom', minWidth: 96 }}>League {lc}s<span className="pc-tag">{board?.rows.length ?? 0} pitchers</span></th>
              </tr>
            </thead>
            <tbody>
              {LINES.map(l => {
                const cells = rows.map(l.get)
                const firm = cells.map(c => (c.v != null && !c.thin ? c.v : null)).filter((v): v is number => v != null)
                const top = l.best && firm.length >= 2 ? Math.max(...firm) : null
                const winners = top == null ? 0 : firm.filter(v => Math.abs(v - top) < 1e-9).length
                const lg = l.league && board ? l.league(board) : null
                return [
                  l.group ? <tr key={`g-${l.group}`} className="pc-grp"><td colSpan={rows.length + 2 + (two ? 1 : 0)}>{l.group}</td></tr> : null,
                  <tr key={l.label}>
                    <td className="pc-lab">{l.label}</td>
                    {cells.map((c, i) => {
                      const isBest = top != null && winners === 1 && !c.thin && c.v === top
                      return <td key={rows[i].pitcherId} className={isBest ? 'pc-best' : c.thin ? 'pc-thin' : undefined}>
                        {c.v == null ? <span style={{ color: C.faint }} title="No figure for this pitcher">—</span> : l.fmt(c.v)}
                        {c.thin && c.v != null && <span className="pc-tag">thin</span>}
                      </td>
                    })}
                    {two && (() => { const [a, b] = cells; const ok = l.diff && a.v != null && b.v != null; return <td className={ok && (a.thin || b.thin) ? 'pc-thin' : undefined}>{ok ? l.diff!(a.v! - b.v!) : <span style={{ color: C.faint }}>—</span>}</td> })()}
                    <td className="pc-lg">{lg == null ? '—' : l.fmt(lg)}</td>
                  </tr>,
                ]
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p style={{ margin: '10px 0 0', fontSize: 12, color: C.mute, lineHeight: 1.5, maxWidth: 900 }}>
        {board?.season} season for his own results; the shape row pools every season of league {lc}s within 1 in of his ride and run. “Thin” means under {GATE.rvPitches} pitches or {GATE.swings} swings behind the figure: it is shown, in grey, and is never marked. The orange underline marks the single highest figure in a results row. League column: the average of the {board?.rows.length ?? 0} {lc} pitchers on this board (whiffs: the league rate). A gap on a small sample moves a lot from week to week.
      </p>
    </div>
  )
}
