'use client'

// src/components/lab-profile/OverviewSections.tsx
//
// Below the first screen of the pitcher Overview (George's picks from mockups/overview-own-dna.html, 2026-12-22): left and right handed hitters
// (plan by count beside two zone maps), actual against expected, and where each pitch goes compared with the league. Styles: OverviewBoard.
import { useState, type DOMAttributes, type PointerEvent } from 'react'
import { C } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { ZONES13, zone13Name, type Zone13 } from '@/lib/lab-profile/zone13'
import type { LeagueGap, Side, SidePlan, Spot } from '@/lib/lab-profile/overview'   // types only
import type { SeasonProfile } from '@/lib/lab-profile/data'                        // types only

/** The same two sections serve both labs; only the words change. `side` is always the opponent's. */
type Role = 'pitching' | 'hitting'
const WORDS = {
  pitching: { title: 'Left and right handed hitters', side: { L: 'Left-handed hitters', R: 'Right-handed hitters' }, where: 'Where he goes', plan: 'His plan', opp: 'HB', all: 'All hitters', by: 'By hitter side', to: 'to this side', share: 'Share of his pitches in each column', whiff: 'Whiff% = swings that missed',
    count: { first: 'First pitch', behind: 'He’s ahead', even: 'Even', ahead: 'Hitter’s ahead', two: 'Two strikes' } },
  hitting: { title: 'Left and right handed pitchers', side: { L: 'Left-handed pitchers', R: 'Right-handed pitchers' }, where: 'Where they throw it', plan: 'How they pitch him', opp: 'HP', all: 'All pitchers', by: 'By pitcher hand', to: 'from this hand', share: 'Share of the pitches he saw in each column', whiff: 'Whiff% = his swings that missed',
    count: { first: 'First pitch', behind: 'He’s behind', even: 'Even', ahead: 'He’s ahead', two: 'Two strikes' } },
} as const satisfies Record<Role, unknown>
const p0 = (v: number) => (v > 0 && v < 0.005 ? '<1%' : `${Math.round(v * 100)}%`)
const f2 = (v: number) => v.toFixed(2)
const f3 = (v: number) => (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, '')

export function Splits({ plans, codes, role }: { plans: SidePlan[]; codes: string[]; role: Role }) {
  const w = WORDS[role]
  const [hover, setHover] = useState<string | null>(null), [held, setHeld] = useState<string | null>(null)
  const on = hover ?? held
  // One frame for both maps, wide enough for the widest outline, so nothing is cut off and the two stay to scale.
  const xy = plans.flatMap(p => p.spots.flatMap(x => (x.shape[0].match(/-?\d+ -?\d+/g) ?? []).map(q => q.split(' ').map(Number))))
  const xs = xy.map(q => q[0]).concat(90, 310), ys = xy.map(q => q[1]).concat(45, 396)
  const x0 = Math.min(...xs) - 8, y0 = Math.min(...ys) - 8, frame = `${x0} ${y0} ${Math.max(...xs) + 8 - x0} ${Math.max(...ys) + 8 - y0}`
  // Hover shows one pitch; a tap or click holds it.
  const pick = (c: string) => ({ onPointerEnter: (e: PointerEvent) => { if (e.pointerType === 'mouse') setHover(c) }, onPointerLeave: () => setHover(null), onClick: () => setHeld(held === c ? null : c) })
  return (
    <>
      <h3 className="ov-h">{w.title}</h3>
      <div className="ov-split">
        <section className="ov-card">
          <div className="ov-head"><h4>{w.where}</h4><span className="ov-hint">Hover or tap a pitch to see it alone</span></div>
          <div className="ov-maps">{plans.map(p => {
            const s = on ? p.spots.find(x => x.code === on) : undefined
            return (
              <figure key={p.side}>
                <figcaption>{w.side[p.side]}<small>{p.n.toLocaleString('en-US')} pitches</small></figcaption>
                <Zone frame={frame} spots={p.spots} on={on} pick={pick} label={`${w.side[p.side]}, catcher's view`} />
                <div className="ov-read" aria-live="polite">{!on ? null : s
                  ? <><b>{p0(s.share)} {pitchLabel(on).toLowerCase()}</b><small>1 standard deviation: {Math.round(s.sx * 12)} in across, {Math.round(s.sz * 12)} in up and down</small></>
                  : <small>Under 30 {pitchLabel(on).toLowerCase()}s {w.to}</small>}</div>
              </figure>)
          })}</div>
          <div className="ov-picks">{codes.map(c => <button key={c} type="button" aria-pressed={held === c} className={on && on !== c ? 'off' : undefined} {...pick(c)} onFocus={() => setHover(c)} onBlur={() => setHover(null)}><i style={{ background: pitchColor(c) }} />{pitchLabel(c)}</button>)}</div>
          <p className="ov-src">Catcher&apos;s view. Each shape holds the tightest half of that pitch&apos;s locations. Picked alone: darkest = the tightest quarter, palest edge = 8 in 10. Under 30 pitches {role === 'pitching' ? 'to a side' : 'from a hand'}: left out.</p>
        </section>
        <PlanTable plans={plans} codes={codes} role={role} />
      </div>
    </>
  )
}

const SEG = ['all', 'L', 'R'] as const
const SWING_MIN = 10, COUNT_MIN = 30

/** One table for both questions: how the mix changes by the hitter's side, and by the count. */
function PlanTable({ plans, codes, role }: { plans: SidePlan[]; codes: string[]; role: Role }) {
  const w = WORDS[role], short: Record<string, string> = w.count
  const [side, setSide] = useState<'all' | Side>('all')
  const used = plans.filter(p => side === 'all' || p.side === side)
  const sum = (f: (p: SidePlan) => number, from = used) => from.reduce((t, p) => t + f(p), 0)
  const thrown = (p: SidePlan, c: string) => p.counts.reduce((t, r) => t + (r.by[c] ?? 0), 0)
  const total = (p: SidePlan) => p.counts.reduce((t, r) => t + r.n, 0)
  type Col = { key: string; label: string; n: number; share: (c: string) => number | null }
  const col = (key: string, label: string, n: number, mine: (c: string) => number): Col => ({ key, label, n, share: c => (n ? mine(c) / n : null) })
  const hands = plans.map(p => col(p.side, `vs ${p.side}${w.opp}`, total(p), c => thrown(p, c)))
  const counts = plans[0].counts.map((r, i) => col(r.key, short[r.key] ?? r.label, sum(p => p.counts[i].n), c => sum(p => p.counts[i].by[c] ?? 0)))
  const top = new Map([...hands, ...counts].map(k => [k.key, Math.max(0, ...codes.map(c => k.share(c) ?? 0))]))
  const cell = (k: Col, c: string, extra = '') => {
    const v = k.share(c), lead = v != null && v > 0 && v === top.get(k.key)
    return <td key={k.key} className={`${extra}${k.n < COUNT_MIN ? ' thin' : ''}`}><span className={lead ? 'v lead' : 'v'}>{v ? p0(v) : '–'}</span></td>
  }
  return (
    <section className="ov-card">
      <div className="ov-head"><h4>{w.plan}</h4>
        <div className="ov-seg" role="group" aria-label="Who the count columns hold">{SEG.map(k => <button key={k} type="button" aria-pressed={side === k} onClick={() => setSide(k)}>{k === 'all' ? w.all : `vs ${k}${w.opp}`}</button>)}</div>
      </div>
      <div className="ov-ptw">
        <table className="ov-pt">
          <thead>
            <tr className="grp"><th /><th colSpan={2} scope="colgroup">{w.by}</th><th colSpan={counts.length} scope="colgroup" className="sep">By count · {side === 'all' ? w.all.toLowerCase() : `vs ${side}${w.opp}`}</th><th className="sep" /></tr>
            <tr><th scope="col">Pitch</th>{hands.map(k => <th key={k.key} scope="col">{k.label}</th>)}{counts.map((k, i) => <th key={k.key} scope="col" className={i ? undefined : 'sep'}>{k.label}</th>)}<th scope="col" className="sep">Whiff%</th></tr>
          </thead>
          <tbody>{codes.map(c => {
            const sw = sum(p => p.swings[c]?.sw ?? 0), miss = sum(p => p.swings[c]?.miss ?? 0)
            return (
              <tr key={c}>
                <th scope="row"><i style={{ background: pitchColor(c) }} />{pitchLabel(c)}</th>
                {hands.map(k => { const v = k.share(c) ?? 0; return (
                  <td key={k.key} className="mix"><span className={v > 0 && v === top.get(k.key) ? 'v lead' : 'v'}>{v ? p0(v) : '–'}</span><u><i style={{ width: `${(v / (top.get(k.key) || 1)) * 100}%`, background: pitchColor(c) }} /></u></td>) })}
                {counts.map((k, i) => cell(k, c, i ? '' : 'sep'))}
                <td className="sep">{sw >= SWING_MIN ? <span className="v">{p0(miss / sw)}</span> : <span className="v none">–</span>}</td>
              </tr>)
          })}</tbody>
          <tfoot><tr><th scope="row">Pitches</th>{hands.map(k => <td key={k.key}>{k.n.toLocaleString('en-US')}</td>)}{counts.map((k, i) => <td key={k.key} className={i ? undefined : 'sep'}>{k.n.toLocaleString('en-US')}</td>)}<td className="sep" /></tr></tfoot>
        </table>
      </div>
      <p className="ov-src">{w.share}; the most used is highlighted. Two strikes holds every two-strike count and the other counts leave those out. {w.whiff}, shown from {SWING_MIN} swings. Columns under {COUNT_MIN} pitches are faded.</p>
    </section>
  )
}

type Pick = (c: string) => DOMAttributes<Element>

function Zone({ frame, spots, on, pick, label }: { frame: string; spots: Spot[]; on: string | null; pick: Pick; label: string }) {
  const X = (v: number) => 200 + v * 120, Y = (v: number) => 440 - v * 110   // the same scale the outlines were drawn with
  return (
    <svg viewBox={frame} width="100%" role="img" aria-label={label}>
      <path d={`M${X(-0.7)} 366H${X(0.7)}V378L200 394L${X(-0.7)} 378Z`} fill="none" stroke={C.stone} />
      {spots.map(s => {
        const col = pitchColor(s.code), alone = on === s.code
        return (
          <g key={s.code} {...pick(s.code)} style={{ opacity: on && !alone ? 0 : 1, pointerEvents: on && !alone ? 'none' : 'auto', transition: 'opacity .25s', cursor: 'pointer' }}>
            {alone ? [0.18, 0.28, 0.45, 0.8].map((o, i) => <path key={i} d={s.shape[i]} fill={col} fillOpacity={o} fillRule="evenodd" />)
              : <path d={s.shape[2]} fill={col} fillOpacity={0.2} fillRule="evenodd" stroke={col} strokeWidth={2.5} strokeLinejoin="round" />}
          </g>)
      })}
      <rect x={X(-0.83)} y={Y(3.5)} width={X(0.83) - X(-0.83)} height={Y(1.5) - Y(3.5)} fill="none" stroke={C.ink} strokeWidth={2} pointerEvents="none" />
      {spots.map(s => (!on || on === s.code) && (
        <g key={s.code} pointerEvents="none">
          {on && <circle cx={X(s.x)} cy={Y(s.z)} r={6} fill={C.ink} stroke={C.card} strokeWidth={3} />}
          {!on && <text x={X(s.x)} y={Y(s.z) + 5} textAnchor="middle" fontSize={15} fontWeight={800} fill={C.ink} stroke={C.card} strokeWidth={4} paintOrder="stroke">{s.code}</text>}
        </g>))}
    </svg>
  )
}

export function ActualExpected({ s, role }: { s: SeasonProfile; role: Role }) {
  const hit = role === 'hitting'
  const get = (k: string) => s.swarms.find(m => m.key === k)!
  const rows: [string, string, string, (v: number) => string][] = [hit ? ['Isolated power', 'iso', 'xiso', f3] : ['ERA', 'era', 'xera', f2], ['Batting average', 'avg', 'xba', f3], ['Slugging', 'slg', 'xslg', f3], ['wOBA', 'woba', 'xwoba', f3]]
  return (
    <>
      <h3 className="ov-h">Actual and expected</h3>
      <section className="ov-card">
        <div className="ov-ae">{rows.map(([label, a, e, f]) => {
          const A = get(a), E = get(e), av = A.value, ev = E.value
          if (av == null || ev == null) return <div key={label}><b className="t">{label}</b><p className="ov-empty">Not on this season’s stored leaderboard.</p></div>
          const all = [...A.vals, ...E.vals].filter((v): v is number => v != null).sort((x, y) => x - y)
          const lo = Math.min(av, ev, all[Math.floor(all.length * 0.05)] ?? av), hi = Math.max(av, ev, all[Math.floor(all.length * 0.95)] ?? ev)
          // The better end is always on the right: low for a pitcher, high for a hitter.
          const x = (v: number) => (hi > lo ? 4 + ((hit ? v - lo : hi - v) / (hi - lo)) * 92 : 50), gap = av - ev
          return (
            <div key={label} className="db">
              <div className="dh"><b className="t">{label}</b><span>{gap > 0 ? '+' : gap < 0 ? '−' : ''}{f(Math.abs(gap))} gap</span></div>
              <div className="dv"><span><i className="f" />{f(av)} actual</span><span><i />{f(ev)} expected</span></div>
              <div className="tr"><em style={{ left: `${x(A.median)}%` }} /><u style={{ left: `${Math.min(x(av), x(ev))}%`, width: `${Math.abs(x(av) - x(ev))}%` }} /><i style={{ left: `${x(ev)}%` }} /><i className="f" style={{ left: `${x(av)}%` }} /></div>
              <small style={{ left: `${x(A.median)}%` }}>league {f(A.median)}</small>
            </div>
          )
        })}</div>
        <p className="ov-src">Actual = what happened. Expected = what that contact, those strikeouts and walks usually bring. League = the middle of {s.poolN} {hit ? 'hitters with 200+ plate appearances' : 'pitchers with 50+ innings'}.</p>
      </section>
    </>
  )
}

const pts = (g: LeagueGap, z: Zone13) => (g.gap[z].mine - g.gap[z].league) * 100
const signed = (d: number) => { const r = Math.round(d); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}` }
const THIN_LG = 50, IN = 62, PAD = 62, BOX = IN * 3 + PAD * 2, MID = BOX / 2
/** The four quarters around the zone as L shapes, and where each one's number sits. */
const OUT: Record<string, { d: string; x: number; y: number }> = {
  '11': { d: `M0 0H${MID}V${PAD}H${PAD}V${MID}H0Z`, x: PAD / 2 + 4, y: PAD / 2 },
  '12': { d: `M${MID} 0H${BOX}V${MID}H${BOX - PAD}V${PAD}H${MID}Z`, x: BOX - PAD / 2 - 4, y: PAD / 2 },
  '13': { d: `M0 ${MID}H${PAD}V${BOX - PAD}H${MID}V${BOX}H0Z`, x: PAD / 2 + 4, y: BOX - PAD / 2 },
  '14': { d: `M${BOX - PAD} ${MID}H${BOX}V${BOX}H${MID}V${BOX - PAD}H${BOX - PAD}Z`, x: BOX - PAD / 2 - 4, y: BOX - PAD / 2 },
}
const spot = (z: Zone13) => OUT[z] ?? { d: `M${PAD + ((Number(z) - 1) % 3) * IN} ${PAD + Math.floor((Number(z) - 1) / 3) * IN}h${IN}v${IN}h${-IN}Z`, x: PAD + ((Number(z) - 1) % 3 + 0.5) * IN, y: PAD + (Math.floor((Number(z) - 1) / 3) + 0.5) * IN }

/** The 13 zones over home plate, coloured by how far he is from the league. `lit` outlines one; without `pick` it is a thumbnail. */
function GapZone({ g, lit, pick, label }: { g: LeagueGap; lit?: Zone13 | null; pick?: (z: Zone13 | null) => void; label: string }) {
  return (
    <svg viewBox={`-2 -2 ${BOX + 4} ${BOX + 40}`} width="100%" role="img" aria-label={label}>
      {ZONES13.map(z => {
        const q = spot(z), d = pts(g, z)
        return <g key={z} onPointerEnter={pick && (e => { if (e.pointerType === 'mouse') pick(z) })} onPointerLeave={pick && (e => { if (e.pointerType === 'mouse') pick(null) })} onClick={pick && (() => pick(z))} style={pick ? { cursor: 'pointer' } : undefined}>
          <path d={q.d} fill={C.card} />
          <path d={q.d} fill={d >= 0 ? C.orange : C.blue} fillOpacity={Math.min(1, Math.abs(d) / 8) * 0.75 + 0.04} stroke={C.stone} strokeWidth={pick ? 1.5 : 3} />
          {pick && <><text x={q.x} y={q.y + 1} textAnchor="middle" fontSize={16} fontWeight={800} fill={C.ink}>{signed(d)}</text><text x={q.x} y={q.y + 17} textAnchor="middle" fontSize={10} fontWeight={600} fill={C.body}>n={g.gap[z].n}</text></>}
        </g>
      })}
      <rect x={PAD} y={PAD} width={IN * 3} height={IN * 3} fill="none" stroke={C.ink} strokeWidth={pick ? 2 : 4} pointerEvents="none" />
      {lit && <path d={spot(lit).d} fill="none" stroke={C.ink} strokeWidth={4} strokeLinejoin="round" pointerEvents="none" />}
      <path d={`M${PAD} ${BOX + 8}H${BOX - PAD}L${BOX - PAD + 12} ${BOX + 22}L${MID} ${BOX + 36}L${PAD - 12} ${BOX + 22}Z`} fill={C.sand} stroke={C.stone} strokeWidth={pick ? 1.5 : 3} />
    </svg>
  )
}

export function LeagueGaps({ gaps, throws }: { gaps: LeagueGap[] | null; throws: Side }) {
  const [code, setCode] = useState<string | null>(null), [lit, setLit] = useState<Zone13 | null>(null)
  const g = gaps?.find(x => x.code === code) ?? gaps?.[0]
  const title = <h3 className="ov-h">Where he goes, against the league</h3>
  if (!gaps?.length || !g) return <>{title}<section className="ov-card"><p className="ov-empty">The league zone table has nothing to compare him with.</p></section></>
  const ranked = [...ZONES13].sort((a, b) => pts(g, b) - pts(g, a))
  const more = ranked.filter(z => pts(g, z) >= 1).slice(0, 3), less = ranked.filter(z => pts(g, z) <= -1).reverse().slice(0, 3)
  const max = Math.max(0.01, ...[...more, ...less].flatMap(z => [g.gap[z].mine, g.gap[z].league]))
  const name = pitchLabel(g.code).toLowerCase()
  const list = (heading: string, zs: Zone13[]) => (
    <div>
      <h5>{heading}</h5>
      {!zs.length ? <p className="ov-empty">No area differs by a point or more.</p> : zs.map(z => (
        <button key={z} type="button" className={lit === z ? 'on' : undefined} onClick={() => setLit(lit === z ? null : z)} onPointerEnter={e => { if (e.pointerType === 'mouse') setLit(z) }} onPointerLeave={e => { if (e.pointerType === 'mouse') setLit(null) }}>
          <span className="n">{zone13Name(z, throws)}</span><em style={{ background: pts(g, z) > 0 ? C.orangeTint : C.blueTint, color: pts(g, z) > 0 ? C.orangeText : C.blueText }}>{signed(pts(g, z))}</em>
          <span className="w">Him</span><u><i style={{ width: `${(g.gap[z].mine / max) * 100}%`, background: pitchColor(g.code) }} /></u><b>{p0(g.gap[z].mine)}<small>n={g.gap[z].n}</small></b>
          <span className="w">League</span><u><i style={{ width: `${(g.gap[z].league / max) * 100}%`, background: C.stone }} /></u><b>{p0(g.gap[z].league)}<small>n={g.gap[z].lg.toLocaleString('en-US')}</small></b>
        </button>))}
    </div>
  )
  return (
    <>
      {title}
      <section className="ov-card">
        <p className="ov-q"><b>The question:</b> does he put each pitch where other {throws}HP put it? Choose a pitch below.</p>
        <div className="ov-thumbs" role="group" aria-label="Pitch">{gaps.map(x => (
          <button key={x.code} type="button" aria-pressed={x.code === g.code} onClick={() => { setCode(x.code); setLit(null) }} style={{ borderTopColor: pitchColor(x.code) }}>
            <b>{pitchLabel(x.code)}</b><small>{x.n} pitches{x.n < THIN_LG ? ' · few' : ''}</small>
            <span style={{ opacity: x.n < THIN_LG ? 0.5 : 1 }}><GapZone g={x} label="" /></span>
          </button>))}</div>
        <div className="ov-focus">
          <figure>
            <GapZone g={g} lit={lit} pick={setLit} label={`${pitchLabel(g.code)}: share by area against the league`} />
            <figcaption aria-live="polite">{lit ? <><b>{zone13Name(lit, throws)}</b>He puts {p0(g.gap[lit].mine)} of his {name}s here ({g.gap[lit].n} of {g.n}); the league, {p0(g.gap[lit].league)} ({g.gap[lit].lg.toLocaleString('en-US')} of {g.of.toLocaleString('en-US')}).</> : <><b>{pitchLabel(g.code)}, {g.n} pitches</b>Tap or hover an area. Catcher&apos;s view.</>}</figcaption>
          </figure>
          {list('He goes here more', more)}
          {list('He goes here less', less)}
        </div>
        <div className="ov-key">
          <span>Fewer than the league</span><i style={{ background: `linear-gradient(90deg, ${C.blue}, ${C.sand}, ${C.orange})` }} /><span>More than the league</span>
        </div>
        <p className="ov-src">Number = his share of that pitch in the area minus the share for every {throws}HP in MLB, in points: +6 means 6 more of every 100. Black box = strike zone, Savant’s 13 zones. n = pitches. A difference is not good or bad by itself.{g.n < THIN_LG ? ` Under ${THIN_LG} pitches: read with care.` : ''}</p>
      </section>
    </>
  )
}
