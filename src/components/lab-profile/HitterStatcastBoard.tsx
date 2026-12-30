'use client'

// src/components/lab-profile/HitterStatcastBoard.tsx
//
// Rebuilt Batting Lab Statcast tab matching PitcherStatcast's calm editorial layout, tailored 100% to hitters:
//   1. Contact quality KPI tiles (Exit velocity, Max EV, Hard-hit%, Barrel%, Sweet-spot%, Launch angle)
//   2. Spray & Contact Profile: SprayPlot + ExitHist + Spray-Adjusted Value (wOBA / xwOBA / sxwOBA) +
//      6-bucket contact quality distribution (Barrel / Solid / Flare-Burner / Under / Topped / Weak) +
//      Pull / Center / Oppo Air vs Ground split
//   3. Month-by-month rolling process trends (xwOBA, Exit Velo, Hard-Hit%, Barrel%, Whiff%, Chase%, K%, BB%)
//   4. Every number (all 30 hitter metrics with exact formulas + league beeswarm via NumberSheet).

import { useMemo } from 'react'
import { C, percentileBand } from '@/components/team/ui'
import type { Ball } from '@/lib/lab-profile/data'
import type { ContactBuckets, SpraySeasonSummary } from '@/lib/lab-profile/hitter-data'
import type { Trend } from '@/lib/lab-profile/statcast'
import NumberSheet, { type Measure } from './NumberSheet'
import ScrollCues from './ScrollCues'
import { ExitHist, Plot, SprayPlot } from './SnapCharts'
import TrendChart from './TrendChart'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

const TILES = ['ev', 'maxEv', 'hh', 'brl', 'sweet', 'angle']
const pc = (v: number | null, d = 0) => (v == null ? '–' : `${(v * 100).toFixed(d)}%`)
const f3 = (v: number | null) => (v == null ? '–' : (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, ''))
const f1 = (v: number | null) => (v == null ? '–' : v.toFixed(1))
const signed3 = (v: number | null) => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(3).replace(/^0/, '')}`)
const FMT = { f3: (v: number) => f3(v), pct: (v: number) => pc(v), pct1: (v: number) => pc(v, 1), mph: (v: number) => v.toFixed(1) }

const Chip = ({ pct }: { pct: number | null }) => {
  if (pct == null) return <span className="hs-chip">&nbsp;</span>
  const t = percentileBand(pct)
  return <span className="hs-chip" style={{ background: t.bg, color: t.fg }}>{pct}</span>
}

const CSS = `
.hs-tiles{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}
.hs-tiles .ov-card{align-items:center;text-align:center;gap:4px}
.hs-tiles .l{font-size:12px;font-weight:700;color:${C.body}}
.hs-tiles b{font-size:26px;font-weight:800;white-space:nowrap}
.hs-tiles .m{font-size:11px;color:${C.mute}}
.hs-chip{display:inline-block;min-width:38px;border-radius:4px;font-size:11px;font-weight:800;padding:2px 8px;text-align:center}
.hs-two{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:16px;align-items:stretch}
.hs-spray{height:340px}.hs-spray svg{display:block}
.hs-hist{height:165px;margin-top:8px}.hs-hist svg{display:block}
.hs-key{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;font-weight:600;color:${C.body};margin-top:6px}
.hs-key i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;vertical-align:middle}
.hs-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}
.hs-kpi{border:1px solid ${C.line};border-radius:6px;padding:10px;background:${C.cream}}
.hs-kpi-l{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute}}
.hs-kpi-v{font-size:22px;font-weight:800;line-height:1.15;margin-top:2px}
.hs-kpi-s{font-size:11px;color:${C.mute};margin-top:2px}
.hs-bars{display:grid;gap:8px;margin-top:6px}
.hs-bar-row{display:grid;grid-template-columns:108px minmax(0,1fr) 56px;gap:8px;align-items:center;font-size:12.5px}
.hs-bar-track{height:8px;background:${C.sand};border-radius:3px;overflow:hidden}
.hs-bar-fill{height:100%;border-radius:3px}
.hs-trends{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.tc-card{gap:2px}.tc-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.tc-lg{font-size:11px;font-weight:600;color:${C.mute}}.tc-now{display:flex;align-items:baseline;gap:8px;margin:2px 0 0;flex-wrap:wrap}.tc-now b{font-size:23px;letter-spacing:-.02em}.tc-now span,.tc-ch{font-size:11px;color:${C.mute}}.tc-ch{margin:0 0 6px}.tc-svg{display:block;outline:none}.tc-svg:focus-visible{outline:2px solid ${C.blue};border-radius:4px}
.st-t{font-size:13px}
@media(max-width:1280px){.hs-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}.hs-trends{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:960px){.hs-two{grid-template-columns:minmax(0,1fr)}.hs-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:599px){.hs-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.hs-trends{grid-template-columns:minmax(0,1fr)}}
`

export default function HitterStatcastBoard({
  measures,
  names,
  balls,
  contact,
  spray,
  trends,
}: {
  measures: Measure[]
  names: string[]
  balls: Ball[]
  contact: ContactBuckets | null
  spray: SpraySeasonSummary | null
  trends: Trend[]
}) {
  const by = new Map(measures.map(m => [m.key, m]))
  const middle = (key: string) => {
    const m = by.get(key === 'hard' ? 'hh' : key)
    if (!m) return null
    const nums = m.vals.filter((v): v is number => v != null).sort((a, b) => a - b)
    return nums.length ? { value: nums[Math.floor(nums.length / 2)], text: m.league } : null
  }

  const buckets = useMemo(
    () =>
      contact && contact.nBbe > 0
        ? [
            { label: 'Barrel', n: contact.barrel, col: '#1D4ED8' },
            { label: 'Solid', n: contact.solid, col: '#2563EB' },
            { label: 'Flare/Burner', n: contact.flareBurner, col: '#0284C7' },
            { label: 'Under', n: contact.under, col: '#64748B' },
            { label: 'Topped', n: contact.topped, col: '#94A3B8' },
            { label: 'Weak', n: contact.weak, col: '#CBD5E1' },
          ]
        : null,
    [contact],
  )

  const shareSpec = useMemo<TabShareCardSpec>(() => {
    const byMap = new Map(measures.map(m => [m.key, m]))
    const pickKeys = ['xwoba', 'brl', 'hh', 'ev', 'batSpeed', 'bbPct']
    const items = pickKeys
      .map(k => byMap.get(k))
      .filter((m): m is Measure => Boolean(m))
      .map(m => ({ label: m.label, value: m.value ?? '–', pct: m.pct, league: m.league }))
    const ev = byMap.get('ev')
    const hh = byMap.get('hh')
    const brl = byMap.get('brl')
    const bs = byMap.get('batSpeed')
    return {
      tabKey: 'statcast',
      tabLabel: 'Statcast',
      headline: 'Batted-ball quality, MLB percentile profile, and contact-tier breakdown.',
      sampleNote: `${contact?.nBbe ? `${contact.nBbe} balls in play · ` : ''}MLB percentiles (200+ PA pool) · Baseball Savant`,
      kpis: [
        { label: 'Avg Exit Velo', value: ev?.value ?? '–', sub: `lg ${ev?.league ?? '–'}`, pct: ev?.pct },
        { label: 'Hard-Hit %', value: hh?.value ?? '–', sub: `lg ${hh?.league ?? '–'}`, pct: hh?.pct },
        { label: 'Barrel %', value: brl?.value ?? '–', sub: `lg ${brl?.league ?? '–'}`, pct: brl?.pct, accent: 'blue' },
        { label: 'Bat Speed', value: bs?.value ?? '–', sub: `lg ${bs?.league ?? '–'}`, pct: bs?.pct },
      ],
      visual: {
        kind: 'percentiles',
        title: 'Statcast percentile profile',
        subtitle: '0 to 99 scale (99 = best among qualified MLB hitters)',
        items,
        breakdownTitle: contact?.nBbe ? `Contact quality tiers (${contact.nBbe} BIP)` : undefined,
        breakdown:
          buckets && contact?.nBbe
            ? buckets.map(b => ({ label: b.label, share: b.n / contact.nBbe, color: b.col }))
            : undefined,
      },
      highlights: [
        { label: 'xwOBA / wOBA', value: `${byMap.get('xwoba')?.value ?? '–'} / ${byMap.get('woba')?.value ?? '–'}`, tone: 'blue' },
        { label: 'Max Exit Velo', value: byMap.get('maxEv')?.value ?? '–' },
        { label: 'Sweet-Spot %', value: byMap.get('sweet')?.value ?? '–' },
      ],
    }
  }, [measures, contact, buckets])
  useTabShareCard(shareSpec)

  return (
    <div className="ov">
      <style>{CSS}</style>
      <ScrollCues />
      <div className="ov-main">
        <h3 className="ov-h" style={{ marginTop: 0 }}>Contact he makes</h3>
        <div className="hs-tiles">
          {TILES.map(k => {
            const m = by.get(k)
            if (!m) return null
            return (
              <div key={k} className="ov-card" title={m.what}>
                <span className="l">{m.label}</span>
                <b>{m.value ?? '–'}</b>
                <Chip pct={m.pct} />
                <span className="m">league {m.league}</span>
              </div>
            )
          })}
        </div>

        <h3 className="ov-h">Spray direction &amp; contact profile</h3>
        <div className="hs-two">
          <section className="ov-card">
            <div className="ov-head"><h4>Batted ball spray &amp; exit speed</h4><span className="ov-hint">{balls.length} balls in play</span></div>
            {balls.length > 0 ? (
              <>
                <Plot w0={460} h0={340} className="hs-spray" label="Batted ball spray">
                  {(W, H) => <SprayPlot balls={balls} match={() => true} W={W} H={H} />}
                </Plot>
                <div className="hs-key">
                  <span><i style={{ background: C.orange }} />Home run</span>
                  <span><i style={{ background: C.ink }} />Hit (1B/2B/3B)</span>
                  <span><i style={{ background: C.stone }} />Out</span>
                </div>
                <Plot w0={460} h0={165} className="hs-hist" label="Exit velocity distribution">
                  {(W, H) => <ExitHist balls={balls} W={W} H={H} />}
                </Plot>
              </>
            ) : (
              <p className="ov-empty">No balls in play stored for him this season.</p>
            )}
          </section>

          <section className="ov-card">
            <div className="ov-head"><h4>Quality of contact &amp; spray value</h4></div>
            {spray && (
              <div className="hs-kpis">
                <div className="hs-kpi">
                  <div className="hs-kpi-l">wOBA</div>
                  <div className="hs-kpi-v">{f3(spray.woba)}</div>
                  <div className="hs-kpi-s">Actual</div>
                </div>
                <div className="hs-kpi">
                  <div className="hs-kpi-l">xwOBA</div>
                  <div className="hs-kpi-v">{f3(spray.xwoba)}</div>
                  <div className="hs-kpi-s">EV + LA</div>
                </div>
                <div className="hs-kpi">
                  <div className="hs-kpi-l">sxwOBA</div>
                  <div className="hs-kpi-v" style={{ color: C.orangeText }}>{f3(spray.sxwoba)}</div>
                  <div className="hs-kpi-s">Spray-adjusted</div>
                </div>
                <div className="hs-kpi">
                  <div className="hs-kpi-l">Spray gap</div>
                  <div className="hs-kpi-v" style={{ color: spray.sprayGap == null ? C.ink : spray.sprayGap > 0 ? C.goodText : C.badText }}>
                    {signed3(spray.sprayGap)}
                  </div>
                  <div className="hs-kpi-s">sxwOBA - xwOBA</div>
                </div>
              </div>
            )}

            {buckets && contact ? (
              <>
                <div className="ov-kick" style={{ marginTop: 4 }}>6-tier contact breakdown ({contact.nBbe} BBE)</div>
                <div className="hs-bars">
                  {buckets.map(b => {
                    const share = b.n / contact.nBbe
                    return (
                      <div key={b.label} className="hs-bar-row">
                        <span style={{ fontWeight: 700, color: C.body }}>{b.label}</span>
                        <div className="hs-bar-track">
                          <div className="hs-bar-fill" style={{ width: `${Math.min(100, share * 100 * 2.4)}%`, background: b.col }} />
                        </div>
                        <span style={{ textAlign: 'right', fontWeight: 800 }}>
                          {pc(share, 1)} <small style={{ color: C.mute, fontWeight: 600 }}>({b.n})</small>
                        </span>
                      </div>
                    )
                  })}
                </div>

                <div className="ov-kick" style={{ marginTop: 16 }}>Direction by trajectory</div>
                <div className="ov-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'left' }}>Trajectory</th>
                        <th>Pull</th>
                        <th>Center</th>
                        <th>Oppo</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ textAlign: 'left', fontWeight: 700 }}>Air (LD / FB)</td>
                        <td>{contact.air ? pc(contact.pullAir / contact.air, 1) : '–'}</td>
                        <td>{contact.air ? pc(contact.straightAir / contact.air, 1) : '–'}</td>
                        <td>{contact.air ? pc(contact.oppoAir / contact.air, 1) : '–'}</td>
                        <td style={{ fontWeight: 700 }}>{contact.air}</td>
                      </tr>
                      <tr>
                        <td style={{ textAlign: 'left', fontWeight: 700 }}>Ground balls</td>
                        <td>{contact.gb ? pc(contact.pullGb / contact.gb, 1) : '–'}</td>
                        <td>{contact.gb ? pc(contact.straightGb / contact.gb, 1) : '–'}</td>
                        <td>{contact.gb ? pc(contact.oppoGb / contact.gb, 1) : '–'}</td>
                        <td style={{ fontWeight: 700 }}>{contact.gb}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                {spray && (
                  <p className="ov-src">
                    Pull air rate {pc(spray.pullFlyLineRate, 1)} ({spray.nPullFlyLine} BBE) · 90th-pct EV {f1(spray.ev90)} mph{spray.powerTier ? ` · ${spray.powerTier}` : ''}.
                  </p>
                )}
              </>
            ) : (
              <p className="ov-empty">Contact profile breakdown is not stored for him this season.</p>
            )}
          </section>
        </div>

        <h3 className="ov-h">How it has changed</h3>
        <div className="hs-trends">
          {trends.map(t => (
            <TrendChart key={t.key} t={t} league={middle(t.key)} fmt={FMT[t.fmt]} />
          ))}
        </div>
        <p className="ov-src">By month. Dashed = the league middle. A hollow dot is under 30 events. Hover or tap a month.</p>

        <h3 className="ov-h">Every number</h3>
        <NumberSheet measures={measures} names={names} role="hitting" />
      </div>
    </div>
  )
}
