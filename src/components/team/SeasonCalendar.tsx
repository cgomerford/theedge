'use client'

// src/components/team/SeasonCalendar.tsx
//
// Interactive month-by-month MLB season calendar with real team marks,
// direct Postgame Report links for completed games, Game Preview links for
// upcoming games, Grid/List view toggle, "Jump to next" control, and a
// "Set up rules" alert trigger wired to /me/rules (or signup when signed out).

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, Calendar as CalendarIcon, List } from 'lucide-react'
import type { CalendarGame } from '@/lib/team-profile'
import { MLB_TEAMS } from '@/lib/teams'
import { teamLogoUrl } from '@/lib/mlb'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import { C, SANS } from './ui'

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function formatTimeET(iso: string | null): string {
  if (!iso) return 'TBA'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'TBA'
  return (
    d
      .toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'America/New_York',
      })
      .replace(' AM', 'a')
      .replace(' PM', 'p') + ' ET'
  )
}

function formatFullDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`)
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

function ClubMark({ teamId, size = 16 }: { teamId: number; size?: number }) {
  const [failed, setFailed] = useState(false)
  if (failed || !teamId) return null
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={teamLogoUrl(teamId)}
      alt=""
      width={size}
      height={size}
      onError={() => setFailed(true)}
      style={{ width: size, height: size, objectFit: 'contain', flexShrink: 0, display: 'block' }}
    />
  )
}

export function RulesActionButton({ label = 'Set up rules' }: { label?: string }) {
  const acct = useAccount()
  const router = useRouter()
  const signedIn = acct.state === 'free' || acct.state === 'pro'

  return (
    <button
      type="button"
      className="sc-rules-btn"
      onClick={() => {
        if (signedIn) {
          router.push('/me/rules')
        } else {
          openSignup('follow')
        }
      }}
    >
      <Bell size={13} aria-hidden="true" />
      <span>{label}</span>
    </button>
  )
}

export default function SeasonCalendar({
  calendar,
  nextGamePk,
  nextGameSlug,
  teamShort,
}: {
  calendar: CalendarGame[]
  nextGamePk: number | null
  nextGameSlug: string | null
  teamShort: string
}) {
  const months = useMemo(() => {
    const map = new Map<string, { key: string; label: string; w: number; l: number; games: CalendarGame[] }>()
    for (const g of calendar) {
      const key = g.date.slice(0, 7)
      const mIdx = Number(key.slice(5, 7)) - 1
      let entry = map.get(key)
      if (!entry) {
        entry = {
          key,
          label: MONTH_NAMES[mIdx] ?? key,
          w: 0,
          l: 0,
          games: [],
        }
        map.set(key, entry)
      }
      entry.games.push(g)
      if (g.status === 'final') {
        if (g.win) entry.w++
        else entry.l++
      }
    }
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key))
  }, [calendar])

  const nextGame = useMemo(
    () => (nextGamePk != null ? calendar.find(g => g.gamePk === nextGamePk) ?? null : null),
    [calendar, nextGamePk],
  )

  const nextMonthKey = nextGame ? nextGame.date.slice(0, 7) : null
  const defaultMonth = nextMonthKey ?? months[months.length - 1]?.key ?? ''
  const [activeMonth, setActiveMonth] = useState<string>(defaultMonth)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [selectedPk, setSelectedPk] = useState<number | null>(
    nextGame?.gamePk ?? calendar[calendar.length - 1]?.gamePk ?? null,
  )

  const currentMonthObj = months.find(m => m.key === activeMonth) ?? months[0]
  const selectedGame = useMemo(
    () => calendar.find(g => g.gamePk === selectedPk) ?? nextGame ?? currentMonthObj?.games[0] ?? null,
    [calendar, selectedPk, nextGame, currentMonthObj],
  )

  const gridCells = useMemo(() => {
    if (!currentMonthObj) return []
    const year = Number(currentMonthObj.key.slice(0, 4))
    const monthZero = Number(currentMonthObj.key.slice(5, 7)) - 1
    const firstWeekday = new Date(year, monthZero, 1).getDay()
    const daysInMonth = new Date(year, monthZero + 1, 0).getDate()

    const byDay = new Map<number, CalendarGame[]>()
    for (const g of currentMonthObj.games) {
      const day = Number(g.date.slice(8, 10))
      const arr = byDay.get(day) ?? []
      arr.push(g)
      byDay.set(day, arr)
    }

    const cells: ({ day: number; games: CalendarGame[] } | null)[] = []
    for (let i = 0; i < firstWeekday; i++) cells.push(null)
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, games: byDay.get(d) ?? [] })
    }
    while (cells.length % 7 !== 0) cells.push(null)
    return cells
  }, [currentMonthObj])

  if (months.length === 0 || !currentMonthObj) {
    return (
      <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '20px 16px', fontSize: 13.5, color: C.mute, textAlign: 'center' }}>
        Season calendar unavailable right now.
      </div>
    )
  }

  const oppTeam = selectedGame ? MLB_TEAMS.find(t => t.id === selectedGame.oppId) : null
  const isSelectedNext = selectedGame != null && selectedGame.gamePk === nextGamePk
  const selectedSlug = isSelectedNext && nextGameSlug ? nextGameSlug : selectedGame?.slug ?? null
  const showJumpToNext = nextGame != null && nextMonthKey != null && currentMonthObj.key !== nextMonthKey

  return (
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <style>{`
        .sc-month-btn,
        .sc-view-btn,
        .sc-rules-btn,
        .sc-jump-btn {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 12px;
          border-radius: 6px;
          border: 1px solid ${C.line};
          background: ${C.cream};
          color: ${C.body};
          font-family: ${SANS};
          font-size: 12.5px;
          font-weight: 800;
          cursor: pointer;
          white-space: nowrap;
          transition: background-color 160ms cubic-bezier(0.23, 1, 0.32, 1), border-color 160ms cubic-bezier(0.23, 1, 0.32, 1), color 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .sc-month-btn[aria-pressed="true"],
        .sc-view-btn[aria-pressed="true"] {
          background: ${C.orange};
          border-color: ${C.orange};
          color: #FFFFFF;
        }
        .sc-rules-btn {
          background: ${C.surface};
          border-color: ${C.orangeBorder};
          color: ${C.orangeText};
        }
        .sc-jump-btn {
          background: ${C.orangeTint};
          border-color: ${C.orangeBorder};
          color: ${C.orangeText};
        }
        .sc-month-btn:active,
        .sc-view-btn:active,
        .sc-rules-btn:active,
        .sc-jump-btn:active,
        .sc-game-btn:active {
          transform: scale(0.97);
        }
        .sc-month-btn:focus-visible,
        .sc-view-btn:focus-visible,
        .sc-rules-btn:focus-visible,
        .sc-jump-btn:focus-visible,
        .sc-game-btn:focus-visible {
          outline: 2px solid ${C.orange};
          outline-offset: 1px;
        }
        .sc-game-btn {
          appearance: none;
          width: 100%;
          text-align: left;
          padding: 6px 7px;
          border-radius: 6px;
          cursor: pointer;
          font-family: ${SANS};
          display: grid;
          gap: 3px;
          transition: border-color 150ms cubic-bezier(0.23, 1, 0.32, 1), background-color 150ms cubic-bezier(0.23, 1, 0.32, 1), transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        @media (hover: hover) and (pointer: fine) {
          .sc-month-btn:not([aria-pressed="true"]):hover,
          .sc-view-btn:not([aria-pressed="true"]):hover,
          .sc-rules-btn:hover,
          .sc-jump-btn:hover {
            border-color: ${C.orange};
            background: ${C.orangeTint};
            color: ${C.orangeText};
          }
          .sc-game-btn:hover {
            border-color: ${C.orange} !important;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .sc-month-btn, .sc-view-btn, .sc-rules-btn, .sc-jump-btn, .sc-game-btn { transition: none; }
          .sc-month-btn:active, .sc-view-btn:active, .sc-rules-btn:active, .sc-jump-btn:active, .sc-game-btn:active { transform: none; }
        }
      `}</style>

      {/* Top controls: month selector + Jump to next + view toggle + Set up rules */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }} role="group" aria-label="Select month">
          {months.map(m => {
            const isActive = m.key === currentMonthObj.key
            const hasNext = nextMonthKey === m.key
            const hasRecord = m.w + m.l > 0
            return (
              <button
                key={m.key}
                type="button"
                className="sc-month-btn"
                aria-pressed={isActive}
                onClick={() => {
                  setActiveMonth(m.key)
                  if (hasNext && nextGame) {
                    setSelectedPk(nextGame.gamePk)
                  } else if (m.games.length > 0) {
                    setSelectedPk(m.games[m.games.length - 1].gamePk)
                  }
                }}
              >
                <span>{m.label}</span>
                {hasRecord && (
                  <span style={{ fontSize: 11, fontWeight: 700, opacity: isActive ? 0.92 : 0.72 }}>
                    {m.w}–{m.l}
                  </span>
                )}
                {hasNext && (
                  <span
                    aria-label="Contains next game"
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: isActive ? '#FFFFFF' : C.orange,
                      display: 'inline-block',
                    }}
                  />
                )}
              </button>
            )
          })}

          {showJumpToNext && nextGame && nextMonthKey && (
            <button
              type="button"
              className="sc-jump-btn"
              onClick={() => {
                setActiveMonth(nextMonthKey)
                setSelectedPk(nextGame.gamePk)
              }}
            >
              Jump to next →
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'inline-flex', gap: 4 }} role="group" aria-label="Calendar view mode">
            <button
              type="button"
              className="sc-view-btn"
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
              style={{ padding: '6px 10px' }}
            >
              <CalendarIcon size={13} aria-hidden="true" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              className="sc-view-btn"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              style={{ padding: '6px 10px' }}
            >
              <List size={13} aria-hidden="true" />
              <span>List</span>
            </button>
          </div>
          <RulesActionButton label="Set up rules" />
        </div>
      </div>

      {/* Calendar Grid or Agenda List */}
      {viewMode === 'grid' ? (
        <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <div style={{ minWidth: 660 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6, marginBottom: 6 }}>
              {WEEKDAYS.map(day => (
                <div
                  key={day}
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    color: C.mute,
                    padding: '0 4px',
                  }}
                >
                  {day}
                </div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
              {gridCells.map((cell, idx) => {
                if (!cell) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      style={{
                        minHeight: 74,
                        borderRadius: 8,
                        background: 'rgba(243, 239, 230, 0.3)',
                      }}
                    />
                  )
                }

                const hasGames = cell.games.length > 0
                return (
                  <div
                    key={cell.day}
                    style={{
                      minHeight: 74,
                      borderRadius: 8,
                      padding: 6,
                      background: hasGames ? C.surface : C.cream,
                      border: `1px solid ${hasGames ? C.line : 'rgba(231, 226, 216, 0.55)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 800, color: hasGames ? C.body : C.faint }}>
                      {cell.day}
                    </div>

                    {cell.games.map(g => {
                      const isNext = g.gamePk === nextGamePk
                      const isSelected = g.gamePk === selectedGame?.gamePk
                      const bg = isNext
                        ? C.orangeTint
                        : g.status === 'final'
                          ? g.win
                            ? C.goodTint
                            : C.badTint
                          : C.cream
                      const borderColor = isNext
                        ? C.orange
                        : isSelected
                          ? C.ink
                          : g.status === 'final'
                            ? g.win
                              ? '#B8E4CF'
                              : '#F1C5BA'
                            : C.line
                      const fg = isNext
                        ? C.orangeText
                        : g.status === 'final'
                          ? g.win
                            ? C.goodText
                            : C.badText
                          : C.ink

                      return (
                        <button
                          key={g.gamePk}
                          type="button"
                          className="sc-game-btn"
                          aria-pressed={isSelected}
                          onClick={() => setSelectedPk(g.gamePk)}
                          style={{
                            background: bg,
                            border: `${isNext || isSelected ? 1.5 : 1}px solid ${borderColor}`,
                            color: fg,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                              <ClubMark teamId={g.oppId} size={15} />
                              <span style={{ fontSize: 11.5, fontWeight: 800, color: C.ink, whiteSpace: 'nowrap' }}>
                                {g.isHome ? 'vs' : '@'} {g.oppAbbr}
                              </span>
                            </span>
                            {isNext ? (
                              <span
                                style={{
                                  fontSize: 8.5,
                                  fontWeight: 800,
                                  letterSpacing: '0.05em',
                                  padding: '1px 4px',
                                  borderRadius: 3,
                                  background: C.orange,
                                  color: '#FFFFFF',
                                  flexShrink: 0,
                                }}
                              >
                                {g.status === 'live' ? 'LIVE' : 'NEXT'}
                              </span>
                            ) : g.status === 'final' ? (
                              <span style={{ fontSize: 10.5, fontWeight: 800, flexShrink: 0 }}>
                                {g.win ? 'W' : 'L'}
                              </span>
                            ) : null}
                          </div>

                          <div style={{ fontSize: 11, fontWeight: 700, color: g.status === 'final' ? fg : C.mute }}>
                            {g.status === 'final' && g.rs != null && g.ra != null
                              ? `${g.rs}–${g.ra}`
                              : formatTimeET(g.gameTimeUtc)}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 8 }}>
          {currentMonthObj.games.map(g => {
            const isNext = g.gamePk === nextGamePk
            const rowSlug = isNext && nextGameSlug ? nextGameSlug : g.slug
            const isFinal = g.status === 'final'
            return (
              <div
                key={g.gamePk}
                style={{
                  background: isNext ? C.orangeTint : C.cream,
                  border: `1px solid ${isNext ? C.orangeBorder : C.line}`,
                  borderRadius: 8,
                  padding: '10px 14px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px 14px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: C.mute, width: 82, flexShrink: 0 }}>
                    {formatFullDate(g.date)}
                  </span>
                  <ClubMark teamId={g.oppId} size={20} />
                  <span style={{ fontSize: 14, fontWeight: 800, color: C.ink }}>
                    {g.isHome ? 'vs' : '@'} {g.oppName}
                  </span>
                  {isNext && (
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        letterSpacing: '0.05em',
                        padding: '2px 6px',
                        borderRadius: 4,
                        background: C.orange,
                        color: '#FFFFFF',
                      }}
                    >
                      {g.status === 'live' ? 'LIVE' : 'NEXT'}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {isFinal && g.rs != null && g.ra != null ? (
                    <>
                      <span
                        style={{
                          fontSize: 12.5,
                          fontWeight: 800,
                          padding: '3px 8px',
                          borderRadius: 5,
                          background: g.win ? C.goodTint : C.badTint,
                          color: g.win ? C.goodText : C.badText,
                        }}
                      >
                        {g.win ? 'W' : 'L'} {g.rs}–{g.ra}
                      </span>
                      <Link
                        href={`/mlb/${rowSlug}/postgame`}
                        style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}
                      >
                        Open postgame →
                      </Link>
                    </>
                  ) : (
                    <>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: C.mute }}>
                        {formatTimeET(g.gameTimeUtc)}
                      </span>
                      <Link
                        href={`/mlb/${rowSlug}`}
                        style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}
                      >
                        Game preview →
                      </Link>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Selected game inspector strip */}
      {selectedGame && (
        <div
          style={{
            marginTop: 14,
            padding: '13px 16px',
            borderRadius: 10,
            background: isSelectedNext ? C.orangeTint : C.cream,
            border: `1px solid ${isSelectedNext ? C.orangeBorder : C.line}`,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px 18px',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 11px' }}>
            <ClubMark teamId={selectedGame.oppId} size={24} />
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                padding: '3px 8px',
                borderRadius: 5,
                background: isSelectedNext
                  ? C.orange
                  : selectedGame.status === 'final'
                    ? selectedGame.win
                      ? C.goodTint
                      : C.badTint
                    : C.surface,
                color: isSelectedNext
                  ? '#FFFFFF'
                  : selectedGame.status === 'final'
                    ? selectedGame.win
                      ? C.goodText
                      : C.badText
                    : C.body,
                border: isSelectedNext ? 'none' : `1px solid ${C.line}`,
              }}
            >
              {isSelectedNext
                ? selectedGame.status === 'live'
                  ? 'Live now'
                  : 'Next on calendar'
                : selectedGame.status === 'final'
                  ? selectedGame.win
                    ? 'Final · Win'
                    : 'Final · Loss'
                  : 'Scheduled'}
            </span>
            <span style={{ fontSize: 14.5, fontWeight: 800, color: C.ink }}>
              {formatFullDate(selectedGame.date)} · {selectedGame.isHome ? 'vs' : '@'} {selectedGame.oppName}
            </span>
            <span style={{ fontSize: 13.5, fontWeight: 700, color: C.body }}>
              {selectedGame.status === 'final' && selectedGame.rs != null && selectedGame.ra != null
                ? `${teamShort} ${selectedGame.rs}–${selectedGame.ra}${selectedGame.wAfter != null && selectedGame.lAfter != null ? ` (${selectedGame.wAfter}–${selectedGame.lAfter})` : ''}`
                : `${formatTimeET(selectedGame.gameTimeUtc)}${selectedGame.oppPct != null ? ` · Opp ${selectedGame.oppPct.toFixed(3).replace(/^0/, '')}` : ''}`}
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            {selectedGame.status === 'final' && selectedSlug ? (
              <Link
                href={`/mlb/${selectedSlug}/postgame`}
                className="tp-btn-primary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  minHeight: 34,
                  padding: '0 12px',
                  borderRadius: 6,
                  background: C.orange,
                  color: '#FFFFFF',
                  fontSize: 12.5,
                  fontWeight: 800,
                  textDecoration: 'none',
                }}
              >
                Open postgame →
              </Link>
            ) : selectedSlug ? (
              <>
                <Link
                  href={`/mlb/${selectedSlug}`}
                  className="tp-btn-primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 34,
                    padding: '0 12px',
                    borderRadius: 6,
                    background: C.orange,
                    color: '#FFFFFF',
                    fontSize: 12.5,
                    fontWeight: 800,
                    textDecoration: 'none',
                  }}
                >
                  Game preview →
                </Link>
                {isSelectedNext && (
                  <Link
                    href={`/mlb/${selectedSlug}/scout-report`}
                    style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}
                  >
                    Scout report →
                  </Link>
                )}
              </>
            ) : null}

            {oppTeam && (
              <Link
                href={`/mlb/teams/${oppTeam.slug}`}
                style={{ fontSize: 12.5, fontWeight: 700, color: C.body, textDecoration: 'none' }}
              >
                {oppTeam.short} club →
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
