'use client'

// src/components/lab-profile/HitterSimilarBoard.tsx
//
// Rebuilt Batting Lab Similar Hitters tab:
//   1. Top Comp Strip & Interactive Selection (ESPN headshots, Match%, Dominant Pillar)
//   2. 8-Axis Hitter DNA Spider Wheel (Target orange vs Selected Comp cobalt, MLB 0-99 percentiles)
//      + Side-by-Side Swing Path Geometry visual (Attack Angle, Bat Speed, Swing Length, Contact Depth)
//   3. Match Breakdown Card: 4-pillar similarity bars (Swing DNA 30%, Contact Quality 30%, Plate Discipline 20%,
//      Batted-Ball Shape 20%), Closest Match vs Biggest Difference drivers, and Process vs Results comparison
//   4. Clickable Ranked Match Board (sticky-first-column hairline table syncing selection across the tab).

import { useState } from 'react'
import Link from 'next/link'
import { C, SANS } from '@/components/team/ui'
import { espnHeadshotUrl } from '@/lib/espn-headshot'
import type { HitterCompMatch, HitterCompProfile, HitterSimilarPayload, HitterSpiderKey } from '@/lib/lab-profile/hitter-similar'
import { labPath } from '@/lib/player-slug'
import { MLB_TEAMS } from '@/lib/teams'
import ScrollCues from './ScrollCues'
import SwingPathFigure from './SwingPathFigure'

const COMP_BLUE = '#2F6DB5'
const COMP_BLUE_TEXT = '#1E528E'
const FREE_LIMIT = 3

const AXES: { key: HitterSpiderKey; label: string; short: string }[] = [
  { key: 'batSpeed', label: 'Bat speed', short: 'Bat spd' },
  { key: 'brl', label: 'Barrel%', short: 'Barrel%' },
  { key: 'hh', label: 'Hard-hit%', short: 'Hard-hit' },
  { key: 'xwoba', label: 'xwOBA', short: 'xwOBA' },
  { key: 'bb', label: 'Walk%', short: 'BB%' },
  { key: 'lowK', label: 'Contact (Low K%)', short: 'Low K%' },
  { key: 'lowChase', label: 'Discipline (Low Chase)', short: 'Low Chase' },
  { key: 'pullAir', label: 'Pull-Air%', short: 'Pull-Air' },
]

const f1 = (v: number | null, s = '') => (v == null ? '–' : `${v.toFixed(1)}${s}`)
const f2 = (v: number | null, s = '') => (v == null ? '–' : `${v.toFixed(2)}${s}`)
const f3 = (v: number | null) => (v == null ? '–' : v.toFixed(3).replace(/^0/, ''))
const pc1 = (v: number | null) => (v == null ? '–' : `${(v * 100).toFixed(1)}%`)
const teamAbbr = (id: number | null) => (id ? MLB_TEAMS.find(t => t.id === id)?.abbrev ?? '' : '')
const lastOf = (name: string) => name.split(' ').slice(-1)[0] || name

function barTone(score: number): string {
  if (score >= 80) return C.goodText
  if (score >= 62) return C.orange
  return C.mute
}

function polyPts(vals: (number | null)[], cx: number, cy: number, maxR: number): string {
  const n = vals.length
  return vals
    .map((v, i) => {
      const ang = -Math.PI / 2 + (i / n) * Math.PI * 2
      const r = ((v ?? 50) / 100) * maxR
      return `${(cx + Math.cos(ang) * r).toFixed(1)},${(cy + Math.sin(ang) * r).toFixed(1)}`
    })
    .join(' ')
}

function HitterSpiderSvg({ target, comp }: { target: HitterCompProfile; comp: HitterCompProfile }) {
  const W = 380, H = 330, cx = W / 2, cy = H / 2 + 4, maxR = 108
  const tVals = AXES.map(a => target.spider[a.key])
  const cVals = AXES.map(a => comp.spider[a.key])

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: 370, display: 'block', margin: '0 auto' }} role="img" aria-label="8-axis hitter DNA spider chart">
      {[25, 50, 75, 100].map(ring => (
        <polygon
          key={ring}
          points={polyPts(AXES.map(() => ring), cx, cy, maxR)}
          fill="none"
          stroke={ring === 50 ? C.lineStrong : C.line}
          strokeDasharray={ring === 50 ? '3 3' : undefined}
        />
      ))}
      {AXES.map((a, i) => {
        const ang = -Math.PI / 2 + (i / AXES.length) * Math.PI * 2
        const x2 = cx + Math.cos(ang) * maxR
        const y2 = cy + Math.sin(ang) * maxR
        const lx = cx + Math.cos(ang) * (maxR + 24)
        const ly = cy + Math.sin(ang) * (maxR + 18)
        return (
          <g key={a.key}>
            <line x1={cx} y1={cy} x2={x2} y2={y2} stroke={C.line} />
            <text x={lx} y={ly + 3} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.body}>
              {a.short}
            </text>
          </g>
        )
      })}
      <polygon points={polyPts(cVals, cx, cy, maxR)} fill={COMP_BLUE} fillOpacity={0.18} stroke={COMP_BLUE} strokeWidth={2} />
      <polygon points={polyPts(tVals, cx, cy, maxR)} fill={C.orange} fillOpacity={0.22} stroke={C.orange} strokeWidth={2.5} />
    </svg>
  )
}

const CSS = `
.hsb{display:grid;gap:16px;font-variant-numeric:tabular-nums;color:${C.ink}}
.hsb-strip{display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:10px}
.hsb-pick{display:flex;align-items:center;gap:10px;padding:10px;border:1px solid ${C.line};border-radius:6px;background:${C.card};cursor:pointer;text-align:left;font:inherit;color:${C.ink};min-height:60px}
.hsb-pick[aria-pressed=true]{border-color:${C.orange};background:${C.orangeTint}}
.hsb-pick img{width:40px;height:40px;border-radius:50%;object-fit:cover;background:${C.sand};flex:none}
.hsb-pick-name{font-size:13px;font-weight:800;line-height:1.15}
.hsb-pick-meta{font-size:11px;color:${C.mute};margin-top:2px}
.hsb-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}
.hsb-pil-list{display:grid;gap:10px}
.hsb-pil-top{display:flex;justify-content:space-between;font-size:12.5px}
.hsb-track{height:6px;background:${C.sand};border-radius:3px;overflow:hidden;margin-top:4px}
.hsb-fill{height:100%;border-radius:3px}
.hsb-drv{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:14px;padding-top:12px;border-top:1px solid ${C.line}}
.hsb-drv-box{border:1px solid ${C.line};border-radius:6px;padding:10px 12px;background:${C.cream}}
.hsb-drv-row{display:flex;justify-content:space-between;font-size:12px;padding:4px 0;border-top:1px solid ${C.line}}
.hsb-drv-row:first-of-type{border-top:0}
.hsb-o{color:${C.orangeText};font-weight:800}
.hsb-b{color:${COMP_BLUE_TEXT};font-weight:700}
.hsb-row{cursor:pointer}
.hsb-row.sel td,.hsb-row.sel th{background:${C.orangeTint}}
.hsb-pro{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;border:1px solid ${C.line};border-radius:6px;padding:12px 14px;background:${C.cream}}
.hsb-pro a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:6px;background:${C.orange};color:${C.card};font-size:13px;font-weight:800;text-decoration:none}
@media(max-width:960px){.hsb-two,.hsb-drv{grid-template-columns:minmax(0,1fr)}}
`

export default function HitterSimilarBoard({
  data,
  isPro,
}: {
  data: HitterSimilarPayload | null
  isPro: boolean
}) {
  const [selectedId, setSelectedId] = useState<number>(data?.comps[0]?.profile.id ?? 0)

  if (!data || !data.comps.length) {
    return (
      <div className="ov-card" style={{ fontFamily: SANS }}>
        <p style={{ margin: 0, fontSize: 14, color: C.mute }}>Not enough qualified MLB hitting and bat-tracking data to compute similar hitters yet.</p>
      </div>
    )
  }

  const visibleComps: HitterCompMatch[] = isPro ? data.comps : data.comps.slice(0, FREE_LIMIT)
  const active = visibleComps.find(c => c.profile.id === selectedId) ?? visibleComps[0]
  const t = data.target
  const c = active.profile

  const pillarList = [
    { name: 'Swing DNA', wt: '30%', score: active.pillars.swing, desc: 'Bat speed, swing length, attack angle, swing tilt' },
    { name: 'Contact Quality', wt: '30%', score: active.pillars.contact, desc: 'Exit velocity, Barrel%, Hard-hit%, xwOBA' },
    { name: 'Plate Discipline', wt: '20%', score: active.pillars.discipline, desc: 'K%, BB%, Whiff%, Chase%' },
    { name: 'Batted-Ball Shape', wt: '20%', score: active.pillars.shape, desc: 'Ground-ball%, Pull-Air%, Spray gap' },
  ]

  const procRows: { label: string; tv: string; cv: string; gap?: string }[] = [
    { label: 'PA', tv: String(t.pa), cv: String(c.pa) },
    { label: 'wOBA', tv: f3(t.woba), cv: f3(c.woba) },
    { label: 'xwOBA', tv: f3(t.xwoba), cv: f3(c.xwoba) },
    {
      label: 'wOBA - xwOBA',
      tv: t.woba != null && t.xwoba != null ? `${t.woba - t.xwoba >= 0 ? '+' : '-'}${Math.abs(t.woba - t.xwoba).toFixed(3).replace(/^0/, '')}` : '–',
      cv: c.woba != null && c.xwoba != null ? `${c.woba - c.xwoba >= 0 ? '+' : '-'}${Math.abs(c.woba - c.xwoba).toFixed(3).replace(/^0/, '')}` : '–',
    },
    { label: 'Avg Exit Velo', tv: f1(t.ev, ' mph'), cv: f1(c.ev, ' mph') },
    { label: 'Barrel%', tv: pc1(t.brl), cv: pc1(c.brl) },
    { label: 'Hard-Hit%', tv: pc1(t.hh), cv: pc1(c.hh) },
    { label: 'K%', tv: pc1(t.kPct), cv: pc1(c.kPct) },
    { label: 'BB%', tv: pc1(t.bbPct), cv: pc1(c.bbPct) },
    { label: 'Whiff%', tv: pc1(t.whiff), cv: pc1(c.whiff) },
    { label: 'Chase%', tv: pc1(t.chase), cv: pc1(c.chase) },
    { label: 'Pull-Air%', tv: pc1(t.pullAirPct), cv: pc1(c.pullAirPct) },
    { label: 'Ground-Ball%', tv: pc1(t.gbPct), cv: pc1(c.gbPct) },
  ]

  return (
    <div className="hsb" style={{ fontFamily: SANS }}>
      <style>{CSS}</style>
      <ScrollCues />

      <section className="ov-card">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
          <div>
            <h3 className="ov-h" style={{ margin: 0 }}>Who {t.name} hits like ({data.season})</h3>
            <p style={{ margin: '3px 0 0', fontSize: 12, color: C.mute }}>
              Ranked against {data.poolN} qualified MLB hitters (150+ PA) across Swing DNA, Contact Quality, Plate Discipline, and Batted-Ball Shape.
            </p>
          </div>
          <Link href={labPath('batting', c.id, c.name)} style={{ fontSize: 12.5, fontWeight: 700, color: C.orangeText, textDecoration: 'none' }}>
            Open {c.name}&apos;s Batting Lab -&gt;
          </Link>
        </div>

        <div className="hsb-strip" role="group" aria-label="Select similar hitter">
          {visibleComps.map((m, idx) => (
            <button
              key={m.profile.id}
              type="button"
              className="hsb-pick"
              aria-pressed={m.profile.id === c.id}
              onClick={() => setSelectedId(m.profile.id)}
            >
              {espnHeadshotUrl(m.profile.id) && (
                <img src={espnHeadshotUrl(m.profile.id)!} alt={m.profile.name} width={40} height={40} />
              )}
              <div style={{ minWidth: 0 }}>
                <div className="hsb-pick-name">#{idx + 1} {m.profile.name}</div>
                <div className="hsb-pick-meta">
                  <strong>{m.matchPct}% match</strong> {teamAbbr(m.profile.teamId)} | {m.dominantPillar}
                </div>
              </div>
            </button>
          ))}
        </div>

        {!isPro && data.comps.length > FREE_LIMIT && (
          <div className="hsb-pro" style={{ marginTop: 12 }}>
            <span style={{ fontSize: 13, color: C.body }}>
              Showing top {FREE_LIMIT} of {data.comps.length} MLB hitter comps. Unlock Pro to compare all {data.comps.length} matches.
            </span>
            <Link href="/pricing">See Pro</Link>
          </div>
        )}
      </section>

      <div className="hsb-two">
        <section className="ov-card">
          <h3 className="ov-h" style={{ marginTop: 0 }}>8-Axis Hitter DNA Spider</h3>
          <p style={{ margin: '0 0 8px', fontSize: 12, color: C.mute }}>
            <span className="hsb-o">{t.name}</span> vs <span className="hsb-b">{c.name}</span> (MLB 0-99 percentiles)
          </p>
          <HitterSpiderSvg target={t} comp={c} />
        </section>

        <section className="ov-card">
          <h3 className="ov-h" style={{ marginTop: 0 }}>Swing geometry beside swing</h3>
          <p style={{ margin: '0 0 8px', fontSize: 12, color: C.mute }}>
            Hawk-Eye bat-tracking comparison across attack angle, swing tilt, swing length, and bat speed.
          </p>
          <SwingPathFigure
            me={{ attack: t.attackAngle, tilt: t.swingTilt, speed: t.batSpeed, length: t.swingLen }}
            refData={{ attack: c.attackAngle, tilt: c.swingTilt, speed: c.batSpeed, length: c.swingLen }}
            meLabel={lastOf(t.name)}
            refLabel={lastOf(c.name)}
            refColor={COMP_BLUE}
            layout="toggle"
          />
          <div className="ov-scroll" style={{ marginTop: 12 }}>
            <table className="ov-tbl">
              <thead>
                <tr>
                  <th>Mechanic</th>
                  <th>{lastOf(t.name)}</th>
                  <th>{lastOf(c.name)}</th>
                  <th>Diff</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { l: 'Bat speed', tv: t.batSpeed, cv: c.batSpeed, f: (v: number | null) => f1(v, ' mph'), u: ' mph', d: 1 },
                  { l: 'Swing length', tv: t.swingLen, cv: c.swingLen, f: (v: number | null) => f2(v, ' ft'), u: ' ft', d: 2 },
                  { l: 'Attack angle', tv: t.attackAngle, cv: c.attackAngle, f: (v: number | null) => f1(v, '°'), u: '°', d: 1 },
                  { l: 'Swing tilt', tv: t.swingTilt, cv: c.swingTilt, f: (v: number | null) => f1(v, '°'), u: '°', d: 1 },
                  { l: 'Contact depth', tv: t.contactY, cv: c.contactY, f: (v: number | null) => f1(v, '"'), u: '"', d: 1 },
                ].map(r => (
                  <tr key={r.l}>
                    <th>{r.l}</th>
                    <td className="hsb-o">{r.f(r.tv)}</td>
                    <td className="hsb-b">{r.f(r.cv)}</td>
                    <td>
                      {r.tv != null && r.cv != null
                        ? `${r.cv - r.tv >= 0 ? '+' : '-'}${Math.abs(r.cv - r.tv).toFixed(r.d)}${r.u}`
                        : '–'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="hsb-two">
        <section className="ov-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
            <h3 className="ov-h" style={{ margin: 0 }}>Match Breakdown: {c.name}</h3>
            <strong style={{ fontSize: 22, color: C.orangeText }}>{active.matchPct}%</strong>
          </div>

          <div className="hsb-pil-list">
            {pillarList.map(p => (
              <div key={p.name}>
                <div className="hsb-pil-top">
                  <span><strong>{p.name}</strong> <span style={{ color: C.faint, fontSize: 11 }}>{p.wt}</span></span>
                  <strong style={{ color: barTone(p.score) }}>{p.score}%</strong>
                </div>
                <div className="hsb-track">
                  <div className="hsb-fill" style={{ width: `${p.score}%`, background: barTone(p.score) }} />
                </div>
                <div style={{ fontSize: 11, color: C.mute, marginTop: 2 }}>{p.desc}</div>
              </div>
            ))}
          </div>

          <div className="hsb-drv">
            <div className="hsb-drv-box">
              <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.06em', color: C.goodText, marginBottom: 6 }}>
                Closest Traits
              </div>
              {active.closestTraits.map(tr => (
                <div key={tr.label} className="hsb-drv-row">
                  <span>{tr.label}</span>
                  <strong>{tr.diffText}</strong>
                </div>
              ))}
            </div>
            <div className="hsb-drv-box">
              <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.06em', color: C.orangeText, marginBottom: 6 }}>
                Biggest Differences
              </div>
              {active.diffTraits.map(tr => (
                <div key={tr.label} className="hsb-drv-row">
                  <span>{tr.label}</span>
                  <strong>{tr.diffText}</strong>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="ov-card">
          <h3 className="ov-h" style={{ marginTop: 0 }}>Process vs Results</h3>
          <div className="ov-scroll">
            <table className="ov-tbl">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>{lastOf(t.name)}</th>
                  <th>{lastOf(c.name)}</th>
                </tr>
              </thead>
              <tbody>
                {procRows.map(r => (
                  <tr key={r.label}>
                    <th>{r.label}</th>
                    <td className="hsb-o">{r.tv}</td>
                    <td className="hsb-b">{r.cv}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="ov-card">
        <h3 className="ov-h" style={{ marginTop: 0 }}>Ranked Match Board</h3>
        <div className="ov-scroll">
          <table className="ov-tbl">
            <thead>
              <tr>
                <th>Hitter</th>
                <th>Match</th>
                <th>Swing</th>
                <th>Contact</th>
                <th>Discipline</th>
                <th>Shape</th>
                <th>Bat Spd</th>
                <th>xwOBA</th>
                <th>Barrel%</th>
                <th>K%</th>
                <th>BB%</th>
              </tr>
            </thead>
            <tbody>
              {visibleComps.map((m, i) => (
                <tr
                  key={m.profile.id}
                  className={`hsb-row${m.profile.id === c.id ? ' sel' : ''}`}
                  onClick={() => setSelectedId(m.profile.id)}
                >
                  <th>#{i + 1} {m.profile.name} {teamAbbr(m.profile.teamId)}</th>
                  <td style={{ fontWeight: 800, color: C.orangeText }}>{m.matchPct}%</td>
                  <td>{m.pillars.swing}%</td>
                  <td>{m.pillars.contact}%</td>
                  <td>{m.pillars.discipline}%</td>
                  <td>{m.pillars.shape}%</td>
                  <td>{f1(m.profile.batSpeed)}</td>
                  <td>{f3(m.profile.xwoba)}</td>
                  <td>{pc1(m.profile.brl)}</td>
                  <td>{pc1(m.profile.kPct)}</td>
                  <td>{pc1(m.profile.bbPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p style={{ margin: 0, fontSize: 11, color: C.faint, lineHeight: 1.5 }}>
        {data.season} MLB regular season. Similarity weights: 30% Swing DNA, 30% Contact Quality, 20% Plate Discipline, 20% Batted-Ball Shape across {data.poolN} hitters with 150+ PA.
      </p>
    </div>
  )
}
