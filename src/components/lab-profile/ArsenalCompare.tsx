'use client'

// src/components/lab-profile/ArsenalCompare.tsx
//
// Every pitch side by side, one column each, so the whole set of numbers fits without scrolling sideways.
// Counted here from his pitch log, except xBA and xSLG (the season-by-season table's source) and run value (statcast_pitches).
import { useEffect, useState } from 'react'
import { C } from '@/components/team/ui'
import PitchTrackingTable from '@/components/pitching-lab/dashboard/PitchTrackingTable'
import { labJson } from '@/lib/lab-log'
import { sideBreak, agg, type Agg, type P } from '@/lib/lab-profile/stats'
import { pitchColor } from '@/lib/lab/pitch-meta'
import type { RunValues } from '@/lib/lab-profile/arsenal-context'   // types only
import type { PitchSummary } from '@/lib/pitching-lab/dashboard'     // types only
import type { RawPitch } from '@/lib/pitcher-pitch-log'
import type { TrackingRow } from '@/app/api/mlb/pitch-tracking/route' // types only

const MIN = 10
type Side = 'all' | 'L' | 'R'
type Box = { slot: { ride: number | null; run: number | null } | null; t: PitchSummary | null; a: Agg; ps: P[]; raw: RawPitch[]; total: number; x: TrackingRow | null; rv: { rv: number; n: number } | null }
type Row = { h: string; v: (b: Box) => number | null; f: (v: number) => string; /** which way is best for him, among his own pitches */ best?: 'high' | 'low' }

const int = (v: number) => Math.round(v).toLocaleString('en-US')
const pct = (v: number) => `${(v * 100).toFixed(1)}%`
const f3 = (v: number) => v.toFixed(3).replace(/^0/, '')
const f1 = (v: number) => v.toFixed(1)
const sg = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`
const rate = (a: number, b: number) => (b >= MIN ? a / b : null)
const nums = (xs: (number | null | undefined)[]) => xs.filter((v): v is number => v != null && Number.isFinite(v))
const avg = (xs: (number | null | undefined)[]) => { const v = nums(xs); return v.length >= MIN ? v.reduce((a, b) => a + b, 0) / v.length : null }
const top = (xs: (number | null | undefined)[]) => { const v = nums(xs); return v.length ? Math.max(...v) : null }
const inPlay = (ps: P[]) => ps.filter(p => p.desc === 'hit_into_play')
const events = (ps: P[], ...e: string[]) => ps.filter(p => p.ev && e.includes(p.ev)).length
const inZone = (p: P) => Number(p.zone) >= 1 && Number(p.zone) <= 9
const swung = (ps: P[]) => agg(ps).sw
const called = (ps: P[]) => ps.filter(p => p.desc === 'called_strike').length
const BALL = new Set(['ball', 'blocked_ball', 'pitchout', 'hit_by_pitch'])

const GROUPS = {
  results: ['Results', [
    { h: 'Plate appearances', v: b => b.a.pa, f: int }, { h: 'At-bats', v: b => b.a.ab, f: int }, { h: 'Hits', v: b => b.a.h, f: int },
    { h: 'Singles', v: b => events(b.ps, 'single'), f: int }, { h: 'Doubles', v: b => events(b.ps, 'double'), f: int }, { h: 'Triples', v: b => events(b.ps, 'triple'), f: int },
    { h: 'Home runs', v: b => b.a.hr, f: int }, { h: 'Strikeouts', v: b => b.a.k, f: int }, { h: 'Walks', v: b => b.a.bb, f: int }, { h: 'Hit batters', v: b => events(b.ps, 'hit_by_pitch'), f: int },
    { h: 'AVG', v: b => rate(b.a.h, b.a.ab), f: f3, best: 'low' }, { h: 'xBA', v: b => b.x?.xba ?? null, f: f3, best: 'low' },
    { h: 'SLG', v: b => rate(b.a.tb, b.a.ab), f: f3, best: 'low' }, { h: 'xSLG', v: b => b.x?.xslg ?? null, f: f3, best: 'low' },
    { h: 'wOBA', v: b => rate(b.a.wo, b.a.den), f: f3, best: 'low' }, { h: 'xwOBA', v: b => rate(b.a.xw, b.a.den), f: f3, best: 'low' },
    { h: 'Runs saved', v: b => b.rv?.rv ?? null, f: sg, best: 'high' }, { h: 'Runs saved per 100', v: b => (b.rv && b.rv.n >= MIN ? (100 * b.rv.rv) / b.rv.n : null), f: sg, best: 'high' },
  ]],
  swing: ['Swing and miss', [
    { h: 'Swings', v: b => b.a.sw, f: int }, { h: 'Misses', v: b => b.a.wh, f: int },
    { h: 'Swing%', v: b => rate(b.a.sw, b.a.n), f: pct }, { h: 'Whiff% (of swings)', v: b => rate(b.a.wh, b.a.sw), f: pct, best: 'high' },
    { h: 'Swinging strike% (of pitches)', v: b => rate(b.a.wh, b.a.n), f: pct, best: 'high' },
    { h: 'In the zone%', v: b => rate(b.ps.filter(inZone).length, b.a.n), f: pct }, { h: 'Swings in the zone%', v: b => rate(swung(b.ps.filter(inZone)), b.ps.filter(inZone).length), f: pct },
    { h: 'Contact in the zone%', v: b => { const z = agg(b.ps.filter(inZone)); return rate(z.sw - z.wh, z.sw) }, f: pct, best: 'low' },
    { h: 'Chase%', v: b => rate(b.a.ch, b.a.out), f: pct, best: 'high' },
    { h: 'Called strike%', v: b => rate(called(b.ps), b.a.n), f: pct, best: 'high' }, { h: 'CSW% (called + misses)', v: b => rate(called(b.ps) + b.a.wh, b.a.n), f: pct, best: 'high' },
    { h: 'Strike% (not a ball)', v: b => rate(b.ps.filter(p => !BALL.has(p.desc)).length, b.a.n), f: pct, best: 'high' },
    { h: 'First-pitch strike%', v: b => { const f = b.ps.filter(p => p.balls === 0 && p.strikes === 0); return rate(f.filter(p => !BALL.has(p.desc)).length, f.length) }, f: pct, best: 'high' },
    { h: 'Put-away% (two strikes)', v: b => { const two = b.ps.filter(p => p.strikes === 2); return rate(two.filter(p => p.ev?.startsWith('strikeout')).length, two.length) }, f: pct, best: 'high' },
  ]],
  contact: ['Contact', [
    { h: 'Balls in play', v: b => b.a.bip, f: int }, { h: 'Exit speed (avg)', v: b => avg(inPlay(b.ps).map(p => p.exit)), f: f1, best: 'low' },
    { h: 'Exit speed (hardest)', v: b => top(inPlay(b.ps).map(p => p.exit)), f: f1, best: 'low' }, { h: 'Launch angle (avg)', v: b => avg(inPlay(b.ps).map(p => p.la)), f: f1 },
    { h: 'Hard-hit%', v: b => rate(b.a.hard, b.a.bip), f: pct, best: 'low' }, { h: 'Barrels', v: b => b.a.brl, f: int }, { h: 'Barrel%', v: b => rate(b.a.brl, b.a.bbe), f: pct, best: 'low' },
    { h: 'Sweet-spot% (8 to 32°)', v: b => { const x = nums(inPlay(b.ps).map(p => p.la)); return rate(x.filter(v => v >= 8 && v <= 32).length, x.length) }, f: pct, best: 'low' },
    { h: 'Ground ball%', v: b => rate(b.a.gb, b.a.bip), f: pct }, { h: 'Line drive%', v: b => rate(b.a.ld, b.a.bip), f: pct, best: 'low' },
    { h: 'Fly ball%', v: b => rate(b.a.fb, b.a.bip), f: pct }, { h: 'Pop-up%', v: b => rate(b.a.pu, b.a.bip), f: pct },
    { h: 'Home runs per fly ball', v: b => rate(b.a.hr, b.a.fb + b.a.pu), f: pct, best: 'low' },
  ]],
  shape: ['Shape and release', [
    { h: 'Speed (avg mph)', v: b => avg(b.ps.map(p => p.velo)), f: f1 }, { h: 'Speed (fastest)', v: b => top(b.ps.map(p => p.velo)), f: f1 },
    { h: 'Speed as the hitter sees it', v: b => avg(b.raw.map(p => p.effectiveSpeed)), f: f1 }, { h: 'Spin (rpm)', v: b => avg(b.raw.map(p => p.spinRate)), f: int },
    { h: 'Spin axis (degrees)', v: b => b.t?.spinAxis ?? null, f: int }, { h: 'Rise (in, induced)', v: b => avg(b.ps.map(p => p.ivb)), f: sg }, { h: 'Rise vs his slot (in)', v: b => b.slot?.ride ?? null, f: sg }, { h: 'Side break', v: b => avg(b.ps.map(p => p.hb)), f: sideBreak }, { h: 'Side break vs his slot (in, + arm side)', v: b => b.slot?.run ?? null, f: sg },
    { h: 'Extension (ft)', v: b => avg(b.raw.map(p => p.extension)), f: f1 }, { h: 'Release height (ft)', v: b => avg(b.raw.map(p => p.releasePosZ)), f: (v: number) => v.toFixed(2) },
    { h: 'Release side (ft, catcher’s view)', v: b => avg(b.raw.map(p => p.releasePosX)), f: (v: number) => v.toFixed(2) }, { h: 'Arm angle (degrees)', v: b => avg(b.raw.map(p => p.armAngle)), f: f1 },
  ]],
} satisfies Record<string, [string, Row[]]>
type Group = keyof typeof GROUPS | 'every'
const TABS: [Group, string][] = [...(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map(k => [k, GROUPS[k][0]] as [Group, string]), ['every', 'Everything']]

/** Ride and run against what his arm angle and speed usually bring, inches, per pitch type (from the pitch-shape build). */
/** His season line, so the All column prints the same figures as the header, Statcast and Shape tabs even when the pitch log is a few pitches short. */
export type SeasonLine = Record<string, number | null> | null
const FROM_LINE: Record<string, string> = { AVG: 'avg', SLG: 'slg', wOBA: 'woba', xwOBA: 'xwoba', xBA: 'xba', xSLG: 'xslg', 'Whiff% (of swings)': 'whiff', 'Chase%': 'chase', 'Hard-hit%': 'hh', 'Barrel%': 'brl', 'Ground ball%': 'gb' }
export type VsSlot = Record<string, { ride: number | null; run: number | null }>

export default function ArsenalCompare({ types, ps, raw, rv, vsSlot, line, playerId, season, open }: { types: PitchSummary[]; ps: P[]; raw: RawPitch[]; rv: RunValues | null; vsSlot: VsSlot; line: SeasonLine; playerId: number; season: number; open: (c: string) => void }) {
  const [group, setGroup] = useState<Group>('results'), [side, setSide] = useState<Side>('all'), [hist, setHist] = useState(false)
  const [track, setTrack] = useState<TrackingRow[]>([])
  useEffect(() => {
    let off = false
    labJson<{ rows?: TrackingRow[] }>(`/api/mlb/pitch-tracking?playerId=${playerId}`).then(j => { if (!off) setTrack((j?.rows ?? []).filter(r => r.season === season)) }).catch(() => {})
    return () => { off = true }
  }, [playerId, season])

  const mine = side === 'all' ? ps : ps.filter(p => (p.side ?? p.stand) === side)
  const rawMine = side === 'all' ? raw : raw.filter(p => p.stand === side)
  const box = (t: PitchSummary | null): Box => {
    const xs = t ? mine.filter(p => p.pt === t.code) : mine
    const sum = rv ? Object.values(rv[side]).reduce((a, b) => ({ rv: a.rv + b.rv, n: a.n + b.n }), { rv: 0, n: 0 }) : null
    return { t, slot: t && side === 'all' ? vsSlot[t.code] ?? null : null, a: agg(xs), ps: xs, raw: t ? rawMine.filter(p => p.pitchType === t.code) : rawMine, total: mine.length,
      x: t && side === 'all' ? track.find(r => r.pitch_type === t.code) ?? null : null, rv: t ? rv?.[side][t.code] ?? null : sum }
  }
  const boxes = types.map(box), all = box(null)
  const groups = group === 'every' ? (Object.keys(GROUPS) as (keyof typeof GROUPS)[]) : [group]
  const shapeAll = (h: string) => h.startsWith('Speed') || h.startsWith('Spin') || h.startsWith('Rise') || h.startsWith('Side')   // an average across different pitches means nothing
  return (
    <section className="ov-card">
      <div className="ov-head"><h4>His pitches compared</h4>
        <div className="ac-togs">
          <div className="ov-seg ac-wrap" role="group" aria-label="Numbers">{TABS.map(([k, l]) => <button key={k} type="button" aria-pressed={group === k} onClick={() => setGroup(k)}>{l}</button>)}</div>
          <div className="ov-seg" role="group" aria-label="Hitter side">{([['all', 'All hitters'], ['L', 'vs LHB'], ['R', 'vs RHB']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={side === k} onClick={() => setSide(k)}>{l}</button>)}</div>
        </div></div>
      <div className="ov-ptw"><table className="ov-pt ac">
        <thead><tr><th scope="col">Pitch</th>
          {types.map(t => <th key={t.code} scope="col"><button type="button" onClick={() => open(t.code)} style={{ borderColor: pitchColor(t.code) }}><span className="full">{t.name}</span><span className="code">{t.code}</span></button></th>)}
          <th scope="col" className="sep">All</th></tr></thead>
        <tbody>
          <tr><th scope="row">Thrown</th>{[...boxes, all].map((b, i) => <td key={i} className={b.t ? '' : 'sep'}><b>{b.a.n}</b><small>{mine.length ? `${Math.round((100 * b.a.n) / mine.length)}%` : '–'}</small></td>)}</tr>
          {groups.flatMap(g => [
            group === 'every' ? <tr key={g} className="grp"><th scope="row" colSpan={types.length + 2}>{GROUPS[g][0]}</th></tr> : null,
            ...(GROUPS[g][1] as Row[]).map(r => {
              const vals = boxes.map(b => r.v(b)), real = nums(vals)
              const best = r.best && real.length > 1 ? (r.best === 'high' ? Math.max(...real) : Math.min(...real)) : null
              const total = g === 'shape' && shapeAll(r.h) ? null : (side === 'all' && FROM_LINE[r.h] ? line?.[FROM_LINE[r.h]] : null) ?? r.v(all)
              return (
                <tr key={r.h}><th scope="row">{r.h}</th>
                  {vals.map((v, i) => <td key={types[i].code} className={boxes[i].a.n < 30 ? 'thin' : ''}><span className={`v${v == null ? ' none' : v === best ? ' lead' : ''}`}>{v == null ? '–' : r.f(v)}</span></td>)}
                  <td className="sep"><span className={`v${total == null ? ' none' : ''}`} style={{ color: total == null ? undefined : C.body }}>{total == null ? '–' : r.f(total)}</span></td>
                </tr>)
            }),
          ])}
        </tbody>
      </table></div>
      <p className="ov-src">Highlighted = best for him among his own pitches, not a league rank. A dash = fewer than {MIN} to work from{side === 'all' ? '' : '; xBA and xSLG are stored for all hitters only'}. Runs saved: above zero is good for him. Faded = fewer than 30 thrown. Tap a pitch name to open it.</p>
      <button type="button" className="ov-btn" aria-expanded={hist} onClick={() => setHist(!hist)}>{hist ? 'Hide earlier seasons' : 'Season by season'}</button>
      {hist && <div className="pd"><PitchTrackingTable playerId={playerId} sel={null} /></div>}
      <style>{`
.ac-togs{display:flex;flex-wrap:wrap;gap:8px}.ac-wrap{flex-wrap:wrap}
.ov .ac thead th button{min-height:44px;width:100%;border:0;border-bottom:4px solid;background:none;font:inherit;font-size:12px;font-weight:800;color:${C.ink};cursor:pointer}
.ov .ac tbody th{font-size:12px;font-weight:700;color:${C.body}}.ov .ac td{padding:5px 3px}.ov .ac td small{display:block;font-size:11px;color:${C.mute}}.ov .ac td b{font-size:14px}
.ov .ac td.thin{opacity:.5}.ov .ac tr.grp th{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText};padding-top:16px}
.ov .ac .code{display:none}
@media(max-width:599px){.ov .ac .full{display:none}.ov .ac .code{display:inline}.ov .ac th,.ov .ac td{padding:4px 1px;white-space:normal}.ov .ac tbody th{font-size:11px;min-width:88px}.ov .ac .v{min-width:0;padding:2px 3px;font-size:11px}.ov .ac td b{font-size:11px}}
`}</style>
    </section>
  )
}
