'use client'

// src/components/lab-profile/ArsenalUsage.tsx
//
// When he throws what. Two tools on the same pitches: a builder that combines any of the conditions, and a grid of every single one.
// Runners, inning, times through, opponent, previous pitch and pitch count come from game fields the log carries only for Pro; outs and run value
// come from /api/lab/arsenal-context under the same rule. Without them those choices are locked.
import { useEffect, useMemo, useState } from 'react'
import { C } from '@/components/team/ui'
import { labJson } from '@/lib/lab-log'
import { agg, fromPitcherLog, type P } from '@/lib/lab-profile/stats'
import { realPitches } from '@/lib/pitching-lab/arsenal'
import { pitchColor } from '@/lib/lab/pitch-meta'
import type { PitchSummary } from '@/lib/pitching-lab/dashboard'   // types only
import type { PitcherPitchLog, RawPitch } from '@/lib/pitcher-pitch-log'

type Q = {
  p: P; r: RawPitch; outs: number | null; rv: number | null
  prevPt: string | null; prevRes: string | null; pcount: number | null
}
const BALL = new Set(['ball', 'blocked_ball', 'pitchout'])
const kind = (d: string) => (BALL.has(d) ? 'ball' : d === 'called_strike' ? 'called' : d === 'swinging_strike' || d === 'swinging_strike_blocked' ? 'whiff' : d.startsWith('foul') ? 'foul' : null)
const bases = (r: RawPitch) => `${r.onBase.first ? 1 : 0}${r.onBase.second ? 1 : 0}${r.onBase.third ? 1 : 0}`

function build(log: PitcherPitchLog, extra: Map<string, [number | null, number | null]>): Q[] {
  const seen = new Set<string>()
  const rs = realPitches(log.pitches).filter(r => {
    if (r.gamePk == null || r.atBatNumber == null || r.pitchNumber == null) return true
    const k = `${r.gamePk}:${r.atBatNumber}:${r.pitchNumber}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  }).sort((a, b) => (a.gamePk ?? 0) - (b.gamePk ?? 0) || (a.atBatNumber ?? 0) - (b.atBatNumber ?? 0) || (a.pitchNumber ?? 0) - (b.pitchNumber ?? 0))
  let game: number | null = null, count = 0, last: RawPitch | null = null
  return rs.map(r => {
    if (r.gamePk !== game) { game = r.gamePk; count = 0; last = null }
    count++
    const before: RawPitch | null = last && r.gamePk != null && last.atBatNumber === r.atBatNumber ? last : null
    last = r
    const x = r.gamePk == null ? undefined : extra.get(`${r.gamePk}:${r.atBatNumber}:${r.pitchNumber}`)
    return { p: fromPitcherLog({ ...log, pitches: [r] })[0], r, outs: x?.[0] ?? null, rv: x?.[1] ?? null,
      prevPt: before ? before.pitchType : null, prevRes: before ? kind(before.description ?? '') : null, pcount: r.gamePk == null ? null : count }
  })
}

type Opt = { key: string; label: string; test: (q: Q) => boolean }
type Cond = { id: string; label: string; pro: boolean; options: Opt[] }
const o = (key: string, label: string, test: (q: Q) => boolean): Opt => ({ key, label, test })
const bs = (q: Q) => (q.r.balls == null || q.r.strikes == null ? null : [q.r.balls, q.r.strikes] as const)
const MONTHS: [string, number, number][] = [['Mar–Apr', 3, 4], ['May', 5, 5], ['June', 6, 6], ['July', 7, 7], ['August', 8, 8], ['Sep–Oct', 9, 11]]

function conditions(types: PitchSummary[], clubs: string[]): Cond[] {
  return [
    { id: 'side', label: 'Hitter', pro: false, options: [o('L', 'Left-handed', q => q.r.stand === 'L'), o('R', 'Right-handed', q => q.r.stand === 'R')] },
    { id: 'count', label: 'Count', pro: false, options: [
      ...[0, 1, 2, 3].flatMap(b => [0, 1, 2].map(s => o(`${b}-${s}`, `${b}-${s}`, q => q.r.balls === b && q.r.strikes === s))),
      o('ahead', 'He’s ahead', q => { const c = bs(q); return !!c && c[1] > c[0] }), o('even', 'Level', q => { const c = bs(q); return !!c && c[1] === c[0] }),
      o('behind', 'He’s behind', q => { const c = bs(q); return !!c && c[0] > c[1] }), o('two', 'Two strikes', q => q.r.strikes === 2), o('three', 'Three balls', q => q.r.balls === 3),
    ] },
    { id: 'outs', label: 'Outs', pro: true, options: [0, 1, 2].map(n => o(String(n), `${n} out${n === 1 ? '' : 's'}`, q => q.outs === n)) },
    { id: 'runners', label: 'Runners', pro: true, options: [
      o('000', 'Bases empty', q => bases(q.r) === '000'), o('on', 'Anyone on', q => bases(q.r) !== '000'), o('risp', 'Scoring position', q => q.r.onBase.second || q.r.onBase.third),
      o('100', 'First only', q => bases(q.r) === '100'), o('010', 'Second only', q => bases(q.r) === '010'), o('001', 'Third only', q => bases(q.r) === '001'),
      o('110', 'First and second', q => bases(q.r) === '110'), o('101', 'First and third', q => bases(q.r) === '101'), o('011', 'Second and third', q => bases(q.r) === '011'), o('111', 'Bases loaded', q => bases(q.r) === '111'),
      o('dp', 'Double play on (first, under 2 outs)', q => q.r.onBase.first && q.outs != null && q.outs < 2),
      o('sac', 'Runner on third, under 2 outs', q => q.r.onBase.third && q.outs != null && q.outs < 2),
    ] },
    { id: 'inning', label: 'Inning', pro: true, options: [
      ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => o(String(n), `Inning ${n}`, q => q.r.inning === n)), o('9', 'Ninth or later', q => (q.r.inning ?? 0) >= 9),
    ] },
    { id: 'tto', label: 'Times through', pro: true, options: [o('1', 'First time', q => q.r.tto === 1), o('2', 'Second time', q => q.r.tto === 2), o('3', 'Third or more', q => (q.r.tto ?? 0) >= 3)] },
    { id: 'pa', label: 'Pitch of the at-bat', pro: true, options: [
      ...[1, 2, 3, 4, 5].map(n => o(String(n), `Pitch ${n}`, q => q.r.pitchNumber === n)), o('6', '6th or later', q => (q.r.pitchNumber ?? 0) >= 6),
    ] },
    { id: 'prev', label: 'Pitch before', pro: true, options: types.map(t => o(t.code, `After a ${t.name}`, q => q.prevPt === t.code)) },
    { id: 'after', label: 'Last pitch was', pro: true, options: [o('ball', 'A ball', q => q.prevRes === 'ball'), o('called', 'A called strike', q => q.prevRes === 'called'), o('whiff', 'A swing and miss', q => q.prevRes === 'whiff'), o('foul', 'A foul', q => q.prevRes === 'foul')] },
    { id: 'load', label: 'His pitch count', pro: true, options: [[1, 25], [26, 50], [51, 75], [76, 100], [101, 999]].map(([a, b]) => o(String(a), b > 200 ? '101 or more' : `Pitches ${a}–${b}`, q => q.pcount != null && q.pcount >= a && q.pcount <= b)) },
    { id: 'where', label: 'Home or road', pro: false, options: [o('home', 'At home', q => q.r.topBot === 'T'), o('road', 'On the road', q => q.r.topBot === 'B')] },
    { id: 'month', label: 'Month', pro: false, options: MONTHS.map(([l, a, b]) => o(l, l, q => { const m = Number(q.p.date.slice(5, 7)); return m >= a && m <= b })) },
    { id: 'club', label: 'Against', pro: true, options: clubs.map(c => o(c, c, q => q.r.opp === c)) },
  ]
}

type Measure = 'share' | 'whiff' | 'chase' | 'woba' | 'xwoba' | 'rv'
const MEASURES: [Measure, string][] = [['share', 'Share'], ['whiff', 'Whiff%'], ['chase', 'Chase%'], ['woba', 'wOBA'], ['xwoba', 'xwOBA'], ['rv', 'Runs saved /100']]
const p0 = (v: number | null) => (v == null ? '–' : `${Math.round(v * 100)}%`)
const f3 = (v: number | null) => (v == null ? '–' : v.toFixed(3).replace(/^0/, ''))
const sg = (v: number | null) => (v == null ? '–' : `${v > 0 ? '+' : ''}${v.toFixed(1)}`)
/** One pitch's figure among a set of pitches, with the sample it rests on. */
function cell(set: Q[], code: string, m: Measure): { v: number | null; n: number; min: number } {
  const mine = set.filter(q => q.p.pt === code)
  if (m === 'share') return { v: set.length ? mine.length / set.length : null, n: set.length, min: 1 }
  if (m === 'rv') { const x = mine.filter(q => q.rv != null); return { v: x.length ? (100 * x.reduce((a, q) => a + q.rv!, 0)) / x.length : null, n: x.length, min: 15 } }
  const a = agg(mine.map(q => q.p))
  const [num, den] = m === 'whiff' ? [a.wh, a.sw] : m === 'chase' ? [a.ch, a.out] : m === 'woba' ? [a.wo, a.den] : [a.xw, a.den]
  return { v: den ? num / den : null, n: den, min: 10 }
}
const show = (m: Measure, v: number | null) => (m === 'woba' || m === 'xwoba' ? f3(v) : m === 'rv' ? sg(v) : p0(v))

export default function ArsenalUsage({ types, log, playerId }: { types: PitchSummary[]; log: PitcherPitchLog; playerId: number }) {
  const [extra, setExtra] = useState<Map<string, [number | null, number | null]>>(new Map())
  useEffect(() => {
    let off = false
    labJson<{ rows?: [string, number | null, number | null][] }>(`/api/lab/arsenal-context?playerId=${playerId}`)
      .then(j => { if (!off && j?.rows) setExtra(new Map(j.rows.map(([k, outs, rv]) => [k, [outs, rv]]))) }).catch(() => {})   // locked for free viewers
    return () => { off = true }
  }, [playerId])
  const qs = useMemo(() => build(log, extra), [log, extra])
  const clubs = useMemo(() => [...new Set(qs.map(q => q.r.opp).filter((v): v is string => !!v))].sort(), [qs])
  const conds = useMemo(() => conditions(types, clubs), [types, clubs])
  const game = qs.some(q => q.r.batterId != null)
  const open = conds.filter(c => !c.pro || (game && (c.id !== 'outs' || extra.size > 0)))
  const measures = MEASURES.filter(([k]) => k !== 'rv' || extra.size > 0)

  // the builder
  const [picks, setPicks] = useState<Record<string, string>>({})
  const active = open.flatMap(c => { const opt = c.options.find(x => x.key === picks[c.id]); return opt ? [opt] : [] })
  const set = qs.filter(q => active.every(x => x.test(q)))

  // the grid
  const [m, setM] = useState<Measure>('share'), [group, setGroup] = useState('count'), [side, setSide] = useState<'all' | 'L' | 'R'>('all')
  const base = side === 'all' ? qs : qs.filter(q => q.r.stand === side)
  const shown = open.filter(c => c.id !== 'side')
  const groups = group === 'every' ? shown : shown.filter(c => c.id === group)
  const gridRow = (key: string, label: string, sub: Q[], season: boolean) => (
    <tr key={key} className={season ? 'base' : undefined}>
      <th scope="row">{label}<small>{sub.length.toLocaleString('en-US')}</small></th>
      {types.map(t => {
        const c = cell(sub, t.code, m), ref = cell(base, t.code, m), thin = m === 'share' ? sub.length < 30 : c.n < c.min
        const d = c.v != null && ref.v != null ? c.v - ref.v : null
        // Share: tint in the pitch's colour. Results: orange where it went better for him than the pitch usually does, blue where worse.
        const better = d == null ? 0 : m === 'woba' || m === 'xwoba' ? -d : d
        const bg = m === 'share' ? `color-mix(in srgb, ${pitchColor(t.code)} ${Math.round(Math.min(1, (c.v ?? 0) / 0.6) * 38)}%, ${C.card})`
          : thin || season || d == null ? C.card : `color-mix(in srgb, ${better >= 0 ? C.orange : C.blue} ${Math.round(Math.min(1, Math.abs(d) / (m === 'rv' ? 4 : 0.2)) * 35)}%, ${C.card})`
        return (
          <td key={t.code} className={thin ? 'thin' : ''} title={m === 'share' ? undefined : `${c.n} to work from`}>
            <span style={{ background: bg }}><b>{m !== 'share' && thin ? '–' : show(m, c.v)}</b>
              {m === 'share' && !season && !thin && d != null && Math.abs(d) >= 0.05 && <em>{d > 0 ? '▲' : '▼'}{Math.abs(Math.round(d * 100))}</em>}</span>
          </td>)
      })}
    </tr>
  )
  return (
    <>
      <section className="ov-card">
        <div className="ov-head"><h4>Build a situation</h4>{active.length > 0 && <button type="button" className="ov-link" onClick={() => setPicks({})}>Clear all</button>}</div>
        <div className="au-conds">{conds.map(c => { const usable = open.includes(c); return (
          <label key={c.id} className={picks[c.id] && usable ? 'on' : ''}><span>{c.label}{usable ? '' : ' · Pro'}</span>
            <select disabled={!usable} value={usable ? picks[c.id] ?? '' : ''} onChange={e => setPicks({ ...picks, [c.id]: e.target.value })}>
              <option value="">Any</option>{c.options.map(x => <option key={x.key} value={x.key}>{x.label}</option>)}
            </select></label>) })}</div>
        <p className="au-count" aria-live="polite"><b>{set.length.toLocaleString('en-US')}</b> of {qs.length.toLocaleString('en-US')} pitches match{active.length ? `: ${active.map(x => x.label).join(' · ')}` : ''}{set.length > 0 && set.length < 30 ? ' · small sample' : ''}</p>
        {set.length === 0 ? <p className="ov-empty">He threw no pitch with all of those together.</p> : (
          <div className="au-res">
            <div className="au-h" aria-hidden><span>Pitch</span><span>Share of these</span>{measures.filter(x => x[0] !== 'share').map(x => <span key={x[0]}>{x[1]}</span>)}</div>
            {types.map(t => ({ t, c: cell(set, t.code, 'share') })).sort((a, b) => (b.c.v ?? 0) - (a.c.v ?? 0)).map(({ t, c }) => (
              <div key={t.code} className="au-r">
                <b><i style={{ background: pitchColor(t.code) }} />{t.name}</b>
                <span className="bar"><u><i style={{ width: `${(c.v ?? 0) * 100}%`, background: pitchColor(t.code) }} /></u><strong>{p0(c.v)}</strong><small>{set.filter(q => q.p.pt === t.code).length}</small></span>
                {measures.filter(x => x[0] !== 'share').map(([k, l]) => { const v = cell(set, t.code, k); return <span key={k} className="num" data-h={l}>{v.n >= v.min ? show(k, v.v) : '–'}</span> })}
              </div>))}
          </div>)}
      </section>

      <section className="ov-card ar-mt">
        <div className="ov-head"><h4>Every situation</h4>
          <div className="au-togs">
            <div className="ov-seg au-wrap" role="group" aria-label="What to show">{measures.map(([k, l]) => <button key={k} type="button" aria-pressed={m === k} onClick={() => setM(k)}>{l}</button>)}</div>
            <div className="ov-seg" role="group" aria-label="Hitter side">{([['all', 'All hitters'], ['L', 'vs LHB'], ['R', 'vs RHB']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={side === k} onClick={() => setSide(k)}>{l}</button>)}</div>
          </div></div>
        <div className="au-chips" role="group" aria-label="Situation">{[...shown.map(c => [c.id, c.label]), ['every', 'Everything']].map(([k, l]) => <button key={k} type="button" aria-pressed={group === k} onClick={() => setGroup(k)}>{l}</button>)}</div>
        <div className="ov-ptw"><table className="ov-pt au-heat">
          <thead><tr><th scope="col">Situation<small>pitches</small></th>
            {types.map(t => <th key={t.code} scope="col" style={{ borderBottom: `4px solid ${pitchColor(t.code)}` }}><span className="full">{t.name}</span><span className="code">{t.code}</span></th>)}</tr></thead>
          <tbody>
            {gridRow('season', side === 'all' ? 'Whole season' : `All vs ${side}HB`, base, true)}
            {groups.flatMap(c => [
              <tr key={`g-${c.id}`} className="grp"><th scope="row" colSpan={types.length + 1}>{c.label}</th></tr>,
              ...c.options.flatMap(x => { const sub = base.filter(x.test); return sub.length ? [gridRow(`${c.id}-${x.key}`, x.label, sub, false)] : [] }),
            ])}
          </tbody>
        </table></div>
        {!game && <div className="ad-lock"><b>Pro:</b> outs, runners, inning, times through the order, the pitch before, pitch count and each club. <a href="/pricing">See Pro →</a></div>}
        <p className="ov-src">{m === 'share' ? 'Read across a row: the shares total 100%. ▲▼ = points above or below his usual share, shown from 5. Faded = fewer than 30 pitches.'
          : `Orange = better for him than that pitch usually goes, blue = worse. A dash = too few to work from (${m === 'rv' ? '15 pitches' : m === 'whiff' ? '10 swings' : m === 'chase' ? '10 pitches outside the zone' : '10 batters'}). Small samples swing a lot.`} The score at the time is not stored, so there is no split by score.</p>
      </section>
      <style>{`
.au-conds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.au-conds label{display:flex;flex-direction:column;gap:4px;font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:${C.mute};min-width:0}
.au-conds select{min-height:44px;width:100%;padding:0 8px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:13px;font-weight:700;letter-spacing:0;text-transform:none;color:${C.ink}}
.au-conds select:disabled{color:${C.faint};background:${C.sand}}.au-conds label.on select{border-color:${C.orange};background:${C.orangeTint}}
.au-count{margin:12px 0 8px;font-size:13px;color:${C.body}}.au-count b{font-size:18px;color:${C.ink}}
.au-h,.au-r{display:grid;grid-template-columns:minmax(110px,1fr) minmax(0,3fr) repeat(${measures.length - 1},minmax(0,.8fr));gap:8px;align-items:center}
.au-h{font-size:11px;font-weight:700;color:${C.mute};padding-bottom:4px}.au-h span:nth-child(n+3){text-align:right}
.au-r{padding:8px 0;border-top:1px solid ${C.line};font-size:13px}.au-r>b i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px}
.au-r .bar{display:flex;align-items:center;gap:8px}.au-r u{flex:1;height:14px;background:${C.sand};border-radius:3px;overflow:hidden;text-decoration:none}.au-r u i{display:block;height:100%;transition:width .3s}.au-r strong{min-width:36px;text-align:right}.au-r small{min-width:32px;text-align:right;color:${C.mute}}
.au-r .num{text-align:right;font-weight:700}
.au-togs{display:flex;flex-wrap:wrap;gap:8px}.au-wrap{flex-wrap:wrap}
.au-chips{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:12px}.au-chips button{min-height:44px;padding:0 12px;border:1px solid ${C.line};border-radius:6px;background:${C.card};font:inherit;font-size:12px;font-weight:700;color:${C.body};cursor:pointer}.au-chips button[aria-pressed=true]{background:${C.ink};border-color:${C.ink};color:${C.card}}
.ov .au-heat th small{display:block;font-size:10px;font-weight:500;color:${C.faint}}
.ov .au-heat td{padding:3px}.ov .au-heat td span{display:flex;align-items:baseline;justify-content:center;gap:4px;min-height:36px;padding:8px 4px;border-radius:6px;min-width:56px}.ov .au-heat td b{font-size:14px}.ov .au-heat td em{font-style:normal;font-size:10px;font-weight:700;color:${C.body}}
.ov .au-heat td.thin{opacity:.4}.ov .au-heat tr.base th,.ov .au-heat tr.base td{border-bottom:2px solid ${C.ink}}.ov .au-heat tr.grp th{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText};padding-top:16px}
.ov .au-heat .code{display:none}
@media(max-width:599px){.au-conds{grid-template-columns:repeat(2,minmax(0,1fr))}
.au-h{display:none}.au-r{grid-template-columns:repeat(${measures.length - 1},minmax(0,1fr));gap:4px}.au-r>b,.au-r .bar{grid-column:1/-1}.au-r .num{text-align:left}.au-r .num::before{content:attr(data-h);display:block;font-size:9px;font-weight:700;color:${C.mute}}
.ov .au-heat .full{display:none}.ov .au-heat .code{display:inline}.ov .au-heat th,.ov .au-heat td{padding:2px 1px;white-space:normal}.ov .au-heat tbody th{font-size:11px;min-width:80px}.ov .au-heat td span{min-width:32px;padding:4px 1px;flex-direction:column;align-items:center;gap:0}.ov .au-heat td b{font-size:11px}.ov .au-heat td em{font-size:9px}}
`}</style>
    </>
  )
}
