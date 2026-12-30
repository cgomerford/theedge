// src/components/pitch-shape/dash/WhyBars.tsx
//
// "Why the results" as a chart (George, 2026-12-10): his total gap against league pitches with his shape, then each mix effect (who he threw it to, where it crossed the plate,
// the counts he threw it in) as a bar in runs per 100 pitches. Bars point right when the mix cost him runs, left when it saved runs. The effects overlap, so they are drawn
// side by side and never stacked or added up. Pure drawing of the WhyResult the panel already has (decompose.ts); nothing is fetched.
import { C } from '@/components/team/ui'
import { EFFECT_NOTICE, type Why } from '@/lib/pitch-shape/decompose'

const fmt = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`

export default function WhyBars({ why, lc }: { why: Why; lc: string }) {
  const rows: { id: string; label: string; v: number | null; total?: boolean }[] = [
    { id: 'gap', label: `His ${lc} vs pitches within the box`, v: why.gap, total: true },
    ...why.factors.filter(f => f.id === 'platoon' || f.id === 'location' || f.id === 'sequencing').map(f => ({ id: f.id, label: f.id === 'platoon' ? 'Who he threw it to' : f.id === 'location' ? 'Where it crossed the plate' : 'The counts he threw it in', v: f.effect })),
  ]
  const max = Math.max(0.5, ...rows.map(r => Math.abs(r.v ?? 0))) * 1.1
  const pos = (v: number) => 50 + (v / max) * 50
  return (
    <figure style={{ margin: '0 0 14px', background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, color: C.mute, margin: '0 0 6px 0', paddingLeft: 'min(38%, 220px)' }}>
        <span style={{ color: C.goodText }}>← saved him runs</span><span style={{ color: C.badText }}>cost him runs →</span>
      </div>
      <div role="img" aria-label={`Runs per 100 pitches: ${rows.map(r => `${r.label} ${r.v == null ? 'no read' : fmt(r.v)}`).join('; ')}`}>
        {rows.map(r => {
          const v = r.v, small = v != null && !r.total && Math.abs(v) < EFFECT_NOTICE
          const colour = v == null ? C.faint : small ? C.stone : v > 0 ? C.bad : C.good
          return (
            <div key={r.id} style={{ display: 'grid', gridTemplateColumns: 'min(38%, 220px) 1fr 64px', alignItems: 'center', gap: 10, padding: '6px 0', borderTop: r.total ? 0 : `1px solid ${C.line}` }}>
              <span style={{ fontSize: 13, fontWeight: r.total ? 800 : 600, color: C.ink }}>{r.label}</span>
              <span style={{ position: 'relative', height: r.total ? 22 : 16, background: C.sand, borderRadius: 3 }}>
                <span style={{ position: 'absolute', left: '50%', top: -3, bottom: -3, width: 1, background: C.mute }} />
                {v != null && <span style={{ position: 'absolute', top: 0, bottom: 0, left: `${Math.min(50, pos(v))}%`, width: `${Math.abs(pos(v) - 50)}%`, background: colour, borderRadius: 3 }} />}
              </span>
              <span style={{ fontSize: 13, fontWeight: 800, color: colour, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{v == null ? '—' : fmt(v)}</span>
            </div>
          )
        })}
      </div>
      <figcaption style={{ marginTop: 8, fontSize: 12, lineHeight: 1.5, color: C.mute }}>
        Runs per 100 pitches, batting side, so right is worse for him. Top bar: his runs allowed per 100 on the {lc} ({why.his100 == null ? '—' : why.his100.toFixed(2)}) minus league {lc}s with his shape ({why.league100 == null ? '—' : why.league100.toFixed(2)}), {why.hisPitches.toLocaleString()} of his pitches against {why.leaguePitches.toLocaleString()}. This box matches on ride and run only; the gap on the board and in the line above also matches speed and arm angle and is weighted by his sample, so the two can differ. The other bars price his mix at what the league got in each slice for this shape; they overlap, so they are not added up. Grey: under {EFFECT_NOTICE} runs per 100, too small to read. Speed, extension and arm angle are in the table below.
      </figcaption>
    </figure>
  )
}
