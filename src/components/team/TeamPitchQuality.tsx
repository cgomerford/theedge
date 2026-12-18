'use client'

// src/components/team/TeamPitchQuality.tsx
//
// "Pitch quality by type" on the team page (Pro). The page is cached for everyone and never reads the session, so this island works out the
// viewer itself: /api/me/pro-status says whether they are Pro, and only then does POST /api/team/pitch-quality (gated by requirePro) return numbers.
// Non-Pro viewers get a labelled locked card: the columns it holds, an unlock button, no numbers (DESIGN_SYSTEM §5).
// Loading and failure are stated, never filled with placeholder values.

import { useEffect, useState } from 'react'
import { C, SANS } from './ui'
import { PITCH_COLOR } from '@/lib/lab/pitch-meta'
import ProUnlockButton from '@/components/pro/ProUnlockButton'
import { labJson } from '@/lib/lab-log'

type Q = { xwoba: number | null; hardHit: number | null; putAway: number | null; kPct: number | null; ba: number | null; hBreak: number | null; vBreak: number | null }
type Row = { type: string; name: string; pitches: number; quality: Q; leagueQuality: Q }
type State = { s: 'loading' } | { s: 'locked' } | { s: 'error' } | { s: 'ready'; rows: Row[] }

const COLS = ['xwOBA vs', 'Hard-hit %', 'Put-away %', 'K %', 'BA vs', 'H-break', 'V-break', 'Pitches (n)']

const fx = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
const f1 = (v: number | null) => (v == null ? '—' : v.toFixed(1))
const better = (v: number | null, league: number | null, lowerBetter: boolean) =>
  v == null || league == null || v === league ? C.ink : (lowerBetter ? v < league : v > league) ? C.goodText : C.badText

const th: React.CSSProperties = { padding: '7px 8px', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.mute, whiteSpace: 'nowrap' }

export default function TeamPitchQuality({ pitcherIds, season }: { pitcherIds: number[]; season: number }) {
  const [st, setSt] = useState<State>({ s: 'loading' })
  const key = pitcherIds.join(',')

  useEffect(() => {
    let off = false
    ;(async () => {
      try {
        const me = await labJson<{ isPro?: boolean }>('/api/me/pro-status').catch(() => null)
        if (off) return
        if (me?.isPro !== true) { setSt({ s: 'locked' }); return }
        const j = await labJson<{ rows?: Row[]; error?: string }>(`/api/team/pitch-quality?ids=${key}&season=${season}`)
        if (off) return
        if (j?.error === 'Pro required') { setSt({ s: 'locked' }); return }
        setSt(!j?.error && Array.isArray(j?.rows) && j.rows.length > 0 ? { s: 'ready', rows: j.rows } : { s: 'error' })
      } catch {
        if (!off) setSt({ s: 'error' })
      }
    })()
    return () => { off = true }
    // pitcherIds is a new array each render of the server tree; its contents (key) are what matter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, season])

  const title = (
    <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 12 }}>Pitch quality by type</div>
  )

  if (st.s === 'ready') {
    return (
      <div>
        {title}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: SANS, fontSize: 13, minWidth: 600, fontVariantNumeric: 'tabular-nums' }}>
            <thead>
              <tr style={{ textAlign: 'right' }}>
                <th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Pitch</th>
                {COLS.map(h => <th key={h} style={th}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {st.rows.map(t => (
                <tr key={t.type} style={{ textAlign: 'right', borderTop: `1px solid ${C.line}` }}>
                  <td style={{ textAlign: 'left', padding: '8px 6px 8px 0', fontWeight: 800, color: C.ink, whiteSpace: 'nowrap' }}>
                    <span style={{ display: 'inline-block', width: 9, height: 9, background: PITCH_COLOR[t.type] ?? C.stone, borderRadius: 3, marginRight: 7 }} />
                    {t.name}
                  </td>
                  {([
                    [t.quality.xwoba, t.leagueQuality.xwoba, true, fx],
                    [t.quality.hardHit, t.leagueQuality.hardHit, true, f1],
                    [t.quality.putAway, t.leagueQuality.putAway, false, f1],
                    [t.quality.kPct, t.leagueQuality.kPct, false, f1],
                    [t.quality.ba, t.leagueQuality.ba, true, fx],
                  ] as [number | null, number | null, boolean, (v: number | null) => string][]).map(([v, league, low, fm], i) => (
                    <td key={i} style={{ padding: 8 }}>
                      <b style={{ color: better(v, league, low) }}>{fm(v)}</b>
                      <div style={{ fontSize: 11, color: C.mute }}>{fm(league)}</div>
                    </td>
                  ))}
                  <td style={{ padding: 8, color: C.ink, fontWeight: 700 }}>
                    {f1(t.quality.hBreak)}<div style={{ fontSize: 11, fontWeight: 600, color: C.mute }}>{f1(t.leagueQuality.hBreak)}</div>
                  </td>
                  <td style={{ padding: 8, color: C.ink, fontWeight: 700 }}>
                    {f1(t.quality.vBreak)}<div style={{ fontSize: 11, fontWeight: 600, color: C.mute }}>{f1(t.leagueQuality.vBreak)}</div>
                  </td>
                  <td style={{ padding: 8, color: C.body, fontWeight: 600 }}>{t.pitches.toLocaleString('en-US')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ fontSize: 10, color: C.faint, marginTop: 8, lineHeight: 1.5 }}>
          Bold = this staff, small = MLB average. Green = better for pitchers (lower xwOBA / hard-hit / BA against, higher put-away / K%). Break is in inches. Source: Baseball Savant pitch arsenals, regular season.
        </div>
      </div>
    )
  }

  const note =
    st.s === 'loading' ? 'Loading pitch quality…'
    : st.s === 'error' ? 'Pitch quality isn’t available for this staff right now.'
    : 'Pro adds the quality behind each pitch: ' + COLS.slice(0, 7).join(', ') + ', for the staff against the MLB average.'

  return (
    <div>
      {title}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 20px', border: `1px solid ${C.line}`, borderRadius: 6, background: C.card, padding: '14px 16px' }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: C.ink, flex: '1 1 320px' }}>{note}</span>
        {st.s === 'locked' && <ProUnlockButton />}
      </div>
    </div>
  )
}
