'use client'

// src/components/pitch-shape/dash/ShapeReadout.tsx
//
// The movement map's readout (v4 dashboard). George, 2026-12-09: "we should say within 2 inches the avg shape for pitchers are x y and z". It follows the pointer on a
// desktop and the chosen shape on a phone (a tap chooses), and reads as one sentence, then a small diverging dot plot of the same numbers against the league for the pitch
// type, then the pitchers whose average shape sits inside the same window, so the spot connects to real people.
// Every number is the window the map itself used (±w in, the filter bar's choice) and says so; a measure under its gate is a dash with the gate, never a guess.
import { Headshot } from '@/components/front-office/pitching/Avatar'
import DivergeRows, { relOf, type DivRow } from './DivergeRows'
import { MEASURE_INFO, fmtMeasure, type Dot, type LeagueRead, type Measure, type Read } from './mapData'

const n0 = (v: number) => v.toLocaleString('en-US')
const MAX_FACES = 6

export default function ShapeReadout({ r, league, hb, ivb, w, pitchLabel, measure, pitchers, mode, pending, onPitcher }: {
  r: Read; league: LeagueRead; hb: number; ivb: number; w: number; pitchLabel: string; measure: Measure
  pitchers: Dot[]; mode: 'hover' | 'chosen'; pending: boolean; onPitcher: (id: number) => void
}) {
  // the four the sentence always carries, plus the map's own measure when it is not one of them
  const keys: Measure[] = ['whiff', 'avg', 'slg', 'xwoba']
  if (measure === 'woba') keys.push('woba')
  const v = (k: Measure) => (k === 'runs' ? r.saved : r[k])
  const lv = (k: Measure) => (k === 'runs' ? league.saved : league[k])
  const short: Record<Measure, string> = { whiff: 'whiffs per swing', runs: 'runs saved per 100', avg: 'AVG', slg: 'SLG', woba: 'wOBA', xwoba: 'xwOBA' }
  const nOf = (k: Measure) => (k === 'whiff' ? `${n0(r.swings)} swings` : k === 'avg' || k === 'slg' ? `${n0(r.ab)} AB` : `${n0(r.pa)} PA`)
  const rows: DivRow[] = keys.map(k => ({
    key: k, label: MEASURE_INFO[k].tab, text: fmtMeasure(k, v(k)), league: fmtMeasure(k, lv(k)),
    rel: relOf(v(k), lv(k), MEASURE_INFO[k].lowerBetter), n: nOf(k), gate: MEASURE_INFO[k].gate,
  }))
  const shown = keys.filter(k => k !== 'woba')
  const faces = pitchers.slice(0, MAX_FACES)
  return (
    <div className="psd-rd" aria-live="polite">
      <p className="psd-rd-s">
        <span className="psd-rd-tag">{mode === 'hover' ? 'Pointer' : 'Chosen shape'}</span>{' '}
        Within <b>±{w} in</b> of <b>{ivb.toFixed(1)} in ride · {hb.toFixed(1)} in run</b>, league {pitchLabel} ({n0(r.pitches)} pitches, {n0(r.swings)} swings):{' '}
        {shown.map((k, i) => <span key={k}>{i ? ' · ' : ''}<b>{fmtMeasure(k, v(k))}</b> {short[k]}</span>)}
        {measure === 'woba' && <> · <b>{fmtMeasure('woba', r.woba)}</b> wOBA</>}
        {measure === 'runs' && <> · <b>{fmtMeasure('runs', r.saved)}</b> runs saved per 100 ({n0(r.rvN)} pitches{r.saved == null ? ', under 300' : ''})</>}
        . League average: {shown.map(k => fmtMeasure(k, lv(k))).join(' / ')}.
        {pending ? ' Updating…' : ''}
      </p>
      <DivergeRows rows={rows} compact ariaLabel={`This window against the league for ${pitchLabel}`} />
      <div className="psd-rd-who">
        <span className="h">{pitchers.length === 0 ? `No pitcher on this season’s board averages a shape inside this window.` : `${pitchers.length} pitcher${pitchers.length === 1 ? '' : 's'} on this season’s board average${pitchers.length === 1 ? 's' : ''} a shape inside it:`}</span>
        {faces.map(d => (
          <button key={d.id} type="button" onClick={() => onPitcher(d.id)} title={`${d.name}: ${d.ivb.toFixed(1)} in ride · ${d.hb.toFixed(1)} in run`}>
            <Headshot id={d.id} size={24} /><span>{d.name}</span>
          </button>
        ))}
        {pitchers.length > MAX_FACES && <span className="more">+{pitchers.length - MAX_FACES} more</span>}
      </div>
    </div>
  )
}
