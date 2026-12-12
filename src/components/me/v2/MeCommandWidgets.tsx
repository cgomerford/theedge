'use client'

// src/components/me/v2/MeCommandWidgets.tsx
//
// Interactive editorial widgets for My x9Lab (/me):
//   1. QuickAskBar: instant plain-English Statcast launcher -> /mlb/ask?q=...
//   2. InteractiveRollingWidget: tap/hover SVG rolling form chart (7G / 15G) for followed players
//   3. ProcessMoversWidget: MLB-wide Process vs Results (wOBA vs xwOBA / ERA vs FIP) board
//   4. InteractiveRosterDesk: filterable followed-player table with per-player scouting notes
//
// Strictly flat editorial: zero pills, zero thick colored left-border stripes,
// zero decorative status dots, Red Hat Display only, 44px+ tap targets.

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { labPath, playerPath } from '@/lib/player-slug'
import type { TrendData } from '@/lib/follows/trend-data'
import type { RegressionWatchData } from '@/lib/regression-watch'
import type { SquadMember } from '@/lib/gm/cockpit'
import { C, SANS } from '../ui'

const BORDER = '#ECE8E0'
const BORDER_STRONG = '#DDD7CC'
const NAVY = '#0D3B66'
const UP = '#137959'
const INK = '#1A1A1A'
const BODY = '#4A433A'
const MUTE = '#8A8275'
const CREAM = '#FAF8F3'
const NUMS: React.CSSProperties = { fontVariantNumeric: 'tabular-nums', fontFamily: SANS }

// ── 1. Quick Ask the Stats Launcher ──────────────────────────────────────────
/** `bare` drops the card chrome so the bar can sit inside the v3 Nerve Center header. */
export function QuickAskBar({ bare = false }: { bare?: boolean } = {}) {
  const router = useRouter()
  const [q, setQ] = useState('')

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = q.trim()
    if (!trimmed) {
      router.push('/mlb/ask')
      return
    }
    router.push(`/mlb/ask?q=${encodeURIComponent(trimmed)}`)
  }

  return (
    <form
      onSubmit={onSubmit}
      role="search"
      className="me-ask"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 8,
        background: bare ? 'transparent' : '#FFFFFF',
        border: bare ? 'none' : `1px solid ${BORDER}`,
        borderRadius: bare ? 0 : 10,
        padding: bare ? 0 : '10px 12px',
        alignItems: 'center',
      }}
    >
      <style>{`.me-ask input:focus-visible,.me-ask button:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}`}</style>
      <label htmlFor="me-ask-q" style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText, paddingLeft: bare ? 0 : 4 }}>
        Ask Statcast
      </label>
      <input
        id="me-ask-q"
        type="search"
        name="q"
        autoComplete="off"
        value={q}
        onChange={e => setQ(e.target.value)}
        placeholder="Ask any MLB question, e.g. Bryce Harper vs Nationals…"
        style={{
          flex: '1 1 240px',
          minHeight: 40,
          padding: '0 12px',
          borderRadius: 6,
          border: `1px solid ${BORDER}`,
          background: CREAM,
          color: INK,
          fontSize: 14,
          fontFamily: SANS,
        }}
      />
      <button
        type="submit"
        style={{
          minHeight: 40,
          padding: '0 16px',
          borderRadius: 6,
          border: 'none',
          background: C.orange,
          color: '#FFFFFF',
          fontSize: 13,
          fontWeight: 800,
          cursor: 'pointer',
          fontFamily: SANS,
        }}
      >
        Ask →
      </button>
    </form>
  )
}

// ── 2. Interactive Rolling Skill & Form Chart ────────────────────────────────
type RollingPoint = {
  date: string
  opp: string
  val: number
  sampleLabel: string
  gameLine: string
}

function computeRolling(td: TrendData, winSize: 7 | 15): { metricLabel: string; lowerIsBetter: boolean; points: RollingPoint[] } {
  const games = td.games
  const out: RollingPoint[] = []

  if (td.isPitcher) {
    for (let i = 0; i < games.length; i++) {
      const slice = games.slice(Math.max(0, i - winSize + 1), i + 1)
      const outs = slice.reduce((s, g) => s + (g.c.outs ?? 0), 0)
      const er = slice.reduce((s, g) => s + (g.c.er ?? 0), 0)
      const k = slice.reduce((s, g) => s + (g.c.k ?? 0), 0)
      if (outs <= 0) continue
      const era = (er * 27) / outs
      const cur = games[i]
      const ipCur = `${Math.floor((cur.c.outs ?? 0) / 3)}.${(cur.c.outs ?? 0) % 3}`
      out.push({
        date: cur.date,
        opp: cur.opp,
        val: era,
        sampleLabel: `${Math.floor(outs / 3)}.${outs % 3} IP · ${k} K (${slice.length}G)`,
        gameLine: `${ipCur} IP, ${cur.c.er ?? 0} ER, ${cur.c.k ?? 0} K vs ${cur.opp}`,
      })
    }
    return { metricLabel: `${winSize}G Rolling ERA`, lowerIsBetter: true, points: out }
  }

  for (let i = 0; i < games.length; i++) {
    const slice = games.slice(Math.max(0, i - winSize + 1), i + 1)
    const ab = slice.reduce((s, g) => s + (g.c.ab ?? 0), 0)
    const h = slice.reduce((s, g) => s + (g.c.h ?? 0), 0)
    const bb = slice.reduce((s, g) => s + (g.c.bb ?? 0), 0)
    const hbp = slice.reduce((s, g) => s + (g.c.hbp ?? 0), 0)
    const sf = slice.reduce((s, g) => s + (g.c.sf ?? 0), 0)
    const tb = slice.reduce((s, g) => s + (g.c.tb ?? 0), 0)
    const pa = slice.reduce((s, g) => s + (g.c.pa ?? 0), 0)
    const obpDen = ab + bb + hbp + sf
    if (ab <= 0 || obpDen <= 0) continue
    const ops = (h + bb + hbp) / obpDen + tb / ab
    const cur = games[i]
    out.push({
      date: cur.date,
      opp: cur.opp,
      val: ops,
      sampleLabel: `${pa} PA (${slice.length}G)`,
      gameLine: `${cur.c.h ?? 0}-${cur.c.ab ?? 0}, ${cur.c.hr ?? 0} HR, ${cur.c.bb ?? 0} BB vs ${cur.opp}`,
    })
  }
  return { metricLabel: `${winSize}G Rolling OPS`, lowerIsBetter: false, points: out }
}

export function InteractiveRollingWidget({ trends }: { trends: TrendData[] }) {
  const [selectedId, setSelectedId] = useState<number>(trends[0]?.id ?? 0)
  const [winSize, setWinSize] = useState<7 | 15>(15)
  const [activeIdx, setActiveIdx] = useState<number | null>(null)

  const current = useMemo(
    () => trends.find(t => t.id === selectedId) ?? trends[0] ?? null,
    [trends, selectedId]
  )

  const series = useMemo(
    () => (current ? computeRolling(current, winSize) : null),
    [current, winSize]
  )

  if (!current || !series || series.points.length < 2) {
    return (
      <section className="x2-panel" aria-label="Rolling performance chart">
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: INK }}>Rolling performance curve</h2>
          <Link href="/me/trends" style={{ fontSize: 12.5, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>
            Full Trend Explorer →
          </Link>
        </div>
        <p style={{ margin: 0, fontSize: 13.5, color: MUTE }}>
          Follow an active MLB or MiLB player with game logs on file to inspect interactive rolling OPS and ERA curves here.
        </p>
      </section>
    )
  }

  const pts = series.points
  const W = 640
  const H = 190
  const padL = 42
  const padR = 14
  const padT = 16
  const padB = 26

  const vals = pts.map(p => p.val)
  const minV = Math.min(...vals)
  const maxV = Math.max(...vals)
  const span = Math.max(0.05, maxV - minV)

  const xOf = (i: number) => padL + (i / (pts.length - 1)) * (W - padL - padR)
  const yOf = (v: number) => {
    const norm = (v - minV) / span
    return series.lowerIsBetter
      ? padT + norm * (H - padT - padB)
      : H - padB - norm * (H - padT - padB)
  }

  const poly = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.val).toFixed(1)}`).join(' ')
  const chosenIdx = activeIdx != null && activeIdx < pts.length ? activeIdx : pts.length - 1
  const chosen = pts[chosenIdx]
  const baselineVal = current.isPitcher ? 4.0 : 0.72
  const showBaseline = baselineVal >= minV && baselineVal <= maxV
  const fmtV = (v: number) => (current.isPitcher ? v.toFixed(2) : v.toFixed(3).replace(/^0/, ''))

  return (
    <section className="x2-panel" aria-label="Interactive rolling performance chart" style={NUMS}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900, letterSpacing: '-0.015em', color: INK }}>
            Rolling performance curve
          </h2>
          <div style={{ fontSize: 12.5, color: MUTE, marginTop: 2 }}>
            Tap or hover any game point to isolate the exact opponent, sample size, and line behind the curve.
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <select
            aria-label="Choose followed player for rolling curve"
            value={current.id}
            onChange={e => {
              setSelectedId(Number(e.target.value))
              setActiveIdx(null)
            }}
            style={{
              minHeight: 40,
              padding: '0 10px',
              borderRadius: 4,
              border: `1px solid ${BORDER_STRONG}`,
              background: '#FFFFFF',
              color: INK,
              fontSize: 13,
              fontWeight: 800,
              fontFamily: SANS,
              cursor: 'pointer',
            }}
          >
            {trends.map(t => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.isPitcher ? 'P' : 'B'} · {t.level})
              </option>
            ))}
          </select>

          <div style={{ display: 'inline-flex', border: `1px solid ${BORDER_STRONG}`, borderRadius: 4, overflow: 'hidden' }}>
            {([7, 15] as const).map(w => (
              <button
                key={w}
                type="button"
                onClick={() => {
                  setWinSize(w)
                  setActiveIdx(null)
                }}
                style={{
                  minHeight: 38,
                  padding: '0 12px',
                  border: 'none',
                  background: winSize === w ? INK : '#FFFFFF',
                  color: winSize === w ? '#FFFFFF' : BODY,
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: SANS,
                }}
              >
                {w}G
              </button>
            ))}
          </div>

          <Link href={`/me/trends?p=${current.id}`} style={{ fontSize: 12.5, fontWeight: 800, color: C.orange, textDecoration: 'none' }}>
            Full Explorer →
          </Link>
        </div>
      </div>

      {/* Selected Point Inspector Strip */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          background: CREAM,
          border: `1px solid ${BORDER}`,
          borderRadius: 8,
          padding: '10px 14px',
          marginBottom: 10,
          fontSize: 13,
        }}
      >
        <div>
          <span style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orange, marginRight: 8 }}>
            {series.metricLabel}
          </span>
          <b style={{ fontSize: 18, color: INK }}>{fmtV(chosen.val)}</b>
          <span style={{ color: MUTE, marginLeft: 8 }}>{chosen.sampleLabel}</span>
        </div>
        <div style={{ fontSize: 12.5, color: BODY }}>
          <b style={{ color: INK }}>{chosen.date}:</b> {chosen.gameLine}
        </div>
      </div>

      {/* Interactive SVG Chart */}
      <div style={{ width: '100%', overflowX: 'auto' }}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${series.metricLabel} chart for ${current.name}`} style={{ width: '100%', height: 'auto', minWidth: 320, display: 'block' }}>
          {/* Grid lines */}
          <line x1={padL} y1={padT} x2={W - padR} y2={padT} stroke={BORDER} strokeWidth={1} />
          <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={BORDER} strokeWidth={1} />

          {/* League baseline */}
          {showBaseline && (
            <>
              <line x1={padL} y1={yOf(baselineVal)} x2={W - padR} y2={yOf(baselineVal)} stroke="#9B9285" strokeWidth={1} strokeDasharray="3 3" />
              <text x={padL - 6} y={yOf(baselineVal) + 3} textAnchor="end" fontSize={10} fontWeight={700} fill="#7A7266">
                {fmtV(baselineVal)}
              </text>
            </>
          )}

          {/* Axis min/max labels */}
          <text x={padL - 6} y={padT + 4} textAnchor="end" fontSize={10} fontWeight={700} fill={MUTE}>
            {fmtV(series.lowerIsBetter ? minV : maxV)}
          </text>
          <text x={padL - 6} y={H - padB + 3} textAnchor="end" fontSize={10} fontWeight={700} fill={MUTE}>
            {fmtV(series.lowerIsBetter ? maxV : minV)}
          </text>

          {/* X-axis start/end dates */}
          <text x={padL} y={H - 6} fontSize={10} fill={MUTE}>{pts[0].date.slice(5)}</text>
          <text x={W - padR} y={H - 6} textAnchor="end" fontSize={10} fill={MUTE}>{pts[pts.length - 1].date.slice(5)}</text>

          {/* Curve */}
          <polyline fill="none" stroke={C.orange} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" points={poly} />

          {/* Active vertical hairline + point */}
          <line x1={xOf(chosenIdx)} y1={padT} x2={xOf(chosenIdx)} y2={H - padB} stroke={INK} strokeWidth={1} strokeDasharray="2 2" />
          <circle cx={xOf(chosenIdx)} cy={yOf(chosen.val)} r={5} fill={C.orange} stroke="#FFFFFF" strokeWidth={2} />

          {/* Transparent tap/hover hit targets */}
          {pts.map((_, i) => {
            const stepW = Math.max(8, (W - padL - padR) / pts.length)
            return (
              <rect
                key={i}
                x={xOf(i) - stepW / 2}
                y={padT}
                width={stepW}
                height={H - padT - padB}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setActiveIdx(i)}
                onClick={() => setActiveIdx(i)}
              />
            )
          })}
        </svg>
      </div>
    </section>
  )
}

// ── 3. Process vs. Results Dislocation Board (Regression Watch) ──────────────
export function ProcessMoversWidget({ data }: { data: RegressionWatchData | null }) {
  const [kind, setKind] = useState<'batters' | 'pitchers'>('batters')
  const [dir, setDir] = useState<'rise' | 'drop'>('rise')

  if (!data) return null
  const rows = data[kind][dir].slice(0, 6)

  return (
    <section className="x2-panel" aria-label="MLB Process vs Results board" style={NUMS}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900, letterSpacing: '-0.015em', color: INK }}>
            MLB Process vs. Results
          </h2>
          <div style={{ fontSize: 12.5, color: MUTE, marginTop: 2 }}>
            Biggest gaps between surface stats and expected Statcast contact across MLB right now.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14, borderBottom: `1px solid ${BORDER}` }}>
          {(
            [
              { id: 'batters' as const, label: 'Hitters (wOBA vs xwOBA)' },
              { id: 'pitchers' as const, label: 'Pitchers (ERA vs xERA/FIP)' },
            ]
          ).map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setKind(t.id)}
              style={{
                minHeight: 38,
                padding: '0 2px',
                marginBottom: -1,
                border: 'none',
                borderBottom: kind === t.id ? `2px solid ${C.orange}` : '2px solid transparent',
                background: 'transparent',
                color: kind === t.id ? INK : MUTE,
                fontSize: 12,
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: SANS,
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 16, marginBottom: 12 }}>
        {(
          [
            { id: 'rise' as const, label: 'Underperforming expected (Due to rise)' },
            { id: 'drop' as const, label: 'Overperforming expected (Due to cool)' },
          ]
        ).map(d => (
          <button
            key={d.id}
            type="button"
            onClick={() => setDir(d.id)}
            style={{
              minHeight: 34,
              padding: '0 2px',
              border: 'none',
              borderBottom: dir === d.id ? `2px solid ${d.id === 'rise' ? UP : NAVY}` : '2px solid transparent',
              background: 'transparent',
              color: dir === d.id ? (d.id === 'rise' ? UP : NAVY) : MUTE,
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
              fontFamily: SANS,
            }}
          >
            {d.label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: MUTE }}>No qualified gaps on file for this split today.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${BORDER}`, color: MUTE, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                <th style={{ padding: '7px 8px 7px 0', textAlign: 'left' }}>Player</th>
                <th style={{ padding: '7px 6px', textAlign: 'right' }}>Surface</th>
                <th style={{ padding: '7px 6px', textAlign: 'right' }}>Expected</th>
                <th style={{ padding: '7px 0 7px 6px', textAlign: 'left' }}>Context</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.player_name}-${i}`} style={{ borderTop: `1px solid ${BORDER}` }}>
                  <td style={{ padding: '8px 8px 8px 0', fontWeight: 800, whiteSpace: 'nowrap' }}>
                    {r.player_id ? (
                      <Link href={playerPath(r.player_id, r.player_name)} style={{ color: INK, textDecoration: 'none' }}>
                        {r.player_name}
                      </Link>
                    ) : (
                      r.player_name
                    )}
                    {r.team_short && <span style={{ color: MUTE, fontWeight: 600, marginLeft: 5 }}>{r.team_short}</span>}
                  </td>
                  <td style={{ padding: '8px 6px', textAlign: 'right', color: BODY, whiteSpace: 'nowrap' }}>{r.surface_label}</td>
                  <td style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 900, color: dir === 'rise' ? UP : NAVY, whiteSpace: 'nowrap' }}>{r.true_label}</td>
                  <td style={{ padding: '8px 0 8px 6px', color: MUTE, fontSize: 12 }}>{r.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

// ── 4. Interactive Followed Roster Table with Filter & Personal Notes ────────
type RosterFilter = 'all' | 'hitters' | 'pitchers' | 'heating' | 'cooling'

export function InteractiveRosterDesk({
  members,
  pitcherIds,
}: {
  members: SquadMember[]
  pitcherIds: number[]
}) {
  const [filter, setFilter] = useState<RosterFilter>('all')
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [editingId, setEditingId] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const pitcherSet = useMemo(() => new Set(pitcherIds), [pitcherIds])

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('x9lab_me_player_notes')
      if (raw) {
        const parsed = JSON.parse(raw) as Record<number, string>
        queueMicrotask(() => setNotes(parsed))
      }
    } catch {
      // ignore storage errors
    }
  }, [])

  const saveNote = (id: number) => {
    const next = { ...notes }
    const clean = draft.trim()
    if (clean) next[id] = clean
    else delete next[id]
    setNotes(next)
    setEditingId(null)
    try {
      window.localStorage.setItem('x9lab_me_player_notes', JSON.stringify(next))
    } catch {
      // ignore storage errors
    }
  }

  const filtered = members.filter(m => {
    if (filter === 'hitters') return !pitcherSet.has(m.id)
    if (filter === 'pitchers') return pitcherSet.has(m.id)
    if (filter === 'heating') return m.signal?.signal === 'heating'
    if (filter === 'cooling') return m.signal?.signal === 'cooling'
    return true
  })

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {/* Editorial Underline Filter Bar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, borderBottom: `1px solid ${BORDER}` }}>
        {(
          [
            { id: 'all' as const, label: `All (${members.length})` },
            { id: 'hitters' as const, label: `Hitters (${members.filter(m => !pitcherSet.has(m.id)).length})` },
            { id: 'pitchers' as const, label: `Pitchers (${members.filter(m => pitcherSet.has(m.id)).length})` },
            { id: 'heating' as const, label: `Heating (${members.filter(m => m.signal?.signal === 'heating').length})` },
            { id: 'cooling' as const, label: `Cooling (${members.filter(m => m.signal?.signal === 'cooling').length})` },
          ]
        ).map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            style={{
              minHeight: 40,
              padding: '0 2px',
              marginBottom: -1,
              border: 'none',
              borderBottom: filter === t.id ? `2px solid ${C.orange}` : '2px solid transparent',
              background: 'transparent',
              color: filter === t.id ? INK : MUTE,
              fontSize: 12.5,
              fontWeight: 800,
              cursor: 'pointer',
              fontFamily: SANS,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Sticky-Column Roster Table */}
      <div style={{ overflowX: 'auto', border: `1px solid ${BORDER}`, borderRadius: 8 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: CREAM, borderBottom: `1px solid ${BORDER}`, color: MUTE, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              <th style={{ padding: '9px 12px', textAlign: 'left', position: 'sticky', left: 0, background: CREAM }}>Player</th>
              <th style={{ padding: '9px 8px', textAlign: 'left' }}>Season Line</th>
              <th style={{ padding: '9px 8px', textAlign: 'left' }}>Form</th>
              <th style={{ padding: '9px 8px', textAlign: 'left' }}>Personal Note</th>
              <th style={{ padding: '9px 12px', textAlign: 'right' }}>Lab</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(m => {
              const isPitcher = pitcherSet.has(m.id)
              const sig = m.signal
              const up = sig?.signal === 'heating'
              const lineText = m.tiles.slice(0, 3).map(t => `${t.l} ${t.v}`).join(' · ') || 'Season line pending'
              const noteVal = notes[m.id] ?? ''
              return (
                <tr key={m.id} style={{ borderTop: `1px solid ${BORDER}` }}>
                  <td style={{ padding: '9px 12px', position: 'sticky', left: 0, background: '#FFFFFF', whiteSpace: 'nowrap' }}>
                    <Link href={playerPath(m.id, m.name)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none', color: INK }}>
                      <Headshot id={m.id} name={m.name} size={28} />
                      <span>
                        <b style={{ display: 'block', lineHeight: 1.15 }}>{m.name}</b>
                        <span style={{ fontSize: 11, color: MUTE }}>{[m.team, m.pos].filter(Boolean).join(' · ')}</span>
                      </span>
                    </Link>
                  </td>
                  <td style={{ padding: '9px 8px', fontWeight: 700, color: INK, whiteSpace: 'nowrap', ...NUMS }}>{lineText}</td>
                  <td style={{ padding: '9px 8px', whiteSpace: 'nowrap' }}>
                    {sig ? (
                      <span style={{ fontSize: 12, fontWeight: 800, color: up ? UP : NAVY }}>
                        {up ? 'Heating ↑' : 'Cooling ↓'}
                      </span>
                    ) : (
                      <span style={{ fontSize: 12, color: MUTE }}>Steady</span>
                    )}
                  </td>
                  <td style={{ padding: '9px 8px', minWidth: 190 }}>
                    {editingId === m.id ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input
                          type="text"
                          value={draft}
                          onChange={e => setDraft(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') saveNote(m.id)
                            if (e.key === 'Escape') setEditingId(null)
                          }}
                          placeholder="Note on this player..."
                          autoFocus
                          style={{
                            flex: 1,
                            minHeight: 32,
                            padding: '0 8px',
                            borderRadius: 4,
                            border: `1px solid ${BORDER_STRONG}`,
                            fontSize: 12,
                            fontFamily: SANS,
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => saveNote(m.id)}
                          style={{ minHeight: 32, padding: '0 10px', borderRadius: 4, border: 'none', background: INK, color: '#FFFFFF', fontSize: 11.5, fontWeight: 800, cursor: 'pointer' }}
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(m.id)
                          setDraft(noteVal)
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          padding: 0,
                          textAlign: 'left',
                          fontSize: 12,
                          color: noteVal ? BODY : MUTE,
                          cursor: 'pointer',
                          fontFamily: SANS,
                        }}
                      >
                        {noteVal || 'Write note...'}
                      </button>
                    )}
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <Link
                      href={labPath(isPitcher ? 'pitching' : 'batting', m.id, m.name)}
                      style={{ fontSize: 12, fontWeight: 800, color: C.orange, textDecoration: 'none' }}
                    >
                      {isPitcher ? 'Pitching Lab →' : 'Batting Lab →'}
                    </Link>
                  </td>
                </tr>
              )
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: '14px 12px', color: MUTE, fontSize: 13 }}>
                  No followed players match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
