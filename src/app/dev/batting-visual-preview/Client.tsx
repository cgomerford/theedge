'use client'
import { useState } from 'react'
import { ChipToggle, CSS, Ridge, SeasonKey, Seasons, SeasonSlope, ZoneGrid, seasonColor, seasonText, type ZoneMeasure } from '@/components/lab-profile/visual/pieces'
import type { Family, HitterVisual } from '@/lib/lab-profile/hitter-visual'

const MISS: ZoneMeasure = { key: 'miss', label: 'Missed', min: 12, n: b => b[0], v: b => b[1] / b[0], text: v => `${Math.round(v * 100)}%`, scale: [0, 0.25, 0.6], unit: 'swings' }
export default function Client({ swing, contact }: { swing: HitterVisual | null; contact: HitterVisual | null }) {
  const [fam, setFam] = useState<Family>('all')
  const rows = swing?.sides[swing.main], balls = contact?.sides[contact.main]
  if (!rows?.length || !balls?.length) return <p style={{ padding: 32 }}>No rows stored for this hitter yet.</p>
  const latest = rows[rows.length - 1].season, tilt = swing?.league?.averages.tilt
  return (
    <main style={{ maxWidth: 1100, margin: '0 auto', padding: 20 }}><div className="hv"><style>{CSS}</style>
      <section><div className="hv-head"><h3>SeasonKey</h3></div><SeasonKey seasons={rows.map(r => r.season)} extra={[{ label: 'MLB middle', color: '#c3c8d2' }]} /></section>
      <section><div className="hv-head"><h3>ChipToggle</h3></div><ChipToggle label="Pitches" value={fam} set={setFam} options={[['all', 'All pitches'], ['fb', 'Fastballs'], ['brk', 'Breaking'], ['off', 'Offspeed']]} /></section>
      <section><div className="hv-head"><h3>SeasonSlope</h3></div><div style={{ maxWidth: 260 }}><SeasonSlope title="Swing tilt" d={1} unit="°" points={rows.map(r => ({ season: r.season, v: r.averages.tilt }))} mlb={tilt?.p50} range={tilt?.p10 != null && tilt.p90 != null ? tilt.p90 - tilt.p10 : null} /></div></section>
      <section><div className="hv-head"><h3>Ridge</h3></div><Ridge label="Bat speed" domain={[55, 90]} ticks={[60, 65, 70, 75, 80, 85]} tick={v => String(v)} line={75} fmt={v => `${v.toFixed(1)} mph`}
        rows={rows.map(r => ({ key: String(r.season), label: String(r.season), bins: r.bat_speed_bins?.[fam] ?? null, mean: r.bat_speed_bins?.[fam]?.mean ?? null, color: seasonColor(r.season, latest), text: seasonText(r.season, latest) }))} /></section>
      <section><div className="hv-head"><h3>ZoneGrid</h3></div><Seasons rows={balls}>{r => <ZoneGrid boxes={r.zone} m={MISS} title={`Missed, ${r.season}`} />}</Seasons></section>
    </div></main>
  )
}
