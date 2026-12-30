'use client'

// src/components/lab-profile/SimilarMatchBreakdown.tsx
//
// Dedicated Match Breakdown + Ranked Match Board for Pitching Lab -> Similar Pitchers:
//   1. Match Breakdown card (selected comp):
//      - Overall Match score + 4 similarity pillar bars (Pitch Shape 57%, Arsenal Mix 19%, Delivery 14%, Location 10%) + Arsenal Overlap %
//      - Delivery geometry comparison (Arm angle, Extension, Distance to base = 60.5 - ext, Release height, Release side) with deltas & MLB baselines
//      - Closest Match vs Biggest Difference drivers
//      - Process vs Results comparison (IP, ERA, xERA, ERA - xERA gap, K%, BB%, Whiff%, Chase%, GB%, Hard-Hit%)
//   2. Ranked Match Board (all visible comps):
//      - Clickable sticky-first-column hairline table syncing selection across the entire Similar Pitchers tab.

import Link from 'next/link'
import { C, SANS } from '@/components/team/ui'
import { espnHeadshotUrl } from '@/lib/espn-headshot'
import { pitchLabel } from '@/lib/lab/pitch-meta'
import { LEVEL_LABEL, type Level } from '@/lib/milb-shape/levels'
import { ordinal } from '@/lib/ordinal'
import type { SpiderProfile } from '@/lib/similar-pitchers/profiles'
import type { Comp, CompsData } from '@/lib/similar-pitchers/types'
import LockedRows from '@/components/similar-pitchers/LockedRows'
import type { FluidCompNode } from './SimilarFluidMap'

const COMP_BLUE = '#2F6DB5'
const COMP_BLUE_TEXT = '#1E528E'
const RUBBER_TO_PLATE_FT = 60.5

const pillarScore = (d: number) => Math.round(100 * Math.exp(-d / 1.2))
const distToBase = (ext: number | null | undefined) =>
  ext != null && Number.isFinite(ext) ? RUBBER_TO_PLATE_FT - ext : null

const f1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(1))
const f2 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(2))
const pct0 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : `${Math.round(v * 100)}%`)
const pct1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : `${v.toFixed(1)}%`)
const signed = (v: number | null | undefined, d = 1, unit = '') => {
  if (v == null || !Number.isFinite(v)) return '–'
  const sign = v > 0 ? '+' : v < 0 ? '-' : ''
  return `${sign}${Math.abs(v).toFixed(d)}${unit}`
}
const lastOf = (name: string | null | undefined) => (name ?? '').split(' ').slice(-1)[0] || 'Pitcher'

function barTone(score: number): string {
  if (score >= 80) return C.goodText
  if (score >= 62) return C.orange
  return C.mute
}

const CSS = `
.sm{font-family:${SANS};font-variant-numeric:tabular-nums;color:${C.ink};display:grid;gap:16px}
.sm *{box-sizing:border-box}
.sm-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:18px;min-width:0}
.sm-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:14px}
.sm-h{margin:0;font-size:18px;font-weight:800;letter-spacing:-.01em;color:${C.ink}}
.sm-sub{font-size:12px;color:${C.mute};margin:2px 0 0}
.sm-k{font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${C.orangeText};margin:0 0 8px}
.sm-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:20px;align-items:start}
.sm-kpi-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:16px}
.sm-kpi{border:1px solid ${C.line};border-radius:6px;padding:10px 12px;background:${C.cream}}
.sm-kpi-l{font-size:10.5px;font-weight:700;color:${C.mute};text-transform:uppercase;letter-spacing:.06em}
.sm-kpi-v{font-size:24px;font-weight:800;line-height:1.1;margin-top:3px;color:${C.ink}}
.sm-kpi-s{font-size:11px;color:${C.mute};margin-top:2px}
.sm-pillars{display:grid;gap:10px}
.sm-pil{display:grid;gap:4px}
.sm-pil-top{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:12.5px}
.sm-pil-name{font-weight:800;color:${C.ink}}
.sm-pil-wt{font-size:11px;font-weight:600;color:${C.faint};margin-left:5px}
.sm-pil-sc{font-weight:800;font-size:13px}
.sm-track{height:6px;background:${C.sand};border-radius:3px;overflow:hidden}
.sm-fill{height:100%;border-radius:3px;transition:width 240ms cubic-bezier(0.23,1,0.32,1)}
.sm-pil-note{font-size:11px;color:${C.mute}}
.sm-drivers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:16px;padding-top:14px;border-top:1px solid ${C.line}}
.sm-drv{border:1px solid ${C.line};border-radius:6px;padding:10px 12px;background:${C.cream}}
.sm-drv-list{margin:4px 0 0;padding:0;list-style:none;display:grid;gap:5px}
.sm-drv-item{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;border-top:1px solid ${C.line};padding-top:5px}
.sm-drv-item:first-child{border-top:0;padding-top:0}
.sm-tbl-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
.sm-tbl{border-collapse:collapse;width:100%;font-size:12.5px}
.sm-tbl th{text-align:right;font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:${C.mute};padding:7px 8px;border-bottom:1px solid ${C.lineStrong};white-space:nowrap}
.sm-tbl td{text-align:right;padding:9px 8px;border-top:1px solid ${C.soft};white-space:nowrap}
.sm-tbl th:first-child,.sm-tbl td:first-child{text-align:left;position:sticky;left:0;background:${C.card};z-index:1}
.sm-tbl .o{color:${C.orangeText};font-weight:800}
.sm-tbl .b{color:${COMP_BLUE_TEXT};font-weight:700}
.sm-tbl .pos{color:${C.goodText};font-weight:700}
.sm-tbl .neg{color:${C.badText};font-weight:700}
.sm-tbl .neu{color:${C.mute}}
.sm-rank-row{cursor:pointer;transition:background 140ms ease}
.sm-rank-row:hover td{background:${C.soft}}
.sm-rank-row[aria-selected=true] td{background:${C.orangeTint}}
.sm-rank-row[aria-selected=true] td:first-child{background:${C.orangeTint}}
.sm-rank-btn{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:8px;min-height:40px;width:100%;text-align:left}
.sm-rank-btn:focus-visible{outline:2px solid ${C.orange};outline-offset:2px;border-radius:4px}
.sm-face{width:28px;height:28px;border-radius:50%;overflow:hidden;border:1px solid ${C.lineStrong};background:${C.sand};flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;position:relative;font-size:10px;font-weight:800;color:${C.ink}}
.sm-face img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:top;background:${C.card}}
.sm-swatch{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px;vertical-align:middle}
.sm-foot{font-size:11px;color:${C.faint};margin:10px 0 0;line-height:1.45}
.sm-divider{margin-top:16px;padding-top:16px;border-top:1px solid ${C.line}}
@media(max-width:1040px){.sm-grid2{grid-template-columns:minmax(0,1fr)}.sm-kpi-strip{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:640px){.sm-drivers{grid-template-columns:minmax(0,1fr)}}
@media(prefers-reduced-motion:reduce){.sm-fill,.sm-rank-row{transition:none}}
`

type DriverItem = { label: string; detail: string; dist: number }

function buildDrivers(
  data: CompsData,
  comp: Comp | null,
  targetProfile: SpiderProfile | null,
  compProfile: SpiderProfile | null,
): { closest: DriverItem[]; different: DriverItem[] } {
  const items: DriverItem[] = []
  const t = data.target

  if (comp) {
    const td = t.delivery
    const cd = comp.delivery
    if (td.arm != null && cd.arm != null) {
      const diff = cd.arm - td.arm
      items.push({ label: 'Arm angle', detail: `${Math.round(td.arm)}° vs ${Math.round(cd.arm)}° (${signed(diff, 0, '°')})`, dist: Math.abs(diff) / 6 })
    }
    if (td.ext != null && cd.ext != null) {
      const diff = cd.ext - td.ext
      items.push({ label: 'Extension', detail: `${f2(td.ext)} vs ${f2(cd.ext)} ft (${signed(diff, 2, ' ft')})`, dist: Math.abs(diff) / 0.5 })
    }
    if (td.relz != null && cd.relz != null) {
      const diff = cd.relz - td.relz
      items.push({ label: 'Release height', detail: `${f2(td.relz)} vs ${f2(cd.relz)} ft (${signed(diff, 2, ' ft')})`, dist: Math.abs(diff) / 0.3 })
    }
    if (td.relx != null && cd.relx != null) {
      const diff = cd.relx - td.relx
      items.push({ label: 'Release side', detail: `${f2(Math.abs(td.relx))} vs ${f2(Math.abs(cd.relx))} ft (${signed(diff, 2, ' ft')})`, dist: Math.abs(diff) / 0.4 })
    }
    for (const line of comp.lines) {
      if (line.theirs && line.d != null) {
        const dv = line.mine.velo != null && line.theirs.velo != null ? signed(line.theirs.velo - line.mine.velo, 1, ' mph') : null
        const di = line.mine.ivb != null && line.theirs.ivb != null ? signed(line.theirs.ivb - line.mine.ivb, 1, '" IVB') : null
        items.push({
          label: `${pitchLabel(line.type)} shape`,
          detail: [`Match ${pillarScore(line.d)}`, dv, di].filter(Boolean).join(' · '),
          dist: line.d,
        })
      } else if (!line.theirs && line.usage >= 0.1) {
        items.push({
          label: `${pitchLabel(line.type)} absent`,
          detail: `${lastOf(t.name)} throws ${pct0(line.usage)}, ${lastOf(comp.name)} throws 0%`,
          dist: 3.0,
        })
      }
    }
    items.push({
      label: 'Arsenal mix',
      detail: `Mix score ${pillarScore(comp.groups.mix)} · ${pct0(comp.coverage)} overlap`,
      dist: comp.groups.mix,
    })
  } else if (targetProfile && compProfile) {
    const specs: [string, number | null, number | null, number, string][] = [
      ['K%', targetProfile.raw.k, compProfile.raw.k, 5.0, '%'],
      ['BB%', targetProfile.raw.bb, compProfile.raw.bb, 2.5, '%'],
      ['Whiff%', targetProfile.raw.whiff, compProfile.raw.whiff, 4.5, '%'],
      ['Chase%', targetProfile.raw.chase, compProfile.raw.chase, 3.5, '%'],
      ['Ground-ball%', targetProfile.raw.gb, compProfile.raw.gb, 7.0, '%'],
      ['Hard-hit%', targetProfile.raw.hh, compProfile.raw.hh, 4.5, '%'],
      ['Fastball velo', targetProfile.raw.velo, compProfile.raw.velo, 2.2, ' mph'],
    ]
    for (const [label, a, b, scale, unit] of specs) {
      if (a == null || b == null) continue
      const diff = b - a
      items.push({
        label,
        detail: `${f1(a)}${unit} vs ${f1(b)}${unit} (${signed(diff, 1, unit)})`,
        dist: Math.abs(diff) / scale,
      })
    }
  }

  const sorted = [...items].sort((a, b) => a.dist - b.dist)
  const closest = sorted.slice(0, 3)
  const used = new Set(closest.map(x => x.label))
  const different = [...sorted].reverse().filter(x => !used.has(x.label)).slice(0, 3)
  return { closest, different }
}

export default function SimilarMatchBreakdown({
  data,
  lens,
  nodes,
  activeNode,
  activeShapeComp,
  targetProfile,
  activeProfile,
  profilesById,
  isPro,
  onSelect,
}: {
  data: CompsData
  lens: 'shape' | 'outcome'
  nodes: FluidCompNode[]
  activeNode: FluidCompNode
  activeShapeComp: Comp | null
  targetProfile: SpiderProfile | null
  activeProfile: SpiderProfile | null
  profilesById: Record<number, SpiderProfile>
  isPro: boolean
  onSelect: (id: number) => void
}) {
  const t = data.target
  const tLast = lastOf(t.name)
  const cLast = lastOf(activeNode.name)
  const levelLabel = data.partial ? (LEVEL_LABEL[data.level as Level] ?? data.level.toUpperCase()) : 'MLB'

  const shapeById = new Map<number, Comp>(data.comps.map(c => [c.id, c]))
  const pillars = activeShapeComp
    ? [
        {
          key: 'shape',
          label: 'Pitch shape',
          weight: '57% wt',
          score: pillarScore(activeShapeComp.groups.shape),
          note: data.partial
            ? 'Velocity, ride (IVB), and run (HB) across shared pitches'
            : 'Velocity, ride (IVB), run (HB), and spin across shared pitches',
        },
        {
          key: 'mix',
          label: 'Arsenal mix',
          weight: '19% wt',
          score: pillarScore(activeShapeComp.groups.mix),
          note: `${pct0(activeShapeComp.coverage)} primary pitch usage overlap`,
        },
        {
          key: 'delivery',
          label: 'Delivery',
          weight: '14% wt',
          score: pillarScore(activeShapeComp.groups.delivery),
          note: data.partial
            ? 'Arm angle (MiLB feed omits release coordinates and extension)'
            : 'Arm angle, extension, release height, and release side',
        },
        {
          key: 'location',
          label: 'Location',
          weight: '10% wt',
          score: pillarScore(activeShapeComp.groups.location),
          note: data.partial ? 'Zone rate by pitch type' : 'Zone rate and plate height/side by pitch type',
        },
      ]
    : null

  const td = t.delivery
  const cd = activeShapeComp?.delivery ?? { arm: activeProfile?.raw.slot ?? null, ext: null, relz: null, relx: null }
  const tDist = distToBase(td.ext)
  const cDist = distToBase(cd.ext)
  const medDist = distToBase(t.deliveryDist.ext?.med)

  const deliveryRows: {
    label: string
    his: number | null
    comp: number | null
    fmt: (v: number) => string
    diffFmt: (d: number) => string
    med: string
    pctLabel: string | null
  }[] = [
    {
      label: 'Arm angle',
      his: td.arm,
      comp: cd.arm,
      fmt: v => `${Math.round(v)}°`,
      diffFmt: d => signed(d, 0, '°'),
      med: t.deliveryDist.arm ? `${Math.round(t.deliveryDist.arm.med)}°` : '–',
      pctLabel: t.deliveryDist.arm ? ordinal(Math.round(t.deliveryDist.arm.pct)) : null,
    },
    {
      label: 'Extension',
      his: td.ext,
      comp: cd.ext,
      fmt: v => `${f2(v)} ft`,
      diffFmt: d => signed(d, 2, ' ft'),
      med: t.deliveryDist.ext ? `${f2(t.deliveryDist.ext.med)} ft` : '–',
      pctLabel: t.deliveryDist.ext ? ordinal(Math.round(t.deliveryDist.ext.pct)) : null,
    },
    {
      label: 'Distance to base',
      his: tDist,
      comp: cDist,
      fmt: v => `${f2(v)} ft`,
      diffFmt: d => signed(d, 2, ' ft'),
      med: medDist != null ? `${f2(medDist)} ft` : '–',
      pctLabel: t.deliveryDist.ext ? ordinal(Math.max(1, Math.min(99, 100 - Math.round(t.deliveryDist.ext.pct)))) : null,
    },
    {
      label: 'Release height',
      his: td.relz,
      comp: cd.relz,
      fmt: v => `${f2(v)} ft`,
      diffFmt: d => signed(d, 2, ' ft'),
      med: t.deliveryDist.relz ? `${f2(t.deliveryDist.relz.med)} ft` : '–',
      pctLabel: t.deliveryDist.relz ? ordinal(Math.round(t.deliveryDist.relz.pct)) : null,
    },
    {
      label: 'Release side',
      his: td.relx != null ? Math.abs(td.relx) : null,
      comp: cd.relx != null ? Math.abs(cd.relx) : null,
      fmt: v => `${f2(v)} ft`,
      diffFmt: d => signed(d, 2, ' ft'),
      med: t.deliveryDist.relx ? `${f2(Math.abs(t.deliveryDist.relx.med))} ft` : '–',
      pctLabel: t.deliveryDist.relx ? ordinal(Math.round(t.deliveryDist.relx.pct)) : null,
    },
  ]

  const { closest, different } = buildDrivers(data, activeShapeComp, targetProfile, activeProfile)

  const tEraGap = targetProfile?.era != null && targetProfile?.xera != null ? targetProfile.era - targetProfile.xera : null
  const cEraGap = activeProfile?.era != null && activeProfile?.xera != null ? activeProfile.era - activeProfile.xera : null

  const outcomeRows: {
    label: string
    his: number | null
    comp: number | null
    fmt: (v: number) => string
    diffFmt: (d: number) => string
    lowerBetter?: boolean
    higherBetter?: boolean
    hisPct?: number | null
  }[] = [
    { label: 'Innings (sample)', his: targetProfile?.ip ?? null, comp: activeProfile?.ip ?? null, fmt: v => f1(v), diffFmt: d => signed(d, 1) },
    { label: 'ERA', his: targetProfile?.era ?? null, comp: activeProfile?.era ?? null, fmt: v => f2(v), diffFmt: d => signed(d, 2), lowerBetter: true },
    { label: 'xERA', his: targetProfile?.xera ?? null, comp: activeProfile?.xera ?? null, fmt: v => f2(v), diffFmt: d => signed(d, 2), lowerBetter: true },
    { label: 'ERA - xERA (luck gap)', his: tEraGap, comp: cEraGap, fmt: v => signed(v, 2), diffFmt: d => signed(d, 2) },
    { label: 'K%', his: targetProfile?.raw.k ?? null, comp: activeProfile?.raw.k ?? null, fmt: pct1, diffFmt: d => signed(d, 1, ' pts'), higherBetter: true, hisPct: targetProfile?.pct.k },
    { label: 'BB%', his: targetProfile?.raw.bb ?? null, comp: activeProfile?.raw.bb ?? null, fmt: pct1, diffFmt: d => signed(d, 1, ' pts'), lowerBetter: true, hisPct: targetProfile?.pct.control },
    { label: 'Whiff%', his: targetProfile?.raw.whiff ?? null, comp: activeProfile?.raw.whiff ?? null, fmt: pct1, diffFmt: d => signed(d, 1, ' pts'), higherBetter: true, hisPct: targetProfile?.pct.whiff },
    { label: 'Chase%', his: targetProfile?.raw.chase ?? null, comp: activeProfile?.raw.chase ?? null, fmt: pct1, diffFmt: d => signed(d, 1, ' pts'), higherBetter: true, hisPct: targetProfile?.pct.chase },
    { label: 'Ground-ball%', his: targetProfile?.raw.gb ?? null, comp: activeProfile?.raw.gb ?? null, fmt: pct1, diffFmt: d => signed(d, 1, ' pts'), higherBetter: true, hisPct: targetProfile?.pct.gb },
    { label: 'Hard-hit%', his: targetProfile?.raw.hh ?? null, comp: activeProfile?.raw.hh ?? null, fmt: pct1, diffFmt: d => signed(d, 1, ' pts'), lowerBetter: true, hisPct: targetProfile?.pct.soft },
  ]
  const hasAnyOutcomes = outcomeRows.some(r => r.his != null || r.comp != null)

  return (
    <div className="sm">
      <style>{CSS}</style>

      {/* 1. Dedicated Match Breakdown Card */}
      <section className="sm-card" aria-label="Match breakdown">
        <div className="sm-head">
          <div>
            <h3 className="sm-h">
              Match breakdown: {tLast} vs {activeNode.name}
            </h3>
            <p className="sm-sub">
              Rank #{activeNode.rank} {lens === 'outcome' ? 'Result profile' : 'Pitch shape'} comp · {activeNode.team ?? 'MLB'} · {activeNode.archetype}
            </p>
          </div>
          <div style={{ fontSize: 12, color: C.mute }}>
            <i className="sm-swatch" style={{ background: C.orange }} />
            <b style={{ color: C.ink }}>{tLast}</b>
            <span style={{ margin: '0 8px' }}>vs</span>
            <i className="sm-swatch" style={{ background: COMP_BLUE }} />
            <b style={{ color: C.ink }}>{cLast}</b>
          </div>
        </div>

        {/* KPI Anchor Strip */}
        <div className="sm-kpi-strip">
          <div className="sm-kpi">
            <div className="sm-kpi-l">Match index</div>
            <div className="sm-kpi-v" style={{ color: C.orangeText }}>{Math.round(activeNode.score)}</div>
            <div className="sm-kpi-s">0-100 ranking aid (not a %)</div>
          </div>
          <div className="sm-kpi">
            <div className="sm-kpi-l">Arsenal overlap</div>
            <div className="sm-kpi-v">{activeShapeComp ? pct0(activeShapeComp.coverage) : '–'}</div>
            <div className="sm-kpi-s">
              {activeShapeComp ? `${activeShapeComp.lines.filter(l => l.theirs).length}/${activeShapeComp.lines.length} primary pitches shared` : 'Result-profile lens'}
            </div>
          </div>
          <div className="sm-kpi">
            <div className="sm-kpi-l">Arm angle gap</div>
            <div className="sm-kpi-v">
              {td.arm != null && cd.arm != null ? signed(cd.arm - td.arm, 0, '°') : '–'}
            </div>
            <div className="sm-kpi-s">
              {td.arm != null ? `${Math.round(td.arm)}°` : '–'} vs {cd.arm != null ? `${Math.round(cd.arm)}°` : '–'}
            </div>
          </div>
          <div className="sm-kpi">
            <div className="sm-kpi-l">Dist to base</div>
            <div className="sm-kpi-v">
              {tDist != null && cDist != null ? signed(cDist - tDist, 2, ' ft') : tDist != null ? `${f2(tDist)} ft` : '–'}
            </div>
            <div className="sm-kpi-s">
              {tDist != null ? `${f2(tDist)} ft` : '–'} vs {cDist != null ? `${f2(cDist)} ft` : '–'} (60.5 - ext)
            </div>
          </div>
        </div>

        {/* Left: 4-Pillar Match Bars | Right: Delivery Geometry Table */}
        <div className="sm-grid2">
          <div>
            <h4 className="sm-k">4-pillar similarity breakdown</h4>
            {pillars ? (
              <div className="sm-pillars">
                {pillars.map(p => (
                  <div key={p.key} className="sm-pil">
                    <div className="sm-pil-top">
                      <span>
                        <span className="sm-pil-name">{p.label}</span>
                        <span className="sm-pil-wt">{p.weight}</span>
                      </span>
                      <span className="sm-pil-sc" style={{ color: barTone(p.score) }}>
                        {p.score}
                      </span>
                    </div>
                    <div className="sm-track">
                      <div className="sm-fill" style={{ width: `${Math.max(4, Math.min(100, p.score))}%`, background: barTone(p.score) }} />
                    </div>
                    <div className="sm-pil-note">{p.note}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="sm-sub" style={{ lineHeight: 1.55 }}>
                {activeNode.name} matched {tLast} on the Result Profile lens (K%, BB%, GB%, Whiff%, Chase%, Hard-Hit%, Barrel%, and velocity) and is outside {tLast}&apos;s top 10 pitch-shape comps. Switch to Pitch shape on the map above to inspect full 4-pillar shape matches.
              </p>
            )}
          </div>

          <div>
            <h4 className="sm-k">Delivery geometry (release point &amp; distance)</h4>
            <div className="sm-tbl-wrap">
              <table className="sm-tbl">
                <thead>
                  <tr>
                    <th>Measure</th>
                    <th>{tLast}</th>
                    <th>{cLast}</th>
                    <th>Diff</th>
                    <th>Same-hand med</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveryRows.map(r => {
                    const diff = r.his != null && r.comp != null ? r.comp - r.his : null
                    return (
                      <tr key={r.label}>
                        <td>
                          <b>{r.label}</b>
                          {r.pctLabel && <span style={{ color: C.faint, fontSize: 11, marginLeft: 6 }}>{r.pctLabel}</span>}
                        </td>
                        <td className="o">{r.his != null ? r.fmt(r.his) : '–'}</td>
                        <td className="b">{r.comp != null ? r.fmt(r.comp) : '–'}</td>
                        <td className="neu">{diff != null ? r.diffFmt(diff) : '–'}</td>
                        <td className="neu">{r.med}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="sm-foot">
              {data.partial
                ? `${levelLabel} tracks arm angle only. Release extension, distance to base, and release coordinates are untracked at this level.`
                : `Distance to base = 60.50 ft minus release extension. Percentiles compare ${tLast} against same-hand MLB pitchers (${t.deliveryDist.arm?.n ?? 0} arms).`}
            </p>
          </div>
        </div>

        {/* Closest Match vs Biggest Difference Drivers */}
        {(closest.length > 0 || different.length > 0) && (
          <div className="sm-drivers">
            <div className="sm-drv">
              <div className="sm-k" style={{ color: C.goodText, marginBottom: 4 }}>Closest match drivers</div>
              <ul className="sm-drv-list">
                {closest.map(d => (
                  <li key={d.label} className="sm-drv-item">
                    <b>{d.label}</b>
                    <span style={{ color: C.body }}>{d.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="sm-drv">
              <div className="sm-k" style={{ color: C.mute, marginBottom: 4 }}>Biggest differences</div>
              <ul className="sm-drv-list">
                {different.map(d => (
                  <li key={d.label} className="sm-drv-item">
                    <b>{d.label}</b>
                    <span style={{ color: C.body }}>{d.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Process vs Results Gap */}
        {hasAnyOutcomes && (
          <div className="sm-divider">
            <h4 className="sm-k">Process vs results ({data.season} MLB context, excluded from shape distance)</h4>
            <div className="sm-tbl-wrap">
              <table className="sm-tbl">
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th>{tLast}</th>
                    <th>{cLast}</th>
                    <th>Gap ({tLast} - {cLast})</th>
                    <th>{tLast} MLB pct</th>
                  </tr>
                </thead>
                <tbody>
                  {outcomeRows.map(r => {
                    const gap = r.his != null && r.comp != null ? r.his - r.comp : null
                    const gapCls =
                      gap == null || Math.abs(gap) < 1e-6
                        ? 'neu'
                        : r.lowerBetter
                          ? gap < 0 ? 'pos' : 'neg'
                          : r.higherBetter
                            ? gap > 0 ? 'pos' : 'neg'
                            : 'neu'
                    return (
                      <tr key={r.label}>
                        <td><b>{r.label}</b></td>
                        <td className="o">{r.his != null ? r.fmt(r.his) : '–'}</td>
                        <td className="b">{r.comp != null ? r.fmt(r.comp) : '–'}</td>
                        <td className={gapCls}>{gap != null ? r.diffFmt(gap) : '–'}</td>
                        <td className="neu">{r.hisPct != null ? ordinal(r.hisPct) : '–'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="sm-foot">
              Similarity ranks physical delivery, pitch shape, mix, and location only. Negative ERA - xERA means actual ERA outperformed expected contact and strikeout quality; positive means ERA trailed xERA.
            </p>
          </div>
        )}
      </section>

      {/* 2. Clickable Ranked Match Board */}
      <section className="sm-card" aria-label="Ranked match board">
        <div className="sm-head">
          <div>
            <h3 className="sm-h">
              Ranked {lens === 'outcome' ? 'result-profile' : 'pitch-shape'} matches
            </h3>
            <p className="sm-sub">
              Tap any pitcher row to inspect their breakdown, arm slot, movement overlay, and spider wheel.
            </p>
          </div>
          <span style={{ fontSize: 12, color: C.mute }}>
            {nodes.length} {nodes.length === 1 ? 'comp shown' : 'comps shown'}
          </span>
        </div>

        <div className="sm-tbl-wrap">
          {lens === 'shape' ? (
            <table className="sm-tbl" style={{ minWidth: 860 }}>
              <thead>
                <tr>
                  <th>Pitcher</th>
                  <th>Match</th>
                  <th>Shape</th>
                  <th>Mix</th>
                  <th>Delivery</th>
                  <th>Location</th>
                  <th>Overlap</th>
                  <th>Arm</th>
                  <th>Ext</th>
                  <th>Dist to base</th>
                  <th>xERA</th>
                  <th>Whiff%</th>
                  <th>Lab</th>
                </tr>
              </thead>
              <tbody>
                {nodes.map(n => {
                  const sc = shapeById.get(n.id) ?? null
                  const prof = n.profile ?? profilesById[n.id] ?? null
                  const selected = n.id === activeNode.id
                  const face = espnHeadshotUrl(n.id)
                  const dist = distToBase(sc?.delivery.ext)
                  return (
                    <tr
                      key={n.id}
                      className="sm-rank-row"
                      aria-selected={selected}
                      onClick={() => onSelect(n.id)}
                    >
                      <td>
                        <button
                          type="button"
                          className="sm-rank-btn"
                          onClick={e => {
                            e.stopPropagation()
                            onSelect(n.id)
                          }}
                        >
                          <span style={{ fontSize: 11, fontWeight: 800, color: selected ? C.orangeText : C.faint, width: 18 }}>
                            #{n.rank}
                          </span>
                          <span className="sm-face">
                            {n.name.split(' ').map(w => w[0]).slice(0, 2).join('')}
                            {face && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={face} alt="" width={28} height={28} onError={e => { e.currentTarget.style.display = 'none' }} />
                            )}
                          </span>
                          <span style={{ minWidth: 0 }}>
                            <b style={{ display: 'block', fontSize: 13, color: C.ink }}>{n.name}</b>
                            <span style={{ fontSize: 11, color: C.mute }}>{n.team ?? 'MLB'} · {n.archetype}</span>
                          </span>
                        </button>
                      </td>
                      <td style={{ fontWeight: 800, color: selected ? C.orangeText : C.ink }}>{Math.round(n.score)}</td>
                      <td>{sc ? pillarScore(sc.groups.shape) : '–'}</td>
                      <td>{sc ? pillarScore(sc.groups.mix) : '–'}</td>
                      <td>{sc ? pillarScore(sc.groups.delivery) : '–'}</td>
                      <td>{sc ? pillarScore(sc.groups.location) : '–'}</td>
                      <td>{sc ? pct0(sc.coverage) : '–'}</td>
                      <td>{sc?.delivery.arm != null ? `${Math.round(sc.delivery.arm)}°` : '–'}</td>
                      <td>{sc?.delivery.ext != null ? `${f2(sc.delivery.ext)} ft` : '–'}</td>
                      <td>{dist != null ? `${f2(dist)} ft` : '–'}</td>
                      <td className="neu">{prof?.xera != null ? f2(prof.xera) : '–'}</td>
                      <td className="neu">{prof?.raw.whiff != null ? pct1(prof.raw.whiff) : '–'}</td>
                      <td onClick={e => e.stopPropagation()}>
                        <Link
                          href={`/mlb/lab/pitching-lab/${n.id}`}
                          style={{ color: C.orangeText, fontWeight: 700, textDecoration: 'none', padding: '10px 4px', display: 'inline-block' }}
                        >
                          Open ↗
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <table className="sm-tbl" style={{ minWidth: 820 }}>
              <thead>
                <tr>
                  <th>Pitcher</th>
                  <th>Match</th>
                  <th>IP</th>
                  <th>ERA</th>
                  <th>xERA</th>
                  <th>ERA - xERA</th>
                  <th>K%</th>
                  <th>BB%</th>
                  <th>Whiff%</th>
                  <th>GB%</th>
                  <th>Velo</th>
                  <th>Lab</th>
                </tr>
              </thead>
              <tbody>
                {nodes.map(n => {
                  const prof = n.profile ?? profilesById[n.id] ?? null
                  const selected = n.id === activeNode.id
                  const face = espnHeadshotUrl(n.id)
                  const eraGap = prof?.era != null && prof?.xera != null ? prof.era - prof.xera : null
                  return (
                    <tr
                      key={n.id}
                      className="sm-rank-row"
                      aria-selected={selected}
                      onClick={() => onSelect(n.id)}
                    >
                      <td>
                        <button
                          type="button"
                          className="sm-rank-btn"
                          onClick={e => {
                            e.stopPropagation()
                            onSelect(n.id)
                          }}
                        >
                          <span style={{ fontSize: 11, fontWeight: 800, color: selected ? C.orangeText : C.faint, width: 18 }}>
                            #{n.rank}
                          </span>
                          <span className="sm-face">
                            {n.name.split(' ').map(w => w[0]).slice(0, 2).join('')}
                            {face && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={face} alt="" width={28} height={28} onError={e => { e.currentTarget.style.display = 'none' }} />
                            )}
                          </span>
                          <span style={{ minWidth: 0 }}>
                            <b style={{ display: 'block', fontSize: 13, color: C.ink }}>{n.name}</b>
                            <span style={{ fontSize: 11, color: C.mute }}>{n.team ?? 'MLB'} · {n.archetype}</span>
                          </span>
                        </button>
                      </td>
                      <td style={{ fontWeight: 800, color: selected ? C.orangeText : C.ink }}>{Math.round(n.score)}</td>
                      <td className="neu">{prof?.ip != null ? f1(prof.ip) : '–'}</td>
                      <td>{prof?.era != null ? f2(prof.era) : '–'}</td>
                      <td>{prof?.xera != null ? f2(prof.xera) : '–'}</td>
                      <td className="neu">{eraGap != null ? signed(eraGap, 2) : '–'}</td>
                      <td>{prof?.raw.k != null ? pct1(prof.raw.k) : '–'}</td>
                      <td>{prof?.raw.bb != null ? pct1(prof.raw.bb) : '–'}</td>
                      <td>{prof?.raw.whiff != null ? pct1(prof.raw.whiff) : '–'}</td>
                      <td>{prof?.raw.gb != null ? pct1(prof.raw.gb) : '–'}</td>
                      <td>{prof?.raw.velo != null ? `${f1(prof.raw.velo)}` : '–'}</td>
                      <td onClick={e => e.stopPropagation()}>
                        <Link
                          href={`/mlb/lab/pitching-lab/${n.id}`}
                          style={{ color: C.orangeText, fontWeight: 700, textDecoration: 'none', padding: '10px 4px', display: 'inline-block' }}
                        >
                          Open ↗
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {!isPro && data.hidden > 0 && (
          <div style={{ marginTop: 12 }}>
            <LockedRows count={data.hidden} what="ranked MLB comps" />
          </div>
        )}
      </section>
    </div>
  )
}
