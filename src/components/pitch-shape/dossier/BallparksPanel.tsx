'use client'
// src/components/pitch-shape/dossier/BallparksPanel.tsx
//
// Ballpark & Environment Break Shifts (inspired by Pitching Ninja x Drew Rasmussen):
//   Shows how stadium environment (Home vs Road, Dome/Roof vs Open Air, Temperature bands, Day vs Night)
//   and individual MLB ballparks alter this pitch's Ride (IVB), Run (HB), Velocity, and Whiff% / xwOBA.

import { useState } from 'react'
import { C } from '@/components/team/ui'
import { heatRgbAt } from '@/components/pitch-shape/heatGrid'
import type { BallparkBreakRow } from '@/lib/pitch-shape/deep-context'
import type { ShapeDossierData } from '@/lib/pitch-shape/dossier'
import InfoTip from './InfoTip'
import { f1, f3, int0, pct1, signed } from './fmt'

const toneCls = (v: number | null | undefined, thresh = 0.25) =>
  v == null ? 'sd-neu' : v > thresh ? 'sd-pos' : v < -thresh ? 'sd-neg' : 'sd-neu'

export default function BallparksPanel({ data }: { data: ShapeDossierData }) {
  const ctx = data.deepContext
  const [colorBy, setColorBy] = useState<'whiff' | 'xwoba'>('whiff')
  const [selectedPark, setSelectedPark] = useState<BallparkBreakRow | null>(() => ctx?.ballparks[0] ?? null)

  if (!ctx || (!ctx.ballparks.length && !ctx.envSplits.length)) {
    return (
      <section className="sd-card">
        <div className="sd-ch">
          <h3>Ballparks &amp; Conditions · {data.typeName}</h3>
          <span className="sub">MLB venue &amp; weather tracking required</span>
        </div>
        <div style={{ fontSize: 13, color: C.mute }}>
          Ballpark and weather break splits are populated from MLB Statcast + game_conditions.
        </div>
      </section>
    )
  }

  const getEnv = (k: string) => ctx.envSplits.find(e => e.key === k)
  const home = getEnv('home'), road = getEnv('road')
  const indoor = getEnv('indoor'), open = getEnv('open')
  const cool = getEnv('cool'), hot = getEnv('hot')
  const day = getEnv('day'), night = getEnv('night')

  // Interactive Stadium Break-Shift Scatter (ΔHB vs ΔIVB relative to season avg)
  const parks = ctx.ballparks
  const lim = Math.max(
    1.8,
    ...parks.map(p => Math.max(Math.abs(p.dHb ?? 0), Math.abs(p.dIvb ?? 0))) ,
  ) * 1.15
  const S = 420, ml = 46, mr = 18, mt = 18, mb = 36
  const X = (v: number) => ml + ((v + lim) / (2 * lim)) * (S - ml - mr)
  const Y = (v: number) => mt + ((lim - v) / (2 * lim)) * (S - mt - mb)
  const tickStep = lim > 3 ? 2 : 1
  const ticks: number[] = []
  for (let t = -Math.floor(lim); t <= Math.floor(lim); t += tickStep) ticks.push(t)

  const parkColor = (p: BallparkBreakRow) => {
    if (colorBy === 'whiff') {
      if (p.whiff == null || ctx.baseWhiff == null) return '#9A9083'
      const pos = Math.max(0, Math.min(1, 0.5 + (p.whiff - ctx.baseWhiff) / 0.24))
      return `rgb(${heatRgbAt(pos, false).join(',')})`
    }
    if (p.xwoba == null || ctx.baseXwoba == null) return '#9A9083'
    const pos = Math.max(0, Math.min(1, 0.5 + (ctx.baseXwoba - p.xwoba) / 0.22))
    return `rgb(${heatRgbAt(pos, false).join(',')})`
  }

  const activePark = selectedPark ?? parks[0] ?? null

  return (
    <div className="sd-stack">
      {/* 1. 5-Second Environment Break Cards (every card has its own InfoTip) */}
      <div className="sd-verdict-grid">
        <div className="sd-vcard">
          <div className="kh">
            <span className="k">Home vs Road Break</span>
            <InfoTip
              align="left"
              title="Home vs Road Movement Shift"
              what="Difference in average induced vertical break (IVB) between his home ballpark and road venues."
              how="Home IVB minus Road IVB from his season Statcast pitch log joined with games."
              why="Highlights home-park climate, mound, or altitude effects on his pitch shape."
            />
          </div>
          <div className="v">
            {home && road ? `${signed((home.ivb ?? 0) - (road.ivb ?? 0), 1, '"')} IVB` : '–'}
          </div>
          <div className="s">
            {home && road
              ? `Home ${f1(home.ivb)}"/${f1(home.hb)}" (n=${home.n}) · Road ${f1(road.ivb)}"/${f1(road.hb)}" (n=${road.n})`
              : 'Single venue split'}
          </div>
        </div>

        <div className="sd-vcard">
          <div className="kh">
            <span className="k">Indoor / Roof vs Open Air</span>
            <InfoTip
              title="Roof vs Open-Air Movement Shift"
              what="Compares his pitch ride and run in climate-controlled domes or closed-roof stadiums versus open-air outdoor ballparks."
              how="Indoor IVB minus Open-Air IVB using game_conditions roof metadata."
              why="Climate-controlled air density stabilizes Magnus movement compared to wind and humidity outdoors."
            />
          </div>
          <div className="v">
            {indoor && open ? `${signed((indoor.ivb ?? 0) - (open.ivb ?? 0), 1, '"')} IVB` : indoor ? 'Dome Only' : 'Open Air'}
          </div>
          <div className="s">
            {indoor && open
              ? `Roof ${f1(indoor.ivb)}"/${f1(indoor.hb)}" (${indoor.n}) · Open ${f1(open.ivb)}"/${f1(open.hb)}" (${open.n})`
              : `${(indoor ?? open)?.n ?? 0} tracked pitches`}
          </div>
        </div>

        <div className="sd-vcard">
          <div className="kh">
            <span className="k">Temp Effect (Hot 80°+ vs Cool &lt;65°)</span>
            <InfoTip
              title="Temperature Effect on Velocity & Break"
              what="Difference in his vertical break and velocity in hot games (80°F+) versus cool games (under 65°F)."
              how="Hot IVB minus Cool IVB from game-time first-pitch temperatures in game_conditions."
              why="Warm air is less dense (slightly reducing Magnus lift) while warm muscles often boost velocity."
            />
          </div>
          <div className="v">
            {hot && cool ? `${signed((hot.ivb ?? 0) - (cool.ivb ?? 0), 1, '"')} IVB` : '–'}
          </div>
          <div className="s">
            {hot && cool
              ? `Hot ${f1(hot.velo)} mph / ${f1(hot.ivb)}" (${hot.n}) · Cool ${f1(cool.velo)} mph / ${f1(cool.ivb)}" (${cool.n})`
              : 'Needs both cool & hot games'}
          </div>
        </div>

        <div className="sd-vcard">
          <div className="kh">
            <span className="k">Day vs Night</span>
            <InfoTip
              title="Day vs Night Performance & Shape"
              what="Compares his Whiff% and vertical ride in day games versus night games."
              how="First figure = Day Whiff%, second = Night Whiff%, with ride and pitch count below."
              why="Tests whether sun glare, shadows, or warmer afternoon air alter how hitters track this pitch."
            />
          </div>
          <div className="v">
            {day && night ? `${pct1(day.whiff)} / ${pct1(night.whiff)}` : '–'}
          </div>
          <div className="s">
            {day && night
              ? `Day IVB ${f1(day.ivb)}" (n=${day.n}) · Night IVB ${f1(night.ivb)}" (n=${night.n})`
              : 'Single time-of-day sample'}
          </div>
        </div>
      </div>

      {/* 2. Interactive Stadium Break-Shift Scatter + Venue Table */}
      <div className="sd-hero-grid">
        <section className="sd-card">
          <div className="sd-ch">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Ballpark Break Shifts (vs Season Avg)
              <InfoTip
                title="Ballpark & Atmospheric Break Shifts"
                what="Plots how his Ride (IVB) and Run (HB) physically shifted at every MLB ballpark (n >= 6 pitches) relative to his full-season average."
                how="Joins every pitch in his Statcast log to game_conditions (venue, roof type, game-time temperature, day/night). Dot size scales with pitch count; color encodes Whiff% or xwOBA vs his season baseline."
                why="Air density (altitude, heat, humidity, closed roof vs open air) measurably alters Magnus break, explaining why a pitch plays sharper in some parks and flattens in others."
              />
            </h3>
            <div className="sd-seg">
              <button type="button" aria-pressed={colorBy === 'whiff'} onClick={() => setColorBy('whiff')}>Whiff%</button>
              <button type="button" aria-pressed={colorBy === 'xwoba'} onClick={() => setColorBy('xwoba')}>xwOBA</button>
            </div>
          </div>

          <svg viewBox={`0 0 ${S} ${S}`} style={{ width: '100%', maxWidth: 460, margin: '0 auto', display: 'block' }} role="img" aria-label="Ballpark horizontal vs vertical break shift scatter">
            {ticks.map(t => (
              <g key={`tx-${t}`}>
                <line x1={X(t)} x2={X(t)} y1={mt} y2={S - mb} stroke={t === 0 ? C.stone : C.line} strokeDasharray={t === 0 ? '4 4' : undefined} />
                <text x={X(t)} y={S - mb + 14} textAnchor="middle" fontSize="10" fill={C.mute}>{signed(t, 0, '"')}</text>
              </g>
            ))}
            {ticks.map(t => (
              <g key={`ty-${t}`}>
                <line x1={ml} x2={S - mr} y1={Y(t)} y2={Y(t)} stroke={t === 0 ? C.stone : C.line} strokeDasharray={t === 0 ? '4 4' : undefined} />
                <text x={ml - 6} y={Y(t) + 3.5} textAnchor="end" fontSize="10" fill={C.mute}>{signed(t, 0, '"')}</text>
              </g>
            ))}

            {/* Quadrant tags */}
            <text x={S - mr - 4} y={mt + 12} textAnchor="end" fontSize="9.5" fontWeight="700" fill={C.faint}>+RIDE · +RUN</text>
            <text x={ml + 4} y={S - mb - 6} fontSize="9.5" fontWeight="700" fill={C.faint}>−RIDE · −RUN</text>

            {parks.map(p => {
              const px = X(p.dHb ?? 0)
              const py = Y(p.dIvb ?? 0)
              const r = Math.max(5.5, Math.min(14, 3.8 + Math.sqrt(p.n) / 2.2))
              const isSel = activePark?.venue === p.venue
              return (
                <g key={p.venue} style={{ cursor: 'pointer' }} onClick={() => setSelectedPark(p)}>
                  <circle cx={px} cy={py} r={r} fill={parkColor(p)} stroke={isSel ? C.ink : '#fff'} strokeWidth={isSel ? 2.5 : 1.2} opacity={0.92} />
                  {(isSel || p.n >= 35) && (
                    <text x={px} y={py - r - 4} textAnchor="middle" fontSize="10" fontWeight="800" fill={C.ink}>
                      {p.team || p.venue.split(' ')[0]}
                    </text>
                  )}
                </g>
              )
            })}

            <text x={(ml + S - mr) / 2} y={S - 6} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={C.mute}>
              Δ Run / HB vs Season Avg (in →)
            </text>
            <text transform={`translate(12 ${(mt + S - mb) / 2}) rotate(-90)`} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={C.mute}>
              Δ Ride / IVB vs Season Avg (in ↑)
            </text>
          </svg>

          {activePark && (
            <div className="sd-readout">
              <span><b>{activePark.venue}</b> ({activePark.roof}{activePark.avgTemp != null ? ` · ${activePark.avgTemp}°F` : ''})</span>
              <span>n=<b>{activePark.n}</b></span>
              <span>Velo <b>{f1(activePark.velo)}</b> ({signed(activePark.dVelo, 1)})</span>
              <span>IVB <b>{f1(activePark.ivb)}"</b> ({signed(activePark.dIvb, 1, '"')})</span>
              <span>HB <b>{f1(activePark.hb)}"</b> ({signed(activePark.dHb, 1, '"')})</span>
              <span>Whiff <b>{pct1(activePark.whiff)}</b></span>
              <span>xwOBA <b>{f3(activePark.xwoba)}</b></span>
            </div>
          )}
        </section>

        <section className="sd-card flush">
          <div className="sd-ch pad">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Stadium Break &amp; Results Log
              <InfoTip
                title="Stadium Break & Results Log"
                what="Park-by-park table showing average game temperature, roof state, pitch count, velocity, ride/run deltas vs his season mean, Whiff%, and xwOBA."
                how="Venues with fewer than 15 pitches are faded to prevent overreacting to single-inning samples."
                why="Tap any ballpark row to highlight it on the movement shift scatter plot."
              />
            </h3>
            <span className="sub">{parks.length} venues · ≥6 {data.typeName}s</span>
          </div>
          <div className="sd-scroll">
            <table className="sd-tbl">
              <thead>
                <tr>
                  <th>Ballpark</th>
                  <th>Cond</th>
                  <th>n</th>
                  <th>Velo</th>
                  <th>ΔIVB</th>
                  <th>ΔHB</th>
                  <th>Whiff%</th>
                  <th>xwOBA</th>
                </tr>
              </thead>
              <tbody>
                {parks.map(p => (
                  <tr
                    key={p.venue}
                    className={activePark?.venue === p.venue ? 'active' : p.n < 15 ? 'thin' : undefined}
                    onClick={() => setSelectedPark(p)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <b>{p.venue}</b>
                      <span className="sd-num-sm">{p.team}</span>
                    </td>
                    <td>
                      {p.avgTemp != null ? `${p.avgTemp}°F` : '–'}
                      <span className="sd-num-sm">{p.roof}</span>
                    </td>
                    <td>{int0(p.n)}</td>
                    <td>{f1(p.velo)}</td>
                    <td className={toneCls(p.dIvb)}>{signed(p.dIvb, 1, '"')}</td>
                    <td className={toneCls(p.dHb)}>{signed(p.dHb, 1, '"')}</td>
                    <td>{pct1(p.whiff)}</td>
                    <td>{f3(p.xwoba)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
