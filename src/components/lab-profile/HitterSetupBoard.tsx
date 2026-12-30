'use client'

// src/components/lab-profile/HitterSetupBoard.tsx
//
// Upgraded Batting Lab AB Setup tab (mirroring Pitching Lab's Outing Replay & AB Setup depth):
//   1. Replay an at-bat (Free signed-in): broadcast scorebug with club logos, final score, Top/Bot inning,
//      live SVG base-runner diamond, opposing pitcher headshot, Play/Pause + step controls, catcher's-view
//      strike zone with numbered pitch sequence, and plain-English at-bat story recap.
//   2. How pitchers set him up (Pro): after a Whiff, Called Strike, Foul, Ball, Fastball, or Breaking/Offspeed
//      pitch, what comes next + automatic scouting takeaway.
//   3. All pitch transitions (Pro): sortable hairline table of every (Prior -> Next) pitch pair with xwOBA & Whiff%.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { C, SANS } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { teamLogoUrl } from '@/lib/mlb'
import { MLB_TEAMS } from '@/lib/teams'
import type { HitterSetupData, HitterSetupPitch } from '@/lib/lab-profile/hitter-setup'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

type Tab = 'replay' | 'read' | 'table'
type AbFilter = 'all' | 'hr' | 'hit' | 'k' | 'bb' | 'long'
type Hand = 'all' | 'R' | 'L'
type Trigger = 'whiff' | 'called' | 'foul' | 'ball' | 'fb' | 'off'

const BLUE_ACCENT = '#1D4ED8'
const BLUE_TINT = '#EFF6FF'
const BLUE_TEXT = '#1E40AF'

const SWINGS = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip', 'hit_into_play', 'foul_bunt', 'missed_bunt'])
const WHIFFS = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip'])
const FASTBALLS = new Set(['FF', 'SI', 'FC', 'FA'])
const HITS = new Set(['single', 'double', 'triple', 'home_run'])
const KS = new Set(['strikeout', 'strikeout_double_play'])
const BBS = new Set(['walk', 'intent_walk'])

const isSwing = (d: string) => SWINGS.has(d)
const isWhiff = (d: string) => WHIFFS.has(d)
const inZone = (p: HitterSetupPitch) => Math.abs(p.x) <= 0.83 && p.z >= p.szBot && p.z <= p.szTop

const DESC_LABEL: Record<string, string> = {
  ball: 'Ball',
  blocked_ball: 'Ball in dirt',
  called_strike: 'Called strike',
  swinging_strike: 'Whiff',
  swinging_strike_blocked: 'Whiff (dirt)',
  foul: 'Foul',
  foul_tip: 'Foul tip',
  hit_into_play: 'In play',
  hit_by_pitch: 'HBP',
}

const prettyRes = (s: string) =>
  s
    .replace(/_/g, ' ')
    .replace(/\b\w/g, m => m.toUpperCase())

const f3 = (v: number | null) => (v == null ? '–' : v.toFixed(3).replace(/^0/, ''))
const pc = (v: number | null, d = 0) => (v == null ? '–' : `${(v * 100).toFixed(d)}%`)

type AtBat = {
  id: string
  gamePk: number
  date: string
  pitcherId: number
  pitcher: string
  pThrows: 'L' | 'R'
  outcome: string
  inning: number | null
  topBot: 'T' | 'B' | null
  bases: number
  pitches: HitterSetupPitch[]
}

function teamByAbbr(abbr: string | null | undefined) {
  if (!abbr) return null
  return MLB_TEAMS.find(t => t.abbrev === abbr) ?? null
}

function ClubBadge({ abbr }: { abbr: string }) {
  const tm = teamByAbbr(abbr)
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 800, fontSize: 12.5, color: C.ink }}>
      {tm && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={teamLogoUrl(tm.id)} alt={tm.name} width={18} height={18} style={{ width: 18, height: 18, objectFit: 'contain' }} />
      )}
      {abbr}
    </span>
  )
}

function BaseDiamond({ mask, size = 34 }: { mask: number; size?: number }) {
  const on1 = (mask & 1) !== 0
  const on2 = (mask & 2) !== 0
  const on3 = (mask & 4) !== 0
  return (
    <svg viewBox="0 0 40 34" width={size} height={(size * 34) / 40} aria-label={mask === 0 ? 'Bases empty' : 'Runners on base'}>
      <polygon points="20,4 26,10 20,16 14,10" fill={on2 ? BLUE_ACCENT : '#E2E8F0'} stroke={on2 ? BLUE_TEXT : '#94A3B8'} strokeWidth={1.2} />
      <polygon points="30,14 36,20 30,26 24,20" fill={on1 ? BLUE_ACCENT : '#E2E8F0'} stroke={on1 ? BLUE_TEXT : '#94A3B8'} strokeWidth={1.2} />
      <polygon points="10,14 16,20 10,26 4,20" fill={on3 ? BLUE_ACCENT : '#E2E8F0'} stroke={on3 ? BLUE_TEXT : '#94A3B8'} strokeWidth={1.2} />
    </svg>
  )
}

function describeBases(mask: number): string {
  if (mask === 0) return 'Bases empty'
  if (mask === 7) return 'Bases loaded'
  const out: string[] = []
  if (mask & 1) out.push('1st')
  if (mask & 2) out.push('2nd')
  if (mask & 4) out.push('3rd')
  return `Runner${out.length > 1 ? 's' : ''} on ${out.join(' & ')}`
}

function buildAbStory(ab: AtBat, pName: (t: string) => string): string {
  const first = ab.pitches[0]
  const last = ab.pitches[ab.pitches.length - 1]
  if (ab.pitches.length === 1) {
    return `${ab.pitcher} opened with a ${first.velo ? `${first.velo.toFixed(1)} mph ` : ''}${pName(first.t)} and the plate appearance ended on pitch one (${prettyRes(ab.outcome)}${last.ev != null ? ` at ${last.ev.toFixed(1)} mph EV` : ''}).`
  }
  const prev = ab.pitches[ab.pitches.length - 2]
  const whiffs = ab.pitches.filter(p => isWhiff(p.desc)).length
  const fouls = ab.pitches.filter(p => p.desc === 'foul').length
  return `${ab.pitcher} started with a ${pName(first.t)}${first.velo ? ` (${first.velo.toFixed(1)} mph)` : ''}${whiffs ? `, drew ${whiffs} whiff${whiffs > 1 ? 's' : ''}` : ''}${fouls ? `, and battled through ${fouls} foul${fouls > 1 ? 's' : ''}` : ''}. After a ${pName(prev.t)} in a ${prev.b}-${prev.k} count, he went to a ${pName(last.t)} (${last.b}-${last.k}) for a ${prettyRes(ab.outcome)}${last.ev != null ? ` (${last.ev.toFixed(1)} mph EV)` : ''}.`
}

function Seg<T extends string>({ value, options, set, label }: { value: T; options: readonly (readonly [T, string])[]; set: (v: T) => void; label: string }) {
  return (
    <div className="ov-seg" role="group" aria-label={label}>
      {options.map(([k, l]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)}>{l}</button>
      ))}
    </div>
  )
}

const CSS = `
.hsu{display:grid;gap:16px;font-variant-numeric:tabular-nums;color:${C.ink}}
.hsu-tabs{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid ${C.line}}
.hsu-tabs button{min-height:44px;padding:0 14px;border:0;border-bottom:3px solid transparent;background:none;font:inherit;font-size:13px;font-weight:700;color:${C.mute};cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}
.hsu-tabs button[aria-selected=true]{border-bottom-color:${BLUE_ACCENT};color:${BLUE_TEXT}}
.hsu-tabs small{font-size:10px;font-weight:800;letter-spacing:.06em;color:${BLUE_TEXT}}
.hsu-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px}
.hsu-sel{min-height:44px;border:1px solid ${C.lineStrong};border-radius:6px;padding:0 10px;background:${C.card};font:inherit;font-size:13px;font-weight:700;color:${C.ink};max-width:100%}
.hsu-bug{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border:1px solid ${C.line};border-radius:6px;background:${C.cream};margin-bottom:12px}
.hsu-bug-who{display:flex;align-items:center;gap:10px;min-width:0}
.hsu-bug-sit{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.hsu-story{margin:0 0 14px;padding:10px 12px;border:1px solid rgba(29,78,216,0.18);border-radius:6px;background:${BLUE_TINT};font-size:13px;line-height:1.5;color:${C.ink}}
.hsu-ctrl{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.hsu-ctrl button{min-height:40px;padding:0 14px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:12.5px;font-weight:700;color:${C.ink};cursor:pointer}
.hsu-ctrl button.primary{background:${BLUE_ACCENT};border-color:${BLUE_ACCENT};color:#fff}
.hsu-ctrl button:disabled{opacity:.42;cursor:not-allowed}
.hsu-two{display:grid;grid-template-columns:minmax(0,360px) minmax(0,1fr);gap:20px;align-items:start}
.hsu-svg{width:100%;max-width:340px;height:auto;display:block;margin:0 auto}
.hsu-steps{display:grid;gap:8px}
.hsu-step{width:100%;text-align:left;min-height:54px;border:1px solid ${C.line};border-radius:6px;padding:10px 12px;background:${C.card};font:inherit;color:${C.ink};cursor:pointer;display:grid;gap:3px}
.hsu-step[aria-pressed=true]{border-color:${BLUE_ACCENT};background:${BLUE_TINT}}
.hsu-step-top{display:flex;align-items:center;gap:8px;font-size:13px}
.hsu-sw{display:inline-block;width:10px;height:10px;border-radius:2px;flex:none}
.hsu-step-sub{font-size:12px;color:${C.mute};display:flex;flex-wrap:wrap;gap:10px}
.hsu-lock{padding:24px 16px;text-align:center;border:1px solid ${C.line};border-radius:6px;background:${C.cream}}
.hsu-lock p{margin:0 auto 14px;max-width:480px;font-size:13.5px;color:${C.body};line-height:1.5}
.hsu-lock a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:6px;background:${BLUE_ACCENT};color:${C.card};font-size:13px;font-weight:800;text-decoration:none}
.hsu-bars{display:grid;gap:8px}
.hsu-brow{display:grid;grid-template-columns:120px minmax(0,1fr) 54px 64px 64px 64px;gap:10px;align-items:center;font-size:12.5px;padding:6px 0;border-bottom:1px solid ${C.line}}
.hsu-track{height:8px;background:${C.sand};border-radius:3px;overflow:hidden}
.hsu-fill{height:100%;border-radius:3px}
@media(max-width:960px){.hsu-two{grid-template-columns:minmax(0,1fr)}.hsu-brow{grid-template-columns:100px minmax(0,1fr) 48px 54px}}
`

export default function HitterSetupBoard({
  data,
  name,
  isPro,
}: {
  data: HitterSetupData | null
  name: string
  isPro: boolean
}) {
  const [tab, setTab] = useState<Tab>('replay')
  const [hand, setHand] = useState<Hand>('all')
  const [abFilter, setAbFilter] = useState<AbFilter>('all')
  const [abPick, setAbPick] = useState<string>('')
  const [stepIdx, setStepIdx] = useState<number>(0)
  const [playing, setPlaying] = useState<boolean>(false)
  const [trigger, setTrigger] = useState<Trigger>('whiff')

  const atBats = useMemo<AtBat[]>(() => {
    if (!data) return []
    const byAb = new Map<string, HitterSetupPitch[]>()
    for (const p of data.pitches) {
      const k = `${p.g}:${p.a}`
      const arr = byAb.get(k)
      if (arr) arr.push(p)
      else byAb.set(k, [p])
    }
    const list: AtBat[] = []
    for (const [id, ps] of byAb) {
      const first = ps[0]
      const last = ps[ps.length - 1]
      list.push({
        id,
        gamePk: last.g,
        date: last.d,
        pitcherId: last.pid,
        pitcher: last.pName,
        pThrows: last.pThrows,
        outcome: last.res,
        inning: first.inning,
        topBot: first.topBot,
        bases: first.bases,
        pitches: ps,
      })
    }
    return list.sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : b.pitches[0].g - a.pitches[0].g || b.pitches[0].a - a.pitches[0].a))
  }, [data])

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!data || !data.pitches.length) return null
    const ps = data.pitches
    const p00 = ps.filter(p => p.b === 0 && p.k === 0)
    const pAhead = ps.filter(p => p.b > p.k)
    const pBehind = ps.filter(p => p.k > p.b)
    const p2k = ps.filter(p => p.k === 2)
    const topOf = (arr: HitterSetupPitch[]) => {
      const m = new Map<string, number>()
      for (const p of arr) m.set(p.t, (m.get(p.t) ?? 0) + 1)
      const best = [...m.entries()].sort((a, b) => b[1] - a[1])[0]
      return best ? { code: best[0], name: pitchLabel(best[0]), share: best[1] / Math.max(1, arr.length) } : null
    }
    const sw00 = p00.length ? p00.filter(p => isSwing(p.desc)).length / p00.length : null
    const sw2k = p2k.filter(p => isSwing(p.desc))
    const wh2k = sw2k.length ? p2k.filter(p => isWhiff(p.desc)).length / sw2k.length : null
    const top00 = topOf(p00)
    const top2k = topOf(p2k)
    const states = [
      { label: '0-0 First pitch', arr: p00 },
      { label: 'Hitter ahead', arr: pAhead },
      { label: 'Pitcher ahead', arr: pBehind },
      { label: 'Two strikes', arr: p2k },
    ]
    return {
      tabKey: 'setup',
      tabLabel: 'AB Setup',
      headline: 'How opposing pitchers attack him from pitch one to two strikes.',
      season: data.season,
      sampleNote: `${ps.length.toLocaleString('en-US')} pitches across ${atBats.length} at-bats · Baseball Savant`,
      kpis: [
        { label: '0-0 Swing %', value: sw00 != null ? `${Math.round(sw00 * 100)}%` : '–', sub: `${p00.length} first pitches`, accent: 'blue' },
        { label: '0-0 Most Seen', value: top00 ? top00.name : '–', sub: top00 ? `${Math.round(top00.share * 100)}% seen` : undefined },
        { label: '2-Strike Most Seen', value: top2k ? top2k.name : '–', sub: top2k ? `${Math.round(top2k.share * 100)}% seen` : undefined },
        { label: '2-Strike Whiff%', value: wh2k != null ? `${(wh2k * 100).toFixed(1)}%` : '–', sub: `${sw2k.length} 2-strike swings` },
      ],
      visual: {
        kind: 'bars',
        title: 'Pitchers’ go-to pitch by count state',
        subtitle: 'Most common pitch thrown to him as the count develops',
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
        { label: 'Tracked at-bats', value: String(atBats.length), tone: 'blue' },
        { label: 'Hitter-ahead pitches', value: String(pAhead.length) },
        { label: 'Two-strike pitches', value: String(p2k.length) },
      ],
    }
  }, [data, atBats.length])
  useTabShareCard(shareSpec)

  const filteredAbs = useMemo(() => {
    return atBats.filter(ab => {
      if (hand !== 'all' && ab.pThrows !== hand) return false
      if (abFilter === 'hr' && ab.outcome !== 'home_run') return false
      if (abFilter === 'hit' && !HITS.has(ab.outcome)) return false
      if (abFilter === 'k' && !KS.has(ab.outcome)) return false
      if (abFilter === 'bb' && !BBS.has(ab.outcome)) return false
      if (abFilter === 'long' && ab.pitches.length < 6) return false
      return true
    })
  }, [atBats, hand, abFilter])

  const activeAb = filteredAbs.find(a => a.id === abPick) ?? filteredAbs[0] ?? null
  const maxStep = activeAb ? activeAb.pitches.length - 1 : 0
  const activeStep = activeAb ? Math.min(stepIdx, maxStep) : 0
  const isPlaying = playing && activeStep < maxStep

  useEffect(() => {
    if (!isPlaying) return
    const timer = window.setTimeout(() => {
      setStepIdx(s => Math.min(s + 1, maxStep))
    }, 1050)
    return () => window.clearTimeout(timer)
  }, [isPlaying, activeStep, maxStep])

  const pairs = useMemo(() => {
    const out: { prev: HitterSetupPitch; next: HitterSetupPitch }[] = []
    for (const ab of atBats) {
      if (hand !== 'all' && ab.pThrows !== hand) continue
      for (let i = 1; i < ab.pitches.length; i++) {
        out.push({ prev: ab.pitches[i - 1], next: ab.pitches[i] })
      }
    }
    return out
  }, [atBats, hand])

  const readRows = useMemo(() => {
    const match = pairs.filter(({ prev }) => {
      if (trigger === 'whiff') return isWhiff(prev.desc)
      if (trigger === 'called') return prev.desc === 'called_strike'
      if (trigger === 'foul') return prev.desc === 'foul'
      if (trigger === 'ball') return prev.desc === 'ball' || prev.desc === 'blocked_ball'
      if (trigger === 'fb') return FASTBALLS.has(prev.t)
      return !FASTBALLS.has(prev.t)
    })
    const byNext = new Map<string, { n: number; sw: number; wh: number; ooz: number; ch: number; xw: number; den: number }>()
    for (const { next } of match) {
      let cur = byNext.get(next.t)
      if (!cur) { cur = { n: 0, sw: 0, wh: 0, ooz: 0, ch: 0, xw: 0, den: 0 }; byNext.set(next.t, cur) }
      cur.n++
      const sw = isSwing(next.desc)
      if (sw) cur.sw++
      if (isWhiff(next.desc)) cur.wh++
      if (!inZone(next)) { cur.ooz++; if (sw) cur.ch++ }
      if (next.den > 0 && next.xwoba != null) { cur.xw += next.xwoba; cur.den += next.den }
    }
    const tot = match.length
    return {
      total: tot,
      rows: [...byNext.entries()]
        .map(([pt, a]) => ({ pt, ...a, share: tot ? a.n / tot : 0 }))
        .sort((a, b) => b.n - a.n),
    }
  }, [pairs, trigger])

  const transitionTable = useMemo(() => {
    const map = new Map<string, { prev: string; next: string; n: number; sw: number; wh: number; ooz: number; ch: number; xw: number; den: number }>()
    for (const { prev, next } of pairs) {
      const k = `${prev.t}->${next.t}`
      let cur = map.get(k)
      if (!cur) { cur = { prev: prev.t, next: next.t, n: 0, sw: 0, wh: 0, ooz: 0, ch: 0, xw: 0, den: 0 }; map.set(k, cur) }
      cur.n++
      const sw = isSwing(next.desc)
      if (sw) cur.sw++
      if (isWhiff(next.desc)) cur.wh++
      if (!inZone(next)) { cur.ooz++; if (sw) cur.ch++ }
      if (next.den > 0 && next.xwoba != null) { cur.xw += next.xwoba; cur.den += next.den }
    }
    return [...map.values()].filter(r => r.n >= 10).sort((a, b) => b.n - a.n).slice(0, 40)
  }, [pairs])

  if (!data || !atBats.length) {
    return (
      <div className="ov-card" style={{ fontFamily: SANS }}>
        <p style={{ margin: 0, fontSize: 14, color: C.mute }}>No pitch-by-pitch at-bats stored for {name} yet.</p>
      </div>
    )
  }

  // Dynamically compute 1:1 physical bounds for the active at-bat so dirt balls & wide pitches never clamp to edges
  let abHalfX = 2.0
  let abMinZ = 0.45
  let abMaxZ = 4.35
  if (activeAb) {
    for (const p of activeAb.pitches) {
      if (Math.abs(p.x) + 0.35 > abHalfX) abHalfX = Math.min(4.2, Math.abs(p.x) + 0.35)
      if (p.z - 0.35 < abMinZ) abMinZ = Math.max(-0.8, p.z - 0.35)
      if (p.z + 0.35 > abMaxZ) abMaxZ = Math.min(5.8, p.z + 0.35)
    }
  }
  const plateTopZ = Math.min(0.15, abMinZ - 0.1)
  const viewMinZ = plateTopZ - 0.45
  const W = 320
  const pad = 16
  const pxPerFt = (W - pad * 2) / (abHalfX * 2)
  const H = Math.round((abMaxZ - viewMinZ) * pxPerFt + pad * 2)
  const sx = (x: number) => W / 2 + x * pxPerFt
  const sy = (z: number) => pad + (abMaxZ - z) * pxPerFt
  const plateY = sy(plateTopZ)
  const pName = (t: string) => data.pitchNames[t] ?? pitchLabel(t)
  const activeGame = activeAb ? data.games[activeAb.gamePk] : undefined

  return (
    <div className="hsu" style={{ fontFamily: SANS }}>
      <style>{CSS}</style>

      <div className="hsu-tabs" role="tablist" aria-label="AB Setup views">
        <button type="button" role="tab" aria-selected={tab === 'replay'} onClick={() => setTab('replay')}>
          Replay an at-bat
        </button>
        <button type="button" role="tab" aria-selected={tab === 'read'} onClick={() => setTab('read')}>
          How pitchers set him up <small>PRO</small>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'table'} onClick={() => setTab('table')}>
          All pitch transitions <small>PRO</small>
        </button>
      </div>

      {tab === 'replay' && (
        <section className="ov-card">
          <h3 className="ov-h" style={{ marginTop: 0 }}>At-bat replay: how pitchers sequence {name}</h3>
          <div className="hsu-bar">
            <Seg label="Pitcher hand" value={hand} set={v => { setHand(v); setStepIdx(0); setPlaying(false) }} options={[['all', 'All'], ['R', 'vs RHP'], ['L', 'vs LHP']]} />
            <Seg
              label="Outcome filter"
              value={abFilter}
              set={v => { setAbFilter(v); setStepIdx(0); setPlaying(false) }}
              options={[['all', 'All ABs'], ['hr', 'Home runs'], ['hit', 'Hits'], ['k', 'Strikeouts'], ['bb', 'Walks'], ['long', '6+ pitches']]}
            />
          </div>

          {!activeAb ? (
            <p style={{ margin: 0, fontSize: 13, color: C.mute }}>No at-bats match this filter.</p>
          ) : (
            <>
              <div className="hsu-bar">
                <select
                  aria-label="Choose an at-bat"
                  className="hsu-sel"
                  value={activeAb.id}
                  onChange={e => { setAbPick(e.target.value); setStepIdx(0); setPlaying(false) }}
                >
                  {filteredAbs.slice(0, 120).map(ab => (
                    <option key={ab.id} value={ab.id}>
                      {ab.date} vs {ab.pitcher} ({ab.pThrows}HP) | {prettyRes(ab.outcome)} ({ab.pitches.length}p)
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: 12, color: C.mute }}>{filteredAbs.length} matching at-bats</span>
              </div>

              {/* Broadcast Scorebug: Opposing Pitcher Headshot, Club Matchup & Score, Inning, Base Diamond */}
              <div className="hsu-bug">
                <div className="hsu-bug-who">
                  {activeAb.pitcherId > 0 && <Headshot id={activeAb.pitcherId} name={activeAb.pitcher} size={44} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 800, color: C.ink }}>
                      vs {activeAb.pitcher} ({activeAb.pThrows}HP)
                    </div>
                    <div style={{ fontSize: 12, color: C.mute, marginTop: 2 }}>
                      {activeAb.date} · Result: <strong style={{ color: HITS.has(activeAb.outcome) ? BLUE_TEXT : C.ink }}>{prettyRes(activeAb.outcome)}</strong>
                    </div>
                  </div>
                </div>

                <div className="hsu-bug-sit">
                  {activeGame && activeGame.away && activeGame.home && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '5px 10px', borderRadius: 6, background: '#FFFFFF', border: `1px solid ${C.line}` }}>
                      <ClubBadge abbr={activeGame.away} />
                      <strong style={{ fontSize: 13 }}>{activeGame.awayScore ?? '-'}</strong>
                      <span style={{ fontSize: 11, color: C.mute }}>@</span>
                      <ClubBadge abbr={activeGame.home} />
                      <strong style={{ fontSize: 13 }}>{activeGame.homeScore ?? '-'}</strong>
                    </div>
                  )}
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <BaseDiamond mask={activeAb.bases} />
                    <div style={{ fontSize: 12, lineHeight: 1.3 }}>
                      <strong style={{ display: 'block', color: C.ink }}>
                        {activeAb.inning != null ? `${activeAb.topBot === 'B' ? 'Bot' : 'Top'} ${activeAb.inning}` : 'Game'}
                      </strong>
                      <span style={{ color: C.mute }}>{describeBases(activeAb.bases)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <p className="hsu-story">
                <strong>At-bat story:</strong> {buildAbStory(activeAb, pName)}
              </p>

              <div className="hsu-ctrl">
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    if (isPlaying) {
                      setPlaying(false)
                    } else {
                      if (activeStep >= maxStep) setStepIdx(0)
                      setPlaying(true)
                    }
                  }}
                >
                  {isPlaying ? 'Pause replay' : activeStep >= maxStep ? 'Replay from pitch 1' : 'Play at-bat'}
                </button>
                <button type="button" disabled={activeStep <= 0} onClick={() => { setPlaying(false); setStepIdx(s => Math.max(0, s - 1)) }}>
                  Prev pitch
                </button>
                <button type="button" disabled={activeStep >= maxStep} onClick={() => { setPlaying(false); setStepIdx(s => Math.min(maxStep, s + 1)) }}>
                  Next pitch
                </button>
                <span style={{ fontSize: 12, color: C.mute }}>
                  Pitch {activeStep + 1} of {activeAb.pitches.length}
                </span>
              </div>

              <div className="hsu-two">
                <div>
                  <svg viewBox={`0 0 ${W} ${H}`} className="hsu-svg" role="img" aria-label="At-bat pitch locations in catcher view">
                    <rect x={pad} y={pad} width={W - pad * 2} height={H - pad * 2} fill={C.cream} stroke={C.line} />
                    {(() => {
                      const top = activeAb.pitches[0].szTop
                      const bot = activeAb.pitches[0].szBot
                      const x1 = sx(-0.83), x2 = sx(0.83), y1 = sy(top), y2 = sy(bot)
                      const thirdW = (x2 - x1) / 3, thirdH = (y2 - y1) / 3
                      return (
                        <g>
                          <rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} fill={C.card} stroke={C.ink} strokeWidth={1.8} />
                          <line x1={x1 + thirdW} y1={y1} x2={x1 + thirdW} y2={y2} stroke={C.line} />
                          <line x1={x1 + thirdW * 2} y1={y1} x2={x1 + thirdW * 2} y2={y2} stroke={C.line} />
                          <line x1={x1} y1={y1 + thirdH} x2={x2} y2={y1 + thirdH} stroke={C.line} />
                          <line x1={x1} y1={y1 + thirdH * 2} x2={x2} y2={y1 + thirdH * 2} stroke={C.line} />
                        </g>
                      )
                    })()}
                    {activeAb.pitches.slice(0, activeStep + 1).map((p, i, arr) => {
                      if (i === 0) return null
                      const prev = arr[i - 1]
                      return (
                        <line
                          key={`ln-${p.n}`}
                          x1={sx(prev.x)}
                          y1={sy(prev.z)}
                          x2={sx(p.x)}
                          y2={sy(p.z)}
                          stroke={C.stone}
                          strokeWidth={1.3}
                          strokeDasharray="3 3"
                        />
                      )
                    })}
                    {activeAb.pitches.map((p, i) => {
                      const col = pitchColor(p.t)
                      const isSel = i === activeStep
                      const past = i <= activeStep
                      return (
                        <g key={p.n} style={{ cursor: 'pointer' }} onClick={() => { setPlaying(false); setStepIdx(i) }}>
                          <circle
                            cx={sx(p.x)}
                            cy={sy(p.z)}
                            r={isSel ? 12 : 9.5}
                            fill={col}
                            fillOpacity={past ? 0.95 : 0.25}
                            stroke={isSel ? C.ink : C.card}
                            strokeWidth={isSel ? 2.2 : 1.2}
                          />
                          <text
                            x={sx(p.x)}
                            y={sy(p.z) + 3.5}
                            textAnchor="middle"
                            fontSize={10}
                            fontWeight={800}
                            fill="#FFFFFF"
                          >
                            {i + 1}
                          </text>
                        </g>
                      )
                    })}
                    <polygon
                      points={`${sx(-0.71)},${plateY} ${sx(0.71)},${plateY} ${sx(0.71)},${plateY + 6} ${sx(0)},${plateY + 12} ${sx(-0.71)},${plateY + 6}`}
                      fill={C.card}
                      stroke={C.lineStrong}
                    />
                  </svg>
                  <p style={{ textAlign: 'center', fontSize: 11, color: C.mute, margin: '6px 0 0' }}>
                    Catcher&apos;s view | {activeAb.date} vs {activeAb.pitcher} ({activeAb.pThrows}HP)
                  </p>
                </div>

                <div className="hsu-steps">
                  {activeAb.pitches.map((p, i) => (
                    <button
                      key={p.n}
                      type="button"
                      className="hsu-step"
                      aria-pressed={i === activeStep}
                      onClick={() => { setPlaying(false); setStepIdx(i) }}
                    >
                      <div className="hsu-step-top">
                        <span className="hsu-sw" style={{ background: pitchColor(p.t) }} />
                        <strong>#{i + 1} {pName(p.t)}</strong>
                        {p.velo != null && <span>{p.velo.toFixed(1)} mph</span>}
                        <span style={{ marginLeft: 'auto', fontSize: 12, color: C.mute }}>Count {p.b}-{p.k}</span>
                      </div>
                      <div className="hsu-step-sub">
                        <span>{i === activeAb.pitches.length - 1 ? prettyRes(p.res) : (DESC_LABEL[p.desc] ?? prettyRes(p.desc))}</span>
                        {p.ev != null && <span>EV {p.ev.toFixed(1)} mph{p.la != null ? ` (${Math.round(p.la)}°)` : ''}</span>}
                        {isPro && p.sw?.bs != null && (
                          <span>
                            Bat {p.sw.bs.toFixed(1)} mph
                            {p.sw.aa != null ? `, AA ${p.sw.aa.toFixed(1)}°` : ''}
                            {p.sw.cy != null ? `, depth ${p.sw.cy.toFixed(1)}"` : ''}
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {tab === 'read' && (
        <section className="ov-card">
          <h3 className="ov-h" style={{ marginTop: 0 }}>How pitchers follow up after each pitch result</h3>
          {!isPro ? (
            <div className="hsu-lock">
              <p>Unlock Pro to see how opposing pitchers set {name} up after a whiff, called strike, foul, ball, or fastball, and how much damage he does on the follow-up pitch.</p>
              <Link href="/pricing">See Pro</Link>
            </div>
          ) : (
            <>
              <div className="hsu-bar">
                <Seg label="Pitcher hand" value={hand} set={setHand} options={[['all', 'All'], ['R', 'vs RHP'], ['L', 'vs LHP']]} />
                <Seg
                  label="After prior pitch"
                  value={trigger}
                  set={setTrigger}
                  options={[
                    ['whiff', 'After whiff'],
                    ['called', 'After called strike'],
                    ['foul', 'After foul'],
                    ['ball', 'After ball'],
                    ['fb', 'After fastball'],
                    ['off', 'After breaking/off'],
                  ]}
                />
              </div>

              {readRows.rows[0] && (
                <p className="hsu-story">
                  <strong>Follow-up pattern:</strong> Out of {readRows.total.toLocaleString()} follow-up pitches in this trigger, pitchers turn most often to the <b>{pName(readRows.rows[0].pt)}</b> ({pc(readRows.rows[0].share, 0)} of the time), where {name} swings {readRows.rows[0].n >= 10 ? pc(readRows.rows[0].sw / readRows.rows[0].n, 0) : '–'} and whiffs {readRows.rows[0].sw >= 8 ? pc(readRows.rows[0].wh / readRows.rows[0].sw, 0) : '–'}.
                </p>
              )}

              <div className="hsu-bars">
                <div className="hsu-brow" style={{ fontWeight: 800, fontSize: 11, color: C.mute, textTransform: 'uppercase' }}>
                  <span>Next pitch</span>
                  <span>Follow-up mix</span>
                  <span style={{ textAlign: 'right' }}>Share</span>
                  <span style={{ textAlign: 'right' }}>Swing%</span>
                  <span style={{ textAlign: 'right' }}>Whiff%</span>
                  <span style={{ textAlign: 'right' }}>xwOBA</span>
                </div>
                {readRows.rows.slice(0, 10).map(r => (
                  <div key={r.pt} className="hsu-brow">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                      <span className="hsu-sw" style={{ background: pitchColor(r.pt) }} />
                      {pName(r.pt)}
                    </span>
                    <div className="hsu-track">
                      <div className="hsu-fill" style={{ width: `${Math.max(2, r.share * 100)}%`, background: pitchColor(r.pt) }} />
                    </div>
                    <span style={{ textAlign: 'right', fontWeight: 700 }}>{pc(r.share, 0)}</span>
                    <span style={{ textAlign: 'right' }}>{r.n >= 10 ? pc(r.sw / r.n, 0) : '–'}</span>
                    <span style={{ textAlign: 'right' }}>{r.sw >= 8 ? pc(r.wh / r.sw, 0) : '–'}</span>
                    <span style={{ textAlign: 'right', fontWeight: 700 }}>{r.den >= 8 ? f3(r.xw / r.den) : '–'}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {tab === 'table' && (
        <section className="ov-card">
          <h3 className="ov-h" style={{ marginTop: 0 }}>All two-pitch setup transitions</h3>
          {!isPro ? (
            <div className="hsu-lock">
              <p>Unlock Pro to inspect every (Prior Pitch -&gt; Next Pitch) combination thrown against {name} this season.</p>
              <Link href="/pricing">See Pro</Link>
            </div>
          ) : (
            <>
              <div className="hsu-bar">
                <Seg label="Pitcher hand" value={hand} set={setHand} options={[['all', 'All'], ['R', 'vs RHP'], ['L', 'vs LHP']]} />
                <span style={{ fontSize: 12, color: C.mute }}>Top pitch-to-pitch pairs (min 10 occurrences)</span>
              </div>
              <div className="ov-scroll">
                <table className="ov-tbl">
                  <thead>
                    <tr>
                      <th>Transition (Prev -&gt; Next)</th>
                      <th>Pairs</th>
                      <th>Swing%</th>
                      <th>Whiff%</th>
                      <th>Chase%</th>
                      <th>PA Ended</th>
                      <th>xwOBA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transitionTable.map(r => (
                      <tr key={`${r.prev}-${r.next}`}>
                        <th>{pName(r.prev)} -&gt; {pName(r.next)}</th>
                        <td>{r.n}</td>
                        <td>{pc(r.sw / r.n, 1)}</td>
                        <td>{r.sw >= 8 ? pc(r.wh / r.sw, 1) : '–'}</td>
                        <td>{r.ooz >= 8 ? pc(r.ch / r.ooz, 1) : '–'}</td>
                        <td>{r.den}</td>
                        <td>{r.den >= 8 ? f3(r.xw / r.den) : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      <p style={{ margin: 0, fontSize: 11, color: C.faint, lineHeight: 1.5 }}>
        {data.season} MLB regular season through {data.through}. Source: Statcast pitch-by-pitch and Hawk-Eye bat-tracking data.
      </p>
    </div>
  )
}
