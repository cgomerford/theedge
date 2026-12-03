// src/components/similar-pitchers/GridCells.tsx
//
// The 2 x 6 grid for one pitch: one cell per component (row 1 the pitch itself: speed, ride, run, spin, in the zone, share thrown; row 2 how it is delivered and where it goes: arm angle, release height, release side,
// extension, plate height, plate side). Each cell shows HIS value, the tolerance at the current slider setting, and how many same-hand pitchers are inside that tolerance on that component alone, as a count and a fill.
// A component he has no value for (a minor-league feed) is greyed and says it is not tracked, never filled in. When a comp is chosen, its value is shown beneath with a tick or a cross. No hooks: plain data in.

import { COMPONENTS, COMPONENT_ORDER, inside, mkey, matchKeys } from '@/lib/similar-pitchers/grid'
import type { GridComp, PitchGrid, TargetPitch } from '@/lib/similar-pitchers/types'
import { C } from '@/components/team/ui'

const ORANGE_TEXT = '#B83A0E'
const GOOD = '#0F6E56'

export default function GridCells({ pitch, grid, mult, comp }: { pitch: TargetPitch; grid: PitchGrid; mult: number; comp?: GridComp | null }) {
  const counts = grid.counts[mkey(mult)] ?? {}
  const all = grid.all[mkey(mult)] ?? 0
  return (
    <div>
      <style>{'.gc-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}@media(max-width:1100px){.gc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:560px){.gc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}'}</style>
      <div className="gc-grid">
        {COMPONENT_ORDER.map(k => {
          const meta = COMPONENTS[k]
          const v = pitch[k]
          const has = grid.avail.includes(k) && v != null
          const n = counts[k] ?? 0
          const share = grid.pool ? n / grid.pool : 0
          const ok = comp && has ? inside(pitch, comp.card, k, grid.tol, mult) : null
          const cv = comp ? comp.card[k] : null
          return (
            <div key={k} style={{ position: 'relative', overflow: 'hidden', border: `1px solid ${C.line}`, borderRadius: 6, background: has ? '#fff' : C.soft, padding: '8px 10px 9px', opacity: has ? 1 : 0.65, minWidth: 0 }}>
              {has && <div aria-hidden style={{ position: 'absolute', left: 0, bottom: 0, height: 4, width: `${Math.max(2, share * 100)}%`, background: '#FF5722', transition: 'width .25s ease' }} />}
              <div style={{ fontSize: 10, letterSpacing: '.1em', fontWeight: 800, color: C.mute, textTransform: 'uppercase' }}>{meta.label}</div>
              {has ? (
                <>
                  <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{meta.fmt(v as number)}</div>
                  <div style={{ fontSize: 11.5, color: C.mute, fontVariantNumeric: 'tabular-nums' }}>{meta.tol(grid.tol[k] * mult)}</div>
                  <div style={{ marginTop: 5, fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, fontVariantNumeric: 'tabular-nums' }}>{n.toLocaleString('en-US')} <span style={{ fontWeight: 600, color: C.mute, fontSize: 11.5 }}>of {grid.pool.toLocaleString('en-US')} pitchers</span></div>
                  {comp && cv != null && (
                    <div style={{ marginTop: 3, fontSize: 11.5, fontWeight: 700, color: ok ? GOOD : '#8A3A24', fontVariantNumeric: 'tabular-nums' }}>{ok ? '✓' : '✕'} {meta.fmt(cv)}</div>
                  )}
                </>
              ) : <div style={{ fontSize: 12.5, color: C.mute, marginTop: 6, lineHeight: 1.3 }}>Not tracked at this level</div>}
            </div>
          )
        })}
      </div>
      <p style={{ margin: '8px 0 0', fontSize: 13.5, lineHeight: 1.5, color: '#3d382f' }}>
        <b style={{ color: ORANGE_TEXT }}>{all.toLocaleString('en-US')}</b> of {grid.pool.toLocaleString('en-US')} same-hand pitchers throw this pitch inside the tolerance on <b>all {matchKeys(grid).length}</b> measures that describe the pitch at once (the share thrown is shown but does not decide the match: that belongs to his pitch mix). Each cell counts the pitchers inside on that measure alone.
      </p>
    </div>
  )
}
