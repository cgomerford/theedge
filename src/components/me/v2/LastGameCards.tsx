'use client'
// src/components/me/v2/LastGameCards.tsx: the "Last game vs season" module on My x9Lab v2. For each followed pitcher: his latest game's pitch shape against his own season, per pitch type (usage, velocity,
// induced vertical break, horizontal break, arm angle), extension, and the three pitches that moved most. Every number carries its pitch count; a thin pitch type (under 12 in the game) is greyed and
// never flagged. A Fantasy switch adds ESPN-scoring points for the last game of every follow (hitters too). Props are plain data built on the server: for a free viewer the server has already cut the
// rows to the first pitch type, so locked rows are not in the page. The per-pitch clip link opens Savant's own page in a new tab once the game's pitch IDs are filled in (link-out only; MLB terms rule out embedding or overlaying video).
import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { LastGameShape, Pair } from '@/lib/follows/last-game-shape'
import { C, GREY, NUMS, SANS } from '../ui'
import { plural } from '@/lib/formatters'

export type FantasyLine = { id: number; name: string; date: string; line: string; kind: string; pts: number | null; href: string }
const KEY = 'x9.me.v2.fantasy'
const date = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const sign = (n: number) => (n > 0 ? `+${n}` : String(n))

function Cell({ p, unit, thin }: { p: Pair; unit: string; thin: boolean }) {
  if (p.game == null) return <td style={{ padding: '9px 6px', color: '#c3bcab' }}>—</td>
  return (
    <td style={{ padding: '9px 6px', whiteSpace: 'nowrap', opacity: thin ? 0.5 : 1, ...NUMS }}>
      <b style={{ fontSize: 14 }}>{p.game}</b><span style={{ color: GREY, fontSize: 11.5 }}>{unit}</span>
      {p.season != null && <span style={{ color: GREY, fontSize: 11.5 }}> vs {p.season}</span>}
      {p.delta != null && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 800, borderRadius: 4, padding: '1px 6px', background: p.flagged ? 'rgba(255,87,34,.12)' : C.soft, color: p.flagged ? C.orange : GREY }}>{sign(p.delta)}</span>}
    </td>
  )
}

export default function LastGameCards({ shapes, locked, fantasy, isPro, following }: { shapes: LastGameShape[]; locked: Record<number, number>; fantasy: FantasyLine[]; isPro: boolean; following: number }) {
  const [fp, setFp] = useState(false)
  useEffect(() => { try { setFp(localStorage.getItem(KEY) === '1') } catch { /* no saved choice */ } }, [])
  const flip = () => { setFp(v => { try { localStorage.setItem(KEY, v ? '0' : '1') } catch { /* private window */ } return !v }) }
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <p style={{ margin: 0, fontSize: 13.5, color: GREY, maxWidth: 640, lineHeight: 1.5 }}>How each followed pitcher&apos;s last game compared with his own season. Orange marks a move past his season avg line, with the pitches behind it.</p>
        <button type="button" role="switch" aria-checked={fp} onClick={flip} style={{ display: 'inline-flex', alignItems: 'center', gap: 9, padding: '5px 12px 5px 6px', borderRadius: 999, border: `1px solid ${C.line}`, background: '#fff', cursor: 'pointer', fontFamily: SANS, fontSize: 13, fontWeight: 700, color: C.ink }}>
          <span style={{ width: 34, height: 20, borderRadius: 10, background: fp ? C.orange : '#d9d3c6', position: 'relative', transition: 'background .15s' }}><span style={{ position: 'absolute', top: 2, left: fp ? 16 : 2, width: 16, height: 16, borderRadius: 8, background: '#fff', transition: 'left .15s' }} /></span>
          Fantasy
        </button>
      </div>

      {fp && (
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: '4px 14px', marginBottom: 14, background: '#faf8f3' }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', color: C.orange, padding: '10px 0 2px' }}>LAST GAME · FANTASY POINTS (ESPN SCORING)</div>
          {fantasy.length === 0 ? <p style={{ fontSize: 13.5, color: GREY }}>No followed player has a game line on file.</p> : fantasy.map(f => (
            <Link key={f.id} href={f.href} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 10, padding: '9px 0', borderTop: `1px solid ${C.line}`, color: 'inherit', textDecoration: 'none', alignItems: 'center' }}>
              <span style={{ minWidth: 0 }}><b style={{ fontSize: 14 }}>{f.name}</b><span style={{ display: 'block', fontSize: 12, color: GREY }}>{f.kind} · {date(f.date)} · {f.line}</span></span>
              <b style={{ fontSize: 22, ...NUMS }}>{f.pts == null ? '—' : f.pts}</b>
            </Link>
          ))}
          <p style={{ margin: '4px 0 10px', fontSize: 11.5, color: '#a89e8c' }}>One game only. Other platforms score differently; see the Fantasy hub for yours.</p>
        </div>
      )}

      {shapes.length === 0 ? <p style={{ margin: 0, fontSize: 13.5, color: GREY, lineHeight: 1.5 }}>{following === 0 ? 'Follow a pitcher and his last game against his season shows here.' : 'No stored pitch data for your followed pitchers yet. It appears once their games are in the pitch table.'}</p> : (
        <div style={{ display: 'grid', gap: 14 }}>
          {shapes.map(s => (
            <article key={s.pitcherId} style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: '14px 16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                <b style={{ fontSize: 17, letterSpacing: '-0.01em' }}>{s.name}</b>
                <span style={{ fontSize: 12.5, color: GREY, ...NUMS }}>{date(s.gameDate)} · {plural(s.pitches, 'pitch', 'pitches')}</span>
              </div>
              <div style={{ overflowX: 'auto', marginTop: 6 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead><tr style={{ textAlign: 'left', color: GREY, fontSize: 11, letterSpacing: '.08em' }}>{['PITCH', 'USAGE', 'VELO', 'VERT. BREAK', 'HORIZ. BREAK', 'ARM ANGLE'].map(h => <th key={h} style={{ padding: '6px 6px', fontWeight: 800 }}>{h}</th>)}</tr></thead>
                  <tbody>
                    {s.rows.map(r => (
                      <tr key={r.pitchType} style={{ borderTop: `1px solid ${C.soft}` }}>
                        <td style={{ padding: '9px 6px', whiteSpace: 'nowrap' }}><b>{r.name}</b> <span style={{ color: GREY, fontSize: 11.5 }}>n {r.nGame}{r.thin ? ' · thin' : ''}</span></td>
                        <Cell p={r.usage} unit="%" thin={r.thin} /><Cell p={r.velo} unit=" mph" thin={r.thin} /><Cell p={r.ivb} unit=" in" thin={r.thin} /><Cell p={r.hb} unit=" in" thin={r.thin} /><Cell p={r.slot} unit="°" thin={r.thin} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!isPro && (locked[s.pitcherId] ?? 0) > 0 && (
                <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: C.soft, borderRadius: 6, padding: '10px 12px', fontSize: 13 }}>
                  <span>{locked[s.pitcherId]} more pitch type{locked[s.pitcherId] === 1 ? '' : 's'}, extension and the pitches that moved most are Pro.</span>
                  <Link href="/pricing" style={{ color: C.orange, fontWeight: 800, textDecoration: 'none' }}>Unlock with Pro</Link>
                </div>
              )}
              {isPro && s.extension && <div style={{ marginTop: 8, fontSize: 13, ...NUMS }}>Extension <b>{s.extension.game} ft</b> <span style={{ color: GREY }}>vs {s.extension.season} season</span>{s.extension.delta != null && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 800, color: s.extension.flagged ? C.orange : GREY }}>{sign(s.extension.delta)}</span>}</div>}
              {isPro && s.moved.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', color: C.orange, marginBottom: 2 }}>PITCHES THAT MOVED MOST</div>
                  {s.moved.map((m, i) => (
                    <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 10, padding: '8px 0', borderTop: `1px solid ${C.soft}`, fontSize: 13, alignItems: 'center' }}>
                      <span><b>{m.name}</b>{m.inning != null ? ` · inning ${m.inning}` : ''} · <span style={NUMS}>{m.velo} mph</span> <span style={{ color: m.delta < 0 ? '#3F7CC4' : C.orange, fontWeight: 800, ...NUMS }}>{sign(m.delta)} vs his {m.name.toLowerCase()} average</span></span>
                      {m.playId
                        ? <a href={`https://baseballsavant.mlb.com/sporty-videos?playId=${encodeURIComponent(m.playId)}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, fontWeight: 800, color: C.orange, border: `1px solid ${C.orange}`, borderRadius: 6, padding: '3px 10px', whiteSpace: 'nowrap', textDecoration: 'none' }}>Watch on Savant ↗</a>
                        : <span title="The clip link appears once this game's pitch IDs are filled in" style={{ fontSize: 11.5, fontWeight: 800, color: '#a89e8c', border: `1px dashed #d9d3c6`, borderRadius: 6, padding: '3px 9px', whiteSpace: 'nowrap' }}>Clip: not linked yet</span>}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <p style={{ margin: '12px 0 0', fontSize: 11.5, color: '#a89e8c', lineHeight: 1.45 }}>Source: stored pitch-by-pitch data (last game) against his regular-season shape. Thresholds: velocity 1 mph, vertical and horizontal break 1.5 in, arm angle 3°, usage 8 points, extension 0.3 ft. A pitch type needs 12 pitches in the game to be flagged. Clips open on MLB&apos;s Savant site; they are never embedded or overlaid.</p>
    </div>
  )
}
