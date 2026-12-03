'use client'

import { useEffect, useState } from 'react'
import type { AskSpec } from '@/lib/ask/spec'
import type { Point } from '@/lib/ask/instances'
import AskInstanceCharts, { type ChartKind } from '@/components/ask/AskInstanceCharts'

// The "every instance" panel that opens under a season row: loads each ball in play or game behind that season's numbers (POST /api/ask/instances) and lists them in a
// scrollable table. Rendered as a table row so it sits inside the season table. Everything shown comes from the server; nothing is worked out here.

const INK = '#1A1A1A', LINE = '#e7e2d8', MUTE = '#8a8275'
type Data = { columns: string[]; rows: string[][]; note?: string; points?: Point[]; chartNote?: string }

export default function InstancesRow({ spec, playerId, season, colSpan }: { spec: AskSpec; playerId: number; season: string; colSpan: number }) {
  const [data, setData] = useState<Data | null>(null)
  const [err, setErr] = useState(false)
  const [tab, setTab] = useState<'list' | ChartKind>('list')
  const [sel, setSel] = useState<number | null>(null)
  useEffect(() => {
    let live = true
    setData(null); setErr(false); setSel(null); setTab('list')
    fetch('/api/ask/instances', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spec, playerId, season: Number(season) }) })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Data) => { if (live) setData(d) })
      .catch(() => { if (live) setErr(true) })
    return () => { live = false }
  }, [spec, playerId, season])
  return (
    <tr>
      <td colSpan={colSpan} style={{ padding: '6px 0 14px', background: '#FAF8F3' }}>
        {err && <p role="alert" style={{ margin: 8, fontSize: 13, color: '#D4533B' }}>Could not load the list for {season}. Try again.</p>}
        {!data && !err && <p style={{ margin: 8, fontSize: 13, color: MUTE }}>Loading {season}…</p>}
        {data && (data.rows.length === 0 ? <p style={{ margin: 8, fontSize: 13, color: MUTE }}>{data.note ?? `Nothing to list for ${season}.`}</p> : (
          <div style={{ margin: '0 8px' }}>
            {data.points && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '4px 0 10px' }}>
                {([['list', 'List'], ['spray', 'Spray chart'], ['zone', 'Pitch location'], ['evla', 'Exit velo vs angle']] as const).map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={tab === k} style={{ padding: '5px 11px', border: `1px solid ${LINE}`, borderRadius: 6, background: tab === k ? INK : '#fff', color: tab === k ? '#FAF8F3' : INK, font: 'inherit', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{l}</button>
                ))}
              </div>
            )}
            {data.points && tab !== 'list' && (
              <div style={{ marginBottom: 10 }}>
                {tab === 'spray' && data.chartNote && <p style={{ margin: '0 0 8px', fontSize: 12.5, color: MUTE }}>{data.chartNote}</p>}
                <AskInstanceCharts points={data.points} kind={tab} selected={sel} onPick={i => setSel(sel === i ? null : i)} />
                {sel != null && data.rows[sel] && <p style={{ margin: '8px 0 0', fontSize: 13, fontWeight: 700 }}>Selected: {data.columns.map((c, j) => `${c} ${data.rows[sel][j]}`).filter((_, j) => j < 8).join(' · ')}</p>}
              </div>
            )}
            <div style={{ maxHeight: 420, overflow: 'auto', border: `1px solid ${LINE}`, borderRadius: 6, background: '#fff' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
                <thead><tr style={{ color: MUTE, fontSize: 11.5, position: 'sticky', top: 0, background: '#fff', boxShadow: `0 1px 0 ${INK}` }}>
                  <th style={{ textAlign: 'right', padding: '6px 8px', fontWeight: 700 }}>#</th>
                  {data.columns.map((c, i) => <th key={c + i} style={{ textAlign: i === 0 || /Opponent|Pitcher|Batter|Pitch|Result|Type/.test(c) ? 'left' : 'right', padding: '6px 8px', whiteSpace: 'nowrap' }}>{c}</th>)}
                </tr></thead>
                <tbody>{data.rows.map((r, i) => (
                  <tr key={i} onClick={() => data.points && setSel(sel === i ? null : i)} style={{ borderTop: `1px solid ${LINE}`, background: sel === i ? 'rgba(255,87,34,.10)' : undefined, cursor: data.points ? 'pointer' : undefined }}>
                    <td style={{ textAlign: 'right', padding: '5px 8px', color: MUTE }}>{i + 1}</td>
                    {r.map((v, j) => <td key={j} style={{ textAlign: j === 0 || /Opponent|Pitcher|Batter|Pitch|Result|Type/.test(data.columns[j]) ? 'left' : 'right', padding: '5px 8px', whiteSpace: 'nowrap' }}>{v}</td>)}
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <p style={{ margin: '6px 2px 0', fontSize: 11.5, color: MUTE }}>{data.rows.length.toLocaleString('en-US')} in {season}.{data.note ? ` ${data.note}` : ''}{data.points ? ' Click a row to follow one ball across the charts.' : ''}</p>
          </div>
        ))}
      </td>
    </tr>
  )
}
