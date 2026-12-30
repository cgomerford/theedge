'use client'

// src/components/lab-profile/OverviewBoard.tsx
//
// Pitcher Overview: the lab's tools down the left (greyed while each is refined), then season and release, beeswarm percentiles and movement,
// then left and right handed hitters, actual against expected, and each pitch's zones against the league. Labels, numbers and samples only: no sentence here is written about the player.
import { useMemo, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import { ChartTips } from '@/components/league-landscape/interactive'
import ScrollCues from './ScrollCues'
import LabRail from './LabRail'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'
import { ReleaseFigure } from '@/components/pitching-lab/dashboard/ArsenalCharts'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { METRICS } from '@/lib/lab-profile/metrics'
import { ordinal } from '@/lib/ordinal'
import type { ReleaseSpot } from '@/lib/pitching-lab/arsenal'   // types only
import type { SeasonProfile, ShapeData } from '@/lib/lab-profile/data'                  // types only
import type { LeagueGap, SidePlan } from '@/lib/lab-profile/overview'                  // types only
import { ActualExpected, LeagueGaps, Splits } from './OverviewSections'
import { Bees, MovePlot, Plot } from './SnapCharts'

const RANKS = {
  pitching: { results: ['era', 'xera', 'xwoba', 'xba'], how: ['velo', 'whiff', 'chase', 'kPct', 'bbPct', 'hh'], title: 'How he pitches', pool: 'pitchers with 50+ innings', under: 'he is under 50 innings' },
  hitting: { results: ['ops', 'xwoba', 'xba', 'xslg'], how: ['batSpeed', 'whiff', 'chase', 'kPct', 'bbPct', 'hh'], title: 'How he hits', pool: 'hitters with 200+ plate appearances', under: 'he is under 200 plate appearances' },
}
const f1 = (v: number | null | undefined) => (v == null ? '–' : v.toFixed(1))
const f2 = (v: number | null | undefined) => (v == null ? '–' : v.toFixed(2))
const p0 = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v * 100)}%`)
const int = (v: number | null | undefined) => (v == null ? '–' : Math.round(v).toLocaleString('en-US'))

export const OVERVIEW_CSS = `
.ov{font-family:${SANS};font-variant-numeric:tabular-nums;color:${C.ink};display:grid;grid-template-columns:176px minmax(0,1fr);gap:16px;align-items:start}
.ov *{box-sizing:border-box}
/* The site's base styles zero every margin, so a popover has to be centred again here. */
.ov-pop:not(:popover-open){display:none}
.ov-pop{position:fixed;inset:0;margin:auto;height:fit-content;width:min(400px,92vw);max-height:88vh;overflow:auto;padding:24px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};color:${C.ink};text-align:left}.ov-pop::backdrop{background:rgba(35,31,27,.5)}
.ov-pop .x{position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;border-radius:6px;background:transparent;font:inherit;font-size:24px;color:${C.mute};cursor:pointer}.ov-pop .x:hover{background:${C.sand}}
.ov-pop .lp-card{border:0;padding:0;background:transparent}.ov-pop .lp-two{display:flex;flex-direction:column;gap:16px}.ov-pop .lp-two button{width:100%!important;min-height:48px;justify-content:center;text-align:center}
.ov-hint{font-size:11px;color:${C.faint}}.ov-read{min-height:44px;font-size:13px}.ov-read small{font-size:11px;color:${C.mute}}
.ov-picks{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}.ov-picks button{min-height:44px;display:flex;align-items:center;gap:6px;padding:0 10px;border:1px solid ${C.line};border-radius:6px;background:${C.card};font:inherit;font-size:12px;font-weight:700;color:${C.ink};cursor:pointer;transition:opacity .2s}.ov-picks button.off{opacity:.4}.ov-picks button[aria-pressed=true]{border-color:${C.ink};background:${C.sand}}.ov-picks i{width:10px;height:10px;border-radius:3px}
.ov-rail{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:8px;min-width:0}
.ov-rail h2{margin:12px 8px 4px;font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText}}
.ov-rail a,.ov-rail span{display:flex;align-items:center;min-height:36px;padding:0 8px;border-radius:6px;font-size:13px;font-weight:600;text-decoration:none;white-space:nowrap}
.ov-rail a{color:${C.ink}}.ov-rail a:hover{background:${C.sand}}.ov-rail a[aria-current=page]{background:${C.orangeTint};color:${C.orangeText};font-weight:800}.ov-rail span{color:${C.faint};opacity:.65}
.ov-main{min-width:0}
.ov-three{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr) minmax(0,1.15fr);gap:16px;align-items:stretch}
.ov-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;min-width:0;display:flex;flex-direction:column}
.ov h3{margin:0 0 12px;font-size:18px;font-weight:700}.ov h3~h3{margin-top:24px}
.ov table{border-collapse:collapse;width:100%;font-size:12px}.ov th{font-size:11px;font-weight:700;color:${C.mute};padding:4px 3px;text-align:right;white-space:nowrap}.ov td{padding:6px 3px;text-align:right;white-space:nowrap;border-top:1px solid ${C.line}}
.ov-tbl{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}
.ov-tbl thead th{font-size:11px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:${C.mute};padding:8px 10px;text-align:right;white-space:nowrap;border-bottom:1.5px solid ${C.lineStrong};background:${C.card}}
.ov-tbl thead th:first-child{text-align:left;position:sticky;left:0;z-index:2;padding-left:4px}
.ov-tbl tbody th{font-size:13px;font-weight:700;color:${C.ink};padding:9px 10px 9px 4px;text-align:left;white-space:nowrap;border-top:1px solid ${C.line};position:sticky;left:0;background:${C.card};z-index:1}
.ov-tbl tbody td{padding:9px 10px;text-align:right;white-space:nowrap;border-top:1px solid ${C.line};color:${C.body}}
.ov-tbl tbody tr:hover th,.ov-tbl tbody tr:hover td{background:${C.cream}}
.ov-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
.ov .use td{border-top:0;height:32px}.ov .use .n{width:36px;font-weight:700}.ov-ub{width:55%}.ov-ub i{display:block;height:14px;border-radius:0 4px 4px 0}
.ov .pn{text-align:left}.ov .pn span{display:inline-block;min-width:68px;border-bottom:3px solid;font-weight:700}
.ov-src{font-size:10px;color:${C.faint};margin:auto 0 0;padding-top:12px;line-height:1.5}
.ov-fig{display:flex;justify-content:center}
.ov-kick{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText};margin:8px 0 4px}
.ov-bees{flex:1;display:flex;flex-direction:column}
.ov-bee{display:grid;grid-template-columns:104px minmax(0,1fr) 68px;gap:0 10px;align-items:center;flex:1;width:100%;min-height:44px;background:none;border:0;border-top:1px solid ${C.line};padding:0;font:inherit;color:${C.ink};cursor:pointer;text-align:left}
.ov-bee:hover{background:${C.soft}}.ov-bee[aria-expanded=true]{background:${C.orangeTint}}
.ov-bee .n{font-size:12px;font-weight:700;color:${C.body}}.ov-bee .v{font-size:14px;font-weight:800;text-align:right;white-space:nowrap}.ov-bee .el{height:34px}
.ov-def{font-size:12px;color:${C.body};line-height:1.45;padding:6px 8px 8px;background:${C.orangeTint}}
.ov-btn{min-height:44px;margin-top:8px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:13px;font-weight:700;color:${C.ink};cursor:pointer}
.ov-link{background:none;border:0;padding:0;font:inherit;font-size:12px;font-weight:700;color:${C.orangeText};cursor:pointer;min-height:44px;align-self:flex-start}
.ov-move .el{height:620px}.ov-move svg{display:block}
.ov .pt th button{width:100%;min-height:36px;border:0;border-bottom:4px solid;background:none;font:inherit;font-weight:800;font-size:12px;color:${C.ink};cursor:pointer}.ov .pt th button[aria-pressed=true]{background:${C.orangeTint}}
.ov .pt td:first-child{text-align:left;font-weight:700;color:${C.mute}}
.ov-h{margin:32px 0 12px}.ov-h:first-child{margin-top:0}.ov-card .ov-h{margin:0 0 8px !important;font-size:18px;font-weight:800;letter-spacing:-.01em;line-height:1.2}
.ov-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:16px;align-items:stretch}
.ov h4{margin:0;font-size:16px;font-weight:700}
.ov-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.ov-tog{display:flex;gap:4px}.ov-tog button{min-height:44px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:12px;font-weight:700;color:${C.ink};cursor:pointer}.ov-tog button[aria-pressed=true]{background:${C.orange};border-color:${C.orange};color:${C.card}}
.ov-maps{display:grid;grid-template-columns:1fr 1fr;gap:12px}.ov-maps figure{margin:0;text-align:center}.ov-maps figcaption{font-size:13px;font-weight:700}.ov-maps small,.ov-lg small{display:block;font-size:11px;font-weight:500;color:${C.faint}}
.ov-seg{display:inline-flex;gap:4px;padding:4px;background:${C.sand};border-radius:6px}.ov-seg button{min-height:44px;padding:0 12px;border:0;border-radius:6px;background:transparent;font:inherit;font-size:12px;font-weight:700;color:${C.body};cursor:pointer;transition:background .2s}.ov-seg button[aria-pressed=true]{background:${C.card};color:${C.ink};outline:1px solid ${C.lineStrong}}.ov-seg button:focus-visible{outline:2px solid ${C.orange}}
.ov-split .ov-maps{flex:1;align-content:center;align-items:center}
.ov-ptw{flex:1;overflow-x:auto;min-width:0}
.ov-pt{width:100%;height:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.ov-pt th,.ov-pt td{padding:8px 4px;text-align:center;border-bottom:1px solid ${C.line};white-space:nowrap}
.ov-pt thead th{font-size:11px;font-weight:700;color:${C.mute};height:28px}.ov-pt thead .grp th{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.faint};border-bottom:0}
.ov-pt tr>:first-child{text-align:left;position:sticky;left:0;background:${C.card};z-index:1}
.ov-pt tbody th{font-size:13px;font-weight:700}.ov-pt tbody th i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px}
/* every other row is tinted; group headings stay white */
.ov tbody tr:nth-child(even)>*{background:${C.soft}}.ov tbody tr.grp>*{background:${C.card}}
.au-r:nth-child(even){background:${C.soft}}
.ov-pt tbody tr:hover>*{background:${C.sand}}
.ov-pt .sep{border-left:1px solid ${C.line}}
.ov-pt .v{display:inline-block;min-width:44px;padding:4px 6px;border-radius:6px;font-size:14px;font-weight:600}.ov-pt .v.lead{background:${C.orangeTint};color:${C.orangeText};font-weight:800}.ov-pt .v.none{color:${C.faint}}
.ov-pt td.mix{min-width:72px}.ov-pt td.mix u{display:block;height:4px;margin:4px auto 0;width:56px;background:${C.sand};border-radius:3px;text-decoration:none;overflow:hidden}.ov-pt td.mix u i{display:block;height:100%;border-radius:3px}
.ov-pt td.thin{opacity:.45}
.ov-pt tfoot th,.ov-pt tfoot td{font-size:11px;font-weight:600;color:${C.faint};border-bottom:0;height:28px}
.ov-ae{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:32px}.ov-ae .db{position:relative;padding-bottom:20px}.ov-ae .dh{display:flex;justify-content:space-between;align-items:baseline}.ov-ae .t{font-size:16px}.ov-ae .dh span{font-size:12px;font-weight:700;color:${C.mute}}
.ov-ae .dv{display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin:8px 0 16px}.ov-ae .dv i,.ov-ae .tr i{display:inline-block;width:14px;height:14px;border-radius:50%;border:3px solid ${C.orange};background:${C.card};vertical-align:-2px;margin-right:4px}.ov-ae i.f{background:${C.orange}}
.ov-ae .tr{position:relative;height:18px}.ov-ae .tr:before{content:'';position:absolute;left:0;right:0;top:8px;height:2px;background:${C.line}}.ov-ae .tr i{position:absolute;top:2px;margin:0;transform:translateX(-50%)}.ov-ae .tr u{position:absolute;top:7px;height:4px;background:${C.orange};opacity:.4}.ov-ae .tr em{position:absolute;top:-3px;height:24px;width:2px;background:${C.stone}}
.ov-ae .db>small{position:absolute;bottom:0;transform:translateX(-50%);font-size:10px;color:${C.mute};white-space:nowrap}
.ov-q{margin:0 0 12px;font-size:13px;color:${C.body}}.ov-q b{color:${C.ink}}
.ov-thumbs{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(112px,1fr);gap:8px;overflow-x:auto;padding:2px;scroll-snap-type:x proximity}
.ov-thumbs button{font:inherit;display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px;background:${C.card};border:1px solid ${C.line};border-top:3px solid;border-radius:6px;cursor:pointer;color:${C.ink};scroll-snap-align:start;transition:background .2s}.ov-thumbs button:hover{background:${C.cream}}.ov-thumbs button[aria-pressed=true]{background:${C.orangeTint};outline:2px solid ${C.ink}}.ov-thumbs b{font-size:13px}.ov-thumbs small{font-size:11px;color:${C.mute}}.ov-thumbs span{display:block;width:100%;max-width:96px;margin-top:4px}
.ov-focus{display:grid;grid-template-columns:minmax(0,400px) minmax(0,1fr) minmax(0,1fr);gap:24px;margin-top:24px;align-items:stretch}
.ov-focus figure{margin:0;text-align:center}.ov-focus figcaption{min-height:44px;margin-top:8px;font-size:12px;color:${C.mute}}.ov-focus figcaption b{display:block;font-size:14px;color:${C.ink}}
.ov-focus>div{display:flex;flex-direction:column;gap:8px}.ov-focus h5{margin:0;font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.faint}}
.ov-focus>div button{flex:1;font:inherit;text-align:left;display:grid;grid-template-columns:48px minmax(0,1fr) 92px;gap:6px 8px;align-content:center;align-items:center;padding:12px;background:${C.card};border:1px solid ${C.line};border-radius:6px;cursor:pointer;color:${C.ink};transition:background .2s}.ov-focus>div button.on{background:${C.sand};border-color:${C.ink}}
.ov-focus .n{grid-column:1/3;font-size:14px;font-weight:700}.ov-focus em{font-style:normal;font-size:14px;font-weight:800;border-radius:6px;text-align:center;padding:2px 0}.ov-focus .w{font-size:11px;color:${C.mute}}.ov-focus u{display:block;height:8px;background:${C.sand};border-radius:3px;overflow:hidden;text-decoration:none}.ov-focus u i{display:block;height:100%;border-radius:3px;transition:width .3s}.ov-focus button b{font-size:12px;text-align:right;white-space:nowrap}.ov-focus button b small{display:inline-block;min-width:52px;font-size:10px;font-weight:500;color:${C.mute}}
.ov-key{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:16px;font-size:11px;font-weight:700;color:${C.body}}.ov-key i{width:180px;height:10px;border-radius:3px}
@media(max-width:1100px){.ov-focus{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.ov-focus figure{grid-column:1/-1;justify-self:center;width:100%;max-width:360px}}
@media(max-width:599px){.ov-focus{grid-template-columns:minmax(0,1fr)}.ov-key i{width:80px}}
.ov-empty{font-size:13px;color:${C.mute}}
.ov button:focus-visible,.ov a:focus-visible{outline:2px solid ${C.orange};outline-offset:-2px}
@media(max-width:1350px){.ov-three{grid-template-columns:1fr 1fr}.ov-three>:last-child{grid-column:1/-1}.ov-split{grid-template-columns:minmax(0,1fr)}.ov-ae{grid-template-columns:1fr 1fr}}
@media(max-width:899px){.ov{grid-template-columns:minmax(0,1fr)}.ov-rail{position:static;display:flex;overflow-x:auto;gap:4px;scroll-snap-type:x proximity}.ov-rail>div{display:flex;gap:4px}.ov-rail h2{display:none}.ov-rail a,.ov-rail span{min-height:44px;scroll-snap-align:start}
.ov-three{grid-template-columns:minmax(0,1fr)}.ov-move .el{height:320px}.ov-ae{grid-template-columns:minmax(0,1fr)}.ov-maps{gap:4px}.ov .pt{font-size:11px}}
`

type Props = { s: SeasonProfile; shape: ShapeData | null; spots: ReleaseSpot[]; plans: SidePlan[]; gaps: LeagueGap[] | null; base: string }

export default function OverviewBoard({ s, shape, spots, plans, gaps, base }: Props) {
  const x = s.stats, types = shape?.L.types ?? [], pool = shape ? shape.league.hands[shape.L.throws] : {}
  const [sel, setSel] = useState(types[0]?.code ?? ''), [armOn, setArmOn] = useState<string | null>(null)
  const mxU = Math.max(0.01, ...types.map(t => t.usage))
  const lgVelo = (c: string) => { const g = pool[c]; return g?.velo.length ? g.velo.reduce((a, b) => a + b, 0) / g.velo.length : null }
  // The arm-angle drawing needs a measured angle on his main pitch; without one it is not drawn.
  const release = spots.length && spots[0].arm != null ? spots : null
  const names = Object.fromEntries(types.map(t => [t.code, pitchLabel(t.code)]))

  const shareSpec = useMemo<TabShareCardSpec>(() => {
    const kpiOf = (k: string) => s.swarms.find(m => m.key === k)?.pct ?? null
    const rvMap = new Map((shape?.results ?? []).map(r => [r.code, r.rv100]))
    const sortedTypes = types.slice(0, 6).map(t => ({
      code: t.code,
      name: pitchLabel(t.code),
      color: pitchColor(t.code),
      ivb: t.ivb ?? 0,
      hb: t.hb ?? 0,
      usage: t.usage,
      velo: t.velo,
      whiff: t.whiff,
      rv100: rvMap.get(t.code) ?? null,
    }))
    const topPitch = sortedTypes[0]
    const bestRv = [...sortedTypes].filter(t => t.rv100 != null).sort((a, b) => (b.rv100 ?? -99) - (a.rv100 ?? -99))[0]
    return {
      tabKey: 'overview',
      tabLabel: 'Overview',
      headline: `${s.season} season profile: run prevention, percentiles, and pitch movement.`,
      season: s.season,
      sampleNote: `${int(x.np)} pitches tracked · MLB percentiles vs ${s.poolN} pitchers (50+ IP) · Baseball Savant`,
      kpis: [
        { label: 'ERA / xERA', value: f2(x.era), sub: `xERA ${f2(x.xera)} · FIP ${f2(x.fip)}`, pct: kpiOf('xera') },
        { label: 'Strikeout %', value: x.kPct != null ? `${(x.kPct * 100).toFixed(1)}%` : '–', sub: `BB% ${x.bbPct != null ? `${(x.bbPct * 100).toFixed(1)}%` : '–'}`, pct: kpiOf('kPct') },
        { label: 'Whiff %', value: x.whiff != null ? `${(x.whiff * 100).toFixed(1)}%` : '–', sub: `Chase ${x.chase != null ? `${(x.chase * 100).toFixed(1)}%` : '–'}`, pct: kpiOf('whiff') },
        { label: 'Fastball', value: x.velo != null ? `${x.velo.toFixed(1)} mph` : '–', sub: `xwOBA ${x.xwoba != null ? x.xwoba.toFixed(3).replace(/^0/, '') : '–'}`, pct: kpiOf('velo') },
      ],
      visual: {
        kind: 'movement',
        title: 'Pitch movement & arsenal mix',
        subtitle: 'Induced vertical break vs arm-side run (inches) with velocity & RV/100',
        throws: shape?.L.throws ?? 'R',
        pitches: sortedTypes,
      },
      highlights: [
        ...(topPitch ? [{ label: 'Primary pitch', value: `${topPitch.name} (${p0(topPitch.usage)})`, tone: 'blue' as const }] : []),
        ...(bestRv && bestRv.rv100 != null ? [{ label: 'Best run value', value: `${bestRv.name} (${bestRv.rv100 > 0 ? '+' : ''}${bestRv.rv100.toFixed(1)} / 100)`, tone: bestRv.rv100 >= 0 ? 'good' as const : 'bad' as const }] : []),
        { label: 'Season line', value: `${int(x.w)}-${int(x.l)} · ${x.outs != null ? `${Math.floor(x.outs / 3)}.${x.outs % 3}` : '–'} IP · ${f2(x.whip)} WHIP` },
      ],
    }
  }, [s, x, shape, types])
  useTabShareCard(shareSpec)

  return (
    <div className="ov">
      <style>{OVERVIEW_CSS}</style>
      <ScrollCues />
      <LabRail base={base} active="" />

      <div className="ov-main">
        <div className="ov-three">
          <section className="ov-card">
            <h3>{s.season} season</h3>
            <div className="ov-scroll"><table>
              <thead><tr>{['W', 'L', 'ERA', 'G', 'GS', 'SV', 'IP', 'SO', 'WHIP'].map(h => <th key={h}>{h}</th>)}</tr></thead>
              <tbody><tr>{[int(x.w), int(x.l), f2(x.era), int(x.g), int(x.gs), int(x.sv), x.outs == null ? '–' : `${Math.floor(x.outs / 3)}.${x.outs % 3}`, int(x.so), f2(x.whip)].map((v, i) => <td key={i} style={{ fontWeight: 700, fontSize: 13 }}>{v}</td>)}</tr></tbody>
            </table></div>
            <h3>His pitches</h3>
            {types.length ? <table className="use">
              <thead><tr><th style={{ textAlign: 'left' }}>Pitch</th><th style={{ textAlign: 'left' }}>Thrown</th><th /><th>RV/100</th></tr></thead>
              <tbody>{types.map(t => { const rv = shape!.results.find(r => r.code === t.code)?.rv100; return (
                <tr key={t.code}>
                  <td className="pn"><span style={{ borderColor: pitchColor(t.code) }}>{pitchLabel(t.code)}</span></td>
                  <td className="ov-ub"><i style={{ width: `${(100 * t.usage) / mxU}%`, background: pitchColor(t.code) }} /></td><td className="n">{p0(t.usage)}</td>
                  <td style={{ fontWeight: 800, color: !rv ? C.body : rv > 0 ? C.orangeText : C.blueText }}>{rv == null ? '–' : `${rv > 0 ? '+' : ''}${rv.toFixed(1)}`}</td>
                </tr>) })}</tbody>
            </table> : <p className="ov-empty">His pitch-by-pitch log is not stored yet.</p>}
            {release && <><h3>Release point and arm angle</h3><div className="ov-fig"><div style={{ width: '100%', maxWidth: 340 }}><ChartTips><ReleaseFigure onHover={setArmOn} spots={release} throws={shape?.L.throws ?? 'R'} sel={armOn ?? sel} width={340} names={names} /></ChartTips></div></div></>}
            <p className="ov-src">{int(x.np)} pitches. RV/100 = runs saved per 100 of that pitch; above zero is good for him. The figure is a drawing; hand position and angle are measured.</p>
          </section>

          <Percentiles s={s} role="pitching" />

          <section className="ov-card">
            <h3>How his pitches move</h3>
            {shape && types.length ? <>
              <Plot w0={500} h0={500} className="ov-move" label="Movement of each of his pitches in inches">{(W, H) => <MovePlot L={shape.L} pool={pool} sel={sel} onPick={setSel} W={W} H={H} />}</Plot>
              <div className="ov-scroll"><table className="pt">
                <thead><tr><th />{types.map(t => <th key={t.code}><button type="button" aria-pressed={sel === t.code} onClick={() => setSel(t.code)} style={{ borderColor: pitchColor(t.code) }}>{t.code}</button></th>)}</tr></thead>
                <tbody>
                  <tr><td>mph</td>{types.map(t => <td key={t.code} style={{ fontWeight: 800 }}>{f1(t.velo)}</td>)}</tr>
                  <tr><td>{shape.L.throws}HP league</td>{types.map(t => <td key={t.code} style={{ color: C.mute }}>{f1(lgVelo(t.code))}</td>)}</tr>
                  <tr><td>Whiff%</td>{types.map(t => <td key={t.code}>{p0(t.whiff)}</td>)}</tr>
                  <tr><td>Spin</td>{types.map(t => <td key={t.code}>{t.spin == null ? '–' : Math.round(t.spin)}</td>)}</tr>
                </tbody>
              </table></div>
            </> : <p className="ov-empty">No pitch tracking is stored for him, so there is no movement plot.</p>}
            <p className="ov-src">Induced break in inches. Shaded: the league, same pitch and hand. Tap a pitch code.</p>
          </section>
        </div>

        {types.length > 0 && <Splits plans={plans} codes={types.map(t => t.code)} role="pitching" />}
        <ActualExpected s={s} role="pitching" />
        {shape && types.length > 0 && <LeagueGaps gaps={gaps} throws={shape.L.throws} />}
      </div>
    </div>
  )
}

export function Percentiles({ s, role }: { s: SeasonProfile; role: 'pitching' | 'hitting' }) {
  const w = RANKS[role]
  const [all, setAll] = useState(false), [open, setOpen] = useState<string | null>(null), [scale, setScale] = useState<'pct' | 'grade'>('pct')
  const rest = METRICS[role].map(m => m.key).filter(k => !w.results.includes(k) && !w.how.includes(k))
  const row = (key: string) => {
    const m = METRICS[role].find(q => q.key === key)!, d = s.swarms.find(q => q.key === key)!, on = open === key
    const ahead = d.value == null ? 0 : d.vals.filter(v => v != null && (m.lowerBetter ? v < d.value! : v > d.value!)).length
    return (
      <div key={key} style={{ display: 'flex', flexDirection: 'column', flex: '1 0 auto' }}>
        <button type="button" className="ov-bee" aria-expanded={on} onClick={() => setOpen(on ? null : key)}
          aria-label={`${m.label} ${d.value == null ? 'not measured' : m.fmt(d.value)}${d.pct == null ? '' : `, ${ordinal(d.pct)} percentile`}`}>
          <span className="n">{m.label}</span>
          <Plot w0={280} h0={34}>{(W, H) => <Bees d={d} m={m} scale={scale} dashed={!s.inPool} W={W} H={H} />}</Plot>
          <span className="v">{d.value == null ? '–' : m.fmt(d.value)}</span>
        </button>
        {on && <div className="ov-def" aria-live="polite">{m.what}{d.value != null && d.pct != null && <> {s.inPool && <b>{m.lowerBetter === null ? `${ordinal(ahead + 1)} most` : `Rank ${ahead + 1}`} of {d.vals.filter(v => v != null).length + 1}. </b>}League middle {m.fmt(d.median)}.</>}</div>}
      </div>
    )
  }
  return (
    <section className="ov-card">
      <h3>Percentile rankings</h3>
      <div className="ov-bees">
        <div className="ov-kick">Results</div>{w.results.map(row)}
        <div className="ov-kick">{w.title}</div>{w.how.map(row)}
        {all && <><div className="ov-kick">The rest</div>{rest.map(row)}</>}
      </div>
      <button type="button" className="ov-btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : 'Show all'}</button>
      <button type="button" className="ov-link" onClick={() => setScale(scale === 'pct' ? 'grade' : 'pct')}>{scale === 'pct' ? 'Show 20–80 grades' : 'Show percentiles'}</button>
      <p className="ov-src">Each dot is one of {s.poolN} {w.pool}; the thin line is the league middle. {scale === 'pct' ? 'Circle = his percentile' : 'Circle = his grade, 50 is average'}. Tap a stat.{s.inPool ? '' : ` Dashed circle: ${w.under}.`}</p>
    </section>
  )
}
