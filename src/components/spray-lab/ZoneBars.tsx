'use client'

// src/components/spray-lab/ZoneBars.tsx
//
// "Same distance, different direction": balls hit 95 to 105 mph at 20 to 35 degrees whose hexagon centre is 340 to 400 ft out, split into five 18-degree zones toward the hitter's own (pull) side. For each zone two bars:
// Statcast's number (mean xwOBA) and what happened (mean wOBA on contact), with the balls behind them. Worked out from the precomputed hexagon rows (right- and left-handed rows mirrored so "pull" is the hitter's side); a zone
// under 30 balls shows "small sample". The hexagon field map sits behind a disclosure. Props are plain data; `isPro` is REQUIRED.

import { useMemo } from 'react'
import FieldMap from './FieldMap'
import { BODY, INK, LINE, ORANGE, fmtN, w3 } from './format'
import { zoneStats } from '@/lib/spray-lab/league'
import type { HexRow } from '@/lib/spray-lab/hex'

export default function ZoneBars({ hex, selectedId, season, isPro }: { hex: HexRow[]; selectedId: number | null; season: number; isPro: boolean }) {
  const z = useMemo(() => zoneStats(hex, 'wall'), [hex])
  const max = 1.7
  return (
    <div>
      <div style={{ display: 'grid', gap: 10, maxWidth: 760 }}>
        {z.map(s => (
          <div key={s.zone} style={{ display: 'grid', gridTemplateColumns: '92px minmax(0,1fr) 110px', gap: 10, alignItems: 'center' }}>
            <b style={{ fontSize: 13.5, color: INK }}>{s.zone}</b>
            <div>
              {[['Statcast’s number', s.statcast, '#D6D0C2'], ['What happened', s.happened, ORANGE]].map(([l, v, c]) => (
                <div key={l as string} style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '2px 0' }}>
                  <div style={{ flex: 1, height: 13, background: '#F1EEE6', borderRadius: 3, position: 'relative' }}>{v != null && <div style={{ width: `${Math.min(100, ((v as number) / max) * 100)}%`, height: '100%', background: c as string, borderRadius: 3 }} />}</div>
                  <span style={{ width: 62, textAlign: 'right', fontSize: 12.5, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' }}>{v == null ? 'small sample' : w3(v as number)}</span>
                </div>
              ))}
            </div>
            <span style={{ fontSize: 12, color: BODY, fontVariantNumeric: 'tabular-nums' }}>n = {fmtN(s.n)} balls</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12.5, color: BODY, margin: '8px 0 0' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 12, height: 12, background: '#D6D0C2', display: 'inline-block', borderRadius: 2 }} />Statcast’s number (xwOBA)</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 12, height: 12, background: ORANGE, display: 'inline-block', borderRadius: 2 }} />What happened (wOBA on contact)</span>
      </div>
      <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: BODY, maxWidth: 800 }}>Down the line the wall is about 325 ft away, so a 360 ft ball is usually a home run. To centre field the wall is about 405 ft, so the same ball is usually caught. Statcast’s number does not know which side the ball went to, so it gives these zones about the same credit.</p>
      <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.5, color: BODY }}>Balls hit 95 to 105 mph at 20 to 35 degrees, 340 to 400 ft out, in five 18-degree slices toward the hitter’s own pull side; right- and left-handed hitters are combined. Source: Statcast via Baseball Savant, 2023 to 2026. Wall distances are approximate.</p>
      <details style={{ marginTop: 12, borderTop: `1px solid ${LINE}`, paddingTop: 10 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: 14, color: INK }}>See the field map</summary>
        <div style={{ marginTop: 10 }}><FieldMap hex={hex} selectedId={selectedId} season={season} isPro={isPro} /></div>
      </details>
    </div>
  )
}
