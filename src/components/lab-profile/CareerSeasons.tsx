'use client'

// src/components/lab-profile/CareerSeasons.tsx
//
// Every MLB season, actual beside expected (George, 2026-12-22: "careers should show xera fip etc where we have it"). Used by the Snapshot (five seasons, then all) and the Career pages (all).
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { C } from '@/components/team/ui'
import type { Career, Vals } from '@/lib/lab-profile/career'   // types only
import { SNAP_CSS } from './snapCss'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

const f3 = (v: number) => v.toFixed(3).replace(/^0/, ''), f2 = (v: number) => v.toFixed(2), pc = (v: number) => `${(v * 100).toFixed(1)}%`, int = (v: number) => v.toLocaleString('en-US'), ip = (v: number) => `${Math.floor(v / 3)}.${v % 3}`
/** heading, key, format, class (k = lead stat, x = expected), true / false = has a trend line, null = none, kept on a phone */
type Col = [string, string, (v: number) => string, '' | 'k' | 'x', boolean | null, boolean?]
const PIT: Col[] = [['G', 'g', int, '', null], ['GS', 'gs', int, '', null], ['IP', 'outs', ip, '', null, true], ['ERA', 'era', f2, 'k', true, true], ['xERA', 'xera', f2, 'x', true, true], ['FIP', 'fip', f2, 'x', true, true], ['WHIP', 'whip', f2, '', true], ['K%', 'k', pc, '', false, true], ['BB%', 'bb', pc, '', true], ['Whiff%', 'whiff', pc, '', false], ['xwOBA', 'xwoba', f3, 'x', true], ['Barrel%', 'brl', pc, '', true]]
const HIT: Col[] = [['G', 'g', int, '', null], ['PA', 'pa', int, '', null, true], ['HR', 'hr', int, '', null, true], ['AVG', 'avg', f3, 'k', false, true], ['xBA', 'xba', f3, 'x', false], ['OBP', 'obp', f3, '', false], ['SLG', 'slg', f3, 'k', false], ['xSLG', 'xslg', f3, 'x', false], ['OPS', 'ops', f3, 'k', false, true], ['xwOBA', 'xwoba', f3, 'x', false, true], ['RBI', 'rbi', int, '', null], ['SB', 'sb', int, '', null], ['K%', 'k', pc, '', true], ['BB%', 'bb', pc, '', false], ['Barrel%', 'brl', pc, '', false]]

function Spark({ vals }: { vals: (number | null)[] }) {
  const v = vals.filter((x): x is number => x != null)
  if (v.length < 2) return null
  const W = 48, lo = Math.min(...v), hi = Math.max(...v), x = (i: number) => 4 + (i * (W - 8)) / (vals.length - 1), y = (q: number) => 4 + ((hi - q) / (hi - lo || 1)) * 16, end = vals[vals.length - 1]
  const path = vals.map((q, i) => (q == null ? '' : `${i && vals[i - 1] != null ? 'L' : 'M'}${x(i).toFixed(1)} ${y(q).toFixed(1)}`)).join('')
  return <svg width={W} height={24} viewBox={`0 0 ${W} 24`} aria-hidden="true"><path d={path} fill="none" stroke={C.mute} strokeWidth={1.5} />{vals.map((q, i) => q != null && vals[i - 1] == null && vals[i + 1] == null && <circle key={i} cx={x(i)} cy={y(q)} r={2} fill={C.mute} />)}{end != null && <circle cx={x(vals.length - 1)} cy={y(end)} r={3} fill={C.orange} />}</svg>
}

export default function CareerSeasons({ career, max = Infinity, careerHref, standalone = false }: { career: Career; max?: number; careerHref?: string; standalone?: boolean }) {
  const [all, setAll] = useState(false), [few, setFew] = useState(true), [min, setMin] = useState(false)
  const pitcher = career.role === 'pitching', S = career.seasons, rows = all ? S : S.slice(0, max), cols = pitcher ? PIT : HIT, past = useMemo(() => [...S].reverse(), [S])

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!standalone || !S.length) return null
    const latest = S[0]
    const tot = career.total
    if (pitcher) {
      const eraPts = past.filter(r => r.v.era != null).map(r => ({ x: String(r.y), y: r.v.era! }))
      const xeraPts = past.filter(r => r.v.xera != null).map(r => ({ x: String(r.y), y: r.v.xera! }))
      const fipPts = past.filter(r => r.v.fip != null).map(r => ({ x: String(r.y), y: r.v.fip! }))
      return {
        tabKey: 'career',
        tabLabel: 'Career',
        headline: `${S.length}-season MLB pitching career: actual ERA vs expected xERA and FIP.`,
        season: latest.y,
        sampleNote: `${S.length} MLB seasons · MLB Stats API & Baseball Savant`,
        kpis: [
          { label: 'Career ERA', value: tot?.era != null ? f2(tot.era) : latest.v.era != null ? f2(latest.v.era) : '–', sub: tot?.fip != null ? `FIP ${f2(tot.fip)}` : undefined, accent: 'blue' },
          { label: 'Career K%', value: tot?.k != null ? pc(tot.k) : latest.v.k != null ? pc(latest.v.k) : '–', sub: tot?.bb != null ? `BB% ${pc(tot.bb)}` : undefined },
          { label: 'Career IP', value: tot?.outs != null ? ip(tot.outs) : latest.v.outs != null ? ip(latest.v.outs) : '–', sub: tot?.g != null ? `${int(tot.g)} G` : undefined },
          { label: `${latest.y} ERA`, value: latest.v.era != null ? f2(latest.v.era) : '–', sub: latest.v.xera != null ? `xERA ${f2(latest.v.xera)}` : undefined },
        ],
        visual: {
          kind: 'trend',
          title: 'Career ERA vs xERA & FIP',
          subtitle: 'Lower is better (inverted axis so upward = stronger run prevention)',
          formatY: 'era',
          invertY: true,
          series: [
            { label: 'ERA', color: '#1D4ED8', points: eraPts },
            ...(xeraPts.length >= 2 ? [{ label: 'xERA', color: '#EA580C', dashed: true, points: xeraPts }] : []),
            ...(fipPts.length >= 2 ? [{ label: 'FIP', color: '#64748B', dashed: true, points: fipPts }] : []),
          ],
        },
        highlights: [
          { label: 'Career record', value: tot ? `${tot.w ?? 0}-${tot.l ?? 0}` : `${latest.v.w ?? 0}-${latest.v.l ?? 0}`, tone: 'blue' },
          { label: 'Career WHIP', value: tot?.whip != null ? f2(tot.whip) : '–' },
          { label: `${latest.y} Whiff%`, value: latest.v.whiff != null ? pc(latest.v.whiff) : '–' },
        ],
      }
    }
    const opsPts = past.filter(r => r.v.ops != null).map(r => ({ x: String(r.y), y: r.v.ops! }))
    const xwPts = past.filter(r => r.v.xwoba != null).map(r => ({ x: String(r.y), y: r.v.xwoba! }))
    return {
      tabKey: 'career',
      tabLabel: 'Career',
      headline: `${S.length}-season MLB batting career: production and expected quality over time.`,
      season: latest.y,
      sampleNote: `${S.length} MLB seasons · MLB Stats API & Baseball Savant`,
      kpis: [
        { label: 'Career OPS', value: tot?.ops != null ? f3(tot.ops) : latest.v.ops != null ? f3(latest.v.ops) : '–', sub: tot?.avg != null ? `AVG ${f3(tot.avg)}` : undefined, accent: 'blue' },
        { label: 'Career HR', value: tot?.hr != null ? int(tot.hr) : latest.v.hr != null ? int(latest.v.hr) : '–', sub: tot?.rbi != null ? `${int(tot.rbi)} RBI` : undefined },
        { label: 'Career PA', value: tot?.pa != null ? int(tot.pa) : latest.v.pa != null ? int(latest.v.pa) : '–', sub: tot?.g != null ? `${int(tot.g)} G` : undefined },
        { label: `${latest.y} xwOBA`, value: latest.v.xwoba != null ? f3(latest.v.xwoba) : '–', sub: latest.v.ops != null ? `OPS ${f3(latest.v.ops)}` : undefined },
      ],
      visual: {
        kind: 'trend',
        title: xwPts.length >= 2 ? 'Career xwOBA trajectory' : 'Career OPS trajectory',
        subtitle: 'Year-by-year MLB regular season progression',
        formatY: 'woba',
        series: xwPts.length >= 2
          ? [{ label: 'xwOBA', color: '#1D4ED8', points: xwPts }]
          : [{ label: 'OPS', color: '#1D4ED8', points: opsPts }],
      },
      highlights: [
        { label: 'Career BB% / K%', value: tot?.bb != null && tot?.k != null ? `${pc(tot.bb)} / ${pc(tot.k)}` : '–', tone: 'blue' },
        { label: `${latest.y} Barrel%`, value: latest.v.brl != null ? pc(latest.v.brl) : '–' },
        { label: 'Career SB', value: tot?.sb != null ? int(tot.sb) : '–' },
      ],
    }
  }, [standalone, S, career.total, pitcher, past])
  useTabShareCard(shareSpec)
  const cell = (v: Vals, c: Col) => (v[c[1]] == null ? <span title="Not on hand">–</span> : c[2](v[c[1]]!)), cls = (c: Col) => `${c[3]}${c[5] ? '' : ' m'}`
  const body = !S.length ? <p className="none">No MLB seasons on record.</p> : <>
    <div className="tw"><table className={`car${few ? ' few' : ''}`}>
      <thead><tr><th scope="col">Season</th><th scope="col" className="m">Team</th>{pitcher && <th scope="col" className="m">W–L</th>}{cols.map(c => <th key={c[0]} scope="col" className={cls(c)}>{c[0]}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => <tr key={r.y} className={i === 0 ? 'now' : r.short ? 'sh' : ''}><td>{r.y}{r.short && <span className="tag m">short</span>}</td><td className="m">{r.team}</td>{pitcher && <td className="m">{r.v.w ?? 0}–{r.v.l ?? 0}</td>}{cols.map(c => <td key={c[0]} className={cls(c)}>{cell(r.v, c)}</td>)}</tr>)}
        {career.total && <tr className="tot"><td>Career</td><td className="m">{S.length} seasons</td>{pitcher && <td className="m">{career.total.w}–{career.total.l}</td>}{cols.map(c => <td key={c[0]} className={cls(c)}>{cell(career.total!, c)}</td>)}</tr>}
        {S.length > 1 && <tr className="sp"><td>Trend</td><td className="m" />{pitcher && <td className="m" />}{cols.map(c => <td key={c[0]} className={cls(c)}>{c[4] != null && <Spark vals={past.map(r => r.v[c[1]] ?? null)} />}</td>)}</tr>}
      </tbody>
    </table></div>
    <div style={{ display: 'flex', gap: '4px 24px', flexWrap: 'wrap', alignItems: 'center' }}>
      <button type="button" className="link phb" aria-expanded={!few} onClick={() => setFew(!few)}>{few ? 'Show every column' : 'Show fewer columns'}</button>
      {S.length > max && <button type="button" className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? `Show the last ${max}` : `All ${S.length} MLB seasons`}</button>}
      {!standalone && career.minors.length > 0 && <button type="button" className="link" aria-expanded={min} onClick={() => setMin(!min)}>{min ? 'Hide' : 'Show'} minor leagues ({career.minors.length})</button>}
      {careerHref && <Link className="link" href={careerHref}>Full career page</Link>}
    </div>
    {min && <div className="tw"><table className="thin"><thead><tr>{(pitcher ? ['Season', 'Level', 'Club', 'G', 'W', 'L', 'ERA', 'IP', 'K', 'BB', 'WHIP'] : ['Season', 'Level', 'Club', 'G', 'AVG', 'OBP', 'SLG', 'OPS', 'HR', 'RBI']).map((h, i) => <th key={h} scope="col" className={i === 1 || i === 2 ? 'lft' : ''}>{h}</th>)}</tr></thead><tbody>{career.minors.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j === 1 || j === 2 ? 'lft' : ''}>{c}</td>)}</tr>)}</tbody></table></div>}
    <p className="src">Orange columns are expected numbers{pitcher ? ' and FIP' : ''}, beside the actual ones. {S.some(r => r.short) ? `A season under ${pitcher ? '20 innings' : '200 plate appearances'} is greyed. ` : ''}A dash is a number not on hand: Statcast began in 2015.{career.total ? ' The career row is worked out from counts, so expected numbers have no career figure.' : ''}{pitcher ? ' FIP is worked out here with each season’s own constant.' : ''}</p>
  </>
  return standalone ? <div className="sn"><style>{SNAP_CSS}</style>{body}</div> : body
}
