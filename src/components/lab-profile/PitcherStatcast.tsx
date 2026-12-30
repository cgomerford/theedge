// src/components/lab-profile/PitcherStatcast.tsx  (server component)
//
// The pitcher Statcast tab George approved from mockups/statcast-tab.html (2026-12-22). Reads Cloud SQL only, then hands plain data to StatcastBoard.
import { getSeasonProfile, getPitches, getStoredPitches } from '@/lib/lab-profile/data'
import { getBatted, type BallPitchMeta } from '@/lib/lab-profile/batted'
import { METRICS } from '@/lib/lab-profile/metrics'
import { pitchRows, trends } from '@/lib/lab-profile/statcast'
import { shortDate } from '@/lib/lab-profile/stats'
import { realPitches } from '@/lib/pitching-lab/arsenal'
import { agg } from '@/lib/lab-profile/stats'
import { labPath } from '@/lib/player-slug'
import ShapeFrame from './ShapeFrame'
import StatcastBoard from './StatcastBoard'
import type { Measure } from './NumberSheet'

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

export default async function PitcherStatcast({ playerId }: { playerId: number }) {
  const [s, log, payload] = await Promise.all([getSeasonProfile('pitching', playerId), getStoredPitches('pitching', playerId), getPitches('pitching', playerId, false)])
  if (!s) return <ShapeFrame base={`/mlb/lab/pitching-lab/${playerId}`} active="statcast"><p style={{ fontSize: 14, color: '#7B7266' }}>No MLB season line for him yet.</p></ShapeFrame>
  const shape = payload?.shape ?? null
  const raw = log?.raw ? realPitches(log.raw.pitches) : []
  const ps = log?.pitches ?? []
  const codes = (shape?.L.types ?? []).map(t => t.code)
  const bipMeta = new Map<string, BallPitchMeta>()
  if (log) {
    for (const q of ps) {
      if (q.g == null || q.ab == null) continue
      const isBip = q.desc === 'hit_into_play'
      if (!isBip && q.la == null && q.exit == null) continue
      const key = `${q.g}:${q.ab}`
      // Prefer the actual ball-in-play pitch over any earlier pitch in the same at-bat.
      if (!isBip && bipMeta.has(key)) continue
      bipMeta.set(key, {
        la: q.la,
        pt: q.pt || null,
        ev: q.exit,
        barrel: q.barrel,
        velo: q.velo,
        batter: q.opp != null ? log.names[q.opp] ?? null : null,
        date: q.date || null,
      })
    }
  }
  const batted = shape && log ? await getBatted(playerId, log.season, shape.L.throws, bipMeta) : null
  const fastball = codes.find(c => c === 'FF' || c === 'SI' || c === 'FC') ?? codes[0] ?? 'FF'
  // How each number is worked out, and his own counts behind it: season line first, then the pitches stored here.
  const all = agg(ps), v = (k: string) => s.stats[k] ?? 0, ip = v('outs') / 3
  const exits = ps.filter(p => p.desc === 'hit_into_play' && p.exit != null)
  const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : '–')
  const of = (a: number, what: string, b: number, whole: string) => `${a} ${what} ÷ ${b} ${whole} = ${pct(a, b)}, from the pitches stored here`
  const HOW: Record<string, [string, string | null]> = {
    era: ['Earned runs × 9 ÷ innings pitched.', `${v('er')} earned runs × 9 ÷ ${ip.toFixed(1)} innings`],
    whip: ['(Walks + hits) ÷ innings pitched.', `(${v('bb')} walks + ${v('h')} hits) ÷ ${ip.toFixed(1)} innings`],
    avg: ['Hits ÷ at-bats.', `${all.h} hits ÷ ${all.ab} at-bats, from the pitches stored here`],
    slg: ['Total bases ÷ at-bats.', `${all.tb} total bases ÷ ${all.ab} at-bats, from the pitches stored here`],
    woba: ['Each walk, single, double, triple and home run is weighted by the runs it is worth, added up and divided by plate appearances.', `over ${all.den} plate appearances`],
    xera: ['Baseball Savant takes his xwOBA and puts it on the ERA scale.', null],
    fip: ['(13 × home runs + 3 × (walks + hit batters) − 2 × strikeouts) ÷ innings, plus a league constant that lines it up with ERA.', `(13 × ${v('hr')} + 3 × (${v('bb')} + ${v('hbp')}) − 2 × ${v('so')}) ÷ ${ip.toFixed(1)}, plus the constant`],
    xba: ['Each ball in play gets the hit chance balls hit at that speed and angle have had; strikeouts count as outs. Baseball Savant’s model.', `over ${all.ab} at-bats`],
    xslg: ['As xBA, but each ball gets its expected total bases. Baseball Savant’s model.', `over ${all.ab} at-bats`],
    xwoba: ['Exit speed and launch angle give each ball in play an expected result; walks and strikeouts count as they happened. Baseball Savant’s model.', `over ${all.den} plate appearances`],
    kPct: ['Strikeouts ÷ batters faced.', `${v('so')} strikeouts ÷ ${v('bf')} batters = ${pct(v('so'), v('bf'))}`],
    bbPct: ['Walks ÷ batters faced.', `${v('bb')} walks ÷ ${v('bf')} batters = ${pct(v('bb'), v('bf'))}`],
    kbb: ['K% − BB%.', `(${v('so')} − ${v('bb')}) ÷ ${v('bf')} batters = ${pct(v('so') - v('bb'), v('bf'))}`],
    whiff: ['Swings that missed ÷ all swings. A foul tip counts as a miss.', of(all.wh, 'misses', all.sw, 'swings')],
    chase: ['Swings at pitches outside the zone ÷ pitches outside the zone.', of(all.ch, 'swings', all.out, 'pitches outside')],
    velo: ['The average speed of his four-seamers, sinkers and cutters together, so it sits below his four-seam speed if he throws a cutter.', null],
    ev: ['The average exit speed of every ball put in play against him.', `${exits.length} balls in play`],
    hh: ['Balls in play at 95 mph or more ÷ balls in play.', of(all.hard, 'hard-hit', all.bip, 'balls')],
    brl: ['Barrels ÷ balls in play. A barrel is the mix of speed and angle that most often does damage.', of(all.brl, 'barrels', all.bbe, 'balls')],
    sweet: ['Balls in play launched between 8 and 32 degrees ÷ balls in play.', null],
    gb: ['Ground balls ÷ balls in play.', of(all.gb, 'ground balls', all.bip, 'balls in play')],
    fb: ['Fly balls ÷ balls in play.', of(all.fb, 'fly balls', all.bip, 'balls in play')],
  }
  const measures: Measure[] = METRICS.pitching.map(m => {
    const d = s.swarms.find(x => x.key === m.key)!
    return { key: m.key, group: m.group, label: m.label, what: m.what, value: d.value == null ? null : m.fmt(d.value), league: m.fmt(d.median), pct: m.lowerBetter === null ? null : d.pct,
      raw: d.value, vals: d.vals, how: HOW[m.key]?.[0] ?? m.what, his: HOW[m.key]?.[1] ?? null }
  })
  // Each pitch's average spin, for the spinning balls.
  const spins: Record<string, { rpm: number; spinAxis: number | null }> = {}
  for (const code of codes) {
    const rs = raw.filter(q => q.pitchType === code)
    const rpm = rs.flatMap(q => (q.spinRate == null ? [] : [q.spinRate])), ax = rs.flatMap(q => (q.spinAxis == null ? [] : [(q.spinAxis * Math.PI) / 180]))
    if (rpm.length) spins[code] = { rpm: avg(rpm), spinAxis: ax.length ? ((Math.atan2(avg(ax.map(Math.sin)), avg(ax.map(Math.cos))) * 180) / Math.PI + 360) % 360 : null }
  }
  return (
    <>
      <StatcastBoard key={playerId} base={labPath('pitching', playerId, s.name)} measures={measures} names={s.pool} spins={spins} batted={batted} trends={trends(ps, fastball)}
        pitches={{ all: pitchRows(ps, raw, codes, null), L: pitchRows(ps, raw, codes, 'L'), R: pitchRows(ps, raw, codes, 'R') }} />
      <p style={{ marginTop: 16, fontSize: 11, color: '#9A9083', lineHeight: 1.5 }}>{s.season} MLB regular season{log ? ` through ${shortDate(log.through)}` : ''}. Pitches and balls in play: Baseball Savant. Percentiles are worked out here against {s.poolN} pitchers with 50+ innings.</p>
    </>
  )
}
