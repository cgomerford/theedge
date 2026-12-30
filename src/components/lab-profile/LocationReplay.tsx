'use client'

// src/components/lab-profile/LocationReplay.tsx
//
// Pro Outing Replay & Season Location Splits:
//   1. Single-outing pitch-by-pitch At-Bat Story Replay with broadcast game context (team logos, final score,
//      inning top/bot, outs indicator, base-occupancy diamond, batter headshot & club) + numbered pitch sequence.
//   2. Separate Season Location Splits section explaining WHY pitches cluster in each area by catcher,
//      pace between pitches, pitch count, runners, and times through the order.

import { useEffect, useMemo, useState } from 'react'
import { C } from '@/components/team/ui'
import { Headshot } from '@/components/home/Logo'
import { pitchColor, teamLogoUrl } from '@/lib/mlb'
import { MLB_TEAMS } from '@/lib/teams'
import type { LocationData } from '@/lib/lab-profile/location'
import { inZone, isSwing, isWhiff, median, miss, share, type LocPitch } from './locationMath'
import { Heat, Seg, ShowMath, ZoneFrame, mean, one, spreadOf, zoneBounds } from './locationUi'

const WINDOW = 15
const BLUE_DEEP = '#1D4ED8'

const CALL_LABEL: Record<string, string> = {
  called_strike: 'Called strike',
  ball: 'Ball',
  blocked_ball: 'Ball in dirt',
  foul: 'Foul',
  swinging_strike: 'Swing & miss',
  swinging_strike_blocked: 'Swing & miss',
  foul_tip: 'Foul tip',
  hit_into_play: 'In play',
  hit_by_pitch: 'Hit batter',
}

// Savant occasionally uses legacy abbreviations (AZ, CWS, WSH, OAK/ATH)
const TEAM_ALIAS: Record<string, string> = { AZ: 'ARI', OAK: 'ATH', CHW: 'CWS', KCR: 'KC', SDP: 'SD', SFG: 'SF', TBR: 'TB', WSN: 'WSH' }
const teamByAbbr = (abbr: string | null | undefined) => {
  if (!abbr) return null
  const u = TEAM_ALIAS[abbr.toUpperCase()] ?? abbr.toUpperCase()
  return MLB_TEAMS.find(t => t.abbrev === u) ?? null
}

const prettyEvent = (ev: string) => {
  const t = ev.replace(/_/g, ' ')
  return t[0].toUpperCase() + t.slice(1)
}

const spotWords = (p: LocPitch, throws: 'L' | 'R') => {
  const arm = throws === 'R' ? -1 : 1
  const vW = p.v > 5 ? 'High' : p.v < -5 ? 'Low' : 'Mid'
  const hW = p.x * arm > 4.5 ? 'arm side' : p.x * arm < -4.5 ? 'glove side' : 'middle'
  return `${vW}, ${hW}`
}

const signed = (v: number | null, d = 1, unit = '') => {
  if (v == null) return '-'
  const abs = Math.abs(v).toFixed(d)
  if (Number(abs) === 0) return 'level'
  return `${v > 0 ? '+' : '-'}${abs}${unit}`
}

/** Compact SVG diamond showing occupied bases (bitmask: 1=1B, 2=2B, 4=3B). */
function BaseDiamond({ bases }: { bases: number }) {
  const on1 = (bases & 1) !== 0
  const on2 = (bases & 2) !== 0
  const on3 = (bases & 4) !== 0
  return (
    <svg width={36} height={28} viewBox="0 0 36 28" aria-label={`Runners: ${bases === 0 ? 'bases empty' : [on1 && '1st', on2 && '2nd', on3 && '3rd'].filter(Boolean).join(', ')}`}>
      {/* 2B */}
      <rect x={14.5} y={2.5} width={7} height={7} transform="rotate(45 18 6)" fill={on2 ? BLUE_DEEP : C.card} stroke={on2 ? BLUE_DEEP : C.lineStrong} strokeWidth={1.3} />
      {/* 3B */}
      <rect x={5.5} y={11.5} width={7} height={7} transform="rotate(45 9 15)" fill={on3 ? BLUE_DEEP : C.card} stroke={on3 ? BLUE_DEEP : C.lineStrong} strokeWidth={1.3} />
      {/* 1B */}
      <rect x={23.5} y={11.5} width={7} height={7} transform="rotate(45 27 15)" fill={on1 ? BLUE_DEEP : C.card} stroke={on1 ? BLUE_DEEP : C.lineStrong} strokeWidth={1.3} />
    </svg>
  )
}

/** Compact team logo + abbreviation mark. */
function ClubBadge({ abbr, score }: { abbr: string; score?: number | null }) {
  const team = teamByAbbr(abbr)
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 800, fontSize: 12.5, color: C.ink }}>
      {team && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={teamLogoUrl(team.id)} alt="" width={18} height={18} style={{ objectFit: 'contain', flexShrink: 0 }} />
      )}
      <span>{team?.abbrev ?? abbr}</span>
      {score != null && <b style={{ fontSize: 14, marginLeft: 2 }}>{score}</b>}
    </span>
  )
}

/** Plain-English explanation of WHY pitches move to a given area in each season split. */
function whyInArea(
  splitTitle: string,
  label: string,
  inZ: number | null,
  chasePct: number | null,
  dv: number | null,
  ds: number | null,
): string {
  const vDir = dv != null && Math.abs(dv) >= 0.7 ? (dv > 0 ? 'elevated' : 'kept lower') : null
  const hDir = ds != null && Math.abs(ds) >= 0.7 ? (ds > 0 ? 'arm-side' : 'glove-side') : null
  const whereCue = [vDir, hDir].filter(Boolean).join(' and ')

  if (splitTitle === 'Catcher') {
    return whereCue
      ? `Target and receiving profile pulls pitches ${whereCue}${inZ != null ? ` (${inZ.toFixed(0)}% in zone)` : ''}.`
      : `Tracks closely with his standard target height and zone rate (${one(inZ, '%')}).`
  }
  if (splitTitle === 'Runners') {
    if (label === 'Scoring position') {
      return `With runs on base he nibbles off the plate (${one(inZ, '%')} in zone${chasePct != null ? `, ${chasePct.toFixed(0)}% chase` : ''}) to avoid heart damage${whereCue ? `, working ${whereCue}` : ''}.`
    }
    if (label === 'Runner on 1st') {
      return `Out of the stretch, pitch height often shifts${whereCue ? ` (${whereCue})` : ''} while looking for double-play grounders.`
    }
    return `Bases empty allows attack mode in the zone (${one(inZ, '%')} strikes in zone) to get ahead early.`
  }
  if (splitTitle === 'Time between pitches') {
    if (label.startsWith('Fast')) {
      return `Fast rhythm usually comes with bases empty and good command (${one(inZ, '%')} in zone).`
    }
    if (label.startsWith('Slow')) {
      return `Longer pauses cluster in high-leverage or runners-on spots, driving more expansion off the edges (${one(inZ, '%')} in zone).`
    }
    return `Standard game cadence; location stays near his baseline${whereCue ? ` (${whereCue})` : ''}.`
  }
  if (splitTitle === 'Pitch count') {
    if (label.includes('1-30')) return `Fresh arm early in outings: establishing fastballs in the zone (${one(inZ, '%')}).`
    if (label.includes('91+') || label.includes('61-90')) {
      return `Late-outing fatigue and third-time matchups push pitches ${whereCue ?? 'off the edges'} (${one(inZ, '%')} in zone).`
    }
    return `Middle innings: settled rhythm with ${one(inZ, '%')} in zone${whereCue ? `, leaning ${whereCue}` : ''}.`
  }
  // Times through order
  if (label.startsWith('1st')) return `First look through the lineup: attacking the zone (${one(inZ, '%')}) to set up later at-bats.`
  if (label.startsWith('3rd')) {
    return `Hitters have seen his mix twice, so he expands off the plate (${one(inZ, '%')} in zone${chasePct != null ? `, ${chasePct.toFixed(0)}% chase` : ''}) to avoid squared-up contact.`
  }
  return `Second pass through the order: mixing offspeed off the corners${whereCue ? ` (${whereCue})` : ''}.`
}

export default function LocationReplay({ ps, data }: { ps: LocPitch[]; data: LocationData }) {
  const outings = useMemo(() => {
    const by = new Map<string, LocPitch[]>()
    for (const p of data.pitches) {
      if (!by.has(p.d)) by.set(p.d, [])
      by.get(p.d)!.push(p)
    }
    return [...by]
      .map(([d, rows]) => {
        const sorted = [...rows].sort((a, b) => (a.np ?? 0) - (b.np ?? 0))
        const meta = data.games?.[d]
        const opp = sorted.find(p => p.bteam)?.bteam ?? sorted.find(p => p.opp)?.opp ?? null
        return { d, opp, meta, rows: sorted }
      })
      .sort((a, b) => (a.d < b.d ? 1 : -1))
  }, [data])

  const [date, setDate] = useState(outings[0].d)
  const [at, setAt] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [split, setSplit] = useState('Catcher')

  const outing = outings.find(o => o.d === date) ?? outings[0]
  const rows = outing.rows
  const n = rows.length
  const here = Math.max(1, Math.min(at, n))
  const activePlay = playing && here < n

  useEffect(() => {
    if (!activePlay) return
    const t = setTimeout(() => {
      if (here + 1 >= n) setPlaying(false)
      setAt(here + 1)
    }, 650)
    return () => clearTimeout(t)
  }, [activePlay, here, n])

  const cur = rows[here - 1]
  const curBf = cur?.bf
  const abAll = useMemo(
    () => (curBf != null ? rows.filter(p => p.bf === curBf) : cur ? [cur] : []),
    [rows, curBf, cur],
  )
  const abSoFar = abAll.filter(p => (p.np ?? 0) <= (cur?.np ?? 0))
  const priorOuting = rows.slice(0, Math.max(0, here - abSoFar.length))
  const abFinished = abSoFar.length === abAll.length && !!cur?.ev

  const stepAb = (dir: -1 | 1) => {
    setPlaying(false)
    if (curBf == null) {
      setAt(Math.max(1, Math.min(n, here + dir)))
      return
    }
    const target = rows.find(p => p.bf === curBf + dir)
    if (!target) return
    const idx = rows.indexOf(target)
    if (idx >= 0) setAt(idx + 1)
  }

  // Rolling 15-pitch command & velocity check vs season baseline
  const recent = rows.slice(Math.max(0, here - WINDOW), here)
  const all = data.pitches
  const h = mean(rows.map(p => p.h))!
  const avgOf = (list: LocPitch[], f: (p: LocPitch) => number | null | undefined) =>
    mean(list.map(f).filter((v): v is number => v != null))

  const mainMap = data.pitches.reduce((m, p) => m.set(p.t, (m.get(p.t) ?? 0) + 1), new Map<string, number>())
  const topCode = [...mainMap].sort((a, b) => b[1] - a[1])[0][0]
  const topName = data.names[topCode] ?? topCode
  const mainRecent = rows.slice(0, here).filter(p => p.t === topCode).slice(-8)
  const mainAll = all.filter(p => p.t === topCode)

  const winMiss = median(recent.map(miss))
  const seaMiss = median(all.map(miss))
  const winZone = share(recent, inZone)
  const seaZone = share(all, inZone)
  const winVelo = avgOf(mainRecent, p => p.velo)
  const seaVelo = avgOf(mainAll, p => p.velo)
  const winRelz = avgOf(mainRecent, p => p.relz)
  const seaRelz = avgOf(mainAll, p => p.relz)

  const replayBounds = zoneBounds(rows, h, { minX: 28, minDown: Math.max(h + 15, 28), minUp: Math.max(h + 13, 26), pad: 3.5 })
  const clampX = (x: number) => Math.max(replayBounds.x0 + 1, Math.min(replayBounds.x1 - 1, x))
  const clampY = (v: number) => -Math.max(replayBounds.v0 + 1, Math.min(replayBounds.v1 - 1, v))
  const worstMiss = Math.max(20, ...rows.map(miss))

  // Season-wide situational splits (separate from the single outing above)
  const armSide = data.throws === 'R' ? -1 : 1
  const seasonMx = mean(ps.map(p => p.x)) ?? 0
  const seasonMv = mean(ps.map(p => p.v)) ?? 0

  const splits: { title: string; groups: [string, (p: LocPitch) => boolean][] }[] = [
    {
      title: 'Catcher',
      groups: [...new Set(ps.map(p => p.c).filter((c): c is number => !!c))]
        .map(c => [data.catchers[c] ?? `Catcher ${c}`, (p: LocPitch) => p.c === c] as [string, (p: LocPitch) => boolean])
        .sort((a, b) => ps.filter(b[1]).length - ps.filter(a[1]).length),
    },
    {
      title: 'Runners',
      groups: [
        ['Bases empty', p => p.on === 0],
        ['Runner on 1st', p => p.on === 1],
        ['Scoring position', p => p.on === 2],
      ],
    },
    {
      title: 'Time between pitches',
      groups: [
        ['Fast (<18 s)', p => p.gap != null && p.gap < 18],
        ['Steady (18-24 s)', p => p.gap != null && p.gap >= 18 && p.gap < 24],
        ['Slow (24+ s)', p => p.gap != null && p.gap >= 24],
      ],
    },
    {
      title: 'Pitch count',
      groups: [
        ['Pitches 1-30', p => (p.np ?? 0) <= 30],
        ['Pitches 31-60', p => (p.np ?? 0) > 30 && (p.np ?? 0) <= 60],
        ['Pitches 61-90', p => (p.np ?? 0) > 60 && (p.np ?? 0) <= 90],
        ['Pitch 91+', p => (p.np ?? 0) > 90],
      ],
    },
    {
      title: 'Times through order',
      groups: [
        ['1st time', p => p.tto === 1],
        ['2nd time', p => p.tto === 2],
        ['3rd time+', p => (p.tto ?? 0) >= 3],
      ],
    },
  ]

  const activeSplit = splits.find(s => s.title === split) ?? splits[0]
  const groups = activeSplit.groups
    .map(([label, test]) => {
      const own = ps.filter(test)
      const outZ = own.filter(p => !inZone(p))
      const sw = own.filter(p => isSwing(p.r))
      const mx = mean(own.map(p => p.x))
      const mv = mean(own.map(p => p.v))
      return {
        label,
        own,
        inZ: share(own, inZone),
        chasePct: outZ.length >= 10 ? (100 * outZ.filter(p => isSwing(p.r)).length) / outZ.length : null,
        whiffPct: sw.length >= 10 ? (100 * sw.filter(p => isWhiff(p.r)).length) / sw.length : null,
        medMiss: median(own.map(miss)),
        dv: mv == null ? null : mv - seasonMv,
        ds: mx == null ? null : (mx - seasonMx) * armSide,
      }
    })
    .filter(g => g.own.length > 0)

  const splitStory = (() => {
    const solid = groups.filter(g => g.own.length >= 30)
    if (solid.length < 2) {
      return `Not enough pitches across multiple ${activeSplit.title.toLowerCase()} groups yet to compare location shifts reliably.`
    }
    const a = solid[0]
    const b = solid[solid.length - 1]
    const zDiff = a.inZ != null && b.inZ != null ? b.inZ - a.inZ : null
    const vDiff = a.dv != null && b.dv != null ? b.dv - a.dv : null
    const mDiff = a.medMiss != null && b.medMiss != null ? b.medMiss - a.medMiss : null
    if (activeSplit.title === 'Catcher') {
      return `With ${a.label} (${a.own.length} pitches), he works in the zone ${one(a.inZ, '%')} (median miss ${one(a.medMiss, ' in')}) vs ${one(b.inZ, '%')} with ${b.label} (${b.own.length} pitches)${vDiff != null && Math.abs(vDiff) >= 0.6 ? `. Pitches finish ${Math.abs(vDiff).toFixed(1)} in ${vDiff > 0 ? 'higher' : 'lower'} with ${b.label}.` : '.'}`
    }
    return `From ${a.label.toLowerCase()} to ${b.label.toLowerCase()}: in-zone rate shifts from ${one(a.inZ, '%')} to ${one(b.inZ, '%')}${zDiff != null ? ` (${signed(zDiff, 0, ' pts')})` : ''}, and typical miss moves from ${one(a.medMiss, ' in')} to ${one(b.medMiss, ' in')}${mDiff != null && Math.abs(mDiff) >= 0.5 ? ` (${mDiff > 0 ? 'loosens' : 'tightens'} by ${Math.abs(mDiff).toFixed(1)} in)` : ''}.`
  })()

  const meta = outing.meta
  const batTeam = cur?.bteam ?? outing.opp ?? null
  const basesMask = cur?.bases ?? (cur?.on === 2 ? 2 : cur?.on === 1 ? 1 : 0)

  return (
    <>
      {/* 1. SINGLE-OUTING PITCH-BY-PITCH AT-BAT STORY REPLAY */}
      <div className="lo-row">
        <label className="lo-pickgame">
          Outing
          <select
            value={date}
            onChange={e => {
              setDate(e.target.value)
              setAt(1)
              setPlaying(false)
            }}
          >
            {outings.map(o => (
              <option key={o.d} value={o.d}>
                {o.d}
                {o.meta ? ` · ${o.meta.away} ${o.meta.awayScore ?? ''} @ ${o.meta.home} ${o.meta.homeScore ?? ''}` : o.opp ? ` vs ${o.opp}` : ''} ({o.rows.length} pitches)
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="lo-play"
          onClick={() => {
            if (here >= n) setAt(1)
            setPlaying(p => !p)
          }}
        >
          {playing ? 'Pause' : 'Play outing'}
        </button>
        <button type="button" className="lo-step" onClick={() => stepAb(-1)} disabled={here <= 1}>
          Prev batter
        </button>
        <button type="button" className="lo-step" onClick={() => stepAb(1)} disabled={here >= n}>
          Next batter
        </button>
      </div>

      {/* Outing timeline scrubber */}
      <div className="lo-reel">
        <svg viewBox={`0 0 ${Math.max(1, n)} 40`} preserveAspectRatio="none" aria-hidden>
          {abAll.length > 0 && <rect x={rows.indexOf(abAll[0])} width={abAll.length} height={40} fill={C.blueTint} />}
          {rows.map((p, i) => (
            <rect
              key={i}
              x={i + 0.15}
              y={40 - (36 * miss(p)) / worstMiss}
              width={0.7}
              height={(36 * miss(p)) / worstMiss}
              fill={pitchColor(p.t)}
              opacity={i < here ? 1 : 0.22}
            />
          ))}
        </svg>
        <input
          type="range"
          min={1}
          max={n}
          value={here}
          onChange={e => {
            setAt(Number(e.target.value))
            setPlaying(false)
          }}
          aria-label="Scrub through outing pitches"
        />
      </div>

      <div className="lo-replay">
        {/* Left: Numbered pitch sequence on full-pitch strike zone */}
        <figure>
          <svg viewBox={replayBounds.viewBox} role="img" aria-label={`At-bat sequence through pitch ${here}`}>
            <ZoneFrame h={h} bounds={replayBounds} throws={data.throws} />
            {priorOuting.map((p, i) => (
              <circle key={`old-${i}`} cx={clampX(p.x)} cy={clampY(p.v)} r={0.9} fill={C.stone} fillOpacity={0.22} pointerEvents="none" />
            ))}
            {abSoFar.length > 1 && (
              <polyline
                fill="none"
                stroke={BLUE_DEEP}
                strokeOpacity={0.45}
                strokeWidth={0.65}
                strokeDasharray="1.4 1.2"
                points={abSoFar.map(p => `${clampX(p.x)},${clampY(p.v)}`).join(' ')}
                pointerEvents="none"
              />
            )}
            {abSoFar.map((p, i) => {
              const px = clampX(p.x)
              const py = clampY(p.v)
              const isLast = i === abSoFar.length - 1
              return (
                <g key={`ab-${p.np ?? i}`} pointerEvents="none">
                  {isLast && <circle cx={px} cy={py} r={3.8} fill="none" stroke={C.ink} strokeWidth={0.55} />}
                  <circle cx={px} cy={py} r={isLast ? 2.6 : 2.1} fill={pitchColor(p.t)} stroke={C.card} strokeWidth={0.45} />
                  <text x={px} y={py + 0.9} textAnchor="middle" fontSize={2.4} fontWeight={800} fill="#FFFFFF">
                    {i + 1}
                  </text>
                </g>
              )
            })}
          </svg>
          <figcaption>
            Numbered dots trace this plate appearance in order (1, 2, 3...) over faint earlier pitches from the same game.
          </figcaption>
        </figure>

        {/* Right: Broadcast Game Bug + Batter Identity + Play-by-Play Sequence + Rolling Fatigue */}
        <div className="lo-side">
          {cur && (
            <div className="lo-ab-card">
              {/* Broadcast Game Bug: teams, final score, inning top/bot, outs, base diamond */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                  padding: '8px 10px',
                  background: C.soft,
                  border: `1px solid ${C.line}`,
                  borderRadius: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {meta ? (
                    <>
                      <ClubBadge abbr={meta.away} score={meta.awayScore} />
                      <span style={{ fontSize: 11, color: C.faint, fontWeight: 700 }}>@</span>
                      <ClubBadge abbr={meta.home} score={meta.homeScore} />
                      {meta.awayScore != null && <span style={{ fontSize: 10, color: C.faint, fontWeight: 700 }}>FINAL</span>}
                    </>
                  ) : batTeam ? (
                    <ClubBadge abbr={batTeam} />
                  ) : null}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ textAlign: 'right', lineHeight: 1.2 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: C.ink }}>
                      {cur.tb === 'T' ? 'Top' : cur.tb === 'B' ? 'Bot' : 'Inn'} {cur.inn ?? '-'}
                    </div>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 2 }} aria-label={`${cur.outs ?? 0} outs`}>
                      <span style={{ fontSize: 10, color: C.mute, fontWeight: 700 }}>OUT</span>
                      {[0, 1, 2].map(o => (
                        <span
                          key={o}
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            background: cur.outs != null && o < cur.outs ? BLUE_DEEP : C.lineStrong,
                            display: 'inline-block',
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <BaseDiamond bases={basesMask} />
                </div>
              </div>

              {/* Batter headshot + club + count header */}
              <div className="lo-ab-head" style={{ alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {cur.bid != null && <Headshot id={cur.bid} name={cur.bat ?? 'Batter'} size={42} />}
                  <div>
                    <b style={{ display: 'block', lineHeight: 1.2 }}>
                      {cur.bat ? cur.bat : cur.bf != null ? `Batter #${cur.bf}` : 'Batter'}
                    </b>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                      {batTeam && <ClubBadge abbr={batTeam} />}
                      <span>{cur.s}HB</span>
                      {cur.tto != null && <span>· {cur.tto === 1 ? '1st' : cur.tto === 2 ? '2nd' : `${cur.tto}th`} look</span>}
                    </span>
                  </div>
                </div>
                <span style={{ textAlign: 'right' }}>
                  Count <b style={{ color: C.ink }}>{cur.b}-{cur.k}</b> · Pitch {here}/{n}
                </span>
              </div>

              <ol className="lo-ab-seq">
                {abSoFar.map((p, i) => {
                  const isCur = i === abSoFar.length - 1
                  return (
                    <li key={p.np ?? i} className={isCur ? 'cur' : undefined}>
                      <span className="lo-ab-num" style={{ background: pitchColor(p.t) }}>
                        {i + 1}
                      </span>
                      <span className="lo-ab-cnt">
                        {p.b}-{p.k}
                      </span>
                      <span>
                        {data.names[p.t] ?? p.t}
                        {p.velo != null ? ` ${p.velo.toFixed(1)}` : ''} · {spotWords(p, data.throws)}
                      </span>
                      <span className="lo-ab-res">{CALL_LABEL[p.r] ?? prettyEvent(p.r)}</span>
                    </li>
                  )
                })}
              </ol>

              {abFinished && cur.ev && <p className="lo-ab-end">Play result: {prettyEvent(cur.ev)}</p>}
            </div>
          )}

          {/* Clean 4-cell fatigue & command comparison */}
          <div className="lo-fat">
            <div>
              <b>{one(winZone, '%')}</b>
              <span>In-zone (last {recent.length})</span>
              <small>
                Season {one(seaZone, '%')} ({signed(winZone != null && seaZone != null ? winZone - seaZone : null, 0, ' pts')})
              </small>
            </div>
            <div>
              <b>{one(winMiss, ' in')}</b>
              <span>Median miss (last {recent.length})</span>
              <small>
                Season {one(seaMiss, ' in')} ({signed(winMiss != null && seaMiss != null ? winMiss - seaMiss : null, 1, ' in')})
              </small>
            </div>
            <div>
              <b>{winVelo == null ? '-' : `${winVelo.toFixed(1)} mph`}</b>
              <span>{topName} speed</span>
              <small>
                Season {seaVelo == null ? '-' : `${seaVelo.toFixed(1)}`} ({signed(winVelo != null && seaVelo != null ? winVelo - seaVelo : null, 1)})
              </small>
            </div>
            <div>
              <b>{winRelz == null ? '-' : `${winRelz.toFixed(2)} ft`}</b>
              <span>{topName} release height</span>
              <small>
                Season {seaRelz == null ? '-' : `${seaRelz.toFixed(2)} ft`} ({signed(winRelz != null && seaRelz != null ? (winRelz - seaRelz) * 12 : null, 1, ' in')})
              </small>
            </div>
          </div>
        </div>
      </div>

      {/* 2. SEPARATE SEASON-WIDE SITUATIONAL SPLITS (WITH "WHY" EXPLANATIONS) */}
      <div className="lo-split-sec">
        <div>
          <h2 style={{ fontSize: 17 }}>Season location splits: why pitches shift by situation</h2>
          <p className="lo-note" style={{ marginTop: 4 }}>
            Across all {ps.length.toLocaleString()} pitches matching the top filters (separate from the single game above): compare how catchers, base situations, pace, pitch count, and times through the order change where he throws and why.
          </p>
        </div>

        <Seg label="Season split" value={split} options={splits.map(s => [s.title, s.title])} onChange={setSplit} />
        <p className="lo-story">{splitStory}</p>

        {!groups.length ? (
          <p className="lo-note">No pitches recorded for this split.</p>
        ) : (
          <div className="lo-strip">
            {groups.map(g => {
              const ring = spreadOf(g.own)
              const thin = g.own.length < 30
              const gh = mean(g.own.map(p => p.h))!
              const gb = zoneBounds(g.own, gh, { minX: 24, minDown: Math.max(gh + 14, 24), minUp: Math.max(gh + 12, 22), pad: 3 })
              const shiftTxt =
                g.dv != null && g.ds != null && (Math.abs(g.dv) >= 0.4 || Math.abs(g.ds) >= 0.4)
                  ? `${Math.abs(g.dv).toFixed(1)} in ${g.dv >= 0 ? 'higher' : 'lower'} · ${Math.abs(g.ds).toFixed(1)} in ${g.ds >= 0 ? 'arm' : 'glove'}`
                  : 'Near season average spot'
              const reason = whyInArea(activeSplit.title, g.label, g.inZ, g.chasePct, g.dv, g.ds)
              return (
                <figure key={g.label} style={{ opacity: thin ? 0.55 : 1, textAlign: 'left' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6, marginBottom: 4 }}>
                    <h4 style={{ margin: 0 }}>{g.label}</h4>
                    <small style={{ margin: 0 }}>{g.own.length} pitches</small>
                  </div>
                  <svg viewBox={gb.viewBox} aria-hidden>
                    <Heat points={g.own} bounds={gb} resolution={72} />
                    <ZoneFrame h={gh} thirds={false} bounds={gb} />
                    {ring && <circle cx={ring.mx} cy={-ring.mv} r={ring.r} fill="none" stroke={C.ink} strokeWidth={0.65} />}
                  </svg>
                  <dl>
                    <div>
                      <dt>In zone</dt>
                      <dd>{one(g.inZ, '%')}</dd>
                    </div>
                    <div>
                      <dt>Chase%</dt>
                      <dd>{one(g.chasePct, '%')}</dd>
                    </div>
                    <div>
                      <dt>Miss</dt>
                      <dd>{one(g.medMiss, ' in')}</dd>
                    </div>
                  </dl>
                  <small style={{ fontWeight: 700, color: C.blueText, textAlign: 'center' }}>{shiftTxt}</small>
                  <p style={{ margin: '6px 0 0', fontSize: 11.5, color: C.body, lineHeight: 1.4 }}>{reason}</p>
                </figure>
              )
            })}
          </div>
        )}

        <ShowMath>
          <p>
            Single-outing rolling metrics compare the last {WINDOW} pitches to his full-season average; speed and release height isolate his primary pitch ({topName}). Season splits evaluate all filtered pitches; vertical and arm/glove offsets measure each group&apos;s average landing point minus his overall filtered average.
          </p>
        </ShowMath>
      </div>
    </>
  )
}
