'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { TeamMark } from '@/components/home/Logo'
import type { StripDay } from '@/lib/scores-page'

// The horizontal strip above the scores list, like MLB's scores ticker: a day label (OCT 24), then that day's games as small cards (status, both
// clubs with logo and score, the series line), a thin divider, the next day, and round arrows that scroll it. A card opens that day on this page;
// the day on screen has an orange top edge. Days without games are left out. On load it scrolls the day on screen to the left edge.
// Data comes from getStrip (MLB schedule, ±6 days); the strip is just links, so it works without scripts except the arrows and the first scroll.

const LINE = '#e7e2d8', MUTE = '#8a8275', ORANGE = '#FF5722'
const label = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()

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
  const arrow: React.CSSProperties = { width: 34, height: 34, borderRadius: '50%', border: `1px solid ${LINE}`, background: '#fff', color: '#1A1A1A', fontSize: 18, lineHeight: 1, cursor: 'pointer', flexShrink: 0 }

  return (
    <section aria-label="Games by day" style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, margin: '14px 0', padding: '10px 12px' }}>
      <div ref={box} style={{ display: 'flex', alignItems: 'stretch', gap: 0, overflowX: 'auto', flex: 1, minWidth: 0, scrollbarWidth: 'none' }}>
        {days.map((d, i) => {
          const on = d.date === selected
          return (
            <div key={d.date} ref={i === (firstIdx === -1 ? days.length - 1 : firstIdx) ? first : undefined} style={{ display: 'flex', alignItems: 'center', flexShrink: 0, borderLeft: i === 0 ? 'none' : `1px solid ${LINE}`, paddingLeft: i === 0 ? 0 : 12, marginLeft: i === 0 ? 0 : 12 }}>
              <Link href={`/mlb/scores?date=${d.date}`} style={{ fontSize: 13, fontWeight: 800, color: on ? ORANGE : '#1A1A1A', textDecoration: 'none', width: 46, textAlign: 'center', flexShrink: 0 }}>{label(d.date)}</Link>
              <div style={{ display: 'flex', gap: 10 }}>
                {d.games.map(g => {
                  const awayWon = g.final && g.away.score != null && g.home.score != null && g.away.score > g.home.score
                  const homeWon = g.final && g.away.score != null && g.home.score != null && g.home.score > g.away.score
                  const row = (t: StripDayGame['away'], won: boolean) => (
                    <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontWeight: won ? 800 : 600, fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>
                      <TeamMark id={t.id} abbr={t.abbr} size={18} /><span>{g.final || g.live ? t.score : ''}</span>
                    </span>
                  )
                  return (
                    <Link key={g.gamePk} href={`/mlb/scores?date=${d.date}`} aria-label={`${g.away.abbr} at ${g.home.abbr}, ${g.status}`}
                      style={{ display: 'flex', flexDirection: 'column', gap: 4, width: 168, flexShrink: 0, padding: '7px 10px 6px', border: `1px solid ${LINE}`, borderTop: `3px solid ${on ? ORANGE : LINE}`, borderRadius: 6, color: '#1A1A1A', textDecoration: 'none', background: '#fff' }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.04em', color: g.live ? '#D4533B' : MUTE }}>{g.status}</span>
                      {row(g.away, awayWon)}{row(g.home, homeWon)}
                      <span style={{ fontSize: 10, fontWeight: 700, color: MUTE, minHeight: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{g.series ?? ''}</span>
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
