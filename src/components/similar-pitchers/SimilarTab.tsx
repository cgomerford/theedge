'use client'

// src/components/similar-pitchers/SimilarTab.tsx
//
// The Pitching Lab's Similar pitchers tab: who throws like him. The question, a "post it fast" panel (the trade-reaction card and its post text), his delivery and mix, his ten nearest same-hand comps, and pitch by pitch:
// for the chosen pitch a 2 x 6 grid of the 12 components it is matched on (how many same-hand pitchers are inside tolerance on each, and on all at once), a slider that widens every tolerance together (x1 to x5), and the
// pitchers inside on every component at that setting. Results (whiffs, chase) sit beside the match for reference and are not part of it.
// `isPro` is REQUIRED. For a free reader the server sends ONE comp (and one per pitch), counts with no names, and the page draws number-free placeholder rows where the rest would be; nothing is blurred and nothing
// hidden is in the page (src/lib/similar-pitchers/data.ts lockForFree). The PNG cards are Pro, and their headshots come from a Pro-only server action. Comps are precomputed (scripts/build_pitcher_comps.py).
// Describes pitches already thrown; nothing looks forward.

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toPng } from 'html-to-image'
import PlayerPhoto from '@/components/pitch-shape/PlayerPhoto'
import MovementMap, { type MapComp } from './MovementMap'
import SimilarCard, { Bars, COMP_COLORS, deliveryTiles } from './SimilarCard'
import SimilarPitchCard from './SimilarPitchCard'
import SimilarTradeCard from './SimilarTradeCard'
import { MLB_TEAMS } from '@/lib/teams'
import GridCells from './GridCells'
import LockedRows from './LockedRows'
import { LEVEL_LABEL, type Level } from '@/lib/milb-shape/levels'
import { C } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { similarExportImages, similarShapeMaps } from '@/app/mlb/lab/pitching-lab/[playerId]/similar/actions'
import type { MovementCellsPayload } from '@/lib/pitch-shape/data'
import { GT } from '@/lib/graphics/constants'
import { COMPONENTS, COMPONENT_ORDER, defaultMult, inside, insideCount, mkey, visibleComps, matchKeys } from '@/lib/similar-pitchers/grid'
import { buildCaption } from '@/lib/similar-pitchers/caption'
import type { CompsData, GridComp } from '@/lib/similar-pitchers/types'

const f1 = (v: number | null | undefined, d = 1) => (v == null ? '—' : v.toFixed(d))
const pc = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v * 100)}%`)
const ORANGE_TEXT = '#B83A0E'
const GOOD_BG = '#EAF6F0'
const TAGS = ['Trade reaction', 'Signing reaction', 'Debut reaction', 'Who he throws like']
const th: React.CSSProperties = { textAlign: 'right', fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute, padding: '6px 8px', fontWeight: 800, whiteSpace: 'nowrap' }
const td: React.CSSProperties = { textAlign: 'right', padding: '7px 8px', borderTop: `1px solid ${C.soft}`, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
const kicker: React.CSSProperties = { fontSize: 10.5, letterSpacing: '.14em', fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase' }
const btnDark: React.CSSProperties = { background: GT.ink, color: '#fff', border: 0, borderRadius: 4, padding: '10px 16px', fontWeight: 800, fontSize: 14, fontFamily: 'inherit' }

export default function SimilarTab({ data, isPro }: { data: CompsData; isPro: boolean }) {
  const router = useRouter()
  const t = data.target
  const last = t.name?.split(' ').slice(-1)[0] ?? 'He'
  const [sel, setSel] = useState(1)
  const [pt, setPt] = useState(data.target.pitches[0]?.type ?? '')
  const [picked, setPicked] = useState<Record<string, number>>({})   // slider settings the reader chose, by pitch type; unset = the page's own pick
  const [compSel, setCompSel] = useState<number | null>(null)
  const comp = data.comps.find(c => c.rank === sel) ?? data.comps[0]
  const cardRef = useRef<HTMLDivElement>(null)
  const [imgs, setImgs] = useState<Record<number, string> | null>(null)
  const [maps, setMaps] = useState<Record<string, MovementCellsPayload>>({})
  const [busy, setBusy] = useState(false)
  const [exportKind, setExportKind] = useState<'arsenal' | 'pitch' | 'trade'>('arsenal')
  const [msg, setMsg] = useState('')
  const [tag, setTag] = useState(TAGS[0])
  const [headline, setHeadline] = useState(data.comps[0]?.name ? `${last} throws like ${data.comps[0].name.split(' ').slice(-1)[0]}` : `${last}: who he throws like`)
  const [club, setClub] = useState('')   // the club he has just joined, for the card's colours; empty = his own club

  const tp = t.pitches.find(p => p.type === pt) ?? t.pitches[0]
  const grid = tp?.grid ?? null
  const mult = grid ? picked[tp.type] ?? defaultMult(grid) : 1
  const shown: GridComp[] = useMemo(() => (grid ? (isPro ? visibleComps(grid, mult, 10) : grid.comps.slice(0, 1)) : []), [grid, isPro, mult])
  const mults = useMemo(() => Object.fromEntries(t.pitches.map(p => [p.type, p.grid ? picked[p.type] ?? defaultMult(p.grid) : 1])), [t.pitches, picked])

  if (!comp) return <div style={{ fontSize: 14, color: C.mute }}>No pitchers match closely enough yet.</div>
  const mapTarget = t.pitches.filter(p => p.hb != null && p.ivb != null).map(p => ({ type: p.type, hb: p.hb as number, ivb: p.ivb as number, usage: p.usage ?? undefined }))
  const mapComp: MapComp[] = [{ color: COMP_COLORS[0], label: comp.name ?? '—', emphasis: true, pitches: comp.lines.filter(l => l.theirs && l.theirs.hb != null && l.theirs.ivb != null).map(l => ({ type: l.type, hb: l.theirs!.hb as number, ivb: l.theirs!.ivb as number })) }]
  const dd = (a: number, b: number, d = 1) => `${f1(a, d)} / ${f1(b, d)}`
  const sgf = (v: number | null | undefined) => (v == null ? '—' : `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`)

  /** kind 'arsenal' = the whole-arsenal card; 'pitch' = the chosen pitch; 'trade' = the trade-reaction card */
  async function exportPng(kind: 'arsenal' | 'pitch' | 'trade') {
    setBusy(true); setMsg('')
    try {
      const ids = kind === 'pitch'
        ? [t.id, ...shown.slice(0, 5).map(c => c.id)]
        : kind === 'trade'
          ? [t.id, ...data.comps.slice(0, 3).map(c => c.id)]
          : [t.id, ...data.comps.slice(0, 5).map(c => c.id)]
      const [got, mp] = await Promise.all([similarExportImages(ids), kind === 'trade' && t.hand ? similarShapeMaps(t.hand as 'R' | 'L', t.pitches.filter(p => p.hb != null && p.ivb != null).map(p => ({ type: p.type, hb: p.hb as number, ivb: p.ivb as number }))) : Promise.resolve({})])
      setExportKind(kind); setMaps(mp); setImgs(got)
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(null))))
      if (kind === 'trade') await new Promise(r => setTimeout(r, 300))   // let the map canvases finish drawing
      const node = cardRef.current
      if (!node) throw new Error('card not ready')
      const url = await toPng(node, { pixelRatio: 2, width: 1080, height: 1350, backgroundColor: GT.paper, cacheBust: true })
      const a = document.createElement('a')
      a.href = url
      const who = (t.name ?? 'pitcher').toLowerCase().replace(/[^a-z0-9]+/g, '-')
      a.download = kind === 'pitch' ? `${who}-${(tp?.type ?? 'pitch').toLowerCase()}-similar-pitches-${data.season}.png` : kind === 'trade' ? `${who}-trade-reaction-${data.season}.png` : `${who}-similar-pitchers-${data.season}.png`
      a.click()
      setMsg('Saved.')
    } catch (e) { console.error('[SimilarTab] export failed:', e instanceof Error ? e.message : e); setMsg('The picture could not be made. Try again.') }
    finally { setBusy(false); setImgs(null) }
  }

  async function copyCaption() {
    try { await navigator.clipboard.writeText(buildCaption(data, mults, window.location.origin)); setMsg('Post text copied.') } catch { setMsg('Could not copy. Select the text and copy it by hand.') }
  }

  const compRow = (c: GridComp, i: number) => {
    const g = grid!
    const ic = insideCount(tp, c.card, g, mult)
    const within = c.pass <= mult + 1e-9
    return (
      <tr key={c.id} onClick={() => setCompSel(compSel === c.id ? null : c.id)} style={{ cursor: 'pointer', background: compSel === c.id ? '#FFF1EA' : undefined }}>
        <td style={{ ...td, textAlign: 'left', fontWeight: 800 }}><i style={{ width: 9, height: 9, borderRadius: 5, border: `2.5px solid ${COMP_COLORS[i % COMP_COLORS.length]}`, display: 'inline-block', marginRight: 6 }} />{c.name} <span style={{ color: C.mute, fontWeight: 600, fontSize: 12 }}>{c.team ?? ''}</span></td>
        <td style={{ ...td, fontWeight: 800 }}>{within ? <span style={{ color: '#0F6E56' }}>{ic.n}/{ic.of}</span> : <span style={{ color: C.mute }} title="Inside on every measure at a wider setting">needs ×{c.pass.toFixed(1)}</span>}</td>
        {COMPONENT_ORDER.map(k => {
          const v = c.card[k]
          const r = grid!.avail.includes(k) ? inside(tp, c.card, k, g.tol, mult) : null
          return <td key={k} style={{ ...td, background: r ? GOOD_BG : undefined, color: r === false ? C.mute : undefined }}>{v == null ? '—' : COMPONENTS[k].fmt(v)}</td>
        })}
        <td style={{ ...td, color: C.mute }}>{pc(c.card.whiff)}</td>
      </tr>
    )
  }

  return (
    <div>
      <style>{CSS}</style>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end', justifyContent: 'space-between', margin: '0 0 12px' }}>
        <div>
          <div style={kicker}>The question</div>
          <h2 style={{ margin: '2px 0 0', fontSize: 28, fontWeight: 800, letterSpacing: '-.015em', lineHeight: 1.1 }}>{data.partial ? `Which MLB pitchers throw like ${last}?` : `Who throws like ${last}?`}</h2>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {data.levels.length > 1 && <label style={{ fontSize: 12.5, fontWeight: 800, color: C.mute, display: 'flex', gap: 6, alignItems: 'center' }}>Level
            <select value={data.level} onChange={e => router.push(`?level=${e.target.value}`)} style={{ border: `1px solid ${C.line}`, borderRadius: 4, padding: '7px 10px', fontFamily: 'inherit', fontSize: 14, background: '#fff' }}>{data.levels.map(l => <option key={l} value={l}>{l === 'mlb' ? 'MLB' : LEVEL_LABEL[l as Level] ?? l}</option>)}</select></label>}
          {data.seasons.length > 1 && <label style={{ fontSize: 12.5, fontWeight: 800, color: C.mute, display: 'flex', gap: 6, alignItems: 'center' }}>Season
            <select value={data.season} onChange={e => router.push(`?season=${e.target.value}`)} style={{ border: `1px solid ${C.line}`, borderRadius: 4, padding: '7px 10px', fontFamily: 'inherit', fontSize: 14, background: '#fff' }}>{data.seasons.map(s => <option key={s} value={s}>{s}</option>)}</select></label>}
        </div>
      </div>
      {msg && <div role="status" style={{ fontSize: 13, color: C.mute, margin: '0 0 8px' }}>{msg}</div>}
      <p style={{ margin: '0 0 16px', fontSize: 15, lineHeight: 1.55, color: '#3d382f', maxWidth: 900 }}>{data.partial ? <>We compare {t.name}, at {LEVEL_LABEL[data.level as Level] ?? data.level}, with every MLB pitcher of the same hand who threw 500+ pitches in {data.season}, on his arm angle, how often he throws each pitch and, pitch by pitch, on speed, ride, run and how often it is in the zone. <b>This level does not track release point, extension, spin or where the pitch crosses the plate, so the match leaves them out.</b> What hitters did against each pitch is shown beside the match but does not decide it.</> : <>We compare {t.name} with every pitcher of the same hand who has thrown 500+ pitches, on how he delivers the ball (arm angle, release height, which side of the rubber he lets go from, extension), how often he throws each pitch, and, pitch by pitch, on speed, ride, run, spin and where it crosses the plate. What hitters did against each pitch is shown beside the match but does not decide it.</>}</p>

      {/* ---------- post it fast ---------- */}
      <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderTop: '3px solid #FF5722', borderRadius: 6, padding: '14px 18px', marginBottom: 16 }}>
        <div style={kicker}>Post it fast</div>
        <h3 style={{ margin: '2px 0 6px', fontSize: 20, fontWeight: 800 }}>A move just happened? Make the card in two clicks</h3>
        {isPro ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <div role="group" aria-label="Tag" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {TAGS.map(x => <button key={x} type="button" aria-pressed={tag === x} onClick={() => setTag(x)} style={{ padding: '7px 12px', borderRadius: 6, border: `1px solid ${tag === x ? GT.ink : C.line}`, background: tag === x ? GT.ink : '#fff', color: tag === x ? '#fff' : GT.ink, fontWeight: 800, fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }}>{x}</button>)}
            </div>
            <select aria-label="New club" value={club} onChange={e => setClub(e.target.value)} style={{ border: `1px solid ${C.line}`, borderRadius: 4, padding: '9px 10px', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, background: '#fff' }}>
              <option value="">His club's colours</option>
              {[...MLB_TEAMS].sort((a, b) => a.name.localeCompare(b.name)).map(tm => <option key={tm.abbrev} value={tm.abbrev}>New club: {tm.name}</option>)}
            </select>
            <input aria-label="Headline" value={headline} onChange={e => setHeadline(e.target.value.slice(0, 60))} style={{ flex: '1 1 260px', minWidth: 220, border: `1px solid ${C.line}`, borderRadius: 4, padding: '9px 10px', fontFamily: 'inherit', fontSize: 15, fontWeight: 700 }} />
            <button type="button" onClick={() => exportPng('trade')} disabled={busy} style={{ ...btnDark, cursor: busy ? 'wait' : 'pointer' }}>{busy ? 'Making the picture…' : 'Download the card'}</button>
            <button type="button" onClick={copyCaption} style={{ background: '#fff', color: GT.ink, border: `1.5px solid ${GT.ink}`, borderRadius: 4, padding: '9px 16px', fontWeight: 800, fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' }}>Copy the post text</button>
          </div>
        ) : (
          <a href="/pricing" style={{ display: 'inline-block', background: '#fff', color: GT.ink, border: `1.5px solid ${GT.ink}`, borderRadius: 4, padding: '9px 16px', fontWeight: 800, fontSize: 14, textDecoration: 'none' }}>The trade-reaction card and post text · Pro</a>
        )}
        <p style={{ margin: '8px 0 0', fontSize: 12.5, color: C.mute, lineHeight: 1.5 }}>One picture, 1080 x 1350: who he throws like, with both photos and the three plainest reasons; his next two comps; his arm angle drawn over the comp’s; both pitch mixes; and each of his pitches against the comp’s same pitch. Choose the club he has joined to use its colours. The post text says who he is closest to and links here. It describes his pitches; it does not grade the move.</p>
      </div>

      <div className="sim-grid">
        {/* ---------- him ---------- */}
        <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: 14 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <PlayerPhoto id={t.id} size={64} round={false} />
            <div><div style={{ fontWeight: 800, fontSize: 18, lineHeight: 1.15 }}>{t.name}</div><div style={{ fontSize: 12.5, color: C.mute }}>{t.hand === 'L' ? 'Left-handed' : 'Right-handed'} · {t.team ?? ''} · {t.nPitches.toLocaleString('en-US')} pitches, {data.season}</div></div>
          </div>
          <div className="sim-tiles">
            {deliveryTiles(t.delivery).map(([k, v]) => <div key={k} style={{ background: C.soft, borderRadius: 6, padding: '8px 10px' }}><div style={{ fontSize: 20, fontWeight: 800 }}>{v}</div><div style={{ fontSize: 10, letterSpacing: '.1em', fontWeight: 800, color: C.mute, textTransform: 'uppercase' }}>{k}</div></div>)}
          </div>
          {t.delivery.relx != null && <div style={{ fontSize: 12, color: C.mute, marginTop: 6 }}>He lets go from the {t.delivery.relx < 0 ? 'third-base' : 'first-base'} side of the rubber (release side {Math.abs(t.delivery.relx).toFixed(1)} ft from the middle, seen from the catcher).</div>}
          <div style={{ fontSize: 10.5, letterSpacing: '.12em', fontWeight: 800, color: C.mute, textTransform: 'uppercase', margin: '12px 0 4px' }}>His mix</div>
          <div style={{ display: 'flex', height: 12, borderRadius: 4, overflow: 'hidden', gap: 1 }}>{Object.entries(t.mix).map(([k, v]) => <div key={k} style={{ flex: v, background: pitchColor(k) }} title={`${pitchLabel(k)} ${Math.round(v * 100)}%`} />)}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', marginTop: 6, fontSize: 12.5 }}>{Object.entries(t.mix).map(([k, v]) => <span key={k} style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}><i style={{ width: 9, height: 9, borderRadius: 5, background: pitchColor(k), display: 'inline-block' }} />{pitchLabel(k)} {Math.round(v * 100)}%</span>)}</div>
        </div>

        {/* ---------- the comps ---------- */}
        <div>
          <div style={{ fontSize: 10.5, letterSpacing: '.12em', fontWeight: 800, color: C.mute, textTransform: 'uppercase', margin: '0 0 6px' }}>His nearest comps, nearest first</div>
          <div style={{ display: 'grid', gap: 6 }}>
            {data.comps.map(c => (
              <button key={c.id} type="button" aria-pressed={c.rank === sel} onClick={() => setSel(c.rank)} style={{ display: 'grid', gridTemplateColumns: '26px 1fr auto', gap: 10, alignItems: 'center', textAlign: 'left', background: c.rank === sel ? '#FFF1EA' : '#fff', border: `1.5px solid ${c.rank === sel ? '#FF5722' : C.line}`, borderRadius: 6, padding: '8px 12px', cursor: 'pointer', fontFamily: 'inherit' }}>
                <span style={{ fontWeight: 800, color: C.mute }}>{c.rank}</span>
                <span style={{ minWidth: 0 }}><b style={{ fontSize: 15 }}>{c.name}</b> <span style={{ fontSize: 12, color: C.mute }}>{c.team ?? ''} · arm angle {f1(c.delivery.arm, 0)}° · {c.nPitches.toLocaleString('en-US')} pitches</span><div style={{ marginTop: 5 }}><Bars g={c.groups} w={52} inline /></div></span>
                <span style={{ textAlign: 'right' }}><span style={{ fontSize: 24, fontWeight: 800, color: c.rank === 1 ? ORANGE_TEXT : GT.ink, lineHeight: 1 }}>{Math.round(c.score)}</span><div style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.1em', color: C.mute }}>SIMILARITY</div></span>
              </button>
            ))}
          </div>
          {!isPro && <LockedRows count={data.hidden} what="comps" />}
          <p style={{ margin: '8px 0 0', fontSize: 12, color: C.mute, lineHeight: 1.5 }}>Similarity is a ranking aid from 0 to 100, not a percentage of anything real. The four bars show how near each comp is on delivery, shape, location and how often each pitch is thrown (longer is nearer).</p>
        </div>
      </div>

      {/* ---------- pitch by pitch ---------- */}
      {t.pitches.length > 0 && tp && (
        <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderTop: '3px solid #FF5722', borderRadius: 6, padding: '16px 18px', marginTop: 16 }}>
          <div style={kicker}>Pitch by pitch</div>
          <h3 style={{ margin: '2px 0 4px', fontSize: 22, fontWeight: 800 }}>Each of his pitches is matched on 12 measures</h3>
          <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.55, color: '#3d382f', maxWidth: 900 }}>A pitch is compared only with the same pitch type from same-hand pitchers who have thrown it 150+ times. A pitcher counts as a match when he is inside the tolerance on every one of the 12 measures at once. Each cell shows how many pitchers are inside on that measure alone. Slide the tolerance wider to let more pitchers in.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '0 0 14px' }}>
            {t.pitches.map(p => {
              const g = p.grid
              const m = g ? picked[p.type] ?? defaultMult(g) : 1
              const c = g ? (isPro ? visibleComps(g, m, 1)[0] : g.comps[0]) : undefined
              return (
                <button key={p.type} type="button" aria-pressed={p.type === tp.type} onClick={() => { setPt(p.type); setCompSel(null) }} style={{ textAlign: 'left', background: p.type === tp.type ? '#FFF1EA' : '#fff', border: `1.5px solid ${p.type === tp.type ? '#FF5722' : C.line}`, borderRadius: 6, padding: '8px 12px', cursor: 'pointer', fontFamily: 'inherit', minWidth: 190 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, fontSize: 14 }}><i style={{ width: 10, height: 10, borderRadius: 5, background: pitchColor(p.type), display: 'inline-block' }} />{pitchLabel(p.type)} <span style={{ fontWeight: 600, color: C.mute, fontSize: 12 }}>{pc(p.usage)}</span></div>
                  <div style={{ fontSize: 12.5, color: '#3d382f', marginTop: 3 }}>{c ? <>closest: <b>{c.name}</b></> : <span style={{ color: C.mute }}>no pitcher inside on all measures</span>}</div>
                </button>
              )
            })}
          </div>

          {!grid ? <p style={{ fontSize: 14, color: C.mute, margin: 0 }}>This pitch has no tolerance grid yet. It appears with the next rebuild of the comps.</p> : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', background: C.soft, borderRadius: 6, padding: '10px 14px', margin: '0 0 12px' }}>
                <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>Tolerance</div>
                <input type="range" aria-label="Tolerance" min={0} max={grid.mults.length - 1} step={1} value={Math.max(0, grid.mults.indexOf(mult))} onChange={e => setPicked(s => ({ ...s, [tp.type]: grid.mults[Number(e.target.value)] }))} style={{ accentColor: '#FF5722', width: 'min(360px, 100%)' }} />
                <div style={{ fontSize: 22, fontWeight: 800, fontVariantNumeric: 'tabular-nums', minWidth: 52 }}>×{mult}</div>
                <div style={{ fontSize: 13, color: '#3d382f' }}>speed ± {(grid.tol.velo * mult).toFixed(1)} mph · ride and run ± {(grid.tol.ivb * mult).toFixed(1)} in · arm angle ± {(grid.tol.arm * mult).toFixed(0)}°</div>
                {picked[tp.type] != null && <button type="button" onClick={() => setPicked(s => { const n = { ...s }; delete n[tp.type]; return n })} style={{ border: `1px solid ${C.line}`, background: '#fff', borderRadius: 4, padding: '6px 10px', fontFamily: 'inherit', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}>Back to the tightest setting that finds 3+</button>}
              </div>
              <GridCells pitch={tp} grid={grid} mult={mult} comp={shown.find(c => c.id === compSel) ?? null} />

              <div style={{ margin: '14px 0 8px' }}>
                {isPro
                  ? <button type="button" onClick={() => exportPng('pitch')} disabled={busy} style={{ ...btnDark, padding: '9px 14px', fontSize: 13.5, cursor: busy ? 'wait' : 'pointer' }}>{busy ? 'Making the picture…' : `Download his ${pitchLabel(tp.type).toLowerCase()} as a PNG`}</button>
                  : <a href="/pricing" style={{ background: '#fff', color: GT.ink, border: `1.5px solid ${GT.ink}`, borderRadius: 4, padding: '8px 14px', fontWeight: 800, fontSize: 13.5, textDecoration: 'none' }}>{`Download his ${pitchLabel(tp.type).toLowerCase()} as a PNG · Pro`}</a>}
              </div>

              {shown.length === 0 ? (
                <p style={{ fontSize: 14, color: C.mute, margin: '8px 0 0' }}>No pitcher throws a {pitchLabel(tp.type).toLowerCase()} inside the tolerance on every measure at ×{mult}. Slide the tolerance wider. Nothing is stretched to find one.</p>
              ) : (
                <div className="sim-cmp">
                  <div style={{ maxWidth: 440 }}>
                    <MovementMap target={[{ type: tp.type, hb: tp.hb as number, ivb: tp.ivb as number, usage: tp.usage ?? undefined }]} minRange={8} label={`His ${pitchLabel(tp.type)} and the same pitch of the pitchers inside tolerance on a ride and run map`}
                      comps={shown.map((c, i): MapComp => ({ color: COMP_COLORS[i % COMP_COLORS.length], label: c.name ?? '—', emphasis: i === 0, pitches: c.card.hb != null && c.card.ivb != null ? [{ type: tp.type, hb: c.card.hb, ivb: c.card.ivb }] : [] }))} />
                    <p style={{ margin: '4px 0 0', fontSize: 12, color: C.mute, lineHeight: 1.5 }}>Filled: his {pitchLabel(tp.type).toLowerCase()}. Rings: each match’s, in the colour of its row. Ride up, run toward the arm side, in inches; zoomed in.</p>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ borderCollapse: 'collapse', fontSize: 13, minWidth: 1100 }}>
                      <thead><tr><th style={{ ...th, textAlign: 'left' }}>Pitcher</th><th style={th}>Inside</th>{COMPONENT_ORDER.map(k => <th key={k} style={th}>{COMPONENTS[k].label}</th>)}<th style={th}>Whiffs</th></tr></thead>
                      <tbody>
                        <tr style={{ background: C.soft }}>
                          <td style={{ ...td, textAlign: 'left', fontWeight: 800 }}>{t.name} <span style={{ color: C.mute, fontWeight: 600 }}>(his)</span></td><td style={td}>—</td>
                          {COMPONENT_ORDER.map(k => <td key={k} style={td}>{tp[k] == null ? '—' : COMPONENTS[k].fmt(tp[k] as number)}</td>)}
                          <td style={{ ...td, color: C.mute }}>{pc(tp.whiff)}</td>
                        </tr>
                        {shown.map(compRow)}
                      </tbody>
                    </table>
                    <p style={{ margin: '6px 0 0', fontSize: 12, color: C.mute, lineHeight: 1.5 }}>Green cells are inside tolerance. “Inside” is how many of his {matchKeys(grid).length} measures the pitcher is inside on; “needs ×” is the tolerance he would need to be inside on all of them. Speed in mph, ride and run in inches (run toward the arm side), release side and plate side in feet from the middle (negative is the third-base side). Whiffs are per swing, for reference only. Source: Statcast via Baseball Savant, {data.season} regular season.</p>
                  </div>
                </div>
              )}
              {!isPro && <LockedRows count={Math.max(0, (grid.all[mkey(mult)] ?? 0) - (shown[0] && shown[0].pass <= mult + 1e-9 ? 1 : 0))} what="pitchers inside tolerance" />}
              {!isPro && shown[0] && shown[0].pass > mult + 1e-9 && <p style={{ fontSize: 13, color: C.mute, margin: '8px 0 0' }}>The closest pitcher shown needs a tolerance of ×{shown[0].pass.toFixed(1)} to be inside on every measure.</p>}
            </>
          )}
        </div>
      )}

      {/* ---------- the chosen comp ---------- */}
      <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderTop: '3px solid #FF5722', borderRadius: 6, padding: '16px 18px', marginTop: 16 }}>
        <div style={kicker}>Side by side</div>
        <h3 style={{ margin: '2px 0 4px', fontSize: 22, fontWeight: 800 }}>{t.name} and {comp.name}</h3>
        <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.55, color: '#3d382f' }}>
          {comp.name} releases from an arm angle of {f1(comp.delivery.arm, 0)}° against {f1(t.delivery.arm, 0)}°{t.delivery.relz != null && t.delivery.ext != null ? <>, at {f1(comp.delivery.relz)} ft against {f1(t.delivery.relz)} ft, with {f1(comp.delivery.ext)} ft of extension against {f1(t.delivery.ext)} ft</> : null}. His pitch types match {pc(comp.coverage)} of what {last} throws.
        </p>
        <div className="sim-cmp">
          <div style={{ maxWidth: 480 }}><MovementMap target={mapTarget} comps={mapComp} label={`${t.name}'s pitches and ${comp.name}'s matching pitches on a ride and run map`} />
            <p style={{ margin: '4px 0 0', fontSize: 12, color: C.mute, lineHeight: 1.5 }}>Filled: {last}’s pitches, sized by how often he throws them. Rings: {comp.name?.split(' ').slice(-1)[0]}’s same pitch, joined by a dashed line.</p></div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', fontSize: 13.5, minWidth: 560 }}>
              <thead><tr><th style={{ ...th, textAlign: 'left' }}>Pitch</th><th style={th}>Usage</th><th style={th}>Speed</th><th style={th}>Ride</th><th style={th}>Run</th><th style={th}>Spin</th><th style={th}>Height</th><th style={th}>In zone</th><th style={th}>Whiffs</th></tr></thead>
              <tbody>{comp.lines.map(l => (
                <tr key={l.type}>
                  <td style={{ ...td, textAlign: 'left', fontWeight: 800 }}><i style={{ width: 9, height: 9, borderRadius: 5, background: pitchColor(l.type), display: 'inline-block', marginRight: 6 }} />{pitchLabel(l.type)}</td>
                  <td style={td}>{pc(l.usage)} / {pc(l.theirUsage)}</td>
                  <td style={td}>{dd(l.mine.velo as number, l.theirs?.velo as number)}</td>
                  <td style={td}>{sgf(l.mine.ivb)} / {sgf(l.theirs?.ivb)}</td>
                  <td style={td}>{sgf(l.mine.hb)} / {sgf(l.theirs?.hb)}</td>
                  <td style={td}>{f1(l.mine.spin, 0)} / {f1(l.theirs?.spin, 0)}</td>
                  <td style={td}>{f1(l.mine.pz, 1)} / {f1(l.theirs?.pz, 1)} ft</td>
                  <td style={td}>{pc(l.mine.zone)} / {pc(l.theirs?.zone)}</td>
                  <td style={{ ...td, color: C.mute }}>{pc(l.mine.whiff)} / {pc(l.theirs?.whiff)}</td>
                </tr>))}</tbody>
            </table>
            <p style={{ margin: '6px 0 0', fontSize: 12, color: C.mute, lineHeight: 1.5 }}>Each cell reads him / {comp.name?.split(' ').slice(-1)[0]}. Speed in mph, ride and run in inches (run toward the arm side), height is where the pitch crosses the plate. Whiffs are per swing, for reference only: they are not counted in the match. A dash means he does not throw it or the sample is empty. Source: {data.partial ? 'Statcast via Baseball Savant (minor-league feed for him, MLB for the comps)' : 'Statcast via Baseball Savant'}, {data.season} regular season.</p>
          </div>
        </div>
      </div>

      {imgs && <div style={{ position: 'fixed', left: -20000, top: 0, pointerEvents: 'none' }} aria-hidden><div ref={cardRef}>
        {exportKind === 'pitch' && tp ? <SimilarPitchCard data={data} pitch={tp} comps={shown} mult={mult} images={imgs} />
          : exportKind === 'trade' ? <SimilarTradeCard data={data} images={imgs} tag={tag} headline={headline} club={club || null} maps={maps} />
            : <SimilarCard data={data} images={imgs} />}
      </div></div>}
    </div>
  )
}

const CSS = `
.sim-grid{display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr);gap:20px;align-items:start}
.sim-tiles{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.sim-cmp{display:grid;grid-template-columns:minmax(0,440px) minmax(0,1fr);gap:22px;align-items:start}
@media(max-width:1000px){.sim-grid,.sim-cmp{grid-template-columns:minmax(0,1fr)}}
`
