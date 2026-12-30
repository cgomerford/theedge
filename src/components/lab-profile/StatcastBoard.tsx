'use client'

// src/components/lab-profile/StatcastBoard.tsx
//
// The pitcher Statcast tab: contact allowed, where balls in play go (with fielders and alignment), month by month, pitch by pitch, every number.
import { sideBreak } from '@/lib/lab-profile/stats'
import { useMemo, useState } from 'react'
import { C, percentileBand } from '@/components/team/ui'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import type { Batted } from '@/lib/lab-profile/batted'   // types only
import type { PitchRow, Trend } from '@/lib/lab-profile/statcast'          // types only
import LabRail from './LabRail'
import { OVERVIEW_CSS } from './OverviewBoard'
import SpinBall from '@/components/home/SpinBall'
import BattedSpraySection from './BattedSpraySection'
import NumberSheet, { type Measure } from './NumberSheet'
import ScrollCues from './ScrollCues'
import TrendChart from './TrendChart'


type Props = { base: string; measures: Measure[]; names: string[]; spins: Record<string, { rpm: number; spinAxis: number | null }>; batted: Batted | null; trends: Trend[]; pitches: Record<'all' | 'L' | 'R', PitchRow[]> }

const TILES = ['ev', 'hh', 'brl', 'sweet', 'gb', 'fb']
const SIDES = [['all', 'All hitters'], ['L', 'vs LHB'], ['R', 'vs RHB']] as const
type Side = typeof SIDES[number][0]
const pc = (v: number | null, d = 0) => (v == null ? '–' : `${(v * 100).toFixed(d)}%`)
const f3 = (v: number | null) => (v == null ? '–' : v.toFixed(3).replace(/^0/, ''))
const f1 = (v: number | null) => (v == null ? '–' : v.toFixed(1))
const FMT = { f3: (v: number) => f3(v), pct: (v: number) => pc(v), pct1: (v: number) => pc(v, 1), mph: (v: number) => v.toFixed(1) }

function Seg<T extends string>({ value, options, set, label }: { value: T; options: readonly (readonly [T, string])[]; set: (v: T) => void; label: string }) {
  return <div className="ov-seg" role="group" aria-label={label}>{options.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)}>{l}</button>)}</div>
}
const Chip = ({ pct }: { pct: number | null }) => {
  if (pct == null) return <span className="st-chip">&nbsp;</span>
  const t = percentileBand(pct)
  return <span className="st-chip" style={{ background: t.bg, color: t.fg }}>{pct}</span>
}

export default function StatcastBoard({ base, measures, names, spins, batted, trends, pitches }: Props) {
  const [side, setSide] = useState<Side>('all')
  const by = useMemo(() => new Map(measures.map(m => [m.key, m])), [measures])

  const shareSpec = useMemo<TabShareCardSpec>(() => {
    const pickKeys = ['xera', 'xwoba', 'kPct', 'whiff', 'brl', 'hh']
    const items = pickKeys
      .map(k => by.get(k))
      .filter((m): m is Measure => Boolean(m))
      .map(m => ({ label: m.label, value: m.value ?? '–', pct: m.pct, league: m.league }))
    const ev = by.get('ev')
    const hh = by.get('hh')
    const brl = by.get('brl')
    const gb = by.get('gb')
    const balls = batted?.balls ?? []
    const bbe = balls.length
    const gbN = balls.filter(b => b[0] === 'ground_ball').length
    const ldN = balls.filter(b => b[0] === 'line_drive').length
    const fbN = balls.filter(b => b[0] === 'fly_ball').length
    const puN = balls.filter(b => b[0] === 'popup').length
    return {
      tabKey: 'statcast',
      tabLabel: 'Statcast',
      headline: 'Contact quality allowed, MLB percentile profile, and batted-ball mix.',
      sampleNote: `${bbe ? `${bbe} balls in play · ` : ''}MLB percentiles (50+ IP pool) · Baseball Savant`,
      kpis: [
        { label: 'Exit Velo', value: ev?.value ?? '–', sub: `lg ${ev?.league ?? '–'}`, pct: ev?.pct },
        { label: 'Hard-Hit %', value: hh?.value ?? '–', sub: `lg ${hh?.league ?? '–'}`, pct: hh?.pct },
        { label: 'Barrel %', value: brl?.value ?? '–', sub: `lg ${brl?.league ?? '–'}`, pct: brl?.pct },
        { label: 'Ground Ball %', value: gb?.value ?? '–', sub: `lg ${gb?.league ?? '–'}`, pct: gb?.pct },
      ],
      visual: {
        kind: 'percentiles',
        title: 'Statcast percentile profile',
        subtitle: '0 to 99 scale (99 = best among qualified MLB pitchers)',
        items,
        breakdownTitle: bbe > 0 ? `Batted-ball shape (${bbe} BIP)` : undefined,
        breakdown:
          bbe > 0
            ? [
                { label: 'Grounders', share: gbN / bbe, color: '#1E3A8A' },
                { label: 'Liners', share: ldN / bbe, color: '#2563EB' },
                { label: 'Fly balls', share: fbN / bbe, color: '#60A5FA' },
                { label: 'Pop-ups', share: puN / bbe, color: '#CBD5E1' },
              ]
            : undefined,
      },
      highlights: [
        { label: 'xwOBA allowed', value: by.get('xwoba')?.value ?? '–', tone: 'blue' },
        { label: 'Sweet-Spot %', value: by.get('sweet')?.value ?? '–' },
        { label: 'Chase %', value: by.get('chase')?.value ?? '–' },
      ],
    }
  }, [by, batted])
  useTabShareCard(shareSpec)
  // the trend keys and the number-sheet keys differ for two of them
  const middle = (key: string) => { const m = by.get(key === 'hard' ? 'hh' : key); if (!m) return null; const nums = m.vals.filter((v): v is number => v != null).sort((a, b) => a - b); return nums.length ? { value: nums[Math.floor(nums.length / 2)], text: m.league } : null }
  return (
    <div className="ov">
      <style>{OVERVIEW_CSS + CSS}</style>
      <ScrollCues />
      <LabRail base={base} active="statcast" />
      <div className="ov-main">
        <h3 className="ov-h">Contact he allows</h3>
        <div className="st-tiles">{TILES.map(k => { const m = by.get(k); return !m ? null : (
          <div key={k} className="ov-card" title={m.what}><span className="l">{m.label}</span><b>{m.value ?? '–'}</b><Chip pct={m.pct} /><span className="m">league {m.league}</span></div>) })}</div>

        <h3 className="ov-h">Where the ball goes</h3>
        {batted ? <BattedSpraySection batted={batted} /> : <section className="ov-card"><p className="ov-empty">No balls in play stored for him this season.</p></section>}

        <h3 className="ov-h">How it has changed</h3>
        <div className="st-trends">{trends.map(t => <TrendChart key={t.key} t={t} league={middle(t.key)} fmt={FMT[t.fmt]} />)}</div>
        <p className="ov-src">By month. Dashed = the league middle. A hollow dot is under 30. Hover or tap a month.</p>

        <h3 className="ov-h">Pitch by pitch</h3>
        <section className="ov-card">
          <div className="ov-head"><h4>His arsenal</h4><Seg value={side} options={SIDES} set={setSide} label="Hitter side" /></div>
          <div className="st-balls">{pitches[side].map(r => (
            <div key={r.code}>
              <span className="st-ring" style={{ borderColor: pitchColor(r.code) }}><SpinBall code={r.code} size={64} spin={spins[r.code] ? { rpm: spins[r.code].rpm, spinAxis: spins[r.code].spinAxis, ivb: null, hb: null } : null} /></span>
              <b>{pitchLabel(r.code)}</b><small>{f1(r.mph)} mph · {pc(r.share)}</small><small>{spins[r.code] ? `${Math.round(spins[r.code].rpm)} rpm` : ''}</small>
            </div>))}</div>
          <div className="ov-ptw"><table className="ov-pt">
            <thead><tr>{['Pitch', 'Thrown', 'Share', 'mph', 'Spin', 'Side break', 'Rise (in)', 'Whiff%', 'Chase%', 'AVG', 'xwOBA', 'Exit mph', 'Hard-hit%', 'Ground%'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{pitches[side].map(r => (
              <tr key={r.code}><th scope="row"><i style={{ background: pitchColor(r.code) }} />{pitchLabel(r.code)}</th>
                {[String(r.n), pc(r.share), f1(r.mph), r.spin == null ? '–' : String(Math.round(r.spin)), sideBreak(r.side), f1(r.rise), pc(r.whiff), pc(r.chase), f3(r.avg), f3(r.xwoba), f1(r.ev), pc(r.hard), pc(r.gb)].map((v, i) => <td key={i}>{v}</td>)}
              </tr>))}</tbody>
          </table></div>
          <p className="ov-src">Whiff% = swings that missed. Chase% = swings at pitches outside the zone. Hard-hit = 95 mph or more. A dash means under 10 to work from.</p>
        </section>

        <h3 className="ov-h">Every number</h3>
        <NumberSheet measures={measures} names={names} />
      </div>
    </div>
  )
}

const CSS = `
.st-tiles{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}.st-tiles .ov-card{align-items:center;text-align:center;gap:4px}.st-tiles .l{font-size:12px;font-weight:700;color:${C.body}}.st-tiles b{font-size:28px;font-weight:800;white-space:nowrap}.st-tiles .m{font-size:11px;color:${C.mute}}
.st-chip{display:inline-block;min-width:40px;border-radius:6px;font-size:11px;font-weight:800;padding:2px 8px;text-align:center}
.st-mt{margin-top:16px}
.st-balls{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px;margin-bottom:12px}.st-balls>div{display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 8px;border:2px solid ${C.line};border-radius:6px;background:${C.card}}.st-balls b{font-size:13px}.st-balls small{font-size:11px;color:${C.mute}}
.st-ring{display:flex;padding:3px;border:3px solid;border-radius:50%}
.st-pos{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}.st-p{border:1px solid ${C.line};border-radius:6px;padding:12px}
.st-ph{display:flex;align-items:baseline;gap:8px;margin:0;flex-wrap:wrap}.st-ph b{font-size:18px}.st-ph span{font-size:11px;color:${C.mute}}.st-pn{font-size:12px;color:${C.body};margin:4px 0 8px}
.st-p ul{list-style:none;margin:0;padding:0}.st-p li{display:grid;grid-template-columns:minmax(0,1fr) 32px 48px;gap:8px;font-size:13px;padding:4px 0;border-top:1px solid ${C.line}}.st-p li b{text-align:right}.st-p li small{color:${C.mute};text-align:right}.st-p summary{font-size:12px;font-weight:800;color:${C.orangeText};cursor:pointer;min-height:32px;display:flex;align-items:center}
.tc-card{gap:2px}.tc-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.tc-lg{font-size:11px;font-weight:600;color:${C.mute}}.tc-now{display:flex;align-items:baseline;gap:8px;margin:2px 0 0;flex-wrap:wrap}.tc-now b{font-size:23px;letter-spacing:-.02em}.tc-now span,.tc-ch{font-size:11px;color:${C.mute}}.tc-ch{margin:0 0 6px}.tc-svg{display:block;outline:none}.tc-svg:focus-visible{outline:2px solid ${C.blue};border-radius:4px}
.ov-pt tbody tr.on>*{background:${C.blueTint}}.ov-pt td{font-size:13px}.ov-pt td.lg{color:${C.mute}}
.st-trends{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.st-t{font-size:13px}.st-s{font-size:11px;color:${C.mute}}
@media(max-width:1350px){.st-trends{grid-template-columns:repeat(2,minmax(0,1fr))}.st-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:599px){.st-trends{grid-template-columns:minmax(0,1fr)}.st-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}
`
