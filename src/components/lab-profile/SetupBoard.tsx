'use client'

// src/components/lab-profile/SetupBoard.tsx
//
// The AB Setup tab (George, 2026-12-23): how he sets up an at-bat. Replay a real one on the hitter's zones; Pro adds what he throws
// after each result and where hitters met the ball. The earlier Setup tab stays behind the Old / New slider.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { C, SANS } from '@/components/team/ui'
import { pitchColor } from '@/lib/mlb'
import type { SetupData } from '@/lib/lab-profile/setup'
import { CSS as LO_CSS } from './LocationBoard'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'
import SetupReplay from './SetupReplay'
import SetupRead from './SetupRead'
import SetupTable from './SetupTable'

type View = 'replay' | 'read' | 'data'
const VIEWS: { key: View; label: string; question: string; pro: boolean }[] = [
  { key: 'replay', label: 'Replay an at-bat', question: 'How did he set this hitter up, pitch by pitch?', pro: false },
  { key: 'read', label: 'Read the swing', question: 'What did the swing tell him, and how did he answer it?', pro: true },
  { key: 'data', label: 'All the data', question: 'Every way he has set up an at-bat', pro: true },
]

export default function SetupBoard({ data, isPro }: { data: SetupData | null; isPro: boolean }) {
  const [view, setView] = useState<View>('replay')
  const style = <style>{LO_CSS + CSS}</style>

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!data || !data.pitches.length) return null
    const ps = data.pitches
    const STRIKES = new Set(['called_strike', 'swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip', 'hit_into_play', 'foul_bunt', 'missed_bunt'])
    const WHIFFS = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip'])
    const SWINGS = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip', 'hit_into_play', 'foul_bunt', 'missed_bunt'])
    const p00 = ps.filter(p => p.b === 0 && p.k === 0)
    const p2k = ps.filter(p => p.k === 2)
    const pAhead = ps.filter(p => p.k > p.b)
    const pBehind = ps.filter(p => p.b > p.k)
    const topOf = (arr: typeof ps) => {
      const m = new Map<string, number>()
      for (const p of arr) m.set(p.t, (m.get(p.t) ?? 0) + 1)
      const best = [...m.entries()].sort((a, b) => b[1] - a[1])[0]
      return best ? { code: best[0], name: data.names[best[0]] ?? best[0], share: best[1] / Math.max(1, arr.length) } : null
    }
    const fps = p00.length ? p00.filter(p => STRIKES.has(p.r)).length / p00.length : null
    const sw2k = p2k.filter(p => SWINGS.has(p.r))
    const wh2k = sw2k.length ? p2k.filter(p => WHIFFS.has(p.r)).length / sw2k.length : null
    const top00 = topOf(p00)
    const top2k = topOf(p2k)
    const states = [
      { label: '0-0 First pitch', arr: p00 },
      { label: 'Pitcher ahead', arr: pAhead },
      { label: 'Hitter ahead', arr: pBehind },
      { label: 'Two strikes', arr: p2k },
    ]
    return {
      tabKey: 'setup',
      tabLabel: 'AB Setup',
      headline: 'How he opens plate appearances and finishes hitters with two strikes.',
      season: data.season,
      sampleNote: `${ps.length.toLocaleString('en-US')} pitches through ${data.through} · Baseball Savant`,
      kpis: [
        { label: 'First-Pitch Strike', value: fps != null ? `${Math.round(fps * 100)}%` : '–', sub: `${p00.length} 0-0 pitches`, accent: 'blue' },
        { label: '0-0 Primary', value: top00 ? top00.name : '–', sub: top00 ? `${Math.round(top00.share * 100)}% usage` : undefined },
        { label: '2-Strike Go-To', value: top2k ? top2k.name : '–', sub: top2k ? `${Math.round(top2k.share * 100)}% usage` : undefined },
        { label: '2-Strike Whiff%', value: wh2k != null ? `${(wh2k * 100).toFixed(1)}%` : '–', sub: `${sw2k.length} 2-strike swings` },
      ],
      visual: {
        kind: 'bars',
        title: 'Primary pitch choice by count state',
        subtitle: 'Dominant weapon and usage share as the at-bat evolves',
        rows: states.map(st => {
          const top = topOf(st.arr)
          return {
            label: st.label,
            sub: top ? top.name : 'No data',
            valueText: top ? `${Math.round(top.share * 100)}%` : '–',
            detail: `${st.arr.length} pitches`,
            fill: top?.share ?? 0,
            color: top ? pitchColor(top.code) : '#1D4ED8',
          }
        }),
      },
      highlights: [
        { label: 'Tracked at-bats', value: String(new Set(ps.map(p => `${p.g}:${p.a}`)).size), tone: 'blue' },
        { label: 'Two-strike pitches', value: String(p2k.length) },
        { label: 'Pitcher-ahead pitches', value: String(pAhead.length) },
      ],
    }
  }, [data])
  useTabShareCard(shareSpec)

  if (!data || !data.pitches.length) return <div className="lo lo-empty" style={{ fontFamily: SANS }}>{style}No stored pitches to build at-bats from yet.</div>
  const def = VIEWS.find(v => v.key === view)!
  return (
    <div className="lo su" style={{ fontFamily: SANS }}>
      {style}
      <div className="lo-tabs" role="tablist">
        {VIEWS.map(v => <button key={v.key} type="button" role="tab" aria-selected={view === v.key} onClick={() => setView(v.key)}>{v.label}{v.pro && <small>PRO</small>}</button>)}
      </div>
      <section className="lo-card">
        <h2>{def.question}</h2>
        {def.pro && !isPro ? (
          <div className="lo-lock">
            <p>{view === 'data' ? 'Every combination of pitches he has used to set up an at-bat, with what happened, and every pitch on its own row.' : 'Early, on it or late: what he threw next, with real examples and what happened.'}</p>
            <Link href="/pricing">See Pro</Link>
          </div>
        ) : view === 'replay' ? <SetupReplay data={data} isPro={isPro} /> : view === 'read' ? <SetupRead data={data} /> : <SetupTable data={data} />}
      </section>
      <p className="lo-foot">{data.season} regular season, through {data.through}. Source: MLB Statcast pitch and bat-tracking data.</p>
    </div>
  )
}

const CSS = `
.su-pick{font-size:12px;font-weight:600;color:${C.mute};display:flex;align-items:center;gap:8px;min-width:0}
.su-pick select{max-width:min(340px,100%);min-width:0}
.su-steps{display:flex;gap:6px;overflow-x:auto;scroll-snap-type:x proximity;align-items:stretch}
.lo .su-steps button{flex:1 0 104px;scroll-snap-align:start;min-height:56px;text-align:left;padding:8px;background:${C.card};border:1px solid ${C.line};border-top:4px solid;border-radius:6px;color:${C.ink}}
.lo .su-steps button[aria-pressed=true]{background:${C.sand};border-color:${C.ink}}
.su-steps small,.su-steps span{display:block;font-size:11px;color:${C.mute}}.su-steps b{display:block;font-size:12px}
.su-out{flex:0 0 auto;align-self:center;font-size:14px;font-weight:800;padding:0 8px}
.su-replay{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:24px;align-items:start}
.su-replay figure{margin:0;display:flex;flex-direction:column;gap:8px;position:sticky;top:72px}
.lo .su-replay figure svg{width:100%;max-width:430px;margin:0 auto;display:block}
.su-replay figcaption,.su-two figcaption,.su figure>figcaption{font-size:12px;color:${C.mute};margin:0}
.su-view{position:relative;width:100%}
.su-scroll{overflow:auto;max-height:70vh;border:1px solid ${C.line};border-radius:6px}
.su-scroll table{border-collapse:separate;border-spacing:0;width:100%;font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}
.su-scroll th,.su-scroll td{padding:8px 12px;border-bottom:1px solid ${C.line};text-align:right;background:${C.card}}
.su-scroll .txt{text-align:left}.su-scroll th{position:sticky;top:0;z-index:2;background:${C.sand};padding:0 4px}
.lo .su-scroll th button{min-height:44px;width:100%;border:0;background:none;padding:0 8px;font-size:11px;font-weight:700;color:${C.body};text-align:inherit}
.su-scroll td:first-child,.su-scroll th:first-child{position:sticky;left:0;z-index:1;border-right:1px solid ${C.line}}
.su-scroll th:first-child{z-index:3}.su-scroll td:first-child{font-weight:700;white-space:normal;min-width:130px;max-width:380px}
.su-scroll tr.thin td{color:${C.faint}}.su-scroll tbody tr:nth-child(even) td{background:${C.cream}}
.su-split{display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:12px;font-weight:600;color:${C.mute}}
.lo .su-split button{min-height:44px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};color:${C.ink};font-weight:700}
.lo .su-split button[aria-pressed=true]{border-color:${C.orange};background:${C.orangeTint};color:${C.orangeText}}
.su-replay figure .su-view{max-width:430px;margin:0 auto}
.su-ball3d{position:absolute;aspect-ratio:1;transform:translate(-50%,-50%);border:2px solid;border-radius:50%;pointer-events:none;box-sizing:content-box}
.su-ball3d>span,.su-ball3d>span>canvas{width:100%!important;height:100%!important;display:block!important}
.su-ball3d>b{position:absolute;right:-7px;top:-7px;min-width:15px;height:15px;border-radius:50%;color:#fff;font-size:10px;line-height:15px;text-align:center;text-shadow:0 0 2px ${C.ink}}
.lo .su-again{align-self:center;min-height:44px;padding:0 16px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};color:${C.ink};font-weight:700}
.su-swingbat{animation:su-bat 2.4s cubic-bezier(.5,0,.3,1) infinite}.su-ballin{animation:su-ballin 2.4s linear infinite}.su-ballby{animation:su-ballby 2.4s linear infinite}
@keyframes su-bat{0%,24%{transform:rotate(var(--from))}45%,100%{transform:rotate(var(--to))}}
@keyframes su-ballin{0%{transform:translateY(-44px);opacity:0}12%{opacity:1}45%,100%{transform:translateY(0)}}
@keyframes su-ballby{0%{transform:translateY(-96px);opacity:0}12%{opacity:1}60%,100%{transform:translateY(0)}}
@media(prefers-reduced-motion:reduce){.su-swingbat,.su-ballin,.su-ballby{animation:none}}
.su-cards{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;min-width:0}
.su-cards li{border:1px solid ${C.line};border-radius:6px;padding:12px;font-size:13px}
.su-cards li.open{border-color:${C.ink};background:${C.cream}}
.su-cards header{display:flex;align-items:center;gap:8px}.su-cards header small{margin-left:auto;color:${C.mute}}.su-cards header span{color:${C.body};font-size:12px}
.su-cards p{margin:6px 0 0;color:${C.body}}
.su-cards .su-then{margin:0 0 8px;padding-bottom:8px;border-bottom:1px dashed ${C.lineStrong};font-size:12px;color:${C.mute}}
.su-usual{display:grid;grid-template-columns:110px minmax(0,1fr) 36px 44px;gap:8px;align-items:center;font-size:11px;margin-top:8px}.su-usual small{color:${C.faint}}
.su-swing{font-size:12px}
.su-cards a{display:inline-flex;min-height:44px;align-items:center;font-size:12px;font-weight:700;color:${C.orangeText}}
.su-h{display:flex;align-items:center;gap:8px;margin:8px 0 0;font-size:15px;font-weight:800}
.su-h i.n{width:24px;height:24px;border-radius:6px;background:${C.ink};color:${C.card};font-style:normal;font-size:13px;display:flex;align-items:center;justify-content:center}
.su-reads{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.lo .su-reads button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 8px;background:${C.card};border:1px solid ${C.line};border-radius:6px;color:${C.ink};text-align:center}
.lo .su-reads button[aria-pressed=true]{border:2px solid ${C.orange};background:${C.orangeTint};padding:11px 7px}
.su-reads svg{width:100%;max-width:170px;height:150px}
.su-reads b{font-size:20px;font-weight:800}.su-reads span{font-size:12px;color:${C.body}}.su-reads small{font-size:11px;color:${C.mute}}
.su-tunnel{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:stretch}
.lo svg.su-crossed{width:100%;max-width:220px;display:block;margin:0 auto}
.su-pairs{display:flex;flex-direction:column;gap:8px;min-width:0}
.su-ball{border:1px solid ${C.line};border-left:6px solid;border-radius:6px;padding:12px}
.su-ball small{display:block;font-size:11px;color:${C.mute};font-weight:600}.su-ball b{display:block;font-size:16px}.su-ball span{font-size:13px;color:${C.body}}
.su-nav{display:flex;gap:8px;align-items:center;margin-top:auto;font-size:12px;color:${C.mute}}
.lo .su-nav button{min-height:44px;min-width:44px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};color:${C.ink};font-weight:700}
.su-bar em{font-style:normal;white-space:pre}
.su-bar{display:flex;height:44px;border-radius:6px;overflow:hidden}
.lo .su-bar button{border:0;padding:0;font-size:12px;font-weight:700;color:${C.ink};min-width:0;overflow:hidden;white-space:nowrap}
.lo .su-bar button[aria-pressed=true]{box-shadow:inset 0 0 0 3px ${C.ink}}
.su-mix div{display:grid;grid-template-columns:110px minmax(0,1fr) 40px 70px;gap:8px;align-items:center;font-size:12px;min-height:28px}
.su-mix small{color:${C.mute}}
.su-vs{position:relative;height:12px;background:${C.sand};border-radius:2px}.lo .su-vs i{position:absolute;left:0;top:0;height:12px;width:auto}
.su-vs em{position:absolute;top:-2px;width:2px;height:16px;background:${C.ink}}
.su .lo-bar{display:block;height:8px;background:${C.sand};border-radius:2px;overflow:hidden}.su .lo-bar i{display:block;height:8px;width:auto}
@media(max-width:1099px){.su-replay,.su-tunnel{grid-template-columns:minmax(0,1fr)}.su-replay figure{position:static}}
@media(max-width:599px){.su-bar em{display:none}.su-reads{grid-template-columns:repeat(2,minmax(0,1fr))}.su-mix div{grid-template-columns:92px minmax(0,1fr) 36px}.su-mix small{display:none}}
`
