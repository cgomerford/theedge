'use client'

// src/components/pitching-lab/dashboard/PitchTrackingTable.tsx
//
// The Arsenal tab's "Pitch tracking" table: one row per season x pitch type, every column of Baseball Savant's Pitch Tracking table
// (#, #RHB, #LHB, %, MPH, PA, AB, H, 1B, 2B, 3B, HR, SO, BBE, BA, xBA, SLG, xSLG, wOBA, xwOBA, EV, LA, Spin, Ext., Whiff%, PutAway%),
// from /api/mlb/pitch-tracking (stored pitches, regular season). Beyond Savant's table:
//   - the pitch chosen in the picker is highlighted in every season;
//   - "Show change vs last season" puts the year-over-year change under MPH, Whiff%, xwOBA and EV (direction colour = better or worse for a pitcher);
//   - a pitch type under 100 thrown is greyed and tagged "thin", never hidden;
//   - the Season and Pitch columns stay in view while the numbers scroll sideways (phone-friendly).
// Empty state when there are no stored pitches. Nothing is estimated or filled in.

import { useEffect, useMemo, useState } from 'react'
import { labJson } from '@/lib/lab-log'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { THIN_PITCHES } from '@/lib/pitching-lab/dashboard'
import { C } from '@/components/team/ui'
import type { TrackingRow } from '@/app/api/mlb/pitch-tracking/route'

type Col = { key: keyof TrackingRow; label: string; fmt: (v: number) => string; group: string; delta?: { d: number; lowerBetter?: boolean; neutral?: boolean } }
const i0 = (v: number) => v.toLocaleString('en-US')
const f1 = (v: number) => v.toFixed(1)
const r0 = (v: number) => v.toFixed(0)
const f3 = (v: number) => v.toFixed(3).replace(/^0/, '')

const COLS: Col[] = [
  { key: 'n', label: '#', fmt: i0, group: 'Thrown' }, { key: 'n_rhb', label: '# RHB', fmt: i0, group: 'Thrown' }, { key: 'n_lhb', label: '# LHB', fmt: i0, group: 'Thrown' },
  { key: 'pct', label: '%', fmt: f1, group: 'Thrown' }, { key: 'mph', label: 'MPH', fmt: f1, group: 'Thrown', delta: { d: 1, neutral: true } },
  { key: 'pa', label: 'PA', fmt: i0, group: 'Ended on this pitch' }, { key: 'ab', label: 'AB', fmt: i0, group: 'Ended on this pitch' }, { key: 'h', label: 'H', fmt: i0, group: 'Ended on this pitch' },
  { key: 'b1', label: '1B', fmt: i0, group: 'Ended on this pitch' }, { key: 'b2', label: '2B', fmt: i0, group: 'Ended on this pitch' }, { key: 'b3', label: '3B', fmt: i0, group: 'Ended on this pitch' },
  { key: 'hr', label: 'HR', fmt: i0, group: 'Ended on this pitch' }, { key: 'so', label: 'SO', fmt: i0, group: 'Ended on this pitch' }, { key: 'bbe', label: 'BBE', fmt: i0, group: 'Ended on this pitch' },
  { key: 'ba', label: 'BA', fmt: f3, group: 'Results' }, { key: 'xba', label: 'xBA', fmt: f3, group: 'Results' }, { key: 'slg', label: 'SLG', fmt: f3, group: 'Results' },
  { key: 'xslg', label: 'xSLG', fmt: f3, group: 'Results' }, { key: 'woba', label: 'wOBA', fmt: f3, group: 'Results' }, { key: 'xwoba', label: 'xwOBA', fmt: f3, group: 'Results', delta: { d: 3, lowerBetter: true } },
  { key: 'ev', label: 'EV', fmt: f1, group: 'Contact and stuff', delta: { d: 1, lowerBetter: true } }, { key: 'la', label: 'LA', fmt: r0, group: 'Contact and stuff' },
  { key: 'spin', label: 'Spin', fmt: r0, group: 'Contact and stuff' }, { key: 'ext', label: 'Ext.', fmt: f1, group: 'Contact and stuff' },
  { key: 'whiff_pct', label: 'Whiff%', fmt: f1, group: 'Misses', delta: { d: 1 } }, { key: 'putaway_pct', label: 'PutAway%', fmt: f1, group: 'Misses' },
]
const GROUPS = COLS.reduce<{ name: string; span: number }[]>((acc, c) => { const l = acc[acc.length - 1]; if (l && l.name === c.group) l.span++; else acc.push({ name: c.group, span: 1 }); return acc }, [])

const SEASON_W = 56, PITCH_W = 128
const stick = (left: number, bg: string, extra: React.CSSProperties = {}): React.CSSProperties => ({ position: 'sticky', left, background: bg, zIndex: 1, ...extra })

export default function PitchTrackingTable({ playerId, sel }: { playerId: number; sel: string | null }) {
  const [rows, setRows] = useState<TrackingRow[] | null | 'error'>(null)
  const [all, setAll] = useState(false)
  const [change, setChange] = useState(false)

  useEffect(() => {
    let off = false
    labJson<{ rows?: TrackingRow[]; error?: string }>(`/api/mlb/pitch-tracking?playerId=${playerId}`)
      .then(j => { if (!off) setRows(j && !j.error && Array.isArray(j.rows) ? j.rows : 'error') }).catch(() => { if (!off) setRows('error') })
    return () => { off = true }
  }, [playerId])

  const data = useMemo(() => (Array.isArray(rows) ? rows : []), [rows])
  const seasons = useMemo(() => [...new Set(data.map(r => r.season))].sort((a, b) => b - a), [data])
  const prev = useMemo(() => new Map(data.map(r => [`${r.season}|${r.pitch_type}`, r])), [data])
  const shown = all ? seasons : seasons.slice(0, 2)
  const hidden = seasons.length - shown.length

  if (rows === null) return <div className="pd-empty">Loading his pitch tracking…</div>
  if (rows === 'error') return <div className="pd-empty">The pitch-tracking table isn’t available right now.</div>
  if (data.length === 0) return <div className="pd-empty">No stored regular-season pitches for him yet, so the table is empty.</div>

  const tone = (c: Col, v: number, p: number) => {
    const d = v - p
    if (c.delta?.neutral || Math.abs(d) < 10 ** -(c.delta?.d ?? 1) / 2) return C.mute
    return (c.delta?.lowerBetter ? d < 0 : d > 0) ? C.goodText : C.badText
  }

  return (
    <div>
      <div className="pd-chips" style={{ marginBottom: 12 }}>
        <button className="pd-chip" aria-pressed={change} onClick={() => setChange(v => !v)}>Show change vs last season</button>
      </div>
      <div style={{ overflowX: 'auto', border: `1px solid ${C.line}`, borderRadius: 6, background: C.card }} role="region" aria-label="Pitch tracking table, scrolls sideways" tabIndex={0}>
        <table style={{ borderCollapse: 'collapse', fontSize: 13, fontVariantNumeric: 'tabular-nums', minWidth: 1560, width: '100%' }}>
          <caption style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Pitch tracking by season and pitch type, regular season</caption>
          <thead>
            <tr>
              <th colSpan={2} style={stick(0, C.sand, { height: 24 })} />
              {GROUPS.map(g => <th key={g.name} colSpan={g.span} scope="colgroup" style={{ background: C.sand, fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: C.mute, padding: '6px 8px', textAlign: 'center', borderLeft: `1px solid ${C.line}` }}>{g.name}</th>)}
            </tr>
            <tr>
              <th scope="col" style={stick(0, C.sand, { width: SEASON_W, minWidth: SEASON_W, textAlign: 'left', padding: '8px 8px', fontSize: 12, fontWeight: 800, color: C.ink, borderBottom: `1px solid ${C.line}` })}>Season</th>
              <th scope="col" style={stick(SEASON_W, C.sand, { width: PITCH_W, minWidth: PITCH_W, textAlign: 'left', padding: '8px 8px', fontSize: 12, fontWeight: 800, color: C.ink, borderBottom: `1px solid ${C.line}`, borderRight: `1px solid ${C.line}` })}>Pitch type</th>
              {COLS.map(c => <th key={c.key} scope="col" style={{ background: C.sand, textAlign: 'right', padding: '8px 10px', fontSize: 12, fontWeight: 800, color: C.ink, whiteSpace: 'nowrap', borderBottom: `1px solid ${C.line}` }}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {shown.flatMap(season => data.filter(r => r.season === season).map(r => {
              const on = sel != null && r.pitch_type === sel
              const bg = on ? C.orangeTint : C.card
              const thin = r.n < THIN_PITCHES
              const last = prev.get(`${r.season - 1}|${r.pitch_type}`)
              return (
                <tr key={`${r.season}|${r.pitch_type}`} style={{ background: bg, borderTop: `1px solid ${C.line}`, color: thin ? C.mute : C.ink }}>
                  <td style={stick(0, bg, { padding: '8px 8px', fontWeight: 700, textAlign: 'left' })}>{r.season}</td>
                  <td style={stick(SEASON_W, bg, { padding: '8px 8px', fontWeight: 800, whiteSpace: 'nowrap', textAlign: 'left', borderRight: `1px solid ${C.line}` })}>
                    <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 3, background: pitchColor(r.pitch_type), marginRight: 7 }} aria-hidden />
                    {pitchLabel(r.pitch_type)}
                    {thin && <span title={`Only ${r.n} thrown: read with care`} style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: C.faint }}>thin</span>}
                  </td>
                  {COLS.map(c => {
                    const v = r[c.key] as number | null
                    const pv = last ? (last[c.key] as number | null) : null
                    return (
                      <td key={c.key} style={{ textAlign: 'right', padding: '8px 10px', whiteSpace: 'nowrap', fontWeight: c.key === 'n' ? 800 : 500 }}>
                        {v == null ? '–' : c.fmt(v)}
                        {change && c.delta && (
                          <div style={{ fontSize: 10, fontWeight: 700, color: v != null && pv != null ? tone(c, v, pv) : C.faint }}>
                            {v != null && pv != null && last && last.n >= THIN_PITCHES ? `${v - pv >= 0 ? '+' : '−'}${Math.abs(v - pv).toFixed(c.delta.d)}` : ''}
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
              )
            }))}
          </tbody>
        </table>
      </div>
      {hidden > 0 && <div className="pd-chips" style={{ marginTop: 12 }}><button className="pd-chip" onClick={() => setAll(true)}>Show {hidden} earlier season{hidden === 1 ? '' : 's'}</button></div>}
      {all && seasons.length > 2 && <div className="pd-chips" style={{ marginTop: 12 }}><button className="pd-chip" onClick={() => setAll(false)}>Show fewer seasons</button></div>}
      <p className="pd-tip">
        Regular season, from stored Baseball Savant pitch-by-pitch data. PA, AB, H, SO are the plate appearances that ended on that pitch type; % is the share of all his pitches that season; Whiff% is swings and misses per swing; PutAway% is strikeouts per two-strike pitch.
        xBA and xSLG are Statcast expected values over his at-bats (a ball in play with no tracking is left out). wOBA uses Statcast’s per-event values, so it can differ from Savant’s page by a few points (Savant re-weights by season); xwOBA matches. Thin = under {THIN_PITCHES} thrown. Change vs last season needs {THIN_PITCHES}+ thrown last year.
      </p>
    </div>
  )
}
