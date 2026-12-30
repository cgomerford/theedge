'use client'

// src/components/lab-profile/TrendChart.tsx
//
// Editorial month-by-month trend chart for Pitcher & Hitter Statcast tabs.
// Straight linear segments (no swoopy bezier curves, no pastel area fills),
// calibrated Y-axis hairlines, dashed MLB baseline, and explicit low-sample (n < 30) encoding.

import { useState, type KeyboardEvent } from 'react'
import { C } from '@/components/team/ui'
import type { Trend } from '@/lib/lab-profile/statcast'

const W = 320
const H = 152
const PAD_L = 42
const PAD_R = 14
const TOP = 20
const BOT = 24
const BLUE = '#1D4ED8'

const shortMonth = (label: string) => {
  const clean = label.replace(/[–—]/g, '-')
  if (clean.startsWith('Mar')) return 'Apr'
  if (clean.startsWith('Sep')) return 'Sep'
  return clean.slice(0, 3)
}

const cleanLabel = (label: string) => label.replace(/[–—]/g, '-')

const signedDelta = (diff: number, fmt: (v: number) => string) => {
  const absText = fmt(Math.abs(diff))
  if (absText === fmt(0)) return 'level'
  return `${diff > 0 ? '+' : '-'}${absText}`
}

export default function TrendChart({
  t,
  league,
  fmt,
}: {
  t: Trend
  league: { value: number; text: string } | null
  fmt: (v: number) => string
}) {
  const [on, setOn] = useState<number | null>(null)

  if (!t.points.length) {
    return (
      <section className="ov-card tc-card">
        <div className="tc-top">
          <b className="st-t">{t.label}</b>
        </div>
        <p className="ov-empty">Not enough to draw.</p>
      </section>
    )
  }

  const nPts = t.points.length
  const vals = t.points.map(p => p.v)
  const every = league ? [...vals, league.value] : vals
  const rawLo = Math.min(...every)
  const rawHi = Math.max(...every)
  const span = rawHi - rawLo
  const pad = span * 0.18 || Math.abs(rawHi) * 0.08 || 0.5
  const yMin = rawLo >= 0 ? Math.max(0, rawLo - pad) : rawLo - pad
  const yMax = rawHi + pad
  const yMid = (yMin + yMax) / 2

  const plotW = W - PAD_L - PAD_R
  const plotH = H - TOP - BOT
  const xInset = nPts === 1 ? plotW / 2 : 10
  const X = (i: number) =>
    nPts === 1
      ? Math.round((PAD_L + plotW / 2) * 10) / 10
      : Math.round((PAD_L + xInset + (i * (plotW - xInset * 2)) / (nPts - 1)) * 10) / 10
  const Y = (q: number) => Math.round((TOP + (1 - (q - yMin) / (yMax - yMin || 1)) * plotH) * 10) / 10

  const show = on ?? nPts - 1
  const cur = t.points[show]
  const vsFirst = cur.v - t.points[0].v
  const vsLeague = league ? cur.v - league.value : null
  const curX = X(show)
  const curY = Y(cur.v)
  const labelBelow = curY < TOP + 16
  const colW = nPts > 1 ? Math.max(28, plotW / nPts) : plotW

  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      setOn(Math.max(0, show - 1))
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      setOn(Math.min(nPts - 1, show + 1))
    } else if (e.key === 'Home') {
      e.preventDefault()
      setOn(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setOn(nPts - 1)
    }
  }

  return (
    <section className="ov-card tc-card">
      <div className="tc-top">
        <b className="st-t">{t.label}</b>
        {league && <span className="tc-lg">MLB {league.text}</span>}
      </div>
      <p className="tc-now">
        <b>{fmt(cur.v)}</b>
        <span>
          {cleanLabel(cur.label)} · {cur.n} {t.unit}
        </span>
      </p>
      <p className="tc-ch">
        {vsLeague != null
          ? `${signedDelta(vsLeague, fmt)} vs MLB`
          : show === 0
            ? 'Opening month'
            : `${signedDelta(vsFirst, fmt)} since ${shortMonth(t.points[0].label)}`}
        {show > 0 && vsLeague != null && ` · ${signedDelta(vsFirst, fmt)} vs ${shortMonth(t.points[0].label)}`}
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        className="tc-svg"
        role="img"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerLeave={() => setOn(null)}
        aria-label={`${t.label} by month: ${t.points.map(p => `${cleanLabel(p.label)} ${fmt(p.v)}`).join(', ')}`}
      >
        {/* Calibrated horizontal Y-axis rules and numeric ticks */}
        {[yMax, yMid, yMin].map((tick, idx) => {
          const y = Y(tick)
          return (
            <g key={idx} pointerEvents="none">
              <line
                x1={PAD_L}
                x2={W - PAD_R}
                y1={y}
                y2={y}
                stroke={idx === 2 ? C.lineStrong : C.line}
                strokeWidth={1}
              />
              <text x={PAD_L - 6} y={y + 3} textAnchor="end" fontSize={9} fontWeight={600} fill={C.faint}>
                {fmt(tick)}
              </text>
            </g>
          )
        })}

        {/* MLB league-middle reference rule */}
        {league && (
          <g pointerEvents="none">
            <line
              x1={PAD_L}
              x2={W - PAD_R}
              y1={Y(league.value)}
              y2={Y(league.value)}
              stroke={C.stone}
              strokeWidth={1.25}
              strokeDasharray="3 3"
            />
            <text
              x={W - PAD_R}
              y={Y(league.value) - 4}
              textAnchor="end"
              stroke={C.card}
              strokeWidth={3}
              paintOrder="stroke"
              fontSize={8.5}
              fontWeight={700}
              fill={C.mute}
            >
              lg {league.text}
            </text>
          </g>
        )}

        {/* Active month vertical crosshair + subtle gap stem to MLB baseline */}
        <line x1={curX} x2={curX} y1={TOP - 6} y2={H - BOT} stroke={C.lineStrong} strokeWidth={1} pointerEvents="none" />
        {league && (
          <line
            x1={curX}
            x2={curX}
            y1={Y(league.value)}
            y2={curY}
            stroke={BLUE}
            strokeOpacity={0.28}
            strokeWidth={4}
            pointerEvents="none"
          />
        )}

        {/* Crisp linear segments (dashed when either endpoint is under 30 events) */}
        {t.points.slice(1).map((p, idx) => {
          const prev = t.points[idx]
          const thin = prev.n < 30 || p.n < 30
          return (
            <line
              key={p.label}
              x1={X(idx)}
              y1={Y(prev.v)}
              x2={X(idx + 1)}
              y2={Y(p.v)}
              stroke={BLUE}
              strokeWidth={1.85}
              strokeDasharray={thin ? '3 3' : undefined}
              strokeOpacity={thin ? 0.65 : 1}
              pointerEvents="none"
            />
          )
        })}

        {/* Monthly data markers & hit targets */}
        {t.points.map((p, i) => {
          const px = X(i)
          const py = Y(p.v)
          const active = i === show
          const thin = p.n < 30
          return (
            <g
              key={p.label}
              style={{ cursor: 'pointer' }}
              onPointerEnter={() => setOn(i)}
              onPointerDown={() => setOn(i)}
            >
              <rect x={px - colW / 2} y={0} width={colW} height={H} fill="transparent" />
              {active && <circle cx={px} cy={py} r={7} fill="none" stroke={C.ink} strokeWidth={1.5} />}
              <circle
                cx={px}
                cy={py}
                r={active ? 4.2 : 3.2}
                fill={thin ? C.card : BLUE}
                stroke={BLUE}
                strokeWidth={1.75}
              />
              <text
                x={px}
                y={H - 7}
                textAnchor="middle"
                fontSize={9.5}
                fontWeight={active ? 800 : 500}
                fill={active ? C.ink : C.mute}
              >
                {shortMonth(p.label)}
              </text>
            </g>
          )
        })}

        {/* Direct value label pinned cleanly above/below the active point */}
        <text
          x={Math.max(PAD_L + 18, Math.min(W - PAD_R - 14, curX))}
          y={labelBelow ? curY + 18 : curY - 10}
          textAnchor="middle"
          fontSize={10.5}
          fontWeight={800}
          fill={C.ink}
          stroke={C.card}
          strokeWidth={3.5}
          paintOrder="stroke"
          pointerEvents="none"
        >
          {fmt(cur.v)}
        </text>
      </svg>
    </section>
  )
}
