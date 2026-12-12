'use client'

// src/components/bullpen/RelayExport.tsx
//
// Bullpen Lab, Pro only: a starter's bullpen relay as one 1600 x 900 X graphic (George, 2026-12-10: "a nice X graphic perfectly ratioed to
// export to show the SP bullpen relay"; DESIGN_SYSTEM 8). Shown on the Relay web when a starter is chosen; loaded on demand (next/dynamic).
// Club-coloured band (logo, headshot, name, 4 numbers) · a simplified relay: the starter, the relievers he handed to (top 5 plus any 3+),
// the next hop lighter, then how those games ended · "Handed the ball to" ranked bars · footer with the source.
// Every number is a count from the same appearance rows the page uses. Captured with html-to-image at 1x of a 1600 x 900 node, after the
// fonts and both images have loaded. Headshot and logo come from MLB's image hosts (Access-Control-Allow-Origin: *, checked 2026-12-08).

import { useRef, useState } from 'react'
import { toBlob } from 'html-to-image'
import { C, SANS, headshot, teamLogo } from '@/components/team/ui'
import type { TeamStyle } from './LeagueView'
import { lastName, sum, type Game, type Node } from './model'

const W = 1600, H = 900
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

type Hop = { id: number; n: number; w: number; l: number }

function relayOf(games: Game[], sp: number) {
  const starts = games.filter(g => g.p[0]?.id === sp && g.p[0].gs)
  const handed = starts.filter(g => g.p.length > 1)
  const tally = (m: Map<string, Hop & { from: number }>, key: string, from: number, id: number, won: boolean) => {
    const v = m.get(key) ?? { id, from, n: 0, w: 0, l: 0 }
    v.n++; if (won) v.w++; else v.l++; m.set(key, v)
  }
  const h1 = new Map<string, Hop & { from: number }>()
  for (const g of handed) tally(h1, String(g.p[1].id), sp, g.p[1].id, g.won)
  const all1 = [...h1.values()].sort((a, b) => b.n - a.n)
  const first = all1.filter((x, i) => i < 5 || x.n >= 3).slice(0, 7)
  const firstIds = new Set(first.map(x => x.id))
  const h2 = new Map<string, Hop & { from: number }>()
  for (const g of handed) if (g.p.length > 2 && firstIds.has(g.p[1].id)) tally(h2, `${g.p[1].id}>${g.p[2].id}`, g.p[1].id, g.p[2].id, g.won)
  // The next hop: 3+ times; if that leaves fewer than 3 lines, 2+ times (still never a one-off), at most 8.
  const h2s = [...h2.values()].sort((a, b) => b.n - a.n)
  const second = (h2s.filter(x => x.n >= 3).length >= 3 ? h2s.filter(x => x.n >= 3) : h2s.filter(x => x.n >= 2)).slice(0, 8)
  const secondIds = new Set(second.map(x => x.id))
  // How each game ended, from the furthest drawn pitcher of its chain.
  const ends = new Map<string, { from: number; col: 1 | 2; w: number; l: number }>()
  for (const g of handed) {
    const p1 = g.p[1].id, p2 = g.p[2]?.id
    if (!firstIds.has(p1)) continue
    const useTwo = p2 != null && secondIds.has(p2) && second.some(x => x.from === p1 && x.id === p2)
    const key = useTwo ? `2:${p2}` : `1:${p1}`
    const v = ends.get(key) ?? { from: useTwo ? p2! : p1, col: useTwo ? 2 : 1, w: 0, l: 0 }
    if (g.won) v.w++; else v.l++; ends.set(key, v)
  }
  const outs = sum(starts, g => g.p[0].outs)
  return { starts, handed, all1, first, second, ends: [...ends.values()], outs }
}

export default function RelayExport({ isPro, sp, games, byId, team, season, asOf }: {
  isPro: boolean; sp: Node; games: Game[]; byId: Map<number, Node>; team: TeamStyle; season: number; asOf: string
}) {
  const node = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (!isPro) return null
  const file = `${slug(sp.name)}-${season}-bullpen-relay.png`

  async function make() {
    const el = node.current
    if (!el) return
    setBusy(true); setErr('')
    try {
      await document.fonts.ready
      await Promise.all([...el.querySelectorAll('img')].map(i => (i.complete && i.naturalWidth ? Promise.resolve() : i.decode().catch(() => {}))))
      const blob = await toBlob(el, { width: W, height: H, pixelRatio: 1, backgroundColor: C.cream, cacheBust: true })
      if (!blob) throw new Error('empty picture')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = file; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } catch (e) {
      console.error('[RelayExport] capture failed:', e instanceof Error ? e.message : e)
      setErr('Could not make the picture. Try again.')
    }
    setBusy(false)
  }

  return (
    <div className="bp-export">
      <button className="bp-xbtn" onClick={make} disabled={busy} aria-busy={busy}>{busy ? 'Making the picture…' : `Export ${lastName(sp.name)}’s relay for X (16:9)`}</button>
      {err && <span className="bp-foot" style={{ color: C.badText }}>{err}</span>}
      <div aria-hidden style={{ position: 'fixed', left: -20000, top: 0, pointerEvents: 'none' }}>
        <div ref={node} data-relay-export=""><Card sp={sp} games={games} byId={byId} team={team} season={season} asOf={asOf} /></div>
      </div>
    </div>
  )
}

function Card({ sp, games, byId, team, season, asOf }: { sp: Node; games: Game[]; byId: Map<number, Node>; team: TeamStyle; season: number; asOf: string }) {
  const R = relayOf(games, sp.id)
  const won = R.starts.filter(g => g.won).length
  const nm = (id: number) => lastName(byId.get(id)?.name ?? String(id))
  const stats: [string, string][] = [
    [String(R.starts.length), 'starts'],
    [R.starts.length ? (R.outs / 3 / R.starts.length).toFixed(1) : '–', 'innings a game'],
    [String(R.handed.length), 'handed to the pen'],
    [`${won}–${R.starts.length - won}`, `${team.short} in his starts`],
  ]
  const big = sp.name.length > 20 ? 46 : 56

  // ---- the relay figure (plain SVG, 1010 x 530)
  const FW = 1010, FH = 530, X0 = 70, X1 = 390, X2 = 680, X3 = 920
  const yCol = (k: number, n: number) => (n <= 1 ? FH / 2 : 50 + (k * (FH - 100)) / (n - 1))
  const p1 = new Map(R.first.map((x, k) => [x.id, yCol(k, R.first.length)]))
  const second = [...R.second].sort((a, b) => (p1.get(a.from) ?? 0) - (p1.get(b.from) ?? 0))
  const ids2 = [...new Set(second.map(x => x.id))]
  const p2 = new Map(ids2.map((id, k) => [id, yCol(k, ids2.length)]))
  const outY = [FH * 0.3, FH * 0.7]   // won, lost
  const maxN = Math.max(1, ...R.first.map(x => x.n))
  const wid = (n: number) => 1.5 + (n / maxN) * 12
  const curve = (x1: number, y1: number, x2: number, y2: number) => `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`
  const placed: { x: number; y: number }[] = []
  const free = (x: number, y: number) => { if (placed.some(p => Math.abs(p.x - x) < 54 && Math.abs(p.y - y) < 26)) return false; placed.push({ x, y }); return true }
  const endLines = R.ends.flatMap(e => {
    const y = e.col === 1 ? p1.get(e.from) : p2.get(e.from)
    if (y == null) return []
    const x = e.col === 1 ? X1 + 18 : X2 + 18
    return [[x, y, 0, e.w, e.from], [x, y, 1, e.l, e.from]].filter(r => r[3] > 0) as [number, number, 0 | 1, number, number][]
  })
  const OUT = [{ label: `${team.short} won`, n: R.handed.filter(g => g.won).length, col: C.good }, { label: `${team.short} lost`, n: R.handed.filter(g => !g.won).length, col: C.bad }]

  const top6 = R.all1.slice(0, 6), max6 = Math.max(1, ...top6.map(x => x.n))
  const box: React.CSSProperties = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 6 }

  return (
    <div style={{ width: W, height: H, background: C.cream, fontFamily: SANS, color: C.ink, fontVariantNumeric: 'tabular-nums', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      <div style={{ background: team.primary, color: team.text, height: 210, padding: '0 48px', display: 'flex', alignItems: 'center', gap: 28, flex: 'none' }}>
        <span style={{ background: C.card, borderRadius: 6, padding: 12, display: 'flex', flex: 'none' }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- captured by html-to-image, which needs a plain img */}
          <img src={teamLogo(team.id)} crossOrigin="anonymous" alt="" width={84} height={84} style={{ width: 84, height: 84, objectFit: 'contain' }} />
        </span>
        {/* eslint-disable-next-line @next/next/no-img-element -- captured by html-to-image */}
        <img src={headshot(sp.id, 240)} crossOrigin="anonymous" alt="" width={132} height={132} style={{ width: 132, height: 132, borderRadius: 6, objectFit: 'cover', background: C.sand, border: `3px solid ${team.text}`, flex: 'none' }} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', opacity: 0.9 }}>Bullpen relay</div>
          <div style={{ fontSize: big, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.05, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sp.name}</div>
          <div style={{ fontSize: 20, fontWeight: 600, opacity: 0.92, marginTop: 4 }}>{team.name} · {season} regular season · {sp.hand}HP starter</div>
        </div>
        <div style={{ display: 'flex', gap: 12, flex: 'none' }}>
          {stats.map(([v, l]) => (
            <div key={l} style={{ ...box, width: 136, padding: '14px 16px', color: C.ink }}>
              <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1 }}>{v}</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: C.mute, lineHeight: 1.25, marginTop: 2 }}>{l}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', gap: 24, padding: '24px 48px 0', minHeight: 0 }}>
        <div style={{ ...box, width: 1050, padding: '16px 20px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <div style={{ fontSize: 24, fontWeight: 800 }}>Who he handed the ball to, and how it ended</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: C.mute, display: 'flex', gap: 16, alignItems: 'center' }}>
              <span><b style={{ color: C.ink }}>8×</b> = times</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 14, height: 6, background: C.good, display: 'inline-block' }} />won</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 14, height: 6, background: C.bad, display: 'inline-block' }} />lost</span>
            </div>
          </div>
          <svg width={FW} height={FH} viewBox={`0 0 ${FW} ${FH}`} style={{ display: 'block', marginTop: 4 }}>
            {[['STARTER', X0], ['FIRST RELIEVER', X1], ['THEN', X2], ['HOW IT ENDED', X3]].map(([t, x]) => (
              <text key={String(t)} x={Number(x)} y={18} textAnchor="middle" fontSize={13} fontWeight={800} letterSpacing=".1em" style={{ fill: C.mute }}>{t}</text>
            ))}
            {endLines.map(([x, y, w, n, from]) => (
              <path key={`e${from}${w}${x}`} d={curve(x, y, X3 - 70, outY[w])} fill="none" strokeWidth={wid(n) * 0.8} opacity={0.22} style={{ stroke: w ? C.bad : C.good }} />
            ))}
            {second.map(e => (
              <path key={`s${e.from}>${e.id}`} d={curve(X1 + 18, p1.get(e.from)!, X2 - 18, p2.get(e.id)!)} fill="none" strokeWidth={wid(e.n)} opacity={0.3} style={{ stroke: C.stone }} />
            ))}
            {R.first.map(e => (
              <path key={`f${e.id}`} d={curve(X0 + 26, FH / 2, X1 - 18, p1.get(e.id)!)} fill="none" strokeWidth={wid(e.n)} opacity={0.85} style={{ stroke: C.orange }} />
            ))}
            {R.first.map(e => {
              const y0 = FH / 2, y1 = p1.get(e.id)!, x = X0 + 26 + (X1 - 18 - X0 - 26) * 0.72, y = y0 + (y1 - y0) * 0.9
              if (!free(x, y)) return null
              return (
                <g key={`fl${e.id}`} transform={`translate(${x},${y})`}>
                  <rect x={-28} y={-15} width={56} height={30} rx={4} style={{ fill: C.card, stroke: C.line }} />
                  <text y={3} textAnchor="middle" fontSize={16} fontWeight={800} style={{ fill: C.ink }}>{e.n}×</text>
                  <rect x={-20} y={8} width={40 * e.w / e.n} height={4} style={{ fill: C.good }} />
                  <rect x={-20 + 40 * e.w / e.n} y={8} width={40 * e.l / e.n} height={4} style={{ fill: C.bad }} />
                </g>
              )
            })}
            {second.map(e => {
              const y0 = p1.get(e.from)!, y1 = p2.get(e.id)!, x = (X1 + X2) / 2, y = (y0 + y1) / 2
              if (!free(x, y)) return null
              return <text key={`sl${e.from}>${e.id}`} x={x} y={y + 5} textAnchor="middle" fontSize={14} fontWeight={800} stroke={C.card} strokeWidth={4} paintOrder="stroke" style={{ fill: C.body }}>{e.n}×</text>
            })}
            {endLines.filter(r => r[3] >= 2).map(([x, y, w, n, from]) => {
              const lx = X3 - 70 - 60, ly = y + (outY[w] - y) * 0.86
              if (!free(lx, ly)) return null
              return <text key={`el${from}${w}${x}`} x={lx} y={ly + 5} textAnchor="middle" fontSize={13} fontWeight={800} stroke={C.card} strokeWidth={4} paintOrder="stroke" style={{ fill: w ? C.badText : C.goodText }}>{n}</text>
            })}
            <g transform={`translate(${X0},${FH / 2})`}>
              <rect x={-26} y={-26} width={52} height={52} rx={6} style={{ fill: C.orange, stroke: C.orangeText }} strokeWidth={2} />
              <text y={48} textAnchor="middle" fontSize={16} fontWeight={800} style={{ fill: C.ink }}>{lastName(sp.name)}</text>
            </g>
            {R.first.map(e => (
              <g key={`n1${e.id}`} transform={`translate(${X1},${p1.get(e.id)})`}>
                <rect x={-17} y={-17} width={34} height={34} rx={5} strokeWidth={2} style={{ fill: C.card, stroke: C.ink }} />
                <text x={26} y={-3} fontSize={16} fontWeight={800} stroke={C.card} strokeWidth={4} paintOrder="stroke" style={{ fill: C.ink }}>{nm(e.id)}</text>
                <text x={26} y={15} fontSize={13} fontWeight={600} stroke={C.card} strokeWidth={4} paintOrder="stroke" style={{ fill: C.mute }}>{e.w}–{e.l}</text>
              </g>
            ))}
            {ids2.map(id => (
              <g key={`n2${id}`} transform={`translate(${X2},${p2.get(id)})`}>
                <rect x={-14} y={-14} width={28} height={28} rx={4} strokeWidth={1.5} style={{ fill: C.card, stroke: C.body }} />
                <text x={22} y={5} fontSize={15} fontWeight={700} stroke={C.card} strokeWidth={4} paintOrder="stroke" style={{ fill: C.body }}>{nm(id)}</text>
              </g>
            ))}
            {OUT.map((o, i) => (
              <g key={o.label} transform={`translate(${X3},${outY[i]})`}>
                <rect x={-70} y={-30} width={140} height={60} rx={6} strokeWidth={2.5} style={{ fill: C.card, stroke: o.col }} />
                <text y={-4} textAnchor="middle" fontSize={17} fontWeight={800} style={{ fill: C.ink }}>{o.label}</text>
                <text y={18} textAnchor="middle" fontSize={15} fontWeight={600} style={{ fill: C.mute }}>{o.n} game{o.n === 1 ? '' : 's'}</text>
              </g>
            ))}
          </svg>
        </div>

        <div style={{ ...box, flex: 1, padding: '16px 20px', minWidth: 0 }}>
          <div style={{ fontSize: 24, fontWeight: 800 }}>Handed the ball to</div>
          <div style={{ fontSize: 14, color: C.mute, fontWeight: 600, marginBottom: 14 }}>Times · {team.short} won–lost in those games</div>
          {top6.map(x => (
            <div key={x.id} style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontSize: 18, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{byId.get(x.id)?.name ?? x.id}</span>
                <span style={{ fontSize: 16, fontWeight: 700, color: C.body, flex: 'none' }}>{x.n}× · {x.w}–{x.l}</span>
              </div>
              <div style={{ display: 'flex', gap: 2, height: 12, marginTop: 6, width: `${(x.n / max6) * 100}%` }}>
                <span style={{ flex: x.w, background: C.good, borderRadius: '2px 0 0 2px' }} />
                <span style={{ flex: x.l, background: C.bad, borderRadius: '0 2px 2px 0' }} />
              </div>
            </div>
          ))}
          {R.all1.length > 6 && <div style={{ fontSize: 14, color: C.faint, fontWeight: 600 }}>+ {R.all1.length - 6} more relievers, {sum(R.all1.slice(6), x => x.n)} handoffs</div>}
        </div>
      </div>

      <div style={{ height: 52, flex: 'none', padding: '0 48px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14, color: C.faint, fontWeight: 600 }}>
        <span><b style={{ color: C.orangeText, fontWeight: 800 }}>x9Lab</b> · Bullpen Lab</span>
        <span>MLB Stats API box scores, regular season · through {asOf} · counts only</span>
      </div>
    </div>
  )
}
