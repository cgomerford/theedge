// The player page body, rendered on the server: latest game, last 5, season line + career, arsenal / vs pitch type, zones (the one gate),
// percentiles, what changed + splits. Plain divider rows and tables; no cards inside cards, no tabs.
import { labPath, playerPath } from '@/lib/player-slug'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Headshot, TeamMark } from '@/components/home/Logo'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import PendingBlock from '@/components/data/PendingBlock'
import ThroughDate, { formatThrough } from '@/components/data/ThroughDate'
import { findTeamByName } from '@/lib/teams'
import { ordinal } from '@/lib/ordinal'
import { MIN_SAMPLE } from '@/lib/min-sample'
import { LEVELS } from '@/lib/levels'
import MilbVsPitchType from '@/components/player-page/MilbVsPitchType'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import type { PlayerPageData } from '@/lib/player-page'
import type { PlayerOverview, GameLine } from '@/lib/player-overview'

const MUTE = '#8a8275', LINE = '#e7e2d8'
const num: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' }
// Percentile colour: 100th = green, 0 = red, middle neutral. The number is always printed too, so colour is never the only cue.
function pctBar(p: number) { return p >= 80 ? '#1D9E75' : p >= 60 ? '#7CC4A8' : p >= 40 ? '#B7AE9C' : p >= 20 ? '#E39A8B' : '#D4533B' }
function pctText(p: number) { return p >= 60 ? '#137A5A' : p < 40 ? '#B8402B' : '#1A1A1A' }
const Star = () => <span title="Small sample size" style={{ color: '#FF5722', fontWeight: 800 }}>*</span>
const Note = ({ text }: { text: string }) => <div style={{ fontSize: 12, color: MUTE, marginTop: 6 }}>* Small sample size: {text}. Read with caution.</div>

/** Shown instead of "Pending" below MLB, where the data does not exist at all (an honest empty state, nothing estimated). */
export function NotTracked({ what, level }: { what: string; level: string }) {
  return <div style={{ padding: '10px 0', fontSize: 13, color: MUTE, borderTop: `1px solid ${LINE}` }}>{what} is not tracked at {level}, so there is nothing to show. Nothing is estimated in its place.</div>
}

/** Level switcher: one link per level the player has real games at, each with its latest season. Server-rendered (?level=), so a view can be shared. */
export function LevelSwitcher({ o, basePath }: { o: PlayerOverview; basePath: string }) {
  if (o.levels.length < 2) return null
  return (
    <nav aria-label="Level" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 8px', padding: '10px 0', borderBottom: `1px solid ${LINE}`, fontSize: 14 }}>
      <b style={{ marginRight: 4 }}>Level:</b>
      {o.levels.map(l => {
        const on = l.key === o.level.key
        return (
          <Link key={l.key} href={l.key === 'mlb' ? basePath : `${basePath}?level=${l.key}`} scroll={false} aria-current={on ? 'page' : undefined}
            style={{ padding: '3px 11px', borderRadius: 999, border: `1px solid ${on ? '#1A1A1A' : LINE}`, background: on ? '#1A1A1A' : '#fff', color: on ? '#FAF8F3' : '#1A1A1A', fontWeight: 700, textDecoration: 'none', ...num }}>
            {l.label} <span style={{ fontWeight: 500, opacity: 0.75 }}>{l.season}</span>
          </Link>
        )
      })}
    </nav>
  )
}

export function Section({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <section style={{ marginTop: 36 }}>
      <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.01em' }}>{title}</h2>
      {sub ? <div style={{ fontSize: 13, color: MUTE, marginTop: 2 }}>{sub}</div> : null}
      <div style={{ marginTop: 10 }}>{children}</div>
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
        <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', fontSize: 14, color: '#5b5347', ...num }}>
          {p.currentTeam ? <Link href={`/mlb/teams/${findTeamByName(p.currentTeam.name)?.slug ?? ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'inherit', fontWeight: 800, textDecoration: 'none' }}><TeamMark id={p.currentTeam.id} abbr={p.currentTeam.abbr} size={22} /></Link> : null}
          {!p.currentTeam && p.currentClub ? <span style={{ fontWeight: 800 }}>{p.currentClub.name}{p.currentClub.levelLabel ? <span style={{ marginLeft: 8, padding: '1px 8px', border: '1px solid #FF5722', color: '#FF5722', fontSize: 12, borderRadius: 999 }}>{p.currentClub.levelLabel}</span> : null}</span> : null}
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
        <thead><tr style={{ color: MUTE, fontSize: 12, textAlign: 'right' }}>
          {head.map((h, i) => <th key={h} style={{ padding: '6px 8px', textAlign: i === 0 || (leftSecond && i === 1) ? 'left' : 'right', whiteSpace: 'nowrap', ...(i === 0 && firstPinned ? { position: 'sticky', left: 0, background: '#FAF8F3' } : {}) }}>{h}</th>)}
        </tr></thead>
        <tbody>{rows.map((r, ri) => (
          <tr key={ri} style={{ borderTop: `1px solid ${LINE}` }}>
            {r.map((c, i) => <td key={i} style={{ padding: '6px 8px', textAlign: i === 0 || (leftSecond && i === 1) ? 'left' : 'right', whiteSpace: 'nowrap', ...(i === 0 && firstPinned ? { position: 'sticky', left: 0, background: '#FAF8F3', fontWeight: 700 } : {}) }}>{c}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}

export function LatestGame({ o }: { o: PlayerOverview }) {
  const g = o.latest
  if (!g) return null
  return (
    <div style={{ padding: '10px 0', borderTop: `1px solid ${LINE}`, borderBottom: `1px solid ${LINE}`, ...num }}>
      <span style={{ fontWeight: 800 }}>Latest game</span>{g.stage ? ` (${g.stage})` : ''}: {formatThrough(g.date)} {g.home ? 'vs' : 'at'} {g.opp}. {gameText(g, o.isPitcher)}.{' '}
      {g.slug || (!o.isMlb && g.gamePk) ? <Link href={g.slug ? `/mlb/${g.slug}` : `/mlb/milb/${g.gamePk}`} style={{ color: '#FF5722', fontWeight: 800 }}>Open the game</Link> : null}
    </div>
  )
}

export function LastFive({ o }: { o: PlayerOverview }) {
  if (!o.recent.length) return <PendingBlock label="Game log" />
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
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 20px' }}>
        {seasonItems(o).map(([k, v]) => (
          <div key={k}>
            <div style={{ fontSize: 12, fontWeight: 800, color: MUTE }}>{k}</div>
            <div style={{ fontSize: 28, fontWeight: 800, ...num }}>{v}{small ? <Star /> : null}</div>
            <div style={{ fontSize: 12, color: MUTE, ...num }}>n {o.lineN.toLocaleString('en-US')} {o.isPitcher ? 'BF' : 'PA'}</div>
          </div>
        ))}
      </div>
      {o.advanced.length ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px 14px', marginTop: 18, paddingTop: 12, borderTop: `1px solid ${LINE}` }}>
          {o.advanced.map(a => (
            <div key={a.label} title={a.hint}>
              <div style={{ fontSize: 12, fontWeight: 800, color: MUTE }}>{a.label}</div>
              <div style={{ fontSize: 20, fontWeight: 800, ...num }}>{a.value}{small ? <Star /> : null}</div>
            </div>
          ))}
        </div>
      ) : null}
      {small ? <Note text={`under ${MIN_SAMPLE.batterPercentilePA} ${o.isPitcher ? 'batters faced' : 'plate appearances'}`} /> : null}
    </>
  )
}

import SimilarSnippet from '@/components/similar-pitchers/SimilarSnippet'
import CareerTableClient, { type CareerLine } from './CareerTableClient'

export function CareerTable({ o, data }: { o: PlayerOverview; data: PlayerPageData }) {
  // MLB seasons plus every minor-league level, newest season first, higher level first within a season.
  const lvlOrder = (k?: string) => LEVELS.findIndex(l => l.key === (k ?? 'mlb'))
  const lvlLabel = (k?: string) => LEVELS.find(l => l.key === (k ?? 'mlb'))?.label ?? ''
  const careerRows = [...(o.isPitcher ? data.yearByYearPitching : data.yearByYearHitting), ...(o.isPitcher ? data.minorsPitching : data.minorsHitting)]
    .filter(r => Number(r.stat.gamesPlayed ?? 0) > 0 || r.level == null)
    .sort((a, b) => Number(b.season) - Number(a.season) || lvlOrder(a.level) - lvlOrder(b.level))
  const head = o.isPitcher ? ['Season', 'Level · Team', 'G', 'W', 'L', 'ERA', 'IP', 'K', 'BB', 'WHIP'] : ['Season', 'Level · Team', 'G', 'AVG', 'OBP', 'SLG', 'OPS', 'HR', 'RBI']
  const cellsOf = (r: (typeof careerRows)[number]) => (o.isPitcher
    ? [r.stat.gamesPlayed, r.stat.wins, r.stat.losses, r.stat.era, r.stat.inningsPitched, r.stat.strikeOuts, r.stat.baseOnBalls, r.stat.whip]
    : [r.stat.gamesPlayed, r.stat.avg, r.stat.obp, r.stat.slg, r.stat.ops, r.stat.homeRuns, r.stat.rbi]).map(v => (v == null ? '' : String(v)))
  // One line per season and level. When he changed clubs the API sends a season-total row with no club (team null) plus a row per club: the total becomes the line and the clubs its children.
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
  // Below MLB only Triple-A and the Florida State League (Single-A) are pitch-tracked. A pitcher's arsenal is read from the stored tables; a hitter's results by pitch type load in the browser.
  if (!o.isMlb && !o.isPitcher) {
    if (o.level.key === 'aaa' || o.level.key === 'a') return <MilbVsPitchType playerId={playerId} level={o.level.key === 'aaa' ? 'aaa' : 'fsl'} season={o.season} levelName={o.level.name} />
    return <NotTracked what="Results against each pitch type" level={o.level.name} />
  }
  if (!o.isMlb && o.isPitcher && !o.mix.length) return <NotTracked what="Pitch-by-pitch arsenal data" level={o.level.name} />
  const through = o.latest?.date ?? null
  if (o.isPitcher) {
    if (!o.mix.length) return <PendingBlock label="Arsenal" />
    return (
      <>
        <div style={{ display: 'flex', height: 12, borderRadius: 3, overflow: 'hidden' }} aria-hidden>
          {o.mix.filter(m => m.usagePct != null).map(m => <span key={m.code} style={{ width: `${m.usagePct}%`, background: pitchColor(m.code) }} />)}
        </div>
        <SpinBallStyles />
        <Table head={['Pitch', 'Usage', 'Velo', 'Whiff%', 'n pitches']} rows={o.mix.map(m => [
          <span key={m.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><SpinBall code={m.code} spin={o.spin[m.code]} />{pitchLabel(m.code)}{m.pitches < MIN_SAMPLE.arsenalPitchesPerType ? <Star /> : null}</span>,
          m.usagePct == null ? '' : `${m.usagePct.toFixed(1)}%`, m.velo == null ? '' : `${m.velo.toFixed(1)} mph`,
          m.whiffPct == null ? '' : <span key="w">{m.whiffPct.toFixed(1)}%{m.swings < MIN_SAMPLE.whiffSwings ? <Star /> : null} <span style={{ fontSize: 12, color: MUTE }}>n {m.swings} swings</span></span>,
          m.pitches.toLocaleString('en-US'),
        ])} />
        <ThroughDate date={through} />
        {o.mix.some(m => m.pitches < MIN_SAMPLE.arsenalPitchesPerType || m.swings < MIN_SAMPLE.whiffSwings) ? <Note text={`under ${MIN_SAMPLE.arsenalPitchesPerType} pitches of a type or ${MIN_SAMPLE.whiffSwings} swings`} /> : null}
      </>
    )
  }
  if (!o.vsPitch.length) return <PendingBlock label="vs pitch type" />
  return (
    <>
      <Table head={['Pitch', 'Whiff%', 'xwOBA', 'n PA']} rows={o.vsPitch.map(r => [
        <span key={r.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><SpinBall code={r.code} spin={o.vsPitchSpin[r.code]} />{pitchLabel(r.code)}{r.pa < MIN_SAMPLE.vsPitchTypeSeen ? <Star /> : null}</span>,
        r.whiffPct == null ? '' : `${r.whiffPct.toFixed(1)}%`, r.xwoba == null ? '' : r.xwoba.toFixed(3).replace(/^0/, ''), r.pa.toLocaleString('en-US'),
      ])} />
      <SpinBallStyles />
      <ThroughDate date={o.vsPitchThrough} />
      <div style={{ fontSize: 12, color: MUTE, marginTop: 4 }}>The turning ball shows the league-average spin and movement for that pitch type.</div>
      <Note text={`under ${MIN_SAMPLE.vsPitchTypeSeen} plate appearances against that pitch`} />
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

export function Percentiles({ o }: { o: PlayerOverview }) {
  if (!o.isMlb) {
    const r = o.milbRanks
    if (!r || !r.ranks.length) return <div style={{ padding: '10px 0', fontSize: 13, color: MUTE, borderTop: `1px solid ${LINE}` }}>Ranks at {o.level.name} need at least {o.isPitcher ? MIN_SAMPLE.pitcherPercentileBF : MIN_SAMPLE.batterPercentilePA} {o.isPitcher ? 'batters faced' : 'plate appearances'}, and are rebuilt every night from every {o.level.name} player&apos;s season. Nothing is estimated in their place.</div>
    return (
      <>
        <div style={{ display: 'grid', gap: 6 }}>
          {r.ranks.map(s => (
            <div key={s.key} style={{ display: 'grid', gridTemplateColumns: '84px 1fr 112px', alignItems: 'center', gap: 10, fontSize: 14, ...num }}>
              <span style={{ fontWeight: 700 }}>{s.label}</span>
              <span style={{ background: '#f1eee6', height: 10, borderRadius: 5 }}><span style={{ display: 'block', height: 10, borderRadius: 5, background: pctBar(s.percentile), width: `${Math.max(s.percentile, 2)}%` }} /></span>
              <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><span style={{ fontSize: 13, color: '#5b5347' }}>{s.value}</span> <b style={{ fontSize: 17, fontWeight: 800, color: pctText(s.percentile), display: 'inline-block', minWidth: 42 }}>{ordinal(s.percentile)}</b></span>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 12, color: MUTE, marginTop: 6 }}>Far right and green = 100th percentile (best); red is low. n {r.n.toLocaleString('en-US')} {o.isPitcher ? 'batters faced' : 'PA'}, ranked among {r.poolSize.toLocaleString('en-US')} {o.level.name} {o.isPitcher ? 'pitchers' : 'hitters'} with at least {r.minN} this season. Lower-is-better stats are flipped.</div>
      </>
    )
  }
  if (!o.isPitcher) {
    if (!o.batterPercentiles.length) return <PendingBlock label="Percentile ranks (he is outside the league's top 500 in these stats)" />
    const smallB = o.lineN < MIN_SAMPLE.batterPercentilePA
    return (
      <>
        <div style={{ display: 'grid', gap: 6 }}>
          {o.batterPercentiles.map(s => (
            <div key={s.key} style={{ display: 'grid', gridTemplateColumns: '84px 1fr 112px', alignItems: 'center', gap: 10, fontSize: 14, ...num }}>
              <span style={{ fontWeight: 700 }}>{s.label}</span>
              <span style={{ background: '#f1eee6', height: 10, borderRadius: 5 }}><span style={{ display: 'block', height: 10, borderRadius: 5, background: pctBar(s.percentile as number), width: `${Math.max(s.percentile as number, 2)}%` }} /></span>
              <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><span style={{ fontSize: 13, color: '#5b5347' }}>{s.value}{smallB ? <Star /> : null}</span> <b style={{ fontSize: 17, fontWeight: 800, color: pctText(s.percentile), display: 'inline-block', minWidth: 42 }}>{ordinal(s.percentile)}</b></span>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 12, color: MUTE, marginTop: 6 }}>Far right and green = 100th percentile (best); red is low. n {o.lineN.toLocaleString('en-US')} PA; ranked among the league&apos;s top 500 in each stat.</div>
        {smallB ? <Note text={`under ${MIN_SAMPLE.batterPercentilePA} plate appearances`} /> : null}
      </>
    )
  }
  const p = o.percentiles
  if (!p || !p.qualified) return <PendingBlock label="Percentile ranks" />
  const small = o.lineN < MIN_SAMPLE.pitcherPercentileBF
  return (
    <>
      <style>{`.pl-pct-row{display:grid;grid-template-columns:84px 1fr 112px;align-items:center;gap:10px}@media (max-width:480px){.pl-pct-row{grid-template-columns:72px 1fr 94px;gap:8px}}`}</style>
      <div style={{ display: 'grid', gap: 6 }}>
        {p.stats.filter(s => s.percentile != null).map(s => (
          <div key={s.key} className="pl-pct-row" style={{ fontSize: 14, ...num }}>
            <span style={{ fontWeight: 700 }}>{s.label}</span>
            <span style={{ background: '#f1eee6', height: 10, borderRadius: 5 }}><span style={{ display: 'block', height: 10, borderRadius: 5, background: pctBar(s.percentile as number), width: `${Math.max(s.percentile as number, 2)}%` }} /></span>
            <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><span style={{ fontSize: 13, color: '#5b5347' }}>{s.value}{small ? <Star /> : null}</span> <b style={{ fontSize: 17, fontWeight: 800, color: pctText(s.percentile as number), display: 'inline-block', minWidth: 42 }}>{ordinal(s.percentile as number)}</b></span>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 12, color: MUTE, marginTop: 6 }}>Far right and green = 100th percentile (best); red is low. n {o.lineN.toLocaleString('en-US')} batters faced, among pitchers in the league pool.</div>
      {small ? <Note text={`under ${MIN_SAMPLE.pitcherPercentileBF} batters faced`} /> : null}
    </>
  )
}

export function WhatChanged({ o }: { o: PlayerOverview }) {
  const l = o.last30, s = o.line
  const need = o.isPitcher ? MIN_SAMPLE.whatChangedBF : MIN_SAMPLE.whatChangedPA
  if (!l || !s) return <div style={{ fontSize: 14, color: MUTE }}>Needs at least {need} {o.isPitcher ? 'batters faced' : 'plate appearances'} in the last 30 days to compare.</div>
  const cols: [string, string][] = o.isPitcher ? [['ERA', 'era'], ['WHIP', 'whip'], ['K/9', 'strikeoutsPer9Inn']] : [['AVG', 'avg'], ['OPS', 'ops'], ['HR', 'homeRuns']]
  return (
    <Table head={['', 'Last 30 days', 'Season']} rows={cols.map(([lab, k]) => [lab, <span key="a">{rate(l.stat[k])} <span style={{ fontSize: 12, color: MUTE }}>n {l.n}</span></span>, <span key="b">{rate(s[k])} <span style={{ fontSize: 12, color: MUTE }}>n {o.lineN}</span></span>])} />
  )
}

export function Splits({ o }: { o: PlayerOverview }) {
  if (!o.splits.length) return <PendingBlock label="Splits" />
  const cols: [string, string][] = o.isPitcher ? [['ERA', 'era'], ['OPS against', 'ops']] : [['AVG', 'avg'], ['OPS', 'ops'], ['HR', 'homeRuns']]
  return (
    <>
      <Table head={['Split', ...cols.map(c => c[0]), o.isPitcher ? 'n BF' : 'n PA']} rows={o.splits.map(r => [
        r.label, ...cols.map(([, k]) => <span key={k}>{rate(r.stat[k])}{r.n < MIN_SAMPLE.splitPA ? <Star /> : null}</span>), r.n.toLocaleString('en-US'),
      ])} />
      {o.splits.some(r => r.n < MIN_SAMPLE.splitPA) ? <Note text={`under ${MIN_SAMPLE.splitPA} ${o.isPitcher ? 'batters faced' : 'plate appearances'}`} /> : null}
    </>
  )
}

/** A clear pointer from the player page to the lab for a deeper view. Two-way players get both. */
export function GoDeeper({ data, current }: { data: PlayerPageData; current?: 'player' | 'batting' | 'pitching' }) {
  const id = data.identity.id
  const nm = data.identity.fullName
  const bat = { href: labPath('batting', id, nm), label: 'Batting Lab', note: 'swing, contact, zones, pitch types, head-to-head' }
  const pit = { href: labPath('pitching', id, nm), label: 'Pitching Lab', note: 'arsenal, location, shape, sequencing, head-to-head' }
  const links = data.identity.isPitcher ? [pit] : [bat]
  if (data.identity.primaryPosition.abbreviation === 'TWP' || (data.yearByYearHitting.length > 0 && data.yearByYearPitching.length > 0)) { if (!links.includes(bat)) links.push(bat); if (!links.includes(pit)) links.push(pit) }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 18px', padding: '10px 0', borderTop: `1px solid ${LINE}`, borderBottom: `1px solid ${LINE}`, fontSize: 14 }}>
      <b>{current === 'player' || !current ? 'Go deeper' : 'More on this player'}:</b>
      {links.map(l => (
        <span key={l.href}><Link href={l.href} style={{ color: '#FF5722', fontWeight: 800 }}>{l.label} →</Link> <span style={{ color: MUTE }}>{l.note}</span></span>
      ))}
      {current && current !== 'player' ? <Link href={playerPath(id, nm)} style={{ color: '#FF5722', fontWeight: 800 }}>Player page →</Link> : null}
    </div>
  )
}

/** The shared body: main column + right rail. Zones (the gate) are passed in by the player page; the lab overview leaves them to the lab tabs. */
/** The long per-level "Pitch shape" tables are no longer on the profile (George, 2026-11-14): the page keeps only "Which MLB pitcher he is like". `showShape` is kept so callers still compile; it does nothing now. */
export function OverviewBody({ o, data }: { o: PlayerOverview; data: PlayerPageData; showShape?: boolean }) {
  const lv = o.isMlb ? '' : ` at ${o.level.name}`
  return (
    <>
      <style>{`.pl-layout{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:0 48px;align-items:start}.pl-rail{border-left:1px solid #e7e2d8;padding-left:32px}@media (max-width:1000px){.pl-layout{grid-template-columns:minmax(0,1fr)}.pl-rail{border-left:0;padding-left:0}}`}</style>
      <div className="pl-layout">
        <div style={{ minWidth: 0 }}>
          <Section title={`Last 5 games${lv}`}><LastFive o={o} /></Section>
          <Section title={data.identity.isPitcher ? 'Arsenal' : 'vs pitch type'}><Arsenal o={o} playerId={data.identity.id} /></Section>
          {data.identity.isPitcher && <Section title="Who he throws like" sub="His closest MLB comps, the same as the Similar pitchers tab"><SimilarSnippet playerId={data.identity.id} name={data.identity.fullName ?? 'He'} levelKey={o.level.key} /></Section>}
          <Section title="Career" sub={o.isMlb ? undefined : 'Every level he has played at'}><CareerTable o={o} data={data} /></Section>
        </div>
        <aside className="pl-rail" aria-label="Season summary">
          <Section title={`${o.season} season${o.isMlb ? '' : ', ' + o.level.label}`}><SeasonReadout o={o} /></Section>
          <Section title="Percentiles"><Percentiles o={o} /></Section>
          <Section title="What changed" sub="Last 30 days against the season"><WhatChanged o={o} /></Section>
          <Section title="Splits"><Splits o={o} /></Section>
        </aside>
      </div>
    </>
  )
}
