'use client'

// src/components/pitching-lab/PitchSetupLab.tsx
//
// Pitching Lab → AB Setup: why does a pitch get swings, chases, or takes?
// Pairs every pitch with the immediately preceding pitch in the same plate appearance
// (gamePk + atBatNumber + pitchNumber - 1) from the cached GCP pitch log, with a
// two-part sequence filter (prior pitch + prior location/result) and 3 at-bat chunk tables:
//   1. Previous pitch zone & swing
//   2. Setup pitch pair
//   3. At-bat count chunks

import { useEffect, useMemo, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import { labJson } from '@/lib/lab-log'
import { pitchLabel } from '@/lib/lab/pitch-meta'
import type { PitcherPitchLog, RawPitch } from '@/lib/pitcher-pitch-log'

const NOT_A_PITCH = new Set(['PO', 'IN', 'AB', 'UN'])
const SWING = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip', 'hit_into_play', 'foul_bunt', 'missed_bunt'])
const WHIFF = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip', 'missed_bunt'])

const isZone = (z: string | null | undefined) => {
  if (!z) return false
  const n = Number(z)
  return n >= 1 && n <= 9
}
const isOut = (z: string | null | undefined) => {
  if (!z) return false
  const n = Number(z)
  return n >= 11 && n <= 14
}

type PairedPitch = {
  p: RawPitch
  prev: RawPitch | null
}

type BucketStats = {
  key: string
  label: string
  sub?: string
  n: number
  zoneN: number
  outN: number
  swings: number
  outSwings: number
  whiffs: number
  csw: number
  xwSum: number
  xwDen: number
}

const MIN_N = 15

function emptyBucket(key: string, label: string, sub?: string): BucketStats {
  return { key, label, sub, n: 0, zoneN: 0, outN: 0, swings: 0, outSwings: 0, whiffs: 0, csw: 0, xwSum: 0, xwDen: 0 }
}

function addPitch(b: BucketStats, p: RawPitch) {
  b.n += 1
  const inZ = isZone(p.zone)
  const outZ = isOut(p.zone)
  if (inZ) b.zoneN += 1
  if (outZ) b.outN += 1
  const d = p.description ?? ''
  const sw = SWING.has(d)
  const wh = WHIFF.has(d)
  if (sw) {
    b.swings += 1
    if (outZ) b.outSwings += 1
  }
  if (wh) b.whiffs += 1
  if (wh || d === 'called_strike') b.csw += 1
  if (p.wobaDen != null && p.wobaDen > 0) {
    const x = p.description === 'hit_into_play' && p.xwoba != null ? p.xwoba : p.woba
    if (x != null) {
      b.xwSum += x
      b.xwDen += p.wobaDen
    }
  }
}

function pctNum(num: number, den: number): number | null {
  return den > 0 ? (num / den) * 100 : null
}

const fmtPct = (v: number | null) => (v == null ? '–' : `${v.toFixed(1)}%`)
const fmtWoba = (sum: number, den: number) => (den >= 8 ? (sum / den).toFixed(3).replace(/^0/, '') : '–')
const fmtDelta = (v: number | null, base: number | null) => {
  if (v == null || base == null) return null
  const d = v - base
  if (Math.abs(d) < 0.5) return { text: '0.0', color: C.mute }
  return { text: `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`, color: d > 0 ? C.orangeText : C.blueText }
}

function pairPlateAppearances(pitches: RawPitch[]): PairedPitch[] {
  const byAb = new Map<string, RawPitch[]>()
  for (const p of pitches) {
    if (!p.pitchType || NOT_A_PITCH.has(p.pitchType)) continue
    const key = p.gamePk != null && p.atBatNumber != null ? `${p.gamePk}:${p.atBatNumber}` : `${p.date}:u`
    const arr = byAb.get(key)
    if (arr) arr.push(p)
    else byAb.set(key, [p])
  }
  const out: PairedPitch[] = []
  for (const [k, arr] of byAb) {
    if (k.endsWith(':u')) {
      for (const p of arr) out.push({ p, prev: null })
      continue
    }
    arr.sort((a, b) => (a.pitchNumber ?? 0) - (b.pitchNumber ?? 0))
    for (let i = 0; i < arr.length; i++) {
      const cur = arr[i]
      const prev = i > 0 && cur.pitchNumber != null && arr[i - 1].pitchNumber === cur.pitchNumber - 1 ? arr[i - 1] : null
      out.push({ p: cur, prev })
    }
  }
  return out
}

function prevContextOf(prev: RawPitch | null): { key: string; label: string; sub: string } {
  if (!prev) return { key: 'first', label: 'First pitch of at-bat', sub: '0-0 count, no prior pitch' }
  const sw = SWING.has(prev.description ?? '')
  const inZ = isZone(prev.zone)
  if (inZ && !sw) return { key: 'zone_take', label: 'After in-zone take', sub: 'Previous pitch was a called strike' }
  if (inZ && sw) return { key: 'zone_swing', label: 'After in-zone swing', sub: 'Previous pitch was fouled or missed in zone' }
  if (!inZ && !sw) return { key: 'out_take', label: 'After ball out of zone', sub: 'Previous pitch missed the zone and batter took' }
  return { key: 'out_chase', label: 'After out-of-zone chase', sub: 'Previous pitch missed the zone and batter swung' }
}

function countChunkOf(balls: number | null, strikes: number | null): { key: string; label: string; sub: string } {
  const b = balls ?? 0
  const s = strikes ?? 0
  if (b === 0 && s === 0) return { key: 'first', label: 'First pitch (0-0)', sub: 'Opening pitch of the PA' }
  if (b === 3 && s === 2) return { key: 'full', label: 'Full count (3-2)', sub: 'Payoff pitch' }
  if (s > b) return { key: 'ahead', label: 'Pitcher ahead', sub: '0-1, 0-2, 1-2' }
  if (b === s) return { key: 'even', label: 'Even count', sub: '1-1, 2-2' }
  return { key: 'behind', label: 'Behind in count', sub: '1-0, 2-0, 2-1, 3-0, 3-1' }
}

function circularMeanDeg(xs: (number | null | undefined)[]): number | null {
  let s = 0
  let c = 0
  let n = 0
  for (const x of xs) {
    if (x == null || !Number.isFinite(x)) continue
    const r = (x * Math.PI) / 180
    s += Math.sin(r)
    c += Math.cos(r)
    n++
  }
  if (!n) return null
  return (((Math.atan2(s / n, c / n) * 180) / Math.PI) % 360 + 360) % 360
}

type PrevLocFilter = 'all' | 'in_zone' | 'out_zone' | 'out_take' | 'zone_take' | 'zone_swing' | 'out_chase'

const PREV_LOC_OPTIONS: { key: PrevLocFilter; label: string }[] = [
  { key: 'all', label: 'Any result' },
  { key: 'out_zone', label: 'Out of zone' },
  { key: 'in_zone', label: 'In zone' },
  { key: 'out_take', label: 'Ball (out, taken)' },
  { key: 'zone_take', label: 'Called strike' },
  { key: 'zone_swing', label: 'In-zone swing' },
  { key: 'out_chase', label: 'Out-of-zone chase' },
]

function matchesPrevLoc(prev: RawPitch | null, loc: PrevLocFilter): boolean {
  if (loc === 'all') return true
  if (!prev) return false
  const inZ = isZone(prev.zone)
  const outZ = isOut(prev.zone)
  const sw = SWING.has(prev.description ?? '')
  if (loc === 'in_zone') return inZ
  if (loc === 'out_zone') return outZ
  if (loc === 'out_take') return outZ && !sw
  if (loc === 'zone_take') return inZ && !sw
  if (loc === 'zone_swing') return inZ && sw
  if (loc === 'out_chase') return outZ && sw
  return true
}

function StatsTable({
  title,
  subtitle,
  rows,
  totalN,
  baseSwing,
  baseChase,
  baseWhiff,
  colHeader,
}: {
  title: string
  subtitle: string
  rows: BucketStats[]
  totalN: number
  baseSwing: number | null
  baseChase: number | null
  baseWhiff: number | null
  colHeader: string
}) {
  if (!rows.length) return null
  return (
    <section style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 16 }}>
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orange, marginBottom: 2 }}>
        {title}
      </div>
      <p style={{ margin: '0 0 12px', fontSize: 13, color: C.mute }}>{subtitle}</p>
      <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, fontVariantNumeric: 'tabular-nums', color: C.body, minWidth: 720 }}>
          <thead>
            <tr style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: C.mute, background: C.sand }}>
              <th style={{ position: 'sticky', left: 0, background: C.sand, textAlign: 'left', padding: '8px 10px' }}>{colHeader}</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>Pitches</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>Share</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>Zone%</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>Swing%</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>vs Avg</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>Chase%</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>Whiff%</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>CSW%</th>
              <th style={{ textAlign: 'right', padding: '8px' }}>xwOBA</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const thin = r.n < MIN_N
              const sw = pctNum(r.swings, r.n)
              const ch = pctNum(r.outSwings, r.outN)
              const wh = pctNum(r.whiffs, r.swings)
              const csw = pctNum(r.csw, r.n)
              const zn = pctNum(r.zoneN, r.zoneN + r.outN)
              const share = pctNum(r.n, totalN)
              const swDelta = thin ? null : fmtDelta(sw, baseSwing)
              const chHot = !thin && ch != null && baseChase != null && ch - baseChase <= -5
              const whHot = !thin && wh != null && baseWhiff != null && wh - baseWhiff >= 5
              return (
                <tr key={r.key} style={{ borderTop: `1px solid ${C.line}`, opacity: thin ? 0.55 : 1 }}>
                  <td style={{ position: 'sticky', left: 0, background: C.card, padding: '9px 10px', whiteSpace: 'nowrap' }}>
                    <div style={{ fontWeight: 800, color: C.ink }}>{r.label}</div>
                    {r.sub && <div style={{ fontSize: 11, color: C.faint }}>{r.sub}</div>}
                  </td>
                  <td style={{ textAlign: 'right', padding: '9px 8px', fontWeight: 700, color: C.ink }}>{r.n}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px' }}>{fmtPct(share)}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px' }}>{fmtPct(zn)}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px', fontWeight: 800, color: C.ink }}>{fmtPct(sw)}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px', fontWeight: 700, color: swDelta?.color ?? C.faint }}>
                    {swDelta ? swDelta.text : '–'}
                  </td>
                  <td style={{ textAlign: 'right', padding: '9px 8px', fontWeight: 700, color: chHot ? C.blueText : C.ink }}>
                    {r.outN >= 5 ? fmtPct(ch) : '–'}
                  </td>
                  <td style={{ textAlign: 'right', padding: '9px 8px', fontWeight: 700, color: whHot ? C.orangeText : C.ink }}>
                    {r.swings >= 5 ? fmtPct(wh) : '–'}
                  </td>
                  <td style={{ textAlign: 'right', padding: '9px 8px' }}>{fmtPct(csw)}</td>
                  <td style={{ textAlign: 'right', padding: '9px 8px' }}>{fmtWoba(r.xwSum, r.xwDen)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default function PitchSetupLab({ playerId, playerName }: { playerId: number; playerName?: string }) {
  const season = new Date().getFullYear()
  const [log, setLog] = useState<PitcherPitchLog | null | 'error'>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [side, setSide] = useState<'all' | 'R' | 'L'>('all')
  const [prevPitch, setPrevPitch] = useState<string>('all')
  const [prevLoc, setPrevLoc] = useState<PrevLocFilter>('all')

  useEffect(() => {
    let off = false
    setLog(null)
    labJson<PitcherPitchLog & { error?: string }>(`/api/mlb/pitch-log?playerId=${playerId}&season=${season}`)
      .then(j => {
        if (!off) setLog(j && !j.error && j.pitches?.length ? j : 'error')
      })
      .catch(() => { if (!off) setLog('error') })
    return () => { off = true }
  }, [playerId, season])

  const pairedAll = useMemo(() => (log && log !== 'error' ? pairPlateAppearances(log.pitches) : []), [log])

  const arsenal = useMemo(() => {
    if (!log || log === 'error') return []
    const by = new Map<string, RawPitch[]>()
    for (const { p } of pairedAll) {
      const arr = by.get(p.pitchType)
      if (arr) arr.push(p)
      else by.set(p.pitchType, [p])
    }
    return [...by.entries()]
      .map(([code, arr]) => {
        const sp = arr.map(x => x.spinRate).filter((v): v is number => v != null)
        const mv = arr.map(x => x.pfx).filter((v): v is [number, number] => !!v)
        return {
          code,
          name: log.pitchNames?.[code] ?? pitchLabel(code),
          n: arr.length,
          rpm: sp.length ? sp.reduce((a, b) => a + b, 0) / sp.length : null,
          ivb: mv.length ? (mv.reduce((a, b) => a + b[1], 0) / mv.length) * 12 : null,
          hb: mv.length ? (mv.reduce((a, b) => a + b[0], 0) / mv.length) * 12 : null,
          spinAxis: circularMeanDeg(arr.map(x => x.spinAxis)),
        }
      })
      .sort((a, b) => b.n - a.n)
  }, [log, pairedAll])

  const activeCode = useMemo(() => {
    if (sel && arsenal.some(a => a.code === sel)) return sel
    const breaker = arsenal.find(a => ['SL', 'ST', 'CU', 'FC', 'CH', 'FS'].includes(a.code) && a.n >= 30)
    return breaker?.code ?? arsenal[0]?.code ?? null
  }, [sel, arsenal])

  const activeName = arsenal.find(a => a.code === activeCode)?.name ?? activeCode ?? 'Pitch'

  const baselineRows = useMemo(() => {
    if (!activeCode) return []
    return pairedAll.filter(({ p }) => p.pitchType === activeCode && (side === 'all' || p.stand === side))
  }, [pairedAll, activeCode, side])

  const hasPrevFilter = prevPitch !== 'all' || prevLoc !== 'all'

  const filtered = useMemo(() => {
    if (!hasPrevFilter) return baselineRows
    return baselineRows.filter(({ prev }) => {
      if (prevPitch === '__first') return prev == null
      if (prevPitch !== 'all' && prev?.pitchType !== prevPitch) return false
      if (!matchesPrevLoc(prev, prevLoc)) return false
      return true
    })
  }, [baselineRows, hasPrevFilter, prevPitch, prevLoc])

  const baselineStats = useMemo(() => {
    const overall = emptyBucket('base', 'Baseline')
    for (const { p } of baselineRows) addPitch(overall, p)
    return overall
  }, [baselineRows])

  const summary = useMemo(() => {
    const overall = emptyBucket('all', 'Overall')
    const prevOrder = ['zone_take', 'zone_swing', 'out_take', 'out_chase', 'first']
    const prevMap = new Map<string, BucketStats>()
    const setupMap = new Map<string, BucketStats>()
    const countOrder = ['first', 'ahead', 'even', 'behind', 'full']
    const countMap = new Map<string, BucketStats>()
    const twoStrike = emptyBucket('2k', 'Two-strike putaway (0-2, 1-2, 2-2, 3-2)', 'All two-strike counts combined')

    const names = log && log !== 'error' ? log.pitchNames ?? {} : {}

    for (const { p, prev } of filtered) {
      addPitch(overall, p)

      const pc = prevContextOf(prev)
      if (!prevMap.has(pc.key)) prevMap.set(pc.key, emptyBucket(pc.key, pc.label, pc.sub))
      addPitch(prevMap.get(pc.key)!, p)

      const sk = prev ? prev.pitchType : '__first'
      const sl = prev ? (prev.pitchType === activeCode ? `Back-to-back ${names[sk] ?? pitchLabel(sk)}` : `After ${names[sk] ?? pitchLabel(sk)}`) : 'First pitch of at-bat'
      if (!setupMap.has(sk)) setupMap.set(sk, emptyBucket(sk, sl))
      addPitch(setupMap.get(sk)!, p)

      const cc = countChunkOf(p.balls, p.strikes)
      if (!countMap.has(cc.key)) countMap.set(cc.key, emptyBucket(cc.key, cc.label, cc.sub))
      addPitch(countMap.get(cc.key)!, p)

      if (p.strikes === 2) addPitch(twoStrike, p)
    }

    const prevRows = prevOrder.map(k => prevMap.get(k)).filter((x): x is BucketStats => !!x && x.n > 0)
    const setupRows = [...setupMap.values()].filter(x => x.n > 0).sort((a, b) => b.n - a.n)
    const countRows = [
      ...countOrder.map(k => countMap.get(k)).filter((x): x is BucketStats => !!x && x.n > 0),
      ...(twoStrike.n > 0 ? [twoStrike] : []),
    ]

    return { overall, prevRows, setupRows, countRows, prevMap }
  }, [filtered, log, activeCode])

  if (log === 'error') {
    return (
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 24, fontSize: 14, color: C.mute }}>
        No pitch-by-pitch log available for {season} to analyze at-bat setup.
      </div>
    )
  }

  if (!log) {
    return (
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 24, fontSize: 14, color: C.mute }}>
        Loading pitch-by-pitch at-bat sequences…
      </div>
    )
  }

  const baseSwing = pctNum(baselineStats.swings, baselineStats.n)
  const baseChase = pctNum(baselineStats.outSwings, baselineStats.outN)
  const baseWhiff = pctNum(baselineStats.whiffs, baselineStats.swings)
  const baseZone = pctNum(baselineStats.zoneN, baselineStats.zoneN + baselineStats.outN)

  const filtSwing = pctNum(summary.overall.swings, summary.overall.n)
  const filtChase = pctNum(summary.overall.outSwings, summary.overall.outN)
  const filtWhiff = pctNum(summary.overall.whiffs, summary.overall.swings)
  const filtCsw = pctNum(summary.overall.csw, summary.overall.n)
  const filtZone = pctNum(summary.overall.zoneN, summary.overall.zoneN + summary.overall.outN)

  const prevPitchLabel =
    prevPitch === 'all'
      ? 'Any pitch'
      : prevPitch === '__first'
        ? 'First pitch (0-0)'
        : (arsenal.find(a => a.code === prevPitch)?.name ?? pitchLabel(prevPitch))
  const prevLocLabel = PREV_LOC_OPTIONS.find(o => o.key === prevLoc)?.label ?? 'Any result'

  const afterBall = summary.prevMap.get('out_take')
  const afterStrikeTake = summary.prevMap.get('zone_take')
  const afterStrikeSwing = summary.prevMap.get('zone_swing')
  const inZonePrevN = (afterStrikeTake?.n ?? 0) + (afterStrikeSwing?.n ?? 0)
  const inZonePrevSwings = (afterStrikeTake?.swings ?? 0) + (afterStrikeSwing?.swings ?? 0)
  const inZonePrevOutN = (afterStrikeTake?.outN ?? 0) + (afterStrikeSwing?.outN ?? 0)
  const inZonePrevOutSw = (afterStrikeTake?.outSwings ?? 0) + (afterStrikeSwing?.outSwings ?? 0)

  const swingAfterBall = afterBall && afterBall.n >= MIN_N ? pctNum(afterBall.swings, afterBall.n) : null
  const swingAfterZone = inZonePrevN >= MIN_N ? pctNum(inZonePrevSwings, inZonePrevN) : null
  const chaseAfterBall = afterBall && afterBall.outN >= 10 ? pctNum(afterBall.outSwings, afterBall.outN) : null
  const chaseAfterZone = inZonePrevOutN >= 10 ? pctNum(inZonePrevOutSw, inZonePrevOutN) : null

  return (
    <div style={{ display: 'grid', gap: 16, fontFamily: SANS }}>
      <SpinBallStyles />

      <div>
        <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orange }}>
          At-bat setup &amp; deception · {season}
        </div>
        <h2 style={{ margin: '4px 0 4px', fontSize: 26, fontWeight: 800, letterSpacing: '-0.015em', color: C.ink }}>
          How {playerName || 'he'} sets up his {activeName}
        </h2>
        <p style={{ margin: 0, fontSize: 13, color: C.body }}>
          See whether swings and chases fall when a pitch follows a ball out of the zone, a take, or a specific setup pitch.
        </p>
      </div>

      {/* Pitch picker + Batter handedness + Sequence filter */}
      <section style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 14, display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
          {arsenal.map(p => {
            const on = p.code === activeCode
            return (
              <button
                key={p.code}
                type="button"
                onClick={() => setSel(p.code)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  minHeight: 46,
                  padding: '6px 12px',
                  flexShrink: 0,
                  borderRadius: 6,
                  border: `1px solid ${on ? C.orange : C.lineStrong}`,
                  background: on ? C.orangeTint : C.card,
                  color: C.ink,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <SpinBall code={p.code} spin={{ rpm: p.rpm, ivb: p.ivb, hb: p.hb, spinAxis: p.spinAxis }} size={28} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap' }}>{p.name}</div>
                  <div style={{ fontSize: 11, color: C.mute, fontVariantNumeric: 'tabular-nums' }}>{p.n} thrown</div>
                </div>
              </button>
            )
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {([['all', 'All hitters'], ['R', 'vs RHH'], ['L', 'vs LHH']] as const).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSide(k)}
                style={{
                  minHeight: 44,
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: `1px solid ${side === k ? C.ink : C.lineStrong}`,
                  background: side === k ? C.ink : C.card,
                  color: side === k ? C.card : C.body,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 12, color: C.mute, fontVariantNumeric: 'tabular-nums' }}>
            {activeName} baseline ({baselineStats.n} pitches): <b style={{ color: C.ink }}>{fmtPct(baseSwing)}</b> swing · <b style={{ color: C.ink }}>{fmtPct(baseChase)}</b> chase · <b style={{ color: C.ink }}>{fmtPct(baseWhiff)}</b> whiff · <b style={{ color: C.ink }}>{fmtPct(baseZone)}</b> zone
          </div>
        </div>

        {/* Sequence Filter */}
        <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 12, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.mute }}>
              Filter by previous pitch in the at-bat
            </div>
            {hasPrevFilter && (
              <button
                type="button"
                onClick={() => { setPrevPitch('all'); setPrevLoc('all') }}
                style={{
                  minHeight: 32,
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: `1px solid ${C.lineStrong}`,
                  background: C.sand,
                  color: C.ink,
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Clear sequence filter
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: C.faint, marginRight: 2 }}>Prior pitch:</span>
            {[
              { code: 'all', name: 'Any pitch' },
              ...arsenal.map(a => ({ code: a.code, name: a.name })),
              { code: '__first', name: 'First pitch (0-0)' },
            ].map(opt => {
              const on = prevPitch === opt.code
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    setPrevPitch(opt.code)
                    if (opt.code === '__first') setPrevLoc('all')
                  }}
                  style={{
                    minHeight: 44,
                    padding: '6px 11px',
                    borderRadius: 6,
                    border: `1px solid ${on ? C.orange : C.lineStrong}`,
                    background: on ? C.orangeTint : C.card,
                    color: on ? C.orangeText : C.body,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {opt.name}
                </button>
              )
            })}
          </div>

          {prevPitch !== '__first' && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: C.faint, marginRight: 2 }}>Prior location / result:</span>
              {PREV_LOC_OPTIONS.map(opt => {
                const on = prevLoc === opt.key
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setPrevLoc(opt.key)}
                    style={{
                      minHeight: 44,
                      padding: '6px 11px',
                      borderRadius: 6,
                      border: `1px solid ${on ? C.ink : C.lineStrong}`,
                      background: on ? C.ink : C.card,
                      color: on ? C.card : C.body,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* Filtered Sequence Result Card */}
      {hasPrevFilter && (
        <section
          style={{
            background: C.orangeTint,
            border: `1px solid ${C.orangeBorder}`,
            borderRadius: 6,
            padding: 16,
            display: 'grid',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orangeText }}>
              Filtered sequence · {prevPitchLabel}{prevPitch !== '__first' && prevLoc !== 'all' ? ` (${prevLocLabel})` : ''} → {activeName}
            </div>
            <div style={{ fontSize: 13, color: C.body, marginTop: 2 }}>
              {summary.overall.n === 0
                ? `No ${activeName} pitches thrown in this exact sequence in ${season}.`
                : `${summary.overall.n} pitches (${pctNum(summary.overall.n, baselineStats.n)?.toFixed(1) ?? '0.0'}% of his ${activeName}s${summary.overall.n < MIN_N ? ', small sample' : ''}) compared against his overall ${activeName} baseline.`}
            </div>
          </div>

          {summary.overall.n > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
              {[
                { label: 'Pitches', val: String(summary.overall.n), delta: null as { text: string; color: string } | null },
                { label: 'Zone%', val: fmtPct(filtZone), delta: fmtDelta(filtZone, baseZone) },
                { label: 'Swing%', val: fmtPct(filtSwing), delta: fmtDelta(filtSwing, baseSwing) },
                { label: 'Chase%', val: summary.overall.outN >= 5 ? fmtPct(filtChase) : '–', delta: summary.overall.outN >= 5 ? fmtDelta(filtChase, baseChase) : null },
                { label: 'Whiff%', val: summary.overall.swings >= 5 ? fmtPct(filtWhiff) : '–', delta: summary.overall.swings >= 5 ? fmtDelta(filtWhiff, baseWhiff) : null },
                { label: 'CSW%', val: fmtPct(filtCsw), delta: null },
                { label: 'xwOBA', val: fmtWoba(summary.overall.xwSum, summary.overall.xwDen), delta: null },
              ].map(t => (
                <div key={t.label} style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: '10px 12px', fontVariantNumeric: 'tabular-nums' }}>
                  <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: C.mute }}>{t.label}</div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
                    <span style={{ fontSize: 20, fontWeight: 800, color: C.ink }}>{t.val}</span>
                    {t.delta && <span style={{ fontSize: 11, fontWeight: 700, color: t.delta.color }}>{t.delta.text}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Deception Readout Strip */}
      {!hasPrevFilter && swingAfterBall != null && swingAfterZone != null && (
        <section
          style={{
            background: swingAfterBall - swingAfterZone <= -4 ? C.orangeTint : C.card,
            border: `1px solid ${swingAfterBall - swingAfterZone <= -4 ? C.orangeBorder : C.line}`,
            borderRadius: 6,
            padding: 16,
            display: 'grid',
            gap: 6,
          }}
        >
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orangeText }}>
            Deception readout · previous pitch effect
          </div>
          <p style={{ margin: 0, fontSize: 14, color: C.ink, lineHeight: 1.5, fontVariantNumeric: 'tabular-nums' }}>
            On his <b>{activeName}</b>, hitters swing <b>{swingAfterBall.toFixed(1)}%</b> after a ball out of the zone (n={afterBall?.n}) vs <b>{swingAfterZone.toFixed(1)}%</b> after a pitch in the strike zone (n={inZonePrevN}), a{' '}
            <b style={{ color: swingAfterBall < swingAfterZone ? C.blueText : C.orangeText }}>
              {swingAfterBall >= swingAfterZone ? '+' : '−'}{Math.abs(swingAfterBall - swingAfterZone).toFixed(1)} pt
            </b>{' '}
            swing-rate difference.
            {chaseAfterBall != null && chaseAfterZone != null && (
              <>
                {' '}Out-of-zone chase rate is <b>{chaseAfterBall.toFixed(1)}%</b> after a ball vs <b>{chaseAfterZone.toFixed(1)}%</b> after an in-zone pitch.
              </>
            )}
          </p>
        </section>
      )}

      {/* Chunk 1: Previous Pitch Context */}
      <StatsTable
        title="1. Previous pitch zone & swing"
        subtitle="How hitters react to this pitch depending on whether the previous pitch was in the zone or a ball, and whether they swung."
        rows={summary.prevRows}
        totalN={summary.overall.n}
        baseSwing={baseSwing}
        baseChase={baseChase}
        baseWhiff={baseWhiff}
        colHeader="Previous pitch"
      />

      {/* Chunk 2: Setup Pitch Pair */}
      <StatsTable
        title="2. Setup pitch pair"
        subtitle="Which pitch came right before this one (e.g., off the fastball vs thrown back-to-back)."
        rows={summary.setupRows}
        totalN={summary.overall.n}
        baseSwing={baseSwing}
        baseChase={baseChase}
        baseWhiff={baseWhiff}
        colHeader="Preceding pitch"
      />

      {/* Chunk 3: At-Bat Count Chunks */}
      <StatsTable
        title="3. At-bat count chunks"
        subtitle="Usage, swing rate, chase rate, and whiffs across each phase of the count."
        rows={summary.countRows}
        totalN={summary.overall.n}
        baseSwing={baseSwing}
        baseChase={baseChase}
        baseWhiff={baseWhiff}
        colHeader="Count phase"
      />

      <p style={{ margin: 0, fontSize: 11, color: C.faint }}>
        Built from Baseball Savant pitch-by-pitch at-bat sequences (game_pk, at_bat_number, pitch_number, zone, description, estimated_woba_using_speedangle). Rows with fewer than {MIN_N} pitches are faded as thin samples.
      </p>
    </div>
  )
}
