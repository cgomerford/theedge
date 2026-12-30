// src/components/team/ui.tsx
//
// Shared, server-safe building blocks for the redesigned team page tabs.
// Inline styles + plain divs (no hooks, no client JS) so every card
// server-renders cleanly on ISR routes.
//
// House style (DESIGN_SYSTEM.md + Overview parity):
// - Cream #FAF8F3 canvas, white #FFFFFF cards with 1px #E7E2D8 border & warm shadow
// - Orange #FF5722 brand accent (#C83B0E text, #FFF2EC tint, #FFD4C2 border)
// - Circular-dot percentile tracks: orange top third, stone middle, cool blue bottom
// - NO dark UI surfaces, NO yellow outside data charts
// - ONE FONT EVER: Red Hat Display via var(--font-redhat), tabular-nums

import { snapHeadshotWidth } from '@/lib/headshot-width'
import { espnHeadshotUrl } from '@/lib/espn-headshot'
import { playerPath } from '@/lib/player-slug'
import Link from 'next/link'
import type { Metric } from '@/lib/team-profile'
import { ordinal } from '@/lib/ordinal'

/** Raw hex values of the light theme. Use only where CSS variables cannot be read: canvas drawing, OG images, emails, hex maths. */
export const C_HEX = {
  cream: '#FFFFFF',
  card: '#FFFFFF',
  surface: '#FFFFFF',
  sand: '#F5F5F7',
  line: '#E8E8ED',
  lineStrong: '#D8D8DF',
  soft: '#F9F9FB',
  ink: '#1D1D1F',
  body: '#4A4A4F',
  mute: '#6E6E73',
  faint: '#8E8E93',
  orange: '#FF5722',
  orangeText: '#C83B0E',
  orangeTint: '#FFF4EF',
  orangeBorder: '#F2D8CC',
  blue: '#3F7CC4',
  blueTint: '#EAF2FB',
  blueText: '#245A99',
  stone: '#B5AC9D',
  yellow: '#FDE047',
  good: '#1D9E75',
  goodTint: '#E3F4EC',
  goodText: '#137959',
  bad: '#D4533B',
  badTint: '#FBEAE4',
  badText: '#9E3119',
  onOrange: '#231F1B',
} as const

const v = (name: string, hex: string) => `var(--x9-${name}, ${hex})`

/** Theme-aware colour tokens (CSS variables from globals.css, light or dark). Safe in inline styles, CSS strings and SVG fill/stroke.
 *  Not for canvas or hex maths: use C_HEX there, or resolveColor() from '@/lib/theme' to read the live theme. */
export const C = {
  cream: v('cream', C_HEX.cream),
  card: v('card', C_HEX.card),
  surface: v('card', C_HEX.surface),
  sand: v('sand', C_HEX.sand),
  line: v('line', C_HEX.line),
  lineStrong: v('line-strong', C_HEX.lineStrong),
  soft: v('soft', C_HEX.soft),
  ink: v('ink', C_HEX.ink),
  body: v('body', C_HEX.body),
  mute: v('mute', C_HEX.mute),
  faint: v('faint', C_HEX.faint),
  orange: v('orange', C_HEX.orange),
  orangeText: v('orange-text', C_HEX.orangeText),
  orangeTint: v('orange-tint', C_HEX.orangeTint),
  orangeBorder: v('orange-border', C_HEX.orangeBorder),
  blue: v('blue', C_HEX.blue),
  blueTint: v('blue-tint', C_HEX.blueTint),
  blueText: v('blue-text', C_HEX.blueText),
  stone: v('stone', C_HEX.stone),
  // Chart-only series accent (never use in UI chrome, pills, or badges)
  yellow: v('yellow', C_HEX.yellow),
  good: v('good', C_HEX.good),
  goodTint: v('good-tint', C_HEX.goodTint),
  goodText: v('good-text', C_HEX.goodText),
  bad: v('bad', C_HEX.bad),
  badTint: v('bad-tint', C_HEX.badTint),
  badText: v('bad-text', C_HEX.badText),
  onOrange: v('on-orange', C_HEX.onOrange),
}

const C_OLD_UNUSED = {
  cream: '#FAF8F3',
  card: '#FFFFFF',
  surface: '#FFFFFF',
  sand: '#F5F2EB',
  line: '#ECE8E0',
  lineStrong: '#E2DDD3',
  soft: '#F4F1EA',
  ink: '#231F1B',
  body: '#5B5347',
  mute: '#7B7266',
  faint: '#9A9083',
  orange: '#FF5722',
  orangeText: '#C83B0E',
  orangeTint: '#FFF4EF',
  orangeBorder: '#F2D8CC',
  blue: '#3F7CC4',
  blueTint: '#EAF2FB',
  blueText: '#245A99',
  stone: '#B5AC9D',
  // Chart-only series accent (never use in UI chrome, pills, or badges)
  yellow: '#FDE047',
  good: '#1D9E75',
  goodTint: '#E3F4EC',
  goodText: '#137959',
  bad: '#D4533B',
  badTint: '#FBEAE4',
  badText: '#9E3119',
}

export const SANS = 'var(--font-redhat), system-ui, sans-serif'
export const MONO = SANS
export const DISPLAY = SANS
export const DISPLAY_WEIGHT = 800

export function percentileTone(pct: number): { bar: string; fg: string; bg: string } {
  if (pct >= 67) return { bar: C.orange, fg: C.orangeText, bg: C.orangeTint }
  if (pct >= 34) return { bar: C.stone, fg: C.body, bg: C.sand }
  return { bar: C.blue, fg: C.blueText, bg: C.blueTint }
}

/** The five-band percentile ramp from DESIGN_SYSTEM §0.5 (0-9, 10-33, 34-66, 67-89, 90-99; higher always better).
 *  percentileTone keeps the older three bands for the pages already using it. Token colours only. */
export function percentileBand(pct: number): { bar: string; fg: string; bg: string } {
  if (pct >= 90) return { bar: C.orangeText, fg: C.orangeText, bg: C.orangeTint }
  if (pct >= 67) return { bar: C.orange, fg: C.orangeText, bg: C.orangeTint }
  if (pct >= 34) return { bar: C.stone, fg: C.body, bg: C.sand }
  if (pct >= 10) return { bar: C.blue, fg: C.blueText, bg: C.blueTint }
  return { bar: C.blueText, fg: C.blueText, bg: C.blueTint }
}

export function rankTone(rank: number | null, of: number): { fg: string; bg: string; bar: string } {
  if (rank == null || of < 2) return { fg: C.mute, bg: C.sand, bar: C.stone }
  const pct = ((of - rank) / (of - 1)) * 100
  return percentileTone(pct)
}

export function Section({
  id,
  num,
  title,
  sub,
  children,
}: {
  id: string
  num: string
  title: string
  sub?: string
  children: React.ReactNode
}) {
  return (
    <section id={id} style={{ scrollMarginTop: 64, fontFamily: SANS, fontVariantNumeric: 'tabular-nums', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box' }}>
      <div
        style={{
          marginBottom: 18,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: '6px 16px',
        }}
      >
        <div>
          <div
            style={{
              fontSize: 11.5,
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: C.orangeText,
            }}
          >
            Section {num}
          </div>
          <h2
            style={{
              fontFamily: DISPLAY,
              fontWeight: 800,
              fontSize: 'clamp(22px, 2.2vw, 28px)',
              letterSpacing: '-0.02em',
              margin: '3px 0 0',
              color: C.ink,
              lineHeight: 1.15,
            }}
          >
            {title}
          </h2>
          {sub && (
            <p
              style={{
                fontFamily: SANS,
                fontSize: 14,
                color: C.body,
                margin: '6px 0 0',
                maxWidth: 820,
                lineHeight: 1.5,
              }}
            >
              {sub}
            </p>
          )}
        </div>
      </div>
      {children}
    </section>
  )
}

export function Card({
  title,
  note,
  action,
  children,
  style,
  id,
}: {
  title?: string
  note?: string
  action?: React.ReactNode
  children: React.ReactNode
  style?: React.CSSProperties
  id?: string
}) {
  return (
    <div
      id={id}
      style={{
        background: C.surface,
        border: `1px solid ${C.line}`,
        borderRadius: 4,
        padding: 20,
        minWidth: 0,
        maxWidth: '100%',
        boxSizing: 'border-box',
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
        ...style,
      }}
    >
      {(title || note || action) && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: 10,
            marginBottom: 14,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ minWidth: 0 }}>
            {title && (
              <h3
                style={{
                  margin: 0,
                  fontFamily: DISPLAY,
                  fontSize: 16.5,
                  fontWeight: 800,
                  letterSpacing: '-0.015em',
                  color: C.ink,
                  lineHeight: 1.25,
                }}
              >
                {title}
              </h3>
            )}
            {note && (
              <div style={{ fontSize: 12, fontWeight: 600, color: C.mute, marginTop: 2 }}>
                {note}
              </div>
            )}
          </div>
          {action}
        </div>
      )}
      {children}
    </div>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        background: C.cream,
        border: `1px solid ${C.line}`,
        borderRadius: 10,
        padding: '20px 16px',
        fontSize: 13.5,
        color: C.mute,
        textAlign: 'center',
        lineHeight: 1.5,
      }}
    >
      {children}
    </div>
  )
}

export function Foot({ children }: { children: React.ReactNode }) {
  return (
    <p
      style={{
        fontFamily: SANS,
        fontSize: 11.5,
        color: C.mute,
        lineHeight: 1.55,
        margin: '14px 0 0',
      }}
    >
      {children}
    </p>
  )
}

export function RankChip({ m }: { m: Pick<Metric, 'rank' | 'of'> }) {
  const t = rankTone(m.rank, m.of)
  return (
    <span
      style={{
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
        fontSize: 11,
        fontWeight: 800,
        padding: '3px 8px',
        borderRadius: 6,
        color: t.fg,
        background: t.bg,
        whiteSpace: 'nowrap',
        display: 'inline-block',
        textAlign: 'center',
      }}
    >
      {m.rank == null ? '—' : ordinal(m.rank)}
    </span>
  )
}

/**
 * Circular-dot percentile bars matching the Overview tab's UnitPercentileCard:
 * label · circular-dot percentile track (orange top third, stone middle, blue bottom) · value · rank chip.
 */
export function RankBars({ metrics }: { metrics: Metric[] }) {
  return (
    <div style={{ display: 'grid', gap: 11 }}>
      {metrics.map(m => {
        const rawPct = m.rank == null || m.of < 2 ? 0 : Math.round(((m.of - m.rank) / (m.of - 1)) * 100)
        const fillPct = m.rank == null ? 0 : Math.max(10, Math.min(100, rawPct))
        const t = rankTone(m.rank, m.of)
        return (
          <div
            key={m.key}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(86px, 128px) minmax(0, 1fr) 48px 42px',
              alignItems: 'center',
              gap: 8,
              fontVariantNumeric: 'tabular-nums',
            }}
            title={`League average ${m.leagueDisplay}`}
          >
            <span
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: C.body,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {m.label}
            </span>
            <div
              style={{
                position: 'relative',
                height: 8,
                borderRadius: 999,
                background: C.sand,
                overflow: 'visible',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: -2,
                  bottom: -2,
                  width: 1,
                  background: C.lineStrong,
                }}
              />
              {m.rank != null && (
                <div
                  style={{
                    position: 'relative',
                    height: '100%',
                    width: `${fillPct}%`,
                    borderRadius: 999,
                    background: t.bar,
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      right: -11,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      background: t.bar,
                      border: '2px solid #FFFFFF',
                      boxShadow: '0 1px 4px rgba(35, 31, 27, 0.18)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 9.5,
                      fontWeight: 800,
                      color: '#FFFFFF',
                      lineHeight: 1,
                    }}
                  >
                    {rawPct}
                  </span>
                </div>
              )}
            </div>
            <span
              style={{
                fontSize: 13,
                fontWeight: 800,
                color: C.ink,
                textAlign: 'right',
              }}
            >
              {m.display}
            </span>
            <RankChip m={m} />
          </div>
        )
      })}
      <div style={{ fontSize: 11.5, color: C.mute, marginTop: 2 }}>
        Orange = top third · Blue = bottom third · Center tick = MLB median · Hover for league avg
      </div>
    </div>
  )
}

export function Tile({
  label,
  value,
  sub,
  tone,
}: {
  label: string
  value: string
  sub?: string
  tone?: 'good' | 'bad' | 'orange' | null
}) {
  const color =
    tone === 'good'
      ? C.goodText
      : tone === 'bad'
        ? C.badText
        : tone === 'orange'
          ? C.orangeText
          : C.ink
  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${C.line}`,
        borderRadius: 10,
        padding: '14px 16px',
        boxShadow: '0 2px 10px rgba(92, 68, 42, 0.03)',
        minWidth: 0,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div
        style={{
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
          color: C.mute,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontFamily: DISPLAY,
          fontWeight: 800,
          fontSize: 24,
          letterSpacing: '-0.02em',
          lineHeight: 1.12,
          color,
          marginTop: 5,
        }}
      >
        {value}
      </div>
      {sub && (
        <div
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: C.mute,
            marginTop: 3,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {sub}
        </div>
      )}
    </div>
  )
}

/** Team vs league-average, two slim bars per row (batted ball, OAA, ABS, etc.). */
export function VersusBars({
  rows,
  unit = '%',
  decimals = 1,
  signed = false,
  color = C.orange,
}: {
  rows: { label: string; team: number | null; league: number | null }[]
  unit?: string
  decimals?: number
  signed?: boolean
  color?: string
}) {
  const barColor = color === '#000000' || color === '#1A1A1A' ? C.orange : color
  const max = Math.max(1, ...rows.flatMap(r => [Math.abs(r.team ?? 0), Math.abs(r.league ?? 0)]))
  const f = (v: number | null) =>
    v == null ? '—' : `${signed && v > 0 ? '+' : ''}${v.toFixed(decimals)}${unit}`
  return (
    <div style={{ display: 'grid', gap: 12, fontVariantNumeric: 'tabular-nums' }}>
      {rows.map(r => (
        <div
          key={r.label}
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(96px, 118px) minmax(0, 1fr)',
            gap: 12,
            alignItems: 'center',
          }}
        >
          <span style={{ fontSize: 12.5, fontWeight: 700, color: C.body }}>{r.label}</span>
          <div style={{ display: 'grid', gap: 4 }}>
            {(
              [
                ['Team', r.team, barColor],
                ['MLB avg', r.league, C.stone],
              ] as const
            ).map(([nm, v, col]) => (
              <div
                key={nm}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr) 56px',
                  gap: 8,
                  alignItems: 'center',
                }}
              >
                <div
                  style={{
                    position: 'relative',
                    height: nm === 'Team' ? 8 : 6,
                    background: C.sand,
                    borderRadius: 999,
                  }}
                >
                  {signed && (
                    <div
                      style={{
                        position: 'absolute',
                        left: '50%',
                        top: -2,
                        bottom: -2,
                        width: 1,
                        background: C.lineStrong,
                      }}
                    />
                  )}
                  {v != null &&
                    (signed ? (
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          bottom: 0,
                          background: v >= 0 ? col : C.blue,
                          borderRadius: 999,
                          ...(v >= 0
                            ? { left: '50%', width: `${(Math.abs(v) / max) * 50}%` }
                            : { right: '50%', width: `${(Math.abs(v) / max) * 50}%` }),
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: `${(v / max) * 100}%`,
                          height: '100%',
                          background: col,
                          borderRadius: 999,
                        }}
                      />
                    ))}
                </div>
                <span
                  style={{
                    fontSize: 12,
                    color: nm === 'Team' ? C.ink : C.mute,
                    fontWeight: nm === 'Team' ? 800 : 600,
                    textAlign: 'right',
                  }}
                >
                  {f(v)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function StackedBar({
  segments,
  height = 22,
}: {
  segments: { label: string; value: number; color: string }[]
  height?: number
}) {
  const total = segments.reduce((a, s) => a + s.value, 0)
  if (total <= 0) return null
  return (
    <div
      style={{
        display: 'flex',
        height,
        borderRadius: 6,
        overflow: 'hidden',
        background: C.sand,
        gap: 1,
      }}
    >
      {segments.map(s => (
        <div
          key={s.label}
          title={`${s.label} ${((s.value / total) * 100).toFixed(1)}%`}
          style={{
            width: `${(s.value / total) * 100}%`,
            background: s.color,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: SANS,
            fontSize: 10.5,
            fontWeight: 800,
            color: '#FFFFFF',
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {(s.value / total) * 100 >= 10 ? `${((s.value / total) * 100).toFixed(0)}%` : ''}
        </div>
      ))}
    </div>
  )
}

export function PlayerLink({
  id,
  name,
  children,
}: {
  id: number
  name?: string
  children: React.ReactNode
}) {
  return (
    <Link
      href={playerPath(id, name ?? (typeof children === 'string' ? children : null))}
      style={{ color: C.ink, textDecoration: 'none', fontWeight: 700, fontFamily: SANS }}
    >
      {children}
    </Link>
  )
}

export function headshot(id: number, w = 120): string {
  return (
    espnHeadshotUrl(id) ??
    `https://img.mlbstatic.com/mlb-images/image/upload/w_${snapHeadshotWidth(w)},q_auto:best/v1/people/${id}/headshot/67/current`
  )
}
export function teamLogo(id: number): string {
  return `https://www.mlbstatic.com/team-logos/${id}.svg`
}
