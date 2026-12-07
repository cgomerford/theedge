// src/components/team/SeasonSection.tsx
//
// Condensed "Season in a Story" workspace designed to sit cleanly inside the
// left main column beside the persistent team-page right rail:
//   1. Compact Season Summary + inline Next-on-Calendar strip + 4-stat KPI row
//   2. Interactive Season Calendar (team marks, Open postgame, Set up rules)
//   3. Game-by-Game Season Arc (4 modes, month dividers, Peak/Low dots)
//   4. Month-by-Month (dual-axes) + Record Splits
//   5. The Race (Division & Wild Card) + What Is Left (Diverging strength chart)
//   6. SeasonPro expand panel

import Link from 'next/link'
import { MLB_TEAMS, type Team } from '@/lib/teams'
import { teamLogoUrl } from '@/lib/mlb'
import type { MLBNextGame } from '@/lib/mlb-homepage'
import { ordinal, type TeamProfile, type DivisionRow } from '@/lib/team-profile'
import { Card, Empty, Foot, Tile, C, SANS, DISPLAY } from './ui'
import { MonthlyRecordChart, SeasonTimelineChart, UpcomingStrengthChart } from './charts'
import SeasonCalendar, { RulesActionButton } from './SeasonCalendar'
import TeamXExportCard from './TeamXExportCard'
import { SeasonPro } from './ProModules'

const f3 = (v: number) => v.toFixed(3).replace(/^0/, '')

function formatDateTimeET(dateStr: string, timeUtc: string | null): string {
  if (timeUtc) {
    const d = new Date(timeUtc)
    if (!Number.isNaN(d.getTime())) {
      return (
        d.toLocaleString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          timeZone: 'America/New_York',
        }) + ' ET'
      )
    }
  }
  return new Date(`${dateStr}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

function SplitBars({ p }: { p: TeamProfile }) {
  if (p.splitBars.length === 0) return <Empty>Record splits unavailable.</Empty>
  return (
    <div style={{ display: 'grid', gap: 9, fontVariantNumeric: 'tabular-nums' }}>
      {p.splitBars.map(s => {
        const pct = s.pct ?? 0
        const barColor = pct >= 0.5 ? C.orange : C.blue
        return (
          <div
            key={s.label}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(102px, 122px) minmax(0, 1fr) 50px 42px',
              gap: 8,
              alignItems: 'center',
            }}
          >
            <span style={{ fontSize: 12.5, fontWeight: 700, color: C.body }}>{s.label}</span>
            <div style={{ position: 'relative', height: 8, background: C.sand, borderRadius: 999 }}>
              <div
                style={{
                  width: `${Math.max(pct * 100, 4)}%`,
                  height: '100%',
                  background: barColor,
                  borderRadius: 999,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: -2,
                  bottom: -2,
                  width: 1,
                  background: C.ink,
                  opacity: 0.3,
                }}
              />
            </div>
            <span style={{ fontSize: 12.5, fontWeight: 800, color: C.ink, textAlign: 'right' }}>
              {s.w}–{s.l}
            </span>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: pct >= 0.5 ? C.orangeText : C.blueText, textAlign: 'right' }}>
              {f3(pct)}
            </span>
          </div>
        )
      })}
      <div style={{ fontSize: 11, color: C.mute, marginTop: 2 }}>
        Orange ≥ .500 · Blue &lt; .500 · Center tick = .500
      </div>
    </div>
  )
}

function StandingsTable({ rows, title, useWc }: { rows: DivisionRow[]; title: string; useWc?: boolean }) {
  return (
    <div>
      <div
        style={{
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
          color: C.mute,
          marginBottom: 6,
        }}
      >
        {title}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontFamily: SANS,
            fontSize: 13,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <thead>
            <tr
              style={{
                color: C.mute,
                textAlign: 'right',
                fontSize: 10.5,
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
              }}
            >
              <th style={{ textAlign: 'left', padding: '5px 6px' }}>Club</th>
              <th style={{ padding: '5px 6px' }}>W–L</th>
              <th style={{ padding: '5px 6px' }}>Pct</th>
              <th style={{ padding: '5px 6px' }}>{useWc ? 'WC' : 'GB'}</th>
              <th style={{ padding: '5px 6px' }}>RD</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr
                key={r.id}
                style={{
                  textAlign: 'right',
                  background: r.isMe ? C.orangeTint : 'transparent',
                  fontWeight: r.isMe ? 800 : 600,
                  borderTop: `1px solid ${C.line}`,
                }}
              >
                <td style={{ textAlign: 'left', padding: '7px 6px', color: r.isMe ? C.orangeText : C.ink, fontWeight: 800 }}>
                  {r.abbr}
                </td>
                <td style={{ padding: '7px 6px', color: C.ink }}>{r.w}–{r.l}</td>
                <td style={{ padding: '7px 6px', color: C.body }}>{f3(r.pct)}</td>
                <td style={{ padding: '7px 6px', color: C.mute }}>{useWc ? r.wcgb : r.gb}</td>
                <td style={{ padding: '7px 6px', fontWeight: 800, color: r.diff >= 0 ? C.goodText : C.badText }}>
                  {r.diff > 0 ? '+' : ''}{r.diff}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function SeasonSection({
  team,
  profile: p,
  isPro,
  nextGame = null,
}: {
  team: Team
  profile: TeamProfile
  isPro: boolean
  nextGame?: MLBNextGame | null
}) {
  const s = p.row.st
  const story = p.story
  const rem = story?.remaining
  const luck = p.pythag?.luck ?? null

  const totalScheduled = Math.max(s.gp + (rem?.games ?? 0), 162)
  const progressPct = Math.min(100, Math.round((s.gp / totalScheduled) * 100))

  const myDivRow = p.division.find(d => d.isMe) ?? null
  const divPos = myDivRow ? p.division.findIndex(d => d.isMe) + 1 : null
  const homeSplit = p.splitBars.find(b => b.label === 'Home')
  const roadSplit = p.splitBars.find(b => b.label === 'Road')
  const lastTen = p.splitBars.find(b => b.label === 'Last 10')

  const rsPerG = (s.rs / Math.max(s.gp, 1)).toFixed(2)
  const raPerG = (s.ra / Math.max(s.gp, 1)).toFixed(2)
  const diffStr = `${s.diff > 0 ? '+' : ''}${s.diff}`

  // Next game is ALWAYS the next game on the club's calendar.
  const nextCal = story?.nextCalendarGame ?? null
  const nextOppTeam = nextCal ? MLB_TEAMS.find(t => t.id === nextCal.oppId) ?? null : null
  const nextSlug =
    nextGame && (!nextCal || nextGame.gamePk === nextCal.gamePk)
      ? nextGame.slug
      : nextCal?.slug ?? nextGame?.slug ?? null
  const finaleGame =
    !nextCal && story && story.calendar.length > 0
      ? story.calendar[story.calendar.length - 1]
      : null

  return (
    <section id="season" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 18, minWidth: 0, maxWidth: '100%', boxSizing: 'border-box', fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <style>{`
        .tp-season-kpis {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }
        @media (max-width: 720px) {
          .tp-season-kpis {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Condensed Story Summary + Inline Next-on-Calendar Bar + 4-KPI Row */}
      <Card style={{ padding: '18px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '6px 14px' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
              Season story
            </div>
            <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink }}>
              The {team.short} at {s.w}–{s.l}
            </h2>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, fontWeight: 700, color: C.mute }}>
              <span>{s.gp} of {totalScheduled} played ({progressPct}%)</span>
              <div style={{ width: 88, height: 7, borderRadius: 999, background: C.sand, overflow: 'hidden' }}>
                <div style={{ width: `${progressPct}%`, height: '100%', background: C.orange, borderRadius: 999 }} />
              </div>
            </div>
            <TeamXExportCard
              buttonLabel="Export card"
              payload={{
                kind: 'season',
                teamId: team.id,
                teamName: team.name,
                teamShort: team.short,
                abbrev: team.abbrev,
                season: p.season,
                w: s.w,
                l: s.l,
                pct: s.pct,
                games: s.gp,
                diff: s.diff,
                rsPerG,
                raPerG,
                divText: divPos != null ? `${ordinal(divPos)} ${team.league} ${team.division}` : `${team.league} ${team.division}`,
                pythagDelta: luck,
                homeRec: homeSplit ? `${homeSplit.w}–${homeSplit.l}` : null,
                roadRec: roadSplit ? `${roadSplit.w}–${roadSplit.l}` : null,
                lastTen: lastTen ? `${lastTen.w}–${lastTen.l}` : null,
                streak: myDivRow?.streak ?? null,
                bestTen: story?.bestStretch?.record ?? null,
                worstTen: story?.worstStretch?.record ?? null,
                longestWin: story?.longestWin ?? null,
                longestLoss: story?.longestLoss ?? null,
                timeline: (story?.timeline ?? []).map(t => ({ n: t.n, date: t.date, over500: t.over500 })),
                monthly: (story?.monthly ?? []).map(m => ({ label: m.label, w: m.w, l: m.l, diff: m.diff })),
              }}
            />
          </div>
        </div>

        <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: C.body, maxWidth: 880 }}>
          <b style={{ color: C.ink }}>{team.name}</b> sit{' '}
          {divPos != null ? (
            <>
              <b style={{ color: C.ink }}>{ordinal(divPos)} in the {team.league} {team.division}</b>
              {myDivRow && myDivRow.gb !== '-' && myDivRow.gb !== '0' ? ` (${myDivRow.gb} GB)` : ''}
            </>
          ) : (
            <b style={{ color: C.ink }}>{s.w}–{s.l}</b>
          )}
          , scoring <b style={{ color: C.ink }}>{rsPerG}</b> and allowing <b style={{ color: C.ink }}>{raPerG}</b> runs/game ({diffStr} RD).
          {homeSplit && roadSplit ? (
            <> Home {homeSplit.w}–{homeSplit.l}, road {roadSplit.w}–{roadSplit.l}.</>
          ) : null}
          {story ? (
            <> Longest streaks: <b style={{ color: C.goodText }}>W{story.longestWin}</b> / <b style={{ color: C.badText }}>L{story.longestLoss}</b>.</>
          ) : null}
        </p>

        {/* Inline Next-on-Calendar Callout Strip */}
        <div
          style={{
            marginTop: 14,
            padding: '10px 14px',
            borderRadius: 9,
            background: C.orangeTint,
            border: `1px solid ${C.orangeBorder}`,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px 14px',
          }}
        >
          {nextCal ? (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 9 }}>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    padding: '2px 7px',
                    borderRadius: 4,
                    background: C.orange,
                    color: '#FFFFFF',
                  }}
                >
                  {nextCal.status === 'live' ? 'Live' : 'Next on calendar'}
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={teamLogoUrl(nextCal.oppId)}
                  alt=""
                  width={20}
                  height={20}
                  style={{ width: 20, height: 20, objectFit: 'contain', display: 'block' }}
                />
                <span style={{ fontSize: 14, fontWeight: 800, color: C.ink }}>
                  {nextCal.isHome ? 'vs' : '@'} {nextCal.oppName}
                </span>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: C.body }}>
                  {formatDateTimeET(nextCal.date, nextCal.gameTimeUtc)}
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                {nextSlug ? (
                  <Link
                    href={`/mlb/${nextSlug}`}
                    style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}
                  >
                    Game preview →
                  </Link>
                ) : nextOppTeam ? (
                  <Link
                    href={`/mlb/teams/${nextOppTeam.slug}`}
                    style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}
                  >
                    Scout {nextOppTeam.short} →
                  </Link>
                ) : null}
                <RulesActionButton label="Set up rules" />
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: C.body }}>
                <b style={{ color: C.ink }}>Regular season complete</b>
                {finaleGame ? ` · Finale ${finaleGame.isHome ? 'vs' : '@'} ${finaleGame.oppName} (${finaleGame.rs}–${finaleGame.ra} ${finaleGame.win ? 'W' : 'L'})` : ''}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {finaleGame && (
                  <Link
                    href={`/mlb/${finaleGame.slug}/postgame`}
                    style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}
                  >
                    Open finale postgame →
                  </Link>
                )}
                <RulesActionButton label="Set up rules" />
              </div>
            </>
          )}
        </div>

        {/* Inline 4-KPI Strip */}
        <div className="tp-season-kpis" style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Win %</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>{f3(s.pct)}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>{s.w}–{s.l}</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Run diff</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: s.diff >= 0 ? C.goodText : C.badText, marginTop: 2 }}>{diffStr}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>{rsPerG} RS · {raPerG} RA</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>vs run-diff pace</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: luck == null ? C.ink : luck >= 0 ? C.goodText : C.badText, marginTop: 2 }}>
              {luck == null ? '—' : `${luck > 0 ? '+' : ''}${luck.toFixed(1)} W`}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>Pythagorean delta</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Last 10</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: lastTen ? (lastTen.w >= 6 ? C.goodText : lastTen.w <= 4 ? C.badText : C.ink) : C.ink, marginTop: 2 }}>
              {lastTen ? `${lastTen.w}–${lastTen.l}` : '—'}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
              {myDivRow?.streak ? `Streak: ${myDivRow.streak}` : 'Recent form'}
            </div>
          </div>
        </div>
      </Card>

      {/* Interactive Season Calendar */}
      <div id="season-calendar" style={{ scrollMarginTop: 72 }}>
        <Card
          title="Season calendar"
          note="Click any completed date to open its postgame report · highlighted date is next on the schedule"
        >
          {story && story.calendar.length > 0 ? (
            <SeasonCalendar
              calendar={story.calendar}
              nextGamePk={nextCal?.gamePk ?? null}
              nextGameSlug={nextSlug}
              teamShort={team.short}
            />
          ) : (
            <Empty>Season calendar unavailable right now.</Empty>
          )}
        </Card>
      </div>

      {/* Game-by-Game Season Arc */}
      <Card title="The season, game by game" note={story ? `${story.timeline.length} games played` : undefined}>
        {story ? (
          <SeasonTimelineChart
            points={story.timeline}
            color={team.primary_color}
            bestStretch={story.bestStretch}
            worstStretch={story.worstStretch}
            teamName={team.name}
            teamSlug={team.slug}
          />
        ) : (
          <Empty>Game log unavailable right now.</Empty>
        )}
      </Card>

      {/* Monthly Chapters (Dual-Axes) & Record Splits */}
      <div className="tp-grid-2">
        <Card title="Month by month" note="Win % bars (left) · run diff trend (right)">
          <MonthlyRecordChart months={story?.monthly ?? []} teamName={team.name} teamSlug={team.slug} />
        </Card>
        <Card title="Record splits" note="Home, road, one-run & opponent splits">
          <SplitBars p={p} />
        </Card>
      </div>

      {/* Wild-Card Race & What Is Left */}
      <div className="tp-grid-2">
        <Card title="Wild-card chase" note={`${team.league} best of the rest`}>
          <StandingsTable rows={p.wildCard} title={`${team.league} wild-card standings`} useWc />
          <Foot>Division standings are in the right rail for quick reference across tabs.</Foot>
        </Card>

        <Card title="What is left" note={rem ? `${rem.games} games remaining` : undefined}>
          {rem && rem.games > 0 ? (
            <>
              <div className="tp-tiles-2">
                <Tile label="Home / road" value={`${rem.home} / ${rem.away}`} />
                <Tile label="vs division" value={String(rem.divisional)} sub={`of ${rem.games}`} />
                <Tile label="vs .500+" value={String(rem.vsWinningClubs)} sub={`of ${rem.games}`} />
                <Tile
                  label="Avg opp"
                  value={rem.avgOppPct != null ? f3(rem.avgOppPct) : '—'}
                  sub="avg .500"
                  tone={rem.avgOppPct == null ? null : rem.avgOppPct > 0.5 ? 'bad' : 'good'}
                />
              </div>
              <div
                style={{
                  marginTop: 14,
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                  color: C.mute,
                }}
              >
                Next {rem.upcoming.length} opponents · win % vs .500
              </div>
              <UpcomingStrengthChart upcoming={rem.upcoming} />
            </>
          ) : (
            <Empty>No regular-season games remain on the schedule.</Empty>
          )}
        </Card>
      </div>

      <SeasonPro team={team} profile={p} isPro={isPro} />

      <Foot>
        The Pythagorean comparison measures how the club&apos;s win-loss record lines up with runs scored and allowed — a description of what has happened so far.
      </Foot>
    </section>
  )
}
