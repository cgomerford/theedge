// src/components/lab-profile/HitterStatcast.tsx (server component)
//
// Rebuilt Batting Lab Statcast tab: Cloud SQL only, zero fabricated values.

import { getSeasonProfile, getSnapshotLog, getStoredPitches } from '@/lib/lab-profile/data'
import { getHitterContactAndSpray, hitterMonthlyTrends } from '@/lib/lab-profile/hitter-data'
import { METRICS } from '@/lib/lab-profile/metrics'
import { agg, shortDate } from '@/lib/lab-profile/stats'
import HitterStatcastBoard from './HitterStatcastBoard'
import type { Measure } from './NumberSheet'

export default async function HitterStatcast({ playerId }: { playerId: number }) {
  const [s, stored, snap] = await Promise.all([
    getSeasonProfile('hitting', playerId),
    getStoredPitches('hitting', playerId),
    getSnapshotLog('hitting', playerId),
  ])
  if (!s) return <p style={{ fontSize: 14, color: '#7B7266' }}>No MLB season line for him yet.</p>

  const { contact, spray } = await getHitterContactAndSpray(playerId, s.season)
  const ps = stored?.pitches ?? []
  const all = agg(ps)
  const v = (k: string) => s.stats[k] ?? 0
  const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : '–')
  const of = (a: number, what: string, b: number, whole: string) => `${a} ${what} ÷ ${b} ${whole} = ${pct(a, b)}`
  const exits = ps.filter(p => p.desc === 'hit_into_play' && p.exit != null)

  const HOW: Record<string, [string, string | null]> = {
    avg: ['Hits ÷ at-bats.', `${v('h')} hits ÷ ${v('ab')} at-bats`],
    obp: ['(Hits + walks + hit by pitch) ÷ (at-bats + walks + hit by pitch + sac flies).', `over ${v('pa')} plate appearances`],
    slg: ['Total bases ÷ at-bats.', `over ${v('ab')} at-bats`],
    ops: ['On-base percentage + slugging percentage.', null],
    iso: ['Slugging percentage minus batting average (extra bases per at-bat).', null],
    woba: ['Weighted average of every way of reaching base, scaled to OBP.', `over ${all.den || v('pa')} plate appearances`],
    babip: ['(Hits − home runs) ÷ (at-bats − strikeouts − home runs + sac flies).', null],
    xba: ['Expected batting average from exit velocity, launch angle, and strikeouts (Baseball Savant).', null],
    xslg: ['Expected slugging from exit velocity, launch angle, and strikeouts (Baseball Savant).', null],
    xiso: ['xSLG minus xBA.', null],
    xwoba: ['Expected wOBA from contact quality plus actual walks and strikeouts (Baseball Savant).', null],
    ev: ['Average exit velocity on all tracked batted balls.', exits.length ? `${exits.length} balls in play` : null],
    maxEv: ['Highest single exit velocity recorded this season.', null],
    hh: ['Balls in play hit at 95 mph or harder ÷ balls in play.', all.bip ? of(all.hard, 'hard-hit', all.bip, 'BIP') : null],
    brl: ['Barrels ÷ balls in play (optimal exit velocity and launch angle band).', all.bbe ? of(all.brl, 'barrels', all.bbe, 'BIP') : null],
    sweet: ['Balls in play launched between 8° and 32° ÷ balls in play.', null],
    kPct: ['Strikeouts ÷ plate appearances.', all.den ? of(all.k, 'strikeouts', all.den, 'PA') : null],
    bbPct: ['Walks ÷ plate appearances.', all.den ? of(all.bb, 'walks', all.den, 'PA') : null],
    whiff: ['Swinging strikes (including foul tips) ÷ total swings.', all.sw ? of(all.wh, 'whiffs', all.sw, 'swings') : null],
    chase: ['Swings at pitches outside the strike zone ÷ pitches outside the zone.', all.out ? of(all.ch, 'chases', all.out, 'out-of-zone pitches') : null],
    batSpeed: ['Average bat speed (mph) across competitive swings (Baseball Savant).', null],
    squared: ['Share of swings achieving at least 80% of maximum possible exit velocity.', null],
    sprint: ['Average peak running speed in feet per second on competitive runs.', null],
    oaa: ['Range-based Outs Above Average compared to an average fielder on identical plays.', null],
    angle: ['Average vertical launch angle in degrees across all balls in play.', null],
    gb: ['Ground balls ÷ balls in play.', all.bip ? of(all.gb, 'ground balls', all.bip, 'BIP') : null],
    ld: ['Line drives ÷ balls in play.', all.bip ? of(all.ld, 'line drives', all.bip, 'BIP') : null],
    fb: ['Fly balls ÷ balls in play (excluding pop-ups).', all.bip ? of(all.fb, 'fly balls', all.bip, 'BIP') : null],
    pull: ['Balls hit to the pull side ÷ balls in play.', null],
    oppo: ['Balls hit to the opposite field ÷ balls in play.', null],
  }

  const measures: Measure[] = METRICS.hitting.map(m => {
    const d = s.swarms.find(x => x.key === m.key)!
    return {
      key: m.key,
      group: m.group,
      label: m.label,
      what: m.what,
      value: d.value == null ? null : m.fmt(d.value),
      league: m.fmt(d.median),
      pct: m.lowerBetter === null ? null : d.pct,
      raw: d.value,
      vals: d.vals,
      how: HOW[m.key]?.[0] ?? m.what,
      his: HOW[m.key]?.[1] ?? null,
    }
  })

  return (
    <>
      <HitterStatcastBoard
        key={playerId}
        measures={measures}
        names={s.pool}
        balls={snap?.balls ?? []}
        contact={contact}
        spray={spray}
        trends={hitterMonthlyTrends(ps)}
      />
      <p style={{ marginTop: 16, fontSize: 11, color: '#9A9083', lineHeight: 1.5 }}>
        {s.season} MLB regular season{stored ? ` through ${shortDate(stored.through)}` : ''}. Pitches, spray, and contact buckets: Baseball Savant. Percentiles are worked out here against {s.poolN} hitters with 200+ plate appearances.
      </p>
    </>
  )
}
