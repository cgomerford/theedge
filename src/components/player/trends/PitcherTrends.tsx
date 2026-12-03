'use client'

// src/components/player/trends/PitcherTrends.tsx
//
// Pro "Statcast trends" for a pitcher: trajectory vs self, one point per
// outing. Windows are counted in OUTINGS and pool the underlying pitches /
// balls in play (so a 3-outing whiff% is total whiffs ÷ total swings, never an
// average of rates). Not a Lab — no batter matchups, no location maps.
//
//   grid         twelve tiles, two across and six down (velocity, whiff, zone, chase, hard-hit, barrel, xwOBA, ERA, FIP, K/9, BB/9, main-pitch usage),
//                each with its latest rolling value, change vs season and a mini trend
//   dial         "concern" read: recent velo, whiff on his put-away pitch, hard-hit spike
//
// Extension and spin are intentionally absent: they are not in the precomputed
// pitch table and the live pull that has them is not stable enough to trend.

import { useMemo, useState } from 'react'
import { Card, Foot, Tile, C, MONO, SANS } from '@/components/team/ui'
import { P, PT, TREND, pitcherDial, trailing, typeTotals, type PitcherTrendsData } from '@/lib/player-trends/rolling'
import { MetricGrid, PITCH_COLOR, PITCH_NAME, Segmented, Verdict, fmt1, fmt2, fmt3, fmtPct1, type GridMetric } from './parts'
import BuildYourOwn from './BuildYourOwn'

const WINDOWS = [{ v: 2, label: '2 starts' }, { v: 3, label: '3 starts' }, { v: 5, label: '5 starts' }, { v: 8, label: '8 starts' }]

const sumOf = (a: number[]) => a.reduce((x, y) => x + y, 0)
/** Whiffs divided by swings over every pitch type (10+ swings), the same way each pitch's whiff % is worked out. */
const allWhiff = (g: PitcherTrendsData['games']): number | null => { const t = Object.values(typeTotals(g)); const sw = sumOf(t.map(x => x.sw)); return sw >= 10 ? (sumOf(t.map(x => x.wh)) / sw) * 100 : null }
/** Strikeouts or walks per nine innings from the official box lines (needs 5+ innings and the line on every outing). */
const per9 = (g: PitcherTrendsData['games'], k: 'so' | 'bb'): number | null => { const ip = sumOf(g.map(x => x.ip ?? 0)); return ip >= 5 && g.every(x => x[k] != null) ? (sumOf(g.map(x => x[k] ?? 0)) * 9) / ip : null }

export default function PitcherTrends({ data, color }: { data: PitcherTrendsData; color: string }) {
  const [win, setWin] = useState(3)
  const games = data.games

  const totals = useMemo(() => typeTotals(games), [games])
  const ranked = useMemo(() => Object.entries(totals).filter(([t]) => t !== 'UN').sort((a, b) => b[1].n - a[1].n).map(([t]) => t), [totals])
  const veloTypes = ranked.slice(0, 3), whiffTypes = ranked.filter(t => totals[t].sw >= 40).slice(0, 4)
  const dial = useMemo(() => pitcherDial(games), [games])

  const chart = useMemo(() => {
    const idx = games.map((g, i) => ({ i: i + 1, d: g.d } as Record<string, number | string | null>))
    // velocity: a dot per outing (game average) + rolling line (pitch-weighted over the window)
    for (const t of veloTypes) {
      games.forEach((g, i) => { idx[i][`v_${t}`] = g.types[t]?.velo ?? null })
      trailing(games, win, s => { const o = typeTotals(s)[t]; return o && o.veloN >= 15 ? o.veloW / o.veloN : null }).forEach((v, i) => { idx[i][`r_${t}`] = v })
    }
    for (const t of whiffTypes) {
      trailing(games, win, s => { const o = typeTotals(s)[t]; return o && o.sw >= 10 ? (o.wh / o.sw) * 100 : null }).forEach((v, i) => { idx[i][`w_${t}`] = v })
    }
    const put = (key: string, f: (s: typeof games) => number | null) => trailing(games, win, f).forEach((v, i) => { idx[i][key] = v })
    put('hh', P.hardHit); put('brl', P.barrel); put('zone', P.zone); put('chase', P.chase); put('xw', P.xwobaAgainst)
    put('era', P.era); put('fip', s => P.fip(s, data.cFIP))
    put('wh', allWhiff); put('k9', s => per9(s, 'so')); put('bb9', s => per9(s, 'bb'))
    put('up', s => { const tt = typeTotals(s), tot = Object.values(tt).reduce((a, x) => a + x.n, 0); return ranked[0] && tot >= 30 ? ((tt[ranked[0]]?.n ?? 0) / tot) * 100 : null })
    return idx
  }, [games, win, veloTypes, whiffTypes, ranked, data.cFIP])

  // Box-score rates (ERA, FIP, K and BB per nine) for the season mark come from the outings that HAVE a box line; some outings do not, and requiring all of them left no mark at all.
  const seasonBase = useMemo(() => {
    const er = games.filter(g => g.er != null), hr = games.filter(g => g.hr != null), so = games.filter(g => g.so != null), bb = games.filter(g => g.bb != null)
    return { wh: allWhiff(games), k9: per9(so, 'so'), bb9: per9(bb, 'bb'), hh: P.hardHit(games), brl: P.barrel(games), zone: P.zone(games), chase: P.chase(games), xw: P.xwobaAgainst(games), era: P.era(er), fip: P.fip(hr, data.cFIP) }
  }, [games, data.cFIP])

  const empty = (msg: string) => <p style={{ fontFamily: SANS, fontSize: 12, color: C.faint, fontStyle: 'italic', textAlign: 'center', padding: '40px 0', margin: 0 }}>{msg}</p>
  if (games.length < 3) return <Card><p style={{ fontFamily: SANS, fontSize: 13, color: C.faint, margin: 0 }}>Trends need at least 3 outings this season; {games.length} so far.</p></Card>
  const pitchGames = games.filter(g => g.n > 0).length

  const pf = veloTypes[0]
  const metrics: GridMetric[] = [
    { key: pf ? `r_${pf}` : 'r_none', label: `${pf ? PITCH_NAME[pf] ?? pf : 'Fastball'} velocity`, note: 'mph · rolling', fmt: fmt1, base: pf && totals[pf]?.veloN ? totals[pf].veloW / totals[pf].veloN : null, color },
    { key: 'wh', label: 'Whiff %', note: 'all pitches', fmt: fmtPct1, base: seasonBase.wh, color: '#1D9E75' },
    { key: 'zone', label: 'Zone %', note: 'pitches in the zone', fmt: fmtPct1, base: seasonBase.zone, color },
    { key: 'chase', label: 'Chase % induced', note: 'swings outside the zone', fmt: fmtPct1, base: seasonBase.chase, color: '#1D9E75' },
    { key: 'hh', label: 'Hard-hit % against', note: '95+ mph', fmt: fmtPct1, base: seasonBase.hh, lowerBetter: true, color: '#D4533B' },
    { key: 'brl', label: 'Barrel % against', note: 'rolling', fmt: fmtPct1, base: seasonBase.brl, lowerBetter: true, color: '#D4533B' },
    { key: 'xw', label: 'xwOBA against', note: 'quality of contact + K and BB', fmt: fmt3, base: seasonBase.xw, lowerBetter: true, color: '#D4533B' },
    { key: 'era', label: 'ERA', note: 'official box lines', fmt: fmt2, base: seasonBase.era, lowerBetter: true, color },
    { key: 'fip', label: 'FIP', note: 'K, BB, HR only', fmt: fmt2, base: seasonBase.fip, lowerBetter: true, color: '#7F77DD' },
    { key: 'k9', label: 'Strikeouts per 9', note: 'box lines', fmt: fmt1, base: seasonBase.k9, color: '#1D9E75' },
    { key: 'bb9', label: 'Walks per 9', note: 'box lines', fmt: fmt1, base: seasonBase.bb9, lowerBetter: true, color: '#D4533B' },
    { key: 'up', label: `${pf ? PITCH_NAME[pf] ?? pf : 'Main pitch'} usage`, note: 'share of pitches', fmt: fmtPct1, base: ranked[0] ? PT.usage(games, ranked[0]) : null, color },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 22px', alignItems: 'center' }}>
        <Segmented label="Window" options={WINDOWS} value={win} onChange={setWin} />
        <span style={{ fontFamily: MONO, fontSize: 9.5, color: C.faint }}>Each point pools his last {win} outings (whiffs ÷ swings, hard-hit balls ÷ balls in play — not an average of rates). {games.length} outings, {pitchGames} with pitch-level data.</span>
      </div>

      {/* dial */}
      <Card title="Concern dial" note={`last ${TREND.P_RECENT_GAMES} outings vs season`}>
        {dial.kind === 'nodata' ? empty(dial.reason) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14, marginBottom: 14 }}>
              <Verdict text={dial.label} tone={dial.label === 'Steady' ? 'up' : dial.label === 'Watch' ? 'flat' : 'down'} />
              <span style={{ fontFamily: MONO, fontSize: 11, color: '#5b5347' }}>{dial.flags} flagged · {dial.evaluated} of 3 checks had enough sample</span>
            </div>
            <div className="pl-tiles">
              {dial.checks.map(c => (
                <Tile key={c.key} label={c.label}
                  value={c.state === 'na' ? 'n/a' : c.key === 'velo' ? `${(c.recent as number).toFixed(1)} mph` : `${(c.recent as number).toFixed(0)}%`}
                  sub={c.state === 'na' ? c.note : `season ${c.season != null ? (c.key === 'velo' ? `${c.season.toFixed(1)} mph` : `${c.season.toFixed(0)}%`) : '—'} · ${c.state === 'flag' ? 'flagged' : 'fine'}`}
                  tone={c.state === 'flag' ? 'bad' : c.state === 'ok' ? 'good' : null} />
              ))}
            </div>
            <Foot>Dial rules (proposals, tuned in one place): velocity flags when the primary fastball averages {TREND.P_VELO_DROP}+ mph under its season mark over the last {TREND.P_VELO_GAMES} outings; put-away flags when his best whiff pitch (thrown {TREND.P_MIN_USAGE}%+, {TREND.P_SEASON_WHIFF}%+ whiff) drops to half its rate over {TREND.P_RECENT_GAMES} outings; hard-hit flags on a {TREND.P_HH_SPIKE}-point spike. 0 flags = Steady, 1 = Watch, 2+ = Concerning. Checks without enough sample are skipped, not guessed. Same idea as the Pro postgame pitcher check, over more than one night.</Foot>
          </>
        )}
      </Card>

      {/* the 2 x 6 grid: every rolling metric on the surface */}
      <MetricGrid data={chart} metrics={metrics} />
      <Foot>Each tile pools his last {win} outings (whiffs ÷ swings, hard-hit and barrel ÷ tracked balls in play, K and BB per nine from box-score innings), so it is never an average of rates. The dashed line is his season mark. Hard-hit and barrel need 8+ tracked balls in a window, zone % 30+ pitches, chase induced 20+ out-of-zone pitches, whiff 10+ swings. ERA and FIP use a FIP constant of {data.cFIP.toFixed(2)} from this season&apos;s league totals; xwOBA against stands in for xERA (its input, not Savant&apos;s own xERA). A tile with no point has too small a sample, not a zero.</Foot>

      {/* pitch-specific */}
      <Card title="By pitch" note="what each pitch has done · this season">
        {ranked.length === 0 ? empty('No pitch-level data yet.') : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: MONO, fontSize: 11, minWidth: 600 }}>
              <thead><tr style={{ color: C.faint, fontSize: 9, textTransform: 'uppercase', letterSpacing: '.08em', textAlign: 'right' }}>
                {['Pitch', 'Usage', 'Velo', 'Whiff %', 'Zone %', 'Chase %', 'Hard-hit %', 'xwOBA'].map((h, i) => <th key={h} style={{ fontWeight: 400, padding: '4px 6px', textAlign: i === 0 ? 'left' : 'right' }}>{h}</th>)}
              </tr></thead>
              <tbody>
                {ranked.filter(t => totals[t].n >= 30).map(t => {
                  const cell = (v: number | null, f: (x: number) => string) => (v != null ? f(v) : '—')
                  return (
                    <tr key={t} style={{ textAlign: 'right', borderTop: `1px solid ${C.soft}` }}>
                      <td style={{ textAlign: 'left', padding: '6px', fontFamily: SANS, fontWeight: 700 }}><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: PITCH_COLOR[t] ?? '#888', marginRight: 7 }} />{PITCH_NAME[t] ?? t}</td>
                      <td style={{ padding: '6px' }}>{cell(PT.usage(games, t), fmtPct1)} <span style={{ color: C.faint }}>({totals[t].n})</span></td>
                      <td>{cell(PT.velo(games, t), v => v.toFixed(1))}</td><td>{cell(PT.whiff(games, t), fmtPct1)}</td><td>{cell(PT.zone(games, t), fmtPct1)}</td>
                      <td>{cell(PT.chase(games, t), fmtPct1)}</td><td>{cell(PT.hardHit(games, t), fmtPct1)}</td><td style={{ padding: '6px' }}>{cell(PT.xwoba(games, t), fmt3)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <Foot>Usage is the share of all his pitches. Whiff needs 10+ swings, chase 15+, zone 30+, hard-hit 5+ tracked balls in play, and xwOBA 10+ plate appearances that ended on that pitch. A dash means too few to show, not zero. Build your own below puts any of these on a line.</Foot>
      </Card>

      <BuildYourOwn subject="pitcher" data={data} color={color} />

      <Foot>
 Velocity is release speed; whiff counts swinging strikes and foul tips. Extension and spin are not shown — they are not in the stored pitch table. These describe how he has changed against his own baseline — they are not a forecast.
      </Foot>
    </div>
  )
}
