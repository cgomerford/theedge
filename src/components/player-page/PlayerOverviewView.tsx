// Shared player overview body for Pitching Lab & Batting Lab free Overview tabs.
// Styled 1:1 with /mlb/teams/[slug] and /milb/teams/[slug]: elevated white 12px cards,
// cream table headers, orange-left-accented Latest Game callout, circular-dot MLB percentile bars,
// live SpinBall pitch icons, and a sticky 370px right rail with the My x9Lab conversion card.

import { labPath } from '@/lib/player-slug'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Headshot, TeamMark } from '@/components/home/Logo'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import PendingBlock from '@/components/data/PendingBlock'
import ThroughDate, { formatThrough } from '@/components/data/ThroughDate'
import { PlayerRailConversionCard } from '@/components/team/TeamSaasIslands'
import { findTeamByName } from '@/lib/teams'
import { MIN_SAMPLE } from '@/lib/min-sample'
import { LEVELS } from '@/lib/levels'
import MilbVsPitchType from '@/components/player-page/MilbVsPitchType'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import type { PlayerPageData } from '@/lib/player-page'
import type { PlayerOverview, GameLine } from '@/lib/player-overview'
import SimilarSnippet from '@/components/similar-pitchers/SimilarSnippet'
import CareerTableClient, { type CareerLine } from './CareerTableClient'

const FONT = 'var(--font-redhat), system-ui, sans-serif'
const CREAM = '#FAF8F3'
const SURFACE = '#FFFFFF'
const SAND = '#F3EFE6'
const LINE = '#E7E2D8'
const INK = '#231F1B'
const BODY = '#5B5347'
const MUTE = '#7B7266'
const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'
const ORANGE_TINT = '#FFF2EC'
const COOL_BLUE = '#3F7CC4'
const MID_STONE = '#B5AC9D'

const num: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' }
const barTone = (pct: number) => (pct >= 67 ? ORANGE : pct >= 34 ? MID_STONE : COOL_BLUE)
const Star = () => <span title="Small sample size" style={{ color: ORANGE, fontWeight: 800 }}>*</span>
const Note = ({ text }: { text: string }) => <div style={{ fontSize: 12, color: MUTE, marginTop: 8 }}>* Small sample size: {text}. Read with caution.</div>

/** Shown instead of "Pending" below MLB, where the data does not exist at all (an honest empty state, nothing estimated). */
export function NotTracked({ what, level }: { what: string; level: string }) {
  return <div style={{ padding: '12px 0', fontSize: 13.5, color: MUTE }}>{what} is not tracked at {level}, so there is nothing to show. Nothing is estimated in its place.</div>
}

/** Level switcher: one link per level the player has real games at, each with its latest season. Server-rendered (?level=), so a view can be shared. */
export function LevelSwitcher({ o, basePath }: { o: PlayerOverview; basePath: string }) {
  if (o.levels.length < 2) return null
  return (
    <nav aria-label="Level" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 8px', marginBottom: 18, fontSize: 13.5, fontFamily: FONT }}>
      <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: MUTE, marginRight: 4 }}>Level</span>
      {o.levels.map(l => {
        const on = l.key === o.level.key
        return (
          <Link
            key={l.key}
            href={l.key === 'mlb' ? basePath : `${basePath}?level=${l.key}`}
            scroll={false}
            aria-current={on ? 'page' : undefined}
            style={{
              padding: '5px 12px',
              borderRadius: 6,
              border: `1px solid ${on ? ORANGE : LINE}`,
              background: on ? ORANGE_TINT : SURFACE,
              color: on ? ORANGE_TEXT : INK,
              fontWeight: 800,
              textDecoration: 'none',
              ...num,
            }}
          >
            {l.label} <span style={{ fontWeight: 600, opacity: 0.78 }}>{l.season}</span>
          </Link>
        )
      })}
    </nav>
  )
}

export function Section({ title, sub, children, flush = false }: { title: string; sub?: ReactNode; children: ReactNode; flush?: boolean }) {
  return (
    <section
      style={{
        background: SURFACE,
        border: `1px solid ${LINE}`,
        borderRadius: 12,
        boxShadow: '0 8px 26px rgba(92, 68, 42, 0.045)',
        overflow: 'hidden',
        minWidth: 0,
      }}
    >
      <div
        style={{
          padding: '14px 18px',
          background: CREAM,
          borderBottom: `1px solid ${LINE}`,
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, letterSpacing: '-0.01em', color: INK }}>{title}</h2>
          {sub ? <div style={{ fontSize: 12, color: MUTE, marginTop: 2 }}>{sub}</div> : null}
        </div>
      </div>
      <div style={{ padding: flush ? '0' : '16px 18px' }}>{children}</div>
    </section>
  )
}

const S = (g: GameLine, k: string) => (g.stat[k] == null ? '' : String(g.stat[k]))
const rate = (v: unknown) => (v == null || v === '' ? '' : String(v))
const dateShort = (d: string) => formatThrough(d)?.replace(/ \d{4}$/, '') ?? d

function gameText(g: GameLine, pitcher: boolean) {
  return pitcher
    ? `${S(g, 'inningsPitched')} IP, ${S(g, 'hits')} H, ${S(g, 'earnedRuns')} ER, ${S(g, 'strikeOuts')} K, ${S(g, 'baseOnBalls')} BB${g.stat.numberOfPitches ? `, ${S(g, 'numberOfPitches')} pitches` : ''}`
    : `${S(g, 'hits')}-for-${S(g, 'atBats')}${Number(g.stat.homeRuns) ? `, ${S(g, 'homeRuns')} HR` : ''}${Number(g.stat.rbi) ? `, ${S(g, 'rbi')} RBI` : ''}${Number(g.stat.baseOnBalls) ? `, ${S(g, 'baseOnBalls')} BB` : ''}${Number(g.stat.strikeOuts) ? `, ${S(g, 'strikeOuts')} K` : ''}`
}

export function PlayerHeader({ data, follow }: { data: PlayerPageData; follow: ReactNode }) {
  const { identity: p } = data
  const bt = `${p.batSide ?? '-'}/${p.pitchHand ?? '-'}`
  return (
    <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px 18px', padding: '8px 0 14px' }}>
      <Headshot id={p.id} name={p.fullName} size={84} />
      <div style={{ flex: '1 1 280px', minWidth: 0 }}>
        <h1 style={{ margin: 0, fontSize: 'clamp(30px, 5vw, 48px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.05 }}>{p.fullName}</h1>
        <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', fontSize: 14, color: BODY, ...num }}>
          {p.currentTeam ? <Link href={`/mlb/teams/${findTeamByName(p.currentTeam.name)?.slug ?? ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'inherit', fontWeight: 800, textDecoration: 'none' }}><TeamMark id={p.currentTeam.id} abbr={p.currentTeam.abbr} size={22} /></Link> : null}
          {!p.currentTeam && p.currentClub ? <span style={{ fontWeight: 800 }}>{p.currentClub.name}{p.currentClub.levelLabel ? <span style={{ marginLeft: 8, padding: '1px 8px', border: `1px solid ${ORANGE}`, color: ORANGE_TEXT, fontSize: 12, borderRadius: 6 }}>{p.currentClub.levelLabel}</span> : null}</span> : null}
          <span>{p.primaryPosition.abbreviation}</span>
          <span>B/T {bt}</span>
          <span>Age {p.currentAge}</span>
        </div>
      </div>
      <div>{follow}</div>
    </header>
  )
}

function Table({ head, rows, firstPinned = true, leftSecond = false }: { head: string[]; rows: ReactNode[][]; firstPinned?: boolean; leftSecond?: boolean }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, ...num }}>
        <thead>
          <tr style={{ color: MUTE, fontSize: 11.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', textAlign: 'right' }}>
            {head.map((h, i) => (
              <th
                key={h}
                style={{
                  padding: '10px 10px',
                  paddingLeft: i === 0 ? 18 : 10,
                  paddingRight: i === head.length - 1 ? 18 : 10,
                  textAlign: i === 0 || (leftSecond && i === 1) ? 'left' : 'right',
                  whiteSpace: 'nowrap',
                  ...(i === 0 && firstPinned ? { position: 'sticky', left: 0, background: SURFACE } : {}),
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} style={{ borderTop: `1px solid ${LINE}` }}>
              {r.map((c, i) => (
                <td
                  key={i}
                  style={{
                    padding: '10px 10px',
                    paddingLeft: i === 0 ? 18 : 10,
                    paddingRight: i === r.length - 1 ? 18 : 10,
                    textAlign: i === 0 || (leftSecond && i === 1) ? 'left' : 'right',
                    whiteSpace: 'nowrap',
                    color: i === 0 ? INK : BODY,
                    ...(i === 0 && firstPinned ? { position: 'sticky', left: 0, background: SURFACE, fontWeight: 700 } : {}),
                  }}
                >
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function LatestGame({ o }: { o: PlayerOverview }) {
  const g = o.latest
  if (!g) return null
  return (
    <section
      aria-label="Latest game"
      style={{
        background: SURFACE,
        border: `1px solid ${LINE}`,
        borderLeft: `4px solid ${ORANGE}`,
        borderRadius: 12,
        padding: '16px 20px',
        marginBottom: 22,
        boxShadow: '0 6px 20px rgba(92, 68, 42, 0.04)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px 18px',
        ...num,
      }}
    >
      <div>
        <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ORANGE_TEXT, marginBottom: 4 }}>
          Latest game{g.stage ? ` · ${g.stage}` : ''}
        </div>
        <div style={{ fontSize: 15.5, fontWeight: 600, color: INK }}>
          <b style={{ fontWeight: 800 }}>{formatThrough(g.date)}</b> {g.home ? 'vs' : 'at'} {g.opp} — {gameText(g, o.isPitcher)}
        </div>
      </div>
      {g.slug || (!o.isMlb && g.gamePk) ? (
        <Link
          href={g.slug ? `/mlb/${g.slug}` : `/mlb/milb/${g.gamePk}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '7px 12px',
            borderRadius: 6,
            background: ORANGE_TINT,
            color: ORANGE_TEXT,
            fontSize: 13,
            fontWeight: 800,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          Open game →
        </Link>
      ) : null}
    </section>
  )
}

export function LastFive({ o }: { o: PlayerOverview }) {
  if (!o.recent.length) return <div style={{ padding: 18 }}><PendingBlock label="Game log" /></div>
  const head = o.isPitcher ? ['Date', 'Opp', 'IP', 'H', 'ER', 'K', 'BB', 'Pitches'] : ['Date', 'Opp', 'AB', 'H', 'HR', 'RBI', 'BB', 'K']
  const rows = o.recent.map(g => [
    dateShort(g.date), `${g.home ? 'vs' : 'at'} ${g.opp}${g.stage ? ` (${g.stage})` : ''}`,
    ...(o.isPitcher ? [S(g, 'inningsPitched'), S(g, 'hits'), S(g, 'earnedRuns'), S(g, 'strikeOuts'), S(g, 'baseOnBalls'), S(g, 'numberOfPitches')] : [S(g, 'atBats'), S(g, 'hits'), S(g, 'homeRuns'), S(g, 'rbi'), S(g, 'baseOnBalls'), S(g, 'strikeOuts')]),
  ])
  return <Table head={head} rows={rows} leftSecond />
}

function seasonItems(o: PlayerOverview) {
  const l = o.line
  return o.isPitcher
    ? [['ERA', rate(l?.era)], ['WHIP', rate(l?.whip)], ['K/9', rate(l?.strikeoutsPer9Inn)], ['IP', rate(l?.inningsPitched)]]
    : [['AVG', rate(l?.avg)], ['OBP', rate(l?.obp)], ['SLG', rate(l?.slg)], ['OPS', rate(l?.ops)]]
}

export function SeasonReadout({ o }: { o: PlayerOverview }) {
  const small = o.lineN < MIN_SAMPLE.batterPercentilePA
  if (!o.line) return <PendingBlock label="Season line" />
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {seasonItems(o).map(([k, v]) => (
          <div key={k} style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE }}>{k}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: INK, marginTop: 2, ...num }}>{v}{small ? <Star /> : null}</div>
            <div style={{ fontSize: 11.5, color: MUTE, ...num }}>n {o.lineN.toLocaleString('en-US')} {o.isPitcher ? 'BF' : 'PA'}</div>
          </div>
        ))}
      </div>
      {o.advanced.length ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 12px', marginTop: 14, paddingTop: 14, borderTop: `1px solid ${LINE}` }}>
          {o.advanced.map(a => (
            <div key={a.label} title={a.hint}>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: MUTE }}>{a.label}</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: INK, marginTop: 2, ...num }}>{a.value}{small ? <Star /> : null}</div>
            </div>
          ))}
        </div>
      ) : null}
      {small ? <Note text={`under ${MIN_SAMPLE.batterPercentilePA} ${o.isPitcher ? 'batters faced' : 'plate appearances'}`} /> : null}
    </>
  )
}

export function CareerTable({ o, data }: { o: PlayerOverview; data: PlayerPageData }) {
  const lvlOrder = (k?: string) => LEVELS.findIndex(l => l.key === (k ?? 'mlb'))
  const lvlLabel = (k?: string) => LEVELS.find(l => l.key === (k ?? 'mlb'))?.label ?? ''
  const careerRows = [...(o.isPitcher ? data.yearByYearPitching : data.yearByYearHitting), ...(o.isPitcher ? data.minorsPitching : data.minorsHitting)]
    .filter(r => Number(r.stat.gamesPlayed ?? 0) > 0 || r.level == null)
    .sort((a, b) => Number(b.season) - Number(a.season) || lvlOrder(a.level) - lvlOrder(b.level))
  const head = o.isPitcher ? ['Season', 'Level · Team', 'G', 'W', 'L', 'ERA', 'IP', 'K', 'BB', 'WHIP'] : ['Season', 'Level · Team', 'G', 'AVG', 'OBP', 'SLG', 'OPS', 'HR', 'RBI']
  const cellsOf = (r: (typeof careerRows)[number]) => (o.isPitcher
    ? [r.stat.gamesPlayed, r.stat.wins, r.stat.losses, r.stat.era, r.stat.inningsPitched, r.stat.strikeOuts, r.stat.baseOnBalls, r.stat.whip]
    : [r.stat.gamesPlayed, r.stat.avg, r.stat.obp, r.stat.slg, r.stat.ops, r.stat.homeRuns, r.stat.rbi]).map(v => (v == null ? '' : String(v)))
  const groups = new Map<string, typeof careerRows>()
  for (const r of careerRows) { const g = `${r.season}-${r.level ?? 'mlb'}`; groups.set(g, [...(groups.get(g) ?? []), r]) }
  const lines: CareerLine[] = [...groups.entries()].map(([g, rs]) => {
    const clubs = rs.filter(r => r.team != null)
    const total = rs.find(r => r.team == null)
    const club = (r: (typeof rs)[number], i: number): CareerLine => ({ key: `${g}-${i}`, season: String(r.season), level: lvlLabel(r.level), teams: [{ id: r.teamId ?? null, name: r.team ?? '' }], cells: cellsOf(r), kids: [] })
    if (total && clubs.length > 1) return { key: g, season: String(total.season), level: lvlLabel(total.level), teams: clubs.map(c => ({ id: c.teamId ?? null, name: c.team ?? '' })), cells: cellsOf(total), kids: clubs.map(club) }
    return club(clubs[0] ?? rs[0], 0)
  })
  return lines.length === 0 ? <div style={{ fontSize: 14, color: MUTE }}>No prior seasons</div> : <CareerTableClient head={head} lines={lines} />
}

export function Arsenal({ o, playerId }: { o: PlayerOverview; playerId: number }) {
  if (!o.isMlb && !o.isPitcher) {
    if (o.level.key === 'aaa' || o.level.key === 'a') return <div style={{ padding: '16px 18px' }}><MilbVsPitchType playerId={playerId} level={o.level.key === 'aaa' ? 'aaa' : 'fsl'} season={o.season} levelName={o.level.name} /></div>
    return <div style={{ padding: '16px 18px' }}><NotTracked what="Results against each pitch type" level={o.level.name} /></div>
  }
  if (!o.isMlb && o.isPitcher && !o.mix.length) return <div style={{ padding: '16px 18px' }}><NotTracked what="Pitch-by-pitch arsenal data" level={o.level.name} /></div>
  const through = o.latest?.date ?? null
  if (o.isPitcher) {
    if (!o.mix.length) return <div style={{ padding: 18 }}><PendingBlock label="Arsenal" /></div>
    return (
      <>
        <div style={{ padding: '14px 18px 4px' }}>
          <div style={{ display: 'flex', height: 9, borderRadius: 5, overflow: 'hidden', background: SAND }} aria-hidden>
            {o.mix.filter(m => m.usagePct != null).map(m => <span key={m.code} style={{ width: `${m.usagePct}%`, background: pitchColor(m.code) }} />)}
          </div>
        </div>
        <SpinBallStyles />
        <Table head={['Pitch', 'Usage', 'Velo', 'Whiff%', 'n pitches']} rows={o.mix.map(m => [
          <span key={m.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><SpinBall code={m.code} spin={o.spin[m.code]} size={22} /><span>{pitchLabel(m.code)}{m.pitches < MIN_SAMPLE.arsenalPitchesPerType ? <Star /> : null}</span></span>,
          m.usagePct == null ? '' : <b key="u" style={{ color: INK }}>{m.usagePct.toFixed(1)}%</b>,
          m.velo == null ? '' : `${m.velo.toFixed(1)} mph`,
          m.whiffPct == null ? '' : <span key="w">{m.whiffPct.toFixed(1)}%{m.swings < MIN_SAMPLE.whiffSwings ? <Star /> : null} <span style={{ fontSize: 12, color: MUTE }}>n {m.swings} swings</span></span>,
          m.pitches.toLocaleString('en-US'),
        ])} />
        <div style={{ padding: '10px 18px 14px', borderTop: `1px solid ${LINE}`, background: CREAM }}>
          <ThroughDate date={through} />
          {o.mix.some(m => m.pitches < MIN_SAMPLE.arsenalPitchesPerType || m.swings < MIN_SAMPLE.whiffSwings) ? <Note text={`under ${MIN_SAMPLE.arsenalPitchesPerType} pitches of a type or ${MIN_SAMPLE.whiffSwings} swings`} /> : null}
        </div>
      </>
    )
  }
  if (!o.vsPitch.length) return <div style={{ padding: 18 }}><PendingBlock label="vs pitch type" /></div>
  return (
    <>
      <SpinBallStyles />
      <Table head={['Pitch', 'Whiff%', 'xwOBA', 'n PA']} rows={o.vsPitch.map(r => [
        <span key={r.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><SpinBall code={r.code} spin={o.vsPitchSpin[r.code]} size={22} /><span>{pitchLabel(r.code)}{r.pa < MIN_SAMPLE.vsPitchTypeSeen ? <Star /> : null}</span></span>,
        r.whiffPct == null ? '' : `${r.whiffPct.toFixed(1)}%`,
        r.xwoba == null ? '' : <b key="x" style={{ color: INK }}>{r.xwoba.toFixed(3).replace(/^0/, '')}</b>,
        r.pa.toLocaleString('en-US'),
      ])} />
      <div style={{ padding: '10px 18px 14px', borderTop: `1px solid ${LINE}`, background: CREAM }}>
        <ThroughDate date={o.vsPitchThrough} />
        <div style={{ fontSize: 12, color: MUTE, marginTop: 4 }}>Each spinning ball shows the typical MLB spin axis and movement for that pitch.</div>
        <Note text={`under ${MIN_SAMPLE.vsPitchTypeSeen} plate appearances against that pitch`} />
      </div>
    </>
  )
}

/** Labels only, no values: the preview a viewer sees when the zones are locked. */
export function ZonesShell() {
  const labels = ['Up and in', 'Up', 'Up and away', 'Middle in', 'Middle', 'Middle away', 'Down and in', 'Down', 'Down and away']
  return (
    <div style={{ maxWidth: 420 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
        {labels.map(l => <div key={l} style={{ border: `1px dashed ${LINE}`, minHeight: 54, padding: 6, fontSize: 12, color: MUTE }}>{l}</div>)}
      </div>
    </div>
  )
}

/** Circular-dot percentile rows matching /mlb/teams/[slug]. */
function PercentileBars({ rows, small }: { rows: { key: string; label: string; percentile: number; value: string }[]; small?: boolean }) {
  return (
    <div style={{ display: 'grid', gap: 11 }}>
      {rows.map(s => {
        const pct = Math.max(8, Math.min(100, Math.round(s.percentile)))
        const tone = barTone(s.percentile)
        return (
          <div key={s.key} className="pl-pct-row" style={num}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: BODY, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {s.label}
            </span>
            <div className="pl-pct-track">
              <div className="pl-pct-fill" style={{ width: `${pct}%`, background: tone }}>
                <span className="pl-pct-dot" style={{ background: tone }}>
                  {Math.round(s.percentile)}
                </span>
              </div>
            </div>
            <span style={{ fontSize: 12.5, fontWeight: 800, color: INK, textAlign: 'right', whiteSpace: 'nowrap' }}>
              {s.value}{small ? <Star /> : null}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export function Percentiles({ o }: { o: PlayerOverview }) {
  if (!o.isMlb) {
    const r = o.milbRanks
    if (!r || !r.ranks.length) return <div style={{ fontSize: 13.5, color: MUTE }}>Ranks at {o.level.name} need at least {o.isPitcher ? MIN_SAMPLE.pitcherPercentileBF : MIN_SAMPLE.batterPercentilePA} {o.isPitcher ? 'batters faced' : 'plate appearances'}, and are rebuilt every night from every {o.level.name} player&apos;s season.</div>
    return (
      <>
        <PercentileBars rows={r.ranks.map(s => ({ key: s.key, label: s.label, percentile: s.percentile, value: s.value }))} />
        <div style={{ fontSize: 12, color: MUTE, marginTop: 12 }}>Orange = top third · Blue = bottom third. n {r.n.toLocaleString('en-US')} {o.isPitcher ? 'BF' : 'PA'} among {r.poolSize.toLocaleString('en-US')} {o.level.name} {o.isPitcher ? 'pitchers' : 'hitters'}.</div>
      </>
    )
  }
  if (!o.isPitcher) {
    if (!o.batterPercentiles.length) return <PendingBlock label="Percentile ranks (outside the league's top 500 in these stats)" />
    const smallB = o.lineN < MIN_SAMPLE.batterPercentilePA
    return (
      <>
        <PercentileBars
          rows={o.batterPercentiles.map(s => ({ key: s.key, label: s.label, percentile: Number(s.percentile), value: s.value }))}
          small={smallB}
        />
        <div style={{ fontSize: 12, color: MUTE, marginTop: 12 }}>Orange = top third · Blue = bottom third. n {o.lineN.toLocaleString('en-US')} PA among MLB&apos;s top 500.</div>
        {smallB ? <Note text={`under ${MIN_SAMPLE.batterPercentilePA} plate appearances`} /> : null}
      </>
    )
  }
  const p = o.percentiles
  if (!p || !p.qualified) return <PendingBlock label="Percentile ranks" />
  const small = o.lineN < MIN_SAMPLE.pitcherPercentileBF
  return (
    <>
      <PercentileBars
        rows={p.stats.filter(s => s.percentile != null).map(s => ({ key: s.key, label: s.label, percentile: s.percentile as number, value: s.value }))}
        small={small}
      />
      <div style={{ fontSize: 12, color: MUTE, marginTop: 12 }}>Orange = top third · Blue = bottom third. n {o.lineN.toLocaleString('en-US')} BF among MLB pitchers.</div>
      {small ? <Note text={`under ${MIN_SAMPLE.pitcherPercentileBF} batters faced`} /> : null}
    </>
  )
}

export function WhatChanged({ o }: { o: PlayerOverview }) {
  const l = o.last30, s = o.line
  const need = o.isPitcher ? MIN_SAMPLE.whatChangedBF : MIN_SAMPLE.whatChangedPA
  if (!l || !s) return <div style={{ fontSize: 13.5, color: MUTE }}>Needs at least {need} {o.isPitcher ? 'batters faced' : 'plate appearances'} in the last 30 days to compare.</div>
  const cols: [string, string][] = o.isPitcher ? [['ERA', 'era'], ['WHIP', 'whip'], ['K/9', 'strikeoutsPer9Inn']] : [['AVG', 'avg'], ['OPS', 'ops'], ['HR', 'homeRuns']]
  return (
    <Table head={['Stat', 'Last 30 days', 'Season']} rows={cols.map(([lab, k]) => [lab, <span key="a">{rate(l.stat[k])} <span style={{ fontSize: 12, color: MUTE }}>n {l.n}</span></span>, <span key="b">{rate(s[k])} <span style={{ fontSize: 12, color: MUTE }}>n {o.lineN}</span></span>])} firstPinned={false} />
  )
}

export function Splits({ o }: { o: PlayerOverview }) {
  if (!o.splits.length) return <div style={{ padding: 18 }}><PendingBlock label="Splits" /></div>
  const cols: [string, string][] = o.isPitcher ? [['ERA', 'era'], ['OPS against', 'ops']] : [['AVG', 'avg'], ['OPS', 'ops'], ['HR', 'homeRuns']]
  return (
    <>
      <Table head={['Split', ...cols.map(c => c[0]), o.isPitcher ? 'n BF' : 'n PA']} rows={o.splits.map(r => [
        r.label, ...cols.map(([, k]) => <span key={k}>{rate(r.stat[k])}{r.n < MIN_SAMPLE.splitPA ? <Star /> : null}</span>), r.n.toLocaleString('en-US'),
      ])} firstPinned={false} />
      {o.splits.some(r => r.n < MIN_SAMPLE.splitPA) ? <div style={{ padding: '6px 18px 12px' }}><Note text={`under ${MIN_SAMPLE.splitPA} ${o.isPitcher ? 'batters faced' : 'plate appearances'}`} /></div> : null}
    </>
  )
}

/** A clear pointer between labs for two-way players (no separate player profile route). */
export function GoDeeper({ data, current }: { data: PlayerPageData; current?: 'player' | 'batting' | 'pitching' }) {
  const id = data.identity.id
  const nm = data.identity.fullName
  const bat = { href: labPath('batting', id, nm), label: 'Batting Lab', note: 'swing, contact, zones, pitch types, head-to-head' }
  const pit = { href: labPath('pitching', id, nm), label: 'Pitching Lab', note: 'arsenal, location, shape, sequencing, head-to-head' }
  const links = data.identity.isPitcher ? [pit] : [bat]
  if (data.identity.primaryPosition.abbreviation === 'TWP' || (data.yearByYearHitting.length > 0 && data.yearByYearPitching.length > 0)) {
    if (!links.includes(bat)) links.push(bat)
    if (!links.includes(pit)) links.push(pit)
  }
  const filtered = current === 'batting' ? links.filter(l => l !== bat) : current === 'pitching' ? links.filter(l => l !== pit) : links
  if (filtered.length === 0) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 18px', padding: '10px 0', borderTop: `1px solid ${LINE}`, borderBottom: `1px solid ${LINE}`, fontSize: 14 }}>
      <b>More on this player:</b>
      {filtered.map(l => (
        <span key={l.href}><Link href={l.href} style={{ color: ORANGE_TEXT, fontWeight: 800, textDecoration: 'none' }}>{l.label} →</Link> <span style={{ color: MUTE }}>{l.note}</span></span>
      ))}
    </div>
  )
}

/** Main 2-column asymmetric lab overview body matching /mlb/teams/[slug]. */
export function OverviewBody({ o, data }: { o: PlayerOverview; data: PlayerPageData; showShape?: boolean }) {
  const lv = o.isMlb ? '' : ` at ${o.level.name}`
  return (
    <>
      <style>{`
        .pl-layout {
          display: grid;
          grid-template-columns: 1fr;
          gap: 22px;
          align-items: start;
          font-family: ${FONT};
        }
        .pl-main { display: grid; gap: 22px; min-width: 0; }
        .pl-rail { display: grid; gap: 18px; min-width: 0; }
        .pl-pct-row {
          display: grid;
          grid-template-columns: 78px minmax(0, 1fr) 48px;
          align-items: center;
          gap: 10px;
        }
        .pl-pct-track {
          position: relative;
          height: 17px;
          border-radius: 999px;
          background: ${SAND};
          overflow: visible;
        }
        .pl-pct-fill {
          height: 100%;
          border-radius: 999px;
          position: relative;
          min-width: 22px;
        }
        .pl-pct-dot {
          position: absolute;
          right: -1px;
          top: 50%;
          transform: translateY(-50%);
          width: 21px;
          height: 21px;
          border-radius: 50%;
          border: 2px solid ${SURFACE};
          color: #FFFFFF;
          font-size: 10px;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 1px 4px rgba(35, 31, 27, 0.16);
        }
        @media (min-width: 1120px) {
          .pl-layout { grid-template-columns: minmax(0, 1fr) 370px; gap: 24px; }
          .pl-rail { position: sticky; top: 76px; }
        }
      `}</style>

      <div className="pl-layout">
        <div className="pl-main">
          <Section title={`Last 5 games${lv}`} flush>
            <LastFive o={o} />
          </Section>

          <Section
            title={data.identity.isPitcher ? 'Arsenal & spin' : 'Results vs pitch type'}
            sub={data.identity.isPitcher ? 'Pitch mix, velocity, whiff rate, and sample size' : 'Whiff rate and contact quality against every pitch type'}
            flush
          >
            <Arsenal o={o} playerId={data.identity.id} />
          </Section>

          {data.identity.isPitcher && (
            <Section title="Who he throws like" sub="Closest MLB comps by movement, release, and arsenal">
              <SimilarSnippet playerId={data.identity.id} name={data.identity.fullName ?? 'He'} levelKey={o.level.key} />
            </Section>
          )}

          <Section title="Career" sub={o.isMlb ? 'Every MLB and MiLB season on record' : 'Every level he has played at'}>
            <CareerTable o={o} data={data} />
          </Section>
        </div>

        <aside className="pl-rail" aria-label="Season summary">
          <PlayerRailConversionCard playerName={data.identity.fullName} isPitcher={data.identity.isPitcher} />

          <Section title={`${o.season} season${o.isMlb ? '' : ` · ${o.level.label}`}`}>
            <SeasonReadout o={o} />
          </Section>

          <Section title="MLB percentiles" sub="Orange = top third · Blue = bottom third">
            <Percentiles o={o} />
          </Section>

          <Section title="What changed" sub="Last 30 days against the season" flush={Boolean(o.last30 && o.line)}>
            <WhatChanged o={o} />
          </Section>

          <Section title="Splits" flush>
            <Splits o={o} />
          </Section>
        </aside>
      </div>
    </>
  )
}
