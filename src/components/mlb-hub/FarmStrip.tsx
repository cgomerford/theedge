// src/components/mlb-hub/FarmStrip.tsx
//
// The farm on the hub ("Who is coming"), from HubSnapshot.farm: Triple-A and Double-A hitters by OPS (the league board's order) and a third column.
// Third column, Pro (isPro true): minor-league pitches graded against MLB, each with the pitches behind it, or an empty state while that list is empty.
// Third column, not Pro: a card that says what is inside and shows no numbers. farm.pitches is never read for a non-Pro viewer.
// "Open The Farm" and "See The Farm" go to /mlb/farm, which is still to be built (FARM_HREF is the one place to change). Server component; isPro is a required prop and is never defaulted.
import Link from 'next/link'
import { formatOps } from '@/components/mlb-home/FarmBoard'
import { playerPath } from '@/lib/player-slug'
import { PEACH, PEACH_LINE, h2, head, kicker, link } from './style'
import type { HubFarm, HubFarmHitter } from '@/lib/mlb-hub/types'

export const FARM_HREF = '/mlb/farm'
const MUTE = '#8a8275'
const LINE = '#e7e2d8'

function Hitters({ title, rows }: { title: string; rows: HubFarmHitter[] }) {
  return (
    <div style={{ minWidth: 0 }}>
      <h3 style={{ margin: 0, paddingBottom: 6, borderBottom: '2px solid #1A1A1A', fontSize: 12, fontWeight: 800, letterSpacing: '.1em', color: '#3a352c' }}>{title.toUpperCase()} HITTERS · OPS</h3>
      {rows.length === 0 && <p style={{ margin: '8px 0 0', fontSize: 14, color: MUTE }}>This OPS board is not available right now.</p>}
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {rows.slice(0, 4).map((r, i) => (
          <li key={r.playerId} style={{ borderBottom: `1px solid ${LINE}` }}>
            <Link href={playerPath(r.playerId, r.name)} style={{ display: 'flex', alignItems: 'baseline', gap: 6, padding: '7px 0', color: '#1A1A1A', textDecoration: 'none', minWidth: 0 }}>
              <b style={{ fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>{i + 1}</b>
              <span style={{ fontSize: 14.5, minWidth: 0 }}>{r.name} <span style={{ fontSize: 12.5, color: MUTE }}>{r.team}</span></span>
              <b style={{ marginLeft: 'auto', fontVariantNumeric: 'tabular-nums', fontSize: 15 }}>{formatOps(r.ops)}</b>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function FarmStrip({ farm, isPro }: { farm: HubFarm; isPro: boolean }) {
  return (
    <section id="farm" aria-labelledby="hub-farm-h" style={{ scrollMarginTop: 72 }}>
      <style>{`
        .hub-farm-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 16px;align-items:stretch}
        @media (max-width:900px){.hub-farm-grid{grid-template-columns:minmax(0,1fr)}}
      `}</style>
      <div style={head}>
        <div><p style={kicker}>The farm</p><h2 id="hub-farm-h" style={h2}>Who is coming</h2></div>
        <Link href={FARM_HREF} style={link}>Open The Farm →</Link>
      </div>
      <div className="hub-farm-grid">
        <Hitters title="Triple-A" rows={farm.aaa} />
        <Hitters title="Double-A" rows={farm.aa} />
        <div style={{ background: PEACH, border: `1px solid ${PEACH_LINE}`, borderRadius: 6, padding: '12px 14px', minWidth: 0 }}>
          <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.12em', background: '#FDE047', color: '#1A1A1A', padding: '2px 7px', borderRadius: 6 }}>PRO</span>
          <h3 style={{ margin: '8px 0 4px', fontSize: 16, fontWeight: 800, lineHeight: 1.25 }}>Pitches that already grade like MLB pitches</h3>
          {isPro ? (
            farm.pitches.length === 0
              ? <p style={{ margin: 0, fontSize: 13.5, color: '#5b5347' }}>Minor-league pitches graded against MLB will appear here once that grading is running.</p>
              : (
                <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {farm.pitches.slice(0, 4).map(p => (
                    <li key={`${p.playerId}-${p.pitchType}`} style={{ borderTop: `1px solid ${PEACH_LINE}`, padding: '6px 0', fontSize: 14 }}>
                      <Link href={playerPath(p.playerId, p.name)} style={{ color: '#1A1A1A', fontWeight: 800, textDecoration: 'none' }}>{p.name}</Link>
                      <span style={{ color: MUTE, fontSize: 12 }}> · {p.level}</span>
                      <div style={{ fontSize: 13, color: '#3a352c' }}>{p.line}</div>
                      <div style={{ fontSize: 12, color: MUTE, fontVariantNumeric: 'tabular-nums' }}>{p.n} pitches</div>
                    </li>
                  ))}
                </ol>
              )
          ) : (
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.45, color: '#5b5347' }}>Every tracked Triple-A and Single-A pitch, graded on the MLB shape map.</p>
          )}
          <Link href={FARM_HREF} style={{ ...link, display: 'inline-block', marginTop: 8 }}>See The Farm →</Link>
        </div>
      </div>
    </section>
  )
}
