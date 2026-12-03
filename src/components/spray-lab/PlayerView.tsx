'use client'

// src/components/spray-lab/PlayerView.tsx
//
// The Spray Lab's player view, shown when a hitter is chosen (the Pitch Shape Lab pattern: a league view first, then the one hitter in depth). A banner with his league numbers, then four story tabs, each opening with its question:
//   1 Where he hits it           his pulled fly ball and line drive rate; Pro: his balls on the field and his share in each zone against the league
//   2 What direction changed     Pro: wall-scrapers, the cost of pulled grounders and the net (the decomposition of his spray gap)
//   3 Is it his habit            his pulled-air rate and his results against Statcast's number season by season, against the league
//   4 Who hits it like him       hitters in his power group with the nearest pulled-air rate; click one to switch
// `isPro` is a REQUIRED prop: Pro fields arrive only for Pro readers and his balls come from a Pro-only server action, so a free reader gets a locked card with no numbers. Describes balls already hit; nothing looks forward.

import { Suspense, useEffect, useMemo, useState } from 'react'
import Tabs from '@/components/ui/Tabs'
import PlayerPhoto from '@/components/pitch-shape/PlayerPhoto'
import { BODY, GREY, INK, LINE, ORANGE, ORANGE_TEXT, SOFT, fmtN, pct1, pts, w3 } from './format'
import { sprayBallsFor } from '@/app/mlb/lab/spray/actions'
import { ZONES, leagueZoneShares, repeatability, zoneShares } from '@/lib/spray-lab/league'
import type { Placed } from './charts'
import type { ModelState, SprayBall, SprayRow } from '@/lib/spray-lab/data'
import type { HexRow } from '@/lib/spray-lab/hex'

const TABS = [
  { id: 'where', label: 'Where he hits it' },
  { id: 'changed', label: 'What direction changed', badge: 'PRO' },
  { id: 'habit', label: 'Is it his habit' },
  { id: 'like', label: 'Who hits it like him' },
]
const QUESTION: Record<string, string> = {
  where: 'Where does he hit the ball in the air, and how many are close to a wall?',
  changed: 'What did counting direction change for his number?',
  habit: 'Is this his habit, or one season?',
  like: 'Who hits the ball like him?',
}
const note: React.CSSProperties = { margin: '8px 0 0', fontSize: 12.5, lineHeight: 1.5, color: BODY }

export const tabIds = TABS.map(t => t.id)

export default function PlayerView({ row, placed, allRows, hex, model, isPro, tab, onTab, onSelect, onBack, season }: {
  row: SprayRow; placed: Placed[]; allRows: SprayRow[]; hex: HexRow[] | null; model: ModelState; isPro: boolean; tab: string; onTab: (t: string) => void; onSelect: (id: number) => void; onBack: () => void; season: number
}) {
  const open = model.status === 'passed' || model.status === 'experimental'
  const me = placed.find(p => p.batterId === row.batterId)
  const byPull = useMemo(() => [...placed].filter(p => p.pullFlyLineRate != null).sort((a, b) => (b.pullFlyLineRate as number) - (a.pullFlyLineRate as number)), [placed])
  const byResid = useMemo(() => [...placed].sort((a, b) => b.resid - a.resid), [placed])
  const pullRank = byPull.findIndex(p => p.batterId === row.batterId) + 1
  const residRank = byResid.findIndex(p => p.batterId === row.batterId) + 1
  const idx = Math.max(0, TABS.findIndex(t => t.id === tab))
  const next = TABS[idx + 1]
  const stat = (v: string, k: string, s?: string) => <div><div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.1 }}>{v}</div><div style={{ fontSize: 10.5, letterSpacing: '.12em', fontWeight: 800, textTransform: 'uppercase', opacity: 0.8 }}>{k}</div>{s ? <div style={{ fontSize: 11.5, opacity: 0.75 }}>{s}</div> : null}</div>
  return (
    <section aria-label={`${row.name ?? 'Hitter'} in the Spray Lab`}>
      <div style={{ background: INK, color: '#fff', borderRadius: 6, borderTop: `4px solid ${ORANGE}`, padding: '18px 20px', marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <PlayerPhoto id={row.batterId} size={72} round={false} />
          <div style={{ minWidth: 0, flex: '1 1 220px' }}>
            <div style={{ fontSize: 11, letterSpacing: '.14em', fontWeight: 800, color: '#FDE047', textTransform: 'uppercase' }}>Spray Lab · {season}</div>
            <h2 style={{ margin: '2px 0 0', fontSize: 'clamp(28px, 4vw, 40px)', fontWeight: 800, letterSpacing: '-.015em', lineHeight: 1.05 }}>{row.name ?? 'Hitter'}</h2>
            <div style={{ fontSize: 13, opacity: 0.8 }}>{row.team ?? ''}{row.powerGroup != null ? ` · power group ${row.powerGroup} of 4 (4 hits it hardest)` : ''}</div>
          </div>
          <button type="button" onClick={onBack} style={{ border: '1.5px solid #fff', background: 'transparent', color: '#fff', borderRadius: 4, padding: '8px 14px', fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>Back to the league view</button>
        </div>
        <div className="spl-strip">
          {stat(fmtN(row.bbe), 'Balls in play')}
          {stat(pct1(row.pullFlyLineRate), 'Pulls the air', pullRank ? `${pullRank} of ${byPull.length} hitters` : undefined)}
          {stat(me ? pts(me.resid) : '—', 'Results vs Statcast', residRank ? `${residRank} of ${byResid.length} hitters` : undefined)}
          {stat(`${w3(row.woba)} / ${w3(row.xwoba)}${open ? ` / ${w3(row.sxwoba)}` : ''}`, open ? 'wOBA / xwOBA / sxwOBA' : 'wOBA / xwOBA', open ? 'sxwOBA is experimental' : 'on contact')}
        </div>
      </div>

      <div style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, padding: '6px 20px 18px', marginBottom: 18 }}>
        <Suspense fallback={null}><Tabs tabs={TABS} value={tab} onChange={onTab} urlSync={false} sticky={false} label="The hitter's story" /></Suspense>
        <div style={{ padding: '14px 2px 4px' }}>
          <div style={{ fontSize: 10.5, letterSpacing: '.14em', fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase' }}>The question</div>
          <p style={{ margin: '2px 0 14px', fontSize: 18, fontWeight: 700, color: INK, lineHeight: 1.35 }}>{QUESTION[tab] ?? QUESTION.where}</p>
          {tab === 'where' && <Where row={row} hex={hex} isPro={isPro} season={season} />}
          {tab === 'changed' && (isPro && row.pro ? <Decomposition row={row} open={open} /> : <ProLocked />)}
          {tab === 'habit' && <Habit row={row} allRows={allRows} season={season} />}
          {tab === 'like' && <Like row={row} placed={placed} onSelect={onSelect} />}
          {next && <div style={{ marginTop: 18, paddingTop: 12, borderTop: `1px solid ${LINE}`, textAlign: 'right' }}><button type="button" onClick={() => onTab(next.id)} style={{ background: INK, color: '#fff', border: 0, borderRadius: 4, padding: '10px 18px', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>Next: {next.label} →</button></div>}
        </div>
      </div>
    </section>
  )
}

// ---------- 1 where he hits it ----------

function Where({ row, hex, isPro, season }: { row: SprayRow; hex: HexRow[] | null; isPro: boolean; season: number }) {
  return (
    <div>
      <p style={{ margin: '0 0 12px', fontSize: 15, lineHeight: 1.55, color: BODY, maxWidth: 800 }}>
        {row.name ?? 'He'} pulled fly balls and line drives on <b style={{ color: INK }}>{pct1(row.pullFlyLineRate)}</b> of his balls in play (n = {row.nPullFlyLine == null ? '—' : fmtN(row.nPullFlyLine)} of {fmtN(row.bbe)}). A pulled fly ball or line drive is one hit more than 15 degrees toward his own side of the field in the air.
      </p>
      {isPro ? <SprayChart row={row} hex={hex} season={season} /> : (
        <div style={{ background: SOFT, borderRadius: 6, padding: '14px 16px', maxWidth: 560 }}>
          <div style={{ fontWeight: 800, fontSize: 16, color: INK }}>His balls on the field are part of Pro</div>
          <p style={{ margin: '6px 0 10px', fontSize: 14, color: BODY, lineHeight: 1.5 }}>The spray chart shows every ball in play, the wall-scrapers and the pulled grounders, and his share in each of five zones against the league.</p>
          <a href="/pricing" style={{ display: 'inline-block', background: ORANGE, color: '#fff', fontWeight: 800, fontSize: 14, padding: '9px 16px', borderRadius: 4, textDecoration: 'none' }}>See Pro</a>
        </div>
      )}
    </div>
  )
}

function SprayChart({ row, hex, season }: { row: SprayRow; hex: HexRow[] | null; season: number }) {
  const [balls, setBalls] = useState<SprayBall[] | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    setBalls(undefined)
    sprayBallsFor(row.batterId, season).then(b => { if (live) setBalls(b) }).catch(e => { console.error('[SprayChart] sprayBallsFor failed:', e instanceof Error ? e.message : e); if (live) setBalls(null) })
    return () => { live = false }
  }, [row.batterId, season])
  const league = useMemo(() => (hex ? leagueZoneShares(hex, 'air') : null), [hex])
  const mine = useMemo(() => (balls ? zoneShares(balls.filter(b => b.type === 'fly_ball' || b.type === 'line_drive').map(b => b.angle)) : null), [balls])
  if (balls === undefined) return <p style={note}>Reading his balls in play…</p>
  if (balls === null || balls.length === 0) return <p style={note}>His balls in play are not loaded for {season}.</p>
  const kind = (b: SprayBall): 'scraper' | 'gb' | 'other' => {
    const air = b.type === 'fly_ball' || b.type === 'line_drive'
    if (b.angle > 15 && air && b.ev >= 95 && b.ev <= 105 && b.la >= 20 && b.la <= 35) return 'scraper'
    if (b.angle > 15 && b.type === 'ground_ball') return 'gb'
    return 'other'
  }
  const hx = 126.5, hy = 199
  const nAir = balls.filter(b => b.type === 'fly_ball' || b.type === 'line_drive').length
  return (
    <div className="spl-where">
      <div>
        <svg viewBox="0 0 250 215" width="100%" role="img" aria-label={`Spray chart of ${balls.length} balls in play`} style={{ display: 'block', maxWidth: 560 }}>
          <path d={`M${hx} ${hy} L0 72.5 Q126.5 -42 250 75.5 Z`} fill="#F4F0E6" stroke="#C9C1B1" strokeWidth={1} />
          <path d="M0 72.5 Q126.5 -42 250 75.5" fill="none" stroke={INK} strokeWidth={2.5} />
          <path d={`M${hx} ${hy} L${hx + 28} 171 L${hx} 143 L${hx - 28} 171 Z`} fill="none" stroke="#C9C1B1" />
          {balls.filter(b => kind(b) === 'other').map((b, i) => <circle key={`o${i}`} cx={b.x} cy={b.y} r={1.7} fill={GREY} fillOpacity={0.7} />)}
          {balls.filter(b => kind(b) === 'gb').map((b, i) => <circle key={`g${i}`} cx={b.x} cy={b.y} r={2.4} fill="none" stroke={INK} strokeWidth={1} />)}
          {balls.filter(b => kind(b) === 'scraper').map((b, i) => <circle key={`s${i}`} cx={b.x} cy={b.y} r={3} fill={ORANGE} stroke={INK} strokeWidth={0.6}><title>{`${b.event ?? 'ball in play'}, ${b.ev.toFixed(0)} mph, ${b.la.toFixed(0)} degrees`}</title></circle>)}
        </svg>
        <p style={note}>n = {fmtN(balls.length)} balls in play, {season}. Orange: wall-scrapers, pulled fly balls and line drives hit 95 to 105 mph at 20 to 35 degrees. Ringed: pulled ground balls. Grey: everything else. He bats {balls[0].stand === 'L' ? 'left-handed, so his pull side is right field' : 'right-handed, so his pull side is left field'}. Field outline is illustrative. Source: Statcast via Baseball Savant.</p>
      </div>
      <div>
        <div style={{ fontWeight: 800, fontSize: 15, color: INK, marginBottom: 6 }}>His fly balls and line drives, by zone, against the league</div>
        {mine && league ? ZONES.map((z, i) => (
          <div key={z} style={{ display: 'grid', gridTemplateColumns: '84px minmax(0,1fr) 70px', gap: 8, alignItems: 'center', margin: '6px 0', fontSize: 13 }}>
            <b>{z}</b>
            <div>
              <div style={{ height: 11, background: '#F1EEE6', borderRadius: 3, margin: '2px 0' }}><div style={{ width: `${Math.min(100, mine[i] * 100 * 1.6)}%`, height: '100%', background: ORANGE, borderRadius: 3 }} /></div>
              <div style={{ height: 11, background: '#F1EEE6', borderRadius: 3, margin: '2px 0' }}><div style={{ width: `${Math.min(100, league[i] * 100 * 1.6)}%`, height: '100%', background: '#C9C1B1', borderRadius: 3 }} /></div>
            </div>
            <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: INK, fontWeight: 800 }}>{(mine[i] * 100).toFixed(0)}% <span style={{ color: BODY, fontWeight: 600 }}>/ {(league[i] * 100).toFixed(0)}%</span></span>
          </div>
        )) : <p style={note}>Zone shares load with the field data.</p>}
        <p style={note}><b style={{ color: ORANGE_TEXT }}>Orange</b> is his share of his fly balls and line drives in each zone (n = {fmtN(nAir)}); <b>grey</b> is the league’s. Zones are five 18-degree slices toward the hitter’s own pull side.</p>
      </div>
    </div>
  )
}

// ---------- 2 what direction changed (Pro) ----------

function ProLocked() {
  return (
    <div style={{ background: SOFT, borderRadius: 6, padding: '16px 18px', maxWidth: 560 }}>
      <div style={{ fontWeight: 800, fontSize: 17, color: INK }}>The per-hitter view is part of Pro</div>
      <ul style={{ margin: '8px 0 10px', paddingLeft: 20, fontSize: 14, lineHeight: 1.55, color: BODY }}>
        <li>Wall-scrapers, with the number of balls behind each figure</li>
        <li>The cost of his pulled ground balls, and the net of the two</li>
        <li>His spray chart, ball by ball, and his share in each zone</li>
      </ul>
      <a href="/pricing" style={{ display: 'inline-block', background: ORANGE, color: '#fff', fontWeight: 800, fontSize: 14, padding: '9px 16px', borderRadius: 4, textDecoration: 'none' }}>See Pro</a>
    </div>
  )
}

function Tile({ k, v, n, hint }: { k: string; v: string; n: string; hint: string }) {
  return (
    <div style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, padding: '12px 14px' }}>
      <div style={{ fontSize: 10.5, letterSpacing: '.1em', fontWeight: 800, color: BODY, textTransform: 'uppercase' }}>{k}</div>
      <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-.02em', color: INK, lineHeight: 1.15 }}>{v}</div>
      <div style={{ fontSize: 12, color: BODY }}>{n}</div>
      <div style={{ fontSize: 11.5, color: BODY, marginTop: 3, lineHeight: 1.35 }}>{hint}</div>
    </div>
  )
}

function Decomposition({ row, open }: { row: SprayRow; open: boolean }) {
  const p = row.pro!
  return (
    <div>
      <div className="spl-tiles">
        <Tile k="Wall-scrapers" v={p.wallScraperRate == null ? 'small sample' : pct1(p.wallScraperRate)} n={p.nWallScraper == null ? `under 40 pulled fly balls and line drives (n = ${row.nPullFlyLine ?? '—'})` : `n = ${fmtN(p.nWallScraper)} of ${fmtN(row.bbe)} balls in play`} hint="Pulled fly balls and line drives hit 95 to 105 mph at 20 to 35 degrees, the ones a close wall turns into home runs." />
        <Tile k="What direction changed" v={open ? (p.wallScraperGain == null ? 'small sample' : pts(p.wallScraperGain)) : 'not published yet'} n={open ? `across his ${fmtN(row.bbe)} balls in play` : 'shown once sxwOBA is published'} hint="Our model’s number for those balls minus Statcast’s, per ball in play. Experimental." />
        <Tile k="Cost of pulled grounders" v={p.grounderTax == null ? 'small sample' : pts(p.grounderTax)} n={p.nPulledGb == null ? 'under 20 pulled grounders' : `n = ${fmtN(p.nPulledGb)} pulled ground balls`} hint="What happened minus Statcast’s number on grounders pulled hard into the defence. Below zero is a cost." />
        <Tile k="Net of the two" v={open ? (p.netPull == null ? 'small sample' : pts(p.netPull)) : 'not published yet'} n={open ? 'per ball in play' : 'shown once sxwOBA is published'} hint="The pulled fly-ball change plus the grounder cost, on the same per-ball scale." />
      </div>
      <p style={note}>Points of wOBA on contact. {open ? 'The model is experimental: it did not beat Statcast’s xwOBA in our test, so read these as a description of what this contact has produced.' : ''} Defence and shifts are not adjusted for.</p>
    </div>
  )
}

// ---------- 3 is it his habit ----------

function Habit({ row, allRows, season }: { row: SprayRow; allRows: SprayRow[]; season: number }) {
  const mine = allRows.filter(r => r.batterId === row.batterId).sort((a, b) => a.season - b.season)
  const league = (yr: number) => { const g = allRows.filter(r => r.season === yr && r.bbe >= 150 && r.pullFlyLineRate != null && r.woba != null && r.xwoba != null); return g.length ? { pull: g.reduce((a, r) => a + (r.pullFlyLineRate as number), 0) / g.length, res: g.reduce((a, r) => a + ((r.woba as number) - (r.xwoba as number)), 0) / g.length } : null }
  const rep = repeatability(allRows, season)
  return (
    <div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', fontSize: 14, minWidth: 520 }}>
          <thead><tr>{['Season', 'He pulls the air', 'League', 'His results vs Statcast', 'League', 'n balls'].map((h, i) => <th key={h + i} style={{ textAlign: i ? 'right' : 'left', fontSize: 10.5, letterSpacing: '.1em', textTransform: 'uppercase', color: BODY, padding: '6px 12px 6px 0', fontWeight: 800 }}>{h}</th>)}</tr></thead>
          <tbody>{mine.map(r => { const l = league(r.season); return (
            <tr key={r.season} style={{ borderTop: `1px solid ${LINE}`, fontWeight: r.season === season ? 800 : 400 }}>
              <td style={tdc}>{r.season}</td><td style={{ ...tdc, textAlign: 'right' }}>{pct1(r.pullFlyLineRate)}</td><td style={{ ...tdc, textAlign: 'right', color: BODY }}>{l ? pct1(l.pull) : '—'}</td>
              <td style={{ ...tdc, textAlign: 'right' }}>{r.woba != null && r.xwoba != null ? pts(r.woba - r.xwoba) : '—'}</td><td style={{ ...tdc, textAlign: 'right', color: BODY }}>{l ? pts(l.res) : '—'}</td><td style={{ ...tdc, textAlign: 'right', color: BODY }}>{fmtN(r.bbe)}</td>
            </tr>) })}</tbody>
        </table>
      </div>
      <p style={{ margin: '12px 0 0', fontSize: 15, lineHeight: 1.55, color: BODY, maxWidth: 800 }}>
        {rep ? <>Across the league, how often a hitter pulls the air carries over from one season to the next (r = {rep.pullR.toFixed(2)}), while how far his results land above or below Statcast’s number mostly does not (r = {rep.residR.toFixed(2)}; {fmtN(rep.n)} hitters, {season - 1} to {season}). So his rate on the left is more of a habit than the gap on the right.</> : 'There are too few hitters with two seasons of enough balls in play to say what carries over.'}
      </p>
      <p style={note}>Only seasons with the minimum balls in play are shown. League figures are the average of hitters with that minimum. Points of wOBA on contact. Source: Statcast via Baseball Savant.</p>
    </div>
  )
}
const tdc: React.CSSProperties = { padding: '8px 12px 8px 0', fontVariantNumeric: 'tabular-nums', color: INK }

// ---------- 4 who hits it like him ----------

function Like({ row, placed, onSelect }: { row: SprayRow; placed: Placed[]; onSelect: (id: number) => void }) {
  const near = useMemo(() => placed.filter(p => p.batterId !== row.batterId && p.powerGroup === row.powerGroup && p.pullFlyLineRate != null && row.pullFlyLineRate != null)
    .sort((a, b) => Math.abs((a.pullFlyLineRate as number) - (row.pullFlyLineRate as number)) - Math.abs((b.pullFlyLineRate as number) - (row.pullFlyLineRate as number))).slice(0, 8), [placed, row])
  if (!near.length) return <p style={{ fontSize: 14, color: BODY }}>No other hitters in his power group meet the filters.</p>
  return (
    <div>
      <table style={{ borderCollapse: 'collapse', fontSize: 14, width: '100%', maxWidth: 680 }}>
        <thead><tr>{['Hitter', 'Pulls the air', 'Results vs Statcast', 'n balls'].map((h, i) => <th key={h} style={{ textAlign: i ? 'right' : 'left', fontSize: 10.5, letterSpacing: '.1em', textTransform: 'uppercase', color: BODY, padding: '6px 12px 6px 0', fontWeight: 800 }}>{h}</th>)}</tr></thead>
        <tbody>{near.map(p => (
          <tr key={p.batterId} onClick={() => onSelect(p.batterId)} style={{ borderTop: `1px solid ${LINE}`, cursor: 'pointer' }}>
            <td style={tdc}><b>{p.name ?? '—'}</b> <span style={{ color: BODY, fontSize: 12 }}>{p.team ?? ''}</span></td>
            <td style={{ ...tdc, textAlign: 'right' }}>{pct1(p.pullFlyLineRate)}</td><td style={{ ...tdc, textAlign: 'right' }}>{pts(p.resid)}</td><td style={{ ...tdc, textAlign: 'right', color: BODY }}>{fmtN(p.bbe)}</td>
          </tr>))}</tbody>
      </table>
      <p style={note}>Hitters in his power group (group {row.powerGroup ?? '—'}, ranked by 90th-percentile exit speed) whose pulled-air rate is nearest his, {pct1(row.pullFlyLineRate)}. Click a name to open him. Points of wOBA on contact.</p>
    </div>
  )
}
