'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { TeamMark } from '@/components/home/Logo'
import { C } from '@/components/team/ui'
import type { StripDay } from '@/lib/scores-page'

const label = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()

export default function ScoresStrip({ days, selected }: { days: StripDay[]; selected: string }) {
  const box = useRef<HTMLDivElement>(null)
  const first = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = box.current, target = first.current
    if (el && target) el.scrollLeft = target.offsetLeft - el.offsetLeft - 8
  }, [selected])

  if (days.length === 0) return null
  const firstIdx = days.findIndex(d => d.date >= selected)
  const scroll = (dir: 1 | -1) => box.current?.scrollBy({ left: dir * (box.current.clientWidth - 120), behavior: 'smooth' })
  const arrow: React.CSSProperties = {
    width: 36,
    height: 36,
    borderRadius: 6,
    border: `1px solid ${C.lineStrong}`,
    background: C.card,
    color: C.ink,
    fontSize: 18,
    lineHeight: 1,
    cursor: 'pointer',
    flexShrink: 0,
  }

  return (
    <section
      aria-label="Games by day"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        background: C.card,
        border: `1px solid ${C.line}`,
        borderRadius: 6,
        padding: '10px 12px',
      }}
    >
      <div
        ref={box}
        style={{
          display: 'flex',
          alignItems: 'stretch',
          gap: 0,
          overflowX: 'auto',
          flex: 1,
          minWidth: 0,
          scrollbarWidth: 'none',
        }}
      >
        {days.map((d, i) => {
          const on = d.date === selected
          return (
            <div
              key={d.date}
              ref={i === (firstIdx === -1 ? days.length - 1 : firstIdx) ? first : undefined}
              style={{
                display: 'flex',
                alignItems: 'center',
                flexShrink: 0,
                borderLeft: i === 0 ? 'none' : `1px solid ${C.line}`,
                paddingLeft: i === 0 ? 0 : 12,
                marginLeft: i === 0 ? 0 : 12,
              }}
            >
              <Link
                href={`/mlb/scores?date=${d.date}`}
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: '.06em',
                  color: on ? C.orangeText : C.mute,
                  textDecoration: 'none',
                  width: 46,
                  textAlign: 'center',
                  flexShrink: 0,
                }}
              >
                {label(d.date)}
              </Link>
              <div style={{ display: 'flex', gap: 8 }}>
                {d.games.map(g => {
                  const awayWon = g.final && g.away.score != null && g.home.score != null && g.away.score > g.home.score
                  const homeWon = g.final && g.away.score != null && g.home.score != null && g.home.score > g.away.score
                  const row = (t: StripDayGame['away'], won: boolean) => (
                    <span
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        fontWeight: won ? 800 : 600,
                        fontSize: 13.5,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      <TeamMark id={t.id} abbr={t.abbr} size={17} />
                      <span style={{ color: won ? C.orangeText : C.ink }}>{g.final || g.live ? t.score : ''}</span>
                    </span>
                  )
                  return (
                    <Link
                      key={g.gamePk}
                      href={`/mlb/scores?date=${d.date}`}
                      aria-label={`${g.away.abbr} at ${g.home.abbr}, ${g.status}`}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                        width: 162,
                        flexShrink: 0,
                        padding: '7px 10px 6px',
                        border: `1px solid ${on ? C.orangeBorder : C.line}`,
                        borderTop: `2px solid ${on ? C.orange : C.line}`,
                        borderRadius: 6,
                        color: C.ink,
                        textDecoration: 'none',
                        background: on ? C.cream : C.card,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 800,
                          letterSpacing: '.06em',
                          textTransform: 'uppercase',
                          color: g.live ? C.orangeText : C.mute,
                        }}
                      >
                        {g.status}
                      </span>
                      {row(g.away, awayWon)}
                      {row(g.home, homeWon)}
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          color: C.faint,
                          minHeight: 13,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {g.series ?? ''}
                      </span>
                    </Link>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <button type="button" onClick={() => scroll(-1)} aria-label="Scroll earlier days" style={arrow}>‹</button>
      <button type="button" onClick={() => scroll(1)} aria-label="Scroll later days" style={arrow}>›</button>
    </section>
  )
}
type StripDayGame = StripDay['games'][number]
